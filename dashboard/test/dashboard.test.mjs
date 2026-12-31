// Runs the dashboard against a stand-in Shopify on this machine. Nothing here reaches the real store.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const store = { objects: new Map(), n: 1, discounts: { 'APP50-36W4MUKP7P5B': 'ACTIVE', FIRSTORDER: 'ACTIVE', OLDCODE: 'EXPIRED' }, collections: ['best-seller', 'best-deal', 'kitchen-1'], lag: 0, sfCalls: 0, adminCalls: 0 };
const key = (t, h) => `${t}/${h}`;
const node = (o) => ({ id: o.id, handle: o.handle, updatedAt: '2026-12-26T00:00:00Z', capabilities: { publishable: { status: o.status } }, fields: Object.entries(o.fields).map(([k, value]) => ({ key: k, value: value === '' ? null : value, reference: null })) });
const setFields = (o, list) => { for (const f of list) o.fields[f.key] = f.value; };

const mock = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    const out = (j) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (req.url === '/admin/oauth/access_token') return out({ access_token: 'shpat_test', expires_in: 86399 });
    if (req.method === 'GET') return out({ ok: true });
    const { query: q, variables: v } = JSON.parse(b || '{}');
    if (req.url.startsWith('/api/')) {
      store.sfCalls++;
      if (store.lag > 0) { store.lag--; return out({ data: { metaobjects: { nodes: [] } } }); }
      const nodes = [...store.objects.values()].filter((o) => o.type === v.t && o.status === 'ACTIVE').map((o) => ({ handle: o.handle, fields: node(o).fields.map(({ key, value }) => ({ key, value })) }));
      return out({ data: { metaobjects: { nodes } } });
    }
    store.adminCalls++;
    if (q.includes('metaobjectUpsert')) {
      const k = key(v.h.type, v.h.handle);
      const o = store.objects.get(k) || { id: `gid://shopify/Metaobject/${store.n++}`, type: v.h.type, handle: v.h.handle, status: 'ACTIVE', fields: {} };
      setFields(o, v.m.fields);
      store.objects.set(k, o);
      return out({ data: { metaobjectUpsert: { metaobject: node(o), userErrors: [] } } });
    }
    if (q.includes('metaobjectCreate')) {
      const o = { id: `gid://shopify/Metaobject/${store.n}`, type: v.m.type, handle: `${v.m.type}-${store.n++}`, status: v.m.capabilities ? v.m.capabilities.publishable.status : 'ACTIVE', fields: {} };
      setFields(o, v.m.fields);
      store.objects.set(key(o.type, o.handle), o);
      return out({ data: { metaobjectCreate: { metaobject: node(o), userErrors: [] } } });
    }
    if (q.includes('metaobjectUpdate')) {
      const o = [...store.objects.values()].find((x) => x.id === v.id);
      setFields(o, v.m.fields);
      if (v.m.capabilities) o.status = v.m.capabilities.publishable.status;
      return out({ data: { metaobjectUpdate: { metaobject: node(o), userErrors: [] } } });
    }
    if (q.includes('metaobjectDelete')) {
      for (const [k, o] of store.objects) if (o.id === v.id) store.objects.delete(k);
      return out({ data: { metaobjectDelete: { deletedId: v.id, userErrors: [] } } });
    }
    if (q.includes('metaobjects(type')) return out({ data: { metaobjects: { nodes: [...store.objects.values()].filter((o) => o.type === v.t).map(node) } } });
    if (q.includes('codeDiscountNodeByCode')) {
      const s = store.discounts[v.c];
      return out({ data: { codeDiscountNodeByCode: s ? { codeDiscount: { __typename: 'DiscountCodeBasic', title: v.c, status: s } } : null } });
    }
    if (q.includes('productByIdentifier')) return out({ data: { productByIdentifier: v.h === 'moon-lamp' ? { id: 'gid://shopify/Product/9', title: 'Moon lamp', handle: 'moon-lamp', status: 'ACTIVE', media: { nodes: [{ preview: { image: { url: 'https://cdn.shopify.com/a.jpg', width: 900 } } }, {}] } } : null } });
    if (q.includes('collectionByIdentifier')) return out({ data: { collectionByIdentifier: store.collections.includes(v.h) ? { id: 'gid://shopify/Collection/1', title: v.h } : null } });
    if (q.includes('collections(')) return out({ data: { collections: { nodes: store.collections.map((h, i) => ({ id: `gid://shopify/Collection/${i + 1}`, handle: h, title: h, productsCount: { count: 3 } })) } } });
    if (q.includes('shop { name }')) return out({ data: { shop: { name: 'Test' } } });
    return out({ errors: [{ message: 'unknown query in the stand-in' }] });
  });
});

