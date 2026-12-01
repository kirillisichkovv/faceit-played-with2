// FACEIT API proxy. Runs as a Vercel serverless function (/api/faceit) and is also used by server.js locally.
// The API key stays on the server (env var FACEIT_API_KEY). Only the few endpoints the app needs are allowed.
const ALLOWED = [
  [/^players$/, 300],                                   // lookup by nickname
  [/^search\/players$/, 300],                           // fuzzy search on FACEIT
  [/^players\/[0-9a-f-]{36}$/, 300],                    // player by id
  [/^players\/[0-9a-f-]{36}\/history$/, 0],             // match history (never cached)
  [/^matches\/[A-Za-z0-9_-]{1,80}\/stats$/, 86400 * 7], // finished match stats don't change
];

module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.searchParams.get('p') || '';
  url.searchParams.delete('p');
  const rule = ALLOWED.find(([re]) => re.test(p));
  const send = (status, body, cache = 0) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', cache && status === 200 ? `public, max-age=60, s-maxage=${cache}` : 'no-store');
    res.end(body);
  };
  if (!rule) return send(400, '{"error":"endpoint not allowed"}');
  const key = (process.env.FACEIT_API_KEY || '').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '');
  if (!key) return send(500, '{"error":"FACEIT_API_KEY is not set on the server"}');
  try {
    const r = await fetch('https://open.faceit.com/data/v4/' + p + url.search, {
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
    });
    send(r.status, await r.text(), rule[1]);
  } catch (e) {
    send(502, JSON.stringify({ error: 'Could not reach FACEIT: ' + e.message }));
  }
};
