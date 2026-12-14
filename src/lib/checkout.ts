// Builds the script that hands the app's cart to the store's own hosted checkout.
// Holds the checkout script's web address only; none of it is shown to shoppers.
export type CheckoutLine = { id: number; quantity: number };

import store from '../../stores/active';

const DOMAIN = store.domain;
const SELLER = store.checkout.sellerDomain;
export const STORE = `https://${DOMAIN}`;

// Hosts the checkout may load as full pages: the store itself and the hosted
// checkout (Shiprocket Fastrr, served from pickrr.com and shiprocket.in) with
// its payment pages. Any other https page also stays in the sheet, because
// card and bank pages vary; app links (UPI apps, WhatsApp) open outside.
export const APP_SCHEMES = /^(upi|phonepe|paytmmp|tez|gpay|credpay|bhim|whatsapp|intent|tel|mailto):/i;

export const WARM_HANDLE = store.checkout.warmProduct;

export function checkoutScript(lines: CheckoutLine[], run = 1): string {
  const safe = lines
    .filter((l) => Number.isSafeInteger(l.id) && l.id > 0 && Number.isInteger(l.quantity) && l.quantity > 0)
    .slice(0, 50)
    .map((l) => ({ id: l.id, quantity: Math.min(l.quantity, 10) }));
  const rid = Number.isSafeInteger(run) ? run : 1;
  return `(function(){if(window.__msco===${rid})return;window.__msco=${rid};
var post=function(t,d){try{window.ReactNativeWebView.postMessage(JSON.stringify({t:t,d:d||''}))}catch(e){}};
if(location.hostname!==${JSON.stringify(DOMAIN)}){return}
var items=${JSON.stringify(safe)};
function ensure(){if(window.HeadlessCheckout&&window.HeadlessCheckout.checkout)return;
 if(!document.getElementById('sellerDomain')){var a=document.createElement('input');a.type='hidden';a.id='sellerDomain';a.value=${JSON.stringify(SELLER)};document.body.appendChild(a);
  var b=document.createElement('input');b.type='hidden';b.id='template';b.value='rz';document.body.appendChild(b)}
 window.checkoutBuyer=window.checkoutBuyer||'https://fastrr-boost-ui.pickrr.com/';
 if(!document.querySelector('script[src*="fastrr-boost-ui.pickrr.com"]')){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fastrr-boost-ui.pickrr.com/assets/styles/shopify.css';document.head.appendChild(l);
  var s=document.createElement('script');s.src='https://fastrr-boost-ui.pickrr.com/assets/js/channels/shopify.js';document.head.appendChild(s)}}
function hide(){if(document.getElementById('msHide'))return;var st=document.createElement('style');st.id='msHide';st.textContent='html,body{background:#fff!important}body *{visibility:hidden!important}iframe{visibility:visible!important}';document.head.appendChild(st)}
var tries=0;function open(){if(window.HeadlessCheckout&&typeof window.HeadlessCheckout.checkout==='function'){hide();window.HeadlessCheckout.checkout();var w=0;(function seen(){if(document.querySelector('iframe[src*="pickrr"],iframe[src*="shiprocket"],iframe[src*="boost-ui"]')||w>24){post('opened');return}w++;setTimeout(seen,120)})();return}
 if(tries===8)ensure();if(tries++<120)setTimeout(open,100);else post('error','checkout did not load')}
if(sessionStorage.getItem('msGo')==='${rid}'){sessionStorage.removeItem('msGo');open();return}
fetch('/cart/clear.js',{method:'POST',credentials:'same-origin',headers:{'Accept':'application/json'}})
.then(function(){return fetch('/cart/add.js',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({items:items})})})
.then(function(r){if(!r.ok)return r.json().then(function(j){throw new Error((j&&(j.description||j.message))||('add '+r.status))});return fetch('/cart.js',{credentials:'same-origin',headers:{'Accept':'application/json'}})})
.then(function(r){return r.json()}).then(function(c){if(!c||!c.item_count)throw new Error('The items did not reach the cart');post('cart',String(c.item_count));
 /* reload so the store's checkout starts from the cart that now holds the items, not the empty one it saw when the page first loaded */
 sessionStorage.setItem('msGo','${rid}');location.replace('/cart')})
.catch(function(e){post('error',String(e&&e.message||e))});
})();true;`;
}

export function isOrderDone(url: string): boolean {
  return /\/thank[_-]?you|\/orders\/[0-9a-f]{8,}|order[-_]?(success|confirmed|placed)/i.test(url);
}


// Runs once the warm page has loaded: makes sure the checkout script is there,
// so a later tap on Buy now opens it straight away.
export const WARM_SCRIPT = `(function(){if(location.hostname!==${JSON.stringify(DOMAIN)})return;setTimeout(function(){if(window.HeadlessCheckout)return;
if(!document.getElementById('sellerDomain')){var a=document.createElement('input');a.type='hidden';a.id='sellerDomain';a.value=${JSON.stringify(SELLER)};document.body.appendChild(a);
var b=document.createElement('input');b.type='hidden';b.id='template';b.value='rz';document.body.appendChild(b)}
window.checkoutBuyer=window.checkoutBuyer||'https://fastrr-boost-ui.pickrr.com/';
if(!document.querySelector('script[src*="fastrr-boost-ui.pickrr.com"]')){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fastrr-boost-ui.pickrr.com/assets/styles/shopify.css';document.head.appendChild(l);
var s=document.createElement('script');s.src='https://fastrr-boost-ui.pickrr.com/assets/js/channels/shopify.js';document.head.appendChild(s)}},1500)})();true;`;
