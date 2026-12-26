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
const order = (createdAt, tot, x = {}) => ({ id: `gid://shopify/Order/${n++}`, createdAt, updatedAt: createdAt, cancelledAt: null, test: false, discountCodes: [], customAttributes: [], tot: m(tot), cur: m(tot), ship: m(0), tax: m(0), off: m(0), paymentGatewayNames: ['Cash on Delivery (COD)'], refunds: [], lineItems: { nodes: [] }, ...x });
const NOW = Date.parse('2026-12-26T13:00:00Z'); // 6:30 pm in India
const last = (all, days) => O.range(all, O.dayOf(NOW - (days - 1) * 864e5), '2026-12-26', NOW);

test('sales follow Shopify: totals on the day, less what was cancelled that day', () => {
  // 25 Dec in the live store: two orders of 505 and 902.54 were cancelled; Shopify took off 1407.54.
  const all = [
    order('2026-12-24T06:44:45Z', 505, { cur: m(0), cancelledAt: '2026-12-25T05:59:58Z' }),
    order('2026-12-22T05:33:01Z', 902.54, { cur: m(0), cancelledAt: '2026-12-25T06:11:27Z' }),
    order('2026-12-25T07:00:00Z', 2000, { ship: m(75), tax: m(293.64) }),
  ].map(O.shrink);
  const r = last(all, 7), d = Object.fromEntries(r.bars.map((b) => [b.d, b.web]));
  assert.deepEqual([d['2026-12-25'].orders, d['2026-12-25'].sales], [1, Math.round(2000 - 1407.54)]);
  assert.deepEqual([r.now.all.placed, r.now.all.back], [3408, 1408], 'the breakdown: placed, less cancelled and returned');
  assert.deepEqual([d['2026-12-24'].orders, d['2026-12-24'].sales], [1, 505]);
  assert.equal(r.now.all.orders, 3);
  assert.equal(r.now.all.sales, 2000);
  assert.equal(r.now.all.average, Math.round((505 + 902.54 + 2000 - 75 - 293.64) / 3));
});
test('a day starts at midnight in India, and today is held against yesterday up to the same time', () => {
  const all = [order('2026-12-25T18:29:59Z', 100), order('2026-12-25T18:30:00Z', 200), order('2026-12-25T12:59:00Z', 40), order('2026-12-25T14:00:00Z', 60)].map(O.shrink);
  const r = last(all, 1);
  assert.equal(r.now.all.sales, 200);
  assert.equal(r.before.all.sales, 40);
  assert.equal(r.bars.length, 24);
  assert.equal(r.bars[0].web.sales, 200);
  assert.deepEqual([r.bars[18].was.web.sales, r.bars[19].was.web.sales], [40, 60], 'yesterday stays whole on the graph');
  assert.deepEqual([r.bars[18].later, r.bars[19].later], [undefined, true], 'hours still to come are marked, not zero');
});
test('app orders are told apart, codes are grouped, no personal details are kept', () => {
  const a = order('2026-12-26T05:00:00Z', 500, { customAttributes: [{ key: 'utm_source', value: 'maxsmile_app' }, { key: 'ipv4_address', value: '1.2.3.4' }], lineItems: { nodes: [{ title: 'Moon lamp', quantity: 2, sum: m(450), product: { id: 'gid://shopify/Product/9' } }] } });
  const b = order('2026-12-26T05:10:00Z', 300, { discountCodes: ['APP50-36W4MUKP7P5B'] });
  const c = order('2026-12-26T05:20:00Z', 300, { discountCodes: ['GSF-SPD-QEJRWAJTP9'], customAttributes: [{ key: 'utm_source', value: 'facebook' }] });
  const all = [a, b, c].map(O.shrink);
  assert.doesNotMatch(JSON.stringify(all), /1\.2\.3\.4|QEJR/);
  const r = last(all, 7);
  assert.deepEqual([r.now.app.orders, r.now.web.orders], [2, 1]);
  assert.deepEqual(r.codes.all.map((x) => x.name).sort(), ['App first order', 'Google Shopping price']);
  assert.deepEqual(r.products.app, [{ id: 9, title: 'Moon lamp', n: 2, sum: 450 }]);
  assert.equal(O.codeName('BUY2GET15%OFF'), 'Buy 2, get 15% off');
  assert.equal(O.codeName('WELCOME10'), 'Other codes');
});
test('both spellings of the first order offer are one line, and the discount for paying online is not hidden', () => {
  const at = '2026-12-26T05:00:00Z', on = { paymentGatewayNames: ['PayU'] };
  const all = [
    order(at, 879, { discountCodes: ['FIRSTORDER'], off: m(20) }), order(at, 704, { discountCodes: ['FIRST ORDER'], off: m(95), ...on }),
    order(at, 524, { discountCodes: ['PrepaidDiscount'], off: m(75), ...on }), order(at, 489, { discountCodes: ['UPI'], off: m(110), ...on }), order(at, 64, { discountCodes: ['UPI'], off: m(35), ...on }),
    order(at, 809, { discountCodes: ['GSF-SPD-QEJRWAJTP9'], off: m(89.54) }), // cash on delivery: nothing to split
    order('2026-12-20T05:00:00Z', 814, { discountCodes: ['UPI'], off: m(85), ...on }), // no paid-online discount seen that day
  ].map(O.shrink);
  const c = Object.fromEntries(last(all, 7).codes.all.map((x) => [x.name, [x.n, x.off]]));
  assert.deepEqual(c, { 'First order offer': [2, 40], 'Paid online': [3, 225], 'UPI code': [3, 155], 'Google Shopping price': [1, 90] });
  assert.deepEqual(last([{ t: Date.parse(at), s: 5, g: 5, a: 0, c: ['FIRSTORDER', 'FIRST ORDER'], p: [] }], 1).codes.all.map((x) => x.name), ['First order offer']);
});
test('totals kept for older days give the same answer as the orders themselves', () => {
  const list = Array.from({ length: 400 }, (_, i) => { const at = new Date(Date.parse('2025-03-01T00:10:00Z') + i * 5.37 * 3600e3).toISOString(), app = i % 9 === 0; return order(at, 300 + i, { ship: m(50), discountCodes: i % 3 ? ['PrepaidDiscount'] : ['UPI'], off: m(i % 3 ? 75 : 110), paymentGatewayNames: i % 2 ? ['PayU'] : i % 5 ? ['Cash on Delivery (COD)'] : ['Cash on Delivery (COD)', 'PayU'], got: m(i % 2 ? 300 + i : 0), due: m(i % 2 ? 0 : 300 + i), ...(app ? { customAttributes: [{ key: 'utm_source', value: 'maxsmile_app' }] } : {}), ...(i % 11 === 0 ? { cur: m(0), cancelledAt: new Date(Date.parse(at) + 40 * 3600e3).toISOString() } : {}), lineItems: { nodes: [{ title: 'P' + (i % 7), quantity: 1 + (i % 2), sum: m(120 + (i % 7)), product: { id: 'gid://shopify/Product/' + (i % 7) } }] } }); }).map(O.shrink);
  const hist = { days: {}, backs: {}, titles: {} };
  O.put(hist, list);
  for (const [a, b] of [['2025-03-14', '2025-03-14'], ['2025-03-10', '2025-04-09'], ['2025-03-03', '2025-05-29'], ['2025-01-01', '2025-12-31']]) assert.deepEqual(O.range([], a, b, NOW, hist), O.range(list, a, b, NOW), a);
  assert.deepEqual([O.range(list, '2025-03-14', '2025-03-14', NOW).by, O.range(list, '2025-03-03', '2025-05-29', NOW).by, O.range(list, '2025-01-01', '2025-12-31', NOW).bars.length], ['hour', 'week', 12]);
  const two = O.range(list, '2025-03-10', '2025-04-09', NOW), sumOf = (k) => two.bars.reduce((x, y) => x + y.web[k] + y.app[k], 0);
  assert.equal(sumOf('orders'), two.now.all.orders);
});
test('the first run reads everything in the background, later runs only what changed; an error keeps the old numbers', async () => {
  const real = globalThis.fetch, asked = [], files = {};
  O.pace.poll = 1; O.pace.page = 1;
  let fail = false, id = 0;
  const shop = [order('2025-07-02T05:00:00Z', 700), order('2025-11-20T05:00:00Z', 300), order('2026-12-01T05:00:00Z', 100), order('2026-12-26T05:00:00Z', 100, { lineItems: { nodes: [{ title: 'Lamp', quantity: 1, product: { id: 'gid://shopify/Product/4' } }] } })];
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('access_token')) return new Response('{"access_token":"t"}');
    if (files[u] != null) return new Response(files[u]);
    const { query, variables: v } = JSON.parse(o.body);
    if (fail) return new Response('{"errors":[{"message":"boom"}]}');
    if (query.includes('bulkOperationRunQuery')) {
      const [from, to] = [.../created_at:[<>]=?'([^']+)'/g[Symbol.matchAll](v.q)].map((x) => Date.parse(x[1])), key = 'https://file/' + ++id;
      asked.push('bulk');
      files[key] = shop.filter((x) => Date.parse(x.createdAt) >= from && Date.parse(x.createdAt) < to).flatMap(({ lineItems, ...x }) => [x, ...lineItems.nodes.map((l) => ({ ...l, __parentId: x.id }))]).map((x) => JSON.stringify(x)).join('\n');
      return new Response(JSON.stringify({ data: { bulkOperationRunQuery: { bulkOperation: { id: key }, userErrors: [] } } }));
    }
    if (query.includes('BulkOperation')) return new Response(JSON.stringify({ data: { node: { status: 'COMPLETED', url: files[v.id] ? v.id : null } } }));
    if (query.includes('first:1,')) return new Response(JSON.stringify({ data: { orders: { nodes: [{ createdAt: shop[0].createdAt }] } } }));
    asked.push('changes');
    return new Response(JSON.stringify({ data: { orders: { pageInfo: { hasNextPage: false }, nodes: [] } } }));
  };
  try {
    assert.equal(O.overview(NOW).ranges[7], null);
    await O.refresh(NOW);
    let o = O.overview(NOW, { from: '2025-07-02', to: '2025-07-02' });
    assert.equal(o.reading, false); assert.equal(o.error, '');
    assert.equal(o.ranges[28].now.all.orders, 2);
    assert.equal(o.ranges[28].products.all[0].title, 'Lamp');
    assert.equal(o.asked.range, null, 'dates that are not in yet are never shown as low numbers');
    await O.older();
    o = O.overview(NOW, { from: '2025-07-02', to: '2025-07-02' });
    assert.equal(o.oldDone, true); assert.equal(o.min, '2025-07-02');
    assert.equal(o.asked.range.pay.all.cod.orders, 1); assert.equal(o.asked.range.sources[0].n, 1);
    assert.equal(o.asked.range.now.all.sales, 700); assert.equal(o.asked.range.before, null);
    assert.equal(O.overview(NOW, { from: '2025-12-31', to: '2025-01-01' }).asked.range.now.all.orders, 2);
    const first = asked.length;
    await O.refresh(NOW + 60e3); assert.equal(asked.length, first);
    await O.refresh(NOW + 3600e3);
    assert.deepEqual(asked.slice(first), ['changes']);
    // Months later the same orders have moved into the older totals, and nothing is counted twice.
    await O.refresh(NOW + 200 * 864e5);
    assert.equal(O.overview(NOW + 200 * 864e5, { from: '2025-07-01', to: '2026-12-31' }).asked.range.now.all.orders, 4);
    fail = true; await O.refresh(NOW + 201 * 864e5);
    o = O.overview(NOW + 201 * 864e5, { from: '2026-12-01', to: '2026-12-31' });
    assert.match(o.error, /boom/); assert.equal(o.asked.range.now.all.orders, 2);
  } finally { globalThis.fetch = real; }
});

