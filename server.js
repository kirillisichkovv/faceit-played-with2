#!/usr/bin/env node
// Local runner (Node 18+, no dependencies). On Vercel this file isn't used.
// Usage:  node server.js YOUR_FACEIT_API_KEY   then open http://localhost:5173
const http = require('http'), fs = require('fs'), path = require('path');
if (process.argv[2]) process.env.FACEIT_API_KEY = process.argv[2];
if (!process.env.FACEIT_API_KEY) { console.error('Usage: node server.js YOUR_FACEIT_API_KEY'); process.exit(1); }
const faceit = require('./api/faceit.js');
const PORT = Number(process.env.PORT) || 5173;
http.createServer((req, res) => {
  const p = new URL(req.url, 'http://localhost').pathname;
  if (p === '/api/faceit') return faceit(req, res);
  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return fs.createReadStream(path.join(__dirname, 'index.html')).pipe(res);
  }
  res.writeHead(404); res.end('Not found');
}).listen(PORT, '127.0.0.1', () => console.log(`\n  Running at http://localhost:${PORT}\n`));
