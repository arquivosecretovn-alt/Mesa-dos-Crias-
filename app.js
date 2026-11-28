// Mesa dos Crias — app principal (telas, perfil com foto, lobby, ranking, conexão)
import { FELTS, RAILS, BACKS, FACES, ROOMS, SPEEDS, REACTIONS, loadSettings, saveSettings, applySettings } from './themes.js';
import { play, unlockAudio, setSound, vibrate } from './sound.js';
import { createCard, createUnoCard } from './cards.js';
import { Stage, fmt, esc, avatarHTML } from './stage.js';
import { PokerView } from './poker-view.js';
import { SuecaView } from './sueca-view.js';
import { UnoView } from './uno-view.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

// ---------- estado ----------
let settings = loadSettings();
let spd = applySettings(settings);
setSound(settings.sound);

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* cheio */ } }
};
let profile = store.get('mdc_profile', null); // { name, photo }
if (profile && !('photo' in profile)) profile.photo = null;
let token = store.get('mdc_token', null);
let myPid = null;
let currentTable = null;
let currentGame = null;
let st = null;
let tables = [];
let board = store.get('mdc_board', []);
let lobbyGame = 'poker';
let rankGame = 'poker';
let chatUnread = 0;
const pendingJoin = new URLSearchParams(location.search).get('mesa');

const socket = io({ transports: ['websocket', 'polling'] });
const emit = (ev, data = {}) => new Promise(res => socket.emit(ev, data, r => res(r || {})));

function toast(text, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = text;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 3300);
}

const appApi = { emit, toast, settings: () => settings, confetti: () => confetti(), game: () => currentGame };
const stage = new Stage({ spd: () => spd, vibrate: () => settings.vibrate, onSit: i => sit(i) });
const views = { poker: new PokerView(stage, appApi), sueca: new SuecaView(stage, appApi), uno: new UnoView(stage, appApi) };

function show(screenId) {
  $$('.screen').forEach(s => {
    if (s.id === screenId) { s.classList.add('active'); requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('visible'))); }
    else s.classList.remove('active', 'visible');
  });
}

let openSheetEl = null;
function openSheet(id) {
  closeSheet();
  openSheetEl = $(id);
  openSheetEl.classList.add('open');
  $('#sheet-backdrop').classList.add('show');
  play('click');
}
function closeSheet() {
  if (openSheetEl) openSheetEl.classList.remove('open');
  openSheetEl = null;
  $('#sheet-backdrop').classList.remove('show');
}
$('#sheet-backdrop').addEventListener('click', closeSheet);
$$('[data-close]').forEach(b => b.addEventListener('click', closeSheet));
$$('.sheet').forEach(sh => {
  let y0 = null;
  sh.querySelector('.sheet-grip')?.addEventListener('pointerdown', e => { y0 = e.clientY; });
  window.addEventListener('pointerup', e => { if (y0 != null && e.clientY - y0 > 60 && openSheetEl === sh) closeSheet(); y0 = null; });
});
document.addEventListener('pointerdown', unlockAudio, { capture: true });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openSheetEl) closeSheet(); });

// ---------- foto de perfil ----------
let photoTarget = null; // 'welcome' | 'profile'
let draftPhoto = profile?.photo || null;

function paintPick(el, name, photo) {
  el.querySelector('.pp-img').innerHTML = photo ? `<img src="${photo}" alt="">` : avatarHTML(name || '?', null);
  el.classList.toggle('has', !!photo);
}

function pickPhoto(target) { photoTarget = target; $('#photo-input').value = ''; $('#photo-input').click(); }

// recorta no centro, reduz para 192×192 e comprime em JPEG (fica leve para mandar)
function processImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const S = 192;
      const c = document.createElement('canvas');
      c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, S, S);
      URL.revokeObjectURL(url);
      let q = 0.85, data = c.toDataURL('image/jpeg', q);
      while (data.length > 120000 && q > 0.4) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
      resolve(data);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}

