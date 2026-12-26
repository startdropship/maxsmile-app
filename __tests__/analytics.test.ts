import { cleanEvent, PAGE_EVENTS } from '../src/lib/analytics';

test('only known events pass', () => {
  expect(cleanEvent('made_up', {})).toBeNull();
  for (const n of PAGE_EVENTS) expect(cleanEvent(n, { search_term: 'juicer' })).not.toBeNull();
});

test('items, money and the offer code are cleaned; no contact details get through', () => {
  const p = cleanEvent('begin_checkout', {
    value: '1299', coupon: 'app50-36w4mukp7p5b',
    items: [{ item_id: 'electric-usb-rechargeable-citrus-juicer', item_name: 'Juicer', item_category: 'kitchen', price: 1299, quantity: 1 }, { item_id: 'x', item_name: 'call 98765 43210' }, 'bad'],
    email: 'a@b.c', phone: '9876543210',
  })!;
  expect(p.currency).toBe('INR');
  expect(p.value).toBe(1299);
  expect(p.coupon).toBe('APP50-36W4MUKP7P5B');
  expect(p.items).toEqual([{ item_id: 'electric-usb-rechargeable-citrus-juicer', item_name: 'Juicer', item_category: 'kitchen', price: 1299, quantity: 1 }]);
  expect(JSON.stringify(p)).not.toMatch(/a@b|98765/);
});

test('a search term that looks like an email or phone number is dropped', () => {
  expect(cleanEvent('search', { search_term: 'Neck Fan' })!.search_term).toBe('neck fan');
  expect(cleanEvent('search', { search_term: 'me@x.com' })).toBeNull();
  expect(cleanEvent('search', { search_term: '+91 98765 43210' })).toBeNull();
});

test('the shop page sends these events', () => {
  const html = require('../src/web/appHtml').default as string;
  for (const n of ['view_item', 'add_to_cart', 'remove_from_cart', 'view_cart', 'search', 'begin_checkout', 'select_promotion']) expect(html).toContain(`'${n}'`);
});

test('Firebase 27 core module name is the one the app looks for', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../node_modules/@react-native-firebase/app/lib/internal/constants.ts'), 'utf8') as string;
  const name = /APP_NATIVE_MODULE\s*=\s*'([^']+)'/.exec(src)![1];
  expect(require('fs').readFileSync(require.resolve('../src/lib/analytics.ts'), 'utf8')).toContain(`'${name}'`);
});
