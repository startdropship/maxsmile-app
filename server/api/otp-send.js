// POST {phone} -> sends a 6-digit code on WhatsApp; POST {email} -> sends it by email.
// Returns {ticket} (signed, 5 minutes). No code is stored anywhere: the ticket holds only a salted hash of it.
import crypto from 'node:crypto';
import { bodyOf, emailOf, indianMobile, ipOf, json, sha, sign, tooMany, env } from '../lib/util.js';
import { sendCode } from '../lib/whatsapp.js';
import { sendEmailCode } from '../lib/email.js';

export async function POST(req) {
  const b = await bodyOf(req);
  const email = emailOf(b && b.email);
  const phone = email ? '' : indianMobile(b && b.phone);
  if (!email && !phone) return json({ error: email === '' && b && b.email ? 'email' : 'phone' }, 400);
  const who = email ? `mail:${email}` : phone;
  if (tooMany('send:ip:' + ipOf(req), 10, 36e5) || tooMany('send:ph:' + who, 4, 36e5) || tooMany('send:ph1:' + who, 1, 30e3)) return json({ error: 'wait' }, 429);
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const n = crypto.randomBytes(9).toString('base64url');
  try {
    if (email) await sendEmailCode(email, code);
    else await sendCode(phone, code);
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: 'send' }, 502);
  }
  const ticket = sign({ k: 'otp', p: who, n, h: sha(`${n}|${who}|${code}|${env('SESSION_SECRET')}`), exp: Date.now() + 5 * 60e3 });
  return json(email ? { ticket, email } : { ticket, phone });
}
