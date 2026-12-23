import { appLink } from '../src/lib/checkout';

test('UPI intent links become plain upi links', () => {
  expect(appLink('intent://pay?pa=x@ybl&am=10#Intent;scheme=upi;package=com.phonepe.app;end')).toBe('upi://pay?pa=x@ybl&am=10');
  expect(appLink('upi://pay?pa=x@ybl')).toBe('upi://pay?pa=x@ybl');
  expect(appLink('intent://evil.com#Intent;scheme=https;end')).toBe('');
  expect(appLink('intent://x#Intent;package=a.b;end')).toBe('');
});
