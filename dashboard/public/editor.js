'use strict';
// "Edit app": the real app on a phone in the middle, its parts on the left, and the settings of the
// part you tapped on the right. Nothing reaches shoppers until "Put live".

// Parts of the home page in the app's own order: key, name in Shopify, everyday name, what it is.
const PARTS = [
  ['cats', 'Category icons and theme tiles', 'Category pictures', ''],
  ['hero', 'Big banners', 'Banners and top rows', ''],
  ['recent', 'Recently viewed', 'Recently viewed', 'Products this shopper opened earlier. The phone here shows an example; someone new to the app does not see it.'],
  ['offers', 'Offers for you', 'Payment offers', 'Money-off cards. The amounts come from Offers.'],
  ['mega', 'Mega Deals (only while a sale is live)', 'Mega Deals', 'A big sale block. It appears by itself only while a Mega Deals sale is running.'],
  ['theme', 'Festival or season picks', 'Festival or season picks', 'Products that suit the festival or season. It changes by itself with the look of the app.'],
  ['deal', 'Lightning deals', 'Lightning deals', 'Products with the biggest price drops, with a timer. The app picks them.'],
  ['videos', 'Shop videos', 'Product videos', 'Short product videos. Videos come from each product in Shopify.'],
  ['tiers', 'Shop by price', 'Shop by price', 'Quick buttons for products under a price.'],
  ['best', 'Best sellers', 'Best sellers grid', 'The products selling most. The app picks them.'],
  ['split', 'Split banner', 'Two small banners', 'Two half-width banners made by the app from your products.'],
  ['catA', 'Category rows, part 1', 'Category rows, first group', 'One row of products for each category. The order follows Category pictures.'],
  ['dotd', 'Deal of the day', 'Deal of the day', 'One product with a big discount. It changes every day by itself.'],
  ['newin', 'New arrivals', 'New arrivals', 'The products you added to Shopify most recently.'],
  ['wide', 'Free delivery banner', 'Free delivery banner', 'Tells shoppers when delivery is free. The amount comes from Offers.'],
  ['catB', 'Category rows, part 2', 'Category rows, second group', 'More category rows. The order follows Category pictures.'],
  ['videos2', 'Watch and shop videos', 'Watch and shop', 'A second row of product videos.'],
  ['combo', 'Combo offer', 'Combo offer', 'Products that go well together.'],
  ['catC', 'Category rows, part 3', 'Category rows, last group', 'The remaining category rows. The order follows Category pictures.'],
  ['grid', 'Trending grid', 'Trending', 'A grid of products to keep scrolling through.'],
];
const PART = Object.fromEntries(PARTS.map((p) => [p[0], p]));
const FREE = PARTS.slice(2).map((p) => p[0]); // these can be moved; the first two always stay on top
const AUTO = 'Auto (follow the calendar)';
const PLAIN = 'Everyday (plain MaxSmile look)';
const THEME = { [PLAIN]: 'default', 'Lohri and Sankranti': 'sankranti', 'Republic Day': 'republic', "Valentine's Day": 'valentine', Eid: 'eid', Holi: 'holi', 'Independence Day': 'independence', 'Raksha Bandhan': 'rakhi', 'Ganesh Chaturthi': 'ganesh', Onam: 'onam', 'Navratri and Dussehra': 'navratri', Diwali: 'diwali', Christmas: 'christmas', 'New Year': 'newyear', Winter: 'winter', Spring: 'spring', Summer: 'summer', Monsoon: 'monsoon', Kids: 'kids', Electronics: 'electronics', 'Car and bike': 'car', 'Home decor': 'home', Kitchen: 'kitchen', Cleaning: 'cleaning', Beauty: 'beauty', Health: 'health', Fashion: 'fashion', 'Mega Deals': 'mega' };
const LOOK = Object.fromEntries(Object.entries(THEME).map(([l, k]) => [k, l]));
const GLYPH = { strip: '%', 's:offers': '%', 's:tiers': '₹', 's:mega': '%', 's:dotd': '1' };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const day = (s) => (s ? new Date(s + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const c = s.slice(0, n + 1); return c.slice(0, Math.max(c.lastIndexOf(' '), 1)).trim(); };

let S = null; // what is live now, from Shopify
let D = null; // what you see on the phone
const U = { area: 'home', sel: '', blocks: [], theme: { t: '', n: '', c: '' }, themes: [], mode: 'edit', scr: 'home', ready: false, saving: false, tab: 'phone' };
let nid = 1;

const BF = ['title', 'subtitle', 'image', 'button_text', 'link_product', 'link_collection', 'link_theme', 'link_search', 'show_on', 'start_date', 'end_date'];
function draftOf(s) {
  const has = Object.fromEntries(s.sections.map((x) => [x.section, x]));
  const spot = PARTS.map(([key, label], i) => {
    const e = has[label];
    return { key, show: !e || e.show !== 'false', sort: e && e.sort_order !== '' && e.sort_order != null ? +e.sort_order : (i + 1) * 10 };
  });
  return {
    control: structuredClone(s.control),
    settings: structuredClone(s.settings),
    banners: s.banners.map((b) => ({ id: b.id, f: Object.fromEntries(BF.map((k) => [k, b[k] || ''])), live: b.live, img: b.refs.image && b.refs.image.image ? b.refs.image.image.url : '', prod: b.refs.link_product || null, col: b.refs.link_collection || null })),
    top: Object.fromEntries(spot.slice(0, 2).map((x) => [x.key, x.show])),
    order: spot.slice(2).map((x, i) => [x, i]).sort((a, b) => a[0].sort - b[0].sort || a[1] - b[1]).map(([x]) => ({ key: x.key, show: x.show })),
    fest: s.festivals.map((f) => ({ id: f.id, name: f.name || '', theme: f.theme, festival_date: f.festival_date || '', start_date: f.start_date || '', end_date: f.end_date || '', app_icon: f.app_icon || '', show: f.show !== 'false', live: f.live })),
  };
}

// The same settings the app gets, so the phone draws exactly what shoppers will see.
function forPhone() {
  const link = (b) => (b.f.link_product && b.prod ? { y: 'p', v: b.prod.handle } : b.f.link_collection && b.col ? { y: 'c', v: b.col.handle } : b.f.link_theme ? { y: 't', v: THEME[b.f.link_theme] } : b.f.link_search ? { y: 'q', v: b.f.link_search } : null);
  const o = D.control.offers;
  const s = D.settings;
  return {
    v: 1,
    ov: s.theme_override === AUTO ? null : { k: THEME[s.theme_override], u: s.override_until || '' },
    first: s.first_order_strip, own: s.own_banners_only,
    bn: D.banners.filter((b) => b.live).map((b) => ({ id: b.id, t: b.f.title, s: b.f.subtitle, c: b.f.button_text, img: b.img, lk: link(b), on: b.f.show_on && b.f.show_on !== 'All themes' ? THEME[b.f.show_on] : 'all', f: b.f.start_date, e: b.f.end_date })),
    hl: [...PARTS.slice(0, 2).map(([k], i) => ({ k, sh: D.top[k], o: (i + 1) * 10 })), ...D.order.map((x, i) => ({ k: x.key, sh: x.show, o: (i + 3) * 10 }))],
    fest: D.fest.filter((f) => f.live).map((f) => ({ k: THEME[f.theme], d: f.festival_date, l: f.name, s: f.start_date, e: f.end_date, sh: f.show })),
    ctl: { fo: o.first.on, fa: o.first.on && o.first.amount > 0 ? o.first.amount : null, fs: o.freeFrom === '' ? null : o.freeFrom, sf: o.fee === '' ? null : o.fee, pay: o.pay.filter((p) => p.on && p.off !== '').map((p) => [p.name, p.off]), cp: D.control.coupons.filter((c) => c.on).map((c) => [c.code, c.text]), best: D.control.rows.bestsellers, deals: D.control.rows.deals, cats: D.control.categories.map((c) => [c.id, c.on]) },
  };
}

// ----- what is different from live, in words -----
function layoutTodo() {
  const has = Object.fromEntries(S.sections.map((x) => [x.section, x]));
  const want = [...PARTS.slice(0, 2).map(([key], i) => ({ key, show: D.top[key], sort: (i + 1) * 10 })), ...D.order.map((x, i) => ({ key: x.key, show: x.show, sort: (i + 3) * 10 }))];
  return want.filter((w) => {
    const e = has[PART[w.key][1]];
    const now = { show: !e || e.show !== 'false', sort: e && e.sort_order ? +e.sort_order : (PARTS.findIndex((p) => p[0] === w.key) + 1) * 10 };
    return now.show !== w.show || now.sort !== w.sort;
  }).map((w) => ({ section: PART[w.key][1], show: w.show, sort_order: w.sort }));
}
const bnName = (b) => (b.f.title ? `“${b.f.title}”` : 'a picture banner');
function changes() {
  if (!S || !D) return [];
  const L = draftOf(S);
  const out = [];
  const was = new Map(L.banners.map((b) => [b.id, b]));
  const kept = new Set(D.banners.map((b) => b.id));
  const moved = !same(D.banners.filter((b) => was.has(b.id)).map((b) => b.id), L.banners.filter((b) => kept.has(b.id)).map((b) => b.id));
  D.banners.forEach((b, i) => {
    const w = was.get(b.id);
    if (!w) out.push({ k: 'banner', b, i, t: `New banner ${bnName(b)}` });
    else if (!same(w.f, b.f) || b.file) out.push({ k: 'banner', b, i, t: `Changed banner ${bnName(b)}` });
    else if (w.live !== b.live) out.push({ k: 'banner', b, i, t: `${b.live ? 'Show' : 'Hide'} banner ${bnName(b)}` });
    else if (moved || D.banners.some((x) => !was.has(x.id))) out.push({ k: 'banner', b, i, t: '', quiet: true });
  });
  if (moved) out.push({ k: 'note', t: 'New order of banners' });
  L.banners.filter((b) => !kept.has(b.id)).forEach((b) => out.push({ k: 'bannerGone', b, t: `Remove banner ${bnName(b)}` }));
  const a = L.control, c = D.control, ctl = [];
  if (a.rows.bestsellers !== c.rows.bestsellers) ctl.push(`Bestsellers row shows ${colName(c.rows.bestsellers)}`);
  if (a.rows.deals !== c.rows.deals) ctl.push(`Best deals row shows ${colName(c.rows.deals)}`);
  if (!same(a.categories, c.categories)) ctl.push('Category pictures');
  if (!same(a.offers.first, c.offers.first)) ctl.push('First order discount');
  if (a.offers.freeFrom !== c.offers.freeFrom || a.offers.fee !== c.offers.fee) ctl.push('Delivery');
  if (!same(a.offers.pay, c.offers.pay)) ctl.push('Payment offers');
  if (!same(a.coupons, c.coupons)) ctl.push('Coupons');
  if (ctl.length) out.push({ k: 'control', t: ctl });
  const x = L.settings, y = D.settings, set = [];
  if (x.theme_override !== y.theme_override || x.override_until !== y.override_until) set.push(y.theme_override === AUTO ? 'Look follows the calendar' : `Look: ${lookName(y.theme_override)}`);
  if (x.first_order_strip !== y.first_order_strip) set.push(`${y.first_order_strip ? 'Show' : 'Hide'} the offer line on top`);
  if (x.own_banners_only !== y.own_banners_only) set.push(y.own_banners_only ? 'Show only your banners' : 'Show the app’s automatic banners too');
  if (set.length) out.push({ k: 'settings', t: set });
  const lay = layoutTodo();
  if (lay.length) {
    const t = [];
    const vis = (o) => Object.fromEntries([...o.order.map((z) => [z.key, z.show]), ...Object.entries(o.top)]);
    const v0 = vis(L), v1 = vis(D);
    Object.keys(v1).forEach((k) => { if (v0[k] !== v1[k]) t.push(`${v1[k] ? 'Show' : 'Hide'} ${partName(k)}`); });
    if (!same(L.order.map((z) => z.key), D.order.map((z) => z.key))) t.push('New order of the home page');
    if (t.length) out.push({ k: 'layout', lay, t });
  }
  const fw = new Map(L.fest.map((f) => [f.id, f]));
  D.fest.forEach((f) => { const w = fw.get(f.id); if (!w || !same(w, f)) out.push({ k: 'fest', f, t: `${w ? 'Changed' : 'New'} festival date ${f.name || f.theme}` }); });
  L.fest.filter((f) => !D.fest.some((z) => z.id === f.id)).forEach((f) => out.push({ k: 'festGone', f, t: `Remove festival date ${f.name}` }));
  return out;
}
const colName = (hd) => { const c = S.collections.find((x) => x.handle === hd); return c ? c.title : hd; };
const lookName = (l) => (l === PLAIN ? 'Everyday' : l === AUTO ? 'Automatic' : l);
const partName = (k) => { const b = U.blocks.find((x) => x.id === 's:' + k); return b && b.title && !/^cat[ABC]$/.test(k) ? cut(b.title, 34) : PART[k][2]; };

async function putLive() {
  const todo = changes().filter((c) => c.k !== 'note');
  if (!todo.length || U.saving) return;
  const blank = D.banners.find((b) => b.f.title === 'Your headline here');
  if (blank) { pick('b:' + blank.id); return toast('Write a headline for your new banner first.', true); }
  U.saving = true; drawSave();
  const failed = [], late = [];
  const run = async (t, fn) => { try { const r = await fn(); if (r && r.live === false) late.push(t); return r; } catch (e) { failed.push(`${t}: ${e.message}`); return null; } };
  const words = (t) => (Array.isArray(t) ? t.join(', ') : t || 'Banner order');
  for (const c of todo) {
    if (c.k === 'banner') {
      const b = c.b;
      await run(words(c.t), async () => {
        if (b.file) { const up = await api('POST', '/api/upload', { name: b.file.name, type: b.file.type, data: b.img.split(',')[1] }); b.f.image = up.id; if (up.url) b.img = up.url; delete b.file; }
        const body = { ...b.f, sort_order: (c.i + 1) * 10, live: b.live };
        if (!/^new/.test(b.id)) return api('PUT', '/api/banners/' + encodeURIComponent(b.id), body);
        const r = await api('POST', '/api/banners', body);
        if (r.id) { if (U.sel === 'b:' + b.id) U.sel = 'b:' + r.id; b.id = r.id; }
        return r;
      });
    }
    if (c.k === 'bannerGone') await run(c.t, () => api('DELETE', '/api/banners/' + encodeURIComponent(c.b.id)));
    if (c.k === 'control') await run(words(c.t), () => api('PUT', '/api/control', D.control));
    // Your own banners must be saved before the automatic ones are switched off.
    if (c.k === 'settings') { if (D.settings.own_banners_only && failed.length) failed.push('The look and banner switches wait until the rest is saved'); else await run(words(c.t), () => api('PUT', '/api/settings', D.settings)); }
    if (c.k === 'layout') await run(words(c.t), () => api('PUT', '/api/layout', { sections: c.lay }));
    if (c.k === 'fest') await run(c.t, async () => {
      const { id, ...f } = c.f;
      if (!/^new/.test(id)) return api('PUT', '/api/festivals/' + encodeURIComponent(id), f);
      const r = await api('POST', '/api/festivals', f); if (r.id) c.f.id = r.id; return r;
    });
    if (c.k === 'festGone') await run(c.t, () => api('DELETE', '/api/festivals/' + encodeURIComponent(c.f.id)));
  }
  try {
    const s = await api('GET', '/api/state');
    S = s;
    if (!failed.length) D = draftOf(S);
  } catch (e) { failed.push(e.message); }
  U.saving = false;
  U.last = { failed, late, at: new Date() };
  if (failed.length) toast('Some changes were not saved. ' + failed[0], true);
  else if (late.length) toast('Saved in Shopify. The app’s own read does not show it yet; it can take a minute.', true);
  else toast('Live. Phones show it the next time the app is opened.');
  U.pop = failed.length > 0 || late.length > 0;
  refresh();
}
function undoAll() { D = draftOf(S); U.sel = ''; U.last = null; U.pop = false; refresh(); }

// ----- the phone -----
let frame = null, sendT = 0;
const tell = (m) => { if ('pick' in m) U.sent = m.pick; if (frame && frame.contentWindow && U.ready) frame.contentWindow.postMessage({ ms: 2, ...m }, location.origin); };
function show(more = {}) { clearTimeout(sendT); sendT = setTimeout(() => tell({ set: forPhone(), ...more }), 40); }
addEventListener('message', (e) => {
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin || !e.data || e.data.ms !== 1) return;
  const d = e.data;
  if (d.k === 'ready') { U.ready = true; try { frame.contentWindow.addEventListener('keydown', esc); } catch {} U.themes = d.themes || []; $('.stage').classList.add('ok'); tell({ mode: U.mode, set: forPhone(), scr: U.scr, pick: phoneId(U.sel) }); if (at === 'edit' && U.sel.startsWith('row:')) tell({ tab: 'default' }); }
  if (d.k === 'theme') { U.theme = d; if (d.auto) { U.auto = d.auto; if (U.autoN !== d.autoN) { U.autoN = d.autoN; if (at === 'home') drawOverview(); } } const st = $('.stage'); if (st && !d.scr.match(/^(prod|cart)$/)) { st.style.backgroundColor = d.c || ''; } if (U.area === 'look') drawPanel(); }
  if (d.k === 'blocks') { U.blocks = d.list; const p = phoneId(U.sel); if (p && p !== U.sent && U.scr === 'home') tell({ pick: p }); drawList(); if (!typing()) drawPanel(); }
  if (d.k === 'pick') U.sent = d.id;
  if (d.k === 'pick') pick(fromPhone(d.id), true);
});
const typing = () => { const a = document.activeElement; return a && a.closest('.panel') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName); };
// Names on the phone and names here: a banner of yours is known by its id, everything else by its place.
function fromPhone(id) { const b = U.blocks.find((x) => x.id === id); return b && b.bn && b.own ? 'b:' + b.bid : id; }
function phoneId(sel) {
  if (sel.startsWith('b:')) { const b = U.blocks.find((x) => x.bn && x.bid === sel.slice(2)); return b ? b.id : ''; }
  return sel;
}
function pick(sel, fromTap) {
  if (at === 'home') { U.sel = sel; U.area = 'home'; open('edit'); document.body.classList.add('open'); return; }
  U.sel = sel;
  U.area = 'home';
  document.body.classList.toggle('open', !!sel);
  if (sel) showPhone();
  drawList(); drawPanel(true);
  if (!fromTap) { if (U.scr !== 'home') { U.scr = 'home'; tell({ scr: 'home' }); drawStage(); } tell({ pick: phoneId(sel) }); }
  if (!fromTap && sel.startsWith('row:') && !blk(sel)) { tell({ tab: 'default' }); U.sent = ''; }
  if (fromTap) { const el = $('.list .on'); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  if (innerWidth < 900 && sel) setTimeout(() => tell({ look: phoneId(sel) }), 120);
}
// On a small screen the list and the phone take turns; picking something always brings the phone back.
function showPhone(list = false) {
  document.body.classList.toggle('showlist', list);
  document.querySelectorAll('.mtabs button').forEach((b, i) => b.setAttribute('aria-checked', String(list === (i === 1))));
  if (!list) requestAnimationFrame(fit);
}
function touch(panel) { show({ pick: phoneId(U.sel) }); drawList(); drawSave(); if (panel) drawPanel(); }
function refresh() { if (!$('.editor')) return; show({ pick: phoneId(U.sel) }); drawList(); drawPanel(true); drawSave(); }
function fit() {
  const st = $('.stage'), dev = $('.device');
  if (!st || !dev) return;
  const big = U.big && at === 'edit', phone = innerWidth < 900;
  let k, tall = 844, edge = 24;
  if (big && phone) { edge = 0; k = innerWidth / 390; tall = innerHeight / k; } // the app at its real size, edge to edge
  else if (big) { // as large as the screen allows: a shorter phone, so everything on it is bigger
    const W = st.clientWidth - 40; let H = st.clientHeight - 24;
    k = Math.min(1.8, H / 664, W / 414);
    const side = (st.clientWidth - 414 * k) / 2 > 190;
    if (!side) { H -= 52; k = Math.min(1.8, H / 664, W / 414); }
    st.classList.toggle('side', side);
    tall = Math.min(844, H / k - 24);
  } else k = Math.min(1, (st.clientHeight - (at === 'home' ? 40 : phone ? 124 : 96)) / 868, (st.clientWidth - 32) / 414);
  frame.style.height = `${tall}px`; dev.style.height = `${tall + edge}px`;
  dev.style.transform = `scale(${k.toFixed(3)})`;
  $('.devbox').style.cssText = `width:${(390 + edge) * k}px;height:${(tall + edge) * k}px`;
}
// The phone large, with the settings beside it. Nothing is reloaded, so changes that are not live yet stay.
function large(on) {
  U.big = on;
  document.body.classList.toggle('bigview', on);
  drawStage(); requestAnimationFrame(fit);
}
const esc = (e) => { if (e.key === 'Escape' && U.big && at === 'edit') { e.preventDefault(); large(false); } };
addEventListener('keydown', esc);
addEventListener('resize', fit);

// ----- left: the parts -----
function row({ id, name, sub, imgs = [], grip, eye, tag, wide, off }) {
  return h('li', { class: `it${U.sel === id ? ' on' : ''}${off ? ' off' : ''}`, 'data-id': id },
    grip ? h('span', { class: 'grip', title: 'Drag to move' }, icon('grip')) : h('span', { class: 'nogrip' }),
    h('button', { type: 'button', class: 'go', onclick: () => pick(id) },
      h('span', { class: wide ? 'th wide' : 'th' }, imgs.length ? pic(imgs[0]) : h('span', { class: 'gl' }, GLYPH[id] || icon(id === 's:wide' ? 'truck' : wide ? 'phone' : 'list', 18))),
      h('span', { class: 'nm' }, h('b', {}, name), sub && h('small', {}, sub)), tag && h('em', {}, tag)),
    eye && iconBtn(eye.on ? 'eye' : 'off', eye.on ? `Hide ${name}` : `Show ${name}`, () => { eye.set(!eye.on); touch(true); }, eye.on ? '' : 'dim'));
}
const blk = (id) => U.blocks.find((x) => x.id === id);
function bannerState(b) {
  if (!b.live) return 'Hidden';
  const t = today();
  if (b.f.start_date > t) return `Starts ${day(b.f.start_date)}`;
  if (b.f.end_date && b.f.end_date < t) return `Ended ${day(b.f.end_date)}`;
  if (U.ready && !U.blocks.some((x) => x.bid === b.id)) return b.f.show_on && b.f.show_on !== 'All themes' ? `Only with ${lookName(b.f.show_on)}` : '';
  return '';
}
function drawList() {
  const box = $('.list .scroll');
  if (!box || !D) return;
  if (document.querySelector('.drag')) return;
  const y = box.scrollTop;
  const areas = seg([['home', 'Home page'], ['offers', 'Offers'], ['look', 'Look']], U.area, (a) => go(a));
  $('.list .areas').replaceChildren(areas);
  if (U.area === 'offers') box.replaceChildren(offersList());
  else if (U.area === 'look') box.replaceChildren(lookList());
  else {
    const strip = blk('strip');
    const auto = D.settings.own_banners_only && D.banners.some((b) => b.live) ? [] : U.blocks.filter((x) => x.bn && !x.own);
    const mine = h('ul', {}, D.banners.map((b) => row({ id: 'b:' + b.id, name: b.f.title || 'Picture banner', sub: bannerState(b), imgs: b.img ? [b.img] : [], wide: true, grip: D.banners.length > 1, off: !b.live, eye: { on: b.live, set: (v) => { b.live = v; } } })));
    sortable(mine, (ids) => { D.banners = ids.map((i) => D.banners.find((b) => 'b:' + b.id === i)); touch(true); });
    const free = h('ul', {}, D.order.map((x) => { const b = blk('s:' + x.key); return row({ id: 's:' + x.key, name: partName(x.key), sub: !x.show ? 'Hidden' : b && b.empty ? (x.key === 'mega' ? 'Appears during a sale' : (U.theme.n ? `Not on the ${U.theme.n} tab` : 'Not showing right now')) : '', imgs: b ? b.imgs : [], grip: true, off: !x.show || (b && b.empty), eye: { on: x.show, set: (v) => { x.show = v; } } }); }));
    sortable(free, (ids) => { D.order = ids.map((i) => D.order.find((x) => 's:' + x.key === i)); touch(true); });
    const rowsShown = ['row:0', 'row:1'].map(blk);
    box.replaceChildren(...[
      h('h3', {}, 'Top of the page'),
      h('ul', {},
        row({ id: 'strip', name: 'Offer line', sub: strip ? cut(strip.title, 40) : 'Hidden', imgs: [], off: !D.settings.first_order_strip, eye: { on: D.settings.first_order_strip, set: (v) => { D.settings.first_order_strip = v; } } }),
        row({ id: 'cats', name: 'Category pictures', sub: D.top.cats ? `${D.control.categories.filter((c) => c.on).length} shown` : 'Hidden', imgs: (blk('cats') || {}).imgs || [], off: !D.top.cats, eye: { on: D.top.cats, set: (v) => { D.top.cats = v; } } }),
        blk('season') && row({ id: 'season', name: U.theme.n || 'Season picks', sub: 'Follows the look of the app', imgs: blk('season').imgs })),
      h('h3', {}, 'Banners', h('span', {}, D.top.hero ? 'Shoppers swipe through these' : 'Hidden')),
      mine,
      auto.length ? h('ul', {}, auto.map((b) => row({ id: b.id, name: cut(b.title, 38), sub: 'Made by the app', imgs: b.imgs, wide: false }))) : null,
      btn('Add a banner', addBanner, 'add', 'plus'),
      h('h3', {}, 'Product rows'),
      h('ul', {}, rowsShown.map((b, i) => row({ id: 'row:' + i, name: b ? b.title : ['Bestsellers', 'Best deals'][i], sub: `From ${colName(D.control.rows[i ? 'deals' : 'bestsellers'])}`, imgs: b ? b.imgs : [] }))),
      h('h3', {}, 'Rest of the page', h('span', {}, 'Drag to change the order')),
      free].filter(Boolean));
  }
  box.scrollTop = y;
}
function go(area) {
  U.area = area; U.sel = area === 'offers' ? 'o:first' : area === 'look' ? 'l:now' : '';
  document.body.classList.remove('open');
  U.scr = area === 'offers' ? 'home' : 'home';
  tell({ scr: U.scr, pick: '', look: 'top' });
  drawList(); drawPanel(true); drawStage();
  if (area !== 'home') offerScr();
}

// ----- right: settings of the picked part -----
let lastSel = null;
function drawPanel(top) {
  const box = $('.panel .scroll');
  if (!box || !D) return;
  const y = top || lastSel !== U.sel ? 0 : box.scrollTop;
  lastSel = U.sel;
  const [head, ...rest] = panel();
  $('.panel .head').replaceChildren(h('h2', {}, head), U.sel ? iconBtn('x', 'Close', () => { document.body.classList.remove('open'); if (U.area === 'home') pick(''); }) : '');
  box.replaceChildren(...rest.flat(2).filter(Boolean));
  box.scrollTop = y;
}
const say = (...t) => h('p', { class: 'say' }, ...t);
const strip3 = (b) => (b && b.imgs.length ? h('div', { class: 'strip3' }, b.imgs.slice(0, 4).map((s) => pic(s))) : null);
function panel() {
  const id = U.sel;
  if (id.startsWith('o:')) return offerPanel(id.slice(2));
  if (id.startsWith('l:')) return lookPanel(id.slice(2));
  if (id.startsWith('b:')) { const b = D.banners.find((x) => x.id === id.slice(2)); if (b) return bannerPanel(b); }
  if (id === 'strip') return ['Offer line', say('The thin line at the very top. It tells a new shopper about the first order discount.'), toggle('Show it in the app', D.settings.first_order_strip, (v) => { D.settings.first_order_strip = v; touch(); }), h('hr'), firstForm()];
  if (id === 'cats') return catsPanel();
  if (id === 'season') return ['Season picks', strip3(blk('season')), say('This block changes by itself with the festival or season. The app now has the ', h('b', {}, U.theme.n || 'Everyday'), ' look.'), btn('Change the look of the app', () => go('look'))];
  if (id.startsWith('row:')) return rowPanel(+id.slice(4));
  if (id.startsWith('x:')) { const b = blk(id); return [b ? b.title : 'Row', strip3(b), say(`This row belongs to the ${U.theme.n} look. The app picks its products by itself, so there is nothing to choose here.`), btn('Change the Bestsellers row', () => pick('row:0'))]; }
  if (id.startsWith('bn:')) return autoPanel(blk(id));
  if (id.startsWith('s:')) return partPanel(id.slice(2));
  return ['What do you want to change?',
    say('Tap a banner, a row or a picture on the phone. Its settings open here.'),
    U.auto && U.auto !== 'default' && U.theme.t === U.auto && say(`Shoppers now land on the ${U.autoN} tab. For the everyday page, tap “All” on the phone.`),
    say('You see every change on the phone first. Shoppers see it only after you press ', h('b', {}, 'Put live'), '.'),
    h('div', { class: 'quick' },
      btn('Add a banner', addBanner, '', 'plus'),
      btn('Change Bestsellers', () => pick('row:0')),
      btn('Change an offer', () => go('offers')),
      btn('Change the festival look', () => go('look'))),
    say(h('small', {}, 'The rows you do not touch keep working by themselves. Nothing has to be filled in.'))];
}
const mover = (list, i, after, a = 'Move up', b = 'Move down') => h('div', { class: 'two' },
  h('button', { type: 'button', class: 'btn', disabled: i <= 0, onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; after(); } }, a),
  h('button', { type: 'button', class: 'btn', disabled: i < 0 || i >= list.length - 1, onclick: () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; after(); } }, b));

