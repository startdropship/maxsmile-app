// The Overview's sums, with made-up orders shaped like Shopify's.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'msd-o-'));
process.env.SHOPIFY_CLIENT_ID = 'x'; process.env.SHOPIFY_CLIENT_SECRET = 'y';
const O = await import('../lib/orders.js');
const m = (n) => ({ shopMoney: { amount: String(n) } });
let n = 1;
const order = (createdAt, tot, x = {}) => ({ id: `gid://shopify/Order/${n++}`, createdAt, updatedAt: createdAt, cancelledAt: null, test: false, discountCodes: [], customAttributes: [], tot: m(tot), cur: m(tot), ship: m(0), tax: m(0), refunds: [], lineItems: { nodes: [] }, ...x });
const NOW = Date.parse('2026-12-26T13:00:00Z'); // 6:30 pm in India

test('sales follow Shopify: totals on the day, less what was cancelled that day', () => {
  // 25 Dec in the live store: two orders of 505 and 902.54 were cancelled; Shopify took off 1407.54.
  const all = [
    order('2026-12-24T06:44:45Z', 505, { cur: m(0), cancelledAt: '2026-12-25T05:59:58Z' }),
    order('2026-12-22T05:33:01Z', 902.54, { cur: m(0), cancelledAt: '2026-12-25T06:11:27Z' }),
    order('2026-12-25T07:00:00Z', 2000, { ship: m(75), tax: m(293.64) }),
  ].map(O.shrink);
  const r = O.range(all, 7, NOW), d = Object.fromEntries(r.bars.map((b) => [b.d, b.web]));
  assert.deepEqual(d['2026-12-25'], { orders: 1, sales: Math.round(2000 - 1407.54) });
  assert.deepEqual(d['2026-12-24'], { orders: 1, sales: 505 });
  assert.equal(r.now.all.orders, 3);
  assert.equal(r.now.all.sales, 2000);
  assert.equal(r.now.all.average, Math.round((505 + 902.54 + 2000 - 75 - 293.64) / 3));
});
test('a day starts at midnight in India, and today is held against yesterday up to the same time', () => {
  const all = [order('2026-12-25T18:29:59Z', 100), order('2026-12-25T18:30:00Z', 200), order('2026-12-25T12:59:00Z', 40), order('2026-12-25T14:00:00Z', 60)].map(O.shrink);
  const r = O.range(all, 1, NOW);
  assert.equal(r.now.all.sales, 200);
  assert.equal(r.before.all.sales, 40);
  assert.equal(r.bars.length, 24);
  assert.equal(r.bars[0].web.sales, 200);
});
test('app orders are told apart, codes are grouped, no personal details are kept', () => {
  const a = order('2026-12-26T05:00:00Z', 500, { customAttributes: [{ key: 'utm_source', value: 'maxsmile_app' }, { key: 'ipv4_address', value: '1.2.3.4' }], lineItems: { nodes: [{ title: 'Moon lamp', quantity: 2, product: { id: 'gid://shopify/Product/9' } }] } });
  const b = order('2026-12-26T05:10:00Z', 300, { discountCodes: ['APP50-36W4MUKP7P5B'] });
  const c = order('2026-12-26T05:20:00Z', 300, { discountCodes: ['GSF-SPD-QEJRWAJTP9'], customAttributes: [{ key: 'utm_source', value: 'facebook' }] });
  const all = [a, b, c].map(O.shrink);
  assert.doesNotMatch(JSON.stringify(all), /1\.2\.3\.4|facebook|QEJR/);
  const r = O.range(all, 7, NOW);
  assert.deepEqual([r.now.app.orders, r.now.web.orders], [2, 1]);
  assert.deepEqual(r.codes.all.map((x) => x.name).sort(), ['App first order', 'GSF-SPD one-time codes']);
  assert.deepEqual(r.products.app, [{ id: 9, title: 'Moon lamp', n: 2, sales: 0 }]);
  assert.equal(O.codeName('BUY2GET15%OFF'), 'BUY2GET15%OFF');
  assert.equal(O.codeName('WELCOME10'), 'Other codes');
});
test('the first run reads everything, later runs only what changed; an error keeps the old numbers', async () => {
  const real = globalThis.fetch, asked = [];
  let fail = false;
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('access_token')) return new Response('{"access_token":"t"}');
    const { variables: v } = JSON.parse(o.body); asked.push(v);
    if (fail) return new Response('{"errors":[{"message":"boom"}]}');
    const nodes = v.s === 'CREATED_AT' ? [order(v.after ? '2026-12-01T05:00:00Z' : '2026-12-26T05:00:00Z', 100)] : [];
    return new Response(JSON.stringify({ data: { orders: { pageInfo: { hasNextPage: v.s === 'CREATED_AT' && !v.after, endCursor: 'p2' }, nodes } } }));
  };
  try {
    assert.equal(O.overview(NOW).ranges[7], null);
    await O.refresh(NOW);
    let o = O.overview(NOW);
    assert.equal(o.reading, false); assert.equal(o.error, '');
    assert.equal(o.ranges[28].now.all.orders, 2);
    const first = asked.length;
    await O.refresh(NOW + 60e3); assert.equal(asked.length, first);
    await O.refresh(NOW + 3600e3);
    assert.deepEqual(asked.slice(first).map((v) => v.s), ['UPDATED_AT']);
    fail = true; await O.refresh(NOW + 2 * 3600e3);
    o = O.overview(NOW + 2 * 3600e3);
    assert.match(o.error, /boom/); assert.equal(o.ranges[28].now.all.orders, 2);
  } finally { globalThis.fetch = real; }
});
