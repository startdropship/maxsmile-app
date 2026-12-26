/**
 * Tells the app dashboard that something went wrong on a phone, as a count only: a short kind such
 * as "checkout_timeout", never a name, phone, email, address or order. Off until the store's
 * dashboard address is set in stores/<store>/store.json (dashboard.url).
 */
import store from '../../stores/active';

const URL_RE = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/;
const base = ((u) => (URL_RE.test(u) ? u : ''))(String(((store as { dashboard?: { url?: string } }).dashboard || {}).url || '').replace(/\/$/, ''));
const last = new Map<string, number>();
export const KINDS = ['checkout_timeout', 'checkout_error', 'checkout_page_failed', 'settings_unreadable', 'orders_failed', 'signin_failed'] as const;
export type Kind = (typeof KINDS)[number];

export function reportError(kind: Kind, now = Date.now(), send: typeof fetch | undefined = typeof fetch === 'function' ? fetch : undefined): boolean {
  if (!base || !send || !KINDS.includes(kind)) return false;
  const prev = last.get(kind);
  if (prev !== undefined && prev > now - 60000) return false; // once a minute per kind, so one bad minute is not 100 reports
  last.set(kind, now);
  send(base + '/api/app-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind }) }).catch(() => {});
  return true;
}
export const reportBase = () => base;
/** For tests only. */
export const resetReports = () => last.clear();
