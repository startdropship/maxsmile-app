/**
 * Settings the shop team edits in Shopify admin (Content > Metaobjects). Free: they are
 * Shopify metaobjects, read with the public Storefront API. Nothing is hosted anywhere else.
 *
 *   app_settings       one entry: theme to show (or Auto), until when, the first-order strip,
 *                      "only my banners"
 *   app_banner         home banners: headline, line, picture, link, theme, dates, order
 *   app_home_section   home sections: which section, show or hide, order
 *   app_festival       extra or corrected festival dates (2028 and later), with the app icon
 *
 * The definitions are in tools/shopify/app-settings-definitions.graphql.
 *
 * Every value from Shopify is checked here before use: text is cut to length and HTML-escaped,
 * dates must be real dates, keys must be known keys, pictures must be on cdn.shopify.com, links
 * must look like handles. Whatever fails is left out. The last good copy is kept on the phone.
 * When Shopify has no entry, cannot be reached, or the app has no Storefront token, the app runs
 * exactly as built (store.json and the design defaults). The page checks everything again.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { reportError } from './report';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import store from '../../stores/active';
import { PREVIEW_MODE } from './config';
import { storefront } from './shopify';
import { FESTIVALS, activeFestival, autoTheme, type Festival } from '../theme/themes';
import { controlToPage, parseControl, type Control, type PageControl } from './appControl';

/* ------------------------------------------------------------------ names shown in Shopify admin */

/** Festival looks. The label is what staff pick in Shopify admin; the value is the app's theme. */
export const FESTIVAL_THEMES: Readonly<Record<string, string>> = {
  'Lohri and Sankranti': 'sankranti',
  'Republic Day': 'republic',
  "Valentine's Day": 'valentine',
  Eid: 'eid',
  Holi: 'holi',
  'Independence Day': 'independence',
  'Raksha Bandhan': 'rakhi',
  'Ganesh Chaturthi': 'ganesh',
  Onam: 'onam',
  'Navratri and Dussehra': 'navratri',
  Diwali: 'diwali',
  Christmas: 'christmas',
  'New Year': 'newyear',
  'Maha Shivratri': 'shivratri',
  "Women's Day": 'womensday',
  'Chaitra Navratri, Gudi Padwa and Ugadi': 'chaitra',
  Baisakhi: 'baisakhi',
  'MaxSmile Birthday': 'birthday',
  'Akshaya Tritiya': 'akshaya',
  "Mother's Day": 'mothersday',
  "Father's Day": 'fathersday',
  Janmashtami: 'janmashtami',
  'Karwa Chauth': 'karwachauth',
  'Black Friday': 'blackfriday',
  'Year End Sale': 'yearend',
};
export const SEASON_THEMES: Readonly<Record<string, string>> = { Winter: 'winter', Spring: 'spring', Summer: 'summer', Monsoon: 'monsoon' };
/** The category pages along the top of home (CATK in tools/build_wv.py). */
export const CATEGORY_TABS: Readonly<Record<string, string>> = {
  Kids: 'kids',
  Electronics: 'electronics',
  'Car and bike': 'car',
  'Home decor': 'home',
  Kitchen: 'kitchen',
  Cleaning: 'cleaning',
  Beauty: 'beauty',
  Health: 'health',
  Fashion: 'fashion',
};
export const EVERYDAY = 'Everyday (plain MaxSmile look)';
export const AUTO = 'Auto (follow the calendar)';
export const ALL_THEMES = 'All themes';

/** "Theme to show" in app_settings. Auto means no override. */
export const OVERRIDE_CHOICES: Readonly<Record<string, string>> = { [AUTO]: '', [EVERYDAY]: 'default', ...FESTIVAL_THEMES, ...SEASON_THEMES };
/** "Show on" for a banner. */
export const SHOW_ON_CHOICES: Readonly<Record<string, string>> = { [ALL_THEMES]: 'all', [EVERYDAY]: 'default', ...FESTIVAL_THEMES, ...SEASON_THEMES, ...CATEGORY_TABS };
/** "Open a theme page" for a banner link. */
export const LINK_THEME_CHOICES: Readonly<Record<string, string>> = { ...FESTIVAL_THEMES, ...SEASON_THEMES, ...CATEGORY_TABS, 'Mega Deals': 'mega' };

