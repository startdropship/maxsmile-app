// Pictures of the shop page in each theme at phone size, for a review page. Run by
// .github/workflows/theme-shots.yml. Prints each picture as base64 between ==SHOT markers.
import fs from 'node:fs';
import { chromium } from 'playwright';

const keys = (process.env.THEMES || '').split(',').filter(Boolean);
const ts = fs.readFileSync('src/web/appHtml.ts', 'utf8');
new Function(ts.replace(/const APP_HTML: string =/, 'const APP_HTML =').replace(/export default APP_HTML;/, 'globalThis.__H = APP_HTML;'))();
fs.writeFileSync('app.html', globalThis.__H);

const b = await chromium.launch();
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
