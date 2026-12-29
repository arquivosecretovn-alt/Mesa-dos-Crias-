// Mesa dos Crias — app principal (telas, perfil com foto, lobby, ranking, conexão)
import { FELTS, RAILS, BACKS, FACES, ROOMS, SPEEDS, REACTIONS, loadSettings, saveSettings, applySettings } from './themes.js';
import { play, unlockAudio, setSound, setVolume, vibrate } from './sound.js';
import { createCard, createUnoCard } from './cards.js';
import { Stage, fmt, esc, avatarHTML } from './stage.js';
import { PokerView } from './poker-view.js';
import { SuecaView } from './sueca-view.js';
import { UnoView } from './uno-view.js';
import { ChessView, CHESS_THEMES } from './chess-view.js';
import { openPuzzle, puzzleState } from './chess-analysis.js';
import { SinucaView } from './sinuca-view.js';
import { KartView } from './kart-view.js';
import { TrairaMesaView } from './traira-view.js';
import { VidaView } from './vida-view.js';
import { FutView } from './fut-view.js';
import { WarView } from './war-view.js';
import { MagnataView } from './magnata-view.js';
import { TIPS } from './tips.js';
import { Voice } from './voice.js';
import { initDCChat } from './dc-chat.js';
import { Screen, canShare, QUALITY } from './screen.js';
import { SCENES, sceneURL, applyScene } from './scenes.js';
import { LEVELS, ACHIEVEMENTS, levelOf } from './mastery.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

// ---------- estado ----------
let settings = loadSettings();
// v54: o tabuleiro novo (Torneio) vira o padrão uma vez para todo mundo; depois cada um escolhe no 🎨
if (!localStorage.getItem('mdc_chess_v2')) { try { localStorage.setItem('mdc_chess_v2', '1'); } catch { /* */ } if (settings.chess === 'madeira') { settings.chess = 'torneio'; saveSettings(settings); } }
let spd = applySettings(settings);
setSound(settings.sound); setVolume(settings.volFx ?? 80);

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
let lobbyGame = 'home';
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

const appApi = { emit, raw: (ev, data) => socket.emit(ev, data), toast, settings: () => settings, confetti: () => confetti(), game: () => currentGame };
const stage = new Stage({ spd: () => spd, vibrate: () => settings.vibrate, onSit: i => sit(i) });
const views = { poker: new PokerView(stage, appApi), sueca: new SuecaView(stage, appApi), uno: new UnoView(stage, appApi), chess: new ChessView(stage, appApi), war: new WarView(stage, appApi), mono: new MagnataView(stage, appApi), sinuca: new SinucaView(stage, appApi), kart: new KartView(stage, appApi), traira: new TrairaMesaView(stage, appApi), vida: new VidaView(stage, appApi), fut: new FutView(stage, appApi) };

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

function renderMastery() {
  const mine = board.find(e => e.pid === myPid) || {};
  const names = { poker: 'Poker', sueca: 'Sueca', uno: 'UNO', chess: 'Xadrez', war: 'Conquista', mono: 'Magnata', sinuca: 'Sinuca', kart: 'Kart', traira: 'Traíra', vida: 'Corre da Vida' };
  $('#profile-mastery').innerHTML = Object.keys(names).map(g => {
    const st = mine[g] || {};
    const L = levelOf(g, st);
    return `<div class="mast">
      <div class="mast-head"><span class="mast-ico" style="--lc:${L.c}">${L.icon}</span><div><b>${names[g]} · ${L.name}</b><small>${L.xp} XP${L.next ? ` · faltam ${L.next.xp - L.xp} para ${L.next.name}` : ' · nível máximo!'}</small></div></div>
      <div class="mast-bar"><i style="width:${L.pct}%;background:${L.c}"></i></div>
      <div class="ach">${ACHIEVEMENTS[g].map(([ic, nm, desc, ok]) => `<span class="ach-i ${ok(st) ? 'on' : ''}" title="${esc(desc)}">${ic} ${nm}</span>`).join('')}</div>
    </div>`;
  }).join('');
}

const agoP = t => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${Math.max(1, m)} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };
function personInfoHTML(d) {
  const S = d.stats || {};
  const fame = (d.crowns && d.crowns.length ? `<div class="pf-crowns">👑 <b>${d.crowns.length}× campeão do mês</b><small>${d.crowns.map(esc).join(' · ')}</small></div>` : '')
    + (d.podiums && d.podiums.filter(x => x.pos > 1).length ? `<div class="pf-pods">${d.podiums.filter(x => x.pos > 1).map(x => `<span>${x.pos === 2 ? '🥈' : '🥉'} ${esc(x.label)}</span>`).join('')}</div>` : '');
  const rows = Object.keys(GAME_NAMES).map(g => {
    const st = S[g] || {}, mk = { sueca: 'played', uno: 'rounds', kart: 'races', poker: 'hands' }[g] || 'games', wk = { sueca: 'matches', poker: 'won' }[g] || 'wins';
    const n = Number(st[mk]) || 0, w = Number(st[wk]) || 0, tr = (d.treino || {})[g] || 0;
    if (!n && !tr) return '';
    const L = levelOf(g, st);
    return `<div class="pf-g"><span class="pf-gi">${GAME_ICO[g]}</span><b>${GAME_NAMES[g]}</b><span class="lvl" style="--lc:${L.c}">${L.icon} ${L.name}</span><small>${n ? `${w} ${g === 'poker' ? 'mãos ganhas' : 'vitórias'} em ${n}${n ? ` · ${Math.round(100 * w / n)}%` : ''}` : 'sem partidas valendo'}${tr ? ` · ${tr} de treino` : ''}</small></div>`;
  }).join('');
  const hist = (d.hist || []).map(h => `<div class="pf-h ${h.w ? 'win' : ''}"><span>${GAME_ICO[h.g] || '🎲'}</span><b>${h.w ? 'Venceu' : 'Jogou'}</b><small>${GAME_NAMES[h.g] || h.g}${h.tb ? ' · ' + esc(h.tb) : ''}</small><em class="${h.r ? 'r' : 't'}">${h.r ? '🏆 valendo' : '🎯 treino'}</em><i>${agoP(h.t)}</i></div>`).join('');
  const e = d.stats || {};
  return `${fame}<div class="pf-sum"><div><b>${fmt(totalXP(e))}</b><small>XP total</small></div><div><b>${achCount(e)}/${achTotal}</b><small>conquistas</small></div><div><b>${d.league ? d.league + 'º' : '—'}</b><small>na liga</small></div></div>
    ${(d.fut || []).length ? `<h4 class="mast-title">⚽ Galeria do Treinador</h4>${d.fut.map(f => `<div class="pf-fut"><b>${esc(f.career)}</b><small>${f.club ? `Treina o ${esc(f.club)} · ` : ''}${f.seasons} temporada${f.seasons === 1 ? '' : 's'} completa${f.seasons === 1 ? '' : 's'}</small>
      <div class="pf-fut-t">${f.titles.filter(t => !t.minor).map(t => `<span class="big">${esc(t.t)} ${t.s}/${String(t.s + 1).slice(2)}<i>${esc(t.cn)}</i></span>`).join('')}${f.titles.filter(t => t.minor).map(t => `<span>${esc(t.t)} · ${t.s}</span>`).join('')}${f.titles.length ? '' : '<small class="muted">Nenhum troféu ainda.</small>'}</div></div>`).join('')}` : ''}
    <h4 class="mast-title">📊 Por jogo</h4>${rows || '<small class="muted">Ainda sem partidas.</small>'}
    <h4 class="mast-title">📜 Últimas partidas</h4><div class="pf-hist">${hist || '<small class="muted">Nenhuma partida registrada ainda.</small>'}</div>`;
}
async function openPerson(pid) {
  const d = await emit('profile:get', { pid });
  if (d.error) return toast(d.error, true);
  const e = d.stats || {};
  $('#person-body').innerHTML = `<div class="pf-head">${avatarHTML(d.name, d.photo)}<div><h3>${esc(d.name)}${d.me ? ' <em>você</em>' : ''}</h3><small>${d.online ? '🟢 online' : '⚪ offline'}${d.since ? ' · na Mesa desde ' + new Date(d.since).toLocaleDateString('pt-BR') : ''}</small>${d.bio ? `<p class="pf-bio">“${esc(d.bio)}”</p>` : ''}</div></div>
    ${personInfoHTML(d)}
    <h4 class="mast-title">🏅 Conquistas</h4><div class="ach">${Object.keys(GAME_NAMES).flatMap(g => (ACHIEVEMENTS[g] || []).filter(x => x[3](e[g] || {})).map(([ic, nm, desc]) => `<span class="ach-i on" title="${esc(desc)}">${ic} ${nm}</span>`)).join('') || '<small class="muted">Nenhuma ainda.</small>'}</div>`;
  openSheet('#sheet-person');
}
document.addEventListener('click', e => { const p = e.target.closest('[data-person]'); if (p && p.closest('#leaderboard, #lobby-friends, .fr-list')) { play('click'); openPerson(p.dataset.person); } });
async function paintMyInfo() {
  const d = await emit('profile:get', { pid: myPid });
  if (d && !d.error) { $('#profile-info').innerHTML = personInfoHTML(d); if (document.activeElement !== $('#profile-bio')) $('#profile-bio').value = d.bio || ''; }
}
$('#btn-profile').addEventListener('click', () => {
  renderMastery();
  paintMyInfo();
  $('#profile-name').value = profile.name;
  $('#profile-email').value = profile.email || '';
  draftPhoto = profile.photo;
  paintPick($('#profile-photo'), profile.name, draftPhoto);
  openSheet('#sheet-profile');
});
// ligar outro aparelho à mesma conta
$('#link-gen').addEventListener('click', async () => {
  const r = await emit('link:code'); if (r.error) return toast(r.error, true);
  const o = $('#link-out'); o.hidden = false; o.innerHTML = `<div class="link-code">${r.code}</div><small class="muted">Vale ${r.mins} minutos e serve uma vez. No outro aparelho: abra o site, toque em "Já tenho conta em outro aparelho" e digite o código.</small>`;
});
async function useLinkCode() {
  const code = (prompt('Digite o código de 6 letras gerado no aparelho que já tem a conta (Perfil → Usar a mesma conta em outro aparelho):') || '').trim();
  if (!code) return;
  const r = await emit('link:use', { code }); if (r.error) return toast(r.error, true);
  token = r.token; store.set('mdc_token', token);
  profile = { name: r.name || 'Jogador', email: r.email || '' }; store.set('mdc_profile', profile);
  toast('Conta ligada! Entrando… ✅'); setTimeout(() => location.reload(), 700);
}
$('#welcome-link').addEventListener('click', useLinkCode);
$('#welcome-login').addEventListener('click', () => openSheet('#sheet-login'));
$('#profile-switch').addEventListener('click', () => openSheet('#sheet-login'));
/* v224: sair da conta só neste aparelho (a conta continua existindo; volta com email e senha ou código) */
$('#profile-logout').addEventListener('click', () => {
  if (!confirm('Sair desta conta neste aparelho?\n\nA conta NÃO é apagada. Para voltar nela depois, precisa do email e senha (Perfil → salvar login) ou de um código gerado em outro aparelho já logado.')) return;
  try { localStorage.removeItem('mdc_token'); localStorage.removeItem('mdc_profile'); } catch { /* sem acesso */ }
  location.reload();
});
$('#login-code').addEventListener('click', () => { closeSheet(); useLinkCode(); });
$('#login-go').addEventListener('click', async () => {
  const email = $('#login-email').value.trim(), password = $('#login-pw').value;
  if (!email || !password) return toast('Preencha email e senha.', true);
  const r = await emit('auth:login', { email, password }); if (r.error) return toast(r.error, true);
  token = r.token; store.set('mdc_token', token);
  profile = { name: r.name || 'Jogador', email: r.email || email }; store.set('mdc_profile', profile);
  toast('Bem-vindo de volta! ✅'); setTimeout(() => location.reload(), 700);
});
$('#login-pw').addEventListener('keydown', e => { if (e.key === 'Enter') $('#login-go').click(); });
$('#auth-save').addEventListener('click', async () => {
  const email = $('#profile-email').value.trim(), password = $('#auth-pw').value;
  const r = await emit('auth:set', { email, password }); if (r.error) return toast(r.error, true);
  $('#auth-pw').value = ''; toast('Login salvo! Use esse email e senha em outro aparelho. ✅');
});
$('#profile-save').addEventListener('click', async () => {
  const name = $('#profile-name').value.trim() || profile.name;
  const email = $('#profile-email').value.trim().toLowerCase();
  const r = await emit('profile', { name, photo: draftPhoto, email, bio: $('#profile-bio').value.trim() });
  if (r.error) return toast(r.error, true);
  profile = { name, photo: draftPhoto, email };
  store.set('mdc_profile', profile);
  renderProfileChip();
  closeSheet();
  toast('Perfil atualizado ✨');
});

// ---------- presença: ausente depois de 5 min parado (ou 2 min com a aba escondida) ----------
{
  let last = Date.now(), away = false, hidAt = 0;
  const poke = () => { last = Date.now(); if (away) setAway(false); };
  const setAway = a => { away = a; if (socket.connected) socket.emit('presence', { away: a }); };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, poke, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) hidAt = Date.now(); else poke(); });
  setInterval(() => {
    const idle = Date.now() - last > 5 * 60e3 || (document.hidden && Date.now() - hidAt > 2 * 60e3);
    const busy = voice.on || (scr.state().sharing) || (scr.state().remote); // em chamada ou vendo live não conta como ausente
    if (idle && !busy && !away) setAway(true);
  }, 20000);
  socket.on('connect', () => { if (away) socket.emit('presence', { away: true }); });
}

// ---------- erros na tela de alguém: vão para o servidor (lista em /erros) ----------
let errSent = 0, idOk = false;
window.__errSend = () => {
  if (!socket.connected || !idOk) return; // v238: espera o servidor saber quem é (o registro saía sem o nome)
  while (window.__errq.length && errSent < 40) {
    const e = window.__errq.shift(); errSent++;
    socket.emit('client:error', { ...e, page: location.pathname + location.hash, game: currentTable ? currentGame || '' : 'lobby', ua: navigator.userAgent.slice(0, 160), ver: siteVer || '' });
  }
};
socket.on('connect', () => { idOk = false; setTimeout(() => { idOk = true; window.__errSend(); }, 10000); });

// ---------- conexão ----------
async function hello() {
  if (!profile) { show('screen-welcome'); setTimeout(() => $('#welcome-name').focus(), 300); return; }
  const r = await emit('hello', { token, name: profile.name, photo: profile.photo, board, email: profile.email || '',
    friends: friendStore.map(f => f.pid), outgoing: store.get('mdc_friend_out', []) });
  token = r.token; myPid = r.pid; idOk = true; setTimeout(window.__errSend, 300);
  store.set('mdc_token', token);
  if (r.ver) { if (siteVer && r.ver !== siteVer) showUpdate(); siteVer = siteVer || r.ver; }
  renderResume(r.resume || []);
  renderProfileChip();
  const target = currentTable || r.rejoin || pendingJoin, wasIn = currentTable;
  if (target && await joinTable(target, true)) { if (wasIn) toast('De volta à mesa! ✅'); return; }
  if (backTo && backTo.table === target && Date.now() - backTo.at < 15 * 60000 && await reopenFut()) return;
  if (wasIn && resumeList.length === 1) { // o site reiniciou no meio da partida: volta sozinho para a mesma cadeira
    currentTable = null; show('screen-lobby');
    const bt = $('#resume-box [data-rsgo]'); if (bt) { toast('O site atualizou no meio da partida. Voltando para a sua cadeira…'); bt.click(); return; }
  }
  if (wasIn) toast(resumeList.length ? 'O site atualizou: toque em "▶ Voltar pra partida".' : 'A mesa fechou enquanto você estava fora (o servidor pode ter reiniciado).', true);
  if (!currentTable) show('screen-lobby');
}
// v238: Modo Treinador — se o servidor reiniciar no meio, reabre a carreira e volta para o mesmo clube sozinho (a rodada recomeça do escritório)
let backTo = null, backOn = false; try { backTo = JSON.parse(sessionStorage.getItem('mdc_fut_back') || 'null'); } catch { /* */ }
function keepBack(s) { const b = s && s.game === 'fut' && s.career ? { table: s.id, career: s.career, speed: s.speed, office: s.office, sat: s.you >= 0, at: Date.now() } : null; if (!b && !backTo) return; if (b && backTo && backTo.table === b.table && backTo.sat === b.sat && b.at - backTo.at < 20000) return; backTo = b; try { if (b) sessionStorage.setItem('mdc_fut_back', JSON.stringify(b)); else sessionStorage.removeItem('mdc_fut_back'); } catch { /* */ } }
async function reopenFut() {
  if (backOn) return true; backOn = true; const F = backTo;
  try {
    toast('O servidor reiniciou. Voltando para a sua carreira…');
    for (let k = 0; k < 8; k++) {
      const r = await emit('table:create', { game: 'fut', career: F.career, speed: F.speed, office: F.office });
      if (r.id) {
        if (!(await joinTable(r.id, true))) return false;
        if (F.sat) { await emit('table:sit', { seat: null }); await emit('table:start'); }
        toast('De volta à sua carreira! ✅'); return true;
      }
      await new Promise(ok => setTimeout(ok, 2500)); if (!socket.connected) return true;
    }
    return false;
  } finally { backOn = false; }
}
// por que caiu: vai para /erros (motivo da queda de conexão e página que fechou sozinha, comum em celular sem memória)
let dropAt = 0, dropWhy = '';
socket.on('disconnect', why => { dropAt = currentTable ? Date.now() : 0; dropWhy = why + (document.hidden ? ', tela apagada' : ''); });
socket.on('connect', () => { if (!dropAt) return; const s = Math.round((Date.now() - dropAt) / 1000); dropAt = 0; window.__errPush({ msg: 'Conexão caiu no meio do jogo (' + dropWhy + ')', src: 'conexao', line: 0, col: 0, stack: 'voltou depois de ' + s + ' s' }); });
try { const o = JSON.parse(sessionStorage.getItem('mdc_vivo') || 'null'); sessionStorage.removeItem('mdc_vivo'); if (o && Date.now() - o.t < 10 * 60000) window.__errPush({ msg: 'A página fechou sozinha no meio da partida', src: 'fechou', line: 0, col: 0, stack: o.d + ' · parou ' + Math.round((Date.now() - o.t) / 1000) + ' s antes de reabrir' }); } catch { /* */ }
const noteOff = () => { try { sessionStorage.removeItem('mdc_vivo'); } catch { /* */ } };
setInterval(() => { if (document.hidden || currentGame !== 'fut' || !st || (st.phase !== 'match' && st.phase !== 'half')) return noteOff(); const m = performance.memory; try { sessionStorage.setItem('mdc_vivo', JSON.stringify({ t: Date.now(), d: 'câmera ' + views.fut.cam + (st.mine ? ' · ' + st.mine.min + ' min' : '') + (m ? ' · ' + Math.round(m.usedJSHeapSize / 1048576) + ' MB' : '') })); } catch { /* */ } }, 5000);
addEventListener('pagehide', noteOff); document.addEventListener('visibilitychange', () => { if (document.hidden) noteOff(); });
// partidas interrompidas quando o servidor reiniciou: volta para a mesma cadeira
let resumeList = [];
function renderResume(list) {
  resumeList = list || [];
  const box = $('#resume-box'); if (!box) return;
  box.hidden = !resumeList.length;
  const G = { mono: '🎩 Magnata', war: '🌍 Conquista' };
  box.innerHTML = resumeList.map(x => `<div class="rs-item"><span class="rs-ico">⚡</span><span class="rs-t"><b>${esc(x.name)}</b><small>${G[x.game] || ''} · ${x.table ? 'a galera já voltou, falta você' : 'parou quando o site atualizou'}</small></span>
    <button class="btn btn-primary btn-sm" data-rsgo="${esc(x.id)}">▶ Voltar pra partida</button><button class="btn btn-ghost btn-sm" data-rsdel="${esc(x.id)}" title="Descartar">✕</button></div>`).join('');
}
socket.on('resume:list', l => { renderResume(l); if (l && l.some(x => x.table)) toast('⚡ Sua partida voltou! Toque em "Voltar pra partida".'); });
socket.on('fut:toast', d => { toast(d.text); play('pop'); });
socket.on('server:restart', () => { $('#conn-banner').textContent = '🔄 O servidor está atualizando… volta em instantes. Sua partida fica guardada.'; });
$('#resume-box').addEventListener('click', async e => {
  const go = e.target.closest('[data-rsgo]'), del = e.target.closest('[data-rsdel]');
  if (del) { if (!confirm('Descartar essa partida? Ela não vai dar para continuar depois.')) return; await emit('saves:delete', { id: del.dataset.rsdel }); renderResume(resumeList.filter(x => x.id !== del.dataset.rsdel)); return; }
  if (!go) return;
  const x = resumeList.find(y => y.id === go.dataset.rsgo); if (!x) return;
  let id = x.table;
  if (!id) { const r = await emit('table:create', { resume: x.id }); if (r.error) return toast(r.error, true); id = r.id; }
  if (!(await joinTable(id))) return;
  await sit(null);
  renderResume(resumeList.filter(y => y.id !== x.id));
  toast('De volta à sua cadeira! Quando todos voltarem, o anfitrião aperta ▶ Iniciar para continuar.');
});
let siteVer = null;
async function checkVer() { try { const r = await fetch('/ver', { cache: 'no-store' }); const v = (await r.text()).trim(); if (siteVer && v && v !== siteVer) showUpdate(); } catch { /* sem rede */ } }
setInterval(checkVer, 2 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVer(); });
function showUpdate() {
  if ($('#upd-banner')) return;
  const b = document.createElement('button'); b.id = 'upd-banner'; b.className = 'upd-banner';
  b.innerHTML = '✨ Versão nova da Mesa! <b>Toque para atualizar</b>';
  b.onclick = () => location.reload();
  document.body.appendChild(b);
  // fora de partida, de chamada e de live: atualiza sozinho em 10 s (dá para cancelar tocando no ✕)
  let n = 10;
  const idle = () => !currentTable && !voice.on && !scr.state().sharing && !scr.state().remote;
  const tick = setInterval(() => {
    if (!document.body.contains(b)) return clearInterval(tick);
    if (!idle()) { b.innerHTML = '✨ Versão nova da Mesa! <b>Toque para atualizar</b>'; n = 10; return; }
    if (--n <= 0) { clearInterval(tick); location.reload(); return; }
    b.innerHTML = `✨ Versão nova! Atualizando em ${n}s… <b>Toque para já</b> <i data-updx>✕</i>`;
  }, 1000);
  b.addEventListener('click', e => { if (e.target.closest('[data-updx]')) { e.stopPropagation(); clearInterval(tick); b.innerHTML = '✨ Versão nova da Mesa! <b>Toque para atualizar</b>'; } }, true);
}
// celular: ao voltar para a aba, reconecta na hora (e volta para a mesma cadeira)
// v238: e se a conexão parece viva mas morreu com a tela apagada ou na troca de rede, percebe em até 12 s em vez de quase 1 min
let hidIn = 0;
const isAlive = () => { if (!socket.connected) return socket.connect(); const id = socket.id; socket.timeout(12000).emit('oi', err => { if (err && socket.connected && socket.id === id) { socket.disconnect(); socket.connect(); } }); };
document.addEventListener('visibilitychange', () => { if (document.hidden) hidIn = Date.now(); else if (!socket.connected || Date.now() - hidIn > 15000) isAlive(); });
addEventListener('online', isAlive);
socket.on('connect', () => { $('#conn-banner').classList.remove('show'); hello(); });
socket.on('disconnect', () => $('#conn-banner').classList.add('show'));

