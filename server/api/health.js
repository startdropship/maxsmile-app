import { env, ipOf, tooMany } from '../lib/util.js';
import { storeCheck } from '../lib/shopify.js';
// GET -> which settings are filled in (never their values), to check the setup.
// GET ?check=store -> also tries the store: 'ok', or why the store refused (no keys shown).
const NAMES = ['SHOPIFY_SHOP', 'SHOPIFY_CLIENT_ID', 'SHOPIFY_CLIENT_SECRET', 'SESSION_SECRET', 'WA_TOKEN', 'WA_PHONE_ID', 'WA_TEMPLATE', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SHOPIFY_WEBHOOK_SECRET', 'BREVO_API_KEY', 'MAIL_FROM'];
export async function GET(req) {
  const set = Object.fromEntries(NAMES.map((n) => [n, !!env(n, false)]));
  const out = { ok: true, set };
  const u = new URL(req.url);
  if (u.searchParams.get('check') === 'store') out.store = tooMany('hc:' + ipOf(req), 20, 36e5) ? 'try later' : await storeCheck();
  return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
