import fs from 'fs';
import path from 'path';
import APP_HTML from '../src/web/appHtml';
import {
  CATEGORY_TABS,
  DEFAULT_HOME,
  FESTIVAL_THEMES,
  HOME_SECTIONS,
  ICON_CHOICES,
  LINK_THEME_CHOICES,
  OVERRIDE_CHOICES,
  QUERIES,
  SHOW_ON_CHOICES,
  bannerLive,
  cdnImage,
  cleanChoice,
  cleanDate,
  cleanHandle,
  cleanSearch,
  cleanText,
  mergeFestivals,
  pageSettingsJson,
  parseAll,
  parseBanners,
  parseFestivals,
  parseGeneral,
  parseSections,
  scriptJson,
  themeOn,
  toPage,
  type HomeSettings,
  type MField,
  type MNode,
} from '../src/lib/appSettings';
import { FESTIVALS, autoTheme } from '../src/theme/themes';
import { SEASON_ICONS, iconForDate } from '../src/lib/seasonIcon';

const at = (iso: string) => new Date(`${iso}T09:00:00`);
const node = (o: Record<string, string | null | MField['reference']>, handle?: string): MNode => ({
  handle,
  fields: Object.entries(o).map(([key, v]) => (v && typeof v === 'object' ? { key, value: null, reference: v } : { key, value: v as string | null })),
});
const withSet = (p: Partial<HomeSettings>): HomeSettings => ({ ...DEFAULT_HOME, ...p, general: { ...DEFAULT_HOME.general, ...(p.general ?? {}) } });

/** A helper taken from the built page, so the test checks what ships. */
function pageFn<T>(name: string): T {
  const m = new RegExp(`window\\.${name}=(function\\([\\s\\S]*?\\});\\n`).exec(APP_HTML);
  if (!m) throw new Error(`${name} not found in the page`);
  return new Function(`return (${m[1]});`)() as T;
}

describe('values from Shopify are checked', () => {
  test('text is cut, flattened and escaped', () => {
    expect(cleanText('  Big <b>Diwali</b> "sale" & more\n', 40)).toBe('Big &#60;b&#62;Diwali&#60;/b&#62; &#34;sale&#34; &#38; more');
    expect(cleanText('x'.repeat(60), 40)).toHaveLength(40);
    expect(cleanText('a\u2028b\u0000c', 10)).toBe('a b c');
    expect(cleanText(42, 10)).toBe('');
  });
  test('dates must be real dates', () => {
    expect(cleanDate('2028-10-17')).toBe('2028-10-17');
    expect(cleanDate('2027-02-30')).toBe('');
    expect(cleanDate('17-10-2028')).toBe('');
    expect(cleanDate('1999-01-01')).toBe('');
    expect(cleanDate(null)).toBe('');
  });
  test('pictures only from cdn.shopify.com over https', () => {
    expect(cdnImage('https://cdn.shopify.com/s/files/1/a.jpg?v=1')).toBe('https://cdn.shopify.com/s/files/1/a.jpg?v=1');
    for (const bad of ['http://cdn.shopify.com/a.jpg', 'https://cdn.shopify.com.evil.example/a.jpg', 'https://evil.example/cdn.shopify.com/a.jpg', '//cdn.shopify.com/a.jpg', 'javascript:alert(1)', 'https://cdn.shopify.com/a.jpg" onerror="x', 'https://maxsmile.in/cdn/shop/a.jpg'])
      expect([bad, cdnImage(bad)]).toEqual([bad, '']);
  });
  test('handles, search words and choices', () => {
    expect(cleanHandle('electric-usb-juicer')).toBe('electric-usb-juicer');
    expect(cleanHandle('../x')).toBe('');
    expect(cleanHandle('__proto__')).toBe('');
    expect(cleanSearch('  room   heater ')).toBe('room heater');
    expect(cleanSearch('heater<script>')).toBe('');
    expect(cleanChoice('diwali', FESTIVAL_THEMES)).toBe('diwali');
    expect(cleanChoice('  navratri AND dussehra ', FESTIVAL_THEMES)).toBe('navratri');
    expect(cleanChoice('Halloween', FESTIVAL_THEMES)).toBeNull();
    expect(cleanChoice('', FESTIVAL_THEMES)).toBeNull();
  });
});

