import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest, WebViewNavigation } from 'react-native-webview/lib/WebViewTypes';
import store from '../../stores/active';
import { customerAuthEnabled } from '../lib/customerAuth';
import { msAuthEnabled } from '../lib/msAuth';
import Account, { TITLES, viewOf, type View_ } from './Account';

// The shopper's real orders come from the store's own customer account
// (Shopify customer accounts, sign-in with a one-time code).
// With store.json customerAccount set (Customer Account API client), the app signs the shopper
// in through Shopify's sign-in sheet and draws the orders itself (MyOrders). Without it, the
// store's account pages open in this sheet as before. Shopify's own sign-in hosts, Shop
// included, stay inside the sheet: a sign-in sent to the browser never comes back to the app.
const NATIVE = customerAuthEnabled() || msAuthEnabled();
const ACCOUNT = ((store as { account?: { url?: string } }).account?.url || `https://account.${store.domain}`).replace(/\/$/, '');
const INSIDE = [store.domain, `www.${store.domain}`, hostOf(ACCOUNT), 'shopify.com', 'accounts.shopify.com', 'shop.app'];

function hostOf(url: string): string {
  const m = /^https:\/\/([^/?#:@]+)(?::\d+)?(?=[/?#]|$)/i.exec(url);
  return m ? m[1].toLowerCase() : '';
}

// Pages that open inside the sheet: the store's own account pages and Shopify's sign-in.
export function isAccountHost(h: string): boolean {
  return !!h && (INSIDE.includes(h) || h.endsWith('.shopify.com') || h.endsWith('.myshopify.com'));
}
// The store's own pages; any other site's name shows under the title.
const OWN = [store.domain, `www.${store.domain}`, hostOf(ACCOUNT)];

export function accountUrl(path: string): string {
  const p = /^\/[a-z0-9/_-]{0,40}$/i.test(path) ? path : '/orders';
  return ACCOUNT + p;
}

export default function AccountSheet({ path, onClose, onBuyAgain, openId }: { path: string | null; onClose: () => void; onBuyAgain?: (handle: string) => void; openId?: string }) {
  const insets = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof WebView>>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [site, setSite] = useState('');
  // Account pages stack like an app: each step back returns to the page before.
  const [stack, setStack] = useState<{ v: View_; order?: string }[]>([]);
  useEffect(() => {
    setStack(path ? [{ v: viewOf(path), order: viewOf(path) === 'support' ? openId : undefined }] : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  const top = stack[stack.length - 1];
  const go = useCallback((v: View_, order?: string) => {
    setStack((st) => (v === 'home' ? [{ v: 'home' }] : [...st, { v, order }]));
  }, []);
  const back = useCallback(() => {
    if (stack.length > 1) setStack((st) => st.slice(0, -1));
    else onClose();
  }, [stack.length, onClose]);

  const onShouldStart = useCallback((req: ShouldStartLoadRequest) => {
    const url = req.url || '';
    if (url.startsWith('about:') || url.startsWith('data:') || url.startsWith('blob:')) return true;
    // frames inside a page (a captcha, say) load in place and never open anything outside the app
    if (req.isTopFrame === false) return url.startsWith('https://');
    const h = hostOf(url);
    if (isAccountHost(h)) {
      setSite(OWN.includes(h) ? '' : h);
      return true;
    }
    // courier tracking pages, WhatsApp, phone and mail open outside the app
    if (/^(https:\/\/|whatsapp:\/\/|tel:|mailto:)/.test(url)) Linking.openURL(url).catch(() => {});
    return false;
  }, []);
  const onNav = useCallback((n: WebViewNavigation) => {
    const h = hostOf(n.url || '');
    if (h) setSite(OWN.includes(h) ? '' : h);
  }, []);

  return (
    <Modal visible={!!path} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} statusBarTranslucent onRequestClose={NATIVE ? back : onClose}>
      <View style={[s.root, { paddingTop: Platform.OS === 'ios' ? 0 : insets.top }]}>
        <StatusBar style="dark" />
        <View style={s.head}>
          {NATIVE && stack.length > 1 ? (
            <Pressable onPress={back} hitSlop={12} style={s.back} accessibilityRole="button" accessibilityLabel="Back">
              <Text style={s.backT}>‹</Text>
            </Pressable>
          ) : null}
          <View style={s.titleBox}>
            <Text style={s.title}>{NATIVE && top ? TITLES[top.v] : 'My orders'}</Text>
            {site ? (
              <Text style={s.site} numberOfLines={1} ellipsizeMode="head">
                {site}
              </Text>
            ) : null}
          </View>
          <Pressable onPress={onClose} hitSlop={12} style={s.close} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={s.closeT}>Done</Text>
          </Pressable>
        </View>
        {path && NATIVE && top ? (
          <View style={s.web}>
            <Account
              key={stack.length + top.v}
              view={top.v}
              go={go}
              bottom={insets.bottom}
              onBuyAgain={onBuyAgain}
              openId={stack.length === 1 ? openId : undefined}
              supportOrder={top.order}
            />
          </View>
        ) : path ? (
          <WebView
            key={path}
            ref={ref}
            source={{ uri: accountUrl(path) }}
            onShouldStartLoadWithRequest={onShouldStart}
            onNavigationStateChange={onNav}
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
        {!NATIVE && loading && !failed ? (
          <View style={s.cover} pointerEvents="none">
            <ActivityIndicator size="large" color="#ca0914" />
          </View>
        ) : null}
        {!NATIVE && failed ? (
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
  titleBox: { alignItems: 'center', maxWidth: '62%' },
  title: { fontSize: 16, fontWeight: '700', color: '#18141d' },
  site: { fontSize: 11.5, color: '#5f5866', marginTop: 1 },
  back: { position: 'absolute', left: 8, height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  backT: { fontSize: 34, lineHeight: 38, color: '#18141d', fontWeight: '300' },
  close: { position: 'absolute', right: 16, height: 44, justifyContent: 'center' },
  closeT: { fontSize: 15, fontWeight: '700', color: '#ca0914' },
  web: { flex: 1 },
  cover: { ...StyleSheet.absoluteFill, top: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', padding: 24 },
  errT: { fontSize: 16, fontWeight: '700', color: '#18141d', marginBottom: 6 },
  errD: { fontSize: 14, color: '#5f5866', textAlign: 'center', marginBottom: 16 },
  btn: { backgroundColor: '#ca0914', borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 },
  btnT: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
