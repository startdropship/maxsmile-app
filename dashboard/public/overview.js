'use strict';
// The first screen: how the app is doing, and the app itself beside it.
const O = { days: '7', from: '', to: '', cal: false, data: null, err: '', health: null, table: false, ch: 'all', cmp: false, by: '', more: false, src: '' };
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
const SIDES = { web: ['web'], app: ['app'], all: ['web', 'app'] }, CH = { all: 'All channels', web: 'Website', app: 'App' };
const total = (b, k) => SIDES[O.ch].reduce((s, c) => s + b[c][k], 0), avgOf = (b) => (O.ch === 'all' ? b.avg : b[O.ch].avg);
const periodName = () => { if (O.days !== 'c') return { 1: 'Today', 7: 'Last 7 days', 28: 'Last 28 days' }[O.days]; const q = calQuick(O.data ? O.data.today : O.to, O.data && O.data.min).find((x) => x[1] === O.from && x[2] === O.to); return q ? q[0] : rangeText(O.from, O.to); };
const num = (v) => h('span', { class: 'amt' }, v);
const head = (title, right) => h('div', { class: 'sh' }, h('h2', {}, title), h('span', {}, right || periodName()));
const rw = (name, v, cls) => h('li', { class: cls }, h('span', {}, name), num(v));
function salesGraph(r) {
  const line = (cls, name, v) => h('span', {}, h('i', { class: 'k ' + cls }), h('em', {}, name), h('b', {}, v));
  return graph({
    bars: r.bars, height: innerWidth < 900 ? 200 : 236, title: 'Sales over these days', label: pointName(r),
    parts: SIDES[O.ch].map((c) => ({ cls: c, of: (b) => b[c].sales })), was: r.before && O.cmp && ((b) => total(b.was, 'sales')),
    tip: (b) => [h('small', {}, barName(r, b)), ...(b.later ? [] : [h('b', { class: 'tt' }, inr(total(b, 'sales'))), h('small', {}, many(total(b, 'orders'), 'order', 'orders')), ...(O.ch === 'all' ? [line('web', 'Website', inr(b.web.sales)), line('app', 'App', inr(b.app.sales))] : [])]), r.before && line('old', before(r), inr(total(b.was, 'sales')))].filter(Boolean),
  });
}
function smallGraph(r, title, of, cur, fmt) {
  return graph({ bars: r.bars, height: 132, lines: 2, cur, title, label: pointName(r), parts: [{ cls: O.ch === 'app' ? 'app' : 'web', of }], was: r.before && O.cmp && ((b) => of(b.was)),
    tip: (b) => [h('small', {}, barName(r, b)), !b.later && h('b', { class: 'tt' }, fmt(of(b))), r.before && h('span', {}, h('i', { class: 'k old' }), h('em', {}, before(r)), h('b', {}, fmt(of(b.was))))].filter(Boolean) });
}
// Names a shopkeeper would use. These are discounts, never ways of paying. Each keeps its own colour.
const OFFER = {
  'Paid online': ['o1', 'Discount for paying online'], 'First order offer': ['o2', 'First order discount'], 'UPI code': ['o4', 'UPI code discount'],
  'Google Shopping price': ['o3', 'Google Shopping discount', 'A one-hour code from Google Shopping ads'], 'Buy 2, get 15% off': ['o5', 'Buy 2, get 15% off'], 'Buy 4, pay for 3': ['o7', 'Buy 4, pay for 3'], 'App first order': ['o6', 'App first order discount'], 'Codes for one shopper': ['o0', 'One-time codes', 'Each made for one shopper'],
};
const block = (cls, name, amount, right, note) => h('li', {}, h('span', { class: 'bn' }, cls && h('i', { class: 'k ' + cls }), name), h('span', { class: 'bv' }, h('b', {}, amount), h('small', {}, right)), note && h('small', { class: 'nt' }, note));
function paidPart(r) {
  const p = r.pay && r.pay[O.ch];
  if (!p) return h('section', { class: 'sec s-pay', 'aria-label': 'Paid online and cash on delivery' }, head('Paid online and cash on delivery'), h('p', { class: 'say' }, 'How these older orders were paid is still being read from Shopify. It fills in by itself.'));
  const n = p.online.orders + p.cod.orders, gone = p.cod.sales - p.cod.got - p.cod.due;
  return h('section', { class: 'sec s-pay', 'aria-label': 'Paid online and cash on delivery' }, head('Paid online and cash on delivery'),
    h('div', { class: 'pie' }, ring([{ cls: 'pd', value: p.online.orders }, { cls: 'cd', value: p.cod.orders }], n0(n), n === 1 ? 'order' : 'orders', `${n0(p.online.orders)} orders paid online, ${n0(p.cod.orders)} cash on delivery`),
      h('ul', { class: 'blocks' }, block('pd', 'Paid online', inr(p.online.sales), `${many(p.online.orders, 'order', 'orders')}, ${share(p.online.orders, n)}`),
        block('cd', 'Cash on delivery', inr(p.cod.sales), `${many(p.cod.orders, 'order', 'orders')}, ${share(p.cod.orders, n)}`, p.cod.part > 0 && `${n0(p.cod.part)} of these paid a small part online first`))),
    h('ul', { class: 'rows' }, rw('Received online', inr(p.online.got)), rw('Received on cash orders', inr(p.cod.got)), rw('Cash still to come', inr(p.cod.due)), gone > 0 && rw('Cash orders cancelled', inr(gone))),
    p.cod.orders > 0 && h('p', { class: 'fine' }, 'A cash order counts as received once it is marked paid in Shopify.'));
}
function channelPart(r) {
  const { app, web, all } = r.now, pos = (x) => Math.max(0, x.sales);
  return h('section', { class: 'sec s-chan', 'aria-label': 'Total sales by channel' }, head('Total sales by channel'),
    h('div', { class: 'pie' }, ring([{ cls: 'web', value: pos(web) }, { cls: 'app', value: pos(app) }], kilo(pos(all)), 'total sales', `Website ${inr(web.sales)}, app ${inr(app.sales)}`),
      h('ul', { class: 'blocks' }, block('', 'All channels', inr(all.sales), many(all.orders, 'order', 'orders')), block('web', 'Website', inr(web.sales), many(web.orders, 'order', 'orders')), block('app', 'App', inr(app.sales), app.orders || O.data.appEver ? many(app.orders, 'order', 'orders') : 'No app order yet'))));
}
function discountPart(r) {
  const l = [...r.codes[O.ch]].sort((a, b) => b.off - a.off), sum = l.reduce((x, y) => x + y.off, 0), of = (x) => OFFER[x.name] || ['o0', x.name];
  return h('section', { class: 'sec s-off', 'aria-label': 'Discounts given' }, head('Discounts given'),
    l.length ? [sum > 0 && h('p', { class: 'big' }, inr(sum)), h('div', { class: 'pie top' }, sum > 0 && ring(l.map((x) => ({ cls: of(x)[0], value: x.off })), kilo(sum), 'discounts', `Discounts given: ${l.map((x) => `${of(x)[1]} ${inr(x.off)}`).join(', ')}`),
      h('ul', { class: 'rows key' }, l.map((x) => h('li', {}, h('i', { class: 'k ' + of(x)[0] }), h('span', {}, of(x)[1], h('small', {}, many(x.n, 'order', 'orders'), of(x)[2] && `. ${of(x)[2]}`)), num(x.off > 0 ? inr(x.off) : ''))))),
    l.some((x) => x.name === 'Paid online') && h('p', { class: 'fine' }, 'One order can use two discounts, so it can count on two lines.')] : h('p', { class: 'say' }, 'No discount was used in these orders.'));
}
function productPart(r) {
  const l = r.products[O.ch], known = l.length && l.every((x) => x.sum != null), by = known ? [...l].sort((a, b) => (O.by === 'n' ? b.n - a.n : b.sum - a.sum) || b.n - a.n) : l, show = O.more ? by : by.slice(0, 8);
  return h('section', { class: 'sec s-prod', 'aria-label': 'Total sales by product' }, head('Total sales by product'),
    !l.length ? h('p', { class: 'say' }, 'Nothing was bought in these days.') : [
      known && h('div', { class: 'links' }, lnk('Most money first', () => { O.by = ''; drawOverview(); }, O.by !== 'n'), lnk('Most sold first', () => { O.by = 'n'; drawOverview(); }, O.by === 'n')),
      h('ol', { class: 'prods' }, show.map((x) => h('li', {}, x.img ? h('img', { src: small(x.img, 120), alt: '', loading: 'lazy', onerror: (e) => { e.target.replaceWith(h('span', { class: 'nopic' })); } }) : h('span', { class: 'nopic' }), h('span', { class: 'pn' }, x.title), h('small', {}, `${n0(x.n)} sold`), num(x.sum == null ? '' : inr(x.sum))))),
      !known && h('p', { class: 'fine' }, 'The amounts for these older days are still being read from Shopify. They fill in by themselves.'),
      l.length > 8 && h('div', { class: 'links' }, lnk(O.more ? 'Show fewer' : l.length < 50 ? `Show all ${l.length} products` : 'Show the top 50 products', () => { O.more = !O.more; drawOverview(); }))]);
}
const SRC = { google: 's1', meta: 's2', whatsapp: 's3', email: 's4', app: 'app', chatgpt: 's5', direct: 'o0', none: 's6' };
function sourcePart(r) {
  const title = 'Where orders came from';
  if (!r.sources) return h('section', { class: 'sec s-src', 'aria-label': title }, head(title), h('p', { class: 'say' }, 'Where these older orders came from is still being read from Shopify. It fills in by itself.'));
  const l = r.sources.filter((x) => O.ch === 'all' || (O.ch === 'app') === (x.id === 'app')), n = l.reduce((s, x) => s + x.n, 0), cls = (x) => SRC[x.id] || 's7';
  const camp = (c) => h('li', {}, h('span', { class: 'pn' }, c.name || (c.num ? `Google campaign ${c.num}` : 'No campaign on the link'), h('small', {}, c.name && c.raw && c.name !== c.raw ? c.raw : '', c.num && [c.name ? '. ' : '', lnk(c.name ? 'Change the name' : 'Give it a name', () => nameIt(c))])), h('small', {}, many(c.n, 'order', 'orders')), num(inr(c.sum)));
  const nameIt = async (c) => { const v = prompt(`A name for Google campaign ${c.num}, as you know it in Google Ads:`, c.name); if (v == null) return; try { await api('PUT', '/api/campaign-name', { id: c.num, name: v }); await loadOverview(); toast('Name saved'); } catch (e) { toast(e.message, true); } };
  return h('section', { class: 'sec s-src', 'aria-label': title }, head(title),
    !l.length ? h('p', { class: 'say' }, 'No orders in these days.') : [
      h('div', { class: 'pie top' }, ring(l.map((x) => ({ cls: cls(x), value: x.n })), n0(n), n === 1 ? 'order' : 'orders', `Orders by source: ${l.map((x) => `${x.name} ${x.n}`).join(', ')}`),
        h('ul', { class: 'rows srcs' }, l.map((x) => { const open = O.src === x.id, can = x.camps.length > 0; return h('li', { class: open ? 'open' : '' },
          h(can ? 'button' : 'div', { ...(can ? { type: 'button', 'aria-expanded': String(open), onclick: () => { O.src = open ? '' : x.id; drawOverview(); } } : {}), class: 'srow' }, h('i', { class: 'k ' + cls(x) }), h('span', { class: 'pn' }, x.name, can && icon(open ? 'up' : 'down', 15)), h('small', {}, `${many(x.n, 'order', 'orders')}, ${share(x.n, n)}`), num(inr(x.sum))),
          open && h('ol', { class: 'camps' }, x.camps.map(camp))); }))),
      O.ch !== 'app' && ((no) => no.length > 0 && h('p', { class: 'fine' }, `No order in these days came from a tagged ${no.join(' or ')} link.`))([['whatsapp', 'WhatsApp'], ['email', 'email']].filter(([id]) => !l.some((x) => x.id === id)).map(([, x]) => x)),
      h('p', { class: 'fine' }, 'This is the link that brought the visit which ended in the order. Google and Facebook count in their own way, so their numbers differ.')]);
}
const lnk = (t, act, on) => h('button', { type: 'button', class: 'lnk' + (on ? ' on' : ''), 'aria-pressed': on == null ? null : String(!!on), onclick: act }, t);
function table(r) {
  const cell = (x) => h('td', {}, x);
  return h('div', { class: 'tbl' }, h('table', {}, h('thead', {}, h('tr', {}, ['', 'Website', 'App', 'Total', 'Orders'].map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, [...r.bars].reverse().filter((b) => b.d || b.web.orders || b.app.orders).map((b) => h('tr', {}, h('th', { scope: 'row' }, b.d ? barName(r, b) : hourName(b.h)),
      cell(inr(b.web.sales)), cell(inr(b.app.sales)), cell(inr(b.app.sales + b.web.sales)), cell(n0(b.app.orders + b.web.orders)))))));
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
  const x = r.now[O.ch], was = r.before && r.before[O.ch], vs = (k) => was && change(x[k], was[k]), app = r.now.app;
  const tile = (label, value, note, off) => h('li', { class: off ? 'off' : '' }, h('span', {}, label, h('small', {}, note)), num(value));
  return [
    h('div', { class: 'col' },
      h('section', { class: 'sec s-sales', 'aria-label': 'Total sales' }, head('Total sales'),
        h('div', { class: 'bg' }, h('p', { class: 'big' }, inr(x.sales)), h('span', {}, many(x.orders, 'order', 'orders'))), vs('sales'),
        O.table ? table(r) : salesGraph(r),
        !O.table && O.ch === 'all' && h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'k web' }), 'Website'), h('span', {}, h('i', { class: 'k app' }), 'App'), was && O.cmp && h('span', {}, h('i', { class: 'k old' }), before(r))),
        h('div', { class: 'links' }, lnk(O.table ? 'Show the graph' : 'Show as a table', () => { O.table = !O.table; drawOverview(); }), was && !O.table && lnk(O.cmp ? `Hide ${before(r).toLowerCase()}` : `Compare with ${before(r).toLowerCase()}`, () => { O.cmp = !O.cmp; drawOverview(); }))),
      h('section', { class: 'sec s-sum', 'aria-label': 'Total sales breakdown' }, head('Total sales breakdown'),
        h('ul', { class: 'rows' }, rw('Orders', inr(x.placed)), rw('Cancelled and returned', x.back ? inr(-x.back) : '₹0'), rw('Total sales', inr(x.sales), 'sum'))),
      sourcePart(r), productPart(r),
      h('div', { class: 'two' },
        h('section', { class: 'sec', 'aria-label': 'Orders' }, head('Orders'), h('p', { class: 'big' }, n0(x.orders)), vs('orders'), smallGraph(r, 'Orders over these days', (b) => total(b, 'orders'), '', (v) => many(v, 'order', 'orders'))),
        h('section', { class: 'sec', 'aria-label': 'Average order' }, head('Average order'), h('p', { class: 'big' }, inr(x.average)), vs('average'), smallGraph(r, 'Average order over these days', avgOf, '₹', (v) => (v ? inr(v) : 'No orders'))))),
    h('div', { class: 'col' }, paidPart(r), channelPart(r), discountPart(r),
      h('section', { class: 'sec s-app', 'aria-label': 'The app' }, head('The app'),
        h('ul', { class: 'rows' },
          tile('Orders from the app', n0(app.orders), d.appEver ? `${r.now.all.orders ? Math.round((app.orders / r.now.all.orders) * 100) : 0}% of all orders` : 'None yet'),
          tile('Sales from the app', inr(app.sales), d.appEver && app.orders ? `${inr(app.average)} an order` : 'None yet'),
          tile('Installs', 'Not yet', 'Counts from the day the app is on Google Play', true),
          tile('People opening it', 'Not yet', 'Counts from the Google Play version', true)))),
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
    return [h('span', { class: 'drop' }, select(Object.entries(CH), O.ch, (v) => { O.ch = v; O.more = false; drawOverview(); })),
      h('button', { type: 'button', class: 'dates', 'aria-expanded': String(O.cal), 'aria-haspopup': 'dialog', onclick: () => { if (O.cal) return shut(); O.cal = true; document.addEventListener('pointerdown', outside, true); $('.over .rng').replaceChildren(...pickRange()); } }, periodName()),
      h('div', { class: 'qk' }, RANGES.map(([v, t]) => lnk(t, () => { O.days = v; if (O.cal) shut(); redraw(); }, O.days === v))),
      O.cal && calendar({ from: mine ? O.from : dAdd(O.data ? O.data.today : new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10), 1 - O.days), to: mine ? O.to : (O.data ? O.data.today : new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10)), min: O.data && O.data.min, today: (O.data && O.data.today) || new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10), close: shut,
        done: (a, b) => { const t = O.data && O.data.today, n = b === t && { 1: '1', 7: '7', 28: '28' }[dLen(a, b)]; O.days = n || 'c'; O.from = a; O.to = b; O.more = false; shut(); redraw(); if (!n) loadOverview(); } })].filter(Boolean);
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
