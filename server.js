// Servidor da Mesa dos Crias: entrega o site, guarda fotos e ranking, e mantém as mesas ao vivo (Socket.io)
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { PokerTable } = require('./poker');
const { SuecaTable } = require('./sueca');
const { UnoTable } = require('./uno');
const { ChessTable } = require('./chess-table');
const { WarTable } = require('./war');
const { SinucaTable } = require('./sinuca');
const { KartTable } = require('./kart');
const { TrairaTable } = require('./traira-table');
const { VidaTable } = require('./vida');
const bots = require('./bots');
const db = require('./db');
const { MagnataTable } = require('./magnata');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 20000, maxHttpBufferSize: 1e6 });

// arquivos do site (lista fechada: o código do servidor não é servido)
// versão do site: muda a cada deploy (o servidor reinicia), e quem está com a página aberta é avisado
const SITE_VER = (process.env.RENDER_GIT_COMMIT || String(Date.now())).slice(0, 12);
const PUBLIC = new Set(['chess-analysis.js', 'chess-puzzles.js', 'kart.html', 'kart-view.js', 'traira-view.js', 'vida-view.js', 'kart-three.js', 'kenney-racing.json', 'LICENSE-kenney.txt', 'index.html', 'style.css', 'app.js', 'stage.js', 'poker-view.js', 'sueca-view.js', 'uno-view.js',
  'chess-view.js', 'war-view.js', 'war-map.js', 'war-map-antigo.js', 'imperios-fx.js', 'imperios-art.js', 'imperios-ui.js', 'imperios-coach.js', 'soldado-animado.js', 'soldados.json', 'cartas.json', 'magnata-view.js', 'sinuca-view.js', 'three-lite.js', 'cards.js', 'sound.js', 'themes.js', 'tips.js', 'mastery.js', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'sw.js', 'voice.js', 'screen.js', 'scenes.js', 'manifest.webmanifest',
  'font-outfit-400.woff2', 'font-outfit-600.woff2', 'font-outfit-700.woff2', 'font-outfit-800.woff2', 'font-outfit-900.woff2', 'font-playfair-900.woff2']);
app.get('/ver', (_req, res) => { res.set('Cache-Control', 'no-store'); res.type('text/plain').send(SITE_VER); });
app.get('/', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(__dirname, 'index.html'), { cacheControl: false }); });
// o tabuleiro do Magnata vem direto das regras do servidor (uma fonte só)
const MONO_JS = `export const BOARDS = ${JSON.stringify(require('./magnata-boards').BOARDS)};\n`;
// a física da Sinuca é a mesma no servidor e no navegador (vira módulo ES aqui)
const SINUCA_JS = `const module = { exports: {} };\n${fs.readFileSync(path.join(__dirname, 'sinuca-phys.js'), 'utf8')}\nexport const PH = module.exports;\n`;
app.get('/sinuca-phys.js', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.type('application/javascript').send(SINUCA_JS); });
// a estrada do Corre da Vida vem das regras do servidor (uma fonte só)
const VIDA_JS = (() => { const v = require('./vida-board'); return `export const BOARD = ${JSON.stringify(v.BOARD)};\nexport const CAREERS = ${JSON.stringify(v.CAREERS)};\nexport const HOUSES = ${JSON.stringify(v.HOUSES)};\nexport const MODES = ${JSON.stringify(v.MODES)};\nexport const INVEST = ${JSON.stringify(v.INVEST)};\nexport const V40 = ${JSON.stringify(v.V40)};\n`; })();
const IMPD = require('./imperios-cards');
const IMP_JS = `// gerado de imperios-cards.js\nexport const CIVS = ${JSON.stringify(IMPD.CIVS)};\nexport const CARDS = ${JSON.stringify(IMPD.CARDS)};\nexport const RULES = ${JSON.stringify(IMPD.RULES)};\n`;
console.warn('⚠️ Mesa dos Crias: partidas, ranking e Impérios ficam na memória — reiniciar o servidor apaga o que está em andamento.');
app.get('/imperios-data.js', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.type('application/javascript').send(IMP_JS); });
app.get('/vida-data.js', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.type('application/javascript').send(VIDA_JS); });
app.get('/magnata-board.js', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.type('application/javascript').send(MONO_JS); });
// Traíra: a pasta traira/ como veio do protótipo (a página, o jogo e a sala, que também roda no navegador no modo de teste #rede)
// folhas de sprite dos soldados do Impérios
app.get(/^\/assets\/soldados\/([a-z]+)\.png$/, (req, res) => {
  const f = path.join(__dirname, 'assets', 'soldados', req.params[0] + '.png');
  if (!fs.existsSync(f)) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400');
  res.sendFile(f);
});
app.get(/^\/traira\/?$/, (_req, res) => res.redirect('/traira/index.html'));
app.get(/^\/traira\/(index\.html|game\/[a-z]+\.js|server\/room\.js)$/, (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'traira', req.params[0]), { cacheControl: false }, err => { if (err && !res.headersSent) res.status(404).end(); });
});
app.get('/health', (_req, res) => res.json({ ok: true, tables: tables.size, players: players.size }));
app.get('/p/:pid', (req, res) => {
  if (/^bot[0-9a-f]{9}$/.test(req.params.pid)) { res.set('Cache-Control', 'public, max-age=86400'); return res.type('image/svg+xml').send(bots.botAvatarSVG(req.params.pid)); }
  const ph = photos.get(req.params.pid);
  if (!ph) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400');
  res.type(ph.type).send(ph.buf);
});
app.get('/:file', (req, res, next) => {
  if (!PUBLIC.has(req.params.file)) return next();
  if (/\.(html|js|css|json)$/.test(req.params.file)) { res.set('Cache-Control', 'no-cache'); return res.sendFile(path.join(__dirname, req.params.file), { cacheControl: false }); }
  res.sendFile(path.join(__dirname, req.params.file), { maxAge: /\.woff2$/.test(req.params.file) ? '30d' : '10m' });
});

const players = new Map(); // token -> { token, pid, name, sockets:Set, tableId }
const tables = new Map();  // id -> mesa
const photos = new Map();  // pid -> { buf, type, v }
const stats = new Map();   // pid -> placar do jogador
const profiles = new Map(); // pid -> { bio, since, treino: {jogo: n}, hist: [{ g, t, w, r, tb }] }
const saves = new Map();   // partidas salvas (Conquista e Magnata): id -> { id, game, name, at, seats, opts, state }
// ---------- amigos (sem banco: cada celular guarda a lista e devolve ao entrar) ----------
const byPid = new Map();     // pid -> jogador
const byEmail = new Map();   // email -> pid
const friendsOf = new Map(); // pid -> Set(pid)
const requests = new Map();  // pid destino -> Map(pid origem -> { name, at })
const waitingEmail = new Map(); // email ainda sem dono -> Map(pid origem -> { name, at })
const removedPairs = new Set();
const pairKey = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
const normEmail = e => { const v = String(e || '').trim().toLowerCase().slice(0, 120); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : ''; };
const fset = pid => { let f = friendsOf.get(pid); if (!f) { f = new Set(); friendsOf.set(pid, f); } return f; };

const clean = (s, max) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const shortId = () => crypto.randomBytes(4).toString('hex');
// id público estável: o mesmo jogador continua com o mesmo id depois que o servidor reinicia
const pidOf = token => crypto.createHash('sha256').update(token).digest('hex').slice(0, 12);
const photoUrl = pid => { if (String(pid).startsWith('bot')) return `/p/${pid}?v=b1`; const p = photos.get(pid); return p ? `/p/${pid}?v=${p.v}` : null; };

