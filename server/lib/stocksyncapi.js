// POST /api/health with ?job=stock-sync -> daily stock update from the supplier's newest inventory file into Shopify.
// Called only by .github/workflows/stock-sync.yml on main: the caller must send a GitHub Actions
// OIDC token for that workflow (no shared password to keep). Two steps:
//   { stage: "file" }                 -> reads only the supplier file and returns counts (a check)
//   { stage: "run", mode }            -> reads the newest file and the store, plans, writes
//      stock only when the store's own setting says live and mode is not "dry" and no safety limit
//      trips, saves the full report in the shop metafields stock_sync.*, and returns counts only.
// The settings (supplier folder, allowed vendors, locations, live switch, limits) are kept in the
// shop metafield stock_sync.config, not in this public repo and not in the request.
import crypto from 'node:crypto';
import { json } from './util.js';
import { admin } from './shopify.js';
import { listFolder, download } from './drivepub.js';
import { pickNewest, readSheet, plan, indiaDay, normSku } from './stocksync.js';


const REPO = 'startdropship/maxsmile-app';
const WORKFLOW = `${REPO}/.github/workflows/stock-sync.yml@refs/heads/main`;
const AUD = 'maxsmile-stock-sync';
let jwks = { keys: [], at: 0 };

const b64 = (s) => Buffer.from(s, 'base64url');
export async function checkCaller(req, now = Date.now(), fetchFn = fetch) {
  const m = /^Bearer\s+([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(req.headers.get('authorization') || '');
  if (!m) return 'no token';
  let head, claims;
  try { head = JSON.parse(b64(m[1])); claims = JSON.parse(b64(m[2])); } catch { return 'bad token'; }
  if (head.alg !== 'RS256') return 'bad token';
  if (!jwks.keys.some((k) => k.kid === head.kid) || now - jwks.at > 36e5) {
    const r = await fetchFn('https://token.actions.githubusercontent.com/.well-known/jwks', { signal: AbortSignal.timeout(15e3) });
    if (!r.ok) return 'keys unavailable';
    jwks = { ...(await r.json()), at: now };
  }
  const jwk = jwks.keys.find((k) => k.kid === head.kid);
  if (!jwk) return 'unknown key';
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${m[1]}.${m[2]}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), b64(m[3]));
  if (!ok) return 'bad signature';
  if (claims.iss !== 'https://token.actions.githubusercontent.com' || claims.aud !== AUD) return 'wrong issuer';
  if (!(claims.exp * 1000 > now) || claims.nbf * 1000 > now + 60e3) return 'expired';
  if (claims.repository !== REPO || claims.ref !== 'refs/heads/main' || claims.workflow_ref !== WORKFLOW) return 'wrong workflow';
  return '';
}

const gid = (kind, id) => (String(id).startsWith('gid://') ? String(id) : `gid://shopify/${kind}/${String(id).replace(/\D/g, '')}`);

// Reads the store page by page (bulk reads are refused for this app). Allowed-vendor products come
// with their stock at the two locations, asked for by id; the other products only with vendor and SKU,
// to list sheet SKUs that sit on other vendors' products (never changed).
const level = (alias, loc) => `${alias}: inventoryLevel(locationId: "${loc}") { quantities(names: ["available"]) { name quantity } }`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function pages(query, variables, pick) {
  const out = [];
  let after = null;
  for (let n = 0; n < 1000; n++) {
    let d;
    for (let t = 0; ; t++) {
      try { d = await admin(query, { ...variables, after }); break; } catch (e) {
        if (t < 6 && /THROTTLED|429|5\d\d/.test(String(e.message))) { await sleep(2000 * (t + 1)); continue; }
        throw e;
      }
    }
    const conn = pick(d);
    out.push(...conn.nodes);
    if (!conn.pageInfo.hasNextPage) break;
    after = conn.pageInfo.endCursor;
  }
  return out;
}

