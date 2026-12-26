/**
 * Signed-in shopper. Set by the native orders sheet (src/components/MyOrders.tsx) after
 * sign-in with the Customer Account API (Shopify's one-time email code, src/lib/customerAuth.ts);
 * the points balance and history come from the sign-in server (/api/me), worked out from the orders.
 * Tokens are kept with expo-secure-store.
 */
import { useSyncExternalStore } from 'react';
import type { OrdersData } from './customerOrders';
import type { PointsLine } from './msAuth';

type Account = { signedIn: boolean; name: string; points: number; pending: number; canSpend?: boolean; history: PointsLine[]; firstAppOrder: boolean; orders: OrdersData | null };
let state: Account = { signedIn: false, name: '', points: 0, pending: 0, history: [], firstAppOrder: true, orders: null };
const subs = new Set<() => void>();
export const setAccount = (a: Partial<Account>) => { state = { ...state, ...a }; subs.forEach((f) => f()); };
export const useAccount = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => state);

/** What the app's own Orders tab shows: who is signed in and a short line for each order. */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-05T10:00:00Z" as "5 Dec 2026", in India time. */
export function dayOf(iso: string): string {
  const t = Date.parse(iso);
  if (!isFinite(t)) return '';
  const d = new Date(t + 330 * 60000);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function ordersSummary(a: Account) {
  if (!a.signedIn || !a.orders) return { in: false };
  return {
    in: true,
    name: a.name.split(' ')[0] || '',
    pts: Math.max(0, Math.floor(a.points)),
    pp: Math.max(0, Math.floor(a.pending)),
    cs: a.canSpend === true ? 1 : 0,
    ph: a.history.slice(0, 30).map((h) => [h.title, dayOf(h.at), Math.floor(h.points), h.status]),
    orders: a.orders.orders.slice(0, 30).map((o) => ({
      id: o.id,
      n: o.name,
      d: o.date,
      s: o.status.label,
      t: o.status.tone,
      p: o.total,
      img: /^https:\/\//.test(o.items[0]?.image || '') ? o.items[0].image : '',
      it: o.items[0]?.name || '',
      c: o.items.length,
    })),
  };
}
