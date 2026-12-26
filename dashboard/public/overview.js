'use strict';
// The first screen: how the app is doing, and the app itself beside it.
const O = { days: '7', from: '', to: '', cal: false, data: null, err: '', health: null, table: false, scope: '' };
const RANGES = [['1', 'Today'], ['7', '7 days'], ['28', '28 days']];
const n0 = (n) => Number(n || 0).toLocaleString('en-IN');
const inr = (n) => (n < 0 ? '-₹' : '₹') + n0(Math.abs(Math.round(n)));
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
function barName(r, b) {
  if (!b.d) return `${hourName(b.h)} to ${hourName((b.h + 1) % 24)}`;
  const y = r.from.slice(0, 4) !== O.data.today.slice(0, 4) ? { year: 'numeric' } : {};
  if (r.by === 'month' && b.d.endsWith('-01') && (b.e || b.d) === mEnd(b.d.slice(0, 7))) return dayName(b.d, { month: 'long', year: 'numeric' });
  return b.e ? `${dayName(b.d, { day: 'numeric', month: 'short' })} to ${dayName(b.e, { day: 'numeric', month: 'short', ...y })}` : dayName(b.d, { weekday: 'short', day: 'numeric', month: 'short', ...y });
}
function pointName(r) {
  return (b) => {
    if (!b.d) return hourName(b.h);
    if (b.d === O.data.today) return 'Today';
    if (r.by === 'month') return dayName(b.d, { month: 'short', ...(r.bars.length > 11 ? { year: '2-digit' } : {}) });
    return dayName(b.d, r.days <= 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
  };
}
const before = (r) => (r.days === 1 ? (r.to === O.data.today ? 'Yesterday' : 'The day before') : `The ${n0(r.days)} days before`);
function salesGraph(r) {
  const row = (cls, name, v) => h('span', {}, h('i', { class: 'k ' + cls }), h('em', {}, name), h('b', {}, v));
  return graph({
    bars: r.bars, height: innerWidth < 900 ? 220 : 280, title: 'Sales over these days', label: pointName(r),
    parts: [{ cls: 'web', of: (b) => b.web.sales }, { cls: 'app', of: (b) => b.app.sales }], was: r.before && ((b) => b.was.sales),
    tip: (b) => [h('small', {}, barName(r, b)), ...(b.later ? [] : [h('b', { class: 'tt' }, inr(b.app.sales + b.web.sales)), h('small', {}, many(b.app.orders + b.web.orders, 'order', 'orders')), row('app', 'App', inr(b.app.sales)), row('web', 'Website', inr(b.web.sales))]), r.before && row('old', before(r), inr(b.was.sales))].filter(Boolean),
  });
}
function smallGraph(r, title, of, was, cur, fmt) {
  return graph({ bars: r.bars, height: 128, lines: 3, cur, title, label: pointName(r), parts: [{ cls: 'one', of }], was: r.before && was,
    tip: (b) => [h('small', {}, barName(r, b)), !b.later && h('b', { class: 'tt' }, fmt(of(b))), r.before && h('span', {}, h('i', { class: 'k old' }), h('em', {}, before(r)), h('b', {}, fmt(was(b))))].filter(Boolean) });
}
// Each offer keeps its own colour, whatever its place in the list.
const OFFER = { 'Paid online': 'o1', 'First order offer': 'o2', 'Google Shopping price': 'o3', 'UPI code': 'o4', 'Buy 2, get 15% off': 'o5', 'App first order': 'o6' };
function offersCard(r, sc, lists) {
  const l = r.codes[sc], sum = l.reduce((x, y) => x + y.off, 0), cls = (x) => OFFER[x.name] || 'o0';
  const rest = l.length ? null : h('p', { class: 'say' }, 'No offer was used in these orders.');
  const paid = [...l].sort((a, b) => b.off - a.off);
  return h('section', { class: 'card', 'aria-label': 'Offers used' }, h('h2', {}, 'Offers shoppers used'), lists, rest,
    l.length > 0 && h('div', { class: 'pie' }, sum > 0 && ring(paid.map((x) => ({ cls: cls(x), value: x.off })), kilo(sum), 'discount given', `Discount given by offer: ${paid.map((x) => `${x.name} ${inr(x.off)}`).join(', ')}`),
      h('ul', { class: 'key' }, paid.map((x) => h('li', {}, h('i', { class: 'k ' + cls(x) }), h('span', { class: 'nm' }, h('b', {}, x.name), x.note && h('small', {}, x.note)), h('span', { class: 'v' }, h('b', {}, x.off > 0 ? inr(x.off) : n0(x.n)), h('small', {}, x.off > 0 ? `${many(x.n, 'order', 'orders')}, ${share(x.off, sum)}` : x.n === 1 ? 'order' : 'orders')))))),
    l.some((x) => x.name === 'Paid online') && h('p', { class: 'say sm' }, 'An order can use two offers at once, so it can count on two lines.'));
}
function table(r) {
  const cell = (x) => h('td', {}, x);
  return h('div', { class: 'tbl' }, h('table', {}, h('thead', {}, h('tr', {}, ['', 'App', 'Website', 'Total', 'Orders'].map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, [...r.bars].reverse().filter((b) => b.d || b.web.orders || b.app.orders).map((b) => h('tr', {}, h('th', { scope: 'row' }, b.d ? barName(r, b) : hourName(b.h)),
      cell(inr(b.app.sales)), cell(inr(b.web.sales)), cell(inr(b.app.sales + b.web.sales)), cell(n0(b.app.orders + b.web.orders)))))));
}
function ranked(list, empty, line) {
  return list.length ? h('ol', { class: 'rank' }, list.map(line)) : h('p', { class: 'say' }, empty);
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
  const vs = (a, b) => was && change(a, b), app = r.now.app, web = r.now.web, sales = Math.max(0, app.sales) + Math.max(0, web.sales);
  return [
    h('section', { class: 'card sales', 'aria-label': 'Sales' },
      h('div', { class: 'hero' }, h('div', {}, h('h2', {}, 'Total sales'), h('p', { class: 'big' }, inr(all.sales)), vs(all.sales, was && was.sales)),
        h('button', { type: 'button', class: 'txt', 'aria-pressed': String(O.table), onclick: () => { O.table = !O.table; drawOverview(); } }, O.table ? 'Graph' : 'Table')),
      O.table ? table(r) : salesGraph(r),
      !O.table && h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'k web' }), 'Website'), h('span', {}, h('i', { class: 'k app' }), 'App'), was && h('span', {}, h('i', { class: 'k old' }), before(r)))),
    h('section', { class: 'card', 'aria-label': 'Orders' }, h('h2', {}, 'Orders'), h('p', { class: 'mid' }, n0(all.orders)), vs(all.orders, was && was.orders), smallGraph(r, 'Orders over these days', (b) => b.app.orders + b.web.orders, (b) => b.was.orders, '', (v) => many(v, 'order', 'orders'))),
    h('section', { class: 'card', 'aria-label': 'Average order' }, h('h2', {}, 'Average order'), h('p', { class: 'mid' }, inr(all.average)), vs(all.average, was && was.average), smallGraph(r, 'Average order over these days', (b) => b.avg || null, (b) => b.was.avg || null, '₹', (v) => (v == null ? 'No orders' : inr(v)))),
    h('section', { class: 'card', 'aria-label': 'Where sales came from' }, h('h2', {}, 'Where sales came from'),
      h('div', { class: 'pie' }, ring([{ cls: 'web', value: Math.max(0, web.sales) }, { cls: 'app', value: Math.max(0, app.sales) }], kilo(Math.max(0, all.sales)), 'total sales', `Website ${inr(web.sales)}, app ${inr(app.sales)}`),
        h('ul', { class: 'key' }, [['web', 'Website', web], ['app', 'App', app]].map(([c, t, x]) => h('li', {}, h('i', { class: 'k ' + c }), h('span', { class: 'nm' }, h('b', {}, t), h('small', {}, x.orders ? many(x.orders, 'order', 'orders') : c === 'app' && !d.appEver ? 'No app order yet' : 'No orders')), h('span', { class: 'v' }, h('b', {}, inr(x.sales)), h('small', {}, share(Math.max(0, x.sales), sales)))))))),
    offersCard(r, sc, lists),
    h('section', { class: 'card', 'aria-label': 'Most bought' }, h('h2', {}, 'Most bought'), lists && h('p', { class: 'say sm' }, sc === 'app' ? 'In app orders' : 'In all orders'),
      ranked(r.products[sc], 'Nothing was bought in these days.', (x) => h('li', {}, x.img ? h('img', { src: small(x.img, 120), alt: '', loading: 'lazy', onerror: (e) => { e.target.replaceWith(h('span', { class: 'nopic' })); } }) : h('span', { class: 'nopic' }), h('span', { class: 'nm' }, h('b', {}, x.title)), h('span', { class: 'v' }, h('b', {}, n0(x.n)), h('small', {}, 'sold'))))),
    h('section', { class: 'card', 'aria-label': 'The app' }, h('h2', {}, 'The app'),
      h('div', { class: 'tiles' },
        tile('Orders from the app', n0(app.orders), d.appEver ? `${all.orders ? Math.round((app.orders / all.orders) * 100) : 0}% of all orders` : 'None yet'),
        tile('Sales from the app', inr(app.sales), d.appEver && app.orders ? `${inr(app.average)} an order` : 'None yet'),
        tile('Installs', 'Not yet', 'Counts from the day the app is on Google Play', true),
        tile('People opening it', 'Not yet', 'Counts from the Google Play version', true))),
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