function partPanel(k) {
  const b = blk('s:' + k), i = D.order.findIndex((x) => x.key === k), x = D.order[i];
  const link = { offers: ['Change the offers', () => go('offers')], wide: ['Change the free delivery amount', () => { go('offers'); pickO('delivery'); }], theme: ['Change the look of the app', () => go('look')], catA: 1, catB: 1, catC: 1 }[k];
  return [partName(k), strip3(b), say(PART[k][3]),
    b && b.all && b.all.length > 1 ? say('In it now: ', b.all.join(', ') + '.') : null,
    link === 1 ? btn('Change the category order', () => pick('cats')) : link ? btn(link[0], link[1]) : say(h('small', {}, 'It fills itself, so there is nothing to choose here. You can hide it or move it.')),
    h('hr'),
    toggle('Show it in the app', x.show, (v) => { x.show = v; touch(); }),
    mover(D.order, i, () => touch(true))];
}

// ----- product rows -----
let colQ = '';
function rowPanel(i) {
  const key = i ? 'deals' : 'bestsellers', b = blk('row:' + i), cur = D.control.rows[key], c = S.collections.find((x) => x.handle === cur);
  const list = h('div', { class: 'cols', role: 'radiogroup', 'aria-label': 'Collection for this row' });
  const draw = () => {
    const q = colQ.trim().toLowerCase();
    const L = S.collections.filter((x) => !q || x.title.toLowerCase().includes(q)).sort((p, n) => (n.handle === cur) - (p.handle === cur));
    list.replaceChildren(...L.slice(0, 60).map((x) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(x.handle === cur), disabled: x.count === 0, onclick: () => { D.control.rows[key] = x.handle; touch(true); } }, h('b', {}, x.title), h('small', {}, x.count === 0 ? 'Empty' : x.count == null ? '' : `${x.count} products`))),
      ...(L.length ? [] : [say('No collection has that name.')]));
  };
  draw();
  return [b ? b.title : i ? 'Best deals' : 'Bestsellers', strip3(b),
    U.auto && U.auto !== 'default' && say(`This row is on the “All” tab. The app opens on the ${U.autoN} tab first, and shoppers reach this row by tapping “All”.`),
    say('Shoppers now see the products of ', h('b', {}, c ? c.title : cur), ' here. ', cur === draftOf(S).control.rows[key] ? 'If these look right, leave it as it is.' : 'This is your change; it is not live yet.'),
    c && h('a', { class: 'btn', href: `https://admin.shopify.com/store/dealindiabazaar/collections/${c.id.split('/').pop()}`, target: '_blank', rel: 'noopener' }, icon('out', 18), 'Add or remove products in Shopify'),
    h('h4', {}, 'Show another collection'),
    say(h('small', {}, 'Pick one and look at the phone: the row fills with its products.')),
    h('input', { type: 'search', placeholder: 'Find a collection', value: colQ, 'aria-label': 'Find a collection', oninput: (e) => { colQ = e.target.value; draw(); } }), list];
}

