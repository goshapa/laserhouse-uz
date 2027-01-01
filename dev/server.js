/* Локальный запуск сайта и панели без Vercel: node dev/server.js → http://localhost:5173
   Настройки живут в памяти и пропадают после остановки. Вход в панель: адрес печатается в консоли. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

process.env.ADMIN_CHAT_ID = 'local';
const root = path.join(__dirname, '..');
const PORT = Number(process.env.PORT) || 5173;
const conf = require('../vercel.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain', '.xml': 'application/xml' };

function rewrite(pathname) {
  for (const r of conf.rewrites) {
    const m = pathname.match(new RegExp('^' + r.source.replace(/[.]/g, '\\.').replace(/:\w+/, '([^/]+)') + '$'));
    if (m) return r.destination.replace(/:\w+/, m[1] || '');
  }
  return null;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = path.join(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
  const target = new URL(rewrite(url.pathname) || req.url, 'http://localhost');
  const send = (f) => { res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store'); fs.createReadStream(f).pipe(res); };
  if (!/^\/(api|dev|\.)/.test(url.pathname) && file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isFile()) return send(file);
  if (!target.pathname.startsWith('/api/')) {
    const f = path.join(root, target.pathname);
    return target.pathname !== url.pathname && fs.existsSync(f) ? send(f) : res.writeHead(404).end();
  }
  const name = target.pathname.slice(5);
  if (!['ai', 'site'].includes(name)) return res.writeHead(404).end();
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { req.body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { req.body = {}; }
  req.query = Object.fromEntries(target.searchParams);
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); return res; };
  res.send = (b) => { res.end(b); return res; };
  return require('../api/' + name)(req, res);
}).listen(PORT, '127.0.0.1', async () => {
  const token = await require('../api/_session').issueLogin({ id: 'local', name: 'Локально' });
  console.log(`Сайт: http://localhost:${PORT}\nПанель: http://localhost:${PORT}/ai#login=${token}`);
});
