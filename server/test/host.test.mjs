import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { handle } from '../host.js';

test('the one-process host answers the same addresses as Vercel', async () => {
  const s = http.createServer(handle);
  await new Promise((ok) => s.listen(0, ok));
  const base = `http://127.0.0.1:${s.address().port}`;
  const h = await fetch(base + '/api/health');
  assert.equal(h.status, 200);
  assert.equal((await h.json()).ok, true);
  assert.equal((await fetch(base + '/api/nope')).status, 404);
  assert.equal((await fetch(base + '/api/../package.json')).status, 404);
  assert.equal((await fetch(base + '/api/health', { method: 'DELETE' })).status, 405);
  s.close();
});
