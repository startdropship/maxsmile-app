// Shopify calls. Admin API (writes) with the app's client credentials; Storefront API (the same
// read the shopping app makes) with the public token, to check that a save really reached the app.
import { cfg } from './config.js';

let cached = { token: '', until: 0 };

export async function adminToken(now = Date.now()) {
  if (cached.token && cached.until > now) return cached.token;
  if (!cfg.clientId || !cfg.clientSecret) throw new Error('The Shopify keys are not set on the server (SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET).');
  const r = await fetch(`${cfg.shopBase}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: cfg.clientId, client_secret: cfg.clientSecret }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.access_token) throw new Error(`Shopify refused the dashboard's keys (${r.status}).`);
  cached = { token: j.access_token, until: now + 10 * 60 * 1000 };
  return cached.token;
}
export const forgetToken = () => { cached = { token: '', until: 0 }; };

export async function admin(query, variables = {}) {
  const r = await fetch(`${cfg.shopBase}/admin/api/${cfg.apiVersion}/graphql.json`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-shopify-access-token': await adminToken() },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json().catch(() => null);
  if (r.status === 401) forgetToken();
  if (!r.ok || !j) throw new Error(`Shopify did not answer (${r.status}).`);
  if (j.errors) {
    const m = JSON.stringify(j.errors);
    console.error(new Date().toISOString(), 'shopify', m.slice(0, 400));
    if (/access denied|ACCESS_DENIED|scope/i.test(m)) throw new Error('Shopify says the dashboard lacks a permission. The app needs these scopes: write_metaobjects, read_products, read_discounts, read_orders, write_files.');
    throw new Error('Shopify error: ' + m.slice(0, 200));
  }
  return j.data;
}

export async function storefront(query, variables = {}) {
  const r = await fetch(`${cfg.shopBase}/api/${cfg.apiVersion}/graphql.json`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-shopify-storefront-access-token': cfg.storefrontToken },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.errors) throw new Error(`The app's own read failed (${r.status}).`);
  return j.data;
}

const userErr = (p) => {
  const e = p && (p.userErrors || []).filter(Boolean);
  if (e && e.length) throw new Error(e.map((x) => x.message).join('; '));
};

// ----- metaobjects -----
const FIELDS = 'id handle updatedAt capabilities { publishable { status } } fields { key value reference { ... on MediaImage { id image { url } } ... on Product { id title handle } ... on Collection { id title handle } } }';

export async function list(type) {
  const d = await admin(`query($t:String!){ metaobjects(type:$t, first:100){ nodes { ${FIELDS} } } }`, { t: type });
  return d.metaobjects.nodes;
}

export async function upsert(type, handle, fields) {
  const d = await admin(
    `mutation($h:MetaobjectHandleInput!,$m:MetaobjectUpsertInput!){ metaobjectUpsert(handle:$h, metaobject:$m){ metaobject { ${FIELDS} } userErrors { field message } } }`,
    { h: { type, handle }, m: { fields } },
  );
  userErr(d.metaobjectUpsert);
  return d.metaobjectUpsert.metaobject;
}

export async function create(type, fields, status) {
  const metaobject = { type, fields };
  if (status) metaobject.capabilities = { publishable: { status } };
  const d = await admin(`mutation($m:MetaobjectCreateInput!){ metaobjectCreate(metaobject:$m){ metaobject { ${FIELDS} } userErrors { field message } } }`, { m: metaobject });
  userErr(d.metaobjectCreate);
  return d.metaobjectCreate.metaobject;
}

export async function update(id, fields, status) {
  const m = { fields };
  if (status) m.capabilities = { publishable: { status } };
  const d = await admin(`mutation($id:ID!,$m:MetaobjectUpdateInput!){ metaobjectUpdate(id:$id, metaobject:$m){ metaobject { ${FIELDS} } userErrors { field message } } }`, { id, m });
  userErr(d.metaobjectUpdate);
  return d.metaobjectUpdate.metaobject;
}

export async function remove(id) {
  const d = await admin('mutation($id:ID!){ metaobjectDelete(id:$id){ deletedId userErrors { field message } } }', { id });
  userErr(d.metaobjectDelete);
  return d.metaobjectDelete.deletedId;
}

// What the shopping app sees: only Active entries, and only what the Storefront API returns.
export async function appSees(type) {
  const d = await storefront(`query($t:String!){ metaobjects(type:$t, first:100){ nodes { handle fields { key value } } } }`, { t: type });
  return d.metaobjects.nodes;
}

// ----- discounts, collections, products -----
export async function discount(code) {
  const d = await admin(
    'query($c:String!){ codeDiscountNodeByCode(code:$c){ codeDiscount { __typename ... on DiscountCodeBasic { title status } ... on DiscountCodeBxgy { title status } ... on DiscountCodeFreeShipping { title status } } } }',
    { c: code },
  );
  const n = d.codeDiscountNodeByCode;
  return n && n.codeDiscount ? { title: n.codeDiscount.title, status: n.codeDiscount.status } : null;
}

export async function collections() {
  const d = await admin('{ collections(first:250, sortKey:TITLE){ nodes { id handle title productsCount { count } } } }');
  return d.collections.nodes.map((c) => ({ id: c.id, handle: c.handle, title: c.title, count: c.productsCount ? c.productsCount.count : null }));
}

export async function collection(handle) {
  const d = await admin('query($h:String!){ collectionByIdentifier(identifier:{handle:$h}){ id title } }', { h: handle });
  return d.collectionByIdentifier;
}

const PROD = 'id title handle status media(first:4){ nodes { preview { image { url width } } } }';
const prod = (p) => ({ id: p.id, title: p.title, handle: p.handle, status: p.status, images: (p.media ? p.media.nodes : []).map((m) => m && m.preview && m.preview.image).filter(Boolean).map((i) => ({ url: i.url, w: i.width || 0 })) });

export async function products(q) {
  const safe = String(q || '').replace(/[^\p{L}\p{N} -]/gu, ' ').trim().slice(0, 40);
  const d = await admin(`query($q:String!){ products(first:12, query:$q, sortKey:RELEVANCE){ nodes { ${PROD} } } }`, { q: (safe ? `title:*${safe}* AND ` : '') + 'status:active' });
  return d.products.nodes.map(prod);
}
export async function productByHandle(handle) {
  const d = await admin(`query($h:String!){ productByIdentifier(identifier:{handle:$h}){ ${PROD} } }`, { h: String(handle).slice(0, 255) });
  return d.productByIdentifier ? [prod(d.productByIdentifier)] : [];
}

// Pictures for the best sellers on the Overview, remembered so each one is asked for once.
const photos = new Map();
export async function productPhotos(ids) {
  const miss = [...new Set(ids)].filter((i) => !photos.has(i)).slice(0, 200);
  if (miss.length) {
    const d = await admin('query($i:[ID!]!){ nodes(ids:$i){ ... on Product { id handle featuredMedia { preview { image { url } } } } } }', { i: miss.map((i) => `gid://shopify/Product/${i}`) });
    miss.forEach((id, n) => { const p = d.nodes[n]; photos.set(id, p ? { handle: p.handle, img: (p.featuredMedia && p.featuredMedia.preview && p.featuredMedia.preview.image && p.featuredMedia.preview.image.url) || '' } : { handle: '', img: '' }); });
  }
  return Object.fromEntries(ids.map((i) => [i, photos.get(i) || { handle: '', img: '' }]));
}

// ----- picture upload for banners -----
export async function uploadImage({ name, type, data }) {
  const d = await admin(
    'mutation($i:[StagedUploadInput!]!){ stagedUploadsCreate(input:$i){ stagedTargets { url resourceUrl parameters { name value } } userErrors { field message } } }',
    { i: [{ resource: 'IMAGE', filename: name, mimeType: type, httpMethod: 'POST', fileSize: String(data.length) }] },
  );
  userErr(d.stagedUploadsCreate);
  const t = d.stagedUploadsCreate.stagedTargets[0];
  const form = new FormData();
  for (const p of t.parameters) form.append(p.name, p.value);
  form.append('file', new Blob([data], { type }), name);
  const up = await fetch(t.url, { method: 'POST', body: form });
  if (!up.ok) throw new Error(`The picture upload failed (${up.status}).`);
  const f = await admin('mutation($f:[FileCreateInput!]!){ fileCreate(files:$f){ files { id fileStatus } userErrors { field message } } }', {
    f: [{ originalSource: t.resourceUrl, contentType: 'IMAGE', alt: 'App banner' }],
  });
  userErr(f.fileCreate);
  const id = f.fileCreate.files[0].id;
  for (let i = 0; i < 20; i++) {
    const s = await admin('query($id:ID!){ node(id:$id){ ... on MediaImage { fileStatus image { url } } } }', { id });
    if (s.node && s.node.fileStatus === 'READY') return { id, url: s.node.image ? s.node.image.url : '' };
    if (s.node && s.node.fileStatus === 'FAILED') throw new Error('Shopify could not process the picture.');
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Shopify is still processing the picture. Try again in a minute.');
}
