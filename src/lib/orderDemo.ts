import { parseOrders, type OrdersData } from './customerOrders';
import type { Me } from './msAuth';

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
            {
              // Like the store's older orders (2023 to May 2025): Shopify recorded no tax on them.
              id: 'gid://shopify/Order/900003',
              name: '#MS122184',
              processedAt: '2025-05-22T05:59:15Z',
              cancelledAt: null,
              financialStatus: 'PAID',
              fulfillmentStatus: 'FULFILLED',
              totalPrice: inr(699),
              subtotal: inr(699),
              discounts: inr(0),
              shipping: inr(0),
              tax: inr(0),
              taxesIncluded: true,
              taxLines: [],
              payment: ['Cash on Delivery (COD)'],
              address: { name: 'Akshay Singh', address1: '18 Lake View Road', address2: '', city: 'Patna', province: 'Bihar', zip: '800001' },
              fulfillments: { nodes: [{ latestShipmentStatus: 'DELIVERED', createdAt: '2025-05-23T06:00:00Z', inTransitAt: '2025-05-24T06:00:00Z', deliveredAt: '2025-05-27T09:00:00Z', trackingInformation: [] }] },
              lineItems: {
                nodes: [
                  { name: 'Electronic LED Mosquito Killer Lamp', quantity: 1, variantTitle: 'Default Title', handle: 'mosquito-killer-machine-trap-lamp-with-usb', unitPrice: inr(699), taxLines: [], image: { url: 'https://cdn.shopify.com/s/files/1/0744/9070/8285/files/12331424795835827178.webp?v=1770400207' } },
                ],
              },
            },
          ],
        },
      },
    },
  });
}

/** A sample account for the phone check only: profile, two addresses and points. */
export function demoMe(): Me {
  const a = (id: string, address1: string, city: string, province: string, provinceCode: string, zip: string, isDefault: boolean) => ({
    id, name: 'Akshay Singh', firstName: 'Akshay', lastName: 'Singh', phone: '+919876543210', address1, address2: '', city, province, provinceCode, zip, isDefault,
  });
  return {
    profile: { name: 'Akshay Singh', firstName: 'Akshay', lastName: 'Singh', email: 'sample@example.com', phone: '+919876543210', since: '2023-05-27T10:00:00Z', orders: 2 },
    addresses: {
      allowed: true,
      defaultId: 'demo-1',
      list: [a('demo-1', 'Flat 402, Green Park Apartments, Sector 21', 'Gurugram', 'Haryana', 'HR', '122016', true), a('demo-2', '18 Lake View Road', 'Patna', 'Bihar', 'BR', '800001', false)],
      fromOrders: [{ ...a('order:MS160214', '14 Park Street', 'Kolkata', 'West Bengal', 'WB', '700016', false), address2: 'Flat 3B', fromOrder: '#MS160214' }],
    },
    points: {
      balance: 312,
      pending: 249,
      value: 62,
      held: 0,
      canSpend: false,
      history: [
        { title: 'Order #MS160214', at: '2026-12-12T10:35:00Z', points: 249, status: 'wait' },
        { title: 'Order #MS158890', at: '2026-11-20T09:10:00Z', points: 312, status: 'ok' },
      ],
    },
  };
}
