import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import store from '../../stores/active';

// The shopper's real orders come from the store's own customer account
// (Shopify customer accounts, sign-in with a one-time code). It opens inside
// the app; nothing here stores a password or a token.
const ACCOUNT = ((store as { account?: { url?: string } }).account?.url || `https://account.${store.domain}`).replace(/\/$/, '');
const INSIDE = [store.domain, `www.${store.domain}`, hostOf(ACCOUNT), 'shopify.com', 'accounts.shopify.com'];

function hostOf(url: string): string {
  const m = /^https:\/\/([^/?#]+)/i.exec(url);
  return m ? m[1].toLowerCase() : '';
}

export function accountUrl(path: string): string {
  const p = /^\/[a-z0-9/_-]{0,40}$/i.test(path) ? path : '/orders';
  return ACCOUNT + p;
}

export default function AccountSheet({ path, onClose }: { path: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof WebView>>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const onShouldStart = useCallback((req: ShouldStartLoadRequest) => {
    const url = req.url || '';
    if (url.startsWith('about:') || url.startsWith('data:') || url.startsWith('blob:')) return true;
    const h = hostOf(url);
    if (h && INSIDE.some((d) => h === d || h.endsWith('.shopify.com') || h.endsWith('.myshopify.com'))) return true;
    // courier tracking pages, WhatsApp, phone and mail open outside the app
    if (/^(https:\/\/|whatsapp:\/\/|tel:|mailto:)/.test(url)) Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <Modal visible={!!path} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={onClose}>
      <View style={[s.root, { paddingTop: Platform.OS === 'ios' ? 0 : insets.top }]}>
        <View style={s.head}>
          <Text style={s.title}>My orders</Text>
          <Pressable onPress={onClose} hitSlop={12} style={s.close} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={s.closeT}>Done</Text>
          </Pressable>
        </View>
        {path ? (
          <WebView
            key={path}
            ref={ref}
            source={{ uri: accountUrl(path) }}
            onShouldStartLoadWithRequest={onShouldStart}
            onLoadStart={() => setFailed(false)}
            onLoadEnd={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            domStorageEnabled
            javaScriptEnabled
            setSupportMultipleWindows={false}
            textZoom={100}
            style={s.web}
          />
        ) : null}
        {loading && !failed ? (
          <View style={s.cover} pointerEvents="none">
            <ActivityIndicator size="large" color="#ca0914" />
          </View>
        ) : null}
        {failed ? (
          <View style={s.cover}>
            <Text style={s.errT}>Your orders didn't load</Text>
            <Text style={s.errD}>Check your internet and try again.</Text>
            <Pressable
              style={s.btn}
              onPress={() => {
                setFailed(false);
                setLoading(true);
                ref.current?.reload();
              }}
            >
              <Text style={s.btnT}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  head: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e6e0db' },
  title: { fontSize: 16, fontWeight: '700', color: '#18141d' },
  close: { position: 'absolute', right: 16, height: 44, justifyContent: 'center' },
  closeT: { fontSize: 15, fontWeight: '700', color: '#ca0914' },
  web: { flex: 1 },
  cover: { ...StyleSheet.absoluteFill, top: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', padding: 24 },
  errT: { fontSize: 16, fontWeight: '700', color: '#18141d', marginBottom: 6 },
  errD: { fontSize: 14, color: '#5f5866', textAlign: 'center', marginBottom: 16 },
  btn: { backgroundColor: '#ca0914', borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 },
  btnT: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
