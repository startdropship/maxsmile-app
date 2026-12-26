// Loyalty points worked out from the shopper's own Shopify orders, the same rules as the app
// (src/lib/points.ts). Nothing is stored: the balance is read again each time.
// Only prepaid orders earn points (owner's rule, 26 Dec): an order paid with cash on delivery earns
// none, even if part of it was paid online or it was later marked paid. Points are the reason to pay online.
export const RULES = { rupeesPerPoint: 4, pointValue: 0.2, unlockDays: 7, expiryMonths: 12, pendingDays: 60 };

const DAY = 864e5;
export const isCod = (o) => (o && Array.isArray(o.paymentGatewayNames) ? o.paymentGatewayNames : []).some((g) => /cash on delivery|\bcod\b/i.test(String(g)));

/** orders: [{name, processedAt, cancelledAt, paymentGatewayNames, displayFinancialStatus, displayFulfillmentStatus, currentTotalPriceSet, fulfillments:[{deliveredAt}]}] */
export function pointsFrom(orders, now = Date.now()) {
  const history = [];
  let balance = 0;
  let pending = 0;
  for (const o of orders || []) {
    if (!o || o.cancelledAt || isCod(o)) continue;
    const fin = String(o.displayFinancialStatus || '');
    if (/REFUNDED$|VOIDED|EXPIRED/.test(fin) && fin !== 'PARTIALLY_REFUNDED') continue;
    const amount = Number(o.currentTotalPriceSet && o.currentTotalPriceSet.shopMoney && o.currentTotalPriceSet.shopMoney.amount) || 0;
    const pts = Math.floor(amount / RULES.rupeesPerPoint);
    if (pts <= 0) continue;
    const placed = Date.parse(o.processedAt || '') || 0;
    const delivered = (o.fulfillments || []).map((f) => Date.parse(f && f.deliveredAt) || 0).filter(Boolean).sort()[0] || 0;
    const paid = /^(PAID|PARTIALLY_REFUNDED)$/.test(fin);
    const shipped = /FULFILLED/.test(String(o.displayFulfillmentStatus || '')) && !/UNFULFILLED|PARTIALLY/.test(String(o.displayFulfillmentStatus || ''));
    // Unlocks a week after delivery. A paid, shipped order with no delivery scan counts from 30 days after it was placed.
    const unlock = delivered ? delivered + RULES.unlockDays * DAY : paid && shipped ? placed + 30 * DAY : 0;
    let status;
    if (unlock && unlock <= now) {
      const expires = new Date(unlock);
      expires.setMonth(expires.getMonth() + RULES.expiryMonths);
      if (expires.getTime() <= now) status = 'expired';
      else {
        status = 'ok';
        balance += pts;
      }
    } else if (unlock > now || now - placed < RULES.pendingDays * DAY) {
      // delivered or shipped, waiting for its week: on the way however old the order is
      status = 'wait';
      pending += pts;
    } else continue;
    history.push({ title: `Order ${o.name}`, at: o.processedAt, points: pts, status });
  }
  return { balance, pending, value: Math.floor(balance * RULES.pointValue), history: history.slice(0, 30), rules: RULES };
}
