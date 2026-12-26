'use strict';
// A pretend Storefront API for the phone in test/standin: the app's own bundled products, no network.
window.__MSD = { shop: 'standin.invalid', version: '2026-10', token: 'x' };
window.fetch = async (u, o) => {
  if (!/graphql\.json$/.test(String(u))) throw new Error('standin');
  const { query: q, variables: v } = JSON.parse(o.body), V = window.__VID, ks = Object.keys(V).filter((k) => P[k]);
  const node = (k) => ({ id: 'gid://shopify/Product/' + (900000 + ks.indexOf(k)), handle: V[k].h, title: P[k].n, productType: '', tags: [], description: '', options: [], images: { nodes: [{ url: V[k].i, width: 800 }] }, variants: { nodes: [{ id: 'gid://shopify/ProductVariant/' + V[k].v, title: 'Default', availableForSale: true, price: { amount: String(P[k].p) }, compareAtPrice: { amount: String(P[k].m) } }] } });
  const seed = [...String(v.h || v.q || 'all')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
  const some = ks.map((k, i) => [(i * 7919 + seed * 131) % 1009, k]).sort((a, b) => a[0] - b[0]).slice(0, 14).map((x) => node(x[1]));
  const list = { pageInfo: { hasNextPage: false, endCursor: null }, nodes: some };
  const data = /\bcollection\(/.test(q) ? { collection: { products: list } } : /productRecommendations/.test(q) ? { productRecommendations: some } : /\bproduct\(/.test(q) ? { product: null } : { products: list };
  return new Response(JSON.stringify({ data }), { headers: { 'content-type': 'application/json' } });
};
