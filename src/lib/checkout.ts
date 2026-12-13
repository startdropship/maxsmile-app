/** Script run on the store's cart page in the checkout WebView: puts the app cart
 * into the store cart and opens the store's own checkout. Only numeric variant
 * ids and quantities are sent. */
export function checkoutScript(items: { id: number; quantity: number }[]) {
  const clean = items
    .filter((x) => Number.isInteger(x.id) && x.id > 0 && Number.isInteger(x.quantity) && x.quantity > 0 && x.quantity < 100)
    .map((x) => ({ id: x.id, quantity: x.quantity }));
  const payload = JSON.stringify({ items: clean });
  return `(async function(){try{
    await fetch('/cart/clear.js',{method:'POST',credentials:'same-origin'});
    var r=await fetch('/cart/add.js',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:${JSON.stringify(payload)}});
    if(!r.ok) throw new Error('add');
    var tries=0;(function go(){ if(window.HeadlessCheckout&&window.HeadlessCheckout.checkout){window.HeadlessCheckout.checkout();} else if(tries++<40){setTimeout(go,250);} else {location.href='/checkout';} })();
    window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'cart_ready'}));
  }catch(e){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'error'}));}})();true;`;
}
