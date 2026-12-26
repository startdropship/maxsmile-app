// Points at checkout: makes a one-time Shopify discount code worth the shopper's points.
// POST { total }  -> { code, rupees, points, expiresAt, available }   (total: cart total in rupees, after offers)
// DELETE          -> { ok: true }   takes back any open code, so its points are free again
// The balance is checked again here from the shopper's own orders; the app's number is never trusted.
// Needs the store app's write_discounts permission. Off until POINTS_SPEND=on is set.
import { bodyOf, env, json, sessionOf, tooMany } from '../lib/util.js';
import { admin } from '../lib/shopify.js';
import { pointsFrom } from '../lib/points.js';
import { SPEND, available, discountInput, ledger, newCode, parseRecords, plan, unresolved } from '../lib/pointsSpend.js';

const ORDERS = 'orders(first:100,sortKey:PROCESSED_AT,reverse:true){nodes{name processedAt cancelledAt discountCodes paymentGatewayNames displayFinancialStatus displayFulfillmentStatus currentTotalPriceSet{shopMoney{amount}} fulfillments(first:5){deliveredAt}}}';
const READ = `query($id:ID!){customer(id:$id){id ${ORDERS} metafield(namespace:"${SPEND.ns}",key:"${SPEND.key}"){value compareDigest}}}`;
const SET = 'mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){metafields{id} userErrors{field message code}}}';
const CREATE = 'mutation($d:DiscountCodeBasicInput!){discountCodeBasicCreate(basicCodeDiscount:$d){codeDiscountNode{id} userErrors{field message code}}}';
const OFF = 'mutation($id:ID!){discountCodeDeactivate(id:$id){userErrors{field message}}}';

const on = () => /^on$/i.test(env('POINTS_SPEND', false));

// One request at a time per shopper in this server; the metafield's digest guards across servers.
const locks = new Map();
async function oneAtATime(key, fn) {
  const prev = locks.get(key) || Promise.resolve();
  let done;
  const mine = new Promise((r) => (done = r));
  locks.set(key, prev.then(() => mine));
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    done();
    if (locks.get(key) === mine) locks.delete(key);
  }
}

/** Reads the shopper's orders and points codes, and works out the state. */
export async function spendState(cid, run = admin, now = Date.now()) {
  const gid = `gid://shopify/Customer/${cid}`;
  const d = await run(READ, { id: gid });
  const c = d && d.customer;
  if (!c) return null;
  const orders = (c.orders && c.orders.nodes) || [];
  const records = parseRecords(c.metafield && c.metafield.value);
  const ask = unresolved(records, orders, now).slice(0, 25);
  const uses = new Map();
  if (ask.length) {
    const q = `{${ask.map((code, i) => `u${i}:codeDiscountNodeByCode(code:${JSON.stringify(code)}){codeDiscount{...on DiscountCodeBasic{asyncUsageCount}}}`).join(' ')}}`;
    const u = await run(q, {});
    ask.forEach((code, i) => {
      const n = u && u[`u${i}`] && u[`u${i}`].codeDiscount;
      uses.set(code, n ? Number(n.asyncUsageCount) || 0 : 0);
    });
  }
  const earned = pointsFrom(orders, now);
  const led = ledger(records, orders, uses, now);
  return { gid, orders, records, digest: c.metafield ? c.metafield.compareDigest : null, earned, led, free: available(earned.balance, led) };
}

async function save(run, gid, list, digest) {
  const r = await run(SET, { m: [{ ownerId: gid, namespace: SPEND.ns, key: SPEND.key, type: 'json', value: JSON.stringify(list), compareDigest: digest }] });
  const errs = (r && r.metafieldsSet && r.metafieldsSet.userErrors) || [];
  if (errs.length) throw Object.assign(new Error('metafield ' + JSON.stringify(errs).slice(0, 200)), { busy: errs.some((e) => /digest|stale|conflict/i.test(`${e.code} ${e.message}`)) });
}

async function takeBack(run, codes) {
  for (const code of codes) {
    try {
      const d = await run(`{n:codeDiscountNodeByCode(code:${JSON.stringify(code)}){id}}`, {});
      if (d && d.n && d.n.id) await run(OFF, { id: d.n.id });
    } catch (e) {
      console.error('points takeBack ' + String(e).slice(0, 160));
    }
  }
}