// ---------- lobby ----------
const GAME_INFO = {
  poker: { kicker: "Texas Hold'em · No Limit", title: 'Puxa uma cadeira', art: 'chips', empty: 'Crie uma mesa de poker e chame a galera.' },
  sueca: { kicker: 'Sueca · 4 jogadores em equipas', title: 'Quem é o teu parceiro?', art: 'cards', empty: 'Crie uma mesa de Sueca — são precisos 4 jogadores.' },
  uno: { kicker: 'UNO · +2 e +4 acumulam', title: 'Bora de UNO?', art: 'uno', empty: 'Crie uma mesa de UNO para 2 a 8 jogadores.' },
  chess: { kicker: 'Xadrez 3D · 1 contra 1', title: 'Xeque no amigo', art: 'chess', empty: 'Crie uma mesa de xadrez e desafie alguém.' },
  war: { kicker: 'Conquista · estratégia de 2 a 6', title: 'Domine o mundo', art: 'war', empty: 'Crie uma mesa de Conquista e chame os generais.' },
  mono: { kicker: 'Magnata · imóveis de 2 a 6', title: 'Compra, vende e cobra', art: 'mono', empty: 'Crie uma mesa de Magnata e vire o dono da cidade.' },
  sinuca: { kicker: 'Sinuca · bola 8, bola 9, brasileira e duplas', title: 'Encaçapa a 8', art: 'sinuca', empty: 'Crie uma mesa de Sinuca e desafie alguém (ou o bot): bola 8, bola 9, sinuca brasileira ou duplas.' },
  kart: { kicker: 'Kart dos Crias · até 8 pilotos', title: 'Acelera, cria!', art: 'kart', empty: 'Crie uma sala de Kart: os bots completam o grid.' },
  vida: { kicker: 'Corre da Vida · de 2 a 8 crias', title: 'Gira a roleta da vida', art: 'vida', empty: 'Crie uma mesa do Corre da Vida: faculdade ou trampo, cartas surpresa, momentos, investimentos, crias ou pets, a virada dos 40 e a história de cada um no fim.' },
  fut: { kicker: 'Modo Treinador · Premier, Serie A e Brasileirão', title: 'Assuma um clube', art: 'fut', empty: 'Crie uma carreira (ou continue uma salva): cada cria treina um clube da Premier League, da Serie A ou do Brasileirão, com mercado, base, estádio, tática e jogos ao vivo em 2D ou texto. A carreira nunca acaba.' },
  traira: { kicker: 'Traíra · dedução social de 4 a 10', title: 'Tem um traíra na estação', art: 'traira', empty: 'Crie uma estação do Traíra: os bots completam a tripulação.' }
};
const LIMIT_NAME = { 0: 'Até falirem', 30: '30 min', 45: '45 min', 60: '60 min', 90: '90 min' };
const CLOCK_NAME = { none: 'Sem relógio', '3+2': '⚡ Blitz 3+2', '5+0': '5 min', '10+0': 'Rápido 10 min', '15+10': '15 min + 10 s' };

socket.on('lobby:tables', list => { tables = list; if (!currentTable) renderLobby(); else lobbyStale = true; });
let lobbyStale = false;
function checkNewAch() {
  const mine = board.find(e => e.pid === myPid); if (!mine) return;
  const got = []; for (const g of Object.keys(GAME_NAMES)) (ACHIEVEMENTS[g] || []).forEach(([ic, nm, , ok]) => { if (ok(mine[g] || {})) got.push(g + ':' + nm + ':' + ic); });
  const seen = store.get('mdc_ach_seen', null);
  if (seen) { const fresh = got.filter(k => !seen.includes(k)); fresh.slice(0, 3).forEach((k, i) => { const [g, nm, ic] = k.split(':'); setTimeout(() => { toast(`🏆 Conquista desbloqueada: ${ic} ${nm} (${GAME_NAMES[g]})`); play('win'); }, i * 1800); }); }
  store.set('mdc_ach_seen', got);
}
socket.on('board', list => { board = list; store.set('mdc_board', list); checkNewAch(); if (lobbyGame === 'rank') renderBoard(); if (openSheetEl === $('#sheet-profile')) renderMastery(); });

$('#game-tabs').addEventListener('click', e => {
  const b = e.target.closest('.game-tab');
  if (!b) return;
  goLobby(lobbyGame === b.dataset.game ? 'home' : b.dataset.game); // tocar de novo na aba aberta volta para o início
});
// navegação do lobby: início (jogos grandes) → lobby de um jogo; no topo só DC, Ranking e Amigos
function goLobby(g) {
  lobbyGame = g;
  // a aba "Jogos" fica acesa no início e dentro do lobby de cada jogo
  $$('.game-tab').forEach(x => x.classList.toggle('active', x.dataset.game === g || (x.dataset.game === 'home' && !['dc', 'rank', 'friends'].includes(g))));
  play('click');
  renderLobby();
  const sc = $('.lobby-scroll'); if (sc) sc.scrollTo({ top: 0, behavior: 'smooth' });
}
$('#brand-home').addEventListener('click', () => goLobby('home'));
$('#btn-home').addEventListener('click', () => goLobby('home'));

// ficha de poker em SVG (bordas lisas: não "pisca" quando a ficha se mexe)
function chipSVG(main, stripe, edge) {
  const st = Array.from({ length: 6 }, (_, k) => `<rect x="44" y="2" width="12" height="17" rx="2" fill="${stripe}" transform="rotate(${k * 60} 50 50)"/>`).join('');
  return `<svg viewBox="0 0 100 108" aria-hidden="true"><ellipse cx="50" cy="56" rx="48" ry="48" fill="${edge}"/><circle cx="50" cy="50" r="48" fill="${main}"/>${st}<circle cx="50" cy="50" r="31" fill="none" stroke="${stripe}" stroke-width="3" stroke-dasharray="6 5" opacity=".75"/><circle cx="50" cy="50" r="25" fill="${main}"/><circle cx="50" cy="50" r="25" fill="url(#hcg)" opacity=".35"/><defs><radialGradient id="hcg" cx=".35" cy=".3"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs></svg>`;
}
function heroArt(kind) {
  if (kind === 'chips') return [['c1', '#e8394f', '#fff', '#8f1626'], ['c2', '#1f1f24', '#f6c453', '#000'], ['c3', '#2a6fdb', '#fff', '#173f80']].map(([c, m, st, ed]) => `<i class="hc ${c}">${chipSVG(m, st, ed)}</i>`).join('');
  if (kind === 'uno') return '<span class="hu u1"></span><span class="hu u2"></span><span class="hu u3"></span>';
  if (kind === 'chess') return '<span class="hk k1">♚</span><span class="hk k2">♞</span><span class="hk k3">♛</span>';
  if (kind === 'war') return '<span class="hw w1">🌍</span><span class="hw w2">⚔️</span><span class="hw w3">🎲</span>';
  if (kind === 'mono') return '<span class="hm m1">🎩</span><span class="hm m2">🏠</span><span class="hm m3">💰</span>';
  if (kind === 'sinuca') return '<span class="hb b1">8</span><span class="hb b2">3</span><span class="hb b3">11</span>';
  if (kind === 'kart') return '<span class="hm m1">🏎️</span><span class="hm m2">🏁</span><span class="hm m3">🥥</span>';
  if (kind === 'vida') return '<span class="hm m1">🚗</span><span class="hm m2">🎡</span><span class="hm m3">🏡</span>';
  if (kind === 'fut') return '<span class="hm m1">⚽</span><span class="hm m2">🏟️</span><span class="hm m3">📋</span>';
  if (kind === 'traira') return '<span class="hm m1">🧑‍🚀</span><span class="hm m2">🔪</span><span class="hm m3">🗳️</span>';
  return '<span class="hs s1">A<i>♥</i></span><span class="hs s2">7<i>♠</i></span><span class="hs s3">K<i>♦</i></span>';
}

const HOME_GAMES = [
  ['poker', 'Poker', "Texas Hold'em entre amigos", '#0d5a36', '#13824c'],
  ['sueca', 'Sueca', 'Em duplas, à portuguesa', '#5a1430', '#8c1f45'],
  ['uno', 'UNO', '+2 e +4 acumulam', '#7a1010', '#c62828'],
  ['chess', 'Xadrez', 'Tabuleiro 3D e problema do dia', '#3b2a1a', '#6b4a2b'],
  ['war', 'Conquista', 'Domine o mapa · Impérios', '#123a5c', '#1f5f92'],
  ['mono', 'Magnata', 'Compre, construa e negocie', '#5c3d0a', '#9a6a12'],
  ['sinuca', 'Sinuca', 'Bola 8, 9, brasileira e mexicana', '#0b4a3e', '#127564'],
  ['kart', 'Kart dos Crias', 'Corrida, motos e batalha de balões', '#1b2a6b', '#3049b8'],
  ['vida', 'Corre da Vida', 'Roleta, carreira e família', '#3a1d6b', '#6236b0'],
  ['traira', 'Traíra', 'Quem é o traidor da nave?', '#3a0f1f', '#7a1f3a'],
  ['fut', 'Modo Treinador', 'Premier, Serie A e Brasileirão', '#0f4a2a', '#1d7a45']
];
const setH = (el, h) => { if (el && el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } };
function renderHome() {
  const on = friends.list.filter(f => f.online), hour = new Date().getHours();
  const hi = hour < 5 ? 'Boa madrugada' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const live = tables.filter(t => t.seated > 0).sort((a, b) => (b.playing - a.playing) || (b.seated - a.seated));
  const inCall = dcState.channels.reduce((n, c) => n + c.members.length, 0);
  setH($('#home-hello'), `<div><h2>${hi}, ${esc((profile && profile.name) || 'cria')}! 👋</h2>
    <p><span class="hh-dot"></span>${dcState.online || 1} online agora${on.length ? ` · ${on.length} amigo${on.length > 1 ? 's' : ''}` : ''}${inCall ? ` · ${inCall} na voz do DC` : ''}</p></div>
    <div class="hh-avs">${on.slice(0, 5).map(f => `<i title="${esc(friendName(f))}">${avatarHTML(friendName(f), f.photo)}</i>`).join('')}</div>`);
  setH($('#home-live'), live.length ? `<div class="section-title"><h3>Rolando agora</h3><span class="live-dot">ao vivo</span></div>
    <div class="hl-row">${live.slice(0, 12).map(t => `<button class="hl-card g-${t.game}" data-hl="${esc(t.id)}" data-sit="${t.seated < t.maxSeats ? 1 : 0}">
      <span class="hl-ico">${GAME_ICO[t.game] || '🎲'}</span><span class="hl-t"><b>${esc(t.name)}</b><small>${GAME_LABEL[t.game] || ''} · ${t.seated}/${t.maxSeats}${t.playing ? ' · jogando' : ' · esperando'}</small></span>
      <span class="hl-avs">${t.players.slice(0, 3).map(p => `<i>${avatarHTML(p.name, p.photo)}</i>`).join('')}</span>
      <em class="hl-go">${t.seated < t.maxSeats ? 'Entrar' : 'Assistir'}</em></button>`).join('')}</div>` : '');
  setH($('#home-grid'), HOME_GAMES.map(([g, name, tag, c1, c2], k) => {
    const L = tables.filter(t => t.game === g), n = L.reduce((a, t) => a + t.seated, 0);
    const fr = on.filter(f => f.table && f.table.game === g);
    return `<button class="gcard" data-home="${g}" data-game="${g}" style="--g1:${c1};--g2:${c2};animation-delay:${k * 30}ms">
      <span class="gc-art hero-art" data-k="${GAME_INFO[g].art}">${heroArt(GAME_INFO[g].art)}</span>
      <span class="gc-txt"><b>${name}</b><small>${tag}</small>
      <span class="gc-live ${L.length ? 'on' : ''}">${L.length ? `● ${L.length} mesa${L.length > 1 ? 's' : ''} · ${n} jogando` : 'Crie a primeira mesa'}</span></span>
      ${fr.length ? `<span class="gc-fr">${fr.slice(0, 3).map(f => `<i title="${esc(friendName(f))}">${avatarHTML(friendName(f), f.photo)}</i>`).join('')}</span>` : ''}
    </button>`;
  }).join(''));
  const lb = $('#league-banner'), hl = $('#home-league'); if (lb && hl) { hl.innerHTML = lb.innerHTML; hl.hidden = lb.hidden; }
}
$('#home-grid').addEventListener('click', e => { const c = e.target.closest('[data-home]'); if (c) goLobby(c.dataset.home); });
$('#home-live').addEventListener('click', async e => {
  const c = e.target.closest('[data-hl]'); if (!c) return; play('click');
  if (await joinTable(c.dataset.hl) && c.dataset.sit === '1') sit(null);
});
// Modo Treinador no lobby: mesas abertas + carreiras salvas (qualquer cria entra e escolhe um clube livre)
let futCache = { at: 0, list: [] };
let futShowAll = false; // lobby do Treinador: por padrão só as carreiras em que você está (ou que criou)
async function futLobbyCareers(open) {
  const el = $('#table-list');
  if (Date.now() - futCache.at > 8000) { futCache.at = Date.now(); emit('fut:list').then(r => { futCache.list = r.list || []; if (lobbyGame === 'fut' && !currentTable) futLobbyCareers(tables.filter(t => t.game === 'fut')); }); }
  const isMine = x => x.mine || x.inIt || (x.mgrs || []).some(m => m.pid === myPid);
  const others = futCache.list.filter(x => !isMine(x)), rows = futCache.list.filter(x => isMine(x) || futShowAll);
  const when = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  el.innerHTML = `${rows.length ? rows.map(x => { const t = open.find(o => o.career === x.id) || (x.table && tables.find(o => o.id === x.table)); const mine = (x.mgrs || []).find(m => m.pid === myPid);
    return `<div class="tcard fut-car" data-car="${esc(x.id)}"><div><h4>${esc(x.name)}</h4>
      <div class="tc-meta"><span>⚽ Temporada ${x.season}/${String(x.season + 1).slice(2)} · rodada ${Math.min(x.round + 1, 38)}</span><span>${when(x.at)}</span></div>
      <div class="fut-car-m">${(x.mgrs || []).map(m => `<span><i class="fcrest" style="--c1:${m.c1}">${esc(m.short)}</i>${esc(m.name)}</span>`).join('') || '<small class="muted">nenhum técnico ainda</small>'}</div></div>
      <div class="tc-right">${t ? `<span class="status-pill on">● ${t.seated} NA SALA</span>` : '<span class="status-pill off">SALVA</span>'}
      <span class="tc-join">${mine ? `▶ Continuar (${esc(mine.short)})` : t ? 'Entrar e escolher clube' : 'Abrir e escolher clube'}</span>${x.mine || !x.owner ? `<span class="tc-del" data-delcar="${esc(x.id)}" title="Excluir carreira">🗑 Excluir</span>` : ''}</div></div>`; }).join('')
    : `<div class="empty-state"><span class="big">⚽</span><b>${others.length ? 'Você ainda não está em nenhuma carreira' : 'Nenhuma carreira ainda'}</b>${GAME_INFO.fut.empty}</div>`}${others.length ? `<button class="btn btn-ghost btn-sm fut-others" id="fut-others">${futShowAll ? '🙈 Esconder as carreiras dos outros' : `👀 Ver carreiras dos outros (${others.length})`}</button>` : ''}`;
  const ob = $('#fut-others'); if (ob) ob.onclick = () => { futShowAll = !futShowAll; play('click'); futLobbyCareers(open); };
  el.querySelectorAll('[data-car]').forEach(b => b.onclick = async e => {
    play('click');
    const del = e.target.closest('[data-delcar]');
    if (del) {
      const x = rows.find(y => y.id === del.dataset.delcar);
      if (!confirm(`Excluir a carreira "${x ? x.name : ''}" para sempre?${x && x.table ? ' Quem estiver nela volta para o lobby.' : ''} Não dá para desfazer.`)) return;
      const r = await emit('fut:del', { id: del.dataset.delcar }); if (r.error) return toast(r.error, true);
      toast('Carreira excluída 🗑️'); futCache.at = 0; futCache.list = futCache.list.filter(y => y.id !== del.dataset.delcar); futLobbyCareers(tables.filter(t => t.game === 'fut')); return;
    }
    const r = await emit('table:create', { game: 'fut', career: b.dataset.car });
    if (r.error) return toast(r.error, true);
    futCache.at = 0;
    if (await joinTable(r.id)) sit(null);
  });
}
function renderLobby() {
  const isRank = lobbyGame === 'rank', isFr = lobbyGame === 'friends', isDC = lobbyGame === 'dc', isHome = lobbyGame === 'home';
  $('#lobby-home').hidden = !isHome;
  $('#screen-lobby').dataset.view = lobbyGame;
  $('#lobby-games').hidden = isRank || isFr || isDC || isHome;
  $('#lobby-rank').hidden = !isRank;
  $('#lobby-friends').hidden = !isFr;
  $('#lobby-dc').hidden = !isDC;
  $('#btn-create').style.display = isRank || isFr || isDC || isHome ? 'none' : '';
  if (isHome) { renderHome(); return; }
  if (isRank) { renderBoard(true); return; }
  if (isDC) { renderDC(); dcChat.shown(); return; }
  if (isFr) { renderFriends(); return; }
  const info = GAME_INFO[lobbyGame];
  $('#hero').dataset.game = lobbyGame;
  { const hg = HOME_GAMES.find(x => x[0] === lobbyGame); if (hg) { $('#hero').style.setProperty('--g1', hg[3]); $('#hero').style.setProperty('--g2', hg[4]); } }
  $('#hero-kicker').textContent = info.kicker;
  $('#hero-title').textContent = info.title;
  $('#btn-solo').hidden = lobbyGame === 'fut';
  const pzb = $('#btn-puzzle');
  if (pzb) { pzb.hidden = lobbyGame !== 'chess'; if (!pzb.hidden) { const ps = puzzleState(); pzb.textContent = ps.solvedToday ? `✅ Problema do dia · 🔥${ps.streak}` : '🧩 Problema do dia'; } }
  const art = $('#hero-art');
  if (art.dataset.k !== info.art) { art.innerHTML = heroArt(info.art); art.dataset.k = info.art; }
  const list = tables.filter(t => t.game === lobbyGame);
  const playing = list.reduce((s, t) => s + t.seated, 0);
  $('#lobby-stats').textContent = list.length
    ? `${list.length} ${list.length === 1 ? 'mesa aberta' : 'mesas abertas'} · ${playing} ${playing === 1 ? 'jogador' : 'jogadores'}`
    : 'Nenhuma mesa aberta ainda — crie a primeira!';
  const el = $('#table-list');
  if (lobbyGame === 'fut') { futLobbyCareers(list); return; }
  if (!list.length) { el.innerHTML = `<div class="empty-state"><span class="big">${{ uno: '🎴', sueca: '🂡', chess: '♞', poker: '🃏', war: '🌍', mono: '🎩', sinuca: '🎱', kart: '🏎️', traira: '🔪', vida: '🚗', fut: '⚽' }[lobbyGame]}</span><b>Nenhuma mesa por aqui</b>${info.empty}</div>`; return; }
  el.innerHTML = list.map((t, k) => `
    <button class="tcard g-${t.game}" data-id="${esc(t.id)}" style="animation-delay:${k * 40}ms">
      <div>
        <h4>${esc(t.name)}</h4>
        <div class="tc-meta">${t.game === 'poker' ? `<span>Blinds ${fmt(t.sb)}/${fmt(t.bb)}</span><span>${fmt(t.startStack)} fichas</span>` : t.game === 'sueca' ? '<span>2 × 2 equipas</span><span>Partida a 4 jogos</span>' : t.game === 'chess' ? `<span>⏱ ${CLOCK_NAME[t.clock] || ''}</span>` : t.game === 'war' ? `${t.mapa === 'mundao' ? '<span>🗺️ Mundão · 60</span>' : ''}${t.versao && t.versao !== 'classico' ? `<span>${VERSAO_NAME[t.versao]}</span>` : ''}<span>${t.mode === 'mundo' ? 'Conquistar o mundo' : 'Objetivos secretos'}</span>` : t.game === 'mono' ? `<span>${t.speed === 'rapido' ? '⚡ Rápido · ' : '⏱ '}${LIMIT_NAME[t.limit] || ''}</span><span>${{ mundo: '🌍 Volta ao Mundo', noturno: '🌃 Rolê Noturno', brasilzao: '🇧🇷 Brasilzão', parque: '🎢 Parque dos Crias', quebrada: '🦁 Quebrada dos Crias', futebol: '⚽ Magnata do Futebol', metropole: '🏙️ Metrópole dos Crias' }[t.board] || '🏔️ Clássico'}</span>` : t.game === 'sinuca' ? `<span>${{ bola8: '🎱 Bola 8', bola9: '9️⃣ Bola 9', brasileira: '🇧🇷 Sinuca brasileira', dupla: '👥 Duplas', mexicana: '🇲🇽 Mexicana', mexicana2: '🇲🇽 Mexicana em duplas' }[t.smode] || '🎱 Bola 8'}</span><span>${t.smode === 'dupla' || t.smode === 'mexicana2' ? '2 × 2' : '1 contra 1'}</span>` : t.game === 'kart' ? `<span>${t.kmode === 'balao' ? '🎈 Batalha de balões' : t.kmode === 'campeonato' ? '🏆 Campeonato · 4 pistas' : `🏁 ${{ rodizio: 'Rodízio de pistas', serra: 'Circuito da Serra', praia: 'Praia dos Crias', lisboa: 'Ladeiras de Lisboa', teresopolis: 'Teresópolis à Noite', porto: 'Ribeira do Porto', bruxelas: 'Bruxelas Real', kingston: 'Kingston Reggae', vale: 'Vale das Cachoeiras' }[t.track] || 'Kart'}`}</span><span>até 8 · itens</span>` : t.game === 'vida' ? `<span>🚗 até ${t.maxSeats} crias</span><span>${{ rico: '💰 Mais rico vence', aposta: '🎲 Tudo ou nada', juizo: '⚡ Juízo Final' }[t.mode] || ''}</span>` : t.game === 'fut' ? `<span>⚽ Temporada ${t.season}/${String(t.season + 1).slice(2)} · rodada ${Math.min(t.round + 1, 38)}</span><span>🧑‍💼 ${t.mgrs} técnico${t.mgrs === 1 ? '' : 's'} · ${t.free} clubes livres</span>` : t.game === 'traira' ? `<span>🧑‍🚀 ${t.count} na estação</span><span>${t.imps} ${t.imps > 1 ? 'Traíras' : 'Traíra'}</span>` : '<span>Até 500 pontos</span><span>+2/+4 acumulam</span>'}${t.bots ? `<span>🤖 ${t.bots} · ${{ facil: 'fácil', medio: 'médio', dificil: 'difícil' }[t.botLevel] || 'médio'}</span>` : ''}${t.turnTime && t.game !== 'kart' && t.game !== 'traira' && t.game !== 'fut' ? `<span>${t.turnTime}s</span>` : ''}</div>
        <div class="tc-players">
          <div class="tc-avs">${t.players.slice(0, 6).map(p => `<i title="${esc(p.name)}">${avatarHTML(p.name, p.photo)}</i>`).join('')}</div>
          <span class="tc-seats">${t.seated}/${t.maxSeats} lugares${t.watching > t.seated ? ` · ${t.watching - t.seated} assistindo` : ''}</span>
        </div>
      </div>
      <div class="tc-right">
        <span class="status-pill ${t.playing ? 'on' : 'off'}">${t.playing ? '● JOGANDO' : t.started ? 'PAUSA' : 'ESPERANDO'}</span>
        ${t.seated < t.maxSeats ? '<span class="tc-join" data-do="sit">Entrar</span>' : ''}
        <span class="tc-watch" data-do="watch">👀 Assistir</span>
        ${t.hostPid && t.hostPid === myPid ? '<span class="tc-del" data-do="del" title="Excluir mesa">🗑 Excluir</span>' : ''}
      </div>
    </button>`).join('');
  el.querySelectorAll('.tcard').forEach(b => b.addEventListener('click', async e => {
    play('click');
    if (e.target.closest('[data-do=del]')) { e.stopPropagation(); deleteTable(b.dataset.id, b.querySelector('h4') ? b.querySelector('h4').textContent : 'esta mesa'); return; }
    const watch = e.target.closest('[data-do=watch]') || !b.querySelector('[data-do=sit]');
    if (await joinTable(b.dataset.id) && !watch) sit(null);
  }));
}

