// Checkout probe (read-only look): opens the store's product page in a phone-sized Chrome,
// puts one item in this fresh browser's own cart, opens the hosted checkout the same way the
// app does, and prints pictures and the page/frame structure (tags, classes, positions, no text).
// It types nothing and never presses a pay or place-order button.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const DOMAIN = process.env.CO_DOMAIN || 'maxsmile.in', H = process.env.CO_HANDLE || 'electric-usb-rechargeable-citrus-juicer';
fs.mkdirSync('shots', { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
// The same styles the app puts on the hidden store page (from src/lib/checkout.ts), so the
// pictures show what the app's checkout screen shows.
const src = fs.readFileSync('src/lib/checkout.ts', 'utf8');
const BLANK = (/msBlank';st\.textContent='([^']*)'/.exec(src) || [])[1] || '';
const HIDE = (/msHide';st\.textContent='([^']*)'/.exec(src) || [])[1] || '';
console.log('PROBE styles', BLANK.length, HIDE.length);
const BLANK_JS = ((/export const BLANK_SCRIPT = `([\s\S]*?)`;/.exec(src) || [])[1] || '').replace('${JSON.stringify(DOMAIN)}', JSON.stringify(DOMAIN));
await p.evaluateOnNewDocument(BLANK_JS);
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36');
await p.setViewport({ width: 393, height: 852, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(`https://${DOMAIN}/products/${H}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise((r) => setTimeout(r, 4000));
const r1 = await p.evaluate(async (DOMAIN) => {
  const pr = await (await fetch(location.pathname + '.js')).json();
  const v = pr.variants.find((x) => x.available) || pr.variants[0];
  await fetch('/cart/clear.js', { method: 'POST' });
  const a = await fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ id: v.id, quantity: 1 }] }) });
  if (!document.getElementById('sellerDomain')) { const i = document.createElement('input'); i.type = 'hidden'; i.id = 'sellerDomain'; i.value = DOMAIN; document.body.appendChild(i); const t = document.createElement('input'); t.type = 'hidden'; t.id = 'template'; t.value = 'rz'; document.body.appendChild(t); }
  window.checkoutBuyer = window.checkoutBuyer || 'https://fastrr-boost-ui.pickrr.com/';
  if (!document.querySelector('script[src*="fastrr-boost-ui.pickrr.com"]')) { const s = document.createElement('script'); s.src = 'https://fastrr-boost-ui.pickrr.com/assets/js/channels/shopify.js'; document.head.appendChild(s); }
  return { add: a.status, hc: !!window.HeadlessCheckout };
}, DOMAIN);
console.log('PROBE cart', JSON.stringify(r1));
for (let i = 0; i < 60; i++) { if (await p.evaluate(() => !!(window.HeadlessCheckout && window.HeadlessCheckout.checkout))) break; await new Promise((r) => setTimeout(r, 250)); }
const t0 = Date.now();
await p.evaluate((css) => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); window.HeadlessCheckout.checkout();
  const t = setInterval(() => { const f = document.querySelector('#headless-iframe,iframe[src*="boost-ui.pickrr"]'); if (!f) return; clearInterval(t);
    let e = f.parentElement; while (e && e !== document.body) { for (const [k, v] of [['background', 'transparent'], ['transform', 'none'], ['border-radius', '0'], ['opacity', '1'], ['visibility', 'hidden'], ['filter', 'none'], ['will-change', 'auto'], ['contain', 'none'], ['backdrop-filter', 'none']]) e.style.setProperty(k, v, 'important'); e = e.parentElement; } }, 120); }, HIDE);
const snap = async (n) => { await p.screenshot({ path: `shots/probe_${n}.png` }); };
const dump = async (tag) => {
  const main = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('body *').forEach((e) => {
      const cs = getComputedStyle(e);
      if ((cs.position === 'fixed' || e.tagName === 'IFRAME') && cs.display !== 'none') {
        const r = e.getBoundingClientRect();
        out.push([e.tagName, e.id, String(e.className).slice(0, 80), e.tagName === 'IFRAME' ? (e.src || '').replace(/[?#].*$/, '') : '', cs.position, cs.zIndex, cs.backgroundColor, cs.borderRadius, cs.transform.slice(0, 40), cs.visibility, cs.opacity, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join('|'));
      }
    });
    return out.slice(0, 40);
  });
  console.log(`PROBE ${tag} t=${Date.now() - t0}ms main fixed/iframes:\n` + main.join('\n'));
  for (const f of p.frames()) {
    const u = f.url();
    if (!/pickrr|shiprocket/.test(u)) continue;
    try {
      const s = await f.evaluate(() => {
        const walk = (e, d) => {
          if (d > 6) return '';
          const cs = getComputedStyle(e);
          const r = e.getBoundingClientRect();
          let line = '  '.repeat(d) + e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 4).join('.') : '') + ` [${cs.position} bg=${cs.backgroundColor} br=${cs.borderRadius} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} op=${cs.opacity}]\n`;
          [...e.children].slice(0, 8).forEach((c) => { if (!/^(SCRIPT|STYLE|LINK|META|svg|path)$/i.test(c.tagName)) line += walk(c, d + 1); });
          return line;
        };
        return walk(document.body, 0).slice(0, 7000);
      });
      console.log(`PROBE ${tag} frame ${u.replace(/[?#].*$/, '')}\n${s}`);
    } catch (e) { console.log('PROBE frame read failed', u.replace(/[?#].*$/, ''), String(e).slice(0, 100)); }
  }
};
await snap('a_0s');
await new Promise((r) => setTimeout(r, 400)); await snap('b_04s');
await new Promise((r) => setTimeout(r, 1200)); await snap('c_16s');
await new Promise((r) => setTimeout(r, 3000)); await snap('2_9s'); await dump('9s');
await new Promise((r) => setTimeout(r, 6000)); await snap('3_15s'); await dump('15s');
await p.evaluate(() => fetch('/cart/clear.js', { method: 'POST' }));
await b.close();
