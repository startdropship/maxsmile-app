// Google sends the shopper here; we swap the code (with the secret kept on this server),
// find or add the store customer by their Google email, and send them back to the app.
import { env, newSession, verify } from '../lib/util.js';
import { findOrCreateCustomer } from '../lib/shopify.js';

const back = (ret, params) => Response.redirect(ret + (ret.includes('?') ? '&' : '?') + new URLSearchParams(params), 302);

export async function GET(req) {
  const u = new URL(req.url);
  const st = verify(u.searchParams.get('state'));
  if (!st || st.k !== 'gstate' || !st.ret) return new Response('This sign-in link has expired. Please go back to the app and try again.', { status: 400 });
  const code = u.searchParams.get('code');
  if (!code) return back(st.ret, { ms_error: 'cancelled' });
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), redirect_uri: `${u.origin}/api/google-callback`, grant_type: 'authorization_code' }),
    });
    const j = await r.json();
    if (!r.ok || !j.id_token) throw new Error('google token ' + r.status);
    // The ID token came straight from Google over HTTPS for our own client, so its claims can be read directly.
    const claims = JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url').toString('utf8'));
    if (claims.aud !== env('GOOGLE_CLIENT_ID') || !/^https:\/\/accounts\.google\.com$|^accounts\.google\.com$/.test(claims.iss) || !claims.email || claims.email_verified !== true) throw new Error('google claims');
    const c = await findOrCreateCustomer({ email: String(claims.email).toLowerCase(), firstName: claims.given_name || '', lastName: claims.family_name || '' });
    return back(st.ret, { ms_token: newSession(c) });
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return back(st.ret, { ms_error: 'failed' });
  }
}
