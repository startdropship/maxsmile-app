// The sheets and the page view import the native WebView, which jest cannot load.
jest.mock('react-native-webview', () => ({ WebView: () => null }));

import APP_HTML from '../src/web/appHtml';
import { BRIDGE_KEY, canOpen, hostOf, readBridge } from '../src/components/AppWebView';
import { isAccountHost } from '../src/components/AccountSheet';
import { isOrderDone, isPaymentPage } from '../src/lib/checkout';

// The page's own helpers, taken from the built page so the test checks what ships.
function pageFn<T>(name: string): T {
  const m = new RegExp(`window\\.${name}=(function\\([\\s\\S]*?\\});\\n`).exec(APP_HTML);
  if (!m) throw new Error(`${name} not found in the page`);
  return new Function(`var location={hostname:'maxsmile.in'};return (${m[1]});`)() as T;
}

describe('the native bridge only listens to the app page', () => {
  test('messages need the key the page was given', () => {
    expect(readBridge(JSON.stringify({ t: 'open', url: 'https://wa.me/1', k: BRIDGE_KEY }))).toMatchObject({ t: 'open' });
    expect(readBridge(JSON.stringify({ t: 'open', url: 'https://wa.me/1' }))).toBeNull();
    expect(readBridge(JSON.stringify({ t: 'backResult', handled: false, k: 'guess' }))).toBeNull();
    expect(readBridge('not json')).toBeNull();
    expect(readBridge('null')).toBeNull();
    expect(BRIDGE_KEY.length).toBeGreaterThan(16);
  });
  test('the page sends the key with every message and never keeps it on window', () => {
    expect(APP_HTML).toContain("var bk=window.__BK;try{delete window.__BK}");
    expect(APP_HTML).toContain('window.__post=function(m){try{__bk(m);');
  });
  test('open only goes to known sites', () => {
    expect(canOpen('https://wa.me/919876543210')).toBe(true);
    expect(canOpen('https://maxsmile.in/products/juicer')).toBe(true);
    expect(canOpen('whatsapp://send?phone=91')).toBe(true);
    expect(canOpen('https://evil.example/')).toBe(false);
    expect(canOpen('https://wa.me.evil.example/')).toBe(false);
    expect(canOpen('https://evil.example@wa.me/')).toBe(false);
    expect(canOpen('http://wa.me/1')).toBe(false);
    expect(canOpen('upi://pay?pa=x@y')).toBe(false);
    expect(hostOf('https://WA.me:443/x')).toBe('wa.me');
  });
});

describe('store text is escaped before it reaches the page', () => {
  const hx = pageFn<(v: unknown) => string>('__hx');
  const okImg = pageFn<(u: unknown) => string>('__okImg');
  test('titles cannot add HTML', () => {
    expect(hx('Juicer <img src=x onerror=alert(1)>')).toBe('Juicer &#60;img src=x onerror=alert(1)&#62;');
    expect(hx(`a"b'c\`d&e`)).not.toMatch(/["'`<>]|&(?!#)/);
    expect(hx(null)).toBe('');
  });
  test('product images come only from Shopify or the store', () => {
    expect(okImg('https://cdn.shopify.com/s/files/1/a.jpg?v=1')).toBe('https://cdn.shopify.com/s/files/1/a.jpg?v=1');
    expect(okImg('//maxsmile.in/cdn/shop/files/a.jpg')).toBe('https://maxsmile.in/cdn/shop/files/a.jpg');
    expect(okImg('https://evil.example/a.jpg')).toBe('');
    expect(okImg('https://cdn.shopify.com.evil.example/a.jpg')).toBe('');
    expect(okImg('https://cdn.shopify.com/a.jpg" onerror="x')).toBe('');
    expect(okImg('javascript:alert(1)')).toBe('');
    expect(okImg('http://localhost:8124/img/a.jpg')).toBe('');
  });
  test('the product reader escapes names and checks images and handles', () => {
    expect(APP_HTML).toContain('P[k]={n:__hx(rn)');
    expect(APP_HTML).toContain('ims=p.images.slice(0,8).map(i=>__okImg(i&&i.src))');
    expect(APP_HTML).toContain('COLS[c.handle]={t:__hx(c.title)');
    expect(APP_HTML).not.toContain('P[k]={n:x.title');
  });
});

describe('shopper build', () => {
  test('has no App Manager or mock sign-in screen', () => {
    expect(APP_HTML).not.toContain('App Manager, inside your Shopify admin');
    expect(APP_HTML).not.toMatch(/function (admDash|admThemes|admLayout|admPoints|login)\(/);
    expect(APP_HTML).toContain('cart,wish,orders,track}');
  });
  test('unknown screens are ignored', () => {
    expect(APP_HTML).toContain('function go(s,push=true){ if(!Object.prototype.hasOwnProperty.call(SCR,s))return;');
  });
});

describe('checkout and account sheets', () => {
  test('the order-placed page counts only on the store checkout', () => {
    expect(isOrderDone('https://evil.example/thank_you')).toBe(false);
    expect(isOrderDone('https://evil.example/x?u=maxsmile.in/order-success')).toBe(false);
    expect(isOrderDone('https://maxsmile.in/12345/checkouts/abc/thank_you')).toBe(true);
  });
  test('payment app links open straight away only from checkout and payment pages', () => {
    expect(isPaymentPage('https://maxsmile.in/products/juicer')).toBe(true);
    expect(isPaymentPage('https://api.razorpay.com/v1/checkout/embedded')).toBe(true);
    expect(isPaymentPage('https://fastrr-boost-ui.pickrr.com/')).toBe(true);
    expect(isPaymentPage('https://evil.example/')).toBe(false);
    expect(isPaymentPage('https://somestore.myshopify.com/')).toBe(false);
    expect(isPaymentPage('https://razorpay.com.evil.example/')).toBe(false);
  });
  test('account sheet keeps Shopify sign-in pages', () => {
    expect(isAccountHost('account.maxsmile.in')).toBe(true);
    expect(isAccountHost('shopify.com')).toBe(true);
    expect(isAccountHost('evil.example')).toBe(false);
  });
});
