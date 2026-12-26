// Small files on the host's disk: the handover file (with older copies kept), the app's error
// counts, and the last health check. Nothing here holds a customer's details or a key.
import fs from 'node:fs';
import path from 'node:path';
import { cfg } from './config.js';

const dir = (...p) => {
  const d = path.join(cfg.dataDir, ...p);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, v) => { const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, f); };

// ----- handover -----
export function handover() {
  const f = path.join(dir('handover'), 'HANDOVER.md');
  if (!fs.existsSync(f)) return null;
  return { text: fs.readFileSync(f, 'utf8'), updated: fs.statSync(f).mtime.toISOString() };
}
export function handoverVersions() {
  return fs.readdirSync(dir('handover', 'older')).filter((n) => n.endsWith('.md')).sort().reverse();
}
export function saveHandover(text, now = new Date()) {
  const d = dir('handover');
  const f = path.join(d, 'HANDOVER.md');
  if (fs.existsSync(f)) fs.copyFileSync(f, path.join(dir('handover', 'older'), now.toISOString().replace(/[:.]/g, '-') + '.md'));
  const t = f + '.tmp';
  fs.writeFileSync(t, text);
  fs.renameSync(t, f);
}
// What an upload would change, in counts, for the screen to show before it replaces anything.
export function handoverDiff(oldText, newText) {
  const a = new Set((oldText || '').split('\n'));
  const b = new Set(newText.split('\n'));
  const added = [...b].filter((l) => l.trim() && !a.has(l)).length;
  const removed = [...a].filter((l) => l.trim() && !b.has(l)).length;
  const heads = (t) => (t || '').split('\n').filter((l) => /^#{1,3} /.test(l));
  const lostHeads = heads(oldText).filter((h) => !newText.includes(h));
  return { added, removed, lostHeads, oldLines: (oldText || '').split('\n').length, newLines: newText.split('\n').length };
}

// ----- app errors (counts only) -----
export function addAppError(kind, now = Date.now()) {
  const f = path.join(dir(), 'app-errors.json');
  const day = new Date(now).toISOString().slice(0, 10);
  const all = readJson(f, {});
  all[day] = all[day] || {};
  all[day][kind] = (all[day][kind] || 0) + 1;
  for (const k of Object.keys(all).sort().slice(0, -14)) delete all[k];
  writeJson(f, all);
}
export const appErrors = () => readJson(path.join(dir(), 'app-errors.json'), {});

// ----- names the owner gave to ad campaigns that arrive as a number -----
let names = null;
export const campaignNames = () => names || (names = readJson(path.join(dir(), 'campaign-names.json'), {}));
export function nameCampaign(id, name) {
  const all = { ...campaignNames() };
  if (name) all[id] = name; else delete all[id];
  writeJson(path.join(dir(), 'campaign-names.json'), all); names = all;
}

// ----- last health check and alert time -----
export const lastHealth = () => readJson(path.join(dir(), 'health.json'), null);
export const saveHealth = (h) => writeJson(path.join(dir(), 'health.json'), h);

// ----- order totals for the Overview (lib/orders.js): amounts, codes and products, no customer details -----
let odb = null;
export function loadOrders() { return odb || (odb = { orders: {}, ...readJson(path.join(dir(), 'orders.json'), {}) }); }
export function saveOrders(db) { odb = db; writeJson(path.join(dir(), 'orders.json'), db); }
// Totals for each hour and day before that (lib/orders.js).
let hdb = null;
export function loadHistory() { return hdb || (hdb = { days: {}, backs: {}, titles: {}, ...readJson(path.join(dir(), 'history.json'), {}) }); }
export function saveHistory(h) { hdb = h; writeJson(path.join(dir(), 'history.json'), h); }
