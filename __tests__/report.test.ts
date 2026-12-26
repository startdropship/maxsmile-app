import { reportError, reportBase, resetReports } from '../src/lib/report';

test('reports stay off while no dashboard address is set', () => {
  const send = jest.fn(() => Promise.resolve(new Response()));
  expect(reportBase()).toBe('');
  expect(reportError('checkout_timeout', 1, send as unknown as typeof fetch)).toBe(false);
  expect(send).not.toHaveBeenCalled();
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
