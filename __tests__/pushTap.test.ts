// A tapped order notification opens the Orders tab once, also when the tap started the app.
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('../src/lib/msAuth', () => ({ registerPush: jest.fn() }));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => ({}) }));
jest.mock('expo-constants', () => ({ default: { executionEnvironment: 'standalone' } }));
const mockN = { last: null as unknown, on: null as null | ((r: unknown) => void), removed: 0 };
jest.mock('expo-notifications', () => ({
  getLastNotificationResponse: () => mockN.last,
  clearLastNotificationResponse: () => { mockN.last = null; },
  addNotificationResponseReceivedListener: (f: (r: unknown) => void) => { mockN.on = f; return { remove: () => { mockN.removed++; } }; },
}));
import { linkOfTap, onPushTap } from '../src/lib/push';

const tap = (data: unknown) => ({ notification: { request: { content: { data } } } });

test('only the known screen is opened', () => {
  expect(linkOfTap(tap({ open: 'orders' }))).toBe('maxsmile://?start=orders');
  for (const bad of [null, {}, tap(undefined), tap({ open: 'https://evil.example' }), tap({ url: 'x' })]) expect(linkOfTap(bad)).toBeNull();
});
test('a tap that started the app, then one while it runs', () => {
  const open = jest.fn();
  mockN.last = tap({ open: 'orders' });
  const off = onPushTap(open);
  expect(open).toHaveBeenCalledTimes(1);
  expect(mockN.last).toBeNull();
  mockN.on!(tap({ open: 'orders' }));
  expect(open).toHaveBeenCalledTimes(2);
  off();
  expect(mockN.removed).toBe(1);
});
