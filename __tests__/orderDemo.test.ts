import { demoOrders } from '../src/lib/orderDemo';
import { invoiceHtml } from '../src/components/OrderDetail';

test('order details are shaped for the screen', () => {
  const d = demoOrders()!;
  const [a, b] = d.orders;
  expect(a.detail.payment).toBe('Paid online (PayU)');
  expect(a.detail.discount).toBe('₹150');
  expect(a.detail.shipping).toBe('Free');
  expect(a.detail.address).toEqual(['Akshay Singh', '14 Park Street, Flat 3B', 'Kolkata, West Bengal, 700016']);
  expect(a.detail.steps.map((s) => s.done)).toEqual([true, true, true, true]);
  expect(a.items[0]).toMatchObject({ unit: '₹899', total: '₹899', handle: 'teeth-denture-teeth' });
  expect(b.detail.cancelled).toBe(true);
  expect(b.detail.steps.map((s) => s.label)).toEqual(['Order placed', 'Cancelled']);
  expect(b.detail.payment).toMatch(/Cash on delivery/);
  const h = invoiceHtml(a);
  expect(h).toContain('#MS160214');
  expect(h).not.toMatch(/<script/i);
});