// ----- category pictures -----
function catsPanel() {
  const names = Object.fromEntries(S.categories), ph = Object.fromEntries(((blk('cats') || {}).cats || []).map((c) => [c.id, c]));
  const L = D.control.categories;
  const ul = h('ul', { class: 'mini' }, L.map((c) => h('li', { 'data-id': c.id, class: c.on ? '' : 'off' }, h('span', { class: 'grip', title: 'Drag to move' }, icon('grip')), pic((ph[c.id] || {}).img || '', 'round'), h('b', {}, (ph[c.id] || {}).n || names[c.id] || c.id),
    iconBtn(c.on ? 'eye' : 'off', `${c.on ? 'Hide' : 'Show'} ${names[c.id]}`, () => { if (c.on && L.filter((x) => x.on).length === 1) return toast('At least one category must stay.', true); c.on = !c.on; touch(true); }, c.on ? '' : 'dim'))));
  sortable(ul, (ids) => { D.control.categories = ids.map((i) => L.find((c) => c.id === i)); touch(true); });
  return ['Category pictures', say('Drag to change the order. Tap the eye to hide a category from the app.'), ul];
}

// ----- banners -----
const COLOURS = [['#17407a', '#2b5fa6'], ['#a33a0b', '#c9581f'], ['#8f0b20', '#f6c445'], ['#0c5a56', '#1c8079'], ['#2b2350', '#5a49a0'], ['#2c5522', '#5c8a3c'], ['#7a1140', '#b02a63'], ['#26272b', '#f5a30a']];
const lighter = (c) => { const v = c.match(/\d+/g).slice(0, 3).map((x) => Math.round(+x + (255 - x) * 0.24)); return `rgb(${v.join()})`; };
const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); if (/^https:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('That photo could not be opened.')); i.src = src; });
// A finished banner picture: a flat colour with the product's own photos in two circles, room for the words on the left.
async function makePicture(photos, [bg, ring]) {
  const W = 1400, H = 700, cv = h('canvas', { width: W, height: H }), g = cv.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const imgs = [];
  for (const p of photos.slice(0, 2)) imgs.push(await loadImg(small(p, 1200)));
  const disc = (im, x, y, d, pad, col) => {
    g.fillStyle = col; g.beginPath(); g.arc(x + d / 2, y + d / 2, d / 2 + pad, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(x + d / 2, y + d / 2, d / 2, 0, 7); g.clip();
    g.fillStyle = '#fff'; g.fillRect(x, y, d, d);
    const r = Math.max(d / im.naturalWidth, d / im.naturalHeight), w = im.naturalWidth * r, t = im.naturalHeight * r;
    g.drawImage(im, x + (d - w) / 2, y + (d - t) / 2, w, t); g.restore();
  };
  if (imgs[0]) disc(imgs[0], 700, -70, 830, 22, ring);
  if (imgs[1]) disc(imgs[1], 600, 400, 270, 13, '#fff');
  return { data: cv.toDataURL('image/jpeg', 0.92), soft: imgs.some((i, n) => Math.min(i.naturalWidth, i.naturalHeight) < (n ? 200 : 480)) };
}
function setPicture(b, data, name) { b.img = data; b.f.image = ''; b.file = { name: name.replace(/[^\w.-]+/g, '-').slice(0, 50) + '.jpg', type: 'image/jpeg' }; }
const newBanner = (f = {}) => ({ id: 'new' + nid++, f: { ...Object.fromEntries(BF.map((k) => [k, ''])), ...f }, live: true, img: '', prod: null, col: null });
function addBanner() {
  const b = newBanner({ title: 'Your headline here', button_text: 'Shop now' });
  D.banners.unshift(b);
  U.sel = 'b:' + b.id; U.area = 'home'; b.fresh = true;
  document.body.classList.add('open'); showPhone();
  if (U.scr !== 'home') { U.scr = 'home'; tell({ scr: 'home' }); drawStage(); }
  touch(true);
}
// The app's automatic banners cannot be changed one by one in the app. So the ones showing now become
// your own banners, with the same words, and the automatic ones step aside.
async function makeMine(id) {
  const autos = U.blocks.filter((x) => x.bn && !x.own), want = Math.max(0, autos.findIndex((x) => x.id === id));
  const made = [];
  document.body.classList.add('busy');
  try {
    for (const [n, a] of autos.entries()) {
      const rgb = (a.bg.match(/rgb\([^)]+\)/g) || [])[0];
      const b = newBanner({ title: cut(a.title, 40), subtitle: cut(a.sub, 90), button_text: cut(a.cta, 18) || 'Shop now', show_on: S.choices.show_on.includes(LOOK[U.theme.t || 'default']) ? LOOK[U.theme.t || 'default'] : '' });
      const got = await Promise.all(a.handles.filter(Boolean).slice(0, 2).map((hd) => api('GET', '/api/products?handle=' + encodeURIComponent(hd)).then((r) => r.products[0]).catch(() => null)));
      const p = got.find(Boolean);
      if (p) { b.f.link_product = p.id; b.prod = { id: p.id, title: p.title, handle: p.handle }; } else if (S.choices.link_theme.includes(U.theme.n)) b.f.link_theme = U.theme.n;
      const photos = got.filter(Boolean).map((q) => q.images[0] && q.images[0].url).filter(Boolean);
      const r = await makePicture(photos.length ? photos : a.imgs, rgb ? [rgb, lighter(rgb)] : COLOURS[n % COLOURS.length]);
      setPicture(b, r.data, b.f.title || 'banner');
      made.push(b);
    }
    D.banners = [...D.banners, ...made];
    D.settings.own_banners_only = true;
    U.sel = 'b:' + made[want].id;
    touch(true);
  } catch (e) { toast(e.message, true); } finally { document.body.classList.remove('busy'); }
}
function autoPanel(b) {
  if (!b) return ['Banner', say('This banner is not showing now.')];
  const n = U.blocks.filter((x) => x.bn && !x.own).length;
  return [cut(b.title, 40), strip3(b), say('The app made this banner by itself from your products. It changes with the festival and season.'),
    btn('Change this banner', () => makeMine(b.id), 'main'),
    say(h('small', {}, n > 1 ? `The ${n} banners you see here become yours, with the same words, so you can change, move or remove each one. ` : 'It becomes yours, with the same words. ', U.theme.n ? `They show with the ${U.theme.n} look. When it ends, the app makes its own again.` : 'You can bring the automatic ones back any time.'))];
}
function bannerPanel(b) {
  const i = D.banners.indexOf(b), f = b.f;
  const kind = b.open || (f.link_product ? 'p' : f.link_collection ? 'c' : f.link_theme ? 't' : f.link_search ? 'q' : 'n');
  const clear = () => { f.link_product = f.link_collection = f.link_theme = f.link_search = ''; b.prod = b.col = null; };
  const autos = D.settings.own_banners_only;
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'hide', onchange: async (e) => {
    const x = e.target.files[0]; if (!x) return;
    try {
      const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('That file could not be read.')); r.readAsDataURL(x); });
      const im = await loadImg(url), k = Math.min(1, 1600 / im.naturalWidth), cv = h('canvas', { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) }), g = cv.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
      setPicture(b, cv.toDataURL('image/jpeg', 0.92), x.name.replace(/\.\w+$/, ''));
      b.warn = im.naturalWidth < 1000 ? `This picture is only ${im.naturalWidth} pixels wide, so it will look blurry. Use one at least 1000 wide.` : im.naturalWidth / im.naturalHeight < 1.6 ? 'This picture is taller than a banner, so the top and bottom are cut off. A picture twice as wide as it is high fits best.' : '';
      touch(true);
    } catch (er) { toast(er.message, true); }
    e.target.value = '';
  } });
  return [b.fresh ? 'New banner' : 'Banner',
    h('div', { class: 'bigpic' }, b.img ? h('img', { src: b.img, alt: '' }) : h('span', {}, 'No picture yet. The app shows its own colours.')),
    b.warn && h('p', { class: 'warn' }, b.warn),
    h('div', { class: 'two' }, btn('Upload picture', () => file.click()), btn(b.making ? 'Close' : 'From a product', () => { b.making = !b.making; drawPanel(); })), file,
    b.making && maker(b),
    field('Headline', text(f.title, (v) => { f.title = v; touch(); }, { maxlength: 40 }), 'Leave it empty if the words are already in your picture.'),
    field('Smaller line', text(f.subtitle, (v) => { f.subtitle = v; touch(); }, { maxlength: 90 })),
    h('h4', {}, 'When a shopper taps it, open'),
    seg([['p', 'Product'], ['c', 'Collection'], ['t', 'Page'], ['q', 'Search']], kind, (v) => { b.open = v; clear(); touch(true); }),
    kind === 'p' ? finder(b.prod ? b.prod.title : '', (p) => { clear(); f.link_product = p.id; b.prod = { id: p.id, title: p.title, handle: p.handle }; touch(true); })
      : kind === 'c' ? field('Collection', select([['', 'Choose one'], ...S.collections.filter((x) => x.count !== 0).map((x) => [x.id, x.title])], f.link_collection, (v) => { clear(); f.link_collection = v; const c = S.collections.find((x) => x.id === v); b.col = c ? { title: c.title, handle: c.handle } : null; touch(); }))
        : kind === 't' ? field('Page in the app', select([['', 'Choose one'], ...S.choices.link_theme.map((x) => [x, x])], f.link_theme, (v) => { clear(); f.link_theme = v; touch(); }))
          : kind === 'q' ? field('Search words', text(f.link_search, (v) => { clear(); f.link_search = v; touch(); }, { maxlength: 40, placeholder: 'room heater' })) : say(h('small', {}, 'Nothing opens yet. Choose one above.')),
    kind !== 'n' && field('Button words', text(f.button_text, (v) => { f.button_text = v; touch(); }, { maxlength: 18, placeholder: 'Shop now' })),
    h('details', { open: !!(f.start_date || f.end_date || (f.show_on && f.show_on !== 'All themes')) }, h('summary', {}, 'Show it only on some days'),
      h('div', { class: 'two' }, field('From', h('input', { type: 'date', value: f.start_date, oninput: (e) => { f.start_date = e.target.value; touch(); } })), field('Until', h('input', { type: 'date', value: f.end_date, oninput: (e) => { f.end_date = e.target.value; touch(); } }))),
      field('Together with', select(S.choices.show_on.map((x) => [x, x === 'All themes' ? 'Every look' : `${lookName(x)} only`]), f.show_on || 'All themes', (v) => { f.show_on = v === 'All themes' ? '' : v; touch(); }))),
    h('hr'),
    toggle('Show it in the app', b.live, (v) => { b.live = v; touch(); }),
    D.banners.length > 1 && mover(D.banners, i, () => touch(true), 'Move earlier', 'Move later'),
    toggle('Also show the app’s automatic banners', !autos, (v) => { D.settings.own_banners_only = !v; touch(); }, 'They follow the festival and season by themselves.'),
    btn('Remove this banner', () => { D.banners.splice(i, 1); if (!D.banners.length) D.settings.own_banners_only = false; pick(''); touch(true); }, 'bad')];
}
function finder(now, onpick) {
  const out = h('div', { class: 'found' });
  let t = 0, n = 0;
  const run = async (q) => {
    const my = ++n;
    out.replaceChildren(say('Looking in your store…'));
    try {
      const r = await api('GET', '/api/products?q=' + encodeURIComponent(q));
      if (my !== n) return;
      out.replaceChildren(...(r.products.length ? r.products.map((p) => h('button', { type: 'button', onclick: () => onpick(p) }, pic(p.images[0] ? p.images[0].url : ''), h('b', {}, p.title))) : [say('No product with that name is on sale.')]));
    } catch (e) { if (my === n) out.replaceChildren(h('p', { class: 'warn' }, e.message)); }
  };
  return h('div', { class: 'f' }, now && h('p', { class: 'now' }, icon('check', 18), now), h('input', { type: 'search', placeholder: now ? 'Find another product' : 'Type a product name', 'aria-label': 'Find a product', oninput: (e) => { clearTimeout(t); const q = e.target.value.trim(); if (q.length < 2) { n++; return out.replaceChildren(); } t = setTimeout(() => run(q), 300); } }), out);
}
function maker(b) {
  const m = b.make || (b.make = { c: 0, p: null });
  const draw = async () => {
    if (!m.p) return drawPanel();
    try {
      const r = await makePicture(m.p.images.slice(0, 2).map((x) => x.url), COLOURS[m.c]);
      setPicture(b, r.data, m.p.handle);
      b.warn = r.soft ? 'This product’s photo is small, so the banner may look soft. Try a product with a sharper photo.' : '';
      if (!b.f.link_product && !b.f.link_collection && !b.f.link_theme && !b.f.link_search) { b.f.link_product = m.p.id; b.prod = { id: m.p.id, title: m.p.title, handle: m.p.handle }; }
      if (b.fresh && b.f.title === 'Your headline here') b.f.title = cut(m.p.title, 40);
      touch(true);
    } catch (e) { toast(e.message, true); }
  };
  return h('div', { class: 'maker' }, h('h4', {}, 'Pick the product'), finder(m.p ? m.p.title : '', (p) => { if (!p.images.length) return toast('That product has no photo in Shopify.', true); m.p = p; draw(); }),
    h('h4', {}, 'Colour'), h('div', { class: 'sw' }, COLOURS.map(([a, c], i) => h('button', { type: 'button', 'aria-label': `Colour ${i + 1}`, 'aria-pressed': String(i === m.c), css: `background:${a};border-right:12px solid ${c}`, onclick: () => { m.c = i; draw(); } }))));
}

