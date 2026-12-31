// Shopify webhook "fulfillments/create": tells the buyer's phone that the order has shipped.
// Only messages Shopify signed (SHOPIFY_WEBHOOK_SECRET) are read. Until PUSH_LIVE is "1",
// pushes go only to the test customers listed in PUSH_TEST_CUSTOMERS (customer ids).
// GET         -> is it on, for everyone or only for the test customers? (never the ids)
// GET ?sync=1 -> makes Shopify's shipping notice match the settings: on when either is set, removed when neither is
import crypto from 'node:crypto';
import { env, ipOf, json, tooMany } from '../lib/util.js';
import { admin } from '../lib/shopify.js';
import { sync } from './shopify-order-ga.js';

// The only fields Shopify is asked to send here: no customer, no address.
export const FIELDS = ['id', 'order_id', 'status'];

export async function GET(req, _ctx, run = admin) {
  const live = env('PUSH_LIVE', false) === '1';
  const test = !live && !!env('PUSH_TEST_CUSTOMERS', false);
  const out = { ok: true, live, test };
  if (new URL(req.url).searchParams.get('sync') === '1') {
    if (tooMany('ful:' + ipOf(req), 10, 36e5)) return json({ ...out, note: 'try later' });
    // Fixed to this server's own public name, so nobody can point the store at another address.
    const host = env('VERCEL_PROJECT_PRODUCTION_URL', false) || env('PUBLIC_HOST', false);
    if (!host) out.shopify = 'no public host name';
    else try { out.shopify = await sync(`https://${host}/api/shopify-fulfillment`, live || test, run, 'FULFILLMENTS_CREATE', FIELDS); } catch (e) { out.shopify = String((e && e.message) || e).replace(/shpat_\w+/g, '').slice(0, 200); }
  }
  return json(out);
}

export async function POST(req) {
  const raw = await req.text();
  if (raw.length > 500000) return json({ error: 'size' }, 413);
  const want = crypto.createHmac('sha256', env('SHOPIFY_WEBHOOK_SECRET')).update(raw, 'utf8').digest();
  const got = Buffer.from(req.headers.get('x-shopify-hmac-sha256') || '', 'base64');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return json({ error: 'signature' }, 401);
  let f;
  try {
    f = JSON.parse(raw);
  } catch {
    return json({ ok: true });
  }
  const orderId = String(f.order_id || '').replace(/\D/g, '');
  if (!orderId) return json({ ok: true });
  try {
    const d = await admin('query($id:ID!){order(id:$id){name customer{id metafield(namespace:"custom",key:"app_push_tokens"){value}}}}', { id: `gid://shopify/Order/${orderId}` });
    const o = d.order;
    const cid = o && o.customer && String(o.customer.id).replace(/\D/g, '');
    if (!cid) return json({ ok: true });
    const live = env('PUSH_LIVE', false) === '1';
    const tests = env('PUSH_TEST_CUSTOMERS', false).split(',').map((x) => x.trim()).filter(Boolean);
    if (!live && !tests.includes(cid)) return json({ ok: true, held: true });
    let tokens = [];
    try {
      tokens = JSON.parse((o.customer.metafield && o.customer.metafield.value) || '[]');
    } catch {}
    tokens = tokens.filter((t) => /^ExponentPushToken\[[A-Za-z0-9_-]{10,80}\]$/.test(t)).slice(0, 5);
    if (!tokens.length) return json({ ok: true, none: true });
    const msgs = tokens.map((to) => ({ to, sound: 'default', title: 'Your order has shipped', body: `Order ${o.name} is on its way. Tap to track it.`, data: { open: 'orders' } }));
    const r = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(msgs) });
    if (!r.ok) console.error('expo push', r.status, (await r.text()).slice(0, 200));
    return json({ ok: true, sent: tokens.length });
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ ok: false }, 500);
  }
}