let base, srv, timing;
const jar = { c: '' };
async function call(method, p, body, extra = {}) {
  const r = await fetch(base + p, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(jar.c ? { cookie: jar.c } : {}), 'x-msd': '1', ...extra }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie');
  if (sc) jar.c = sc.split(';')[0];
  const t = await r.text();
  let j = null;
  try { j = JSON.parse(t); } catch {}
  return { status: r.status, j, t };
}

test.before(async () => {
  await new Promise((ok) => mock.listen(0, ok));
  process.env.SHOPIFY_BASE = `http://127.0.0.1:${mock.address().port}`;
  process.env.SHOPIFY_CLIENT_ID = 'id';
  process.env.SHOPIFY_CLIENT_SECRET = 'secret';
  process.env.DASHBOARD_PASSWORD = 'correct horse battery';
  process.env.SIGNIN_SERVER_URL = process.env.SHOPIFY_BASE; // answers 200 on any path
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'msd-'));
  const m = await import('../server.js');
  timing = m.timing;
  timing.tries = 3;
  timing.wait = () => 20;
  srv = http.createServer(m.handle);
  await new Promise((ok) => srv.listen(0, ok));
  base = `http://127.0.0.1:${srv.address().port}`;
});
test.after(() => { srv.close(); mock.close(); });

test('nothing works before sign-in, and a wrong password is refused', async () => {
  assert.equal((await call('GET', '/api/state')).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'nope' })).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'correct horse battery' })).status, 200);
  assert.match(jar.c, /^msd=v1\./);
});

test('pages are served, files outside public are not', async () => {
  assert.match((await call('GET', '/')).t, /MaxSmile app dashboard/);
  assert.equal((await call('GET', '/..%2Fserver.js')).status, 404);
  assert.equal((await call('GET', '/../lib/config.js')).status, 404);
});

test('a change without the dashboard header is refused', async () => {
  assert.equal((await call('PUT', '/api/settings', { theme_override: 'Diwali' }, { 'x-msd': '0' })).status, 403);
});

test('state shows the app\'s built-in values before anything is saved', async () => {
  const r = await call('GET', '/api/state');
  assert.equal(r.status, 200);
  assert.equal(r.j.controlSaved, false);
  assert.equal(r.j.control.offers.first.amount, 50);
  assert.equal(r.j.settings.theme_override, 'Auto (follow the calendar)');
});

test('saving offers writes to Shopify and is Live only when the app read shows it', async () => {
  const s = (await call('GET', '/api/state')).j.control;
  s.offers.first.amount = 60;
  s.offers.pay[2].on = false;
  const r = await call('PUT', '/api/control', s);
  assert.equal(r.status, 200, r.t);
  assert.equal(r.j.live, true);
  const saved = store.objects.get('app_control/main');
  assert.equal(JSON.parse(saved.fields.offers).first.amount, 60);
  assert.equal((await call('GET', '/api/state')).j.control.offers.first.amount, 60);
});

test('when the app read does not show the change, the screen says so and never says Live', async () => {
  const s = (await call('GET', '/api/state')).j.control;
  s.offers.fee = 40;
  store.lag = 10;
  const r = await call('PUT', '/api/control', s);
  store.lag = 0;
  assert.equal(r.status, 200);
  assert.equal(r.j.saved, true);
  assert.equal(r.j.live, false);
  assert.match(r.j.msg, /does not show it yet/);
});

test('blocked codes, unknown codes, inactive codes and bad collections are refused before anything is written', async () => {
  const s = (await call('GET', '/api/state')).j.control;
  const before = store.objects.get('app_control/main').fields.offers;
  for (const [mut, re] of [
    [(c) => { c.coupons.push({ code: 'WEL' + 'COME10', text: 'x', on: true }); }, /never be shown/],
    [(c) => { c.coupons.push({ code: 'NOSUCHCODE', text: 'Ten off', on: true }); }, /not a discount code/],
    [(c) => { c.coupons.push({ code: 'OLDCODE', text: 'Old', on: true }); }, /not active/],
    [(c) => { c.rows.deals = 'missing-collection'; }, /no collection/],
    [(c) => { c.offers.first.amount = 5000; }, /whole number/],
    [(c) => { c.categories = c.categories.map((x) => ({ ...x, on: false })); }, /At least one category/],
  ]) {
    const c = structuredClone(s);
    mut(c);
    const r = await call('PUT', '/api/control', c);
    assert.equal(r.status, 400, r.t);
    assert.match(r.j.error, re);
  }
  assert.equal(store.objects.get('app_control/main').fields.offers, before);
});