/** Home sections, in the app's default order (HLDEF in the design file). */
export const HOME_SECTIONS: Readonly<Record<string, string>> = {
  'Category icons and theme tiles': 'cats',
  'Big banners': 'hero',
  'Recently viewed': 'recent',
  'Offers for you': 'offers',
  'Mega Deals (only while a sale is live)': 'mega',
  'Festival or season picks': 'theme',
  'Lightning deals': 'deal',
  'Shop videos': 'videos',
  'Shop by price': 'tiers',
  'Best sellers': 'best',
  'Split banner': 'split',
  'Category rows, part 1': 'catA',
  'Deal of the day': 'dotd',
  'New arrivals': 'newin',
  'Free delivery banner': 'wide',
  'Category rows, part 2': 'catB',
  'Watch and shop videos': 'videos2',
  'Combo offer': 'combo',
  'Category rows, part 3': 'catC',
  'Trending grid': 'grid',
};

/** Home-screen icon for a festival. '' = the theme's own icon, 'none' = the plain red icon. */
export const ICON_CHOICES: Readonly<Record<string, string>> = {
  'Same as the theme': '',
  'Plain MaxSmile icon': 'none',
  Christmas: 'Christmas',
  'New Year': 'NewYear',
  Winter: 'Winter',
  "Valentine's Day": 'Valentine',
  Holi: 'Holi',
  Summer: 'Summer',
  Monsoon: 'Monsoon',
  'Independence Day': 'Independence',
  'Raksha Bandhan': 'Rakhi',
  Onam: 'Onam',
  Navratri: 'Navratri',
  Diwali: 'Diwali',
};

/* ------------------------------------------------------------------ types */

export type MField = {
  key: string;
  value: string | null;
  reference?: { __typename?: string; handle?: string; image?: { url?: string } | null } | null;
};
export type MNode = { handle?: string; fields: MField[] };
export type RawSettings = { settings?: MNode[]; banners?: MNode[]; sections?: MNode[]; festivals?: MNode[]; control?: MNode[] };

export type BannerLink = { type: 'product' | 'collection' | 'theme' | 'search'; value: string };
export type Banner = { id: string; title: string; subtitle: string; button: string; image: string; link: BannerLink | null; showOn: string; from: string; to: string; sort: number };
export type HomeSection = { key: string; show: boolean; sort: number };
export type FestivalEntry = { key: string; label: string; date: string; start: string; end: string; icon: string; show: boolean };
export type General = { theme: { key: string; until: string } | null; firstOrderLine: boolean; ownBannersOnly: boolean };
export type HomeSettings = { general: General; banners: Banner[]; sections: HomeSection[]; festivals: FestivalEntry[]; control?: Control | null };

/** The ₹ off a first app order shows when the store has its app-only code, unless the team turns it off. */
const FIRST_DEFAULT = /^[A-Z0-9-]{4,40}$/.test(String((store.offers as { firstAppOrderCode?: string }).firstAppOrderCode || ''));

export const DEFAULT_HOME: HomeSettings = {
  general: { theme: null, firstOrderLine: FIRST_DEFAULT, ownBannersOnly: false },
  banners: [],
  sections: [],
  festivals: [],
};

/* ------------------------------------------------------------------ checks */

