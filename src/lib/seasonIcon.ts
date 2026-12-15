/**
 * Seasonal home-screen icon. The icon follows the same calendar as the in-app themes
 * (autoTheme in src/theme/themes.ts: festival windows from FESTIVALS, else the season from
 * catalog.seasons), so the icon and the app's look always change on the same day.
 *
 * Only works in a store build (EAS / prebuild), where the expo-alternate-app-icons config plugin
 * has put the icons into the native project. In Expo Go and on the web the native module is
 * missing and everything here is a silent no-op. See docs/seasonal-icons.md.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { autoTheme } from '../theme/themes';

/**
 * Theme id -> alternate icon name in app.json (plugin "expo-alternate-app-icons").
 * A theme that is not listed here shows the default red icon.
 */
export const SEASON_ICONS: Readonly<Record<string, string>> = {
  christmas: 'Christmas',
  newyear: 'NewYear',
  winter: 'Winter',
  valentine: 'Valentine',
  holi: 'Holi',
  summer: 'Summer',
  monsoon: 'Monsoon',
  independence: 'Independence',
  rakhi: 'Rakhi',
  onam: 'Onam',
  navratri: 'Navratri',
  diwali: 'Diwali',
};

/**
 * The alternate icon for a day, or null for the default icon.
 * Same windows as the in-app themes: a festival starts `lead` days ahead (15 by default)
 * and ends 2 days after; Navratri and Diwali have fixed windows; otherwise the season.
 */
export function iconForDate(date: Date, lead = 15): string | null {
  return SEASON_ICONS[autoTheme(date, lead)] ?? null;
}

type IconModule = {
  supportsAlternateIcons: boolean;
  getAppIconName(): string | null;
  setAlternateAppIcon(name: string | null): Promise<string | null>;
};

const KEY = 'maxsmile.seasonIcon.applied';
const DEFAULT = 'default';

let cached: IconModule | null | undefined;

/** The native module, or null in Expo Go, on the web, in tests and on devices without support. */
export function iconModule(): IconModule | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return cached;
  try {
    // Ask first, so Expo Go (where the module is not compiled in) never throws.
    const { requireOptionalNativeModule } = require('expo') as { requireOptionalNativeModule?: (n: string) => unknown };
    if (requireOptionalNativeModule && !requireOptionalNativeModule('ExpoAlternateAppIcons')) return cached;
    const m = require('expo-alternate-app-icons') as IconModule;
    if (m && m.supportsAlternateIcons) cached = m;
  } catch {
    cached = null;
  }
  return cached;
}

let busy = false;

/**
 * Switch the icon if the calendar says so. On iOS this must run while the app is active
 * (iOS refuses the change in the background) and iOS shows a one-line notice each time,
 * so it runs at most once per theme change. On Android a change can close the app on some
 * launchers, so the caller only runs it when the app goes to the background.
 */
export async function syncSeasonIcon(now: Date = new Date(), lead = 15): Promise<void> {
  const mod = iconModule();
  if (!mod || busy) return;
  busy = true;
  try {
    const target = iconForDate(now, lead);
    const want = target ?? DEFAULT;
    const current = mod.getAppIconName() ?? DEFAULT;
    if (current === want) {
      await AsyncStorage.setItem(KEY, want);
      return;
    }
    // Already tried this theme once: don't show the iOS notice again or keep poking the launcher.
    if ((await AsyncStorage.getItem(KEY)) === want) return;
    await AsyncStorage.setItem(KEY, want);
    await mod.setAlternateAppIcon(target);
  } catch {
    // Never let the icon get in the way of the app.
  } finally {
    busy = false;
  }
}

/** Start watching. Returns a function that stops it. Safe to call anywhere; a no-op without the module. */
export function startSeasonIcon(lead = 15): () => void {
  try {
    if (!iconModule()) return () => {};
    if (Platform.OS === 'ios') void syncSeasonIcon(new Date(), lead); // on start, while active
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (Platform.OS === 'ios' ? s === 'active' : s === 'background') void syncSeasonIcon(new Date(), lead);
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}