$('#photo-input').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    draftPhoto = await processImage(f);
    play('pop');
    if (photoTarget === 'welcome') paintPick($('#welcome-photo'), $('#welcome-name').value, draftPhoto);
    else paintPick($('#profile-photo'), $('#profile-name').value, draftPhoto);
  } catch { toast('Não consegui abrir essa imagem.', true); }
});
$('#welcome-photo').addEventListener('click', () => pickPhoto('welcome'));
$('#profile-photo .pp-circle').addEventListener('click', () => pickPhoto('profile'));
$('#profile-photo .pp-text b').addEventListener('click', () => pickPhoto('profile'));
$('#photo-remove').addEventListener('click', () => { draftPhoto = null; paintPick($('#profile-photo'), $('#profile-name').value, null); });
$('#welcome-name').addEventListener('input', () => { if (!draftPhoto) paintPick($('#welcome-photo'), $('#welcome-name').value, null); });
paintPick($('#welcome-photo'), '', draftPhoto);

$('#welcome-form').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#welcome-name').value.trim();
  if (!name) return;
  profile = { name, photo: draftPhoto };
  store.set('mdc_profile', profile);
  play('pop');
  hello();
});

function renderProfileChip() {
  if (!profile) return;
  $('.pc-avatar').innerHTML = avatarHTML(profile.name, profile.photo);
  $('.pc-name').textContent = profile.name;
}

$('#btn-profile').addEventListener('click', () => {
  $('#profile-name').value = profile.name;
  draftPhoto = profile.photo;
  paintPick($('#profile-photo'), profile.name, draftPhoto);
  openSheet('#sheet-profile');
});
$('#profile-save').addEventListener('click', async () => {
  const name = $('#profile-name').value.trim() || profile.name;
  const r = await emit('profile', { name, photo: draftPhoto });
  if (r.error) return toast(r.error, true);
  profile = { name, photo: draftPhoto };
  store.set('mdc_profile', profile);
  renderProfileChip();
  closeSheet();
  toast('Perfil atualizado ✨');
});

// ---------- conexão ----------
async function hello() {
  if (!profile) { show('screen-welcome'); setTimeout(() => $('#welcome-name').focus(), 300); return; }
  const r = await emit('hello', { token, name: profile.name, photo: profile.photo, board });
  token = r.token; myPid = r.pid;
  store.set('mdc_token', token);
  renderProfileChip();
  const target = currentTable || r.rejoin || pendingJoin;
  if (target && await joinTable(target, true)) return;
  if (!currentTable) show('screen-lobby');
}
socket.on('connect', () => { $('#conn-banner').classList.remove('show'); hello(); });
socket.on('disconnect', () => $('#conn-banner').classList.add('show'));

// ---------- lobby ----------
const GAME_INFO = {
  poker: { kicker: "Texas Hold'em · No Limit", title: 'Puxa uma cadeira', art: 'chips', empty: 'Crie uma mesa de poker e chame a galera.' },
  sueca: { kicker: 'Sueca · 4 jogadores em equipas', title: 'Quem é o teu parceiro?', art: 'cards', empty: 'Crie uma mesa de Sueca — são precisos 4 jogadores.' },
  uno: { kicker: 'UNO · +2 e +4 acumulam', title: 'Bora de UNO?', art: 'uno', empty: 'Crie uma mesa de UNO para 2 a 8 jogadores.' }
};

socket.on('lobby:tables', list => { tables = list; renderLobby(); });
socket.on('board', list => { board = list; store.set('mdc_board', list); if (lobbyGame === 'rank') renderBoard(); });

$('#game-tabs').addEventListener('click', e => {
  const b = e.target.closest('.game-tab');
  if (!b) return;
  lobbyGame = b.dataset.game;
  $$('.game-tab').forEach(x => x.classList.toggle('active', x === b));
  play('click');
  renderLobby();
});

function heroArt(kind) {
  if (kind === 'chips') return '<i class="hc c1"></i><i class="hc c2"></i><i class="hc c3"></i>';
  if (kind === 'uno') return '<span class="hu u1"></span><span class="hu u2"></span><span class="hu u3"></span>';
  return '<span class="hs s1">A<i>♥</i></span><span class="hs s2">7<i>♠</i></span><span class="hs s3">K<i>♦</i></span>';
}

