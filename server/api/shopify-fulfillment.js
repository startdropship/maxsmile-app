// Shopify webhook "fulfillments/create": tells the buyer's phone that the order has shipped.
// Only messages Shopify signed (SHOPIFY_WEBHOOK_SECRET) are read. Until PUSH_LIVE is "1",
// pushes go only to the test customers listed in PUSH_TEST_CUSTOMERS (customer ids).
import crypto from 'node:crypto';
import { env, json } from '../lib/util.js';
import { admin } from '../lib/shopify.js';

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
