import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stockSyncCheck } from '../lib/health.js';

const NOW = Date.parse('2027-01-01T11:30:00Z');
const d = (r) => ({ shop: { metafield: r ? { value: JSON.stringify(r) } : null } });
const good = { at: '2027-01-01T08:05:00Z', status: 'done', mode: 'live', file: 'Inventory file 01-01-2027.csv', to_change: 12, to_add_at_location: 0, already_right: 2400, errors: [] };

test('stock sync health', () => {
  assert.equal(stockSyncCheck(d(good), NOW).state, 'ok');
  assert.match(stockSyncCheck(d(good), NOW).msg, /12 changed/);
  assert.equal(stockSyncCheck(d(null), NOW).state, 'bad');
  assert.equal(stockSyncCheck(d({ ...good, at: '2026-12-31T18:00:00Z' }), NOW).state, 'bad');
  assert.equal(stockSyncCheck(d({ at: good.at, status: 'skipped', reason: 'no dated inventory file in the folder' }), NOW).state, 'bad');
  assert.equal(stockSyncCheck(d({ ...good, hold: '900 of 1000 would go to 0' }), NOW).state, 'bad');
  assert.equal(stockSyncCheck(d({ ...good, status: 'error', errors: ['x'] }), NOW).state, 'bad');
  assert.equal(stockSyncCheck(d({ ...good, mode: 'dry run' }), NOW).state, 'warn');
});

test('a run is missed only 3 hours after its planned time, so mornings stay green', () => {
  const at = (last, now) => stockSyncCheck(d({ ...good, at: last }), Date.parse(now)).state;
  assert.equal(at('2026-12-31T14:06:00Z', '2027-01-01T03:30:00Z'), 'ok'); // the daily outside check, 9 AM
  assert.equal(at('2026-12-31T14:06:00Z', '2027-01-01T10:59:00Z'), 'ok');
  assert.equal(at('2026-12-31T14:06:00Z', '2027-01-01T11:00:00Z'), 'bad'); // 1:30 PM run never came
  assert.equal(at('2027-01-01T08:05:00Z', '2027-01-01T16:59:00Z'), 'ok');
  assert.equal(at('2027-01-01T08:05:00Z', '2027-01-01T17:00:00Z'), 'bad'); // 7:30 PM run never came
  assert.equal(at('2027-01-01T08:05:00Z', '2027-01-02T01:00:00Z'), 'bad');
  assert.equal(at('not a date', '2027-01-02T01:00:00Z'), 'bad');
});
