// Mesa dos Crias — app principal (telas, conexão, ações, personalização)
import { FELTS, RAILS, BACKS, FACES, ROOMS, SPEEDS, AVATARS, REACTIONS, loadSettings, saveSettings, applySettings } from './themes.js';
import { play, unlockAudio, setSound, vibrate } from './sound.js';
import { createCard } from './cards.js';
import { TableView, fmt, esc } from './table.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

// ---------- estado ----------
let settings = loadSettings();
let spd = applySettings(settings);
setSound(settings.sound);

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } }
};
let profile = store.get('mdc_profile', null); // { name, avatar }
let token = store.get('mdc_token', null);
let myPid = null;
let currentTable = null;
let st = null;
let tables = [];
let pre = { key: '', checkFold: false, callAny: false };
let raiseOpen = false;
let raiseValue = 0;
let lastTurnKey = '';
let chatUnread = 0;
const pendingJoin = new URLSearchParams(location.search).get('mesa');

const socket = io({ transports: ['websocket', 'polling'] });
const emit = (ev, data = {}) => new Promise(res => socket.emit(ev, data, r => res(r || {})));

const view = new TableView({
  onSit: seat => sit(seat),
  onMyTurn: () => {},
  spd: () => spd,
  vibrate: () => settings.vibrate,
  confetti: () => confetti()
});

// ---------- utilidades ----------
function toast(text, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = text;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 3300);
}

function show(screenId) {
  $$('.screen').forEach(s => {
    if (s.id === screenId) {
      s.classList.add('active');
      requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('visible')));
    } else { s.classList.remove('active', 'visible'); }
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
// arrastar para baixo fecha
$$('.sheet').forEach(sh => {
  let y0 = null;
  sh.querySelector('.sheet-grip')?.addEventListener('pointerdown', e => { y0 = e.clientY; });
  window.addEventListener('pointerup', e => { if (y0 != null && e.clientY - y0 > 60 && openSheetEl === sh) closeSheet(); y0 = null; });
});

document.addEventListener('pointerdown', unlockAudio, { capture: true });

function avatarGrid(el, selected, onPick) {
  el.innerHTML = '';
  AVATARS.forEach(a => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'avatar-opt' + (a === selected ? ' sel' : '');
    b.textContent = a;
    b.onclick = () => {
      el.querySelectorAll('.avatar-opt').forEach(x => x.classList.remove('sel'));
      b.classList.add('sel');
      onPick(a);
      play('click');
    };
    el.appendChild(b);
  });
}

// ---------- boas-vindas / perfil ----------
let pickedAvatar = profile?.avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)];
avatarGrid($('#welcome-avatars'), pickedAvatar, a => { pickedAvatar = a; });
$('#welcome-form').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#welcome-name').value.trim();
  if (!name) return;
  profile = { name, avatar: pickedAvatar };
  store.set('mdc_profile', profile);
  play('pop');
  hello();
});

function renderProfileChip() {
  if (!profile) return;
  $('.pc-avatar').textContent = profile.avatar;
  $('.pc-name').textContent = profile.name;
}

let profAvatar = null;
$('#btn-profile').addEventListener('click', () => {
  $('#profile-name').value = profile.name;
  profAvatar = profile.avatar;
  avatarGrid($('#profile-avatars'), profAvatar, a => { profAvatar = a; });
  openSheet('#sheet-profile');
});
$('#profile-save').addEventListener('click', async () => {
  const name = $('#profile-name').value.trim() || profile.name;
  profile = { name, avatar: profAvatar };
  store.set('mdc_profile', profile);
  renderProfileChip();
  await emit('profile', profile);
  closeSheet();
  toast('Perfil atualizado ✨');
});

// ---------- conexão ----------
async function hello() {
  if (!profile) { show('screen-welcome'); setTimeout(() => $('#welcome-name').focus(), 300); return; }
  const r = await emit('hello', { token, ...profile });
  token = r.token; myPid = r.pid;
  store.set('mdc_token', token);
  renderProfileChip();
  const target = currentTable || r.rejoin || pendingJoin;
  if (target) {
    const ok = await joinTable(target, true);
    if (ok) return;
  }
  if (!currentTable) show('screen-lobby');
}

