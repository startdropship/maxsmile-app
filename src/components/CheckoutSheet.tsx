import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Dimensions, Easing, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest, WebViewNavigation } from 'react-native-webview/lib/WebViewTypes';

import { reportError } from '../lib/report';
import { track, trackPurchase } from '../lib/analytics';
import { APP_SCHEMES, appLink, BLANK_SCRIPT, type CheckoutLine, checkoutScript, hostOf, isOrderDone, isPaymentPage, STORE, WARM_HANDLE, WARM_SCRIPT } from '../lib/checkout';

export type { CheckoutLine };

// Plain words for the shopper; the raw store error is never shown.
export function friendlyError(e: string): string {
  const t = (e || '').toLowerCase();
  if (t === 'discount') return "Your ₹50 app offer couldn't be added to this order. You can try again, or continue at the full price.";
  if (t.startsWith('soldout:')) return `${e.slice(8) || 'An item in your cart'} just sold out. Remove it from your cart and try again.`;
  if (/sold out|not available|cannot find variant|out of stock|already sold/.test(t)) return 'An item in your cart is no longer available. Remove it from your cart and try again.';
  if (/did not load|network|failed to fetch|timeout|offline/.test(t)) return 'The connection is slow. Check your internet and try again.';
  return 'Something went wrong on our side. Please try again.';
}

const W = Dimensions.get('window').width;
// utm_* is copied by Shiprocket onto the order, so the dashboard can count app orders exactly.
const WARM_URL = `${STORE}/products/${WARM_HANDLE}?utm_source=maxsmile_app&utm_medium=app`;

