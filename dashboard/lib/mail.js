// Sends the alert email through Amazon SES, signed with AWS Signature Version 4. Optional: without
// SES_ACCESS_KEY_ID, SES_SECRET_ACCESS_KEY, SES_REGION, MAIL_FROM and ALERT_EMAIL, no email is sent
// and the health screen says so.
import crypto from 'node:crypto';

const v = (n) => (process.env[n] || '').trim();
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest();

export const mailReady = () => ['SES_ACCESS_KEY_ID', 'SES_SECRET_ACCESS_KEY', 'SES_REGION', 'MAIL_FROM', 'ALERT_EMAIL'].every((n) => v(n));

export async function sendAlert(subject, text) {
  if (!mailReady()) return false;
  const region = v('SES_REGION');
  const host = `email.${region}.amazonaws.com`;
  const path = '/v2/email/outbound-emails';
  const body = JSON.stringify({
    FromEmailAddress: v('MAIL_FROM'),
    Destination: { ToAddresses: [v('ALERT_EMAIL')] },
    Content: { Simple: { Subject: { Data: subject }, Body: { Text: { Data: text } } } },
  });
  const amzDate = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const date = amzDate.slice(0, 8);
  const canon = ['POST', path, '', `content-type:application/json\nhost:${host}\nx-amz-date:${amzDate}\n`, 'content-type;host;x-amz-date', sha(body)].join('\n');
  const scope = `${date}/${region}/ses/aws4_request`;
  const key = hmac(hmac(hmac(hmac('AWS4' + v('SES_SECRET_ACCESS_KEY'), date), region), 'ses'), 'aws4_request');
  const signature = crypto.createHmac('sha256', key).update(['AWS4-HMAC-SHA256', amzDate, scope, sha(canon)].join('\n')).digest('hex');
  const r = await fetch(`https://${host}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-amz-date': amzDate, authorization: `AWS4-HMAC-SHA256 Credential=${v('SES_ACCESS_KEY_ID')}/${scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${signature}` },
    body,
  });
  return r.ok;
}
