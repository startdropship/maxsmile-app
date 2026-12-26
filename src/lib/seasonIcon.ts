/**
 * Seasonal home-screen icon. The icon follows the same calendar as the in-app themes
 * (festival windows from FESTIVALS plus the festivals added in Shopify admin, else the season
 * from catalog.seasons; a "Theme to show" picked in Shopify admin wins), so the icon and the
 * app's look always change on the same day. A festival added in Shopify admin can pick its own
 * icon or the plain one. See src/lib/appSettings.ts.
 *
 * Only works in a store build (EAS / prebuild), where the expo-alternate-app-icons config plugin
 * has put the icons into the native project. In Expo Go and on the web the native module is
 * missing and everything here is a silent no-op. See docs/seasonal-icons.md.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { currentAppSettings, festivalOn, onAppSettings, overrideOn, type HomeSettings } from './appSettings';
import { seasonOf } from '../theme/themes';

/**
 * Theme id -> alternate icon name in app.json (plugin "expo-alternate-app-icons").
 * A theme that is not listed here shows the default red icon.
 */
export const SEASON_ICONS: Readonly<Record<string, string>> = {
  christmas: 'Christmas',
  newyear: 'NewYear',
  yearend: 'NewYear', // the year-end sale shows the New Year icon (no new icon, keeps the app small)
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

const ICON_NAMES = new Set(Object.values(SEASON_ICONS));

/**
 * The alternate icon for a day, or null for the default icon.
 * Same windows as the in-app themes: a festival starts `lead` days ahead (15 by default)
 * and ends 2 days after; Navratri and Diwali have fixed windows; otherwise the season.
 * Settings from Shopify admin (theme override, extra festivals and their icon) are used.
 */
export function iconForDate(date: Date, lead = 15, set: HomeSettings = currentAppSettings()): string | null {
  const ov = overrideOn(date, set);
  if (ov) return SEASON_ICONS[ov] ?? null;
  const f = festivalOn(date, set, lead);
  if (f) {
    if (f.icon === 'none') return null;
    if (f.icon && ICON_NAMES.has(f.icon)) return f.icon;
    return SEASON_ICONS[f.id] ?? null;
  }
  return SEASON_ICONS[seasonOf(new Date(date.getFullYear(), date.getMonth(), date.getDate()))] ?? null;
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
 * so it runs at most once per theme change. Not used on Android (see startSeasonIcon).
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
    // Android: switching the icon disables the activity the app is running in, and Android then
    // closes the app's window. That happened on the 26 Dec release build check, on a plain link
    // opened while the app was on screen (Android counts that as leaving the app for a moment).
    // The same would close the app while a shopper is in the Google sign-in page. So Android keeps
    // the normal icon; iPhone still changes it.
    if (Platform.OS === 'android') return () => {};
    if (!iconModule()) return () => {};
    if (Platform.OS === 'ios') void syncSeasonIcon(new Date(), lead); // on start, while active
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (Platform.OS === 'ios' ? s === 'active' : s === 'background') void syncSeasonIcon(new Date(), lead);
    });
    // New settings from Shopify (iOS only changes the icon while the app is on screen).
    const off = onAppSettings(() => {
      if (Platform.OS === 'ios' && AppState.currentState === 'active') void syncSeasonIcon(new Date(), lead);
    });
    return () => {
      sub.remove();
      off();
    };
  } catch {
    return () => {};
  }
}