socket.on('connect', () => { $('#conn-banner').classList.remove('show'); hello(); });
socket.on('disconnect', () => $('#conn-banner').classList.add('show'));
socket.io.on('reconnect_attempt', () => $('#conn-banner').classList.add('show'));

// ---------- lobby ----------
socket.on('lobby:tables', list => { tables = list; renderLobby(); });

function renderLobby() {
  const el = $('#table-list');
  const playing = tables.reduce((s, t) => s + t.seated, 0);
  $('#lobby-stats').textContent = tables.length
    ? `${tables.length} ${tables.length === 1 ? 'mesa aberta' : 'mesas abertas'} · ${playing} ${playing === 1 ? 'jogador' : 'jogadores'} sentados`
    : 'Nenhuma mesa aberta ainda — crie a primeira!';
  if (!tables.length) {
    el.innerHTML = `<div class="empty-state"><span class="big">🃏</span><b>Nenhuma mesa por aqui</b>Crie uma mesa e chame a galera pelo botão Convidar.</div>`;
    return;
  }
  el.innerHTML = tables.map((t, k) => `
    <button class="tcard" data-id="${esc(t.id)}" style="animation-delay:${k * 40}ms">
      <div>
        <h4>${esc(t.name)}</h4>
        <div class="tc-meta"><span>Blinds ${fmt(t.sb)}/${fmt(t.bb)}</span><span>${fmt(t.startStack)} fichas</span><span>${t.turnTime}s</span></div>
        <div class="tc-players">
          <div class="tc-avs">${t.players.slice(0, 6).map(p => `<i title="${esc(p.name)}">${esc(p.avatar)}</i>`).join('')}</div>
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

async function share(url, text) {
  try {
    if (navigator.share) { await navigator.share({ title: 'Mesa dos Crias', text, url }); return; }
  } catch { return; }
  try { await navigator.clipboard.writeText(url); toast('Link copiado! Manda no grupo 📲'); }
  catch { prompt('Copie o link:', url); }
}
$('#btn-invite').addEventListener('click', () => share(location.origin, 'Bora jogar poker na Mesa dos Crias! 🃏'));

// criar mesa
const createOpts = {
  blinds: { list: [[1, '1/2'], [5, '5/10'], [10, '10/20'], [25, '25/50'], [50, '50/100']], v: 10 },
  stack: { list: [[1000, '1.000'], [2000, '2.000'], [5000, '5.000'], [10000, '10.000']], v: 2000 },
  seats: { list: [[2, '2'], [4, '4'], [6, '6'], [8, '8']], v: 6 },
  time: { list: [[15, '15s'], [25, '25s'], [40, '40s'], [60, '60s']], v: 25 }
};
function chipSelect(el, opt) {
  el.innerHTML = '';
  opt.list.forEach(([v, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = v === opt.v ? 'sel' : '';
    b.onclick = () => { opt.v = v; el.querySelectorAll('button').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); play('click'); };
    el.appendChild(b);
  });
}
chipSelect($('#create-blinds'), createOpts.blinds);
chipSelect($('#create-stack'), createOpts.stack);
chipSelect($('#create-seats'), createOpts.seats);
chipSelect($('#create-time'), createOpts.time);
$('#btn-create').addEventListener('click', () => {
  $('#create-name').value = '';
  $('#create-name').placeholder = `Mesa do ${profile?.name || 'Cria'}`;
  openSheet('#sheet-create');
});
$('#create-go').addEventListener('click', async () => {
  const r = await emit('table:create', {
    name: $('#create-name').value.trim(), sb: createOpts.blinds.v, startStack: createOpts.stack.v,
    maxSeats: createOpts.seats.v, turnTime: createOpts.time.v
  });
  if (r.error) return toast(r.error, true);
  closeSheet();
  await joinTable(r.id);
  sit(null);
});

$$('.game-tab.soon').forEach(b => b.addEventListener('click', () => toast(`${b.textContent.replace('em breve', '').trim()} está chegando em breve! 🔜`)));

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
  currentTable = id; // o estado da mesa pode chegar antes da resposta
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
  st = null;
  view.st = null;
  history.replaceState(null, '', location.pathname);
  keepAwake(false);
  show('screen-lobby');
}
$('#btn-leave').addEventListener('click', () => {
  if (st && st.you >= 0 && st.seats[st.you]?.inHand && !st.seats[st.you].folded && ['preflop', 'flop', 'turn', 'river'].includes(st.phase)) {
    if (!confirm('Sair agora desiste da mão atual. Quer mesmo sair?')) return;
  }
  leaveTable();
});

async function sit(seat) {
  const r = await emit('table:sit', { seat });
  if (r.error) toast(r.error, true);
  else { play('pop'); if (settings.vibrate) vibrate(15); }
}

socket.on('table:state', s => {
  if (s.id !== currentTable) return;
  st = s;
  $('#tt-name').textContent = s.name;
  $('#tt-blinds').textContent = `Hold'em · Blinds ${fmt(s.sb)}/${fmt(s.bb)}`;
  view.update(s);
  updateDock();
});

