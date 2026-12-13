/**
 * Settings the team edits in the App Manager. In the live app they are read from the
 * Shopify metaobject `app_settings` (handle "main") through the Storefront API, so a change
 * shows without an app update. A feature whose setting is empty stays hidden.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { PREVIEW_MODE } from './config';
import { storefront } from './shopify';

export type AppSettings = { whatsapp: string; referralReward: number | null };
let state: AppSettings = { whatsapp: '', referralReward: null };
const subs = new Set<() => void>();
const set = (s: Partial<AppSettings>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const setAppSettings = set;

const Q = `query { metaobject(handle: { type: "app_settings", handle: "main" }) { fields { key value } } }`;

/** Only digits, an optional leading +, 10 to 15 digits. Anything else is ignored. */
export const cleanPhone = (v: string) => { const d = v.replace(/[^\d+]/g, ''); return /^\+?\d{10,15}$/.test(d) ? d.replace(/^\+/, '') : ''; };
export const cleanAmount = (v: string) => { const n = Number(v); return Number.isInteger(n) && n > 0 && n <= 5000 ? n : null; };

export function parseSettings(fields: { key: string; value: string | null }[]): Partial<AppSettings> {
  const f = Object.fromEntries(fields.map((x) => [x.key, x.value ?? '']));
  return { whatsapp: cleanPhone(f.whatsapp_number ?? ''), referralReward: cleanAmount(f.referral_reward ?? '') };
}

export function useAppSettings() {
  useEffect(() => {
    if (PREVIEW_MODE) return;
    storefront<{ metaobject: { fields: { key: string; value: string | null }[] } | null }>(Q)
      .then((d) => d.metaobject && set(parseSettings(d.metaobject.fields)))
      .catch(() => {});
  }, []);
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => state);
}

export const whatsappLink = (num: string, text: string) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
