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

import { gstInfo } from '../src/lib/customerOrders';
import { rupeesInWords } from '../src/components/OrderDetail';

test('GST tax invoice for an order outside Delhi uses IGST and matches what was paid', () => {
  const a = demoOrders()!.orders[0];
  const g = a.detail.gst!;
  expect(g.kind).toBe('inter');
  expect(g.total).toBe(1648);
  expect(g.tax).toBeCloseTo(251.39, 1);
  expect(g.buyerState).toBe('West Bengal');
  const h = invoiceHtml(a, 'Akshay Singh');
  expect(h).toContain('TAX INVOICE');
  expect(h).toContain('07GPXPS1269M1ZP');
  expect(h).toContain('Prop. Jitendra Singh');
  expect(h).toContain('West Bengal (19)');
  expect(h).toContain('IGST');
  expect(h).not.toContain('CGST');
  expect(h).toContain('Rupees One Thousand Six Hundred Forty Eight Only');
});

test('GST for a Delhi order splits CGST and SGST and taxes delivery', () => {
  const g = gstInfo({
    taxesIncluded: true,
    taxLines: [{ title: 'CGST', rate: 0.09 }, { title: 'SGST', rate: 0.09 }],
    shipping: { amount: '75', currencyCode: 'INR' },
    lineItems: { nodes: [{ name: 'Socks', quantity: 1, unitPrice: { amount: '799', currencyCode: 'INR' }, discount: 75, taxLines: [{ title: 'SGST', rate: 0.09 }, { title: 'CGST', rate: 0.09 }] }] },
  })!;
  expect(g.kind).toBe('intra');
  expect(g.lines.map((l) => l.total)).toEqual([724, 75]);
  expect(g.lines[0].taxable).toBe(613.56);
  expect(g.total).toBe(799);
});

test('amount in words uses lakh and paise', () => {
  expect(rupeesInWords(125000.5)).toBe('Rupees One Lakh Twenty Five Thousand and Fifty Paise Only');
  expect(rupeesInWords(774)).toBe('Rupees Seven Hundred Seventy Four Only');
});

import { sameState } from '../src/components/OrderDetail';

test('place of supply: a Delhi buyer gets CGST and SGST even if Shopify titled the tax IGST', () => {
  expect(sameState('Delhi', 'Delhi')).toBe(true);
  expect(sameState('New Delhi', 'Delhi')).toBe(true);
  expect(sameState('NCT of Delhi', 'Delhi')).toBe(true);
  expect(sameState('Karnataka', 'Delhi')).toBe(false);
  expect(sameState('', 'Delhi')).toBeNull();
  const a = demoOrders()!.orders[0];
  const delhi = { ...a, detail: { ...a.detail, gst: { ...a.detail.gst!, buyerState: 'Delhi', kind: 'inter' as const } } };
  const h = invoiceHtml(delhi);
  expect(h).toContain('CGST');
  expect(h).toContain('Delhi (07)');
});

test('an order with no tax in Shopify still gets the seller GST invoice, with no made-up tax', () => {
  const a = demoOrders()!.orders[0];
  const g = gstInfo({
    taxesIncluded: true,
    taxLines: [],
    shipping: { amount: '0', currencyCode: 'INR' },
    address: { province: 'Bihar' },
    lineItems: { nodes: [{ name: 'Lamp', quantity: 1, unitPrice: { amount: '699', currencyCode: 'INR' }, taxLines: [] }] },
  })!;
  expect(g.kind).toBe('');
  const h = invoiceHtml({ ...a, detail: { ...a.detail, gst: g } });
  expect(h).toContain('07GPXPS1269M1ZP');
  expect(h).toContain('>INVOICE<');
  expect(h).not.toContain('TAX INVOICE');
  expect(h).toContain('Not recorded');
  expect(h).not.toMatch(/IGST|CGST/);
  expect(h).toContain('Rupees Six Hundred Ninety Nine Only');
});
