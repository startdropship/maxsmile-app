import { checkoutScript, isOrderDone } from '../src/lib/checkout';

describe('checkout hand-off', () => {
  it('only passes clean numeric lines', () => {
    const js = checkoutScript([
      { id: 50480771105085, quantity: 2 },
      { id: -1, quantity: 1 },
      { id: 5, quantity: 99 },
      // @ts-expect-error bad input
      { id: '1;alert(1)', quantity: 1 },
    ]);
    expect(js).toContain('{"id":50480771105085,"quantity":2}');
    expect(js).toContain('{"id":5,"quantity":10}');
    expect(js).not.toContain('alert');
    expect(js).not.toContain('"id":-1');
    expect(js).toContain(`location.hostname!=="maxsmile.in"`);
  });
  it('spots the order confirmation page', () => {
    expect(isOrderDone('https://maxsmile.in/12345/checkouts/abc/thank_you')).toBe(true);
    expect(isOrderDone('https://fastrr-boost-ui.pickrr.com/order-success?x=1')).toBe(true);
    expect(isOrderDone('https://maxsmile.in/products/juicer')).toBe(false);
    expect(isOrderDone('https://api.razorpay.com/v1/checkout/embedded')).toBe(false);
  });
});
