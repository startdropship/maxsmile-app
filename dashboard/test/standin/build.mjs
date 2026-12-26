// A stand-in copy of the dashboard to look at every screen: the real screens and the real phone, with
// a pretend store in the page. No server, no Shopify, nothing to save. node test/standin/build.mjs <outDir> [--real]
// --real lets the phone read the store's public products (read only); saving stays pretend.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.resolve(process.argv[2]);
const real = process.argv.includes('--real');
fs.mkdirSync(out, { recursive: true });
for (const f of ['app.css', 'kit.js', 'editor.js', 'calendar.js', 'graphs.js', 'overview.js', 'handover.js', 'app.js', 'f', 'i']) fs.cpSync(path.join(here, '../../public', f), path.join(out, f), { recursive: true });
execFileSync(process.execPath, [path.join(here, '../../phone-src/build.mjs'), path.join(out, 'phone'), ...(real ? [] : ['--standin'])]);
if (real) {
  fs.cpSync(path.join(here, '../../../design/img'), path.join(out, 'phone/img'), { recursive: true });
  const { cfg } = await import('../../lib/config.js');
  fs.writeFileSync(path.join(out, 'phone-config.js'), 'window.__MSD=' + JSON.stringify({ shop: cfg.shop, token: cfg.storefrontToken, version: cfg.apiVersion }));
}
// The page inside the phone is long; hiding it from the accessibility tree keeps test snapshots short.
const ph = path.join(out, 'phone/index.html');
fs.writeFileSync(ph, fs.readFileSync(ph, 'utf8').replace('<body', '<body aria-hidden="true"'));

fs.copyFileSync(path.join(here, 'mock.js'), path.join(out, 'mock.js'));
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(here, '../../public/index.html'), 'utf8').replace(/<script src="kit/, '<script src="mock.js"></script>\n<script src="kit'));
// m.html?a=<steps>&b=<steps>&c=<steps> shows the page at phone width, three times.
fs.writeFileSync(path.join(out, 'm.html'), `<!doctype html><meta name="robots" content="noindex"><title>Phone sizes</title><body style="margin:0;display:flex;gap:18px;background:#777;padding:10px"><script src="m.js"></script></body>`);
fs.writeFileSync(path.join(out, 'm.js'), `const q=new URLSearchParams(location.search);for(const k of 'abc'){if(!q.has(k))continue;const f=document.createElement('iframe');f.src='index.html?'+(q.has('app')?'app&':'')+'do='+encodeURIComponent(q.get(k));f.style.cssText='width:390px;height:844px;border:0;flex:none';document.body.append(f)}`);
// g.html?a=<steps>&b=..&c=..&d=.. shows four computer screens at once, half size.
fs.writeFileSync(path.join(out, 'g.html'), `<!doctype html><meta name="robots" content="noindex"><title>Computer sizes</title><body style="margin:0;background:#777"><script src="g.js"></script></body>`);
fs.writeFileSync(path.join(out, 'g.js'), `const q=new URLSearchParams(location.search);let n=0;for(const k of 'abcd'){if(!q.has(k))continue;const f=document.createElement('iframe'),v=q.get(k);f.src='index.html'+(v[0]==='#'?v:'?do='+encodeURIComponent(v));f.style.cssText='position:absolute;width:1280px;height:800px;border:0;transform-origin:0 0;transform:scale(.555);left:'+(n%2)*720+'px;top:'+(n>>1)*450+'px';n++;document.body.append(f)}`);
console.log(out);