test('a switched-off coupon may keep a code that is not in Shopify', async () => {
  const s = (await call('GET', '/api/state')).j.control;
  s.coupons.push({ code: 'NOTYET', text: 'Coming soon', on: false });
  const r = await call('PUT', '/api/control', s);
  assert.equal(r.status, 200, r.t);
  assert.equal(r.j.live, true);
});

test('theme settings save, and a date is dropped when the theme is Auto', async () => {
  let r = await call('PUT', '/api/settings', { theme_override: 'Diwali', override_until: '2027-11-10', first_order_strip: false, own_banners_only: true });
  assert.equal(r.j.live, true, r.t);
  const f = store.objects.get('app_settings/main').fields;
  assert.deepEqual([f.theme_override, f.override_until, f.first_order_strip, f.own_banners_only], ['Diwali', '2027-11-10', 'false', 'true']);
  r = await call('PUT', '/api/settings', { theme_override: 'Auto (follow the calendar)', override_until: '2027-11-10' });
  assert.equal(r.j.live, true);
  assert.equal(store.objects.get('app_settings/main').fields.override_until, '');
  assert.equal((await call('PUT', '/api/settings', { theme_override: 'Made up' })).status, 400);
});

test('a banner can be added, hidden and removed, each checked against the app read', async () => {
  let r = await call('POST', '/api/banners', { title: 'Winter sale', subtitle: 'Heaters from ₹499', link_theme: 'Winter', live: true });
  assert.equal(r.j.live, true, r.t);
  const id = r.j.id;
  r = await call('PUT', '/api/banners/' + encodeURIComponent(id), { title: 'Winter sale', live: false });
  assert.equal(r.j.live, true, r.t); // hidden means the app no longer sees it
  assert.equal([...store.objects.values()].find((o) => o.id === id).status, 'DRAFT');
  assert.equal((await call('POST', '/api/banners', { subtitle: 'no headline, no picture' })).status, 400);
  assert.equal((await call('POST', '/api/banners', { title: 'x', start_date: '2027-02-01', end_date: '2027-01-01' })).status, 400);
  r = await call('DELETE', '/api/banners/' + encodeURIComponent(id));
  assert.equal(r.j.live, true, r.t);
  assert.equal([...store.objects.values()].some((o) => o.id === id), false);
});

test('home sections and festival dates save with the app\'s limits', async () => {
  let r = await call('PUT', '/api/sections', { section: 'Shop videos', show: false, sort_order: 15 });
  assert.equal(r.j.live, true, r.t);
  assert.equal(store.objects.get('app_home_section/shop-videos').fields.show, 'false');
  assert.equal((await call('PUT', '/api/sections', { section: 'Not a section' })).status, 400);
  r = await call('POST', '/api/festivals', { name: 'Diwali 2028', theme: 'Diwali', festival_date: '2028-10-17', live: true });
  assert.equal(r.j.live, true, r.t);
  assert.equal((await call('POST', '/api/festivals', { name: 'Too early', theme: 'Diwali', festival_date: '2028-10-17', start_date: '2028-01-01' })).status, 400);
});

test('health: the public answer is only green or red, the signed-in answer lists each check', async () => {
  const pub = await fetch(base + '/api/health?run=1').then((x) => x.json());
  assert.deepEqual(Object.keys(pub).sort(), ['at', 'state']);
  const full = await call('GET', '/api/health?run=1');
  assert.ok(full.j.checks.app_reads && full.j.checks.codes && full.j.checks.signin);
  assert.equal(full.j.checks.codes.state, 'ok');
  store.discounts['APP50-36W4MUKP7P5B'] = 'EXPIRED';
  const red = await call('GET', '/api/health?run=1');
  assert.equal(red.status, 503);
  assert.equal(red.j.checks.codes.state, 'bad');
  store.discounts['APP50-36W4MUKP7P5B'] = 'ACTIVE';
});

test('app errors are counted without any customer details', async () => {
  const r = await fetch(base + '/api/app-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'checkout_timeout', email: 'a@b.c' }) });
  assert.equal(r.status, 200);
  const f = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'app-errors.json'), 'utf8'));
  assert.equal(Object.values(f)[0].checkout_timeout, 1);
  assert.doesNotMatch(JSON.stringify(f), /a@b\.c/);
});