describe('app_settings', () => {
  test('no entry means the defaults', () => {
    expect(parseGeneral([])).toEqual(DEFAULT_HOME.general);
    expect(parseGeneral(undefined)).toEqual(DEFAULT_HOME.general);
  });
  test('Auto and empty fields keep the calendar and the strip', () => {
    expect(parseGeneral([node({ name: 'Main', theme_override: 'Auto (follow the calendar)' })])).toEqual(DEFAULT_HOME.general);
  });
  test('a theme with an end date, the strip off, only my banners', () => {
    const g = parseGeneral([node({ theme_override: 'Holi', override_until: '2027-03-25', first_order_strip: 'false', own_banners_only: 'true' })]);
    expect(g).toEqual({ theme: { key: 'holi', until: '2027-03-25' }, firstOrderLine: false, ownBannersOnly: true });
  });
  test('an unknown theme is ignored', () => {
    expect(parseGeneral([node({ theme_override: '__proto__' })]).theme).toBeNull();
    expect(parseGeneral([node({ theme_override: 'Kids' })]).theme).toBeNull(); // category pages are not themes to force
  });
});

describe('app_banner', () => {
  const img = (url: string) => ({ __typename: 'MediaImage', image: { url } });
  test('a full banner', () => {
    const [b] = parseBanners([
      node({ title: 'Winter <sale>', subtitle: 'Heaters up to 50% off', image: img('https://cdn.shopify.com/s/files/1/w.jpg'), button_text: 'Shop heaters', link_collection: { __typename: 'Collection', handle: 'heaters' }, show_on: 'Winter', start_date: '2026-12-01', end_date: '2027-01-31', sort_order: '5' }, 'winter-sale'),
    ]);
    expect(b).toEqual({ id: 'winter-sale', title: 'Winter &#60;sale&#62;', subtitle: 'Heaters up to 50% off', button: 'Shop heaters', image: 'https://cdn.shopify.com/s/files/1/w.jpg', link: { type: 'collection', value: 'heaters' }, showOn: 'winter', from: '2026-12-01', to: '2027-01-31', sort: 5 });
  });
  test('link order: product, collection, theme page, search', () => {
    const p = { __typename: 'Product', handle: 'juicer' };
    const c = { __typename: 'Collection', handle: 'kitchen' };
    expect(parseBanners([node({ title: 'a', link_product: p, link_collection: c, link_theme: 'Diwali', link_search: 'lamp' })])[0].link).toEqual({ type: 'product', value: 'juicer' });
    expect(parseBanners([node({ title: 'a', link_theme: 'Diwali', link_search: 'lamp' })])[0].link).toEqual({ type: 'theme', value: 'diwali' });
    expect(parseBanners([node({ title: 'a', link_theme: 'Mega Deals' })])[0].link).toEqual({ type: 'theme', value: 'mega' });
    expect(parseBanners([node({ title: 'a', link_search: 'tyre inflator' })])[0].link).toEqual({ type: 'search', value: 'tyre inflator' });
    expect(parseBanners([node({ title: 'a', link_search: '<x>' })])[0].link).toBeNull();
  });
  test('bad pictures are dropped; a banner with no words and no picture is dropped', () => {
    expect(parseBanners([node({ title: 'a', image: img('https://evil.example/a.jpg') })])[0].image).toBe('');
    expect(parseBanners([node({ image: img('https://evil.example/a.jpg') })])).toEqual([]);
    expect(parseBanners([node({ subtitle: 'only a line' })])).toEqual([]);
  });
  test('an end date before the start date drops the banner', () => {
    expect(parseBanners([node({ title: 'a', start_date: '2027-02-01', end_date: '2027-01-01' })])).toEqual([]);
  });
  test('sorted by Order, then as listed; empty Order is 100; unknown Show on means all themes', () => {
    const L = parseBanners([node({ title: 'c' }), node({ title: 'a', sort_order: '1' }), node({ title: 'b', sort_order: '100' }), node({ title: 'd', sort_order: 'x', show_on: 'Halloween' })]);
    expect(L.map((b) => b.title)).toEqual(['a', 'c', 'b', 'd']);
    expect(L[3].showOn).toBe('all');
  });
  test('date window and theme', () => {
    const [b] = parseBanners([node({ title: 'a', show_on: 'Christmas', start_date: '2026-12-20', end_date: '2026-12-26' })]);
    expect(bannerLive(b, at('2026-12-19'), 'christmas')).toBe(false);
    expect(bannerLive(b, at('2026-12-20'), 'christmas')).toBe(true);
    expect(bannerLive(b, at('2026-12-26'), 'christmas')).toBe(true);
    expect(bannerLive(b, at('2026-12-27'), 'christmas')).toBe(false);
    expect(bannerLive(b, at('2026-12-22'), 'winter')).toBe(false);
  });
});