function renderLobby() {
  const isRank = lobbyGame === 'rank';
  $('#lobby-games').hidden = isRank;
  $('#lobby-rank').hidden = !isRank;
  $('#btn-create').style.display = isRank ? 'none' : '';
  if (isRank) { renderBoard(true); return; }
  const info = GAME_INFO[lobbyGame];
  $('#hero').dataset.game = lobbyGame;
  $('#hero-kicker').textContent = info.kicker;
  $('#hero-title').textContent = info.title;
  const art = $('#hero-art');
  if (art.dataset.k !== info.art) { art.innerHTML = heroArt(info.art); art.dataset.k = info.art; }
  const list = tables.filter(t => t.game === lobbyGame);
  const playing = list.reduce((s, t) => s + t.seated, 0);
  $('#lobby-stats').textContent = list.length
    ? `${list.length} ${list.length === 1 ? 'mesa aberta' : 'mesas abertas'} · ${playing} ${playing === 1 ? 'jogador' : 'jogadores'}`
    : 'Nenhuma mesa aberta ainda — crie a primeira!';
  const el = $('#table-list');
  if (!list.length) { el.innerHTML = `<div class="empty-state"><span class="big">${lobbyGame === 'uno' ? '🎴' : lobbyGame === 'sueca' ? '🂡' : '🃏'}</span><b>Nenhuma mesa por aqui</b>${info.empty}</div>`; return; }
  el.innerHTML = list.map((t, k) => `
    <button class="tcard g-${t.game}" data-id="${esc(t.id)}" style="animation-delay:${k * 40}ms">
      <div>
        <h4>${esc(t.name)}</h4>
        <div class="tc-meta">${t.game === 'poker' ? `<span>Blinds ${fmt(t.sb)}/${fmt(t.bb)}</span><span>${fmt(t.startStack)} fichas</span>` : t.game === 'sueca' ? '<span>2 × 2 equipas</span><span>Partida a 4 jogos</span>' : '<span>Até 500 pontos</span><span>+2/+4 acumulam</span>'}<span>${t.turnTime}s</span></div>
        <div class="tc-players">
          <div class="tc-avs">${t.players.slice(0, 6).map(p => `<i title="${esc(p.name)}">${avatarHTML(p.name, p.photo)}</i>`).join('')}</div>
          <span class="tc-seats">${t.seated}/${t.maxSeats} lugares${t.watching > t.seated ? ` · ${t.watching - t.seated} assistindo` : ''}</span>
        </div>
      </div>
      <div class="tc-right">
        <span class="status-pill ${t.playing ? 'on' : 'off'}">${t.playing ? '● JOGANDO' : 'ESPERANDO'}</span>
        <span class="tc-join">${t.seated >= t.maxSeats ? 'Assistir' : 'Entrar'}</span>
      </div>
    </button>`).join('');
  el.querySelectorAll('.tcard').forEach(b => b.addEventListener('click', () => { play('click'); joinTable(b.dataset.id); }));
}

