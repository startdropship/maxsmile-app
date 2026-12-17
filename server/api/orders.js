// GET with "Authorization: Bearer <session>" -> the shopper's own orders, newest first,
// in the same shape the app already reads (Shopify's customer account format).
import { json, sessionOf, tooMany } from '../lib/util.js';
import { admin } from '../lib/shopify.js';

const M = '{presentmentMoney{amount currencyCode}}';
// The delivery address needs Shopify's protected customer data permission for addresses. If the
// store has not granted it, the orders are read without the address instead of failing.
const ADDR = 'shippingAddress{name address1 address2 city province provinceCode zip} billingAddress{name address1 address2 city province provinceCode zip}';
const query = (withAddr, withProd = true) => `query($id:ID!){customer(id:$id){displayName defaultEmailAddress{emailAddress} defaultPhoneNumber{phoneNumber}
 orders(first:30,sortKey:PROCESSED_AT,reverse:true){nodes{id name processedAt cancelledAt cancelReason displayFinancialStatus displayFulfillmentStatus paymentGatewayNames
  totalPriceSet${M} subtotalPriceSet${M} totalDiscountsSet${M} totalShippingPriceSet${M} totalTaxSet${M} taxesIncluded taxLines{title rate priceSet${M}}
  ${withAddr ? ADDR : ''}
  fulfillments(first:5){createdAt inTransitAt deliveredAt displayStatus estimatedDeliveryAt trackingInfo(first:3){company number url}}
  lineItems(first:20){nodes{name quantity variantTitle image{url} originalUnitPriceSet${M} discountedTotalSet${M} taxLines{title rate priceSet${M}} discountAllocations{allocatedAmountSet${M}} ${withProd ? 'product{handle}' : ''}}}}}}}`;
export const ORDERS_QUERY = query;

let good = { a: true, p: true, until: 0 };
const money = (x) => (x && x.presentmentMoney) || null;
const taxes = (l) => (Array.isArray(l) ? l : []).slice(0, 6).map((t) => ({ title: t.title, rate: t.rate, amount: money(t.priceSet) }));

export async function GET(req) {
  const s = sessionOf(req);
  if (!s) return json({ error: 'signedOut' }, 401);
  if (tooMany('ord:' + s.c, 60, 36e5)) return json({ error: 'wait' }, 429);
  try {
    const id = `gid://shopify/Customer/${s.c}`;
    // Try with the address and product links first; drop what the store has not allowed yet.
    // The first set that works is remembered for 10 minutes.
    let d;
    const sets = [[true, true], [false, true], [true, false], [false, false]];
    const start = Math.max(0, sets.findIndex(([a, p]) => a === good.a && p === good.p && good.until > Date.now()));
    for (let i = start; i < sets.length; i++) {
      try {
        d = await admin(query(sets[i][0], sets[i][1]), { id });
        good = { a: sets[i][0], p: sets[i][1], until: Date.now() + 600e3 };
        break;
      } catch (e) {
        if (i === sets.length - 1) throw e;
        console.error(`orders ${sets[i]}: ` + String(e).slice(0, 200));
      }
    }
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
      cancelReason: o.cancelReason,
      subtotal: money(o.subtotalPriceSet),
      discounts: money(o.totalDiscountsSet),
      shipping: money(o.totalShippingPriceSet),
      tax: money(o.totalTaxSet),
      payment: o.paymentGatewayNames || [],
      address: o.shippingAddress || null,
      billing: o.billingAddress || null,
      taxesIncluded: !!o.taxesIncluded,
      taxLines: taxes(o.taxLines),
      fulfillments: { nodes: (o.fulfillments || []).map((f) => ({ latestShipmentStatus: f.displayStatus, estimatedDeliveryAt: f.estimatedDeliveryAt, createdAt: f.createdAt, inTransitAt: f.inTransitAt, deliveredAt: f.deliveredAt, trackingInformation: f.trackingInfo || [] })) },
      lineItems: { nodes: ((o.lineItems && o.lineItems.nodes) || []).map((li) => ({ name: li.name, quantity: li.quantity, variantTitle: li.variantTitle, image: li.image, unitPrice: money(li.originalUnitPriceSet), lineTotal: money(li.discountedTotalSet), taxLines: taxes(li.taxLines), discount: (li.discountAllocations || []).reduce((n, x) => n + (Number(x.allocatedAmountSet && x.allocatedAmountSet.presentmentMoney && x.allocatedAmountSet.presentmentMoney.amount) || 0), 0), handle: li.product && li.product.handle })) },
    }));
    return json({ data: { customer: { displayName: c.displayName || '', emailAddress: { emailAddress: (c.defaultEmailAddress && c.defaultEmailAddress.emailAddress) || '' }, phone: (c.defaultPhoneNumber && c.defaultPhoneNumber.phoneNumber) || '', orders: { nodes: orders } } } });
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: 'store' }, 502);
  }
}