const ESC: Record<string, string> = { '&': '&#38;', '<': '&#60;', '>': '&#62;', '"': '&#34;', "'": '&#39;', '`': '&#96;' };
/** Plain text, cut to `max` characters, then HTML-escaped (the same escape as the page's __hx). */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  const t = Array.from(v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('');
  return t.replace(/[&<>"'`]/g, (c) => ESC[c]);
}

/** A real calendar date written YYYY-MM-DD, years 2024 to 2099; anything else is ''. */
export function cleanDate(v: unknown): string {
  if (typeof v !== 'string') return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (!m) return '';
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (y < 2024 || y > 2099) return '';
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? m[0] : '';
}

export function cleanInt(v: unknown, min: number, max: number, def: number): number {
  const n = typeof v === 'string' && /^-?\d{1,6}$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : def;
}

export const cleanBool = (v: unknown, def: boolean) => (v === 'true' ? true : v === 'false' ? false : def);

/** A choice by its admin label (any case) or by its value; null when unknown or empty. */
export function cleanChoice(v: unknown, map: Readonly<Record<string, string>>): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().toLowerCase();
  if (!t) return null;
  for (const [label, key] of Object.entries(map)) if (label.toLowerCase() === t || (key && key.toLowerCase() === t)) return key;
  return null;
}

/** Pictures only from Shopify's CDN, https, with no characters that could leave an attribute. */
export function cdnImage(v: unknown): string {
  if (typeof v !== 'string' || v.length > 600) return '';
  return /^https:\/\/cdn\.shopify\.com\/[^\s"'<>()\\`]+$/.test(v) ? v : '';
}

/** A product or collection handle. */
export const cleanHandle = (v: unknown) => (typeof v === 'string' && /^[\p{L}\p{N}_-]{1,255}$/u.test(v) && v !== '__proto__' ? v : '');

/** Search words for a banner link: letters, digits, spaces and hyphens only. */
export function cleanSearch(v: unknown): string {
  if (typeof v !== 'string') return '';
  const t = v.replace(/\s+/g, ' ').trim();
  return /^[\p{L}\p{N} -]{1,40}$/u.test(t) ? t : '';
}

const DAY = 864e5;
const isoDay = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
/** The phone's local date as YYYY-MM-DD. */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fieldsOf = (n: MNode | null | undefined): Record<string, MField> => {
  const o: Record<string, MField> = Object.create(null);
  if (n && Array.isArray(n.fields)) for (const f of n.fields) if (f && typeof f.key === 'string') o[f.key] = f;
  return o;
};
const val = (f: Record<string, MField>, k: string) => (f[k] && typeof f[k].value === 'string' ? (f[k].value as string) : '');
const nodes = (v: unknown): MNode[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as MNode[]) : []);

/* ------------------------------------------------------------------ parsers */

export function parseGeneral(list: unknown): General {
  const n = nodes(list)[0];
  if (!n) return { ...DEFAULT_HOME.general };
  const f = fieldsOf(n);
  const key = cleanChoice(val(f, 'theme_override'), OVERRIDE_CHOICES);
  return {
    theme: key ? { key, until: cleanDate(val(f, 'override_until')) } : null,
    firstOrderLine: cleanBool(val(f, 'first_order_strip'), FIRST_DEFAULT),
    ownBannersOnly: cleanBool(val(f, 'own_banners_only'), false),
  };
}

export function parseBanners(list: unknown): Banner[] {
  const out: Banner[] = [];
  nodes(list)
    .slice(0, 40)
    .forEach((n, i) => {
      const f = fieldsOf(n);
      const title = cleanText(val(f, 'title'), 40);
      const subtitle = cleanText(val(f, 'subtitle'), 90);
      const image = cdnImage(f.image?.reference?.image?.url);
      if (!title && !image) return;
      const from = cleanDate(val(f, 'start_date'));
      const to = cleanDate(val(f, 'end_date'));
      if (from && to && to < from) return;
      const prod = cleanHandle(f.link_product?.reference?.handle);
      const col = cleanHandle(f.link_collection?.reference?.handle);
      const th = cleanChoice(val(f, 'link_theme'), LINK_THEME_CHOICES);
      const q = cleanSearch(val(f, 'link_search'));
      const link: BannerLink | null = prod
        ? { type: 'product', value: prod }
        : col
          ? { type: 'collection', value: col }
          : th
            ? { type: 'theme', value: th }
            : q
              ? { type: 'search', value: q }
              : null;
      out.push({
        id: cleanHandle(n.handle) || `b${i}`,
        title,
        subtitle,
        button: cleanText(val(f, 'button_text'), 18),
        image,
        link,
        showOn: cleanChoice(val(f, 'show_on'), SHOW_ON_CHOICES) || 'all',
        from,
        to,
        sort: cleanInt(val(f, 'sort_order'), 0, 9999, 100),
      });
    });
  return out
    .map((b, i) => [b, i] as const)
    .sort((a, b) => a[0].sort - b[0].sort || a[1] - b[1])
    .map((x) => x[0])
    .slice(0, 20);
}

export function parseSections(list: unknown): HomeSection[] {
  const seen = new Set<string>();
  const out: HomeSection[] = [];
  for (const n of nodes(list).slice(0, 60)) {
    const f = fieldsOf(n);
    const key = cleanChoice(val(f, 'section'), HOME_SECTIONS);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, show: cleanBool(val(f, 'show'), true), sort: cleanInt(val(f, 'sort_order'), 0, 9999, -1) });
  }
  return out;
}

