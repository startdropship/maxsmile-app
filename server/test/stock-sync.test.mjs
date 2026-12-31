import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { dateInName, pickNewest, readSheet, readBulk, plan, parseCsv } from '../lib/stocksync.js';
import { parseFolderPage } from '../lib/drivepub.js';
import { checkCaller } from '../lib/stocksyncapi.js';

const NOW = Date.parse('2026-12-31T10:00:00Z');

test('dates in file names', () => {
  assert.equal(dateInName('Inventory file 31-12-2026.csv', NOW), '2026-12-31');
  assert.equal(dateInName('Inventory file 1.1.2027.csv', NOW), '2027-01-01');
  assert.equal(dateInName('Inventory 13th November.csv', NOW), '2026-11-13');
  assert.equal(dateInName('Inventory 14 Nov 2025.csv', NOW), '2025-11-14');
  assert.equal(dateInName('Products File.zip', NOW), null);
});

test('newest file goes by the date in the name, not upload time', () => {
  const f = pickNewest([
    { id: 'a', name: 'Inventory file 30-12-2026.csv', modifiedTime: '2026-12-31T09:00:00Z' },
    { id: 'b', name: 'Inventory file 31-12-2026.csv', modifiedTime: '2026-12-31T06:00:00Z' },
    { id: 'c', name: 'Products File-31-12-2026.zip' },
    { id: 'd', name: 'Inventory file 05-01-2027.csv' },
  ], NOW);
  assert.equal(f.id, 'b');
});

const csv = (rows) => ['Title,SKU,Location,Committed (not editable),Available (not editable),On hand (current)', ...rows].join('\n');

test('sheet: SKU case and spaces ignored, blanks skipped, too few rows refused', () => {
  const { stock, bad } = readSheet(csv(['"Mop, big",  AB-1 ,Shop,0,12,12', 'x,,Shop,0,5,5', 'y,ab-2,Shop,0,,0']), { minRows: 1 });
  assert.equal(stock.get('ab-1'), 12);
  assert.equal(stock.size, 1);
  assert.equal(bad, 1);
  assert.throws(() => readSheet(csv(['a,s1,Shop,0,1,1'])), /only 1 SKUs/);
  assert.throws(() => readSheet('a,b\n1,2', { minRows: 0 }), /no SKU/);
  assert.deepEqual(parseCsv('a,"b ""c""\nd",e\n'), [['a', 'b "c"\nd', 'e']]);
});

const E = 'gid://shopify/Location/1', L = 'gid://shopify/Location/2';
const v = (sku, vendor, levels, extra = {}) => ({ id: 'v' + sku, sku, vendor, title: sku, status: 'ACTIVE', item: 'i' + sku, tracked: true, levels, ...extra });

test('plan touches only the allowed vendor and makes the total equal the sheet', () => {
  const stock = new Map([['a', 10], ['b', 0], ['c', 50], ['d', 7], ['e', 3], ['f', 5]]);
  const p = plan({
    stock, editable: E, locked: L, vendors: ['Wukusy'], limits: { minMatched: 1, maxZeroShare: 1 },
    variants: [
      v('A', 'Wukusy', { [E]: 4, [L]: 0 }),            // 4 -> 10
      v('b', 'Wukusy', { [E]: 9 }),                     // 9 -> 0
      v('c', 'Wukusy', { [E]: 50, [L]: 0 }),            // already right
      v('d', 'Wukusy', { [L]: 2 }),                     // not at the editable location: add with 5
      v('e', 'Dropdash', { [E]: 99 }),                  // other vendor: never changed
      v('f', 'Wukusy', { [E]: 1, [L]: 8 }),             // locked shows more than the sheet
      v('zz', 'Wukusy', { [E]: 3 }),                    // not in the sheet: left alone
      v('a', 'Wukusy', { [E]: 1 }, { tracked: false }), // not tracked
    ],
  });
  assert.deepEqual(p.set.map((x) => [x.sku, x.from, x.to]), [['A', 4, 10], ['b', 9, 0], ['f', 1, 0]]);
  assert.deepEqual(p.activate.map((x) => [x.sku, x.to]), [['d', 5]]);
  assert.equal(p.same, 1);
  assert.deepEqual(p.otherVendorMatches.map((x) => x.sku), ['e']);
  assert.deepEqual(p.notInSheet.map((x) => x.sku), ['zz']);
  assert.deepEqual(p.untracked.map((x) => x.sku), ['a']);
  assert.deepEqual(p.lockedOver.map((x) => x.sku), ['f']);
  assert.equal(p.hold, null);
});

test('plan holds when too many in-stock products would go to zero', () => {
  const variants = [1, 2, 3, 4, 5].map((n) => v('s' + n, 'Wukusy', { [E]: 10 }));
  const stock = new Map([['s1', 0], ['s2', 0], ['s3', 0], ['s4', 5], ['s5', 5]]);
  const p = plan({ variants, stock, editable: E, locked: L, vendors: ['Wukusy'], limits: { minMatched: 1 } });
  assert.match(p.hold, /3 of 5/);
  assert.match(plan({ variants, stock, editable: E, locked: L, vendors: ['Wukusy'] }).hold, /only 5 products matched/);
});

