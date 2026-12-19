// Minimal speed-test server, no dependencies.      node server.mjs [port=8080]
// Serves public/ and the endpoints the page measures with. Every measured answer carries
// cache-control: no-store. One line per request goes to stdout.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const PORT = Number(process.argv[2] || 8080);
const PUBLIC = fileURLToPath(new URL('public/', import.meta.url));
const CHUNK = crypto.randomBytes(64 * 1024); // incompressible
const NO_STORE = { 'cache-control': 'no-store' };
const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

// A page's assets in miniature: 180 scripts, 90 images, 30 stylesheets, about 2.9 MB in all.
const text = (bytes, unit) => {
  const lines = [];
  for (let i = 0; lines.reduce((n, l) => n + l.length + 1, 0) < bytes; i++) lines.push(`${unit} ${i} { value: ${rnd(1, 1e6)}; padding: ${rnd(0, 99)}px; }`);
  return Buffer.from(lines.join('\n'));
};
const small = [];
for (let i = 0; i < 180; i++) small.push({ type: 'text/javascript; charset=utf-8', body: text(rnd(1000, 6000), 'export const generated') });
for (let i = 0; i < 90; i++) small.push({ type: 'image/png', body: crypto.randomBytes(rnd(8000, 40000)) });
for (let i = 0; i < 30; i++) small.push({ type: 'text/css; charset=utf-8', body: text(rnd(1000, 3000), '.generated') });
const SMALL_BYTES = small.reduce((n, f) => n + f.body.length, 0);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const stamp = () => new Date().toTimeString().slice(0, 8);

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const started = process.hrtime.bigint();
  let bytes = 0; // sent to the client
  let received = 0; // bytes of a request body
  let logged = false;
  const log = (status) => {
    if (logged) return;
    logged = true;
    console.log(`${stamp()} ${req.method} ${u.pathname} ${status} ${received ? `up ${received} B, ` : ''}${bytes} B ${Math.round(Number(process.hrtime.bigint() - started) / 1e6)} ms`);
  };
  res.on('finish', () => log(res.statusCode));
  res.on('close', () => log(res.statusCode));
  const json = (code, body) => {
    const head = JSON.stringify(body);
    bytes = Buffer.byteLength(head);
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': bytes, ...NO_STORE });
    res.end(head);
  };

  if (u.pathname === '/api/ping') return json(200, { t: Date.now() });
  if (u.pathname === '/api/info') return json(200, { small: small.length, smallBytes: SMALL_BYTES });
  if (u.pathname === '/api/upload' && req.method === 'POST') {
    req.on('data', (c) => { received += c.length; });
    req.on('end', () => json(200, { bytes: received }));
    req.on('error', () => {});
    return undefined;
  }
  const m = /^\/api\/small\/(\d+)$/.exec(u.pathname);
  if (m && small[Number(m[1])]) {
    const f = small[Number(m[1])];
    bytes = f.body.length;
    res.writeHead(200, { 'content-type': f.type, 'content-length': bytes, ...NO_STORE });
    return res.end(f.body);
  }
  if (u.pathname === '/api/big') {
    const seconds = Math.min(120, Number(u.searchParams.get('sec')) || 5);
    const max = Math.min(2 ** 35, Number(u.searchParams.get('max')) || 2 ** 34); // 16 GB: 5 s at any speed
    res.writeHead(200, { 'content-type': 'application/octet-stream', ...NO_STORE });
    const end = Date.now() + seconds * 1000;
    const pump = () => {
      while (bytes < max && Date.now() < end) {
        bytes += CHUNK.length;
        if (!res.write(CHUNK)) return res.once('drain', pump);
      }
      res.end();
    };
    return pump();
  }

  // static files of public/
  const rel = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  if (!/^[\w.-]+(\/[\w.-]+)*$/.test(rel)) return json(404, { error: 'not found' });
  return readFile(join(PUBLIC, rel))
    .then((body) => {
      bytes = body.length;
      res.writeHead(200, { 'content-type': TYPES[extname(rel)] || 'application/octet-stream', 'content-length': bytes, ...(rel.endsWith('.html') ? NO_STORE : {}) });
      res.end(body);
    })
    .catch(() => json(404, { error: 'not found' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`speedtest on http://127.0.0.1:${PORT} — ${small.length} small files, ${(SMALL_BYTES / 1048576).toFixed(2)} MB`);
});
