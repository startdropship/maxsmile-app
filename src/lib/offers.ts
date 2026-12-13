/**
 * The store's real offers, as shown on maxsmile.in (checked 13 Dec 2026).
 * The live app reads these from the App Manager metaobject `app_offers`, so the team can
 * change them without an app update. Abandoned-checkout codes are never shown in the app.
 */
export const FREE_SHIPPING_FROM = 300;
export const SHIPPING_FEE = 50;
export const FIRST_APP_ORDER_OFF = 50; // app only, first order

export const AUTOMATIC = [
  { minItems: 2, percent: 15, label: 'Buy 2, get 15% off' },
  { minItems: 4, percent: 25, label: 'Buy 3, get 1 free' },
];

export const PAYMENT_OFFERS = [
  { id: 'upi', name: 'UPI', off: 75 },
  { id: 'card', name: 'Credit card', off: 50 },
  { id: 'cred', name: 'CRED', off: 60 },
  { id: 'netbanking', name: 'Net banking', off: 55 },
  { id: 'cod', name: 'Cash on delivery', off: 0 },
] as const;

export const COUPONS = [{ code: 'FIRSTORDER', label: 'Extra ₹20 off your first order', off: 20 }];

export const automaticFor = (items: number) =>
  [...AUTOMATIC].reverse().find((o) => items >= o.minItems) ?? null;
