'use strict';
// The pretend store for test/standin. Keeps everything in this page's memory.
(() => {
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
  // Buttons that tap the phone, for test tools that cannot reach inside it.
  addEventListener('load', () => { if (location.search !== '?tap') return; const bar = document.createElement('div'); bar.style.cssText = 'position:fixed;left:330px;bottom:4px;z-index:99;opacity:.02'; for (const [t, q] of [['T banner', '[data-bk="bn:0"]'], ['T all tab', '[data-htab="default"]'], ['T row', '[data-bk="row:0"]'], ['T strip', '[data-bk="strip"]']]) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => document.querySelector('iframe').contentDocument.querySelector(q).click(); bar.append(b); } document.body.append(bar); });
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
    if (m === 'GET /api/health') return R({ state: 'ok', at: new Date().toISOString(), checks: { a: { state: 'ok', msg: 'The app can read its settings (theme on Auto, built-in offers).' }, b: { state: 'ok', msg: 'The dashboard can save to Shopify.' }, c: { state: 'ok', msg: 'Every code the app shows is an active Shopify discount.' }, d: { state: 'ok', msg: 'The sign-in server answers.' }, e: { state: 'warn', msg: 'Alert email is not set up, so a red check is only shown here.', fix: 'Add the SES settings and ALERT_EMAIL on the host.' } } });
    if (m === 'GET /api/handover/info') return R({ exists: true, updated: '2026-12-26T09:00:00Z', lines: 1204, older: [] });
    return R({ ok: true });
  };
})();
