/**
 * The store's own sign-in for the shopper's orders: a 6-digit code on WhatsApp, or Google.
 * Runs against the small server in /server (store.json "authServer", its https address).
 * The app keeps one signed session token, encrypted on the phone (Keychain / Keystore);
 * no code, password or Google token is stored. The session lasts 90 days, so a shopper who
 * signed in once stays signed in when they come back or reopen the app.
 */
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import store from "../../stores/active";
import { type OrdersResult, parseOrders } from "./customerOrders";

const KEY = "ms_session_v1";

export function authServer(
  cfg: { authServer?: string } = store as { authServer?: string },
): string {
  const u = String(cfg.authServer || "")
    .trim()
    .replace(/\/$/, "");
  return /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(u) ? u : "";
}
export const msAuthEnabled = () => Platform.OS !== "web" && !!authServer();

export type Ways = { whatsapp: boolean; email: boolean; google: boolean };
/** Which ways to sign in the server has set up: WhatsApp needs its three settings, email and Google their two. */
export async function signInWays(f: typeof fetch = fetch): Promise<Ways> {
  try {
    const r = await f(`${authServer()}/api/health`, {
      headers: { accept: "application/json" },
    });
    const j = (await r.json()) as { set?: Record<string, boolean> };
    const set = (j && j.set) || {};
    return {
      whatsapp: !!(set.WA_TOKEN && set.WA_PHONE_ID && set.WA_TEMPLATE),
      email: !!(set.BREVO_API_KEY && set.MAIL_FROM),
      google: !!(set.GOOGLE_CLIENT_ID && set.GOOGLE_CLIENT_SECRET),
    };
  } catch {
    return { whatsapp: true, email: true, google: true };
  }
}

const OPT = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const okSession = (t: unknown): t is string =>
  typeof t === "string" &&
  /^[A-Za-z0-9_-]{10,3000}\.[A-Za-z0-9_-]{20,100}$/.test(t);

export async function getSession(): Promise<string> {
  try {
    const t = await SecureStore.getItemAsync(KEY);
    return okSession(t) ? t : "";
  } catch {
    return "";
  }
}
async function saveSession(t: string) {
  await SecureStore.setItemAsync(KEY, t, OPT);
}
export async function signOut() {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {}
}

/** Ten-digit Indian mobile number as +91XXXXXXXXXX, or '' */
/** Phone check only: a sign-in that sends nothing (set from Expo Go links, never in the store build). */
let demo: "" | "phone" | "code" = "";
export const setSignInDemo = (d: "" | "phone" | "code") => {
  demo = d;
};
export const signInDemo = () => demo;

/** A 6-digit code inside copied text, such as WhatsApp's "123456 is your code". */
export function codeIn(text: string): string {
  const m = /(?:^|\D)(\d{6})(?!\d)/.exec(String(text || ""));
  return m ? m[1] : "";
}

export function indianMobile(v: string): string {
  const d = String(v || "").replace(/[\s()-]/g, "");
  const m = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(d);
  return m ? `+91${m[1]}` : "";
}

/** A plain email address, lower-cased, or '' */
export function emailOf(v: string): string {
  const e = String(v || "")
    .trim()
    .toLowerCase();
  return e.length <= 120 &&
    /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e)
    ? e
    : "";
}

type Send =
  | { ok: true; ticket: string }
  | { ok: false; reason: "phone" | "email" | "wait" | "failed" };
