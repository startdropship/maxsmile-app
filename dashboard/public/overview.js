'use strict';
// The first screen: how the app is doing, and the app itself beside it.
const O = { days: '7', from: '', to: '', cal: false, data: null, err: '', health: null, table: false, scope: '' };
const RANGES = [['1', 'Today'], ['7', '7 days'], ['28', '28 days']];
const n0 = (n) => Number(n || 0).toLocaleString('en-IN');
const inr = (n) => (n < 0 ? '-₹' : '₹') + n0(Math.abs(Math.round(n)));
// ₹4K, ₹2.5L, ₹1.2Cr: short amounts for the side of a graph.
const kilo = (n) => { const [d, u] = n >= 1e7 ? [1e7, 'Cr'] : n >= 1e5 ? [1e5, 'L'] : n >= 1000 ? [1000, 'K'] : [1, '']; return `₹${+(n / d).toFixed(2)}${u}`; };
const many = (n, one, more) => `${n0(n)} ${n === 1 ? one : more}`;
const clock = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const hourName = (x) => `${x % 12 || 12} ${x < 12 ? 'am' : 'pm'}`;
const dayName = (d, o) => new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...o });

// The range on screen: a quick one, or the dates from the calendar once the server has sent them.
function shown() {
  const d = O.data; if (!d) return null;
  if (O.days !== 'c') return d.ranges[O.days];
  return d.asked && d.asked.range && O.sent === O.from + O.to ? d.asked.range : null;
}
function change(now, was) {
  const r = shown(), soFar = r.to === O.data.today;
  const what = r.days === 1 ? (soFar ? 'yesterday by this time' : 'the day before') : `the ${n0(r.days)} days before`;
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
function barName(r, b) {
  if (!b.d) return `${hourName(b.h)} to ${hourName((b.h + 1) % 24)}`;
  const y = r.from.slice(0, 4) !== O.data.today.slice(0, 4) ? { year: 'numeric' } : {};
  if (r.by === 'month' && b.d.endsWith('-01') && (b.e || b.d) === mEnd(b.d.slice(0, 7))) return dayName(b.d, { month: 'long', year: 'numeric' });
  return b.e ? `${dayName(b.d, { day: 'numeric', month: 'short' })} to ${dayName(b.e, { day: 'numeric', month: 'short', ...y })}` : dayName(b.d, { weekday: 'short', day: 'numeric', month: 'short', ...y });
}
function chart(r) {
  const val = (b) => Math.max(0, b.app.sales) + Math.max(0, b.web.sales);
  const ticks = scale(Math.max(...r.bars.map(val))), top = ticks[ticks.length - 1];
  const n = r.bars.length;
  const short = (b, i) => {
    if (!b.d) return b.h % 6 === 0 ? hourName(b.h) : '';
    if (r.by === 'month') { const every = Math.ceil(n / (innerWidth < 900 ? 6 : 14)); return (n - 1 - i) % every ? '' : dayName(b.d, { month: 'short', ...(n > 11 ? { year: '2-digit' } : {}) }); }
    if (n <= 7) return b.d === O.data.today ? 'Today' : dayName(b.d, r.days <= 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
    return (n - 1 - i) % (n <= 28 ? 7 : Math.ceil(n / 5)) === 0 ? dayName(b.d, { day: 'numeric', month: 'short' }) : '';
  };
  const tip = h('div', { class: 'tip', hidden: true });
  const showTip = (e, b) => {
    tip.replaceChildren(h('small', {}, barName(r, b)), h('b', {}, inr(b.app.sales + b.web.sales)),
      h('span', {}, h('i', { class: 'k app' }), h('b', {}, inr(b.app.sales)), ' App'), h('span', {}, h('i', { class: 'k web' }), h('b', {}, inr(b.web.sales)), ' Website'),
      h('small', {}, many(b.app.orders + b.web.orders, 'order', 'orders')));
    tip.hidden = false;
    const c = e.currentTarget, box = c.parentNode;
    tip.style.left = Math.min(Math.max(c.offsetLeft + c.offsetWidth / 2, 78), box.clientWidth - 78) + 'px';
  };
  const hide = () => { tip.hidden = true; };
  return h('div', { class: 'chart' },
    h('div', { class: 'grid', 'aria-hidden': 'true' }, [...ticks].reverse().map((t) => h('div', {}, h('span', {}, kilo(t))))),
    h('div', { class: 'cols28' + (r.bars.length > 7 ? ' many' : ''), onpointerleave: hide },
      r.bars.map((b) => h('button', { type: 'button', class: 'col', 'aria-label': `${barName(r, b)}: ${inr(b.app.sales + b.web.sales)}, ${many(b.app.orders + b.web.orders, 'order', 'orders')}`, onpointerenter: (e) => showTip(e, b), onfocus: (e) => showTip(e, b), onclick: (e) => showTip(e, b), onblur: hide },
        b.app.sales > 0 && h('i', { class: 'app', css: `height:${(b.app.sales / top) * 100}%` }), b.web.sales > 0 && h('i', { class: 'web' + (b.app.sales > 0 ? '' : ' tip0'), css: `height:${(b.web.sales / top) * 100}%` }))), tip),
    h('div', { class: 'days' + (r.bars.length > 7 ? ' many' : ''), 'aria-hidden': 'true' }, r.bars.map((b, i) => h('span', {}, short(b, i)))));
}
function table(r) {
  const cell = (x) => h('td', {}, x);
  return h('div', { class: 'tbl' }, h('table', {}, h('thead', {}, h('tr', {}, ['', 'App', 'Website', 'Total', 'Orders'].map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, [...r.bars].reverse().filter((b) => b.d || b.web.orders || b.app.orders).map((b) => h('tr', {}, h('th', { scope: 'row' }, b.d ? barName(r, b) : hourName(b.h)),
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
  const r = shown();
  if (!r) {
    const mine = O.days === 'c' && O.sent === O.from + O.to && d.asked;
    if (O.days === 'c' && !mine) return [h('div', { class: 'quiet' }, `Adding up ${rangeText(O.from, O.to)}…`)];
    if (mine && d.asked.none) return [h('div', { class: 'quiet' }, `The store has no orders before ${dText(d.min)}. Please pick later dates.`)];
    if (d.error || (mine && d.oldError)) return [h('p', { class: 'warn' }, d.error || d.oldError), h('p', { class: 'say' }, 'These dates are not shown, because the numbers would be too low. It tries again by itself.')];
    return [h('div', { class: 'quiet' }, mine && d.back ? `Still reading your older orders from Shopify: ready back to ${dText(d.back)} so far. This happens once, and this page fills itself when your dates are in.` : 'Reading your orders from Shopify. This happens once and takes a few minutes; this page fills itself.')];
  }
  const all = r.now.all, was = r.before && r.before.all, sc = O.scope || (d.appEver ? 'app' : 'all');
  const lists = d.appEver && seg([['app', 'App orders'], ['all', 'All orders']], sc, (v) => { O.scope = v; drawOverview(); });
  const tile = (label, value, note, off) => h('div', { class: 'tile' + (off ? ' off' : '') }, h('span', {}, label), h('b', {}, value), h('small', {}, note));
  return [
    h('section', { class: 'sales', 'aria-label': 'Sales' },
      h('div', { class: 'hero' }, h('div', {}, h('h2', {}, 'Sales, app and website'), h('p', { class: 'big' }, inr(all.sales)), was && change(all.sales, was.sales)),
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
        ranked(r.codes[sc], 'No offer was used in these orders.', (x, bar) => h('li', {}, h('span', { class: 'nm' }, h('b', {}, x.name), x.note && h('small', {}, x.note), bar), h('span', { class: 'v' }, h('b', {}, n0(x.n)), h('small', {}, x.n === 1 ? 'order' : 'orders'), x.off > 0 && h('small', { class: 'given' }, `${inr(x.off)} given`)))), r.codes[sc].some((x) => x.name === 'Paid online') && h('p', { class: 'say sm' }, 'An order can use two offers at once, so it can count on two lines.')),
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
  if (d && d.error && shown()) s.textContent = `Shopify did not answer. These numbers are from ${clock(d.synced)}.`;
}
let overT = 0;
async function loadOverview() {
  clearTimeout(overT);
  const c = O.days === 'c', key = O.from + O.to;
  try {
    const d = await api('GET', '/api/overview' + (c ? `?from=${O.from}&to=${O.to}` : ''));
    if (c && (O.days !== 'c' || key !== O.from + O.to)) return; // other dates were picked meanwhile
    O.data = d; O.sent = c ? key : O.sent; O.err = '';
  } catch (e) { O.err = e.message; if (c && O.data && !shown()) toast(e.message, true); }
  drawOverview();
  const d = O.data, waiting = d && (d.reading || d.busy || (!shown() && !(d.asked && d.asked.none)));
  if (at === 'home') overT = setTimeout(loadOverview, waiting || !d ? 6000 : 5 * 60e3);
}
function overviewScreen() {
  O.cal = false;
  U.ready = false; U.scr = 'home'; U.mode = 'edit'; U.sel = '';
  frame = h('iframe', { src: 'phone/index.html', title: 'Your app right now' });
  const redraw = () => { $('.over .rng').replaceChildren(...pickRange()); drawOverview(); };
  const shut = () => { O.cal = false; document.removeEventListener('pointerdown', outside, true); $('.over .rng').replaceChildren(...pickRange()); };
  const outside = (e) => { if (!e.target.closest('.rng')) shut(); };
  const pickRange = () => {
    const mine = O.days === 'c';
    return [seg(RANGES, O.days, (v) => { O.days = v; if (O.cal) shut(); redraw(); }),
      h('button', { type: 'button', class: 'dates' + (mine ? ' on' : ''), 'aria-expanded': String(O.cal), 'aria-haspopup': 'dialog', onclick: () => { if (O.cal) return shut(); O.cal = true; document.addEventListener('pointerdown', outside, true); $('.over .rng').replaceChildren(...pickRange()); } }, icon('cal', 18), mine ? rangeText(O.from, O.to) : 'Pick dates'),
      O.cal && calendar({ from: mine ? O.from : '', to: mine ? O.to : '', min: O.data && O.data.min, today: (O.data && O.data.today) || new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10), close: shut,
        done: (a, b) => { O.days = 'c'; O.from = a; O.to = b; shut(); redraw(); loadOverview(); } })].filter(Boolean);
  };
  const el = h('div', { class: 'over' },
    h('div', { class: 'left' }, h('div', { class: 'bar1' }, h('div', { class: 'rng' }, ...pickRange()), h('span', { class: 'src' })), h('div', { class: 'nums' })),
    h('aside', { 'aria-label': 'Your app right now' },
      h('div', { class: 'stage' }, h('div', { class: 'devbox' }, h('div', { class: 'device' }, frame)), h('p', { class: 'wait' }, 'Opening your app…')),
      h('p', { class: 'hint' }, 'Your app right now. Tap anything on it to change it.'),
      h('div', { class: 'now2' })));
  new ResizeObserver(fit).observe(el.querySelector('.stage'));
  requestAnimationFrame(() => { fit(); drawOverview(); loadOverview(); api('GET', '/api/health').then((r) => { O.health = r; drawOverview(); }).catch(() => {}); });
  return el;
}