test('paid online and cash on delivery come from how Shopify says the order was paid', () => {
  const at = '2026-12-26T05:00:00Z', cod = ['Cash on Delivery (COD)'];
  const all = [
    order(at, 700, { paymentGatewayNames: ['PayU'], got: m(700), due: m(0) }), order(at, 500, { paymentGatewayNames: cod, got: m(0), due: m(500) }),
    order(at, 1524, { paymentGatewayNames: [...cod, 'PayU'], got: m(99), due: m(1425) }), // a small part paid first stays a cash order
    order(at, 400, { paymentGatewayNames: cod, got: m(400), due: m(0) }), order(at, 300, { paymentGatewayNames: cod, got: m(0), due: m(0), cur: m(0), cancelledAt: at }),
  ].map(O.shrink);
  assert.deepEqual(last(all, 1).pay.all, { online: { orders: 1, sales: 700, got: 700, due: 0 }, cod: { orders: 4, sales: 2724, got: 499, due: 1925, part: 1 } });
  const hist = { days: {}, backs: {}, titles: {} }; O.put(hist, all); for (const d of Object.values(hist.days)) delete d.y;
  assert.equal(O.range([], '2026-12-26', '2026-12-26', NOW, hist).pay, null, 'older totals that do not say how orders were paid are never guessed');
});
test('only the source and campaign of the visit are kept from an order', () => {
  const url = (q) => order('2026-12-26T05:00:00Z', 1, { customAttributes: [{ key: 'landing_page_url', value: 'https://maxsmile.in/products/x?' + q }, { key: 'ipv4_address', value: '1.2.3.4' }] });
  assert.equal(O.cameFrom(url('gclid=SECRET1&gad_campaignid=12345678')), '||#12345678|g');
  assert.equal(O.cameFrom(url('utm_source=SR_facebook&utm_medium=paid&utm_campaign=New+Year%7CSale&fbclid=SECRET2')), 'sr_facebook|paid|New Year Sale|f');
  assert.equal(O.cameFrom(url('utm_source=me@mail.com')), '|||');
  assert.equal(O.cameFrom(order('2026-12-26T05:00:00Z', 1)), '|||x');
  assert.doesNotMatch(JSON.stringify([url('gclid=SECRET1'), url('fbclid=SECRET2')].map(O.shrink)), /SECRET|1\.2\.3|landing/);
});

