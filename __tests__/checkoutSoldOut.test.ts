import vm from 'node:vm';
import { checkoutScript } from '../src/lib/checkout';
import store from '../stores/active';

// Runs the checkout script against a fake store page and records what it sends back.
async function run(product: object, line: { id: number; quantity: number; h: string }) {
  const posts: { t: string; d: string }[] = [];
  const added: unknown[] = [];
  const res = (body: unknown, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 422, json: () => Promise.resolve(body) });
  const fetch = (url: string, o?: { body?: string }) => {
    if (url.startsWith('/products/')) return res(product);
    if (url === '/cart/clear.js') return res({});
    if (url === '/cart/add.js') {
      added.push(JSON.parse(o!.body!));
      return res({ items: [{ quantity: 1 }] });
    }
    return res({ item_count: 1 });
  };
  const ctx: Record<string, unknown> = {
    location: { hostname: store.domain, pathname: '/' },
    sessionStorage: { getItem: () => null, removeItem: () => {} },
    document: { getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {} }), head: { appendChild: () => {} }, body: { appendChild: () => {} } },
    fetch,
    setTimeout: () => 0,
    console,
    window: {} as Record<string, unknown>,
    JSON, Promise, String, Number, Error,
  };
  (ctx.window as Record<string, unknown>).ReactNativeWebView = { postMessage: (m: string) => posts.push(JSON.parse(m)) };
  vm.runInNewContext(checkoutScript([line], 1, ''), ctx);
  await new Promise((r) => setTimeout(r, 20));
  return { posts, added };
}

const prod = { title: 'Tee', variants: [{ id: 11, available: false }, { id: 12, available: true }] };

test('a sold-out size stops the order instead of swapping in another size', async () => {
  const { posts, added } = await run(prod, { id: 11, quantity: 1, h: 'tee' });
  expect(posts.find((p) => p.t === 'error')?.d).toMatch(/^SOLDOUT:Tee/);
  expect(added).toHaveLength(0);
});

test('an available size goes to the cart as it is', async () => {
  const { added } = await run(prod, { id: 12, quantity: 1, h: 'tee' });
  expect(added).toEqual([{ items: [{ id: 12, quantity: 1 }] }]);
});