// ---------- ações ----------
const BETTING = ['preflop', 'flop', 'turn', 'river'];

function updateDock() {
  const dock = $('#dock');
  const a = st.actions;
  const me = st.you >= 0 ? st.seats[st.you] : null;
  const inHand = me && me.inHand && !me.folded && BETTING.includes(st.phase);

  // pré-ações valem só para a rodada atual
  const preKey = st.handId + ':' + st.phase;
  if (pre.key !== preKey) pre = { key: preKey, checkFold: false, callAny: false };

  const turnKey = a ? `${st.handId}:${st.phase}:${st.currentBet}:${a.myBet}` : '';
  if (a && turnKey !== lastTurnKey) {
    lastTurnKey = turnKey;
    raiseOpen = false;
    if (pre.checkFold) { pre.checkFold = false; return act(a.canCheck ? 'check' : 'fold'); }
    if (pre.callAny) { pre.callAny = false; return act(a.canCheck ? 'check' : 'call'); }
  }
  if (!a) { lastTurnKey = ''; raiseOpen = false; }

  dock.classList.toggle('my-turn', !!a);
  $('#raise-panel').classList.toggle('open', !!a && raiseOpen);

  const hn = $('#my-hand-name');
  const hText = me && me.inHand && !me.folded && st.myHand ? 'Seu jogo: ' + st.myHand : '';
  hn.textContent = hText;
  hn.classList.toggle('show', !!hText);

  if (a) {
    const callBtn = $('[data-act=call]');
    if (a.canCheck) $('#call-label').innerHTML = 'Passar';
    else if (a.toCall >= me.stack) $('#call-label').innerHTML = `All-in<small>${fmt(a.toCall)}</small>`;
    else $('#call-label').innerHTML = `Pagar<small>${fmt(a.toCall)}</small>`;
    callBtn.dataset.mode = a.canCheck ? 'check' : 'call';
    const raiseBtn = $('[data-act=raise]');
    const onlyAllIn = a.canRaise && a.maxRaiseTo <= a.minRaiseTo;
    raiseBtn.style.visibility = a.canRaise && a.toCall < me.stack ? 'visible' : 'hidden';
    if (onlyAllIn) $('#raise-label').innerHTML = `All-in<small>${fmt(a.maxRaiseTo)}</small>`;
    else if (raiseOpen) $('#raise-label').innerHTML = `${raiseValue >= a.maxRaiseTo ? 'All-in' : 'Confirmar'}<small>${fmt(raiseValue)}</small>`;
    else $('#raise-label').innerHTML = a.isBet ? 'Apostar' : 'Aumentar';
    if (raiseOpen) syncRaise();
    return;
  }

  // barra de espera
  const wb = $('#wait-bar');
  let html = '';
  if (st.you < 0) {
    const free = st.seats.some(p => !p);
    html = `<div class="wait-msg">${free ? '👀 Você está assistindo. Toque em <b>＋ Sentar</b> para jogar.' : 'Mesa cheia — assistindo a partida 🍿'}</div>`;
  } else if (inHand) {
    html = `<button class="pre ${pre.checkFold ? 'on' : ''}" data-pre="checkFold">Passar / Desistir</button>
            <button class="pre ${pre.callAny ? 'on' : ''}" data-pre="callAny">Pagar qualquer</button>`;
  } else if (st.me && st.me.stack === 0 && st.me.canRebuy) {
    html = `<div class="wait-msg" style="padding-bottom:6px">Acabaram suas fichas 😅</div><button class="btn btn-primary" data-do="rebuy">💰 Recomprar ${fmt(st.startStack)}</button>`;
  } else if (st.me && st.me.sitOut) {
    html = `<button class="btn btn-primary" data-do="back">▶️ Voltar ao jogo</button>`;
  } else if (me && me.folded && BETTING.includes(st.phase)) {
    html = `<div class="wait-msg">Você desistiu desta mão · aguarde a próxima</div>`;
  } else if (st.phase === 'ended' && st.result && !st.result.showdown && st.result.winners.some(w => w.seat === st.you) && me && !me.shown) {
    html = `<button class="btn btn-ghost" data-do="show">👀 Mostrar minhas cartas</button>`;
  } else if (me && !me.inHand && BETTING.includes(st.phase)) {
    html = `<div class="wait-msg">Você entra na próxima mão 🃏</div>`;
  } else {
    html = `<div class="wait-msg">&nbsp;</div>`;
  }
  if (wb.innerHTML !== html) wb.innerHTML = html;
}