test('orders are placed by source and campaign, in plain names', async () => {
  const { sources, placeOf } = await import('../lib/sources.js');
  const p = { '||#24049862802|g': 'google', 'g-ad-ac-4270|shopping-sales|x|': 'google', 'sr_facebook|a|b|g': 'meta', 'engage_360|whatsapp_campaign|Checkout-1|g': 'whatsapp', 'engage_ai|chatbot|r|g': 'google', 'engage_ai|chatbot|r|': 'chat', '|||': 'direct', '|||x': 'none', '|||f': 'meta', 'app|||': 'app', 'chatgpt.com|||': 'chatgpt', 'newsletter|email|dec|': 'email', 'igshopping|social||f': 'meta' };
  for (const k in p) assert.equal(placeOf(k), p[k], k);
  const s = sources({ '||#24049862802|g': [3, 900], 'g-ad-ac-4270|shopping-sales|standard-shopping|g': [2, 500], '|||': [4, 10.4] }, { 24049862802: 'Juicer' });
  assert.deepEqual(s.map((x) => [x.name, x.n, x.sum, x.camps.length]), [['Google Ads', 5, 1400, 2], ['No tag on the link', 4, 10, 0]]);
  assert.deepEqual([s[0].camps[0].name, s[0].camps[0].num, s[0].camps[1].raw], ['Juicer', '24049862802', 'standard-shopping (Google Ads account ending 4270)']);
});

