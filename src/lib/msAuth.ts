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
      email: !!(set.SES_ACCESS_KEY_ID && set.SES_SECRET_ACCESS_KEY && set.SES_REGION && set.MAIL_FROM),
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
  demoMe = null;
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

type Verify = { ok: true } | { ok: false; reason: "code" | "expired" | "wait" | "failed" };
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
    const j = (await r.json().catch(() => null)) as { session?: string; error?: string } | null;
    if (r.status === 429) return { ok: false, reason: "wait" };
    if (r.status === 400) return { ok: false, reason: j && j.error === "expired" ? "expired" : "code" };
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

/* ---------- The shopper's account page: profile, saved addresses, points, support ---------- */

export type Address = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  phone: string;
  address1: string;
  address2: string;
  city: string;
  province: string;
  provinceCode: string;
  zip: string;
  isDefault: boolean;
  /** set on an address taken from a past order, not yet in the address book */
  fromOrder?: string;
};
export type PointsLine = { title: string; at: string; points: number; status: "ok" | "wait" | "expired" };
export type Me = {
  profile: { name: string; firstName: string; lastName: string; email: string; phone: string; since: string; orders: number };
  addresses: { allowed: boolean; list: Address[]; defaultId: string; fromOrders: Address[] };
  points: { balance: number; pending: number; value: number; held: number; canSpend: boolean; history: PointsLine[] };
};
export type MeResult = { ok: true; me: Me } | { ok: false; reason: "signedOut" | "failed" | "offline" | "notAllowed" | "wait" | string };

const str = (v: unknown, n = 300) => (typeof v === "string" ? v.slice(0, n) : "");
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : 0);

/** Checks the server's reply field by field, so a broken reply never reaches the screen. */
export function parseMe(j: unknown): Me | null {
  const o = j as Record<string, any> | null;
  if (!o || typeof o !== "object" || !o.profile || !o.addresses || !o.points) return null;
  const p = o.profile;
  const list = Array.isArray(o.addresses.list) ? o.addresses.list : [];
  const past = Array.isArray(o.addresses.fromOrders) ? o.addresses.fromOrders : [];
  const addr = (a: any): Address => ({
    id: a.id,
    name: str(a.name, 80),
    firstName: str(a.firstName, 40),
    lastName: str(a.lastName, 40),
    phone: str(a.phone, 20),
    address1: str(a.address1, 120),
    address2: str(a.address2, 120),
    city: str(a.city, 60),
    province: str(a.province, 60),
    provinceCode: str(a.provinceCode, 4),
    zip: str(a.zip, 10),
    isDefault: a.isDefault === true,
  });
  const hist = Array.isArray(o.points.history) ? o.points.history : [];
  return {
    profile: { name: str(p.name, 80), firstName: str(p.firstName, 40), lastName: str(p.lastName, 40), email: str(p.email, 120), phone: str(p.phone, 20), since: str(p.since, 40), orders: num(p.orders) },
    addresses: {
      allowed: o.addresses.allowed === true,
      defaultId: str(o.addresses.defaultId, 120),
      list: list
        .filter((a: any) => a && typeof a.id === "string" && /^gid:\/\/shopify\/MailingAddress\/\d{1,20}$/.test(a.id))
        .slice(0, 20)
        .map(addr),
      fromOrders: past
        .filter((a: any) => a && typeof a.id === "string" && /^order:[A-Za-z0-9]{1,30}$/.test(a.id) && typeof a.address1 === "string")
        .slice(0, 10)
        .map((a: any) => ({ ...addr(a), isDefault: false, fromOrder: str(a.fromOrder, 30) })),
    },
    points: {
      balance: num(o.points.balance),
      pending: num(o.points.pending),
      value: num(o.points.value),
      held: num(o.points.held),
      canSpend: o.points.canSpend === true,
      history: hist.slice(0, 30).map((h: any) => ({ title: str(h.title, 60), at: str(h.at, 40), points: num(h.points), status: h.status === "ok" || h.status === "wait" ? h.status : "expired" })),
    },
  };
}

/** Phone check only (Expo Go preview, never the store build): a sample account that lives in
 * memory, so the account pages can be pictured and tried without signing in. Nothing is sent. */
