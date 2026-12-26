// Builds the script that hands the app's cart to the store's own hosted checkout.
// Holds the checkout script's web address only; none of it is shown to shoppers.
export type CheckoutLine = { id: number; quantity: number; h?: string };

import store from '../../stores/active';

const DOMAIN = store.domain;
const SELLER = store.checkout.sellerDomain;
export const STORE = `https://${DOMAIN}`;

// Every https page stays in the sheet, because card and bank (3-D Secure) pages
// vary; the sheet's header shows which site is open. App links (UPI apps,
// WhatsApp) open outside: straight away while the page shown is the store's
// checkout or a known payment company, and after a tap on any other site.
export const APP_SCHEMES = /^(upi|phonepe|paytmmp|tez|gpay|credpay|bhim|whatsapp|intent|tel|mailto):/i;

// Android payment pages often ask for an app as intent://...#Intent;scheme=upi;package=...;end,
// which the app's link opener cannot read. This turns it into the plain upi://... link
// (any UPI app can take it). Other links come back unchanged.
export function appLink(url: string): string {
  const m = /^intent:\/\/([^#]*)#Intent;(.*);end;?$/i.exec(url);
  if (!m) return url;
  const sch = /(?:^|;)scheme=([a-z][a-z0-9+.-]{0,30})(?:;|$)/i.exec(m[2]);
  if (!sch || /^(https?|file|content|javascript|intent)$/i.test(sch[1])) return '';
  return `${sch[1]}://${m[1]}`;
}

export function hostOf(url: string): string {
  const m = /^https:\/\/([^/?#:@]+)(?::\d+)?(?=[/?#]|$)/i.exec(url);
  return m ? m[1].toLowerCase() : '';
}

const under = (h: string, list: string[]) => list.some((d) => h === d || h.endsWith('.' + d));

// The store and its hosted checkout (Shiprocket Fastrr runs on pickrr.com and shiprocket.in).
// Not *.myshopify.com: anyone can open a store there.
const CHECKOUT_HOSTS = [DOMAIN, 'shopify.com', 'pickrr.com', 'shiprocket.in', 'shiprocket.co', 'shiprocket.com'];
// Payment companies the checkout hands over to.
const PAYMENT_HOSTS = [
  'razorpay.com', 'rzp.io', 'cashfree.com', 'payu.in', 'payumoney.com', 'paytm.com', 'paytm.in', 'paytmpayments.com',
  'phonepe.com', 'cred.club', 'juspay.in', 'billdesk.com', 'ccavenue.com', 'easebuzz.in', 'shop.app',
];

export function isCheckoutHost(url: string): boolean {
  const h = hostOf(url);
  return !!h && under(h, CHECKOUT_HOSTS);
}

// A page that may open a payment app (UPI and the like) without asking first.
export function isPaymentPage(url: string): boolean {
  const h = hostOf(url);
  return !!h && (under(h, CHECKOUT_HOSTS) || under(h, PAYMENT_HOSTS));
}

export const WARM_HANDLE = store.checkout.warmProduct;

/**
 * mode 'open' (the tap): puts the items on the store cart and opens the checkout.
 * mode 'prep' (the shopper is looking at the cart): only puts the items and the code on the store
 * cart, out of sight, so the tap can open the checkout at once. No checkout is started by 'prep',
 * so the checkout company counts nothing and sends no abandoned-checkout message for it.
 */
export function checkoutScript(lines: CheckoutLine[], run = 1, discount = '', mode: 'open' | 'prep' = 'open'): string {
  const dc = /^[A-Z0-9-]{4,40}$/.test(discount) ? discount : '';
  const safe = lines
    .filter((l) => Number.isSafeInteger(l.id) && l.id > 0 && Number.isInteger(l.quantity) && l.quantity > 0)
    .slice(0, 50)
    .map((l) => ({ id: l.id, quantity: Math.min(l.quantity, 10), h: typeof l.h === 'string' && /^[a-z0-9][a-z0-9-]{0,199}$/.test(l.h) ? l.h : '' }));
  const rid = Number.isSafeInteger(run) ? run : 1;
  const sig = JSON.stringify(JSON.stringify([safe.map((i) => [i.id, i.quantity]), dc]));
  const prep = mode === 'prep';
  return `(function(){${prep ? `if(window.__msPrepSig===${sig})return;window.__msPrepSig=${sig};window.__msPrep=null;` : `if(window.__msco===${rid})return;window.__msco=${rid};`}
var post=function(t,d){try{window.ReactNativeWebView.postMessage(JSON.stringify({t:t,d:d||''}))}catch(e){}};
if(location.hostname!==${JSON.stringify(DOMAIN)}){return}
var items=${JSON.stringify(safe)};
function ensure(){if(window.HeadlessCheckout&&window.HeadlessCheckout.checkout)return;
 if(!document.getElementById('sellerDomain')){var a=document.createElement('input');a.type='hidden';a.id='sellerDomain';a.value=${JSON.stringify(SELLER)};document.body.appendChild(a);
  var b=document.createElement('input');b.type='hidden';b.id='template';b.value='rz';document.body.appendChild(b)}
 window.checkoutBuyer=window.checkoutBuyer||'https://fastrr-boost-ui.pickrr.com/';
 if(!document.querySelector('script[src*="fastrr-boost-ui.pickrr.com"]')){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fastrr-boost-ui.pickrr.com/assets/styles/shopify.css';document.head.appendChild(l);
  var s=document.createElement('script');s.src='https://fastrr-boost-ui.pickrr.com/assets/js/channels/shopify.js'+(window.__msF?'?r='+window.__msF:'');window.__msS='added';s.onload=function(){window.__msS='loaded'};s.onerror=function(){window.__msS='failed';window.__msF=(window.__msF||0)+1;if(window.__msF===2){try{post('sfail',String(window.__msF))}catch(e){}}if(window.__msF<6)setTimeout(function(){try{s.remove()}catch(e){}ensure()},1200)};document.head.appendChild(s)}}
function hide(){if(document.getElementById('msHide'))return;var st=document.createElement('style');st.id='msHide';st.textContent='html,body{background:#fff!important;overflow:hidden!important;height:100%!important}body *{visibility:hidden!important;animation:none!important;transition:none!important;box-shadow:none!important}body::before,body::after{display:none!important}#headless-iframe,iframe[src*="boost-ui.pickrr"]{visibility:visible!important;position:fixed!important;top:0!important;left:0!important;right:0!important;bottom:0!important;width:100vw!important;height:100%!important;max-width:none!important;max-height:none!important;min-height:100%!important;margin:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;transform:none!important;z-index:2147483647!important;background:#fff!important}';document.head.appendChild(st)}
var tries=0;function open(){if(window.HeadlessCheckout&&typeof window.HeadlessCheckout.checkout==='function'){hide();window.HeadlessCheckout.checkout();var w=0,done=false;var fin=function(){if(done)return;done=true;post('opened')};
 /* the checkout frame fills the screen with nothing of the store page around it: every box that holds it loses its backdrop, rounding, offset and slide */
 var flat=function(f){var e=f.parentElement;while(e&&e!==document.body){e.style.setProperty('background','transparent','important');e.style.setProperty('transform','none','important');e.style.setProperty('filter','none','important');e.style.setProperty('will-change','auto','important');e.style.setProperty('contain','none','important');e.style.setProperty('backdrop-filter','none','important');e.style.setProperty('border-radius','0','important');e.style.setProperty('opacity','1','important');e.style.setProperty('visibility','hidden','important');e=e.parentElement}};
 (function seen(){var f=document.querySelector('#headless-iframe,iframe[src*="boost-ui.pickrr"]');if(f){flat(f);try{var fs=String(f.src||'');post('frame',fs.split('?')[0].split('#')[0].slice(0,120)+(fs.indexOf('?')>0?' (with query)':''))}catch(e){}/* the checkout's own back arrow takes its frame away: close our screen too, so the shopper never sees a blank page */(function gone(){var g=document.querySelector('#headless-iframe,iframe[src*="boost-ui.pickrr"]');var off=!g||!g.isConnected||getComputedStyle(g).display==='none'||g.getBoundingClientRect().height<2;if(off&&done){post('closed');return}setTimeout(gone,400)})();var t=setTimeout(fin,6000);f.addEventListener('load',function(){clearTimeout(t);setTimeout(fin,250)});try{if(f.contentDocument&&f.contentDocument.readyState==='complete'&&f.contentDocument.URL!=='about:blank'){clearTimeout(t);setTimeout(fin,250)}}catch(e){}return}
  if(w>60){fin();return}w++;setTimeout(seen,120)})();return}
 if(tries===8)ensure();if(tries===130||tries===260){var o=document.querySelector('script[src*="fastrr-boost-ui.pickrr.com"]');if(o)o.remove();ensure()}if(tries++<330)setTimeout(open,100);else{var info={tag:!!document.querySelector('script[src*="fastrr-boost-ui.pickrr.com"]'),s:window.__msS||'',f:window.__msF||0,hc:typeof window.HeadlessCheckout,p:location.pathname,rs:document.readyState,on:navigator.onLine};var t0=Date.now();var urls={probe:'https://fastrr-boost-ui.pickrr.com/assets/js/channels/shopify.js?probe='+t0,cdn:'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/favicon.png?probe='+t0,g204:'https://www.gstatic.com/generate_204'};var left=3;var one=function(k){try{fetch(urls[k],{mode:'no-cors',cache:'no-store'}).then(function(){info[k]='reachable '+(Date.now()-t0)+'ms';if(!--left)post('error','checkout did not load '+JSON.stringify(info))},function(e){info[k]='blocked: '+String(e&&e.message||e).slice(0,50)+' '+(Date.now()-t0)+'ms';if(!--left)post('error','checkout did not load '+JSON.stringify(info))})}catch(e){info[k]='threw';if(!--left)post('error','checkout did not load '+JSON.stringify(info))}};one('probe');one('cdn');one('g204')}}
if(sessionStorage.getItem('msGo')==='${rid}'){sessionStorage.removeItem('msGo');open();return}
/* re-check every item against the live product first: a saved variant id can go stale when the store edits a product */
function fix(it){if(!it.h)return Promise.resolve({id:it.id,quantity:it.quantity});
 return fetch('/products/'+it.h+'.js',{credentials:'omit',headers:{'Accept':'application/json'}}).then(function(r){return r.ok?r.json():null}).then(function(p){var vs=(p&&p.variants)||[];if(!vs.length)return {id:it.id,quantity:it.quantity};
  /* the shopper's own size or colour, never another one: sold out means sold out; only a product with one option can take its new id */
  var same=vs.filter(function(v){return v.id===it.id})[0];if(same){if(same.available)return {id:same.id,quantity:it.quantity};throw new Error('SOLDOUT:'+(p.title||''))}
  if(vs.length===1){if(vs[0].available)return {id:vs[0].id,quantity:it.quantity};throw new Error('SOLDOUT:'+(p.title||''))}
  return {id:it.id,quantity:it.quantity}}).catch(function(e){if(String(e&&e.message).indexOf('SOLDOUT:')===0)throw e;return {id:it.id,quantity:it.quantity}})}
var SIG=${sig};
/* the item checks and emptying the store cart run side by side, and the add's own answer gives the count, to save round trips */
function full(){return Promise.all([Promise.all(items.map(fix)),fetch('/cart/clear.js',{method:'POST',credentials:'same-origin',headers:{'Accept':'application/json'}})]).then(function(rs){items=rs[0];
 return fetch('/cart/add.js',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({items:items})})})
.then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error((j&&(j.description||j.message))||('add '+r.status));var n=0;((j&&j.items)||[]).forEach(function(i){n+=i.quantity||0});return {item_count:n}})})
/* a code from the app (first app order): put it on the store cart before the checkout reads the cart.
   Tried up to 3 times; if the cart still doesn't show it as applied, stop with a clear error rather than
   opening a checkout at a higher price than the app showed. */
.then(function(c){var dc=${JSON.stringify(dc)};if(!dc||!c||!c.item_count)return c;
 var H={'Content-Type':'application/json','Accept':'application/json'};
 function once(){return fetch('/cart/update.js',{method:'POST',credentials:'same-origin',headers:H,body:JSON.stringify({discount:dc})}).then(function(){return fetch('/discount/'+encodeURIComponent(dc)+'?redirect=%2Fcart.js',{credentials:'same-origin',headers:{'Accept':'application/json'}})}).then(function(){return fetch('/cart.js',{credentials:'same-origin',headers:{'Accept':'application/json'}})}).then(function(r){return r.json()})}
 function ok(c2){return !!(c2&&(c2.discount_codes||[]).some(function(x){return x&&x.applicable&&String(x.code||dc).toUpperCase()===dc}))}
 function attempt(n){return once().then(function(c2){try{post('disc',JSON.stringify({try:n,codes:((c2&&c2.discount_codes)||[]).map(function(x){return {ok:!!x.applicable}}),total:c2&&c2.total_price}))}catch(e){}
   if(ok(c2))return c2;if(n<3)return new Promise(function(r){setTimeout(r,600*n)}).then(function(){return attempt(n+1)});throw new Error('DISCOUNT')},
  function(e){if(n<3)return new Promise(function(r){setTimeout(r,600*n)}).then(function(){return attempt(n+1)});throw new Error('DISCOUNT')})}
 return attempt(1)})
.then(function(c){if(!c||!c.item_count)throw new Error('The items did not reach the cart');post('cart',String(c.item_count));
 ${prep ? `window.__msPrep=SIG;post('prepped',String(c.item_count))})
.catch(function(e){window.__msPrep=null;window.__msPrepSig=null;post('preperr',String(e&&e.message||e))})}
window.__msPrepP=full();` : `/* open straight away on this page, the same way the store's own Buy now does (add to cart, then open the checkout); no page reload */
 open()})