// ----- offers -----
const pickO = (k) => { showPhone(); U.sel = 'o:' + k; document.body.classList.add('open'); drawList(); drawPanel(true); offerScr(); };
function offerScr() {
  const scr = { 'o:pay': 'prod', 'o:delivery': 'cart', 'o:coupons': 'cart' }[U.sel] || 'home';
  if (scr !== U.scr) { U.scr = scr; tell({ scr }); drawStage(); }
  if (U.sel === 'o:first') tell({ look: 'top' });
}
function offersList() {
  const o = D.control.offers;
  const L = [['first', 'First order discount', o.first.on ? `₹${o.first.amount} off` : 'Hidden'], ['delivery', 'Delivery', `Free from ₹${o.freeFrom}, else ₹${o.fee}`], ['pay', 'Payment offers', o.pay.filter((p) => p.on).map((p) => `${p.name} ₹${p.off}`).join(', ') || 'Hidden'], ['coupons', 'Coupons in the cart', D.control.coupons.filter((c) => c.on).map((c) => c.code).join(', ') || 'None']];
  return h('ul', { class: 'plain' }, L.map(([k, n, s]) => h('li', { class: 'it' + (U.sel === 'o:' + k ? ' on' : '') }, h('button', { type: 'button', class: 'go', onclick: () => pickO(k) }, h('span', { class: 'nm' }, h('b', {}, n), h('small', {}, s))))));
}
function firstForm() {
  const o = D.control.offers.first;
  return h('div', {}, toggle('Give a first order discount', o.on, (v) => { o.on = v; touch(true); }),
    o.on && h('div', { class: 'two' }, field('Money off', rupees(o.amount, (v) => { o.amount = v; touch(); }, { min: 1, max: 1000 })), field('Shopify code', text(o.code, (v) => { o.code = v.toUpperCase().trim(); touch(); }))),
    o.on && say(h('small', {}, 'The amount must match this code in Shopify, Discounts. If the code is not active there, it will not go live.')));
}
function offerPanel(k) {
  const o = D.control.offers;
  if (k === 'first') return ['First order discount', say('What a new shopper gets on the first order in the app.'), firstForm()];
  if (k === 'delivery') return ['Delivery', say('What the app says about delivery in the cart and on products.'),
    h('div', { class: 'two' }, field('Free from', rupees(o.freeFrom, (v) => { o.freeFrom = v; touch(); }, { min: 0 })), field('Fee below that', rupees(o.fee, (v) => { o.fee = v; touch(); }, { min: 0 }))),
    h('p', { class: 'warn' }, 'This changes the words in the app only. Checkout charges what is set in Shiprocket and Shopify, so change it there too.')];
  if (k === 'pay') return ['Payment offers', say('Shown on products and on the home page.'),
    h('div', { class: 'rows' }, o.pay.map((p) => h('div', { class: 'r3' }, text(p.name, (v) => { p.name = v; touch(); }, { maxlength: 20, 'aria-label': 'Payment name' }), rupees(p.off, (v) => { p.off = v; touch(); }, { min: 0, max: 1000, 'aria-label': 'Money off' }), iconBtn(p.on ? 'eye' : 'off', p.on ? 'Hide' : 'Show', () => { p.on = !p.on; touch(true); }, p.on ? '' : 'dim')))),
    h('p', { class: 'warn' }, 'Shiprocket checkout gives this money off. Keep the amounts the same as there.')];
  const C = D.control.coupons;
  return ['Coupons in the cart', say('Up to 6 coupon cards that shoppers can use in the cart. A code must be active in Shopify, Discounts, or it will not go live.'),
    C.map((c, i) => h('div', { class: 'cpn' }, field('Code', text(c.code, (v) => { c.code = v.toUpperCase().trim(); touch(); })), field('What it says', text(c.text, (v) => { c.text = v; touch(); }, { maxlength: 60 })), h('div', { class: 'two' }, btn(c.on ? 'Hide' : 'Show', () => { c.on = !c.on; touch(true); }), btn('Remove', () => { C.splice(i, 1); touch(true); }, 'bad')))),
    C.length < 6 && btn('Add a coupon', () => { C.push({ code: '', text: '', on: true }); touch(true); }, 'add', 'plus')];
}