let demoMe: Me | null = null;
export const setMeDemo = (m: Me | null) => {
  demoMe = m;
};
export const meDemo = () => demoMe;
function demoCall(body: { op?: string; id?: string; address?: AddressInput; makeDefault?: boolean } | null): MeResult {
  const m = demoMe as Me;
  if (body && body.op) {
    let list = m.addresses.list.slice();
    const mk = (id: string, a: AddressInput): Address => ({ id, name: `${a.firstName} ${a.lastName}`.trim(), firstName: a.firstName, lastName: a.lastName, phone: a.phone, address1: a.address1, address2: a.address2, city: a.city, province: a.provinceCode, provinceCode: a.provinceCode, zip: a.zip, isDefault: false });
    if (body.op === "add" && body.address) list.push(mk(`demo-${Date.now()}`, body.address));
    if (body.op === "edit" && body.address) list = list.map((x) => (x.id === body.id ? { ...mk(x.id, body.address as AddressInput), isDefault: x.isDefault } : x));
    if (body.op === "delete") list = list.filter((x) => x.id !== body.id);
    let def = m.addresses.defaultId;
    if (body.op === "default" || body.makeDefault) def = body.op === "add" ? list[list.length - 1].id : body.id || def;
    if (!list.some((x) => x.id === def)) def = list[0] ? list[0].id : "";
    list = list.map((x) => ({ ...x, isDefault: x.id === def })).sort((x, y) => Number(y.isDefault) - Number(x.isDefault));
    const saved = body.op === "add" && body.address ? body.address.address1 : "";
    demoMe = { ...m, addresses: { ...m.addresses, list, defaultId: def, fromOrders: m.addresses.fromOrders.filter((x) => x.address1 !== saved) } };
  }
  return { ok: true, me: demoMe as Me };
}

async function meCall(method: "GET" | "POST", body: unknown, f: typeof fetch): Promise<MeResult> {
  if (demoMe) return demoCall(body as Parameters<typeof demoCall>[0]);
  const s = await getSession();
  if (!s) return { ok: false, reason: "signedOut" };
  try {
    const r = await f(`${authServer()}/api/me`, {
      method,
      headers: { authorization: `Bearer ${s}`, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = (await r.json().catch(() => null)) as { error?: string } | null;
    if (r.status === 401) {
      await signOut();
      return { ok: false, reason: "signedOut" };
    }
    if (!r.ok) return { ok: false, reason: (j && typeof j.error === "string" && j.error.slice(0, 20)) || "failed" };
    const me = parseMe(j);
    return me ? { ok: true, me } : { ok: false, reason: "failed" };
  } catch {
    return { ok: false, reason: "offline" };
  }
}
export const fetchMe = (f: typeof fetch = fetch) => meCall("GET", null, f);
export type AddressInput = { firstName: string; lastName: string; phone: string; address1: string; address2: string; city: string; provinceCode: string; zip: string };
export const saveAddress = (op: "add" | "edit" | "delete" | "default", id: string, address?: AddressInput, makeDefault = false, f: typeof fetch = fetch) =>
  meCall("POST", { op, id, address, makeDefault }, f);

export type Ticket = { orderId?: string; issue: string; details: string; photos?: string[]; test?: boolean };
export type TicketResult = { ok: true; ticket: string } | { ok: false; reason: "signedOut" | "wait" | "notReady" | "failed" | "offline" | "bad" };
/** Sends the shopper's support request to the store's support inbox; photos are small JPEGs in base64. */
export async function sendTicket(t: Ticket, f: typeof fetch = fetch): Promise<TicketResult> {
  if (demoMe) return { ok: true, ticket: "SAMPLE-0001" };
  const s = await getSession();
  if (!s) return { ok: false, reason: "signedOut" };
  try {
    const r = await f(`${authServer()}/api/support`, {
      method: "POST",
      headers: { authorization: `Bearer ${s}`, accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(t),
    });
    const j = (await r.json().catch(() => null)) as { ticket?: string; error?: string } | null;
    if (r.ok && j && typeof j.ticket === "string") return { ok: true, ticket: j.ticket.slice(0, 40) };
    if (r.status === 401) return { ok: false, reason: "signedOut" };
    if (r.status === 429) return { ok: false, reason: "wait" };
    if (r.status === 400) return { ok: false, reason: "bad" };
    return { ok: false, reason: j && j.error === "notReady" ? "notReady" : "failed" };
  } catch {
    return { ok: false, reason: "offline" };
  }
}

export type PointsCode = { ok: true; code: string; rupees: number; points: number } | { ok: false; reason: "signedOut" | "minOrder" | "noPoints" | "off" | "busy" | "failed" };
/** Asks the server for a one-time checkout code worth the shopper's points on this cart total. */
export async function pointsCode(total: number, f: typeof fetch = fetch): Promise<PointsCode> {
  const s = await getSession();
  if (!s) return { ok: false, reason: "signedOut" };
  try {
    const r = await f(`${authServer()}/api/points-code`, {
      method: "POST",
      headers: { authorization: `Bearer ${s}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ total: Math.round(total) }),
    });
    const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
    if (r.ok && j && typeof j.code === "string" && /^PTS-[A-Z2-9]{12}$/.test(j.code))
      return { ok: true, code: j.code, rupees: num(j.rupees), points: num(j.points) };
    const e = j && typeof j.error === "string" ? j.error : "";
    return { ok: false, reason: e === "signedOut" || e === "minOrder" || e === "noPoints" || e === "off" || e === "busy" ? e : "failed" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
/** Frees points held by an open checkout code (the checkout was closed without an order). */
export async function releasePoints(f: typeof fetch = fetch): Promise<void> {
  const s = await getSession();
  if (!s) return;
  try {
    await f(`${authServer()}/api/points-code`, { method: "DELETE", headers: { authorization: `Bearer ${s}`, accept: "application/json" } });
  } catch {}
}
