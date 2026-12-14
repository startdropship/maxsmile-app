import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Dimensions, Easing, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { APP_SCHEMES, type CheckoutLine, checkoutScript, isOrderDone, STORE, WARM_HANDLE, WARM_SCRIPT } from '../lib/checkout';

export type { CheckoutLine };

const W = Dimensions.get('window').width;
const WARM_URL = `${STORE}/products/${WARM_HANDLE}`;

// The checkout screen is loaded in the background as soon as the app opens,
// so tapping Buy now only adds the items and opens it. It slides in from the
// right like any other screen in the app, and the store's web page behind the
// checkout is never shown.
export default function CheckoutSheet({
  lines,
  warm,
  onClose,
  onDone,
}: {
  lines: CheckoutLine[] | null;
  warm: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof WebView>>(null);
  const x = useRef(new Animated.Value(W)).current;
  const [state, setState] = useState<'idle' | 'loading' | 'opened' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [pageReady, setPageReady] = useState(false);
  const [key, setKey] = useState(0);
  const run = useRef(0);
  const pending = useRef<CheckoutLine[] | null>(null);
  const active = useRef<CheckoutLine[] | null>(null);

  const start = useCallback((ls: CheckoutLine[]) => {
    run.current += 1;
    active.current = ls;
    setState('loading');
    setErr('');
    ref.current?.injectJavaScript(checkoutScript(ls, run.current));
  }, []);

  // open or close
  useEffect(() => {
    if (lines) {
      Animated.timing(x, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      if (pageReady) start(lines);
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
    ref.current?.injectJavaScript(WARM_SCRIPT);
    setPageReady(true);
    if (pending.current) {
      const ls = pending.current;
      pending.current = null;
      start(ls);
    } else if (active.current) {
      // the cart page loaded after the items were added: open the checkout there
      ref.current?.injectJavaScript(checkoutScript(active.current, run.current));
    }
  }, [start]);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let m: { t?: string; d?: string };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.t === 'opened') {
      active.current = null;
      setState('opened');
    } else if (m.t === 'error') {
      active.current = null;
      setState('error');
      setErr(String(m.d || '').slice(0, 160));
    }
  }, []);

  const onShouldStart = useCallback(
    (req: ShouldStartLoadRequest) => {
      const url = req.url || '';
      if (req.isTopFrame !== false && isOrderDone(url)) {
        onDone();
        return false;
      }
      if (url.startsWith('about:') || url.startsWith('https://') || url.startsWith('blob:') || url.startsWith('data:')) return true;
      if (APP_SCHEMES.test(url)) {
        Linking.openURL(url).catch(() => {});
        return false;
      }
      return false;
    },
    [onDone],
  );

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
        <Text style={s.secure}>Secure payment</Text>
      </View>
      <WebView
        key={key}
        ref={ref}
        source={{ uri: WARM_URL }}
        onLoadEnd={onLoadEnd}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStart}
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        setSupportMultipleWindows={false}
        cacheEnabled
        style={s.web}
      />
      {lines && state !== 'opened' && state !== 'error' && (
        <View style={s.cover} pointerEvents="none">
          <View style={s.sk1} />
          <View style={s.sk2} />
          <View style={s.sk3} />
          <View style={s.sk2} />
          <View style={s.spin}>
            <ActivityIndicator color="#18141d" />
            <Text style={s.coverT}>Getting your order ready</Text>
          </View>
        </View>
      )}
      {lines && state === 'error' && (
        <View style={s.cover}>
          <View style={s.errBox}>
            <Text style={s.errT}>Checkout didn't open</Text>
            <Text style={s.errD}>Check your internet and try again.{err ? `\n${err}` : ''}</Text>
            <Pressable accessibilityRole="button" onPress={() => lines && start(lines)} style={s.btn}>
              <Text style={s.btnT}>Try again</Text>
            </Pressable>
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
  head: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#e4dde0' },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backT: { fontSize: 34, lineHeight: 36, color: '#18141d', marginTop: -4 },
  title: { flex: 1, fontSize: 17, fontWeight: '700', color: '#18141d' },
  secure: { fontSize: 12.5, fontWeight: '600', color: '#1f7a55', marginRight: 8 },
  web: { flex: 1, backgroundColor: '#fff' },
  cover: { position: 'absolute', left: 0, right: 0, bottom: 0, top: 96, backgroundColor: '#fff', padding: 20 },
  sk1: { height: 22, width: '55%', borderRadius: 6, backgroundColor: '#f1ecef', marginBottom: 18 },
  sk2: { height: 64, borderRadius: 12, backgroundColor: '#f6f2f4', marginBottom: 12 },
  sk3: { height: 120, borderRadius: 12, backgroundColor: '#f6f2f4', marginBottom: 12 },
  spin: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18, gap: 10 },
  coverT: { fontSize: 14, color: '#5c5563' },
  errBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errT: { fontSize: 17, fontWeight: '700', color: '#18141d', textAlign: 'center' },
  errD: { marginTop: 6, fontSize: 13.5, color: '#5c5563', textAlign: 'center' },
  btn: { marginTop: 20, backgroundColor: '#18141d', paddingHorizontal: 28, paddingVertical: 13, borderRadius: 12 },
  btnT: { color: '#fff', fontSize: 15, fontWeight: '700' },
  btn2: { marginTop: 10, paddingHorizontal: 22, paddingVertical: 10 },
  btn2T: { color: '#18141d', fontSize: 14.5, fontWeight: '600' },
});