$('#wait-bar').addEventListener('click', async e => {
  const p = e.target.closest('[data-pre]');
  if (p) {
    const k = p.dataset.pre;
    const other = k === 'checkFold' ? 'callAny' : 'checkFold';
    pre[k] = !pre[k];
    if (pre[k]) pre[other] = false;
    play('click');
    updateDock();
    return;
  }
  const d = e.target.closest('[data-do]');
  if (!d) return;
  play('click');
  if (d.dataset.do === 'rebuy') { const r = await emit('table:rebuy'); if (r.error) toast(r.error, true); else play('chips'); }
  if (d.dataset.do === 'back') await emit('table:sitout', { value: false });
  if (d.dataset.do === 'show') await emit('table:show');
});

async function act(type, amount) {
  $('#dock').classList.remove('my-turn');
  $('#raise-panel').classList.remove('open');
  raiseOpen = false;
  if (settings.vibrate) vibrate(12);
  const r = await emit('table:action', { type, amount });
  if (r.error) { toast(r.error, true); if (st) updateDock(); }
}

function ripple(btn, e) {
  const r = btn.getBoundingClientRect();
  btn.style.setProperty('--x', (e.clientX - r.left) + 'px');
  btn.style.setProperty('--y', (e.clientY - r.top) + 'px');
  btn.classList.add('ripple');
  setTimeout(() => btn.classList.remove('ripple'), 30);
}

$('#action-bar').addEventListener('pointerdown', e => { const b = e.target.closest('.act'); if (b) ripple(b, e); });
$('#action-bar').addEventListener('click', e => {
  const b = e.target.closest('.act');
  if (!b || !st || !st.actions) return;
  handleAct(b.dataset.act, b);
});

function handleAct(kind) {
  const a = st.actions;
  if (!a) return;
  if (kind === 'fold') {
    if (a.canCheck && !confirm('Você pode passar de graça. Quer mesmo desistir?')) return;
    return act('fold');
  }
  if (kind === 'call') return act(a.canCheck ? 'check' : 'call');
  if (kind === 'raise') {
    if (!a.canRaise) return;
    if (a.maxRaiseTo <= a.minRaiseTo) return act('allin');
    if (!raiseOpen) {
      raiseOpen = true;
      raiseValue = a.minRaiseTo;
      play('click');
      updateDock();
      return;
    }
    return raiseValue >= a.maxRaiseTo ? act('allin') : act('raise', raiseValue);
  }
}