async function readStore(c, editable, locked) {
  const vq = c.vendors.map((v) => `vendor:"${String(v).replace(/"/g, '')}"`).join(' OR ');
  const ours = await pages(`query($after:String,$q:String!){products(first:20,after:$after,query:$q){pageInfo{hasNextPage endCursor} nodes{id title vendor status variants(first:10){pageInfo{hasNextPage} nodes{id sku inventoryItem{id tracked ${level('ed', editable)} ${level('lk', locked)}}}}}}}`, { q: `(${vq})` }, (d) => d.products);
  const others = await pages('query($after:String,$q:String!){products(first:90,after:$after,query:$q){pageInfo{hasNextPage endCursor} nodes{title vendor variants(first:10){nodes{sku}}}}}', { q: `NOT (${vq})` }, (d) => d.products);
  const qty = (lv) => (lv ? Object.fromEntries((lv.quantities || []).map((x) => [x.name, x.quantity])).available ?? 0 : undefined);
  const variants = [];
  let cut = 0;
  for (const p of ours) {
    if (p.variants.pageInfo.hasNextPage) cut++;
    for (const v of p.variants.nodes) {
      const it = v.inventoryItem || {};
      const levels = {};
      if (it.ed) levels[editable] = qty(it.ed);
      if (it.lk) levels[locked] = qty(it.lk);
      variants.push({ id: v.id, sku: v.sku || '', item: it.id, tracked: !!it.tracked, levels, vendor: p.vendor, status: p.status, title: p.title });
    }
  }
  for (const p of others) for (const v of p.variants.nodes) variants.push({ sku: v.sku || '', vendor: p.vendor, title: p.title, levels: {} });
  return { variants, ourProducts: ours.length, otherProducts: others.length, cut };
}

async function writeStock(p, editable, day) {
  const errors = [];
  let written = 0, activated = 0;
  for (let i = 0; i < p.set.length; i += 250) {
    const part = p.set.slice(i, i + 250);
    const key = crypto.randomUUID();
    try {
      const d = await admin(`mutation($in:InventorySetQuantitiesInput!){inventorySetQuantities(input:$in) @idempotent(key:"${key}"){inventoryAdjustmentGroup{id} userErrors{field message code}}}`, {
        in: { name: 'available', reason: 'correction', referenceDocumentUri: `gid://maxsmile/StockSync/${day}`, quantities: part.map((x) => ({ inventoryItemId: x.item, locationId: editable, quantity: x.to, changeFromQuantity: x.from })) },
      });
      const ue = d.inventorySetQuantities.userErrors;
      if (ue.length) errors.push(...ue.slice(0, 5).map((e) => `${e.code || ''} ${e.message}`.trim()));
      else written += part.length;
    } catch (e) { errors.push(String(e.message || e).slice(0, 200)); }
  }
  for (let i = 0; i < p.activate.length; i += 20) {
    const part = p.activate.slice(i, i + 20);
    const body = part.map((x, j) => `a${j}: inventoryActivate(inventoryItemId: "${x.item}", locationId: "${editable}", available: ${x.to}) @idempotent(key:"${crypto.randomUUID()}") { inventoryLevel { id } userErrors { message } }`).join('\n');
    try {
      const d = await admin(`mutation {\n${body}\n}`);
      for (const k of Object.keys(d)) { if (d[k].userErrors.length) errors.push(d[k].userErrors[0].message); else activated++; }
    } catch (e) { errors.push(String(e.message || e).slice(0, 200)); }
  }
  return { written, activated, errors: errors.slice(0, 20) };
}

// Report rows kept short: "sku from>to".
const line = (x) => `${x.sku} ${x.from ?? '-'}>${x.to}`;
function chunks(list, size = 45000) {
  const out = [];
  let cur = [], n = 0;
  for (const s of list) { if (n + s.length > size && cur.length) { out.push(cur); cur = []; n = 0; } cur.push(s); n += s.length + 3; }
  if (cur.length) out.push(cur);
  return out;
}

async function saveReport(shopId, summary, p) {
  const changes = [...p.set.map(line), ...p.activate.map((x) => `${line(x)} (new at location)`)];
  const lists = {
    zero: p.set.concat(p.activate).filter((x) => x.to === 0 && x.locked === 0).map(line),
    not_in_file: p.notInSheet.filter((x) => x.status === 'ACTIVE' && x.total > 0).map((x) => `${x.sku || '(no SKU) ' + x.title.slice(0, 60)} ${x.total}`),
    other_vendor_matches: p.otherVendorMatches.map((x) => `${x.sku} | ${x.vendor}`),
    locked_over_file: p.lockedOver.map((x) => `${x.sku} locked ${x.locked} file ${x.sheet} ${x.status}`),
    untracked: p.untracked.map((x) => x.sku),
  };
  const mf = [{ key: 'last_run', value: summary }];
  chunks(changes).slice(0, 8).forEach((c, i) => mf.push({ key: `changes_${i + 1}`, value: c }));
  for (const [k, v] of Object.entries(lists)) mf.push({ key: k, value: chunks(v)[0] || [] });
  const metafields = mf.map((x) => ({ ownerId: shopId, namespace: 'stock_sync', key: x.key, type: 'json', value: JSON.stringify(x.value) }));
  const errs = [];
  for (let i = 0; i < metafields.length; i += 20) {
    const d = await admin('mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{message}}}', { m: metafields.slice(i, i + 20) });
    errs.push(...d.metafieldsSet.userErrors.map((e) => e.message));
  }
  return errs;
}

