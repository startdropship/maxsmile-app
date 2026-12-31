'use strict';
// The pretend store for test/standin. Keeps everything in this page's memory.
(() => {
  const HAND = ["# Example app: handover", "", "## 1. In plain words", "", "- **The app** is a shopping app. Its settings live in `Shopify`,", "  so it works with the dashboard off.", "- Second point.", "", "## 5. Run and test", "", "```bash", "npm ci", "npm test        # nothing reaches the real store, and this is a long line that has to scroll sideways on a phone", "```", "", "- **Change an offer:**", "  1. Make the code in Shopify.", "  2. Put it on the dashboard.", "     Then press Put live.", "", "1. First", "2. Second", "", "## 11. Decisions and their reasons", "", "| When | What | Why | How |", "|---|---|---|---|", "| 13 Dec | Build a real app from the approved design | It should feel like the big shops | The shop page inside a real app |", "| 24 Dec | No silent failure | A change that does not show must never happen | Save is read back |", "", "## 15. Message", "", "<!-- message:start -->", "You are taking over this app. The attached HANDOVER.md is the whole story.", "", "Before you change anything", "1. Read it from top to bottom.", "2. Run the tests.", "<!-- message:end -->", "", "## Change log", "", "- 26 Dec 2026: second entry.", "", "- 24 Dec 2026: first entry."].join("\n");
  const F = window.fetch.bind(window);
  const R = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  const cols = [['best-seller', 'Best Seller', 42], ['best-deal', 'Best Deal', 36], ['kitchen-1', 'Kitchen', 318], ['car-accessories', 'Car Accessories', 211], ['home-decor', 'Home Decor', 164], ['winter-picks', 'Winter Picks', 58], ['gifts', 'Gifts', 73], ['old-sale', 'Old Sale', 0]].map(([handle, title, count], i) => ({ id: `gid://shopify/Collection/${i + 1}`, handle, title, count }));
  const names = [['juicer', 'Portable Juicer Blender'], ['inflator', 'Portable Air Compressor Tire Inflator'], ['roomheater', 'Mini Room Heater'], ['moonlamp', 'Moon Night Light Star Projector Lamp'], ['mop', 'Multi-Purpose Foldable Squeeze Mop'], ['teddy', 'Teddy Bear'], ['hotbag', 'Electric Hot Water Bag']];
  const prods = names.map(([k, title], i) => ({ id: `gid://shopify/Product/${i + 1}`, title, handle: k, status: 'ACTIVE', images: [{ url: `phone/img/${k}.jpg`, w: 600 }] }));
  const cats = [['home', 'Home & Kitchen'], ['kitchen', 'Kitchen'], ['household', 'Household'], ['lights', 'Lights & Lamps'], ['car', 'Car Accessories'], ['health', 'Health'], ['clothing', 'Clothing'], ['decor', 'Home Decor'], ['grooming', 'Personal Care'], ['kids', 'Kids Activities'], ['baby', 'Baby Care'], ['gadgets', 'Gadgets'], ['garden', 'Garden'], ['jewelry', 'Jewelry'], ['perfume', 'Perfume'], ['pets', 'Pets'], ['fashion', 'Fashion']];
  const T = ['Lohri and Sankranti', 'Republic Day', "Valentine's Day", 'Eid', 'Holi', 'Independence Day', 'Raksha Bandhan', 'Ganesh Chaturthi', 'Onam', 'Navratri and Dussehra', 'Diwali', 'Christmas', 'New Year'], W = ['Winter', 'Spring', 'Summer', 'Monsoon'], C = ['Kids', 'Electronics', 'Car and bike', 'Home decor', 'Kitchen', 'Cleaning', 'Beauty', 'Health', 'Fashion'];
  let n = 100;
  const db = {
    control: { offers: { first: { on: true, amount: 50, code: 'APP50' }, freeFrom: 300, fee: 50, pay: [{ name: 'UPI', off: 75, on: true }, { name: 'Credit card', off: 50, on: true }, { name: 'CRED', off: 60, on: true }, { name: 'Net banking', off: 55, on: true }] }, coupons: [{ code: 'FIRSTORDER', text: 'Extra ₹20 off your first order', on: true }], rows: { bestsellers: 'best-seller', deals: 'best-deal' }, categories: cats.map(([id]) => ({ id, on: true })) },
    settings: { theme_override: 'Auto (follow the calendar)', override_until: '', first_order_strip: true, own_banners_only: false }, banners: [], sections: [], festivals: [],
    collections: cols, categories: cats, payNames: [], controlSaved: false,
    choices: { theme_override: ['Auto (follow the calendar)', 'Everyday (plain MaxSmile look)', ...T, ...W], link_theme: [...T, ...W, ...C, 'Mega Deals'], show_on: ['All themes', 'Everyday (plain MaxSmile look)', ...T, ...W, ...C], festival: T, app_icon: ['Same as the theme', 'Plain MaxSmile icon', 'Christmas', 'Diwali'], section: [] },
  };
  // ?do=step~step plays a scenario by itself, for test tools that only take pictures. Steps:
  // p:<selector> taps in the phone, b:<words> presses a button here, t:<selector>=<text> types,
  // s:<selector> scrolls to it, d:<selector>=<px> drags it, w:<ms> waits, log shows what was sent to the store.
  addEventListener('load', async () => {
    const steps = (new URLSearchParams(location.search).get('do') || '').split('~').filter(Boolean);
    if (!steps.length) return;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), fail = (t) => { document.title = 'FAILED ' + t; const e = document.createElement('div'); e.style.cssText = 'position:fixed;top:0;left:0;right:0;background:#000;color:#ff0;font:14px monospace;padding:8px;z-index:999'; e.textContent = t; document.body.append(e); };
    if (/^(handover|health)$/.test(steps[0])) { for (let i = 0; i < 80 && typeof at === 'undefined'; i++) await wait(50); await wait(400); open(steps.shift()); await wait(900); }
    else if (steps[0] !== 'home') { location.hash = '#edit'; for (let i = 0; i < 80 && typeof at === 'undefined'; i++) await wait(50); for (let i = 0; i < 80 && !S; i++) await wait(50); open('edit'); } else steps.shift();
    window.confirm = () => true;
    addEventListener('error', (e) => fail(e.message + ' ' + e.filename + ':' + e.lineno)); addEventListener('unhandledrejection', (e) => fail(String(e.reason && e.reason.stack || e.reason)));
    for (let i = 0; i < 80 && !document.querySelector('.stage.ok'); i++) await wait(100);
    await wait(900);
    for (const st of steps) {
      const k = st.slice(0, 2), v = st.slice(2);
      if (k === 'w:') { await wait(+v); continue; }
      if (st === 'upload') { const i = document.querySelector('.hand input[type=file]'), t = new DataTransfer(); t.items.add(new File(['# Example\n\n## Change log\n\n- one entry\n'.repeat(9)], 'HANDOVER.md')); i.files = t.files; i.dispatchEvent(new Event('change')); await wait(900); continue; }
      if (st === 'log') { const e = document.createElement('pre'); e.style.cssText = 'position:fixed;inset:60px 0 0 0;background:#fff;font:12px/1.4 monospace;padding:12px;z-index:999;overflow:auto;white-space:pre-wrap;margin:0'; e.textContent = log.map((x) => x[0] + ' ' + JSON.stringify(x[1])).join('\n'); document.body.append(e); continue; }
      const [q, val] = /^[td]:/.test(st) ? [v.slice(0, v.lastIndexOf('=')), v.slice(v.lastIndexOf('=') + 1)] : [v];
      const root = k === 'p:' ? document.querySelector('iframe').contentDocument : document;
      const el = k === 'b:' ? [...document.querySelectorAll('button,a,summary,label')].find((x) => (x.textContent.trim() === q || x.getAttribute('aria-label') === q) && x.getClientRects().length) || [...document.querySelectorAll('button,a,label')].find((x) => x.textContent.includes(q) && x.getClientRects().length) : root.querySelector(q);
      if (!el) { fail('No ' + st); return; }
      if (k === 't:') { el.focus(); el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); } else if (k === 's:') el.scrollIntoView();
      else if (k === 'd:') { const g = el.querySelector('.grip'), r = g.getBoundingClientRect(), ev = (t, y) => g.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, clientX: r.x + 5, clientY: y })); g.setPointerCapture = () => {}; let y = r.y + 10; ev('pointerdown', y); for (let n = 0; n < 20; n++) { y += val / 20; ev('pointermove', y); await wait(15); } ev('pointerup', y); } else el.click();
      await wait(750);
    }
  });
  const pics = {}, log = (window.__saved = []);
  window.fetch = async (u, o = {}) => {
    u = String(u); if (!u.startsWith('/api/')) return F(u, o);
    const m = (o.method || 'GET') + ' ' + u.split('?')[0], b = o.body ? JSON.parse(o.body) : {}, q = new URL(u, location.href).searchParams;
    if (m !== 'GET /api/me') await new Promise((r) => setTimeout(r, 250));
    if (o.method && o.method !== 'GET') log.push([m, b.data ? { name: b.name, type: b.type, size: b.data.length } : b]);
    const live = { saved: true, live: true, msg: '' };
    const refs = (x) => ({ image: x.image ? { image: { url: pics[x.image] } } : null, link_product: prods.find((p) => p.id === x.link_product), link_collection: cols.find((c) => c.id === x.link_collection) });
    if (m === 'GET /api/me') return R({ signedIn: true, passwordSet: true });
    if (m === 'GET /api/state') return R({ ...db, banners: [...db.banners].sort((a, c) => a.sort_order - c.sort_order).map((x) => ({ ...x, refs: refs(x) })) });
    if (m === 'GET /api/overview') {
      const sp = new URLSearchParams(location.search), app = sp.has('app'), rnd = (i) => ((i * 7919 + 13) % 97) / 97, D0 = Date.now(), DAY = 864e5;
      const today = new Date(D0 + 5.5 * 36e5).toISOString().slice(0, 10), plus = (d, k) => new Date(Date.parse(d) + k * DAY).toISOString().slice(0, 10);
      const rng = (from, to) => {
        const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1, by = days === 1 ? 'hour' : days <= 62 ? 'day' : days <= 190 ? 'week' : 'month', bars = [];
        const one = (i) => { const w = by === 'hour' ? Math.round(rnd(i) * 3) : 38 + Math.round(rnd(i) * 22), a = app ? Math.round(w * 0.2) : 0; return { app: { orders: a, sales: a * 640, avg: a ? 598 : 0 }, web: { orders: w, sales: w * 741, avg: w ? 621 : 0 } }; };
        if (by === 'hour') for (let h = 0; h < 24; h++) bars.push({ h, ...one(h) });
        else for (let i = 0; i < days; i++) { const d = plus(from, i), l = bars[bars.length - 1], x = one(i); if (by === 'day' || !l || (by === 'week' ? i % 7 === 0 : d.slice(0, 7) !== l.d.slice(0, 7))) bars.push({ d, ...x }); else { l.e = d; for (const k of ['app', 'web']) { l[k].orders += x[k].orders; l[k].sales += x[k].sales; } } }
        const nowH = new Date(D0 + 5.5 * 36e5).getUTCHours(); bars.forEach((b, i) => { const s = b.app.sales + b.web.sales, k = 0.72 + rnd(i + 41) * 0.55, o = b.app.orders + b.web.orders; b.avg = o ? 590 + Math.round(rnd(i) * 70) : 0; b.was = { app: { orders: 0, sales: 0, avg: 0 }, web: by === 'hour' ? { orders: Math.round(rnd(i + 5) * 3), sales: Math.round(rnd(i + 5) * 3) * 741, avg: 610 } : { orders: Math.round(o * k), sales: Math.round(s * k), avg: 600 + Math.round(rnd(i + 9) * 60) }, avg: 610 }; if (by === 'hour' && to === today && i > nowH) { b.later = true; b.web = { orders: 0, sales: 0, avg: 0 }; b.app = { orders: 0, sales: 0, avg: 0 }; } });
        const t = (k, average) => { const x = bars.reduce((x, b) => ({ orders: x.orders + b[k].orders, sales: x.sales + b[k].sales }), { orders: 0, sales: 0 }), back = Math.round(x.sales * 0.031); return { ...x, average, back, placed: x.sales + back }; }, A = t('app', 598), W = t('web', 621), add = (p, q) => ({ orders: p.orders + q.orders, sales: p.sales + q.sales, back: p.back + q.back, placed: p.placed + q.placed }), all = { ...add(A, W), average: 618 };
        const pays = (x) => { const o = Math.round(x.orders * 0.46), s = Math.round(x.placed * 0.44); return { online: { orders: o, sales: s, got: s, due: 0 }, cod: { orders: x.orders - o, sales: x.placed - s, got: Math.round((x.placed - s) * 0.08), due: Math.round((x.placed - s) * 0.87), part: x.orders > 40 ? 3 : 0 } }; };
        const codes = [['Paid online', 61, 75, 'The discount for paying online, not cash on delivery'], ['First order offer', 58, 20, 'The discount on a first order'], ['Google Shopping price', 33, 71, 'A lower price shown in Google Shopping ads. A code for one shopper, for one hour'], ['UPI code', 17, 35, 'The UPI code at checkout'], ['Buy 2, get 15% off', 9, 212, ''], ['Buy 4, pay for 3', 2, 780, '']].map(([name, n, off, note]) => { const c = Math.max(1, Math.round((n * days) / 7)); return { name, note, n: c, off: c * off }; }), products = prods.slice(0, 26).map((p, i) => ({ id: i, title: p.title, img: p.images[0].url, n: 1 + (26 - i) * days, sum: (1 + (26 - i) * days) * (199 + ((i * 131) % 900)) }));
        const cut = (x, k) => ({ ...x, orders: Math.round(x.orders * k), sales: Math.round(x.sales * (days === 7 ? 0.89 : 1.07)), average: 641 });
        const T = all.orders, S1 = all.placed, bit = (id, name, k, camps = []) => ({ id, name, n: Math.round(T * k), sum: Math.round(S1 * k), camps: camps.map(([nm, raw, num, q]) => ({ name: nm, raw, num, n: Math.max(1, Math.round(T * k * q)), sum: Math.round(S1 * k * q) })) });
        const srcs = [bit('google', 'Google Ads', 0.62, [['', '24049862802', '24049862802', 0.4], ['Juicer, all India', '24135244509', '24135244509', 0.35], ['standard shopping 26th feb', 'standard-shopping-26th-feb (Google Ads account ending 4270)', '', 0.25]]), bit('meta', 'Facebook and Instagram', 0.2, [['SR product test catalog campaign 27 11 26', 'SR_product_test_catalog_campaign_27-11-26', '', 0.6], ['soothing massage gel', 'soothing-massage-gel', '', 0.4]]), ...(app ? [bit('app', 'The app', 0.1)] : []), bit('direct', 'No tag on the link', 0.05), bit('whatsapp', 'WhatsApp', 0.02, [['Checkout 148688', 'Checkout-148688', '', 1]]), bit('chatgpt', 'ChatGPT', 0.01)].filter((x) => x.n);
        return { sources: srcs, from, to, days, by, pay: { app: pays(A), web: pays(W), all: pays(all) }, now: { app: A, web: W, all }, before: from < '2023-08-01' ? null : { app: cut(A, 0.94), web: cut(W, 0.94), all: cut(all, 0.94) }, bars, codes: { app: app ? codes.slice(0, 2) : [], web: codes, all: codes }, products: { app: app ? products.slice(1, 4) : [], web: products, all: products } };
      };
      const min = '2023-04-18', late = sp.has('late'), ask = q.get('from') ? { from: q.get('from') < min ? min : q.get('from'), to: q.get('to') } : null;
      return R({ ranges: { 1: rng(today, today), 7: rng(plus(today, -6), today), 28: rng(plus(today, -27), today) }, asked: ask && { ...ask, range: late ? null : rng(ask.from, ask.to) }, today, min, back: late ? '2025-08-30' : min, oldDone: !late, synced: D0 - 12e4, reading: false, busy: false, error: '', appEver: app, errors: {} });
    }
    if (m === 'PUT /api/campaign-name') return R({ saved: true });
    if (m === 'GET /api/products') { const hd = q.get('handle'), s = (q.get('q') || '').toLowerCase(); return R({ products: hd ? prods.filter((p) => p.handle === hd) : prods.filter((p) => p.title.toLowerCase().includes(s)) }); }
    if (m === 'POST /api/upload') { const id = `gid://shopify/MediaImage/${n++}`; pics[id] = `data:${b.type};base64,${b.data}`; return R({ id, url: '' }); }
    if (m === 'POST /api/banners') { const id = `gid://shopify/Metaobject/${n++}`; db.banners.push({ ...b, id }); return R({ ...live, id }); }
    const id = decodeURIComponent(m.split('/').pop());
    if (m.startsWith('PUT /api/banners/')) { Object.assign(db.banners.find((x) => x.id === id), b); return R(live); }
    if (m.startsWith('DELETE /api/banners/')) { db.banners = db.banners.filter((x) => x.id !== id); return R(live); }
    if (m === 'PUT /api/control') { if (b.offers.first.code === 'BAD1') return R({ error: 'BAD1 is not a discount code in Shopify.' }, 400); db.control = b; return R(live); }
    if (m === 'PUT /api/settings') { db.settings = b; return R(live); }
    if (m === 'PUT /api/layout') { for (const s of b.sections) { db.sections = db.sections.filter((x) => x.section !== s.section); db.sections.push({ section: s.section, show: String(s.show), sort_order: String(s.sort_order) }); } return R(live); }
    if (m === 'POST /api/festivals') { const i = `gid://shopify/Metaobject/${n++}`; db.festivals.push({ ...b, id: i, show: String(b.show) }); return R({ ...live, id: i }); }
    if (m === 'GET /api/health') return R({ state: 'ok', at: new Date().toISOString(), checks: { a: { state: 'ok', msg: 'The app can read its settings (theme on Auto, built-in offers).' }, b: { state: 'ok', msg: 'The dashboard can save to Shopify.' }, c: { state: 'ok', msg: 'Every code the app shows is an active Shopify discount.' }, d: { state: 'ok', msg: 'The sign-in server answers.' }, s: { state: 'ok', msg: 'Stock updated 2027-01-01 13:36 IST from Inventory file 01-01-2027.csv: 12 changed, 2482 already right.' }, s2: { state: 'bad', msg: 'The stock update planned for 2027-01-01 13:30 IST did not run. The last one was 2026-12-31 19:36 IST.', fix: 'Open the "Daily stock update" run on GitHub or check the supplier folder.' }, e: { state: 'warn', msg: 'Alert email is not set up, so a red check is only shown here.', fix: 'Add the SES settings and ALERT_EMAIL on the host.' } } });
    if (m === 'GET /api/handover') return new Response(HAND, { headers: { 'content-type': 'text/markdown' } });
    if (m === 'POST /api/handover/preview') return R({ diff: { added: 12, removed: 4, lostHeads: [], lostEntries: ['- 24 Dec 2026: the first entry of the log, which this file leaves out'] } });
    if (m === 'GET /api/handover/info') return R({ exists: true, updated: '2026-12-26T09:00:00Z', lines: 60, older: ['2026-12-26T09-10-11-120Z.md', '2026-12-24T07-58-00-000Z.md'] });
    return R({ ok: true });
  };
})();
