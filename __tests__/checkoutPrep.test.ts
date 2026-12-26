import { checkoutScript } from '../src/lib/checkout';

const lines = [{ id: 111, quantity: 2, h: 'juicer' }];

describe('checkout made ready while the shopper looks at the cart', () => {
  test('prep only fills the store cart and never opens the checkout', () => {
    const js = checkoutScript(lines, 0, 'APP50-ABCD', 'prep');
    expect(js).toContain("post('prepped'");
    expect(js).toContain('window.__msPrepP=full()');
    expect(js).not.toContain('(window.__msPrepP||Promise.resolve()).then(go,go)');
    expect(js).not.toMatch(/\.then\(function\(c\)\{if\(!c\|\|!c\.item_count\)throw new Error\('The items did not reach the cart'\);post\('cart',String\(c\.item_count\)\);\s*\/\*[^*]*\*\/\s*open\(\)/);
  });
  test('the tap waits for a prep still running, and opens at once when the cart matches', () => {
    const js = checkoutScript(lines, 3, 'APP50-ABCD');
    expect(js).toContain('(window.__msPrepP||Promise.resolve()).then(go,go)');
    expect(js).toContain("if(window.__msPrep===SIG){post('cart','prepped');open();return}full()");
  });
  test('a changed cart or code is a different cart', () => {
    const sig = (s: string) => /var SIG=("(?:[^"\\]|\\.)*")/.exec(s)![1];
    const a = sig(checkoutScript(lines, 1, 'APP50-ABCD'));
    expect(sig(checkoutScript(lines, 1, ''))).not.toBe(a);
    expect(sig(checkoutScript([{ id: 111, quantity: 3, h: 'juicer' }], 1, 'APP50-ABCD'))).not.toBe(a);
    expect(sig(checkoutScript(lines, 9, 'APP50-ABCD', 'prep'))).toBe(a);
  });
});