async function settings() {
  const d = await admin('{shop{id metafield(namespace:"stock_sync",key:"config"){value}}}');
  const c = JSON.parse((d.shop.metafield && d.shop.metafield.value) || 'null');
  if (!c || !c.folder || !Array.isArray(c.vendors) || !c.vendors.length || !c.editable || !c.locked) throw new Error('stock_sync.config is missing or incomplete');
  return { ...c, shop: d.shop.id };
}

// Reads only the supplier file (no Shopify stock): which file is newest and how many SKUs it holds.
async function fileCheck(now) {
  const c = await settings();
  const files = await listFolder(String(c.folder));
  const f = pickNewest(files, now);
  if (!f) return { status: 'skipped', reason: 'no dated inventory file in the folder', files_seen: files.length };
  const sheet = readSheet(await download(f.id));
  return { status: 'done', file: f.name, file_day: f.day, files_seen: files.length, file_skus: sheet.stock.size,
    in_stock: [...sheet.stock.values()].filter((n) => n > 0).length, bad_rows: sheet.bad };
}

// A short last_run record for runs that stop early, so the dashboard's health check can show them.
async function saveStop(c, now, status, reason, extra = {}) {
  const summary = { at: new Date(now).toISOString(), status, reason, ...extra };
  await admin('mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{message}}}', {
    m: [{ ownerId: c.shop, namespace: 'stock_sync', key: 'last_run', type: 'json', value: JSON.stringify(summary) }],
  }).catch(() => {});
  return summary;
}

// One run at a time: a lock in the shop metafield stock_sync.lock, taken with compareDigest so two
// callers starting together cannot both get it. A lock older than 15 minutes counts as left over.
async function takeLock(c, now) {
  const d = await admin('{shop{metafield(namespace:"stock_sync",key:"lock"){value compareDigest}}}');
  const m = d.shop.metafield;
  const held = m ? JSON.parse(m.value || '{}') : {};
  if (held.at && now - held.at < 15 * 6e4) return false;
  const r = await admin('mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{code message}}}', {
    m: [{ ownerId: c.shop, namespace: 'stock_sync', key: 'lock', type: 'json', value: JSON.stringify({ at: now }), compareDigest: m ? m.compareDigest : null }],
  });
  return !r.metafieldsSet.userErrors.length;
}
async function dropLock(c) {
  await admin('mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{message}}}', {
    m: [{ ownerId: c.shop, namespace: 'stock_sync', key: 'lock', type: 'json', value: JSON.stringify({ at: 0 }) }],
  }).catch(() => {});
}

async function finish(b, now) {
  const c = await settings();
  if (!(await takeLock(c, now))) return { status: 'skipped', reason: 'another run is going' };
  try { return await finishWith(c, b, now); } catch (e) {
    const reason = String(e.message || e).replace(/shpat_\w+/g, '').slice(0, 200);
    await saveStop(c, now, 'error', reason);
    throw e;
  } finally { await dropLock(c); }
}

