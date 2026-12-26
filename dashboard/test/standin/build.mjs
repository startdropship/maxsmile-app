// A stand-in copy of the dashboard to look at every screen: the real screens and the real phone, with
// a pretend store in the page. No server, no Shopify, nothing to save. node test/standin/build.mjs <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.resolve(process.argv[2]);
fs.mkdirSync(out, { recursive: true });
for (const f of ['app.css', 'kit.js', 'editor.js', 'app.js', 'f', 'i']) fs.cpSync(path.join(here, '../../public', f), path.join(out, f), { recursive: true });
execFileSync(process.execPath, [path.join(here, '../../phone-src/build.mjs'), path.join(out, 'phone'), '--standin']);
// The page inside the phone is long; hiding it from the accessibility tree keeps test snapshots short.
const ed = path.join(out, 'editor.js');
fs.writeFileSync(ed, fs.readFileSync(ed, 'utf8').replace("h('iframe', {", "h('iframe', { 'aria-hidden': 'true',"));
fs.copyFileSync(path.join(here, 'mock.js'), path.join(out, 'mock.js'));
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(here, '../../public/index.html'), 'utf8').replace(/<script src="kit/, '<script src="mock.js"></script>\n<script src="kit'));
fs.writeFileSync(path.join(out, 'm.html'), '<!doctype html><meta name="robots" content="noindex"><title>Phone sizes</title><body style="margin:0;display:flex;gap:24px;background:#777;padding:16px"><iframe aria-hidden="true" src="index.html" style="width:390px;height:780px;border:0;flex:none"></iframe><iframe aria-hidden="true" src="index.html#health" style="width:390px;height:780px;border:0;flex:none"></iframe></body>');
console.log(out);
