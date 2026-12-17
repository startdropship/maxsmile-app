import { dayOf, ordersSummary } from '../src/lib/account';
import { viewOf } from '../src/components/Account';

jest.mock('../src/components/Support', () => () => null);

describe('account summary for the shop page', () => {
  it('formats dates in India time', () => {
    expect(dayOf('2026-12-04T20:00:00Z')).toBe('5 Dec 2026');
    expect(dayOf('nonsense')).toBe('');
  });
  it('is signed out without an order list', () => {
    expect(ordersSummary({ signedIn: false, name: '', points: 5, pending: 0, history: [], firstAppOrder: true, orders: null })).toEqual({ in: false });
  });
  it('carries the points balance and history when signed in', () => {
    const s = ordersSummary({
      signedIn: true, name: 'Asha Singh', points: 200.7, pending: 249, firstAppOrder: false,
      history: [{ title: 'Order #1', at: '2026-12-01T10:00:00Z', points: 200, status: 'ok' }],
      orders: { name: 'Asha', email: '', orders: [] } as never,
    }) as { in: boolean; name: string; pts: number; pp: number; ph: unknown[] };
    expect(s.in).toBe(true);
    expect(s.name).toBe('Asha');
    expect(s.pts).toBe(200);
    expect(s.pp).toBe(249);
    expect(s.ph).toEqual([['Order #1', '1 Dec 2026', 200, 'ok']]);
  });
});

describe('account pages', () => {
  it('opens the right page for each path', () => {
    expect(viewOf('/profile')).toBe('home');
    expect(viewOf('/account')).toBe('home');
    expect(viewOf('/points')).toBe('points');
    expect(viewOf('/addresses')).toBe('addresses');
    expect(viewOf('/support')).toBe('support');
    expect(viewOf('/orders')).toBe('orders');
    expect(viewOf(null)).toBe('orders');
  });
});
