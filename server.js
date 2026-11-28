// Servidor da Mesa dos Crias: entrega o site, guarda fotos e ranking, e mantém as mesas ao vivo (Socket.io)
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { PokerTable } = require('./poker');
const { SuecaTable } = require('./sueca');
const { UnoTable } = require('./uno');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 20000, maxHttpBufferSize: 1e6 });

// arquivos do site (lista fechada: o código do servidor não é servido)
const PUBLIC = new Set(['index.html', 'style.css', 'app.js', 'stage.js', 'poker-view.js', 'sueca-view.js', 'uno-view.js',
  'cards.js', 'sound.js', 'themes.js', 'icon.svg', 'icon-180.png', 'manifest.webmanifest']);
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/health', (_req, res) => res.json({ ok: true, tables: tables.size, players: players.size }));
app.get('/p/:pid', (req, res) => {
  const ph = photos.get(req.params.pid);
  if (!ph) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400');
  res.type(ph.type).send(ph.buf);
});
app.get('/:file', (req, res, next) => {
  if (!PUBLIC.has(req.params.file)) return next();
  res.sendFile(path.join(__dirname, req.params.file), { maxAge: '10m' });
});

const players = new Map(); // token -> { token, pid, name, sockets:Set, tableId }
const tables = new Map();  // id -> mesa
const photos = new Map();  // pid -> { buf, type, v }
const stats = new Map();   // pid -> placar do jogador

const clean = (s, max) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const shortId = () => crypto.randomBytes(4).toString('hex');
// id público estável: o mesmo jogador continua com o mesmo id depois que o servidor reinicia
const pidOf = token => crypto.createHash('sha256').update(token).digest('hex').slice(0, 12);
const photoUrl = pid => { const p = photos.get(pid); return p ? `/p/${pid}?v=${p.v}` : null; };

// ---------- placar de líderes ----------
const emptyStats = (pid, name) => ({
  pid, name, updated: Date.now(),
  poker: { hands: 0, won: 0, net: 0, best: 0 },
  sueca: { hands: 0, games: 0, matches: 0, played: 0 },
  uno: { rounds: 0, wins: 0, points: 0, titles: 0 }
});
const activity = e => e.poker.hands + e.sueca.hands + e.uno.rounds;

function addStat(pid, name, game, fn) {
  let e = stats.get(pid);
  if (!e) { e = emptyStats(pid, name); stats.set(pid, e); }
  e.name = name;
  e.updated = Date.now();
  fn(e[game]);
  pushBoardSoon();
}

// Junta o placar que um celular guardou (o servidor grátis perde a memória quando dorme)
function mergeBoard(list) {
  if (!Array.isArray(list)) return;
  const num = (v, neg = false) => { v = Math.round(Number(v) || 0); return neg ? Math.max(-1e9, Math.min(1e9, v)) : Math.max(0, Math.min(1e9, v)); };
  let changed = false;
  for (const raw of list.slice(0, 300)) {
    if (!raw || typeof raw.pid !== 'string' || !/^[0-9a-f]{12}$/.test(raw.pid)) continue;
    const e = emptyStats(raw.pid, clean(raw.name, 16) || 'Jogador');
    const r = raw.poker || {}, s = raw.sueca || {}, u = raw.uno || {};
    e.poker = { hands: num(r.hands), won: num(r.won), net: num(r.net, true), best: num(r.best) };
    e.sueca = { hands: num(s.hands), games: num(s.games), matches: num(s.matches), played: num(s.played) };
    e.uno = { rounds: num(u.rounds), wins: num(u.wins), points: num(u.points), titles: num(u.titles) };
    e.updated = num(raw.updated) || 0;
    const cur = stats.get(e.pid);
    if (!cur || activity(e) > activity(cur)) { stats.set(e.pid, e); changed = true; }
  }
  if (changed) pushBoardSoon();
}

const boardList = () => [...stats.values()].filter(e => activity(e) > 0)
  .map(e => ({ ...e, photo: photoUrl(e.pid) }));

let boardTimer = null;
function pushBoardSoon() {
  if (boardTimer) return;
  boardTimer = setTimeout(() => { boardTimer = null; io.emit('board', boardList()); }, 1200);
}

// ---------- mesas ----------
function pushTable(table) {
  const room = io.sockets.adapter.rooms.get('t:' + table.id);
  if (room) {
    for (const sid of room) {
      const s = io.sockets.sockets.get(sid);
      if (s && s.data.token) s.emit('table:state', table.snapshot(s.data.token));
    }
  }
  pushLobbySoon();
}

