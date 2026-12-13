import { useSyncExternalStore } from 'react';

/** Recently viewed product ids, newest first (kept in memory; the live app also saves them on the device). */
let list: string[] = [];
const subs = new Set<() => void>();
export const addRecent = (id: string) => {
  list = [id, ...list.filter((x) => x !== id)].slice(0, 12);
  subs.forEach((f) => f());
};
export const useRecent = () =>
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => list, () => list);
