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
const { FutTable } = require('./futebol');
const FE = require('./fut-engine');
const bots = require('./bots');
const db = require('./db');
const { MagnataTable } = require('./magnata');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 45000 /* v238: servidor ocupado por alguns segundos não derruba mais a mesa inteira (era 20 s) */, maxHttpBufferSize: 4e6, perMessageDeflate: { threshold: 1024 } }); // compressão das mensagens (v135: banda do Render grátis é 5 GB/mês) // fotos e GIFs do chat do DC

// arquivos do site (lista fechada: o código do servidor não é servido)
// versão do site: muda a cada deploy (o servidor reinicia), e quem está com a página aberta é avisado
const SITE_VER = (process.env.RENDER_GIT_COMMIT || String(Date.now())).slice(0, 12);
const PUBLIC = new Set(['chess-analysis.js', 'chess-puzzles.js', 'kart.html', 'kart-view.js', 'traira-view.js', 'vida-view.js', 'kart-three.js', 'kenney-racing.json', 'LICENSE-kenney.txt', 'index.html', 'style.css', 'app.js', 'stage.js', 'poker-view.js', 'sueca-view.js', 'uno-view.js',
  'chess-view.js', 'war-view.js', 'war-map.js', 'war-map-antigo.js', 'war-map-mundao.js', 'war-3d.js', 'mono-3d.js', 'imperios-fx.js', 'imperios-art.js', 'imperios-ui.js', 'imperios-coach.js', 'soldado-animado.js', 'soldados.json', 'cartas.json', 'magnata-view.js', 'sinuca-view.js', 'three-lite.js', 'cards.js', 'sound.js', 'themes.js', 'tips.js', 'mastery.js', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'sw.js', 'voice.js', 'screen.js', 'scenes.js', 'dc-chat.js', 'fut-view.js', 'fut-pitch.js', 'fut-tv.js', 'fut-3d.js', 'fut-three.js', 'fut-pl.glb', 'fut-gk.glb', 'fut-anim3.json', 'fut-pl2.glb', 'fut-pl3.glb', 'fut-sh.glb', 'fut-anim4.json', 'fut-anim5.json', 'fut-anim6.json', 'fut-anim7.json', 'fut-anim8.json', 'fut-pl4.glb', 'fut-gk2.glb', 'fut-grass.jpg', 'fut-grassn.jpg', 'manifest.webmanifest',
  'font-outfit-400.woff2', 'font-outfit-600.woff2', 'font-outfit-700.woff2', 'font-outfit-800.woff2', 'font-outfit-900.woff2', 'font-playfair-900.woff2']);
