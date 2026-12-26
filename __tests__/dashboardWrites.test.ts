// What the dashboard saves must be read the same way by the app, or a change would be dropped silently.
import { parseControl, controlToPage, BLOCKED_CODES } from '../src/lib/appControl';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const R = require('../dashboard/lib/rules.js');

const asApp = (fields: { key: string; value: string }[]) => parseControl([{ fields }]);

test('the dashboard defaults, saved, read back identically in the app', () => {
  const c = R.cleanControl(R.DEFAULTS);
  const got = asApp(R.controlFields(c));
  expect(got).not.toBeNull();
  expect(got!.first).toEqual(c.offers.first);
  expect(got!.freeFrom).toBe(300);
  expect(got!.fee).toBe(50);
  expect(got!.pay).toEqual(c.offers.pay);
  expect(got!.coupons).toEqual(c.coupons.filter((x: { on: boolean }) => x.on).map(({ code, text }: { code: string; text: string }) => ({ code, text })));
  expect(got!.rows).toEqual(c.rows);
  expect(got!.categories).toEqual(c.categories);
});

test('every change the dashboard allows survives the app check', () => {
  const c = R.cleanControl({
    offers: { first: { on: true, amount: 1000, code: 'abc-12' }, freeFrom: 100000, fee: 0, pay: [{ name: 'UPI', off: 0, on: false }, { name: 'Paytm wallet', off: 25, on: true }] },
    coupons: [{ code: 'SAVE10', text: 'Ten off', on: true }, { code: 'LATER', text: 'Later', on: false }],
    rows: { bestsellers: 'kitchen-1', deals: 'a' },
    categories: [{ id: 'pets', on: true }, { id: 'home', on: false }],
  });
  const got = asApp(R.controlFields(c))!;
  expect(got.first).toEqual({ on: true, amount: 1000, code: 'ABC-12' });
  expect(controlToPage(got)!.pay).toEqual([['Paytm wallet', 25]]);
  expect(got.coupons).toEqual([{ code: 'SAVE10', text: 'Ten off' }]);
  expect(got.categories![0]).toEqual({ id: 'pets', on: true });
  expect(got.categories).toHaveLength(17);
  const off = asApp(R.controlFields(R.cleanControl({ ...R.DEFAULTS, offers: { ...R.DEFAULTS.offers, first: { on: false, amount: 50, code: '' } } })))!;
  expect(off.first).toEqual({ on: false, amount: 50, code: '' });
});

test('both sides block the same codes', () => {
  expect(R.BLOCKED).toEqual(BLOCKED_CODES);
  for (const b of BLOCKED_CODES) expect(() => R.code(b)).toThrow();
});

test('the dashboard knows the same categories as the app page', () => {
  const html = require('../src/web/appHtml').default as string;
  for (const [id] of R.CATEGORIES) expect(html.includes(`"id": "${id}"`) || html.includes(`"id":"${id}"`)).toBe(true);
});
