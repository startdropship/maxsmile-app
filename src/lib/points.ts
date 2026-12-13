/**
 * Loyalty rules. Figures marked "owner to confirm" in App Manager; the live app reads them
 * from the `loyalty_rules` metaobject. Balances live on the Shopify customer
 * (metafield loyalty.balance) and are only ever changed by the server.
 */
export const POINTS = {
  rupeesPerPoint: 4, // 1 point for every ₹4 paid
  pointValue: 0.2, // 1 point = ₹0.20, so 1,000 points = ₹200
  signupBonus: 1000,
  firstAppOrderBonus: 500,
  maxRedeemPercent: 20,
  minOrderToRedeem: 499,
  unlockDaysAfterDelivery: 7,
  expiryMonths: 12,
};

export const pointsEarned = (amountPaid: number) => Math.max(0, Math.floor(amountPaid / POINTS.rupeesPerPoint));
export const pointsValue = (points: number) => Math.floor(points * POINTS.pointValue);

/** Most a shopper can take off this order with points. The server re-checks this. */
export const maxRedeemable = (balance: number, orderValue: number) =>
  orderValue < POINTS.minOrderToRedeem
    ? 0
    : Math.min(pointsValue(balance), Math.floor((orderValue * POINTS.maxRedeemPercent) / 100));
