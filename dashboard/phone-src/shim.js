// Runs first in the dashboard's phone. The app's own page reads products from the store; here those
// reads go to Shopify's public Storefront API (the same read the app makes). Everything else a shopper
// could send (sign-in, checkout, contact form) is refused, so trying the phone never touches the store.
(function () {
  var C = window.__MSD || {}, F = window.fetch.bind(window), pages = 0;
  window.__INSETS = { top: 50, bottom: 20 };
  window.__SFT = C.token || ''; window.__SFV = C.version || '';
  var NF = 'id handle title productType tags images(first:3){nodes{url}} variants(first:3){nodes{id title availableForSale price{amount} compareAtPrice{amount}}}';
  var no = function () { return Promise.reject(new Error('Not in the preview')); };
  var ok = function (o) { return new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } }); };
  var gql = function (query, variables) {
    return F('https://' + C.shop + '/api/' + C.version + '/graphql.json', { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json', 'x-shopify-storefront-access-token': C.token }, body: JSON.stringify({ query: query, variables: variables || {} }) });
  };
  var num = function (id) { return Number(String(id).split('/').pop()); };
  var plain = function (n) {
    return { id: num(n.id), title: n.title, handle: n.handle, product_type: n.productType, type: n.productType, tags: n.tags, options: [], body_html: '', available: n.variants.nodes.some(function (v) { return v.availableForSale; }),
      images: n.images.nodes.map(function (i) { return { src: i.url }; }),
      variants: n.variants.nodes.map(function (v) { return { id: num(v.id), title: v.title, available: v.availableForSale, price: v.price.amount, compare_at_price: v.compareAtPrice && v.compareAtPrice.amount }; }) };
  };
  var list = function (p, pick) { return p.then(function (r) { return r.json(); }).then(function (j) { return ((pick(j.data || {}) || {}).nodes || []).map(plain); }); };
  window.fetch = function (u, o) {
    u = String((u && u.url) || u); o = o || {};
    if (!C.shop || u[0] !== '/') return no();
    if (/^\/api\/[\d-]+\/graphql\.json$/.test(u) && o.method === 'POST') {
      var b; try { b = JSON.parse(o.body); } catch (e) { return no(); }
      if (!/^\s*query/.test(b.query)) return no();
      // The app walks through the whole catalogue in the background; the preview needs only the newest.
      if (/sortKey:CREATED_AT/.test(b.query) && pages++ > 0) return Promise.resolve(ok({ data: { products: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } } }));
      return gql(b.query, b.variables).then(function (r) {
        if (!/sortKey:CREATED_AT/.test(b.query)) return r;
        return r.json().then(function (j) { if (j.data && j.data.products) j.data.products.pageInfo = { hasNextPage: false, endCursor: null }; return ok(j); });
      });
    }
    var m = /^\/collections\/([a-z0-9-]+)\/products\.json\?limit=(\d+)(?:&page=(\d+))?/.exec(u);
    if (m) return +(m[3] || 1) > 1 ? Promise.resolve(ok({ products: [] })) : list(gql('query($h:String!){collection(handle:$h){products(first:' + Math.min(60, +m[2]) + '){nodes{' + NF + '}}}}', { h: m[1] }), function (d) { return d.collection && d.collection.products; }).then(function (p) { return ok({ products: p }); });
    m = /^\/search\/suggest\.json\?q=([^&]*)/.exec(u);
    if (m) return list(gql('query($q:String!){products(first:10,query:$q){nodes{' + NF + '}}}', { q: decodeURIComponent(m[1]) }), function (d) { return d.products; }).then(function (p) { return ok({ resources: { results: { products: p } } }); });
    m = /^\/recommendations\/products\.json\?product_id=(\d+)/.exec(u);
    if (m) return gql('query($id:ID!){productRecommendations(productId:$id){' + NF + '}}', { id: 'gid://shopify/Product/' + m[1] }).then(function (r) { return r.json(); }).then(function (j) { return ok({ products: ((j.data && j.data.productRecommendations) || []).slice(0, 10).map(plain) }); });
    return no();
  };
})();
