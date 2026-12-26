// Sales and orders for the Overview, read from Shopify's own orders and kept in small totals on the
// host's disk. No name, phone, address or e-mail is asked for or kept.
//
// The sums follow Shopify's reports (checked against them, 26 Dec 2026):
//   sales     = order totals on the day they were placed, less what was cancelled or returned that day
//   average   = goods after discounts, without GST and delivery, divided by orders
//
// Two stores: the last 120 days order by order (orders.json, so a late cancellation or return still
// lands on its day), and everything older as totals for each hour and day (history.json).
import { Readable } from 'node:stream';
import readline from 'node:readline';
import { admin } from './shop.js';
import { loadOrders, saveOrders, loadHistory, saveHistory, campaignNames } from './data.js';
import { sources } from './sources.js';

const IST = 5.5 * 3600e3, HOUR = 36e5, DAY = 864e5, KEEP = 120, STEP = 14;
export const dayOf = (t) => new Date(+new Date(t) + IST).toISOString().slice(0, 10);
export const startOf = (d) => Date.parse(d + 'T00:00:00+05:30');
const dayStart = (t) => Math.floor((t + IST) / DAY) * DAY - IST;
const iso = (t) => new Date(t).toISOString().slice(0, 19) + 'Z';
const amt = (x) => Number((x && x.shopMoney && x.shopMoney.amount) || 0);
const r2 = (n) => Math.round(n * 100) / 100;

const LINE = 'sum: discountedTotalSet(withCodeDiscounts:true) { shopMoney { amount } }';
const F = `id createdAt updatedAt cancelledAt test discountCodes paymentGatewayNames customAttributes { key value }
  tot: totalPriceSet { shopMoney { amount } } cur: currentTotalPriceSet { shopMoney { amount } }
  ship: totalShippingPriceSet { shopMoney { amount } } tax: totalTaxSet { shopMoney { amount } } off: totalDiscountsSet { shopMoney { amount } }
  got: totalReceivedSet { shopMoney { amount } } due: totalOutstandingSet { shopMoney { amount } } refunds { createdAt }`;
const Q = `query($q:String!,$after:String){ orders(first:50, after:$after, query:$q, sortKey:UPDATED_AT){ pageInfo{ hasNextPage endCursor } nodes { ${F} lineItems(first:8) { nodes { title quantity ${LINE} product { id } } } } } }`;
const BULK = (q) => `{ orders(query:${JSON.stringify(q)}) { edges { node { ${F} lineItems { edges { node { title quantity ${LINE} product { id } } } } } } } }`;

