/**
 * In-app sign-in for the shopper's own orders, with Shopify's Customer Account API.
 *
 * Free on any Shopify plan that has new customer accounts and the free Headless channel.
 * The shopper signs in on Shopify's own sign-in page (a one-time code sent to their email),
 * shown in a sign-in sheet over the app (ASWebAuthenticationSession on iOS, a Custom Tab on
 * Android). Shopify sends the sheet back to the app's callback address
 * (shop.<shop id>.app://callback), the sheet closes by itself, and the app swaps the one-time
 * code for a token (OAuth 2.0 with PKCE, public client: no secret is in the app).
 *
 * The app keeps only the access and refresh tokens, encrypted on the phone (Keychain /
 * Keystore). No password, no email code and no ID token is stored.
 *
 * Everything is driven by store.json:
 *   "customerAccount": { "shopId": "74490708285", "clientId": "<from Headless > Customer Account API>" }
 * Until both are set, customerAuthEnabled() is false and the app keeps the store's account
 * pages in the sheet exactly as before.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import store from '../../stores/active';

type CustomerAccountCfg = { shopId?: string; clientId?: string };
type StoreCfg = { id: string; domain: string; account?: { url?: string }; customerAccount?: CustomerAccountCfg };

export type AuthConfig = {
  shopId: string;
  clientId: string;
  domain: string;
  accountUrl: string;
  redirectUri: string;
};

export const SCOPES = 'openid email customer-account-api:full';
export const API_VERSION = '2026-10';

/** The store's sign-in settings, or null while the owner has not set them (the app then falls back). */
export function authConfig(cfg: StoreCfg = store as StoreCfg): AuthConfig | null {
  const c = cfg.customerAccount || {};
  const shopId = String(c.shopId || '').trim();
  const clientId = String(c.clientId || '').trim();
  if (!/^\d{5,20}$/.test(shopId)) return null;
  // Shopify client ids are long hex/uuid-like strings; anything else is a placeholder.
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(clientId)) return null;
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cfg.domain || '')) return null;
  const accountUrl = (cfg.account?.url || `https://account.${cfg.domain}`).replace(/\/$/, '');
  return { shopId, clientId, domain: cfg.domain.toLowerCase(), accountUrl, redirectUri: callbackUri(shopId) };
}

export const customerAuthEnabled = (cfg?: StoreCfg) => Platform.OS !== 'web' && !!authConfig(cfg);

/** Shopify's required custom scheme for public mobile clients. */
export const callbackScheme = (shopId: string) => `shop.${shopId}.app`;
export const callbackUri = (shopId: string) => `${callbackScheme(shopId)}://callback`;

/* --------------------------------------------------------------------------- small helpers */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? B64[n & 63] : '');
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}
export const b64ToB64Url = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function hostOf(url: string): string {
  const m = /^https:\/\/([^/?#:@]+)(?::\d+)?(?=[/?#]|$)/i.exec(url || '');
  return m ? m[1].toLowerCase() : '';
}

/** Endpoints may only be on the store's own account host or on Shopify. */
export function trustedEndpoint(url: unknown, cfg: AuthConfig): string | null {
  if (typeof url !== 'string' || url.length > 300) return null;
  const h = hostOf(url);
  if (!h) return null;
  const ok = h === hostOf(cfg.accountUrl) || h === cfg.domain || h === `www.${cfg.domain}` || h === 'shopify.com' || h.endsWith('.shopify.com') || h.endsWith('.myshopify.com');
  return ok ? url : null;
}

function form(body: Record<string, string>): string {
  return Object.keys(body)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(body[k])}`)
    .join('&');
}

/* ------------------------------------------------------------------------------- discovery */

export type Endpoints = { authorize: string; token: string; graphql: string; logout: string | null };
let endpointsCache: Endpoints | null = null;

/** Reads the store's published endpoints (Shopify asks apps not to hard-code them), with safe defaults. */
export async function endpoints(cfg: AuthConfig, f: typeof fetch = fetch): Promise<Endpoints> {
  if (endpointsCache) return endpointsCache;
  const base = `https://${cfg.domain}/.well-known`;
  const fallback: Endpoints = {
    authorize: `${cfg.accountUrl}/authentication/oauth/authorize`,
    token: `${cfg.accountUrl}/authentication/oauth/token`,
    graphql: `${cfg.accountUrl}/customer/api/${API_VERSION}/graphql`,
    logout: `${cfg.accountUrl}/authentication/logout`,
  };
  try {
    type Disc = { authorization_endpoint?: unknown; token_endpoint?: unknown; end_session_endpoint?: unknown; graphql_api?: unknown };
    const get = (u: string): Promise<Disc> => f(u).then((r) => (r.ok ? r.json() : {}));
    const [oid, cap] = await Promise.all([get(`${base}/openid-configuration`), get(`${base}/customer-account-api`)]);
    endpointsCache = {
      authorize: trustedEndpoint(oid?.authorization_endpoint, cfg) || fallback.authorize,
      token: trustedEndpoint(oid?.token_endpoint, cfg) || fallback.token,
      graphql: trustedEndpoint(cap?.graphql_api, cfg) || fallback.graphql,
      logout: trustedEndpoint(oid?.end_session_endpoint, cfg) || fallback.logout,
    };
    return endpointsCache;
  } catch {
    return fallback;
  }
}
export const _resetEndpoints = () => {
  endpointsCache = null;
};

/* -------------------------------------------------------------------------- sign-in request */

export type Pkce = { verifier: string; challenge: string; state: string; nonce: string };

export async function makePkce(): Promise<Pkce> {
  const verifier = base64Url(Crypto.getRandomBytes(32));
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 });
  return { verifier, challenge: b64ToB64Url(digest), state: base64Url(Crypto.getRandomBytes(16)), nonce: base64Url(Crypto.getRandomBytes(16)) };
}

