/**
 * Order notifications ("your order has shipped"). After a shopper signs in, the app asks once for
 * permission, gets this phone's Expo push address and keeps it on the shopper (server/api/
 * push-register.js); the server sends through Expo's push service, which hands Android messages to
 * Firebase Cloud Messaging. Android needs the owner's Firebase key uploaded to Expo (once).
 * In Expo Go and in tests this is a silent no-op.
 */
import { Platform } from 'react-native';
import { registerPush } from './msAuth';

const PROJECT_ID = '4090caf9-cc3c-4862-a766-e607e544b798';
let asked = false;
const RETRY_MS = [30_000, 120_000];

type N = {
  getPermissionsAsync(): Promise<{ status: string; canAskAgain?: boolean }>;
  requestPermissionsAsync(): Promise<{ status: string }>;
  getExpoPushTokenAsync(o: { projectId: string }): Promise<{ data: string }>;
  setNotificationChannelAsync(id: string, c: Record<string, unknown>): Promise<unknown>;
  setNotificationHandler(h: unknown): void;
  addNotificationResponseReceivedListener?(f: (r: unknown) => void): { remove(): void };
  getLastNotificationResponse?(): unknown;
  clearLastNotificationResponse?(): void;
  AndroidImportance: { DEFAULT: number; HIGH: number };
};

function mod(): N | null {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  try {
    const { requireOptionalNativeModule } = require('expo') as { requireOptionalNativeModule?: (n: string) => unknown };
    if (requireOptionalNativeModule && !requireOptionalNativeModule('ExpoPushTokenManager')) return null;
    // Expo Go's own copy can't receive this app's messages, so skip it there too.
    const C = require('expo-constants').default as { appOwnership?: string | null; executionEnvironment?: string };
    if (C && (C.appOwnership === 'expo' || C.executionEnvironment === 'storeClient')) return null;
    return require('expo-notifications') as N;
  } catch {
    return null;
  }
}

/** Shows a message that arrives while the app is open (a banner, no sound). */
export function startPush(): void {
  const n = mod();
  if (!n) return;
  try {
    n.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
    if (Platform.OS === 'android') void Promise.resolve().then(() => n.setNotificationChannelAsync('orders', { name: 'Order updates', importance: n.AndroidImportance.HIGH })).catch(() => undefined);
  } catch {}
}

/**
 * Called after a sign-in: asks once per app run (Android 13+ and iPhone show the system prompt),
 * then registers the push address. Returns whether it was registered.
 */
export async function afterSignIn(): Promise<boolean> {
  const n = mod();
  if (!n || asked) return false;
  asked = true;
  try {
    let p = await n.getPermissionsAsync();
    if (p.status !== 'granted' && p.canAskAgain !== false) p = await n.requestPermissionsAsync();
    if (p.status !== 'granted') return false;
  } catch {
    return false;
  }
  // Google's messaging service can fail once just after a start, and Firebase then doesn't try again.
  for (const wait of [0, ...RETRY_MS]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      const t = await n.getExpoPushTokenAsync({ projectId: PROJECT_ID });
      if (await registerPush(t.data)) return true;
    } catch {
      // no Firebase key on Expo yet, or no network: tried again below, then on the next start
    }
  }
  return false;
}

/** The screen a tapped message asks for, as one of the app's own links. Anything else is ignored. */
export function linkOfTap(r: unknown): string | null {
  try {
    const d = (r as { notification: { request: { content: { data?: { open?: unknown } } } } }).notification.request.content.data;
    return d && d.open === 'orders' ? 'maxsmile://?start=orders' : null;
  } catch {
    return null;
  }
}

/** Calls open(link) when a message is tapped, also when that tap started the app. */
export function onPushTap(open: (link: string) => void): () => void {
  const n = mod();
  if (!n) return () => {};
  const take = (r: unknown) => {
    const l = linkOfTap(r);
    if (!l) return;
    try {
      n.clearLastNotificationResponse?.(); // so the same tap isn't opened again later
    } catch {}
    open(l);
  };
  try {
    take(n.getLastNotificationResponse?.());
    const s = n.addNotificationResponseReceivedListener?.(take);
    return () => {
      try {
        s?.remove();
      } catch {}
    };
  } catch {
    return () => {};
  }
}
