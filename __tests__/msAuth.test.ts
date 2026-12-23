// The store's own sign-in (WhatsApp code or Google) and its saved session.
const mockMem = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  setItemAsync: jest.fn(async (k: string, v: string) => void mockMem.set(k, v)),
  getItemAsync: jest.fn(async (k: string) => mockMem.get(k) ?? null),
  deleteItemAsync: jest.fn(async (k: string) => void mockMem.delete(k)),
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-linking', () => ({ createURL: (p: string) => `maxsmile://${p}` }));
jest.mock('../stores/active', () => ({ __esModule: true, default: { authServer: 'https://auth.example.com' } }));

import { authServer, emailOf, fetchOrders, getSession, indianMobile, sendEmailCode, sendWhatsAppCode, signInWays, signOut, tokenFromReturn, verifyCode, verifyWhatsAppCode } from '../src/lib/msAuth';

const TOKEN = 'eyJrIjoic2Vzc2lvbiIsImMiOiIxMjM0NSJ9.' + 'a'.repeat(43);
const res = (status: number, body: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => body }) as unknown as Response;

beforeEach(() => mockMem.clear());

describe('msAuth', () => {
  test('server address must be https', () => {
    expect(authServer({ authServer: 'https://auth.example.com/' })).toBe('https://auth.example.com');
    expect(authServer({ authServer: 'http://auth.example.com' })).toBe('');
    expect(authServer({ authServer: 'https://a.com/x?y' })).toBe('');
    expect(authServer({})).toBe('');
  });
  test('Indian mobile numbers', () => {
    expect(indianMobile('98765 43210')).toBe('+919876543210');
    expect(indianMobile('+91-9876543210')).toBe('+919876543210');
    expect(indianMobile('09876543210')).toBe('+919876543210');
    expect(indianMobile('5876543210')).toBe('');
    expect(indianMobile('98765')).toBe('');
  });
  test('reads the session from the return address, and nothing else', () => {
    expect(tokenFromReturn(`maxsmile://auth?ms_token=${TOKEN}`)).toEqual({ token: TOKEN });
    expect(tokenFromReturn('maxsmile://auth?ms_error=cancelled')).toEqual({ error: 'cancelled' });
    expect(tokenFromReturn('maxsmile://auth?ms_token=bad')).toEqual({ error: 'failed' });
  });
  test('WhatsApp code: send, wrong code, right code keeps the session', async () => {
    const f = jest.fn().mockResolvedValueOnce(res(200, { ticket: 't1' }));
    expect(await sendWhatsAppCode('9876543210', f)).toEqual({ ok: true, ticket: 't1' });
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ phone: '+919876543210' });
    expect(await sendWhatsAppCode('123', f)).toEqual({ ok: false, reason: 'phone' });
    expect(await verifyWhatsAppCode('t1', '12', jest.fn())).toEqual({ ok: false, reason: 'code' });
    expect(await verifyWhatsAppCode('t1', '123456', jest.fn().mockResolvedValue(res(400, {})))).toEqual({ ok: false, reason: 'code' });
    expect(await getSession()).toBe('');
    expect(await verifyWhatsAppCode('t1', '123456', jest.fn().mockResolvedValue(res(200, { session: TOKEN })))).toEqual({ ok: true });
    expect(await getSession()).toBe(TOKEN);
  });
  test('orders: signed out without a session, and a rejected session signs out', async () => {
    expect(await fetchOrders(jest.fn())).toEqual({ ok: false, reason: 'signedOut' });
    mockMem.set('ms_session_v1', TOKEN);
    const f = jest.fn().mockResolvedValue(res(401, {}));
    expect(await fetchOrders(f)).toEqual({ ok: false, reason: 'signedOut' });
    expect(f.mock.calls[0][1].headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(await getSession()).toBe('');
    mockMem.set('ms_session_v1', TOKEN);
    await signOut();
    expect(await getSession()).toBe('');
  });
});

describe('code from copied text', () => {
  test('finds the 6 digits and nothing else', () => {
    const { codeIn } = require('../src/lib/msAuth');
    expect(codeIn('482913 is your MaxSmile code.')).toBe('482913');
    expect(codeIn('Your code: 004211')).toBe('004211');
    expect(codeIn('Call 98765 43210')).toBe('');
    expect(codeIn('order 12345678')).toBe('');
    expect(codeIn('')).toBe('');
  });
});

describe('email code sign-in', () => {
  const res = (status: number, body: unknown) => ({ status, ok: status < 300, json: async () => body }) as unknown as Response;
  it('checks the address and sends it lower-cased', async () => {
    expect(emailOf(' Akshay@Example.COM ')).toBe('akshay@example.com');
    expect(emailOf('a@b')).toBe('');
    const f = jest.fn().mockResolvedValue(res(200, { ticket: 't9' }));
    expect(await sendEmailCode('A@Shop.in', f)).toEqual({ ok: true, ticket: 't9' });
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ email: 'a@shop.in' });
    expect(await sendEmailCode('nope', f)).toEqual({ ok: false, reason: 'email' });
    expect(await sendEmailCode('a@shop.in', jest.fn().mockResolvedValue(res(429, {})))).toEqual({ ok: false, reason: 'wait' });
    expect(verifyCode).toBe(verifyWhatsAppCode);
  });
  it('shows email only when the server has its two settings', async () => {
    const f = jest.fn().mockResolvedValue(res(200, { set: { SES_ACCESS_KEY_ID: true, SES_SECRET_ACCESS_KEY: true, SES_REGION: true, MAIL_FROM: true, GOOGLE_CLIENT_ID: true, GOOGLE_CLIENT_SECRET: true } }));
    expect(await signInWays(f)).toEqual({ whatsapp: false, email: true, google: true });
  });
});
