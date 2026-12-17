// In-app sign-in (Shopify Customer Account API) and the native orders list.
const mockMem = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  setItemAsync: jest.fn(async (k: string, v: string) => void mockMem.set(k, v)),
  getItemAsync: jest.fn(async (k: string) => mockMem.get(k) ?? null),
  deleteItemAsync: jest.fn(async (k: string) => void mockMem.delete(k)),
}));
jest.mock('expo-crypto', () => {
  let n = 0;
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    CryptoEncoding: { BASE64: 'base64' },
    getRandomBytes: (len: number) => Uint8Array.from({ length: len }, (_, i) => (i + n++) & 255),
    digestStringAsync: async (_a: string, data: string) => require('crypto').createHash('sha256').update(data).digest('base64'),
  };
});
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('react-native-webview', () => ({ WebView: () => null }));

import * as WebBrowser from 'expo-web-browser';
import appJson from '../app.json';
import store from '../stores/active';
import {
  _resetEndpoints,
  authConfig,
  authorizeUrl,
  b64ToB64Url,
  base64Url,
  callbackUri,
  currentSession,
  customerAuthEnabled,
  endpoints,
  loadSession,
  makePkce,
  readCallback,
  saveSession,
  signIn,
  trustedEndpoint,
} from '../src/lib/customerAuth';
import { fetchOrders, orderStatus, parseOrders, shortDate } from '../src/lib/customerOrders';
import { isAuthCallback, redirectSystemPath } from '../src/app/+native-intent';

const CFG = { id: 'maxsmile', domain: 'maxsmile.in', account: { url: 'https://account.maxsmile.in' }, customerAccount: { shopId: '74490708285', clientId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' } };
const cfg = authConfig(CFG)!;

type Call = { url: string; init?: RequestInit };
function fakeFetch(routes: Record<string, (c: Call) => { status?: number; body: unknown }>) {
  const calls: Call[] = [];
  const f = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    if (!key) return { ok: false, status: 404, json: async () => ({}) };
    const r = routes[key]({ url, init });
    const status = r.status ?? 200;
    return { ok: status < 400, status, json: async () => r.body };
  });
  return { f: f as unknown as typeof fetch, calls };
}
const DISCOVERY = {
  'https://maxsmile.in/.well-known/openid-configuration': () => ({
    body: { authorization_endpoint: 'https://account.maxsmile.in/authentication/oauth/authorize', token_endpoint: 'https://account.maxsmile.in/authentication/oauth/token', end_session_endpoint: 'https://account.maxsmile.in/authentication/logout' },
  }),
  'https://maxsmile.in/.well-known/customer-account-api': () => ({ body: { graphql_api: 'https://account.maxsmile.in/customer/api/2026-10/graphql' } }),
};

beforeEach(() => {
  mockMem.clear();
  _resetEndpoints();
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockReset();
});

describe('store settings decide whether in-app sign-in is on', () => {
  test('without a client id the app keeps the store account pages (fallback)', () => {
    expect((store as { customerAccount?: { clientId?: string } }).customerAccount?.clientId).toBe('');
    expect(authConfig()).toBeNull();
    expect(customerAuthEnabled()).toBe(false);
    expect(authConfig({ ...CFG, customerAccount: { shopId: 'abc', clientId: CFG.customerAccount.clientId } })).toBeNull();
    expect(authConfig({ ...CFG, customerAccount: { shopId: '74490708285', clientId: 'paste-here' } })).toBeNull();
  });
  test('with shop id and client id it is on, and the callback is Shopify’s mobile scheme', () => {
    expect(customerAuthEnabled(CFG)).toBe(true);
    expect(cfg.redirectUri).toBe('shop.74490708285.app://callback');
    expect(callbackUri('1234567')).toBe('shop.1234567.app://callback');
  });
  test('the app registers the callback scheme for this store', () => {
    const shopId = (store as { customerAccount: { shopId: string } }).customerAccount.shopId;
    expect(appJson.expo.scheme).toEqual(expect.arrayContaining(['maxsmile', `shop.${shopId}.app`]));
    expect(appJson.expo.plugins).toContain('expo-web-browser');
  });
});

