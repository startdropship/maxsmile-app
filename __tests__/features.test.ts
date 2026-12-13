import { cleanAmount, cleanPhone, parseSettings, whatsappLink } from '../src/lib/appSettings';
import { PREFS, getPrefs, setPref } from '../src/lib/notifications';
import { RETURN_POLICY, TRUST } from '../src/lib/policy';
import { checkQuestion, parseQA } from '../src/lib/qa';

describe('App Manager settings are checked before use', () => {
  test('phone numbers', () => {
    expect(cleanPhone('+91 98765 43210')).toBe('919876543210');
    expect(cleanPhone('abc')).toBe('');
    expect(cleanPhone('12345')).toBe('');
  });
  test('referral reward must be a sensible whole rupee amount', () => {
    expect(cleanAmount('100')).toBe(100);
    expect(cleanAmount('0')).toBeNull();
    expect(cleanAmount('-5')).toBeNull();
    expect(cleanAmount('99999')).toBeNull();
    expect(cleanAmount('12.5')).toBeNull();
  });
  test('empty settings keep features hidden', () => {
    expect(parseSettings([])).toEqual({ whatsapp: '', referralReward: null });
    expect(parseSettings([{ key: 'whatsapp_number', value: '919876543210' }, { key: 'referral_reward', value: '150' }])).toEqual({ whatsapp: '919876543210', referralReward: 150 });
  });
  test('WhatsApp link encodes the message', () => {
    expect(whatsappLink('919876543210', 'a b&c')).toBe('https://wa.me/919876543210?text=a%20b%26c');
  });
});

describe('product questions', () => {
  test('only answered questions are shown, bad data is ignored', () => {
    expect(parseQA('[{"q":"Does it fit a car?","a":"Yes"},{"q":"Unanswered","a":""}]')).toEqual([{ q: 'Does it fit a car?', a: 'Yes', by: 'MaxSmile' }]);
    expect(parseQA('not json')).toEqual([]);
    expect(parseQA('{"q":1}')).toEqual([]);
  });
  test('questions are checked', () => {
    expect(checkQuestion('hi')).not.toBeNull();
    expect(checkQuestion('Call me on 9876543210 please')).not.toBeNull();
    expect(checkQuestion('See https://example.com for details')).not.toBeNull();
    expect(checkQuestion('Does this work with a 12V car socket?')).toBeNull();
  });
});

describe('policy and notifications', () => {
  test('return policy is the store policy', () => {
    expect(RETURN_POLICY.short).toMatch(/5 days of delivery/);
    expect(TRUST).toHaveLength(4);
  });
  test('order updates cannot be switched off', () => {
    expect(PREFS.find((p) => p.id === 'orders')).toMatchObject({ locked: true });
    setPref('orders', false);
    setPref('offers', false);
    expect(getPrefs().orders).toBe(true);
    expect(getPrefs().offers).toBe(false);
  });
});
