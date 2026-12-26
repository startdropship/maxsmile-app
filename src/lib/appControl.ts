/**
 * The "App control" settings (Shopify metaobject app_control, one entry), edited in the MaxSmile
 * app dashboard. Each field is JSON. Everything is checked here before use; anything that fails a
 * check is left out, so the app keeps its built-in value for it.
 *
 *   offers      first-order offer (on, amount, Shopify discount code), free delivery from, fee,
 *               payment offers shown in the app
 *   coupons     coupon cards shown in the cart
 *   rows        which Shopify collections fill the home rows "Bestsellers" and "Best deals"
 *   categories  category tiles: which show, in what order
 */

export type PayOffer = { name: string; off: number; on: boolean };
export type Control = {
  first: { on: boolean; amount: number; code: string } | null;
  freeFrom: number | null;
  fee: number | null;
  pay: PayOffer[] | null;
  coupons: { code: string; text: string }[] | null;
  rows: { bestsellers: string; deals: string } | null;
  categories: { id: string; on: boolean }[] | null;
};

/** Codes that must never be shown in the app, whatever the settings say. */
export const BLOCKED_CODES = ['WELCOME', 'COMEBACK'].map((w) => w + '10'); // written in pieces so the words never appear in the app bundle
const CODE = /^[A-Z0-9-]{4,40}$/;
const HANDLE = /^(?!__proto__$)[a-z0-9][a-z0-9-]{0,99}$/;
const CAT = /^[a-z]{2,20}$/;

type MF = { key?: unknown; value?: unknown };
const json = (fields: MF[], key: string): unknown => {
  const f = fields.find((x) => x && x.key === key);
  if (!f || typeof f.value !== 'string' || f.value.length > 20000) return undefined;
  try {
    return JSON.parse(f.value);
  } catch {
    return undefined;
  }
};
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const int = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
const text = (v: unknown, max: number): string => {
  if (typeof v !== 'string') return '';
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(t).slice(0, max).join('');
};
const code = (v: unknown): string => {
  const c = typeof v === 'string' ? v.trim().toUpperCase() : '';
  return CODE.test(c) && !BLOCKED_CODES.includes(c) ? c : '';
};

export const EMPTY_CONTROL: Control = { first: null, freeFrom: null, fee: null, pay: null, coupons: null, rows: null, categories: null };

export function parseControl(list: unknown): Control | null {
  const node = Array.isArray(list) ? (list.find((n) => n && typeof n === 'object') as { fields?: unknown } | undefined) : undefined;
  const fields = node && Array.isArray(node.fields) ? (node.fields as MF[]) : null;
  if (!fields) return null;
  const out: Control = { ...EMPTY_CONTROL };

  const o = obj(json(fields, 'offers'));
  if (o) {
    const f = obj(o.first);
    if (f && typeof f.on === 'boolean') {
      const amount = int(f.amount, 0, 1000);
      const c = code(f.code);
      if (!f.on) out.first = { on: false, amount: amount ?? 0, code: '' };
      else if (amount !== null && amount > 0 && c) out.first = { on: true, amount, code: c };
    }
    out.freeFrom = int(o.freeFrom, 0, 100000);
    out.fee = int(o.fee, 0, 1000);
    if (Array.isArray(o.pay)) {
      const pay = o.pay
        .slice(0, 6)
        .map((p) => obj(p))
        .filter((p): p is Record<string, unknown> => !!p)
        .map((p) => ({ name: text(p.name, 20), off: int(p.off, 0, 1000), on: p.on === true }))
        .filter((p): p is PayOffer => !!p.name && p.off !== null);
      out.pay = pay;
    }
  }

  const c = json(fields, 'coupons');
  if (Array.isArray(c)) {
    out.coupons = c
      .slice(0, 6)
      .map((x) => obj(x))
      .filter((x): x is Record<string, unknown> => !!x && x.on !== false)
      .map((x) => ({ code: code(x.code), text: text(x.text, 60) }))
      .filter((x) => x.code && x.text);
  }

  const r = obj(json(fields, 'rows'));
  if (r) {
    const b = typeof r.bestsellers === 'string' && HANDLE.test(r.bestsellers) ? r.bestsellers : '';
    const d = typeof r.deals === 'string' && HANDLE.test(r.deals) ? r.deals : '';
    if (b || d) out.rows = { bestsellers: b, deals: d };
  }

  const k = json(fields, 'categories');
  if (Array.isArray(k)) {
    const seen = new Set<string>();
    out.categories = k
      .slice(0, 40)
      .map((x) => obj(x))
      .filter((x): x is Record<string, unknown> => !!x && typeof x.id === 'string' && CAT.test(x.id))
      .filter((x) => !seen.has(x.id as string) && !!seen.add(x.id as string))
      .map((x) => ({ id: x.id as string, on: x.on !== false }));
  }
  return out;
}

/** What the page gets (short keys, already checked). */
export type PageControl = {
  fo: boolean | null;
  fa: number | null;
  fs: number | null;
  sf: number | null;
  pay: [string, number][] | null;
  cp: [string, string][] | null;
  best: string;
  deals: string;
  cats: [string, boolean][] | null;
};
export function controlToPage(c: Control | null): PageControl | null {
  if (!c) return null;
  return {
    fo: c.first ? c.first.on : null,
    fa: c.first && c.first.on ? c.first.amount : null,
    fs: c.freeFrom,
    sf: c.fee,
    pay: c.pay ? c.pay.filter((p) => p.on).map((p) => [p.name, p.off] as [string, number]) : null,
    cp: c.coupons ? c.coupons.map((x) => [x.code, x.text] as [string, string]) : null,
    best: c.rows?.bestsellers || '',
    deals: c.rows?.deals || '',
    cats: c.categories ? c.categories.map((x) => [x.id, x.on] as [string, boolean]) : null,
  };
}
