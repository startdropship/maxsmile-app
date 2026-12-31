// Daily stock update: the supplier's newest inventory file -> Shopify stock, for one vendor only.
// Pure functions (no network), so the rules can be tested. The network side is in api/stock-sync.js.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// India date (YYYY-MM-DD) of a moment.
export const indiaDay = (ms) => new Date(ms + 5.5 * 36e5).toISOString().slice(0, 10);

// The date written in a file name: "Inventory file 31-12-2026.csv", "31.12.2026", "13th November 2026",
// "13 Nov". No year: the latest such date that is not after today. Returns YYYY-MM-DD or null.
export function dateInName(name, now = Date.now()) {
  const s = String(name || '');
  const today = indiaDay(now);
  const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);
  let m = /(\d{1,2})[-_. /](\d{1,2})[-_. /](\d{4})/.exec(s);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = /(\d{4})[-_. ](\d{1,2})[-_. ](\d{1,2})/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /(\d{1,2})\s*(?:st|nd|rd|th)?[\s_-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:[\s,_-]*(\d{4}))?/i.exec(s);
  if (m) {
    const mon = MONTHS.indexOf(m[2].toLowerCase()) + 1;
    if (m[3]) return iso(+m[3], mon, +m[1]);
    let y = +today.slice(0, 4);
    let d = iso(y, mon, +m[1]);
    if (d && d > today) d = iso(y - 1, mon, +m[1]);
    return d;
  }
  return null;
}

// Picks the newest inventory CSV by the date in its name (upload time only breaks a tie).
export function pickNewest(files, now = Date.now()) {
  const list = (files || [])
    .filter((f) => /inventory/i.test(f.name) && /\.csv$/i.test(f.name))
    .map((f) => ({ ...f, day: dateInName(f.name, now) }))
    .filter((f) => f.day && f.day <= indiaDay(now));
  list.sort((a, b) => (a.day === b.day ? String(b.modifiedTime || '').localeCompare(String(a.modifiedTime || '')) : a.day < b.day ? 1 : -1));
  return list[0] || null;
}

// Small CSV reader (quotes, commas and new lines inside quotes).
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  const s = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

export const normSku = (s) => String(s || '').trim().toLowerCase();

// SKU -> available quantity from the supplier file. Throws when the file is not the expected kind.
export function readSheet(text, { minRows = 3000 } = {}) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('the stock file is empty');
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const iSku = head.indexOf('sku');
  const iAv = head.findIndex((h) => h.startsWith('available'));
  if (iSku < 0 || iAv < 0) throw new Error('the stock file has no SKU or Available column');
  const stock = new Map(), clash = new Set();
  let bad = 0;
  for (const r of rows.slice(1)) {
    const sku = normSku(r[iSku]);
    if (!sku) continue;
    const raw = String(r[iAv] ?? '').trim();
    if (!/^-?\d+(\.0+)?$/.test(raw)) { bad++; continue; }
    const n = Math.max(0, parseInt(raw, 10));
    if (stock.has(sku) && stock.get(sku) !== n) { clash.add(sku); stock.set(sku, Math.min(stock.get(sku), n)); }
    else stock.set(sku, n);
  }
  if (stock.size < minRows) throw new Error(`the stock file has only ${stock.size} SKUs with a number (expected ${minRows} or more)`);
  return { stock, bad, clash: [...clash] };
}

// Turns Shopify bulk-query lines (products > variants > inventory levels) into one list of variants.
export function readBulk(lines, { editable, locked } = {}) {
  const products = new Map(), variants = new Map(), byItem = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    const o = JSON.parse(line);
    const id = o.id || '';
    if (id.includes('/Product/')) products.set(id, { vendor: o.vendor || '', status: o.status || '', title: o.title || '' });
    else if (id.includes('/ProductVariant/')) {
      const v = { id, product: o.__parentId, sku: o.sku || '', item: o.inventoryItem && o.inventoryItem.id, tracked: !!(o.inventoryItem && o.inventoryItem.tracked), levels: {} };
      const qty = (lv) => (lv ? Object.fromEntries((lv.quantities || []).map((x) => [x.name, x.quantity])).available ?? 0 : undefined);
      const it = o.inventoryItem || {};
      if (editable && it.ed !== undefined && it.ed !== null) v.levels[editable] = qty(it.ed);
      if (locked && it.lk !== undefined && it.lk !== null) v.levels[locked] = qty(it.lk);
      variants.set(id, v);
      if (v.item) byItem.set(v.item, v);
    } else if (o.location && o.location.id) {
      const v = variants.get(o.__parentId) || byItem.get(o.__parentId);
      if (!v) continue;
      const q = Object.fromEntries((o.quantities || []).map((x) => [x.name, x.quantity]));
      v.levels[o.location.id] = q.available ?? 0;
    }
  }
  return [...variants.values()].map((v) => ({ ...v, ...(products.get(v.product) || { vendor: '', status: '', title: '' }) }));
}

