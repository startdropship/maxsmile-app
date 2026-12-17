// Sends the sign-in code as an approved WhatsApp "authentication" template, through
// Meta's WhatsApp Cloud API (WA_TOKEN, WA_PHONE_ID, WA_TEMPLATE, WA_LANG in the settings).
// Meta charges a small fee per authentication message; there is no monthly fee.
import { env } from './util.js';

export async function sendCode(phone, code) {
  const to = phone.replace(/^\+/, '');
  const r = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(env('WA_PHONE_ID'))}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env('WA_TOKEN')}` },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: env('WA_TEMPLATE'),
        language: { code: env('WA_LANG', false) || 'en' },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: code }] },
          // authentication templates carry a "copy code" button that takes the same code
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
        ],
      },
    }),
  });
  if (!r.ok) throw new Error(`whatsapp ${r.status} ${(await r.text()).slice(0, 200)}`);
}