describe('PKCE and the sign-in address', () => {
  test('base64url matches the standard encoding', () => {
    const bytes = Uint8Array.from([251, 255, 191, 0, 1]);
    expect(base64Url(bytes)).toBe(b64ToB64Url(Buffer.from(bytes).toString('base64')));
    expect(base64Url(new Uint8Array(32))).toHaveLength(43);
    expect(b64ToB64Url('ab+/cd==')).toBe('ab-_cd');
  });
  test('the challenge is the SHA-256 of the verifier', async () => {
    const p = await makePkce();
    const want = b64ToB64Url(require('crypto').createHash('sha256').update(p.verifier).digest('base64'));
    expect(p.challenge).toBe(want);
    expect(p.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(p.state).not.toBe(p.nonce);
  });
  test('the sign-in address carries the client, callback, scopes and S256 challenge', async () => {
    const p = await makePkce();
    const ep = await endpoints(cfg, fakeFetch(DISCOVERY).f);
    const u = new URL(authorizeUrl(ep, cfg, p));
    expect(u.origin + u.pathname).toBe('https://account.maxsmile.in/authentication/oauth/authorize');
    expect(u.searchParams.get('client_id')).toBe(cfg.clientId);
    expect(u.searchParams.get('redirect_uri')).toBe('shop.74490708285.app://callback');
    expect(u.searchParams.get('scope')).toBe('openid email customer-account-api:full');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('code_challenge')).toBe(p.challenge);
    expect(u.searchParams.get('state')).toBe(p.state);
  });
});

describe('only Shopify and the store can be endpoints', () => {
  test('trusted hosts', () => {
    expect(trustedEndpoint('https://account.maxsmile.in/x', cfg)).toBeTruthy();
    expect(trustedEndpoint('https://shopify.com/authentication/1/oauth/token', cfg)).toBeTruthy();
    expect(trustedEndpoint('https://evil.example/token', cfg)).toBeNull();
    expect(trustedEndpoint('https://account.maxsmile.in.evil.example/token', cfg)).toBeNull();
    expect(trustedEndpoint('https://evil.example@account.maxsmile.in/x', cfg)).toBeNull();
    expect(trustedEndpoint('http://account.maxsmile.in/x', cfg)).toBeNull();
  });
  test('a discovery answer pointing elsewhere is ignored', async () => {
    const { f } = fakeFetch({
      'https://maxsmile.in/.well-known/openid-configuration': () => ({ body: { authorization_endpoint: 'https://evil.example/a', token_endpoint: 'https://evil.example/t' } }),
      'https://maxsmile.in/.well-known/customer-account-api': () => ({ body: { graphql_api: 'https://evil.example/g' } }),
    });
    const ep = await endpoints(cfg, f);
    expect(ep.authorize).toBe('https://account.maxsmile.in/authentication/oauth/authorize');
    expect(ep.token).toBe('https://account.maxsmile.in/authentication/oauth/token');
    expect(ep.graphql).toBe('https://account.maxsmile.in/customer/api/2026-10/graphql');
  });
});

describe('the redirect back to the app', () => {
  test('accepts our callback with our state', () => {
    expect(readCallback('shop.74490708285.app://callback?code=abc%2B1&state=S1', cfg, 'S1')).toEqual({ code: 'abc+1' });
  });
  test('refuses another state, another address or an error', () => {
    expect(readCallback('shop.74490708285.app://callback?code=abc&state=S2', cfg, 'S1')).toEqual({ error: 'state_mismatch' });
    expect(readCallback('shop.74490708285.app://callbackevil?code=abc&state=S1', cfg, 'S1')).toEqual({ error: 'wrong_redirect' });
    expect(readCallback('maxsmile://callback?code=abc&state=S1', cfg, 'S1')).toEqual({ error: 'wrong_redirect' });
    expect(readCallback('shop.74490708285.app://callback?error=access_denied&state=S1', cfg, 'S1')).toEqual({ error: 'access_denied' });
    expect(readCallback('shop.74490708285.app://callback?state=S1', cfg, 'S1')).toEqual({ error: 'no_code' });
  });
  test('the router stays on the app screen for the callback and passes other links through', () => {
    expect(isAuthCallback('shop.74490708285.app://callback?code=1')).toBe(true);
    expect(isAuthCallback('/callback?code=1')).toBe(true);
    expect(redirectSystemPath({ path: 'shop.74490708285.app://callback?code=1', initial: false })).toBe('/');
    expect(redirectSystemPath({ path: '/?start=videos', initial: true })).toBe('/?start=videos');
    expect(isAuthCallback('/callbacks')).toBe(false);
  });
});