// painel de aumento
const range = $('#rp-range');
range.max = 1000;
function valueToRange(v, a) { const t = (v - a.minRaiseTo) / Math.max(1, a.maxRaiseTo - a.minRaiseTo); return Math.round(Math.sqrt(Math.max(0, t)) * 1000); }
function rangeToValue(r, a) {
  const t = Math.pow(r / 1000, 2);
  let v = a.minRaiseTo + t * (a.maxRaiseTo - a.minRaiseTo);
  if (v < a.maxRaiseTo) v = Math.max(a.minRaiseTo, Math.round(v / st.sb) * st.sb);
  return Math.min(a.maxRaiseTo, Math.round(v));
}
function setRaise(v, fromRange = false) {
  const a = st.actions; if (!a) return;
  const nv = Math.max(a.minRaiseTo, Math.min(a.maxRaiseTo, Math.round(v)));
  if (nv !== raiseValue) play('tick');
  raiseValue = nv;
  if (!fromRange) range.value = valueToRange(raiseValue, a);
  syncRaise();
  $('#raise-label').innerHTML = `${raiseValue >= a.maxRaiseTo ? 'All-in' : 'Confirmar'}<small>${fmt(raiseValue)}</small>`;
}
function syncRaise() {
  const a = st.actions; if (!a) return;
  $('#rp-title').textContent = a.isBet ? 'Apostar' : 'Aumentar para';
  $('#rp-value').textContent = fmt(raiseValue);
  range.value = valueToRange(raiseValue, a);
  range.style.setProperty('--p', (range.value / 10) + '%');
  const potAfterCall = st.totalPot + a.toCall;
  const presets = [
    ['Mín', a.minRaiseTo], ['½ Pote', a.currentBet + potAfterCall / 2], ['¾ Pote', a.currentBet + potAfterCall * 0.75],
    ['Pote', a.currentBet + potAfterCall], ['All-in', a.maxRaiseTo]
  ];
  const box = $('#rp-presets');
  if (!box.children.length) {
    presets.forEach(([label], k) => {
      const b = document.createElement('button');
      b.textContent = label;
      if (k === 4) b.className = 'allin';
      b.onclick = () => setRaise(Number(b.dataset.v));
      box.appendChild(b);
    });
  }
  [...box.children].forEach((b, k) => { b.dataset.v = Math.round(presets[k][1]); });
}
range.addEventListener('input', () => { if (st && st.actions) setRaise(rangeToValue(Number(range.value), st.actions), true); });
$('#rp-minus').addEventListener('click', () => setRaise(raiseValue - st.bb));
$('#rp-plus').addEventListener('click', () => setRaise(raiseValue + st.bb));

// atalhos no PC: F desistir, C passar/pagar, R aumentar, Esc fecha
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  if (e.key === 'Escape') { if (openSheetEl) closeSheet(); else if (raiseOpen) { raiseOpen = false; updateDock(); } return; }
  if (!st || !st.actions) return;
  const k = e.key.toLowerCase();
  if (k === 'f') handleAct('fold');
  else if (k === 'c' || k === ' ') { e.preventDefault(); handleAct('call'); }
  else if (k === 'r' || k === 'enter') handleAct('raise');
  else if (raiseOpen && k === 'arrowup') setRaise(raiseValue + st.bb);
  else if (raiseOpen && k === 'arrowdown') setRaise(raiseValue - st.bb);
});

// ---------- menu da mesa ----------
$('#btn-menu').addEventListener('click', () => {
  const me = st && st.you >= 0 ? st.seats[st.you] : null;
  $('#menu-sitout').textContent = st?.me?.sitOut ? '▶️ Voltar ao jogo' : '⏸️ Ficar ausente (pular mãos)';
  $('#menu-sitout').disabled = !me;
  $('#menu-stand').disabled = !me;
  $('#menu-rebuy').disabled = !(st?.me?.canRebuy);
  openSheet('#sheet-menu');
});
$('#menu-share').addEventListener('click', () => { closeSheet(); share(location.origin + '/?mesa=' + currentTable, `Senta aí na mesa "${st?.name}" 🃏`); });
$('#menu-sitout').addEventListener('click', async () => { closeSheet(); await emit('table:sitout', { value: !st?.me?.sitOut }); });
$('#menu-rebuy').addEventListener('click', async () => { closeSheet(); const r = await emit('table:rebuy'); if (r.error) toast(r.error, true); else { play('chips'); toast('Fichas recarregadas 💰'); } });
$('#menu-stand').addEventListener('click', async () => { closeSheet(); await emit('table:stand'); });
$('#menu-rank').addEventListener('click', () => { buildRanking(); openSheet('#sheet-rank'); });