test('totals kept before payment, product money and source were read get those parts later, and nothing is counted twice', async () => {
  const D = await import('../lib/data.js'), h = D.loadHistory(), day = '2025-07-02', keep = JSON.stringify(h.days[day].h);
  assert.ok(h.done && h.days[day].y);
  delete h.pay; for (const x of Object.values(h.days)) { delete x.y; delete x.u; for (const k in x.p) x.p[k] = x.p[k][0]; }
  const real = globalThis.fetch, list = [order(day + 'T05:00:00Z', 700)];
  globalThis.fetch = async (u, o) => { if (String(u).includes('access_token')) return new Response('{"access_token":"t"}'); if (String(u).startsWith('https://file')) return new Response(JSON.stringify(list[0])); const { query, variables: v } = JSON.parse(o.body); if (query.includes('bulkOperationRunQuery')) return new Response(JSON.stringify({ data: { bulkOperationRunQuery: { bulkOperation: { id: v.q.includes("2025-06-") || v.q.includes("'2025-07-0") ? 'https://file/one' : 'none' }, userErrors: [] } } })); return new Response(JSON.stringify({ data: { node: { status: 'COMPLETED', url: v.id === 'none' ? null : v.id } } })); };
  try { await O.older(); } finally { globalThis.fetch = real; }
  assert.deepEqual(h.days[day].y, { 0: [1, 700, 0, 0] }); assert.equal(JSON.stringify(h.days[day].h), keep); assert.ok(h.pay.at <= h.pay.end);
});
