/**
 * Signed-in shopper. In the live app this comes from the Customer Account API (sign-in by
 * mobile OTP through the store's checkout login) and the points balance from the server
 * (customer metafield loyalty.balance). Tokens are kept with expo-secure-store.
 */
import { useSyncExternalStore } from 'react';

type Account = { signedIn: boolean; name: string; points: number; firstAppOrder: boolean };
let state: Account = { signedIn: false, name: '', points: 0, firstAppOrder: true };
const subs = new Set<() => void>();
export const setAccount = (a: Partial<Account>) => { state = { ...state, ...a }; subs.forEach((f) => f()); };
export const useAccount = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => state);
