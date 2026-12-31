// The health check: the same reads the shopping app makes, plus the dashboard's own access. It runs
// when the health screen opens, when the daily outside check calls /api/health, and every 6 hours by
// itself. A red result emails ALERT_EMAIL (at most once every 12 hours) when email is set up.
import { cfg } from './config.js';
import * as shop from './shop.js';
import { controlFrom, codesShown, cleanControl } from './rules.js';
import { appErrors, handover, lastHealth, saveHealth } from './data.js';
import { mailReady, sendAlert } from './mail.js';

const ok = (msg) => ({ state: 'ok', msg });
const bad = (msg, fix) => ({ state: 'bad', msg, fix });
const warn = (msg, fix) => ({ state: 'warn', msg, fix });

async function step(fn) {
  try { return await fn(); } catch (e) { return bad(String(e && e.message || e).slice(0, 200)); }
}

export async function runHealth(now = Date.now()) {
  const checks = {};
  checks.app_reads = await step(async () => {
    const [ctl, set] = await Promise.all([shop.appSees('app_control'), shop.appSees('app_settings')]);
    if (ctl.length) {
      const c = controlFrom(ctl[0]);
      cleanControl(c); // throws if the saved values would be thrown away by the app
    }
    return ok(`The app can read its settings (${set.length ? 'theme saved' : 'theme on Auto'}, ${ctl.length ? 'offers saved' : 'built-in offers'}).`);
  });
  checks.dashboard_access = await step(async () => { await shop.admin('{ shop { name } }'); return ok('The dashboard can save to Shopify.'); });
  checks.codes = await step(async () => {
    const ctl = await shop.appSees('app_control');
    const c = ctl.length ? controlFrom(ctl[0]) : null;
    if (!c) return ok('No codes saved here yet; the app shows its built-in offers.');
    const off = [];
    for (const k of codesShown(c)) {
      const d = await shop.discount(k);
      if (!d || d.status !== 'ACTIVE') off.push(k);
    }
    return off.length ? bad(`The app shows ${off.join(', ')}, but Shopify has no active discount with that code, so checkout would not take it.`, 'Switch that code off in Offers or Coupons, or turn the discount back on in Shopify.') : ok('Every code the app shows is an active Shopify discount.');
  });
  checks.signin = await step(async () => {
    const r = await fetch(cfg.signinServer.replace(/\/$/, '') + '/api/health', { signal: AbortSignal.timeout(8000) });
    return r.ok ? ok('The sign-in server answers.') : bad(`The sign-in server answered ${r.status}.`, 'Customers may not be able to sign in. Check the sign-in server.');
  });
  checks.app_errors = (() => {
    const all = appErrors();
    const today = new Date(now).toISOString().slice(0, 10);
    const n = Object.values(all[today] || {}).reduce((a, b) => a + b, 0);
    return n > 50 ? warn(`${n} errors reported by phones today.`, 'Ask a developer to look at the error counts below.') : ok(`${n} errors reported by phones today.`);
  })();
  checks.stock_sync = await step(async () => stockSyncCheck(await shop.admin('{ shop { metafield(namespace: "stock_sync", key: "last_run") { value } } }'), now));
  checks.email = mailReady() ? ok('Alert email is set up.') : warn('Alert email is not set up, so a red check is only shown here.', 'Add the SES settings and ALERT_EMAIL on the host.');
  const h = handover();
  checks.handover = !h ? warn('No handover file uploaded yet.', 'Upload HANDOVER.md on the Handover screen.')
    : now - Date.parse(h.updated) > 30 * 864e5 ? warn('The handover file is more than 30 days old.', 'Ask whoever changed the app last to update it.') : ok('The handover file is up to date.');

  const red = Object.values(checks).some((c) => c.state === 'bad');
  const prev = lastHealth();
  const out = { at: new Date(now).toISOString(), state: red ? 'bad' : 'ok', checks, emailedAt: prev && prev.emailedAt };
  if (red && mailReady() && (!prev || !prev.emailedAt || now - Date.parse(prev.emailedAt) > 12 * 3600e3)) {
    const lines = Object.entries(checks).filter(([, c]) => c.state === 'bad').map(([k, c]) => `- ${k}: ${c.msg}${c.fix ? ' ' + c.fix : ''}`);
    if (await sendAlert('MaxSmile app: something needs attention', `The MaxSmile app dashboard found a problem:\n\n${lines.join('\n')}\n\nOpen the dashboard's Health screen for details.`).catch(() => false)) out.emailedAt = out.at;
  }
  saveHealth(out);
  return out;
}

// The daily stock update (supplier file -> Shopify) saves its last run in the shop metafield
// stock_sync.last_run. Red when a planned run did not come, or when it stopped, held changes or hit errors.
// Planned runs (.github/workflows/stock-sync.yml): 1:30 PM and 7:30 PM IST. GitHub starts this
// repository's timed runs 7 to 8.5 hours late (seen 27 to 31 Dec 2026), so a run counts as missed only 10 hours
// after its time.
const RUNS = [8, 14], LATE = 10 * 36e5;
export function lastPlannedRun(now) {
  const day = Math.floor((now - LATE) / 864e5) * 864e5;
  return [-864e5, 0].flatMap((d) => RUNS.map((h) => day + d + h * 36e5)).filter((t) => t + LATE <= now).pop();
}
const ist = (iso) => new Date(Date.parse(iso) + 5.5 * 36e5).toISOString().replace('T', ' ').slice(0, 16) + ' IST';
export function stockSyncCheck(d, now = Date.now()) {
  let r = null;
  try { r = JSON.parse((d && d.shop && d.shop.metafield && d.shop.metafield.value) || 'null'); } catch {}
  const fix = 'Open the "Daily stock update" run on GitHub or check the supplier folder.';
  if (!r || !Date.parse(r.at)) return bad('The daily stock update has never saved a run.', fix);
  const due = lastPlannedRun(now);
  if (!(Date.parse(r.at) >= due)) return bad(`The stock update planned for ${ist(new Date(due).toISOString())} did not run. The last one was ${ist(r.at)}.`, fix);
  if (r.status === 'skipped') return bad(`The stock update at ${ist(r.at)} changed nothing: ${r.reason}.`, 'Check that the supplier uploaded today\'s inventory file.');
  if (r.status === 'error') return bad(`The stock update at ${ist(r.at)} failed: ${r.reason || (r.errors || []).join('; ')}.`, fix);
  if (r.hold) return bad(`The stock update at ${ist(r.at)} held all changes: ${r.hold}.`, 'Look at the supplier file before letting it through.');
  if (r.mode !== 'live') return warn(`The stock update is in dry-run mode (last run ${ist(r.at)}), so Shopify stock is not being changed.`, 'Switch it on in the stock_sync settings.');
  return ok(`Stock updated ${ist(r.at)} from ${r.file}: ${r.to_change + (r.to_add_at_location || 0)} changed, ${r.already_right} already right.`);
}
