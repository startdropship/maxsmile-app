import { reportError, reportBase, resetReports } from '../src/lib/report';

test('the live store reports to an https dashboard', () => {
  expect(reportBase()).toMatch(/^https:\/\/[^/]+$/);
  expect(typeof reportError).toBe('function');
});

test('reports stay off while no dashboard address is set', () => {
  jest.resetModules();
  jest.doMock('../stores/active', () => ({ __esModule: true, default: { dashboard: { url: '' } } }));
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const r = require('../src/lib/report');
  const send = jest.fn(() => Promise.resolve(new Response()));
  expect(r.reportBase()).toBe('');
  expect(r.reportError('checkout_timeout', 1, send)).toBe(false);
  expect(send).not.toHaveBeenCalled();
  jest.dontMock('../stores/active');
});

test('with an address, a report is a count only and once a minute per kind', () => {
  jest.resetModules();
  jest.doMock('../stores/active', () => ({ __esModule: true, default: { dashboard: { url: 'https://dash.example.in/' } } }));
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const r = require('../src/lib/report');
  r.resetReports();
  const send = jest.fn(() => Promise.resolve(new Response()));
  expect(r.reportError('checkout_timeout', 1000, send)).toBe(true);
  expect(r.reportError('checkout_timeout', 2000, send)).toBe(false);
  expect(r.reportError('orders_failed', 2000, send)).toBe(true);
  expect(r.reportError('made_up', 2000, send)).toBe(false);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0]).toEqual(['https://dash.example.in/api/app-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"kind":"checkout_timeout"}' }]);
  resetReports();
});