.catch(function(e){post('error',String(e&&e.message||e))})}
/* a cart already put there while the shopper looked at it: open at once; a prep still running is waited for first */
var go=function(){if(window.__msPrep===SIG){post('cart','prepped');open();return}full()};
(window.__msPrepP||Promise.resolve()).then(go,go);`}
})();true;`;
}

// Runs before the warm store page draws anything: the page stays blank white, and
// only the checkout's own frame (added later) is ever shown in the checkout screen.
// Everything else the store page adds, such as a chat bubble or a pop-up, is taken
// out of the page, wherever it is attached.
export const BLANK_SCRIPT = `(function(){if(location.hostname!==${JSON.stringify(DOMAIN)})return;var st=document.createElement('style');st.id='msBlank';st.textContent='html{background:#fff!important}body{visibility:hidden!important;background:#fff!important}body *{visibility:hidden!important}#headless-iframe,iframe[src*="boost-ui.pickrr"]{visibility:visible!important}html>*:not(head):not(body){display:none!important}body>*:not(:has(#headless-iframe)):not(:has(iframe[src*="boost-ui.pickrr"])):not(#headless-iframe):not(iframe[src*="boost-ui.pickrr"]){display:none!important}';(document.head||document.documentElement).appendChild(st)})();true;`;

// The order confirmation, on the store's own checkout only (any other site could
// put the same words in its address).
export function isOrderDone(url: string): boolean {
  if (!isCheckoutHost(url)) return false;
  return /\/thank[_-]?you|\/orders\/[0-9a-f]{8,}|order[-_]?(success|confirmed|placed)/i.test(url.replace(/^https:\/\/[^/?#]+/i, ''));
}


// Runs once the warm page has loaded: makes sure the checkout script is there,
// so a later tap on Buy now opens it straight away.
export const WARM_SCRIPT = `(function(){if(location.hostname!==${JSON.stringify(DOMAIN)})return;
['https://fastrr-boost-ui.pickrr.com'].forEach(function(h){if(document.querySelector('link[rel=preconnect][href="'+h+'"]'))return;var p=document.createElement('link');p.rel='preconnect';p.href=h;p.crossOrigin='anonymous';document.head.appendChild(p)});
setTimeout(function(){if(window.HeadlessCheckout)return;
if(!document.getElementById('sellerDomain')){var a=document.createElement('input');a.type='hidden';a.id='sellerDomain';a.value=${JSON.stringify(SELLER)};document.body.appendChild(a);
var b=document.createElement('input');b.type='hidden';b.id='template';b.value='rz';document.body.appendChild(b)}
window.checkoutBuyer=window.checkoutBuyer||'https://fastrr-boost-ui.pickrr.com/';
if(!document.querySelector('script[src*="fastrr-boost-ui.pickrr.com"]')){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fastrr-boost-ui.pickrr.com/assets/styles/shopify.css';document.head.appendChild(l);
var s=document.createElement('script');s.src='https://fastrr-boost-ui.pickrr.com/assets/js/channels/shopify.js';window.__msS='added';s.onload=function(){window.__msS='loaded'};s.onerror=function(){window.__msS='failed'};document.head.appendChild(s)}},300)})();true;`;
