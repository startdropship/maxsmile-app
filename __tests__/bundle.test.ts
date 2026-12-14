import fs from 'fs';
import path from 'path';

/** The app bundle must never hold Admin API secrets or abandoned-checkout codes. */
const files: string[] = [];
const walk = (d: string) => fs.readdirSync(d).forEach((f) => { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|json)$/.test(p) && files.push(p); });
walk(path.join(__dirname, '..', 'src'));

test('no Admin API tokens or secrets in the app source', () => {
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    expect([f, /shpat_|shpss_|shpca_|X-Shopify-Access-Token|ADMIN_API|client_secret/.test(s)]).toEqual([f, false]);
  }
});

test('no abandoned-checkout codes or checkout provider names shown to shoppers', () => {
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/fastrr-boost-ui\.pickrr\.com/g, ''); // the checkout script's web address is never shown
    expect([f, /WELCOME10|COMEBACK10|Fastrr|faster checkout/i.test(s)]).toEqual([f, false]);
  }
});

test('the only app-only offer is ₹50 off the first app order', () => {
  for (const f of files) expect([f, /extra 5%/i.test(fs.readFileSync(f, 'utf8'))]).toEqual([f, false]);
});
