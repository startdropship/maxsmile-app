'use strict';
// The Overview's drawings: a line graph of these days against the days before, and a round chart.
const svg = (tag, attrs = {}, ...kids) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v);
  for (const k of kids.flat()) if (k) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
};
// ₹4K, ₹2.5L, ₹1.2Cr: short amounts for the side of a graph.
const kilo = (n, cur = '₹') => { const [d, u] = n >= 1e7 ? [1e7, 'Cr'] : n >= 1e5 ? [1e5, 'L'] : n >= 1000 ? [1000, 'K'] : [1, '']; return `${cur}${+(n / d).toFixed(n / d >= 10 ? 1 : 2)}${u}`; };
// A round top for the scale, with whole steps.
function scale(max, lines) {
  if (max <= 0) return [0, 1];
  const raw = max / lines, m = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 2.5, 5, 10].map((x) => x * m).find((x) => x >= raw * 0.999));
  const out = []; for (let v = 0; v < max + step * 0.999; v += step) out.push(v);
  return out;
}

// bars: the range's points. parts: [{ cls, of }] stacked from the bottom, each an area with a line on top.
// was: the same day or hour in the days before. tip(b) gives the lines of the little card.
function graph({ bars, parts, was, height, lines = 4, cur = '₹', label, name, tip, title, plain }) {
  const box = h('div', { class: 'graph' + (plain ? ' plain' : ''), tabindex: '0', role: 'img', 'aria-label': title + '. Use the arrow keys to read each point.' });
  const card = h('div', { class: 'tip', hidden: true }), say = h('span', { class: 'vh', 'aria-live': 'polite' });
  let on = -1, X = () => 0, wide = 0;
  const past = bars.filter((b) => !b.later), n = bars.length;
  const total = (b) => parts.reduce((s, p) => s + Math.max(0, p.of(b)), 0);
  const ticks = scale(Math.max(1, ...past.map(total), ...(was ? bars.map(was) : [])), lines), topV = ticks[ticks.length - 1];
  function draw() {
    const w = box.clientWidth; if (!w || w === wide) return; wide = w;
    const L = plain ? 0 : 46, B = plain ? 0 : 26, T = 8, H = height, iw = w - L - 10, ih = H - T - B;
    X = (i) => L + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const Y = (v) => T + ih - (Math.max(0, v) / topV) * ih;
    // A point with nothing to say (null) breaks the line instead of dropping it to zero.
    const path = (list, of) => list.map((b, i) => (of(b) == null ? '' : `${i && of(list[i - 1]) != null ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(of(b)).toFixed(1)}`)).join('');
    const lone = (list, of, cls) => list.forEach((b, i) => { if (of(b) != null && (!i || of(list[i - 1]) == null) && (i === list.length - 1 || of(list[i + 1]) == null)) kids.push(svg('circle', { class: cls, cx: X(i), cy: Y(of(b)), r: 2.6 })); });
    const kids = [];
    if (!plain) for (const t of ticks) kids.push(svg('line', { class: t ? 'gl' : 'gl base', x1: L, x2: w, y1: Y(t), y2: Y(t) }), svg('text', { class: 'gy', x: 0, y: Y(t) + 4 }, kilo(t, cur)));
    if (was) { kids.push(svg('path', { class: 'gw', d: path(bars, was) })); lone(bars, was, 'gwo'); }
    let under = () => 0; const over = []; // the lowest line is drawn last, so an empty layer above never covers it
    parts.forEach((p) => {
      const low = under, high = (b) => (p.of(b) == null ? null : low(b) + Math.max(0, p.of(b))); under = high;
      if (!past.some((b) => p.of(b) > 0)) return;
      const back = past.map((b, i) => [i, b]).reverse().map(([i, b]) => `L${X(i).toFixed(1)} ${Y(low(b)).toFixed(1)}`).join('');
      if (past.length > 1 && p.cls !== 'one') kids.push(svg('path', { class: 'ga ' + p.cls, d: path(past, high) + back + 'Z' }));
      let i = past.length - 1; while (i > 0 && high(past[i]) == null) i--;
      const mine = [past.length > 1 && svg('path', { class: 'gln ' + p.cls, d: path(past, high) }), svg('circle', { class: 'gd ' + p.cls, cx: X(i), cy: Y(high(past[i])), r: past.length > 1 ? 3.5 : 5 })];
      const keep = kids.length; lone(past, high, 'gdo ' + p.cls); mine.push(...kids.splice(keep));
      over.unshift(...mine);
    });
    kids.push(...over);
    if (!plain) {
      const names = bars.map((b, i) => label(b, i, n)), fit = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 74))));
      const step = bars[0] && bars[0].h != null ? (w < 480 ? 6 : 3) : fit;
      bars.forEach((b, i) => { if (i % step || (i > n - 1 - step * 0.6 && i !== n - 1)) return; kids.push(svg('text', { class: 'gx', x: X(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, names[i])); });
    }
    kids.push(svg('line', { class: 'gc', y1: T, y2: H - B, x1: -9, x2: -9 }));
    const pic = svg('svg', { width: w, height: H, 'aria-hidden': 'true' }, kids), old = box.querySelector('svg');
    if (old) old.replaceWith(pic); else box.prepend(pic);
  }
  function show(i) {
    on = Math.max(0, Math.min(n - 1, i)); const b = bars[on], x = X(on);
    const c = box.querySelector('.gc'); c.setAttribute('x1', x); c.setAttribute('x2', x); c.classList.add('on');
    card.replaceChildren(...tip(b)); card.hidden = false;
    const half = card.offsetWidth / 2;
    card.style.left = Math.min(Math.max(x, half), wide - half) + 'px';
    say.textContent = card.innerText;
  }
  const hide = () => { on = -1; card.hidden = true; const c = box.querySelector('.gc'); if (c) c.classList.remove('on'); };
  const near = (e) => { const x = e.clientX - box.getBoundingClientRect().left; let best = 0; for (let i = 1; i < n; i++) if (Math.abs(X(i) - x) < Math.abs(X(best) - x)) best = i; return best; };
  box.addEventListener('pointermove', (e) => show(near(e)));
  box.addEventListener('pointerdown', (e) => show(near(e)));
  box.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
  box.addEventListener('blur', hide);
  box.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(on < 0 ? (d > 0 ? 0 : past.length - 1) : on + d); } else if (e.key === 'Escape') hide(); });
  box.append(card, say);
  new ResizeObserver(draw).observe(box);
  return box;
}