describe('app_home_section', () => {
  test('labels become section keys; unknown and repeated entries are skipped', () => {
    const L = parseSections([
      node({ section: 'Recently viewed', show: 'false' }),
      node({ section: 'Shop by price', sort_order: '15' }),
      node({ section: 'Recently viewed', show: 'true' }),
      node({ section: 'Something else' }),
      node({ section: 'catA', sort_order: 'abc' }),
    ]);
    expect(L).toEqual([
      { key: 'recent', show: false, sort: -1 },
      { key: 'tiers', show: true, sort: 15 },
      { key: 'catA', show: true, sort: -1 },
    ]);
  });
});

describe('app_festival and the calendar', () => {
  const diwali28 = node({ name: 'Diwali 2028', theme: 'Diwali', festival_date: '2028-10-17', start_date: '2028-09-30', end_date: '2028-10-19' });
  test('entries are checked', () => {
    const L = parseFestivals([
      diwali28,
      node({ name: 'Bad', theme: 'Diwali', festival_date: '2028-13-01' }),
      node({ name: 'Unknown look', theme: 'Halloween', festival_date: '2028-10-31' }),
      node({ name: 'Holi 2028 far start', theme: 'Holi', festival_date: '2028-03-11', start_date: '2027-10-01', end_date: '2028-03-01', app_icon: 'Plain MaxSmile icon' }),
      node({ name: 'Diwali 2028 again', theme: 'Diwali', festival_date: '2028-10-20' }),
    ]);
    expect(L).toEqual([
      { key: 'holi', label: 'Holi 2028 far start', date: '2028-03-11', start: '', end: '', icon: 'none', show: true },
      { key: 'diwali', label: 'Diwali 2028', date: '2028-10-17', start: '2028-09-30', end: '2028-10-19', icon: '', show: true },
    ]);
  });
  test('without entries the calendar is the built-in one', () => {
    expect(mergeFestivals([])).toEqual([...FESTIVALS].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)));
    for (let d = at('2026-12-01'); d < at('2028-02-01'); d = new Date(+d + 864e5)) expect(themeOn(d, DEFAULT_HOME)).toBe(autoTheme(d));
  });
  test('a 2028 festival is added; the built-in 2027 one stays', () => {
    const s = withSet({ festivals: parseFestivals([diwali28]) });
    expect(themeOn(at('2028-10-05'), s)).toBe('diwali');
    expect(themeOn(at('2028-10-05'), DEFAULT_HOME)).toBe('monsoon');
    expect(themeOn(at('2027-10-20'), s)).toBe('diwali');
  });
  test('an entry corrects a built-in date in the same year', () => {
    const s = withSet({ festivals: parseFestivals([node({ name: 'Holi 2027', theme: 'Holi', festival_date: '2027-03-25' })]) });
    const holi = mergeFestivals(s.festivals).filter((f) => f.id === 'holi');
    expect(holi).toEqual([{ id: 'holi', date: '2027-03-25', label: 'Holi 2027' }]);
    expect(themeOn(at('2027-03-26'), s)).toBe('holi');
    expect(themeOn(at('2027-03-26'), DEFAULT_HOME)).toBe('spring');
  });
  test('Show this festival off removes the built-in one that year', () => {
    const s = withSet({ festivals: parseFestivals([node({ name: 'No Holi', theme: 'Holi', festival_date: '2027-03-22', show: 'false' })]) });
    expect(themeOn(at('2027-03-20'), s)).toBe('spring');
  });
  test('Theme to show wins until its end date, then the calendar is back', () => {
    const s = withSet({ general: { theme: { key: 'valentine', until: '2026-12-20' }, firstOrderLine: true, ownBannersOnly: false } });
    expect(themeOn(at('2026-12-20'), s)).toBe('valentine');
    expect(themeOn(at('2026-12-21'), s)).toBe('christmas');
    const forever = withSet({ general: { theme: { key: 'default', until: '' }, firstOrderLine: true, ownBannersOnly: false } });
    expect(themeOn(at('2027-10-25'), forever)).toBe('default');
  });
});

