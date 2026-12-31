// Shopify webhook "orders/create": sends each new order's amounts to Google Analytics as one "shopify_order"
// event. It is NOT a "purchase", so purchase counts and ads conversions can't be counted twice. Only orders
// Shopify signed are read, and no name, phone, email, address or click id is sent.
// Settings: GA_API_SECRET (Analytics > Data streams > website > Measurement Protocol API secrets).
//           GA_MEASUREMENT_ID (optional, default below). GA_SEND=0 switches it off.
// GET                -> is it on? (never the value)
// GET ?check=google  -> asks Google's validator to look at a made-up order; nothing is recorded
// GET ?sync=1        -> makes Shopify's order notice match the setting: on when it is on, removed when it is off
import crypto from 'node:crypto';
import { env, json, ipOf, tooMany } from '../lib/util.js';
import { admin } from '../lib/shopify.js';

const measurementId = () => env('GA_MEASUREMENT_ID', false) || 'G-SBP5JMQ88Q'; // public: it is in the website's own page
const on = () => !!env('GA_API_SECRET', false) && env('GA_SEND', false) !== '0';
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(n * 100) / 100;
const clean = (v, max = 100) => String(v || '').replace(/[^\p{L}\p{N}\p{M} _.:|+%\/-]/gu, '').trim().slice(0, max);