// ----- look: festival and season -----
const pickL = (k) => { showPhone(); U.sel = 'l:' + k; document.body.classList.add('open'); drawList(); drawPanel(true); };
function lookList() {
  const ov = D.settings.theme_override;
  return h('div', {}, h('ul', { class: 'plain' }, h('li', { class: 'it' + (U.sel === 'l:now' ? ' on' : '') }, h('button', { type: 'button', class: 'go', onclick: () => pickL('now') }, h('span', { class: 'dot', css: `background:${U.theme.c || '#ca0914'}` }), h('span', { class: 'nm' }, h('b', {}, `${U.theme.n || 'Everyday'} look`), h('small', {}, ov === AUTO ? 'Automatic, by the calendar' : D.settings.override_until ? `Chosen by you, until ${day(D.settings.override_until)}` : 'Chosen by you'))))),
    h('h3', {}, 'Festival dates you added'),
    D.fest.length ? h('ul', { class: 'plain' }, D.fest.map((f) => h('li', { class: 'it' + (U.sel === 'l:' + f.id ? ' on' : '') }, h('button', { type: 'button', class: 'go', onclick: () => pickL(f.id) }, h('span', { class: 'nm' }, h('b', {}, f.name || f.theme), h('small', {}, `${day(f.festival_date)}${f.show && f.live ? '' : ', switched off'}`)))))) : say(h('small', {}, 'None needed. The app knows the festival dates up to 2027.')),
    btn('Add or correct a date', () => { const f = { id: 'new' + nid++, name: '', theme: S.choices.festival[0], festival_date: '', start_date: '', end_date: '', app_icon: '', show: true, live: true }; D.fest.push(f); pickL(f.id); touch(); }, 'add', 'plus'));
}
function lookPanel(k) {
  if (k !== 'now') {
    const i = D.fest.findIndex((f) => f.id === k), f = D.fest[i];
    if (!f) return lookPanel('now');
    const on = (n) => (e) => { f[n] = e.target.value; touch(); };
    return ['Festival date', field('Name', text(f.name, (v) => { f.name = v; touch(); }, { maxlength: 40, placeholder: 'Diwali 2028' })),
      field('Festival', select(S.choices.festival.map((x) => [x, x]), f.theme, (v) => { f.theme = v; touch(); })),
      field('Date of the festival', h('input', { type: 'date', value: f.festival_date, oninput: on('festival_date') })),
      h('div', { class: 'two' }, field('Look starts', h('input', { type: 'date', value: f.start_date, oninput: on('start_date') }), 'Empty: 15 days before'), field('Look ends', h('input', { type: 'date', value: f.end_date, oninput: on('end_date') }), 'Empty: 2 days after')),
      field('App icon on the phone', select([['', 'Same as the look'], ...S.choices.app_icon.filter((x) => x !== 'Same as the theme').map((x) => [x, x])], f.app_icon, (v) => { f.app_icon = v; touch(); })),
      toggle('Celebrate this festival', f.show, (v) => { f.show = v; touch(); }, 'Off means the app skips it that year.'),
      btn('Remove this date', () => { D.fest.splice(i, 1); pickL('now'); touch(true); }, 'bad')];
  }
  const s = D.settings, col = Object.fromEntries(U.themes.map((t) => [t[0], t[2]]));
  return ['Look of the app', say('The app dresses itself for every festival and season. Leave it on automatic, or pick a look and see it on the phone.'),
    h('div', { class: 'looks', role: 'radiogroup', 'aria-label': 'Look' }, S.choices.theme_override.map((l) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(s.theme_override === l), onclick: () => { s.theme_override = l; if (l === AUTO) s.override_until = ''; touch(true); tell({ look: 'top' }); } }, h('i', { css: l === AUTO ? 'background:linear-gradient(90deg,#17407a 0 34%,#e08a00 34% 67%,#b3123b 67%)' : `background:${col[THEME[l]] || '#ca0914'}` }), l === AUTO ? 'Automatic' : lookName(l)))),
    s.theme_override !== AUTO && field('Keep it until', h('input', { type: 'date', value: s.override_until, min: today(), oninput: (e) => { s.override_until = e.target.value; touch(); } }), 'Empty means until you choose Automatic again.')];
}

