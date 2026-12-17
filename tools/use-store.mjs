// Point the app at another store: node tools/use-store.mjs <id>
// Reads stores/<id>/store.json, rewrites stores/active.ts and the app identity in app.json.
import fs from 'fs'; import path from 'path';
const id = process.argv[2];
if (!id || !/^[a-z0-9-]+$/.test(id)) { console.error('usage: node tools/use-store.mjs <store-id>'); process.exit(1); }
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cfgPath = path.join(root, 'stores', id, 'store.json');
if (!fs.existsSync(cfgPath)) { console.error('missing ' + cfgPath); process.exit(1); }
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
for (const k of ['id', 'name', 'domain']) if (!cfg[k]) { console.error('store.json needs ' + k); process.exit(1); }
fs.writeFileSync(path.join(root, 'stores', 'active.ts'),
  `// The one line to change when the app is built for another store (or run: node tools/use-store.mjs <id>).\nimport store from './${id}/store.json';\nexport default store;\n`);
const appPath = path.join(root, 'app.json');
const app = JSON.parse(fs.readFileSync(appPath, 'utf8'));
const a = cfg.app || {};
app.expo.name = a.name || cfg.name;
if (a.slug) app.expo.slug = a.slug;
// The app's own link scheme, plus shop.<shop id>.app: the address Shopify's sign-in sheet
// returns to (Customer Account API, public mobile client).
const shopId = cfg.customerAccount && /^\d{5,20}$/.test(String(cfg.customerAccount.shopId || '')) ? String(cfg.customerAccount.shopId) : '';
const schemes = [a.scheme || (Array.isArray(app.expo.scheme) ? app.expo.scheme[0] : app.expo.scheme)].filter(Boolean);
if (shopId) schemes.push(`shop.${shopId}.app`);
app.expo.scheme = schemes.length > 1 ? schemes : schemes[0];
if (a.bundleId) { app.expo.ios.bundleIdentifier = a.bundleId; app.expo.android.package = a.bundleId; }
if (a.expoOwner) app.expo.owner = a.expoOwner;
if (cfg.brand && cfg.brand.primary) app.expo.android.adaptiveIcon.backgroundColor = cfg.brand.primary;
fs.writeFileSync(appPath, JSON.stringify(app, null, 2) + '\n');
console.log(`Now building for ${cfg.name} (${cfg.domain}). Next: python3 tools/make-icons.py ${id} && STORE=${id} python3 tools/build_wv.py`);
