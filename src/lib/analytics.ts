/**
 * App analytics through Firebase (Google Analytics for Firebase). Event and field names follow
 * Google Analytics' own recommended events, so its standard reports (and Google Ads conversions,
 * once the owner links Google Ads to Firebase) work without custom set-up. The list is in
 * makesmile-app/firebase/events.md (shared folder).
 *
 * Never sent: a shopper's name, phone, email, address or order details beyond totals and items.
 * In Expo Go (no Firebase native module) and in tests, every call is a silent no-op.
 */
import { Platform } from 'react-native';

type Item = { item_id: string; item_name: string; item_category?: string; price: number; quantity?: number; coupon?: string };
type Params = Record<string, string | number | Item[] | undefined>;
type FA = { logEvent(name: string, params?: Params): Promise<void>; logAppOpen(): Promise<void>; setAnalyticsCollectionEnabled(on: boolean): Promise<void> };

/** Events the shop page may ask for. Anything else is dropped. */
export const PAGE_EVENTS = ['view_item', 'add_to_cart', 'remove_from_cart', 'view_cart', 'search', 'begin_checkout', 'select_promotion', 'view_item_list'] as const;
const ALL = new Set<string>([...PAGE_EVENTS, 'purchase', 'login', 'sign_up', 'app_open', 'checkout_failed']);

let fa: FA | null | undefined;
function mod(): FA | null {
  if (fa !== undefined) return fa;
  fa = null;
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return fa;
  try {
    // Ask first, so Expo Go (where Firebase is not compiled in) never throws.
    const RN = require('react-native') as { NativeModules: Record<string, unknown>; TurboModuleRegistry?: { get?: (n: string) => unknown } };
    // Firebase 27 registers its core as the TurboModule NativeRNFBTurboApp (older versions: RNFBAppModule).
    const find = (n: string) => (RN.TurboModuleRegistry && RN.TurboModuleRegistry.get ? RN.TurboModuleRegistry.get(n) : undefined) || RN.NativeModules[n];
    const native = find('NativeRNFBTurboApp') || find('RNFBAppModule');
    if (!native) return fa;
    const m = require('@react-native-firebase/analytics');
    const get = (m && (m.getAnalytics || (m.default && m.default.getAnalytics))) as undefined | (() => unknown);
    const inst = (get ? get() : m.default()) as Record<string, (...a: unknown[]) => Promise<void>>;
    // Always a promise and never a throw: some Firebase calls return nothing, and an analytics
    // problem must never close the app.
    const call = (fn: string, ...a: unknown[]): Promise<void> => {
      try {
        const f = m[fn] as undefined | ((...b: unknown[]) => unknown);
        const r = f ? f(inst, ...a) : inst[fn](...a);
        return Promise.resolve(r as void).catch(() => undefined);
      } catch {
        return Promise.resolve();
      }
    };
    fa = {
      logEvent: (n, p) => call('logEvent', n, p),
      logAppOpen: () => call('logAppOpen'),
      setAnalyticsCollectionEnabled: (on) => call('setAnalyticsCollectionEnabled', on),
    };
  } catch {
    fa = null;
  }
  return fa;
}

const PII = /@|\+?\d[\d\s-]{8,}\d/; // an email or a phone number never goes out, even by mistake
const clip = (v: unknown, n: number) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n < 10_000_000 ? Math.round(n * 100) / 100 : 0;
};
const COUPON = /^[A-Z0-9-]{3,40}$/;

function cleanItem(x: unknown): Item | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const id = clip(o.item_id, 100);
  const name = clip(o.item_name, 100);
  if (!id || PII.test(name)) return null;
  const it: Item = { item_id: id, item_name: name, price: money(o.price) };
  const cat = clip(o.item_category, 60);
  if (cat) it.item_category = cat;
  const q = Number(o.quantity);
  if (Number.isInteger(q) && q > 0 && q <= 99) it.quantity = q;
  const c = clip(o.coupon, 40).toUpperCase();
  if (COUPON.test(c)) it.coupon = c;
  return it;
}

/** Checks one event's fields; returns null if the event isn't allowed. Exported for tests. */
export function cleanEvent(name: string, p: unknown): Params | null {
  if (!ALL.has(name)) return null;
  const o = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
  const out: Params = {};
  if (Array.isArray(o.items)) {
    const items = o.items.slice(0, 20).map(cleanItem).filter((x): x is Item => !!x);
    if (items.length) out.items = items;
  }
  if (o.value !== undefined) out.value = money(o.value);
  if (out.items || out.value !== undefined) out.currency = 'INR';
  for (const k of ['coupon', 'transaction_id', 'promotion_id', 'promotion_name', 'creative_name', 'item_list_id', 'item_list_name', 'method', 'reason'] as const) {
    const v = clip(o[k], 100);
    if (v && !PII.test(v)) out[k] = k === 'coupon' ? v.toUpperCase() : v;
  }
  if (out.coupon && !COUPON.test(String(out.coupon))) delete out.coupon;
  if (name === 'search') {
    const t = clip(o.search_term, 100).toLowerCase();
    if (!t || PII.test(t)) return null;
    out.search_term = t;
  }
  if (o.shipping !== undefined) out.shipping = money(o.shipping);
  return out;
}

export function track(name: string, params?: unknown): void {
  try {
    const p = cleanEvent(name, params);
    const m = mod();
    if (!p || !m) return;
    void Promise.resolve().then(() => m.logEvent(name, p)).catch(() => undefined);
  } catch {
    // analytics must never close the app
  }
}

export function trackAppOpen(): void {
  try {
    const m = mod();
    if (m) void Promise.resolve().then(() => m.logAppOpen()).catch(() => undefined);
  } catch {
    // never closes the app
  }
}

// The last checkout started, so the purchase can carry the same items, total and offer.
let lastCheckout: Params | null = null;
export function rememberCheckout(p: unknown): void {
  lastCheckout = cleanEvent('begin_checkout', p);
}
/** Called when the checkout reaches its order-placed page. */
export function trackPurchase(orderRef: string): void {
  if (!lastCheckout) return;
  const id = clip(orderRef, 60).replace(/[^\w-]/g, '') || 'app-' + Date.now();
  track('purchase', { ...lastCheckout, transaction_id: id });
  lastCheckout = null;
}

/** For tests only. */
export const _reset = () => {
  fa = undefined;
  lastCheckout = null;
};