function buildRanking() {
  const rows = [
    ['Royal Flush', 'A, K, Q, J e 10 do mesmo naipe', ['As', 'Ks', 'Qs', 'Js', 'Ts']],
    ['Straight Flush', 'Sequência do mesmo naipe', ['9h', '8h', '7h', '6h', '5h']],
    ['Quadra', 'Quatro cartas iguais', ['Kd', 'Kc', 'Kh', 'Ks', '3d']],
    ['Full House', 'Trinca + par', ['Qs', 'Qh', 'Qd', '7c', '7s']],
    ['Flush', 'Cinco cartas do mesmo naipe', ['Ad', 'Jd', '8d', '6d', '2d']],
    ['Sequência', 'Cinco cartas em sequência', ['Tc', '9d', '8s', '7h', '6c']],
    ['Trinca', 'Três cartas iguais', ['8h', '8s', '8c', 'Kd', '4s']],
    ['Dois Pares', 'Dois pares diferentes', ['Jc', 'Jh', '5s', '5d', 'Ah']],
    ['Par', 'Duas cartas iguais', ['Ac', 'Ad', '9s', '6h', '3c']],
    ['Carta Alta', 'Nenhuma combinação', ['Ah', 'Qc', '9d', '5s', '2h']]
  ];
  const el = $('#rank-list');
  el.innerHTML = '';
  rows.forEach(([n, d, cards], k) => {
    const row = document.createElement('div');
    row.className = 'rank-row';
    row.innerHTML = `<span class="rn">${k + 1}</span><span class="rt"><b>${n}</b><small>${d}</small></span><span class="rc"></span>`;
    cards.forEach(c => row.querySelector('.rc').appendChild(createCard(c)));
    el.appendChild(row);
  });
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
  if (m.system) {
    el.className = 'msg sys';
    el.innerHTML = `<span>${esc(m.text)}</span>`;
  } else {
    el.className = 'msg' + (m.pid === myPid ? ' mine' : '');
    el.innerHTML = `<span class="m-av">${esc(m.avatar)}</span><div class="m-body"><div class="m-name">${esc(m.name)}</div>${esc(m.text)}</div>`;
    view.chatPop(m.pid, m.text);
    if (m.pid !== myPid) play('pop');
    if (openSheetEl !== $('#sheet-chat') && m.pid !== myPid) { chatUnread++; updateBadge(); }
  }
  list.appendChild(el);
  while (list.children.length > 150) list.firstChild.remove();
  list.scrollTop = list.scrollHeight;
});
$('#btn-chat').addEventListener('click', () => {
  chatUnread = 0; updateBadge();
  openSheet('#sheet-chat');
  const list = $('#chat-list'); list.scrollTop = list.scrollHeight;
});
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
socket.on('react', ({ pid, emoji }) => view.reaction(pid, emoji));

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
  box.querySelectorAll('.face-sw').forEach(el => { el.appendChild(createCard('Ad')); });

  const sp = document.createElement('div');
  sp.className = 'opt-group';
  sp.innerHTML = '<h4>Velocidade das animações</h4><div class="chip-select" id="speed-sel"></div>';
  box.appendChild(sp);
  const spOpt = { list: SPEEDS.map(s => [s.id, s.name]), v: settings.speed };
  chipSelect(sp.querySelector('#speed-sel'), spOpt);
  sp.querySelectorAll('button').forEach((b, k) => b.addEventListener('click', () => { settings.speed = SPEEDS[k].id; commitSettings(); }));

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
  if (!cards.children.length) {
    ['Ah', 'Ks', 'Qd'].forEach(c => cards.appendChild(createCard(c)));
    cards.appendChild(createCard('??'));
  }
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
  ctx.scale(dpr, dpr);
  const colors = ['#f6c453', '#ff5a6a', '#36d399', '#4aa3ff', '#c084fc', '#fff'];
  const parts = Array.from({ length: 150 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.45,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 15 - 5,
    r: Math.random() * 6 + 4, c: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, shape: Math.random() < 0.5
  }));
  const t0 = performance.now();
  const frame = now => {
    const t = now - t0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach(p => {
      p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, 1 - t / 2800);
      ctx.fillStyle = p.c;
      if (p.shape) ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      else { ctx.beginPath(); ctx.arc(0, 0, p.r / 3, 0, 7); ctx.fill(); }
      ctx.restore();
    });
    if (t < 2800) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(frame);
}

// início
if (!profile) show('screen-welcome');
else { renderProfileChip(); show(pendingJoin ? 'screen-table' : 'screen-lobby'); }