export function authorizeUrl(ep: Endpoints, cfg: AuthConfig, p: Pkce, locale = 'en'): string {
  return `${ep.authorize}?${form({
    scope: SCOPES,
    client_id: cfg.clientId,
    response_type: 'code',
    redirect_uri: cfg.redirectUri,
    state: p.state,
    nonce: p.nonce,
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
    locale,
  })}`;
}

export type CallbackResult = { code: string } | { error: string };

/** Reads Shopify's redirect back to the app. Only our own callback with our own state is accepted. */
export function readCallback(url: string, cfg: AuthConfig, state: string): CallbackResult {
  if (typeof url !== 'string' || !url.toLowerCase().startsWith(cfg.redirectUri.toLowerCase())) return { error: 'wrong_redirect' };
  const rest = url.slice(cfg.redirectUri.length);
  if (rest && !/^[?#]/.test(rest)) return { error: 'wrong_redirect' };
  const params: Record<string, string> = {};
  for (const part of rest.replace(/^[?#]/, '').split(/[&#]/)) {
    if (!part) continue;
    const i = part.indexOf('=');
    const k = decodeURIComponent((i < 0 ? part : part.slice(0, i)).replace(/\+/g, ' '));
    const v = i < 0 ? '' : decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' '));
    if (!(k in params)) params[k] = v;
  }
  if (params.state !== state) return { error: 'state_mismatch' };
  if (params.error) return { error: params.error.slice(0, 60) };
  if (!params.code || params.code.length > 2000) return { error: 'no_code' };
  return { code: params.code };
}

/* ------------------------------------------------------------------------------------ tokens */

export type Session = { accessToken: string; refreshToken: string; expiresAt: number };
const SESSION_KEY = `${(store as StoreCfg).id}.customerSession`;

export function sessionFromTokenResponse(j: unknown, now = Date.now()): Session | null {
  const t = j as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (!t || typeof t.access_token !== 'string' || !t.access_token || t.access_token.length > 4000) return null;
  const ttl = typeof t.expires_in === 'number' && t.expires_in > 0 ? t.expires_in : 3600;
  return { accessToken: t.access_token, refreshToken: typeof t.refresh_token === 'string' ? t.refresh_token : '', expiresAt: now + ttl * 1000 };
}

async function postToken(ep: Endpoints, body: Record<string, string>, f: typeof fetch): Promise<Session | null> {
  const r = await f(ep.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: form(body) });
  if (!r.ok) return null;
  return sessionFromTokenResponse(await r.json());
}

export async function saveSession(s: Session | null): Promise<void> {
  if (Platform.OS === 'web') return;
  if (!s) await SecureStore.deleteItemAsync(SESSION_KEY);
  else await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(s), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}
export async function loadSession(): Promise<Session | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    const s = raw ? (JSON.parse(raw) as Session) : null;
    return s && typeof s.accessToken === 'string' && typeof s.expiresAt === 'number' ? s : null;
  } catch {
    return null;
  }
}

export type SignInResult = { ok: true; session: Session } | { ok: false; reason: 'disabled' | 'cancelled' | 'failed'; detail?: string };

/** Opens Shopify's sign-in sheet over the app and returns once the shopper is back in the app. */
export async function signIn(cfg: AuthConfig | null = authConfig(), f: typeof fetch = fetch): Promise<SignInResult> {
  if (!cfg || Platform.OS === 'web') return { ok: false, reason: 'disabled' };
  try {
    const ep = await endpoints(cfg, f);
    const p = await makePkce();
    const res = await WebBrowser.openAuthSessionAsync(authorizeUrl(ep, cfg, p), cfg.redirectUri, { preferEphemeralSession: true, showInRecents: false });
    if (res.type !== 'success') return { ok: false, reason: 'cancelled' };
    const cb = readCallback(res.url, cfg, p.state);
    if ('error' in cb) return { ok: false, reason: cb.error === 'access_denied' ? 'cancelled' : 'failed', detail: cb.error };
    const session = await postToken(ep, { grant_type: 'authorization_code', client_id: cfg.clientId, redirect_uri: cfg.redirectUri, code: cb.code, code_verifier: p.verifier }, f);
    if (!session) return { ok: false, reason: 'failed', detail: 'token' };
    await saveSession(session);
    return { ok: true, session };
  } catch (e) {
    return { ok: false, reason: 'failed', detail: e instanceof Error ? e.message.slice(0, 80) : 'error' };
  }
}

/** A usable token: the saved one, refreshed when it is about to run out; null means sign in again. */
export async function currentSession(cfg: AuthConfig | null = authConfig(), f: typeof fetch = fetch, now = Date.now()): Promise<Session | null> {
  if (!cfg) return null;
  const s = await loadSession();
  if (!s) return null;
  if (s.expiresAt - now > 60_000) return s;
  if (!s.refreshToken) return null;
  try {
    const ep = await endpoints(cfg, f);
    const next = await postToken(ep, { grant_type: 'refresh_token', client_id: cfg.clientId, refresh_token: s.refreshToken }, f);
    if (!next) {
      await saveSession(null);
      return null;
    }
    if (!next.refreshToken) next.refreshToken = s.refreshToken;
    await saveSession(next);
    return next;
  } catch {
    return null; // offline: keep the saved session, try again next time
  }
}

/** Forgets the shopper on this phone. Shopify's own session ends when its token runs out. */
export async function signOut(): Promise<void> {
  await saveSession(null);
}
