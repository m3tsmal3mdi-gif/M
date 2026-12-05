/* Masaa reminder relay (Cloudflare Worker).
   The app tells it only WHEN to wake the device (a timestamp and a tag per reminder), never what the reminder says.
   Once a minute it sends an empty Web Push to each registered device; the app's service worker then
   shows the matching reminder from text it keeps on the device itself. */

const HOSTS = [/(^|\.)fcm\.googleapis\.com$/, /(^|\.)android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
const ORIGINS = ['https://masaa-5f042.web.app', 'https://masaa-5f042.firebaseapp.com'];
const MAX_DEVICES = 30, MAX_ITEMS = 900, KEEP_DAYS = 21, WINDOW = 30 * 60e3;

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = s => new TextEncoder().encode(s);

function cors(req) {
  const o = req.headers.get('Origin') || '';
  const ok = ORIGINS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  return {'Access-Control-Allow-Origin': ok ? o : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin'};
}
const json = (req, body, status = 200) => new Response(JSON.stringify(body), {status, headers: {...cors(req), 'Content-Type': 'application/json'}});

async function idOf(endpoint) {
  const h = await crypto.subtle.digest('SHA-256', enc(endpoint));
  return [...new Uint8Array(h)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
}
function validEndpoint(e) {
  try { const u = new URL(e); return u.protocol === 'https:' && HOSTS.some(r => r.test(u.hostname)) && e.length < 1000; } catch (_) { return false; }
}

let keyCache = null;
async function signKey(env) {
  return keyCache || (keyCache = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE), {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']));
}
async function vapid(env, endpoint) {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc(JSON.stringify({typ: 'JWT', alg: 'ES256'})));
  const body = b64u(enc(JSON.stringify({aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://masaa-5f042.web.app'})));
  const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, await signKey(env), enc(head + '.' + body));
  return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + env.VAPID_PUBLIC;
}

async function readIdx(env) { return JSON.parse((await env.KV.get('idx')) || '[]'); }

async function handle(req, env) {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors(req)});
  if (url.pathname === '/config') return json(req, {key: env.VAPID_PUBLIC});
  if (req.method !== 'POST' || !['/sync', '/unsync'].includes(url.pathname)) return json(req, {error: 'not found'}, 404);
  let b;
  try { b = await req.json(); } catch (_) { return json(req, {error: 'bad json'}, 400); }
  if (!b || !validEndpoint(b.endpoint)) return json(req, {error: 'bad endpoint'}, 400);
  const id = await idOf(b.endpoint);
  let idx = await readIdx(env);
  if (url.pathname === '/unsync') {
    await env.KV.delete('d:' + id);
    if (idx.includes(id)) await env.KV.put('idx', JSON.stringify(idx.filter(x => x !== id)));
    return json(req, {ok: true});
  }
  if (!Array.isArray(b.items)) return json(req, {error: 'bad items'}, 400);
  const now = Date.now();
  const items = b.items.filter(i => Array.isArray(i) && Number.isFinite(i[0]) && typeof i[1] === 'string' && i[0] > now - 6e4 && i[0] < now + 5 * 864e5)
    .slice(0, MAX_ITEMS).map(i => [Math.floor(i[0]), i[1].slice(0, 60)]).sort((x, y) => x[0] - y[0]);
  const old = JSON.parse((await env.KV.get('d:' + id)) || 'null');
  if (!old) {
    if (idx.length >= MAX_DEVICES) return json(req, {error: 'full'}, 429);
    idx.push(id); await env.KV.put('idx', JSON.stringify(idx));
  }
  await env.KV.put('d:' + id, JSON.stringify({endpoint: b.endpoint, items, done: old ? old.done : now, seen: now}));
  return json(req, {ok: true, n: items.length});
}

async function tick(env) {
  const now = Date.now(), idx = await readIdx(env);
  const keep = [];
  await Promise.all(idx.map(async id => {
    const d = JSON.parse((await env.KV.get('d:' + id)) || 'null');
    if (!d) return;
    if (now - d.seen > KEEP_DAYS * 864e5) { await env.KV.delete('d:' + id); return; }
    const due = d.items.filter(i => i[0] > d.done && i[0] <= now && i[0] > now - WINDOW);
    let gone = false;
    if (due.length) {
      try {
        const r = await fetch(d.endpoint, {method: 'POST', headers: {Authorization: await vapid(env, d.endpoint), TTL: '600', Urgency: 'high', 'Content-Length': '0'}});
        gone = r.status === 404 || r.status === 410;
        if (!gone && r.status >= 400) console.log('push status', r.status);
      } catch (e) { console.log('push error', String(e)); }
    }
    if (gone) { await env.KV.delete('d:' + id); return; }
    keep.push(id);
    if (due.length) {
      d.done = Math.max(...due.map(i => i[0]));
      d.items = d.items.filter(i => i[0] > now - 36e5);
      await env.KV.put('d:' + id, JSON.stringify(d));
    }
  }));
  if (keep.length !== idx.length) await env.KV.put('idx', JSON.stringify(keep));
}

export default {
  fetch: (req, env) => handle(req, env).catch(e => json(req, {error: String(e)}, 500)),
  scheduled: (_e, env, ctx) => ctx.waitUntil(tick(env)),
};
