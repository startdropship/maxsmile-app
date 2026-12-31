// Shopify Admin API (the store's own custom app key, kept only in this server's settings).
import { env } from './util.js';

const VERSION = '2026-10';

// The store's Dev Dashboard app gives a Client ID and secret, not a fixed key. They are swapped
// for an access token that lasts 24 hours (client credentials grant); we keep it until near expiry.
let cached = { token: '', until: 0 };
export async function adminToken(shop, now = Date.now()) {
  const fixed = env('SHOPIFY_ADMIN_TOKEN', false);
  if (fixed) return fixed;
  if (cached.token && cached.until > now) return cached.token;
  const r = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: env('SHOPIFY_CLIENT_ID'), client_secret: env('SHOPIFY_CLIENT_SECRET') }),
  });
  const raw = await r.text().catch(() => '');
  let j = null;
  try {
    j = JSON.parse(raw);
  } catch {}
  if (!r.ok || !j || !j.access_token) {
    const why = j ? [j.error, j.error_description, j.errors && JSON.stringify(j.errors)].filter(Boolean).join(' ') : raw.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    throw new Error(`shopify token ${r.status} ${why.slice(0, 300)} (shop ${shop.replace(/\.myshopify\.com$/, '')})`);
  }
  // Kept 10 minutes at most, so a permission added to the app reaches the server soon after release.
  cached = { token: j.access_token, until: now + Math.min(600, Math.max(60, (Number(j.expires_in) || 86399) - 600)) * 1000 };
  return cached.token;
}

export async function admin(query, variables = {}) {
  const shop = env('SHOPIFY_SHOP');
  if (!/^[a-z0-9-]+\.myshopify\.com$/.test(shop)) throw new Error('SHOPIFY_SHOP must be the store\'s myshopify.com name');
  const r = await fetch(`https://${shop}/admin/api/${VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-shopify-access-token': await adminToken(shop) },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.errors) throw new Error(`shopify ${r.status} ${JSON.stringify(j && j.errors).slice(0, 200)}`);
  return j.data;
}

// Health check: can this server get a store key and read customers? Returns 'ok' or a short reason.
export async function storeCheck() {
  try {
    const d = await admin('{customers(first:1){nodes{id}} currentAppInstallation{accessScopes{handle}}}');
    if (!d || !d.customers) return 'no customers field';
    const scopes = ((d.currentAppInstallation && d.currentAppInstallation.accessScopes) || []).map((x) => x.handle);
    return 'ok; scopes ' + scopes.filter((h) => /customers|orders|discounts|inventory|products|locations/.test(h)).join(',');
  } catch (e) {
    return String(e.message || e).replace(/shpat_\w+/g, '').slice(0, 160);
  }
}

const num = (gid) => String(gid || '').replace(/\D/g, '');

// Finds the store customer with exactly this phone or email, or adds one. Orders placed through
// the faster checkout are saved against the buyer's phone, so a phone sign-in finds them.
// Shopify's customer search is a loose word search (a search for "gmail.com" returns many
// customers), so the first result is never trusted: only a customer whose own email or phone
// equals the verified one is used.
const normEmail = (e) => String(e || '').trim().toLowerCase();
const normPhone = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  return d.length === 10 ? '91' + d : d.length === 12 && d.startsWith('91') ? d : d;
};
export function exactCustomer(nodes, { phone = '', email = '' }) {
  const want = phone ? normPhone(phone) : normEmail(email);
  if (!want) return null;
  return (
    (nodes || []).find((n) =>
      phone
        ? normPhone(n.defaultPhoneNumber && n.defaultPhoneNumber.phoneNumber) === want
        : normEmail(n.defaultEmailAddress && n.defaultEmailAddress.emailAddress) === want,
    ) || null
  );
}
const FIND = 'query($q:String!,$n:Int!){customers(first:$n,query:$q){nodes{id defaultEmailAddress{emailAddress} defaultPhoneNumber{phoneNumber}}}}';
export async function findOrCreateCustomer({ phone = '', email = '', firstName = '', lastName = '' }, run = admin) {
  const who = { phone, email };
  const q = phone ? `phone:${JSON.stringify(phone)}` : `email:${JSON.stringify(email)}`;
  const d = await run(FIND, { q, n: 25 });
  const hit = exactCustomer(d.customers.nodes, who);
  if (hit) return num(hit.id);
  const input = phone ? { phone, tags: ['app'] } : { email, firstName: firstName.slice(0, 60), lastName: lastName.slice(0, 60), tags: ['app'] };
  const c = await run('mutation($i:CustomerInput!){customerCreate(input:$i){customer{id} userErrors{field message}}}', { i: input });
  const id = c.customerCreate.customer && c.customerCreate.customer.id;
  if (id) return num(id);
  // the store says this email or phone is taken, but the first 25 results did not hold it: look wider
  const errs = JSON.stringify(c.customerCreate.userErrors || []);
  if (/taken/i.test(errs)) {
    const d2 = await run(FIND, { q, n: 100 });
    const again = exactCustomer(d2.customers.nodes, who);
    if (again) return num(again.id);
  }
  throw new Error('customerCreate ' + errs.slice(0, 200));
}
