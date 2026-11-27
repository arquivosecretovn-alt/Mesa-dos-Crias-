// Servidor da Mesa dos Crias: entrega o site e mantém as mesas ao vivo via Socket.io
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { PokerTable } = require('./poker');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 20000 });

// arquivos do site (lista fechada: o código do servidor não é servido)
const PUBLIC = new Set(['index.html', 'style.css', 'app.js', 'table.js', 'cards.js', 'sound.js', 'themes.js',
  'icon.svg', 'icon-180.png', 'manifest.webmanifest']);
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/:file', (req, res, next) => {
  if (!PUBLIC.has(req.params.file)) return next();
  res.sendFile(path.join(__dirname, req.params.file), { maxAge: '1h' });
});
app.get('/health', (_req, res) => res.json({ ok: true, tables: tables.size, players: players.size }));

const players = new Map(); // token -> { token, pid, name, avatar, sockets:Set, tableId }
const tables = new Map();  // id -> PokerTable

const AVATARS_FALLBACK = '🙂';
const clean = (s, max) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const shortId = () => crypto.randomBytes(4).toString('hex');

// ---------- broadcast ----------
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
  lobbyTimer = setTimeout(() => {
    lobbyTimer = null;
    io.to('lobby').emit('lobby:tables', lobbyList());
  }, 250);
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
  log: (table, text) => io.to('t:' + table.id).emit('chat:msg', { system: true, text, t: Date.now() })
};

function leaveTable(socket, player) {
  if (!player.tableId) return;
  const table = tables.get(player.tableId);
  socket.leave('t:' + player.tableId);
  // se o jogador não tem outra aba nessa mesa, levanta da cadeira
  const stillHere = [...player.sockets].some(sid => {
    const s = io.sockets.sockets.get(sid);
    return s && s.rooms.has('t:' + player.tableId);
  });
  if (table && !stillHere) table.stand(player.token);
  player.tableId = null;
  pushLobbySoon();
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
      player = { token, pid: shortId(), name: '', avatar: AVATARS_FALLBACK, sockets: new Set(), tableId: null };
      players.set(token, player);
    }
    player.name = clean(data.name, 16) || player.name || 'Jogador';
    player.avatar = clean(data.avatar, 8) || player.avatar;
    player.sockets.add(socket.id);
    socket.data.token = token;
    socket.join('lobby');
    // reconexão: volta para a mesa onde estava sentado
    let rejoin = null;
    for (const t of tables.values()) {
      if (t.seatOf(token) !== -1) { rejoin = t.id; t.setConnected(token, true); break; }
    }
    ack({ token, pid: player.pid, rejoin });
    socket.emit('lobby:tables', lobbyList());
  });

  socket.on('profile', need((ack, data = {}) => {
    player.name = clean(data.name, 16) || player.name;
    player.avatar = clean(data.avatar, 8) || player.avatar;
    for (const t of tables.values()) t.updateProfile(player.token, player.name, player.avatar);
    ack({ ok: true });
  }));

  socket.on('table:create', need((ack, data = {}) => {
    if (tables.size >= 50) return ack({ error: 'Muitas mesas abertas no momento.' });
    const sb = Math.max(1, Math.min(10000, Math.floor(Number(data.sb) || 10)));
    const startStack = Math.max(sb * 20, Math.min(1000000, Math.floor(Number(data.startStack) || 2000)));
    const maxSeats = Math.max(2, Math.min(8, Math.floor(Number(data.maxSeats) || 6)));
    const turnTime = [15, 25, 40, 60].includes(Number(data.turnTime)) ? Number(data.turnTime) : 25;
    const id = shortId();
    const name = clean(data.name, 28) || `Mesa do ${player.name}`;
    const table = new PokerTable({ id, name, smallBlind: sb, bigBlind: sb * 2, startStack, maxSeats, turnTime, hostPid: player.pid }, hooks);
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
    ack({ ok: true });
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
    const err = t.act(player.token, String(data.type), Number(data.amount) || 0);
    ack(err ? { error: err } : { ok: true });
  }));

  socket.on('table:sitout', need((ack, data = {}) => { const t = tableOf(); if (t) t.setSitOut(player.token, !!data.value); ack({ ok: true }); }));
  socket.on('table:rebuy', need(ack => { const t = tableOf(); const err = t ? t.rebuy(player.token) : 'Mesa não encontrada.'; ack(err ? { error: err } : { ok: true }); }));
  socket.on('table:show', need(ack => { const t = tableOf(); if (t) t.showCards(player.token); ack({ ok: true }); }));

  socket.on('chat', need((ack, data = {}) => {
    const text = clean(data.text, 200);
    if (!text || !player.tableId) return ack({ ok: false });
    io.to('t:' + player.tableId).emit('chat:msg', { pid: player.pid, name: player.name, avatar: player.avatar, text, t: Date.now() });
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
