import { parseOrders, type OrdersData } from './customerOrders';

/** Set only by the phone check's sample orders, so the orders sheet shows them too. */
export const demoState: { data: OrdersData | null } = { data: null };

/** Two sample orders for the phone check only (Expo Go preview, never the store build). */
export function demoOrders() {
  const inr = (n: number) => ({ amount: String(n), currencyCode: 'INR' });
  return parseOrders({
    data: {
      customer: {
        displayName: 'Akshay Singh',
        emailAddress: { emailAddress: '' },
        orders: {
          nodes: [
            {
              id: 'gid://shopify/Order/900001',
              name: '#MS160214',
              processedAt: '2026-12-12T10:35:00Z',
              cancelledAt: null,
              financialStatus: 'PAID',
              fulfillmentStatus: 'FULFILLED',
              totalPrice: inr(1648),
              subtotal: inr(1798),
              discounts: inr(150),
              shipping: inr(0),
              tax: inr(251.39),
              taxesIncluded: true,
              taxLines: [{ title: 'IGST', rate: 0.18, amount: inr(251.39) }],
              payment: ['PayU'],
              address: { name: 'Akshay Singh', address1: '14 Park Street', address2: 'Flat 3B', city: 'Kolkata', province: 'West Bengal', zip: '700016' },
              fulfillments: {
                nodes: [
                  {
                    latestShipmentStatus: 'DELIVERED',
                    createdAt: '2026-12-12T15:10:00Z',
                    inTransitAt: '2026-12-13T04:20:00Z',
                    deliveredAt: '2026-12-15T09:05:00Z',
                    trackingInformation: [{ company: 'Delhivery', number: '1490811234567', url: 'https://www.delhivery.com/track/package/1490811234567' }],
                  },
                ],
              },
              lineItems: {
                nodes: [
                  { name: 'Fit Flex Cosmetic Teeth Denture', quantity: 1, variantTitle: 'Default Title', handle: 'teeth-denture-teeth', unitPrice: inr(899), discount: 75, taxLines: [{ title: 'IGST', rate: 0.18 }], image: { url: 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/fit-flex-cosmetic-teeth-denture-604.webp?v=1770398463' } },
                  { name: 'Electronic LED Mosquito Killer Lamp', quantity: 1, variantTitle: 'Default Title', handle: 'electronic-led-mosquito-killer-lamp', unitPrice: inr(899), discount: 75, taxLines: [{ title: 'IGST', rate: 0.18 }], image: { url: 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/electronic-led-mosquito-killer-lamp-364.jpg?v=1755789366' } },
                ],
              },
            },
            {
              id: 'gid://shopify/Order/900002',
              name: '#MS157602',
              processedAt: '2026-10-08T07:50:00Z',
              cancelledAt: '2026-10-09T06:00:00Z',
              financialStatus: 'REFUNDED',
              fulfillmentStatus: 'UNFULFILLED',
              totalPrice: inr(999),
              subtotal: inr(999),
              discounts: inr(0),
              shipping: inr(0),
              tax: inr(152.39),
              taxesIncluded: true,
              taxLines: [{ title: 'IGST', rate: 0.18, amount: inr(152.39) }],
              payment: ['Cash on Delivery (COD)'],
              address: { name: 'Akshay Singh', address1: '14 Park Street', address2: '', city: 'Kolkata', province: 'West Bengal', zip: '700016' },
              fulfillments: { nodes: [] },
              lineItems: {
                nodes: [
                  { name: 'Electronic LED Mosquito Killer Lamp', quantity: 1, variantTitle: 'Default Title', handle: 'mosquito-killer-machine-trap-lamp-with-usb', unitPrice: inr(999), image: { url: 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/12331424795835827178.webp?v=1770400207' } },
                ],
              },
            },
          ],
        },
      },
    },
  });
}
