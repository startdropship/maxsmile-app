// Run with: node --test server/test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPEND, ledger, newCode, parseRecords, plan, discountInput } from '../lib/pointsSpend.js';
import { makeCode, releaseCodes, spendState } from '../api/points-code.js';

const NOW = Date.parse('2026-12-26T12:00:00Z');
const DAY = 864e5;
const order = (name, total, extra = {}) => ({
  name, processedAt: new Date(NOW - 40 * DAY).toISOString(), cancelledAt: null, discountCodes: [],
  displayFinancialStatus: 'PAID', displayFulfillmentStatus: 'FULFILLED',
  currentTotalPriceSet: { shopMoney: { amount: String(total) } },
  fulfillments: [{ deliveredAt: new Date(NOW - 30 * DAY).toISOString() }], ...extra,
});

// A pretend Shopify: one customer, their orders, the metafield with its digest, and the discounts made.
function fakeStore(orders, { failCreate = false } = {}) {
  const st = { orders, meta: null, digest: null, n: 0, discounts: new Map(), off: [], writes: 0 };
  const run = async (q, v) => {
    if (q.includes('customer(id:')) return { customer: { id: v.id, orders: { nodes: st.orders }, metafield: st.meta == null ? null : { value: st.meta, compareDigest: st.digest } } };
    if (q.includes('metafieldsSet')) {
      const m = v.m[0];
      if ((m.compareDigest ?? null) !== st.digest) return { metafieldsSet: { userErrors: [{ code: 'STALE_OBJECT', message: 'digest' }] } };
      st.meta = m.value; st.digest = 'd' + ++st.n; st.writes++;
      return { metafieldsSet: { metafields: [{ id: 'm' }], userErrors: [] } };
    }
    if (q.includes('discountCodeBasicCreate')) {
      if (failCreate) return { discountCodeBasicCreate: { codeDiscountNode: null, userErrors: [{ message: 'no' }] } };
      st.discounts.set(v.d.code, { input: v.d, uses: 0 });
      return { discountCodeBasicCreate: { codeDiscountNode: { id: 'gid://shopify/DiscountCodeNode/' + st.discounts.size }, userErrors: [] } };
    }
    if (q.includes('discountCodeDeactivate')) { st.off.push(v.id); return { discountCodeDeactivate: { userErrors: [] } }; }
    if (q.includes('codeDiscountNodeByCode')) {
      const out = {};
      for (const m of q.matchAll(/(\w+):codeDiscountNodeByCode\(code:"([^"]+)"\)/g)) {
        const d = st.discounts.get(m[2]);
        out[m[1]] = d ? { id: 'id-' + m[2], codeDiscount: { asyncUsageCount: d.uses } } : null;
      }
      return out;
    }
    throw new Error('unexpected ' + q.slice(0, 60));
  };
  return { st, run };
}

test('codes are unguessable and well formed', () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) seen.add(newCode());
  assert.equal(seen.size, 2000);
  for (const c of seen) assert.match(c, /^PTS-[A-Z2-9]{12}$/);
});

test('plan: ₹499 minimum, 20% cap, 1 point = ₹0.20', () => {
  assert.deepEqual(plan(1000, 498), { points: 0, rupees: 0 });
  assert.deepEqual(plan(1000, 1000), { points: 1000, rupees: 200 }); // 1000 points = ₹200 = 20% of ₹1000
  assert.deepEqual(plan(1000, 600), { points: 600, rupees: 120 }); // capped at 20% of ₹600
  assert.deepEqual(plan(7, 999), { points: 5, rupees: 1 }); // 7 points = ₹1.40, so ₹1 for 5 points
  assert.deepEqual(plan(4, 999), { points: 0, rupees: 0 });
});

test('the discount: one use, short life, ₹499 minimum, works with the bundle offers but not the ₹50 code', () => {
  const d = discountInput('PTS-ABCDEFGHJKLM', 120, 'gid://shopify/Customer/7', NOW);
  assert.equal(d.usageLimit, 1);
  assert.equal(d.appliesOncePerCustomer, true);
  assert.equal(Date.parse(d.endsAt) - NOW, SPEND.holdMinutes * 6e4);
  assert.equal(d.minimumRequirement.subtotal.greaterThanOrEqualToSubtotal, '499');
  assert.deepEqual(d.combinesWith, { orderDiscounts: false, productDiscounts: true, shippingDiscounts: true });
  assert.equal(d.customerGets.value.discountAmount.amount, '120');
  assert.deepEqual(discountInput('PTS-ABCDEFGHJKLM', 120, 'gid://shopify/Customer/7', NOW, true).context, { customers: { add: ['gid://shopify/Customer/7'] } });
});

