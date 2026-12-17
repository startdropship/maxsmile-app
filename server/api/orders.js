// GET with "Authorization: Bearer <session>" -> the shopper's own orders, newest first,
// in the same shape the app already reads (Shopify's customer account format).
import { json, sessionOf, tooMany } from '../lib/util.js';
import { admin } from '../lib/shopify.js';

const Q = `query($id:ID!){customer(id:$id){displayName defaultEmailAddress{emailAddress} defaultPhoneNumber{phoneNumber}
 orders(first:30,sortKey:PROCESSED_AT,reverse:true){nodes{id name processedAt cancelledAt displayFinancialStatus displayFulfillmentStatus
  totalPriceSet{presentmentMoney{amount currencyCode}}
  fulfillments(first:5){displayStatus estimatedDeliveryAt trackingInfo(first:3){company number url}}
  lineItems(first:6){nodes{name quantity variantTitle image{url}}}}}}}`;

export async function GET(req) {
  const s = sessionOf(req);
  if (!s) return json({ error: 'signedOut' }, 401);
  if (tooMany('ord:' + s.c, 60, 36e5)) return json({ error: 'wait' }, 429);
  try {
    const d = await admin(Q, { id: `gid://shopify/Customer/${s.c}` });
    const c = d.customer;
    if (!c) return json({ error: 'signedOut' }, 401);
    const orders = c.orders.nodes.map((o) => ({
      id: o.id,
      name: o.name,
      processedAt: o.processedAt,
      cancelledAt: o.cancelledAt,
      financialStatus: o.displayFinancialStatus,
      fulfillmentStatus: o.displayFulfillmentStatus,
      totalPrice: o.totalPriceSet && o.totalPriceSet.presentmentMoney,
      fulfillments: { nodes: (o.fulfillments || []).map((f) => ({ latestShipmentStatus: f.displayStatus, estimatedDeliveryAt: f.estimatedDeliveryAt, trackingInformation: f.trackingInfo || [] })) },
      lineItems: o.lineItems,
    }));
    return json({ data: { customer: { displayName: c.displayName || '', emailAddress: { emailAddress: (c.defaultEmailAddress && c.defaultEmailAddress.emailAddress) || '' }, phone: (c.defaultPhoneNumber && c.defaultPhoneNumber.phoneNumber) || '', orders: { nodes: orders } } } });
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: 'store' }, 502);
  }
}