describe('sign-in and tokens', () => {
  function tokenRoutes(body: unknown, status = 200) {
    return { ...DISCOVERY, 'https://account.maxsmile.in/authentication/oauth/token': () => ({ status, body }) };
  }
  test('a finished sign-in swaps the code with the PKCE verifier and keeps the tokens encrypted', async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockImplementation(async (url: string, redirect: string) => {
      const st = new URL(url).searchParams.get('state');
      return { type: 'success', url: `${redirect}?code=CODE1&state=${st}` };
    });
    const { f, calls } = fakeFetch(tokenRoutes({ access_token: 'shcat_A', refresh_token: 'shcrt_R', expires_in: 3600, id_token: 'x.y.z' }));
    const r = await signIn(cfg, f);
    expect(r.ok).toBe(true);
    const [url, redirect] = (WebBrowser.openAuthSessionAsync as jest.Mock).mock.calls[0];
    expect(redirect).toBe('shop.74490708285.app://callback');
    const tok = calls.find((c) => c.url.endsWith('/oauth/token'))!;
    const body = new URLSearchParams(String(tok.init!.body));
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('CODE1');
    expect(body.get('client_id')).toBe(cfg.clientId);
    const verifier = body.get('code_verifier')!;
    const challenge = b64ToB64Url(require('crypto').createHash('sha256').update(verifier).digest('base64'));
    expect(new URL(url).searchParams.get('code_challenge')).toBe(challenge);
    expect(body.has('client_secret')).toBe(false);
    const saved = await loadSession();
    expect(saved).toMatchObject({ accessToken: 'shcat_A', refreshToken: 'shcrt_R' });
    expect(JSON.stringify([...mockMem.values()])).not.toContain('x.y.z'); // no ID token kept
  });
  test('closing the sheet is a cancel, and nothing is stored', async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type: 'cancel' });
    const r = await signIn(cfg, fakeFetch(DISCOVERY).f);
    expect(r).toEqual({ ok: false, reason: 'cancelled' });
    expect(await loadSession()).toBeNull();
  });
  test('a redirect with someone else’s state is refused', async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type: 'success', url: 'shop.74490708285.app://callback?code=X&state=forged' });
    const r = await signIn(cfg, fakeFetch(tokenRoutes({ access_token: 'A' })).f);
    expect(r).toMatchObject({ ok: false, reason: 'failed', detail: 'state_mismatch' });
    expect(await loadSession()).toBeNull();
  });
  test('without settings sign-in is off', async () => {
    expect(await signIn(null)).toEqual({ ok: false, reason: 'disabled' });
  });
  test('an old token is refreshed; a refused refresh signs the shopper out', async () => {
    const now = 1_800_000_000_000;
    await saveSession({ accessToken: 'old', refreshToken: 'R1', expiresAt: now - 1000 });
    const ok = fakeFetch(tokenRoutes({ access_token: 'new', expires_in: 3600 }));
    const s = await currentSession(cfg, ok.f, now);
    expect(s).toMatchObject({ accessToken: 'new', refreshToken: 'R1' });
    expect(new URLSearchParams(String(ok.calls.find((c) => c.url.endsWith('/oauth/token'))!.init!.body)).get('grant_type')).toBe('refresh_token');
    await saveSession({ accessToken: 'old', refreshToken: 'R1', expiresAt: now - 1000 });
    _resetEndpoints();
    expect(await currentSession(cfg, fakeFetch(tokenRoutes({ error: 'invalid_grant' }, 400)).f, now)).toBeNull();
    expect(await loadSession()).toBeNull();
  });
});

