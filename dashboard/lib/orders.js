// Sales and orders for the Overview, read from Shopify's own orders and kept in small totals on the
// host's disk. No name, phone, address or e-mail is asked for or kept.
//
// The sums follow Shopify's reports (checked against them, 23 Dec 2026):
//   sales     = order totals on the day they were placed, less what was cancelled or returned that day
//   average   = goods after discounts, without GST and delivery, divided by orders
import { admin } from './shop.js';
import { loadOrders, saveOrders } from './data.js';

const IST = 5.5 * 3600e3, DAY = 864e5, KEEP = 57;
export const dayOf = (t) => new Date(+new Date(t) + IST).toISOString().slice(0, 10);
const dayStart = (t) => Math.floor((t + IST) / DAY) * DAY - IST;
const amt = (x) => Number((x && x.shopMoney && x.shopMoney.amount) || 0);
const r2 = (n) => Math.round(n * 100) / 100;

const Q = `query($q:String!,$after:String,$s:OrderSortKeys!,$rev:Boolean!){ orders(first:50, after:$after, query:$q, sortKey:$s, reverse:$rev){ pageInfo{ hasNextPage endCursor } nodes {
  id createdAt updatedAt cancelledAt test discountCodes customAttributes { key value }
  tot: totalPriceSet { shopMoney { amount } } cur: currentTotalPriceSet { shopMoney { amount } }
  ship: totalShippingPriceSet { shopMoney { amount } } tax: totalTaxSet { shopMoney { amount } }
  refunds(first:10) { createdAt } lineItems(first:6) { nodes { title quantity product { id } } } } } }`;