let lobbyTimer = null;
function pushLobbySoon() {
  if (lobbyTimer) return;
  lobbyTimer = setTimeout(() => { lobbyTimer = null; io.to('lobby').emit('lobby:tables', lobbyList()); }, 250);
}

function lobbyList() {
  return [...tables.values()].map(t => {
    const s = t.summary();
    const room = io.sockets.adapter.rooms.get('t:' + t.id);
    s.watching = room ? room.size : 0;
    return s;
  }).sort((a, b) => b.createdAt - a.createdAt);
}

const hooks = {
  update: table => pushTable(table),
  log: (table, text) => io.to('t:' + table.id).emit('chat:msg', { system: true, text, t: Date.now() }),
  photo: pid => photoUrl(pid),
  stat: addStat
};

function leaveTable(socket, player) {
  if (!player.tableId) return;
  const table = tables.get(player.tableId);
  socket.leave('t:' + player.tableId);
  const stillHere = [...player.sockets].some(sid => {
    const s = io.sockets.sockets.get(sid);
    return s && s.rooms.has('t:' + player.tableId);
  });
  if (table && !stillHere) table.stand(player.token);
  player.tableId = null;
  pushLobbySoon();
}

function setPhoto(pid, dataUrl) {
  if (dataUrl === null || dataUrl === '') { photos.delete(pid); return true; }
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m || m[2].length > 220000) return false;
  if (photos.size > 500 && !photos.has(pid)) return false;
  const prev = photos.get(pid);
  const buf = Buffer.from(m[2], 'base64');
  if (prev && prev.buf.equals(buf)) return true;
  photos.set(pid, { buf, type: m[1], v: (prev ? prev.v : 0) + 1 });
  return true;
}

