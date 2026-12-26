// Spending loyalty points at checkout.
//
// The server turns points into a one-time Shopify discount code for that many rupees. The checkout
// (Shiprocket's) applies Shopify codes made through the Admin API without any import: on 26 Dec a
// code another app made at 13:58 UTC was used on a checkout order at 14:07 UTC.
//
// Nothing about the balance is stored: it is worked out again from the shopper's orders each time
// (lib/points.js). What is stored is the list of codes made for points, on the shopper's own
// Shopify customer record (metafield maxsmile.points_codes). From that list and the orders:
//   - a code that is on one of the shopper's orders, not cancelled, is spent;
//   - a code on a cancelled order comes back;
//   - a code used on any order we can't see (shared, or older than the last 100 orders) is spent,
//     so a shared code never costs the store twice;
//   - an unused code that hasn't run out yet holds its points (so they can't be used twice);
//   - an unused code that ran out (or was taken back) gives its points back.
// Points come off only when an order is placed with the code; until then they are only held.
import crypto from 'node:crypto';
import { RULES } from './points.js';

export const SPEND = {
  minOrder: 499, // rupees, cart total after offers
  maxPct: 20, // of the cart total
  holdMinutes: 120, // how long a code stays open
  graceMinutes: 30, // an order placed just before expiry may reach Shopify a little later
  ns: 'maxsmile',
  key: 'points_codes',
  maxRecords: 60,
};
const DAY = 864e5;
const YEAR = RULES.expiryMonths * 30.5 * DAY;

const CODE = /^PTS-[A-Z2-9]{12}$/;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I

/** A new code nobody can guess: 12 characters from 32, about 60 bits. */
export function newCode(rand = crypto.randomBytes) {
  const b = rand(12);
  let s = '';
  for (let i = 0; i < 12; i++) s += ALPHABET[b[i] % 32];
  return 'PTS-' + s;
}

/** The stored list, checked field by field. r = { c: code, p: points, a: rupees, t: made, e: runs out, x?: taken back } */
export function parseRecords(value) {
  let list;
  try {
    list = JSON.parse(value || '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => r && CODE.test(r.c) && Number.isInteger(r.p) && r.p > 0 && Number.isFinite(r.t) && Number.isFinite(r.e))
    .map((r) => ({ c: r.c, p: r.p, a: Number(r.a) || 0, t: r.t, e: r.e, ...(Number.isFinite(r.x) ? { x: r.x } : {}) }))
    .slice(-SPEND.maxRecords);
}

/** Codes whose fate the orders don't show: their use count has to be asked of Shopify. */
export function unresolved(records, orders, now = Date.now()) {
  const seen = new Set();
  for (const o of orders || []) for (const c of o.discountCodes || []) seen.add(String(c).toUpperCase());
  return records.filter((r) => !seen.has(r.c) && now - r.t < YEAR).map((r) => r.c);
}

/**
 * records: the stored list; orders: [{ cancelledAt, discountCodes }]; uses: Map code -> times used.
 * Returns points spent and held, the codes still open, and the list to keep.
 */
export function ledger(records, orders, uses = new Map(), now = Date.now()) {
  const onOrder = new Map();
  for (const o of orders || []) {
    for (const raw of o.discountCodes || []) {
      const c = String(raw).toUpperCase();
      if (!o.cancelledAt) onOrder.set(c, 'ok');
      else if (!onOrder.has(c)) onOrder.set(c, 'cancelled');
    }
  }
  let spent = 0;
  let held = 0;
  const open = [];
  const keep = [];
  for (const r of records) {
    const st = onOrder.get(r.c);
    let state;
    if (st === 'ok') state = 'spent';
    else if (st === 'cancelled') state = 'back';
    else if ((uses.get(r.c) || 0) > 0) state = 'spent';
    else if (r.x) state = 'back';
    else if (now < r.e + SPEND.graceMinutes * 6e4) state = 'held';
    else state = 'back';
    // Points spent more than a year ago would have run out by now anyway (the oldest go first).
    if (state === 'spent' && now - r.t < YEAR) {
      spent += r.p;
      keep.push(r);
    } else if (state === 'held') {
      held += r.p;
      keep.push(r);
      if (!r.x && now < r.e) open.push(r);
    } else if (state === 'back' && now - r.t < 30 * DAY) keep.push(r); // kept a while for support
  }
  return { spent, held, open, keep };
}

/** Points the shopper can use now. */
export const available = (earned, led) => Math.max(0, (earned | 0) - led.spent - led.held);

/** How many points and rupees to use on a cart total (rupees, after offers). */
export function plan(points, total) {
  const t = Number(total);
  if (!Number.isFinite(t) || t < SPEND.minOrder || points <= 0) return { points: 0, rupees: 0 };
  const rupees = Math.floor(Math.min(points * RULES.pointValue, (t * SPEND.maxPct) / 100));
  if (rupees < 1) return { points: 0, rupees: 0 };
  return { points: Math.ceil(rupees / RULES.pointValue - 1e-9), rupees };
}

/** The Shopify discount for one code. */
export function discountInput(code, rupees, customerGid, now = Date.now(), customerOnly = false) {
  return {
    title: `Points ${String(customerGid).replace(/\D/g, '')} ${code}`,
    code,
    startsAt: new Date(now - 60e3).toISOString(),
    endsAt: new Date(now + SPEND.holdMinutes * 6e4).toISOString(),
    usageLimit: 1,
    appliesOncePerCustomer: true,
    context: customerOnly ? { customers: { add: [customerGid] } } : { all: 'ALL' },
    customerGets: { value: { discountAmount: { amount: String(rupees), appliesOnEachItem: false } }, items: { all: true } },
    minimumRequirement: { subtotal: { greaterThanOrEqualToSubtotal: String(SPEND.minOrder) } },
    combinesWith: { orderDiscounts: false, productDiscounts: true, shippingDiscounts: true },
    tags: ['points', 'app'],
  };
}
