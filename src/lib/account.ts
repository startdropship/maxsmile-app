/**
 * Signed-in shopper. Set by the native orders sheet (src/components/MyOrders.tsx) after
 * sign-in with the Customer Account API (Shopify's one-time email code, src/lib/customerAuth.ts);
 * the points balance will come from the server (customer metafield loyalty.balance).
 * Tokens are kept with expo-secure-store.
 */
import { useSyncExternalStore } from 'react';

type Account = { signedIn: boolean; name: string; points: number; firstAppOrder: boolean };
let state: Account = { signedIn: false, name: '', points: 0, firstAppOrder: true };
const subs = new Set<() => void>();
export const setAccount = (a: Partial<Account>) => { state = { ...state, ...a }; subs.forEach((f) => f()); };
export const useAccount = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => state);