// ---------- ranking ----------
const RANK = {
  poker: { key: e => [e.poker.net, e.poker.won], main: e => fmt(e.poker.net), mainLabel: 'lucro', has: e => e.poker.hands > 0,
    cols: e => [[fmt(e.poker.won), 'mãos ganhas'], [fmt(e.poker.best), 'maior pote'], [fmt(e.poker.hands), 'mãos']] },
  sueca: { key: e => [e.sueca.matches, e.sueca.games], main: e => e.sueca.matches, mainLabel: 'partidas', has: e => e.sueca.hands > 0,
    cols: e => [[e.sueca.games, 'jogos'], [e.sueca.played ? Math.round(100 * e.sueca.matches / e.sueca.played) + '%' : '—', 'aproveit.'], [e.sueca.hands, 'mãos']] },
  uno: { key: e => [e.uno.wins, e.uno.points], main: e => e.uno.wins, mainLabel: 'vitórias', has: e => e.uno.rounds > 0,
    cols: e => [[fmt(e.uno.points), 'pontos'], [e.uno.titles, 'títulos'], [e.uno.rounds, 'rodadas']] }
};
$('#rank-tabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  rankGame = b.dataset.g;
  $$('#rank-tabs button').forEach(x => x.classList.toggle('sel', x === b));
  play('click');
  renderBoard(true);
});
let boardSig = '';
function renderBoard(force) {
  const sig = rankGame + JSON.stringify(board) + myPid;
  if (!force && sig === boardSig) return;
  boardSig = sig;
  $('#leaderboard').classList.toggle('anim', !!force);
  const R = RANK[rankGame];
  const rows = board.filter(R.has).sort((a, b) => { const ka = R.key(a), kb = R.key(b); return kb[0] - ka[0] || kb[1] - ka[1]; });
  const el = $('#leaderboard');
  if (!rows.length) { el.innerHTML = '<div class="empty-state"><span class="big">🏆</span><b>Ninguém no ranking ainda</b>Joguem umas partidas que o placar aparece aqui.</div>'; return; }
  const podium = rows.slice(0, 3);
  const order = [1, 0, 2].filter(k => podium[k]);
  el.innerHTML = `
    <div class="podium">${order.map(k => { const e = podium[k]; return `
      <div class="pod p${k + 1} ${e.pid === myPid ? 'me' : ''}" style="animation-delay:${k * 120}ms">
        <div class="pod-av">${avatarHTML(e.name, e.photo)}<span class="medal">${['🥇', '🥈', '🥉'][k]}</span></div>
        <b>${esc(e.name)}</b><span class="pod-main">${R.main(e)}</span><small>${R.mainLabel}</small>
        <div class="pod-bar"><span>${k + 1}</span></div>
      </div>`; }).join('')}</div>
    <div class="lb-list">${rows.map((e, k) => `
      <div class="lb-row ${e.pid === myPid ? 'me' : ''}" style="animation-delay:${Math.min(k, 12) * 35}ms">
        <span class="lb-pos">${k + 1}</span><span class="lb-av">${avatarHTML(e.name, e.photo)}</span>
        <span class="lb-name">${esc(e.name)}${e.pid === myPid ? ' <em>você</em>' : ''}</span>
        <span class="lb-main"><b>${R.main(e)}</b><small>${R.mainLabel}</small></span>
        ${R.cols(e).map(([v, l]) => `<span class="lb-col"><b>${v}</b><small>${l}</small></span>`).join('')}
      </div>`).join('')}</div>
    <p class="lb-note">O ranking é guardado nos celulares de quem joga e volta sozinho quando o servidor acorda.</p>`;
}

async function share(url, text) {
  try { if (navigator.share) { await navigator.share({ title: 'Mesa dos Crias', text, url }); return; } } catch { return; }
  try { await navigator.clipboard.writeText(url); toast('Link copiado! Manda no grupo 📲'); } catch { prompt('Copie o link:', url); }
}
$('#btn-invite').addEventListener('click', () => share(location.origin, 'Bora jogar na Mesa dos Crias! 🃏'));

// ---------- criar mesa ----------
const createOpts = {
  blinds: { list: [[1, '1/2'], [5, '5/10'], [10, '10/20'], [25, '25/50'], [50, '50/100']], v: 10 },
  stack: { list: [[1000, '1.000'], [2000, '2.000'], [5000, '5.000'], [10000, '10.000']], v: 2000 },
  seats: { list: [[2, '2'], [4, '4'], [6, '6'], [8, '8']], v: 6 },
  time: { list: [[15, '15s'], [25, '25s'], [40, '40s'], [60, '60s']], v: 25 }
};
function chipSelect(el, opt, onPick) {
  el.innerHTML = '';
  opt.list.forEach(([v, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = v === opt.v ? 'sel' : '';
    b.onclick = () => { opt.v = v; el.querySelectorAll('button').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); play('click'); onPick && onPick(v); };
    el.appendChild(b);
  });
}
chipSelect($('#create-blinds'), createOpts.blinds);
chipSelect($('#create-stack'), createOpts.stack);
chipSelect($('#create-seats'), createOpts.seats);
chipSelect($('#create-time'), createOpts.time);
$('#btn-create').addEventListener('click', () => {
  const g = lobbyGame;
  $('#create-title').textContent = g === 'poker' ? 'Nova mesa de Poker' : g === 'sueca' ? 'Nova mesa de Sueca' : 'Nova mesa de UNO';
  $('#create-poker').hidden = g !== 'poker';
  $('#create-seats-box').hidden = g === 'sueca';
  $('#create-note').textContent = g === 'sueca' ? '4 lugares: quem senta frente a frente joga junto. Escolham os lugares para montar as equipas.' : '';
  $('#create-name').value = '';
  $('#create-name').placeholder = `Mesa do ${profile?.name || 'Cria'}`;
  openSheet('#sheet-create');
});
$('#create-go').addEventListener('click', async () => {
  const r = await emit('table:create', {
    game: lobbyGame, name: $('#create-name').value.trim(), sb: createOpts.blinds.v, startStack: createOpts.stack.v,
    maxSeats: createOpts.seats.v, turnTime: createOpts.time.v
  });
  if (r.error) return toast(r.error, true);
  closeSheet();
  await joinTable(r.id);
  sit(null);
});

