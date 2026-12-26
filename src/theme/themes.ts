import catalog from '../data/catalog.json';
import { INK, contrast, onColor, readable, textOn } from './contrast';

export type Palette = {
  brand: string; brandDark: string; bg: string; soft: string; gold: string;
  loc: string; locInk: string; deal: string; strip: string;
};

export type Theme = {
  id: string;
  name: string;
  palette: Palette;
  /** Text colours computed from the palette (never set by hand). */
  on: { brand: string; brandDark: string; deal: string; strip: string; gold: string; loc: string; brandText: string };
  hero?: string; strip?: string; dealTitle?: string; gridTitle?: string; badge?: string; focusTitle?: string;
  categories: { title: string; items: string[] }[];
  isMega?: boolean;
};

const DEFAULT_PALETTE: Palette = {
  brand: '#ca0914', brandDark: '#a3060f', bg: '#f6f1ec', soft: '#fdebe8', gold: '#f5a30a',
  loc: '#fdebe8', locInk: INK, deal: '#ca0914', strip: '#18141d',
};

type RawTheme = Omit<Theme, 'palette' | 'on'> & { palette?: Palette };

const build = (raw: RawTheme): Theme => {
  const src = raw.palette ?? DEFAULT_PALETTE;
  const p: Palette = { ...src, brand: readable(src.brand), brandDark: readable(src.brandDark), deal: readable(src.deal), strip: readable(src.strip), gold: readable(src.gold), loc: readable(src.loc) };
  return {
    ...raw,
    palette: p,
    on: {
      brand: onColor(p.brand),
      brandDark: onColor(p.brandDark),
      deal: onColor(p.deal),
      strip: onColor(p.strip),
      gold: onColor(p.gold),
      loc: contrast(p.locInk, p.loc) >= 4.5 ? p.locInk : onColor(p.loc),
      brandText: textOn([p.brand, p.brandDark], p.soft),
    },
    isMega: raw.id === 'mega',
  };
};

export const THEMES: Record<string, Theme> = Object.fromEntries(
  Object.entries(catalog.themes as Record<string, RawTheme>).map(([k, t]) => [k, build(t)]),
);

/** Season themes run whenever no festival is on. Month-day ranges, inclusive. */
export const SEASONS = catalog.seasons as [string, string, string, string][];

/**
 * Festival schedule (2026–2028). A theme starts `lead` days before the festival
 * (15 to 20, set in App Manager) and ends 2 days after. Navratri starts 20 days ahead;
 * Diwali starts the day after Dussehra. Festivals added in Shopify admin (metaobject
 * `app_festival`, see src/lib/appSettings.ts) are merged into this list at launch.
 */
export const FESTIVALS: Festival[] = [
  { id: 'christmas', date: '2026-12-25', label: '25 Dec 2026' },
  { id: 'newyear', date: '2027-01-01', label: '1 Jan' },
  { id: 'sankranti', date: '2027-01-14', label: '13 to 15 Jan' },
  { id: 'republic', date: '2027-01-26', label: '26 Jan' },
  { id: 'valentine', date: '2027-02-14', label: '14 Feb' },
  { id: 'eid', date: '2027-03-10', label: '10 Mar' },
  { id: 'holi', date: '2027-03-22', label: '22 Mar' },
  { id: 'independence', date: '2027-08-15', label: '15 Aug' },
  { id: 'rakhi', date: '2027-08-17', label: '17 Aug' },
  { id: 'ganesh', date: '2027-09-04', label: '4 Sep' },
  { id: 'onam', date: '2027-09-12', label: '12 Sep' },
  { id: 'navratri', date: '2027-09-30', label: '30 Sep to 9 Oct', fixedLead: 20, end: '2027-10-10' },
  { id: 'diwali', date: '2027-10-29', label: '29 Oct', start: '2027-10-11', end: '2027-11-01' },
  { id: 'christmas', date: '2027-12-25', label: '25 Dec' },
  { id: 'newyear', date: '2028-01-01', label: '1 Jan 2028' },
  { id: 'yearend', date: '2026-12-31', label: '26 to 31 Dec 2026', start: '2026-12-26', end: '2026-12-31' },
  { id: 'shivratri', date: '2027-03-06', label: '6 Mar', start: '2027-03-03', end: '2027-03-06' },
  { id: 'womensday', date: '2027-03-08', label: '8 Mar', start: '2027-03-04', end: '2027-03-08' },
  { id: 'chaitra', date: '2027-04-07', label: '7 Apr (Navratri 7 to 15 Apr)', start: '2027-04-03', end: '2027-04-09' },
  { id: 'baisakhi', date: '2027-04-14', label: '14 Apr', start: '2027-04-11', end: '2027-04-14' },
  { id: 'birthday', date: '2027-04-17', label: '16 to 18 Apr', start: '2027-04-15', end: '2027-04-18' },
  { id: 'akshaya', date: '2027-05-09', label: '9 May', start: '2027-05-02', end: '2027-05-04' },
  { id: 'mothersday', date: '2027-05-09', label: '9 May', start: '2027-05-05', end: '2027-05-09' },
  { id: 'fathersday', date: '2027-06-20', label: '20 Jun', start: '2027-06-15', end: '2027-06-20' },
  { id: 'janmashtami', date: '2027-08-25', label: '25 Aug', start: '2027-08-21', end: '2027-08-26' },
  { id: 'karwachauth', date: '2027-10-18', label: '18 Oct', start: '2027-10-15', end: '2027-10-18' },
  { id: 'blackfriday', date: '2027-11-26', label: '26 to 29 Nov', start: '2027-11-24', end: '2027-11-29' },
  { id: 'yearend', date: '2027-12-31', label: '26 to 31 Dec', start: '2027-12-26', end: '2027-12-31' },
];

const day = (iso: string) => new Date(`${iso}T00:00:00`);
const DAY = 864e5;

export const seasonOf = (t: Date) => {
  const md = `${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  for (const [k, a, b] of SEASONS) {
    if (a <= b ? md >= a && md <= b : md >= a || md <= b) return k;
  }
  return 'winter';
};

export type Festival = { id: string; date: string; label: string; start?: string; end?: string; fixedLead?: number; icon?: string };

export const schedule = (lead = 15, list: readonly Festival[] = FESTIVALS) =>
  list.map((f) => {
    const d = day(f.date);
    const l = f.fixedLead ?? lead;
    return {
      ...f,
      day: d,
      starts: f.start ? day(f.start) : new Date(+d - l * DAY),
      ends: f.end ? day(f.end) : new Date(+d + 2 * DAY),
    };
  });

/** The festival whose theme is on that day (the nearest upcoming one wins), or null. */
export const activeFestival = (now: Date, lead = 15, list: readonly Festival[] = FESTIVALS) => {
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const active = schedule(lead, list).filter((x) => x.starts <= t && t <= x.ends);
  if (!active.length) return null;
  const upcoming = active.filter((x) => x.day >= t).sort((a, b) => +a.day - +b.day);
  return upcoming[0] ?? active.sort((a, b) => +b.day - +a.day)[0];
};

/** Festival if one is on (the nearest upcoming one wins), else the season. */
export const autoTheme = (now: Date, lead = 15, list: readonly Festival[] = FESTIVALS) => {
  const f = activeFestival(now, lead, list);
  return f ? f.id : seasonOf(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
};
