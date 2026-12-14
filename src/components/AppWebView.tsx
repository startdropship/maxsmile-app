import Constants, { ExecutionEnvironment } from 'expo-constants';
import { StatusBar, type StatusBarStyle } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import APP_HTML from '../web/appHtml';
import store from '../../stores/active';
import AccountSheet from './AccountSheet';
import CheckoutSheet, { type CheckoutLine } from './CheckoutSheet';

// The page runs inside a WebView loaded from a string. The base URL is the
// store's own domain so embedded YouTube players get a proper referrer.
const BASE_URL = `https://${store.domain}/`;

// In Expo Go (the preview you test with) a small theme switcher shows, so every
// festival and season theme can be checked. Shoppers never see it.
const PREVIEW = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

// Pages that may load inside the app: the screens themselves and the
// inline video players. Everything else opens outside (WhatsApp, the browser).
const INLINE_HOSTS = ['www.youtube-nocookie.com', 'www.youtube.com', 'youtube.com', 'www.instagram.com', 'instagram.com'];

function hostOf(url: string): string {
  const m = /^https?:\/\/([^/?#]+)/i.exec(url);
  return m ? m[1].toLowerCase() : '';
}

export default function AppWebView() {
  const insets = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof WebView>>(null);
  const [bar, setBar] = useState<StatusBarStyle>('light');
  const [ready, setReady] = useState(false);
  const [co, setCo] = useState<{ lines: CheckoutLine[] } | null>(null);
  const [warm, setWarm] = useState(false);
  const [acct, setAcct] = useState<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setWarm(true), 2500);
    return () => clearTimeout(t);
  }, [ready]);

  const injected = useMemo(
    () => `window.__INSETS=${JSON.stringify({ top: insets.top, bottom: insets.bottom })};window.__PREVIEW=${PREVIEW ? 'true' : 'false'};true;`,
    [insets.top, insets.bottom],
  );

  // Keep the page's safe areas in step if they change (rotation, etc.)
  useEffect(() => {
    ref.current?.injectJavaScript(`window.__INSETS=${JSON.stringify({ top: insets.top, bottom: insets.bottom })};typeof fit==='function'&&fit();true;`);
  }, [insets.top, insets.bottom]);

  // Android back button walks back through the app's screens.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      ref.current?.injectJavaScript(`(function(){var h=window.__back&&window.__back();window.ReactNativeWebView.postMessage(JSON.stringify({t:'backResult',handled:!!h}))})();true;`);
      return true;
    });
    return () => sub.remove();
  }, []);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let m: { t?: string; style?: string; text?: string; url?: string; handled?: boolean; lines?: CheckoutLine[]; handle?: string; path?: string };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.t === 'bar' && (m.style === 'light' || m.style === 'dark')) setBar(m.style);
    else if (m.t === 'share' && typeof m.text === 'string') Share.share({ message: m.text.slice(0, 500) }).catch(() => {});
    else if (m.t === 'open' && typeof m.url === 'string' && /^(https:\/\/|whatsapp:\/\/|tel:|mailto:)/.test(m.url)) Linking.openURL(m.url).catch(() => {});
    else if (m.t === 'backResult' && !m.handled) BackHandler.exitApp();
    else if (m.t === 'account') setAcct(typeof m.path === 'string' ? m.path : '/orders');
    else if (m.t === 'checkout' && Array.isArray(m.lines) && m.lines.length) setCo({ lines: m.lines.slice(0, 50) });
  }, []);

  // Open on a given screen from a link, e.g. ...?start=videos or ?start=search&q=juicer
  useEffect(() => {
    if (!ready) return;
    Linking.getInitialURL()
      .then((u) => {
        if (!u) return;
        const th = /[?&]theme=([a-z]{3,14})\b/.exec(u);
        if (th) ref.current?.injectJavaScript(`setTimeout(function(){try{if(TH[${JSON.stringify(th[1])}]||${JSON.stringify(th[1])}==='default'){S.theme=${JSON.stringify(th[1])};render(true)}}catch(e){}},900);true;`);
        const st = /[?&]start=([a-z]{2,12})\b/.exec(u);
        if (!st) return;
        const q = /[?&]q=([^&#]{1,40})/.exec(u);
        const qv = q ? decodeURIComponent(q[1].replace(/\+/g, ' ')).replace(/[^\w\s-]/g, '') : '';
        const vi = /[?&]v=([0-9])\b/.exec(u);
        const pk = /[?&]p=([a-z0-9]{2,30})\b/.exec(u);
        const yv = /[?&]y=([0-9]{1,4})\b/.exec(u);
        const of = /[?&]o=1\b/.test(u);
        const ht = /[?&]htab=([a-z]{2,14})\b/.exec(u);
        const pv = /[?&]pv=([0-9]{2,4})\b/.exec(u);
        const ph = /[?&]ph=([a-z0-9-]{2,120})\b/.exec(u);
        const openH = ph ? `setTimeout(function(){window.__openH&&window.__openH(${JSON.stringify(ph[1])})},400);` : '';
        const pre = (pk ? `S.prod=${JSON.stringify(pk[1])};` : '') + (ht ? `S.htab=${JSON.stringify(ht[1])};` : '') + (pv ? `S.pv=${Number(pv[1])};S.pty='';S.pn=24;` : '');
        const after = (yv ? `setTimeout(function(){var b=document.querySelector('.screen .body');if(b)b.scrollTop=${Number(yv[1])}},${ph ? 3000 : 1200});` : '') + (of ? `setTimeout(function(){var o=document.querySelector('[data-ofall]');if(o)o.click()},1600);` : '');
        const jump = after + (vi ? `setTimeout(function(){var r=document.getElementById('reel');var x=r&&r.querySelectorAll('.rl')[${vi[1]}];if(x)r.scrollTop=x.offsetTop},1500);` : '');
        ref.current?.injectJavaScript(
          `setTimeout(function(){try{${pre}${qv ? `S.sq=${JSON.stringify(qv)};` : ''}go(${JSON.stringify(st[1])},false);${openH}${jump}}catch(e){}},${qv ? 6000 : 1500});true;`,
        );
      })
      .catch(() => {});
  }, [ready]);

  const onShouldStart = useCallback((req: ShouldStartLoadRequest) => {
    const url = req.url || '';
    if (url.startsWith('about:') || url.startsWith('data:') || url === BASE_URL || url.startsWith(BASE_URL + '#')) return true;
    // iframes (the video players) load inside the page
    if (req.isTopFrame === false && INLINE_HOSTS.includes(hostOf(url))) return true;
    if (/^(https:\/\/|whatsapp:\/\/|tel:|mailto:)/.test(url)) Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <View style={s.root}>
      <StatusBar style={bar} />
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html: APP_HTML, baseUrl: BASE_URL }}
        injectedJavaScriptBeforeContentLoaded={injected}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStart}
        onLoadEnd={() => setReady(true)}
        style={s.web}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        bounces={false}
        overScrollMode="never"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        allowsBackForwardNavigationGestures={false}
        setSupportMultipleWindows={false}
        javaScriptEnabled
        domStorageEnabled
        textZoom={100}
        hideKeyboardAccessoryView
        keyboardDisplayRequiresUserAction={false}
        // iOS only: on Android this prop is a number, and the word 'normal' stops the page from opening
        {...(Platform.OS === 'ios' ? { decelerationRate: 'normal' as const } : {})}
        webviewDebuggingEnabled={__DEV__}
      />
      <CheckoutSheet
        lines={co ? co.lines : null}
        warm={warm}
        onClose={() => setCo(null)}
        onDone={() => {
          setCo(null);
          ref.current?.injectJavaScript('window.__orderDone&&window.__orderDone();true;');
        }}
      />
      <AccountSheet path={acct} onClose={() => setAcct(null)} />
      {!ready && (
        <View style={s.loading} pointerEvents="none">
          <ActivityIndicator size="large" color="#ca0914" />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f6f1ec' },
  web: { flex: 1, backgroundColor: '#f6f1ec' },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f6f1ec' },
});