async function deleteTable(id, name) {
  if (!confirm(`Excluir "${name}"? Quem estiver na mesa volta para o lobby e a partida acaba.`)) return;
  const r = await emit('table:delete', { id });
  if (r.error) toast(r.error, true); else toast('Mesa excluída 🗑️');
}
socket.on('table:closed', d => {
  if (st && st.id === d.id) { toast(`🗑️ ${d.by} excluiu a mesa "${d.name}".`); try { leaveTable(); } catch { location.reload(); } }
});

// ---------- amigos ----------
let friendStore = store.get('mdc_friends', []); // [{ pid, name }] — o celular guarda a lista
let friends = { list: [], incoming: [], outgoing: [], email: '' };
const GAME_LABEL = { poker: 'Poker', sueca: 'Sueca', uno: 'UNO', chess: 'Xadrez', war: 'Conquista', mono: 'Magnata', sinuca: 'Sinuca', kart: 'Kart', traira: 'Traíra', vida: 'Corre da Vida', fut: 'Modo Treinador' };
const GAME_ICO = { poker: '♠️', sueca: '🂡', uno: '🎴', chess: '♞', war: '🌍', mono: '🎩', sinuca: '🎱', kart: '🏎️', traira: '🔪', vida: '🚗', fut: '⚽' };
function ago(ts) {
  if (!ts) return 'offline';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'saiu agora há pouco';
  if (m < 60) return `visto há ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `visto há ${h} h` : `visto há ${Math.round(h / 24)} d`;
}
function friendName(f) { return f.name || (friendStore.find(x => x.pid === f.pid) || {}).name || 'Amigo'; }
socket.on('friends', data => {
  friends = data;
  // guarda a lista (com nomes) no celular para restaurar se o servidor reiniciar
  const known = Object.fromEntries(friendStore.map(f => [f.pid, f]));
  friendStore = data.list.map(f => ({ pid: f.pid, name: f.name || (known[f.pid] || {}).name || '' }));
  store.set('mdc_friends', friendStore);
  store.set('mdc_friend_out', data.outgoing.filter(o => o.email).map(o => o.email));
  updateFriendBadges();
  if (lobbyGame === 'friends') renderFriends();
  if (lobbyGame === 'home' && !currentTable) renderHome();
  if (openSheetEl === $('#sheet-invite')) renderInvite();
});
socket.on('friend:request', r => { play('pop'); actionToast(`👋 <b>${esc(r.name)}</b> quer ser seu amigo`, [['Aceitar', () => respond(r.pid, true)], ['Agora não', () => respond(r.pid, false)]]); });
socket.on('friend:accepted', r => { play('win'); toast(`🎉 ${r.name} agora é seu amigo!`); });
socket.on('friend:online', r => { if (!currentTable || !st || st.phase !== 'playing') toast(`🟢 ${r.name} ficou online`); });
socket.on('friend:removed', r => { friendStore = friendStore.filter(f => f.pid !== r.pid); store.set('mdc_friends', friendStore); });
// ---------- app no celular: instalar, avisos e economia de bateria ----------
// chat de voz (Poker e Sueca): 1º toque entra, depois o botão alterna mudo; segurar (ou tocar 2×) sai
const voice = new Voice(socket, () => paintVoice(), sp => paintSpeak(sp));
window.__mdcVoice = voice; // gancho para testes
let dcState = { online: 0, channels: [] };
let dcGot = false, dcForm = null; // dcForm = { name, ico } enquanto o formulário de criar sala está aberto
const DC_ICOS = ['🔊', '🎮', '🎬', '🎵', '⚽', '🍻', '🃏', '🏎️', '📚', '💬', '🎲', '🔥'];
socket.on('dc:list', d => { const before = dcState; dcState = d; dcGot = true; dcJoinSounds(before, d); paintVoice(); if (lobbyGame === 'home' && !currentTable) renderHome(); });
socket.on('dc:closed', d => { if (voice.on) voice.leave(); toast(`A sala "${d.name}" foi excluída por quem criou.`); });
socket.on('connect', () => setTimeout(() => { if (!dcGot) socket.emit('dc:get', {}, d => { if (d && d.channels) { dcState = d; dcGot = true; paintVoice(); } }); }, 2500));
function dcJoinSounds(a, b) {
  // alguém entrou ou saiu da MINHA sala: o "plim" do Discord
  if (!voice.on || !a.channels.length) return;
  const was = (a.channels.find(c => c.id === voice.ch) || { members: [] }).members.map(m => m.pid);
  const now = (b.channels.find(c => c.id === voice.ch) || { members: [] }).members.map(m => m.pid);
  if (now.some(p => !was.includes(p) && p !== myPid)) play('pop'); else if (was.some(p => !now.includes(p) && p !== myPid)) play('click');
}
function paintVoice() {
  paintScreen();
  const bar = $('#dc-bar');
  bar.hidden = !voice.on;
  if (voice.on) {
    const ch = dcState.channels.find(c => c.id === voice.ch);
    $('#dcb-ch').textContent = ch ? `${ch.ico} ${ch.name} · ${ch.members.length} ${ch.members.length === 1 ? 'pessoa' : 'pessoas'}` : '';
    $('#dcb-mic').textContent = voice.muted || voice.deaf ? '🔇' : '🎙️'; $('#dcb-mic').classList.toggle('off', voice.muted || voice.deaf);
    $('#dcb-deaf').classList.toggle('off', voice.deaf); $('#dcb-deaf').title = voice.deaf ? 'Voltar a ouvir' : 'Ensurdecer';
    $('#dcb-scr').classList.toggle('on', scr.state().sharing); $('#dcb-scr').hidden = !canShare;
  }
  if (lobbyGame === 'dc' && !$('#lobby-dc').hidden) renderDC();
}
function paintSpeak(sp) {
  document.querySelectorAll('[data-uid]').forEach(el => el.classList.toggle('talk', sp.has(el.dataset.uid === myPid ? 'me' : el.dataset.uid)));
  $('#dc-bar').classList.toggle('talk', sp.has('me'));
}
async function dcJoin(ch) {
  if (voice.on && voice.ch === ch) return;
  const r = await voice.join(ch);
  if (r.error) return toast(r.error, true);
  play('pop');
}
$('#dcb-mic').addEventListener('click', () => { voice.toggleMute(); play('click'); });
$('#dcb-deaf').addEventListener('click', () => { voice.toggleDeaf(); play('click'); });
$('#dcb-out').addEventListener('click', () => { voice.leave(); play('click'); toast('Você saiu da chamada.'); });
$('#dcb-scr').addEventListener('click', async () => { if (scr.state().sharing) { scr.stop(); toast('Transmissão encerrada.'); } else if (await scr.start()) { checkBlackCapture(); toast('📡 Você está ao vivo! Quem está na sala e os seus amigos podem assistir.'); } paintVoice(); });
// atalho do Discord: Ctrl+Shift+M liga e desliga o microfone
document.addEventListener('keydown', e => { if (voice.on && e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') { e.preventDefault(); voice.toggleMute(); } });


// ---------- transmissão de tela para os amigos (igual à live do Discord) ----------
const scr = new Screen(socket, { onChange: () => paintScreen(), toast, onLive: l => {
  toast(`🔴 ${l.name} está ao vivo · veja no 🎧 DC dos Crias`);
  notify('🔴 Transmissão ao vivo', `${l.name} está transmitindo a tela na Mesa dos Crias`, 'live-' + l.pid);
} });
window.__mdcScreen = scr; window.__mdcSocket = socket; // ganchos para testes
let scrMin = false;
function paintScreen() {
  const S = scr.state();
  if (typeof renderFriends === 'function' && friends && friends.list) try { renderFriends(); } catch { /* */ }
  const inCall = dcState.channels.reduce((n, c) => n + c.members.length, 0);
  const dot = $('#tab-live-dot'); if (dot) { dot.textContent = S.lives.length ? '🔴' : inCall ? inCall : ''; dot.title = inCall ? `${inCall} na voz` : ''; }
  const w = $('#scr-win'), v = $('#scr-video');
  const src = S.sharing ? S.local : S.video;
  w.hidden = !(S.sharing || S.remote);
  w.classList.toggle('mine', S.sharing); w.classList.toggle('min', scrMin);
  $('#scr-title').textContent = S.sharing ? `📡 Você está ao vivo · ${S.viewers} assistindo` : S.remote ? `📺 ${S.remote.name} ao vivo` : '📺 Tela';
  $('#scr-close').title = S.sharing ? 'Parar a transmissão' : 'Parar de assistir';
  $('#scr-sound').hidden = S.sharing;
  scrWin.mode(S.sharing ? 'mine' : 'view', !w.hidden);
  $('#scr-qual').hidden = !S.sharing; if (!S.sharing) $('#scr-menu').hidden = true;
  $('#scr-pip').hidden = !document.pictureInPictureEnabled || S.sharing;
  if (v.srcObject !== (src || null)) { v.srcObject = src || null; v.muted = S.sharing; if (src) v.play().catch(() => { v.muted = true; v.play().catch(() => {}); $('#scr-sound').textContent = '🔇'; }); }
  $('#scr-wait').hidden = !!src && !S.noImage;
  $('#scr-wait').textContent = S.noImage ? 'A imagem não está chegando. Toque em 🔄, ou peça para quem transmite trocar a qualidade para Leve (⚙️).' : 'Conectando à tela…';
  $('#scr-retry').hidden = S.sharing;
  if (!S.sharing) $('#scr-tipbox').hidden = true;
  if (lobbyGame === 'dc' && !$('#lobby-dc').hidden) renderDC();
}
// ---------- aba "DC dos Crias": salas de voz, quem está em cada uma, quem está falando e quem está ao vivo ----------
// chat de texto das salas + quem está online (montados uma vez; a lista de salas redesenha à parte)
const dcChat = initDCChat({
  socket, emit, toast, esc, avatarHTML, me: () => myPid,
  visible: () => lobbyGame === 'dc' && !document.hidden && $('#screen-lobby').classList.contains('active'),
  onUnread: () => { const n = dcChat.totalUnread(); const b = $('#tab-dc-unread'); if (b) { b.textContent = n > 99 ? '99+' : n; b.hidden = !n; } renderDC(); },
  onSelect: () => renderDC()
});
function dcSkeleton() {
  const el = $('#lobby-dc');
  if (el.querySelector('.dc-grid')) return;
  el.innerHTML = '<div class="dc-grid"><div id="dc-left" class="dc-left"></div><section id="dc-chat" class="dc-chat"></section><aside id="dc-people" class="dc-people"></aside></div>';
  dcChat.mount($('#dc-chat'));
}
const STATUS_TXT = p => p.away ? '🌙 Ausente' : p.playing ? `${GAME_ICO[p.game] || '🎮'} Jogando ${GAME_LABEL[p.game] || ''}` : p.game ? `${GAME_ICO[p.game] || ''} Na mesa de ${GAME_LABEL[p.game] || ''}` : p.dc ? `🎧 ${p.dc}` : 'No lobby';
function renderPeople() {
  const el = $('#dc-people'); if (!el) return;
  const L = (dcState.people || []).slice().sort((a, b) => (a.away - b.away) || a.name.localeCompare(b.name));
  const html = `<div class="dc-sec">ONLINE — ${L.length}</div>${L.map(p => `<div class="dcp-u ${p.away ? 'away' : ''}" data-person="${p.pid}"><span class="dc-av">${avatarHTML(p.name, p.photo)}<i class="st ${p.away ? 'away' : p.playing ? 'play' : 'on'}"></i></span><span class="dcp-i"><b>${esc(p.name)}${p.pid === myPid ? ' <i>(você)</i>' : ''}</b><small>${STATUS_TXT(p)}${p.dc && (p.game || p.away) ? ` · 🎧 ${esc(p.dc)}` : ''}</small></span></div>`).join('')}`;
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
}
function renderDC() {
  dcSkeleton();
  dcChat.channels(dcState.channels);
  renderPeople();
  const S = scr.state(), el = $('#dc-left');
  const inCall = dcState.channels.reduce((n, c) => n + c.members.length, 0);
  const inDC = new Set(dcState.channels.flatMap(c => c.members.map(m => m.pid)));
  const extraLives = S.lives.filter(l => !inDC.has(l.pid));
  const member = (c, m) => {
    const me = m.pid === myPid, mine = voice.on && voice.ch === c.id;
    const talk = voice.speaking.has(me ? 'me' : m.pid);
    return `<div class="dc-u ${talk ? 'talk' : ''}" data-uid="${m.pid}">
      <span class="dc-av">${avatarHTML(m.name, m.photo)}</span>
      <span class="dc-nm">${esc(m.name)}${me ? ' <i>(você)</i>' : ''}</span>
      ${m.live ? '<em class="dc-live">AO VIVO</em>' : ''}
      <span class="dc-ic">${m.deaf ? '<i title="Ensurdecido">🔕</i>' : m.muted ? '<i title="Mudo">🔇</i>' : ''}</span>
      ${m.live && !me ? `<button class="btn btn-sm dc-watch" data-watch="${m.pid}">${S.remote && S.remote.pid === m.pid ? 'Assistindo' : '▶ Assistir'}</button>` : ''}
      ${mine && !me ? `<input class="dc-vol" type="range" min="0" max="100" value="${Math.round((voice.vol[m.pid] != null ? voice.vol[m.pid] : 1) * 100)}" data-vol="${m.pid}" title="Volume de ${esc(m.name)}">` : ''}
    </div>`;
  };
  const html = `
    <div class="dc-head">
      <div class="dc-logo">DC</div>
      <div class="dc-ht"><h2>DC dos Crias</h2><small><i class="dot on"></i>${dcState.online} online · <i class="dot vc"></i>${inCall} na voz</small></div>
    </div>
    <div class="dc-sec">SALAS DE VOZ</div>
    <div class="dc-chs">${dcState.channels.map(c => {
      const mine = voice.on && voice.ch === c.id;
      const own = c.custom && c.owner === myPid;
      return `<div class="dc-ch ${mine ? 'in' : ''}">
        <div class="dc-ch-row"><button class="dc-chat-b ${dcChat.ch === c.id ? 'on' : ''}" data-dcchat="${c.id}" title="Chat de texto da sala">#${dcChat.unread(c.id) ? `<em>${dcChat.unread(c.id)}</em>` : ''}</button><button class="dc-ch-h" data-dcjoin="${c.id}"><span class="dc-ico">${c.ico}</span><b>${esc(c.name)}${c.custom ? `<i class="dc-by">${own ? 'sua sala' : 'de ' + esc(c.ownerName || '')}</i>` : ''}</b><small>${c.members.length ? `${c.members.length}/10` : ''}</small>${mine ? '<em class="dc-in">conectado</em>' : '<em class="dc-go">Entrar</em>'}</button>${own ? `<button class="dc-del" data-dcdel="${c.id}" title="Excluir sala">🗑</button>` : ''}</div>
        ${c.members.length ? `<div class="dc-mem">${c.members.map(m => member(c, m)).join('')}</div>` : ''}
      </div>`; }).join('')}</div>
    ${!dcGot ? `<div class="dc-help warn">⏳ Conectando às salas de voz… Se ficar assim, o servidor ainda está na versão antiga: no Render faça <b>Manual Deploy → Deploy latest commit</b> e recarregue com Ctrl+Shift+R.</div>` : dcForm ? `<form class="dc-form" id="dc-form">
        <div class="dc-form-t">Criar sala de voz</div>
        <input id="dc-fname" maxlength="24" placeholder="Nome da sala (ex.: Pelada de quinta)" value="${esc(dcForm.name)}" autocomplete="off">
        <div class="dc-icos">${DC_ICOS.map(i => `<button type="button" class="${i === dcForm.ico ? 'on' : ''}" data-dcico="${i}">${i}</button>`).join('')}</div>
        <div class="dc-form-b"><button type="button" class="btn btn-sm" data-dcnew="0">Cancelar</button><button type="submit" class="btn btn-sm btn-primary">Criar e entrar</button></div>
        <small>A sala fica para todos os crias e some sozinha depois de 3 minutos vazia.</small>
      </form>` : `<button class="dc-new" data-dcnew="1"><span>＋</span> Criar sala</button>`}
    ${extraLives.length ? `<div class="dc-sec">AMIGOS AO VIVO FORA DAS SALAS</div><div class="dc-chs">${extraLives.map(l => `<div class="dc-u solo" data-uid="${l.pid}"><span class="dc-av">${avatarHTML(l.name, l.photo)}</span><span class="dc-nm">${esc(l.name)}</span><em class="dc-live">AO VIVO</em><button class="btn btn-sm dc-watch" data-watch="${l.pid}">${S.remote && S.remote.pid === l.pid ? 'Assistindo' : '▶ Assistir'}</button></div>`).join('')}</div>` : ''}
    ${voice.on ? `<div class="dc-panel">
        <div class="dcp-me"><span class="dc-av" data-uid="${myPid}">${avatarHTML(profile.name || 'Você', profile.photo)}</span><span><b>${esc(profile.name || 'Você')}</b><small>🟢 Voz conectada</small></span></div>
        <div class="dcp-btns">
          <button class="dcp ${voice.muted || voice.deaf ? 'off' : ''}" data-dcact="mic">${voice.muted || voice.deaf ? '🔇' : '🎙️'}<small>${voice.muted || voice.deaf ? 'Mudo' : 'Microfone'}</small></button>
          <button class="dcp ${voice.deaf ? 'off' : ''}" data-dcact="deaf">🎧<small>${voice.deaf ? 'Surdo' : 'Fone'}</small></button>
          ${canShare ? `<button class="dcp ${S.sharing ? 'live' : ''}" data-dcact="scr">🖥️<small>${S.sharing ? 'Parar live' : 'Transmitir'}</small></button>` : ''}
          <button class="dcp out" data-dcact="out">📞<small>Sair</small></button>
        </div>
      </div>` : `<div class="dc-help">Toque numa sala para <b>entrar na chamada</b>. Lá dá para conversar, ficar mudo, ensurdecer e <b>transmitir a tela</b> (o computador inteiro ou só a aba do YouTube). A chamada continua enquanto você joga.${canShare ? '' : '<br>📱 No celular dá para falar e assistir; transmitir só pelo computador.'}</div>`}`;
  if (el.dataset.h !== html) {
    const vol = document.activeElement && document.activeElement.classList.contains('dc-vol');
    const typing = document.activeElement && document.activeElement.id === 'dc-fname';
    if (!vol && !typing) { el.dataset.h = html; el.innerHTML = html; }
  }
}
document.addEventListener('click', async e => {
  const cb = e.target.closest('[data-dcchat]'); if (cb) { dcChat.select(cb.dataset.dcchat); if (innerWidth < 900) $('#dc-chat').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const j = e.target.closest('[data-dcjoin]'); if (j) { dcJoin(j.dataset.dcjoin); dcChat.select(j.dataset.dcjoin); return; }
  const nw = e.target.closest('[data-dcnew]');
  if (nw) { dcForm = nw.dataset.dcnew === '1' ? { name: '', ico: '🔊' } : null; renderDC(); if (dcForm) setTimeout(() => $('#dc-fname') && $('#dc-fname').focus(), 0); return; }
  const ic = e.target.closest('[data-dcico]');
  if (ic && dcForm) { dcForm.name = $('#dc-fname').value; dcForm.ico = ic.dataset.dcico; renderDC(); return; }
  const del = e.target.closest('[data-dcdel]');
  if (del) {
    const c = dcState.channels.find(x => x.id === del.dataset.dcdel);
    if (!c || !confirm(`Excluir a sala "${c.name}"? Quem estiver nela sai da chamada.`)) return;
    if (voice.on && voice.ch === c.id) voice.leave();
    const r = await emit('dc:delete', { ch: c.id }); if (r.error) toast(r.error, true); else toast('Sala excluída.');
    return;
  }
  const a = e.target.closest('[data-dcact]'); if (!a) return;
  const k = a.dataset.dcact;
  if (k === 'mic') $('#dcb-mic').click(); else if (k === 'deaf') $('#dcb-deaf').click(); else if (k === 'scr') $('#dcb-scr').click(); else if (k === 'out') $('#dcb-out').click();
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'dc-form') return;
  e.preventDefault();
  const name = $('#dc-fname').value.trim();
  if (!name) { toast('Dá um nome para a sala.', true); return; }
  const r = await emit('dc:create', { name, ico: dcForm ? dcForm.ico : '🔊' });
  if (r.error) { toast(r.error, true); return; }
  dcForm = null; document.activeElement && document.activeElement.blur();
  dcJoin(r.id);
});
document.addEventListener('input', e => { if (e.target.id === 'dc-fname' && dcForm) dcForm.name = e.target.value; const v = e.target.closest('[data-vol]'); if (v) voice.setVol(v.dataset.vol, v.value / 100); });
document.addEventListener('click', async e => {
  const w = e.target.closest('[data-watch]');
  if (w) { scrMin = false; scr.watch(w.dataset.watch); return; }
  if (e.target.closest('[data-unwatch]')) { scr.unwatch(); return; }
  if (e.target.closest('[data-share]')) {
    if (scr.state().sharing) { scr.stop(); toast('Transmissão encerrada.'); return; }
    if (await scr.start()) { checkBlackCapture(); scrMin = false; toast('📡 Você está ao vivo! Os seus amigos podem assistir.'); }
  }
});
$('#scr-close').addEventListener('click', () => { if (scr.state().sharing) { scr.stop(); toast('Transmissão encerrada.'); return; } scr.unwatch(); toast('Para voltar a assistir, abra o 🎧 DC dos Crias.'); });
$('#scr-min').addEventListener('click', () => { scrMin = !scrMin; paintScreen(); });
$('#scr-full').addEventListener('click', () => { const v = $('#scr-video'); (v.requestFullscreen || v.webkitEnterFullscreen || (() => {})).call(v); });
$('#scr-sound').addEventListener('click', () => { const v = $('#scr-video'); v.muted = !v.muted; v.play().catch(() => {}); $('#scr-sound').textContent = v.muted ? '🔇' : '🔊'; });
$('#scr-video').addEventListener('dblclick', () => $('#scr-full').click());
// janelinha da transmissão: arrasta pela barra, muda o tamanho puxando qualquer borda ou canto, botões − / +,
// modo cinema e janela por cima de tudo (PiP). Posição e tamanho ficam salvos no aparelho.
const scrWin = (() => {
  const w = $('#scr-win'), BAR = 38, MINW = 240, MINH = 150;
  let m = null, g = null, theater = false;
  const vr = () => { const v = $('#scr-video'); return v.videoWidth && v.videoHeight ? v.videoHeight / v.videoWidth : 9 / 16; };
  const def = k => { // tamanho inicial
    const ww = k === 'mine' ? Math.min(420, innerWidth - 24) : Math.min(720, innerWidth - 24); const hh = Math.round(ww * 9 / 16) + BAR; return { x: innerWidth - ww - 12, y: Math.max(8, innerHeight - hh - 80), w: ww, h: hh }; };
  const load = k => { try { const o = JSON.parse(localStorage.getItem('mdc_scrwin_' + k)); return o && o.w ? o : null; } catch { return null; } };
  const save = () => { try { localStorage.setItem('mdc_scrwin_' + m, JSON.stringify(g)); } catch { /* */ } };
  const clamp = () => {
    g.w = Math.round(Math.max(MINW, Math.min(innerWidth, g.w))); g.h = Math.round(Math.max(MINH, Math.min(innerHeight, g.h)));
    g.x = Math.round(Math.max(0, Math.min(innerWidth - g.w, g.x))); g.y = Math.round(Math.max(0, Math.min(innerHeight - BAR, g.y)));
  };
  const apply = () => {
    w.classList.toggle('theater', theater);
    if (theater) { w.style.cssText = ''; return; }
    clamp(); Object.assign(w.style, { left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px', right: 'auto', bottom: 'auto' });
    w.classList.toggle('narrow', g.w < 500); w.classList.toggle('tiny', g.w < 340); // janela estreita: esconde o que é menos importante
  };
  // tamanho pelo botão: mantém o centro e o formato do vídeo
  const scale = f => {
    if (theater) { theater = false; }
    const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
    g.w = Math.max(MINW, Math.min(innerWidth, g.w * f)); g.h = Math.round(g.w * vr()) + BAR;
    if (g.h > innerHeight) { g.h = innerHeight; g.w = (g.h - BAR) / vr(); }
    g.x = cx - g.w / 2; g.y = cy - g.h / 2; apply(); save();
  };
  // arrastar pela barra
  let d = null;
  $('#scr-bar').addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    if (theater) return;
    d = { x: e.clientX - g.x, y: e.clientY - g.y }; $('#scr-bar').setPointerCapture(e.pointerId);
  });
  $('#scr-bar').addEventListener('pointermove', e => { if (!d) return; g.x = e.clientX - d.x; g.y = e.clientY - d.y; apply(); });
  $('#scr-bar').addEventListener('pointerup', () => { if (d) save(); d = null; });
  $('#scr-bar').addEventListener('dblclick', e => { if (!e.target.closest('button')) $('#scr-theater').click(); });
  // puxar bordas e cantos
  w.querySelectorAll('.scr-h').forEach(h => {
    let r = null;
    h.addEventListener('pointerdown', e => { if (theater || w.classList.contains('min')) return; e.preventDefault(); r = { ...g, px: e.clientX, py: e.clientY, k: h.dataset.h }; h.setPointerCapture(e.pointerId); w.classList.add('sizing'); });
    h.addEventListener('pointermove', e => {
      if (!r) return;
      const dx = e.clientX - r.px, dy = e.clientY - r.py;
      if (r.k.includes('e')) g.w = Math.max(MINW, r.w + dx);
      if (r.k.includes('s')) g.h = Math.max(MINH, r.h + dy);
      if (r.k.includes('w')) { g.w = Math.max(MINW, r.w - dx); g.x = r.x + r.w - g.w; }
      if (r.k.includes('n')) { g.h = Math.max(MINH, r.h - dy); g.y = r.y + r.h - g.h; }
      if (e.shiftKey && r.k.length === 2) g.h = Math.round(g.w * vr()) + BAR; // Shift no canto = mantém o formato
      apply();
    });
    h.addEventListener('pointerup', () => { if (r) save(); r = null; w.classList.remove('sizing'); });
  });
  $('#scr-bigger').addEventListener('click', () => scale(1.25));
  $('#scr-smaller').addEventListener('click', () => scale(0.8));
  $('#scr-theater').addEventListener('click', () => { theater = !theater; apply(); $('#scr-theater').textContent = theater ? '⤡' : '⤢'; });
  $('#scr-pip').addEventListener('click', async () => {
    const v = $('#scr-video');
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await v.requestPictureInPicture(); } catch { toast('Não deu para abrir a janela flutuante neste navegador.', true); }
  });
  // Ctrl + rodinha do mouse em cima do vídeo também aumenta e diminui
  w.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); scale(e.deltaY < 0 ? 1.1 : 0.9); }, { passive: false });
  addEventListener('resize', () => { if (g && !w.hidden) apply(); });
  return { mode(k, shown) { if (k !== m || !g) { m = k; g = load(k) || def(k); if (k === 'mine') theater = false; } if (shown) apply(); } };
})();
// qualidade (quem transmite) e números ao vivo (resolução · quadros · taxa)
$('#scr-retry').addEventListener('click', () => { scr.retry(); toast('Recarregando a imagem…'); });
// quem transmite: se a própria captura vier preta (acontece no Windows em notebook com 2 placas de vídeo,
// ou com vídeo protegido como Netflix), mostra o que fazer
async function checkBlackCapture() {
  const v = $('#scr-video'), c = document.createElement('canvas'); c.width = 48; c.height = 27;
  const g = c.getContext('2d', { willReadFrequently: true });
  let dark = 0;
  for (let i = 0; i < 4; i++) {
    await new Promise(r => setTimeout(r, 1500));
    if (!scr.state().sharing) return;
    if (!v.videoWidth) { dark++; continue; }
    try { g.drawImage(v, 0, 0, 48, 27); const d = g.getImageData(0, 0, 48, 27).data; let mx = 0; for (let k = 0; k < d.length; k += 4) mx = Math.max(mx, d[k], d[k + 1], d[k + 2]); if (mx < 12) dark++; } catch { return; }
  }
  if (dark < 4) return;
  const tb = $('#scr-tipbox');
  tb.innerHTML = `<b>Sua tela está chegando preta no navegador.</b> Não é a internet, é a captura do seu computador. Tente:<br>1. Parar e transmitir de novo escolhendo <b>Guia do Chrome</b> (a aba do YouTube) ou <b>Janela</b>.<br>2. No Chrome: Configurações → Sistema → desligar <b>"Usar aceleração gráfica quando disponível"</b> e reabrir o Chrome.<br>3. Notebook: Windows → Configurações → Tela → Gráficos → Chrome → <b>Economia de energia</b>.<br>4. Netflix, Prime e outros vídeos protegidos sempre aparecem pretos.<button data-tipx>Entendi</button>`;
  tb.hidden = false;
}
$('#scr-tipbox').addEventListener('click', e => { if (e.target.closest('[data-tipx]')) $('#scr-tipbox').hidden = true; });
$('#scr-qual').addEventListener('click', () => {
  const mn = $('#scr-menu'), q = scr.state().q;
  mn.innerHTML = '<b>Qualidade da transmissão</b>' + Object.entries(QUALITY).map(([k, Q]) => `<button data-scrq="${k}" class="${k === q ? 'on' : ''}"><span>${Q.label}</span><small>${Q.sub}</small></button>`).join('') + '<small class="scr-tip">Para ficar bem nítido: compartilhe a tela inteira ou a aba, e deixe o vídeo do YouTube em 1080p ou mais.</small>';
  const r = $('#scr-win').getBoundingClientRect();
  mn.classList.toggle('up', innerHeight - r.top < 360 && r.top > 360); // sem espaço embaixo: abre para cima
  mn.hidden = !mn.hidden;
});
$('#scr-menu').addEventListener('click', e => { const b = e.target.closest('[data-scrq]'); if (!b) return; scr.setQuality(b.dataset.scrq); $('#scr-menu').hidden = true; toast(`Qualidade: ${QUALITY[b.dataset.scrq].label}`); });
setInterval(async () => {
  const el = $('#scr-q'); if ($('#scr-win').hidden) { el.textContent = ''; return; }
  const st = await scr.stats();
  el.textContent = st && st.h ? `${st.h}p · ${st.fps} qps${st.mbps > 0.05 ? ' · ' + st.mbps.toFixed(1).replace('.', ',') + ' Mb/s' : ''}` : '';
}, 2000);

let swReg = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(r => { swReg = r; }).catch(() => {});
function notify(title, body, tag) {
  if (!settings.notify || !('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
  const o = { body, tag, icon: '/icon-192.png', badge: '/icon-192.png', renotify: true, vibrate: [30, 40, 30] };
  try { if (swReg) swReg.showNotification(title, o); else new Notification(title, o); } catch { /* sem aviso */ }
}
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
async function installApp() {
  if (installEvt) { installEvt.prompt(); installEvt = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  toast(ios ? 'No iPhone: toque em Compartilhar (□↑) e depois em "Adicionar à Tela de Início".' : 'No menu do navegador (⋮), toque em "Instalar app" ou "Adicionar à tela inicial".');
}
// economia de bateria: para as animações que ficam em loop e tira os desfoques
let ecoOn = false, ecoT = null;
function applyEco(on) {
  ecoOn = on;
  document.body.classList.toggle('eco', on);
  clearInterval(ecoT);
  const pause = () => { try { document.getAnimations().forEach(a => { const t = a.effect && a.effect.getTiming && a.effect.getTiming(); if (t && t.iterations === Infinity) a.pause(); }); } catch { /* navegador antigo */ } };
  if (on) { pause(); ecoT = setInterval(pause, 2500); }
  else { try { document.getAnimations().forEach(a => { if (a.playState === 'paused') a.play(); }); } catch { /* */ } }
  window.__mdcEco = on;
}
async function checkEco() {
  if (settings.eco) return applyEco(true);
  if (settings.ecoAuto === false || !navigator.getBattery) return applyEco(false);
  try {
    const b = await navigator.getBattery();
    const upd = () => applyEco(settings.eco || (settings.ecoAuto !== false && !b.charging && b.level <= 0.2));
    b.onlevelchange = upd; b.onchargingchange = upd; upd();
  } catch { applyEco(false); }
}
setTimeout(checkEco, 500);

socket.on('friend:invite', r => {
  notify('Te chamaram pra mesa!', `${r.name} te chamou para ${r.table.name}`, 'invite');
  play('turn'); if (settings.vibrate) vibrate([30, 40, 30]);
  actionToast(`<div class="at-row">${avatarHTML(r.name, r.photo)}<span><b>${esc(r.name)}</b> te chamou para ${GAME_ICO[r.table.game] || ''} <b>${esc(r.table.name)}</b></span></div>`,
    [['Entrar', async () => { if (await joinTable(r.table.id)) sit(null); }], ['Depois', () => {}]], 12000);
});
function actionToast(html, buttons, ms = 9000) {
  const t = document.createElement('div');
  t.className = 'toast act-toast';
  t.innerHTML = `<div class="at-text">${html}</div><div class="at-btns">${buttons.map(([l], k) => `<button class="btn ${k ? 'btn-ghost' : 'btn-primary'} btn-sm" data-k="${k}">${l}</button>`).join('')}</div>`;
  t.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; buttons[Number(b.dataset.k)][1](); t.remove(); };
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), ms - 400);
  setTimeout(() => t.remove(), ms);
}
async function respond(pid, accept) {
  const r = await emit('friend:respond', { pid, accept });
  if (r.error) toast(r.error, true); else if (accept) { play('win'); toast('Amizade feita! 🤝'); }
}
function updateFriendBadges() {
  const on = friends.list.filter(f => f.online).length;
  const req = friends.incoming.length;
  const b = $('#fr-badge');
  b.textContent = req ? req : on ? on : '';
  b.className = 'fr-badge' + (req ? ' req' : on ? ' on' : '');
  $('#tab-fr-dot').className = 'tab-dot' + (req ? ' req' : on ? ' on' : '');
}

function friendRow(f) {
  const t = f.table;
  const where = f.online ? (t ? `${GAME_ICO[t.game] || ''} ${t.seated ? (t.playing ? 'Jogando' : 'Na mesa') : 'Assistindo'} ${GAME_LABEL[t.game] || ''} · ${esc(t.name)}` : f.away ? '🌙 Ausente' : f.dc ? '' : 'No lobby') + (f.dc ? `${t || f.away ? ' · ' : ''}🎧 no DC · ${esc(f.dc)}` : '') + (t && f.away ? ' · 🌙 ausente' : '') : ago(f.lastSeen);
  const btn = f.online && t && t.id !== currentTable ? `<button class="btn btn-primary btn-sm" data-fjoin="${esc(t.id)}" data-sit="${t.full ? 0 : 1}">${t.full ? '👀 Assistir' : 'Entrar'}</button>` : '';
  const live = scr.state().lives.find(l => l.pid === f.pid);
  const liveBtn = live ? `<button class="btn btn-sm fr-livebtn" data-watch="${f.pid}">🔴 Ver tela</button>` : '';
  return `<div class="fr-row ${f.online ? 'on' : ''} ${f.online && f.away ? 'away' : ''} ${f.online && t && t.playing ? 'play' : ''}" data-pid="${f.pid}">
    <span class="fr-av">${avatarHTML(friendName(f), f.photo)}<i class="fr-dot"></i></span>
    <span class="fr-info"><b>${esc(friendName(f))}${live ? ' <em class="fr-onair">AO VIVO</em>' : ''}</b><small>${where}</small></span>
    ${liveBtn}${btn}<button class="fr-more" data-fdel="${f.pid}" title="Desfazer amizade">⋯</button></div>`;
}
function renderFriends() {
  const el = $('#lobby-friends');
  const on = friends.list.filter(f => f.online).sort((a, b) => (b.table ? 1 : 0) - (a.table ? 1 : 0));
  const off = friends.list.filter(f => !f.online).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
  const myEmail = friends.email || profile.email || '';
  const html = `
    <div class="fr-hero">
      <div class="fr-hero-txt"><small>Amigos</small><h2>Sua galera</h2><p>${on.length ? `<span class="fr-live"></span>${on.length} online agora` : 'Ninguém online agora'}</p></div>
      <div class="fr-hero-avs">${on.slice(0, 4).map(f => `<i>${avatarHTML(friendName(f), f.photo)}</i>`).join('')}</div>
    </div>
    <div class="fr-card">
      <b>Adicionar amigo por email</b>
      <form class="fr-add" id="fr-add"><input class="input" id="fr-email" type="email" inputmode="email" autocomplete="off" placeholder="email do amigo" maxlength="120"><button class="btn btn-primary" type="submit">Adicionar</button></form>
      ${myEmail ? `<small class="muted">Seu email: <b>${esc(myEmail)}</b> · <button class="link-btn" id="fr-edit-email">trocar</button></small>`
        : `<div class="fr-warn">📧 Coloque o <b>seu</b> email para os amigos te acharem<form class="fr-add" id="fr-myemail"><input class="input" id="fr-my" type="email" inputmode="email" autocomplete="email" placeholder="voce@email.com" maxlength="120"><button class="btn btn-ghost" type="submit">Salvar</button></form></div>`}
    </div>
    ${friends.incoming.length ? `<div class="section-title"><h3>Pedidos de amizade</h3></div><div class="fr-list">${friends.incoming.map(r => `
      <div class="fr-row req"><span class="fr-av">${avatarHTML(r.name || '?', r.photo)}</span><span class="fr-info"><b>${esc(r.name || 'Alguém')}</b><small>quer ser seu amigo</small></span>
      <button class="btn btn-primary btn-sm" data-facc="${r.pid}">Aceitar</button><button class="btn btn-ghost btn-sm" data-frej="${r.pid}">✕</button></div>`).join('')}</div>` : ''}
    <div class="section-title"><h3>Online</h3>${on.length ? '<span class="live-dot">ao vivo</span>' : ''}</div>
    <div class="fr-list">${on.length ? on.map(friendRow).join('') : `<div class="empty-state small"><span class="big">🌙</span>${friends.list.length ? 'Seus amigos estão offline. Chame no grupo!' : 'Adicione seus amigos pelo email para ver quem está online.'}</div>`}</div>
    ${off.length ? `<div class="section-title"><h3>Offline</h3></div><div class="fr-list">${off.map(friendRow).join('')}</div>` : ''}
    ${friends.outgoing.length ? `<div class="section-title"><h3>Convites enviados</h3></div><div class="fr-list">${friends.outgoing.map(o => `
      <div class="fr-row out"><span class="fr-av"><span class="ini">✉️</span></span><span class="fr-info"><b>${esc(o.name || o.email)}</b><small>${o.email ? 'ainda não entrou no app' : 'aguardando aceitar'}</small></span>
      ${o.email ? `<a class="btn btn-ghost btn-sm" href="${mailto(o.email)}">Mandar email</a>` : ''}<button class="fr-more" data-fcan="${o.pid || ''}" data-fcanmail="${esc(o.email || '')}" title="Cancelar">✕</button></div>`).join('')}</div>` : ''}`;
  if (el.dataset.h === html) return;
  const typing = document.activeElement && ['fr-email', 'fr-my'].includes(document.activeElement.id) ? { id: document.activeElement.id, v: document.activeElement.value } : null;
  el.dataset.h = html;
  el.innerHTML = html;
  if (typing) { const i = $('#' + typing.id); if (i) { i.value = typing.v; i.focus(); } }
}
function mailto(email) {
  const body = `E aí! Bora jogar na Mesa dos Crias? Poker, Sueca, UNO, Xadrez, Conquista e Magnata com a galera.\n\nEntra aqui: ${location.origin}\n\nNo seu perfil, coloca este email (${email}) que a gente vira amigo lá dentro.\n\n— ${profile.name}`;
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Bora jogar na Mesa dos Crias? 🃏')}&body=${encodeURIComponent(body)}`;
}
async function saveMyEmail(v) {
  const email = String(v || '').trim().toLowerCase();
  const r = await emit('profile', { name: profile.name, email });
  if (r.error) return toast(r.error, true);
  profile = { ...profile, email };
  store.set('mdc_profile', profile);
  toast('Email salvo ✉️');
}
$('#lobby-friends').addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'fr-myemail') { saveMyEmail($('#fr-my').value); return; }
  if (e.target.id !== 'fr-add') return;
  const inp = $('#fr-email');
  const email = inp.value.trim();
  if (!email) return;
  const r = await emit('friend:add', { email });
  if (r.error) return toast(r.error, true);
  inp.value = '';
  play('pop');
  if (r.status === 'sent') toast(`Pedido enviado${r.name ? ' para ' + r.name : ''} 📨`);
  else if (r.status === 'friends') toast(`🎉 Você e ${r.name || 'seu amigo'} agora são amigos!`);
  else if (r.status === 'already') toast('Vocês já são amigos 🤝');
  else if (r.status === 'waiting') actionToast(`Ninguém entrou com <b>${esc(email)}</b> ainda. Quando entrar, recebe seu pedido.`, [['Mandar convite por email', () => { location.href = mailto(email.toLowerCase()); }], ['Ok', () => {}]], 10000);
});
$('#lobby-friends').addEventListener('click', async e => {
  const b = e.target.closest('button, a');
  if (!b) return;
  if (b.id === 'fr-edit-email') { const v = prompt('Seu email:', profile.email || friends.email || ''); if (v !== null) saveMyEmail(v); return; }
  if (b.dataset.facc) { respond(b.dataset.facc, true); return; }
  if (b.dataset.frej) { respond(b.dataset.frej, false); return; }
  if (b.dataset.fjoin) { play('click'); if (await joinTable(b.dataset.fjoin) && b.dataset.sit === '1') sit(null); return; }
  if (b.dataset.fdel) {
    const f = friends.list.find(x => x.pid === b.dataset.fdel);
    if (confirm(`Desfazer a amizade com ${f ? friendName(f) : 'esse amigo'}?`)) { await emit('friend:remove', { pid: b.dataset.fdel }); friendStore = friendStore.filter(x => x.pid !== b.dataset.fdel); store.set('mdc_friends', friendStore); }
    return;
  }
  if (b.dataset.fcan !== undefined) { await emit('friend:cancel', { pid: b.dataset.fcan || undefined, email: b.dataset.fcanmail || undefined }); }
});
function renderInvite() {
  const el = $('#invite-list');
  const on = friends.list.filter(f => f.online && (!f.table || f.table.id !== currentTable));
  const here = friends.list.filter(f => f.online && f.table && f.table.id === currentTable);
  el.innerHTML = (on.length ? on.map(f => `<div class="fr-row on"><span class="fr-av">${avatarHTML(friendName(f), f.photo)}<i class="fr-dot"></i></span>
    <span class="fr-info"><b>${esc(friendName(f))}</b><small>${f.table ? `${GAME_ICO[f.table.game] || ''} ${esc(f.table.name)}` : 'No lobby'}</small></span>
    <button class="btn btn-primary btn-sm" data-finv="${f.pid}">Chamar</button></div>`).join('')
    : `<div class="empty-state small"><span class="big">🌙</span>${friends.list.length ? 'Nenhum amigo online fora desta mesa.' : 'Você ainda não tem amigos adicionados. Adicione pelo email na aba 👥 Amigos do lobby.'}</div>`)
    + (here.length ? `<p class="sheet-sub">Já estão aqui: ${here.map(f => esc(friendName(f))).join(', ')}</p>` : '');
}
$('#invite-list').addEventListener('click', async e => {
  const b = e.target.closest('[data-finv]');
  if (!b) return;
  const r = await emit('friend:invite', { pid: b.dataset.finv });
  if (r.error) return toast(r.error, true);
  b.textContent = 'Chamado ✓'; b.disabled = true; play('pop');
});

