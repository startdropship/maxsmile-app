// POST {token: "ExponentPushToken[...]"} with the shopper's session -> keeps up to 5 phone
// push addresses on that store customer (customer field custom.app_push_tokens).
import { bodyOf, json, sessionOf, tooMany } from '../lib/util.js';
import { admin } from '../lib/shopify.js';

export async function POST(req) {
  const s = sessionOf(req);
  if (!s) return json({ error: 'signedOut' }, 401);
  const b = await bodyOf(req);
  const tok = String((b && b.token) || '');
  if (!/^ExponentPushToken\[[A-Za-z0-9_-]{10,80}\]$/.test(tok)) return json({ error: 'token' }, 400);
  if (tooMany('push:' + s.c, 20, 36e5)) return json({ error: 'wait' }, 429);
  const id = `gid://shopify/Customer/${s.c}`;
  try {
    const d = await admin('query($id:ID!){customer(id:$id){metafield(namespace:"custom",key:"app_push_tokens"){value}}}', { id });
    let list = [];
    try {
      list = JSON.parse((d.customer && d.customer.metafield && d.customer.metafield.value) || '[]');
    } catch {}
    list = [tok, ...list.filter((t) => t !== tok)].slice(0, 5);
    const m = await admin('mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{message}}}', {
      m: [{ ownerId: id, namespace: 'custom', key: 'app_push_tokens', type: 'json', value: JSON.stringify(list) }],
    });
    if (m.metafieldsSet.userErrors.length) throw new Error(JSON.stringify(m.metafieldsSet.userErrors));
    return json({ ok: true });
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: 'store' }, 502);
  }
}
