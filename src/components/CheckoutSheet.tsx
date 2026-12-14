import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { APP_SCHEMES, type CheckoutLine, checkoutScript, isOrderDone, STORE } from '../lib/checkout';

export type { CheckoutLine };

export default function CheckoutSheet({
  lines,
  handle,
  onClose,
  onDone,
}: {
  lines: CheckoutLine[] | null;
  handle?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof WebView>>(null);
  const [state, setState] = useState<'loading' | 'cart' | 'opened' | 'error'>('loading');
  const [err, setErr] = useState('');
  const injected = useRef(false);

  const startUrl = useMemo(() => {
    const h = (handle || '').replace(/[^a-z0-9-]/gi, '');
    return h ? `${STORE}/products/${h}` : `${STORE}/cart`;
  }, [handle]);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let m: { t?: string; d?: string };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.t === 'cart') setState('cart');
    else if (m.t === 'opened') setState('opened');
    else if (m.t === 'error') {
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

  const onLoadEnd = useCallback(() => {
    if (injected.current || !lines) return;
    injected.current = true;
    ref.current?.injectJavaScript(checkoutScript(lines));
  }, [lines]);

  return (
    <Modal visible={!!lines} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[s.root, { paddingTop: insets.top }]}>
        <View style={s.head}>
          <Text style={s.title}>Secure checkout</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close checkout" onPress={onClose} hitSlop={12} style={s.close}>
            <Text style={s.closeT}>Close</Text>
          </Pressable>
        </View>
        {lines && (
          <WebView
            ref={ref}
            source={{ uri: startUrl }}
            onLoadEnd={onLoadEnd}
            onMessage={onMessage}
            onShouldStartLoadWithRequest={onShouldStart}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            setSupportMultipleWindows={false}
            style={s.web}
          />
        )}
        {state !== 'opened' && state !== 'error' && (
          <View style={s.cover} pointerEvents="none">
            <ActivityIndicator size="large" color="#ca0914" />
            <Text style={s.coverT}>Opening checkout</Text>
          </View>
        )}
        {state === 'error' && (
          <View style={s.cover}>
            <Text style={s.errT}>Checkout couldn't open just now.</Text>
            {!!err && <Text style={s.errD}>{err}</Text>}
            <Pressable accessibilityRole="button" onPress={onClose} style={s.btn}>
              <Text style={s.btnT}>Back to cart</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  head: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#e4dde0' },
  title: { fontSize: 16, fontWeight: '700', color: '#18141d' },
  close: { position: 'absolute', right: 14, top: 12 },
  closeT: { fontSize: 15, color: '#ca0914', fontWeight: '600' },
  web: { flex: 1 },
  cover: { ...StyleSheet.absoluteFill, top: 96, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', padding: 24 },
  coverT: { marginTop: 12, fontSize: 15, color: '#5c5563' },
  errT: { fontSize: 16, fontWeight: '700', color: '#18141d', textAlign: 'center' },
  errD: { marginTop: 6, fontSize: 13, color: '#5c5563', textAlign: 'center' },
  btn: { marginTop: 18, backgroundColor: '#ca0914', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 10 },
  btnT: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