describe('the home-screen icon follows the same settings', () => {
  test('no settings: same as before', () => {
    for (let d = at('2027-01-01'); d.getFullYear() === 2027; d = new Date(+d + 864e5)) expect(iconForDate(d, 15, DEFAULT_HOME)).toBe(SEASON_ICONS[autoTheme(d)] ?? null);
  });
  test('a 2028 festival, its own icon choice and the override', () => {
    const s = withSet({
      festivals: parseFestivals([
        node({ name: 'Diwali 2028', theme: 'Diwali', festival_date: '2028-10-17' }),
        node({ name: 'Holi 2028', theme: 'Holi', festival_date: '2028-03-11', app_icon: 'Plain MaxSmile icon' }),
        node({ name: 'Onam 2028', theme: 'Onam', festival_date: '2028-08-30', app_icon: 'Diwali' }),
      ]),
    });
    expect(iconForDate(at('2028-10-10'), 15, s)).toBe('Diwali');
    expect(iconForDate(at('2028-03-05'), 15, s)).toBeNull();
    expect(iconForDate(at('2028-08-25'), 15, s)).toBe('Diwali');
    const ov = withSet({ general: { theme: { key: 'holi', until: '' }, firstOrderLine: true, ownBannersOnly: false } });
    expect(iconForDate(at('2026-12-20'), 15, ov)).toBe('Holi');
  });
  test('every icon choice is a real icon', () => {
    for (const v of Object.values(ICON_CHOICES)) if (v && v !== 'none') expect(Object.values(SEASON_ICONS)).toContain(v);
  });
});

describe('what the page gets', () => {
  const s = parseAll({
    settings: [node({ theme_override: 'Diwali', override_until: '2027-11-01', first_order_strip: 'false' })],
    banners: [node({ title: 'Sale </script><script>alert(1)</script>', link_search: 'juicer' })],
    sections: [node({ section: 'Big banners', show: 'false' })],
    festivals: [node({ name: 'Diwali 2028', theme: 'Diwali', festival_date: '2028-10-17' })],
  });
  test('compact and already checked', () => {
    expect(toPage(s)).toEqual({
      v: 1,
      ov: { k: 'diwali', u: '2027-11-01' },
      first: false,
      own: false,
      bn: [{ t: 'Sale &#60;/script&#62;&#60;script&#62;alert(1)&#60;/script&#62;', s: '', c: '', img: '', lk: { y: 'q', v: 'juicer' }, on: 'all', f: '', e: '' }],
      hl: [{ k: 'hero', sh: false, o: -1 }],
      fest: [{ k: 'diwali', d: '2028-10-17', l: 'Diwali 2028', s: '', e: '', sh: true }],
    });
  });
  test('the JSON put into the page script cannot end the script', () => {
    const j = scriptJson({ t: '</script><!-- \u2028 & >' });
    expect(j).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(j)).toEqual({ t: '</script><!-- \u2028 & >' });
    expect(pageSettingsJson(DEFAULT_HOME)).toBe('{"v":1,"ov":null,"first":true,"own":false,"bn":[],"hl":[],"fest":[]}');
  });
  test('broken data, a broken cache or nothing at all gives the defaults', () => {
    expect(parseAll(null)).toEqual(DEFAULT_HOME);
    expect(parseAll({ settings: 'x', banners: [null, 1, 'y'], sections: {}, festivals: [{ fields: 'nope' }] } as never)).toEqual(DEFAULT_HOME);
  });
  test('the Storefront queries only read the five types', () => {
    expect(Object.values(QUERIES).join(' ')).not.toMatch(/mutation/);
    expect(Object.values(QUERIES).map((q) => /type: "(\w+)"/.exec(q)?.[1])).toEqual(['app_settings', 'app_banner', 'app_home_section', 'app_festival', 'app_control']);
  });
});

