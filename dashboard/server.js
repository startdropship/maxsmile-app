// The MaxSmile app dashboard. One Node process, no dependencies. Every save goes to Shopify, then is
// read back the way the shopping app reads it; the screen says "Live" only when the app's own read
// shows the new value.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { cfg } from './lib/config.js';
import * as shop from './lib/shop.js';
import * as orders from './lib/orders.js';
import * as R from './lib/rules.js';
import * as auth from './lib/auth.js';
import * as data from './lib/data.js';
import { runHealth } from './lib/health.js';

const PUB = new URL('./public/', import.meta.url).pathname;
const PHONE = new URL('./phone/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const timing = { tries: 8, wait: (i) => (i < 3 ? 700 : 1500) };

const SEC = {
  'content-security-policy': "default-src 'self'; img-src 'self' https://cdn.shopify.com data:; style-src 'self'; script-src 'self'; connect-src 'self'; font-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};
// The live phone (phone/, made by phone-src/build.mjs; outside public/ so a host can't hand it out without a sign-in) is the app's own page. It may read products from the store and
// nothing else: it cannot call this dashboard's own API.
const phoneSec = () => ({ ...SEC, 'content-security-policy': `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://cdn.shopify.com https://maxsmile.in https://i.ytimg.com data:; font-src 'self' data:; media-src https://cdn.shopify.com; frame-src https://www.youtube-nocookie.com; connect-src https://${cfg.shop}; frame-ancestors 'self'; base-uri 'none'; form-action 'none'` });
const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...SEC, ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};
const ipOf = (req) => (String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'x');
const secure = (req) => req.headers['x-forwarded-proto'] === 'https' || !!req.socket.encrypted;

function body(req, limit) {
  return new Promise((ok, no) => {
    let n = 0;
    const parts = [];
    req.on('data', (c) => {
      n += c.length;
      if (n > limit) { no(new R.Bad('That is too large.')); req.destroy(); } else parts.push(c);
    });
    req.on('end', () => {
      try { ok(n ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch { no(new R.Bad('That could not be read.')); }
    });
    req.on('error', no);
  });
}

// Waits until the app's own read shows what was saved (or shows it gone, for a draft or a delete).
async function live(type, handle, fields, present = true) {
  for (let i = 0; i < timing.tries; i++) {
    try {
      const n = (await shop.appSees(type)).find((x) => x.handle === handle);
      if (present ? n && R.sameFields(fields, n.fields) : !n) return true;
    } catch {}
    await sleep(timing.wait(i));
  }
  return false;
}
async function liveAll(type, list) {
  for (let i = 0; i < timing.tries; i++) {
    try {
      const seen = await shop.appSees(type);
      if (list.every((x) => { const n = seen.find((y) => y.handle === x.handle); return n && R.sameFields(x.fields, n.fields); })) return true;
    } catch {}
    await sleep(timing.wait(i));
  }
  return false;
}
const result = (isLive, what) => (isLive
  ? { saved: true, live: true, msg: `${what} is live. Phones pick it up the next time the app opens or comes back to the front.` }
  : { saved: true, live: false, msg: `${what} was saved in Shopify, but the app's own read does not show it yet. Press Check again in a minute. If it still does not show, nothing has changed in the app.` });

async function checkCodes(c) {
  for (const k of R.codesShown(c)) {
    const d = await shop.discount(k);
    if (!d) throw new R.Bad(`${k} is not a discount code in Shopify. Make it in Shopify first, or switch it off here.`);
    if (d.status !== 'ACTIVE') throw new R.Bad(`${k} is a Shopify discount, but it is not active (${d.status.toLowerCase()}), so checkout would refuse it.`);
  }
  for (const h of [c.rows.bestsellers, c.rows.deals]) if (!(await shop.collection(h))) throw new R.Bad(`There is no collection "${h}" in Shopify.`);
}

const pick = (node) => node && ({
  id: node.id,
  handle: node.handle,
  updatedAt: node.updatedAt,
  live: node.capabilities && node.capabilities.publishable ? node.capabilities.publishable.status === 'ACTIVE' : true,
  ...Object.fromEntries((node.fields || []).map((f) => [f.key, f.value])),
  refs: Object.fromEntries((node.fields || []).filter((f) => f.reference).map((f) => [f.key, f.reference])),
});

const routes = {
  async 'GET /api/state'() {
    const [ctl, set, banners, sections, festivals, cols] = await Promise.all([
      shop.list('app_control'), shop.list('app_settings'), shop.list('app_banner'), shop.list('app_home_section'), shop.list('app_festival'), shop.collections(),
    ]);
    const mainCtl = ctl.find((n) => n.handle === 'main');
    const mainSet = pick(set.find((n) => n.handle === 'main'));
    return {
      control: R.controlFrom(mainCtl) || R.DEFAULTS,
      controlSaved: !!mainCtl,
      settings: {
        theme_override: (mainSet && mainSet.theme_override) || 'Auto (follow the calendar)',
        override_until: (mainSet && mainSet.override_until) || '',
        first_order_strip: !mainSet || mainSet.first_order_strip !== 'false',
        own_banners_only: !!mainSet && mainSet.own_banners_only === 'true',
      },
      banners: banners.map(pick).sort((a, b) => (+a.sort_order || 100) - (+b.sort_order || 100)),
      sections: sections.map(pick),
      festivals: festivals.map(pick).sort((a, b) => String(a.festival_date).localeCompare(String(b.festival_date))),
      collections: cols,
      categories: R.CATEGORIES,
      payNames: R.PAY_NAMES,
      choices: R.CHOICES,
    };
  },
  // Sales and orders, for the quick ranges and for ?from=&to= from the calendar. The first time, Shopify is
  // read back to the store's first order in the background; the screen asks again until it has what it needs.
  async 'GET /api/overview'(req) {
    await Promise.race([orders.refresh(), sleep(7000)]);
    const q = new URL(req.url, 'http://x').searchParams;
    const o = orders.overview(Date.now(), q.has('from') ? { from: q.get('from'), to: q.get('to') || q.get('from') } : null);
    const lists = [...Object.values(o.ranges), o.asked && o.asked.range].filter(Boolean).flatMap((r) => Object.values(r.products).flat());
    const ph = await shop.productPhotos(lists.map((x) => x.id)).catch(() => ({}));
    for (const x of lists) Object.assign(x, ph[x.id] || {});
    return { ...o, busy: orders.busy(), errors: data.appErrors() };
  },
  async 'PUT /api/campaign-name'(req) {
    const b = await body(req, 2000), id = String(b.id || ''), name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!/^\d{4,20}$/.test(id)) throw new R.Bad('That campaign number does not look right.');
    data.nameCampaign(id, name);
    return { saved: true };
  },
  async 'PUT /api/control'(req) {
    const c = R.cleanControl(await body(req, 50000));
    await checkCodes(c);
    const fields = R.controlFields(c);
    await shop.upsert('app_control', 'main', fields);
    return result(await live('app_control', 'main', fields), 'This change');
  },
  async 'PUT /api/settings'(req) {
    const fields = R.settingsFields(R.cleanSettings(await body(req, 5000)));
    await shop.upsert('app_settings', 'main', fields);
    return result(await live('app_settings', 'main', fields), 'The theme setting');
  },
  async 'POST /api/banners'(req) {
    const b = R.cleanBanner(await body(req, 10000));
    const fields = R.toFields(b.fields);
    const n = await shop.create('app_banner', fields, b.status);
    return { ...result(await live('app_banner', n.handle, fields, b.status === 'ACTIVE'), b.status === 'ACTIVE' ? 'The banner' : 'The hidden banner'), id: n.id };
  },
  async 'PUT /api/banners/:id'(req, id) {
    const b = R.cleanBanner(await body(req, 10000));
    const fields = R.toFields(b.fields);
    const n = await shop.update(id, fields, b.status);
    return result(await live('app_banner', n.handle, fields, b.status === 'ACTIVE'), b.status === 'ACTIVE' ? 'The banner' : 'Hiding the banner');
  },
  async 'DELETE /api/banners/:id'(req, id) {
    const n = (await shop.list('app_banner')).find((x) => x.id === id);
    if (!n) throw new R.Bad('That banner is already gone.');
    await shop.remove(id);
    return result(await live('app_banner', n.handle, [], false), 'Removing the banner');
  },
  async 'PUT /api/sections'(req) {
    const s = R.cleanSection(await body(req, 5000));
    const fields = R.toFields(s.fields);
    await shop.upsert('app_home_section', s.handle, fields);
    return result(await live('app_home_section', s.handle, fields), 'The home section change');
  },
  // Order and show or hide for several parts of the home page in one save.
  async 'PUT /api/layout'(req) {
    const b = await body(req, 20000);
    if (!Array.isArray(b.sections) || !b.sections.length || b.sections.length > R.CHOICES.section.length) throw new R.Bad('Nothing to save.');
    const list = b.sections.map(R.cleanSection).map((s) => ({ handle: s.handle, fields: R.toFields(s.fields) }));
    if (new Set(list.map((s) => s.handle)).size !== list.length) throw new R.Bad('A part of the home page is listed twice.');
    for (const s of list) await shop.upsert('app_home_section', s.handle, s.fields);
    return result(await liveAll('app_home_section', list), 'The home page order');
  },
  async 'DELETE /api/sections/:id'(req, id) {
    const n = (await shop.list('app_home_section')).find((x) => x.id === id);
    if (!n) throw new R.Bad('That section setting is already gone.');
    await shop.remove(id);
    return result(await live('app_home_section', n.handle, [], false), 'Putting the section back to normal');
  },
  async 'POST /api/festivals'(req) {
    const f = R.cleanFestival(await body(req, 5000));
    const fields = R.toFields(f.fields);
    const n = await shop.create('app_festival', fields, f.status);
    return { ...result(await live('app_festival', n.handle, fields, f.status === 'ACTIVE'), 'The festival date'), id: n.id };
  },
  async 'PUT /api/festivals/:id'(req, id) {
    const f = R.cleanFestival(await body(req, 5000));
    const fields = R.toFields(f.fields);
    const n = await shop.update(id, fields, f.status);
    return result(await live('app_festival', n.handle, fields, f.status === 'ACTIVE'), 'The festival date');
  },
  async 'DELETE /api/festivals/:id'(req, id) {
    const n = (await shop.list('app_festival')).find((x) => x.id === id);
    if (!n) throw new R.Bad('That festival date is already gone.');
    await shop.remove(id);
    return result(await live('app_festival', n.handle, [], false), 'Removing the festival date');
  },
  async 'GET /api/products'(req) {
    const u = new URL(req.url, 'http://x').searchParams;
    return { products: u.get('handle') ? await shop.productByHandle(u.get('handle')) : await shop.products(u.get('q')) };
  },
  async 'POST /api/upload'(req) {
    const b = await body(req, 7 * 1024 * 1024);
    if (!/^image\/(jpeg|png|webp)$/.test(b.type || '')) throw new R.Bad('Pick a JPG, PNG or WebP picture.');
    const buf = Buffer.from(String(b.data || ''), 'base64');
    if (!buf.length || buf.length > 5 * 1024 * 1024) throw new R.Bad('The picture must be under 5 MB.');
    const name = String(b.name || 'banner').replace(/[^\w.-]/g, '_').slice(0, 60) || 'banner.jpg';
    return await shop.uploadImage({ name, type: b.type, data: buf });
  },
  async 'POST /api/handover/entry'(req) {
    const b = await body(req, 20000), h = data.handover();
    if (!h) throw new R.Bad('Upload the handover file first.');
    const line = (k, n) => String(b[k] || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const e = { who: line('who', 60), what: line('what', 1500), why: line('why', 800), checked: line('checked', 800), open: line('open', 800) };
    if (!e.who || e.what.length < 5) throw new R.Bad('Say who you are and what you changed.');
    noKeys(Object.values(e).join(' '));
    data.saveHandover(data.addEntry(h.text, e));
    return { saved: true };
  },
  async 'GET /api/handover/info'() {
    const h = data.handover();
    return { exists: !!h, updated: h && h.updated, lines: h ? h.text.split('\n').length : 0, older: data.handoverVersions() };
  },
  async 'POST /api/handover/preview'(req) {
    const b = await body(req, 2 * 1024 * 1024);
    const text = String(b.text || '');
    if (text.trim().length < 200 || !/^#/m.test(text)) throw new R.Bad('That does not look like the handover file (it should be a Markdown file with headings).');
    const h = data.handover();
    return { diff: data.handoverDiff(h ? h.text : '', text) };
  },
  async 'POST /api/handover'(req) {
    const b = await body(req, 2 * 1024 * 1024);
    const text = String(b.text || '');
    if (b.confirm !== true) throw new R.Bad('Confirm the change first.');
    if (text.trim().length < 200 || !/^#/m.test(text)) throw new R.Bad('That does not look like the handover file.');
    noKeys(text);
    data.saveHandover(text);
    return { saved: true, msg: 'The handover file is replaced. The older copy is kept.' };
  },
};

function noKeys(text) {
  if (/shpat_|shpss_|AKIA[0-9A-Z]{12}|AIza[\w-]{30}|gh[pousr]_\w{30}|-----BEGIN [A-Z ]*PRIVATE KEY/.test(text)) throw new R.Bad('This seems to hold a key or password. Take it out first: keys never go in the handover file.');
}
function route(method, p) {
  for (const k of Object.keys(routes)) {
    const [m, pat] = k.split(' ');
    if (m !== method) continue;
    if (pat === p) return [routes[k]];
    if (pat.endsWith('/:id') && p.startsWith(pat.slice(0, -3))) {
      const id = decodeURIComponent(p.slice(pat.length - 3));
      if (/^gid:\/\/shopify\/Metaobject\/\d+$/.test(id)) return [routes[k], id];
    }
  }
  return null;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

export async function handle(req, res) {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  const ip = ipOf(req);
  try {
    if (req.method === 'GET' && !p.startsWith('/api/')) {
      const phone = p === '/phone-config.js' || p.startsWith('/phone/');
      if (phone && !auth.cookieOk(auth.readCookie(req))) return send(res, 401, { error: 'Sign in first.' });
      if (p === '/phone-config.js') {
        res.writeHead(200, { 'content-type': TYPES['.js'], ...phoneSec() });
        return res.end(`window.__MSD=${JSON.stringify({ shop: cfg.shop, version: cfg.apiVersion, token: cfg.storefrontToken })};`);
      }
      const root = phone ? PHONE : PUB;
      const f = path.join(root, phone ? path.normalize(p.slice(7)) : p === '/' ? 'index.html' : path.normalize(p).replace(/^([/\\])+/, ''));
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', ...(phone ? phoneSec() : SEC), ...(/\.woff2$/.test(f) ? { 'cache-control': 'public, max-age=604800' } : {}) });
      return res.end(fs.readFileSync(f));
    }
    if (p === '/api/app-error' && req.method === 'OPTIONS') return send(res, 204, '', { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' });
    if (p === '/api/app-error' && req.method === 'POST') {
      // Counts only: a short kind such as "checkout_timeout". No customer details are taken.
      if (auth.tooMany('ae:' + ip, 60, 60e3)) return send(res, 429, { error: 'Too many' }, { 'access-control-allow-origin': '*' });
      auth.count('ae:' + ip, 60e3);
      const b = await body(req, 500).catch(() => ({}));
      const kind = typeof b.kind === 'string' && /^[a-z0-9_-]{2,40}$/.test(b.kind) ? b.kind : 'other';
      data.addAppError(kind);
      return send(res, 200, { ok: true }, { 'access-control-allow-origin': '*' });
    }
    const signedIn = auth.cookieOk(auth.readCookie(req));
    if (p === '/api/health' && req.method === 'GET') {
      // Public, for the daily outside check: only green or red. Signed in: the full list.
      let h = data.lastHealth();
      const fresh = h && Date.now() - Date.parse(h.at) < 5 * 60e3;
      const want = u.searchParams.get('run') === '1';
      if (!fresh || (want && signedIn) || (want && !auth.tooMany('hr:' + ip, 6, 36e5))) {
        if (!signedIn) auth.count('hr:' + ip, 36e5);
        h = await runHealth();
      }
      return send(res, h.state === 'ok' ? 200 : 503, signedIn ? h : { state: h.state, at: h.at });
    }
    if (p === '/api/me') return send(res, 200, { signedIn, passwordSet: cfg.password.length >= 10 });
    if (p === '/api/login' && req.method === 'POST') {
      if (auth.tooMany('lg:' + ip, 5, 15 * 60e3) || auth.tooMany('lg:all', 30, 36e5)) return send(res, 429, { error: 'Too many wrong tries. Wait 15 minutes.' });
      const b = await body(req, 2000);
      if (!auth.passwordOk(b.password)) {
        auth.count('lg:' + ip, 15 * 60e3);
        auth.count('lg:all', 36e5);
        return send(res, 401, { error: cfg.password.length >= 10 ? 'That password is wrong.' : 'No dashboard password is set on the server yet (DASHBOARD_PASSWORD, at least 10 characters).' });
      }
      return send(res, 200, { ok: true }, { 'set-cookie': auth.setCookie(auth.newCookie(), secure(req)) });
    }
    if (p === '/api/logout' && req.method === 'POST') return send(res, 200, { ok: true }, { 'set-cookie': auth.setCookie('', secure(req)) });

    if (!signedIn) return send(res, 401, { error: 'Sign in first.' });
    if (/^[a-z0-9.-]+$/i.test(req.headers.host || '') && secure(req)) here = req.headers.host;
    if (req.method !== 'GET' && req.headers['x-msd'] !== '1') return send(res, 403, { error: 'Refused.' });
    const old = /^\/api\/handover\/older\/([\w.-]+)$/.exec(p);
    if ((p === '/api/handover' || old) && req.method === 'GET') {
      const h = old ? { text: data.olderHandover(old[1]) } : data.handover();
      if (!h || h.text == null) return send(res, 404, { error: 'No handover file uploaded yet.' });
      res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8', 'content-disposition': 'attachment; filename="' + (old ? 'HANDOVER-' + old[1] : 'HANDOVER.md') + '"', ...SEC });
      return res.end(h.text);
    }
    const r = route(req.method, p);
    if (!r) return send(res, 404, { error: 'Not found' });
    return send(res, 200, await r[0](req, r[1]));
  } catch (e) {
    if (e instanceof R.Bad) return send(res, 400, { error: e.message });
    console.error(new Date().toISOString(), req.method, p, String(e && e.stack || e).slice(0, 500));
    return send(res, 502, { error: String(e && e.message || 'Something went wrong.').slice(0, 300) });
  }
}

// Hostinger stops an app that nobody has asked for anything in 5 minutes. While older orders are still being
// read, the dashboard asks itself for a small page so the reading is not cut off half way.
let here = '';
const awake = () => { if (here && orders.reading()) fetch(`https://${here}/api/me`, { signal: AbortSignal.timeout(8000) }).catch(() => {}); };

// Hostinger starts the app through its own loader (global LsNode), so argv is not this file there.
if (globalThis.LsNode || (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname)) {
  http.createServer(handle).listen(cfg.port, () => console.log(`MaxSmile dashboard on port ${cfg.port}`));
  // The dashboard checks itself every 6 hours, so a problem is found even if nobody opens it.
  setInterval(() => runHealth().catch(() => {}), 6 * 3600e3).unref();
  setTimeout(() => runHealth().catch(() => {}), 30e3).unref();
  // Order totals are kept fresh, so the Overview opens at once.
  setInterval(awake, 2 * 60e3).unref();
  setTimeout(() => orders.refresh(), 5e3).unref();
  setInterval(() => orders.refresh(), 3600e3).unref();
}
