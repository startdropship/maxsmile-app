import { env, ipOf, tooMany } from '../lib/util.js';
import { storeCheck, admin } from '../lib/shopify.js';
import { ORDERS_QUERY } from './orders.js';
import { mailCheck } from '../lib/ses.js';
import { stockSync } from '../lib/stocksyncapi.js';
// GET -> which settings are filled in (never their values), to check the setup.
// GET ?check=store -> also tries the store: 'ok', or why the store refused (no keys shown).
const NAMES = ['SHOPIFY_SHOP', 'SHOPIFY_CLIENT_ID', 'SHOPIFY_CLIENT_SECRET', 'SESSION_SECRET', 'WA_TOKEN', 'WA_PHONE_ID', 'WA_TEMPLATE', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SHOPIFY_WEBHOOK_SECRET', 'SES_ACCESS_KEY_ID', 'SES_SECRET_ACCESS_KEY', 'SES_REGION', 'MAIL_FROM', 'POINTS_SPEND'];
export async function GET(req) {
  const set = Object.fromEntries(NAMES.map((n) => [n, !!env(n, false)]));
  const out = { ok: true, set };
  const u = new URL(req.url);
  if (u.searchParams.get('check') === 'store') out.store = tooMany('hc:' + ipOf(req), 20, 36e5) ? 'try later' : await storeCheck();
  // GET ?check=orders -> runs the app's orders query on one customer who has orders: 'ok', or the
  // store's reason (no customer data is shown).
  if (u.searchParams.get('check') === 'orders' && !tooMany('ho:' + ipOf(req), 20, 36e5)) {
    const why = (e) => String((e && e.message) || e).replace(/shpat_\w+/g, '').replace(/gid:\/\/\S+/g, '').slice(0, 220);
    try {
      const c = await admin('{customers(first:1,query:"orders_count:>0"){nodes{id}}}');
      const id = c.customers.nodes[0] && c.customers.nodes[0].id;
      if (!id) out.orders = 'no customer with orders';
      else {
        const r = {};
        for (const [k, w, p] of [['full', true, true], ['noAddress', false, true], ['noProduct', true, false], ['lean', false, false]]) {
          try { await admin(ORDERS_QUERY(w, p), { id }); r[k] = 'ok'; } catch (e) { r[k] = why(e); }
        }
        out.orders = r;
      }
    } catch (e) { out.orders = why(e); }
  }
  // GET ?check=mail -> asks SES whether sending is on, whether the account is still in the sandbox
  // (sandbox: only verified addresses can receive), and whether MAIL_FROM is verified. No keys shown.
  if (u.searchParams.get('check') === 'mail' && !tooMany('hm:' + ipOf(req), 20, 36e5)) {
    try { out.mail = await mailCheck(); } catch (e) { out.mail = String((e && e.message) || e).replace(/AKIA\w+/g, '').slice(0, 220); }
  }
  // GET ?check=signin -> can sign-in read a customer's own email and phone, which it needs to match
  // the exact customer: 'ok', or the store's reason. No customer data is shown.
  if (u.searchParams.get('check') === 'signin' && !tooMany('hs:' + ipOf(req), 20, 36e5)) {
    try {
      await admin('{customers(first:1,query:"orders_count:>0"){nodes{id defaultEmailAddress{emailAddress} defaultPhoneNumber{phoneNumber}}}}');
      out.signin = 'ok';
    } catch (e) { out.signin = String((e && e.message) || e).replace(/shpat_\w+/g, '').replace(/gid:\/\/\S+/g, '').slice(0, 220); }
  }
  return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

// POST -> the daily stock update (lib/stocksyncapi.js). It lives here because the free Vercel plan
// allows 12 functions and api/ already has 12. Only the stock-sync workflow on main may call it.
export const maxDuration = 300;
export async function POST(req) {
  return stockSync(req);
}
