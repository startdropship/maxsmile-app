// Pictures of the shop page in each theme at phone size, for a review page. Run by
// .github/workflows/theme-shots.yml. Prints each picture as base64 between ==SHOT markers.
import fs from 'node:fs';
import { chromium } from 'playwright';

const keys = (process.env.THEMES || '').split(',').filter(Boolean);
const ts = fs.readFileSync('src/web/appHtml.ts', 'utf8');
new Function(ts.replace(/const APP_HTML: string =/, 'const APP_HTML =').replace(/export default APP_HTML;/, 'globalThis.__H = APP_HTML;'))();
fs.writeFileSync('app.html', globalThis.__H);

const b = await chromium.launch();
if (process.env.MODE === 'warm') {
  // Warm relief set banner mock-up (BANNER-SPEC.md). Real product cut-outs on a free photo scene. Picture only.
  const du = (f, t) => `data:${t};base64,` + fs.readFileSync('/tmp/art/' + f).toString('base64');
  const A = { belt: du('belt.png', 'image/png'), ebag: du('ebag.png', 'image/png'), duck: du('duck.png', 'image/png') };
  const sh = (r, bt, w) => `<div style="position:absolute;right:${r}px;bottom:${bt}px;width:${w}px;height:${Math.round(w * 0.22)}px;border-radius:50%;background:radial-gradient(closest-side,rgba(60,35,20,.38),rgba(60,35,20,0))"></div>`;
  const banner = (bg, pos) => `<div class="wb" style="position:relative;width:336px;height:196px;border-radius:16px;overflow:hidden;background:#EFE3D4;font-family:'Plus Jakarta Sans',sans-serif">
    <img src="${bg}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${pos};transform:scale(2.7);transform-origin:100% 100%;filter:brightness(1.05) saturate(1.02)">
    <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(248,239,228,.97) 0%,rgba(248,239,228,.92) 40%,rgba(248,239,228,0) 64%)"></div>
    ${sh(36, 86, 132)}<img src="${A.belt}" style="position:absolute;right:22px;top:20px;width:138px;filter:drop-shadow(0 4px 4px rgba(60,35,20,.25));transform:rotate(-5deg)">
    ${sh(84, 6, 96)}<img src="${A.ebag}" style="position:absolute;right:86px;bottom:12px;width:88px;filter:drop-shadow(0 4px 4px rgba(60,35,20,.28));transform:rotate(5deg)">
    ${sh(14, 6, 70)}<img src="${A.duck}" style="position:absolute;right:16px;bottom:14px;width:64px;filter:drop-shadow(0 4px 4px rgba(60,35,20,.28));transform:rotate(-6deg)">
    <div style="position:absolute;left:16px;top:18px;bottom:16px;width:140px;display:flex;flex-direction:column;color:#3B2416">
      <div style="font:800 21px/1.06 'Plus Jakarta Sans';letter-spacing:-.025em">Warm relief<br>for achy days</div>
      <div style="font:500 11px/1.4 'Plus Jakarta Sans';color:#6B4A36;margin-top:7px">Heat belts and bags for cramps, back and cold nights.</div>
      <span style="margin-top:auto;align-self:flex-start;background:#3B2416;color:#FFF6EC;font:700 11.5px 'Plus Jakarta Sans';border-radius:999px;padding:7px 16px">Explore</span></div></div>`;
  const pg = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  const head = `<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700;800&display=block" rel="stylesheet">`;
  for (const [k, bg, pos] of [['A', 'bgA.jpg', '50% 100%'], ['B', 'bgB.jpg', '45% 100%']]) {
    await pg.setContent(`<html><head>${head}</head><body style="margin:0;background:#fff;padding:12px">${banner(du(bg, 'image/jpeg'), pos)}</body></html>`, { waitUntil: 'networkidle' });
    await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(500);
    console.log(`==SHOT warm_${k}.png ${(await pg.locator('.wb').screenshot()).toString('base64')}`);
  }
  // inside the real home screen
  await pg.goto('http://localhost:8080/app.html', { waitUntil: 'load' });
  await pg.waitForTimeout(8000);
  await pg.evaluate(() => { S.theme = 'default'; S.scr = 'home'; S.htab = null; render(true); });
  await pg.waitForTimeout(4000);
  for (const [k, bg, pos] of [['A', 'bgA.jpg', '50% 100%'], ['B', 'bgB.jpg', '45% 100%']]) {
    const html = `<div id="wstrip" style="position:relative;height:226px;overflow:hidden;background:#fff"><div style="position:absolute;left:16px;top:10px">${banner(du(bg, 'image/jpeg'), pos)}</div>
      <div style="position:absolute;left:362px;top:10px;width:336px;height:196px;border-radius:16px;background:#E8F1F6"></div>
      <div style="position:absolute;left:0;right:0;top:214px;display:flex;justify-content:center;gap:5px"><i style="width:16px;height:5px;border-radius:5px;background:#3B2416"></i>${'<i style="width:5px;height:5px;border-radius:5px;background:#D9D4CC"></i>'.repeat(5)}</div></div>`;
    await pg.evaluate(({ html, head }) => {
      if (!document.getElementById('wfont')) { const l = document.createElement('div'); l.id = 'wfont'; l.innerHTML = head; document.head.appendChild(l.firstChild); }
      const old = document.getElementById('wstrip'); if (old) old.remove();
      const pin = [...document.querySelectorAll('.screen .body *')].find((e) => e.children.length < 4 && /Add your PIN/.test(e.textContent));
      let anchor = pin; while (anchor && anchor.parentElement && !anchor.parentElement.classList.contains('body')) anchor = anchor.parentElement;
      const d = document.createElement('div'); d.innerHTML = html;
      (anchor || document.querySelector('.screen .body').firstElementChild).before(d.firstChild);
      document.querySelector('.screen .body').scrollTop = 0;
    }, { html, head });
    await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(1500);
    console.log(`==SHOT home_${k}.jpg ${(await pg.screenshot({ type: 'jpeg', quality: 90 })).toString('base64')}`);
  }
  await b.close(); process.exit(0);
}
if (process.env.MODE === 'sheet') {
  // Contact sheet of product photos, to pick cut-out sources. Picture only.
  const C = 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/';
  const L = ['electric-rechargeable-hot-water-bag-health-beauty-167','electric-rechargeable-hot-water-bag-health-beauty-722','electric-rechargeable-hot-water-bag-health-beauty-206','rechargeable-menstrual-heating-belt-electronics-875','rechargeable-menstrual-heating-belt-electronics-710','rechargeable-menstrual-heating-belt-electronics-650','rechargeable-menstrual-heating-belt-electronics-465','rechargeable-menstrual-heating-belt-electronics-305','blue-stitch-hot-water-bag-with-cover-health-personal-care-123','blue-stitch-hot-water-bag-with-cover-health-personal-care-705','yellow-duck-hot-water-bag-with-cover-health-personal-care-192','yellow-duck-hot-water-bag-with-cover-health-personal-care-709','finger-moisturizing-gloves-health-care-364','finger-moisturizing-gloves-health-care-789','pain-relief-hot-bag-health-personal-care-374','pain-relief-hot-bag-health-personal-care-354'];
  const pg = await b.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1 });
  await pg.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(4,250px);font:12px sans-serif">${L.map((u, i) => `<div style="position:relative"><img src="${C}${u}.webp" style="width:250px;height:250px;object-fit:contain;background:#ddd;display:block"><b style="position:absolute;left:4px;top:4px;background:#000;color:#fff;padding:1px 5px">${i}</b></div>`).join('')}</body>`, { waitUntil: 'networkidle' });
  console.log(`==SHOT sheet.jpg ${(await pg.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')}`);
  await b.close(); process.exit(0);
}
if (process.env.MODE === 'banner') {
  // One banner sample for review (BANNER-SPEC.md). Picture only, not app code.
  const pg = await b.newPage({ viewport: { width: 390, height: 260 }, deviceScaleFactor: 3 });
  const IMG = 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/electric-rechargeable-hot-water-bag-health-beauty-613.webp?v=1776201225';
  const NEXT = 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/electric-rechargeable-hot-water-bag-health-beauty-445.webp?v=1776201225';
  await pg.setContent(`<!DOCTYPE html><html><head><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=block" rel="stylesheet"><style>
  *{box-sizing:border-box;margin:0}body{background:#fff;font-family:'Plus Jakarta Sans',sans-serif;width:390px}
  .strip{position:relative;height:232px;overflow:hidden;padding-top:12px}
  .bn{position:absolute;left:16px;top:12px;width:336px;height:196px;border-radius:16px;overflow:hidden;background:var(--plate,#3a2417)}
  .ph{position:absolute;right:-6px;top:0;width:208px;height:196px;object-fit:cover;object-position:46% 60%}
  .fade{position:absolute;left:128px;top:0;width:44px;height:196px;background:linear-gradient(90deg,var(--plate,#3a2417) 8%,rgba(0,0,0,0))}
  .tx{position:absolute;left:16px;top:18px;bottom:16px;width:128px;display:flex;flex-direction:column;color:#FFF3E3}
  .tag{font:700 9.5px 'Plus Jakarta Sans';letter-spacing:.12em;color:#F6B26B}
  h1{font:800 21px/1.06 'Plus Jakarta Sans';letter-spacing:-.025em}
  .sub{font:500 11px/1.38 'Plus Jakarta Sans';opacity:.85;margin-top:7px}
  .pr{margin-top:auto;display:flex;flex-direction:column;align-items:flex-start;gap:9px}
  .cta{background:#FFF3E3;color:#3a2417;font:700 11.5px 'Plus Jakarta Sans';border-radius:999px;padding:7px 15px;white-space:nowrap}
  .p{font:800 14px 'Plus Jakarta Sans';color:#F6B26B}.p s{font:500 10.5px 'Plus Jakarta Sans';opacity:.7;margin-left:4px}
  .nx{position:absolute;left:362px;top:12px;width:336px;height:196px;border-radius:16px;overflow:hidden;background:#F4EFE6}
  .nx img{position:absolute;right:0;top:0;width:196px;height:196px;object-fit:cover}
  .dots{position:absolute;left:0;right:0;top:216px;display:flex;justify-content:center;gap:5px}
  .dots i{width:5px;height:5px;border-radius:5px;background:#D9D4CC}.dots i.on{width:16px;background:#3a2417}
  </style></head><body><div class="strip" id="strip">
  <div class="bn" id="bn"><img class="ph" id="ph" src="${IMG}" crossorigin="anonymous"><div class="fade"></div>
   <div class="tx"><h1>Warm relief<br>from pain</h1><div class="sub">For cramps, back and neck. Charge, no boiling.</div>
   <div class="pr"><span class="p">₹1,177<s>₹1,647</s></span><span class="cta">Shop now</span></div></div></div>
  <div class="nx"><img src="${NEXT}"></div>
  <div class="dots"><i class="on"></i><i></i><i></i><i></i><i></i><i></i></div></div></body></html>`, { waitUntil: 'networkidle' });
  await pg.evaluate(() => document.fonts.ready);
  const plate = await pg.evaluate(async () => {
    const im = document.getElementById('ph'); await im.decode().catch(() => {});
    try { const c = document.createElement('canvas'); c.width = 40; c.height = 200; const x = c.getContext('2d');
      x.drawImage(im, 0, 0, 40, im.naturalHeight, 0, 0, 40, 200); const d = x.getImageData(0, 0, 40, 200).data;
      let r = 0, g = 0, bl = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; n++; }
      r = Math.round(r / n * 0.45); g = Math.round(g / n * 0.4); bl = Math.round(bl / n * 0.36);
      const v = `rgb(${r},${g},${bl})`; document.getElementById('bn').style.setProperty('--plate', v); return v; } catch (e) { return 'fallback ' + e.message; }
  });
  console.log('plate:', plate);
  await pg.waitForTimeout(800);
  for (const [k, u] of [['a', '428'], ['b', '160'], ['c', '338']]) {
    await pg.evaluate(async (u) => { const im = document.getElementById('ph'); im.src = 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/electric-rechargeable-hot-water-bag-health-beauty-' + u + '.webp?v=1776201225'; await im.decode().catch(() => {});
      const c = document.createElement('canvas'); c.width = 40; c.height = 200; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 40, im.naturalHeight, 0, 0, 40, 200); const d = x.getImageData(0, 0, 40, 200).data;
      let r = 0, g = 0, bl = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; n++; }
      document.getElementById('bn').style.setProperty('--plate', `rgb(${Math.round(r / n * 0.45)},${Math.round(g / n * 0.4)},${Math.round(bl / n * 0.38)})`); }, u);
    await pg.waitForTimeout(600);
    console.log(`==SHOT banner_${k}.png ${(await pg.locator('#strip').screenshot()).toString('base64')}`);
  }
  await b.close();
  process.exit(0);
}
if (process.env.MODE === 'offers') {
  // Design sample drawn over the real app page (its header, fonts and bottom bar stay). Picture only, not app code.
  const pg = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await pg.goto('http://localhost:8080/app.html', { waitUntil: 'load' });
  await pg.waitForTimeout(8000);
  const OF = JSON.parse(fs.readFileSync(process.env.GITHUB_WORKSPACE + '/tools/shots/offers.json', 'utf8'));
  await pg.evaluate(() => { S.theme = 'default'; S.scr = 'home'; S.htab = null; render(true); });
  await pg.waitForTimeout(4000);
  const F = "'Plus Jakarta Sans',sans-serif";
  const css = `#ofx{position:fixed;left:0;right:0;z-index:40;overflow:hidden;background:#F6F2EC;font-family:${F}}#ofx *{box-sizing:border-box}
  .t{position:relative;overflow:hidden;border-radius:20px;padding:12px;color:#fff}.t b{display:block;font-weight:800;letter-spacing:-.03em;line-height:.95}
  .t s{font-weight:700;font-size:12px;opacity:.95;text-decoration:none;display:block;margin-top:4px}.t img{position:absolute;object-fit:cover;border-radius:14px;border:3px solid #fff;box-shadow:0 6px 14px rgba(0,0,0,.22)}
  .cd{display:inline-flex;gap:4px;margin-top:8px}.cd i{font-style:normal;background:rgba(0,0,0,.28);border-radius:7px;padding:3px 6px;font:800 12px ${F}}`;
  const wait = async () => { await pg.waitForFunction(() => [...document.querySelectorAll('#ofx img')].every((i) => i.complete), null, { timeout: 25000 }).catch(() => {}); await pg.waitForTimeout(1500); };
  // 1) Home: Offer zone under the search bar and category chips
  await pg.evaluate(({ OF, css }) => {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const H = OF.hk.map((x) => x[2]), M = OF.more;
    const pic = (u, s, r, t, rot) => `<img src="${u}" style="width:${s}px;height:${s}px;right:${r}px;bottom:${t}px;transform:rotate(${rot}deg)">`;
    const d = document.createElement('div'); d.id = 'ofx'; d.style.top = '207px'; d.style.bottom = '64px';
    d.innerHTML = `<div style="margin:12px 12px 0;border-radius:26px;padding:14px 12px 12px;background:#fff;box-shadow:0 2px 14px rgba(0,0,0,.06)">
      <div style="display:flex;align-items:center;justify-content:space-between;margin:0 4px 10px"><div style="font:800 23px/1 ${"'Plus Jakarta Sans'"};color:#1c1b1f;letter-spacing:-.02em">Offer zone</div><div style="font:700 12.5px ${"'Plus Jakarta Sans'"};color:#E11D48">Only in the app</div></div>
      <div class="t" id="hero39" style="height:196px;margin-bottom:10px;padding:0;background:#EDE3D6">
        <img src="${OF.deal39[3]}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 62%;border:0;border-radius:0;box-shadow:none;transform:scale(1.25);filter:saturate(1.15) brightness(1.04)">
        <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(225,29,72,.96) 0%,rgba(225,29,72,.86) 38%,rgba(225,29,72,0) 64%)"></div>
        <canvas id="cut39" style="position:absolute;right:6px;bottom:4px;width:196px;height:182px;filter:drop-shadow(0 14px 14px rgba(0,0,0,.35))"></canvas>
        <div style="position:relative;padding:12px">
          <span style="background:#FFE14D;color:#111;font:800 11px 'Plus Jakarta Sans';padding:3px 8px;border-radius:999px">SUNDAY DEAL · APP ONLY</span>
          <b style="font-size:46px;margin-top:8px">₹39</b>
          <s style="font-size:13.5px;max-width:160px">Silicone spatula<br><span style="opacity:.85;text-decoration:line-through">Store price ₹99</span></s>
          <div class="cd"><i>08</i><i>42</i><i>17</i></div></div></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="t" style="background:#7C3AED;height:132px"><b style="font-size:22px">Buy 2<br>Get 2 free</b><s>Home & Kitchen</s>${pic(H[0], 58, 44, 8, -7)}${pic(H[3], 54, 6, 22, 8)}</div>
        <div class="t" style="background:#FFC107;color:#111;height:132px"><b style="font-size:24px">Any 3<br>₹499</b>${pic(H[4], 58, 46, 8, -7)}${pic(H[6], 54, 6, 22, 8)}</div>
        <div class="t" style="background:#00A36C;height:132px"><b style="font-size:20px">Buy 1<br>Get any<br>item free</b>${pic(M[0], 56, 8, 8, 7)}</div>
        <div class="t" style="background:#FF6A00;height:132px"><b style="font-size:24px">Buy 1<br>Get 1</b><s>Same item free</s>${pic(M[1], 56, 8, 8, -6)}</div>
      </div>
      <div class="t" style="background:#E50914;height:84px;margin-top:10px"><b style="font-size:22px">Big bundles</b><s>Any 5 for ₹749 · Any 7 for ₹999</s>${pic(M[2], 58, 76, 12, -6)}${pic(M[3], 58, 10, 14, 6)}</div>
    </div>`;
    document.body.appendChild(d);
  }, { OF, css });
  const cut = await pg.evaluate(async (u) => {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u;
    await new Promise((r, j) => { im.onload = r; im.onerror = j; }).catch(() => null);
    if (!im.naturalWidth) return 'no image';
    const c = document.getElementById('cut39'); const W = 600, H = Math.round(600 * im.naturalHeight / im.naturalWidth);
    const o = document.createElement('canvas'); o.width = W; o.height = H; const x = o.getContext('2d'); x.drawImage(im, 0, 0, W, H);
    let d; try { d = x.getImageData(0, 0, W, H); } catch (e) { return 'cors ' + e.message; }
    const a = d.data, seen = new Uint8Array(W * H), q = [];
    const bg = (i) => a[i * 4] > 232 && a[i * 4 + 1] > 232 && a[i * 4 + 2] > 232;
    for (let i = 0; i < W; i++) { q.push(i, (H - 1) * W + i); } for (let j = 0; j < H; j++) { q.push(j * W, j * W + W - 1); }
    let n = 0; while (q.length) { const p = q.pop(); if (seen[p] || !bg(p)) continue; seen[p] = 1; a[p * 4 + 3] = 0; n++;
      const px = p % W, py = (p / W) | 0; if (px > 0) q.push(p - 1); if (px < W - 1) q.push(p + 1); if (py > 0) q.push(p - W); if (py < H - 1) q.push(p + W); }
    for (let p = 0; p < W * H; p++) { if (seen[p]) continue; const px = p % W, py = (p / W) | 0; let e = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const qx = px + dx, qy = py + dy; if (qx >= 0 && qy >= 0 && qx < W && qy < H && seen[qy * W + qx]) e++; } if (e) a[p * 4 + 3] = 150; }
    x.putImageData(d, 0, 0);
    c.width = 392; c.height = 364; const k = c.getContext('2d'); const sc = Math.min(392 / W, 364 / H) * 1.12; k.drawImage(o, (392 - W * sc) / 2 + 20, 364 - H * sc + 10, W * sc, H * sc);
    return 'cut ' + Math.round(100 * n / (W * H)) + '% bg';
  }, OF.deal39[2]);
  console.log('cutout:', cut);
  await wait();
  console.log(`==SHOT offers_home.jpg ${(await pg.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')}`);
  // 2) The B2G2 screen, 2 of 4 picked
  await pg.evaluate(({ OF }) => {
    document.getElementById('ofx').remove();
    const rs = (n) => '₹' + Number(n).toLocaleString('en-IN');
    const L = OF.hk, J = "'Plus Jakarta Sans'";
    const d = document.createElement('div'); d.id = 'ofx'; d.style.top = '0'; d.style.bottom = '64px';
    d.innerHTML = `<div style="background:#7C3AED;color:#fff;padding:52px 16px 16px;border-radius:0 0 28px 28px;position:relative">
        <div style="display:flex;align-items:center;justify-content:space-between;font:700 15px ${J}"><span><span style="font-size:24px;vertical-align:-3px">‹</span>&nbsp; Offer zone</span><span style="background:#25D366;padding:6px 10px;border-radius:999px;font:800 12px ${J}">Share on WhatsApp</span></div>
        <div style="font:800 38px/0.95 ${J};letter-spacing:-.03em;margin-top:14px">Buy 2<br>Get 2 free</div>
        <div style="font:600 13px ${J};margin-top:8px;max-width:220px">Pick any 4 kitchen items. Pay for the 2 costliest.</div>
        <div class="cd" style="margin-top:10px"><span style="font:700 12px ${J};margin-right:4px;align-self:center">Ends in</span><i>08</i><i>42</i><i>17</i></div>
        <img src="${L[0][2]}" style="position:absolute;right:16px;top:96px;width:104px;height:104px;object-fit:cover;border-radius:20px;border:3px solid #fff;transform:rotate(7deg);box-shadow:0 8px 18px rgba(0,0,0,.25)">
        <div style="margin-top:14px;background:rgba(255,255,255,.18);border-radius:999px;height:10px;overflow:hidden"><div style="width:50%;height:100%;background:#FFE14D;border-radius:999px"></div></div>
        <div style="font:800 13px ${J};margin-top:6px">2 of 4 picked · next 2 are free</div></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px">${L.slice(0, 6).map((x, i) => `<div style="background:#fff;border-radius:16px;padding:7px;box-shadow:0 2px 10px rgba(0,0,0,.06)">
        <img src="${x[2]}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block">
        <div style="font:600 12.5px/1.3 ${J};color:#1c1b1f;margin-top:6px;height:17px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${x[0]}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:5px"><div style="font:800 15px ${J};color:#1c1b1f">${rs(x[1])}</div>
        <span style="border:1.5px solid #7C3AED;background:${i < 2 ? '#7C3AED' : '#fff'};color:${i < 2 ? '#fff' : '#7C3AED'};font:800 12.5px ${J};border-radius:10px;padding:6px 12px">${i < 2 ? 'Added ✓' : 'ADD'}</span></div></div>`).join('')}</div>
      <div style="position:absolute;left:10px;right:10px;bottom:10px;background:#111;color:#fff;border-radius:18px;padding:12px 14px;font-family:${J};box-shadow:0 10px 24px rgba(0,0,0,.25)">
        <div style="display:flex;justify-content:space-between;font:600 12.5px ${J};color:#cfcfcf"><span>2 items · ${rs(L[0][1] + L[1][1])}</span><span>+ 2 FREE ₹0</span></div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px"><div style="font:800 15px ${J}">Pick 2 more, free</div><span style="background:#FFE14D;color:#111;font:800 13px ${J};padding:9px 14px;border-radius:12px">Pick 2 more</span></div></div>`;
    document.body.appendChild(d);
  }, { OF });
  await wait();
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
