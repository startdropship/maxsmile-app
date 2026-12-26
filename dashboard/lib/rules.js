// What the dashboard may save. Each rule matches the app's own check (src/lib/appControl.ts and
// src/lib/appSettings.ts), so nothing saved here is silently thrown away by the app.

export const BLOCKED = ['WELCOME', 'COMEBACK'].map((w) => w + '10');
const CODE = /^[A-Z0-9-]{4,40}$/;
const HANDLE = /^(?!__proto__$)[a-z0-9][a-z0-9-]{0,99}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const CATEGORIES = [
  ['home', 'Home & Kitchen'], ['kitchen', 'Kitchen'], ['household', 'Household'], ['lights', 'Lights & Lamps'], ['car', 'Car Accessories'],
  ['health', 'Health'], ['clothing', 'Clothing'], ['decor', 'Home Decor'], ['grooming', 'Personal Care'], ['kids', 'Kids Activities'],
  ['baby', 'Baby Care'], ['gadgets', 'Gadgets'], ['garden', 'Garden'], ['jewelry', 'Jewelry'], ['perfume', 'Perfume'], ['pets', 'Pets'], ['fashion', 'Fashion'],
];
export const PAY_NAMES = ['UPI', 'Credit card', 'CRED', 'Net banking'];

// The app's values today, shown when nothing has been saved yet.
export const DEFAULTS = {
  offers: {
    first: { on: true, amount: 50, code: 'APP50-36W4MUKP7P5B' },
    freeFrom: 300,
    fee: 50,
    pay: [{ name: 'UPI', off: 75, on: true }, { name: 'Credit card', off: 50, on: true }, { name: 'CRED', off: 60, on: true }, { name: 'Net banking', off: 55, on: true }],
  },
  coupons: [{ code: 'FIRSTORDER', text: 'Extra ₹20 off your first order', on: true }],
  rows: { bestsellers: 'best-seller', deals: 'best-deal' },
  categories: CATEGORIES.map(([id]) => ({ id, on: true })),
};

const THEMES = ['Lohri and Sankranti', "Republic Day", "Valentine's Day", 'Eid', 'Holi', 'Independence Day', 'Raksha Bandhan', 'Ganesh Chaturthi', 'Onam', 'Navratri and Dussehra', 'Diwali', 'Christmas', 'New Year'];
const SEASONS = ['Winter', 'Spring', 'Summer', 'Monsoon'];
const CAT_PAGES = ['Kids', 'Electronics', 'Car and bike', 'Home decor', 'Kitchen', 'Cleaning', 'Beauty', 'Health', 'Fashion'];
export const CHOICES = {
  theme_override: ['Auto (follow the calendar)', 'Everyday (plain MaxSmile look)', ...THEMES, ...SEASONS],
  link_theme: [...THEMES, ...SEASONS, ...CAT_PAGES, 'Mega Deals'],
  show_on: ['All themes', 'Everyday (plain MaxSmile look)', ...THEMES, ...SEASONS, ...CAT_PAGES],
  section: ['Category icons and theme tiles', 'Big banners', 'Recently viewed', 'Offers for you', 'Mega Deals (only while a sale is live)', 'Festival or season picks', 'Lightning deals', 'Shop videos', 'Shop by price', 'Best sellers', 'Split banner', 'Category rows, part 1', 'Deal of the day', 'New arrivals', 'Free delivery banner', 'Category rows, part 2', 'Watch and shop videos', 'Combo offer', 'Category rows, part 3', 'Trending grid'],
  festival: THEMES,
  app_icon: ['Same as the theme', 'Plain MaxSmile icon', 'Christmas', 'New Year', 'Winter', "Valentine's Day", 'Holi', 'Summer', 'Monsoon', 'Independence Day', 'Raksha Bandhan', 'Onam', 'Navratri', 'Diwali'],
};