async function finishWith(c, b, now) {
  const files = await listFolder(String(c.folder));
  const f = pickNewest(files, now);
  if (!f) return saveStop(c, now, 'skipped', 'no dated inventory file in the folder');
  const age = (Date.parse(indiaDay(now)) - Date.parse(f.day)) / 864e5;
  if (age > 1) return saveStop(c, now, 'skipped', `newest file is from ${f.day}, older than yesterday`, { file: f.name });
  const sheet = readSheet(await download(f.id));

  const editable = gid('Location', c.editable), locked = gid('Location', c.locked);
  const store = await readStore(c, editable, locked);
  const variants = store.variants;
  const p = plan({ variants, stock: sheet.stock, editable, locked, vendors: c.vendors, limits: c.limits });

  const live = c.live === true && b.mode !== 'dry';
  let result = { written: 0, activated: 0, errors: [] };
  if (live && !p.hold) result = await writeStock(p, editable, f.day);

  const summary = {
    at: new Date(now).toISOString(), status: result.errors.length ? 'error' : 'done', mode: live ? (p.hold ? 'held' : 'live') : 'dry run', file: f.name, file_day: f.day,
    file_skus: sheet.stock.size, file_bad_rows: sheet.bad, file_sku_clashes: sheet.clash.length,
    vendor_products: store.ourProducts, other_products: store.otherProducts, products_with_over_10_variants: store.cut, matched: p.matched, statuses: p.statuses,
    to_change: p.set.length, to_add_at_location: p.activate.length, already_right: p.same,
    going_to_zero: p.goingToZero, in_stock_before: p.inStockBefore, units_before: p.unitsBefore, units_after: p.unitsAfter,
    not_in_file: p.notInSheet.length, untracked: p.untracked.length, locked_over_file: p.lockedOver.length,
    duplicate_skus: p.duplicateSkus.length,
    locked_levels: p.lockedLevels, locked_levels_above_0: p.lockedNonZero,
    locked_over_active: p.lockedOver.filter((x) => x.status === 'ACTIVE').length,
    locked_over_sheet_0: p.lockedOver.filter((x) => x.sheet === 0).length,
    locked_over_sheet_0_active: p.lockedOver.filter((x) => x.sheet === 0 && x.status === 'ACTIVE').length,
    not_in_file_active: p.notInSheet.filter((x) => x.status === 'ACTIVE').length,
    not_in_file_active_in_stock: p.notInSheet.filter((x) => x.status === 'ACTIVE' && x.total > 0).length,
    not_in_file_active_units: p.notInSheet.filter((x) => x.status === 'ACTIVE').reduce((a, x) => a + x.total, 0), other_vendor_matches: p.otherVendorMatches.length,
    hold: p.hold, ...result,
  };
  const reportErrors = await saveReport(c.shop, summary, p).catch((e) => [String(e.message || e).slice(0, 200)]);
  console.log('stock-sync', JSON.stringify(summary));
  return { ...summary, report_errors: reportErrors };
}


// { stage: "clear", mode: "dry"|"live", since, limit } -> removes the stock that sits at the locked
// location for the SKUs the owner agreed to (list in shop metafield stock_sync.clear_list), only where:
// the product is an allowed vendor and active, the newest supplier sheet shows 0, and no order with
// that SKU was placed since `since`. The old numbers are saved to stock_sync.cleared before any change.
export function pickClear({ list, variants, sheet, vendors, ordered }) {
  const allow = new Set(vendors.map((v) => v.trim().toLowerCase()));
  const want = new Set(list.map(normSku));
  const out = { rows: [], otherVendor: 0, notActive: 0, sheetNot0: 0, ordered: 0, noLockedStock: 0 };
  for (const v of variants) {
    const k = normSku(v.sku);
    if (!want.has(k)) continue;
    if (!allow.has(String(v.vendor || '').trim().toLowerCase())) { out.otherVendor++; continue; }
    if (v.status !== 'ACTIVE') { out.notActive++; continue; }
    if (sheet.get(k) !== 0) { out.sheetNot0++; continue; }
    if (ordered.has(k)) { out.ordered++; continue; }
    if (!v.level || !(v.locked > 0)) { out.noLockedStock++; continue; }
    out.rows.push(v);
  }
  return out;
}

