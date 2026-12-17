import { env } from '../lib/util.js';
// GET -> which settings are filled in (never their values), to check the setup.
const NAMES = ['SHOPIFY_SHOP', 'SHOPIFY_CLIENT_ID', 'SHOPIFY_CLIENT_SECRET', 'SESSION_SECRET', 'WA_TOKEN', 'WA_PHONE_ID', 'WA_TEMPLATE', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SHOPIFY_WEBHOOK_SECRET'];
export function GET() {
  const set = Object.fromEntries(NAMES.map((n) => [n, !!env(n, false)]));
  return new Response(JSON.stringify({ ok: true, set }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