// The plan. Only variants whose product vendor is on the allowed list are ever changed.
// Target: the editable location's available = sheet stock minus what the locked (supplier app) location
// already shows, so the store's total equals the sheet. SKUs missing from the sheet are left as they are.
export function plan({ variants, stock, editable, locked, vendors, limits = {} }) {
  const allow = new Set((vendors || []).map((v) => v.trim().toLowerCase()));
  const L = { maxZeroShare: 0.4, minMatched: 500, ...limits };
  const out = { set: [], activate: [], same: 0, untracked: [], notInSheet: [], lockedOver: [], otherVendorMatches: [], matched: 0, statuses: {}, lockedLevels: 0, lockedNonZero: 0 };
  const seen = new Map();
  let inStockBefore = 0, goingToZero = 0, unitsBefore = 0, unitsAfter = 0;
  for (const v of variants) {
    const sku = normSku(v.sku);
    const ours = allow.has(String(v.vendor).trim().toLowerCase());
    if (!ours) {
      if (sku && stock.has(sku)) out.otherVendorMatches.push({ sku: v.sku, vendor: v.vendor, title: v.title });
      continue;
    }
    if (v.levels[locked] !== undefined) { out.lockedLevels++; if (v.levels[locked] > 0) out.lockedNonZero++; }
    if (!sku || !stock.has(sku)) {
      const total = Object.values(v.levels).reduce((a, b) => a + Math.max(0, b || 0), 0);
      out.notInSheet.push({ sku: v.sku, title: v.title, status: v.status, total });
      continue;
    }
    if (!v.tracked) { out.untracked.push({ sku: v.sku, title: v.title }); continue; }
    out.matched++;
    out.statuses[v.status] = (out.statuses[v.status] || 0) + 1;
    seen.set(sku, (seen.get(sku) || 0) + 1);
    const sheet = stock.get(sku);
    const lockedQty = Math.max(0, v.levels[locked] ?? 0);
    const cur = v.levels[editable];
    const target = Math.max(0, sheet - lockedQty);
    if (lockedQty > sheet) out.lockedOver.push({ sku: v.sku, title: v.title, locked: lockedQty, sheet, status: v.status });
    const before = Math.max(0, cur ?? 0) + lockedQty;
    unitsBefore += before; unitsAfter += target + lockedQty;
    if (before > 0) { inStockBefore++; if (target + lockedQty === 0) goingToZero++; }
    const row = { sku: v.sku, title: v.title, item: v.item, from: cur ?? null, to: target, sheet, locked: lockedQty };
    if (cur === undefined) out.activate.push(row);
    else if (cur === target) out.same++;
    else out.set.push(row);
  }
  out.duplicateSkus = [...seen].filter(([, n]) => n > 1).map(([s]) => s);
  out.inStockBefore = inStockBefore;
  out.goingToZero = goingToZero;
  out.unitsBefore = unitsBefore;
  out.unitsAfter = unitsAfter;
  out.hold = null;
  if (out.matched < L.minMatched) out.hold = `only ${out.matched} products matched the file (at least ${L.minMatched} expected)`;
  else if (inStockBefore && goingToZero / inStockBefore > L.maxZeroShare)
    out.hold = `${goingToZero} of ${inStockBefore} products in stock would go to 0 (more than ${Math.round(L.maxZeroShare * 100)}%)`;
  return out;
}
