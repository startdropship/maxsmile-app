'use strict';
// The calendar on the Overview: one day, or from one day to another. Days are 'YYYY-MM-DD', in India.
const dAdd = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dLen = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
const mAdd = (m, n) => { const x = new Date(m + '-01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };
const mEnd = (m) => dAdd(mAdd(m, 1) + '-01', -1);
const dText = (d, year = true) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
const rangeText = (a, b) => (a === b ? dText(a) : `${dText(a, a.slice(0, 4) !== b.slice(0, 4))} to ${dText(b)}`);

// The ranges people ask for by name.
const calQuick = (today, min) => { const lo = min || '2020-01-01', m = today.slice(0, 7); return [
    ['Today', today, today],
    ['Yesterday', dAdd(today, -1), dAdd(today, -1)],
    ['Last 7 days', dAdd(today, -6), today],
    ['Last 28 days', dAdd(today, -27), today],
    ['This month', m + '-01', today],
    ['Last month', mAdd(m, -1) + '-01', mEnd(mAdd(m, -1))],
    ['Last 90 days', dAdd(today, -89), today],
    ['This year', today.slice(0, 4) + '-01-01', today],
    ['Last year', (today.slice(0, 4) - 1) + '-01-01', (today.slice(0, 4) - 1) + '-12-31'],
    ['Since the start', lo, today],
  ].filter((q) => q[2] >= lo).map(([t, a, b]) => [t, a < lo ? lo : a, b]); };

function calendar({ from, to, min, today, done, close }) {
  let a = from || '', b = to || '', half = false, hover = '', right = (b || today).slice(0, 7);
  const lo = min || '2020-01-01', loM = lo.slice(0, 7), hiM = today.slice(0, 7);
  const clamp = (x, y) => [x < lo ? lo : x, y > today ? today : y];
  const box = h('div', { class: 'cal', role: 'dialog', 'aria-label': 'Pick dates' });
  const quick = calQuick(today, lo).map(([t, x, y]) => [t, x, y]);
  const tap = (d) => {
    if (!half) { a = b = d; half = true; } else { [a, b] = [a, d].sort(); half = false; }
    hover = ''; draw(d);
  };
  function month(m) {
    const first = m + '-01', pad = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, n = Number(mEnd(m).slice(8));
    const [x, y] = half && hover ? [a, hover].sort() : [a, b];
    const names = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, i, 1)).toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'long' }));
    const years = []; for (let v = +loM.slice(0, 4); v <= +hiM.slice(0, 4); v++) years.push(String(v));
    const go = (mm) => { const gap = m === right ? 0 : 1; right = mAdd(mm, gap); fix(); draw(); };
    return h('div', { class: 'mon' },
      h('div', { class: 'mh' },
        h('select', { 'aria-label': 'Month', onchange: (e) => go(`${m.slice(0, 4)}-${e.target.value}`) }, names.map((t, i) => { const v = String(i + 1).padStart(2, '0'), mm = `${m.slice(0, 4)}-${v}`; return h('option', { value: v, selected: v === m.slice(5), disabled: mm < loM || mm > hiM }, t); })),
        h('select', { 'aria-label': 'Year', onchange: (e) => go(`${e.target.value}-${m.slice(5)}`) }, years.map((v) => h('option', { value: v, selected: v === m.slice(0, 4) }, v)))),
      h('div', { class: 'wk', 'aria-hidden': 'true' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((t) => h('span', {}, t))),
      h('div', { class: 'dg' }, Array.from({ length: pad }, () => h('i', {})), Array.from({ length: n }, (_, i) => {
        const d = `${m}-${String(i + 1).padStart(2, '0')}`, off = d < lo || d > today;
        const inR = x && d >= x && d <= y;
        return h('button', { type: 'button', 'data-d': d, disabled: off, class: (inR ? 'in' : '') + (d === x ? ' s' : '') + (d === y ? ' e' : '') + (d === today ? ' tday' : ''), 'aria-pressed': String(!!inR), 'aria-label': dText(d), onclick: () => tap(d), onpointerenter: (e) => { if (half && e.pointerType === 'mouse' && hover !== d) { hover = d; paint(); } } }, i + 1);
      })));
  }
  const fix = () => { if (right > hiM) right = hiM; const least = wide() && loM < hiM ? mAdd(loM, 1) : loM; if (right < least) right = least; };
  const wide = () => (innerWidth < 900 ? innerWidth >= 760 : ($('.over .left') || document.body).clientWidth >= 800);
  // Moving over the days only recolours them, so the day under the finger is never replaced.
  function paint() {
    const [x, y] = half && hover ? [a, hover].sort() : [a, b];
    for (const e of box.querySelectorAll('[data-d]')) { const d = e.dataset.d; e.classList.toggle('in', !!x && d >= x && d <= y); e.classList.toggle('s', d === x); e.classList.toggle('e', d === y); }
  }
  function draw(focus) {
    fix();
    const left = mAdd(right, -1), two = wide() && left >= loM;
    const can = (m) => m >= loM && m <= hiM;
    box.replaceChildren(
      h('div', { class: 'cq' }, quick.map(([t, q1, q2]) => { const [x, y] = clamp(q1, q2); return h('button', { type: 'button', class: !half && a === x && b === y ? 'on' : '', onclick: () => done(x, y) }, t); })),
      h('div', { class: 'cm' },
        h('div', { class: 'ms' },
          h('button', { type: 'button', class: 'ib pv', 'aria-label': 'Earlier month', disabled: !can(mAdd(two ? left : right, -1)), onclick: () => { right = mAdd(right, -1); draw(); } }, icon('back')),
          two && month(left), month(right),
          h('button', { type: 'button', class: 'ib nx', 'aria-label': 'Later month', disabled: !can(mAdd(right, 1)), onclick: () => { right = mAdd(right, 1); draw(); } }, icon('next'))),
        h('div', { class: 'cf' }, h('p', { 'aria-live': 'polite' }, !a ? 'Tap a day, or tap two days for everything between them.' : half ? [h('b', {}, dText(a)), ' Tap another day for a range, or show just this day.'] : [h('b', {}, rangeText(a, b)), dLen(a, b) > 1 ? ` ${dLen(a, b).toLocaleString('en-IN')} days` : '']),
          h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'), h('button', { type: 'button', class: 'btn main', disabled: !a, onclick: () => done(a, b) }, 'Show'))));
    if (focus) { const f = box.querySelector(`[data-d="${focus}"]`); if (f) f.focus(); }
  }
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    const d = e.target.dataset && e.target.dataset.d, step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!d || !step) return;
    e.preventDefault();
    const n = dAdd(d, step);
    if (n < lo || n > today) return;
    if (!box.querySelector(`[data-d="${n}"]`)) right = n.slice(0, 7);
    draw(n);
  });
  draw();
  return box;
}
