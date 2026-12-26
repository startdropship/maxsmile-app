// Runs the sign-in server as one ordinary Node process (for a host such as Hostinger), instead of
// Vercel functions. The same files in api/ answer the same addresses (/api/otp-send and so on).
// One process also makes the request limits in lib/util.js exact, since they are kept in memory.
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';

const API = new URL('./api/', import.meta.url).pathname;
const names = new Set(fs.readdirSync(API).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)));
const mods = new Map();

export async function handle(req, res) {
  try {
    const u = new URL(req.url, 'http://x');
    const m = /^\/api\/([a-z0-9-]+)$/.exec(u.pathname);
    if (!m || !names.has(m[1])) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"error":"not found"}'); }
    if (!mods.has(m[1])) mods.set(m[1], await import(path.join(API, m[1] + '.js')));
    const fn = mods.get(m[1])[req.method];
    if (typeof fn !== 'function') { res.writeHead(405, { 'content-type': 'application/json' }); return res.end('{"error":"method not allowed"}'); }
    const chunks = [];
    let n = 0;
    for await (const c of req) { n += c.length; if (n > 1_000_000) { res.writeHead(413); return res.end(); } chunks.push(c); }
    const proto = req.headers['x-forwarded-proto'] || 'http';
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    if (!headers.get('x-forwarded-for')) headers.set('x-forwarded-for', req.socket.remoteAddress || '');
    const request = new Request(`${proto}://${req.headers.host || 'localhost'}${req.url}`, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const r = await fn(request);
    const out = {};
    r.headers.forEach((v, k) => { if (k === 'set-cookie') return; out[k] = v; });
    const cookies = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [];
    if (cookies.length) out['set-cookie'] = cookies;
    res.writeHead(r.status, out);
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error(new Date().toISOString(), String(e && e.stack || e).slice(0, 400));
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
    res.end('{"error":"server error"}');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const port = Number(process.env.PORT) || 3001;
  http.createServer(handle).listen(port, () => console.log(`MaxSmile sign-in server on port ${port}`));
}