// Codes that shoppers know, and one name for each family of one-time codes.
export function codeName(c) {
  const k = String(c || '').trim();
  if (/^APP50/i.test(k)) return 'App first order';
  if (/^(WELCOME10|COMEBACK10)$/i.test(k)) return 'Other codes';
  const one = /^([A-Z]{2,6}(?:-[A-Z]{2,6})?)-[A-Z0-9]{6,}$/i.exec(k);
  return one ? `${one[1].toUpperCase()} one-time codes` : k.slice(0, 30);
}
// The app marks its orders with utm_source; its first-order codes start with APP50.
export function fromApp(o) {
  const src = (o.customAttributes || []).find((a) => a.key === 'utm_source');
  return (!!src && src.value === 'maxsmile_app') || (o.discountCodes || []).some((c) => /^APP50/i.test(c));
}
export function shrink(o) {
  const tot = amt(o.tot), back = r2(tot - amt(o.cur));
  const at = o.cancelledAt || (o.refunds && o.refunds.length ? o.refunds[o.refunds.length - 1].createdAt : null) || o.updatedAt;
  return {
    t: Date.parse(o.createdAt), s: tot, g: r2(tot - amt(o.ship) - amt(o.tax)), a: fromApp(o) ? 1 : 0,
    ...(back > 0 ? { b: back, bt: Date.parse(at) } : {}),
    c: [...new Set((o.discountCodes || []).map(codeName))],
    p: ((o.lineItems && o.lineItems.nodes) || []).filter((l) => l.product).map((l) => [Number(l.product.id.split('/').pop()), l.quantity, l.title.slice(0, 90)]),
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function page(vars) {
  for (let i = 0; ; i++) {
    try { return (await admin(Q, vars)).orders; } catch (e) {
      if (i >= 6 || !/throttled/i.test(e.message)) throw e;
      await wait(2500);
    }
  }
}

let job = null;
export const state = { error: '' };
// First run: newest orders first, back to 57 days. Later runs: only what changed since the last one.
export function refresh(now = Date.now(), minAge = 4 * 60e3) {
  if (job) return job;
  const db = loadOrders();
  if (db.done && now - db.synced < minAge) return Promise.resolve();
  job = (async () => {
    const start = now, floor = dayStart(now) - (KEEP - 1) * DAY;
    const iso = (t) => new Date(t).toISOString().slice(0, 19) + 'Z';
    if (!db.done) {
      let after = null;
      const q = `created_at:>='${iso(floor)}'` + (db.from ? ` AND created_at:<='${iso(db.from)}'` : '');
      for (;;) {
        const o = await page({ q, after, s: 'CREATED_AT', rev: true });
        for (const n of o.nodes) if (!n.test) { const k = n.id.split('/').pop(); db.orders[k] = shrink(n); db.from = Math.min(db.from || Infinity, db.orders[k].t); }
        if (!db.first) db.first = start;
        if (!o.pageInfo.hasNextPage) break;
        after = o.pageInfo.endCursor;
        db.synced = db.synced || start;
        saveOrders(db);
      }
      db.done = true; db.from = floor;
    }
    // What was placed, cancelled or returned meanwhile.
    let after = null;
    const since = (db.synced || start) - 15 * 60e3;
    for (;;) {
      const o = await page({ q: `updated_at:>='${iso(since)}'`, after, s: 'UPDATED_AT', rev: false });
      for (const n of o.nodes) if (!n.test && Date.parse(n.createdAt) >= floor) db.orders[n.id.split('/').pop()] = shrink(n);
      if (!o.pageInfo.hasNextPage) break;
      after = o.pageInfo.endCursor;
    }
    for (const k of Object.keys(db.orders)) if (db.orders[k].t < floor) delete db.orders[k];
    db.synced = start;
    saveOrders(db);
    state.error = '';
  })().catch((e) => { state.error = e.message; }).finally(() => { job = null; });
  return job;
}
export const busy = () => !!job;

const zero = () => ({ orders: 0, sales: 0, goods: 0 });
function add(x, o, from, to) {
  if (o.t >= from && o.t < to) { x.orders++; x.sales += o.s; x.goods += o.g; }
  if (o.b && o.bt >= from && o.bt < to) x.sales -= o.b;
}
const tidy = (x) => ({ orders: x.orders, sales: Math.round(x.sales), average: x.orders ? Math.round(x.goods / x.orders) : 0 });
const top = (m, n) => [...m.values()].sort((a, b) => b.n - a.n || b.sales - a.sales).slice(0, n);

// One range: `days` days up to now, beside the same days (up to the same time of day) just before.
export function range(all, days, now) {
  const from = dayStart(now) - (days - 1) * DAY, back = days * DAY;
  const mk = () => ({ app: zero(), web: zero() });
  const cur = mk(), prev = mk(), series = Array.from({ length: days }, (_, i) => ({ d: dayOf(from + i * DAY), ...mk() }));
  const hours = days === 1 ? Array.from({ length: 24 }, (_, i) => ({ h: i, ...mk() })) : null;
  const codes = { app: new Map(), all: new Map() }, prods = { app: new Map(), all: new Map() };
  for (const o of all) {
    const w = o.a ? 'app' : 'web';
    add(cur[w], o, from, now + 1); add(prev[w], o, from - back, now - back + 1);
    for (const t of [o.t, o.b ? o.bt : null]) if (t >= from && t <= now) {
      const d = Math.floor((t - from) / DAY);
      const cells = [series[d], hours && hours[Math.floor((t - from) / 36e5)]].filter(Boolean);
      for (const c of cells) if (t === o.t) { c[w].orders++; c[w].sales += o.s; } else c[w].sales -= o.b;
    }
    if (o.t < from || o.t > now) continue;
    for (const s of o.a ? ['app', 'all'] : ['all']) {
      for (const c of o.c) { const e = codes[s].get(c) || { name: c, n: 0, sales: 0 }; e.n++; e.sales += o.s; codes[s].set(c, e); }
      for (const [id, q, title] of o.p) { const e = prods[s].get(id) || { id, title, n: 0, sales: 0 }; e.n += q; prods[s].set(id, e); }
    }
  }
  const slim = (x) => ({ orders: x.orders, sales: Math.round(x.sales) });
  return {
    now: { app: tidy(cur.app), web: tidy(cur.web), all: tidy(sum(cur)) }, before: { app: tidy(prev.app), web: tidy(prev.web), all: tidy(sum(prev)) },
    bars: (hours ? hours.map((x) => ({ h: x.h, app: slim(x.app), web: slim(x.web) })) : series.map((x) => ({ d: x.d, app: slim(x.app), web: slim(x.web) }))),
    codes: { app: top(codes.app, 5), all: top(codes.all, 5) }, products: { app: top(prods.app, 5), all: top(prods.all, 5) },
  };
}
const sum = (x) => ({ orders: x.app.orders + x.web.orders, sales: x.app.sales + x.web.sales, goods: x.app.goods + x.web.goods });

export function overview(now = Date.now()) {
  const db = loadOrders(), all = Object.values(db.orders);
  const need = (days) => dayStart(now) - (2 * days - 1) * DAY;
  const ranges = {};
  for (const d of [1, 7, 28]) ranges[d] = db.done || (db.from && db.from <= need(d)) ? range(all, d, now) : null;
  return { ranges, synced: db.synced || 0, reading: !db.done, error: state.error, appEver: all.some((o) => o.a) };
}