// ---------- mesa ----------
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* */ }
}

async function joinTable(id, silent = false) {
  const prevTable = currentTable;
  currentTable = id;
  if (prevTable !== id) { $('#chat-list').innerHTML = ''; chatUnread = 0; updateBadge(); }
  const r = await emit('table:join', { id });
  if (r.error) {
    if (!silent) toast(r.error, true);
    currentTable = null;
    history.replaceState(null, '', location.pathname);
    show('screen-lobby');
    return false;
  }
  history.replaceState(null, '', '?mesa=' + id);
  show('screen-table');
  keepAwake(true);
  return true;
}

async function leaveTable() {
  await emit('table:leave');
  currentTable = null;
  currentGame = null;
  st = null;
  Object.values(views).forEach(v => { v.st = null; });
  stage.cfg = null;
  stage.clearTimers();
  history.replaceState(null, '', location.pathname);
  keepAwake(false);
  show('screen-lobby');
}
$('#btn-leave').addEventListener('click', () => {
  const me = st && st.you >= 0 ? st.seats[st.you] : null;
  const busy = st && me && (st.game === 'poker' ? (me.inHand && !me.folded && ['preflop', 'flop', 'turn', 'river'].includes(st.phase)) : st.phase !== 'waiting');
  if (busy && !confirm(st.game === 'sueca' ? 'Sair agora interrompe a partida dos 4. Quer mesmo sair?' : 'Sair agora desiste da rodada atual. Quer mesmo sair?')) return;
  leaveTable();
});

async function sit(seat) {
  const r = await emit('table:sit', { seat });
  if (r.error) toast(r.error, true);
  else { play('pop'); if (settings.vibrate) vibrate(15); }
}

socket.on('table:state', s => {
  if (s.id !== currentTable) return;
  if (currentGame && currentGame !== s.game) { Object.values(views).forEach(v => { v.st = null; }); stage.cfg = null; }
  currentGame = s.game;
  st = s;
  document.body.dataset.game = s.game;
  $('#tt-name').textContent = s.name;
  $('#tt-blinds').textContent = s.game === 'poker' ? `Hold'em · Blinds ${fmt(s.sb)}/${fmt(s.bb)}` : s.game === 'sueca' ? 'Sueca · partida a 4 jogos' : `UNO · até ${s.target} pontos`;
  views[s.game].update(s);
});

// ---------- menu ----------
$('#btn-menu').addEventListener('click', () => {
  const me = st && st.you >= 0 ? st.seats[st.you] : null;
  $$('.poker-only').forEach(b => { b.hidden = !st || st.game !== 'poker'; });
  $('#menu-sitout').textContent = st?.me?.sitOut ? '▶️ Voltar ao jogo' : '⏸️ Ficar ausente (pular mãos)';
  $('#menu-sitout').disabled = !me;
  $('#menu-stand').disabled = !me;
  $('#menu-rebuy').disabled = !(st?.me?.canRebuy);
  openSheet('#sheet-menu');
});
$('#menu-share').addEventListener('click', () => { closeSheet(); share(location.origin + '/?mesa=' + currentTable, `Senta aí na mesa "${st?.name}" 🃏`); });
$('#menu-sitout').addEventListener('click', async () => { closeSheet(); await emit('table:sitout', { value: !st?.me?.sitOut }); });
$('#menu-rebuy').addEventListener('click', async () => { closeSheet(); const r = await emit('table:rebuy'); if (r.error) toast(r.error, true); else { play('chips'); toast('Fichas recarregadas 💰'); } });
$('#menu-stand').addEventListener('click', async () => {
  if (st && st.game === 'sueca' && st.phase !== 'waiting' && !confirm('Levantar agora interrompe a partida. Continuar?')) return;
  closeSheet(); await emit('table:stand');
});
$('#menu-rules').addEventListener('click', () => { buildRules(); openSheet('#sheet-rules'); });