test('handover: preview shows what changes, keys are refused, older copies are kept', async () => {
  const one = '# Handover\n\n## What is built\n' + 'line\n'.repeat(60);
  const two = '# Handover\n\n## What is built\n' + 'line\n'.repeat(60) + '## Next\nmore\n';
  assert.equal((await call('POST', '/api/handover', { text: one })).status, 400); // not confirmed
  assert.equal((await call('POST', '/api/handover', { text: one, confirm: true })).status, 200);
  const p = await call('POST', '/api/handover/preview', { text: two });
  assert.equal(p.j.diff.added, 2);
  assert.equal((await call('POST', '/api/handover', { text: two + 'shpat_abc123', confirm: true })).status, 400);
  assert.equal((await call('POST', '/api/handover', { text: two, confirm: true })).status, 200);
  const info = await call('GET', '/api/handover/info');
  assert.equal(info.j.older.length, 1);
  assert.match((await call('GET', '/api/handover')).t, /## Next/);
  assert.match((await call('GET', '/api/handover/older/' + info.j.older[0])).t, /What is built/);
  assert.equal((await call('GET', '/api/handover/older/..%2fHANDOVER.md')).status, 404);
  // an entry goes on top of the log and nothing older moves
  const log = two + '\n## Change log\n\n- 24 Dec: first\n  second line\n- 13 Dec: start\n';
  await call('POST', '/api/handover', { text: log, confirm: true });
  assert.equal((await call('POST', '/api/handover/entry', { who: 'Ravi', what: '' })).status, 400);
  assert.equal((await call('POST', '/api/handover/entry', { who: 'Ravi', what: 'key shpat_abc' })).status, 400);
  assert.equal((await call('POST', '/api/handover/entry', { who: 'Ravi', what: 'Fixed the cart.', checked: 'phone' })).status, 200);
  const now = (await call('GET', '/api/handover')).t;
  assert.match(now, /## Change log\n\n- .*by Ravi: Fixed the cart\. Checked: phone\n\n- 24 Dec: first\n  second line\n- 13 Dec: start\n$/);
  const cut = await call('POST', '/api/handover/preview', { text: now.replace(/- 24 Dec: first\n  second line\n/, '') });
  assert.deepEqual(cut.j.diff.lostEntries, ['- 24 Dec: first second line']);
  assert.deepEqual((await call('POST', '/api/handover/preview', { text: now })).j.diff.lostEntries, []);
});

test('five wrong passwords from one address lock it out', async () => {
  const save = jar.c;
  jar.c = '';
  for (let i = 0; i < 4; i++) await call('POST', '/api/login', { password: 'wrong' });
  assert.equal((await call('POST', '/api/login', { password: 'correct horse battery' })).status, 429);
  jar.c = save;
});

test('the order of the home page is saved in one go and checked against the app', async () => {
  const sections = [{ section: 'Lightning deals', show: true, sort_order: 30 }, { section: 'Recently viewed', show: false, sort_order: 40 }];
  const r = await call('PUT', '/api/layout', { sections });
  assert.equal(r.status, 200, r.t);
  assert.equal(r.j.live, true);
  assert.equal(store.objects.get('app_home_section/recently-viewed').fields.show, 'false');
  assert.equal(store.objects.get('app_home_section/lightning-deals').fields.sort_order, '30');
  assert.equal((await call('PUT', '/api/layout', { sections: [sections[0], sections[0]] })).status, 400);
  assert.equal((await call('PUT', '/api/layout', { sections: [{ section: 'Nope', show: true }] })).status, 400);
  assert.equal((await call('PUT', '/api/layout', {})).status, 400);
});

test('a product is found by its handle, with its photos', async () => {
  const r = await call('GET', '/api/products?handle=moon-lamp');
  assert.deepEqual(r.j.products[0].images, [{ url: 'https://cdn.shopify.com/a.jpg', w: 900 }]);
  assert.deepEqual((await call('GET', '/api/products?handle=gone')).j.products, []);
});

test('the live phone needs a sign-in, may only read the store, and cannot be framed elsewhere', async () => {
  const get = (p, cookie) => fetch(base + p, { headers: cookie ? { cookie } : {} });
  assert.equal((await get('/phone-config.js')).status, 401);
  assert.equal((await get('/phone/index.html')).status, 401);
  // The phone's files stay outside public/, where the host would hand them out without a sign-in.
  assert.equal(fs.existsSync(new URL('../public/phone', import.meta.url)), false);
  if (fs.existsSync(new URL('../phone/index.html', import.meta.url))) assert.equal((await get('/phone/index.html', jar.c)).status, 200);
  assert.equal((await get('/phone/..%2fserver.js', jar.c)).status, 404);
  const c = await get('/phone-config.js', jar.c);
  assert.equal(c.status, 200);
  const js = await c.text();
  assert.match(js, /^window\.__MSD=\{"shop":/);
  assert.doesNotMatch(js, /shpat_|secret|horse/);
  const csp = c.headers.get('content-security-policy');
  assert.match(csp, /frame-ancestors 'self'/);
  assert.match(csp, /connect-src https:\/\/[a-z.]+myshopify\.com;/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
  assert.match((await get('/')).headers.get('content-security-policy'), /frame-ancestors 'none'/);
});
