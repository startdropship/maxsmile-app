// POST {orderId?, issue, details, photos?: [base64 JPEG], test?} with "Authorization: Bearer <session>"
// -> emails a support ticket to the store's support inbox (SUPPORT_EMAIL, else support@maxsmile.in)
// through Brevo's free plan, the same sender as the sign-in codes. The order and the customer's
// details are read again from Shopify here, so a ticket can only be about the shopper's own order.
import crypto from 'node:crypto';
import { bodyOf, env, json, sessionOf, tooMany } from '../lib/util.js';
import { admin } from '../lib/shopify.js';

export const ISSUES = {
  late: 'Not delivered yet',
  damaged: 'Item arrived damaged',
  wrong: 'Wrong item received',
  missing: 'Item missing from the parcel',
  return: 'Return or replace',
  refund: 'Refund not received',
  payment: 'Payment problem',
  cancel: 'Cancel the order',
  address: 'Change address or phone',
  other: 'Something else',
};

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clean = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
const M = '{shopMoney{amount currencyCode}}';
const ADDR = 'shippingAddress{name phone address1 address2 city province zip}';
const orderQ = (withAddr) => `query($id:ID!){order(id:$id){id name processedAt cancelledAt displayFinancialStatus displayFulfillmentStatus paymentGatewayNames
 totalPriceSet${M} totalDiscountsSet${M} totalShippingPriceSet${M} ${withAddr ? ADDR : ''}
 customer{id displayName defaultEmailAddress{emailAddress} defaultPhoneNumber{phoneNumber}}
 fulfillments(first:5){displayStatus deliveredAt trackingInfo(first:3){company number url}}
 lineItems(first:20){nodes{name quantity sku variantTitle}}}}`;
const custQ = `query($id:ID!){customer(id:$id){id displayName defaultEmailAddress{emailAddress} defaultPhoneNumber{phoneNumber}}}`;

const rupees = (m) => {
  const n = Number(m && m.shopMoney && m.shopMoney.amount);
  return isFinite(n) ? `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '';
};
const ist = (iso) => {
  const t = Date.parse(iso || '');
  return isFinite(t) ? new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '';
};

/** The ticket email: every fact the team needs to help without asking the customer again. */
export function ticketMail({ id, issue, details, customer, order, photos, test }) {
  const rows = [];
  const row = (k, v) => v && rows.push([k, v]);
  row('Ticket', id);
  row('Issue', issue);
  row('Customer', customer.name);
  row('Email', customer.email);
  row('Phone', customer.phone);
  if (order) {
    row('Order', order.name);
    row('Placed', order.placed);
    row('Amount', order.total);
    row('Discount', order.discount);
    row('Delivery charge', order.shipping);
    row('Payment', order.payment);
    row('Order status', order.status);
    row('Delivered on', order.delivered);
    row('Tracking', order.tracking);
    row('Ship to', order.address);
    row('Admin link', order.admin);
  }
  row('Photos', photos ? `${photos} attached` : '');
  const items = order && order.items.length ? order.items : [];
  const subject = `${test ? '[TEST] ' : ''}Support: ${order ? order.name + ' · ' : ''}${issue} · ${customer.name || customer.email || 'Customer'} · ${id}`;
  const text = [
    test ? 'TEST TICKET, sent while setting up the app. No action needed.\n' : '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    items.length ? `\nItems:\n${items.map((i) => `- ${i}`).join('\n')}` : '',
    `\nWhat the customer wrote:\n${details}`,
    '\nReply to this email to answer the customer directly.',
  ].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f6f1ec;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1f1a17">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:12px;border:1px solid #e6e0db">
${test ? '<tr><td style="padding:14px 24px;background:#fff1c9;color:#7a4b00;font-weight:700;border-radius:12px 12px 0 0">TEST TICKET, sent while setting up the app. No action needed.</td></tr>' : ''}
<tr><td style="padding:22px 24px 6px;font-size:18px;font-weight:700">${esc(issue)}${order ? ` · ${esc(order.name)}` : ''}</td></tr>
<tr><td style="padding:0 24px 14px;color:#6b6470;font-size:13px">From the MaxSmile app · ${esc(id)}</td></tr>
<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:20px">
${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#6b6470;width:130px;vertical-align:top;border-top:1px solid #f0ebe7">${esc(k)}</td><td style="padding:6px 0;border-top:1px solid #f0ebe7">${/^https:\/\//.test(v) ? `<a href="${esc(v)}">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}
</table></td></tr>
${items.length ? `<tr><td style="padding:14px 24px 0;font-size:13px;color:#6b6470;text-transform:uppercase;letter-spacing:.4px">Items</td></tr><tr><td style="padding:4px 24px 0;font-size:14px;line-height:21px">${items.map((i) => `<div>${esc(i)}</div>`).join('')}</td></tr>` : ''}
<tr><td style="padding:16px 24px 0;font-size:13px;color:#6b6470;text-transform:uppercase;letter-spacing:.4px">What the customer wrote</td></tr>
<tr><td style="padding:6px 24px 0"><div style="background:#faf7f5;border-radius:8px;padding:12px 14px;font-size:15px;line-height:22px;white-space:pre-wrap">${esc(details)}</div></td></tr>
<tr><td style="padding:16px 24px 22px;font-size:13px;color:#6b6470">Reply to this email to answer the customer directly.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