function buildRules() {
  const g = st ? st.game : 'poker';
  const body = $('#rules-body');
  body.innerHTML = '';
  if (g === 'poker') {
    $('#rules-title').textContent = 'Ranking das mãos';
    [['Royal Flush', 'A, K, Q, J e 10 do mesmo naipe', ['As', 'Ks', 'Qs', 'Js', 'Ts']], ['Straight Flush', 'Sequência do mesmo naipe', ['9h', '8h', '7h', '6h', '5h']],
      ['Quadra', 'Quatro cartas iguais', ['Kd', 'Kc', 'Kh', 'Ks', '3d']], ['Full House', 'Trinca + par', ['Qs', 'Qh', 'Qd', '7c', '7s']],
      ['Flush', 'Cinco cartas do mesmo naipe', ['Ad', 'Jd', '8d', '6d', '2d']], ['Sequência', 'Cinco cartas em sequência', ['Tc', '9d', '8s', '7h', '6c']],
      ['Trinca', 'Três cartas iguais', ['8h', '8s', '8c', 'Kd', '4s']], ['Dois Pares', 'Dois pares diferentes', ['Jc', 'Jh', '5s', '5d', 'Ah']],
      ['Par', 'Duas cartas iguais', ['Ac', 'Ad', '9s', '6h', '3c']], ['Carta Alta', 'Nenhuma combinação', ['Ah', 'Qc', '9d', '5s', '2h']]
    ].forEach(([n, d, cards], k) => {
      const row = document.createElement('div');
      row.className = 'rank-row';
      row.innerHTML = `<span class="rn">${k + 1}</span><span class="rt"><b>${n}</b><small>${d}</small></span><span class="rc"></span>`;
      cards.forEach(c => row.querySelector('.rc').appendChild(createCard(c)));
      body.appendChild(row);
    });
  } else if (g === 'sueca') {
    $('#rules-title').textContent = 'Sueca';
    body.innerHTML = `<div class="rules-text">
      <p><b>Equipas:</b> quem está frente a frente joga junto. Joga-se para a direita (sentido contrário ao relógio).</p>
      <p><b>Trunfo:</b> a última carta do baralhador mostra o naipe de trunfo da mão.</p>
      <p><b>Assistir:</b> é obrigatório jogar o naipe que saiu. Sem ele, pode cortar com trunfo ou jogar outra carta (o app só deixa jogadas válidas).</p>
      <p><b>Força das cartas:</b> Ás › 7 › Rei › Valete › Dama › 6 › 5 › 4 › 3 › 2.</p>
      <p><b>Pontos:</b> Ás 11 · 7 (bisca) 10 · Rei 4 · Valete 3 · Dama 2. Total 120.</p>
      <p><b>Jogos:</b> 61 a 90 pontos = 1 jogo · 91 a 119 = 2 · as 120 = 4 · 60 a 60 = empate. Ganha a partida quem chegar a 4 jogos.</p></div>`;
    const row = document.createElement('div');
    row.className = 'rank-row';
    row.innerHTML = '<span class="rt"><b>Da mais forte para a mais fraca</b></span><span class="rc"></span>';
    ['Ah', '7h', 'Kh', 'Jh', 'Qh'].forEach(c => row.querySelector('.rc').appendChild(createCard(c)));
    body.prepend(row);
  } else {
    $('#rules-title').textContent = 'UNO';
    body.innerHTML = `<div class="rules-text">
      <p><b>Objetivo:</b> ficar sem cartas. Quem bate ganha os pontos das cartas que sobraram nas mãos dos outros (números = valor, ação = 20, curingas = 50). Primeiro a 500 é campeão.</p>
      <p><b>Jogar:</b> mesma cor, mesmo número/símbolo, ou um curinga.</p>
      <p><b>⊘ Bloqueio</b> pula o próximo · <b>⇄ Inverter</b> muda o sentido · <b>+2</b> e <b>+4</b> fazem o próximo comprar.</p>
      <p><b>Regra da casa — acumular:</b> recebeu +2? Pode jogar outro +2 ou um +4 e passar a conta somada. Recebeu +4? Só um +4 acumula.</p>
      <p><b>Regra da casa — comprar até poder jogar:</b> quem compra continua comprando até sair uma carta que sirva, e pode jogá-la ou passar.</p></div>`;
    const row = document.createElement('div');
    row.className = 'rank-row uno-row';
    [{ id: 1, c: 'r', v: '7' }, { id: 2, c: 'b', v: 'S' }, { id: 3, c: 'g', v: 'R' }, { id: 4, c: 'y', v: 'D' }, { id: 5, c: 'w', v: 'W' }, { id: 6, c: 'w', v: 'F' }]
      .forEach(k => row.appendChild(createUnoCard(k)));
    body.prepend(row);
  }
}