test('bulk lines become variants with levels', () => {
  const lines = [
    { id: 'gid://shopify/Product/1', title: 'Mop', vendor: 'Wukusy', status: 'ACTIVE' },
    { id: 'gid://shopify/ProductVariant/11', sku: 'M1', inventoryItem: { id: 'gid://shopify/InventoryItem/111', tracked: true }, __parentId: 'gid://shopify/Product/1' },
    { location: { id: E }, quantities: [{ name: 'available', quantity: 7 }], __parentId: 'gid://shopify/ProductVariant/11' },
    { location: { id: L }, quantities: [{ name: 'available', quantity: 2 }], __parentId: 'gid://shopify/InventoryItem/111' },
  ].map((x) => JSON.stringify(x));
  const [x] = readBulk(lines);
  assert.equal(x.vendor, 'Wukusy');
  assert.deepEqual(x.levels, { [E]: 7, [L]: 2 });
});

test('bulk lines with the two locations asked by id', () => {
  const lines = [
    { id: 'gid://shopify/Product/1', title: 'Mop', vendor: 'Wukusy', status: 'ACTIVE' },
    { id: 'gid://shopify/ProductVariant/11', sku: 'M1', __parentId: 'gid://shopify/Product/1',
      inventoryItem: { id: 'gid://shopify/InventoryItem/111', tracked: true, ed: { quantities: [{ name: 'available', quantity: 5 }] }, lk: null } },
  ].map((x) => JSON.stringify(x));
  const [x] = readBulk(lines, { editable: E, locked: L });
  assert.deepEqual(x.levels, { [E]: 5 });
});

test('folder page parsing', () => {
  const html = '<div class="flip-entry"><a href="https://drive.google.com/file/d/1a8UoDXz_-9/view?usp=drive_web" target="_blank"><div class="flip-entry-info"><div class="flip-entry-title">Inventory file 31-12-2026.csv</div></div></a></div>';
  assert.deepEqual(parseFolderPage(html), [{ id: '1a8UoDXz_-9', name: 'Inventory file 31-12-2026.csv' }]);
});

test('only the stock-sync workflow on main may call', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' };
  const fetchFn = async () => ({ ok: true, json: async () => ({ keys: [jwk] }) });
  const make = (c) => {
    const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1' })).toString('base64url');
    const p = Buffer.from(JSON.stringify(c)).toString('base64url');
    const s = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`), privateKey).toString('base64url');
    return { headers: new Headers({ authorization: `Bearer ${h}.${p}.${s}` }) };
  };
  const good = { iss: 'https://token.actions.githubusercontent.com', aud: 'maxsmile-stock-sync', exp: NOW / 1000 + 300, nbf: NOW / 1000 - 10,
    repository: 'startdropship/maxsmile-app', ref: 'refs/heads/main', workflow_ref: 'startdropship/maxsmile-app/.github/workflows/stock-sync.yml@refs/heads/main' };
  assert.equal(await checkCaller(make(good), NOW, fetchFn), '');
  assert.equal(await checkCaller(make({ ...good, ref: 'refs/heads/x' }), NOW, fetchFn), 'wrong workflow');
  assert.equal(await checkCaller(make({ ...good, repository: 'someone/fork' }), NOW, fetchFn), 'wrong workflow');
  assert.equal(await checkCaller(make({ ...good, exp: NOW / 1000 - 1 }), NOW, fetchFn), 'expired');
  assert.equal(await checkCaller({ headers: new Headers() }, NOW, fetchFn), 'no token');
  const t = make(good); const bad = t.headers.get('authorization').slice(0, -4) + 'AAAA';
  assert.equal(await checkCaller({ headers: new Headers({ authorization: bad }) }, NOW, fetchFn), 'bad signature');
});

import { keyOk } from '../lib/stocksyncapi.js';
import nodeCrypto from 'node:crypto';
test('timer key: only the key whose sha256 is stored passes', () => {
  const h = nodeCrypto.createHash('sha256').update('k-123').digest('hex');
  assert.equal(keyOk('k-123', h), true);
  assert.equal(keyOk('k-124', h), false);
  assert.equal(keyOk('', h), false);
  assert.equal(keyOk('k-123', ''), false);
  assert.equal(keyOk('k-123', 'zz'), false);
});

import { pickClear } from '../lib/stocksyncapi.js';
test('clear picks only allowed, active, sheet-0, unordered SKUs with locked stock', () => {
  const sheet = new Map([['a', 0], ['b', 0], ['c', 5], ['d', 0], ['e', 0], ['f', 0]]);
  const variants = [
    { sku: 'A', vendor: 'Wukusy', status: 'ACTIVE', level: 'L1', locked: 9 },
    { sku: 'b', vendor: 'MaxSmile', status: 'ACTIVE', level: 'L2', locked: 9 },
    { sku: 'c', vendor: 'Wukusy', status: 'ACTIVE', level: 'L3', locked: 9 },
    { sku: 'd', vendor: 'Wukusy', status: 'ACTIVE', level: 'L4', locked: 9 },
    { sku: 'e', vendor: 'Wukusy', status: 'DRAFT', level: 'L5', locked: 9 },
    { sku: 'f', vendor: 'wukusy', status: 'ACTIVE', level: 'L6', locked: 0 },
    { sku: 'z', vendor: 'Wukusy', status: 'ACTIVE', level: 'L7', locked: 9 },
  ];
  const r = pickClear({ list: ['a', 'b', 'c', 'd', 'e', 'f'], variants, sheet, vendors: ['Wukusy'], ordered: new Set(['d']) });
  assert.deepEqual(r.rows.map((x) => x.level), ['L1']);
  assert.equal(r.otherVendor, 1); assert.equal(r.sheetNot0, 1); assert.equal(r.ordered, 1); assert.equal(r.notActive, 1); assert.equal(r.noLockedStock, 1);
});
