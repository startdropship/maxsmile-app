// Makes public/phone/ (the live phone in the dashboard) from the app's own shop page,
// src/web/appHtml.ts, so the phone always shows what the app shows. Run it after the app page changes:
//   node dashboard/phone-src/build.mjs [outDir] [--standin]
// --standin is for tests: pictures come from design/img and nothing is read from the store.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const si = args.indexOf('--standin');
const standin = si >= 0 && !!args.splice(si, 1);
const out = args[0] || path.join(here, '../public/phone');
const src = fs.readFileSync(path.join(here, '../../src/web/appHtml.ts'), 'utf8');
const part = (name) => {
  const lines = src.split('\n');
  const i = lines.findIndex((l) => l.startsWith(`const ${name} = "`));
  if (i < 0) throw new Error(`appHtml.ts has no ${name}`);
  let j = i;
  while (!lines[j].endsWith('";')) j++;
  // Plain strings joined by +, in our own source; JavaScript reads them back as the app does.
  return new Function(`return ${lines.slice(i, j + 1).join('\n').slice(`const ${name} = `.length)}`)();
};
const swap = (s, a, b) => {
  if (!s.includes(a)) throw new Error('The app page changed; this is no longer in it: ' + a.slice(0, 60));
  return s.split(a).join(b);
};
let after = part('AFTER');
// A banner picture not uploaded yet is a data: address; the app itself takes only Shopify's.
after = swap(after, String.raw`IM=/^https:\/\/cdn\.shopify\.com\/`, String.raw`IM=/^(?:https:\/\/cdn\.shopify\.com\/|data:image\/)`);
after = swap(after, 'b.img.length<600&&', '');
after = swap(after, "b.img+(b.img.indexOf('?')<0?'?':'&')+'width=900\"", "b.img+(/^data:/.test(b.img)?'\"':(b.img.indexOf('?')<0?'?':'&')+'width=900\"')+'");
// The app's fix for "another collection in Bestsellers or Best deals" (Dec 26); drop this line once appHtml.ts has it.
if (!after.includes('TABX.default.secs=')) after = swap(after, 'SC.tabs.default.rows=rows', 'SC.tabs.default.rows=rows;if(TABX.default)TABX.default.secs=rows');
// While editing, the banners stay still instead of moving on every 4 seconds.
after = swap(after, "if(!bns||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const i=", "if(!bns||window.__msHold||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const i=");
// Keep each banner's id, so a tap on it finds the right one in the dashboard.
after = swap(after, 'o.bn.push({t:t', "o.bn.push({id:typeof b.id==='string'?b.id:'',t:t");
// harness.js needs the page's own names (screens, themes, render), so it goes inside the page's last block.
const tail = "\n}\ndocument.addEventListener('change',e=>{if(e.target.id==='mdStart')";
after = swap(after, tail, '\n' + fs.readFileSync(path.join(here, 'harness.js'), 'utf8') + tail);
let html = part('BEFORE') + (standin ? JSON.stringify(Object.fromEntries(Object.keys(JSON.parse(part('IMAGES'))).map((k) => [k, k]))) : part('IMAGES')) + after;
html = html.replace(/"publicToken": "[a-f0-9]+"/g, '"publicToken": ""').replace(/"gst": \{[\s\S]*?\}, "app"/, '"app"');

// Scripts go into files of their own, so the page can run under a strict security header.
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const ver = (t) => crypto.createHash('sha1').update(t).digest('hex').slice(0, 8); // hosts keep old scripts for days
const mine = (f) => `${f}?v=${ver(fs.readFileSync(path.join(here, f)))}`;
let n = 0;
html = html.replace(/<script>([\s\S]*?)<\/script>/g, (_, js) => {
  const f = `app-${++n}.js`;
  fs.writeFileSync(path.join(out, f), js);
  return `<script src="${f}?v=${ver(js)}"></script>`;
});
const bar = '<div id="sb"><span>9:41</span><i></i><svg viewBox="0 0 62 12" fill="currentColor"><rect y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" width="3" height="12" rx="1"/><rect x="26" y=".5" width="22" height="11" rx="3" fill="none" stroke="currentColor"/><rect x="28" y="2.5" width="16" height="7" rx="1.5"/><rect x="49.5" y="4" width="2" height="4" rx="1"/></svg></div>';
html = html.replace('<head>', () => `<head><script src="${standin ? 'standin.js' : '../phone-config.js'}"></script><script src="${mine('shim.js')}"></script>`)
  .replace('</body>', () => `<link rel="stylesheet" href="${mine('harness.css')}">${bar}</body>`);
if (standin) fs.copyFileSync(path.join(here, '../test/standin/store.js'), path.join(out, 'standin.js'));
if (standin) fs.cpSync(path.join(here, '../../design/img'), path.join(out, 'img'), { recursive: true });
for (const f of ['shim.js', 'harness.css']) fs.copyFileSync(path.join(here, f), path.join(out, f));
fs.writeFileSync(path.join(out, 'index.html'), html);
const all = fs.readdirSync(out).filter((f) => f !== 'img').map((f) => fs.readFileSync(path.join(out, f), 'utf8')).join('');
if (/07GPX|Jitendra/.test(all)) throw new Error('Seller details must not be in the phone page.');
console.log(`phone: ${n} scripts, ${(all.length / 1e6).toFixed(1)} MB in ${out}`);
