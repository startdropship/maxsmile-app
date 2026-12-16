// A new shopper sees no sample data, and the add= deep link is checked like ph=.
jest.mock('react-native-webview', () => ({ WebView: () => null }));

import APP_HTML from '../src/web/appHtml';
import { addHandleFrom } from '../src/components/AppWebView';

describe('add= deep link', () => {
  const H = 'electric-usb-rechargeable-citrus-juicer';
  test('takes a store handle next to start=', () => {
    expect(addHandleFrom(`exp://u.expo.dev/x/--/?start=cart&add=${H}`)).toBe(H);
    expect(addHandleFrom(`maxsmile://?add=${H}&start=cart`)).toBe(H);
    expect(addHandleFrom(`maxsmile://?start=cart&add=${H}#top`)).toBe(H);
    expect(addHandleFrom('maxsmile://?start=cart&add=a1')).toBe('a1');
    expect(addHandleFrom(`maxsmile://?start=cart&add=${'a'.repeat(120)}`)).toBe('a'.repeat(120));
  });
  test('refuses anything that is not a whole handle', () => {
    expect(addHandleFrom('maxsmile://?start=cart')).toBeNull();
    expect(addHandleFrom('maxsmile://?start=cart&add=')).toBeNull();
    expect(addHandleFrom('maxsmile://?start=cart&add=a')).toBeNull();
    expect(addHandleFrom(`maxsmile://?start=cart&add=${'a'.repeat(121)}`)).toBeNull();
    expect(addHandleFrom('maxsmile://?start=cart&add=Juicer')).toBeNull();
    expect(addHandleFrom('maxsmile://?start=cart&add=juicer%3Cscript')).toBeNull();
    expect(addHandleFrom("maxsmile://?start=cart&add=juicer');alert(1)//")).toBeNull();
    expect(addHandleFrom('maxsmile://?start=cart&add=juicer"')).toBeNull();
    expect(addHandleFrom('maxsmile://?start=cart&add=../juicer')).toBeNull();
    expect(addHandleFrom('maxsmile://?start=cart&add=juicer/x')).toBeNull();
    expect(addHandleFrom('maxsmile://?start=cart&xadd=juicer')).toBeNull();
    expect(addHandleFrom('maxsmile://add=juicer')).toBeNull();
  });
});

describe('a new shopper starts with nothing of anyone else', () => {
  test('empty cart, wishlist, recently viewed, recent searches and no PIN', () => {
    expect(APP_HTML).toContain('wish:new Set(),cart:{}');
    expect(APP_HTML).toContain('pin:"",pinOk:1');
    expect(APP_HTML).toContain('rv:[],rs:[]');
    expect(APP_HTML).not.toContain('cart:{ship:1,juicer:1,hairoil:1}');
    expect(APP_HTML).not.toContain('"tyre inflator","night lamp","juicer","rain poncho"');
  });
  test('no sample order, address or points on any screen', () => {
    expect(APP_HTML).not.toContain('Hauz Khas');
    expect(APP_HTML).not.toContain("t:'Order '+o.id");
    expect(APP_HTML).not.toContain("t:'Points added'");
    expect(APP_HTML).toContain('function ret(){return retpol()}');
    expect(APP_HTML).toMatch(/function track\(\)\{return status\(\)\+`[^]*?data-acct="\/orders"/);
  });
  test('the shopper data is saved as store handles under one versioned key', () => {
    expect(APP_HTML).toContain("var KEY='ms.shopper.v1'");
    expect(APP_HTML).toContain("fetch('/products/'+h+'.json',{credentials:'omit'})");
    expect(APP_HTML).toContain('window.__addH=function(h,n){if(typeof h!==\'string\'||!HR.test(h))return;');
  });
});
