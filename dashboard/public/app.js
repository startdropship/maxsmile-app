'use strict';
// The dashboard screens. Every text goes in with textContent, never as HTML.
const $ = (s) => document.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
};
async function api(method, path, body) {
  const r = await fetch(path, { method, headers: body ? { 'content-type': 'application/json', 'x-msd': '1' } : { 'x-msd': '1' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login') { showSignin(); throw new Error('Sign in again.'); }
  if (!r.ok && !(path === '/api/health' && r.status === 503)) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

let S = null; // the state from Shopify
const PAGES = [['offers', 'Offers'], ['coupons', 'Coupons'], ['rows', 'Home rows'], ['categories', 'Categories'], ['theme', 'Theme'], ['banners', 'Banners'], ['sections', 'Home sections'], ['festivals', 'Festivals'], ['health', 'Health'], ['handover', 'Handover']];

// A Save button with its result line: Saving, then Live, Saved but not live yet, or the error.
function saver(label, run) {
  const out = h('span', { class: 'msg' });
  const pill = h('span', { class: 'pill', hidden: true });
  const btn = h('button', { class: 'primary', type: 'button', onclick: go }, label);
  async function go() {
    btn.disabled = true;
    pill.hidden = false; pill.className = 'pill wait'; pill.textContent = 'Saving and checking the app';
    out.textContent = '';
    try {
      const r = await run();
      if (r && r.live) { pill.className = 'pill ok'; pill.textContent = 'Live'; }
      else if (r && r.saved) { pill.className = 'pill warn'; pill.textContent = 'Saved, not in the app yet'; btn.textContent = 'Check again'; }
      else { pill.className = 'pill ok'; pill.textContent = 'Done'; }
      out.textContent = (r && r.msg) || '';
      await load(false);
    } catch (e) {
      pill.className = 'pill bad'; pill.textContent = 'Not saved'; out.textContent = e.message;
    } finally { btn.disabled = false; }
  }
  return h('div', { class: 'bar' }, btn, pill, out);
}

const num = (v) => (v === '' || v == null ? '' : Number(v));
const field = (label, input, hint) => h('label', {}, label, input, hint ? h('span', { class: 'muted small' }, hint) : null);
const checkbox = (label, checked, onchange) => h('label', {}, h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), label);
const select = (list, value, onchange, empty) => h('select', { onchange: (e) => onchange(e.target.value) }, empty !== undefined ? h('option', { value: '' }, empty) : null, list.map((x) => (Array.isArray(x) ? h('option', { value: x[0], selected: x[0] === value }, x[1]) : h('option', { value: x, selected: x === value }, x))));

const pages = {
  offers() {
    const c = structuredClone(S.control);
    const o = c.offers;
    return [
      h('h2', {}, 'Offers'),
      h('p', { class: 'muted' }, 'What the app shows about money off and delivery. A code shown in the app must be an active discount in Shopify; Save checks this.'),
      h('div', { class: 'card' },
        h('h3', {}, 'First app order'),
        checkbox('Show the first-order offer', o.first.on, (v) => { o.first.on = v; }),
        h('div', { class: 'row' },
          field('Amount off (₹)', h('input', { type: 'number', min: 1, max: 1000, value: o.first.amount, oninput: (e) => { o.first.amount = num(e.target.value); } })),
          field('Shopify discount code', h('input', { value: o.first.code, oninput: (e) => { o.first.code = e.target.value.toUpperCase(); } }), 'Must already exist in Shopify > Discounts.')),
        h('h3', {}, 'Delivery'),
        h('div', { class: 'row' },
          field('Free delivery from (₹)', h('input', { type: 'number', min: 0, value: o.freeFrom, oninput: (e) => { o.freeFrom = num(e.target.value); } })),
          field('Delivery fee below that (₹)', h('input', { type: 'number', min: 0, value: o.fee, oninput: (e) => { o.fee = num(e.target.value); } }))),
        h('p', { class: 'muted small' }, 'This changes what the app says. What checkout charges is set in Shiprocket and Shopify; keep them the same.'),
        h('h3', {}, 'Payment offers shown in the app'),
        h('div', {}, o.pay.map((p) => h('div', { class: 'row3' },
          field('Name', h('input', { value: p.name, maxlength: 20, oninput: (e) => { p.name = e.target.value; } })),
          field('₹ off', h('input', { type: 'number', min: 0, max: 1000, value: p.off, oninput: (e) => { p.off = num(e.target.value); } })),
          checkbox('Show', p.on, (v) => { p.on = v; }),
          h('span', {})))),
        h('p', { class: 'muted small' }, 'These are shown as information. The money off itself is given by Shiprocket checkout.'),
        saver('Save offers', () => api('PUT', '/api/control', c))),
    ];
  },
  coupons() {
    const c = structuredClone(S.control);
    const box = h('div', {});
    const draw = () => {
      box.replaceChildren(...c.coupons.map((x, i) => h('div', { class: 'row3' },
        field('Words shown', h('input', { value: x.text, maxlength: 60, oninput: (e) => { x.text = e.target.value; } })),
        field('Code', h('input', { value: x.code, oninput: (e) => { x.code = e.target.value.toUpperCase(); } })),
        checkbox('Show', x.on, (v) => { x.on = v; }),
        h('button', { class: 'danger', type: 'button', onclick: () => { c.coupons.splice(i, 1); draw(); } }, 'Remove'))));
    };
    draw();
    return [
      h('h2', {}, 'Coupons'),
      h('p', { class: 'muted' }, 'Coupon cards in the app cart, up to 6. Each code must be an active discount in Shopify.'),
      h('div', { class: 'card' }, box,
        h('button', { type: 'button', onclick: () => { if (c.coupons.length < 6) { c.coupons.push({ code: '', text: '', on: true }); draw(); } } }, 'Add a coupon'),
        saver('Save coupons', () => api('PUT', '/api/control', c))),
    ];
  },
  rows() {
    const c = structuredClone(S.control);
    const cols = S.collections.map((x) => [x.handle, `${x.title}${x.count != null ? ` (${x.count})` : ''}`]);
    return [
      h('h2', {}, 'Home rows'),
      h('p', { class: 'muted' }, 'Which Shopify collection fills each row on the app home page. To feature a product, add it to that collection in Shopify.'),
      h('div', { class: 'card' },
        field('Bestsellers row', select(cols, c.rows.bestsellers, (v) => { c.rows.bestsellers = v; })),
        field('Best deals row', select(cols, c.rows.deals, (v) => { c.rows.deals = v; })),
        saver('Save home rows', () => api('PUT', '/api/control', c))),
    ];
  },
  categories() {
    const c = structuredClone(S.control);
    const names = Object.fromEntries(S.categories);
    const box = h('div', { class: 'list' });
    const draw = () => box.replaceChildren(...c.categories.map((x, i) => h('div', { class: 'item' },
      h('span', { class: 'grow' }, names[x.id] || x.id),
      checkbox('Show', x.on, (v) => { x.on = v; }),
      h('button', { type: 'button', disabled: i === 0, onclick: () => { [c.categories[i - 1], c.categories[i]] = [c.categories[i], c.categories[i - 1]]; draw(); } }, 'Up'),
      h('button', { type: 'button', disabled: i === c.categories.length - 1, onclick: () => { [c.categories[i + 1], c.categories[i]] = [c.categories[i], c.categories[i + 1]]; draw(); } }, 'Down'))));
    draw();
    return [h('h2', {}, 'Categories'), h('p', { class: 'muted' }, 'Which category tiles show in the app, and in what order.'), h('div', { class: 'card' }, box, saver('Save categories', () => api('PUT', '/api/control', c)))];
  },
  theme() {
    const s = structuredClone(S.settings);
    return [
      h('h2', {}, 'Theme'),
      h('p', { class: 'muted' }, 'The app follows the festival and season calendar by itself. Pick a theme to show it on every phone instead. This is the app only; the website\'s look is set in the Shopify theme.'),
      h('div', { class: 'card' },
        field('Theme to show', select(S.choices.theme_override, s.theme_override, (v) => { s.theme_override = v; })),
        field('Show that theme until', h('input', { type: 'date', value: s.override_until, oninput: (e) => { s.override_until = e.target.value; } }), 'Empty means until you set it back to Auto.'),
        checkbox('Show the first-order offer strip on home', s.first_order_strip, (v) => { s.first_order_strip = v; }),
        checkbox('While one of my banners is live, hide the built-in banners', s.own_banners_only, (v) => { s.own_banners_only = v; }),
        saver('Save theme', () => api('PUT', '/api/settings', s))),
    ];
  },
  banners() {
    const list = h('div', { class: 'list' }, S.banners.length ? S.banners.map((b) => h('div', { class: 'item' },
      b.refs.image && b.refs.image.image ? h('img', { src: b.refs.image.image.url, alt: '' }) : h('span', {}),
      h('div', { class: 'grow' }, h('div', {}, b.title || '(picture only)'), h('div', { class: 'muted small' }, [b.live ? 'Live' : 'Hidden', b.start_date && `from ${b.start_date}`, b.end_date && `until ${b.end_date}`].filter(Boolean).join(' · '))),
      h('button', { type: 'button', onclick: () => editBanner(b) }, 'Edit'))) : h('div', { class: 'item muted' }, 'No banners of your own yet. The app shows its built-in banners.'));
    return [h('h2', {}, 'Banners'), h('p', { class: 'muted' }, 'Banners at the top of the app home page.'), list, h('div', { class: 'bar' }, h('button', { class: 'primary', type: 'button', onclick: () => editBanner(null) }, 'Add a banner'))];
  },
  sections() {
    const have = Object.fromEntries(S.sections.map((x) => [x.section, x]));
    return [
      h('h2', {}, 'Home sections'),
      h('p', { class: 'muted' }, 'Hide or move a part of the app home page. Default places are 10, 20, 30 and so on, in this order.'),
      h('div', { class: 'list' }, S.choices.section.map((name, i) => {
        const cur = have[name];
        const st = { section: name, show: cur ? cur.show !== 'false' : true, sort_order: cur && cur.sort_order ? cur.sort_order : '' };
        return h('div', { class: 'item' },
          h('div', { class: 'grow' }, name, h('div', { class: 'muted small' }, `Default place ${(i + 1) * 10}`)),
          checkbox('Show', st.show, (v) => { st.show = v; }),
          h('input', { type: 'number', min: 0, max: 9999, placeholder: 'Place', value: st.sort_order, style: 'width:90px', oninput: (e) => { st.sort_order = e.target.value; } }),
          saver('Save', () => api('PUT', '/api/sections', st)),
          cur ? h('button', { type: 'button', onclick: async () => { await api('DELETE', '/api/sections/' + encodeURIComponent(cur.id)); await load(); } }, 'Reset') : null);
      })),
    ];
  },
  festivals() {
    return [
      h('h2', {}, 'Festivals'),
      h('p', { class: 'muted' }, 'The app knows festival dates up to 2027. Add a later year, or correct a date.'),
      h('div', { class: 'list' }, S.festivals.length ? S.festivals.map((f) => h('div', { class: 'item' },
        h('div', { class: 'grow' }, f.name, h('div', { class: 'muted small' }, `${f.theme} · ${f.festival_date}${f.live ? '' : ' · Hidden'}`)),
        h('button', { type: 'button', onclick: () => editFestival(f) }, 'Edit'))) : h('div', { class: 'item muted' }, 'No festival dates added. The app uses its built-in calendar.')),
      h('div', { class: 'bar' }, h('button', { class: 'primary', type: 'button', onclick: () => editFestival(null) }, 'Add a festival date')),
    ];
  },
  health() {
    const box = h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Checking...'));
    const run = async (force) => {
      try {
        const r = await api('GET', '/api/health' + (force ? '?run=1' : ''));
        box.replaceChildren(
          h('div', { class: 'bar' }, h('span', { class: 'pill ' + (r.state === 'ok' ? 'ok' : 'bad') }, r.state === 'ok' ? 'All good' : 'Needs attention'), h('span', { class: 'muted small' }, 'Checked ' + new Date(r.at).toLocaleString())),
          ...Object.values(r.checks || {}).map((c) => h('div', { class: 'check' }, h('span', { class: 'pill ' + c.state }, c.state === 'ok' ? 'OK' : c.state === 'warn' ? 'Note' : 'Problem'), h('div', {}, c.msg, c.fix ? h('div', { class: 'muted small' }, c.fix) : null))),
          h('div', { class: 'bar' }, h('button', { type: 'button', onclick: () => run(true) }, 'Check now')));
      } catch (e) { box.replaceChildren(h('p', { class: 'msg' }, e.message)); }
    };
    run(false);
    return [h('h2', {}, 'Health'), h('p', { class: 'muted' }, 'The dashboard checks this by itself every 6 hours and emails you when something is red.'), box];
  },
  handover() {
    const info = h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Loading...'));
    const out = h('div', {});
    api('GET', '/api/handover/info').then((r) => {
      info.replaceChildren(
        h('p', {}, r.exists ? `Current file: ${r.lines} lines, updated ${new Date(r.updated).toLocaleString()}.` : 'No handover file uploaded yet.'),
        r.older.length ? h('p', { class: 'muted small' }, `${r.older.length} older copies kept.`) : null,
        h('div', { class: 'bar' },
          r.exists ? h('a', { href: '/api/handover', download: 'HANDOVER.md' }, h('button', { class: 'primary', type: 'button' }, 'Handover: download the file')) : null,
          h('label', {}, 'Upload a newer file', h('input', { type: 'file', accept: '.md,text/markdown,text/plain', onchange: upload }))),
        out);
    }).catch((e) => info.replaceChildren(h('p', { class: 'msg' }, e.message)));
    async function upload(e) {
      const f = e.target.files[0];
      if (!f) return;
      const text = await f.text();
      try {
        const { diff } = await api('POST', '/api/handover/preview', { text });
        out.replaceChildren(
          h('p', {}, `This adds ${diff.added} lines and removes ${diff.removed}.`),
          diff.lostHeads.length ? h('p', { class: 'pill bad' }, `It drops these sections: ${diff.lostHeads.join(', ')}`) : null,
          saver('Replace the handover file', () => api('POST', '/api/handover', { text, confirm: true })));
      } catch (err) { out.replaceChildren(h('p', { class: 'msg' }, err.message)); }
    }
    return [h('h2', {}, 'Handover'), h('p', { class: 'muted' }, 'One file that tells any developer or AI how the app is built, what is done and what is next. No passwords or keys go in it.'), info];
  },
};

function editBanner(b) {
  const s = b ? { title: b.title || '', subtitle: b.subtitle || '', image: b.image || '', button_text: b.button_text || '', link_product: b.link_product || '', link_collection: b.link_collection || '', link_theme: b.link_theme || '', link_search: b.link_search || '', show_on: b.show_on || '', start_date: b.start_date || '', end_date: b.end_date || '', sort_order: b.sort_order || '', live: b.live }
    : { title: '', subtitle: '', image: '', button_text: '', link_product: '', link_collection: '', link_theme: '', link_search: '', show_on: '', start_date: '', end_date: '', sort_order: '', live: true };
  const pic = h('div', { class: 'muted small' }, s.image ? 'Picture chosen.' : 'No picture.');
  const prodName = h('div', { class: 'muted small' }, b && b.refs.link_product ? 'Opens: ' + b.refs.link_product.title : '');
  const found = h('div', {});
  render(h('h2', {}, b ? 'Edit banner' : 'New banner'), h('div', { class: 'card' },
    field('Headline', h('input', { value: s.title, maxlength: 40, oninput: (e) => { s.title = e.target.value; } }), 'Up to 40 characters. Leave empty if the picture has the words.'),
    field('Line under the headline', h('input', { value: s.subtitle, maxlength: 90, oninput: (e) => { s.subtitle = e.target.value; } })),
    field('Picture (about 1050 x 500)', h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      pic.textContent = 'Uploading to Shopify...';
      try {
        const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
        const up = await api('POST', '/api/upload', { name: f.name, type: f.type, data });
        s.image = up.id; pic.textContent = 'Picture uploaded.';
      } catch (err) { pic.textContent = err.message; }
    } }), pic),
    field('Button words', h('input', { value: s.button_text, maxlength: 18, oninput: (e) => { s.button_text = e.target.value; } }), 'Empty means Shop now.'),
    h('h3', {}, 'Where it opens (one of these)'),
    field('A product', h('input', { placeholder: 'Type a product name', oninput: async (e) => {
      const q = e.target.value.trim();
      if (q.length < 3) return found.replaceChildren();
      const r = await api('GET', '/api/products?q=' + encodeURIComponent(q)).catch(() => ({ products: [] }));
      found.replaceChildren(...r.products.map((p) => h('div', { class: 'item' }, p.image ? h('img', { src: p.image, alt: '' }) : null, h('span', { class: 'grow' }, p.title), h('button', { type: 'button', onclick: () => { s.link_product = p.id; prodName.textContent = 'Opens: ' + p.title; found.replaceChildren(); } }, 'Pick'))));
    } }), prodName),
    found,
    field('A collection', select(S.collections.map((x) => [x.id, x.title]), s.link_collection, (v) => { s.link_collection = v; }, '(none)')),
    field('A theme page', select(S.choices.link_theme, s.link_theme, (v) => { s.link_theme = v; }, '(none)')),
    field('A search for', h('input', { value: s.link_search, maxlength: 40, oninput: (e) => { s.link_search = e.target.value; } })),
    h('h3', {}, 'When'),
    h('div', { class: 'row' },
      field('Start date', h('input', { type: 'date', value: s.start_date, oninput: (e) => { s.start_date = e.target.value; } })),
      field('End date', h('input', { type: 'date', value: s.end_date, oninput: (e) => { s.end_date = e.target.value; } }))),
    field('Show on', select(S.choices.show_on, s.show_on, (v) => { s.show_on = v; }, 'All themes')),
    field('Order (smaller first)', h('input', { type: 'number', min: 0, max: 9999, value: s.sort_order, oninput: (e) => { s.sort_order = e.target.value; } })),
    checkbox('Live in the app', s.live, (v) => { s.live = v; }),
    saver('Save banner', () => (b ? api('PUT', '/api/banners/' + encodeURIComponent(b.id), s) : api('POST', '/api/banners', s))),
    h('div', { class: 'bar' },
      h('button', { type: 'button', onclick: () => show('banners') }, 'Back to banners'),
      b ? h('button', { class: 'danger', type: 'button', onclick: async () => { if (confirm('Remove this banner from the app?')) { await api('DELETE', '/api/banners/' + encodeURIComponent(b.id)); await load(); show('banners'); } } }, 'Remove banner') : null)));
}

