jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => 'a'.repeat(20) + '.' + 'b'.repeat(43)), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(), WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1 }));
jest.mock('expo-linking', () => ({}));
jest.mock('expo-web-browser', () => ({}));
import { parseMe, pointsCode } from '../src/lib/msAuth';

const reply = (status: number, body: unknown) => jest.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

test('a good code comes back; anything else is a plain reason', async () => {
  expect(await pointsCode(1000, reply(200, { code: 'PTS-ABCDEFGHJKLM', rupees: 200, points: 1000 }))).toEqual({ ok: true, code: 'PTS-ABCDEFGHJKLM', rupees: 200, points: 1000 });
  expect(await pointsCode(1000, reply(200, { code: '<script>' }))).toEqual({ ok: false, reason: 'failed' });
  expect(await pointsCode(400, reply(409, { error: 'minOrder' }))).toEqual({ ok: false, reason: 'minOrder' });
  expect(await pointsCode(1000, reply(503, { error: 'off' }))).toEqual({ ok: false, reason: 'off' });
  expect(await pointsCode(1000, reply(502, { error: 'weird' }))).toEqual({ ok: false, reason: 'failed' });
});

test('the account says whether points can be spent', () => {
  const base = { profile: {}, addresses: {}, points: { balance: 10, pending: 0, value: 2, history: [] } };
  expect(parseMe(base)!.points.canSpend).toBe(false);
  expect(parseMe({ ...base, points: { ...base.points, canSpend: true, held: 5 } })!.points).toMatchObject({ canSpend: true, held: 5 });
});