export function signed(raw, header, secret) {
  if (!secret) return false;
  const want = crypto.createHmac('sha256', secret).update(raw, 'utf8').digest();
  const got = Buffer.from(header || '', 'base64');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// Where the buyer came from, read from the landing address: only utm_* values and whether an ad click id is there.
export function source(o) {
  const attr = (n) => { const x = (o.note_attributes || []).find((a) => a && a.name === n); return x && x.value; };
  const a = clean(attr('utm_source')).toLowerCase(); // Shiprocket's checkout also saves these on the order
  if (a) return { order_source: a + ' / ' + (clean(attr('utm_medium')).toLowerCase() || 'not set'), order_campaign: clean(attr('utm_campaign')) || 'not set' };
  const raw = attr('landing_page_url') || o.landing_site || '';
  let q;
  try { q = new URL(raw, 'https://maxsmile.in').searchParams; } catch { q = new URLSearchParams(); }
  const s = clean(q.get('utm_source')).toLowerCase();
  if (s) return { order_source: s + ' / ' + (clean(q.get('utm_medium')).toLowerCase() || 'not set'), order_campaign: clean(q.get('utm_campaign')) || 'not set' };
  if (q.has('gclid') || q.has('gbraid') || q.has('wbraid')) return { order_source: 'google / cpc', order_campaign: 'not set' };
  if (q.has('fbclid')) return { order_source: 'facebook / not set', order_campaign: 'not set' };
  return { order_source: 'direct or unknown', order_campaign: 'not set' };
}

// Shopify's own definition behind "average order value": after discounts, without tax and without delivery.
export function netSales(o) {
  const sub = num(o.subtotal_price);
  return r2(o.taxes_included ? sub - num(o.total_tax) : sub);
}

// One-time codes such as GSF-SPD-QEJRWAJTP9 differ on every order, so they are counted together.
const coupon = (c) => clean(c, 40).toUpperCase().replace(/^(GSF-SPD)-[A-Z0-9]{6,}$/, '$1 (one-time codes)');

export function toEvent(o) {
  const gateways = (o.payment_gateway_names || []).join(' ').toLowerCase();
  const cod = /cash on delivery|\bcod\b/.test(gateways);
  const partly = cod && o.financial_status === 'partially_paid';
  const codes = (o.discount_codes || []).map((d) => coupon(d && d.code)).filter(Boolean).sort();
  const created = Date.parse(o.created_at);
  const params = {
    order_ref: clean(o.name),
    shopify_sales: netSales(o),
    shopify_orders: 1,
    order_coupon: codes.length ? codes.join(' + ').slice(0, 100) : 'no coupon',
    payment_type: partly ? 'part COD' : cod ? 'COD' : 'online',
    ...source(o),
  };
  const b = {
    client_id: '1000000001.1700000000', // one fixed technical id: the event says nothing about who bought
    non_personalized_ads: true,
    events: [{ name: 'shopify_order', params }],
  };
  if (Number.isFinite(created)) b.timestamp_micros = created * 1000;
  return b;
}

export const skip = (o) => !!(o.test || o.cancelled_at || !/^#?[A-Za-z]*\d+$/.test(String(o.name || '')) || String(o.currency || 'INR') !== 'INR');

const gaUrl = (path) => `https://www.google-analytics.com/${path}?measurement_id=${encodeURIComponent(measurementId())}&api_secret=${encodeURIComponent(env('GA_API_SECRET'))}`;
const short = (e) => String((e && e.message) || e).replace(/api_secret=[^&\s]+/g, '').replace(/shpat_\w+/g, '').slice(0, 200);

const seen = new Map(); // order id -> 'busy' | 'done'; Shopify can repeat a delivery for a few hours
export function _reset() { seen.clear(); }
function remember(id, v) { seen.set(id, v); if (seen.size > 5000) seen.delete(seen.keys().next().value); }

export async function POST(req, _ctx, send = fetch) {
  const raw = await req.text();
  if (raw.length > 1_000_000) return json({ error: 'size' }, 413);
  if (!signed(raw, req.headers.get('x-shopify-hmac-sha256'), env('SHOPIFY_WEBHOOK_SECRET', false))) return json({ error: 'signature' }, 401);
  let o;
  try { o = JSON.parse(raw); } catch { return json({ ok: true, skipped: 'unreadable' }); }
  if (!o || !o.id || skip(o)) return json({ ok: true, skipped: 'not counted' });
  const id = String(o.id);
  if (seen.has(id)) return json({ ok: true, repeat: true });
  if (!on()) return json({ ok: true, held: true });
  const body = toEvent(o);
  remember(id, 'busy');
  try {
    const r = await send(gaUrl('mp/collect'), { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(3500) });
    if (!r.ok) throw new Error('status ' + r.status);
    remember(id, 'done');
    return json({ ok: true, sent: true });
  } catch (e) {
    seen.delete(id); // Shopify's own retry tries again
    console.error('shopify-order-ga', String((e && e.name) || 'error')); // never the address: it holds the secret
    return json({ ok: false }, 500);
  }
}

// The only order fields Shopify is asked to send here: no customer, no address, no phone, no email.
export const FIELDS = ['id', 'name', 'created_at', 'currency', 'taxes_included', 'subtotal_price', 'total_tax', 'payment_gateway_names', 'financial_status', 'discount_codes', 'note_attributes', 'landing_site', 'test', 'cancelled_at'];

export async function sync(uri, want, run = admin, topic = 'ORDERS_CREATE', fields = FIELDS) {
  if (!/^[A-Z_]+$/.test(topic)) throw new Error('topic');
  const d = await run(`{webhookSubscriptions(first:50,topics:[${topic}]){nodes{id uri}}}`);
  const mine = d.webhookSubscriptions.nodes.filter((n) => n.uri === uri);
  const errs = (x) => { if (x.userErrors && x.userErrors.length) throw new Error(x.userErrors.map((u) => u.message).join('; ')); };
  if (want && !mine.length) {
    const c = await run(`mutation($w:WebhookSubscriptionInput!){webhookSubscriptionCreate(topic:${topic},webhookSubscription:$w){webhookSubscription{id} userErrors{message}}}`, { w: { uri, format: 'JSON', includeFields: fields } });
    errs(c.webhookSubscriptionCreate);
    return 'added';
  }
  const extra = want ? mine.slice(1) : mine;
  for (const n of extra) errs((await run('mutation($id:ID!){webhookSubscriptionDelete(id:$id){userErrors{message}}}', { id: n.id })).webhookSubscriptionDelete);
  return extra.length ? 'removed' : want ? 'already on' : 'already off';
}

export async function GET(req) {
  const u = new URL(req.url);
  const out = { ok: true, on: on(), secretSet: !!env('GA_API_SECRET', false) };
  if (tooMany('oga:' + ipOf(req), 30, 36e5)) return json({ ...out, note: 'try later' });
  if (u.searchParams.get('check') === 'google') {
    if (!out.secretSet) out.google = 'no secret yet';
    else try {
      const sample = toEvent({ name: '#TEST1', created_at: new Date().toISOString(), currency: 'INR', taxes_included: true, subtotal_price: '118', total_tax: '18', payment_gateway_names: ['PayU'], discount_codes: [], landing_site: '/' });
      const r = await fetch(gaUrl('debug/mp/collect'), { method: 'POST', body: JSON.stringify({ ...sample, validation_behavior: 'ENFORCE_RECOMMENDATIONS' }), signal: AbortSignal.timeout(6000) });
      const j = await r.json();
      out.google = (j.validationMessages || []).length ? j.validationMessages.map((m) => `${m.validationCode}: ${m.description}`).join(' | ').slice(0, 400) : 'ok';
    } catch (e) { out.google = short(e); }
  }
  if (u.searchParams.get('sync') === '1') {
    // Fixed to this server's own public name, so nobody can point the store at another address.
    const host = env('VERCEL_PROJECT_PRODUCTION_URL', false) || env('PUBLIC_HOST', false);
    if (!host) out.shopify = 'no public host name';
    else try { out.shopify = await sync(`https://${host}/api/shopify-order-ga`, on()); } catch (e) { out.shopify = short(e); }
  }
  return json(out);
}