function editFestival(f) {
  const s = f ? { name: f.name, theme: f.theme, festival_date: f.festival_date, start_date: f.start_date || '', end_date: f.end_date || '', app_icon: f.app_icon || '', show: f.show !== 'false', live: f.live }
    : { name: '', theme: S.choices.festival[0], festival_date: '', start_date: '', end_date: '', app_icon: '', show: true, live: true };
  render(h('h2', {}, f ? 'Edit festival date' : 'New festival date'), h('div', { class: 'card' },
    field('Name', h('input', { value: s.name, maxlength: 40, placeholder: 'Diwali 2028', oninput: (e) => { s.name = e.target.value; } })),
    field('Festival look', select(S.choices.festival, s.theme, (v) => { s.theme = v; })),
    field('Festival date', h('input', { type: 'date', value: s.festival_date, oninput: (e) => { s.festival_date = e.target.value; } })),
    h('div', { class: 'row' },
      field('Theme starts on', h('input', { type: 'date', value: s.start_date, oninput: (e) => { s.start_date = e.target.value; } }), 'Empty means 15 days before.'),
      field('Theme ends on', h('input', { type: 'date', value: s.end_date, oninput: (e) => { s.end_date = e.target.value; } }), 'Empty means 2 days after.')),
    field('App icon', select(S.choices.app_icon, s.app_icon, (v) => { s.app_icon = v; }, 'Same as the theme')),
    checkbox('Show this festival (off removes it that year)', s.show, (v) => { s.show = v; }),
    saver('Save festival date', () => (f ? api('PUT', '/api/festivals/' + encodeURIComponent(f.id), s) : api('POST', '/api/festivals', s))),
    h('div', { class: 'bar' },
      h('button', { type: 'button', onclick: () => show('festivals') }, 'Back to festivals'),
      f ? h('button', { class: 'danger', type: 'button', onclick: async () => { if (confirm('Remove this festival date?')) { await api('DELETE', '/api/festivals/' + encodeURIComponent(f.id)); await load(); show('festivals'); } } }, 'Remove') : null)));
}