// ---------- chat e reações ----------
function updateBadge() {
  const b = $('#chat-badge');
  b.textContent = chatUnread > 9 ? '9+' : chatUnread;
  b.classList.toggle('show', chatUnread > 0);
}
socket.on('chat:msg', m => {
  const list = $('#chat-list');
  const el = document.createElement('div');
  if (m.system) { el.className = 'msg sys'; el.innerHTML = `<span>${esc(m.text)}</span>`; }
  else {
    el.className = 'msg' + (m.pid === myPid ? ' mine' : '');
    el.innerHTML = `<span class="m-av">${avatarHTML(m.name, m.photo)}</span><div class="m-body"><div class="m-name">${esc(m.name)}</div>${esc(m.text)}</div>`;
    stage.chatPop(st, m.pid, m.text);
    if (m.pid !== myPid) play('pop');
    if (openSheetEl !== $('#sheet-chat') && m.pid !== myPid) { chatUnread++; updateBadge(); }
  }
  list.appendChild(el);
  while (list.children.length > 150) list.firstChild.remove();
  list.scrollTop = list.scrollHeight;
});
$('#btn-chat').addEventListener('click', () => { chatUnread = 0; updateBadge(); openSheet('#sheet-chat'); const l = $('#chat-list'); l.scrollTop = l.scrollHeight; });
$('#chat-form').addEventListener('submit', async e => {
  e.preventDefault();
  const inp = $('#chat-input');
  const text = inp.value.trim();
  if (!text) return;
  inp.value = '';
  await emit('chat', { text });
});
REACTIONS.forEach(r => {
  const b = document.createElement('button');
  b.textContent = r;
  b.onclick = () => { emit('react', { emoji: r }); closeSheet(); };
  $('#react-grid').appendChild(b);
});
$('#btn-react').addEventListener('click', () => openSheet('#sheet-react'));
socket.on('react', ({ pid, emoji }) => stage.reaction(st, pid, emoji));

