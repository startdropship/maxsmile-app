import fs from 'fs';
import path from 'path';
import { autoTheme } from '../src/theme/themes';
import { SEASON_ICONS, iconForDate } from '../src/lib/seasonIcon';

const at = (iso: string) => new Date(`${iso}T09:00:00`);

describe('iconForDate follows the in-app theme calendar', () => {
  test('20 Dec 2026 is Christmas', () => expect(iconForDate(at('2026-12-20'))).toBe('Christmas'));
  test('30 Dec 2026 is New Year', () => expect(iconForDate(at('2026-12-30'))).toBe('NewYear'));
  test('20 Jan 2027 is the Republic Day theme, which has no icon, so the default icon shows', () => {
    expect(autoTheme(at('2027-01-20'))).toBe('republic');
    expect(iconForDate(at('2027-01-20'))).toBeNull();
  });
  test('10 Sep 2027 is Onam (Navratri has already started, Onam is nearer)', () => {
    expect(iconForDate(at('2027-09-10'))).toBe('Onam');
  });
  test('25 Oct 2027 is Diwali', () => expect(iconForDate(at('2027-10-25'))).toBe('Diwali'));
  test('dates outside the festival list fall back to the season', () => {
    expect(iconForDate(at('2029-07-01'))).toBe('Monsoon');
    expect(iconForDate(at('2026-05-10'))).toBe('Summer');
    expect(iconForDate(at('2028-12-01'))).toBe('Winter');
    expect(iconForDate(at('2029-03-01'))).toBeNull(); // spring has no icon
  });
  test('icon and in-app theme agree on every day of 2027', () => {
    for (let d = at('2027-01-01'); d.getFullYear() === 2027; d = new Date(+d + 864e5)) {
      expect(iconForDate(d)).toBe(SEASON_ICONS[autoTheme(d)] ?? null);
    }
  });
});

test('every icon name is configured in app.json and its files exist', () => {
  const root = path.join(__dirname, '..');
  const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  const plugin = app.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-alternate-app-icons');
  expect(plugin).toBeTruthy();
  const byName = Object.fromEntries((plugin[1] as { name: string; ios: string; android: Record<string, string> }[]).map((i) => [i.name, i]));
  for (const name of Object.values(SEASON_ICONS)) {
    const icon = byName[name];
    expect([name, !!icon]).toEqual([name, true]);
    for (const f of [icon.ios, icon.android.foregroundImage, icon.android.backgroundImage]) {
      expect([f, fs.existsSync(path.join(root, f))]).toEqual([f, true]);
    }
  }
});

describe('switching the icon', () => {
  afterEach(() => jest.resetModules());

  test('is a silent no-op without the native module (Expo Go, web, tests)', async () => {
    const m = require('../src/lib/seasonIcon');
    expect(m.iconModule()).toBeNull();
    await expect(m.syncSeasonIcon(at('2026-12-20'))).resolves.toBeUndefined();
    const stop = m.startSeasonIcon();
    expect(typeof stop).toBe('function');
    stop();
  });

  test('switches once per theme change and remembers it', async () => {
    const native = { supportsAlternateIcons: true, getAppIconName: jest.fn(() => null), setAlternateAppIcon: jest.fn(async (n: string | null) => n) };
    jest.doMock('expo', () => ({ requireOptionalNativeModule: () => ({}) }));
    jest.doMock('expo-alternate-app-icons', () => native);
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    await AsyncStorage.clear();
    const m = require('../src/lib/seasonIcon');
    await m.syncSeasonIcon(at('2026-12-20'));
    expect(native.setAlternateAppIcon).toHaveBeenCalledWith('Christmas');
    await m.syncSeasonIcon(at('2026-12-21')); // same theme: no second switch, no second iOS notice
    expect(native.setAlternateAppIcon).toHaveBeenCalledTimes(1);
    await m.syncSeasonIcon(at('2026-12-30')); // new theme
    expect(native.setAlternateAppIcon).toHaveBeenLastCalledWith('NewYear');
    native.getAppIconName.mockReturnValue('NewYear' as never);
    await m.syncSeasonIcon(at('2026-12-31')); // already showing: nothing to do
    expect(native.setAlternateAppIcon).toHaveBeenCalledTimes(2);
  });

  test('a failing native call never throws', async () => {
    const native = { supportsAlternateIcons: true, getAppIconName: () => { throw new Error('boom'); }, setAlternateAppIcon: jest.fn() };
    jest.doMock('expo', () => ({ requireOptionalNativeModule: () => ({}) }));
    jest.doMock('expo-alternate-app-icons', () => native);
    const m = require('../src/lib/seasonIcon');
    await expect(m.syncSeasonIcon(at('2026-12-20'))).resolves.toBeUndefined();
    expect(native.setAlternateAppIcon).not.toHaveBeenCalled();
  });
});

test('Android never switches the icon (it closes the running app)', () => {
  jest.resetModules();
  jest.doMock('react-native', () => ({ Platform: { OS: 'android' }, AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })), currentState: 'active' } }));
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const m = require('../src/lib/seasonIcon');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const rn = require('react-native');
  const stop = m.startSeasonIcon();
  expect(typeof stop).toBe('function');
  expect(rn.AppState.addEventListener).not.toHaveBeenCalled();
  jest.dontMock('react-native');
});