test('ledger: spent on an order, back when cancelled, back when it runs out, spent when used elsewhere', () => {
  const r = (c, p, ageMin) => ({ c, p, a: p / 5, t: NOW - ageMin * 6e4, e: NOW - ageMin * 6e4 + 120 * 6e4 });
  const recs = [r('PTS-AAAAAAAAAAAA', 100, 300), r('PTS-BBBBBBBBBBBB', 50, 300), r('PTS-CCCCCCCCCCCC', 30, 300), r('PTS-DDDDDDDDDDDD', 20, 300), r('PTS-EEEEEEEEEEEE', 10, 10)];
  const orders = [{ cancelledAt: null, discountCodes: ['pts-aaaaaaaaaaaa'] }, { cancelledAt: '2026-12-01', discountCodes: ['PTS-BBBBBBBBBBBB'] }];
  const led = ledger(recs, orders, new Map([['PTS-DDDDDDDDDDDD', 1]]), NOW);
  assert.equal(led.spent, 100 + 20);
  assert.equal(led.held, 10);
  assert.deepEqual(led.open.map((x) => x.c), ['PTS-EEEEEEEEEEEE']);
});

test('ledger: an order placed just before the code ran out is still held for a while', () => {
  const rec = { c: 'PTS-FFFFFFFFFFFF', p: 40, a: 8, t: NOW - 130 * 6e4, e: NOW - 10 * 6e4 };
  assert.equal(ledger([rec], [], new Map(), NOW).held, 40);
  assert.equal(ledger([rec], [], new Map(), NOW + 25 * 6e4).held, 0);
});

test('stored list survives bad data', () => {
  assert.deepEqual(parseRecords('not json'), []);
  assert.deepEqual(parseRecords('[{"c":"X","p":1,"t":1,"e":2},{"c":"PTS-GGGGGGGGGGGG","p":5,"a":1,"t":1,"e":2}]'), [{ c: 'PTS-GGGGGGGGGGGG', p: 5, a: 1, t: 1, e: 2 }]);
});

test('makeCode: holds points, makes one code, reuses it, and the balance drops only by what is held', async () => {
  const { st, run } = fakeStore([order('#1', 4000)]); // 1000 points
  const a = await makeCode('7', 1000, run, NOW);
  assert.equal(a.rupees, 200);
  assert.equal(a.points, 1000);
  assert.match(a.code, /^PTS-/);
  assert.equal(st.discounts.size, 1);
  const again = await makeCode('7', 1000, run, NOW + 6e4);
  assert.equal(again.code, a.code); // same cart, same code
  assert.equal(st.discounts.size, 1);
  const s2 = await spendState('7', run, NOW + 6e4);
  assert.equal(s2.free, 0);
  assert.equal(s2.led.held, 1000);
});

test('makeCode: a changed cart takes the old code back and makes a new one', async () => {
  const { st, run } = fakeStore([order('#1', 4000)]);
  const a = await makeCode('7', 1000, run, NOW);
  const b = await makeCode('7', 600, run, NOW + 6e4);
  assert.notEqual(a.code, b.code);
  assert.equal(b.rupees, 120);
  assert.equal(st.off.length, 1); // old one switched off in Shopify
  const s = await spendState('7', run, NOW + 2 * 6e4);
  assert.equal(s.led.held, 600);
  assert.equal(s.free, 400);
});

test('two requests at once cannot both take the same points', async () => {
  const { st, run } = fakeStore([order('#1', 4000)]);
  const [x, y] = await Promise.all([makeCode('7', 1000, run, NOW), makeCode('7', 1000, run, NOW)]);
  assert.equal(x.code, y.code);
  assert.equal(st.discounts.size, 1);
});

test('a second server writing at the same time is stopped by the digest', async () => {
  const { st, run } = fakeStore([order('#1', 4000)]);
  // the other server writes between our read and our write
  let first = true;
  const racing = async (q, v) => {
    if (first && q.includes('metafieldsSet')) { first = false; st.digest = 'other'; st.meta = '[]'; }
    return run(q, v);
  };
  const r = await makeCode('8', 1000, racing, NOW);
  assert.equal(r.error, 'busy');
  assert.equal(st.discounts.size, 0);
});

