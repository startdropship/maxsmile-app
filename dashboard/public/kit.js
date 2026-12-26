'use strict';
// Small building blocks for the screens. Text always goes in as text, never as HTML.
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else if (k === 'css') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(3)) if (k != null && k !== false && k !== '') e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
};
const ICONS = {
  eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  off: 'M4 4l16 16M9.900 5.700A10 10 0 0 1 12 5.500c6.400 0 10 6.500 10 6.500a17 17 0 0 1-3.300 4M6.200 7.300A16.500 16.500 0 0 0 2 12s3.600 6.500 10 6.500c1.700 0 3.200-.5 4.500-1.100M10 10a3 3 0 0 0 4 4',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', x: 'M6 6l12 12M18 6L6 18',
  pin: 'M8 11V8a4 4 0 0 1 8 0v3M6 11h12v9H6z', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', out: 'M14 5h5v5M19 5l-8 8M18 14v5H5V6h5',
  grow: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7', shrink: 'M20 10h-6V4M4 14h6v6M14 10l6-6M10 14l-6 6', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', chart: 'M5 20v-7M12 20V5M19 20v-10', phone: 'M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3zM11 18h2', list: 'M4 6h16M4 12h16M4 18h16', heart: 'M3 12h4l2.500-6 4 12 2.500-6h5', doc: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5', truck: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600zM17.500 19a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600z', check: 'M5 12.500l4.500 4.500L19 7.500',
};
const icon = (n, size = 20) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': n === 'grip' ? 2.6 : 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[n]);
  s.append(p);
  return s;
};
async function api(method, path, body) {
  const r = await fetch(path, { method, headers: body ? { 'content-type': 'application/json', 'x-msd': '1' } : { 'x-msd': '1' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login') { showSignin(); throw new Error('Please sign in again. Your changes are still here.'); }
  if (!r.ok && !(path.startsWith('/api/health') && r.status === 503)) throw new Error(j.error || `The server answered with an error (${r.status}).`);
  return j;
}
const btn = (label, onclick, cls = '', ic) => h('button', { type: 'button', class: 'btn ' + cls, onclick }, ic && icon(ic, 18), label);
const iconBtn = (ic, label, onclick, cls = '') => h('button', { type: 'button', class: 'ib ' + cls, 'aria-label': label, title: label, onclick }, icon(ic));
const field = (label, input, hint) => h('label', { class: 'f' }, h('span', {}, label), input, hint && h('small', {}, hint));
const text = (value, oninput, more = {}) => h('input', { type: 'text', value: value ?? '', oninput: (e) => oninput(e.target.value), ...more });
const rupees = (value, oninput, more = {}) => h('span', { class: 'rs' }, h('i', {}, '₹'), h('input', { type: 'number', inputmode: 'numeric', value: value ?? '', oninput: (e) => oninput(e.target.value === '' ? '' : Number(e.target.value)), ...more }));
const toggle = (label, on, onchange, hint) => h('label', { class: 'tg' }, h('span', {}, label, hint && h('small', {}, hint)), h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: (e) => onchange(e.target.checked) }));
const select = (list, value, onchange) => h('select', { onchange: (e) => onchange(e.target.value) }, list.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
const seg = (list, value, onchange) => h('div', { class: 'seg', role: 'radiogroup' }, list.map(([v, l]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === value), onclick: () => onchange(v) }, l)));
const pic = (src, cls = '') => (src ? h('img', { src: small(src), alt: '', class: cls, loading: 'lazy', draggable: 'false' }) : h('span', { class: 'nopic ' + cls }));
// Shopify makes any width on request; small pictures keep the lists quick.
function small(src, w = 240) {
  if (!/^https:\/\/cdn\.shopify\.com\//.test(src)) return src;
  const u = new URL(src);
  u.searchParams.set('width', w);
  return u.href;
}
let toastT;
function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, bad ? 9000 : 4500);
}
// Drag to reorder, with a mouse or a finger. Rows carry data-id; done(ids) gets the new order.
function sortable(box, done) {
  box.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.grip');
    const row = g && g.closest('[data-id]');
    if (!row || row.parentNode !== box) return;
    e.preventDefault();
    g.setPointerCapture(e.pointerId);
    row.classList.add('drag');
    const before = [...box.children].map((x) => x.dataset.id).join();
    let last = e.clientY;
    const scroller = box.closest('.scroll');
    const move = (m) => {
      const down = m.clientY > last;
      last = m.clientY;
      for (const o of box.children) {
        if (o === row || !o.dataset.id) continue;
        const r = o.getBoundingClientRect();
        if (m.clientY < r.top || m.clientY > r.bottom) continue;
        if (down && m.clientY > r.top + r.height * 0.4) o.after(row);
        else if (!down && m.clientY < r.bottom - r.height * 0.4) o.before(row);
        break;
      }
      if (scroller) {
        const s = scroller.getBoundingClientRect();
        if (m.clientY > s.bottom - 50) scroller.scrollTop += 12; else if (m.clientY < s.top + 50) scroller.scrollTop -= 12;
      }
    };
    const end = () => {
      g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', end); g.removeEventListener('pointercancel', end);
      row.classList.remove('drag');
      const ids = [...box.children].map((x) => x.dataset.id).filter(Boolean);
      if (ids.join() !== before) done(ids);
    };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  });
}