class Bad extends Error {}
export { Bad };
const fail = (m) => { throw new Bad(m); };
const int = (v, lo, hi, what) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (!Number.isInteger(n) || n < lo || n > hi) fail(`${what} must be a whole number from ${lo} to ${hi}.`);
  return n;
};
const text = (v, max, what, required = true) => {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim() : '';
  if (required && !s) fail(`${what} is empty.`);
  if (s.length > max) fail(`${what} is longer than ${max} characters.`);
  return s;
};
export const code = (v, what = 'The code') => {
  const c = typeof v === 'string' ? v.trim().toUpperCase() : '';
  if (!CODE.test(c)) fail(`${what} must be 4 to 40 letters, numbers or dashes.`);
  if (BLOCKED.some((b) => c.includes(b))) fail(`${c} must never be shown in the app.`);
  return c;
};
const handle = (v, what) => {
  if (typeof v !== 'string' || !HANDLE.test(v)) fail(`${what} is not a collection.`);
  return v;
};
const choice = (v, list, what, required = false) => {
  if ((v === '' || v == null) && !required) return '';
  if (!list.includes(v)) fail(`${what} is not one of the choices.`);
  return v;
};
const date = (v, what) => {
  if (v === '' || v == null) return '';
  if (typeof v !== 'string' || !DATE.test(v) || Number.isNaN(Date.parse(v))) fail(`${what} is not a date.`);
  return v;
};
const bool = (v) => v === true;

// ---------- App control ----------
export function cleanControl(input) {
  const i = input && typeof input === 'object' ? input : fail('Nothing to save.');
  const o = i.offers || fail('Offers are missing.');
  const first = o.first && o.first.on
    ? { on: true, amount: int(o.first.amount, 1, 1000, 'The first-order amount'), code: code(o.first.code, 'The first-order code') }
    : { on: false, amount: o.first && Number.isInteger(Number(o.first.amount)) ? Math.max(0, Math.min(1000, Number(o.first.amount))) : 0, code: '' };
  const pay = (Array.isArray(o.pay) ? o.pay : []).slice(0, 6).map((p, n) => ({
    name: text(p && p.name, 20, `Payment offer ${n + 1}'s name`),
    off: int(p && p.off, 0, 1000, `Payment offer ${n + 1}'s amount`),
    on: bool(p && p.on),
  }));
  if (new Set(pay.map((p) => p.name)).size !== pay.length) fail('Two payment offers have the same name.');
  const offers = { first, freeFrom: int(o.freeFrom, 0, 100000, 'Free delivery from'), fee: int(o.fee, 0, 1000, 'The delivery fee'), pay };

  const coupons = (Array.isArray(i.coupons) ? i.coupons : []).slice(0, 6).map((c, n) => ({
    code: code(c && c.code, `Coupon ${n + 1}'s code`),
    text: text(c && c.text, 60, `Coupon ${n + 1}'s words`),
    on: bool(c && c.on),
  }));
  if (new Set(coupons.map((c) => c.code)).size !== coupons.length) fail('The same coupon code is listed twice.');

  const r = i.rows || {};
  const rows = { bestsellers: handle(r.bestsellers, 'Bestsellers'), deals: handle(r.deals, 'Best deals') };

  const known = new Set(CATEGORIES.map(([id]) => id));
  const seen = new Set();
  const categories = (Array.isArray(i.categories) ? i.categories : []).map((c) => {
    const id = c && c.id;
    if (!known.has(id)) fail('An unknown category was sent.');
    if (seen.has(id)) fail('A category is listed twice.');
    seen.add(id);
    return { id, on: bool(c.on) };
  });
  for (const [id] of CATEGORIES) if (!seen.has(id)) categories.push({ id, on: true });
  if (!categories.some((c) => c.on)) fail('At least one category must show.');
  return { offers, coupons, rows, categories };
}

// The codes the app would show, which must be real, active Shopify discounts.
export const codesShown = (c) => [...(c.offers.first.on ? [c.offers.first.code] : []), ...c.coupons.filter((x) => x.on).map((x) => x.code)];

export const controlFields = (c) => [
  { key: 'name', value: 'Main' },
  { key: 'offers', value: JSON.stringify(c.offers) },
  { key: 'coupons', value: JSON.stringify(c.coupons) },
  { key: 'rows', value: JSON.stringify(c.rows) },
  { key: 'categories', value: JSON.stringify(c.categories) },
];

export function controlFrom(node) {
  if (!node) return null;
  const f = Object.fromEntries((node.fields || []).map((x) => [x.key, x.value]));
  const p = (k) => { try { return f[k] ? JSON.parse(f[k]) : null; } catch { return null; } };
  return { offers: p('offers') || DEFAULTS.offers, coupons: p('coupons') || DEFAULTS.coupons, rows: p('rows') || DEFAULTS.rows, categories: p('categories') || DEFAULTS.categories };
}

