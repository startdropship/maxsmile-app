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