async function clearLocked(b, now) {
  const c = await settings();
  const d0 = await admin('{shop{metafield(namespace:"stock_sync",key:"clear_list"){value}}}');
  const list = JSON.parse((d0.shop.metafield && d0.shop.metafield.value) || '[]');
  if (!Array.isArray(list) || !list.length) return { status: 'skipped', reason: 'clear_list is empty' };
  const since = String(b.since || '');
  if (!/^\d{4}-\d\d-\d\dT/.test(since)) return { status: 'error', reason: 'since is required (ISO time)' };
  const f = pickNewest(await listFolder(String(c.folder)), now);
  if (!f) return { status: 'skipped', reason: 'no supplier file' };
  const sheet = readSheet(await download(f.id)).stock;
  const locked = gid('Location', c.locked), editable = gid('Location', c.editable);
  const variants = [], ordered = new Set();
  for (let i = 0; i < list.length; i += 40) {
    const q = list.slice(i, i + 40).map((x) => `sku:${x}`).join(' OR ');
    const vs = await pages(`query($after:String,$q:String!){productVariants(first:100,after:$after,query:$q){pageInfo{hasNextPage endCursor} nodes{sku product{vendor status} inventoryItem{id lk: inventoryLevel(locationId:"${locked}"){id quantities(names:["available"]){quantity}} ed: inventoryLevel(locationId:"${editable}"){quantities(names:["available"]){quantity}}}}}}`, { q }, (d) => d.productVariants);
    for (const v of vs) variants.push({ sku: v.sku, vendor: v.product.vendor, status: v.product.status, item: v.inventoryItem.id,
      level: v.inventoryItem.lk && v.inventoryItem.lk.id, locked: v.inventoryItem.lk ? v.inventoryItem.lk.quantities[0].quantity : null,
      delhi: v.inventoryItem.ed ? v.inventoryItem.ed.quantities[0].quantity : null });
    const os = await pages(`query($after:String,$q:String!){orders(first:100,after:$after,query:$q){pageInfo{hasNextPage endCursor} nodes{lineItems(first:50){nodes{sku}}}}}`, { q: `created_at:>=${since} AND (${q})` }, (d) => d.orders);
    for (const o of os) for (const li of o.lineItems.nodes) if (li.sku) ordered.add(normSku(li.sku));
  }
  const p = pickClear({ list, variants, sheet, vendors: c.vendors, ordered });
  const backup = p.rows.map((r) => `${r.sku} ${r.item.replace(/\D/g, '')} locked ${r.locked} delhi ${r.delhi ?? '-'}`);
  const key = `cleared_${new Date(now + 5.5 * 36e5).toISOString().slice(0, 16).replace(/\D/g, '')}`; // one backup per run, never overwritten
  const saved = await admin('mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{message}}}', {
    m: [{ ownerId: c.shop, namespace: 'stock_sync', key, type: 'json', value: JSON.stringify({ at: new Date(now).toISOString(), file: f.name, rows: backup }) }],
  });
  if (saved.metafieldsSet.userErrors.length) return { status: 'error', reason: 'backup not saved: ' + saved.metafieldsSet.userErrors[0].message };
  const todo = b.mode === 'live' ? p.rows.slice(0, Math.max(0, Number(b.limit) || p.rows.length)) : [];
  let cleared = 0; const failed = [];
  for (let i = 0; i < todo.length; i += 25) {
    const part = todo.slice(i, i + 25);
    const body = part.map((r, j) => `d${j}: inventoryDeactivate(inventoryLevelId: "${r.level}") { userErrors { message } }`).join('\n');
    try {
      const d = await admin(`mutation {\n${body}\n}`);
      part.forEach((r, j) => { const ue = d[`d${j}`].userErrors; if (ue.length) failed.push(`${r.sku}: ${ue[0].message}`); else cleared++; });
    } catch (e) { part.forEach((r) => failed.push(`${r.sku}: ${String(e.message || e).slice(0, 80)}`)); }
  }
  return { status: failed.length ? 'error' : 'done', mode: b.mode === 'live' ? 'live' : 'dry run', file: f.name, backup_key: key,
    listed: list.length, variants_found: variants.length, other_vendor: p.otherVendor, not_active: p.notActive, sheet_not_0: p.sheetNot0,
    ordered_since: p.ordered, no_locked_stock: p.noLockedStock, to_clear: p.rows.length, locked_units: p.rows.reduce((a, r) => a + r.locked, 0),
    cleared, failed: failed.slice(0, 30), sample: backup.slice(0, 5) };
}

// A second caller: the timer on the web hosting sends x-stock-key; the store setting keeps only its
// sha256 (keyHash), so the key itself is in neither this repo nor Shopify.
export function keyOk(key, hash) {
  if (!key || !/^[0-9a-f]{64}$/.test(String(hash || ''))) return false;
  const a = crypto.createHash('sha256').update(String(key)).digest();
  return crypto.timingSafeEqual(a, Buffer.from(hash, 'hex'));
}

export async function stockSync(req) {
  let why = await checkCaller(req).catch(() => 'check failed');
  if (why && req.headers.get('x-stock-key')) {
    const c = await settings().catch(() => null);
    if (c && keyOk(req.headers.get('x-stock-key'), c.keyHash)) why = '';
  }
  if (why) return json({ error: 'not allowed', why }, 403);
  let b;
  try { b = await req.json(); } catch { return json({ error: 'bad body' }, 400); }
  try {
    if (b.stage === 'file') return json(await fileCheck(Date.now()));
    if (b.stage === 'run') return json(await finish(b, Date.now()));
    if (b.stage === 'clear') return json(await clearLocked(b, Date.now()));
    return json({ error: 'stage must be run or file' }, 400);
  } catch (e) {
    return json({ status: 'error', error: String(e.message || e).replace(/shpat_\w+/g, '').slice(0, 300) }, 500);
  }
}