const zCache = new Map();
function sendZ(req, res, key, get) {
  let e = zCache.get(key);
  if (!e) { const txt = Buffer.from(get(), 'utf8'); e = { txt, gz: require('zlib').gzipSync(txt, { level: 9 }), tag: '"' + SITE_VER + '-' + txt.length + '"' }; zCache.set(key, e); }
  res.set('ETag', e.tag); res.set('Vary', 'Accept-Encoding');
  if (req.headers['if-none-match'] === e.tag) return res.status(304).end();
  if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) { res.set('Content-Encoding', 'gzip'); return res.send(e.gz); }
  res.send(e.txt);
}
app.get('/ver', (_req, res) => { res.set('Cache-Control', 'no-store'); res.type('text/plain').send(SITE_VER); });
// cada versão do site pede os arquivos com ?v=<versão>: depois de um deploy ninguém fica com arquivo velho
// (acaba o Ctrl+Shift+R). Os imports entre módulos também ganham a versão.
const VQ = '?v=' + SITE_VER, verCache = new Map();
function withVer(file) {
  if (verCache.has(file)) return verCache.get(file);
  let txt = require('fs').readFileSync(path.join(__dirname, file), 'utf8');
  if (/\.js$/.test(file)) {
    txt = txt.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])\.\/([\w.-]+\.js)\2/g, (m, a, q, f) => `${a}${q}./${f}${VQ}${q}`)
      .replace(/([\w-]+\.html\?[\w=&]*?)\bv=\d+/g, (m, a) => `${a}v=${SITE_VER}`);
  } else txt = txt.replace(/((?:src|href)=")(\/?[\w.-]+\.(?:js|css))"/g, `$1$2${VQ}"`);
  verCache.set(file, txt);
  return txt;
}
app.get('/', (req, res) => { res.set('Cache-Control', 'no-cache'); res.type('html'); sendZ(req, res, 'v:index.html', () => withVer('index.html')); });
// o tabuleiro do Magnata vem direto das regras do servidor (uma fonte só)
const MONO_JS = `export const BOARDS = ${JSON.stringify(require('./magnata-boards').BOARDS)};\n`;
// a física da Sinuca é a mesma no servidor e no navegador (vira módulo ES aqui)
const SINUCA_JS = `const module = { exports: {} };\n${fs.readFileSync(path.join(__dirname, 'sinuca-phys.js'), 'utf8')}\nexport const PH = module.exports;\n`;
// v138: os 16 atributos do Treinador (mesmo cálculo no servidor e no navegador)
const FUTATTR_JS = `const __fa = (() => { const module = { exports: {} };\n${fs.readFileSync(path.join(__dirname, 'fut-attr.js'), 'utf8')}\nreturn module.exports; })();\nexport const { A16, A16_GRP, A16_TIP, KEY_BY_POS, a16, stars } = __fa;\n`;
app.get('/fut-attr.js', (req, res) => { res.set('Cache-Control', req.query.v === SITE_VER ? 'public, max-age=31536000, immutable' : 'no-cache'); res.type('application/javascript'); sendZ(req, res, 'x:fut-attr.js', () => FUTATTR_JS); });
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
// ---------- erros que aconteceram na tela da galera ----------
// cada erro igual vira uma linha só com contador; guarda 150 no Supabase. Lista: /erros (com ?k=ERROS_KEY se essa chave existir no Render)
const errLog = new Map(); // chave -> { msg, src, line, col, stack, n, first, last, who:Set, games:Set, ua, ver }
const errSave = () => db.save('errors', () => [...errLog.values()].map(e => ({ ...e, who: [...e.who].slice(0, 8), games: [...e.games] })));
function addErr(e, name) {
  const msg = String(e.msg || '').slice(0, 300); if (!msg) return;
  const src = String(e.src || '').replace(/^https?:\/\/[^/]+/, '').replace(/\?v=\w+/, '').slice(0, 120);
  const k = msg + '|' + src + '|' + (e.line | 0);
  let x = errLog.get(k);
  if (!x) { x = { msg, src, line: e.line | 0, col: e.col | 0, stack: String(e.stack || '').slice(0, 1500), n: 0, first: Date.now(), who: new Set(), games: new Set(), ua: '', ver: '' }; errLog.set(k, x); }
  x.n++; x.last = Date.now(); x.who.add(name); if (e.game) x.games.add(String(e.game).slice(0, 20)); x.ua = String(e.ua || '').slice(0, 160); x.ver = String(e.ver || '').slice(0, 14);
  if (errLog.size > 150) { const old = [...errLog.entries()].sort((a, b) => a[1].last - b[1].last)[0]; errLog.delete(old[0]); }
  errSave();
}
app.get('/erros', (req, res) => {
  if (process.env.ERROS_KEY && req.query.k !== process.env.ERROS_KEY) return res.status(403).send('Precisa da chave: /erros?k=...');
  if (req.query.limpar === '1') { errLog.clear(); errSave(); return res.redirect('/erros' + (req.query.k ? '?k=' + encodeURIComponent(req.query.k) : '')); }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const L = [...errLog.values()].sort((a, b) => b.last - a.last);
  const when = t => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const txt = L.map(e => `[${e.n}x] ${e.msg}\n  em ${e.src}:${e.line}:${e.col} · jogo: ${[...e.games].join(', ')} · quem: ${[...e.who].join(', ')} · última: ${when(e.last)} · versão ${e.ver}\n  ${e.ua}\n  ${e.stack.split('\n').slice(0, 6).join('\n  ')}`).join('\n\n');
  res.set('Cache-Control', 'no-store').type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Erros · Mesa dos Crias</title>
<style>body{font:14px system-ui;background:#14121a;color:#eee;margin:0;padding:16px}h1{font-size:20px}button,a.b{background:#5865f2;color:#fff;border:0;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-block;margin:0 6px 12px 0}a.b.r{background:#a33}.e{background:#1f1c28;border:1px solid #333;border-radius:12px;padding:10px 12px;margin:8px 0}.e b{color:#ffb4a8}.e small{color:#aab;display:block;margin-top:4px}pre{white-space:pre-wrap;color:#9ab;font-size:12px;margin:6px 0 0}</style>
<p>🖥️ Servidor no ar há <b>${Math.round(process.uptime() / 60)} min</b> · memória ${Math.round(process.memoryUsage().rss / 1048576)} MB de 512 · maior travada no último minuto: ${(lagMax() / 1000).toFixed(1)} s${boots.length ? '<br>Últimas vezes que ligou: ' + boots.slice(0, 8).map((b, i) => esc(when(b.t)) + (i && !b.off ? ' (caiu sem avisar)' : '')).join(' · ') : ''}</p>
<h1>🐞 Erros na tela da galera (${L.length})</h1><p>Toque em <b>Copiar tudo</b> e cole na conversa com o Claude.</p>
<button onclick="navigator.clipboard.writeText(document.getElementById('t').value).then(()=>this.textContent='Copiado ✅')">📋 Copiar tudo</button><a class="b r" href="?limpar=1${req.query.k ? '&k=' + encodeURIComponent(req.query.k) : ''}" onclick="return confirm('Apagar a lista?')">Limpar lista</a>
<textarea id="t" hidden>${esc(txt)}</textarea>
${L.map(e => `<div class="e"><b>${e.n}× ${esc(e.msg)}</b><small>${esc(e.src)}:${e.line} · ${esc([...e.games].join(', '))} · ${esc([...e.who].join(', '))} · ${when(e.last)}</small>${e.stack ? `<pre>${esc(e.stack.split('\n').slice(0, 6).join('\n'))}</pre>` : ''}</div>`).join('') || '<p>Nenhum erro registrado. 🎉</p>'}`);
});
// v238: erro inesperado no servidor vai para a lista de /erros e o servidor continua no ar (antes o processo caía e levava todas as mesas)
function srvErr(where, e) { try { console.error('[' + where + ']', e); addErr({ msg: '[servidor] ' + (e && e.message || e), src: where, stack: e && e.stack, ver: SITE_VER }, 'servidor'); } catch { /* */ } }
process.on('uncaughtException', e => { if (e && (e.code === 'EADDRINUSE' || e.code === 'EACCES') && e.syscall === 'listen') { console.error(e); process.exit(1); } srvErr('processo', e); });
process.on('unhandledRejection', e => srvErr('promessa', e));
// saúde: há quanto tempo está no ar, memória e a maior travada do último minuto (o plano grátis tem pouco processador)
let boots = [], lagNow = 0, lagLast = 0, lagAt = Date.now();
setInterval(() => { const n = Date.now(); lagNow = Math.max(lagNow, n - lagAt - 500); lagAt = n; }, 500).unref();
setInterval(() => { lagLast = lagNow; lagNow = 0; }, 60000).unref();
const lagMax = () => Math.max(0, lagNow, lagLast);
app.get('/health', (_req, res) => res.json({ ok: true, tables: tables.size, players: players.size, up: Math.round(process.uptime()), mem: Math.round(process.memoryUsage().rss / 1048576), lag: lagMax() }));
app.get('/p/:pid', (req, res) => {
  if (/^bot[0-9a-f]{9}$/.test(req.params.pid)) { res.set('Cache-Control', 'public, max-age=86400'); return res.type('image/svg+xml').send(bots.botAvatarSVG(req.params.pid)); }
  const ph = photos.get(req.params.pid);
  if (!ph) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400');
  res.type(ph.type).send(ph.buf);
});
app.get('/:file', (req, res, next) => {
  if (!PUBLIC.has(req.params.file)) return next();
  // v135: arquivos com a versão do site (?v=) ficam guardados no navegador até o próximo deploy, e texto vai comprimido (gzip)
  const vok = req.query.v === SITE_VER, f = req.params.file;
  if (/\.(html|js)$/.test(f) && !/^(kart-three|three-lite|fut-three)\.js$/.test(f)) { res.set('Cache-Control', vok ? 'public, max-age=31536000, immutable' : 'no-cache'); res.type(f.endsWith('.js') ? 'application/javascript' : 'html'); return sendZ(req, res, 'v:' + f, () => withVer(f)); }
  if (/\.(html|js|css|json)$/.test(f)) { res.set('Cache-Control', vok ? 'public, max-age=31536000, immutable' : 'no-cache'); res.type(path.extname(f)); return sendZ(req, res, 'f:' + f, () => fs.readFileSync(path.join(__dirname, f), 'utf8')); }
  res.sendFile(path.join(__dirname, req.params.file), { maxAge: /\.woff2$/.test(req.params.file) ? '30d' : '10m' });
});

const players = new Map(); // token -> { token, pid, name, sockets:Set, tableId }
const tables = new Map();  // id -> mesa
const photos = new Map();  // pid -> { buf, type, v }
const stats = new Map();   // pid -> placar do jogador
const profiles = new Map(); // pid -> { bio, since, treino: {jogo: n}, hist: [{ g, t, w, r, tb }] }
const futWorlds = new Map(); let futList = []; const futSnapT = new Map(); // última fotografia de cada mundo
const FUT_GAP = 3 * 60000; // Supabase grátis tem pouco IO de disco: cada carreira (~3 MB) é gravada no máximo a cada 3 min (ou no fim de cada rodada)
const saves = new Map();   // partidas salvas (Conquista e Magnata): id -> { id, game, name, at, seats, opts, state }
// ---------- amigos (sem banco: cada celular guarda a lista e devolve ao entrar) ----------
const byPid = new Map();     // pid -> jogador
const byEmail = new Map();   // email -> pid
const friendsOf = new Map(); // pid -> Set(pid)
const requests = new Map();  // pid destino -> Map(pid origem -> { name, at })
const logins = new Map(); // email -> { salt, hash, token }  (login com email e senha)
const hashPw = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
function saveLoginsSoon() { db.save('logins', () => Object.fromEntries(logins)); }
const loginFails = new Map(); // email -> { n, until } (trava 10 min depois de 8 erros)
const linkCodes = new Map(); // código de 6 letras -> { token, exp } (ligar outro aparelho)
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

// ---------- temporada do mês: o ranking zera todo mês; o campeão ganha coroa e vai pro Hall da Fama ----------
const monthKey = (d = new Date()) => { const [m, y] = d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', month: '2-digit', year: 'numeric' }).split('/'); return `${y}-${m}`; };
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const monthName = k => { const [y, m] = k.split('-'); return `${MONTHS[+m - 1]} ${y}`; };
let season = { month: monthKey(), base: {}, pts: {} };
let hall = []; // [{ month, top: [{ pid, name, p }] }]
function seasonRoll() {
  const mk = monthKey();
  if (season.month === mk) return;
  const top = Object.entries(season.pts).map(([pid, x]) => ({ pid, name: x.name, p: Math.round(x.p * 10) / 10 })).filter(x => x.p > 0).sort((a, b) => b.p - a.p).slice(0, 3);
  if (top.length && !hall.some(h => h.month === season.month)) { hall.unshift({ month: season.month, top }); db.save('hall', () => hall); }
  season = { month: mk, base: {}, pts: {} };
  db.save('season', () => season);
}
const crownsOf = pid => hall.filter(h => h.top[0] && h.top[0].pid === pid).map(h => h.month);
// estatísticas só deste mês = total agora − total no começo do mês (recordes, tipo "melhor", ficam como estão)
const KEEP = new Set(['best']);
function seasonDiff(e, b) {
  const out = { pid: e.pid, name: e.name, photo: photoUrl(e.pid), crowns: crownsOf(e.pid).length };
  for (const g of Object.keys(e)) {
    if (!e[g] || typeof e[g] !== 'object') continue;
    const bg = (b && b[g]) || {}; out[g] = {};
    for (const k of Object.keys(e[g])) { const v = e[g][k]; out[g][k] = typeof v === 'number' ? (KEEP.has(k) ? v : Math.max(0, v - (bg[k] || 0))) : v; }
  }
  return out;
}
function seasonView() {
  seasonRoll();
  const rows = Object.keys(season.base).map(pid => stats.get(pid) ? seasonDiff(stats.get(pid), season.base[pid]) : null).filter(Boolean);
  return { month: season.month, label: monthName(season.month), rows,
    top: Object.entries(season.pts).map(([pid, x]) => ({ pid, name: x.name, p: Math.round(x.p * 10) / 10, photo: photoUrl(pid), crowns: crownsOf(pid).length })).sort((a, b) => b.p - a.p).slice(0, 20),
    hall: hall.slice(0, 24).map(h => ({ month: h.month, label: monthName(h.month), top: h.top.map(x => ({ ...x, photo: photoUrl(x.pid) })) })) };
}
let seasonTimer = null;
function pushSeasonSoon() { if (seasonTimer) return; seasonTimer = setTimeout(() => { seasonTimer = null; io.emit('season', seasonView()); }, 1500); }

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
  seasonRoll();
  if (!season.base[pid]) season.base[pid] = JSON.parse(JSON.stringify(e)); // foto do começo do mês desta cria
  const before = { ...e[game] };
  fn(e[game]);
  leagueAdd(pid, name, game, before, e[game]);
  { // pontos da temporada (mesma conta da liga da semana)
    let p = 0; for (const [k, w] of LEAGUE_KEYS[game] || []) if (k && e[game][k] > (before[k] || 0)) p += (e[game][k] - (before[k] || 0)) * w;
    if (p) { const x = season.pts[pid] = season.pts[pid] || { name, p: 0 }; x.name = name; x.p += p; }
    db.save('season', () => season); pushSeasonSoon();
  }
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
const bootLoad = async () => {
  if (!db.on) return;
  db.state.fail = 0;
  const st = await db.load('stats'); if (Array.isArray(st)) mergeBoard(st);
  const fr = await db.load('friends');
  if (fr) {
    (fr.pairs || []).forEach(k => { const [a, b] = String(k).split(':'); if (a && b) { fset(a).add(b); fset(b).add(a); } });
    (fr.emails || []).forEach(([e, pid]) => { if (e && pid) byEmail.set(e, pid); });
    (fr.removed || []).forEach(k => removedPairs.add(k));
  }
  const lgn = await db.load('logins'); if (lgn && typeof lgn === 'object') Object.entries(lgn).forEach(([e, v]) => { if (v && v.hash && v.token) logins.set(e, v); });
  const lg = await db.load('league'); if (lg && lg.week) { league = lg; leagueRoll(); }
  const hl = await db.load('hall'); if (Array.isArray(hl)) hall = hl;
  const ss = await db.load('season'); if (ss && ss.month) { season = { base: {}, pts: {}, ...ss }; seasonRoll(); }
  const pf = await db.load('profiles'); if (pf && typeof pf === 'object') Object.entries(pf).forEach(([k, v]) => { if (v && Array.isArray(v.hist)) profiles.set(k, { bio: String(v.bio || '').slice(0, 60), since: v.since || Date.now(), treino: v.treino || {}, hist: v.hist.slice(0, 40) }); });
  const dch = await db.load('dcchat'); if (dch && typeof dch === 'object') Object.entries(dch).forEach(([ch, l]) => { if (Array.isArray(l)) dcChat.set(ch, l); });
  const el = await db.load('errors'); if (Array.isArray(el)) el.forEach(e => errLog.set(e.msg + '|' + e.src + '|' + e.line, { ...e, who: new Set(e.who || []), games: new Set(e.games || []) }));
  const fl = await db.load('futlist'); if (Array.isArray(fl)) futList = fl;
  await futRebuild();
  const flg = await db.load('futlogos'); if (flg && typeof flg === 'object') for (const [id, d] of Object.entries(flg)) setLogo(id, d.url, d.ver);
  const fbg = await db.load('futbgs'); if (fbg && typeof fbg === 'object') for (const [id, ver] of Object.entries(fbg)) { if (!bgId(id)) continue; const d = await db.load('futbg:' + id); if (d && d.url) setBg(id, d.url, ver); }
  const sv = await db.load('saves'); if (sv && typeof sv === 'object') Object.entries(sv).forEach(([k, v]) => saves.set(k, v));
  console.log('[db] carregado do Supabase:', stats.size, 'placares,', friendsOf.size, 'com amigos,', saves.size, 'partidas salvas');
  if (db.state.fail) { console.warn('[db] banco fora do ar: nada será gravado; tento de novo em 1 min'); setTimeout(bootLoad, 60000); return; }
  db.state.ready = true; console.log('[db] banco ok: gravação liberada');
  { const bt = await db.load('boots'); boots = [{ t: Date.now(), v: SITE_VER }, ...(Array.isArray(bt) ? bt : [])].slice(0, 20); db.save('boots', () => boots); } // v238: histórico de reinícios, para saber se o servidor caiu
};
bootLoad();

// a lista de carreiras (futlist) pode sumir se o servidor cair na hora errada: reconstrói a partir das carreiras gravadas (fut:<id>)
async function futRebuild() {
  if (!db.on) return;
  const idx = await db.futIndex(); if (!Array.isArray(idx)) return;
  let add = 0;
  for (const x of idx) {
    const id = x.k.slice(4); if (!id || x.deleted || !x.managers || futList.some(e => e.id === id)) continue;
    futList.push({ id, created: x.created || Date.parse(x.updated_at) || Date.now(), owner: x.owner || '', name: x.name || 'Carreira', season: x.season || 2026, round: x.round || 0, at: Date.parse(x.updated_at) || Date.now(),
      mgrs: Object.entries(x.managers || {}).map(([pid, club]) => ({ pid, club, short: String(club).toUpperCase(), c1: '#2e7d32', name: '?' })) });
    add++;
  }
  if (add) { console.log('[db] futlist reconstruída: +' + add + ' carreira(s)'); db.save('futlist', () => futList); }
}
// carreira sem mesa aberta sai da memória depois de 10 min (cada mundo ocupa dezenas de MB; várias abertas derrubavam o servidor grátis)
setInterval(() => {
  const open = new Set([...tables.values()].filter(t => t.game === 'fut' && t.W).map(t => t.W.id));
  for (const id of futWorlds.keys()) if (!open.has(id)) { const st = futSnapT.get(id); if ((!st || !st.tm) && !db.unsaved.has('fut:' + id)) { futWorlds.delete(id); futSnapT.delete(id); } }
}, 10 * 60000);

// ---------- mesas ----------
function pushTable(table) {
  const room = io.sockets.adapter.rooms.get('t:' + table.id);
  const rk = room ? rankedInfo(table) : null;
  if (room) {
    for (const sid of room) {
      const s = io.sockets.sockets.get(sid);
      if (s && s.data.token) sendSnap(s, table, rk);
    }
  }
  pushLobbySoon();
}

// v135: no Treinador o estado é grande (elenco, tabelas, jogo ao vivo) e muda pouco de um envio para o outro;
// cada conexão recebe só as partes de cima que mudaram ('table:patch'); o estado inteiro só na entrada ou se o aparelho pedir
function sendSnap(s, table, rk, full) {
  const snap = table.snapshot(s.data.token);
  if (snap && typeof snap === 'object' && rk !== undefined) snap.rank = rk;
  if (table.game !== 'fut' || !snap || typeof snap !== 'object') { if (s.data.fsnap) s.data.fsnap = null; return s.emit('table:state', snap); }
  const cur = {}; for (const k of Object.keys(snap)) cur[k] = JSON.stringify(snap[k]);
  const prev = s.data.fsnap;
  s.data.fsnap = { id: table.id, keys: cur, n: (prev && prev.id === table.id ? prev.n : 0) + 1 };
  if (full || !prev || prev.id !== table.id || s.data.fsnap.n % 60 === 0) { s.data.fsnap.n = s.data.fsnap.n % 60 || 1; return s.emit('table:state', snap); }
  const set = {}, del = []; let ch = 0;
  for (const k in cur) if (prev.keys[k] !== cur[k]) { set[k] = snap[k]; ch++; }
  for (const k in prev.keys) if (!(k in cur)) { del.push(k); ch++; }
  if (!ch) return;
  s.emit('table:patch', { id: table.id, set, del });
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
  fail: (table, e) => srvErr('mesa ' + table.game, e),
  stat: addStat, // cada mesa recebe a sua cópia (tHooks) para o ranking saber de que mesa veio
  // quantos estão só assistindo (na sala da mesa e sem lugar)
  viewers: table => {
    const room = io.sockets.adapter.rooms.get('t:' + table.id);
    if (!room) return 0;
    const toks = new Set();
    for (const sid of room) { const so = io.sockets.sockets.get(sid); if (so && so.data.token && table.seatOf(so.data.token) === -1) toks.add(so.data.token); }
    return toks.size;
  },
  // Modo Treinador: o mundo da carreira fica no banco (fut:<id>) e a lista de carreiras em futlist
  logoVer: () => Object.fromEntries([...futLogos].map(([id, x]) => [id, x.ver])),
  bgVer: () => Object.fromEntries([...futBgs].map(([id, x]) => [id, x.ver])),
  futSave: (W, now) => {
    futWorlds.set(W.id, W);
    const mg = Object.entries(W.managers).map(([pid, cid]) => ({ pid, club: cid, short: W.clubs[cid].short, c1: W.clubs[cid].c1, name: W.clubs[cid].mgrName || '?' }));
    const e = futList.find(x => x.id === W.id) || (futList.push({ id: W.id, created: W.created, owner: W.owner }), futList[futList.length - 1]);
    Object.assign(e, { name: W.name, season: W.season, round: W.round, at: Date.now(), mgrs: mg });
    e.troph = Object.fromEntries(Object.entries(W.mgrInfo || {}).map(([pid, x]) => [pid, { titles: (x.titles || []).map(t => ({ s: t.s, t: t.t, cn: W.clubs[t.cl] ? W.clubs[t.cl].name : '', minor: !!t.minor })), seasons: (x.hist || []).filter(h => !h.fired).length, club: W.managers[pid] ? W.clubs[W.managers[pid]].name : null }]));
    // fotografa o mundo AGORA: o banco grava 5 s depois e, se a rodada seguinte já tiver começado, gravava a tabela pela metade
    // (servidor reiniciando nessa hora repetia a rodada e alguns clubes ficavam com um jogo a mais)
    // copiar o mundo inteiro (~3 MB) a cada clique deixava o servidor lento: junta os cliques e fotografa no máximo a cada 4 s (na hora quando 'now')
    const st = futSnapT.get(W.id) || {};
    const shoot = () => {
      st.t = Date.now(); st.tm = 0; const snap = db.world(W); db.save('fut:' + W.id, () => snap); // v238: antes era lida e escrita de novo na hora de gravar
      // cópia de segurança automática a cada 5 rodadas (3 vagas que se revezam: sempre existem as 3 últimas)
      if (W.round % 5 === 0 && e.bkLast !== W.season * 100 + W.round) {
        e.bkLast = W.season * 100 + W.round; const slot = (W.season * 8 + W.round / 5) % 3; (e.bk = e.bk || {})[slot] = { season: W.season, round: W.round, at: Date.now() };
        db.save(`futbk:${W.id}:${slot}`, () => snap);
      }
    };
    if (now === 'pend') { if (st.tm) { clearTimeout(st.tm); shoot(); } }
    else if (now || !st.t || Date.now() - st.t > FUT_GAP) { clearTimeout(st.tm); shoot(); } else if (!st.tm) st.tm = setTimeout(shoot, FUT_GAP - (Date.now() - st.t)); // fim de rodada/fechar mesa grava na hora; cliques do escritório no máx. a cada 3 min
    futSnapT.set(W.id, st);
    db.save('futlist', () => futList);
    if (now && !db.on) { /* sem banco: fica só na memória */ }
  },
  saveDone: id => { if (saves.delete(id)) db.save('saves', () => Object.fromEntries(saves)); },
  // manda só para as abas desse jogador que estão nesta mesa
  emit: (table, pid, ev, data) => { const p = byPid.get(pid); if (p) for (const sid of p.sockets) { const s = io.sockets.sockets.get(sid); if (s && s.rooms.has('t:' + table.id)) s.emit(ev, data); } }
};

// ---------- partida não se perde quando o servidor reinicia (deploy, Render dormindo) ----------
// Magnata e Conquista/Impérios em andamento ficam salvos sozinhos a cada minuto e na hora de desligar;
// quando o servidor volta, cada cria vê "Continuar" e cai na mesma cadeira.
function autoSave(t) {
  if (!['war', 'mono'].includes(t.game) || t.phase !== 'playing' || !t.seats.some(p => p && !p.bot)) return false;
  try {
    if (t.canSave && t.canSave()) return false;
    const { state, seats } = t.saveState();
    const id = t.resumeId || 'a' + t.id;
    const opts = { maxSeats: t.maxSeats, turnTime: t.turnTime, botLevel: t.botLevel, versao: t.versao, mapa: t.mapa, mode: t.mode, board: t.board, limit: t.limit, speed: t.speed };
    const old = saves.get(id);
    saves.set(id, { id, game: t.game, name: t.name, at: Date.now(), round: t.round || 0, seats, opts, state, auto: !old || old.auto });
    t.resumeId = id;
    return true;
  } catch (e) { console.warn('[autosave]', t.id, e.message); return false; }
}
function autoSaveAll() {
  let n = 0; for (const t of tables.values()) if (autoSave(t)) n++;
  if (n) { [...saves.values()].sort((a, b) => b.at - a.at).slice(30).forEach(x => saves.delete(x.id)); db.save('saves', () => Object.fromEntries(saves)); }
  return n;
}
setInterval(autoSaveAll, 60000).unref();
setInterval(() => { const m = season.month; seasonRoll(); if (season.month !== m) pushSeasonSoon(); }, 10 * 60000).unref();
let closing = false;
async function shutdown(sig) {
  if (closing) return; closing = true;
  const n = autoSaveAll();
  for (const t of tables.values()) if (t.game === 'fut') try { t.save(true); } catch { /* */ }
  console.log(`[${sig}] desligando: ${n} partida(s) guardada(s)`);
  try { io.emit('server:restart', {}); } catch { /* */ }
  if (boots[0]) { boots[0].off = Date.now(); db.save('boots', () => boots); }
  try { await db.flush(); } catch { /* */ }
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
// partidas interrompidas em que este cria estava (e se alguém já reabriu a mesa)
function resumeFor(pid) {
  const live = new Map([...tables.values()].filter(t => t.resumeId).map(t => [t.resumeId, t]));
  return [...saves.values()].filter(x => x.auto && Date.now() - x.at < 3 * 864e5 && x.seats.some(p => p && p.pid === pid)).map(x => {
    const t = live.get(x.id);
    if (t && t.seats.some(p => p && p.pid === pid)) return null; // já está sentado nela
    return { id: x.id, game: x.game, name: x.name, at: x.at, table: t ? t.id : null };
  }).filter(Boolean);
}
function tHooks() { const h = { ...hooks }; h.stat = (pid, name, game, fn) => addStat(pid, name, game, fn, h.table); return h; }

// ---------- DC dos Crias: salas de voz fixas para a galera toda (como um servidor de Discord) ----------
const DC_CHANNELS = [
  { id: 'resenha', name: 'Resenha', ico: '🔊' },
  { id: 'jogatina', name: 'Jogatina', ico: '🎮' }
];
const DC_MAX = 10; // mais que isso a voz direta (um para um) pesa demais
const dc = new Map(DC_CHANNELS.map(c => [c.id, new Map()])); // canal -> pid -> { sid, name, muted, deaf, at }
const dcOf = pid => { for (const [ch, m] of dc) if (m.has(pid)) return ch; return null; };
// ---------- chat de texto das salas do DC (texto, fotos, GIFs e figurinhas) ----------
const DC_CHAT_MAX = 80;
const dcChat = new Map();   // canal -> [{ id, pid, name, t, text, img, gif, st }]
const dcImgs = new Map();   // id -> { buf, type, at } (fotos ficam na memória; somem quando o servidor reinicia)
let dcImgBytes = 0;
const chatOf = ch => { let l = dcChat.get(ch); if (!l) { l = []; dcChat.set(ch, l); } return l; };
const saveChat = () => db.save('dcchat', () => Object.fromEntries([...dcChat].filter(([ch]) => DC_CHANNELS.some(c => c.id === ch)).map(([ch, l]) => [ch, l.slice(-DC_CHAT_MAX)])));
function putImg(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 3e6) return null;
  const id = Math.random().toString(36).slice(2, 12);
  dcImgs.set(id, { buf, type: m[1], at: Date.now() }); dcImgBytes += buf.length;
  while (dcImgBytes > 80e6) { const [k, v] = dcImgs.entries().next().value; dcImgs.delete(k); dcImgBytes -= v.buf.length; }
  return '/dcimg/' + id;
}
// Modo Treinador: escudo que os próprios crias sobem para cada clube (vale para todas as carreiras)
const futLogos = new Map();
function setLogo(id, url, ver) {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(url || ''));
  if (!m) return false;
  futLogos.set(id, { type: m[1], buf: Buffer.from(m[2], 'base64'), url, ver: ver || Date.now() });
  return true;
}
// v158: fundos das competições (Champions, Europa League, Conference, Libertadores, Sul-Americana, Mundial, Intercontinental, prêmios):
// imagens que os próprios crias enviam; até 3 por competição; cada uma num registro do banco (futbg:<id>) + índice (futbgs). Ficam fora do GitHub.
const futBgs = new Map(), BG_KEYS = ['ucl', 'uel', 'uecl', 'lib', 'sul', 'cwc', 'ic', 'awd'];
const bgId = id => { const m = /^([a-z]{2,4})([1-3])$/.exec(String(id || '')); return m && BG_KEYS.includes(m[1]) ? m[0] : null; };
function setBg(id, url, ver) {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(url || ''));
  if (!m) return false;
  futBgs.set(id, { type: m[1], buf: Buffer.from(m[2], 'base64'), ver: ver || Date.now() });
  return true;
}
const saveBgIndex = () => db.save('futbgs', () => Object.fromEntries([...futBgs].map(([id, x]) => [id, x.ver])));
const saveLogos = () => db.save('futlogos', () => Object.fromEntries([...futLogos].map(([id, x]) => [id, { url: x.url, ver: x.ver }])));
const futXferMap = new Map(), futImpW = new Map();
const futXfer = (req, res, kind) => { const x = futXferMap && futXferMap.get(req.params.tok); if (!x || x.kind !== kind) { res.status(403).send('ficha vencida'); return null; } futXferMap.delete(req.params.tok); return x; };
app.get('/futexport/:tok', async (req, res) => {
  const x = futXfer(req, res, 'exp'); if (!x) return;
  const W = futWorlds.get(x.id) || await db.load('fut:' + x.id); if (!W) return res.status(404).send('carreira não encontrada');
  res.set({ 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="backup-${String(W.name || 'carreira').replace(/[^A-Za-z0-9._-]+/g, '_')}-t${W.season}-r${W.round}.json"` }); res.send(JSON.stringify(W));
});
app.post('/futimport/:tok', express.text({ type: '*/*', limit: '40mb' }), async (req, res) => {
  const x = futXfer(req, res, 'imp'); if (!x) return;
  let W; try { W = JSON.parse(req.body); } catch { return res.status(400).send('arquivo inválido'); }
  if (!W || !W.clubs || !W.players || W.id !== x.id) return res.status(400).send('esse arquivo não é desta carreira');
  futImpW.set(req.params.tok, { W, id: x.id, pid: x.pid }); setTimeout(() => futImpW.delete(req.params.tok), 600000).unref(); res.send('ok');
});
app.get('/futbg/:id', (req, res) => {
  const x = futBgs.get(String(req.params.id));
  if (!x) return res.status(404).end();
  res.set('Content-Type', x.type); res.set('Cache-Control', 'public, max-age=31536000, immutable'); res.end(x.buf);
});
app.get('/futlogo/:id', (req, res) => {
  const x = futLogos.get(String(req.params.id));
  if (!x) return res.status(404).end();
  res.set('Content-Type', x.type); res.set('Cache-Control', 'public, max-age=31536000, immutable'); res.end(x.buf);
});
app.get('/dcimg/:id', (req, res) => {
  const x = dcImgs.get(req.params.id);
  if (!x) return res.status(404).type('text/plain').send('imagem expirou');
  res.set('Cache-Control', 'public, max-age=604800, immutable'); res.type(x.type).send(x.buf);
});
// busca de GIFs (só se tiver GIPHY_KEY no Render; sem ela dá para colar o link do GIF)
app.get('/gifs', async (req, res) => {
  const key = process.env.GIPHY_KEY; if (!key) return res.json({ off: true, list: [] });
  const q = String(req.query.q || '').slice(0, 60);
  try {
    const u = q ? `https://api.giphy.com/v1/gifs/search?api_key=${key}&q=${encodeURIComponent(q)}&limit=24&rating=pg-13&lang=pt` : `https://api.giphy.com/v1/gifs/trending?api_key=${key}&limit=24&rating=pg-13`;
    const r = await fetch(u); const j = await r.json();
    res.json({ list: (j.data || []).map(g => ({ url: g.images.downsized_medium ? g.images.downsized_medium.url : g.images.original.url, prev: g.images.fixed_width_small ? g.images.fixed_width_small.url : g.images.preview_gif.url, w: +g.images.fixed_width_small.width || 100, h: +g.images.fixed_width_small.height || 100 })) });
  } catch (e) { res.json({ list: [], error: e.message }); }
});
const GIF_OK = u => /^https:\/\/[\w.-]+\/[^\s"'<>]{1,400}$/.test(u) && (/\.(gif|webp|png|jpe?g)(\?|$)/i.test(u) || /(giphy\.com|tenor\.com|imgur\.com)/i.test(u));

// salas criadas pela galera (somem sozinhas depois de 3 min vazias, ou quando o dono exclui)
const DC_ICOS = ['🔊', '🎮', '🎬', '🎵', '⚽', '🍻', '🃏', '🏎️', '📚', '💬', '🎲', '🔥'];
const dcCustom = new Map(); // id -> { id, name, ico, owner, ownerName, empty }
const dcList = () => [...DC_CHANNELS, ...dcCustom.values()];
setInterval(() => {
  let ch = false;
  for (const c of dcCustom.values()) {
    const n = dc.get(c.id).size;
    if (n) c.empty = 0; else if (!c.empty) c.empty = Date.now(); else if (Date.now() - c.empty > 180000 && !(dcChat.get(c.id) || []).some(m => Date.now() - m.t < 600000)) { dcCustom.delete(c.id); dc.delete(c.id); dcChat.delete(c.id); ch = true; }
  }
  if (ch) pushDC();
}, 20000).unref();
// status de cada cria: jogando X / no DC / ausente
function statusOf(p) {
  const t = p.tableId ? tables.get(p.tableId) : null;
  const ch = dcOf(p.pid), c = ch ? dcList().find(x => x.id === ch) : null;
  return { away: !!p.away, game: t ? t.game : null, playing: !!(t && t.phase === 'playing' && t.seatOf(p.token) !== -1), dc: c ? c.name : null };
}
function dcView() {
  let online = 0; const people = [];
  for (const p of byPid.values()) if (p.sockets && p.sockets.size) { online++; if (people.length < 60) people.push({ pid: p.pid, name: p.name, photo: photoUrl(p.pid), ...statusOf(p) }); }
  return { online, people, channels: dcList().map(({ empty, ...c }) => ({ ...c, members: [...dc.get(c.id)].map(([pid, u]) => ({ pid, name: (byPid.get(pid) || u).name, photo: photoUrl(pid), muted: !!u.muted, deaf: !!u.deaf, live: lives.has(pid), at: u.at })) })) };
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
    pid, name: p ? p.name : null, photo: photoUrl(pid), online: on, lastSeen: p ? p.lastSeen || 0 : 0, away: !!(on && p.away), dc: on ? statusOf(p).dc : null,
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
  pushDC(); // status na lista do DC (jogando / ausente)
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

  // ligar outro aparelho à mesma conta: no aparelho que já tem a conta, "link:code" dá um código de 6 letras (vale 10 min, uso único);
  // no outro aparelho, "link:use" troca o código pela mesma identidade (mesmo token = mesmo ranking, amigos, carreiras e partidas)
  let linkTries = 0; const linkReset = setInterval(() => { linkTries = 0; }, 60000); socket.on('disconnect', () => clearInterval(linkReset));
  socket.on('link:code', (_d, ack = () => {}) => {
    if (!player) return ack({ error: 'Entre primeiro.' });
    for (const [c, v] of linkCodes) if (v.exp < Date.now() || v.token === player.token) linkCodes.delete(c);
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; do { code = Array.from({ length: 6 }, () => A[crypto.randomInt(A.length)]).join(''); } while (linkCodes.has(code));
    linkCodes.set(code, { token: player.token, exp: Date.now() + 10 * 60000 });
    ack({ code, mins: 10 });
  });
  socket.on('link:use', (d = {}, ack = () => {}) => {
    if (++linkTries > 6) return ack({ error: 'Muitas tentativas. Espere 1 minuto.' });
    const code = String((d && d.code) || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), v = linkCodes.get(code);
    if (!v || v.exp < Date.now()) return ack({ error: 'Código inválido ou vencido. Gere outro no aparelho que já tem a conta.' });
    linkCodes.delete(code);
    const p = players.get(v.token); if (!p) return ack({ error: 'Conta não encontrada.' });
    ack({ token: v.token, name: p.name, email: p.email || '' });
  });
  // login com email e senha: "auth:set" (logado) cria/troca a senha da conta atual; "auth:login" entra em qualquer aparelho
  socket.on('auth:set', (d = {}, ack = () => {}) => {
    if (!player) return ack({ error: 'Entre primeiro.' });
    const email = normEmail(d.email), pw = String(d.password || '');
    if (!email) return ack({ error: 'Email inválido.' });
    if (pw.length < 6 || pw.length > 100) return ack({ error: 'A senha precisa ter de 6 a 100 caracteres.' });
    const cur = logins.get(email);
    if (cur && cur.token !== player.token) return ack({ error: 'Esse email já tem login em outra conta.' });
    for (const [e, v] of logins) if (v.token === player.token && e !== email) logins.delete(e); // uma conta, um email de login
    const salt = crypto.randomBytes(16).toString('hex');
    logins.set(email, { salt, hash: hashPw(pw, salt), token: player.token });
    claimEmail(player, email); saveLoginsSoon(); saveFriendsSoon();
    ack({ ok: true, email });
  });
  socket.on('auth:login', (d = {}, ack = () => {}) => {
    if (++linkTries > 6) return ack({ error: 'Muitas tentativas. Espere 1 minuto.' });
    const email = normEmail(d.email), pw = String(d.password || '');
    const f = loginFails.get(email); if (f && f.until > Date.now()) return ack({ error: 'Conta travada por 10 minutos (muitos erros).' });
    const v = logins.get(email);
    const ok = v && (() => { try { return crypto.timingSafeEqual(Buffer.from(hashPw(pw, v.salt), 'hex'), Buffer.from(v.hash, 'hex')); } catch { return false; } })();
    if (!ok) { const n = ((f && f.n) || 0) + 1; loginFails.set(email, { n, until: n >= 8 ? Date.now() + 600000 : 0 }); return ack({ error: 'Email ou senha incorretos.' }); }
    loginFails.delete(email);
    const p = players.get(v.token);
    ack({ token: v.token, name: p ? p.name : '', email });
  });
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
    ack({ token, pid: player.pid, rejoin, photo: photoUrl(player.pid), ver: SITE_VER, resume: rejoin ? [] : resumeFor(player.pid) });
    socket.emit('lobby:tables', lobbyList());
    socket.emit('board', boardList());
    socket.emit('season', seasonView());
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
      stats: e || null, league: lg >= 0 ? lg + 1 : 0, crowns: crownsOf(pid).map(monthName),
      podiums: hall.flatMap(h => h.top.map((x, k) => (x.pid === pid ? { label: monthName(h.month), pos: k + 1 } : null))).filter(Boolean),
      fut: futList.map(x => { const t = x.troph && x.troph[pid], m = (x.mgrs || []).find(y => y.pid === pid); return t || m ? { career: x.name, club: (t && t.club) || (m ? m.short : null), seasons: t ? t.seasons : 0, titles: t ? t.titles : [] } : null; }).filter(Boolean) });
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
      // os outros crias dessa partida recebem o aviso para voltar à mesma cadeira
      sv.seats.forEach(x => { if (x && !x.bot && x.pid !== player.pid) { const pl = byPid.get(x.pid); if (pl) for (const sid of pl.sockets || []) io.to(sid).emit('resume:list', resumeFor(x.pid)); } });
      pushLobbySoon();
      return ack({ id });
    }
    // Modo Treinador: abre uma carreira salva (do banco) ou cria um mundo novo
    if (data.game === 'fut') {
      (async () => {
        try {
          const cid = String(data.career || 'new');
          let W;
          if (cid !== 'new') {
            const open = [...tables.values()].find(t => t.game === 'fut' && t.W.id === cid);
            if (open) return ack({ id: open.id });
            W = futWorlds.get(cid) || await db.load('fut:' + cid);
            if (!W || !W.clubs) return ack({ error: 'Carreira não encontrada.' });
            const open2 = [...tables.values()].find(t => t.game === 'fut' && t.W.id === cid); if (open2) return ack({ id: open2.id }); // v238: dois crias reabrindo juntos (enquanto o banco respondia) caem na mesma mesa
          } else {
            if (futList.length >= 20) return ack({ error: 'Já existem 20 carreiras. Apague uma antiga primeiro.' });
            W = await FE.newWorldA('c' + shortId(), clean(data.name, 28) || `Carreira do ${player.name}`);
            W.owner = player.pid;
          }
          futWorlds.set(W.id, W);
          const id = shortId();
          const table = new FutTable({ id, name: W.name, world: W, office: data.office, speed: String(data.speed || 'normal'), hostPid: player.pid }, tHooks());
          table.hooks.table = table;
          tables.set(id, table);
          if (cid === 'new') table.save();
          pushLobbySoon();
          ack({ id });
        } catch (e) { console.error('[fut] criar', e); ack({ error: 'Não deu para abrir a carreira.' }); }
      })();
      return;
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
      table = new WarTable({ id, name, maxSeats, turnTime: turnTime * 2, mode: data.mode === 'mundo' ? 'mundo' : data.mode === 'gloria' ? 'gloria' : 'objetivos', versao: String(data.versao || 'classico'), mapa: data.mapa === 'mundao' ? 'mundao' : 'classico', hostPid: player.pid }, tHooks());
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

  socket.on('table:resync', () => { const t = player && player.tableId && tables.get(player.tableId); if (t) sendSnap(socket, t, rankedInfo(t), true); });

  socket.on('table:join', need((ack, data = {}) => {
    const table = tables.get(String(data.id));
    if (!table) return ack({ error: 'Essa mesa não existe mais.' });
    if (player.tableId && player.tableId !== table.id) leaveTable(socket, player);
    player.tableId = table.id;
    socket.join('t:' + table.id);
    if (table.seatOf(player.token) !== -1) table.setConnected(player.token, true);
    sendSnap(socket, table, rankedInfo(table), true);
    setTimeout(pushLives, 300); // quem entrou na mesma mesa também pode assistir
    pushLobbySoon();
    pushFriendsSoon(player.pid);
    ack({ ok: true, game: table.game });
  }));

  // quem criou a mesa pode apagar: todo mundo volta para o lobby
  function closeTable(t, by) {
    const room = io.sockets.adapter.rooms.get('t:' + t.id);
    io.to('t:' + t.id).emit('table:closed', { id: t.id, name: t.name, by });
    for (const p of players.values()) if (p.tableId === t.id) { p.tableId = null; pushFriendsSoon(p.pid); }
    if (room) for (const sid of [...room]) { const so = io.sockets.sockets.get(sid); if (so) so.leave('t:' + t.id); }
    try { t.destroy(); } catch { /* */ }
    tables.delete(t.id);
    pushLobbySoon();
  }
  socket.on('table:delete', need((ack, data = {}) => {
    const t = tables.get(String(data.id || player.tableId || ''));
    if (!t) return ack({ error: 'Essa mesa não existe mais.' });
    if (t.hostPid !== player.pid) return ack({ error: 'Só quem criou a mesa pode excluir.' });
    closeTable(t, player.name);
    ack({ ok: true });
  }));

  // Modo Treinador: lista de carreiras, apagar carreira, e consultas (mercado, elencos, artilharia...)
  socket.on('fut:list', need(async ack => {
    if (!futList.length && Date.now() - (futRebuild.t || 0) > 60000) { futRebuild.t = Date.now(); await futRebuild(); } // lista vazia: procura carreiras gravadas no banco
    const open = new Map([...tables.values()].filter(t => t.game === 'fut').map(t => [t.W.id, t.id]));
    ack({ list: futList.slice().sort((a, b) => b.at - a.at).map(x => ({ ...x, table: open.get(x.id) || null, mine: x.owner === player.pid, inIt: (x.mgrs || []).some(m => m.pid === player.pid) })) });
  }));
  socket.on('fut:del', need((ack, data = {}) => {
    const id = String(data.id || ''), e = futList.find(x => x.id === id);
    if (!e) return ack({ error: 'Carreira não encontrada.' });
    if (e.owner && e.owner !== player.pid) return ack({ error: 'Só quem criou a carreira pode apagar.' });
    // mesa aberta: quem criou a carreira fecha a mesa (todo mundo volta ao lobby) e apaga junto
    for (const t of [...tables.values()]) if (t.game === 'fut' && t.W.id === id) { t.noSave = true; closeTable(t, player.name); }
    futList = futList.filter(x => x.id !== id); futWorlds.delete(id);
    db.save('futlist', () => futList); db.save('fut:' + id, () => ({ deleted: true }));
    ack({ ok: true });
  }));
  // backups da carreira: cópias automáticas (3 vagas), baixar arquivo e restaurar (só quem criou a carreira)
  const futMine = id => { const e = futList.find(x => x.id === id); return e && (e.owner === player.pid || (e.mgrs || []).some(m => m.pid === player.pid)) ? e : null; };
  socket.on('fut:bklist', need((ack, data = {}) => { const e = futMine(String(data.id || '')); if (!e) return ack({ error: 'Carreira não encontrada.' }); ack({ list: Object.entries(e.bk || {}).map(([slot, b]) => ({ slot: +slot, ...b })).sort((a, b) => b.at - a.at), owner: e.owner === player.pid || !e.owner }); }));
  socket.on('fut:restore', need(async (ack, data = {}) => {
    const id = String(data.id || ''), e = futMine(id), slot = +data.slot; if (!e) return ack({ error: 'Carreira não encontrada.' });
    if (e.owner && e.owner !== player.pid) return ack({ error: 'Só quem criou a carreira pode restaurar um backup.' });
    const W = await db.load(`futbk:${id}:${slot}`); if (!W || !W.clubs) return ack({ error: 'Esse backup não está no banco.' });
    for (const t of [...tables.values()]) if (t.game === 'fut' && t.W.id === id) { t.noSave = true; closeTable(t, player.name); }
    futWorlds.set(id, W); hooks.futSave(W, true); ack({ ok: true, season: W.season, round: W.round });
  }));
  socket.on('fut:impapply', need((ack, data = {}) => { // aplica o arquivo enviado pelo navegador
    const x = futImpW.get(String(data.tok || '')); if (!x || x.pid !== player.pid) return ack({ error: 'Arquivo não recebido ou vencido.' }); futImpW.delete(data.tok);
    for (const t of [...tables.values()]) if (t.game === 'fut' && t.W.id === x.id) { t.noSave = true; closeTable(t, player.name); }
    futWorlds.set(x.id, x.W); hooks.futSave(x.W, true); ack({ ok: true, season: x.W.season, round: x.W.round });
  }));
  // fichas de 2 min para baixar/enviar o arquivo de backup pelo navegador
  const tok = (kind, id) => { const t = crypto.randomBytes(12).toString('hex'); futXferMap.set(t, { kind, id, pid: player.pid, at: Date.now() }); setTimeout(() => futXferMap.delete(t), 600000).unref(); return t; };
  socket.on('fut:exptok', need((ack, data = {}) => { const id = String(data.id || ''); if (!futMine(id)) return ack({ error: 'Carreira não encontrada.' }); ack({ tok: tok('exp', id) }); }));
  socket.on('fut:imptok', need((ack, data = {}) => { const id = String(data.id || ''), e = futMine(id); if (!e) return ack({ error: 'Carreira não encontrada.' }); if (e.owner && e.owner !== player.pid) return ack({ error: 'Só quem criou a carreira pode restaurar um arquivo.' }); ack({ tok: tok('imp', id) }); }));
  socket.on('fut:logo', need((ack, data = {}) => {
    // fim de um envio em lote: atualiza as mesas uma vez só
    if (data.refresh) { saveLogos(); for (const t of tables.values()) if (t.game === 'fut') t.update(); return ack({ ok: true }); }
    const id = String(data.club || '').slice(0, 8);
    if (!/^[a-z0-9]{2,4}$/.test(id) || !FE.CLUB_IDS.has(id)) return ack({ error: 'Clube inválido.' });
    if (data.del) futLogos.delete(id);
    else {
      if (String(data.url || '').length > 160000) return ack({ error: 'Imagem grande demais (até ~110 KB depois de recortada).' });
      if (!setLogo(id, data.url)) return ack({ error: 'Formato de imagem inválido (use PNG, JPG ou WEBP).' });
    }
    if (data.batch) { saveLogos(); return ack({ ok: true }); }
    saveLogos();
    for (const t of tables.values()) if (t.game === 'fut') t.update();
    ack({ ok: true });
  }));
  socket.on('fut:bg', need((ack, data = {}) => {
    if (data.refresh) { saveBgIndex(); for (const t of tables.values()) if (t.game === 'fut') t.update(); return ack({ ok: true }); }
    const id = bgId(data.id); if (!id) return ack({ error: 'Competição inválida.' });
    if (data.del) { futBgs.delete(id); db.save('futbg:' + id, () => null); }
    else {
      if (String(data.url || '').length > 700000) return ack({ error: 'Imagem grande demais (até ~500 KB).' });
      const url = String(data.url); if (!setBg(id, url)) return ack({ error: 'Formato de imagem inválido (use PNG, JPG ou WEBP).' });
      db.save('futbg:' + id, () => ({ url }));
    }
    if (data.batch) return ack({ ok: true });
    saveBgIndex(); for (const t of tables.values()) if (t.game === 'fut') t.update();
    ack({ ok: true });
  }));
  socket.on('fut:query', need((ack, data = {}) => {
    const t = tableOf(); if (!t || t.game !== 'fut') return ack({ error: 'Entre na carreira primeiro.' });
    ack(t.query(player.token, String(data.kind || ''), data));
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
    else if (t.game === 'fut') err = t.act(player.token, String(data.type), { club: data.club, on: data.on, form: data.form, style: data.style, press: data.press, autoSub: data.autoSub,
      xi: Array.isArray(data.xi) ? data.xi.slice(0, 11) : undefined, bench: Array.isArray(data.bench) ? data.bench.slice(0, 10) : undefined, a: data.a, b: data.b, out: data.out, in: data.in,
      pid: data.pid, fee: data.fee, id: data.id, accept: !!data.accept, v: data.v, seats: data.seats, what: data.what, office: data.office, name: typeof data.name === 'string' ? data.name : '',
      swap: data.swap, sellOn: data.sellOn, q: data.q, ans: data.ans, reg: data.reg, counter: data.counter,
      line: data.line, tempo: data.tempo, width: data.width, pass: data.pass, ckR: data.ckR, fkR: data.fkR, tf: data.tf, cruz: data.cruz, mk: data.mk, gkd: data.gkd, perda: data.perda, reset: !!data.reset, k: data.k, x: data.x, y: data.y, r: data.r, num: data.num, f: data.f, i: data.i, to: data.to, m: data.m, lvl: data.lvl, dir: data.dir, amt: data.amt, years: data.years });
    else if (t.game === 'vida') err = t.act(player.token, String(data.type), { opt: data.opt, choice: data.choice, nums: Array.isArray(data.nums) ? data.nums.slice(0, 2) : [] });
    else if (t.game === 'traira') err = t.act(player.token, String(data.type), { color: data.color, skin: data.skin, hat: data.hat, face: data.face });
    else if (t.game === 'sinuca') err = t.act(player.token, String(data.type), { x: data.x, y: data.y, dx: data.dx, dy: data.dy, p: data.p, spin: data.spin });
    else if (t.game === 'mono') err = t.act(player.token, String(data.type), { i: data.i, to: data.to, give: Array.isArray(data.give) ? data.give.slice(0, 28) : [], get: Array.isArray(data.get) ? data.get.slice(0, 28) : [], cashGive: data.cashGive, cashGet: data.cashGet, amt: data.amt, msg: typeof data.msg === 'string' ? data.msg.slice(0, 60) : '' });
    else err = t.act(player.token, String(data.type), { card: data.card, cards: Array.isArray(data.cards) ? data.cards.slice(0, 10) : undefined, color: data.color });
    ack(err && typeof err === 'object' ? err : err ? { error: err } : { ok: true });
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
    const opts = { maxSeats: t.maxSeats, turnTime: t.turnTime, botLevel: t.botLevel, versao: t.versao, mapa: t.mapa, mode: t.mode, board: t.board, limit: t.limit, speed: t.speed };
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
      .map(x => ({ id: x.id, game: x.game, name: x.name, at: x.at, round: x.round, versao: x.opts.versao, mapa: x.opts.mapa, board: x.opts.board, players: x.seats.filter(Boolean).map(p => p.name) })), persist: db.on });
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
  let errN = 0;
  socket.on('client:error', (e = {}) => { if (++errN > 40 || typeof e !== 'object') return; addErr(e, player ? player.name : '?'); });
  socket.on('oi', ack => { if (typeof ack === 'function') ack(1); }); // v238: o celular pergunta se a conexão ainda está viva
  socket.on('presence', (d = {}) => { if (!player) return; const a = !!d.away; if (a !== !!player.away) { player.away = a; pushFriendsSoon(player.pid); pushDC(); } });
  socket.on('dc:chat:get', (d = {}, ack) => { if (typeof ack !== 'function') return; const ch = String(d.ch || ''); if (!dc.has(ch)) return ack({ error: 'Sala não existe.' }); ack({ ch, msgs: chatOf(ch).slice(-DC_CHAT_MAX) }); });
  let chatLast = 0, imgLast = 0;
  socket.on('dc:chat:send', need((ack, d = {}) => {
    const ch = String(d.ch || ''); if (!dc.has(ch)) return ack({ error: 'Essa sala não existe mais.' });
    const now = Date.now(); if (now - chatLast < 350) return ack({ error: 'Calma, devagar 😅' }); chatLast = now;
    const msg = { id: now.toString(36) + Math.random().toString(36).slice(2, 5), pid: player.pid, name: player.name, photo: photoUrl(player.pid), t: now };
    const text = String(d.text || '').replace(/\s+$/, '').slice(0, 1200); if (text.trim()) msg.text = text;
    if (d.img) { if (now - imgLast < 2500) return ack({ error: 'Espere um pouco para mandar outra foto.' }); const u = putImg(d.img); if (!u) return ack({ error: 'Imagem grande demais ou inválida (até 3 MB).' }); msg.img = u; imgLast = now; }
    if (d.gif) { const g = String(d.gif).trim(); if (!GIF_OK(g)) return ack({ error: 'Link de GIF inválido.' }); msg.gif = g; }
    if (d.st) msg.st = String(d.st).slice(0, 24);
    if (d.reply) msg.reply = String(d.reply).slice(0, 20);
    if (!msg.text && !msg.img && !msg.gif && !msg.st) return ack({ error: 'Mensagem vazia.' });
    const l = chatOf(ch); l.push(msg); if (l.length > DC_CHAT_MAX * 2) l.splice(0, l.length - DC_CHAT_MAX);
    io.emit('dc:chat', { ch, msg });
    saveChat();
    ack({ ok: true, id: msg.id });
  }));
  socket.on('dc:chat:del', need((ack, d = {}) => {
    const l = dcChat.get(String(d.ch || '')); if (!l) return ack({ error: 'Sala não existe.' });
    const k = l.findIndex(m => m.id === d.id); if (k < 0) return ack({ error: 'Mensagem não encontrada.' });
    if (l[k].pid !== player.pid) return ack({ error: 'Só dá para apagar as suas mensagens.' });
    l.splice(k, 1); io.emit('dc:chat:del', { ch: String(d.ch), id: d.id }); saveChat(); ack({ ok: true });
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
    dc.delete(c.id); dcCustom.delete(c.id); dcChat.delete(c.id);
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