// ---------- ranking ----------
const RANK = {
  poker: { key: e => [e.poker.net, e.poker.won], main: e => fmt(e.poker.net), mainLabel: 'lucro', has: e => e.poker.hands > 0,
    cols: e => [[fmt(e.poker.won), 'mãos ganhas'], [fmt(e.poker.best), 'maior pote'], [fmt(e.poker.hands), 'mãos']] },
  sueca: { key: e => [e.sueca.matches, e.sueca.games], main: e => e.sueca.matches, mainLabel: 'partidas', has: e => e.sueca.hands > 0,
    cols: e => [[e.sueca.games, 'jogos'], [e.sueca.played ? Math.round(100 * e.sueca.matches / e.sueca.played) + '%' : '—', 'aproveit.'], [e.sueca.hands, 'mãos']] },
  uno: { key: e => [e.uno.wins, e.uno.points], main: e => e.uno.wins, mainLabel: 'vitórias', has: e => e.uno.rounds > 0,
    cols: e => [[fmt(e.uno.points), 'pontos'], [e.uno.titles, 'títulos'], [e.uno.rounds, 'rodadas']] },
  chess: { key: e => [e.chess.wins, e.chess.draws], main: e => e.chess.wins, mainLabel: 'vitórias', has: e => e.chess && e.chess.games > 0,
    cols: e => [[e.chess.draws, 'empates'], [e.chess.mates, 'mates'], [e.chess.games, 'partidas']] },
  war: { key: e => [e.war.wins, e.war.conquests], main: e => e.war.wins, mainLabel: 'vitórias', has: e => e.war && e.war.games > 0,
    cols: e => [[fmt(e.war.conquests), 'conquistas'], [e.war.kills, 'eliminações'], [e.war.games, 'partidas']] },
  mono: { key: e => [e.mono.wins, e.mono.best], main: e => e.mono.wins, mainLabel: 'vitórias', has: e => e.mono && e.mono.games > 0,
    cols: e => [['$' + fmt(e.mono.best), 'maior fortuna'], [e.mono.bought, 'imóveis'], [e.mono.games, 'partidas']] },
  sinuca: { key: e => [e.sinuca.wins, e.sinuca.balls], main: e => e.sinuca.wins, mainLabel: 'vitórias', has: e => e.sinuca && e.sinuca.games > 0,
    cols: e => [[e.sinuca.balls, 'bolas'], [e.sinuca.eights, 'na 8'], [e.sinuca.games, 'partidas']] },
  kart: { key: e => [e.kart.wins, e.kart.podiums], main: e => e.kart.wins, mainLabel: 'vitórias', has: e => e.kart && e.kart.races > 0,
    cols: e => [[e.kart.podiums, 'pódios'], [e.kart.best ? e.kart.best.toFixed(1) + 's' : '—', 'melhor tempo'], [e.kart.races, 'corridas']] },
  traira: { key: e => [e.traira.wins, e.traira.impWins], main: e => e.traira.wins, mainLabel: 'vitórias', has: e => e.traira && e.traira.games > 0,
    cols: e => [[e.traira.tasks, 'tarefas'], [e.traira.kills, 'eliminações'], [e.traira.games, 'partidas']] },
  vida: { key: e => [e.vida.wins, e.vida.best], main: e => e.vida.wins, mainLabel: 'vitórias', has: e => e.vida && e.vida.games > 0,
    cols: e => [['$' + fmt(e.vida.best), 'maior fortuna'], [e.vida.kids, 'crias'], [e.vida.games, 'partidas']] }
};
const GAME_NAMES = { poker: 'Poker', sueca: 'Sueca', uno: 'UNO', chess: 'Xadrez', war: 'Conquista', mono: 'Magnata', sinuca: 'Sinuca', kart: 'Kart', traira: 'Traíra', vida: 'Corre da Vida', fut: 'Modo Treinador' };
const totalXP = e => Object.keys(GAME_NAMES).reduce((a, g) => a + (e[g] ? levelOf(g, e[g]).xp : 0), 0);
const achCount = e => Object.keys(GAME_NAMES).reduce((a, g) => a + (ACHIEVEMENTS[g] || []).filter(x => x[3](e[g] || {})).length, 0);
const achTotal = Object.keys(GAME_NAMES).reduce((a, g) => a + (ACHIEVEMENTS[g] || []).length, 0);
const bestGame = e => { let b = null, bx = 0; for (const g of Object.keys(GAME_NAMES)) { const x = e[g] ? levelOf(g, e[g]).xp : 0; if (x > bx) { bx = x; b = g; } } return b; };
RANK.geral = { key: e => [totalXP(e), achCount(e)], main: e => fmt(totalXP(e)), mainLabel: 'XP total', has: e => totalXP(e) > 0,
  cols: e => [[`${achCount(e)}/${achTotal}`, 'conquistas'], [bestGame(e) ? GAME_ICO[bestGame(e)] + ' ' + levelOf(bestGame(e), e[bestGame(e)]).icon : '—', 'melhor jogo']] };
