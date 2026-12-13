import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, GREEN, LINE, MUTED } from '../components/ui';
import { useAccount } from '../lib/account';
import { totals, useCart } from '../lib/cart';
import { PRODUCTS } from '../lib/catalog';
import { PREVIEW_MODE, SITE_URL } from '../lib/config';
import { useDelivery } from '../lib/delivery';
import { rupees } from '../lib/money';
import { PAYMENT_OFFERS } from '../lib/offers';
import { INK } from '../theme/contrast';

/**
 * Checkout hands the cart to the store's own checkout on maxsmile.in, the same one the website
 * uses, inside a WebView. The injected script rebuilds the cart with /cart/add.js and opens the
 * store's checkout. Nothing on the website changes. See checkout-integration.md.
 * Shopper-facing text never names the checkout provider.
 */
export function checkoutScript(items: { id: number; quantity: number }[]) {
  const payload = JSON.stringify({ items });
  return `(async function(){try{
    await fetch('/cart/clear.js',{method:'POST',credentials:'same-origin'});
    var r=await fetch('/cart/add.js',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:${JSON.stringify(payload)}});
    if(!r.ok) throw new Error('add');
    var tries=0;(function go(){ if(window.HeadlessCheckout&&window.HeadlessCheckout.checkout){window.HeadlessCheckout.checkout();} else if(tries++<40){setTimeout(go,250);} else {location.href='/checkout';} })();
    window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'cart_ready'}));
  }catch(e){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'error'}));}})();true;`;
}

export default function Checkout() {
  const { lines } = useCart();
  const items = useMemo(
    () => Object.entries(lines).map(([k, q]) => ({ id: Number(String(PRODUCTS[k]?.variantId ?? '').split('/').pop()), quantity: q })).filter((x) => x.id > 0),
    [lines],
  );
  if (Platform.OS !== 'web' && !PREVIEW_MODE && items.length) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { WebView } = require('react-native-webview') as typeof import('react-native-webview');
    return (
      <WebView
        source={{ uri: `${SITE_URL}/cart` }}
        injectedJavaScript={checkoutScript(items)}
        originWhitelist={['https://maxsmile.in', 'https://*.maxsmile.in', 'https://*.shiprocket.in', 'https://*.razorpay.com', 'https://*.cashfree.com', 'https://*.payu.in', 'upi://*', 'tez://*', 'phonepe://*', 'paytmmp://*', 'credpay://*']}
        sharedCookiesEnabled
        onShouldStartLoadWithRequest={(req) => req.url.startsWith('https://') || /^(upi|tez|phonepe|paytmmp|credpay):/.test(req.url)}
        onNavigationStateChange={(nav) => { if (/\/thank_you|\/orders\//.test(nav.url)) router.replace('/account'); }}
      />
    );
  }
  return <CheckoutPreview />;
}

/** Preview of the checkout steps, shown on web and before the store token is set. */
function CheckoutPreview() {
  const { lines, usePoints, clear } = useCart();
  const { points, firstAppOrder } = useAccount();
  const { pin, place } = useDelivery();
  const [pay, setPay] = useState<string>('upi');
  const t = totals(lines, { firstAppOrder, usePoints, balance: points });
  const payOff = t.items ? PAYMENT_OFFERS.find((o) => o.id === pay)?.off ?? 0 : 0;
  if (!t.items)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={st.h}>Your cart is empty</Text>
        <Button title="Start shopping" onPress={() => router.replace('/')} style={{ flex: 0, paddingHorizontal: 28, marginTop: 14 }} />
      </View>
    );
  const final = Math.max(0, t.total - payOff);
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 12, backgroundColor: '#f6f1ec', flexGrow: 1 }}>
      <Text style={st.lock}>Secure checkout on maxsmile.in</Text>
      <View style={st.card}>
        <Text style={st.h}>1. Mobile number</Text>
        <Text style={st.sub}>Verified with a one-time code</Text>
      </View>
      <View style={st.card}>
        <Text style={st.h}>2. Delivery address</Text>
        <Text style={st.sub}>{pin ? `${place} ${pin}` : "You add your address in the next step"}</Text>
      </View>
      <View style={st.card}>
        <Text style={st.h}>3. Payment</Text>
        {PAYMENT_OFFERS.map((o) => (
          <Pressable key={o.id} onPress={() => setPay(o.id)} style={[st.pay, pay === o.id && st.paySel]} accessibilityRole="radio" accessibilityState={{ checked: pay === o.id }}>
            <Text style={st.payT}>{o.name}</Text>
            {o.off ? <Text style={st.payOff}>{rupees(o.off)} off</Text> : <Text style={st.sub}>Extra time for verification</Text>}
          </Pressable>
        ))}
      </View>
      <View style={st.card}>
        <View style={st.row}><Text style={st.rk}>Order total</Text><Text style={st.rk}>{rupees(t.total)}</Text></View>
        {payOff ? <View style={st.row}><Text style={st.rk}>Payment offer</Text><Text style={[st.rk, { color: GREEN }]}>−{rupees(payOff)}</Text></View> : null}
        <View style={st.row}><Text style={st.tot}>To pay</Text><Text style={st.tot}>{rupees(final)}</Text></View>
      </View>
      <Text style={st.note}>This preview runs without payment. In the app, this step opens the store's own secure checkout.</Text>
      <Button title={pay === 'cod' ? 'Place order' : `Pay ${rupees(final)}`} onPress={() => { clear(); router.replace('/account'); }} style={{ flex: 0 }} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  lock: { fontSize: 13, fontWeight: '800', color: GREEN, textAlign: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 12, gap: 6 },
  h: { fontSize: 15, fontWeight: '900', color: INK },
  sub: { fontSize: 12, color: MUTED },
  pay: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: LINE, borderRadius: 10, padding: 12 },
  paySel: { borderColor: INK, borderWidth: 2 },
  payT: { fontSize: 14, fontWeight: '700', color: INK },
  payOff: { fontSize: 13, fontWeight: '800', color: GREEN },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rk: { fontSize: 14, color: INK },
  tot: { fontSize: 17, fontWeight: '900', color: INK },
  note: { fontSize: 12, color: MUTED, textAlign: 'center' },
});
