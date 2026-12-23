// Run with: node --test server/test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pointsFrom } from '../lib/points.js';
import { addressIn } from '../api/me.js';
import { ticketMail, ISSUES } from '../api/support.js';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const o = (name, at, total, fin, ful, delivered, cancelled) => ({
  name, processedAt: at, cancelledAt: cancelled || null, displayFinancialStatus: fin, displayFulfillmentStatus: ful,
  currentTotalPriceSet: { shopMoney: { amount: String(total) } }, fulfillments: delivered ? [{ deliveredAt: delivered }] : [],
});

test('points: delivered, pending, expired and voided orders', () => {
  const p = pointsFrom([
    o('#1', '2026-12-01T10:00:00Z', 800, 'PAID', 'FULFILLED', '2026-12-05T10:00:00Z'),
    o('#2', '2026-12-15T10:00:00Z', 999, 'PENDING', 'UNFULFILLED'),
    o('#3', '2025-01-01T10:00:00Z', 400, 'PAID', 'FULFILLED', '2025-01-05T10:00:00Z'),
    o('#4', '2026-12-10T10:00:00Z', 500, 'VOIDED', 'UNFULFILLED'),
  ], NOW);
  assert.equal(p.balance, 200);
  assert.equal(p.pending, 249);
  assert.equal(p.value, 40);
  assert.deepEqual(p.history.map((h) => [h.title, h.status]), [['Order #1', 'ok'], ['Order #2', 'wait'], ['Order #3', 'expired']]);
});

test('points: an old unpaid order is not shown as on the way', () => {
  const p = pointsFrom([o('#5', '2025-06-01T10:00:00Z', 999, 'PENDING', 'UNFULFILLED')], NOW);
  assert.equal(p.pending, 0);
  assert.equal(p.balance, 0);
});

test('address: a good Indian address is cleaned', () => {
  const r = addressIn({ firstName: ' Asha ', phone: '098765 43210', address1: '12 MG Road', city: 'Delhi', provinceCode: 'dl', zip: '110020' });
  assert.equal(r.address.phone, '+919876543210');
  assert.equal(r.address.provinceCode, 'DL');
  assert.equal(r.address.countryCode, 'IN');
  assert.equal(r.address.firstName, 'Asha');
});

test('address: each bad field is named', () => {
  const ok = { firstName: 'A', phone: '9876543210', address1: '12 MG Road', city: 'Delhi', provinceCode: 'DL', zip: '110020' };
  assert.equal(addressIn({ ...ok, firstName: '' }).error, 'name');
  assert.equal(addressIn({ ...ok, phone: '12345' }).error, 'phone');
  assert.equal(addressIn({ ...ok, address1: 'abc' }).error, 'address1');
  assert.equal(addressIn({ ...ok, provinceCode: 'XX' }).error, 'state');
  assert.equal(addressIn({ ...ok, zip: '012345' }).error, 'zip');
  assert.equal(addressIn(null).error, 'address');
});

test('ticket mail carries the order and the customer, and escapes their words', () => {
  const m = ticketMail({
    id: 'T261217-abc123', issue: ISSUES.damaged, details: 'Box was <b>broken</b>',
    customer: { name: 'Asha', email: 'a@example.com', phone: '+919876543210' },
    order: { name: '#MS1054', placed: '5 Dec 2026', total: '₹999', payment: 'Paid', status: 'Delivered', items: [{ name: 'Lamp', qty: 1, price: '₹999' }] },
    photos: 1, test: true,
  });
  assert.match(m.subject, /\[TEST\]/);
  assert.match(m.subject, /#MS1054/);
  assert.match(m.text, /a@example\.com/);
  assert.ok(!m.html.includes('<b>broken</b>'));
  assert.match(m.html, /&lt;b&gt;broken/);
});

import { okReturn } from '../lib/ret.js';
test('sign-in return address: the app, or Expo Go on Expo\'s own host only', () => {
  assert.equal(okReturn('maxsmile://auth'), 'maxsmile://auth');
  assert.equal(okReturn('exp://u.expo.dev/abc/group/def/--/auth'), 'exp://u.expo.dev/abc/group/def/--/auth');
  assert.equal(okReturn('exp://evil.host/--/auth'), '');
  assert.equal(okReturn('https://evil.host'), '');
});