const lvlBadge = (g, e) => { if (g === 'geral') return bestGame(e) ? lvlBadge(bestGame(e), e) : ''; const L = levelOf(g, e[g]); return `<span class="lvl" style="--lc:${L.c}" title="${L.name} · ${L.xp} XP">${L.icon} ${L.name}</span>`; };
$('#rank-tabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  rankGame = b.dataset.g;
  $$('#rank-tabs button').forEach(x => x.classList.toggle('sel', x === b));
  play('click');
  renderBoard(true);
});
let boardSig = '';
// ---------- liga da semana ----------
let league = store.get('mdc_league', null);
socket.on('league', L => { league = L; store.set('mdc_league', L); renderLeagueBanner(); if (lobbyGame === 'rank' && rankGame === 'liga') renderBoard(true); });
function renderLeagueBanner() {
  const el = $('#league-banner');
  if (!el || !league) return;
  const champ = league.last && league.last.top && league.last.top[0], lead = league.top && league.top[0];
  const mc = season && season.hall && season.hall[0] && season.hall[0].top[0];
  if (!champ && !lead && !mc) { el.hidden = true; return; }
  el.innerHTML = `${mc ? `<div><small>👑 Campeão de ${esc(season.hall[0].label)}</small><b>${esc(mc.name)}</b><span>${mc.p} pts</span></div>` : ''}${champ ? `<div><small>🏆 Campeão da semana passada</small><b>${esc(champ.name)}</b><span>${champ.p} pts</span></div>` : ''}${lead ? `<div><small>🏅 Liderando esta semana</small><b>${esc(lead.name)}</b><span>${lead.p} pts</span></div>` : ''}`;
  el.hidden = false;
}
function leagueHTML() {
  if (!league || !league.top || !league.top.length) return '<p class="wc-empty">Ninguém pontuou ainda nesta semana. Vitória vale 3 pontos, partida jogada vale 1, em qualquer jogo.</p>';
  return `<p class="league-rule">Semana ${esc(league.week.split('-S')[1] || '')}: vitória vale 3, partida jogada vale 1 (todos os jogos somam). Fecha no domingo à noite.</p>`
    + league.top.map((x, k) => `<div class="lrow ${x.pid === myPid ? 'me' : ''}"><span class="lpos">${['🥇', '🥈', '🥉'][k] || k + 1}</span>${avatarHTML(x.name, x.photo)}<b>${esc(x.name)}</b><span class="lpts">${x.p} pts</span></div>`).join('')
    + (league.last ? `<h4 class="league-last">Semana passada</h4>` + league.last.top.map((x, k) => `<div class="lrow"><span class="lpos">${['🥇', '🥈', '🥉'][k] || k + 1}</span><b>${esc(x.name)}</b><span class="lpts">${x.p} pts</span></div>`).join('') : '');
}

// ---------- temporada do mês e Hall da Fama ----------
let season = store.get('mdc_season', null), rankScope = 'season';
socket.on('season', S => { season = S; store.set('mdc_season', S); renderLeagueBanner(); if (lobbyGame === 'rank') renderBoard(true); });
$('#rank-scope').addEventListener('click', e => {
  const b = e.target.closest('[data-scope]'); if (!b) return;
  rankScope = b.dataset.scope; $$('#rank-scope button').forEach(x => x.classList.toggle('sel', x === b)); play('click'); renderBoard(true);
});
const crownTag = n => n ? `<span class="crown" title="${n}× campeão do mês">👑${n > 1 ? n : ''}</span>` : '';
function seasonHead() {
  const el = $('#season-head'); if (!el) return;
  if (rankScope !== 'season' || !season) { el.innerHTML = ''; el.hidden = true; return; }
  const now = new Date(), end = new Date(now.getFullYear(), now.getMonth() + 1, 1), days = Math.max(1, Math.ceil((end - now) / 864e5));
  const lead = season.top && season.top[0];
  el.hidden = false;
  el.innerHTML = `<div><small>TEMPORADA</small><b>${esc(season.label)}</b><span>termina em ${days} dia${days > 1 ? 's' : ''} · o ranking zera todo mês</span></div>
    ${lead ? `<div class="sh-lead">${avatarHTML(lead.name, lead.photo)}<span><small>👑 Liderando</small><b>${esc(lead.name)}</b><em>${lead.p} pts</em></span></div>` : '<div class="sh-lead"><span><small>Ninguém pontuou ainda</small><b>Vale tudo!</b></span></div>'}`;
}
function hallHTML() {
  const H = (season && season.hall) || [];
  if (!H.length) return '<div class="empty-state"><span class="big">🏛️</span><b>O Hall da Fama está vazio</b>No fim de cada mês, o campeão da temporada ganha uma 👑 e fica aqui para sempre.</div>';
  return `<div class="hall">${H.map(h => `<div class="hall-m"><div class="hall-t">${esc(h.label)}</div><div class="hall-p">${h.top.map((x, k) => `<div class="hall-x p${k + 1}" data-person="${x.pid}">${k === 0 ? '<span class="hall-crown">👑</span>' : ''}${avatarHTML(x.name, x.photo)}<b>${esc(x.name)}</b><small>${['🥇 Campeão', '🥈 Vice', '🥉 3º lugar'][k]} · ${x.p} pts</small></div>`).join('')}</div></div>`).join('')}</div>`;
}
function seasonPtsHTML() {
  const T = (season && season.top) || [];
  if (!T.length) return '<p class="wc-empty">Ninguém pontuou ainda neste mês. Vitória vale 3 pontos, partida jogada vale 1, em qualquer jogo.</p>';
  return `<p class="league-rule">Pontos da temporada de ${esc(season.label)}: vitória vale 3, partida jogada vale 1 (todos os jogos somam). Quem terminar o mês em 1º ganha a 👑.</p>`
    + T.map((x, k) => `<div class="lrow ${x.pid === myPid ? 'me' : ''}" data-person="${x.pid}"><span class="lpos">${['🥇', '🥈', '🥉'][k] || k + 1}</span>${avatarHTML(x.name, x.photo)}<b>${esc(x.name)} ${crownTag(x.crowns)}</b><span class="lpts">${x.p} pts</span></div>`).join('');
}
function renderBoard(force) {
  seasonHead();
  $('#rank-tabs').hidden = rankScope === 'hall';
  if (rankScope === 'hall') { $('#leaderboard').innerHTML = hallHTML(); boardSig = ''; return; }
  if (rankGame === 'liga') { $('#leaderboard').innerHTML = rankScope === 'season' ? seasonPtsHTML() : leagueHTML(); boardSig = ''; return; }
  const src = rankScope === 'season' ? ((season && season.rows) || []) : board;
  const crowns = new Map(((season && season.top) || []).map(x => [x.pid, x.crowns]));
  ((season && season.hall) || []).forEach(h => { const c = h.top[0]; if (c) crowns.set(c.pid, (season.hall.filter(y => y.top[0] && y.top[0].pid === c.pid)).length); });
  const sig = rankScope + rankGame + JSON.stringify(src) + myPid;
  if (!force && sig === boardSig) return;
  boardSig = sig;
  $('#leaderboard').classList.toggle('anim', !!force);
  const R = RANK[rankGame];
  src.forEach(e => {
    e.chess = e.chess || { games: 0, wins: 0, draws: 0, mates: 0, quick: 0 };
    e.war = e.war || { games: 0, wins: 0, conquests: 0, kills: 0 };
    e.mono = e.mono || { games: 0, wins: 0, bought: 0, rent: 0, best: 0 };
    e.sinuca = e.sinuca || { games: 0, wins: 0, balls: 0, eights: 0 };
    e.kart = e.kart || { races: 0, wins: 0, podiums: 0, best: 0 };
    e.traira = e.traira || { games: 0, wins: 0, impWins: 0, kills: 0, tasks: 0, votes: 0 };
    e.vida = e.vida || { games: 0, wins: 0, best: 0, kids: 0, juizo: 0 };
  });
  const rows = src.filter(R.has).sort((a, b) => { const ka = R.key(a), kb = R.key(b); return kb[0] - ka[0] || kb[1] - ka[1]; });
  const el = $('#leaderboard');
  if (!rows.length) { el.innerHTML = `<div class="empty-state"><span class="big">🏆</span><b>${rankScope === 'season' ? 'Ninguém pontuou neste mês ainda' : 'Ninguém no ranking ainda'}</b>${rankScope === 'season' ? 'O ranking da temporada zerou: a primeira vitória do mês já te coloca no topo.' : 'Joguem umas partidas que o placar aparece aqui.'}</div>`; return; }
  const podium = rows.slice(0, 3);
  const order = [1, 0, 2].filter(k => podium[k]);
  el.innerHTML = `
    <div class="podium">${order.map(k => { const e = podium[k]; return `
      <div class="pod p${k + 1} ${e.pid === myPid ? 'me' : ''}" data-person="${e.pid}" style="animation-delay:${k * 120}ms">
        <div class="pod-av">${avatarHTML(e.name, e.photo)}<span class="medal">${['🥇', '🥈', '🥉'][k]}</span></div>
        <b>${esc(e.name)} ${crownTag(crowns.get(e.pid))}</b>${lvlBadge(rankGame, e)}<span class="pod-main">${R.main(e)}</span><small>${R.mainLabel}</small>
        <div class="pod-bar"><span>${k + 1}</span></div>
      </div>`; }).join('')}</div>
    <div class="lb-list">${rows.map((e, k) => `
      <div class="lb-row ${e.pid === myPid ? 'me' : ''}" data-person="${e.pid}" style="animation-delay:${Math.min(k, 12) * 35}ms">
        <span class="lb-pos">${k + 1}</span><span class="lb-av">${avatarHTML(e.name, e.photo)}</span>
        <span class="lb-name"><span>${esc(e.name)} ${crownTag(crowns.get(e.pid))}${e.pid === myPid ? ' <em>você</em>' : ''}</span>${lvlBadge(rankGame, e)}</span>
        <span class="lb-main"><b>${R.main(e)}</b><small>${R.mainLabel}</small></span>
        ${R.cols(e).map(([v, l]) => `<span class="lb-col"><b>${v}</b><small>${l}</small></span>`).join('')}
      </div>`).join('')}</div>
    <p class="lb-note">🏆 Só contam partidas com pelo menos 3 crias de verdade (no 1x1: os 2 são gente e tem 3 crias online). Contra bot é treino. Toque em alguém para ver o perfil.</p>`;
}

async function share(url, text) {
  try { if (navigator.share) { await navigator.share({ title: 'Mesa dos Crias', text, url }); return; } } catch { return; }
  try { await navigator.clipboard.writeText(url); toast('Link copiado! Manda no grupo 📲'); } catch { prompt('Copie o link:', url); }
}
$('#btn-invite').addEventListener('click', () => share(location.origin, 'Bora jogar na Mesa dos Crias! 🃏'));
$('#btn-puzzle').addEventListener('click', () => openPuzzle({ theme: CHESS_THEMES.find(t => t.id === settings.chess) || CHESS_THEMES[0], onSolved: () => { renderLobby(); } }).catch(() => toast('Não deu pra abrir o problema agora.', true)));

