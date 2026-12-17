// GET ?ret=<app address> -> Google's account chooser. The app opens this in a sign-in sheet.
import crypto from 'node:crypto';
import { env, sign, tooMany, ipOf } from '../lib/util.js';
import { okReturn } from '../lib/ret.js';

export async function GET(req) {
  const u = new URL(req.url);
  const ret = okReturn(u.searchParams.get('ret'));
  if (!ret) return new Response('Bad return address', { status: 400 });
  if (tooMany('g:ip:' + ipOf(req), 30, 36e5)) return new Response('Please try again later', { status: 429 });
  const state = sign({ k: 'gstate', ret, n: crypto.randomBytes(9).toString('base64url'), exp: Date.now() + 10 * 60e3 });
  const q = new URLSearchParams({
    client_id: env('GOOGLE_CLIENT_ID'),
    redirect_uri: `${u.origin}/api/google-callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`, 302);
}