// The checkout screen is loaded in the background as soon as the app opens,
// so tapping Buy now only adds the items and opens it. It slides in from the
// right like any other screen in the app, and the store's web page behind the
// checkout is never shown.
export default function CheckoutSheet({
  lines,
  warm,
  discount = '',
  onClose,
  onDone,
  test = '',
  prep = null,
  prepDc = '',
  summary = null,
}: {
  lines: CheckoutLine[] | null;
  /** the cart the shopper is looking at: put on the store cart out of sight, so the tap opens faster */
  prep?: CheckoutLine[] | null;
  prepDc?: string;
  /** what is being ordered, shown while the checkout opens instead of an empty screen */
  summary?: { n: string; q: number; p: number; i?: string }[] | null;
  warm: boolean;
  discount?: string;
  onClose: () => void;
  onDone: () => void;
  /** phone check only (Expo Go): 'stall' hides the checkout so it never opens; 'upi' opens a UPI link after it has opened */
  test?: '' | 'stall' | 'upi';
}) {
  const insets = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof WebView>>(null);
  const x = useRef(new Animated.Value(W)).current;
  const [state, setState] = useState<'idle' | 'loading' | 'opened' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [pageReady, setPageReady] = useState(false);
  const [key, setKey] = useState(0);
  const run = useRef(0);
  // Open time, for the phone check's log only: from the tap to each step ([cotime] lines).
  const t0 = useRef(0);
  const mark = (step: string) => {
    if (t0.current) console.log(`[cotime] ${step} ${Date.now() - t0.current}ms`);
  };
  const pending = useRef<CheckoutLine[] | null>(null);
  const active = useRef<CheckoutLine[] | null>(null);
  // The site the sheet shows (in the header), and whether it is the store's checkout or a
  // known payment company, which may open a payment app straight away.
  const [host, setHost] = useState(hostOf(WARM_URL));
  const hostNow = useRef(host);
  const payPage = useRef(true);
  const asking = useRef(false);
  const onTop = useCallback((url: string) => {
    if (!url.startsWith('https://')) return;
    payPage.current = isPaymentPage(url);
    hostNow.current = hostOf(url);
    setHost(hostNow.current);
  }, []);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // the first-order code can arrive after the first render, so the scripts read it from here
  const failed = useRef(false);
  // load the hidden store page again (after it failed) and open the checkout once it is ready
  const reload = useCallback((ls: CheckoutLine[]) => {
    failed.current = false;
    pending.current = ls;
    setState('loading');
    setErr('');
    setPageReady(false);
    setKey((k) => k + 1);
  }, []);
  const testRef = useRef(test);
  testRef.current = test;
  const disc = useRef(discount);
  // Set when the shopper chooses to go on without the app offer after it failed to apply.
  const noDisc = useRef(false);
  // One automatic fresh page when the checkout script can't load at all (seen on a cold app start).
  const autoRe = useRef(false);
  disc.current = noDisc.current ? '' : discount;
  const start = useCallback((ls: CheckoutLine[]) => {
    run.current += 1;
    active.current = ls;
    mark(disc.current ? 'code given' : 'no code given');
    setState('loading');
    setErr('');
    if (testRef.current === 'stall') ref.current?.injectJavaScript(`try{Object.defineProperty(window,'HeadlessCheckout',{configurable:false,get:function(){return undefined},set:function(){}})}catch(e){}true;`);
    ref.current?.injectJavaScript(checkoutScript(ls, run.current, disc.current));
  }, []);

  // While the shopper looks at the cart (and the sheet is closed), the items and the code are put
  // on the store cart in the hidden page, so the tap only has to open the checkout. Nothing is
  // opened at the checkout company, so no checkout is started or counted there.
  useEffect(() => {
    if (!prep || !prep.length || lines || !pageReady || failed.current) return;
    const t = setTimeout(() => {
      if (!active.current && !pending.current) ref.current?.injectJavaScript(checkoutScript(prep, 0, prepDc, 'prep'));
    }, 700);
    return () => clearTimeout(t);
  }, [prep, prepDc, pageReady, lines]);

  // If the checkout has not opened 40 seconds after the tap (a page or connection that
  // never answers), show the error card with Try again instead of a spinner that never ends.
  useEffect(() => {
    if (!lines || state !== 'loading') return;
    const t = setTimeout(() => {
      mark('timeout');
      reportError('checkout_timeout');
      track('checkout_failed', { reason: 'timeout' });
      active.current = null;
      setState('error');
      setErr('did not load: timeout');
    }, 40000);
    return () => clearTimeout(t);
  }, [lines, state]);

  // open or close
  useEffect(() => {
    if (lines) {
      t0.current = Date.now();
      noDisc.current = false;
      autoRe.current = false;
      disc.current = discount;
      mark(pageReady ? 'tap (page ready)' : 'tap (page still loading)');
      Animated.timing(x, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      if (failed.current) reload(lines);
      else if (pageReady) start(lines);
      else pending.current = lines;
    } else {
      Animated.timing(x, { toValue: W, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
        active.current = null;
        // A checkout that was opened (or failed) leaves its window and hidden page behind,
        // so a second Buy now could show nothing. Load a fresh page in the background now;
        // it is ready again long before the next tap, and a tap before then waits for it.
        if (state === 'error' || state === 'opened' || state === 'loading') {
          setPageReady(false);
          setKey((k) => k + 1);
        }
        if (state !== 'idle') setState('idle');
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines]);

  const onLoadEnd = useCallback(() => {
    if (failed.current) return;
    mark('page ready');
    ref.current?.injectJavaScript(WARM_SCRIPT);
    setPageReady(true);
    if (pending.current) {
      const ls = pending.current;
      pending.current = null;
      start(ls);
    } else if (active.current) {
      // the cart page loaded after the items were added: open the checkout there
      ref.current?.injectJavaScript(checkoutScript(active.current, run.current, disc.current));
    }
  }, [start]);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let m: { t?: string; d?: string };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.t === 'cart') mark(m.d === 'prepped' ? 'items were already in cart' : 'items in cart');
    else if (m.t === 'prepped' || m.t === 'preperr') console.log(`[cotime] ${m.t} ${String(m.d || '').slice(0, 80)}`);
    else if (m.t === 'sfail') {
      if (!autoRe.current && active.current) {
        autoRe.current = true;
        mark('checkout script failed, fresh page');
        reload(active.current);
      }
    } else if (m.t === 'frame') mark('frame ' + String(m.d || '').slice(0, 140));
      else if (m.t === 'disc') mark('code on cart ' + String(m.d || '').slice(0, 120));
    else if (m.t === 'opened') {
      mark('checkout shown');
      if (testRef.current === 'upi') setTimeout(() => ref.current?.injectJavaScript(`location.href='intent://pay?pa=test@upi&pn=Test&am=1#Intent;scheme=upi;package=com.phonepe.app;end';true;`), 1500);
      t0.current = 0;
      active.current = null;
      setState('opened');
    } else if (m.t === 'closed') {
      // the checkout's own back arrow was pressed: go back to the cart
      onCloseRef.current();
    } else if (m.t === 'error') {
      mark('error ' + String(m.d || '').slice(0, 300));
      reportError('checkout_error');
      track('checkout_failed', { reason: 'error' });
      t0.current = 0;
      // shown in the phone's log only, to find the cause; the shopper sees plain words
      console.warn('[checkout] ' + String(m.d || '').slice(0, 300));
      active.current = null;
      setState('error');
      setErr(String(m.d || '').slice(0, 160));
    }
  }, []);

  // Opens a payment app; says so when the phone has none that can take the link.
  const openApp = useCallback((url: string) => {
    const link = appLink(url);
    const fail = () =>
      Alert.alert('No app found', /^(upi|phonepe|paytmmp|tez|gpay|credpay|bhim):/i.test(link || url) ? 'No UPI app on this phone could open this payment. Choose another way to pay.' : "This phone couldn't open that link.");
    if (!link) return fail();
    Linking.openURL(link).catch(fail);
  }, []);

  const onShouldStart = useCallback(
    (req: ShouldStartLoadRequest) => {
      const url = req.url || '';
      if (req.isTopFrame !== false && isOrderDone(url)) {
        trackPurchase((/\/orders\/([0-9a-f]{8,})|[?&](?:order|order_id|oid)=([\w-]{3,40})/i.exec(url) || [])[1] || (/[?&](?:order|order_id|oid)=([\w-]{3,40})/i.exec(url) || [])[1] || '');
        onDone();
        return false;
      }
      if (url.startsWith('https://')) {
        if (req.isTopFrame !== false) onTop(url);
        return true;
      }
      if (url.startsWith('about:') || url.startsWith('blob:') || url.startsWith('data:')) return true;
      if (APP_SCHEMES.test(url)) {
        if (payPage.current) {
          openApp(url);
        } else if (!asking.current) {
          // Any other site asks first, so it cannot start a payment app by itself.
          asking.current = true;
          const app = /^upi:/i.test(url) ? 'your UPI app' : /^(tel|mailto):/i.test(url) ? 'this link' : 'another app';
          Alert.alert('Open ' + app + '?', `${hostNow.current || 'This page'} wants to open ${app}. Only continue if you started this payment.`, [
            { text: 'Cancel', style: 'cancel', onPress: () => (asking.current = false) },
            {
              text: 'Open',
              onPress: () => {
                asking.current = false;
                openApp(url);
              },
            },
          ], { cancelable: true, onDismiss: () => (asking.current = false) });
        }
        return false;
      }
      return false;
    },
    [onDone, onTop, openApp],
  );
  const onNav = useCallback((n: WebViewNavigation) => onTop(n.url || ''), [onTop]);

  if (!warm && !lines) return null;

  return (
    <Animated.View
      style={[s.root, { paddingTop: insets.top, transform: [{ translateX: x }] }]}
      pointerEvents={lines ? 'auto' : 'none'}
      accessibilityElementsHidden={!lines}
      importantForAccessibility={lines ? 'auto' : 'no-hide-descendants'}
    >
      <View style={s.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onClose} hitSlop={14} style={s.back}>
          <Text style={s.backT}>‹</Text>
        </Pressable>
        <Text style={s.title}>Checkout</Text>
        <Text style={s.secure} numberOfLines={1} ellipsizeMode="head" accessibilityLabel={host ? `Site: ${host}` : undefined}>
          {host}
        </Text>
      </View>
      <WebView
        key={key}
        ref={ref}
        source={{ uri: WARM_URL }}
        injectedJavaScriptBeforeContentLoaded={BLANK_SCRIPT}
        onLoadEnd={onLoadEnd}
        onError={() => {
          failed.current = true;
          setPageReady(false);
          if (!active.current && !pending.current) return;
          mark('page failed');
          reportError('checkout_page_failed');
          active.current = null;
          pending.current = null;
          setState('error');
          setErr('did not load: network');
        }}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStart}
        onNavigationStateChange={onNav}
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        setSupportMultipleWindows={false}
        cacheEnabled
        style={s.web}
      />
      {lines && state !== 'opened' && state !== 'error' && (
        <View style={[s.cover, { top: insets.top + 48 }]} pointerEvents="none">
          {summary && summary.length ? (
            <>
              <Text style={s.sumH}>Your order</Text>
              {summary.slice(0, 5).map((it, i) => (
                <View key={i} style={s.sumRow}>
                  {it.i ? <Image source={{ uri: it.i + (it.i.includes('?') ? '&' : '?') + 'width=120' }} style={s.sumImg} /> : <View style={s.sumImg} />}
                  <Text style={s.sumN} numberOfLines={2}>{it.n}</Text>
                  <Text style={s.sumP}>{it.q > 1 ? `${it.q} × ` : ''}₹{Number(it.p).toLocaleString('en-IN')}</Text>
                </View>
              ))}
              {summary.length > 5 && <Text style={s.coverT}>and {summary.length - 5} more</Text>}
            </>
          ) : (
            <>
              <View style={s.sk1} />
              <View style={s.sk2} />
              <View style={s.sk3} />
            </>
          )}
          <View style={s.spin}>
            <ActivityIndicator color="#18141d" />
            <Text style={s.coverT}>Opening secure checkout with your offers</Text>
          </View>
        </View>
      )}
      {lines && state === 'error' && (
        <View style={[s.cover, { top: insets.top + 48 }]}>
          <View style={s.errBox}>
            <Text style={s.errT}>Checkout didn't open</Text>
            <Text style={s.errD}>{friendlyError(err)}</Text>
            <Pressable accessibilityRole="button" onPress={() => lines && (failed.current || !pageReady ? reload(lines) : start(lines))} style={s.btn}>
              <Text style={s.btnT}>Try again</Text>
            </Pressable>
            {err === 'DISCOUNT' && (
              <Pressable accessibilityRole="button" onPress={() => { if (!lines) return; noDisc.current = true; disc.current = ''; start(lines); }} style={s.btn2}>
                <Text style={s.btn2T}>Continue without the offer</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={onClose} style={s.btn2}>
              <Text style={s.btn2T}>Back to cart</Text>
            </Pressable>
          </View>
        </View>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: '#fff' },
  head: { height: 48, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#e4dde0' },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backT: { fontSize: 34, lineHeight: 36, color: '#18141d', marginTop: -4 },
  title: { flex: 1, fontSize: 17, fontWeight: '700', color: '#18141d' },
  secure: { maxWidth: '50%', fontSize: 12.5, fontWeight: '600', color: '#5c5563', marginRight: 8 },
  web: { flex: 1, backgroundColor: '#fff' },
  cover: { position: 'absolute', left: 0, right: 0, bottom: 0, top: 96, backgroundColor: '#fff', padding: 20 },
  sk1: { height: 22, width: '55%', borderRadius: 6, backgroundColor: '#f1ecef', marginBottom: 18 },
  sk2: { height: 64, borderRadius: 12, backgroundColor: '#f6f2f4', marginBottom: 12 },
  sk3: { height: 120, borderRadius: 12, backgroundColor: '#f6f2f4', marginBottom: 12 },
  spin: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18, gap: 10 },
  coverT: { fontSize: 14, color: '#5c5563' },
  sumH: { fontSize: 17, fontWeight: '800', color: '#18141d', marginBottom: 12 },
  sumRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#ece6e9' },
  sumImg: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#f6f2f4' },
  sumN: { flex: 1, fontSize: 14, fontWeight: '600', color: '#18141d' },
  sumP: { fontSize: 14, fontWeight: '700', color: '#18141d' },
  errBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errT: { fontSize: 17, fontWeight: '700', color: '#18141d', textAlign: 'center' },
  errD: { marginTop: 6, fontSize: 13.5, color: '#5c5563', textAlign: 'center' },
  btn: { marginTop: 20, backgroundColor: '#18141d', paddingHorizontal: 28, paddingVertical: 13, borderRadius: 12 },
  btnT: { color: '#fff', fontSize: 15, fontWeight: '700' },
  btn2: { marginTop: 10, paddingHorizontal: 22, paddingVertical: 10 },
  btn2T: { color: '#18141d', fontSize: 14.5, fontWeight: '600' },
});
