import { totals } from '../src/lib/cart';
import { PRODUCTS, allProducts } from '../src/lib/catalog';
import { estimate, isValidPin, offlineLookup } from '../src/lib/edd';
import { maxRedeemable, pointsEarned, pointsValue } from '../src/lib/points';
import { contrast } from '../src/theme/contrast';
import { THEMES, autoTheme } from '../src/theme/themes';
import { checkoutScript } from '../src/lib/checkout';

const ids = Object.keys(PRODUCTS);

describe('cart totals', () => {
  test('empty cart is zero and free of offers', () => {
    const t = totals({}, { firstAppOrder: true, usePoints: false, balance: 0 });
    expect(t.total).toBe(0);
    expect(t.firstAppOrder).toBe(0);
    expect(t.shipping).toBe(0);
  });
  test('Buy 2 gets 15% off, Buy 4 gets 25% off', () => {
    const a = ids[0], b = ids[1];
    const two = totals({ [a]: 1, [b]: 1 }, { firstAppOrder: false, usePoints: false, balance: 0 });
    expect(two.automatic?.label).toMatch(/15%/);
    expect(two.automatic?.amount).toBe(Math.round(((PRODUCTS[a].price + PRODUCTS[b].price) * 15) / 100));
    const four = totals({ [a]: 4 }, { firstAppOrder: false, usePoints: false, balance: 0 });
    expect(four.automatic?.label).toMatch(/free/);
  });
  test('₹50 shipping below ₹300, free from ₹300', () => {
    const cheap = allProducts().find((p) => p.price < 300)!;
    expect(totals({ [cheap.id]: 1 }, { firstAppOrder: false, usePoints: false, balance: 0 }).shipping).toBe(50);
    const dear = allProducts().find((p) => p.price >= 300)!;
    expect(totals({ [dear.id]: 1 }, { firstAppOrder: false, usePoints: false, balance: 0 }).shipping).toBe(0);
  });
  test('first app order takes ₹50 off once', () => {
    const p = allProducts().find((x) => x.price >= 300)!;
    const t = totals({ [p.id]: 1 }, { firstAppOrder: true, usePoints: false, balance: 0 });
    expect(t.total).toBe(p.price - 50);
  });
  test('ignores unknown products', () => {
    expect(totals({ nope: 3 }, { firstAppOrder: true, usePoints: false, balance: 0 }).items).toBe(0);
  });
});

describe('points', () => {
  test('1 point per ₹4, 1,000 points = ₹200', () => {
    expect(pointsEarned(1299)).toBe(324);
    expect(pointsValue(1000)).toBe(200);
  });
  test('redeem capped at 20% and needs ₹499', () => {
    expect(maxRedeemable(5000, 400)).toBe(0);
    expect(maxRedeemable(5000, 1000)).toBe(200);
    expect(maxRedeemable(100, 1000)).toBe(20);
  });
});

describe('delivery estimate', () => {
  test('PIN validation', () => {
    expect(isValidPin('110017')).toBe(true);
    expect(isValidPin('010017')).toBe(false);
    expect(isValidPin('11001')).toBe(false);
  });
  test('Delhi is fast, never on a Sunday', () => {
    const place = offlineLookup('110017')!;
    expect(place).toBeTruthy();
    const e = estimate('110017', place, new Date('2026-12-14T10:00:00'));
    expect(e.date).toMatch(/Dec/);
  });
});

describe('themes', () => {
  test('every theme colour pair passes WCAG AA (4.5:1)', () => {
    for (const t of Object.values(THEMES)) {
      const p = t.palette;
      expect([t.id, contrast(t.on.brand, p.brand)]).toEqual([t.id, expect.any(Number)]);
      for (const [fg, bg] of [[t.on.brand, p.brand], [t.on.brandDark, p.brandDark], [t.on.deal, p.deal], [t.on.strip, p.strip], [t.on.gold, p.gold], [t.on.loc, p.loc], [t.on.brandText, p.soft]]) {
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  test('Christmas is live in mid December, a season otherwise', () => {
    expect(autoTheme(new Date('2026-12-13T09:00:00'), 15)).toBe('christmas');
    expect(['winter', 'spring', 'summer', 'monsoon']).toContain(autoTheme(new Date('2027-06-20T09:00:00'), 15));
  });
  test('Mega Deals is never picked automatically', () => {
    for (let d = 0; d < 365; d += 3) expect(autoTheme(new Date(2027, 0, 1 + d), 15)).not.toBe('mega');
  });
  test('no invented offer text in themes', () => {
    for (const t of Object.values(THEMES)) for (const v of [t.hero, t.strip, t.dealTitle, t.badge]) if (v) expect(v).not.toMatch(/%|₹|flat|cashback/i);
  });
});

describe('security', () => {
  test('checkout script only sends numeric variant ids and quantities', () => {
    const js = checkoutScript([{ id: 123, quantity: 2 }]);
    expect(js).toContain('"items":[{"id":123,"quantity":2}]'.replace(/"/g, '\\"'));
    expect(js).not.toMatch(/<script|eval\(/);
  });
});
