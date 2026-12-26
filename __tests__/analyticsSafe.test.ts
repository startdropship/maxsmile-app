// A Firebase call that returns nothing (or throws) must never close the app: this crashed versionCode 6.
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, NativeModules: {}, TurboModuleRegistry: { get: (n: string) => (n === 'NativeRNFBTurboApp' ? {} : undefined) } }));
const mockLogEvent = jest.fn(() => undefined);
const mockLogAppOpen = jest.fn(() => { throw new Error('boom'); });
jest.mock('@react-native-firebase/analytics', () => ({ getAnalytics: () => ({}), logEvent: mockLogEvent, logAppOpen: mockLogAppOpen }), { virtual: false });

import { track, trackAppOpen, _reset } from '../src/lib/analytics';

test('a call that returns nothing or throws is swallowed', async () => {
  _reset();
  expect(() => track('view_item', { items: [{ item_id: 'a', item_name: 'A', price: 10 }], value: 10 })).not.toThrow();
  expect(() => trackAppOpen()).not.toThrow();
  await new Promise((r) => setTimeout(r, 0));
  expect(mockLogEvent).toHaveBeenCalledTimes(1);
  expect((mockLogEvent.mock.calls[0] as unknown[])[1]).toBe('view_item');
  expect(mockLogAppOpen).toHaveBeenCalledTimes(1);
});