// ---------- personalização ----------
function buildThemeSheet() {
  const box = $('#theme-options');
  box.innerHTML = '';
  const group = (title, items, key, render) => {
    const g = document.createElement('div');
    g.className = 'opt-group';
    g.innerHTML = `<h4>${title}</h4><div class="swatches"></div>`;
    const sw = g.querySelector('.swatches');
    items.forEach(it => {
      const b = document.createElement('button');
      b.className = 'sw' + (settings[key] === it.id ? ' sel' : '');
      b.innerHTML = render(it) + `<span>${it.name}</span>`;
      b.onclick = () => {
        settings[key] = it.id;
        sw.querySelectorAll('.sw').forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        commitSettings();
        play(key === 'back' || key === 'face' ? 'flip' : 'click');
      };
      sw.appendChild(b);
    });
    box.appendChild(g);
  };
  group('Cor da mesa', FELTS, 'felt', f => `<div class="sw-box" style="background:radial-gradient(ellipse at 50% 40%, ${f.c}cc, ${f.c} 55%, #000c 130%)"></div>`);
  group('Borda da mesa', RAILS, 'rail', r => `<div class="sw-box rail-sw" data-v="${r.id}"><div style="position:absolute;inset:18%;border-radius:999px;background:radial-gradient(ellipse at 50% 40%, var(--felt-hi), var(--felt) 60%, var(--felt-lo))"></div></div>`);
  group('Verso das cartas', BACKS, 'back', b => `<div class="sw-box back-sw" data-v="${b.id}"></div>`);
  group('Frente das cartas', FACES, 'face', f => `<div class="sw-box face-sw fsw-${f.id}"></div>`);
  group('Ambiente', ROOMS, 'room', r => `<div class="sw-box" style="background:radial-gradient(ellipse at 50% 30%, ${r.c}, #000 120%)"></div>`);
  box.querySelectorAll('.face-sw').forEach(el => el.appendChild(createCard('Ad')));
  const sp = document.createElement('div');
  sp.className = 'opt-group';
  sp.innerHTML = '<h4>Velocidade das animações</h4><div class="chip-select" id="speed-sel"></div>';
  box.appendChild(sp);
  chipSelect(sp.querySelector('#speed-sel'), { list: SPEEDS.map(s => [s.id, s.name]), v: settings.speed }, v => { settings.speed = v; commitSettings(); });
  const tg = document.createElement('div');
  tg.className = 'opt-group';
  tg.innerHTML = `<h4>Sons e vibração</h4>
    <div class="toggle-row">🔊 Sons do jogo <button class="switch ${settings.sound ? 'on' : ''}" data-k="sound" aria-label="Sons"></button></div>
    <div class="toggle-row">📳 Vibrar na minha vez <button class="switch ${settings.vibrate ? 'on' : ''}" data-k="vibrate" aria-label="Vibração"></button></div>`;
  tg.querySelectorAll('.switch').forEach(s => s.addEventListener('click', () => {
    settings[s.dataset.k] = !settings[s.dataset.k];
    s.classList.toggle('on', settings[s.dataset.k]);
    commitSettings();
    play('click');
  }));
  box.appendChild(tg);
  updatePreview();
}
function updatePreview() {
  const t = $('.tp-table');
  t.className = 'tp-table rail-sw';
  t.dataset.v = settings.rail;
  const cards = $('#tp-cards');
  cards.className = 'tp-cards fsw-' + settings.face;
  if (!cards.children.length) { ['Ah', 'Ks', 'Qd'].forEach(c => cards.appendChild(createCard(c))); cards.appendChild(createCard('??')); }
}
function commitSettings() {
  saveSettings(settings);
  spd = applySettings(settings);
  setSound(settings.sound);
  updatePreview();
}
$('#btn-theme').addEventListener('click', () => { buildThemeSheet(); openSheet('#sheet-theme'); });
$('#btn-lobby-theme').addEventListener('click', () => { buildThemeSheet(); openSheet('#sheet-theme'); });

// ---------- confete ----------
function confetti() {
  const cv = $('#confetti');
  const ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = ['#f6c453', '#ff5a6a', '#36d399', '#4aa3ff', '#c084fc', '#fff'];
  const parts = Array.from({ length: 170 }, (_, k) => ({
    x: k % 2 ? innerWidth * 0.15 : innerWidth * 0.85, y: innerHeight * 0.75,
    vx: (k % 2 ? 1 : -1) * (Math.random() * 9 + 3), vy: -Math.random() * 17 - 8,
    r: Math.random() * 7 + 4, c: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, shape: Math.random() < 0.6
  }));
  const t0 = performance.now();
  const frame = now => {
    const t = now - t0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach(p => {
      p.vy += 0.36; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, 1 - t / 3000);
      ctx.fillStyle = p.c;
      if (p.shape) ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); else { ctx.beginPath(); ctx.arc(0, 0, p.r / 3, 0, 7); ctx.fill(); }
      ctx.restore();
    });
    if (t < 3000) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(frame);
}

// início
if (!profile) show('screen-welcome');
else { renderProfileChip(); show(pendingJoin ? 'screen-table' : 'screen-lobby'); }
