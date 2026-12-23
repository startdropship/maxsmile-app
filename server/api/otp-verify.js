// POST {ticket, code} -> {session} for the store customer with that phone or email (added if new).
import { bodyOf, env, ipOf, json, newSession, sameHex, sha, tooMany, verify } from '../lib/util.js';
import { findOrCreateCustomer } from '../lib/shopify.js';

const used = new Map();

export async function POST(req) {
  const b = await bodyOf(req);
  const t = verify(b && b.ticket);
  const code = String((b && b.code) || '').replace(/\D/g, '');
  if (!t) {
    // a real ticket whose 5 minutes are over: say so, so the shopper asks for a new code
    const old = verify(b && b.ticket, 0);
    if (old && old.k === 'otp') return json({ error: 'expired' }, 400);
    return json({ error: 'code' }, 400);
  }
  if (t.k !== 'otp' || code.length !== 6) return json({ error: 'code' }, 400);
  if (tooMany('ver:n:' + t.n, 5, 10 * 60e3) || tooMany('ver:ph:' + t.p, 15, 36e5) || tooMany('ver:ip:' + ipOf(req), 40, 36e5)) return json({ error: 'wait' }, 429);
  if (used.has(t.n)) return json({ error: 'code' }, 400);
  if (!sameHex(sha(`${t.n}|${t.p}|${code}|${env('SESSION_SECRET')}`), t.h)) return json({ error: 'code' }, 400);
  used.set(t.n, t.exp);
  if (used.size > 5000) for (const [k, v] of used) if (v < Date.now()) used.delete(k);
  try {
    const c = await findOrCreateCustomer(t.p.startsWith('mail:') ? { email: t.p.slice(5) } : { phone: t.p });
    return json({ session: newSession(c) });
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: 'store' }, 502);
  }
}
