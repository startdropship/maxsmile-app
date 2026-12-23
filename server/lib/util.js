// Small shared helpers: JSON replies, signed tokens, a best-effort rate limit.
import crypto from 'node:crypto';

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

// SESSION_SECRET may be left out: it is then derived from the Shopify client secret, one fewer setting.
// SHOPIFY_WEBHOOK_SECRET may be left out too: Dev Dashboard apps sign webhooks with the client secret.
const DERIVED = {
  SESSION_SECRET: () => (process.env.SHOPIFY_CLIENT_SECRET || '').trim() && crypto.createHmac('sha256', process.env.SHOPIFY_CLIENT_SECRET.trim()).update('maxsmile-app-session-v1').digest('hex'),
  SHOPIFY_WEBHOOK_SECRET: () => (process.env.SHOPIFY_CLIENT_SECRET || '').trim(),
};
export function env(name, required = true) {
  const v = (process.env[name] || '').trim() || (DERIVED[name] ? DERIVED[name]() || '' : '');
  if (!v && required) throw new Error(`missing setting ${name}`);
  return v;
}

const b64u = (buf) => Buffer.from(buf).toString('base64url');

// A token is base64url(JSON) + "." + HMAC-SHA256 of that part with SESSION_SECRET.
export function sign(payload) {
  const body = b64u(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', env('SESSION_SECRET')).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function verify(token, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 4000) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const want = crypto.createHmac('sha256', env('SESSION_SECRET')).update(body).digest();
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p || typeof p !== 'object' || (p.exp && p.exp < now)) return null;
    return p;
  } catch {
    return null;
  }
}

export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function sameHex(a, b) {
  const x = Buffer.from(String(a), 'hex');
  const y = Buffer.from(String(b), 'hex');
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// Counts per key in this server instance's memory. Vercel keeps an instance warm across many
// requests, so this stops most repeat tries; it is not a hard limit across instances.
const hits = new Map();
export function tooMany(key, max, windowMs, now = Date.now()) {
  const h = hits.get(key);
  if (!h || h.until < now) {
    hits.set(key, { n: 1, until: now + windowMs });
    if (hits.size > 20000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
    return false;
  }
  h.n++;
  return h.n > max;
}

// Takes back one count, for a request that failed on our side and should not use up the shopper's tries.
export function giveBack(key) {
  const h = hits.get(key);
  if (h && h.n > 0) h.n--;
}

export const ipOf = (req) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';

export async function bodyOf(req, limit = 4000) {
  const t = await req.text();
  if (t.length > limit) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

// A signed-in shopper: { c: Shopify customer id (number as string), exp }
export function sessionOf(req) {
  const m = /^Bearer\s+(\S{20,4000})$/.exec(req.headers.get('authorization') || '');
  const p = m && verify(m[1]);
  return p && p.k === 'session' && /^\d{1,20}$/.test(p.c) ? p : null;
}

export const newSession = (customerId, days = 90) => sign({ k: 'session', c: String(customerId), exp: Date.now() + days * 864e5 });

// Indian mobile numbers only, written as +91 and ten digits starting 6 to 9.
// A plain email address, lower-cased, or ''
export function emailOf(v) {
  const e = String(v || '').trim().toLowerCase();
  return e.length <= 120 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) ? e : '';
}

export function indianMobile(v) {
  const d = String(v || '').replace(/[\s()-]/g, '');
  const m = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(d);
  return m ? `+91${m[1]}` : '';
}
