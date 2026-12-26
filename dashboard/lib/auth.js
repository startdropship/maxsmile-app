// Password sign-in. The cookie is signed with an HMAC and lasts 12 hours. Five wrong tries from one
// address lock it out for 15 minutes, and 30 wrong tries in an hour from anywhere lock everyone out.
import crypto from 'node:crypto';
import { cfg } from './config.js';

const hits = new Map();
const AGE = 12 * 3600 * 1000;
const sig = (s) => crypto.createHmac('sha256', cfg.secret).update(s).digest('base64url');

export function tooMany(key, max, ms, now = Date.now()) {
  const h = hits.get(key);
  if (!h || h.until < now) return false;
  return h.n >= max;
}
export function count(key, ms, now = Date.now()) {
  const h = hits.get(key);
  if (!h || h.until < now) hits.set(key, { n: 1, until: now + ms });
  else h.n++;
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
}

export function passwordOk(given) {
  const want = cfg.password;
  if (!want || want.length < 10) return false; // no password set, or too short: nobody gets in
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

export function newCookie(now = Date.now()) {
  const body = `v1.${now + AGE}.${crypto.randomBytes(9).toString('base64url')}`;
  return `${body}.${sig(body)}`;
}

export function cookieOk(v, now = Date.now()) {
  const p = String(v || '').split('.');
  if (p.length !== 4 || p[0] !== 'v1') return false;
  const body = p.slice(0, 3).join('.');
  const a = Buffer.from(sig(body));
  const b = Buffer.from(p[3]);
  return a.length === b.length && crypto.timingSafeEqual(a, b) && Number(p[1]) > now;
}

export const readCookie = (req) => {
  const m = /(?:^|;\s*)msd=([^;]+)/.exec(req.headers.cookie || '');
  return m ? m[1] : '';
};
export const setCookie = (v, secure) => `msd=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${v ? AGE / 1000 : 0}${secure ? '; Secure' : ''}`;