describe('the page checks the settings again', () => {
  const clean = pageFn<(r: unknown, thk: string[], hlk: string[]) => { ov: unknown; first: boolean; own: boolean; bn: { t: string; s: string; img: string; lk: unknown; on: string }[]; hl: string[] | null; fest: { k: string; d: string }[] }>('__cleanSet');
  const merge = pageFn<(raws: unknown[][], ex: unknown[]) => unknown[][]>('__mergeFest');
  const THK = ['default', 'diwali', 'holi', 'winter', 'kids', 'mega', 'christmas', 'newyear'];
  const HLK = /const HLDEF=(\[[^\]]*\])/.exec(APP_HTML);
  const hlk: string[] = JSON.parse(HLK![1]);

  test('no settings or a wrong shape changes nothing', () => {
    const empty = { ov: null, first: false, own: false, bn: [], hl: null, fest: [] };
    expect(clean(undefined, THK, hlk)).toEqual(empty);
    expect(clean({ v: 2 }, THK, hlk)).toEqual(empty);
    expect(clean({ v: 1, bn: 'x', hl: 'x', fest: [null, 'x'] }, THK, hlk)).toEqual(empty);
  });
  test('raw HTML, bad pictures, bad links and unknown themes are stopped', () => {
    const o = clean({ v: 1, ov: { k: '__proto__' }, bn: [
      { t: '<img src=x onerror=alert(1)>', s: '"x"', img: 'https://evil.example/a.jpg', lk: { y: 'p', v: '../x' }, on: 'all' },
      { t: 'ok', img: 'https://cdn.shopify.com/a.jpg', lk: { y: 'q', v: 'juicer' }, on: 'diwali' },
      { t: 'theme', lk: { y: 't', v: 'halloween' }, on: 'halloween' },
      { t: 'mega', lk: { y: 't', v: 'mega' }, on: 'all' },
    ] }, THK, hlk);
    expect(o.ov).toBeNull();
    expect(o.bn).toEqual([
      { t: '&#60;img src=x onerror=alert(1)&#62;', s: '&#34;x&#34;', c: '', img: '', lk: null, on: 'all', f: '', e: '' },
      { t: 'ok', s: '', c: '', img: 'https://cdn.shopify.com/a.jpg', lk: { y: 'q', v: 'juicer' }, on: 'diwali', f: '', e: '' },
      { t: 'mega', s: '', c: '', img: '', lk: { y: 't', v: 'mega' }, on: 'all', f: '', e: '' },
    ]);
  });
  test('text escaped by the app is not escaped twice', () => {
    const o = clean({ v: 1, bn: [{ t: 'Tea &#38; coffee &#60;3', on: 'all' }] }, THK, hlk);
    expect(o.bn[0].t).toBe('Tea &#38; coffee &#60;3');
  });
  test('section order: entries move or hide sections, the rest keep their place, header sections stay first', () => {
    const o = clean({ v: 1, hl: [{ k: 'recent', sh: false, o: -1 }, { k: 'grid', sh: true, o: 5 }, { k: 'hero', sh: true, o: 9000 }, { k: 'nope', sh: true, o: 1 }] }, THK, hlk);
    expect(o.hl!.slice(0, 4)).toEqual(['cats', 'hero', 'grid', 'offers']);
    expect(o.hl).not.toContain('recent');
    expect(o.hl).toHaveLength(hlk.length - 1);
    expect(clean({ v: 1, hl: hlk.map((k) => ({ k, sh: false, o: -1 })) }, THK, hlk).hl).toBeNull();
  });
  test('the page and the app merge festivals the same way', () => {
    const fest = parseFestivals([
      node({ name: 'Diwali 2028', theme: 'Diwali', festival_date: '2028-10-17', start_date: '2028-09-30' }),
      node({ name: 'Holi 2027', theme: 'Holi', festival_date: '2027-03-25' }),
      node({ name: 'No Christmas', theme: 'Christmas', festival_date: '2027-12-25', show: 'false' }),
    ]);
    const page = toPage(withSet({ festivals: fest }));
    const raws = FESTIVALS.map((f) => [f.id, f.date, f.label, f.start ?? (f.fixedLead ? `L${f.fixedLead}` : null), f.end ?? null]);
    const fromPage = merge(raws, clean(page, Object.values(FESTIVAL_THEMES), hlk).fest).map((r) => `${r[0]} ${r[1]}`);
    const fromApp = mergeFestivals(fest).map((f) => `${f.id} ${f.date}`);
    expect(fromPage).toEqual(fromApp);
    expect(fromApp).toContain('diwali 2028-10-17');
    expect(fromApp).not.toContain('christmas 2027-12-25');
  });
  test('the page is wired to use them', () => {
    expect(APP_HTML).toContain('SCHED=(window.__FEST||RAWS).map(');
    expect(APP_HTML).toContain("{const o=window.__SET&&__SET.ov;if(o&&TH[o.k]&&(!o.u||t<=new Date(o.u+'T00:00:00')))return o.k}");
    expect(APP_HTML).toContain("const U=window.__setBn?__setBn(th||'default'):[];");
    expect(APP_HTML).toContain('if(window.__APPSET)__applySet(window.__APPSET);');
    expect(APP_HTML).toContain('.noFirst .appStrip,.noFirst .crStrip,.noFirst .appOff{display:none!important}');
  });
});

