// Sends the sign-in code by email through Amazon SES (see lib/ses.js for its settings).
import { env } from './util.js';
import { sendMail } from './ses.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function codeMail(code, name = 'MaxSmile') {
  const n = esc(name);
  const subject = `${code} is your ${name} sign-in code`;
  const text = `Your ${name} sign-in code is ${code}\n\nIt works for 5 minutes. If you didn't ask for it, you can ignore this email.`;
  const html = `<!doctype html><html><body style="margin:0;background:#f6f1ec;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1f1a17">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:16px;border:1px solid #e6e0db">
<tr><td style="padding:28px 28px 8px;font-size:18px;font-weight:700">${n}</td></tr>
<tr><td style="padding:4px 28px 0;font-size:15px;line-height:22px;color:#4a423d">Your sign-in code is</td></tr>
<tr><td style="padding:12px 28px 6px;font-size:34px;line-height:40px;font-weight:700;letter-spacing:8px">${esc(code)}</td></tr>
<tr><td style="padding:8px 28px 28px;font-size:13px;line-height:20px;color:#7a716b">It works for 5 minutes. If you didn't ask for it, you can ignore this email.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

export async function sendEmailCode(email, code) {
  const name = env('MAIL_NAME', false) || 'MaxSmile';
  const m = codeMail(code, name);
  await sendMail({ to: email, fromName: name, subject: m.subject, text: m.text, html: m.html, tag: 'sign-in' });
}
