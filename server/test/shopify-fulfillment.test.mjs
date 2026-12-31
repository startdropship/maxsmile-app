import test from 'node:test';
import assert from 'node:assert/strict';
import { GET, FIELDS } from '../api/shopify-fulfillment.js';
Object.assign(process.env, { VERCEL_PROJECT_PRODUCTION_URL: 'a.example', PUSH_LIVE: '', PUSH_TEST_CUSTOMERS: '' });
const mk = (nodes) => { const calls = []; return Object.assign(async (q, v) => { calls.push([q, v]); return /^\{webhook/.test(q) ? { webhookSubscriptions: { nodes } } : /Create\(/.test(q) ? { webhookSubscriptionCreate: { userErrors: [] } } : { webhookSubscriptionDelete: { userErrors: [] } }; }, { calls }); };
const get = async (run, q = '?sync=1') => (await GET(new Request('http://x/api/shopify-fulfillment' + q), null, run)).json();
const U = 'https://a.example/api/shopify-fulfillment';

test('test customers only: the shipping notice is added once, for this address, without customer fields', async () => {
  process.env.PUSH_TEST_CUSTOMERS = '123456';
  const r = mk([]); const o = await get(r);
  assert.deepEqual(o, { ok: true, live: false, test: true, shopify: 'added' });
  assert.match(r.calls[1][0], /topic:FULFILLMENTS_CREATE/); assert.equal(r.calls[1][1].w.uri, U);
  assert.ok(!JSON.stringify(o).includes('123456'));
  for (const f of FIELDS) assert.ok(!/customer|address|phone|email|destination/.test(f), f);
  assert.equal((await get(mk([{ id: 'm', uri: U }]))).shopify, 'already on');
});
test('off: the notice is removed, others stay', async () => {
  process.env.PUSH_TEST_CUSTOMERS = '';
  const r = mk([{ id: 'm', uri: U }, { id: 'x', uri: 'https://other.example/' }]);
  assert.equal((await get(r)).shopify, 'removed'); assert.equal(r.calls.length, 2); assert.deepEqual(r.calls[1][1], { id: 'm' });
});
test('a plain look changes nothing', async () => { const r = mk([]); assert.equal((await get(r, '')).shopify, undefined); assert.equal(r.calls.length, 0); });