// ----- middle and the save button -----
function drawStage() {
  const b = $('.views');
  if (!b) return;
  b.replaceChildren(seg([['home', 'Home'], ['prod', 'Product'], ['cart', 'Cart']], U.scr, (v) => { U.scr = v; tell({ scr: v, pick: '' }); drawStage(); }),
    h('button', { type: 'button', class: 'try', 'aria-pressed': String(U.mode === 'try'), onclick: () => { U.mode = U.mode === 'try' ? 'edit' : 'try'; tell({ mode: U.mode }); drawStage(); } }, U.mode === 'try' ? 'Back to editing' : 'Try it like a shopper'),
    h('button', { type: 'button', class: 'try bigb', 'aria-pressed': String(!!U.big), title: U.big ? 'Small view (Esc)' : '', onclick: () => large(!U.big) }, icon(U.big ? 'shrink' : 'grow', 17), U.big ? 'Close large view' : 'Large view'));
}
function drawSave() {
  const box = $('#save');
  if (!S || !D) return box.replaceChildren();
  const c = changes(), n = c.filter((x) => !x.quiet).flatMap((x) => x.t).filter(Boolean);
  document.body.classList.toggle('dirty', n.length > 0);
  if (U.saving) return box.replaceChildren(h('span', { class: 'busyline' }, 'Saving and checking in the app…'));
  if (!n.length) return box.replaceChildren(h('span', { class: 'live' }, icon('check', 18), 'Everything is live'));
  box.replaceChildren(...[
    h('button', { type: 'button', class: 'count', 'aria-expanded': String(!!U.pop), onclick: () => { U.pop = !U.pop; drawSave(); } }, `${n.length} ${n.length === 1 ? 'change' : 'changes'}`),
    btn('Put live', putLive, 'main'),
    U.pop && h('div', { class: 'pop' }, U.last && U.last.failed.length ? h('div', { class: 'warn' }, h('b', {}, 'Not saved yet'), U.last.failed.map((t) => h('p', {}, t))) : null, h('b', {}, 'Not live yet'), h('ul', {}, n.map((t) => h('li', {}, t))), btn('Undo all changes', undoAll, 'bad'))].filter(Boolean));
}
addEventListener('beforeunload', (e) => { if (document.body.classList.contains('dirty')) e.preventDefault(); });

function editor() {
  U.ready = false; U.big = false; document.body.classList.remove('bigview');
  frame = h('iframe', { src: 'phone/index.html', title: 'Your app, as shoppers see it' });
  const el = h('div', { class: 'editor' },
    h('section', { class: 'list', 'aria-label': 'Parts of the app' }, h('div', { class: 'areas' }), h('div', { class: 'scroll' })),
    h('section', { class: 'stage', 'aria-label': 'Phone' }, h('div', { class: 'views' }), h('div', { class: 'devbox' }, h('div', { class: 'device' }, frame)), h('p', { class: 'wait' }, 'Opening your app…')),
    h('section', { class: 'panel', 'aria-label': 'Settings' }, h('div', { class: 'head' }), h('div', { class: 'scroll' })),
    h('div', { class: 'mtabs' }, seg([['phone', 'Phone'], ['list', 'All parts']], U.tab, () => {})));
  el.querySelectorAll('.mtabs button').forEach((b, i) => b.addEventListener('click', () => { document.body.classList.remove('open'); showPhone(i === 1); }));
  requestAnimationFrame(() => { fit(); drawList(); drawPanel(true); drawStage(); drawSave(); });
  return el;
}
