/**
 * In-app notification preferences and inbox. Preferences are saved on the phone and sent to
 * the App Manager server with the push token, which subscribes the device to the matching
 * Firebase topics. Order updates are always on.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

export const PREFS = [
  { id: 'orders', title: 'Order updates', sub: 'Packed, shipped, out for delivery, delivered', locked: true },
  { id: 'offers', title: 'Offers and sales', sub: 'Festival themes, Mega Deals and price drops' },
  { id: 'cart', title: 'Cart reminders', sub: 'If you leave items in your cart' },
  { id: 'stock', title: 'Back in stock', sub: 'Items you asked us to tell you about' },
  { id: 'points', title: 'Points', sub: 'Points earned and points about to expire' },
] as const;
export type PrefId = (typeof PREFS)[number]['id'];
export type InboxItem = { id: string; title: string; body: string; at: string; link?: string };

const KEY = 'maxsmile.notif.prefs';
let prefs: Record<PrefId, boolean> = { orders: true, offers: true, cart: true, stock: true, points: true };
let inbox: InboxItem[] = [];
let read = new Set<string>();
const subs = new Set<() => void>();
let snap = { prefs, inbox, unread: 0 };
const emit = () => { snap = { prefs, inbox, unread: inbox.filter((i) => !read.has(i.id)).length }; subs.forEach((f) => f()); };

export function setPref(id: PrefId, on: boolean) {
  if (id === 'orders') return;
  prefs = { ...prefs, [id]: on };
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
  emit();
}
export const getPrefs = () => prefs;
export function setInbox(items: InboxItem[]) { inbox = items; emit(); }
export function markAllRead() { inbox.forEach((i) => read.add(i.id)); emit(); }

export function useNotifications() {
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v) { try { prefs = { ...prefs, ...JSON.parse(v), orders: true }; emit(); } catch { /* ignore bad data */ } } }).catch(() => {});
  }, []);
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => snap, () => snap);
}
