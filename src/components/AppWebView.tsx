import { BrandSplash } from './BrandSplash';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { createURL } from 'expo-linking';
import { StatusBar, type StatusBarStyle } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import APP_HTML from '../web/appHtml';
import { pageSettingsJson, useHomeSettings } from '../lib/appSettings';
import { fetchMe, fetchOrders as fetchOwnOrders, msAuthEnabled, pointsCode, releasePoints, setMeDemo, setSignInDemo } from '../lib/msAuth';
import { ordersSummary, setAccount, useAccount } from '../lib/account';
import { demoMe, demoOrders, demoState } from '../lib/orderDemo';
import store from '../../stores/active';
const FIRST_CODE = ((c) => (/^[A-Z0-9-]{4,40}$/.test(c) ? c : ''))(String((store.offers as { firstAppOrderCode?: string }).firstAppOrderCode || ''));
import AccountSheet from './AccountSheet';
import CheckoutSheet, { type CheckoutLine } from './CheckoutSheet';
import { STOREFRONT_API_VERSION, STOREFRONT_TOKEN } from '../lib/config';
import { PAGE_EVENTS, rememberCheckout, track } from '../lib/analytics';
import { afterSignIn, onPushTap } from '../lib/push';

// The page runs inside a WebView loaded from a string. The base URL is the
// store's own domain so embedded YouTube players get a proper referrer.
const BASE_URL = `https://${store.domain}/`;

// In Expo Go (the preview you test with) a small theme switcher shows, so every
// festival and season theme can be checked. Shoppers never see it.
// Audit Dec 31: the store build reported expoGoConfig too, so the Theme button and the
// test-only links (sample orders, sample account) showed in the release APK. Expo Go is now
// told apart by the link scheme it hands out (exp://); the store build uses maxsmile://.
const PREVIEW =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
  Constants.appOwnership === 'expo' ||
  (() => {
    try {
      return /^exps?:\/\//.test(createURL('/'));
    } catch {
      return false;
    }
  })();

// Pages that may load inside the app: the screens themselves and the
// inline video players. Everything else opens outside (WhatsApp, the browser).
const INLINE_HOSTS = ['www.youtube-nocookie.com', 'www.youtube.com', 'youtube.com', 'www.instagram.com', 'instagram.com'];

// Sites the shop page may ask the app to open outside it (WhatsApp chat, the store, videos).
const OPEN_HOSTS = [store.domain, `www.${store.domain}`, 'wa.me', 'api.whatsapp.com', 'www.youtube.com', 'youtube.com', 'm.youtube.com', 'www.instagram.com', 'instagram.com'];

// Only the app's own page is given this key (injected into the main frame only), and the
// page adds it to every message. Messages without it (from an embedded player's frame, say)
// are ignored.
export const BRIDGE_KEY = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