// ---------- criar mesa ----------
const createOpts = {
  blinds: { list: [[1, '1/2'], [5, '5/10'], [10, '10/20'], [25, '25/50'], [50, '50/100']], v: 10 },
  stack: { list: [[1000, '1.000'], [2000, '2.000'], [5000, '5.000'], [10000, '10.000']], v: 2000 },
  seats: { list: [[2, '2'], [4, '4'], [6, '6'], [8, '8']], v: 6 },
  time: { list: [[15, '15s'], [25, '25s'], [40, '40s'], [60, '60s']], v: 25 },
  level: { list: [[0, 'Não sobem'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min']], v: 10 },
  clock: { list: [['none', 'Sem relógio'], ['3+2', '⚡ Blitz 3+2'], ['5+0', '5 min'], ['10+0', '⏱ Rápido 10 min'], ['15+10', '15+10']], v: '10+0' },
  mode: { list: [['objetivos', '🎯 Objetivos secretos'], ['mundo', '🌍 Conquistar o mundo'], ['gloria', '⭐ Glória (Impérios)']], v: 'objetivos' },
  versao: { list: [['classico', '🌍 Clássico'], ['aviacao', '✈️ Aviação'], ['medieval', '🏰 Medieval'], ['mitologico', '⚡ Mitológico'], ['relampago', '⏱️ Relâmpago'], ['imperios', '🏛️ Impérios']], v: 'classico' },
  limit: { list: [[30, '30 min'], [45, '45 min'], [60, '60 min'], [90, '90 min'], [0, 'Até falirem']], v: 60 },
  mapa: { list: [['classico', 'Mundo'], ['mundao', 'Mundão']], v: 'classico' },
  board: { list: [['classico', 'Clássico']], v: 'classico' },
  speed: { list: [['normal', '🐢 Normal'], ['rapido', '⚡ Rápido · 30 min']], v: 'normal' },
  pmode: { list: [['cash', '💵 Mesa livre'], ['torneio', '🏆 Torneio (eliminação)']], v: 'cash' },
  bots: { list: [[0, 'Nenhum']], v: 0 },
  imps: { list: [[1, '1 Traíra'], [2, '2 Traíras']], v: 1 },
  vmode: { list: [['rico', '💰 Mais rico vence'], ['aposta', '🎲 Tudo ou nada'], ['juizo', '⚡ Juízo Final']], v: 'rico' },
  smode: { list: [['bola8', '🎱 Bola 8'], ['bola9', '9️⃣ Bola 9'], ['brasileira', '🇧🇷 Sinuca brasileira'], ['dupla', '👥 Duplas (2×2)'], ['mexicana', '🇲🇽 Mexicana'], ['mexicana2', '🇲🇽 Mexicana em duplas']], v: 'bola8' },
  botLevel: { list: [['facil', '😊 Fácil'], ['medio', '😐 Médio'], ['dificil', '😈 Difícil']], v: store.get('mdc_botlevel', 'medio') }
};
const VERSAO_HINT = {
  classico: 'As regras de sempre: objetivos, cartas e batalhas de dados.',
  aviacao: 'Centros estratégicos (⭐ no mapa) dão aviões a cada vez: bombardeie qualquer lugar e faça ponte aérea entre seus centros.',
  medieval: 'Castelos 🏰 defendem com +1 no maior dado, dão +1 exército por vez e quem toma um saqueia uma carta.',
  mitologico: 'Cada general ganha um poder de um deus (Zeus, Ares, Atena, Hermes, Hades ou Poseidon) para usar uma vez.',
  relampago: 'Reforços em dobro: partida rápida e cheia de batalhas.',
  imperios: '10 civilizações com baralho próprio (cartas recrutam, táticas mexem nos dados), escolha secreta de cartas em cada batalha, posturas de ataque ou defesa e objetivos mais difíceis, com exércitos em miniatura, flechas e catapultas, tropas marchando, dia e noite com chuva, neve e tempestade, câmera que acompanha a batalha.'
};
const VERSAO_NAME = { classico: 'Clássico', aviacao: '✈️ Aviação', medieval: '🏰 Medieval', mitologico: '⚡ Mitológico', relampago: '⏱️ Relâmpago', imperios: '🏛️ Impérios' };
const BOARD_GAMES = ['war', 'mono', 'chess', 'vida'];
const BOT_PRESET = { poker: 3, sueca: 3, uno: 3, chess: 1, war: 2, mono: 2, sinuca: 1, kart: 0, traira: 0, vida: 3 };
function botChoices(g) {
  if (g === 'kart') { createOpts.bots.list = [[0, 'Completam o grid sozinhos']]; }
  else if (g === 'traira') { createOpts.bots.list = [[0, 'Completam a tripulação sozinhos']]; impsChoices(); }
  else if (g === 'sinuca' && (createOpts.smode.v === 'dupla' || createOpts.smode.v === 'mexicana2')) { createOpts.bots.list = [[0, 'Nenhum'], [1, '1'], [2, '2'], [3, '3 (só eu)']]; }
  else if (g === 'chess' || g === 'sinuca') { createOpts.bots.list = [[0, 'Não'], [1, '🤖 Jogar contra o bot']]; }
  else {
    const seats = g === 'sueca' ? 4 : createOpts.seats.v;
    createOpts.bots.list = Array.from({ length: seats }, (_, k) => [k, k === 0 ? 'Nenhum' : g === 'sueca' && k === 3 ? '3 (só eu)' : String(k)]);
  }
  const max = createOpts.bots.list[createOpts.bots.list.length - 1][0];
  if (createOpts.bots.v > max) createOpts.bots.v = max;
  chipSelect($('#create-bots'), createOpts.bots, () => { $('#create-level-bots').hidden = !createOpts.bots.v; });
  $('#create-level-bots').hidden = !createOpts.bots.v;
}
// Traíra: 2 Traíras só com 7 lugares ou mais
function impsChoices() {
  createOpts.imps.list = createOpts.seats.v >= 7 ? [[1, '1 Traíra'], [2, '2 Traíras']] : [[1, '1 Traíra'], [2, '2 (só com 7+)']];
  if (createOpts.seats.v < 7) createOpts.imps.v = 1;
  chipSelect($('#create-imps'), createOpts.imps, v => { if (v === 2 && createOpts.seats.v < 7) { createOpts.imps.v = 1; impsChoices(); toast('2 Traíras só com 7 lugares ou mais.'); } });
}
const SEATS = { poker: [2, 3, 4, 5, 6, 7, 8, 9], uno: [2, 3, 4, 5, 6, 7, 8], war: [2, 3, 4, 5, 6], mono: [2, 3, 4, 5, 6], traira: [4, 5, 6, 7, 8, 9, 10], vida: [2, 3, 4, 5, 6, 7, 8] };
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
chipSelect($('#create-seats'), createOpts.seats, () => botChoices(lobbyGame));
chipSelect($('#create-time'), createOpts.time);
chipSelect($('#create-level'), createOpts.level);
chipSelect($('#create-clock'), createOpts.clock);
chipSelect($('#create-mode'), createOpts.mode);
chipSelect($('#create-botlevel'), createOpts.botLevel, v => store.set('mdc_botlevel', v));
chipSelect($('#create-versao'), createOpts.versao, v => { $('#create-versao-hint').textContent = VERSAO_HINT[v]; });
// seletor de mapa do Conquista: um cartão por mapa, com a miniatura desenhada do próprio mapa
let WAR_MAPS = null;
function renderMapPick() {
  const el = $('#create-mapa');
  if (!WAR_MAPS) { el.innerHTML = '<small class="muted">carregando mapas…</small>'; Promise.all([import('./war-map.js'), import('./war-map-mundao.js')]).then(([a, b]) => { WAR_MAPS = { classico: a.MAP, mundao: b.MAP }; renderMapPick(); }).catch(() => { el.innerHTML = ''; }); return; }
  const INFO = { classico: ['Mundo', 'melhor com 2 a 4'], mundao: ['Mundão 3D', 'ideal para 5'] };
  el.innerHTML = Object.entries(WAR_MAPS).map(([k, M]) => `<button class="bpick mpick ${createOpts.mapa.v === k ? 'sel' : ''}" data-map="${k}"><svg viewBox="0 0 ${M.W} ${M.H}" class="mp-mini">${Object.keys(M.cont).map(c => `<path fill="${M.cont[c].color}" d="${M.terr.filter(t => t.cont === c).map(t => t.d).join('')}"/>`).join('')}</svg><b>${INFO[k][0]}</b><small>${M.terr.length} territórios · ${Object.keys(M.cont).length} ${k === 'mundao' ? 'regiões' : 'continentes'}</small><small>👥 ${INFO[k][1]}</small></button>`).join('');
  el.querySelectorAll('[data-map]').forEach(b => { b.onclick = () => { createOpts.mapa.v = b.dataset.map; if (b.dataset.map === 'mundao' && createOpts.seats.v !== 5) { createOpts.seats.v = 5; chipSelect($('#create-seats'), createOpts.seats, () => botChoices(lobbyGame)); botChoices('war'); } play('click'); renderMapPick(); }; });
}
$('#create-versao-hint').textContent = VERSAO_HINT.classico;
chipSelect($('#create-limit'), createOpts.limit);
chipSelect($('#create-pmode'), createOpts.pmode, v => { if (v === 'torneio' && !createOpts.level.v) { createOpts.level.v = 10; chipSelect($('#create-level'), createOpts.level); } });
chipSelect($('#create-speed'), createOpts.speed, v => { if (v === 'rapido') { createOpts.limit.v = 30; chipSelect($('#create-limit'), createOpts.limit); } });
const VMODE_HINT = { rico: 'Todo mundo se aposenta; vence quem tiver mais (dinheiro + casa − dívidas).', aposta: 'No fim, cada um escolhe: aposentadoria tranquila ou apostar em 2 números da roleta (acertou dobra, errou perde metade).', juizo: 'Como no clássico: no fim, quem quiser escolhe 1 número; acertou, vence na hora; errou, falência.' };
chipSelect($('#create-vmode'), createOpts.vmode, v => { $('#create-vmode-hint').textContent = VMODE_HINT[v]; });
$('#create-vmode-hint').textContent = VMODE_HINT.rico;
const SMODE_HINT = {
  bola8: 'Lisas × listradas: mate as suas 7 e depois a 8.',
  mexicana: 'Sinuca Mexicana (Bolinha de 6): 4 bolas para cada um, encostadas no meio das tabelas menores (2 de cada cor em cada ponta). Quem matar as suas 4 primeiro vence; matou a branca, perdeu na hora.',
  mexicana2: 'Sinuca Mexicana em duplas: cada dupla tem 4 bolas e cada um joga uma vez. Mata as 4 da dupla primeiro e vence; matou a branca, a dupla perde.',
  bola9: 'Só as bolas de 1 a 9: bata sempre primeiro na menor da mesa. Quem encaçapar a 9 (mesmo de tabela ou combinação) vence.',
  brasileira: 'Vermelha (1) e as cores de 2 a 7. Mate a bola da vez (a menor) e ganhe a bola livre: qualquer cor vale os pontos dela e volta para a marca. Falta dá no mínimo 4 pontos ao adversário. Vence quem tiver mais pontos.',
  dupla: '4 jogadores, duplas frente a frente (lugares 1 e 3 contra 2 e 4). Cada dupla mata 6 bolas (lisas 1–6 ou listradas 9–14) e depois a 8. A vez alterna entre as duplas.'
};
chipSelect($('#create-smode'), createOpts.smode, v => { $('#create-smode-hint').textContent = SMODE_HINT[v]; botChoices('sinuca'); });
$('#create-smode-hint').textContent = SMODE_HINT.bola8;
// seletor de tabuleiro do Magnata: um cartão por modelo, com miniatura, nº de casas e duração
let MONO_BOARDS = null;
function boardThumb(B) {
  const n = B.side, E = n + 2, S = 100 / E;
  const pos = i => { const q = n + 1; if (i <= q) return [E - 1 - i, E - 1]; if (i <= 2 * q) return [0, E - 1 - (i - q)]; if (i <= 3 * q) return [i - 2 * q, 0]; return [E - 1, i - 3 * q]; };
  const col = c => c.k === 'prop' ? B.groups[c.g].color : c.k === 'rail' ? '#555' : c.k === 'util' ? '#9aa' : c.k === 'chance' || c.k === 'chest' ? '#f2d08a' : c.k === 'tax' ? '#c66' : c.k === 'wheel' ? '#ff5f7e' : c.k === 'coaster' ? '#3ec7f0' : '#fff';
  return `<svg viewBox="0 0 100 100" class="bt-mini bt-${B.theme.key}"><rect x="0" y="0" width="100" height="100" rx="4" class="bt-bg"/><rect x="${S}" y="${S}" width="${100 - 2 * S}" height="${100 - 2 * S}" class="bt-c"/>
    ${B.cells.map(c => { const [x, y] = pos(c.i); return `<rect x="${(x * S + .4).toFixed(2)}" y="${(y * S + .4).toFixed(2)}" width="${(S - .8).toFixed(2)}" height="${(S - .8).toFixed(2)}" rx=".6" fill="${col(c)}"/>`; }).join('')}
    <text x="50" y="56" text-anchor="middle" font-size="16">${B.emoji}</text></svg>`;
}
function renderBoardPick() {
  const el = $('#create-board');
  if (!MONO_BOARDS) { el.innerHTML = '<small class="muted">carregando tabuleiros…</small>'; import('./magnata-board.js').then(m => { MONO_BOARDS = m.BOARDS; renderBoardPick(); }); return; }
  el.innerHTML = Object.values(MONO_BOARDS).map(B => `<button class="bpick ${createOpts.board.v === B.id ? 'sel' : ''}" data-bid="${B.id}">${boardThumb(B)}<b>${B.name}</b><small>${B.size} casas · ${B.groups.length} grupos${B.theme.d3 ? ' · <b class="tag3d">3D</b>' : ''}</small><small>⏱ ~${B.minutes} min · 💵 ${B.startCash.toLocaleString('pt-BR')}</small></button>`).join('');
  el.querySelectorAll('[data-bid]').forEach(b => { b.onclick = () => { createOpts.board.v = b.dataset.bid; const m = MONO_BOARDS[b.dataset.bid].minutes; if (createOpts.limit.list.some(([v]) => v === m)) { createOpts.limit.v = m; chipSelect($('#create-limit'), createOpts.limit); } play('click'); renderBoardPick(); }; });
}
$('#btn-create').addEventListener('click', () => openCreate(false));
$('#btn-solo').addEventListener('click', () => openCreate(true));
// partidas salvas (Conquista e Magnata): aparecem no topo da janela de criar mesa
async function renderSaves(g) {
  const box = $('#create-saves');
  box.hidden = true; box.innerHTML = '';
  if (g !== 'war' && g !== 'mono') return;
  const r = await emit('saves:list');
  const list = (r.list || []).filter(x => x.game === g);
  if (!list.length) return;
  const when = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  box.innerHTML = `<label class="field-label">📂 Continuar partida salva</label>` + list.map(x => `<div class="save-row"><div><b>${esc(x.name)}</b><small>${when(x.at)}${x.round ? ' · rodada ' + x.round : ''} · ${x.players.map(esc).join(', ')}</small></div><button class="btn btn-primary btn-sm" data-resume="${x.id}">Continuar</button><button class="btn btn-ghost btn-sm" data-delsave="${x.id}" title="Apagar">🗑</button></div>`).join('')
    + (r.persist ? '' : '<small class="save-note">Sem o banco de dados ligado, as partidas salvas somem se o servidor reiniciar.</small>');
  box.hidden = false;
}
$('#create-saves').addEventListener('click', async e => {
  const rb = e.target.closest('[data-resume]'), db2 = e.target.closest('[data-delsave]');
  if (db2) { if (!confirm('Apagar esta partida salva?')) return; await emit('saves:delete', { id: db2.dataset.delsave }); renderSaves(lobbyGame); return; }
  if (!rb) return;
  const r = await emit('table:create', { resume: rb.dataset.resume });
  if (r.error) return toast(r.error, true);
  closeSheet();
  await joinTable(r.id);
  await sit(null);
  toast('Partida salva carregada: quando todos sentarem, aperte ▶ Iniciar para continuar.');
});

function openCreate(solo) {
  const g = lobbyGame;
  $('#create-title').textContent = { poker: 'Nova mesa de Poker', sueca: 'Nova mesa de Sueca', uno: 'Nova mesa de UNO', chess: 'Nova mesa de Xadrez', war: 'Nova mesa de Conquista', mono: 'Nova mesa de Magnata', sinuca: 'Nova mesa de Sinuca', kart: 'Nova sala de Kart', traira: 'Nova estação do Traíra', vida: 'Nova mesa do Corre da Vida', fut: '⚽ Modo Treinador' }[g];
  $('#create-imps-box').hidden = g !== 'traira';
  $('#create-fut-box').hidden = g !== 'fut';
  $('#create-bots-box').hidden = g === 'fut';
  $('#create-go').textContent = g === 'fut' ? '⚽ Nova carreira' : 'Abrir mesa';
  $('#create-name-lbl').textContent = g === 'fut' ? 'Nome da nova carreira' : 'Nome da mesa';
  if (g === 'fut') renderFutCareers();
  $('#create-vmode-box').hidden = g !== 'vida';
  $('#create-smode-box').hidden = g !== 'sinuca';
  $('#create-mode-box').hidden = g !== 'war';
  $('#create-limit-box').hidden = g !== 'mono';
  if (g === 'mono') renderBoardPick();
  if (g === 'war') renderMapPick();
  renderSaves(g);
  // no Magnata a vez dura 3× (mínimo 1 min): tem compra, construção e negociação
  createOpts.time.list = g === 'mono' ? [[15, '1 min'], [25, '1min15'], [40, '2 min'], [60, '3 min']] : [[15, '15s'], [25, '25s'], [40, '40s'], [60, '60s']];
  chipSelect($('#create-time'), createOpts.time);
  $('#create-poker').hidden = g !== 'poker';
  $('#create-level-box').hidden = g !== 'poker';
  $('#create-clock-box').hidden = g !== 'chess';
  $('#create-time-box').hidden = g === 'chess';
  $('#create-seats-box').hidden = !SEATS[g];
  if (SEATS[g]) {
    createOpts.seats.list = SEATS[g].map(v => [v, String(v)]);
    if (!SEATS[g].includes(createOpts.seats.v)) createOpts.seats.v = g === 'traira' ? 8 : 6;
    chipSelect($('#create-seats'), createOpts.seats, () => botChoices(lobbyGame));
  }
  createOpts.bots.v = solo ? BOT_PRESET[g] : 0;
  if (solo && SEATS[g] && createOpts.seats.v < BOT_PRESET[g] + 1) { createOpts.seats.v = Math.max(BOT_PRESET[g] + 1, 4); chipSelect($('#create-seats'), createOpts.seats, () => botChoices(lobbyGame)); }
  botChoices(g);
  $('#create-note').textContent = g === 'sueca' ? '4 lugares: quem senta frente a frente joga junto. Escolham os lugares para montar as equipas.'
    : g === 'chess' ? 'As cores trocam a cada partida. Quem não estiver jogando pode assistir.'
    : g === 'sinuca' ? 'Bola 8, Bola 9 ou sinuca brasileira 1 contra 1, ou Bola 8 em duplas. Quem abre a mesa troca a cada partida. Quem não estiver jogando pode assistir.'
    : g === 'vida' ? 'De 2 a 8 na estrada (pessoas ou bots). Você é o anfitrião: aperte ▶ Iniciar quando a galera sentar.'
    : g === 'traira' ? 'Lugares = tamanho da tripulação (4 a 10). Quem não for gente vira bot. Cada um escolhe cor e estilo dentro da estação; o anfitrião aperta Começar.'
    : g === 'kart' ? 'Até 8 pilotos; os bots completam o grid. Dentro da sala o anfitrião escolhe: corridas soltas, campeonato de 4 pistas ou batalha de balões. Dá pra jogar com controle de videogame.'
    : g === 'war' ? 'Cada lugar tem uma cor de exército. Você é o anfitrião: aperte "Iniciar partida" quando os generais chegarem.'
    : g === 'mono' ? 'No tempo limite, vence o maior patrimônio (dinheiro + imóveis). No ⚡ Rápido: 30 min, 50% a mais de dinheiro e parte dos imóveis já sorteada no começo.' : 'Você é o anfitrião: aperte "Iniciar partida" quando a galera chegar.';
  $('#create-name').value = '';
  $('#create-name').placeholder = `Mesa do ${profile?.name || 'Cria'}`;
  if (solo) $('#create-note').textContent = g === 'kart' ? 'Corrida contra 7 bots: escolha piloto, kart e modo dentro da sala e aperte Largar.' : g === 'traira' ? 'Você e os bots: escolha cor e estilo dentro da estação e aperte Começar.' : BOARD_GAMES.includes(g) ? 'Os bots já sentam. Aperte ▶ Iniciar (canto de baixo, à direita) quando estiver pronto; quem chegar antes ainda pode sentar.' : 'Os bots já sentam e a partida começa sozinha. Dá para tirar ou chamar mais bots na mesa.';
  $('#create-time-box').hidden = g === 'chess' || g === 'kart' || g === 'traira' || g === 'fut';
  if (g === 'fut') $('#create-name').placeholder = `Carreira do ${profile?.name || 'Cria'}`;
  if (g === 'fut') $('#create-note').textContent = 'Carreira contínua: fica salva sozinha depois de cada rodada e nunca acaba. Cada cria escolhe um clube dentro da sala.';
  if (g === 'kart') $('#create-level-bots').hidden = false;
  if (g === 'traira') $('#create-level-bots').hidden = true;
  openSheet('#sheet-create');
}
// Modo Treinador: carreiras salvas
createOpts.office = { list: [[0, 'Sem relógio (todos prontos)'], [3, '3 min'], [5, '5 min'], [8, '8 min'], [12, '12 min']], v: 0 };
createOpts.fspeed = { list: [['lento', '🐢 Lento'], ['normal', '⚽ Normal'], ['rapido', '⚡ Rápido']], v: 'normal' };
chipSelect($('#create-office'), createOpts.office);
chipSelect($('#create-fspeed'), createOpts.fspeed);
async function renderFutCareers() {
  const box = $('#fut-careers'); box.innerHTML = '<small class="muted">carregando…</small>';
  const r = await emit('fut:list');
  const list = (r.list || []).filter(x => x.mine || x.inIt || futShowAll);
  const when = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  box.innerHTML = list.length ? list.map(x => `<div class="save-row"><div><b>${esc(x.name)}</b><small>Temporada ${x.season}/${String(x.season + 1).slice(2)} · rodada ${x.round + 1} · ${when(x.at)}</small><small>${(x.mgrs || []).map(m => `<i class="fcrest" style="--c1:${m.c1}">${esc(m.short)}</i> ${esc(m.name)}`).join(' · ') || 'ninguém escolheu clube ainda'}</small></div>
    <button class="btn btn-primary btn-sm" data-career="${x.id}">${x.table ? 'Entrar' : 'Continuar'}</button>${x.mine || !x.owner ? `<button class="btn btn-ghost btn-sm" data-delcareer="${x.id}" title="Excluir carreira">🗑</button>` : ''}</div>`).join('')
    : '<small class="muted">Nenhuma carreira ainda: crie a primeira aqui embaixo.</small>';
}
$('#fut-careers').addEventListener('click', async e => {
  const del = e.target.closest('[data-delcareer]'), go = e.target.closest('[data-career]');
  if (del) { if (!confirm('Excluir esta carreira para sempre? Se alguém estiver jogando nela, volta para o lobby. Não dá para desfazer.')) return; const r = await emit('fut:del', { id: del.dataset.delcareer }); if (r.error) toast(r.error, true); renderFutCareers(); return; }
  if (!go) return;
  const r = await emit('table:create', { game: 'fut', career: go.dataset.career, office: createOpts.office.v, speed: createOpts.fspeed.v });
  if (r.error) return toast(r.error, true);
  closeSheet();
  await joinTable(r.id);
  await sit(null);
});
$('#create-go').addEventListener('click', async () => {
  if (lobbyGame === 'fut') {
    const r = await emit('table:create', { game: 'fut', career: 'new', name: $('#create-name').value.trim(), office: createOpts.office.v, speed: createOpts.fspeed.v });
    if (r.error) return toast(r.error, true);
    closeSheet(); await joinTable(r.id); await sit(null); return;
  }
  const r = await emit('table:create', {
    game: lobbyGame, name: $('#create-name').value.trim(), sb: createOpts.blinds.v, startStack: createOpts.stack.v,
    maxSeats: createOpts.seats.v, turnTime: createOpts.time.v, levelMinutes: createOpts.level.v, clock: createOpts.clock.v,
    mode: createOpts.mode.v, versao: createOpts.versao.v, mapa: createOpts.mapa.v, limit: createOpts.limit.v, board: createOpts.board.v, speed: createOpts.speed.v, pmode: createOpts.pmode.v, imps: createOpts.imps.v, vmode: createOpts.vmode.v, smode: createOpts.smode.v, botLevel: createOpts.botLevel.v
  });
  if (r.error) return toast(r.error, true);
  closeSheet();
  await joinTable(r.id);
  await sit(null);
  const nb = createOpts.bots.v;
  if (nb > 0) {
    for (let k = 0; k < nb; k++) { const b = await emit('table:bot', { action: 'add' }); if (b.error) { toast(b.error, true); break; } }
    // jogos de tabuleiro só começam quando o anfitrião aperta Iniciar (dá tempo da galera sentar)
    if (!BOARD_GAMES.includes(lobbyGame)) { const s2 = await emit('table:start'); if (!s2.error) play('win'); }
  }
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
    renderLobby();
    return false;
  }
  history.replaceState(null, '', '?mesa=' + id);
  show('screen-table');
  keepAwake(true);
  return true;
}

async function leaveTable() {
  keepBack(null);
  await emit('table:leave');
  currentTable = null;
  currentGame = null;
  st = null;
  Object.values(views).forEach(v => { v.st = null; });
  views.chess.deactivate(); views.war.deactivate(); views.mono.deactivate(); views.sinuca.deactivate(); views.kart.deactivate(); views.traira.deactivate(); views.vida.deactivate(); views.fut.deactivate();
  stage.cfg = null;
  stage.clearTimers();
  history.replaceState(null, '', location.pathname);
  keepAwake(false);
  show('screen-lobby');
  if (lobbyStale) { lobbyStale = false; renderLobby(); }
}
$('#btn-leave').addEventListener('click', () => {
  const me = st && st.you >= 0 ? st.seats[st.you] : null;
  const busy = st && me && st.game !== 'fut' && (st.game === 'poker' ? (me.inHand && !me.folded && ['preflop', 'flop', 'turn', 'river'].includes(st.phase)) : st.phase !== 'waiting' && st.phase !== 'ended');
  if (busy && !confirm(st.game === 'sueca' ? 'Sair agora interrompe a partida dos 4. Quer mesmo sair?' : st.game === 'chess' ? 'Sair agora conta como desistência. Quer mesmo sair?'
    : st.game === 'war' ? 'Sair agora te tira da partida (seus territórios ficam neutros). Quer mesmo sair?' : st.game === 'mono' ? 'Sair agora conta como falência. Quer mesmo sair?' : st.game === 'vida' ? 'Sair agora te aposenta com o que você tem. Quer mesmo sair?' : st.game === 'traira' ? 'Seu boneco fica parado e um bot assume em 45 s. Quer mesmo sair?' : 'Sair agora desiste da rodada atual. Quer mesmo sair?')) return;
  leaveTable();
});

// cor que cada um escolhe para jogar (mesma lista do servidor)
const PCOLORS = [['Azul', '#3b82f6'], ['Vermelho', '#ef4444'], ['Verde', '#22c55e'], ['Amarelo', '#eab308'], ['Roxo', '#a855f7'], ['Laranja', '#f97316'], ['Rosa', '#ec4899'], ['Ciano', '#06b6d4'], ['Branco', '#e5e7eb'], ['Marrom', '#92582a']];
const COLOR_GAMES = ['war', 'mono', 'vida', 'uno', 'sueca', 'sinuca'];
function colorPickHTML(s) {
  if (!COLOR_GAMES.includes(s.game) || s.you < 0 || !s.seats[s.you]) return '';
  const mine = s.seats[s.you].ci;
  const owner = c => s.seats.find((p, k) => p && k !== s.you && p.ci === c);
  return `<div class="sp-colors"><small>🎨 Sua cor${s.game === 'war' && s.versao === 'imperios' ? ' (exércitos no mapa)' : ''}</small><div class="sp-sw">${PCOLORS.map(([n, hex], c) => { const o = owner(c); return `<button class="pc-sw ${mine === c ? 'on' : ''} ${o ? 'taken' : ''}" data-pc="${c}" style="--pc:${hex}" title="${n}${o ? ' · ' + esc(o.name) : ''}" ${o ? 'disabled' : ''}>${o ? `<i>${esc(o.name.trim()[0] || '?').toUpperCase()}</i>` : ''}</button>`; }).join('')}</div></div>`;
}
let colorSentFor = null;
// quem já escolheu uma cor antes leva ela para toda mesa nova
function applySavedColor(s) {
  const c = store.get('mdc_color', null);
  if (c == null || !COLOR_GAMES.includes(s.game) || s.you < 0 || s.started || !s.seats[s.you]) return;
  const key = s.id + ':' + s.you;
  if (colorSentFor === key) return;
  colorSentFor = key;
  if (s.seats[s.you].ci !== c && !s.seats.some((p, k) => p && k !== s.you && p.ci === c)) emit('table:color', { color: c });
}

async function sit(seat) {
  const r = await emit('table:sit', { seat, color: store.get('mdc_color', undefined) ?? undefined });
  if (r.error) toast(r.error, true);
  else { play('pop'); if (settings.vibrate) vibrate(15); }
}

socket.on('table:aim', d => { if (currentGame === 'sinuca') views.sinuca.onAim(d); });
socket.on('kart:s', d => { if (currentGame === 'kart') views.kart.onMsg('s', d); });
socket.on('kart:e', d => { if (currentGame === 'kart') views.kart.onMsg('e', d); });
socket.on('traira:state', d => { if (currentGame === 'traira') views.traira.onMsg(d); });
// v135: no Treinador o servidor manda só o que mudou; junta com o último estado inteiro
socket.on('table:patch', p => {
  if (!p || p.id !== currentTable) return;
  if (!st || st.id !== p.id) { socket.emit('table:resync'); return; }
  const s = { ...st, ...(p.set || {}) };
  for (const k of p.del || []) delete s[k];
  onTableState(s);
});
socket.on('table:state', s => onTableState(s));
function onTableState(s) {
  if (s.id !== currentTable) return;
  if (currentGame && currentGame !== s.game) { Object.values(views).forEach(v => { v.st = null; }); stage.cfg = null; }
  currentGame = s.game; keepBack(s);
  if (s.game !== 'chess') views.chess.deactivate();
  if (s.game !== 'war') views.war.deactivate();
  if (s.game !== 'mono') views.mono.deactivate();
  if (s.game !== 'sinuca') views.sinuca.deactivate();
  if (s.game !== 'kart') views.kart.deactivate();
  if (s.game !== 'traira') views.traira.deactivate();
  if (s.game !== 'vida') views.vida.deactivate();
  if (s.game !== 'fut') views.fut.deactivate();
  if (s.you < 0 || s.game === 'chess') $('#emo-bar').classList.remove('show');
  pokerTournament(s);
  if (!st || st.game !== s.game) setTimeout(paintVoice, 0);
  { const mine = s.you >= 0 && (s.myTurn || (s.toAct != null && s.toAct === s.you)) && s.phase !== 'ended';
    if (mine && !(st && st.id === s.id && (st.myTurn || (st.toAct != null && st.toAct === st.you)))) notify('Sua vez! 🎲', `${s.name}: é a sua vez de jogar.`, 'turn'); }
  st = s;
  document.body.dataset.game = s.game;
  if (document.body.dataset.sceneFor !== s.game) { document.body.dataset.sceneFor = s.game; applyScene(s.game, settings.scene); }
  $('#tt-name').textContent = s.name;
  stateAt = performance.now();
  setSubtitle();
  views[s.game].update(s);
  updateControls(s);
}

let stateAt = 0;
function setSubtitle() {
  const s = st;
  if (!s) return;
  let t;
  if (s.game === 'poker') {
    t = `${s.mode === 'torneio' ? `🏆 Torneio${s.started ? ` · restam ${s.seats.filter(p => p && p.stack > 0).length}` : ''} · ` : ''}Blinds ${fmt(s.sb)}/${fmt(s.bb)}`;
    const L = s.levelInfo;
    if (L) {
      const left = Math.max(0, L.nextIn - (performance.now() - stateAt));
      const m = Math.floor(left / 60000), sec = Math.floor(left / 1000) % 60;
      t += ` · Nv ${L.level} ⏫ ${m}:${String(sec).padStart(2, '0')}`;
    }
  } else if (s.game === 'sueca') t = 'Sueca · partida a 4 jogos';
  else if (s.game === 'chess') t = `Xadrez · ${CLOCK_NAME[s.clock] || ''}`;
  else if (s.game === 'sinuca') t = `Sinuca · ${{ bola8: 'bola 8', bola9: 'bola 9', brasileira: 'brasileira', dupla: 'duplas', mexicana: 'mexicana', mexicana2: 'mexicana em duplas' }[s.smode] || 'bola 8'}`;
  else if (s.game === 'fut') t = `Modo Treinador · temporada ${s.season}/${String(s.season + 1).slice(2)} · rodada ${Math.min(s.round + 1, s.rounds)}`;
  else if (s.game === 'vida') t = `Corre da Vida · ${{ rico: 'mais rico vence', aposta: 'tudo ou nada', juizo: 'Juízo Final' }[s.mode] || ''}`;
  else if (s.game === 'traira') t = `Traíra · ${s.count} na estação · ${s.phase === 'playing' ? 'partida ' + s.round : s.round ? 'fim da partida ' + s.round : 'esperando o anfitrião'}`;
  else if (s.game === 'kart') t = `Kart · ${s.phase === 'racing' ? 'corrida ' + s.race : s.phase === 'results' ? 'resultado' : 'na garagem'}`;
  else if (s.game === 'war') t = `Conquista${s.versao && s.versao !== 'classico' ? ' ' + VERSAO_NAME[s.versao] : ''}${s.mapa === 'mundao' ? ' · Mundão' : ''} · ${s.mode === 'mundo' ? 'conquistar o mundo' : 'objetivos secretos'}${s.round ? ` · rodada ${s.round}` : ''}`;
  else if (s.game === 'mono') {
    t = 'Magnata' + (s.board && MONO_BOARDS && MONO_BOARDS[s.board] ? ' · ' + MONO_BOARDS[s.board].name : '');
    if (s.board && !MONO_BOARDS) import('./magnata-board.js').then(m => { MONO_BOARDS = m.BOARDS; });
    if (s.endsIn && s.phase === 'playing') { const left = Math.max(0, s.endsIn - (performance.now() - stateAt)); t += ` · ⏱ ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`; }
    else t += ` · ${LIMIT_NAME[s.limit] || ''}`;
  }
  else t = `UNO · até ${s.target} pontos`;
  if (s.viewers) t += ` · 👀 ${s.viewers} assistindo`;
  const el = $('#tt-blinds');
  if (el.textContent !== t) el.textContent = t;
}
setInterval(setSubtitle, 1000);

// "Iniciar partida", Levantar e Pausar
function updateControls(s) {
  const sp = $('#start-panel');
  const seated = s.seats.filter(Boolean).length;
  const need = s.minPlayers || 2;
  let html = '';
  document.body.classList.toggle('is-paused', !!s.paused);
  { const rk = $('#tt-rank'); const show = !!s.rank && !String(s.game).startsWith('solo');
    rk.hidden = !show; if (show) { const t = s.rank.ranked ? '🏆 Valendo ranking' : '🎯 Treino'; if (rk.textContent !== t) rk.textContent = t; rk.title = s.rank.why || ''; rk.classList.toggle('on', !!s.rank.ranked); } }
  if (s.paused) {
    html = `<div class="sp-box pause"><b>⏸️ Jogo pausado</b><small>por ${esc(s.paused.by)} · o relógio parou para todo mundo</small>${s.you >= 0 ? '<button class="btn btn-primary sp-go" id="resume-go">▶ Continuar</button>' : ''}</div>`;
  } else if (s.game === 'kart' || s.game === 'traira' || s.game === 'fut') { /* kart e Traíra têm o próprio painel dentro do jogo */ }
  else if (!s.started) {
    const iAmHost = s.host && s.you >= 0 && s.host.seat === s.you;
    if (s.you < 0) html = `<div class="sp-box"><b>Partida ainda não começou</b><small>${s.seats.some(p => !p) ? 'Toque em ＋ Sentar para jogar, ou fique assistindo.' : 'Mesa cheia — você está assistindo.'}</small></div>`;
    else if (iAmHost) html = `<div class="sp-box"><b>Você é o anfitrião</b><small>${seated}/${s.maxSeats} na mesa${seated < need ? ` · mínimo ${need}` : ''}</small>
      <div class="sp-bots"><button class="btn btn-ghost btn-sm" data-bot="add" ${seated >= s.maxSeats ? 'disabled' : ''}>＋ 🤖 Bot</button><button class="btn btn-ghost btn-sm" data-bot="remove" ${s.seats.some(p => p && p.bot) ? '' : 'disabled'}>－ 🤖 Bot</button></div>
      ${s.seats.some(p => p && p.bot) ? `<div class="sp-bots sp-lvl">${[['facil', '😊 Fácil'], ['medio', '😐 Médio'], ['dificil', '😈 Difícil']].map(([k, n]) => `<button class="btn btn-sm ${s.botLevel === k ? 'btn-primary' : 'btn-ghost'}" data-lvl="${k}">${n}</button>`).join('')}</div>` : ''}
      ${colorPickHTML(s)}<button class="btn btn-primary sp-go" id="start-go" ${seated < need ? 'disabled' : ''}>▶ Iniciar partida</button></div>`;
    else html = `<div class="sp-box"><b>Esperando ${esc(s.host ? s.host.name : 'o anfitrião')} iniciar</b><small>${seated}/${s.maxSeats} na mesa · chame a galera pelo menu ⋯</small>${colorPickHTML(s)}</div>`;
    applySavedColor(s);
  } else if (s.game === 'poker' && s.you < 0 && !s.paused) {
    const free = s.seats.some(p => !p), bot = s.seats.some(p => p && p.bot);
    if (free || bot) html = `<div class="sp-box"><b>Partida rolando — quer jogar?</b><small>${free ? 'Tem lugar livre: você entra na próxima mão.' : 'Mesa cheia de bots: você entra no lugar de um deles.'}</small><button class="btn btn-primary sp-go" id="late-sit">🪑 Entrar na partida</button></div>`;
  }
  if (sp.innerHTML !== html) sp.innerHTML = html;
  sp.classList.toggle('show', !!html);
  const me = s.you >= 0 ? s.seats[s.you] : null;
  $('#stand-btn').classList.toggle('show', !!me && s.game === 'poker');
  $('#pause-btn').classList.toggle('show', !!me && s.game === 'sueca' && s.started && s.phase !== 'waiting' && !s.paused);
}
$('#start-panel').addEventListener('click', async e => {
  const pc = e.target.closest('[data-pc]');
  if (pc) { const c = Number(pc.dataset.pc); store.set('mdc_color', c); const r = await emit('table:color', { color: c }); if (r.error) toast(r.error, true); else play('click'); return; }
  if (e.target.closest('#start-go')) { const r = await emit('table:start'); if (r.error) toast(r.error, true); else play('win'); }
  if (e.target.closest('#late-sit')) { sit(null); return; }
  if (e.target.closest('#resume-go')) { const r = await emit('table:pause', { value: false }); if (r.error) toast(r.error, true); }
  const lv = e.target.closest('[data-lvl]');
  if (lv) { const r = await emit('table:botlevel', { level: lv.dataset.lvl }); if (r.error) toast(r.error, true); else { play('click'); store.set('mdc_botlevel', lv.dataset.lvl); } return; }
  const bb = e.target.closest('[data-bot]');
  if (bb) { const r = await emit('table:bot', { action: bb.dataset.bot }); if (r.error) toast(r.error, true); else play(bb.dataset.bot === 'add' ? 'pop' : 'click'); }
});
$('#stand-btn').querySelector('span').textContent = 'Levantar';
$('#stand-btn').addEventListener('click', async () => {
  const me = st && st.you >= 0 ? st.seats[st.you] : null;
  if (me && me.inHand && !me.folded && ['preflop', 'flop', 'turn', 'river'].includes(st.phase) && !confirm('Levantar agora desiste da mão atual. Continuar?')) return;
  await emit('table:stand');
  toast('Você levantou e está assistindo 👀');
});
$('#pause-btn').addEventListener('click', async () => { const r = await emit('table:pause', { value: true }); if (r.error) toast(r.error, true); });

// ---------- menu ----------
$('#btn-menu').addEventListener('click', () => {
  const me = st && st.you >= 0 ? st.seats[st.you] : null;
  $$('.poker-only').forEach(b => { b.hidden = !st || st.game !== 'poker'; });
  $('#menu-sitout').textContent = st?.me?.sitOut ? '▶️ Voltar ao jogo' : '⏸️ Ficar ausente (pular mãos)';
  $('#menu-sitout').disabled = !me;
  $('#menu-stand').textContent = '🪑 Levantar e assistir';
  $('#menu-stand').disabled = !me;
  $('#menu-rebuy').disabled = !(st?.me?.canRebuy);
  { const live = st && st.you >= 0 && st.started && !['waiting', 'ended', 'results'].includes(st.phase) && (st.game !== 'kart' || st.phase === 'racing');
    $('#menu-pause').hidden = !st || st.you < 0;
    $('#menu-pause').disabled = !live && !(st && st.paused);
    $('#menu-pause').textContent = st && st.paused ? '▶️ Continuar a partida' : '⏸️ Pausar a partida'; }
  $('#menu-delete').hidden = !st || !st.hostPid || st.hostPid !== myPid;
  $('#menu-save').hidden = !st || !['war', 'mono'].includes(st.game);
  $('#menu-save').disabled = !st || st.phase !== 'playing';
  const LV = { facil: '😊 Fácil', medio: '😐 Médio', dificil: '😈 Difícil' };
  $('#menu-bot-level').textContent = `🎚️ Nível dos bots: ${LV[st?.botLevel] || LV.medio} (trocar)`;
  $('#menu-bot-level').hidden = !(st && st.seats.some(p => p && p.bot));
  openSheet('#sheet-menu');
});
$('#menu-bot-add').addEventListener('click', async () => { closeSheet(); const r = await emit('table:bot', { action: 'add' }); if (r.error) toast(r.error, true); else { play('pop'); toast('🤖 Bot sentou na mesa'); } });
$('#menu-bot-del').addEventListener('click', async () => {
  if (st && st.phase === 'playing' && !confirm('Tirar um bot no meio da partida pode encerrar a rodada. Continuar?')) return;
  closeSheet(); const r = await emit('table:bot', { action: 'remove' }); if (r.error) toast(r.error, true); else toast('Bot saiu da mesa');
});
$('#menu-bot-level').addEventListener('click', async () => {
  const order = ['facil', 'medio', 'dificil'], name = { facil: '😊 Fácil', medio: '😐 Médio', dificil: '😈 Difícil' };
  const next = order[(order.indexOf(st && st.botLevel) + 1) % 3];
  const r = await emit('table:botlevel', { level: next });
  if (r.error) toast(r.error, true); else { closeSheet(); store.set('mdc_botlevel', next); toast(`🤖 Bots agora no nível ${name[next]}`); }
});
$('#menu-friends').addEventListener('click', () => { renderInvite(); openSheet('#sheet-invite'); });
$('#menu-share').addEventListener('click', () => { closeSheet(); share(location.origin + '/?mesa=' + currentTable, `Senta aí na mesa "${st?.name}" 🃏`); });
$('#menu-sitout').addEventListener('click', async () => { closeSheet(); await emit('table:sitout', { value: !st?.me?.sitOut }); });
$('#menu-rebuy').addEventListener('click', async () => { closeSheet(); const r = await emit('table:rebuy'); if (r.error) toast(r.error, true); else { play('chips'); toast('Fichas recarregadas 💰'); } });
// ---------- pôquer: replay da última mão (janela própria; não mexe na mesa do pôquer) ----------
const SUITS = { s: '♠', h: '♥', d: '♦', c: '♣' };
const rpCard = c => (c ? `<span class="rp-c ${'hd'.includes(c[1]) ? 'red' : ''}">${c[0] === 'T' ? '10' : c[0]}${SUITS[c[1]]}</span>` : '<span class="rp-c back">🂠</span>');
const ACT_PT = { fold: 'desistiu', check: 'passou', call: 'pagou', bet: 'apostou', raise: 'aumentou para', allin: 'all-in' };
const STREET = { preflop: 'Pré-flop', flop: 'Flop', turn: 'Turn', river: 'River' };
let rp = null;
function openReplay() {
  const H = st && st.lastHand;
  if (!H) return toast('Ainda não tem mão para rever.', true);
  rp = { H, k: 0, timer: null };
  $('#rp-modal').hidden = false;
  drawReplay();
}
function drawReplay() {
  const { H, k } = rp, steps = H.steps.slice(0, k);
  const board = [...steps].reverse().find(x => x.board);
  const last = {}; steps.forEach(x => { if (x.seat != null) last[x.seat] = x; });
  const name = i => esc((H.seats.find(x => x.i === i) || {}).name || '');
  const done = k >= H.steps.length;
  $('#rp-box').innerHTML = `<div class="rp-h"><b>⏪ Mão #${H.handId}</b><small>Blinds ${fmt(H.sb)}/${fmt(H.bb)}</small><button class="rp-x" data-rp="x">✕</button></div>
    <div class="rp-board">${(board ? board.board : []).map(rpCard).join('') || '<small>sem cartas na mesa ainda</small>'}</div>
    <div class="rp-seats">${H.seats.map(x => { const a = last[x.i]; const w = done && H.winners.find(z => z.seat === x.i); return `<div class="rp-s ${a && a.t === 'fold' ? 'fold' : ''} ${w ? 'win' : ''}"><b>${esc(x.name)}${x.i === H.dealer ? ' Ⓓ' : ''}</b><span>${x.cards ? x.cards.map(rpCard).join('') : rpCard(null) + rpCard(null)}</span><small>${w ? `🏆 +${fmt(w.amount)}${w.handName ? ' · ' + esc(w.handName) : ''}` : a ? ACT_PT[a.t] + (a.amt && a.t !== 'check' && a.t !== 'fold' ? ' ' + fmt(a.amt) : '') : ''}</small></div>`; }).join('')}</div>
    <div class="rp-log">${steps.slice(-4).map(x => x.board ? `<div class="st">— ${STREET[x.st] || x.st} —</div>` : `<div>${name(x.seat)} ${ACT_PT[x.t]}${x.amt && x.t !== 'check' && x.t !== 'fold' ? ' ' + fmt(x.amt) : ''}</div>`).join('')}</div>
    <div class="rp-ctl"><button class="btn btn-ghost btn-sm" data-rp="0">⏮</button><button class="btn btn-ghost btn-sm" data-rp="-1">◀</button><button class="btn btn-primary btn-sm" data-rp="play">${rp.timer ? '⏸' : '▶'} ${k}/${H.steps.length}</button><button class="btn btn-ghost btn-sm" data-rp="1">▶</button><button class="btn btn-ghost btn-sm" data-rp="end">⏭</button></div>`;
}
$('#rp-modal').addEventListener('click', e => {
  if (e.target.id === 'rp-modal') { closeReplay(); return; }
  const b = e.target.closest('[data-rp]'); if (!b || !rp) return;
  const v = b.dataset.rp, n = rp.H.steps.length;
  if (v === 'x') return closeReplay();
  if (v === 'play') {
    if (rp.timer) { clearInterval(rp.timer); rp.timer = null; }
    else { if (rp.k >= n) rp.k = 0; rp.timer = setInterval(() => { rp.k = Math.min(n, rp.k + 1); play('click'); if (rp.k >= n) { clearInterval(rp.timer); rp.timer = null; } drawReplay(); }, 900); }
  } else rp.k = v === '0' ? 0 : v === 'end' ? n : Math.max(0, Math.min(n, rp.k + Number(v)));
  drawReplay();
});
function closeReplay() { if (rp && rp.timer) clearInterval(rp.timer); rp = null; $('#rp-modal').hidden = true; }
$('#menu-delete').addEventListener('click', () => { closeSheet(); if (st) deleteTable(st.id, st.name); });
$('#menu-pause').addEventListener('click', async () => { closeSheet(); const r = await emit('table:pause', { value: !(st && st.paused) }); if (r.error) toast(r.error, true); });
$('#menu-replay').addEventListener('click', () => { closeSheet(); openReplay(); });
let champSeen = null;
function pokerTournament(s) {
  if (s.game !== 'poker' || !s.champion || champSeen === s.champion.pid + ':' + s.handId) return;
  champSeen = s.champion.pid + ':' + s.handId;
  play('win');
  actionToast(`<div><b>🏆 ${esc(s.champion.name)} venceu o torneio!</b><br><small>${s.places.map((p, k) => `${k + 1}º ${esc(p.name)}`).join(' · ')}</small></div>`, [['Boa!', () => {}]], 12000);
}

$('#menu-save').addEventListener('click', async () => {
  closeSheet();
  const r = await emit('table:save');
  if (r.error) return toast(r.error, true);
  play('click');
  toast(r.persist ? '💾 Partida salva! Para continuar: criar mesa → Continuar partida salva.' : '💾 Partida salva! (sem o banco ligado, ela some se o servidor reiniciar)');
});
$('#menu-stand').addEventListener('click', async () => {
  if (st && ['sueca', 'chess', 'war', 'mono', 'sinuca'].includes(st.game) && st.phase === 'playing' && !confirm(st.game === 'chess' || st.game === 'sinuca' ? 'Levantar agora conta como desistência. Continuar?' : st.game === 'war' ? 'Levantar agora te tira da partida. Continuar?' : st.game === 'mono' ? 'Levantar agora conta como falência. Continuar?' : 'Levantar agora interrompe a partida. Continuar?')) return;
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
  } else if (g === 'chess') {
    $('#rules-title').textContent = 'Xadrez';
    body.innerHTML = `<div class="rules-text">
      <p><b>Objetivo:</b> dar xeque-mate no rei adversário (ele está atacado e não tem como escapar).</p>
      <p><b>Movimentos:</b> toque numa peça sua e as casas possíveis acendem. Toque no destino para jogar.</p>
      <p><b>Especiais:</b> roque (rei anda duas casas para o lado da torre), en passant e promoção do peão ao chegar no fim (você escolhe a peça).</p>
      <p><b>Empates:</b> afogamento, repetição tripla, 50 lances sem captura nem peão, falta de material ou acordo.</p>
      <p><b>Relógio:</b> se o seu tempo acabar, você perde (a menos que o adversário não tenha material para dar mate).</p></div>`;
  } else if (g === 'war') {
    $('#rules-title').textContent = 'Conquista';
    body.innerHTML = `<div class="rules-text">
      <p><b>Início:</b> os territórios (42 no Mundo, 60 no Mundão) são sorteados entre os jogadores, com 1 exército em cada. Na 1ª rodada ninguém ataca, só distribui.</p>
      <p><b>Reforços:</b> no começo da vez você recebe metade dos seus territórios (mínimo 3) + o bônus de cada continente inteiro que for seu (esses vão para o próprio continente).</p>
      <p><b>Ataque:</b> de um território com 2+ exércitos para um vizinho inimigo (linhas tracejadas ligam pelo mar). A batalha aparece no centro da tela: o atacante aperta para rolar até 3 dados (exércitos − 1) e o defensor aperta para rolar até 3 (bot, neutro ou quem saiu rola sozinho; se ninguém rolar em 15 s, rola automático). Compara-se o maior com o maior: empate é do defensor. ⚡ "Até o fim" resolve tudo de uma vez.</p>
      <p><b>Conquista:</b> zerou o defensor? O território é seu e você move pelo menos tantos exércitos quantos dados usou.</p>
      <p><b>Remanejar:</b> no fim da vez, mova exércitos entre vizinhos seus. Quem chegou não sai de novo na mesma vez.</p>
      <p><b>Cartas:</b> conquistou algo na vez, ganha uma carta. Troque 3 iguais ou 3 diferentes (★ vale qualquer): 4, 6, 8, 10, 12, 15 e depois +5 exércitos. Se tiver o território da carta, +2 nele. Com 5 cartas a troca é obrigatória.</p>
      <p><b>Vitória:</b> cumprir o objetivo secreto, ou conquistar o mundo, conforme a mesa.</p>
      <p><b>✈️ Aviação:</b> 2 centros estratégicos por continente (⭐). Cada centro seu dá 1 exército nele e 1 avião por vez (máx. 12). Bombardeio: escolha qualquer território inimigo com 2+ exércitos e mande até 3 aviões; a antiaérea rola um dado por avião (5–6 derruba), cada avião que passa solta uma bomba (4–5 mata 1, 6 mata 2). Bombardeio não conquista e cada avião voa uma vez por vez. Ponte aérea: remaneje entre dois centros seus, mesmo longe.</p>
      <p><b>🏰 Medieval:</b> castelos defendem com +1 no maior dado, dão +1 exército por vez a quem tiver e quem toma um castelo saqueia uma carta do dono.</p>
      <p><b>⚡ Mitológico:</b> cada general recebe um poder para usar uma vez: Raio de Zeus (−3 num inimigo), Fúria de Ares (+1 nos dados de ataque na vez), Escudo de Atena (+1 na defesa até a sua próxima vez), Asas de Hermes (remanejar para longe), Legião de Hades (+6 exércitos) e Maremoto de Poseidon (−1 em cada inimigo vizinho).</p>
      <p><b>⏱️ Relâmpago:</b> todos os reforços em dobro.</p>
      <p><b>🏛️ Impérios:</b> no Mundo ou no Mundão, com <b>10 civilizações e o baralho do cartas.json</b> (até 6 jogadores). Objetivos mais difíceis: 30 territórios, 24 territórios com 3 exércitos em cada, 3 continentes (ou 2 grandes + 1 à escolha) ou destruir uma cor e ainda ter 18 territórios. Escolha sua civilização antes da partida; cada uma tem um poder e 6 cartas próprias. Começa com 20 cartas, 5 na mão e 3🪙. <b>Sua vez:</b> 1) início: compra 2 cartas; 2) recursos: +1🪙 (+1 por Maravilha, máx. 2; teto 12) e cartas de recurso à vontade; 3) até <b>2 ações</b>: recrutar (carta de exército vira tropas), jogar tática, construir ou remanejar (mover custa 1🪙, grátis entre Estradas); os ataques do Conquista continuam livres. <b>Postura de guerra</b> (escolha antes de atacar, vale até a sua próxima vez): ⚔️ Ofensiva (+1 no maior dado atacando, −1 defendendo), ⚖️ Equilibrada ou 🛡️ Defensiva (não ataca, +1 no maior dado de defesa e cada recrutamento rende +1); 5) compra de 1 carta do mercado (paga o custo dela), descarte e mão de no máximo 7.</p>
      <p><b>⚔️ Batalha no Impérios:</b> até 3 dados de cada lado. 1) Escolha secreta: 1 a 3 cartas de exército (uma por dado); o atacante decide se, vencendo, saqueia 1🪙 (entregando as cartas dele). 2) Janela de reação: táticas antes da revelação (com Emboscada você vê as cartas do outro e pode trocar as suas). 3) Revelação: o poder soma no dado (a mais forte no maior), Muralha +2, Estrada +1. 4) Dados e resolução par a par (empate é da defesa): cada carta fica presa ao dado em que somou, e <b>só vai para o descarte a carta cujo dado perdeu</b>; as outras voltam para a mão. <b>🛡️ Carta de guarda:</b> uma carta "só na defesa" (Guarnição, Guarda Real) que sobreviver a uma defesa fica parada naquele território (escudo azul no mapa), entra sozinha em toda defesa dali ocupando um dado e não volta para a mão; sai quando o dado dela perde ou o território cai. Quem perdeu menos exércitos vence; o defensor que vence ganha 1🪙; o atacante que vence e escolheu saquear leva 1🪙 e entrega as cartas dele. <b>⭐ Glória</b> (opção do anfitrião): 1 ponto a cada 3 territórios e +1 por Maravilha no fim de cada rodada, +2 por território conquistado; vence quem chegar a 60 ou dominar 4 continentes. O 🎥 liga e desliga a câmera. Dá para salvar a partida pelo menu ⋯ e pausar a qualquer momento.</p></div>`;
    const bon = { 'América do Norte': 5, 'América do Sul': 2, 'Europa': 5, 'África': 3, 'Ásia': 7, 'Oceania': 2 };
    body.insertAdjacentHTML('afterbegin', `<div class="rules-text"><p><b>Bônus por continente:</b> ${Object.entries(bon).map(([k, v]) => `${k} +${v}`).join(' · ')}</p></div>`);
  } else if (g === 'kart') {
    $('#rules-title').textContent = 'Kart dos Crias';
    body.innerHTML = `<div class="rules-text">
      <p><b>Corrida:</b> 3 voltas. Até 8 pilotos de verdade; os lugares que sobram viram bots. A próxima corrida sai sozinha uns segundos depois do resultado. <b>Campeonato:</b> 4 pistas, pontos por posição e pódio no fim. <b>Batalha de balões:</b> cada um tem 3 balões; os itens estouram; vence quem sobrar. <b>Controle:</b> analógico/direcional vira, A ou RT acelera, B ou LT freia, RB/LB drift, X/Y item.</p>
      <p><b>Computador:</b> ← → curva, ↑ acelera, ↓ freia, Espaço ou Shift derrapa, E usa o item. Coco, banana e bomba têm mira: segure E para ver a seta, ↓ manda para trás, solte E para lançar.</p>
      <p><b>Celular:</b> arraste o círculo para virar; o kart acelera sozinho. Botões de DRIFT, FREIO e ITEM (nos ataques com mira, segure e arraste para baixo para mirar para trás).</p>
      <p><b>Drift:</b> segure na curva até as faíscas ficarem azuis, laranja e roxas e solte para ganhar turbo.</p>
      <p><b>Caixas:</b> passe por elas para ganhar um item. Quem está atrás ganha itens mais fortes.</p></div>`;
  } else if (g === 'vida') {
    $('#rules-title').textContent = 'Corre da Vida';
    body.innerHTML = `<div class="rules-text">
      <p><b>Objetivo:</b> chegar à aposentadoria com mais dinheiro (dinheiro + casa − dívidas). Cada empréstimo é de $20 e custa $25 no fim.</p>
      <p><b>Vez:</b> gire a roleta (1 a 10) e ande. Passou ou parou no Dia do pagamento, recebe o salário. As casas vermelhas são paradas: você para nelas mesmo sobrando casas.</p>
      <p><b>Começo:</b> faculdade (empréstimo de $40, escolhe 1 de 3 profissões com diploma no Primeiro emprego) ou trampo direto (escolhe 1 de 2 profissões e já começa a ganhar).</p>
      <p><b>Paradas:</b> Primeiro emprego, Juntar os trapos (a galera manda presente), Casa própria (escolha 1 de 2 ou siga no aluguel), Ficar no Brasil (curto) ou Morar fora (longo, ganha em euro e gasta mais) e a Aposentadoria.</p>
      <p><b>Como se vence</b> (o anfitrião escolhe): Mais rico vence · Tudo ou nada (no fim: tranquila +$20 ou aposta em 2 números, acertou dobra, errou perde metade) · Juízo Final (1 número: acertou vence na hora, errou falência).</p></div>`;
  } else if (g === 'traira') {
    $('#rules-title').textContent = 'Traíra';
    body.innerHTML = `<div class="rules-text">
      <p><b>Objetivo:</b> tem um (ou dois) Traíras na estação. A tripulação vence terminando as tarefas ou ejetando os Traíras na votação. O Traíra vence quando empata em número com a tripulação.</p>
      <p><b>Computador:</b> WASD ou setas andam, E usa (tarefa, duto, botão, câmeras, painel de luz), Q elimina, R reporta, F sabota, M abre o mapa.</p>
      <p><b>Celular:</b> arraste na metade esquerda da tela para andar; os botões grandes ficam à direita.</p>
      <p><b>Reunião:</b> achou um corpo? Reporte. Desconfiou? Aperte o botão de emergência. Conversem, mandem reações e votem (ou pulem).</p>
      <p><b>Mesa:</b> de 4 a 10 na estação; os lugares sem gente viram bots. Cada um escolhe cor, chapéu, rosto e pele dentro da sala. Quem cair fica parado e um bot assume em 45 s, até a pessoa voltar.</p></div>`;
  } else if (g === 'sinuca') {
    $('#rules-title').textContent = 'Sinuca (bola 8)';
    body.innerHTML = `<div class="rules-text">
      <p><b>Como jogar:</b> arraste o dedo na mesa para mirar (a linha mostra a bola fantasma e para onde cada bola vai). Use a régua <b>MIRA</b> para o ajuste fino, puxe a barra de <b>FORÇA</b> para baixo e solte para tacar. O botão de efeito faz a branca seguir ou voltar depois da batida.</p>
      <p><b>Saída:</b> quem abre coloca a branca atrás da linha. A mesa fica aberta até alguém encaçapar uma bola depois da saída: aí essa pessoa fica com as lisas (1–7) ou listradas (9–15).</p>
      <p><b>Vez:</b> encaçapou uma bola sua sem falta, joga de novo. Senão, passa a vez.</p>
      <p><b>Faltas</b> (o adversário fica com a bola na mão, em qualquer lugar): a branca cair, não acertar nenhuma bola, acertar primeiro uma bola do adversário (ou a 8 antes da hora), ou nenhuma bola tocar a tabela depois da batida.</p>
      <p><b>A bola 8:</b> depois de encaçapar todas as suas, encaçape a 8 e ganhe. Se a 8 cair antes da hora, ou junto com uma falta, você perde. Se cair na saída, ela volta para a mesa.</p>
      <p><b>Tempo:</b> se demorar demais na tacada, o adversário fica com a bola na mão.</p></div>`;
  } else if (g === 'mono') {
    $('#rules-title').textContent = 'Magnata';
    body.innerHTML = `<div class="rules-text">
      <p><b>Objetivo:</b> ser o mais rico. Quem não consegue pagar o que deve vai à falência. No tempo limite, vence o maior patrimônio (dinheiro + imóveis + casas).</p>
      <p><b>Vez:</b> role os dois dados e ande. Passou pelo Início, ganha $200. Tirou dupla, joga de novo (3 duplas seguidas = prisão).</p>
      <p><b>Imóveis:</b> caiu numa casa livre, pode comprar. Caiu na de alguém, paga aluguel. Ter o grupo inteiro dobra o aluguel do terreno e libera casas e hotel (construa por igual).</p>
      <p><b>Transportes:</b> aluguel de $25, 50, 100 ou 200 conforme quantos o dono tem. <b>Companhias:</b> 4× ou 10× os dados.</p>
      <p><b>Prisão:</b> saia tirando dupla, pagando $50 ou com o habeas corpus. Na 3ª tentativa paga e sai.</p>
      <p><b>Apertou?</b> Venda casas (metade do preço) ou hipoteque (recebe metade; para resgatar paga +10%).</p>
      <p><b>Negociar:</b> na sua vez, proponha trocas de imóveis e dinheiro com qualquer jogador.</p></div>`;
  } else {
    $('#rules-title').textContent = 'UNO';
    body.innerHTML = `<div class="rules-text">
      <p><b>Objetivo:</b> ficar sem cartas. Quem bate ganha os pontos das cartas que sobraram nas mãos dos outros (números = valor, ação = 20, curingas = 50). Primeiro a 500 é campeão.</p>
      <p><b>Jogar:</b> mesma cor, mesmo número/símbolo, ou um curinga.</p>
      <p><b>⊘ Bloqueio</b> pula o próximo · <b>⇄ Inverter</b> muda o sentido · <b>+2</b> e <b>+4</b> fazem o próximo comprar.</p>
      <p><b>Regra da casa — acumular:</b> recebeu +2? Pode jogar outro +2 ou um +4 e passar a conta somada. Recebeu +4? Só um +4 acumula.</p>
      <p><b>Regra da casa — comprar até poder jogar:</b> quem compra continua comprando até sair uma carta que sirva, e pode jogá-la ou passar.</p>
      <p><b>Regra da casa — várias iguais:</b> tem 2 ou mais cartas com o mesmo número? Jogue todas juntas. A primeira precisa servir na mesa; a cor que vale é a da última.</p></div>`;
    const row = document.createElement('div');
    row.className = 'rank-row uno-row';
    [{ id: 1, c: 'r', v: '7' }, { id: 2, c: 'b', v: 'S' }, { id: 3, c: 'g', v: 'R' }, { id: 4, c: 'y', v: 'D' }, { id: 5, c: 'w', v: 'W' }, { id: 6, c: 'w', v: 'F' }]
      .forEach(k => row.appendChild(createUnoCard(k)));
    body.prepend(row);
  }
}

// ---------- dicas ----------
let tipsGame = 'poker';
function openTips(game) {
  tipsGame = TIPS[game] ? game : 'app';
  renderTips();
  openSheet('#sheet-tips');
}
function renderTips() {
  $('#tips-tabs').innerHTML = Object.entries(TIPS).map(([k, v]) => `<button data-g="${k}" class="${k === tipsGame ? 'sel' : ''}">${v.name}</button>`).join('');
  $('#tips-title').textContent = '💡 Dicas · ' + TIPS[tipsGame].name;
  $('#tips-body').innerHTML = TIPS[tipsGame].items.map(([ic, t, d], k) => `<div class="tip" style="animation-delay:${k * 40}ms"><span class="tip-ico">${ic}</span><div><b>${t}</b><p>${d}</p></div></div>`).join('')
    + (tipsGame === 'war' ? `<div class="tip"><span class="tip-ico">💡</span><div><b>Dicas durante a partida (Impérios)</b><p>Balões com dicas aparecem na hora certa: recrutar, mercado, ataque com vantagem, batalha e remanejar.</p><button class="btn btn-ghost btn-sm" id="coach-toggle">${store.get('mdc_imp_dicas', 1) === 0 ? '🔔 Ligar as dicas' : '🔕 Desligar as dicas'}</button></div></div>` : '');
}
$('#tips-body').addEventListener('click', e => {
  if (!e.target.closest('#coach-toggle')) return;
  store.set('mdc_imp_dicas', store.get('mdc_imp_dicas', 1) === 0 ? 1 : 0); play('click'); renderTips();
});
$('#tips-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tipsGame = b.dataset.g; play('click'); renderTips(); });
$('#btn-tips').addEventListener('click', () => openTips(currentGame || 'app'));
$('#btn-lobby-tips').addEventListener('click', () => openTips(['rank', 'friends', 'dc'].includes(lobbyGame) ? 'app' : lobbyGame));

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
// frases rápidas por jogo
const PHRASES = {
  poker: ['Blefe!', 'Pago pra ver', 'All-in?', 'Mão de rico', 'Que bad beat', 'Chora não'],
  sueca: ['Trunfo!', 'Corta essa!', 'Joga o ás!', 'Parceiro, acorda!', 'Capote!', 'Boa jogada'],
  uno: ['UNO!', 'Toma +4!', 'Muda a cor!', 'Pula ele!', 'Bloqueado!', 'Nãooo'],
  war: ['Vai cair!', 'Toma!', 'Trégua?', 'Traidor!', 'Esse continente é meu', 'Dado viciado'],
  mono: ['Paga o aluguel!', 'Bora negociar?', 'Hotel nele!', 'Tá falido!', 'Cadeia!', 'Me vende?'],
  chess: ['Xeque!', 'Boa jogada', 'Erro grave', 'Empate?', 'Pensa rápido', 'GG'],
  sinuca: ['Caçapa!', 'Tacada de mestre', 'Sinucou!', 'Errou feio', 'Bola 8!', 'Boa'],
  vida: ['Ficou rico!', 'Que azar', 'Parabéns!', 'Bora!', 'Juízo final!', 'Toma!'],
  traira: ['Foi ele!', 'Suspeito!', 'Eu vi!', 'Não fui eu', 'Pula ele', 'GG'],
  kart: ['Bora!', 'Toma!', 'Sai da frente', 'GG', 'Revanche!', 'Que casca!']
};
$('#btn-react').addEventListener('click', () => {
  const list = PHRASES[st && st.game] || ['Toma!', 'GG', 'Bora!', 'Kkkk', 'Que sorte!', 'Revanche!'];
  $('#phrase-grid').innerHTML = list.map(t => `<button class="phrase-b">${esc(t)}</button>`).join('');
  openSheet('#sheet-react');
});
$('#phrase-grid').addEventListener('click', e => { const b = e.target.closest('.phrase-b'); if (!b) return; emit('react', { phrase: b.textContent }); closeSheet(); });
socket.on('phrase', ({ pid, name, text }) => {
  const el = document.createElement('div');
  el.className = 'phrase-pop';
  el.innerHTML = `<b>${esc(name)}</b> ${esc(text)}`;
  document.body.appendChild(el);
  play('pop');
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3100);
});
// barra rápida de reações colada na sua foto
const emoBar = $('#emo-bar');
let emoTimer = null;
const emoClose = () => { emoBar.classList.remove('open'); emoBar.style.marginLeft = '0px'; };
{ const t = document.createElement('button'); t.className = 'toggle'; t.textContent = '😀';
  t.onclick = () => {
    emoBar.classList.toggle('open'); play('click');
    emoBar.style.marginLeft = '0px';
    if (emoBar.classList.contains('open')) requestAnimationFrame(() => {
      // mede sem transformações (a animação de entrada encolhe a barra) e mantém tudo dentro da tela
      const w = emoBar.offsetWidth, x = parseFloat(emoBar.style.left) || 0, W = $('#stage').clientWidth;
      const left = emoBar.classList.contains('rev') ? x - w + 17 : x - 17;
      const shift = left < 6 ? 6 - left : left + w > W - 6 ? W - 6 - (left + w) : 0;
      emoBar.style.marginLeft = shift + 'px';
    });
    clearTimeout(emoTimer); emoTimer = setTimeout(emoClose, 5000);
  };
  emoBar.appendChild(t); }
['😂', '🔥', '😱', '👏', '😎', '🤡'].forEach(r => {
  const b = document.createElement('button');
  b.textContent = r;
  b.onclick = () => { emit('react', { emoji: r }); b.classList.remove('sent'); void b.offsetWidth; b.classList.add('sent'); clearTimeout(emoTimer); emoTimer = setTimeout(emoClose, 2500); };
  emoBar.appendChild(b);
});
{ const m = document.createElement('button'); m.className = 'more'; m.textContent = '＋'; m.onclick = () => { emoClose(); openSheet('#sheet-react'); }; emoBar.appendChild(m); }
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
  if (settings.scene == null) settings.scene = '';
  group('Fundo com paisagem (Poker, Sueca e Xadrez)', SCENES, 'scene', sc => `<div class="sw-box" style="background:${sc.id ? `url(${sceneURL(sc.id)}) center/cover` : `radial-gradient(ellipse at 50% 30%, #3a0d14, #000 120%)`}"></div>`);
  group('Tema do xadrez', CHESS_THEMES, 'chess', t => `<div class="sw-box chess-sw" style="background:repeating-conic-gradient(${t.light} 0 25%, ${t.dark} 0 50%) 0 0 / 50% 50%; box-shadow: inset 0 0 0 4px ${t.frame}"><span style="color:${t.pw}">♚</span><span style="color:${t.pb}">♚</span></div>`);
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
    <div class="toggle-row">📳 Vibrar na minha vez <button class="switch ${settings.vibrate ? 'on' : ''}" data-k="vibrate" aria-label="Vibração"></button></div>
    <div class="toggle-row">🔔 Avisos quando o app está fechado/em outra aba (convites e sua vez) <button class="switch ${settings.notify ? 'on' : ''}" data-k="notify" aria-label="Avisos"></button></div>
    <div class="toggle-row">🔋 Economia de bateria (menos animação) <button class="switch ${settings.eco ? 'on' : ''}" data-k="eco" aria-label="Economia de bateria"></button></div>
    <div class="toggle-row">🪫 Ligar a economia sozinho com bateria baixa <button class="switch ${settings.ecoAuto !== false ? 'on' : ''}" data-k="ecoAuto" aria-label="Economia automática"></button></div>
    <div class="toggle-row">📲 Instalar como app no celular <button class="btn btn-ghost btn-sm" id="install-app">Instalar</button></div>
    <div class="vol-row">🔊 Efeitos <input type="range" min="0" max="100" value="${settings.volFx ?? 80}" data-v="volFx" aria-label="Volume dos efeitos"><b>${settings.volFx ?? 80}</b></div>
    <div class="vol-row">🎵 Música <input type="range" min="0" max="100" value="${settings.volMus ?? 60}" data-v="volMus" aria-label="Volume da música"><b>${settings.volMus ?? 60}</b></div>`;
  tg.querySelectorAll('input[data-v]').forEach(r => {
    r.addEventListener('input', () => { settings[r.dataset.v] = +r.value; r.nextElementSibling.textContent = r.value; setVolume(settings.volFx); const f = document.getElementById('kart-frame'); if (f) f.contentWindow.postMessage({ kdcVol: 1 }, '*'); });
    r.addEventListener('change', () => { commitSettings(); if (r.dataset.v === 'volFx') play('click'); });
  });
  tg.querySelectorAll('.switch').forEach(s => s.addEventListener('click', async () => {
    settings[s.dataset.k] = s.dataset.k === 'ecoAuto' ? settings.ecoAuto === false : !settings[s.dataset.k];
    s.classList.toggle('on', s.dataset.k === 'ecoAuto' ? settings.ecoAuto !== false : !!settings[s.dataset.k]);
    if (s.dataset.k === 'notify' && settings.notify && 'Notification' in window && Notification.permission !== 'granted') {
      const p = await Notification.requestPermission();
      if (p !== 'granted') { settings.notify = false; s.classList.remove('on'); toast('O navegador bloqueou os avisos. Libere nas configurações do site.', true); }
    }
    commitSettings();
    if (s.dataset.k === 'eco' || s.dataset.k === 'ecoAuto') checkEco();
    play('click');
  }));
  const ib = tg.querySelector('#install-app'); if (ib) ib.onclick = installApp;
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
  setSound(settings.sound); setVolume(settings.volFx ?? 80);
  updatePreview();
  views.chess.setTheme(settings.chess);
  applyScene(st ? st.game : null, settings.scene);
}
$('#btn-theme').addEventListener('click', () => { buildThemeSheet(); openSheet('#sheet-theme'); });
$('#btn-lobby-theme').addEventListener('click', () => { buildThemeSheet(); openSheet('#sheet-theme'); });

// a mesa nunca rola (uma carta voando para fora da tela não pode empurrar tudo para o lado)
{ const sg = document.getElementById('stage'); if (sg) sg.addEventListener('scroll', () => { if (sg.scrollLeft || sg.scrollTop) { sg.scrollLeft = 0; sg.scrollTop = 0; } }); }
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