// ---------- placar de líderes ----------
const emptyStats = (pid, name) => ({
  pid, name, updated: Date.now(),
  poker: { hands: 0, won: 0, net: 0, best: 0, royal: 0, monster: 0, allinWins: 0 },
  sueca: { hands: 0, games: 0, matches: 0, played: 0, capotes: 0 },
  uno: { rounds: 0, wins: 0, points: 0, titles: 0, multi: 0, stack8: 0 },
  chess: { games: 0, wins: 0, draws: 0, mates: 0, quick: 0 },
  war: { games: 0, wins: 0, conquests: 0, kills: 0 },
  sinuca: { games: 0, wins: 0, balls: 0, eights: 0 },
  mono: { games: 0, wins: 0, bought: 0, rent: 0, best: 0 },
  kart: { races: 0, wins: 0, podiums: 0, best: 0 },
  traira: { games: 0, wins: 0, impWins: 0, kills: 0, tasks: 0, votes: 0 },
  vida: { games: 0, wins: 0, best: 0, kids: 0, juizo: 0 }
});
const activity = e => e.poker.hands + e.sueca.hands + e.uno.rounds + e.chess.games + e.war.games + e.mono.games + (e.sinuca ? e.sinuca.games : 0) + (e.kart ? e.kart.races : 0) + (e.traira ? e.traira.games : 0) + (e.vida ? e.vida.games : 0);

// ---------- liga da semana: pontos somados de todos os jogos ----------
// vitória vale 3, partida jogada vale 1 (pôquer: 0,5 por mão ganha; UNO e Sueca: título/partida vencida vale 3)
const LEAGUE_KEYS = { poker: [[null, 0], ['won', 0.5]], sueca: [['games', 0.3], ['matches', 3]], uno: [['rounds', 0.2], ['titles', 3]], chess: [['games', 1], ['wins', 3]],
  war: [['games', 1], ['wins', 3]], sinuca: [['games', 1], ['wins', 3]], mono: [['games', 1], ['wins', 3]], kart: [['races', 0.5], ['wins', 2]], traira: [['games', 1], ['wins', 3]], vida: [['games', 1], ['wins', 3]] };
