'use strict';
// The first screen: how the app is doing, and the app itself beside it.
const O = { days: '7', data: null, err: '', health: null, table: false, scope: '' };
const RANGES = [['1', 'Today'], ['7', '7 days'], ['28', '28 days']];
const n0 = (n) => Number(n || 0).toLocaleString('en-IN');
const inr = (n) => (n < 0 ? '-₹' : '₹') + n0(Math.abs(Math.round(n)));
const many = (n, one, more) => `${n0(n)} ${n === 1 ? one : more}`;
const clock = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const hourName = (x) => `${x % 12 || 12} ${x < 12 ? 'am' : 'pm'}`;
const dayName = (d, o) => new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...o });

function change(now, was) {
  const what = { 1: 'yesterday by this time', 7: 'the 7 days before', 28: 'the 28 days before' }[O.days];
  if (!was) return null;
  const p = Math.round(((now - was) / was) * 100);
  if (!p) return h('span', { class: 'chg' }, `Same as ${what}`);
  return h('span', { class: 'chg ' + (p > 0 ? 'up' : 'dn') }, icon(p > 0 ? 'up' : 'down', 16), h('b', {}, `${Math.abs(p)}%`), ` ${p > 0 ? 'more' : 'less'} than ${what}`);
}
// A round top for the scale, with whole steps.
function scale(max) {
  if (max <= 0) return [0, 1000];
  const raw = max / 3, m = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((x) => x * m).find((x) => x >= raw);
  const out = []; for (let v = 0; v < max + step * 0.999; v += step) out.push(v);
  return out;
}
function chart(r) {
  const val = (b) => Math.max(0, b.app.sales) + Math.max(0, b.web.sales);
  const ticks = scale(Math.max(...r.bars.map(val))), top = ticks[ticks.length - 1];
  const name = (b) => (b.d ? dayName(b.d, { weekday: 'short', day: 'numeric', month: 'short' }) : `${hourName(b.h)} to ${hourName((b.h + 1) % 24)}`);
  const short = (b, i) => {
    if (!b.d) return b.h % 6 === 0 ? hourName(b.h) : '';
    if (r.bars.length <= 7) return i === r.bars.length - 1 ? 'Today' : dayName(b.d, { weekday: 'short' });
    return (r.bars.length - 1 - i) % 7 === 0 ? dayName(b.d, { day: 'numeric', month: 'short' }) : '';
  };
  const tip = h('div', { class: 'tip', hidden: true });
  const showTip = (e, b) => {
    tip.replaceChildren(h('small', {}, name(b)), h('b', {}, inr(b.app.sales + b.web.sales)),
      h('span', {}, h('i', { class: 'k app' }), h('b', {}, inr(b.app.sales)), ' App'), h('span', {}, h('i', { class: 'k web' }), h('b', {}, inr(b.web.sales)), ' Website'),
      h('small', {}, many(b.app.orders + b.web.orders, 'order', 'orders')));
    tip.hidden = false;
    const c = e.currentTarget, box = c.parentNode;
    tip.style.left = Math.min(Math.max(c.offsetLeft + c.offsetWidth / 2, 78), box.clientWidth - 78) + 'px';
  };
  const hide = () => { tip.hidden = true; };
  return h('div', { class: 'chart' },
    h('div', { class: 'grid', 'aria-hidden': 'true' }, [...ticks].reverse().map((t) => h('div', {}, h('span', {}, innerWidth < 900 && t >= 1000 ? `₹${t / 1000}k` : inr(t))))),
    h('div', { class: 'cols28' + (r.bars.length > 7 ? ' many' : ''), onpointerleave: hide },
      r.bars.map((b) => h('button', { type: 'button', class: 'col', 'aria-label': `${name(b)}: ${inr(b.app.sales + b.web.sales)}, ${many(b.app.orders + b.web.orders, 'order', 'orders')}`, onpointerenter: (e) => showTip(e, b), onfocus: (e) => showTip(e, b), onclick: (e) => showTip(e, b), onblur: hide },
        b.app.sales > 0 && h('i', { class: 'app', css: `height:${(b.app.sales / top) * 100}%` }), b.web.sales > 0 && h('i', { class: 'web' + (b.app.sales > 0 ? '' : ' tip0'), css: `height:${(b.web.sales / top) * 100}%` }))), tip),
    h('div', { class: 'days' + (r.bars.length > 7 ? ' many' : ''), 'aria-hidden': 'true' }, r.bars.map((b, i) => h('span', {}, short(b, i)))));
}
function table(r) {
  const cell = (x) => h('td', {}, x);
  return h('div', { class: 'tbl' }, h('table', {}, h('thead', {}, h('tr', {}, ['', 'App', 'Website', 'Total', 'Orders'].map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, [...r.bars].reverse().filter((b) => b.d || b.web.orders || b.app.orders).map((b) => h('tr', {}, h('th', { scope: 'row' }, b.d ? dayName(b.d, { weekday: 'short', day: 'numeric', month: 'short' }) : hourName(b.h)),
      cell(inr(b.app.sales)), cell(inr(b.web.sales)), cell(inr(b.app.sales + b.web.sales)), cell(n0(b.app.orders + b.web.orders)))))));
}
function ranked(list, empty, line) {
  if (!list.length) return h('p', { class: 'say' }, empty);
  const max = list[0].n;
  return h('ol', { class: 'rank' }, list.map((x) => line(x, h('i', { class: 'bar' }, h('i', { css: `width:${Math.max(3, (x.n / max) * 100)}%` })))));
}

function numbers() {
  const d = O.data;
  if (O.err && !d) return [h('p', { class: 'warn' }, O.err), btn('Try again', loadOverview)];
  if (!d) return [h('div', { class: 'quiet' }, 'Reading your orders from Shopify…')];
  const r = d.ranges[O.days];
  if (!r) return [h('div', { class: 'quiet' }, d.error ? d.error : 'Reading your older orders from Shopify. This happens once and takes a few minutes; this page fills itself.')];
  const all = r.now.all, was = r.before.all, sc = O.scope || (d.appEver ? 'app' : 'all');
  const lists = d.appEver && seg([['app', 'App orders'], ['all', 'All orders']], sc, (v) => { O.scope = v; drawOverview(); });
  const tile = (label, value, note, off) => h('div', { class: 'tile' + (off ? ' off' : '') }, h('span', {}, label), h('b', {}, value), h('small', {}, note));
  return [
    h('section', { class: 'sales', 'aria-label': 'Sales' },
      h('div', { class: 'hero' }, h('div', {}, h('h2', {}, 'Sales, app and website'), h('p', { class: 'big' }, inr(all.sales)), change(all.sales, was.sales)),
        h('dl', {}, h('div', {}, h('dt', {}, 'Orders'), h('dd', {}, n0(all.orders))), h('div', {}, h('dt', {}, 'Average order'), h('dd', {}, inr(all.average))))),
      h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'k app' }), 'App ', h('b', {}, inr(r.now.app.sales))), h('span', {}, h('i', { class: 'k web' }), 'Website ', h('b', {}, inr(r.now.web.sales))),
        h('button', { type: 'button', class: 'txt', 'aria-pressed': String(O.table), onclick: () => { O.table = !O.table; drawOverview(); } }, O.table ? 'Chart' : 'Table')),
      O.table ? table(r) : chart(r)),
    h('section', { 'aria-label': 'The app' }, h('h2', {}, 'The app'),
      h('div', { class: 'tiles' },
        tile('Orders from the app', n0(r.now.app.orders), d.appEver ? `${all.orders ? Math.round((r.now.app.orders / all.orders) * 100) : 0}% of all orders` : 'None yet'),
        tile('Sales from the app', inr(r.now.app.sales), d.appEver && r.now.app.orders ? `${inr(r.now.app.average)} an order` : 'None yet'),
        tile('Installs', 'Not yet', 'Counts from the day the app is on Google Play', true),
        tile('People opening it', 'Not yet', 'Counts from the Google Play version', true))),
    h('div', { class: 'duo' },
      h('section', { 'aria-label': 'Offers used' }, h('h2', {}, 'Offers shoppers used'), lists,
        ranked(r.codes[sc], 'No offer was used in these orders.', (x, bar) => h('li', {}, h('span', { class: 'nm' }, h('b', {}, x.name), bar), h('span', { class: 'v' }, h('b', {}, n0(x.n)), h('small', {}, x.n === 1 ? 'order' : 'orders'))))),
      h('section', { 'aria-label': 'Most bought' }, h('h2', {}, 'Most bought'), lists && h('p', { class: 'say sm' }, sc === 'app' ? 'In app orders' : 'In all orders'),
        ranked(r.products[sc], 'Nothing was bought in these days.', (x) => h('li', {}, x.img ? h('img', { src: small(x.img, 120), alt: '', loading: 'lazy', onerror: (e) => { e.target.replaceWith(h('span', { class: 'nopic' })); } }) : h('span', { class: 'nopic' }), h('span', { class: 'nm' }, h('b', {}, x.title)), h('span', { class: 'v' }, h('b', {}, n0(x.n)), h('small', {}, 'sold')))))),
  ];
}
function nowList() {
  if (!S || !D) return [];
  const o = S.control.offers, own = S.banners.filter((b) => b.live).length, bad = O.health ? Object.values(O.health.checks || {}).filter((c) => c.state === 'bad').length : 0;
  const line = (label, value, act) => h('button', { type: 'button', onclick: act }, h('span', {}, label), h('b', {}, value), icon('next', 16));
  const to = (area, sel) => () => { U.area = area; U.sel = sel || ''; open('edit'); };
  return [
    O.health && h('button', { type: 'button', class: bad ? 'bad' : 'ok', onclick: () => open('health') }, h('span', {}, 'App health'), h('b', {}, bad ? `${many(bad, 'thing needs', 'things need')} you` : 'Working'), icon('next', 16)),
    line('Look', S.settings.theme_override === AUTO ? (U.autoN ? `${U.autoN}, automatic` : 'Automatic') : lookName(S.settings.theme_override), to('look')),
    line('Banners', own ? many(own, 'of your own', 'of your own') : 'Made by the app', to('home')),
    line('First order', o.first.on ? `₹${n0(o.first.amount)} off` : 'No discount', to('offers')),
  ];
}
function drawOverview() {
  if (at !== 'home') return;
  const box = $('.over .nums'); if (!box) return;
  box.replaceChildren(...numbers().filter(Boolean));
  $('.over .now2').replaceChildren(...nowList().filter(Boolean));
  const d = O.data, s = $('.over .src');
  s.textContent = d && d.synced ? `From Shopify, ${clock(d.synced)}` : '';
  if (d && d.error && d.ranges[O.days]) s.textContent = `Shopify did not answer. These numbers are from ${clock(d.synced)}.`;
}
let overT = 0;
async function loadOverview() {
  clearTimeout(overT);
  try { O.data = await api('GET', '/api/overview'); O.err = ''; } catch (e) { O.err = e.message; }
  drawOverview();
  if (at === 'home') overT = setTimeout(loadOverview, O.data && (O.data.reading || O.data.busy) ? 6000 : 5 * 60e3);
}
function overviewScreen() {
  U.ready = false; U.scr = 'home'; U.mode = 'edit'; U.sel = '';
  frame = h('iframe', { src: 'phone/index.html', title: 'Your app right now' });
  const pickRange = () => seg(RANGES, O.days, (v) => { O.days = v; $('.over .rng').replaceChildren(pickRange()); drawOverview(); });
  const el = h('div', { class: 'over' },
    h('div', { class: 'left' }, h('div', { class: 'bar1' }, h('div', { class: 'rng' }, pickRange()), h('span', { class: 'src' })), h('div', { class: 'nums' })),
    h('aside', { 'aria-label': 'Your app right now' },
      h('div', { class: 'stage' }, h('div', { class: 'devbox' }, h('div', { class: 'device' }, frame)), h('p', { class: 'wait' }, 'Opening your app…')),
      h('p', { class: 'hint' }, 'Your app right now. Tap anything on it to change it.'),
      h('div', { class: 'now2' })));
  new ResizeObserver(fit).observe(el.querySelector('.stage'));
  requestAnimationFrame(() => { fit(); drawOverview(); loadOverview(); api('GET', '/api/health').then((r) => { O.health = r; drawOverview(); }).catch(() => {}); });
  return el;
}