/** The work of POST, without the web parts, so it can be tested with a pretend store. */
export async function makeCode(cid, total, run = admin, now = Date.now(), customerOnly = false) {
  return oneAtATime('pts:' + cid, async () => {
    const st = await spendState(cid, run, now);
    if (!st) return { error: 'signedOut', status: 401 };
    // An open code from before: reused when it is worth the same, otherwise taken back first.
    const freeWithOpen = st.free + st.led.open.reduce((a, r) => a + r.p, 0);
    const want = plan(freeWithOpen, total);
    const same = st.led.open.find((r) => r.a === want.rupees && r.p === want.points);
    if (same) return { code: same.c, rupees: same.a, points: same.p, expiresAt: new Date(same.e).toISOString(), available: freeWithOpen };
    if (!want.points) {
      if (st.led.open.length) {
        await save(run, st.gid, st.led.keep.map((r) => (st.led.open.includes(r) ? { ...r, x: now } : r)), st.digest);
        await takeBack(run, st.led.open.map((r) => r.c));
      }
      return { error: Number(total) < SPEND.minOrder ? 'minOrder' : 'noPoints', status: 409, available: freeWithOpen };
    }
    const code = newCode();
    const rec = { c: code, p: want.points, a: want.rupees, t: now, e: now + SPEND.holdMinutes * 6e4 };
    const old = st.led.open.map((r) => r.c);
    const list = st.led.keep.map((r) => (old.includes(r.c) ? { ...r, x: now } : r)).concat(rec).slice(-SPEND.maxRecords);
    // Hold the points first (the digest makes a second, parallel request fail here), then make the code.
    try {
      await save(run, st.gid, list, st.digest);
    } catch (e) {
      if (e.busy) return { error: 'busy', status: 409 };
      throw e;
    }
    if (old.length) await takeBack(run, old);
    const made = await run(CREATE, { d: discountInput(code, want.rupees, st.gid, now, customerOnly) });
    const errs = (made && made.discountCodeBasicCreate && made.discountCodeBasicCreate.userErrors) || [];
    if (errs.length || !(made && made.discountCodeBasicCreate && made.discountCodeBasicCreate.codeDiscountNode)) {
      // give the points back: mark the record taken back
      try {
        const again = await spendState(cid, run, now);
        if (again) await save(run, again.gid, again.records.map((r) => (r.c === code ? { ...r, x: now } : r)), again.digest);
      } catch {}
      throw new Error('discount ' + JSON.stringify(errs).slice(0, 200));
    }
    return { code, rupees: want.rupees, points: want.points, expiresAt: new Date(rec.e).toISOString(), available: freeWithOpen };
  });
}

export async function releaseCodes(cid, run = admin, now = Date.now()) {
  return oneAtATime('pts:' + cid, async () => {
    const st = await spendState(cid, run, now);
    if (!st) return { error: 'signedOut', status: 401 };
    if (!st.led.open.length) return { ok: true };
    const open = st.led.open.map((r) => r.c);
    await save(run, st.gid, st.led.keep.map((r) => (open.includes(r.c) ? { ...r, x: now } : r)), st.digest);
    await takeBack(run, open);
    return { ok: true };
  });
}

export async function POST(req) {
  if (!on()) return json({ error: 'off' }, 503);
  const s = sessionOf(req);
  if (!s) return json({ error: 'signedOut' }, 401);
  if (tooMany('ptc:' + s.c, 20, 36e5)) return json({ error: 'wait' }, 429);
  const b = await bodyOf(req, 500);
  const total = b && Number(b.total);
  if (!Number.isFinite(total) || total <= 0 || total > 500000) return json({ error: 'bad' }, 400);
  try {
    const r = await makeCode(s.c, total, admin, Date.now(), /^on$/i.test(env('POINTS_CUSTOMER_ONLY', false)));
    return json(r, r.status || 200);
  } catch (e) {
    console.error('points-code ' + String(e).slice(0, 300));
    return json({ error: 'store' }, 502);
  }
}

export async function DELETE(req) {
  if (!on()) return json({ error: 'off' }, 503);
  const s = sessionOf(req);
  if (!s) return json({ error: 'signedOut' }, 401);
  if (tooMany('ptd:' + s.c, 30, 36e5)) return json({ error: 'wait' }, 429);
  try {
    const r = await releaseCodes(s.c);
    return json(r, r.status || 200);
  } catch (e) {
    console.error('points-release ' + String(e).slice(0, 300));
    return json({ error: 'store' }, 502);
  }
}