describe('the app and the page agree on names', () => {
  test('every theme key exists in the page', () => {
    const keys = new Set([...Object.values(OVERRIDE_CHOICES), ...Object.values(SHOW_ON_CHOICES), ...Object.values(LINK_THEME_CHOICES)].filter((k) => k && k !== 'all'));
    for (const k of keys) expect([k, APP_HTML.includes(`${k}:{n:`) || APP_HTML.includes(`TH.${k}={n:`)]).toEqual([k, true]);
  });
  test('category tabs match CATK in the page', () => {
    const m = /const CATK=(\[[^\]]*\])/.exec(APP_HTML);
    expect(JSON.parse(m![1].replace(/'/g, '"'))).toEqual(Object.values(CATEGORY_TABS));
  });
  test('home sections match the page list, in the same order', () => {
    const m = /const HLDEF=(\[[^\]]*\])/.exec(APP_HTML);
    expect(Object.values(HOME_SECTIONS)).toEqual(JSON.parse(m![1]));
  });
  test('the choices in the Shopify definitions file match the app', () => {
    const f = path.join(__dirname, '..', 'tools', 'shopify', 'app-settings-definitions.graphql');
    const g = fs.readFileSync(f, 'utf8');
    const choices = (key: string) => {
      const m = new RegExp(`key: "${key}"[^\\n]*?name: "choices", value: ("(?:[^"\\\\]|\\\\.)*")`).exec(g);
      return JSON.parse(JSON.parse(m![1])) as string[];
    };
    expect(choices('theme_override')).toEqual(Object.keys(OVERRIDE_CHOICES));
    expect(choices('show_on')).toEqual(Object.keys(SHOW_ON_CHOICES));
    expect(choices('link_theme')).toEqual(Object.keys(LINK_THEME_CHOICES));
    expect(choices('section')).toEqual(Object.keys(HOME_SECTIONS));
    expect(choices('theme')).toEqual(Object.keys(FESTIVAL_THEMES));
    expect(choices('app_icon')).toEqual(Object.keys(ICON_CHOICES));
    expect(g.match(/storefront: PUBLIC_READ/g)).toHaveLength(4);
    expect(g).not.toMatch(/metaobjectDefinitionDelete|metaobjectDelete|metaobjectUpsert|storefrontAccessToken/);
  });
});

describe('loading: the kept copy, Shopify, and falling back', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../src/lib/config');
    jest.dontMock('../src/lib/shopify');
    jest.dontMock('@react-native-async-storage/async-storage');
  });
  // the phone's storage, kept across "launches" (module reloads)
  const disk = new Map<string, string>();
  const AS = {
    getItem: async (k: string) => disk.get(k) ?? null,
    setItem: async (k: string, v: string) => void disk.set(k, v),
    clear: async () => disk.clear(),
  };
  const load = (preview: boolean, storefront: jest.Mock) => {
    jest.doMock('../src/lib/config', () => ({ PREVIEW_MODE: preview, SITE_URL: 'https://maxsmile.in' }));
    jest.doMock('../src/lib/shopify', () => ({ storefront }));
    jest.doMock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: AS }));
    const m = require('../src/lib/appSettings') as typeof import('../src/lib/appSettings');
    return { m, AS };
  };
  const answer = (nodes: MNode[]) => Promise.resolve({ metaobjects: { nodes } });

  test('without a Storefront token nothing is fetched and the defaults stay', async () => {
    const sf = jest.fn();
    const { m, AS } = load(true, sf);
    await AS.clear();
    await m.loadAppSettings();
    expect(sf).not.toHaveBeenCalled();
    expect(m.currentAppSettings()).toEqual(m.DEFAULT_HOME);
  });

  test('a fresh copy is used and kept; when Shopify fails next time, the kept copy is used', async () => {
    const sf = jest.fn((q: string) =>
      q.includes('"app_settings"') ? answer([node({ theme_override: 'Holi' })]) : q.includes('"app_banner"') ? answer([node({ title: 'Hello' })]) : answer([]),
    );
    let r = load(false, sf);
    await r.AS.clear();
    await r.m.loadAppSettings();
    expect(sf).toHaveBeenCalledTimes(5);
    expect(r.m.currentAppSettings().general.theme).toEqual({ key: 'holi', until: '' });
    expect(r.m.currentAppSettings().banners.map((b) => b.title)).toEqual(['Hello']);

    // next launch: Shopify cannot be reached
    jest.resetModules();
    const down = jest.fn(() => Promise.reject(new Error('offline')));
    r = load(false, down);
    await r.m.loadAppSettings();
    expect(down).toHaveBeenCalled();
    expect(r.m.currentAppSettings().general.theme).toEqual({ key: 'holi', until: '' });
    expect(r.m.currentAppSettings().banners.map((b) => b.title)).toEqual(['Hello']);
  });

  test('one kind failing keeps only that kind from the kept copy', async () => {
    let r = load(false, jest.fn((q: string) => (q.includes('"app_banner"') ? answer([node({ title: 'Old banner' })]) : answer([node({ section: 'Big banners', show: 'false' })]))));
    await r.AS.clear();
    await r.m.loadAppSettings();
    jest.resetModules();
    r = load(false, jest.fn((q: string) => (q.includes('"app_banner"') ? Promise.reject(new Error('x')) : answer([]))));
    await r.m.loadAppSettings();
    expect(r.m.currentAppSettings().banners.map((b) => b.title)).toEqual(['Old banner']);
    expect(r.m.currentAppSettings().sections).toEqual([]); // Shopify answered: no entries now
  });

  test('a damaged kept copy is ignored', async () => {
    const r = load(true, jest.fn());
    await r.AS.setItem('maxsmile.appSettings.v1', '{not json');
    await r.m.loadAppSettings();
    expect(r.m.currentAppSettings()).toEqual(r.m.DEFAULT_HOME);
    jest.resetModules();
    const r2 = load(true, jest.fn());
    await r2.AS.setItem('maxsmile.appSettings.v1', JSON.stringify({ raw: { banners: [node({ title: '<b>x</b>', image: { image: { url: 'javascript:alert(1)' } } })] } }));
    await r2.m.loadAppSettings();
    expect(r2.m.currentAppSettings().banners).toEqual([expect.objectContaining({ title: '&#60;b&#62;x&#60;/b&#62;', image: '' })]);
  });

  test('a second load within 10 minutes does not ask Shopify again', async () => {
    const sf = jest.fn(() => answer([]));
    const r = load(false, sf);
    await r.AS.clear();
    await r.m.loadAppSettings();
    await r.m.loadAppSettings();
    expect(sf).toHaveBeenCalledTimes(5);
    await r.m.loadAppSettings(true);
    expect(sf).toHaveBeenCalledTimes(10);
  });
});
