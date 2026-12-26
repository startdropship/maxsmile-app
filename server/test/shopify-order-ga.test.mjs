import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { POST, toEvent, netSales, source, skip, sync, FIELDS, GET, _reset } from '../api/shopify-order-ga.js';
const S = 'test-secret-only';
Object.assign(process.env, { SHOPIFY_WEBHOOK_SECRET: S, GA_MEASUREMENT_ID: 'G-TEST', GA_API_SECRET: 'dummy', GA_SEND: '' });
const order = (x = {}) => ({ id: 1, name: '#MS1', created_at: '2026-12-24T10:00:00+05:30', currency: 'INR', taxes_included: true, subtotal_price: '573.59', total_tax: '98.94', total_price: '648.59', payment_gateway_names: ['Cash on Delivery (COD)'], discount_codes: [{ code: 'firstorder' }], email: 'someone@example.com', phone: '+910000000000', shipping_address: { name: 'Private Person', zip: '110001' }, landing_site: '/products/x?utm_source=google&utm_medium=cpc&utm_campaign=Shopping&gclid=SECRETCLICK', note_attributes: [], ...x });
const req = (o, secret = S) => { const raw = JSON.stringify(o); return new Request('http://x/', { method: 'POST', body: raw, headers: { 'x-shopify-hmac-sha256': crypto.createHmac('sha256', secret).update(raw).digest('base64') } }); };
const spy = (fail = 0) => { const c = []; const f = async (u, i) => { c.push([u, JSON.parse(i.body)]); return new Response(null, { status: c.length <= fail ? 500 : 204 }); }; f.c = c; return f; };

test('amount follows Shopify: after discount, no GST, no delivery', () => { assert.equal(netSales(order()), 474.65); assert.equal(netSales(order({ taxes_included: false, subtotal_price: '500' })), 500); });
test('never a purchase, and within Google limits', () => { const b = toEvent(order()); assert.equal(b.events[0].name, 'shopify_order'); assert.ok(Object.keys(b.events[0].params).length <= 25); for (const v of Object.values(b.events[0].params)) assert.ok(String(v).length <= 100); });
test('no customer details or click ids leave', () => { const t = JSON.stringify(toEvent(order())); for (const x of ['someone@', '+91', 'Private', '110001', 'SECRETCLICK']) assert.ok(!t.includes(x), x); });
test('coupon, payment and source', () => { const p = toEvent(order()).events[0].params; assert.equal(p.order_coupon, 'FIRSTORDER'); assert.equal(p.payment_type, 'COD'); assert.equal(p.order_source, 'google / cpc'); assert.equal(toEvent(order({ payment_gateway_names: ['PayU'] })).events[0].params.payment_type, 'online'); assert.equal(source(order({ landing_site: '/?fbclid=1' })).order_source, 'facebook / not set'); assert.equal(source(order({ landing_site: null })).order_source, 'direct or unknown'); assert.equal(source({ note_attributes: [{ name: 'landing_page_url', value: 'https://maxsmile.in/?utm_source=SR_facebook' }] }).order_source, 'sr_facebook / not set'); });
test('test, cancelled and foreign-currency orders are left out', () => { assert.ok(skip(order({ test: true }))); assert.ok(skip(order({ cancelled_at: 'x' }))); assert.ok(skip(order({ currency: 'USD' }))); assert.ok(!skip(order())); });
test('unsigned or wrongly signed messages are refused and nothing is sent', async () => { _reset(); const f = spy(); assert.equal((await POST(req(order(), 'wrong'), null, f)).status, 401); assert.equal(f.c.length, 0); });
test('a repeated delivery is sent once, also when both arrive together', async () => { _reset(); const f = spy(); const [a, b] = await Promise.all([POST(req(order()), null, f), POST(req(order()), null, f)]); assert.equal(a.status, 200); assert.equal(b.status, 200); await POST(req(order()), null, f); assert.equal(f.c.length, 1); });
test('a failed send is tried again by Shopify', async () => { _reset(); const f = spy(1); assert.equal((await POST(req(order()), null, f)).status, 500); assert.equal((await POST(req(order()), null, f)).status, 200); assert.equal(f.c.length, 2); });
test('off without a secret, or with GA_SEND=0', async () => { for (const [k, v] of [['GA_API_SECRET', ''], ['GA_SEND', '0']]) { _reset(); const was = process.env[k]; process.env[k] = v; const f = spy(); assert.equal((await (await POST(req(order()), null, f)).json()).held, true); assert.equal(f.c.length, 0); process.env[k] = was; } });
test('the store notice: added once, never doubled, removed when off, own address only', async () => {
  const mk = (nodes) => { const calls = []; return Object.assign(async (q, v) => { calls.push([q, v]); return /^\{webhook/.test(q) ? { webhookSubscriptions: { nodes } } : /Create/.test(q) ? { webhookSubscriptionCreate: { userErrors: [] } } : { webhookSubscriptionDelete: { userErrors: [] } }; }, { calls }); };
  const U = 'https://a.example/api/shopify-order-ga'; const other = { id: 'x', uri: 'https://other.example/' };
  let r = mk([other]); assert.equal(await sync(U, true, r), 'added'); assert.equal(r.calls[1][1].w.uri, U);
  r = mk([{ id: 'm', uri: U }, other]); assert.equal(await sync(U, true, r), 'already on'); assert.equal(r.calls.length, 1);
  assert.equal(await sync(U, false, r), 'removed'); assert.deepEqual(r.calls[2][1], { id: 'm' });
});
test('Shopify is not asked for customer fields', () => { for (const f of FIELDS) assert.ok(!/customer|address|phone|email|browser/.test(f), f); });
test('the status never shows the secret', async () => { const t = await (await GET(new Request('http://x/api/shopify-order-ga'))).text(); assert.ok(!t.includes('dummy')); });
test('one-time codes are grouped, % kept, saved utm values win', () => { const p = (x) => toEvent(order(x)).events[0].params; assert.equal(p({ discount_codes: [{ code: 'GSF-SPD-QEJRWAJTP9' }] }).order_coupon, 'GSF-SPD (one-time codes)'); assert.equal(p({ discount_codes: [{ code: 'BUY2GET15%OFF' }] }).order_coupon, 'BUY2GET15%OFF'); assert.equal(p({ note_attributes: [{ name: 'utm_source', value: 'SR_facebook' }, { name: 'utm_medium', value: 'cpc' }] }).order_source, 'sr_facebook / cpc'); });
