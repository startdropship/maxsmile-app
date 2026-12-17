// GET -> which settings are filled in (never their values), to check the setup.
const NAMES = ['SESSION_SECRET', 'SHOPIFY_SHOP', 'SHOPIFY_ADMIN_TOKEN', 'WA_TOKEN', 'WA_PHONE_ID', 'WA_TEMPLATE', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SHOPIFY_WEBHOOK_SECRET'];
export function GET() {
  const set = Object.fromEntries(NAMES.map((n) => [n, !!(process.env[n] || '').trim()]));
  return new Response(JSON.stringify({ ok: true, set }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
