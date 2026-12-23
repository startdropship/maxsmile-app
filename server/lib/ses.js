// Sends email through Amazon SES (API v2), signed with AWS Signature Version 4. No SDK needed.
// Settings: SES_ACCESS_KEY_ID, SES_SECRET_ACCESS_KEY, SES_REGION (the SES region, e.g. ap-south-1),
// and MAIL_FROM, a sender address on a domain verified in SES. MAIL_NAME is optional. Not AWS_*:
// Vercel keeps those names for itself.
import crypto from 'node:crypto';
import { env } from './util.js';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

// Returns the headers for one signed request. Exported so a test can check it against AWS's own example.
export function sigv4({ method, host, path, query = '', body = '', region, service, key, secret, amzDate, headers = {} }) {
  const date = amzDate.slice(0, 8);
  const all = { host, 'x-amz-date': amzDate, ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()])) };
  const names = Object.keys(all).sort();
  const canonPath = path.split('/').map((p) => enc(decodeURIComponent(p))).join('/');
  const canonQuery = query
    ? query.split('&').map((kv) => kv.split('=').map((x) => enc(decodeURIComponent(x || ''))).join('=')).sort().join('&')
    : '';
  const canon = [method, canonPath, canonQuery, names.map((n) => `${n}:${all[n]}\n`).join(''), names.join(';'), sha(body)].join('\n');
  const scope = `${date}/${region}/${service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha(canon)].join('\n');
  const kSig = hmac(hmac(hmac(hmac('AWS4' + secret, date), region), service), 'aws4_request');
  const signature = crypto.createHmac('sha256', kSig).update(toSign).digest('hex');
  return { ...all, authorization: `AWS4-HMAC-SHA256 Credential=${key}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` };
}

async function ses(method, path, payload) {
  const region = env('SES_REGION');
  if (!/^[a-z]{2}(-[a-z]+)+-\d$/.test(region)) throw new Error('missing setting SES_REGION');
  const host = `email.${region}.amazonaws.com`;
  const body = payload ? JSON.stringify(payload) : '';
  const headers = sigv4({
    method, host, path, body, region, service: 'ses',
    key: env('SES_ACCESS_KEY_ID'), secret: env('SES_SECRET_ACCESS_KEY'),
    amzDate: new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''),
    headers: payload ? { 'content-type': 'application/json' } : {},
  });
  delete headers.host;
  const r = await fetch(`https://${host}${path}`, { method, headers, body: payload ? body : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`ses ${r.status} ${text.replace(/AKIA\w+/g, '').slice(0, 200)}`);
  return text ? JSON.parse(text) : {};
}

// A header value with non-ASCII text, as RFC 2047 needs.
const hdr = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`);
const addr = (email, name) => (name ? `${hdr(String(name).replace(/["\r\n]/g, ''))} <${email}>` : email);
const wrap = (b64) => b64.replace(/.{1,76}/g, '$&\r\n');
const clean = (s) => String(s).replace(/[\r\n]/g, ' ');

// Builds a MIME message: text + HTML, with optional attachments ({ name, content: base64 }).
export function mime({ from, to, replyTo, subject, text, html, attachments = [] }) {
  const b = () => '=_ms' + crypto.randomBytes(12).toString('hex');
  const alt = b();
  const out = [
    `From: ${clean(from)}`,
    `To: ${clean(to)}`,
    ...(replyTo ? [`Reply-To: ${clean(replyTo)}`] : []),
    `Subject: ${hdr(clean(subject))}`,
    'MIME-Version: 1.0',
  ];
  const altPart = [
    `--${alt}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(Buffer.from(text).toString('base64')),
    `--${alt}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(Buffer.from(html).toString('base64')),
    `--${alt}--`, '',
  ];
  if (!attachments.length) return [...out, `Content-Type: multipart/alternative; boundary="${alt}"`, '', ...altPart].join('\r\n');
  const mix = b();
  const parts = [`--${mix}`, `Content-Type: multipart/alternative; boundary="${alt}"`, '', ...altPart];
  for (const a of attachments) {
    const n = String(a.name).replace(/[^\w.-]/g, '_').slice(0, 80);
    parts.push(`--${mix}`, `Content-Type: image/jpeg; name="${n}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${n}"`, '', wrap(String(a.content).replace(/\s/g, '')));
  }
  parts.push(`--${mix}--`, '');
  return [...out, `Content-Type: multipart/mixed; boundary="${mix}"`, '', ...parts].join('\r\n');
}

// to: an address; replyTo: { email, name } or nothing.
export async function sendMail({ to, fromName, replyTo, subject, text, html, attachments, tag }) {
  const fromEmail = env('MAIL_FROM');
  const raw = mime({ from: addr(fromEmail, fromName), to, replyTo: replyTo ? addr(replyTo.email, replyTo.name) : '', subject, text, html, attachments });
  const payload = {
    FromEmailAddress: fromEmail,
    Destination: { ToAddresses: [to] },
    Content: { Raw: { Data: Buffer.from(raw).toString('base64') } },
  };
  if (tag) payload.EmailTags = [{ Name: 'kind', Value: tag }];
  return ses('POST', '/v2/email/outbound-emails', payload);
}

// For the setup check: whether SES is out of the sandbox and the sender's domain is verified. No secrets shown.
export async function mailCheck() {
  const a = await ses('GET', '/v2/email/account');
  const from = env('MAIL_FROM', false);
  const out = { sending: !!a.SendingEnabled, sandbox: !a.ProductionAccessEnabled, perDay: a.SendQuota ? a.SendQuota.Max24HourSend : null };
  for (const id of from ? [from, from.split('@')[1]] : []) {
    try {
      const i = await ses('GET', `/v2/email/identities/${encodeURIComponent(id)}`);
      if (i.VerifiedForSendingStatus) { out.sender = 'verified'; break; }
      out.sender = 'not verified';
    } catch { out.sender = out.sender || 'not found'; }
  }
  return out;
}