test('points come off for good once an order uses the code, and come back if it is cancelled', async () => {
  const o1 = order('#1', 4000);
  const { st, run } = fakeStore([o1]);
  const a = await makeCode('7', 1000, run, NOW);
  // order placed with the code, after the code ran out
  const placed = { ...order('#2', 800), processedAt: new Date(NOW).toISOString(), fulfillments: [], displayFulfillmentStatus: 'UNFULFILLED', displayFinancialStatus: 'PENDING', discountCodes: [a.code] };
  st.orders = [placed, o1];
  st.discounts.get(a.code).uses = 1;
  let s = await spendState('7', run, NOW + 5 * 3600e3);
  assert.equal(s.led.spent, 1000);
  assert.equal(s.free, 0);
  st.orders = [{ ...placed, cancelledAt: new Date(NOW + DAY).toISOString() }, o1];
  s = await spendState('7', run, NOW + 2 * DAY);
  assert.equal(s.led.spent, 0);
  assert.equal(s.free, 1000);
});

test('a code shared and used by someone else still counts as spent', async () => {
  const { st, run } = fakeStore([order('#1', 4000)]);
  const a = await makeCode('7', 1000, run, NOW);
  st.discounts.get(a.code).uses = 1; // used on an order that isn't this shopper's
  const s = await spendState('7', run, NOW + 5 * 3600e3);
  assert.equal(s.led.spent, 1000);
  assert.equal(s.free, 0);
});

test('an unused code gives its points back after it runs out', async () => {
  const { run } = fakeStore([order('#1', 4000)]);
  await makeCode('7', 1000, run, NOW);
  const s = await spendState('7', run, NOW + 3 * 3600e3);
  assert.equal(s.led.held, 0);
  assert.equal(s.free, 1000);
});

test('releaseCodes frees the points at once and switches the code off', async () => {
  const { st, run } = fakeStore([order('#1', 4000)]);
  await makeCode('7', 1000, run, NOW);
  assert.deepEqual(await releaseCodes('7', run, NOW + 6e4), { ok: true });
  assert.equal(st.off.length, 1);
  const s = await spendState('7', run, NOW + 2 * 6e4);
  assert.equal(s.free, 1000);
});

test('no code under ₹499 or with no points; a failed code gives the points back', async () => {
  const { st, run } = fakeStore([order('#1', 4000)]);
  assert.equal((await makeCode('7', 400, run, NOW)).error, 'minOrder');
  const none = fakeStore([]);
  assert.equal((await makeCode('7', 1000, none.run, NOW)).error, 'noPoints');
  const bad = fakeStore([order('#1', 4000)], { failCreate: true });
  await assert.rejects(() => makeCode('7', 1000, bad.run, NOW));
  const s = await spendState('7', bad.run, NOW + 6e4);
  assert.equal(s.free, 1000);
  assert.equal(st.discounts.size, 0);
});

import { pointsFrom, isCod } from '../lib/points.js';
test('only prepaid orders earn points: COD, part-COD and COD later marked paid earn none', () => {
  const pre = order('#P', 1000, { paymentGatewayNames: ['Razorpay Secure (UPI, Cards, Wallets, NetBanking)'] });
  const cod = order('#C', 1000, { paymentGatewayNames: ['Cash on Delivery (COD)'], displayFinancialStatus: 'PENDING' });
  const codPaid = order('#CP', 1000, { paymentGatewayNames: ['Cash on Delivery (COD)'], displayFinancialStatus: 'PAID' });
  const part = order('#PC', 1000, { paymentGatewayNames: ['Razorpay Secure', 'Cash on Delivery (COD)'], displayFinancialStatus: 'PARTIALLY_PAID' });
  assert.equal(isCod(cod), true);
  assert.equal(isCod(pre), false);
  assert.equal(isCod({ paymentGatewayNames: ['cod'] }), true);
  const p = pointsFrom([pre, cod, codPaid, part], NOW);
  assert.equal(p.balance, 250);
  assert.deepEqual(p.history.map((h) => h.title), ['Order #P']);
});

test('a COD-only shopper has no points to spend', async () => {
  const { run } = fakeStore([order('#C', 4000, { paymentGatewayNames: ['Cash on Delivery (COD)'] })]);
  assert.equal((await makeCode('7', 1000, run, NOW)).error, 'noPoints');
});