// ---------- conexões ----------
io.on('connection', socket => {
  let player = null;
  const need = fn => (...args) => {
    const ack = typeof args[args.length - 1] === 'function' ? args.pop() : () => {};
    if (!player) return ack({ error: 'Conecte-se primeiro.' });
    try { fn(ack, ...args); } catch (e) { console.error(e); ack({ error: 'Erro no servidor.' }); }
  };
  const tableOf = () => player && player.tableId ? tables.get(player.tableId) : null;

  socket.on('hello', (data = {}, ack = () => {}) => {
    let token = clean(data.token, 64);
    if (token.length < 16) token = crypto.randomBytes(16).toString('hex');
    player = players.get(token);
    if (!player) {
      player = { token, pid: pidOf(token), name: '', sockets: new Set(), tableId: null };
      players.set(token, player);
    }
    player.name = clean(data.name, 16) || player.name || 'Jogador';
    if (data.photo !== undefined) setPhoto(player.pid, data.photo);
    player.sockets.add(socket.id);
    socket.data.token = token;
    socket.join('lobby');
    mergeBoard(data.board);
    let rejoin = null;
    for (const t of tables.values()) {
      if (t.seatOf(token) !== -1) { rejoin = t.id; t.setConnected(token, true); break; }
    }
    ack({ token, pid: player.pid, rejoin, photo: photoUrl(player.pid) });
    socket.emit('lobby:tables', lobbyList());
    socket.emit('board', boardList());
  });

  socket.on('profile', need((ack, data = {}) => {
    player.name = clean(data.name, 16) || player.name;
    if (data.photo !== undefined && !setPhoto(player.pid, data.photo)) return ack({ error: 'Foto muito grande ou inválida.' });
    for (const t of tables.values()) t.updateProfile(player.token, player.name);
    for (const t of tables.values()) if (t.seatOf(player.token) !== -1) pushTable(t);
    const e = stats.get(player.pid);
    if (e) e.name = player.name;
    pushBoardSoon();
    ack({ ok: true, photo: photoUrl(player.pid) });
  }));

  socket.on('table:create', need((ack, data = {}) => {
    if (tables.size >= 60) return ack({ error: 'Muitas mesas abertas no momento.' });
    const game = ['poker', 'sueca', 'uno'].includes(data.game) ? data.game : 'poker';
    const turnTime = [15, 25, 40, 60].includes(Number(data.turnTime)) ? Number(data.turnTime) : 25;
    const id = shortId();
    const name = clean(data.name, 28) || `Mesa do ${player.name}`;
    let table;
    if (game === 'poker') {
      const sb = Math.max(1, Math.min(10000, Math.floor(Number(data.sb) || 10)));
      const startStack = Math.max(sb * 20, Math.min(1000000, Math.floor(Number(data.startStack) || 2000)));
      const maxSeats = Math.max(2, Math.min(8, Math.floor(Number(data.maxSeats) || 6)));
      table = new PokerTable({ id, name, smallBlind: sb, bigBlind: sb * 2, startStack, maxSeats, turnTime, hostPid: player.pid }, hooks);
    } else if (game === 'sueca') {
      table = new SuecaTable({ id, name, turnTime, hostPid: player.pid }, hooks);
    } else {
      const maxSeats = Math.max(2, Math.min(8, Math.floor(Number(data.maxSeats) || 6)));
      table = new UnoTable({ id, name, maxSeats, turnTime, hostPid: player.pid }, hooks);
    }
    tables.set(id, table);
    pushLobbySoon();
    ack({ id });
  }));

  socket.on('table:join', need((ack, data = {}) => {
    const table = tables.get(String(data.id));
    if (!table) return ack({ error: 'Essa mesa não existe mais.' });
    if (player.tableId && player.tableId !== table.id) leaveTable(socket, player);
    player.tableId = table.id;
    socket.join('t:' + table.id);
    if (table.seatOf(player.token) !== -1) table.setConnected(player.token, true);
    socket.emit('table:state', table.snapshot(player.token));
    pushLobbySoon();
    ack({ ok: true, game: table.game });
  }));

  socket.on('table:leave', need(ack => { leaveTable(socket, player); ack({ ok: true }); }));

  socket.on('table:sit', need((ack, data = {}) => {
    const t = tableOf(); if (!t) return ack({ error: 'Entre numa mesa primeiro.' });
    const err = t.sit(player, data.seat == null ? null : Number(data.seat));
    ack(err ? { error: err } : { ok: true });
  }));

  socket.on('table:stand', need(ack => { const t = tableOf(); if (t) t.stand(player.token); ack({ ok: true }); }));

  socket.on('table:action', need((ack, data = {}) => {
    const t = tableOf(); if (!t) return ack({ error: 'Mesa não encontrada.' });
    let err;
    if (t.game === 'poker') err = t.act(player.token, String(data.type), Number(data.amount) || 0);
    else if (t.game === 'sueca') err = t.play(player.token, String(data.card));
    else err = t.act(player.token, String(data.type), { card: data.card, color: data.color });
    ack(err ? { error: err } : { ok: true });
  }));

  socket.on('table:sitout', need((ack, data = {}) => { const t = tableOf(); if (t && t.setSitOut) t.setSitOut(player.token, !!data.value); ack({ ok: true }); }));
  socket.on('table:rebuy', need(ack => { const t = tableOf(); const err = t && t.rebuy ? t.rebuy(player.token) : 'Mesa não encontrada.'; ack(err ? { error: err } : { ok: true }); }));
  socket.on('table:show', need(ack => { const t = tableOf(); if (t && t.showCards) t.showCards(player.token); ack({ ok: true }); }));

  socket.on('chat', need((ack, data = {}) => {
    const text = clean(data.text, 200);
    if (!text || !player.tableId) return ack({ ok: false });
    io.to('t:' + player.tableId).emit('chat:msg', { pid: player.pid, name: player.name, photo: photoUrl(player.pid), text, t: Date.now() });
    ack({ ok: true });
  }));

  socket.on('react', need((ack, data = {}) => {
    const emoji = clean(data.emoji, 8);
    if (!emoji || !player.tableId) return ack({ ok: false });
    io.to('t:' + player.tableId).emit('react', { pid: player.pid, emoji });
    ack({ ok: true });
  }));

  socket.on('disconnect', () => {
    if (!player) return;
    player.sockets.delete(socket.id);
    if (player.sockets.size === 0) {
      for (const t of tables.values()) if (t.seatOf(player.token) !== -1) t.setConnected(player.token, false);
    }
    pushLobbySoon();
  });
});

// limpeza: mesas vazias somem depois de 3 minutos; desconectados perdem o lugar
setInterval(() => {
  for (const [id, t] of tables) {
    t.sweep();
    const room = io.sockets.adapter.rooms.get('t:' + id);
    const empty = t.seatedCount() === 0 && (!room || room.size === 0);
    if (empty && Date.now() - t.lastActivity > 3 * 60 * 1000) {
      t.destroy();
      tables.delete(id);
      pushLobbySoon();
    }
  }
}, 30000);

server.listen(PORT, () => console.log(`Mesa dos Crias rodando em http://localhost:${PORT}`));