// A ring. items: [{ cls, value }]; the middle says the total. Exact numbers always stand beside it.
function ring(items, middle, under, title) {
  const R = 54, C = 2 * Math.PI * R, sum = items.reduce((s, x) => s + x.value, 0), many = items.filter((x) => x.value > 0).length;
  const gap = many > 1 ? 2.5 : 0; let at0 = 0;
  const s = svg('svg', { viewBox: '0 0 140 140', class: 'ring', role: 'img', 'aria-label': title }, svg('circle', { class: 'rb', cx: 70, cy: 70, r: R }),
    sum > 0 ? items.filter((x) => x.value > 0).map((x) => { const len = (x.value / sum) * C, e = svg('circle', { class: 'rs ' + x.cls, cx: 70, cy: 70, r: R, 'stroke-dasharray': `${Math.max(1, len - gap)} ${C}`, 'stroke-dashoffset': -at0 - gap / 2, transform: 'rotate(-90 70 70)' }); at0 += len; return e; }) : null,
    svg('text', { class: 'rt', x: 70, y: 69, 'text-anchor': 'middle' }, middle), svg('text', { class: 'ru', x: 70, y: 86, 'text-anchor': 'middle' }, under));
  return s;
}
const share = (v, sum) => { const p = sum ? (v / sum) * 100 : 0; return p > 0 && p < 1 ? 'under 1%' : `${Math.round(p)}%`; };