export function hostOf(url: string): string {
  const m = /^https?:\/\/([^/?#:@]+)(?::\d+)?(?=[/?#]|$)/i.exec(url);
  return m ? m[1].toLowerCase() : '';
}

// The one address the page may open a new email to: the store's support inbox. A product
// question falls back to this when the store's contact form refuses the post (its bot check).
export const SUPPORT_EMAIL = `support@${store.domain}`;
const SUPPORT_MAILTO = new RegExp(
  `^mailto:${SUPPORT_EMAIL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\?(subject|body)=[^&#]*(&(subject|body)=[^&#]*)?)?$`,
  'i',
);

// What the page may open outside the app: WhatsApp, phone, an email to the store's support
// address only (subject and body, no other recipients), or an https page on a known site.
export function canOpen(url: string): boolean {
  if (/^(whatsapp:\/\/|tel:)/i.test(url)) return true;
  if (/^mailto:/i.test(url)) return url.length <= 4000 && SUPPORT_MAILTO.test(url);
  return /^https:\/\//i.test(url) && OPEN_HOSTS.includes(hostOf(url));
}

// ?add=<handle> next to ?start=...: adds one of that store product to the cart, so an automated
// phone check can fill a cart without tapping inside the page. The handle is checked like ph=.
export function addHandleFrom(url: string): string | null {
  const m = /[?&]add=([a-z0-9-]{2,120})(?=$|[&#])/.exec(url);
  return m ? m[1] : null;
}

type BridgeMsg = { k?: string; t?: string; style?: string; text?: string; url?: string; handled?: boolean; lines?: CheckoutLine[]; handle?: string; dc?: unknown; path?: string; oid?: string; count?: number; added?: number; seen?: number; pages?: number; live?: number; oos?: number; noimg?: number; dup?: number; src?: string; done?: boolean; error?: string; d?: unknown; n?: string; p?: unknown; pts?: number; total?: number; sum?: { n?: unknown; q?: unknown; p?: unknown; i?: unknown }[] };

// Reads a message from the page; null unless it is an object that carries the key.
export function readBridge(data: string, key: string = BRIDGE_KEY): BridgeMsg | null {
  let m: unknown;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object' || (m as BridgeMsg).k !== key) return null;
  return m as BridgeMsg;
}

export default function AppWebView() {
  const insets = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof WebView>>(null);
  const [bar, setBar] = useState<StatusBarStyle>('light');
  const [ready, setReady] = useState(false);
  const [co, setCo] = useState<{ lines: CheckoutLine[]; dc?: string; pts?: boolean } | null>(null);
  // the cart the shopper is looking at, put on the store cart ahead of the tap; and what is ordered, for the wait
  const [prep, setPrep] = useState<{ lines: CheckoutLine[]; dc: string } | null>(null);
  const [coSum, setCoSum] = useState<{ n: string; q: number; p: number; i?: string }[] | null>(null);
  const coOpen = useRef(false);
  const [coTest, setCoTest] = useState<'' | 'stall' | 'upi'>('');
  coOpen.current = !!co;
  const [warm, setWarm] = useState(false);
  const [acct, setAcct] = useState<string | null>(null);
  const [acctOrder, setAcctOrder] = useState('');
  // The Orders tab shows the signed-in shopper's orders: loaded once at start from the saved
  // sign-in, kept in step after every sign-in, sign-out or refresh in the orders sheet.
  const account = useAccount();
  const meAt = useRef(0);
  const summary = useMemo(() => JSON.stringify(ordersSummary(account)), [account]);
  useEffect(() => {
    if (!ready || !msAuthEnabled()) return;
    let live = true;
    fetchOwnOrders().then((r) => {
      if (live && r.ok) setAccount({ signedIn: true, name: r.data.name, orders: r.data });
    });
    // the points balance and history for the Orders tab, the points page and the cart
    meAt.current = Date.now();
    fetchMe().then((r) => {
      if (live && r.ok) setAccount({ points: r.me.points.balance, pending: r.me.points.pending, canSpend: r.me.points.canSpend, history: r.me.points.history });
    });
    return () => {
      live = false;
    };
  }, [ready]);
  // After a sign-in anywhere in the app (orders, account, points), load the points too,
  // so the Orders tab and the cart show them without restarting the app.
  useEffect(() => {
    if (!ready || !account.signedIn || !msAuthEnabled() || Date.now() - meAt.current < 8000) return;
    meAt.current = Date.now();
    let live = true;
    fetchMe().then((r) => {
      if (live && r.ok) setAccount({ points: r.me.points.balance, pending: r.me.points.pending, canSpend: r.me.points.canSpend, history: r.me.points.history });
    });
    return () => {
      live = false;
    };
  }, [ready, account.signedIn]);
  // Order notifications: once signed in, ask for permission (once per run) and register the phone.
  useEffect(() => {
    if (account.signedIn) void afterSignIn();
  }, [account.signedIn]);
  useEffect(() => {
    if (ready) ref.current?.injectJavaScript(`window.__setAcct&&window.__setAcct(${summary});true;`);
  }, [ready, summary]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setWarm(true), 2500);
    return () => clearTimeout(t);
  }, [ready]);

  // Settings from Shopify admin (checked and escaped in appSettings.ts, checked again by the
  // page). The copy known at start goes in before the page runs; later copies are applied live.
  // The page ignores a copy it already has, so sending it again is harmless.
  const home = useHomeSettings();
  const pageSet = pageSettingsJson(home);
  const startSet = useRef(pageSet).current;
  const latestSet = useRef(pageSet);
  latestSet.current = pageSet;
  // The app-only first-order code. Shopify checks it is the buyer's first order; it is never shown.
  const firstCode = useRef('');
  // The dashboard's first-order offer (App control) wins over the built-in one when it is set.
  const cf = home.control?.first;
  firstCode.current = cf ? (cf.on ? cf.code : '') : home.general.firstOrderLine ? FIRST_CODE : '';
  const applySet = useCallback((json: string) => ref.current?.injectJavaScript(`window.__applySet&&window.__applySet(${json});true;`), []);
  const injected = useMemo(
    () => `window.__INSETS=${JSON.stringify({ top: insets.top, bottom: insets.bottom })};window.__PREVIEW=${PREVIEW ? 'true' : 'false'};window.__BK=${JSON.stringify(BRIDGE_KEY)};window.__SFT=${JSON.stringify(STOREFRONT_TOKEN)};window.__SFV=${JSON.stringify(STOREFRONT_API_VERSION)};window.__APPSET=${startSet};true;`,
    [insets.top, insets.bottom, startSet],
  );
  useEffect(() => {
    if (ready) applySet(pageSet);
  }, [ready, pageSet, applySet]);

  // Keep the page's safe areas in step if they change (rotation, etc.)
  useEffect(() => {
    ref.current?.injectJavaScript(`window.__INSETS=${JSON.stringify({ top: insets.top, bottom: insets.bottom })};typeof fit==='function'&&fit();true;`);
  }, [insets.top, insets.bottom]);

  // Android back button walks back through the app's screens.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // the checkout screen sits over the shop page: Back closes it first
      if (coOpen.current) {
        setCo(null);
        return true;
      }
      ref.current?.injectJavaScript(`(function(){var h=window.__back&&window.__back();window.__post&&window.__post({t:'backResult',handled:!!h})})();true;`);
      return true;
    });
    return () => sub.remove();
  }, []);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    const m = readBridge(e.nativeEvent.data);
    if (!m) return;
    // A message from the page means its scripts are running, so links and the sign-in state can
    // go to it, even on a phone where the load-finished event never comes.
    setReady(true);
    if (m.t === 'bar' && (m.style === 'light' || m.style === 'dark')) setBar(m.style);
    else if (m.t === 'share' && typeof m.text === 'string') Share.share({ message: m.text.slice(0, 500) }).catch(() => {});
    else if (m.t === 'open' && typeof m.url === 'string' && canOpen(m.url)) Linking.openURL(m.url).catch(() => {});
    else if (m.t === 'backResult' && !m.handled) BackHandler.exitApp();
    else if (m.t === 'account') {
      setAcctOrder(typeof m.oid === 'string' && /^gid:\/\/shopify\/Order\/\d{1,20}$/.test(m.oid) ? m.oid : '');
      setAcct(typeof m.path === 'string' ? m.path : '/orders');
    }
    else if (m.t === 'probe' && typeof m.d === 'string') console.log('[probe] ' + m.d.slice(0, 2000));
    else if (m.t === 'pdx') console.log('[pdx] ' + JSON.stringify(m).slice(0, 300));
    else if (m.t === 'ev' && typeof m.n === 'string' && (PAGE_EVENTS as readonly string[]).includes(m.n)) {
      track(m.n, m.p);
      if (m.n === 'begin_checkout') rememberCheckout(m.p);
    }
    else if (m.t === 'catalog') console.log('[catalog] ' + JSON.stringify({ count: m.count, live: m.live, oos: m.oos, noimg: m.noimg, dup: m.dup, added: m.added, seen: m.seen, pages: m.pages, src: m.src, done: m.done, error: m.error }));
    // a second tap while the checkout is already opening is ignored
    else if (m.t === 'cartview' && Array.isArray(m.lines)) {
      const dc = typeof m.dc === 'string' && /^[A-Z0-9-]{4,40}$/.test(m.dc) ? m.dc : firstCode.current;
      setPrep(m.lines.length ? { lines: m.lines.slice(0, 50), dc } : null);
    }
    else if (m.t === 'checkout' && Array.isArray(m.lines) && m.lines.length && !coOpen.current) {
      coOpen.current = true;
      setCoSum(
        Array.isArray(m.sum)
          ? m.sum.slice(0, 8).map((x: { n?: unknown; q?: unknown; p?: unknown; i?: unknown }) => ({
              n: String(x.n || '').slice(0, 80),
              q: Number(x.q) || 1,
              p: Number(x.p) || 0,
              i: typeof x.i === 'string' && /^https:\/\/cdn\.shopify\.com\//.test(x.i) ? x.i : undefined,
            }))
          : null,
      );
      const lines = m.lines.slice(0, 50);
      const dc = typeof m.dc === 'string' && /^[A-Z0-9-]{4,40}$/.test(m.dc) ? m.dc : firstCode.current;
      if (m.pts === 1 && typeof m.total === 'number' && m.total > 0) {
        // Points on: the server checks the balance again and makes a one-time code for this cart.
        // It takes the place of the first-order code (the two don't add up). If it fails, the
        // checkout opens as usual and the shopper is told why.
        void pointsCode(m.total).then((r) => {
          if (r.ok) setCo({ lines, dc: r.code, pts: true });
          else {
            const msg = r.reason === 'minOrder' ? 'Points work on orders of ₹499 or more' : r.reason === 'noPoints' ? 'No points to use on this order yet' : "Your points couldn't be added just now. You can use them on your next order.";
            ref.current?.injectJavaScript(`try{toast(${JSON.stringify(msg)})}catch(e){};true;`);
            setCo({ lines, dc });
          }
        });
      } else setCo({ lines, dc });
    }
  }, []);

  // Open on a given screen from a link, e.g. ...?start=videos or ?start=search&q=juicer
  // (?start=cart&add=<handle> also puts one of that product in the cart)
  useEffect(() => {
    if (!ready) return;
    const handle = (u: string | null | undefined) => {
        if (!u) return;
        // Newer Expo Go reports itself as a plain build, so a link that only Expo Go can open
        // (exp://) also counts as the preview. The store build answers to its own scheme only.
        const pvw = PREVIEW || /^exps?:\/\//.test(u);
        const th = /[?&]theme=([a-z]{3,14})\b/.exec(u);
        if (th) ref.current?.injectJavaScript(`setTimeout(function(){try{if(Object.prototype.hasOwnProperty.call(TH,${JSON.stringify(th[1])})||${JSON.stringify(th[1])}==='default'){S.theme=${JSON.stringify(th[1])};render(true)}}catch(e){}},900);true;`);
        // phone check only (Expo Go, never the store build): opens My Orders with a sign-in that
        // sends nothing, so the sign-in screens can be pictured. sid=code also opens the code step.
        // phone check only: cot=stall keeps the checkout from loading (to see the 40-second card),
        // cot=upi sends the checkout page to a UPI app link once it has opened
        const cot = pvw ? /[?&]cot=(stall|upi)\b/.exec(u) : null;
        if (cot) setCoTest(cot[1] as 'stall' | 'upi');
        const sid = pvw ? /[?&]sid=(phone|code)\b/.exec(u) : null;
        if (sid) {
          setSignInDemo(sid[1] as 'phone' | 'code');
          setTimeout(() => setAcct('/orders'), 2500);
        }
        // phone check only: two sample orders, so the Orders tab and order details can be pictured.
        // ord=tab stays on the Orders tab, ord=list opens the list, ord=detail opens the first order.
        const od = pvw ? /[?&]ord=(tab|list|detail)\b/.exec(u) : null;
        if (od) try {
          const d = demoOrders();
          if (d) {
            demoState.data = d;
            setAccount({ signedIn: true, name: d.name, orders: d });
            ref.current?.injectJavaScript(`(function w(n){if(typeof go!=='function'||typeof S==='undefined'){if(n<40)setTimeout(function(){w(n+1)},500);return}setTimeout(function(){try{go('orders',false)}catch(e){}},1500)})(0);true;`);
            if (od[1] !== 'tab')
              setTimeout(() => {
                setAcctOrder(od[1] === 'detail' ? d.orders[0].id : '');
                setAcct('/orders');
              }, 2500);
          }
        } catch (e) {
          void e;
        }
        // phone check only: a sample account, so the account pages can be pictured.
        // acc=home|points|addresses|support opens that page (supporto: about the first order);
        // acc=tab stays on the Orders tab, acc=wpts opens the shop page's points screen.
        const ac = pvw ? /[?&]acc=(home|points|addresses|supporto|support|tab|wpts)\b/.exec(u) : null;
        if (ac) try {
          const d = demoOrders();
          const m = demoMe();
          if (d) {
            demoState.data = d;
            setMeDemo(m);
            setAccount({ signedIn: true, name: m.profile.name, orders: d, points: m.points.balance, pending: m.points.pending, history: m.points.history });
            ref.current?.injectJavaScript(`(function w(n){if(typeof go!=='function'||typeof S==='undefined'){if(n<40)setTimeout(function(){w(n+1)},500);return}setTimeout(function(){try{go(${ac[1] === 'wpts' ? "'points'" : "'orders'"},false)}catch(e){}},1500)})(0);true;`);
            if (ac[1] !== 'tab' && ac[1] !== 'wpts')
              setTimeout(() => {
                setAcctOrder(ac[1] === 'supporto' ? d.orders[0].id : '');
                setAcct(ac[1] === 'home' ? '/profile' : ac[1] === 'supporto' ? '/support' : '/' + ac[1]);
              }, 2500);
          }
        } catch (e) {
          void e;
        }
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
        const lc = /[?&]lc=([a-z0-9-]{2,80})\b/.exec(u);
        const openH = ph ? `setTimeout(function(){window.__openH&&window.__openH(${JSON.stringify(ph[1])})},400);` : '';
        const ad = addHandleFrom(u);
        const addH = ad ? `setTimeout(function(){window.__addH&&window.__addH(${JSON.stringify(ad)})},300);` : '';
        const pre = (pk ? `S.prod=${JSON.stringify(pk[1])};` : '') + (ht ? `S.htab=${JSON.stringify(ht[1])};` : '') + (pv ? `S.pv=${Number(pv[1])};S.pty='';S.pn=24;` : '') + (lc ? `S.lc={h:${JSON.stringify(lc[1])},n:''};S.lty='';S.lmax=0;S.nn={};` : '');
        // phone check only: asks the assistant's fixed question set through its own form
        const dcp = pvw && /[?&]dcp=1\b/.test(u) ? `window.__dcProbe='FIRSTORDER';` : '';
        const aq = pvw && /[?&]aq=1\b/.test(u) ? `setTimeout(function(){window.__aiTest&&window.__aiTest(${ph ? JSON.stringify(ph[1]) : ''})},6000);` : '';
        // phone check only: presses the cart's own Proceed to checkout button once the cart has loaded
        const cq = pvw && st[1] === 'cart' && /[?&]co=1\b/.test(u) ? `(function w(n){var full=false;try{full=Object.keys(S.cart||{}).length>0}catch(e){}if(full){setTimeout(function(){var b=document.querySelector('[data-fast]');if(b)b.click()},2500);return}if(n<40)setTimeout(function(){w(n+1)},1000)})(0);` : '';
        // phone check only: hides one part of a list page, to find which part a test phone cannot draw
        const HIDE: Record<string, string> = { hero: '.pstHero{display:none!important}', ty: '.pstTy{display:none!important}', row: '.lcp .row{display:none!important}', grid: '.lcp .grid{display:none!important}', chips: '.pstChips{display:none!important}', imgs: '.lcp img{display:none!important}', body: '.lcp .sec{display:none!important}', off: '.pstOff{display:none!important}', more: '.moreL{display:none!important}', anim: '*,*::before,*::after{animation:none!important;transition:none!important}', shad: '.lcp *{box-shadow:none!important;text-shadow:none!important}', rad: '.lcp *{border-radius:0!important}', doff: '.lcp .pc .dOff{display:none!important}', heart: '.lcp .pc .heart{display:none!important}', add: '.lcp .pcAdd{display:none!important}', pimg: '.lcp .pc img{display:none!important}', cq: '.lcp .pc{container-type:normal!important}.lcp .pcAdd{top:140px!important}', clip: '.lcp .pc{overflow:visible!important;border-radius:0!important}' };
        const hm = pvw ? /[?&]hide=([a-z.]{2,40})(?:&|$)/.exec(u) : null;
        const hcss = hm ? hm[1].split('.').map((x) => HIDE[x] || '').join('') : '';
        const hd = hcss ? [hm![0], ''] : null;
        const noCat = pvw && /[?&]hide=nocat\b/.test(u) ? 'window.__noCat=1;' : '';
        const hideCss = noCat + (hd ? `(function(){var st=document.createElement('style');st.textContent=${JSON.stringify(hcss)};document.head.appendChild(st)})();` : '');
        // phone check only: where a tap on a product card lands (card, ADD, or another card's ADD),
        // and whether it opens the product page or fills the cart. Logs [probe] lines; never in the store build.
        const prb = pvw && /[?&]probe=1\b/.test(u)
          ? `setTimeout(function(){var P_=function(o){window.__post&&window.__post({t:'probe',d:JSON.stringify(o)})};try{var g=document.querySelector('.screen .grid .pc')||document.querySelector('.screen .pc');if(!g){P_({none:true,scr:S.scr});return}g.scrollIntoView({block:'center'});setTimeout(function(){try{var out={ua:(navigator.userAgent.match(/Chrome\\/[0-9.]+/)||[''])[0],cq:!!(window.CSS&&CSS.supports('width','1cqw')),dpr:devicePixelRatio,cards:[]};var cs=[].slice.call(g.parentElement.querySelectorAll('.pc')).filter(function(c){var r=c.getBoundingClientRect();return r.top>40&&r.bottom<innerHeight-60}).slice(0,4);cs.forEach(function(c){var r=c.getBoundingClientRect(),im=c.querySelector('img'),ir=im?im.getBoundingClientRect():r,a=c.querySelector('.pcAdd'),ar=a?a.getBoundingClientRect():null;var x=ir.left+ir.width*0.35,y=ir.top+ir.height*0.5;var hit=document.elementFromPoint(x,y);var ad=hit&&hit.closest&&hit.closest('[data-add],[data-q]');var pp=hit&&hit.closest&&hit.closest('[data-p]');out.cards.push({k:c.dataset.p,card:[r.left|0,r.top|0,r.width|0,r.height|0],img:[ir.left|0,ir.top|0,ir.width|0,ir.height|0],add:ar?[ar.left|0,ar.top|0,ar.width|0,ar.height|0]:null,lands:ad?('ADD of '+(ad.dataset.add||ad.dataset.q)):pp?('card '+pp.dataset.p):(hit?hit.tagName+'.'+hit.className:'none')})});P_(out);var c=cs[2]||cs[0];if(c){var before=JSON.stringify(S.cart);var ir2=(c.querySelector('img')||c).getBoundingClientRect();var h2=document.elementFromPoint(ir2.left+ir2.width*0.35,ir2.top+ir2.height*0.5);if(h2)h2.click();setTimeout(function(){P_({tapped:c.dataset.p,screen:S.scr,prod:S.prod||'',cartChanged:JSON.stringify(S.cart)!==before})},1500)}}catch(e){P_({error:String(e)})}},1500)}catch(e){P_({error:String(e)})}},9000);`
          : '';
        const after = hideCss + prb + dcp + cq + aq + (yv ? `setTimeout(function(){var b=document.querySelector('.screen .body');if(b)b.scrollTop=${Number(yv[1])}},${ph ? 3000 : 1200});` : '') + (of ? `setTimeout(function(){var o=document.querySelector('[data-ofall]');if(o)o.click()},1600);` : '');
        const jump = after + (vi ? `setTimeout(function(){var r=document.getElementById('reel');var x=r&&r.querySelectorAll('.rl')[${vi[1]}];if(x)r.scrollTop=x.offsetTop},1500);` : '');
        ref.current?.injectJavaScript(
          `(function w(n){if(typeof go!=='function'||typeof S==='undefined'||!window.__openH){if(n<40)setTimeout(function(){w(n+1)},500);return}setTimeout(function(){try{if(window.__hasScr&&!window.__hasScr(${JSON.stringify(st[1])}))return;${pre}${qv ? `S.sq=${JSON.stringify(qv)};` : ''}go(${JSON.stringify(st[1])},false);${addH}${openH}${jump}}catch(e){}},${qv ? 6000 : 1500})})(0);true;`,
        );
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    // a link that arrives while the app is already open (the phone check opens many in a row)
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    // a tapped order notification opens the Orders tab
    const offTap = onPushTap(handle);
    return () => {
      sub.remove();
      offTap();
    };
  }, [ready]);

  // The page is loaded from a string; where a platform reports that load as a data:
  // address it is allowed once. After that the top frame may not go to a data: page.
  const firstLoad = useRef(true);
  const onShouldStart = useCallback((req: ShouldStartLoadRequest) => {
    const url = req.url || '';
    // iframes (the video players) load inside the page; an iframe never opens anything outside the app
    if (req.isTopFrame === false) return url.startsWith('about:') || url.startsWith('data:') || INLINE_HOSTS.includes(hostOf(url));
    if (url.startsWith('about:') || url === BASE_URL || url.startsWith(BASE_URL + '#')) return true;
    if (url.startsWith('data:')) {
      const ok = firstLoad.current;
      firstLoad.current = false;
      return ok;
    }
    if (/^(https:\/\/|whatsapp:\/\/|tel:|mailto:)/.test(url)) Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <View style={s.root}>
      <StatusBar style={co ? 'dark' : bar} />
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html: APP_HTML, baseUrl: BASE_URL }}
        injectedJavaScriptBeforeContentLoaded={injected}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStart}
        onLoadEnd={() => {
          // On some Android phones the start-of-page script runs late, so the page may not have
          // its key yet; give it once more here (the page keeps the first key it gets).
          ref.current?.injectJavaScript(`window.__setBK&&window.__setBK(${JSON.stringify(BRIDGE_KEY)});true;`);
          setReady(true);
          applySet(latestSet.current); // also after the page reloads
        }}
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
      <BrandSplash ready={ready} />
      <CheckoutSheet
        lines={co ? co.lines : null}
        discount={co?.dc || ''}
        warm={warm}
        test={coTest}
        prep={prep ? prep.lines : null}
        prepDc={prep ? prep.dc : ''}
        summary={coSum}
        onClose={() => {
          // closed without an order: the points held for this checkout are freed at once
          if (co?.pts) void releasePoints();
          setCo(null);
        }}
        onDone={() => {
          setCo(null);
          ref.current?.injectJavaScript('window.__orderDone&&window.__orderDone();true;');
        }}
      />
      <AccountSheet
        path={acct}
        openId={acctOrder}
        onClose={() => setAcct(null)}
        onBuyAgain={(h) => {
          setAcct(null);
          if (/^[a-z0-9][a-z0-9-]{0,120}$/.test(h)) ref.current?.injectJavaScript(`setTimeout(function(){window.__openH&&window.__openH(${JSON.stringify(h)})},450);true;`);
        }}
      />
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
