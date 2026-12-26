'use strict';
// The Overview's drawings: a bar graph of these days, and a round chart.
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

// bars: the range's points. parts: [{ cls, of }] stacked from the bottom, as one bar.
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
    const L = plain ? 0 : 50, B = plain ? 0 : 26, T = 8, H = height, iw = w - L - 10, ih = H - T - B;
    const slot = iw / n, bw = Math.max(1.5, Math.min(slot * 0.86, 44));
    X = (i) => L + slot * (i + 0.5);
    const Y = (v) => T + ih - (Math.max(0, v) / topV) * ih, kids = [];
    if (!plain) ticks.forEach((t, i) => { kids.push(svg('line', { class: t ? 'gl' : 'gl base', x1: L, x2: w, y1: Y(t), y2: Y(t) })); if (t) kids.push(svg('text', { class: 'gy', x: 0, y: Y(t) + 4 }, kilo(t, cur))); });
    if (!plain) for (let i = 0; i <= n; i += Math.ceil(n / 62)) kids.push(svg('line', { class: 'gl base', x1: L + slot * i, x2: L + slot * i, y1: Y(0), y2: Y(0) + 4 }));
    bars.forEach((b, i) => { if (b.later) return; let v = 0; const g = svg('g', { class: 'gb', 'data-i': i }); for (const p of parts) { const x = Math.max(0, p.of(b) || 0); if (!x) continue; g.append(svg('rect', { class: 'gr ' + p.cls, x: (X(i) - bw / 2).toFixed(1), width: bw.toFixed(1), y: Y(v + x).toFixed(1), height: Math.max(1, Y(v) - Y(v + x)).toFixed(1) })); v += x; } kids.push(g); });
    if (was) kids.push(svg('path', { class: 'gw', d: bars.map((b, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(was(b) || 0).toFixed(1)}`).join('') }));
    if (!plain) {
      const names = bars.map((b, i) => label(b, i, n)), fit = Math.max(1, Math.ceil(n / Math.max(2, Math.min(7, Math.floor(iw / 82)))));
      const hourly = bars[0] && bars[0].h != null, step = hourly ? (w < 340 ? 12 : w < 480 ? 6 : 3) : fit;
      bars.forEach((b, i) => { if (i !== n - 1 ? i % step || i > n - 1 - step * 0.75 : hourly) return; kids.push(svg('text', { class: 'gx', x: X(i), y: H - 5, 'text-anchor': i === 0 && slot < 44 ? 'start' : i === n - 1 && slot < 44 ? 'end' : 'middle' }, names[i])); });
    }
    const pic = svg('svg', { width: w, height: H, 'aria-hidden': 'true' }, kids), old = box.querySelector('svg');
    if (old) old.replaceWith(pic); else box.prepend(pic);
  }
  const light = (i) => { box.classList.toggle('hot', i >= 0); for (const e of box.querySelectorAll('.gb')) e.classList.toggle('on', +e.dataset.i === i); };
  function show(i) {
    on = Math.max(0, Math.min(n - 1, i)); const b = bars[on], x = X(on);
    light(on);
    card.replaceChildren(...tip(b)); card.hidden = false;
    const half = card.offsetWidth / 2;
    card.style.left = Math.min(Math.max(x, half), wide - half) + 'px';
    say.textContent = card.innerText;
  }
  const hide = () => { on = -1; card.hidden = true; light(-1); };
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
  const R = 55, C = 2 * Math.PI * R, sum = items.reduce((s, x) => s + x.value, 0), many = items.filter((x) => x.value > 0).length;
  const gap = many > 1 ? 2.2 : 0; let at0 = 0;
  const s = svg('svg', { viewBox: '0 0 140 140', class: 'ring', role: 'img', 'aria-label': title }, svg('circle', { class: 'rb', cx: 70, cy: 70, r: R }),
    sum > 0 ? items.filter((x) => x.value > 0).map((x) => { const len = (x.value / sum) * C, e = svg('circle', { class: 'rs ' + x.cls, cx: 70, cy: 70, r: R, 'stroke-dasharray': `${Math.max(1, len - gap)} ${C}`, 'stroke-dashoffset': -at0 - gap / 2, transform: 'rotate(-90 70 70)' }); at0 += len; return e; }) : null,
    svg('text', { class: 'rt', x: 70, y: 69, 'text-anchor': 'middle' }, middle), svg('text', { class: 'ru', x: 70, y: 86, 'text-anchor': 'middle' }, under));
  return s;
}
const share = (v, sum) => { const p = sum ? (v / sum) * 100 : 0; return p > 0 && p < 1 ? 'under 1%' : `${Math.round(p)}%`; };
