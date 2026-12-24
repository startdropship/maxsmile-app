import vm from 'node:vm';
import { checkoutScript } from '../src/lib/checkout';
import store from '../stores/active';

// The app's first-order code must be on the store cart before the checkout opens, or the
// checkout would show a higher price than the app did.
async function run(cartAfter: (n: number) => unknown, failUpdates = 0) {
  const posts: { t: string; d: string }[] = [];
  let updates = 0, reads = 0;
  const res = (body: unknown, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });
  const fetch = (url: string) => {
    if (url.startsWith('/products/')) return res({ title: 'Juicer', variants: [{ id: 5, available: true }] });
    if (url === '/cart/clear.js') return res({});
    if (url === '/cart/add.js') return res({ items: [{ quantity: 1 }] });
    if (url === '/cart/update.js') { updates++; return updates <= failUpdates ? Promise.reject(new Error('network')) : res({}); }
    if (url.startsWith('/discount/')) return res({});
    if (url === '/cart.js') { reads++; return res(cartAfter(reads)); }
    return res({});
  };
  const ctx: Record<string, unknown> = {
    location: { hostname: store.domain, pathname: '/' },
    sessionStorage: { getItem: () => null, removeItem: () => {} },
    document: { getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {} }), head: { appendChild: () => {} }, body: { appendChild: () => {} } },
    fetch,
    setTimeout: (f: () => void) => { Promise.resolve().then(f); return 0; },
    console,
    navigator: { userAgent: 'test' },
    window: {} as Record<string, unknown>,
    JSON, Promise, String, Number, Error,
  };
  (ctx.window as Record<string, unknown>).ReactNativeWebView = { postMessage: (m: string) => posts.push(JSON.parse(m)) };
  vm.runInNewContext(checkoutScript([{ id: 5, quantity: 1, h: 'juicer' } as never], 1, 'APP50-TEST1'), ctx);
  await new Promise((r) => setTimeout(r, 50));
  return { posts, updates };
}
const withCode = { item_count: 1, total_price: 124900, discount_codes: [{ code: 'APP50-TEST1', applicable: true }] };
const without = { item_count: 1, total_price: 129900, discount_codes: [] };

test('the code is on the cart: checkout goes ahead', async () => {
  const { posts } = await run(() => withCode);
  expect(posts.find((p) => p.t === 'cart')).toBeTruthy();
  expect(posts.find((p) => p.t === 'error' && p.d === 'DISCOUNT')).toBeFalsy();
});

test('a dropped connection on the first try is retried', async () => {
  const { posts, updates } = await run(() => withCode, 1);
  expect(updates).toBe(2);
  expect(posts.find((p) => p.t === 'cart')).toBeTruthy();
});

test('the code never sticks: checkout stops with a clear error, not a higher price', async () => {
  const { posts, updates } = await run(() => without);
  expect(updates).toBe(3);
  expect(posts.find((p) => p.t === 'cart')).toBeFalsy();
  expect(posts.find((p) => p.t === 'error')?.d).toBe('DISCOUNT');
});
