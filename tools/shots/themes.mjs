// Pictures of the shop page in each theme at phone size, for a review page. Run by
// .github/workflows/theme-shots.yml. Prints each picture as base64 between ==SHOT markers.
import fs from 'node:fs';
import { chromium } from 'playwright';

const keys = (process.env.THEMES || '').split(',').filter(Boolean);
const ts = fs.readFileSync('src/web/appHtml.ts', 'utf8');
new Function(ts.replace(/const APP_HTML: string =/, 'const APP_HTML =').replace(/export default APP_HTML;/, 'globalThis.__H = APP_HTML;'))();
fs.writeFileSync('app.html', globalThis.__H);

const b = await chromium.launch();
if (process.env.MODE === 'offers') {
  // Design sample on the real app page: an offer zone on home and one offer screen. Picture only, not app code.
  const pg = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await pg.goto('http://localhost:8080/app.html', { waitUntil: 'load' });
  await pg.waitForTimeout(8000);
  const OF = JSON.parse(fs.readFileSync(process.env.GITHUB_WORKSPACE + '/tools/shots/offers.json', 'utf8'));
  await pg.evaluate(() => { S.theme = 'default'; S.scr = 'home'; S.htab = null; render(true); });
  await pg.waitForTimeout(5000);
  const info = await pg.evaluate((OF) => {
    window.__OF = OF;
    const im = (k) => (k && k.startsWith('https://') ? k : typeof __R === 'function' ? __R('img/' + k + '.jpg') : '');
    const rs = (n) => '₹' + Number(n).toLocaleString('en-IN');
    const ks = Object.keys(P).filter((k) => P[k] && !P[k].oos && P[k].p > 0);
    const cheap = ks.filter((k) => P[k].p <= 299);
    const pick = (arr, n, off) => arr.slice(off || 0, (off || 0) + n);
    const B = OF.b1g1.map((x) => x[2]); const H = OF.hk;
    const T = [
      ['Buy 1', 'Get 1 free', '#FF3D7F', '#fff', [B[0], B[0]]],
      ['Buy 2', 'Get 2 free', '#7C3AED', '#fff', [H[0], H[1]]],
      ['Buy 1', 'Get a matching item free', '#00A36C', '#fff', [OF.free[0][1], OF.free[0][2]]],
      ['Any 3', 'at ₹599', '#FFC107', '#111', [B[3], B[2], B[6]]],
      ['Any 5', 'at ₹899', '#FF6A00', '#fff', [H[2], B[1], H[3]]],
      ['Any 8', 'at ₹1,299', '#E50914', '#fff', [B[7], B[5], B[4]]],
    ];
    const tile = ([a, b2, bg, ink, kk]) => `<button style="position:relative;overflow:hidden;border:0;border-radius:20px;background:${bg};color:${ink};height:150px;padding:12px;text-align:left;font-family:'Plus Jakarta Sans'"><div style="font:800 22px/1 'Plus Jakarta Sans';letter-spacing:-.02em">${a}</div><div style="font:800 13.5px/1.15 'Plus Jakarta Sans';margin-top:3px;max-width:95px">${b2}</div><div style="position:absolute;right:-6px;bottom:-6px;width:96px;height:84px">${kk.map((k, i) => `<img src="${im(k)}" style="position:absolute;width:${62 - i * 6}px;height:${62 - i * 6}px;object-fit:cover;border-radius:14px;border:3px solid #fff;box-shadow:0 6px 14px rgba(0,0,0,.22);right:${i * 22}px;bottom:${i * 12}px;transform:rotate(${(i % 2 ? -1 : 1) * 6}deg)">`).join('')}</div></button>`;
    const sec = document.createElement('div');
    sec.style.cssText = 'margin:14px 12px 6px;border-radius:26px;padding:16px 12px 14px;background:#FFF3D6;border:2px solid #FFD36B';
    sec.innerHTML = `<div style="display:flex;align-items:baseline;justify-content:space-between;margin:0 4px 12px"><div><div style="font:800 24px/1 'Plus Jakarta Sans';color:#1c1b1f;letter-spacing:-.02em">Offer zone</div><div style="font:600 12.5px 'Plus Jakarta Sans';color:#5f5866;margin-top:4px">Free items and bundle prices, all in one place</div></div><span style="font:800 12.5px 'Plus Jakarta Sans';color:#C8102E">See all</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${T.map(tile).join('')}</div>`;
    const anchor = document.querySelector('.cats,.crCats');
    (anchor ? anchor : document.querySelector('.screen .body').firstElementChild).after(sec);
    window.__offerSec = sec;
    window.__cheap = cheap;
    return 'cheap ' + cheap.length + ' all ' + ks.length;
  }, OF);
  console.log('offers:', info);
  await pg.waitForTimeout(4000);
  await pg.evaluate(() => { window.__offerSec.scrollIntoView({ block: 'start' }); const b = document.querySelector('.screen .body'); if (b) b.scrollTop -= 70; });
  await pg.waitForTimeout(2500);
  console.log(`==SHOT offers_home.jpg ${(await pg.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')}`);
  // the Buy 1 Get 1 screen, products from the owner's BOGO list
  await pg.evaluate(() => {
    const rs = (n) => '₹' + Number(n).toLocaleString('en-IN');
    const L = window.__OF.b1g1;
    const body = document.querySelector('.screen .body');
    body.scrollTop = 0;
    body.innerHTML = `<div style="background:#FF3D7F;padding:12px 16px 18px;border-radius:0 0 28px 28px;color:#fff">
      <div style="display:flex;align-items:center;gap:10px;font:700 15px 'Plus Jakarta Sans'"><span style="font-size:26px;line-height:1">‹</span>Offer zone</div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px">
        <div><div style="font:800 40px/0.95 'Plus Jakarta Sans';letter-spacing:-.03em">Buy 1<br>Get 1 free</div><div style="font:600 13px 'Plus Jakarta Sans';margin-top:8px;max-width:190px">Add one, the second one is on us. Same item, no code needed.</div></div>
        <div style="position:relative;width:126px;height:116px;flex:none"><img src="${L[0][2]}" style="position:absolute;width:84px;height:84px;object-fit:cover;border-radius:18px;border:3px solid #fff;right:30px;top:0;transform:rotate(-7deg);box-shadow:0 8px 16px rgba(0,0,0,.2)"><img src="${L[0][2]}" style="position:absolute;width:72px;height:72px;object-fit:cover;border-radius:16px;border:3px solid #fff;right:0;top:40px;transform:rotate(8deg);box-shadow:0 8px 16px rgba(0,0,0,.2)"><span style="position:absolute;left:-4px;bottom:0;background:#FFE14D;color:#111;font:800 13px 'Plus Jakarta Sans';padding:5px 10px;border-radius:999px;transform:rotate(-6deg)">FREE</span></div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px 12px 150px">${L.map((x, i) => `<div style="background:#fff;border-radius:16px;padding:7px;box-shadow:0 2px 10px rgba(0,0,0,.06);position:relative"><span style="position:absolute;left:10px;top:10px;z-index:2;background:#FF3D7F;color:#fff;font:800 10.5px 'Plus Jakarta Sans';padding:3px 7px;border-radius:7px">2 for ${rs(x[1])}</span><img src="${x[2]}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block"><div style="font:600 12.5px/1.3 'Plus Jakarta Sans';color:#1c1b1f;margin-top:6px;height:33px;overflow:hidden">${x[0]}</div><div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px"><div><div style="font:800 14px 'Plus Jakarta Sans';color:#1c1b1f">${rs(x[1])}</div><div style="font:700 11px 'Plus Jakarta Sans';color:#D61F69">+1 free</div></div><button style="border:1.5px solid #FF3D7F;background:${i === 0 ? '#FF3D7F' : '#fff'};color:${i === 0 ? '#fff' : '#FF3D7F'};font:800 12.5px 'Plus Jakarta Sans';border-radius:10px;padding:6px 12px">${i === 0 ? '1 + 1 ✓' : 'ADD'}</button></div></div>`).join('')}</div>
    <div style="position:fixed;left:10px;right:10px;bottom:84px;background:#111;color:#fff;border-radius:16px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;font-family:'Plus Jakarta Sans';z-index:50"><div><div style="font:800 14px 'Plus Jakarta Sans'">2 items · you pay ${rs(L[0][1])}</div><div style="font:600 12px 'Plus Jakarta Sans';color:#7CF3B4">You save ${rs(L[0][1])}</div></div><span style="background:#FF3D7F;color:#fff;font:800 13px 'Plus Jakarta Sans';padding:8px 14px;border-radius:12px">View cart</span></div>`;
  });
  await pg.waitForTimeout(6000);
  console.log(`==SHOT offers_screen.jpg ${(await pg.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')}`);
  await b.close();
  process.exit(0);
}
if (process.env.MODE === 'scene') {
  // A design still made on the real app page: the app's own header, fonts, icons and bottom bar,
  // with a festive scene put in for the picture only. Nothing here is app code.
  const art = (f) => 'data:image/png;base64,' + fs.readFileSync(process.env.GITHUB_WORKSPACE + '/design/mock/art/' + f).toString('base64');
  const A = { s0: art('strand0.png'), s1: art('strand1.png'), s2: art('strand2.png'), s3: art('strand3.png'), diyas: art('diyas_fade.png') };
  const pg = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await pg.goto('http://localhost:8080/app.html', { waitUntil: 'load' });
  await pg.waitForTimeout(7000);
  const shotHome = async (name) => {
    for (const y of [900, 1800, 0]) { await pg.evaluate((y) => { const el = document.querySelector('.screen .body'); if (el) el.scrollTop = y; }, y); await pg.waitForTimeout(2500); }
    console.log(`==SHOT ${name}.jpg ${(await pg.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')}`);
  };
  await pg.evaluate(() => { S.theme = 'default'; S.scr = 'home'; S.htab = null; render(true); });
  await pg.waitForTimeout(15000);
  await pg.evaluate(() => { S.theme = 'default'; render(true); document.querySelectorAll('img').forEach((i) => (i.loading = 'eager')); });
  await pg.waitForTimeout(6000);
  await shotHome('scene_everyday');
  await pg.evaluate(() => { S.theme = 'chaitra'; S.scr = 'home'; S.htab = null; render(true); });
  await pg.waitForTimeout(4000);
  const info = await pg.evaluate((A) => {
    const fz = document.querySelector('.fz'); if (!fz) return 'no fz';
    const kids = [...fz.children].map((c) => c.className || c.tagName).join(' | ');
    const keep = (el) => el.matches('.hHead,.htabs,.htabWrap') || el.querySelector('.search,.htabs,.ht');
    [...fz.children].forEach((c) => { if (!keep(c)) c.style.display = 'none'; });
    fz.style.cssText += ';background:#D4112B!important;position:relative;overflow:hidden;border-radius:0 0 30px 30px;padding-bottom:0';
    [...fz.children].forEach((c) => { c.style.position = 'relative'; c.style.zIndex = 2; });
    const hh = fz.querySelector('.hHead'); if (hh) hh.style.background = 'transparent';
    const tb = fz.querySelector('.htabs'); if (tb) tb.querySelectorAll('.htN,.ht').forEach((e) => (e.style.textShadow = '0 1px 3px rgba(90,0,12,.55)'));
    const sc = document.createElement('div');
    sc.style.cssText = 'position:absolute;inset:0;z-index:1;pointer-events:none';
    const st = (src, x, y, w, r) => `<img src="${src}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;transform:rotate(${r}deg);filter:drop-shadow(4px 6px 6px rgba(70,0,10,.45))">`;
    const cl = (src, x, y, w, r, h) => `<div style="position:absolute;left:${x}px;top:0;width:${w + 20}px;height:${h}px;overflow:hidden">${st(src, 10, y, w, r)}</div>`;
    sc.innerHTML = st(A.s0, -34, -14, 58, 2) + cl(A.s1, 14, -60, 46, -1, 138) + cl(A.s2, 322, -50, 46, 1, 138) + st(A.s3, 364, -8, 58, -2);
    fz.prepend(sc);
    const t = document.createElement('div');
    t.style.cssText = 'position:relative;z-index:2;text-align:center;padding:30px 0 0';
    t.innerHTML = `<div style="font:800 64px/0.95 'Baloo 2';color:#FFD23F;-webkit-text-stroke:3px #7A0A16;paint-order:stroke fill;text-shadow:0 5px 0 #7A0A16">Navratri</div><div style="display:inline-block;margin-top:10px;background:#FFD23F;color:#111;font:800 14px 'Plus Jakarta Sans';padding:7px 16px;border-radius:999px">Navratri sale · up to 69% off</div><div style="height:150px;margin-top:-26px;background:url(${A.diyas}) center bottom/390px auto no-repeat"></div>`;
    fz.appendChild(t);
    // arch tiles under the scene, three different products with real prices
    const pick = ['chowki', 'hangbulb', 'stove'].filter((k) => P[k]);
    const im = (k) => (typeof __R === 'function' ? __R('img/' + k + '.jpg') : (P[k].img || P[k].i || ''));
    const rs = (n) => '₹' + Number(n).toLocaleString('en-IN');
    const lab = { chowki: 'Puja', hangbulb: 'Decor', stove: 'Kitchen' };
    const ar = document.createElement('div');
    ar.style.cssText = 'display:flex;gap:10px;padding:0 14px;margin:-64px 0 6px;position:relative;z-index:5';
    ar.innerHTML = pick.map((k) => `<div style="flex:1;background:#fff;border:3px solid #FF8A00;border-radius:999px 999px 18px 18px;padding:6px 6px 9px;text-align:center;box-shadow:0 10px 22px rgba(122,10,22,.2)"><img src="${im(k)}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:999px 999px 12px 12px;display:block"><b style="display:block;margin-top:5px;font:800 16px 'Baloo 2';color:#8A0A17">${lab[k]}</b><span style="font:700 12px 'Plus Jakarta Sans';color:#1c1b1f">From ${rs(P[k].p)}</span></div>`).join('');
    fz.after(ar);
    return kids + ' || picked ' + pick.join(',') + ' R:' + (typeof __R) + ' src0:' + String(im(pick[0])).slice(0, 40);
  }, A);
  console.log('scene fz:', info);
  await pg.waitForTimeout(5000);
  await shotHome('scene_navratri');
  await b.close();
  process.exit(0);
}
if (process.env.MODE === 'mock') {
  // A still design picture (design/mock/*.html) beside today's everyday home screen, both at 390x844.
  const pg = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const k of keys) {
    await pg.goto('file://' + process.env.GITHUB_WORKSPACE + '/design/mock/' + k + '.html', { waitUntil: 'load' });
    await pg.waitForTimeout(1500);
    console.log(`==SHOT mock_${k}.jpg ${(await pg.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')}`);
  }
  await pg.goto('http://localhost:8080/app.html', { waitUntil: 'load' });
  await pg.waitForTimeout(6000);
  await pg.evaluate(() => { S.theme = 'default'; S.scr = 'home'; S.htab = null; render(true); });
  await pg.waitForTimeout(2500);
  console.log(`==SHOT mock_everyday.jpg ${(await pg.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')}`);
  await b.close();
  process.exit(0);
}
if (process.env.MODE === 'banners') {
  // Checks that no banner text touches a product photo, at a narrow and a wide phone.
  for (const width of [360, 430]) {
    const pg = await b.newPage({ viewport: { width, height: 852 }, deviceScaleFactor: 2 });
    await pg.goto('http://localhost:8080/app.html', { waitUntil: 'load' });
    await pg.waitForTimeout(5000);
    for (const k of keys) {
      await pg.evaluate((k) => { S.theme = k; S.scr = 'home'; S.htab = null; render(true); }, k);
      await pg.waitForTimeout(1500);
      const res = await pg.evaluate(() => {
        const out = [];
        const box = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
        const hit = (a, c, m) => a.l < c.r + m && a.r > c.l - m && a.t < c.b + m && a.b > c.t - m;
        document.querySelectorAll('#bns .bn').forEach((bn, i) => {
          const B = bn.getBoundingClientRect();
          const rel = (r) => ({ l: r.l - B.left, t: r.t - B.top, r: r.r - B.left, b: r.b - B.top });
          const texts = [];
          bn.querySelectorAll('h3,p,.cta').forEach((el) => {
            const rg = document.createRange(); rg.selectNodeContents(el);
            [...rg.getClientRects()].forEach((r) => r.width > 1 && texts.push({ w: el.tagName, ...rel(box(r)) }));
          });
          const phs = [...bn.querySelectorAll('img.ph')].map((im) => rel(box(im.getBoundingClientRect())));
          for (const t of texts) {
            for (const ph of phs) if (hit(t, ph, 3)) out.push(`banner ${i + 1}: ${t.w} touches a photo`);
            if (t.b > B.height - 8 || t.r > B.width - 8) out.push(`banner ${i + 1}: ${t.w} runs past the edge`);
          }
          const cta = texts.filter((t) => t.w === 'BUTTON');
          const body = texts.filter((t) => t.w !== 'BUTTON');
          if (cta.length && body.some((t) => t.b > cta[0].t - 4)) out.push(`banner ${i + 1}: text runs into the button`);
        });
        return out;
      });
      console.log(`check ${width} ${k}: ${res.length ? [...new Set(res)].join('; ') : 'clear'}`);
      if (width === 360) {
        const n = await pg.locator('#bns .bn').count();
        for (let i = 0; i < n; i++) {
          const buf = await pg.locator('#bns .bn').nth(i).screenshot({ type: 'jpeg', quality: 80 });
          console.log(`==SHOT bn_${k}_${i + 1}.jpg ${buf.toString('base64')}`);
        }
      }
    }
    await pg.close();
  }
  await b.close();
  process.exit(0);
}
const page = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
await page.goto('http://localhost:8080/app.html', { waitUntil: 'load' });
await page.waitForTimeout(6000);
for (const k of keys) {
  const ok = await page.evaluate((k) => { try { if (!TH[k]) return 'no theme ' + k; S.theme = k; S.scr = 'home'; S.htab = null; render(true); return 'ok'; } catch (e) { return String(e); } }, k);
  console.log('theme', k, ok);
  await page.waitForTimeout(2500);
  for (const [n, y] of [['top', 0], ['mid', 760], ['low', 1500]]) {
    await page.evaluate((y) => { const el = document.querySelector('.screen .body') || document.scrollingElement; el.scrollTop = y; }, y);
    await page.waitForTimeout(1200);
    const buf = await page.screenshot({ type: 'jpeg', quality: 72 });
    console.log(`==SHOT ${k}_${n}.jpg ${buf.toString('base64')}`);
  }
}
await b.close();