let current = 'offers';
function render(...nodes) { $('#main').replaceChildren(...nodes); }
function show(name) {
  current = name;
  location.hash = name;
  $('#nav').replaceChildren(...PAGES.map(([k, label]) => h('a', { href: '#' + k, class: k === name ? 'on' : null, onclick: (e) => { e.preventDefault(); show(k); } }, label)));
  if (!S && !['health', 'handover'].includes(name)) return render(h('p', { class: 'muted' }, 'Loading from Shopify...'));
  render(...pages[name]());
}
async function load(redraw = true) {
  try {
    S = await api('GET', '/api/state');
    if (redraw) show(current);
  } catch (e) {
    render(h('div', { class: 'card' }, h('h2', {}, 'Could not load from Shopify'), h('p', {}, e.message), h('button', { type: 'button', onclick: () => load() }, 'Try again')));
  }
}

function showSignin() { $('#app').hidden = true; $('#signin').hidden = false; $('#pw').focus(); }
$('#signinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#signinMsg').textContent = '';
  try { await api('POST', '/api/login', { password: $('#pw').value }); $('#pw').value = ''; start(); } catch (err) { $('#signinMsg').textContent = err.message; }
});
$('#logout').addEventListener('click', async () => { await api('POST', '/api/logout', {}).catch(() => {}); S = null; showSignin(); });
function start() {
  $('#signin').hidden = true; $('#app').hidden = false;
  const want = location.hash.slice(1);
  show(PAGES.some(([k]) => k === want) ? want : 'offers');
  load();
}
api('GET', '/api/me').then((r) => (r.signedIn ? start() : showSignin())).catch(showSignin);
