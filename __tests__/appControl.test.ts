import APP_HTML from '../src/web/appHtml';
import { parseControl, controlToPage } from '../src/lib/appControl';

const blocked = ['WELCOME', 'COMEBACK'].map((w) => w + '10');
const node = (f: Record<string, unknown>) => [{ handle: 'main', fields: Object.entries(f).map(([key, v]) => ({ key, value: JSON.stringify(v) })) }];

test('App control: good values pass, bad ones are dropped, blocked codes never pass', () => {
  const c = parseControl(node({
    offers: { first: { on: true, amount: 75, code: 'app75-first' }, freeFrom: 399, fee: 49, pay: [{ name: 'UPI', off: 75, on: true }, { name: 'CRED', off: 'x', on: true }] },
    coupons: [{ code: blocked[0], text: 'never' }, { code: 'UPI75', text: '₹75 off on UPI' }, { code: 'X', text: 'too short' }],
    rows: { bestsellers: 'best-seller', deals: 'BAD HANDLE' },
    categories: [{ id: 'kitchen', on: true }, { id: 'kids', on: false }, { id: 'kitchen' }, { id: '<b>' }],
  }))!;
  expect(c.first).toEqual({ on: true, amount: 75, code: 'APP75-FIRST' });
  expect(c.freeFrom).toBe(399);
  expect(c.fee).toBe(49);
  expect(c.pay).toEqual([{ name: 'UPI', off: 75, on: true }]);
  expect(c.coupons).toEqual([{ code: 'UPI75', text: '₹75 off on UPI' }]);
  expect(c.rows).toEqual({ bestsellers: 'best-seller', deals: '' });
  expect(c.categories).toEqual([{ id: 'kitchen', on: true }, { id: 'kids', on: false }]);
  const p = controlToPage(c)!;
  expect(p.fa).toBe(75);
  expect(JSON.stringify(p)).not.toContain(blocked[0]);
});

test('App control: an offer that is on but has no valid code is not used', () => {
  const c = parseControl(node({ offers: { first: { on: true, amount: 50, code: blocked[1] } } }))!;
  expect(c.first).toBeNull();
  expect(parseControl([])).toBeNull();
  expect(parseControl(node({ offers: '{not json' }))!.first).toBeNull();
});

test('the page checks App control again and refuses blocked codes', () => {
  const m = /window\.__cleanCtl=(function\([\s\S]*?\});\n/.exec(APP_HTML);
  expect(m).toBeTruthy();
  const clean = new Function(`return (${m![1]});`)() as (r: unknown) => Record<string, unknown> | null;
  const o = clean({ fo: true, fa: 75, fs: 399, sf: 49, pay: [['UPI', 75], ['<x>', 'y']], cp: [[blocked[0], 'no'], ['UPI75', 'yes']], best: 'best-seller', deals: '../x', cats: [['kitchen', true], ['K!', true]] })!;
  expect(o.fa).toBe(75);
  expect(o.pay).toEqual([['UPI', 75]]);
  expect(o.cp).toEqual([['UPI75', 'yes']]);
  expect(o.deals).toBe('');
  expect(o.cats).toEqual([['kitchen', true]]);
  expect(clean({ fo: true })!.fo).toBeNull();
});
