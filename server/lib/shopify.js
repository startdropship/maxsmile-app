// Shopify Admin API (the store's own custom app key, kept only in this server's settings).
import { env } from './util.js';

const VERSION = '2026-10';

export async function admin(query, variables = {}) {
  const shop = env('SHOPIFY_SHOP');
  if (!/^[a-z0-9-]+\.myshopify\.com$/.test(shop)) throw new Error('SHOPIFY_SHOP must be the store\'s myshopify.com name');
  const r = await fetch(`https://${shop}/admin/api/${VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-shopify-access-token': env('SHOPIFY_ADMIN_TOKEN') },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.errors) throw new Error(`shopify ${r.status} ${JSON.stringify(j && j.errors).slice(0, 200)}`);
  return j.data;
}

const num = (gid) => String(gid || '').replace(/\D/g, '');

// Finds the store customer with this phone or email, or adds one. Orders placed through the
// faster checkout are saved against the buyer's phone, so a phone sign-in finds them.
export async function findOrCreateCustomer({ phone = '', email = '', firstName = '', lastName = '' }) {
  const q = phone ? `phone:${JSON.stringify(phone)}` : `email:${JSON.stringify(email)}`;
  const d = await admin('query($q:String!){customers(first:1,query:$q){nodes{id}}}', { q });
  const hit = d.customers.nodes[0];
  if (hit) return num(hit.id);
  const input = phone ? { phone, tags: ['app'] } : { email, firstName: firstName.slice(0, 60), lastName: lastName.slice(0, 60), tags: ['app'] };
  const c = await admin('mutation($i:CustomerInput!){customerCreate(input:$i){customer{id} userErrors{field message}}}', { i: input });
  const id = c.customerCreate.customer && c.customerCreate.customer.id;
  if (!id) throw new Error('customerCreate ' + JSON.stringify(c.customerCreate.userErrors).slice(0, 200));
  return num(id);
}
