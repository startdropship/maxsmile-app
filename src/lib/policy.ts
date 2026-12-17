/** The store's real return policy (maxsmile.in policy page), shown on product pages and in its own screen. */
import store from '../../stores/active';
export const RETURN_POLICY = {
  short: 'Returns or replacement within 5 days of delivery, only for a damaged product, missing parts or a wrong product.',
  points: [
    'Ask within 5 days of delivery.',
    'Only for a damaged product, missing parts or a wrong product.',
    'The item must be unused, with tags and original packaging.',
    'Refunds reach UPI or your bank in 3 to 5 working days.',
  ],
};

/** Trust points shown on every product page. Each one is true of the store today. */
export const TRUST = [
  { title: 'Secure payment', sub: 'UPI, cards, net banking or cash on delivery' },
  { title: `Sold and shipped by ${store.name}`, sub: 'Genuine products from our own store' },
  { title: 'Verified buyer reviews', sub: 'Only from people who ordered' },
  { title: 'Track every order', sub: 'Live status from packing to delivery' },
];