const weekKey = (d = new Date()) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = t.getUTCFullYear(); return y + '-S' + String(Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0'); };
let league = { week: weekKey(), pts: {}, last: null };
function leagueRoll() {
  const wk = weekKey();
  if (league.week === wk) return;
  const top = Object.entries(league.pts).map(([pid, x]) => ({ pid, name: x.name, p: Math.round(x.p * 10) / 10 })).filter(x => x.p > 0).sort((a, b) => b.p - a.p).slice(0, 5);
  league = { week: wk, pts: {}, last: top.length ? { week: league.week, top } : league.last };
}
function leagueAdd(pid, name, game, before, after) {
  const keys = LEAGUE_KEYS[game];
  if (!keys) return;
  leagueRoll();
  let p = 0;
  for (const [k, w] of keys) if (k && after[k] > (before[k] || 0)) p += (after[k] - (before[k] || 0)) * w;
  if (!p) return;
  const x = league.pts[pid] = league.pts[pid] || { name, p: 0 };
  x.name = name; x.p += p;
  db.save('league', () => league);
  pushLeagueSoon();
}
const leagueView = () => { leagueRoll(); return { week: league.week, top: Object.entries(league.pts).map(([pid, x]) => ({ pid, name: x.name, p: Math.round(x.p * 10) / 10, photo: photoUrl(pid) })).sort((a, b) => b.p - a.p).slice(0, 10), last: league.last }; };
let leagueTimer = null;
function pushLeagueSoon() { if (leagueTimer) return; leagueTimer = setTimeout(() => { leagueTimer = null; io.emit('league', leagueView()); }, 1500); }

// ---------- partida valendo ranking ----------
// Só conta no ranking (placar, liga e conquistas) quando tem pelo menos 3 crias de verdade na mesa.
// Jogos de 2 (xadrez, sinuca 1x1) contam quando os 2 são gente e tem pelo menos 3 crias online no site.
const onlineHumans = () => { let n = 0; for (const p of byPid.values()) if (p.sockets && p.sockets.size) n++; return n; };
function rankedInfo(table) {
  if (!table || !table.seats) return { ranked: true, humans: 0 };
  const humans = table.seats.filter(p => p && !p.bot).length;
  const two = (table.maxSeats || 0) <= 2;
  const online = onlineHumans();
  const ranked = humans >= 3 || (two && humans >= 2 && online >= 3);
  const why = ranked ? 'Valendo ranking e conquistas' : two ? `Treino: no 1x1 precisa de 3 crias online no site (agora ${online})` : `Treino: precisa de 3 crias de verdade na mesa (agora ${humans})`;
  return { ranked, humans, online, why };
}
// qual contador marca "uma partida terminou" e qual marca "venceu", por jogo
const MATCH_KEY = { sueca: ['played', 'matches'], uno: ['rounds', 'wins'], chess: ['games', 'wins'], war: ['games', 'wins'], sinuca: ['games', 'wins'],
  mono: ['games', 'wins'], kart: ['races', 'wins'], traira: ['games', 'wins'], vida: ['games', 'wins'], poker: ['titles', 'titles'] };
const profOf = pid => { let p = profiles.get(pid); if (!p) { p = { bio: '', since: Date.now(), treino: {}, hist: [] }; profiles.set(pid, p); } return p; };
function saveProfilesSoon() { db.save('profiles', () => Object.fromEntries([...profiles].filter(([, p]) => p.hist.length || p.bio))); }

function addStat(pid, name, game, fn, table) {
  if (String(pid).startsWith('bot')) return; // bot não entra no ranking
  const rk = rankedInfo(table);
  // histórico do perfil (valendo ou treino)
  const mk = MATCH_KEY[game];
  if (mk) {
    const cur = (stats.get(pid) || {})[game] || emptyStats(pid, name)[game];
    const tmp = { ...cur }; try { fn(tmp); } catch { /* */ }
    if ((tmp[mk[0]] || 0) > (cur[mk[0]] || 0) || (game === 'poker' && (tmp.titles || 0) > (cur.titles || 0))) {
      const P = profOf(pid);
      const win = (tmp[mk[1]] || 0) > (cur[mk[1]] || 0);
      P.hist.unshift({ g: game, t: Date.now(), w: win ? 1 : 0, r: rk.ranked ? 1 : 0, tb: table ? String(table.name || '').slice(0, 24) : '' });
      if (P.hist.length > 40) P.hist.length = 40;
      if (!rk.ranked) P.treino[game] = (P.treino[game] || 0) + 1;
      saveProfilesSoon();
    }
  }
  if (!rk.ranked) return; // treino: não mexe no ranking nem nas conquistas
  let e = stats.get(pid);
  if (!e) { e = emptyStats(pid, name); stats.set(pid, e); }
  e.name = name;
  e.updated = Date.now();
  if (!e[game]) e[game] = emptyStats(pid, name)[game];
  const before = { ...e[game] };
  fn(e[game]);
  leagueAdd(pid, name, game, before, e[game]);
  Object.keys(e[game]).forEach(k => { if (!Number.isFinite(e[game][k])) e[game][k] = 0; });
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
    const r = raw.poker || {}, s = raw.sueca || {}, u = raw.uno || {}, c = raw.chess || {}, w = raw.war || {}, m = raw.mono || {}, sn = raw.sinuca || {}, ka = raw.kart || {}, tr = raw.traira || {}, vd = raw.vida || {};
    e.poker = { hands: num(r.hands), won: num(r.won), net: num(r.net, true), best: num(r.best), royal: num(r.royal), monster: num(r.monster), allinWins: num(r.allinWins) };
    e.sueca = { hands: num(s.hands), games: num(s.games), matches: num(s.matches), played: num(s.played), capotes: num(s.capotes) };
    e.uno = { rounds: num(u.rounds), wins: num(u.wins), points: num(u.points), titles: num(u.titles), multi: num(u.multi), stack8: num(u.stack8) };
    e.chess = { games: num(c.games), wins: num(c.wins), draws: num(c.draws), mates: num(c.mates), quick: num(c.quick) };
    e.war = { games: num(w.games), wins: num(w.wins), conquests: num(w.conquests), kills: num(w.kills) };
    e.sinuca = { games: num(sn.games), wins: num(sn.wins), balls: num(sn.balls), eights: num(sn.eights) };
    e.mono = { games: num(m.games), wins: num(m.wins), bought: num(m.bought), rent: num(m.rent), best: num(m.best) };
    e.kart = { races: num(ka.races), wins: num(ka.wins), podiums: num(ka.podiums), best: Math.max(0, Math.min(9999, Number(ka.best) || 0)) };
    e.traira = { games: num(tr.games), wins: num(tr.wins), impWins: num(tr.impWins), kills: num(tr.kills), tasks: num(tr.tasks), votes: num(tr.votes) };
    e.vida = { games: num(vd.games), wins: num(vd.wins), best: num(vd.best, true), kids: num(vd.kids), juizo: num(vd.juizo) };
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
  db.save('stats', () => [...stats.values()].filter(e => activity(e) > 0));
}

// amigos no banco: pares de amizade e emails (para não sumir quando o servidor reinicia)
function saveFriendsSoon() {
  db.save('friends', () => {
    const pairs = new Set();
    for (const [a, set] of friendsOf) for (const b of set) pairs.add(pairKey(a, b));
    return { pairs: [...pairs], emails: [...byEmail.entries()], removed: [...removedPairs] };
  });
}
// carrega tudo do banco ao ligar
(async () => {
  if (!db.on) return;
  const st = await db.load('stats'); if (Array.isArray(st)) mergeBoard(st);
  const fr = await db.load('friends');
  if (fr) {
    (fr.pairs || []).forEach(k => { const [a, b] = String(k).split(':'); if (a && b) { fset(a).add(b); fset(b).add(a); } });
    (fr.emails || []).forEach(([e, pid]) => { if (e && pid) byEmail.set(e, pid); });
    (fr.removed || []).forEach(k => removedPairs.add(k));
  }
  const lg = await db.load('league'); if (lg && lg.week) { league = lg; leagueRoll(); }
  const pf = await db.load('profiles'); if (pf && typeof pf === 'object') Object.entries(pf).forEach(([k, v]) => { if (v && Array.isArray(v.hist)) profiles.set(k, { bio: String(v.bio || '').slice(0, 60), since: v.since || Date.now(), treino: v.treino || {}, hist: v.hist.slice(0, 40) }); });
  const sv = await db.load('saves'); if (sv && typeof sv === 'object') Object.entries(sv).forEach(([k, v]) => saves.set(k, v));
  console.log('[db] carregado do Supabase:', stats.size, 'placares,', friendsOf.size, 'com amigos,', saves.size, 'partidas salvas');
})();

// ---------- mesas ----------
function pushTable(table) {
  const room = io.sockets.adapter.rooms.get('t:' + table.id);
  const rk = room ? rankedInfo(table) : null;
  if (room) {
    for (const sid of room) {
      const s = io.sockets.sockets.get(sid);
      if (s && s.data.token) { const snap = table.snapshot(s.data.token); if (snap && typeof snap === 'object') snap.rank = rk; s.emit('table:state', snap); }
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
  update: table => { pushTable(table); bots.schedule(table, io); },
  log: (table, text) => io.to('t:' + table.id).emit('chat:msg', { system: true, text, t: Date.now() }),
  photo: pid => photoUrl(pid),
  stat: addStat, // cada mesa recebe a sua cópia (tHooks) para o ranking saber de que mesa veio
  // quantos estão só assistindo (na sala da mesa e sem lugar)
  viewers: table => {
    const room = io.sockets.adapter.rooms.get('t:' + table.id);
    if (!room) return 0;
    const toks = new Set();
    for (const sid of room) { const so = io.sockets.sockets.get(sid); if (so && so.data.token && table.seatOf(so.data.token) === -1) toks.add(so.data.token); }
    return toks.size;
  },
  saveDone: id => { if (saves.delete(id)) db.save('saves', () => Object.fromEntries(saves)); },
  // manda só para as abas desse jogador que estão nesta mesa
  emit: (table, pid, ev, data) => { const p = byPid.get(pid); if (p) for (const sid of p.sockets) { const s = io.sockets.sockets.get(sid); if (s && s.rooms.has('t:' + table.id)) s.emit(ev, data); } }
};

function tHooks() { const h = { ...hooks }; h.stat = (pid, name, game, fn) => addStat(pid, name, game, fn, h.table); return h; }

// ---------- DC dos Crias: salas de voz fixas para a galera toda (como um servidor de Discord) ----------
const DC_CHANNELS = [
  { id: 'resenha', name: 'Resenha', ico: '🔊' },
  { id: 'jogatina', name: 'Jogatina', ico: '🎮' },
  { id: 'cinema', name: 'Cinema dos Crias', ico: '🎬' },
  { id: 'reservado', name: 'Cantinho', ico: '🤫' }
];
const DC_MAX = 10; // mais que isso a voz direta (um para um) pesa demais
const dc = new Map(DC_CHANNELS.map(c => [c.id, new Map()])); // canal -> pid -> { sid, name, muted, deaf, at }
const dcOf = pid => { for (const [ch, m] of dc) if (m.has(pid)) return ch; return null; };
// salas criadas pela galera (somem sozinhas depois de 3 min vazias, ou quando o dono exclui)
const DC_ICOS = ['🔊', '🎮', '🎬', '🎵', '⚽', '🍻', '🃏', '🏎️', '📚', '💬', '🎲', '🔥'];
const dcCustom = new Map(); // id -> { id, name, ico, owner, ownerName, empty }
const dcList = () => [...DC_CHANNELS, ...dcCustom.values()];
setInterval(() => {
  let ch = false;
  for (const c of dcCustom.values()) {
    const n = dc.get(c.id).size;
    if (n) c.empty = 0; else if (!c.empty) c.empty = Date.now(); else if (Date.now() - c.empty > 180000) { dcCustom.delete(c.id); dc.delete(c.id); ch = true; }
  }
  if (ch) pushDC();
}, 20000).unref();
function dcView() {
  let online = 0; for (const p of byPid.values()) if (p.sockets && p.sockets.size) online++;
  return { online, channels: dcList().map(({ empty, ...c }) => ({ ...c, members: [...dc.get(c.id)].map(([pid, u]) => ({ pid, name: (byPid.get(pid) || u).name, photo: photoUrl(pid), muted: !!u.muted, deaf: !!u.deaf, live: lives.has(pid), at: u.at })) })) };
}
let dcTimer = null;
function pushDC() { if (dcTimer) return; dcTimer = setTimeout(() => { dcTimer = null; io.emit('dc:list', dcView()); }, 150); }
function voiceLeave(socket, player) {
  for (const [ch, m] of dc) {
    const u = m.get(player.pid);
    if (u && u.sid === socket.id) { m.delete(player.pid); for (const o of m.values()) io.to(o.sid).emit('voice:left', { pid: player.pid }); pushDC(); setTimeout(pushLives, 200); }
  }
}
// transmissão de tela (live): cada um pode transmitir a própria tela; os amigos (e quem está na mesma mesa) assistem
const lives = new Map(); // pid -> { pid, sid, name, at, viewers: Map(pid -> sid) }
function canWatch(viewer, L) {
  if (viewer === L.pid) return false;
  if (fset(L.pid).has(viewer)) return true;
  const ch = dcOf(L.pid); if (ch && dc.get(ch).has(viewer)) return true; // quem está na mesma sala de voz assiste
  const a = byPid.get(viewer), b = byPid.get(L.pid);
  return !!(a && b && a.tableId && a.tableId === b.tableId);
}
function livesFor(pid) { return [...lives.values()].filter(L => canWatch(pid, L)).map(L => ({ pid: L.pid, name: L.name, photo: photoUrl(L.pid), at: L.at, n: L.viewers.size })); }
function pushLives() { pushDC(); pushLivesNow(); }
function pushLivesNow() { for (const p of byPid.values()) if (p.sockets && p.sockets.size) emitTo(p.pid, 'live:list', { lives: livesFor(p.pid), mine: lives.has(p.pid) ? lives.get(p.pid).viewers.size : -1 }); }
function liveStop(pid) { const L = lives.get(pid); if (!L) return; lives.delete(pid); for (const p of byPid.values()) if (p.sockets && p.sockets.size) emitTo(p.pid, 'screen:off', { pid }); pushLives(); }
function screenLeave(socket, player) {
  for (const L of [...lives.values()]) {
    if (L.sid === socket.id) liveStop(L.pid);
    else if (L.viewers.get(player.pid) === socket.id) { L.viewers.delete(player.pid); io.to(L.sid).emit('screen:bye', { from: player.pid }); pushLives(); }
  }
}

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
  pushFriendsSoon(player.pid);
}

function addFriend(player, emailRaw, quiet) {
  const email = normEmail(emailRaw);
  if (!email) return { error: 'Digite um email válido.' };
  if (email === player.email) return { error: 'Esse é o seu próprio email 😄' };
  const to = byEmail.get(email);
  if (!to) {
    // ninguém com esse email ainda: o pedido espera ele entrar no app
    let m = waitingEmail.get(email); if (!m) { m = new Map(); waitingEmail.set(email, m); }
    if (waitingEmail.size > 2000) return { error: 'Tente de novo mais tarde.' };
    m.set(player.pid, { name: player.name, at: Date.now() });
    if (!quiet) pushFriendsSoon(player.pid);
    return { ok: true, status: 'waiting' };
  }
  if (to === player.pid) return { error: 'Esse é o seu próprio email 😄' };
  if (fset(player.pid).has(to) && fset(to).has(player.pid)) return { ok: true, status: 'already', name: (byPid.get(to) || {}).name };
  const mine = requests.get(player.pid);
  if (mine && mine.has(to)) { makeFriends(player.pid, to); emitTo(to, 'friend:accepted', { pid: player.pid, name: player.name }); return { ok: true, status: 'friends', name: (byPid.get(to) || {}).name }; }
  let m = requests.get(to); if (!m) { m = new Map(); requests.set(to, m); }
  const isNew = !m.has(player.pid);
  m.set(player.pid, { name: player.name, at: Date.now() });
  if (isNew && !quiet) emitTo(to, 'friend:request', { pid: player.pid, name: player.name, photo: photoUrl(player.pid) });
  pushFriendsSoon(to); pushFriendsSoon(player.pid);
  return { ok: true, status: 'sent', name: (byPid.get(to) || {}).name };
}

function onlineOf(pid) { const p = byPid.get(pid); return !!(p && p.sockets.size); }
function emitTo(pid, ev, data) { const p = byPid.get(pid); if (p) for (const sid of p.sockets) { const s = io.sockets.sockets.get(sid); if (s) s.emit(ev, data); } }
function friendInfo(pid) {
  const p = byPid.get(pid);
  const on = onlineOf(pid);
  const t = on && p.tableId ? tables.get(p.tableId) : null;
  return {
    pid, name: p ? p.name : null, photo: photoUrl(pid), online: on, lastSeen: p ? p.lastSeen || 0 : 0,
    table: t ? { id: t.id, name: t.name, game: t.game, seated: t.seatOf(p.token) !== -1, playing: t.phase === 'playing', full: t.seatedCount() >= t.maxSeats } : null
  };
}
function sendFriends(pid) {
  const p = byPid.get(pid);
  if (!p || !p.sockets.size) return;
  const inc = requests.get(pid);
  const out = [];
  for (const [to, m] of requests) if (m.has(pid)) { const q = byPid.get(to); out.push({ pid: to, name: q ? q.name : null }); }
  for (const [email, m] of waitingEmail) if (m.has(pid)) out.push({ email });
  emitTo(pid, 'friends', {
    list: [...fset(pid)].map(friendInfo),
    incoming: inc ? [...inc.entries()].map(([from, r]) => ({ pid: from, name: (byPid.get(from) || r).name, photo: photoUrl(from) })) : [],
    outgoing: out,
    email: p.email || ''
  });
}
const friendTimers = new Map();
function pushFriendsSoon(pid) {
  saveFriendsSoon();
  // avisa este jogador e os amigos dele (debounce por jogador)
  const targets = [pid, ...fset(pid)];
  for (const t of targets) {
    if (friendTimers.has(t) || !onlineOf(t)) continue;
    friendTimers.set(t, setTimeout(() => { friendTimers.delete(t); sendFriends(t); }, 400));
  }
}
function makeFriends(a, b) {
  if (a === b) return;
  setTimeout(pushLives, 500);
  removedPairs.delete(pairKey(a, b));
  fset(a).add(b); fset(b).add(a);
  const ra = requests.get(a); if (ra) ra.delete(b);
  const rb = requests.get(b); if (rb) rb.delete(a);
  pushFriendsSoon(a); pushFriendsSoon(b);
}
function claimEmail(player, email) {
  email = normEmail(email);
  if (player.email && player.email !== email && byEmail.get(player.email) === player.pid) byEmail.delete(player.email);
  player.email = email;
  if (!email) return;
  byEmail.set(email, player.pid);
  // pedidos que chegaram antes desse email existir no app
  const w = waitingEmail.get(email);
  if (w) {
    waitingEmail.delete(email);
    for (const [from, r] of w) {
      if (from === player.pid || fset(player.pid).has(from)) continue;
      let m = requests.get(player.pid); if (!m) { m = new Map(); requests.set(player.pid, m); }
      m.set(from, r);
      pushFriendsSoon(from);
    }
  }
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
    setTimeout(() => { if (player) { socket.emit('dc:list', dcView()); pushDC(); } }, 300); // contagem de online muda para todos
    setTimeout(() => { if (player) emitTo(player.pid, 'live:list', { lives: livesFor(player.pid), mine: lives.has(player.pid) ? lives.get(player.pid).viewers.size : -1 }); }, 600);
    let token = clean(data.token, 64);
    if (token.length < 16) token = crypto.randomBytes(16).toString('hex');
    player = players.get(token);
    if (!player) {
      player = { token, pid: pidOf(token), name: '', sockets: new Set(), tableId: null, email: '' };
      players.set(token, player);
    }
    byPid.set(player.pid, player);
    player.name = clean(data.name, 16) || player.name || 'Jogador';
    if (data.email !== undefined) claimEmail(player, data.email);
    if (Array.isArray(data.friends)) {
      for (const f of data.friends.slice(0, 300)) {
        const fp = clean(f, 12);
        if (/^[0-9a-f]{12}$/.test(fp) && fp !== player.pid && !removedPairs.has(pairKey(fp, player.pid))) { fset(player.pid).add(fp); fset(fp).add(player.pid); }
      }
    }
    if (Array.isArray(data.outgoing)) for (const e of data.outgoing.slice(0, 50)) addFriend(player, e, true);
    if (data.photo !== undefined) setPhoto(player.pid, data.photo);
    player.sockets.add(socket.id);
    socket.data.token = token;
    socket.join('lobby');
    mergeBoard(data.board);
    let rejoin = null;
    for (const t of tables.values()) {
      if (t.seatOf(token) !== -1) { rejoin = t.id; t.setConnected(token, true); break; }
    }
    ack({ token, pid: player.pid, rejoin, photo: photoUrl(player.pid), ver: SITE_VER });
    socket.emit('lobby:tables', lobbyList());
    socket.emit('board', boardList());
    socket.emit('league', leagueView());
    const wasOnline = player.sockets.size > 1;
    sendFriends(player.pid);
    if (!wasOnline) { for (const f of fset(player.pid)) emitTo(f, 'friend:online', { pid: player.pid, name: player.name }); pushFriendsSoon(player.pid); }
  });

  socket.on('friend:add', need((ack, data = {}) => ack(addFriend(player, data.email, false))));
  socket.on('friend:respond', need((ack, data = {}) => {
    const from = clean(data.pid, 12);
    const m = requests.get(player.pid);
    if (!m || !m.has(from)) return ack({ error: 'Esse pedido não existe mais.' });
    if (data.accept) { makeFriends(player.pid, from); emitTo(from, 'friend:accepted', { pid: player.pid, name: player.name }); }
    else { m.delete(from); pushFriendsSoon(player.pid); pushFriendsSoon(from); }
    ack({ ok: true });
  }));
  socket.on('friend:remove', need((ack, data = {}) => {
    const f = clean(data.pid, 12);
    fset(player.pid).delete(f); fset(f).delete(player.pid);
    removedPairs.add(pairKey(f, player.pid));
    emitTo(f, 'friend:removed', { pid: player.pid });
    pushFriendsSoon(player.pid); pushFriendsSoon(f);
    ack({ ok: true });
  }));
  socket.on('friend:cancel', need((ack, data = {}) => {
    if (data.pid) { const m = requests.get(clean(data.pid, 12)); if (m) m.delete(player.pid); pushFriendsSoon(clean(data.pid, 12)); }
    if (data.email) { const m = waitingEmail.get(normEmail(data.email)); if (m) m.delete(player.pid); }
    pushFriendsSoon(player.pid);
    ack({ ok: true });
  }));
  socket.on('friend:invite', need((ack, data = {}) => {
    const f = clean(data.pid, 12);
    const t = tableOf();
    if (!t) return ack({ error: 'Entre numa mesa primeiro.' });
    if (!fset(player.pid).has(f)) return ack({ error: 'Vocês não são amigos.' });
    if (!onlineOf(f)) return ack({ error: 'Seu amigo está offline.' });
    emitTo(f, 'friend:invite', { pid: player.pid, name: player.name, photo: photoUrl(player.pid), table: { id: t.id, name: t.name, game: t.game } });
    ack({ ok: true });
  }));

  // perfil público de qualquer cria (o seu ou de quem aparece no ranking)
  socket.on('profile:get', need((ack, data = {}) => {
    const pid = clean(data.pid, 12) || player.pid;
    const e = stats.get(pid), P = profiles.get(pid), q = byPid.get(pid);
    if (!e && !P && !q) return ack({ error: 'Não achei essa cria.' });
    const lg = leagueView().top.findIndex(x => x.pid === pid);
    ack({ pid, name: (q && q.name) || (e && e.name) || 'Cria', photo: photoUrl(pid), online: onlineOf(pid), me: pid === player.pid,
      friend: fset(player.pid).has(pid), bio: P ? P.bio : '', since: P ? P.since : 0, treino: P ? P.treino : {}, hist: P ? P.hist.slice(0, 25) : [],
      stats: e || null, league: lg >= 0 ? lg + 1 : 0 });
  }));

  socket.on('profile', need((ack, data = {}) => {
    player.name = clean(data.name, 16) || player.name;
    if (data.bio !== undefined) { profOf(player.pid).bio = clean(data.bio, 60); saveProfilesSoon(); }
    if (data.photo !== undefined && !setPhoto(player.pid, data.photo)) return ack({ error: 'Foto muito grande ou inválida.' });
    if (data.email !== undefined) {
      const em = normEmail(data.email);
      if (data.email && !em) return ack({ error: 'Esse email não parece válido.' });
      claimEmail(player, em);
    }
    pushFriendsSoon(player.pid);
    for (const t of tables.values()) t.updateProfile(player.token, player.name);
    for (const t of tables.values()) if (t.seatOf(player.token) !== -1) pushTable(t);
    const e = stats.get(player.pid);
    if (e) e.name = player.name;
    pushBoardSoon();
    ack({ ok: true, photo: photoUrl(player.pid) });
  }));

  socket.on('table:create', need((ack, data = {}) => {
    if (tables.size >= 60) return ack({ error: 'Muitas mesas abertas no momento.' });
    // continuar uma partida salva: mesma configuração, cada um volta para o lugar dele
    if (data.resume) {
      const sv = saves.get(String(data.resume));
      if (!sv || !sv.seats.some(x => x && x.pid === player.pid)) return ack({ error: 'Partida salva não encontrada.' });
      const id = shortId(), o = sv.opts;
      const C = sv.game === 'war' ? WarTable : MagnataTable;
      const table = new C({ ...o, id, name: sv.name, hostPid: player.pid }, tHooks());
      table.botLevel = o.botLevel || 'medio';
      table.resume = { state: sv.state, seats: sv.seats };
      table.resumeId = sv.id;
      if (table.hooks && table.hooks !== hooks) table.hooks.table = table;
      if (table.hooks && table.hooks !== hooks) table.hooks.table = table;
    tables.set(id, table);
      // os bots da partida já voltam sentados
      sv.seats.forEach((x, k) => { if (x && x.bot) { const b = bots.makeBot(table); b.name = x.name; table.sit(b, k); } });
      pushLobbySoon();
      return ack({ id });
    }
    const game = ['poker', 'sueca', 'uno', 'chess', 'war', 'mono', 'sinuca', 'kart', 'traira', 'vida'].includes(data.game) ? data.game : 'poker';
    const turnTime = [15, 25, 40, 60].includes(Number(data.turnTime)) ? Number(data.turnTime) : 25;
    const id = shortId();
    const name = clean(data.name, 28) || `Mesa do ${player.name}`;
    let table;
    if (game === 'poker') {
      const sb = Math.max(1, Math.min(10000, Math.floor(Number(data.sb) || 10)));
      const startStack = Math.max(sb * 20, Math.min(1000000, Math.floor(Number(data.startStack) || 2000)));
      const maxSeats = Math.max(2, Math.min(9, Math.floor(Number(data.maxSeats) || 6)));
      const levelMinutes = [0, 5, 10, 15, 20].includes(Number(data.levelMinutes)) ? Number(data.levelMinutes) : 0;
      table = new PokerTable({ id, name, smallBlind: sb, bigBlind: sb * 2, startStack, maxSeats, turnTime, levelMinutes, mode: data.pmode === 'torneio' ? 'torneio' : 'cash', hostPid: player.pid }, tHooks());
    } else if (game === 'chess') {
      table = new ChessTable({ id, name, clock: String(data.clock || '10+0'), hostPid: player.pid }, tHooks());
    } else if (game === 'war') {
      const maxSeats = Math.max(2, Math.min(6, Math.floor(Number(data.maxSeats) || 6)));
      table = new WarTable({ id, name, maxSeats, turnTime: turnTime * 2, mode: data.mode === 'mundo' ? 'mundo' : data.mode === 'gloria' ? 'gloria' : 'objetivos', versao: String(data.versao || 'classico'), hostPid: player.pid }, tHooks());
    } else if (game === 'kart') {
      table = new KartTable({ id, name, track: String(data.track || 'rodizio'), kmode: String(data.kmode || 'corrida'), hostPid: player.pid }, tHooks());
    } else if (game === 'vida') {
      table = new VidaTable({ id, name, maxSeats: Number(data.maxSeats), turnTime: turnTime + 5, mode: String(data.vmode || 'rico'), hostPid: player.pid }, tHooks());
    } else if (game === 'traira') {
      table = new TrairaTable({ id, name, count: Number(data.maxSeats), imps: Number(data.imps), hostPid: player.pid }, tHooks());
    } else if (game === 'sinuca') {
      table = new SinucaTable({ id, name, turnTime: Math.max(25, turnTime + 15), smode: String(data.smode || 'bola8'), hostPid: player.pid }, tHooks());
    } else if (game === 'mono') {
      const maxSeats = Math.max(2, Math.min(6, Math.floor(Number(data.maxSeats) || 6)));
      table = new MagnataTable({ id, name, maxSeats, turnTime: Math.max(60, turnTime * 3), limit: Number(data.limit), board: String(data.board || 'classico'), speed: String(data.speed || 'normal'), hostPid: player.pid }, tHooks());
    } else if (game === 'sueca') {
      table = new SuecaTable({ id, name, turnTime, hostPid: player.pid }, tHooks());
    } else {
      const maxSeats = Math.max(2, Math.min(8, Math.floor(Number(data.maxSeats) || 6)));
      table = new UnoTable({ id, name, maxSeats, turnTime, hostPid: player.pid }, tHooks());
    }
    table.botLevel = ['facil', 'medio', 'dificil'].includes(data.botLevel) ? data.botLevel : 'medio';
    if (table.hooks && table.hooks !== hooks) table.hooks.table = table;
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
    setTimeout(pushLives, 300); // quem entrou na mesma mesa também pode assistir
    pushLobbySoon();
    pushFriendsSoon(player.pid);
    ack({ ok: true, game: table.game });
  }));

  // quem criou a mesa pode apagar: todo mundo volta para o lobby
  socket.on('table:delete', need((ack, data = {}) => {
    const t = tables.get(String(data.id || player.tableId || ''));
    if (!t) return ack({ error: 'Essa mesa não existe mais.' });
    if (t.hostPid !== player.pid) return ack({ error: 'Só quem criou a mesa pode excluir.' });
    const room = io.sockets.adapter.rooms.get('t:' + t.id);
    io.to('t:' + t.id).emit('table:closed', { id: t.id, name: t.name, by: player.name });
    for (const p of players.values()) if (p.tableId === t.id) { p.tableId = null; pushFriendsSoon(p.pid); }
    if (room) for (const sid of [...room]) { const so = io.sockets.sockets.get(sid); if (so) so.leave('t:' + t.id); }
    try { t.destroy(); } catch { /* */ }
    tables.delete(t.id);
    pushLobbySoon();
    ack({ ok: true });
  }));

  socket.on('table:leave', need(ack => { leaveTable(socket, player); ack({ ok: true }); }));

  socket.on('table:sit', need((ack, data = {}) => {
    const t = tableOf(); if (!t) return ack({ error: 'Entre numa mesa primeiro.' });
    if (Number.isInteger(data.color)) player.cpref = data.color;
    const err = t.sit(player, data.seat == null ? null : Number(data.seat));
    ack(err ? { error: err } : { ok: true });
  }));

  // cor que a pessoa quer jogar (vale para a mesa atual e fica guardada para as próximas)
  socket.on('table:color', need((ack, data = {}) => {
    const c = Number(data.color);
    player.cpref = Number.isInteger(c) ? c : null;
    const t = tableOf();
    if (!t || typeof t.setColor !== 'function') return ack({ ok: true });
    const err = t.setColor(player.token, c);
    ack(err ? { error: err } : { ok: true });
  }));

  socket.on('table:stand', need(ack => { const t = tableOf(); if (t) t.stand(player.token); ack({ ok: true }); }));

  socket.on('table:action', need((ack, data = {}) => {
    const t = tableOf(); if (!t) return ack({ error: 'Mesa não encontrada.' });
    if (t.paused) return ack({ error: 'O jogo está pausado. Toque em ▶ Continuar.' });
    let err;
    if (t.game === 'poker') err = t.act(player.token, String(data.type), Number(data.amount) || 0);
    else if (t.game === 'sueca') err = t.play(player.token, String(data.card));
    else if (t.game === 'chess') err = t.act(player.token, String(data.type), { from: data.from, to: data.to, promotion: data.promotion });
    else if (t.game === 'war') err = t.act(player.token, String(data.type), { t: data.t, t2: data.t2, n: data.n, u: data.u, c: typeof data.c === 'string' ? data.c : undefined, from: data.from, to: data.to, cards: Array.isArray(data.cards) ? data.cards.slice(0, 4) : undefined, tacs: Array.isArray(data.tacs) ? data.tacs.slice(0, 2) : undefined, loot: !!data.loot, alt: !!data.alt, k: data.k, v: typeof data.v === 'string' ? data.v : undefined });
    else if (t.game === 'kart') err = t.act(player.token, String(data.type), { char: data.char, kart: data.kart, color: data.color, track: data.track, kmode: data.kmode, id: data.id, race: data.race, time: data.time });
    else if (t.game === 'vida') err = t.act(player.token, String(data.type), { opt: data.opt, choice: data.choice, nums: Array.isArray(data.nums) ? data.nums.slice(0, 2) : [] });
    else if (t.game === 'traira') err = t.act(player.token, String(data.type), { color: data.color, skin: data.skin, hat: data.hat, face: data.face });
    else if (t.game === 'sinuca') err = t.act(player.token, String(data.type), { x: data.x, y: data.y, dx: data.dx, dy: data.dy, p: data.p, spin: data.spin });
    else if (t.game === 'mono') err = t.act(player.token, String(data.type), { i: data.i, to: data.to, give: Array.isArray(data.give) ? data.give.slice(0, 28) : [], get: Array.isArray(data.get) ? data.get.slice(0, 28) : [], cashGive: data.cashGive, cashGet: data.cashGet, amt: data.amt, msg: typeof data.msg === 'string' ? data.msg.slice(0, 60) : '' });
    else err = t.act(player.token, String(data.type), { card: data.card, cards: Array.isArray(data.cards) ? data.cards.slice(0, 10) : undefined, color: data.color });
    ack(err ? { error: err } : { ok: true });
  }));

  // mira da Sinuca ao vivo: o adversário vê o taco mexendo (não guarda estado, só repassa)
  socket.on('table:aim', (data = {}) => {
    if (!player || !player.tableId) return;
    const t = tables.get(player.tableId);
    if (!t || t.game !== 'sinuca') return;
    const now = Date.now();
    if (now - (socket._aimAt || 0) < 60) return;
    socket._aimAt = now;
    const a = { dx: Number(data.dx) || 0, dy: Number(data.dy) || 0, p: Math.max(0, Math.min(1, Number(data.p) || 0)), x: Number(data.x), y: Number(data.y) };
    const seat = t.setAim(player.token, a);
    if (seat === false) return;
    socket.to('t:' + t.id).emit('table:aim', { seat, ...a });
  });

  // Kart: posições ao vivo (s) e eventos de item (e). O servidor só confere e repassa para a sala.
  const kartRelay = (kind, limit) => (data = {}) => {
    if (!player || !player.tableId) return;
    const t = tables.get(player.tableId);
    if (!t || t.game !== 'kart' || t.phase !== 'racing' || t.seatOf(player.token) === -1) return;
    // limite: posições até 25 por segundo, eventos até 30 por segundo
    const now = Date.now(), key = '_k' + kind, b = socket[key] || (socket[key] = { t: now, n: 0 });
    if (now - b.t > 1000) { b.t = now; b.n = 0; }
    if (++b.n > limit) return;
    if (!data || typeof data !== 'object' || Number(data.r) !== t.race) return;
    let size = 0; try { size = JSON.stringify(data).length; } catch (e) { return; }
    if (size > 3000) return;
    if (kind === 's' && Array.isArray(data.k)) data.k = data.k.slice(0, 8).filter(a => Array.isArray(a) && t.canControl(player.token, String(a[0])));
    if (kind === 's') data.k.forEach(a => t.track_(String(a[0]), Number(a[10])));
    if (kind === 'e' && data.id != null && !t.canControl(player.token, String(data.id))) return;
    if (kind === 's') socket.to('t:' + t.id).volatile.emit('kart:s', data); else socket.to('t:' + t.id).emit('kart:e', data);
  };
  socket.on('kart:s', kartRelay('s', 25));
  socket.on('kart:e', kartRelay('e', 30));

  // Traíra: comandos do jogo (andar, usar, votar…) sem confirmação; a sala do jogo confere cada um
  socket.on('traira:a', (data = {}) => {
    if (!player || !player.tableId) return;
    const t = tables.get(player.tableId);
    if (!t || t.game !== 'traira') return;
    const now = Date.now(), b = socket._ta || (socket._ta = { t: now, n: 0 });
    if (now - b.t > 1000) { b.t = now; b.n = 0; }
    if (++b.n > 60) return;
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
    let size = 0; try { size = JSON.stringify(data).length; } catch (e) { return; }
    if (size > 600) return;
    t.input(player.token, data);
  });

  socket.on('table:botlevel', need((ack, data = {}) => {
    const t = tableOf();
    if (!t) return ack({ error: 'Entre numa mesa primeiro.' });
    if (!t.isHost(player.token)) return ack({ error: 'Só o anfitrião pode mudar o nível dos bots.' });
    if (!['facil', 'medio', 'dificil'].includes(data.level)) return ack({ error: 'Nível inválido.' });
    t.botLevel = data.level;
    t.log(`🎚️ Bots agora no nível ${{ facil: 'fácil', medio: 'médio', dificil: 'difícil' }[data.level]}.`);
    t.update();
    pushLobbySoon();
    ack({ ok: true });
  }));

  socket.on('table:bot', need((ack, data = {}) => {
    const t = tableOf();
    if (!t) return ack({ error: 'Entre numa mesa primeiro.' });
    if (!t.isHost(player.token)) return ack({ error: 'Só o anfitrião (sentado) pode chamar ou tirar bots.' });
    if (data.action === 'remove') {
      let i = Number.isInteger(data.seat) ? data.seat : -1;
      if (i < 0 || !t.seats[i] || !t.seats[i].bot) for (let k = t.maxSeats - 1; k >= 0; k--) if (t.seats[k] && t.seats[k].bot) { i = k; break; }
      if (i < 0 || !t.seats[i] || !t.seats[i].bot) return ack({ error: 'Não há bots na mesa.' });
      t.stand(t.seats[i].token);
      pushLobbySoon();
      return ack({ ok: true });
    }
    if (t.seatedCount() >= t.maxSeats) return ack({ error: 'A mesa está cheia.' });
    const b = bots.makeBot(t);
    const err = t.sit(b, Number.isInteger(data.seat) ? data.seat : null);
    if (err) return ack({ error: err });
    pushLobbySoon();
    ack({ ok: true });
  }));
  socket.on('table:save', need(ack => {
    const t = tableOf();
    if (!t || !['war', 'mono'].includes(t.game)) return ack({ error: 'Só dá para salvar Conquista e Magnata.' });
    if (!t.isHost(player.token)) return ack({ error: 'Só o anfitrião pode salvar a partida.' });
    if (t.phase !== 'playing') return ack({ error: 'A partida ainda não começou.' });
    const why = t.canSave && t.canSave();
    if (why) return ack({ error: why });
    const { state, seats } = t.saveState();
    const id = t.resumeId || shortId();
    const opts = { maxSeats: t.maxSeats, turnTime: t.turnTime, botLevel: t.botLevel, versao: t.versao, mode: t.mode, board: t.board, limit: t.limit, speed: t.speed };
    saves.set(id, { id, game: t.game, name: t.name, at: Date.now(), round: t.round || 0, seats, opts, state });
    // guarda as 30 mais recentes
    [...saves.values()].sort((a, b) => b.at - a.at).slice(30).forEach(x => saves.delete(x.id));
    db.save('saves', () => Object.fromEntries(saves));
    t.resumeId = id;
    t.log(`💾 ${player.name} salvou a partida. Dá para continuar outro dia em "Continuar partida salva".`);
    t.update();
    ack({ ok: true, id, persist: db.on });
  }));
  socket.on('saves:list', need(ack => {
    ack({ list: [...saves.values()].filter(x => x.seats.some(p => p && p.pid === player.pid)).sort((a, b) => b.at - a.at)
      .map(x => ({ id: x.id, game: x.game, name: x.name, at: x.at, round: x.round, versao: x.opts.versao, board: x.opts.board, players: x.seats.filter(Boolean).map(p => p.name) })), persist: db.on });
  }));
  socket.on('saves:delete', need((ack, data = {}) => {
    const x = saves.get(String(data.id));
    if (!x || !x.seats.some(p => p && p.pid === player.pid)) return ack({ error: 'Não encontrada.' });
    saves.delete(x.id); db.save('saves', () => Object.fromEntries(saves)); ack({ ok: true });
  }));
  socket.on('table:start', need(ack => { const t = tableOf(); const err = t ? t.start(player.token) : 'Mesa não encontrada.'; ack(err ? { error: err } : { ok: true }); }));
  socket.on('table:pause', need((ack, data = {}) => { const t = tableOf(); const err = t && t.pause ? t.pause(player.token, !!data.value) : 'Não dá para pausar este jogo.'; ack(err ? { error: err } : { ok: true }); }));
  socket.on('table:sitout', need((ack, data = {}) => { const t = tableOf(); if (t && t.setSitOut) t.setSitOut(player.token, !!data.value); ack({ ok: true }); }));
  socket.on('table:rebuy', need(ack => { const t = tableOf(); const err = t && t.rebuy ? t.rebuy(player.token) : 'Mesa não encontrada.'; ack(err ? { error: err } : { ok: true }); }));
  socket.on('table:show', need(ack => { const t = tableOf(); if (t && t.showCards) t.showCards(player.token); ack({ ok: true }); }));

  socket.on('chat', need((ack, data = {}) => {
    const text = clean(data.text, 200);
    if (!text || !player.tableId) return ack({ ok: false });
    io.to('t:' + player.tableId).emit('chat:msg', { pid: player.pid, name: player.name, photo: photoUrl(player.pid), text, t: Date.now() });
    ack({ ok: true });
  }));

  socket.on('dc:get', (d, ack) => { if (typeof ack === 'function') ack(dcView()); else socket.emit('dc:list', dcView()); });
  socket.on('dc:join', need((ack, data = {}) => {
    const m = dc.get(String(data.ch || ''));
    if (!m) return ack({ error: 'Essa sala não existe.' });
    if (m.size >= DC_MAX && !m.has(player.pid)) return ack({ error: `A sala está cheia (${DC_MAX} pessoas).` });
    voiceLeave(socket, player);
    for (const mm of dc.values()) mm.delete(player.pid); // estava em outro aparelho? sai de lá
    socket.emit('voice:peers', { peers: [...m.keys()] });
    m.set(player.pid, { sid: socket.id, name: player.name, muted: !!data.muted, deaf: !!data.deaf, at: Date.now() });
    pushDC(); setTimeout(pushLives, 200);
    ack({ ok: true });
  }));
  socket.on('dc:create', need((ack, data = {}) => {
    const name = clean(data.name, 24);
    if (!name) return ack({ error: 'Dá um nome para a sala.' });
    if (dcList().some(c => c.name.toLowerCase() === name.toLowerCase())) return ack({ error: 'Já tem uma sala com esse nome.' });
    if (dcCustom.size >= 16) return ack({ error: 'Já tem salas demais abertas. Entra numa delas!' });
    if ([...dcCustom.values()].filter(c => c.owner === player.pid).length >= 3) return ack({ error: 'Você já tem 3 salas abertas. Exclua uma antes.' });
    const id = 'u' + Math.random().toString(36).slice(2, 8);
    dcCustom.set(id, { id, name, ico: DC_ICOS.includes(data.ico) ? data.ico : '🔊', owner: player.pid, ownerName: player.name, custom: true, empty: 0 });
    dc.set(id, new Map());
    pushDC();
    ack({ ok: true, id });
  }));
  socket.on('dc:delete', need((ack, data = {}) => {
    const c = dcCustom.get(String(data.ch || ''));
    if (!c) return ack({ error: 'Essa sala não existe mais.' });
    if (c.owner !== player.pid) return ack({ error: 'Só quem criou a sala pode excluir.' });
    for (const [pid, u] of dc.get(c.id)) { io.to(u.sid).emit('dc:closed', { name: c.name }); }
    dc.delete(c.id); dcCustom.delete(c.id);
    pushDC(); setTimeout(pushLives, 200);
    ack({ ok: true });
  }));
  socket.on('dc:state', (data = {}) => {
    const ch = player && dcOf(player.pid); if (!ch) return;
    const u = dc.get(ch).get(player.pid); if (u.sid !== socket.id) return;
    u.muted = !!data.muted; u.deaf = !!data.deaf; pushDC();
  });
  socket.on('screen:start', need(ack => {
    lives.set(player.pid, { pid: player.pid, sid: socket.id, name: player.name, at: Date.now(), viewers: new Map() });
    for (const p of byPid.values()) if (p.sockets && p.sockets.size && canWatch(p.pid, lives.get(player.pid))) emitTo(p.pid, 'screen:on', { pid: player.pid, name: player.name });
    pushLives();
    ack({ ok: true });
  }));
  socket.on('screen:stop', () => { const L = player && lives.get(player.pid); if (L && L.sid === socket.id) liveStop(player.pid); });
  socket.on('screen:want', (d = {}) => {
    const L = player && lives.get(String(d.live || ''));
    if (!L || !canWatch(player.pid, L)) return;
    L.viewers.set(player.pid, socket.id);
    io.to(L.sid).emit('screen:want', { from: player.pid });
    pushLives();
  });
  socket.on('screen:bye', (d = {}) => {
    const L = player && lives.get(String(d.live || ''));
    if (L && L.viewers.get(player.pid) === socket.id) { L.viewers.delete(player.pid); io.to(L.sid).emit('screen:bye', { from: player.pid }); pushLives(); }
  });
  socket.on('screen:signal', (data = {}) => {
    if (!player) return;
    const raw = JSON.stringify(data.data || {}); if (raw.length > 20000) return;
    const mine = lives.get(player.pid);
    if (mine && mine.sid === socket.id) { const to = mine.viewers.get(String(data.to || '')); if (to) io.to(to).emit('screen:signal', { from: player.pid, data: data.data }); return; }
    const L = lives.get(String(data.to || ''));
    if (L && L.viewers.get(player.pid) === socket.id) io.to(L.sid).emit('screen:signal', { from: player.pid, data: data.data });
  });
  socket.on('voice:leave', () => { if (player) voiceLeave(socket, player); });
  socket.on('voice:signal', (data = {}) => {
    const ch = player && dcOf(player.pid); if (!ch) return;
    const m = dc.get(ch), u = m.get(String(data.to || ''));
    if (!u || m.get(player.pid).sid !== socket.id) return;
    const raw = JSON.stringify(data.data || {}); if (raw.length > 20000) return;
    io.to(u.sid).emit('voice:signal', { from: player.pid, data: data.data });
  });

  socket.on('react', need((ack, data = {}) => {
    // frase rápida ("Vai cair!", "Blefe!"): balão para todos e vai para o chat
    const phrase = clean(data.phrase, 40);
    if (phrase && player.tableId) {
      const now = Date.now();
      if (player.lastPhrase && now - player.lastPhrase < 1500) return ack({ ok: false });
      player.lastPhrase = now;
      io.to('t:' + player.tableId).emit('phrase', { pid: player.pid, name: player.name, text: phrase });
      io.to('t:' + player.tableId).emit('chat:msg', { pid: player.pid, name: player.name, photo: photoUrl(player.pid), text: '💬 ' + phrase, t: now });
      return ack({ ok: true });
    }
    const emoji = clean(data.emoji, 8);
    if (!emoji || !player.tableId) return ack({ ok: false });
    io.to('t:' + player.tableId).emit('react', { pid: player.pid, emoji });
    ack({ ok: true });
  }));

  socket.on('disconnect', () => {
    if (!player) return;
    voiceLeave(socket, player);
    screenLeave(socket, player);
    pushDC();
    player.sockets.delete(socket.id);
    if (player.sockets.size === 0) {
      player.lastSeen = Date.now();
      pushFriendsSoon(player.pid);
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
    const empty = !t.seats.some(p => p && !p.bot) && (!room || room.size === 0);
    if (!empty) t.noHumansSince = 0; else if (!t.noHumansSince) t.noHumansSince = Date.now();
    // mesa só com bots (ou vazia) e ninguém olhando: some depois de 3 minutos
    if (empty && Date.now() - Math.max(t.noHumansSince, t.seats.some(Boolean) ? 0 : t.lastActivity) > 3 * 60 * 1000) {
      t.destroy();
      tables.delete(id);
      pushLobbySoon();
    }
  }
}, 30000);

server.listen(PORT, () => console.log(`Mesa dos Crias rodando em http://localhost:${PORT}`));
