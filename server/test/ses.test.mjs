import test from 'node:test';
import assert from 'node:assert/strict';
import { sigv4, mime } from '../lib/ses.js';

const base = { region: 'us-east-1', service: 'service', key: 'AKIDEXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY', amzDate: '20150830T123600Z', host: 'example.amazonaws.com' };

test('SigV4 matches AWS example get-vanilla', () => {
  const h = sigv4({ ...base, method: 'GET', path: '/' });
  assert.match(h.authorization, /Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31$/);
});

test('SigV4 matches AWS example get-vanilla-query-order-key-case', () => {
  const h = sigv4({ ...base, method: 'GET', path: '/', query: 'Param2=value2&Param1=value1' });
  assert.match(h.authorization, /Signature=b97d918cfa904a5beff61c982a1b6f458b799221646efd99d3219ec94cdf2500$/);
});

test('MIME message carries text, html, reply-to and photos', () => {
  const m = mime({ from: 'MaxSmile <a@maxsmile.in>', to: 'support@maxsmile.in', replyTo: 'x@y.com', subject: 'Ticket ₹', text: 'hi', html: '<b>hi</b>', attachments: [{ name: 'p 1.jpg', content: 'AAAA' }] });
  assert.match(m, /^From: MaxSmile <a@maxsmile.in>\r\n/);
  assert.match(m, /Reply-To: x@y.com/);
  assert.match(m, /Subject: =\?UTF-8\?B\?/);
  assert.match(m, /multipart\/mixed/);
  assert.match(m, /filename="p_1.jpg"/);
  assert.doesNotMatch(m, /\nBcc:/);
});