export async function sendEmailCode(
  email: string,
  f: typeof fetch = fetch,
): Promise<Send> {
  const e = emailOf(email);
  if (!e) return { ok: false, reason: "email" };
  try {
    const r = await f(`${authServer()}/api/otp-send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: e }),
    });
    const j = (await r.json().catch(() => null)) as { ticket?: string } | null;
    if (r.status === 429) return { ok: false, reason: "wait" };
    if (!r.ok || !j || typeof j.ticket !== "string")
      return { ok: false, reason: "failed" };
    return { ok: true, ticket: j.ticket };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
export async function sendWhatsAppCode(
  phone: string,
  f: typeof fetch = fetch,
): Promise<Send> {
  const p = indianMobile(phone);
  if (!p) return { ok: false, reason: "phone" };
  try {
    const r = await f(`${authServer()}/api/otp-send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ phone: p }),
    });
    const j = (await r.json().catch(() => null)) as { ticket?: string } | null;
    if (r.status === 429) return { ok: false, reason: "wait" };
    if (!r.ok || !j || typeof j.ticket !== "string")
      return { ok: false, reason: "failed" };
    return { ok: true, ticket: j.ticket };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

type Verify = { ok: true } | { ok: false; reason: "code" | "wait" | "failed" };
/** Checks a code sent on WhatsApp or by email (the ticket says which). */
export async function verifyCode(
  ticket: string,
  code: string,
  f: typeof fetch = fetch,
): Promise<Verify> {
  const c = String(code || "").replace(/\D/g, "");
  if (c.length !== 6) return { ok: false, reason: "code" };
  try {
    const r = await f(`${authServer()}/api/otp-verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ticket, code: c }),
    });
    const j = (await r.json().catch(() => null)) as { session?: string } | null;
    if (r.status === 429) return { ok: false, reason: "wait" };
    if (r.status === 400) return { ok: false, reason: "code" };
    if (!r.ok || !j || !okSession(j.session))
      return { ok: false, reason: "failed" };
    await saveSession(j.session);
    return { ok: true };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

/** Reads the session from the address the server sends the sign-in sheet back to. */
export function tokenFromReturn(
  url: string,
): { token: string } | { error: string } {
  const m = /[?&]ms_token=([A-Za-z0-9_.-]{30,3200})(?:&|#|$)/.exec(url);
  if (m && okSession(m[1])) return { token: m[1] };
  const e = /[?&]ms_error=([a-z]{2,20})/.exec(url);
  return { error: e ? e[1] : "failed" };
}

type Google = { ok: true } | { ok: false; reason: "cancelled" | "failed" };
export async function signInWithGoogle(): Promise<Google> {
  const ret = Linking.createURL("auth");
  try {
    const r = await WebBrowser.openAuthSessionAsync(
      `${authServer()}/api/google-start?ret=${encodeURIComponent(ret)}`,
      ret,
      { showInRecents: false, preferEphemeralSession: false },
    );
    if (r.type !== "success" || !r.url)
      return { ok: false, reason: "cancelled" };
    const t = tokenFromReturn(r.url);
    if ("token" in t) {
      await saveSession(t.token);
      return { ok: true };
    }
    return {
      ok: false,
      reason: t.error === "cancelled" ? "cancelled" : "failed",
    };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function fetchOrders(
  f: typeof fetch = fetch,
): Promise<OrdersResult> {
  const s = await getSession();
  if (!s) return { ok: false, reason: "signedOut" };
  try {
    const r = await f(`${authServer()}/api/orders`, {
      headers: { authorization: `Bearer ${s}`, accept: "application/json" },
    });
    if (r.status === 401) {
      await signOut();
      return { ok: false, reason: "signedOut" };
    }
    if (!r.ok) return { ok: false, reason: "failed" };
    const d = parseOrders(await r.json());
    return d ? { ok: true, data: d } : { ok: false, reason: "failed" };
  } catch {
    // fetch itself failed: no connection to the sign-in server
    return { ok: false, reason: "offline" };
  }
}

/** Keeps this phone's push address on the signed-in shopper, for "order shipped" messages. */
export async function registerPush(
  expoToken: string,
  f: typeof fetch = fetch,
): Promise<boolean> {
  const s = await getSession();
  if (!s || !/^ExponentPushToken\[[A-Za-z0-9_-]{10,80}\]$/.test(expoToken))
    return false;
  try {
    const r = await f(`${authServer()}/api/push-register`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${s}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ token: expoToken }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export const verifyWhatsAppCode = verifyCode;