export function parseFestivals(list: unknown): FestivalEntry[] {
  const out: FestivalEntry[] = [];
  const seen = new Set<string>();
  for (const n of nodes(list).slice(0, 120)) {
    const f = fieldsOf(n);
    const key = cleanChoice(val(f, 'theme'), FESTIVAL_THEMES);
    const date = cleanDate(val(f, 'festival_date'));
    if (!key || !date) continue;
    const id = `${key}:${date.slice(0, 4)}`;
    if (seen.has(id)) continue; // one entry per festival per year; the first one counts
    seen.add(id);
    let start = cleanDate(val(f, 'start_date'));
    let end = cleanDate(val(f, 'end_date'));
    // A start after the festival or more than 60 days before it, or an end before it or more
    // than 30 days after it, is a typo: the normal rule is used instead.
    if (start && (start > date || isoDay(date) - isoDay(start) > 60 * DAY)) start = '';
    if (end && (end < date || isoDay(end) - isoDay(date) > 30 * DAY)) end = '';
    const icon = cleanChoice(val(f, 'app_icon'), ICON_CHOICES) ?? '';
    out.push({ key, label: cleanText(val(f, 'name'), 40), date, start, end, icon, show: cleanBool(val(f, 'show'), true) });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function parseAll(raw: RawSettings | null | undefined): HomeSettings {
  const r: RawSettings = raw && typeof raw === 'object' ? raw : {};
  const control = parseControl(r.control);
  return { general: parseGeneral(r.settings), banners: parseBanners(r.banners), sections: parseSections(r.sections), festivals: parseFestivals(r.festivals), ...(control ? { control } : {}) };
}

/* ------------------------------------------------------------------ the calendar */

/**
 * The built-in festival list with the Shopify entries merged in. An entry replaces the built-in
 * festival with the same theme in the same year; an entry with "Show" off removes it; any other
 * entry is added. The page does the same with RAWS (window.__mergeFest).
 */
export function mergeFestivals(extra: readonly FestivalEntry[], base: readonly Festival[] = FESTIVALS): Festival[] {
  const touched = new Set(extra.map((e) => `${e.key}:${e.date.slice(0, 4)}`));
  const kept = base.filter((b) => !touched.has(`${b.id}:${b.date.slice(0, 4)}`));
  const added: Festival[] = extra
    .filter((e) => e.show)
    .map((e) => ({ id: e.key, date: e.date, label: e.label || e.date, ...(e.start ? { start: e.start } : {}), ...(e.end ? { end: e.end } : {}), ...(e.icon ? { icon: e.icon } : {}) }));
  return kept.concat(added).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The theme picked in "Theme to show" if it still applies on that day, else null. */
export function overrideOn(date: Date, s: HomeSettings): string | null {
  const t = s.general.theme;
  if (!t) return null;
  return !t.until || ymd(date) <= t.until ? t.key : null;
}

/** The theme the app shows on a day: the override, else the festival calendar, else the season. */
export function themeOn(date: Date, s: HomeSettings = state, lead = 15): string {
  return overrideOn(date, s) ?? autoTheme(date, lead, mergeFestivals(s.festivals));
}

/** The festival live on a day (with its icon choice), or null. */
export const festivalOn = (date: Date, s: HomeSettings = state, lead = 15) => activeFestival(date, lead, mergeFestivals(s.festivals));

/** Is a banner live on this day for this theme? */
export function bannerLive(b: Banner, date: Date, theme: string): boolean {
  const t = ymd(date);
  return (b.showOn === 'all' || b.showOn === theme) && (!b.from || b.from <= t) && (!b.to || t <= b.to);
}

/* ------------------------------------------------------------------ what the page gets */

export type PageSettings = {
  v: 1;
  ov: { k: string; u: string } | null;
  first: boolean;
  own: boolean;
  bn: { t: string; s: string; c: string; img: string; lk: { y: 'p' | 'c' | 't' | 'q'; v: string } | null; on: string; f: string; e: string }[];
  hl: { k: string; sh: boolean; o: number }[];
  fest: { k: string; d: string; l: string; s: string; e: string; sh: boolean }[];
  ctl?: PageControl | null;
};

const LINK_CODE = { product: 'p', collection: 'c', theme: 't', search: 'q' } as const;

export function toPage(s: HomeSettings): PageSettings {
  return {
    v: 1,
    ov: s.general.theme ? { k: s.general.theme.key, u: s.general.theme.until } : null,
    first: s.general.firstOrderLine,
    own: s.general.ownBannersOnly,
    bn: s.banners.map((b) => ({ t: b.title, s: b.subtitle, c: b.button, img: b.image, lk: b.link ? { y: LINK_CODE[b.link.type], v: b.link.value } : null, on: b.showOn, f: b.from, e: b.to })),
    hl: s.sections.map((x) => ({ k: x.key, sh: x.show, o: x.sort })),
    fest: s.festivals.map((x) => ({ k: x.key, d: x.date, l: x.label, s: x.start, e: x.end, sh: x.show })),
    ...(s.control ? { ctl: controlToPage(s.control) } : {}),
  };
}

/** JSON that is safe inside a script: no <, >, & or line separators left raw. */
export const scriptJson = (v: unknown) =>
  JSON.stringify(v).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** The settings as the JSON text that the page's window.__applySet takes. */
export const pageSettingsJson = (s: HomeSettings) => scriptJson(toPage(s));

/* ------------------------------------------------------------------ loading, caching */

const CACHE_KEY = 'maxsmile.appSettings.v1';
export const REFRESH_MS = 10 * 60 * 1000;
const REF = 'reference { __typename ... on MediaImage { image { url } } ... on Product { handle } ... on Collection { handle } }';
const query = (type: string, n: number, refs = false) =>
  `query { metaobjects(type: "${type}", first: ${n}) { nodes { handle fields { key value${refs ? ` ${REF}` : ''} } } } }`;
export const QUERIES: Record<keyof RawSettings, string> = {
  settings: query('app_settings', 1),
  banners: query('app_banner', 40, true),
  sections: query('app_home_section', 60),
  festivals: query('app_festival', 120),
  control: query('app_control', 1),
};

let raw: RawSettings = {};
let state: HomeSettings = DEFAULT_HOME;
let lastFetch = 0;
let cacheRead: Promise<void> | null = null;
let inFlight: Promise<void> | null = null;
const subs = new Set<() => void>();
const publish = (r: RawSettings) => {
  raw = r;
  state = parseAll(r);
  subs.forEach((f) => f());
};

export const currentAppSettings = () => state;
export function onAppSettings(f: () => void): () => void {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

function readCache(): Promise<void> {
  if (!cacheRead)
    cacheRead = AsyncStorage.getItem(CACHE_KEY)
      .then((t) => {
        if (!t || lastFetch) return; // a fresh copy already arrived
        const c = JSON.parse(t) as { raw?: RawSettings } | null;
        if (c && c.raw && typeof c.raw === 'object') publish(c.raw); // parseAll checks it all again
      })
      .catch(() => {});
  return cacheRead;
}

/**
 * Load settings: the copy kept on the phone first, then Shopify (at most every 10 minutes).
 * Each kind is fetched on its own, so one that fails keeps its last good copy. Never throws.
 */
export function loadAppSettings(force = false): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    await readCache();
    if (PREVIEW_MODE || (!force && lastFetch && Date.now() - lastFetch < REFRESH_MS)) return;
    const keys = Object.keys(QUERIES) as (keyof RawSettings)[];
    const res = await Promise.allSettled(keys.map((k) => storefront<{ metaobjects: { nodes: MNode[] } | null }>(QUERIES[k])));
    const next: RawSettings = { ...raw };
    let got = false;
    res.forEach((r, i) => {
      if (r.status === 'fulfilled' && r.value && r.value.metaobjects && Array.isArray(r.value.metaobjects.nodes)) {
        next[keys[i]] = r.value.metaobjects.nodes;
        got = true;
      }
    });
    if (!got) {
      reportError('settings_unreadable');
      return;
    }
    lastFetch = Date.now();
    publish(next);
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ at: lastFetch, raw: next })).catch(() => {});
  })()
    .catch(() => {})
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Load now and again whenever the app comes back to the screen. Returns a stop function. */
export function startAppSettings(): () => void {
  void loadAppSettings();
  try {
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (s === 'active') void loadAppSettings();
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

/** For tests only. */
export function _resetAppSettings() {
  raw = {};
  state = DEFAULT_HOME;
  lastFetch = 0;
  cacheRead = null;
  inFlight = null;
}

export function useHomeSettings(): HomeSettings {
  return useSyncExternalStore(onAppSettings, currentAppSettings, currentAppSettings);
}

/* ------------------------------------------------------------------ older fields (native screens) */

export type AppSettings = { whatsapp: string; referralReward: number | null };

/** Only digits, an optional leading +, 10 to 15 digits. Anything else is ignored. */
export const cleanPhone = (v: string) => { const d = v.replace(/[^\d+]/g, ''); return /^\+?\d{10,15}$/.test(d) ? d.replace(/^\+/, '') : ''; };
export const cleanAmount = (v: string) => { const n = Number(v); return Number.isInteger(n) && n > 0 && n <= 5000 ? n : null; };

export function parseSettings(fields: { key: string; value: string | null }[]): Partial<AppSettings> {
  const f = Object.fromEntries(fields.map((x) => [x.key, x.value ?? '']));
  return { whatsapp: cleanPhone(f.whatsapp_number ?? ''), referralReward: cleanAmount(f.referral_reward ?? '') };
}

const legacyOf = (): AppSettings => {
  const n = nodes(raw.settings)[0];
  const fs = n && Array.isArray(n.fields) ? n.fields.filter((x) => x && typeof x.key === 'string') : [];
  return { whatsapp: '', referralReward: null, ...parseSettings(fs) };
};
let legacyRaw: RawSettings | null = null;
let legacy: AppSettings = { whatsapp: '', referralReward: null };
const getLegacy = () => {
  if (legacyRaw !== raw) {
    legacyRaw = raw;
    legacy = legacyOf();
  }
  return legacy;
};

/** WhatsApp number and referral reward, if the app_settings entry has those fields. */
export function useAppSettings(): AppSettings {
  useEffect(() => {
    void loadAppSettings();
  }, []);
  return useSyncExternalStore(onAppSettings, getLegacy, getLegacy);
}

export const whatsappLink = (num: string, text: string) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
