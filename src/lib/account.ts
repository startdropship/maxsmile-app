/**
 * Signed-in shopper. Set by the native orders sheet (src/components/MyOrders.tsx) after
 * sign-in with the Customer Account API (Shopify's one-time email code, src/lib/customerAuth.ts);
 * the points balance will come from the server (customer metafield loyalty.balance).
 * Tokens are kept with expo-secure-store.
 */
import { useSyncExternalStore } from 'react';
import type { OrdersData } from './customerOrders';

type Account = { signedIn: boolean; name: string; points: number; firstAppOrder: boolean; orders: OrdersData | null };
let state: Account = { signedIn: false, name: '', points: 0, firstAppOrder: true, orders: null };
const subs = new Set<() => void>();
export const setAccount = (a: Partial<Account>) => { state = { ...state, ...a }; subs.forEach((f) => f()); };
export const useAccount = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => state);

/** What the app's own Orders tab shows: who is signed in and a short line for each order. */
export function ordersSummary(a: Account) {
  if (!a.signedIn || !a.orders) return { in: false };
  return {
    in: true,
    name: a.name.split(' ')[0] || '',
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