export async function POST(req) {
  const s = sessionOf(req);
  if (!s) return json({ error: 'signedOut' }, 401);
  if (tooMany('sup:' + s.c, 5, 36e5) || tooMany('sup1:' + s.c, 1, 20e3)) return json({ error: 'wait' }, 429);
  const b = await bodyOf(req, 3_600_000);
  if (!b) return json({ error: 'bad' }, 400);
  const issue = ISSUES[b.issue];
  const details = clean(b.details, 2000);
  if (!issue || details.length < 5) return json({ error: 'bad' }, 400);
  const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 3).filter((p) => typeof p === 'string' && /^\/9j\//.test(p) && p.length <= 1_100_000);
  const orderId = typeof b.orderId === 'string' && /^gid:\/\/shopify\/Order\/\d{1,20}$/.test(b.orderId) ? b.orderId : '';
  try {
    let order = null;
    let c;
    if (orderId) {
      let d;
      try {
        d = await admin(orderQ(true), { id: orderId });
      } catch (e) {
        console.error('support addr: ' + String(e).slice(0, 160));
        d = await admin(orderQ(false), { id: orderId });
      }
      const o = d.order;
      if (!o || !o.customer || String(o.customer.id).split('/').pop() !== String(s.c)) return json({ error: 'order' }, 404);
      c = o.customer;
      const a = o.shippingAddress;
      const f = o.fulfillments || [];
      const tr = f.flatMap((x) => x.trackingInfo || []).map((t) => [t.company, t.number].filter(Boolean).join(' ') + (t.url ? ` (${t.url})` : '')).filter(Boolean);
      const delivered = f.map((x) => x.deliveredAt).filter(Boolean).sort()[0];
      order = {
        name: o.name,
        placed: ist(o.processedAt),
        total: rupees(o.totalPriceSet),
        discount: Number(o.totalDiscountsSet && o.totalDiscountsSet.shopMoney.amount) > 0 ? rupees(o.totalDiscountsSet) : '',
        shipping: Number(o.totalShippingPriceSet && o.totalShippingPriceSet.shopMoney.amount) > 0 ? rupees(o.totalShippingPriceSet) : '',
        payment: [(o.paymentGatewayNames || []).join(', '), o.displayFinancialStatus].filter(Boolean).join(' · '),
        status: o.cancelledAt ? `Cancelled ${ist(o.cancelledAt)}` : [o.displayFulfillmentStatus, f.map((x) => x.displayStatus).filter(Boolean).join(', ')].filter(Boolean).join(' · '),
        delivered: delivered ? ist(delivered) : '',
        tracking: tr.join('; '),
        address: a ? [a.name, a.phone, a.address1, a.address2, a.city, a.province, a.zip].filter(Boolean).join(', ') : '',
        admin: `https://admin.shopify.com/store/${env('SHOPIFY_SHOP').replace(/\.myshopify\.com$/, '')}/orders/${String(o.id).split('/').pop()}`,
        items: ((o.lineItems && o.lineItems.nodes) || []).map((li) => `${li.quantity} × ${li.name}${li.sku ? ` (SKU ${li.sku})` : ''}`),
      };
    } else {
      c = (await admin(custQ, { id: `gid://shopify/Customer/${s.c}` })).customer;
      if (!c) return json({ error: 'signedOut' }, 401);
    }
    const customer = {
      name: clean(c.displayName, 80),
      email: (c.defaultEmailAddress && c.defaultEmailAddress.emailAddress) || '',
      phone: (c.defaultPhoneNumber && c.defaultPhoneNumber.phoneNumber) || '',
    };
    const d = new Date(Date.now() + 330 * 60e3);
    const id = `T${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const m = ticketMail({ id, issue, details, customer, order, photos: photos.length, test: b.test === true });
    const name = env('MAIL_NAME', false) || 'MaxSmile';
    const body = {
      sender: { email: env('MAIL_FROM'), name: `${name} app support` },
      to: [{ email: env('SUPPORT_EMAIL', false) || 'support@maxsmile.in' }],
      subject: m.subject,
      textContent: m.text,
      htmlContent: m.html,
      tags: ['support'],
    };
    if (/^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/i.test(customer.email)) body.replyTo = { email: customer.email, name: customer.name || customer.email };
    if (photos.length) body.attachment = photos.map((p, i) => ({ name: `${order ? order.name.replace('#', '') + '-' : ''}photo-${i + 1}.jpg`, content: p }));
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'api-key': env('BREVO_API_KEY') },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`support mail ${r.status} ${(await r.text()).slice(0, 200)}`);
    return json({ ok: true, ticket: id });
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: /missing setting/.test(String(e)) ? 'notReady' : 'send' }, 502);
  }
}