// ----- offers in plain words -----
export const NOTES = {
  'First order offer': 'The discount on a first order',
  'Paid online': 'The discount for paying online, not cash on delivery',
  'UPI code': 'The UPI code at checkout',
  'Buy 2, get 15% off': '',
  'Buy 4, pay for 3': '',
  'Google Shopping price': 'A lower price shown in Google Shopping ads. A code for one shopper, for one hour',
  'App first order': 'The first order discount inside the app',
  'Codes for one shopper': 'One-time codes sent to a single person',
};
// One plain name for each offer, however checkout wrote it down.
export function codeName(c) {
  const k = String(c || '').trim();
  if (/^APP50/i.test(k)) return 'App first order';
  if (/^first ?order$/i.test(k)) return 'First order offer';
  if (/^prepaid ?discount$/i.test(k)) return 'Paid online';
  if (/^upi$/i.test(k)) return 'UPI code';
  if (/^buy ?2 ?get ?15/i.test(k)) return 'Buy 2, get 15% off';
  if (/^buy ?3 ?get ?(4|1)/i.test(k)) return 'Buy 4, pay for 3';
  if (/^GSF-/i.test(k)) return 'Google Shopping price';
  if (/^(WELCOME10|COMEBACK10)$/i.test(k)) return 'Other codes';
  if (/^MS\d{4,}$/i.test(k) || /^[A-Z]{2,6}(?:-[A-Z]{2,6})?-(?=[A-Z0-9]*\d)[A-Z0-9]{6,}$/i.test(k)) return 'Codes for one shopper';
  return k.slice(0, 30);
}
// Checkout writes only one name on an order, even when the discount for paying online was added on
// top (₹95 = ₹20 first order + ₹75 paid online). On the days that discount ran, its own amount is
// known from orders that had nothing else, so it is taken out and shown on its own line.
export function offersOf(orders) {
  const seen = {}, usual = {};
  for (const o of orders) for (const c of o.c) if (Array.isArray(c) && c[0] === 'Paid online' && c[1] > 0) { const m = seen[dayOf(o.t)] = seen[dayOf(o.t)] || {}; m[c[1]] = (m[c[1]] || 0) + 1; }
  for (const d in seen) usual[d] = Number(Object.entries(seen[d]).sort((a, b) => b[1] - a[1])[0][0]);
  return (o) => {
    const list = o.c.map((c) => (Array.isArray(c) ? c : [codeName(c), 0]));
    const p = usual[dayOf(o.t)];
    if (o.o && p && list.length === 1 && list[0][0] !== 'Paid online' && list[0][1] > p) return [[list[0][0], r2(list[0][1] - p)], ['Paid online', p]];
    return list;
  };
}
// The app marks its orders with utm_source; its first-order codes start with APP50.
export function fromApp(o) {
  const src = (o.customAttributes || []).find((a) => a.key === 'utm_source');
  return (!!src && src.value === 'maxsmile_app') || (o.discountCodes || []).some((c) => /^APP50/i.test(c));
}
// How an order was paid, from Shopify's own payment names: 1 paid online, 2 a part online and the rest in
// cash on delivery, 0 cash on delivery. A cash order stays a cash order after the cash has come in.
export function payOf(o) {
  const g = o.paymentGatewayNames || [], cash = g.some((x) => /cash|cod|manual/i.test(x)), online = g.some((x) => !/cash|cod|manual/i.test(x));
  return online ? (cash ? 2 : 1) : 0;
}
// What brought the visit that ended in this order: 'source|medium|campaign|click', from the link the shopper
// came in on. Only that. The link itself, click numbers and addresses on it are never kept.
export function cameFrom(o) {
  if (fromApp(o)) return 'app|||';
  const at = Object.fromEntries((o.customAttributes || []).map((a) => [a.key, a.value || '']));
  let q; try { q = new URL(at.landing_page_url || '', 'https://x').searchParams; } catch { q = new URLSearchParams(); }
  const say = (k, n) => { const v = String(at[k] || q.get(k) || '').replace(/[|\s]+/g, ' ').trim(); return /@|\d{10}/.test(v) && k !== 'utm_campaign' ? '' : v.slice(0, n); };
  const click = ['gclid', 'gbraid', 'wbraid', 'gad_source', 'gad_campaignid'].some((k) => q.has(k)) ? 'g' : q.has('fbclid') ? 'f' : q.has('msclkid') ? 'b' : at.landing_page_url ? '' : 'x';
  const camp = say('utm_campaign', 90) || (/^\d{4,20}$/.test(q.get('gad_campaignid') || '') ? '#' + q.get('gad_campaignid') : '');
  return [say('utm_source', 40).toLowerCase(), say('utm_medium', 30).toLowerCase(), camp.includes('@') ? '' : camp, click].join('|');
}
export function shrink(o) {
  const tot = amt(o.tot), back = r2(tot - amt(o.cur)), off = amt(o.off);
  const at = o.cancelledAt || (o.refunds && o.refunds.length ? o.refunds[o.refunds.length - 1].createdAt : null) || o.updatedAt;
  const pay = payOf(o);
  const names = [...new Set((o.discountCodes || []).map(codeName))];
  return {
    t: Date.parse(o.createdAt), s: tot, g: r2(tot - amt(o.ship) - amt(o.tax)), a: fromApp(o) ? 1 : 0,
    ...(pay ? { o: pay } : {}), r: amt(o.got), ...(amt(o.due) > 0 ? { d: amt(o.due) } : {}),
    ...(back > 0 ? { b: back, bt: Date.parse(at) } : {}),
    u: cameFrom(o),
    c: names.map((n) => [n, r2(off / names.length)]),
    p: ((o.lineItems && o.lineItems.nodes) || []).filter((l) => l.product).slice(0, 8).map((l) => [Number(l.product.id.split('/').pop()), l.quantity, l.title.slice(0, 90), amt(l.sum)]),
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const pace = { page: 2500, poll: 3000, rest: 300 };
async function patient(f) {
  for (let i = 0; ; i++) {
    try { return await f(); } catch (e) {
      if (i >= 6 || !/throttled/i.test(e.message)) throw e;
      await wait(pace.page);
    }
  }
}
// Shopify prepares a long read as one file: far fewer calls than page by page. It only reads.
async function bulk(from, to, keepOp) {
  let id = keepOp && keepOp.get();
  if (!id) {
    const d = await patient(() => admin('mutation($q:String!){ bulkOperationRunQuery(query:$q){ bulkOperation { id } userErrors { message } } }', { q: BULK(`created_at:>='${iso(from)}' AND created_at:<'${iso(to)}'`) }));
    const r = d.bulkOperationRunQuery;
    if (!r.bulkOperation) console.error('bulk', JSON.stringify(r).slice(0, 300));
    if (!r.bulkOperation) throw new Error('Shopify could not start reading older orders: ' + r.userErrors.map((e) => e.message).join('; '));
    id = r.bulkOperation.id;
    if (keepOp) keepOp.set(id);
  }
  for (let i = 0; ; i++) {
    const n = (await patient(() => admin('query($id:ID!){ node(id:$id){ ... on BulkOperation { status errorCode objectCount url } } }', { id }))).node;
    if (i % 20 === 0) console.log('reading orders', iso(from), n && n.status, n && n.objectCount);
    if (n && n.status === 'COMPLETED') { if (keepOp) keepOp.set(''); return n.url ? lines(n.url) : []; }
    if (!n || /FAILED|CANCEL|EXPIRED/.test(n.status) || i > 1200) { if (keepOp) keepOp.set(''); throw new Error(`Shopify stopped reading older orders (${(n && (n.errorCode || n.status)) || 'gone'}).`); }
    await wait(pace.poll);
  }
}
// The same read page by page, for when Shopify will not prepare the file. Slower, but it needs nothing more.
async function pages(from, to) {
  const out = []; let after = null;
  for (;;) {
    const o = (await patient(() => admin(Q.replace('UPDATED_AT', 'CREATED_AT'), { q: `created_at:>='${iso(from)}' AND created_at:<'${iso(to)}'`, after }))).orders;
    for (const n of o.nodes) if (!n.test) out.push([n.id.split('/').pop(), shrink(n)]);
    if (!o.pageInfo.hasNextPage) return out;
    after = o.pageInfo.endCursor;
    await wait(pace.rest);
  }
}
let noFile = false;
async function read(from, to, keepOp) {
  if (!noFile) try { return await bulk(from, to, keepOp); } catch (e) { if (!/permission|could not start/i.test(e.message)) throw e; noFile = true; }
  return pages(from, to);
}
async function lines(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Shopify's file of older orders did not open (${r.status}).`);
  const orders = new Map(), items = [];
  for await (const l of readline.createInterface({ input: Readable.fromWeb(r.body), crlfDelay: Infinity })) {
    if (!l) continue;
    const x = JSON.parse(l);
    if (x.__parentId) items.push(x); else orders.set(x.id, { ...x, lineItems: { nodes: [] } });
  }
  for (const i of items) { const o = orders.get(i.__parentId); if (o) o.lineItems.nodes.push(i); }
  return [...orders.values()].filter((o) => !o.test).map((o) => [o.id.split('/').pop(), shrink(o)]);
}

let job = null, oldJob = null, again = 0;
export const state = { error: '', old: '' };
export function refresh(now = Date.now(), minAge = 4 * 60e3) {
  if (job) return job;
  const db = loadOrders(), ok = db.v === 3 && db.done;
  if (ok && now - db.synced < minAge) { older(); return Promise.resolve(); }
  job = (async () => {
    const floor = dayStart(now) - (KEEP - 1) * DAY;
    if (!ok) { // first run, or the older kind of file
      const hist = loadHistory();
      if (!hist.go || hist.go.floor !== floor) hist.go = { floor, at: now, op: '' }; // a restart picks up the same read
      const list = await read(floor, hist.go.at + 60e3, { get: () => hist.go.op, set: (v) => { hist.go.op = v; saveHistory(hist); } });
      saveOrders({ v: 3, orders: Object.fromEntries(list), synced: hist.go.at, done: true, from: floor });
      delete hist.go;
      if (!hist.to) { hist.to = floor; hist.from = floor; saveHistory(hist); }
    } else { // what was placed, cancelled or returned since the last time
      let after = null;
      const since = db.synced - 15 * 60e3, base = loadHistory().to || db.from;
      for (;;) {
        const o = (await patient(() => admin(Q, { q: `updated_at:>='${iso(since)}'`, after }))).orders;
        for (const n of o.nodes) if (!n.test && Date.parse(n.createdAt) >= base) db.orders[n.id.split('/').pop()] = shrink(n);
        if (!o.pageInfo.hasNextPage) break;
        after = o.pageInfo.endCursor;
      }
      fold(db, floor);
      db.from = floor; db.synced = now;
      saveOrders(db);
    }
    state.error = '';
  })().catch((e) => { state.error = e.message; console.error(new Date().toISOString(), 'orders', e.message); }).finally(() => { job = null; if (!state.error) older(); });
  return job;
}
export const busy = () => !!job;
export const reading = () => !!(job || oldJob);

// Orders that leave the 120 days become part of the totals for their day.
function fold(db, floor) {
  const hist = loadHistory();
  if (!hist.to || floor <= hist.to) return;
  const go = Object.values(db.orders).filter((o) => o.t < floor);
  put(hist, go.filter((o) => o.t >= hist.to));
  hist.to = floor;
  saveHistory(hist);
  for (const k of Object.keys(db.orders)) if (db.orders[k].t < floor) delete db.orders[k];
}
export function put(hist, list) {
  const offers = offersOf(list);
  for (const o of list) {
    const d = dayOf(o.t), h = Math.floor((o.t - startOf(d)) / HOUR), x = hist.days[d] = hist.days[d] || { h: {}, c: {}, p: {} };
    const k = h + (o.a ? 'a' : ''), c = x.h[k] = x.h[k] || [0, 0, 0];
    c[0]++; c[1] = r2(c[1] + o.s); c[2] = r2(c[2] + o.g);
    if (o.u != null) { const e = (x.u = x.u || {})[o.u] = x.u[o.u] || [0, 0]; e[0]++; e[1] = r2(e[1] + o.s); }
    for (const side of o.a ? ['y', 'ya'] : ['y']) { const y = (x[side] = x[side] || {})[o.o || 0] = x[side][o.o || 0] || [0, 0, 0, 0]; y[0]++; y[1] = r2(y[1] + o.s); y[2] = r2(y[2] + (o.r || 0)); y[3] = r2(y[3] + (o.d || 0)); }
    if (o.b) { const bk = Math.floor(o.bt / HOUR) + (o.a ? 'a' : ''); hist.backs[bk] = r2((hist.backs[bk] || 0) + o.b); }
    for (const side of o.a ? ['c', 'ca'] : ['c']) for (const [n, off] of offers(o)) { const e = (x[side] = x[side] || {})[n] = x[side][n] || [0, 0]; e[0]++; e[1] = r2(e[1] + off); }
    for (const side of o.a ? ['p', 'pa'] : ['p']) for (const [id, q, title, sum] of o.p) { const e = (x[side] = x[side] || {})[id] = x[side][id] || [0, 0]; e[0] += q; e[1] = r2(e[1] + (sum || 0)); hist.titles[id] = title; }
  }
}
// Everything before the 120 days, two weeks at a time, newest first, in the background. Stops at the store's first order.
export function older() {
  if (oldJob) return oldJob;
  const hist = loadHistory();
  if (!hist.to || (hist.done && hist.pay && hist.pay.at <= hist.pay.end) || Date.now() < again) return Promise.resolve();
  oldJob = (async () => {
    if (!hist.first) {
      const n = (await patient(() => admin('{ orders(first:1, sortKey:CREATED_AT){ nodes { createdAt } } }'))).orders.nodes[0];
      hist.first = n ? dayStart(Date.parse(n.createdAt)) : hist.to;
      saveHistory(hist);
    }
    if (!hist.pay) { hist.pay = { at: hist.to, end: hist.from }; saveHistory(hist); }
    while (hist.pay.at > hist.pay.end) { // totals kept before this did not say how orders were paid, or how much each product brought in
      const from = Math.max(hist.pay.end, hist.pay.at - STEP * DAY), one = { days: {}, backs: {}, titles: {} };
      put(one, (await read(from, hist.pay.at)).map((x) => x[1]));
      for (const d in one.days) if (hist.days[d]) for (const k of ['y', 'ya', 'p', 'pa', 'u']) if (one.days[d][k]) hist.days[d][k] = one.days[d][k];
      Object.assign(hist.titles, one.titles);
      hist.pay.at = from; saveHistory(hist);
    }
    while (hist.from > hist.first) {
      const from = Math.max(hist.first, hist.from - STEP * DAY);
      const list = await read(from, hist.from, { get: () => hist.op || '', set: (v) => { hist.op = v; saveHistory(hist); } });
      put(hist, list.map((x) => x[1]));
      hist.from = from;
      saveHistory(hist);
    }
    hist.done = true; saveHistory(hist); state.old = '';
  })().catch((e) => { state.old = e.message; console.error(new Date().toISOString(), 'older orders', e.message); again = Date.now() + 60e3; }).finally(() => { oldJob = null; });
  return oldJob;
}

const zero = () => ({ orders: 0, sales: 0, goods: 0, back: 0 });
const tidy = (x) => ({ orders: x.orders, sales: Math.round(x.sales), placed: Math.round(x.sales + x.back), back: Math.round(x.back), average: x.orders ? Math.round(x.goods / x.orders) : 0 });
const slim = (x) => ({ orders: x.orders, sales: Math.round(x.sales), avg: x.orders ? Math.round(x.goods / x.orders) : 0 });
const sum = (x) => ({ orders: x.app.orders + x.web.orders, sales: x.app.sales + x.web.sales, goods: x.app.goods + x.web.goods, back: x.app.back + x.web.back });
const top = (m, n) => [...m.values()].sort((a, b) => b.n - a.n || b.off - a.off || String(a.id || a.name).localeCompare(String(b.id || b.name))).slice(0, n);
const EMPTY = { days: {}, backs: {}, titles: {} };

// One range of whole days in India, `first` to `last`. If it reaches today it stops at `now`, and the days
// before are counted up to the same time of day.
export function range(all, first, last, now, hist = EMPTY) {
  const from = startOf(first), days = Math.round((startOf(last) - from) / DAY) + 1, back = days * DAY;
  const to = Math.min(from + back, now + 1), mk = () => ({ app: zero(), web: zero() });
  const cur = mk(), prev = mk();
  const by = days === 1 ? 'hour' : days <= 62 ? 'day' : days <= 190 ? 'week' : 'month';
  const bars = [], slot = new Map();
  if (by === 'hour') for (let h = 0; h < 24; h++) bars.push({ h, ...mk(), was: mk() });
  else for (let i = 0; i < days; i++) {
    const d = dayOf(from + i * DAY), lastBar = bars[bars.length - 1];
    if (by === 'day' || !lastBar || (by === 'week' ? i % 7 === 0 : d.slice(0, 7) !== lastBar.d.slice(0, 7))) bars.push({ d, e: d, ...mk(), was: mk() });
    bars[bars.length - 1].e = d; slot.set(d, bars[bars.length - 1]);
  }
  const cell = (t) => (by === 'hour' ? bars[Math.floor((t - from) / HOUR)] : slot.get(dayOf(t)));
  const plus = (t, w, n, s, g, b = 0) => {
    if (t >= from && t < to) for (const x of [cur, cell(t)]) { x[w].orders += n; x[w].sales += s; x[w].goods += g; x[w].back += b; }
    else if (t >= from - back && t < from) { // the days before: whole on the graph, up to the same time in the totals
      const c = cell(t + back).was[w]; c.orders += n; c.sales += s; c.goods += g;
      if (t < to - back) { prev[w].orders += n; prev[w].sales += s; prev[w].goods += g; prev[w].back += b; }
    }
  };
  const codes = { app: new Map(), web: new Map(), all: new Map() }, prods = { app: new Map(), web: new Map(), all: new Map() };
  let sums = true; // false while some days in the range do not say yet what each product brought in
  const code = (s, n, c, off) => { const e = codes[s].get(n) || { name: n, note: NOTES[n] || '', n: 0, off: 0 }; e.n += c; e.off += off; codes[s].set(n, e); };
  const prod = (s, id, q, title, sum) => { if (sum == null) sums = false; const e = prods[s].get(id) || { id, title, n: 0, off: 0 }; e.n += q; e.off += sum || 0; prods[s].set(id, e); };
  const offers = offersOf(all), pay = { app: [], web: [], all: [] }; let payKnown = true;
  for (const s in pay) for (let k = 0; k < 3; k++) pay[s].push([0, 0, 0, 0]);
  const srcs = {}, src = (u, n, s) => { const e = srcs[u] = srcs[u] || [0, 0]; e[0] += n; e[1] += s; };
  const paid = (s, k, y, m = 1) => { for (let i = 0; i < 4; i++) pay[s][k][i] += m * (y[i] || 0); };
  for (const o of all) {
    const w = o.a ? 'app' : 'web';
    plus(o.t, w, 1, o.s, o.g);
    if (o.b) plus(o.bt, w, 0, -o.b, 0, o.b);
    if (o.t < from || o.t >= to) continue;
    if (o.u != null) src(o.u, 1, o.s);
    if (o.r == null) payKnown = false; // read before this was kept
    for (const s of [w, 'all']) paid(s, o.o || 0, [1, o.s, o.r, o.d]);
    for (const s of [w, 'all']) { for (const [n, off] of offers(o)) code(s, n, 1, off); for (const [id, q, title, sum] of o.p) prod(s, id, q, title, sum); }
  }
  for (let t = from - back; t < to; t += DAY) {
    const x = hist.days[dayOf(t)];
    if (!x) continue;
    for (const [k, [n, s, g]] of Object.entries(x.h)) plus(t + parseInt(k, 10) * HOUR, k.endsWith('a') ? 'app' : 'web', n, s, g);
    if (t < from) continue;
    if (!x.y) payKnown = false;
    for (const [u, [n, s]] of Object.entries(x.u || {})) src(u, n, s);
    for (const [s, y, m] of [['all', x.y, 1], ['web', x.y, 1], ['app', x.ya, 1], ['web', x.ya, -1]]) for (const k in y || {}) paid(s, k, y[k], m);
    for (const [s, c, p, m] of [['all', x.c, x.p, 1], ['web', x.c, x.p, 1], ['app', x.ca, x.pa, 1], ['web', x.ca, x.pa, -1]]) {
      for (const [n, [q, off]] of Object.entries(c || {})) code(s, n, m * q, m * off);
      for (const [id, v] of Object.entries(p || {})) { const [q, sum] = Array.isArray(v) ? v : [v]; prod(s, Number(id), m * q, hist.titles[id], sum == null ? null : m * sum); }
    }
  }
  for (const [k, b] of Object.entries(hist.backs)) plus(parseInt(k, 10) * HOUR, k.endsWith('a') ? 'app' : 'web', 0, -b, 0, b);
  const offs = (m, k) => top(new Map([...m].filter(([, x]) => x.n > 0)), k).map((x) => ({ ...x, off: Math.round(x.off) }));
  const goods = (m) => offs(m, 50).map(({ off, ...x }) => ({ ...x, sum: sums ? off : null }));
  // Orders as they were placed. `got` is what Shopify shows as received, `due` what is still to come;
  // `part` is how many of the cash orders paid something online first.
  const some = (...l) => { const t = (i) => Math.round(l.reduce((n, x) => n + x[i], 0)); return { orders: t(0), sales: t(1), got: t(2), due: t(3) }; };
  const paidAs = (p) => ({ online: some(p[1]), cod: { ...some(p[0], p[2]), part: Math.round(p[2][0]) } });
  return {
    from: first, to: last, days, by,
    sources: payKnown ? sources(srcs, campaignNames()) : null,
    pay: payKnown ? { app: paidAs(pay.app), web: paidAs(pay.web), all: paidAs(pay.all) } : null,
    now: { app: tidy(cur.app), web: tidy(cur.web), all: tidy(sum(cur)) }, before: { app: tidy(prev.app), web: tidy(prev.web), all: tidy(sum(prev)) },
    // `later` marks hours and days that have not come yet, so a graph can leave them empty instead of drawing zero.
    bars: bars.map(({ h, d, e, app, web, was }) => ({ ...(d ? { d, ...(e !== d ? { e } : {}) } : { h }), app: slim(app), web: slim(web), avg: tidy(sum({ app, web })).average, was: { app: slim(was.app), web: slim(was.web), avg: tidy(sum(was)).average }, ...((d ? startOf(d) : from + h * HOUR) > now ? { later: true } : {}) })),
    codes: { app: offs(codes.app, 12), web: offs(codes.web, 12), all: offs(codes.all, 12) }, products: { app: goods(prods.app), web: goods(prods.web), all: goods(prods.all) },
  };
}

export const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(startOf(d)) && dayOf(startOf(d)) === d;
// The three quick ranges, and any range the calendar asks for.
export function overview(now = Date.now(), ask = null) {
  const db = loadOrders(), hist = loadHistory(), all = Object.values(db.orders), today = dayOf(now);
  const covered = db.done ? (hist.to ? hist.from : db.from) : Infinity;
  const make = (first, last) => {
    const from = startOf(first), len = startOf(last) - from + DAY;
    if (from < covered) return null;
    const r = range(all, first, last, now, db.v >= 2 ? hist : EMPTY);
    if (from - len < Math.max(covered, hist.first || 0)) r.before = null; // nothing whole to compare with
    return r;
  };
  const ranges = {};
  for (const d of [1, 7, 28]) ranges[d] = make(dayOf(dayStart(now) - (d - 1) * DAY), today);
  const min = hist.first || (isFinite(covered) ? covered : 0);
  let asked = null;
  if (ask && isDay(ask.from) && isDay(ask.to)) {
    let [a, b] = [ask.from, ask.to].sort();
    if (b > today) b = today;
    if (min && startOf(a) < min) a = dayOf(min);
    asked = a <= b ? { from: a, to: b, range: make(a, b) } : { from: ask.from, to: ask.to, range: null, none: true };
  }
  return {
    ranges, asked, today, min: min ? dayOf(min) : '', back: isFinite(covered) ? dayOf(covered) : '', oldDone: !!hist.done, oldError: state.old,
    synced: db.synced || 0, reading: !db.done, error: state.error, appEver: all.some((o) => o.a),
  };
}
