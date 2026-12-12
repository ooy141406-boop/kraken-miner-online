// سرور چندنفره‌ی کراکن مایتر — Node 18+ و بسته‌ی ws
const http = require('http'), fs = require('fs'), path = require('path'), { WebSocketServer } = require('ws');
const PUB = path.join(__dirname, 'public'), W = 360, H = 120, MAX = 20;
const MIME = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.js': 'text/javascript', '.json': 'application/json' };
const rooms = new Map();
const room = (n) => { if (!rooms.has(n)) rooms.set(n, { seed: Math.floor(Math.random() * 1e6), edits: new Map(), clients: new Map() }); return rooms.get(n); };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  if (u === '/health') { res.end('ok'); return; }
  const f = path.join(PUB, path.normalize(u === '/' ? '/index.html' : u));
  if (!f.startsWith(PUB)) { res.writeHead(403); res.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end('404'); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=300' }); res.end(d); });
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
let nextId = 1;
wss.on('connection', (ws, req) => {
  const name = (new URL(req.url, 'http://x').searchParams.get('room') || 'main').replace(/[^\w-]/g, '').slice(0, 24) || 'main', R = room(name);
  if (R.clients.size >= MAX) { ws.close(1013, 'full'); return; }
  const me = { id: nextId++, name: 'بازیکن', ch: 'male', st: null, alive: true, last: 0 };
  const send = (c, o) => { if (c.readyState === 1) c.send(JSON.stringify(o)); };
  const others = (o) => { for (const [c] of R.clients) if (c !== ws) send(c, o); };
  ws.on('pong', () => { me.alive = true; });
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'hi') {
      me.name = String(m.name || 'بازیکن').slice(0, 12); me.ch = m.ch === 'female' ? 'female' : 'male'; R.clients.set(ws, me);
      send(ws, { t: 'init', id: me.id, seed: R.seed, edits: [...R.edits].map(([k, v]) => [...k.split(',').map(Number), v]) });
      for (const [c, o] of R.clients) if (c !== ws && o.st) send(ws, { t: 'p', id: o.id, name: o.name, ch: o.ch, ...o.st });
    } else if (!R.clients.has(ws)) return;
    else if (m.t === 'p') {
      const x = +m.x, y = +m.y; if (!(x >= 0 && x <= W && y >= 0 && y <= H)) return;
      me.st = { x, y, vx: +m.vx || 0, f: m.f < 0 ? -1 : 1, a: m.a ? 1 : 0, g: m.g ? 1 : 0, it: typeof m.it === 'string' ? m.it.slice(0, 24) : null };
      others({ t: 'p', id: me.id, name: me.name, ch: me.ch, ...me.st });
    } else if (m.t === 'b') {
      const now = Date.now(); if (now - me.last < 25) return; me.last = now;
      const { x, y, id } = m; if (![x, y, id].every(Number.isInteger) || x < 0 || x >= W || y < 0 || y >= H || id < 0 || id > 99) return;
      if (R.edits.size < 200000) R.edits.set(x + ',' + y, id);
      others({ t: 'b', x, y, id });
    }
  });
  ws.on('close', () => { if (R.clients.delete(ws)) others({ t: 'leave', id: me.id }); if (!R.clients.size && R.edits.size === 0) rooms.delete(name); });
  ws.on('error', () => {});
  const hb = setInterval(() => { if (!me.alive) return ws.terminate(); me.alive = false; ws.ping(); }, 30000); ws.on('close', () => clearInterval(hb));
});
server.listen(process.env.PORT || 3000, () => console.log('کراکن مایتر روی پورت', process.env.PORT || 3000));