const GQL = {
  data: {
    customer: {
      displayName: 'Asha Verma',
      emailAddress: { emailAddress: 'asha@example.com' },
      orders: {
        nodes: [
          {
            id: 'gid://shopify/Order/1',
            name: '#1042',
            processedAt: '2026-12-15T20:30:00Z',
            cancelledAt: null,
            financialStatus: 'PAID',
            fulfillmentStatus: 'FULFILLED',
            totalPrice: { amount: '1299.0', currencyCode: 'INR' },
            lineItems: { nodes: [{ name: 'Citrus Juicer <b>', quantity: 2, variantTitle: 'Default Title', image: { url: 'https://cdn.shopify.com/s/files/1/j.jpg' } }, { name: 'Lamp', quantity: 1, variantTitle: 'Blue', image: { url: 'https://evil.example/x.jpg' } }] },
            fulfillments: { nodes: [{ status: 'SUCCESS', latestShipmentStatus: 'IN_TRANSIT', estimatedDeliveryAt: '2026-12-19T10:00:00Z', trackingInformation: [{ company: 'Delhivery', number: 'DL123', url: 'https://www.delhivery.com/track/package/DL123' }, { company: 'X', number: '', url: 'javascript:alert(1)' }] }] },
          },
          { id: 'gid://shopify/Order/2', name: '#1001', processedAt: '2026-11-02T05:00:00Z', cancelledAt: '2026-11-03T05:00:00Z', fulfillmentStatus: 'UNFULFILLED', totalPrice: { amount: '199.5', currencyCode: 'INR' }, lineItems: { nodes: [] }, fulfillments: { nodes: [] } },
          { name: 'no id' },
        ],
      },
    },
  },
};

describe('orders from the Customer Account API', () => {
  test('are read, checked and shaped for the screen', () => {
    const d = parseOrders(GQL)!;
    expect(d.name).toBe('Asha Verma');
    expect(d.email).toBe('asha@example.com');
    expect(d.orders).toHaveLength(2);
    const [a, b] = d.orders;
    expect(a).toMatchObject({ name: '#1042', date: '16 Dec 2026', total: '₹1,299', eta: '19 Dec 2026', status: { label: 'On the way', tone: 'wait' } });
    expect(a.items[0]).toMatchObject({ name: 'Citrus Juicer <b>', qty: 2, variant: '', image: 'https://cdn.shopify.com/s/files/1/j.jpg' });
    expect(a.items[1].image).toBe(''); // pictures only from Shopify's CDN
    expect(a.tracks).toEqual([{ company: 'Delhivery', number: 'DL123', url: 'https://www.delhivery.com/track/package/DL123' }]);
    expect(b).toMatchObject({ status: { label: 'Cancelled', tone: 'bad' }, total: '₹199.50' });
  });
  test('status words', () => {
    expect(orderStatus({ fulfillments: { nodes: [{ latestShipmentStatus: 'DELIVERED' }] } })).toEqual({ label: 'Delivered', tone: 'ok' });
    expect(orderStatus({ fulfillmentStatus: 'UNFULFILLED' })).toEqual({ label: 'Order placed', tone: 'wait' });
    expect(orderStatus({ financialStatus: 'REFUNDED' })).toEqual({ label: 'Refunded', tone: 'bad' });
    expect(shortDate('nope')).toBe('');
  });
  test('bad answers are rejected', () => {
    expect(parseOrders(null)).toBeNull();
    expect(parseOrders({ errors: [{ message: 'x' }] })).toBeNull();
  });
  test('the request sends the token without a Bearer prefix, and a refused token signs out', async () => {
    await saveSession({ accessToken: 'shcat_T', refreshToken: 'R', expiresAt: Date.now() + 3_600_000 });
    const ok = fakeFetch({ ...DISCOVERY, 'https://account.maxsmile.in/customer/api/2026-10/graphql': () => ({ body: GQL }) });
    const r = await fetchOrders(cfg, ok.f);
    expect(r.ok).toBe(true);
    const g = ok.calls.find((c) => c.url.endsWith('/graphql'))!;
    expect((g.init!.headers as Record<string, string>).Authorization).toBe('shcat_T');
    const bad = fakeFetch({ ...DISCOVERY, 'https://account.maxsmile.in/customer/api/2026-10/graphql': () => ({ status: 401, body: {} }) });
    expect(await fetchOrders(cfg, bad.f)).toEqual({ ok: false, reason: 'signedOut' });
    expect(await loadSession()).toBeNull();
  });
  test('signed out without a token', async () => {
    expect(await fetchOrders(cfg, fakeFetch(DISCOVERY).f)).toEqual({ ok: false, reason: 'signedOut' });
    expect(await fetchOrders(null)).toEqual({ ok: false, reason: 'signedOut' });
  });
});
