// FACEIT API proxy. Runs as a Vercel serverless function (/api/faceit) and is also used by server.js locally.
// The API key stays on the server (env var FACEIT_API_KEY). Only the endpoints the app needs are allowed.
const OPEN = 'https://open.faceit.com/data/v4/';
const WEB = 'https://www.faceit.com/api/';
const ALLOWED = [
  // [pattern, cache seconds, upstream]
  [/^players$/, 300, OPEN],                                   // lookup by nickname
  [/^search\/players$/, 300, OPEN],                           // search on FACEIT
  [/^players\/[0-9a-f-]{36}$/, 300, OPEN],                    // player profile (elo, level)
  [/^players\/[0-9a-f-]{36}\/history$/, 0, OPEN],             // match history
  [/^players\/[0-9a-f-]{36}\/stats\/(cs2|csgo)$/, 600, OPEN], // lifetime stats
  [/^matches\/[A-Za-z0-9_-]{1,80}\/stats$/, 86400 * 7, OPEN], // match stats (never change)
  // Unofficial endpoint used by faceit.com itself: per-match elo + stats (no key needed)
  [/^stats\/v1\/stats\/time\/users\/[0-9a-f-]{36}\/games\/(cs2|csgo)$/, 60, WEB],
];

module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.searchParams.get('p') || '';
  url.searchParams.delete('p');
  const rule = ALLOWED.find(([re]) => re.test(p));
  const send = (status, body, cache = 0) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', cache && status === 200 ? `public, max-age=30, s-maxage=${cache}` : 'no-store');
    res.end(body);
  };
  if (!rule) return send(400, '{"error":"endpoint not allowed"}');
  const [, cache, base] = rule;
  const headers = { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (FACEIT Played-With Finder)' };
  if (base === OPEN) {
    const key = (process.env.FACEIT_API_KEY || '').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '');
    if (!key) return send(500, '{"error":"FACEIT_API_KEY is not set on the server"}');
    headers.Authorization = 'Bearer ' + key;
  }
  try {
    const r = await fetch(base + p + url.search, { headers });
    const body = await r.text();
    if (base === WEB && !(r.headers.get('content-type') || '').includes('json')) return send(502, '{"error":"elo history unavailable"}');
    send(r.status, body, cache);
  } catch (e) {
    send(502, JSON.stringify({ error: 'Could not reach FACEIT: ' + e.message }));
  }
};
