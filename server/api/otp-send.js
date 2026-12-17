// POST {phone} -> sends a 6-digit code on WhatsApp, returns {ticket} (signed, 5 minutes).
// No code is stored anywhere: the ticket holds only a salted hash of it.
import crypto from 'node:crypto';
import { bodyOf, indianMobile, ipOf, json, sha, sign, tooMany, env } from '../lib/util.js';
import { sendCode } from '../lib/whatsapp.js';

export async function POST(req) {
  const b = await bodyOf(req);
  const phone = indianMobile(b && b.phone);
  if (!phone) return json({ error: 'phone' }, 400);
  if (tooMany('send:ip:' + ipOf(req), 10, 36e5) || tooMany('send:ph:' + phone, 4, 36e5) || tooMany('send:ph1:' + phone, 1, 30e3)) return json({ error: 'wait' }, 429);
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const n = crypto.randomBytes(9).toString('base64url');
  try {
    await sendCode(phone, code);
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: 'send' }, 502);
  }
  const ticket = sign({ k: 'otp', p: phone, n, h: sha(`${n}|${phone}|${code}|${env('SESSION_SECRET')}`), exp: Date.now() + 5 * 60e3 });
  return json({ ticket, phone });
}