// ---------- App settings ----------
export function cleanSettings(i) {
  const s = i && typeof i === 'object' ? i : fail('Nothing to save.');
  const theme = choice(s.theme_override, CHOICES.theme_override, 'The theme');
  return {
    theme_override: theme === 'Auto (follow the calendar)' ? '' : theme,
    override_until: theme && theme !== 'Auto (follow the calendar)' ? date(s.override_until, 'Show that theme until') : '',
    first_order_strip: s.first_order_strip === false ? 'false' : 'true',
    own_banners_only: s.own_banners_only === true ? 'true' : 'false',
  };
}
export const settingsFields = (s) => [{ key: 'name', value: 'Main settings' }, ...Object.entries(s).map(([key, value]) => ({ key, value }))];

// ---------- Banners ----------
export function cleanBanner(i) {
  const b = i && typeof i === 'object' ? i : fail('Nothing to save.');
  const out = {
    title: text(b.title, 40, 'The headline', false),
    subtitle: text(b.subtitle, 90, 'The line under the headline', false),
    image: b.image ? (/^gid:\/\/shopify\/MediaImage\/\d+$/.test(b.image) ? b.image : fail('The picture is not a Shopify file.')) : '',
    button_text: text(b.button_text, 18, 'The button words', false),
    link_product: b.link_product ? (/^gid:\/\/shopify\/Product\/\d+$/.test(b.link_product) ? b.link_product : fail('The product is not valid.')) : '',
    link_collection: b.link_collection ? (/^gid:\/\/shopify\/Collection\/\d+$/.test(b.link_collection) ? b.link_collection : fail('The collection is not valid.')) : '',
    link_theme: choice(b.link_theme, CHOICES.link_theme, 'The theme page'),
    link_search: b.link_search ? (/^[\p{L}\p{N} ]{1,40}$/u.test(b.link_search) ? b.link_search.trim() : fail('Search words may only have letters and numbers, up to 40.')) : '',
    show_on: choice(b.show_on, CHOICES.show_on, 'Show on'),
    start_date: date(b.start_date, 'The start date'),
    end_date: date(b.end_date, 'The end date'),
    sort_order: b.sort_order === '' || b.sort_order == null ? '' : String(int(b.sort_order, 0, 9999, 'The order')),
  };
  if (!out.title && !out.image) fail('A banner needs a headline or a picture.');
  if (out.start_date && out.end_date && out.end_date < out.start_date) fail('The end date is before the start date.');
  return { fields: out, status: b.live === false ? 'DRAFT' : 'ACTIVE' };
}

// ---------- Home sections ----------
export function cleanSection(i) {
  const s = i && typeof i === 'object' ? i : fail('Nothing to save.');
  const section = choice(s.section, CHOICES.section, 'The section', true);
  return {
    handle: section.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    fields: { section, show: s.show === false ? 'false' : 'true', sort_order: s.sort_order === '' || s.sort_order == null ? '' : String(int(s.sort_order, 0, 9999, 'The order')) },
  };
}

// ---------- Festivals ----------
export function cleanFestival(i) {
  const f = i && typeof i === 'object' ? i : fail('Nothing to save.');
  const festival_date = date(f.festival_date, 'The festival date') || fail('The festival date is empty.');
  const out = {
    name: text(f.name, 40, 'The name'),
    theme: choice(f.theme, CHOICES.festival, 'The festival look', true),
    festival_date,
    start_date: date(f.start_date, 'Theme starts on'),
    end_date: date(f.end_date, 'Theme ends on'),
    app_icon: choice(f.app_icon, CHOICES.app_icon, 'The app icon'),
    show: f.show === false ? 'false' : 'true',
  };
  const day = 864e5;
  const fd = Date.parse(festival_date);
  if (out.start_date && (Date.parse(out.start_date) > fd || fd - Date.parse(out.start_date) > 60 * day)) fail('The theme can start at most 60 days before the festival, and not after it.');
  if (out.end_date && (Date.parse(out.end_date) < fd || Date.parse(out.end_date) - fd > 30 * day)) fail('The theme can end at most 30 days after the festival, and not before it.');
  return { fields: out, status: f.live === false ? 'DRAFT' : 'ACTIVE' };
}

export const toFields = (o) => Object.entries(o).map(([key, value]) => ({ key, value: value == null ? '' : String(value) }));

// Compares what was saved with what the app reads: each saved field must come back the same.
export function sameFields(saved, seen) {
  const got = Object.fromEntries((seen || []).map((x) => [x.key, x.value == null ? '' : x.value]));
  const norm = (v) => {
    if (v == null) return '';
    try { return JSON.stringify(JSON.parse(v)); } catch { return String(v); }
  };
  return saved.every(({ key, value }) => norm(value) === norm(got[key]));
}
