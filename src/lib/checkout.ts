// Builds the script that hands the app's cart to the store's own hosted checkout.
// Holds the checkout script's web address only; none of it is shown to shoppers.
export type CheckoutLine = { id: number; quantity: number };

export const STORE = 'https://maxsmile.in';

// Hosts the checkout may load as full pages: the store itself and the hosted
// checkout (Shiprocket Fastrr, served from pickrr.com and shiprocket.in) with
// its payment pages. Any other https page also stays in the sheet, because
// card and bank pages vary; app links (UPI apps, WhatsApp) open outside.
export const APP_SCHEMES = /^(upi|phonepe|paytmmp|tez|gpay|credpay|bhim|whatsapp|intent|tel|mailto):/i;

export function checkoutScript(lines: CheckoutLine[]): string {
  const safe = lines
    .filter((l) => Number.isSafeInteger(l.id) && l.id > 0 && Number.isInteger(l.quantity) && l.quantity > 0)
    .slice(0, 50)
    .map((l) => ({ id: l.id, quantity: Math.min(l.quantity, 10) }));
  return `(function(){if(window.__msco)return;window.__msco=1;
var post=function(t,d){try{window.ReactNativeWebView.postMessage(JSON.stringify({t:t,d:d||''}))}catch(e){}};
if(location.hostname!=='maxsmile.in'){return}
var items=${JSON.stringify(safe)};
function ensure(){if(window.HeadlessCheckout&&window.HeadlessCheckout.checkout)return;
 if(!document.getElementById('sellerDomain')){var a=document.createElement('input');a.type='hidden';a.id='sellerDomain';a.value='maxsmile.in';document.body.appendChild(a);
  var b=document.createElement('input');b.type='hidden';b.id='template';b.value='rz';document.body.appendChild(b)}
 window.checkoutBuyer=window.checkoutBuyer||'https://fastrr-boost-ui.pickrr.com/';
 if(!document.querySelector('script[src*="fastrr-boost-ui.pickrr.com"]')){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fastrr-boost-ui.pickrr.com/assets/styles/shopify.css';document.head.appendChild(l);
  var s=document.createElement('script');s.src='https://fastrr-boost-ui.pickrr.com/assets/js/channels/shopify.js';document.head.appendChild(s)}}
var tries=0;function open(){if(window.HeadlessCheckout&&typeof window.HeadlessCheckout.checkout==='function'){window.HeadlessCheckout.checkout();post('opened');return}
 if(tries===20)ensure();if(tries++<80)setTimeout(open,250);else post('error','checkout did not load')}
fetch('/cart/clear.js',{method:'POST',credentials:'same-origin',headers:{'Accept':'application/json'}})
.then(function(){return fetch('/cart/add.js',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({items:items})})})
.then(function(r){if(!r.ok)return r.json().then(function(j){throw new Error((j&&(j.description||j.message))||('add '+r.status))});post('cart');open()})
.catch(function(e){post('error',String(e&&e.message||e))});
})();true;`;
}

export function isOrderDone(url: string): boolean {
  return /\/thank[_-]?you|\/orders\/[0-9a-f]{8,}|order[-_]?(success|confirmed|placed)/i.test(url);
}

