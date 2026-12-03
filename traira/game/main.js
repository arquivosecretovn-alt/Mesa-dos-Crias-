// ============================================================================
// MAIN — a "TrairaView": liga o estado (view) à tela. Na Mesa dos Crias isto
// vira traira-view.js: update(st) recebe table:state e send() faz
// app.emit('table:action', ...). Aqui, uma LocalTable faz o papel do servidor.
// ============================================================================
import { createGame, tick, applyAction, viewFor, REACTIONS } from './engine.js';
import { Renderer } from './render.js';
import { MAP, USE_RANGE, VENT_RANGE, REPORT_RANGE, BUTTON_RANGE, DEVICE_RANGE } from './map.js';
import { visibility, canSee, placeName, dist } from './geo.js';
import { THEME } from './theme.js';
import { avatarCanvas, drawCrew, drawGhost, HATS, FACES } from './sprites.js';
import { TASKS } from './tasks.js';
import { Sound, Music } from './sound.js';
import { NetTable, loopback } from './net.js';
import { TrairaRoom } from '../server/room.js';

const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BOT_NAMES = ['Jotinha', 'Babi', 'Dudu', 'Kaká', 'Tchelo', 'Mari', 'Biel', 'Lari', 'Guga', 'Nanda', 'Pedrinho', 'Juju'];
// Mesa dos Crias: dentro do iframe da Mesa a ponte vem da página pai (traira-view.js); fora dela, null = protótipo de sempre
const MESA = (() => { try { return new URLSearchParams(location.search).has('mesa') && window.parent !== window ? window.parent.__trairaNet || null : null; } catch { return null; } })();

// ---------------------------------------------------------------- servidor local
class LocalTable {
  constructor(players, settings, meId) { this.s = createGame(players, settings); this.me = meId; }
  send(action) { return applyAction(this.s, this.me, action); }        // = table:action
  advance(dt) { const n = Math.ceil(dt / (1 / 60)); for (let i = 0; i < n; i++) tick(this.s, dt / n); }
  state() { return viewFor(this.s, this.me); }                         // = table:state
}

const store = {
  get(k, d) { try { const v = localStorage.getItem('traira:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('traira:' + k, JSON.stringify(v)); } catch { /* sem storage */ } },
};

// bots: parte usa o padrão, o resto sorteia
function botLook(list, keepDefault, def) { return Math.random() < keepDefault ? def : list[1 + Math.floor(Math.random() * (list.length - 1))].id; }

// ---------------------------------------------------------------- view
const s_now = view => view.view?.time ?? 0;

class TrairaView {
  constructor() {
    this.canvas = $('#game');
    this.r = new Renderer(this.canvas);
    this.sfx = new Sound();
    this.music = new Music(this.sfx);
    this.music.on = store.get('music', true);
    this.hintsSeen = new Set(store.get('hints', []));
    this.stepAcc = 0;
    this.alarmT = 0;
    this.keys = new Set();
    this.joy = { x: 0, y: 0, id: null };
    this.lastMove = { mx: 0, my: 0 };
    this.lastEv = 0;
    this.t = 0;
    this.table = null;
    this.view = null;
    this.task = null;
    this.meetingKey = null;
    this.chatCount = 0;
    this.lastRoom = null;
    this.selVote = null;
    this.prefs = { name: store.get('name', ''), color: store.get('color', Math.floor(Math.random() * 12)), count: store.get('count', 8), imps: store.get('imps', 1), role: 'random',
      hat: store.get('hat', 'cap'), face: store.get('face', 'none'), skin: store.get('skin', null),
      joy: store.get('joy', 'mid'), bigBtns: store.get('bigBtns', false) };
    if (this.prefs.skin == null) this.prefs.skin = this.prefs.color % THEME.skins.length;
    document.body.classList.toggle('big-btns', !!this.prefs.bigBtns);
    window.__traira = this; // gancho para testes
    if (window.innerWidth < 640) $('#tasks').classList.add('collapsed');
    this.bindInput();
    this.buildLobby();
    if (MESA) this.mesaInit();
    window.addEventListener('resize', () => this.r.resize());
    requestAnimationFrame(ts => this.frame(ts));
  }

  // ------------------------------------------------------------ lobby
  buildLobby() {
    const sw = $('#swatches');
    sw.innerHTML = '';
    THEME.players.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.type = 'button';
      b.title = c.name;
      b.setAttribute('aria-label', c.name);
      b.appendChild(avatarCanvas(i, i % THEME.skins.length, 44, { hat: 'hair' }));
      b.addEventListener('click', () => { this.prefs.color = i; this.refreshLobby(); this.sfx.unlock(); this.sfx.play('click'); });
      sw.appendChild(b);
    });
    const name = $('#nameInput');
    name.value = this.prefs.name;
    name.addEventListener('input', () => { this.prefs.name = name.value; });
    const count = $('#countInput');
    count.value = this.prefs.count;
    count.addEventListener('input', () => { this.prefs.count = +count.value; this.refreshLobby(); });
    document.querySelectorAll('[data-imps]').forEach(b => b.addEventListener('click', () => { this.prefs.imps = +b.dataset.imps; this.refreshLobby(); }));
    document.querySelectorAll('[data-role]').forEach(b => b.addEventListener('click', () => { this.prefs.role = b.dataset.role; this.refreshLobby(); }));
    $('#playBtn').addEventListener('click', () => this.start());
    // estilo: chapéu, rosto, pele
    const lists = { hat: HATS.map(h => h.id), face: FACES.map(f => f.id), skin: THEME.skins.map((_, i) => i) };
    document.querySelectorAll('.stepper').forEach(st => st.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const k = st.dataset.look, l = lists[k];
      const i = (l.indexOf(this.prefs[k]) + (+b.dataset.d) + l.length) % l.length;
      this.prefs[k] = l[i]; store.set(k, l[i]);
      this.sfx.unlock(); this.sfx.play('click'); this.refreshLobby();
    }));
    $('#lookDice').addEventListener('click', () => {
      const r = a => a[Math.floor(Math.random() * a.length)];
      for (const k of ['hat', 'face', 'skin']) { this.prefs[k] = r(lists[k]); store.set(k, this.prefs[k]); }
      this.sfx.unlock(); this.sfx.play('bubble'); this.refreshLobby();
    });
    for (const id of ['#btnMusic', '#lobbyMusic']) $(id).classList.toggle('off', !this.music.on);
    this.refreshLobby();
  }

  refreshLobby() {
    const p = this.prefs;
    document.querySelectorAll('.swatch').forEach((b, i) => b.classList.toggle('on', i === p.color));
    $('#countLabel').textContent = `${p.count} jogadores`;
    const maxImp = p.count >= 7 ? 2 : 1;
    if (p.imps > maxImp) p.imps = maxImp;
    document.querySelectorAll('[data-imps]').forEach(b => { b.classList.toggle('on', +b.dataset.imps === p.imps); b.disabled = +b.dataset.imps > maxImp; });
    document.querySelectorAll('[data-role]').forEach(b => b.classList.toggle('on', b.dataset.role === p.role));
    const prev = $('#lobbyPreview');
    prev.innerHTML = '';
    prev.appendChild(avatarCanvas(p.color, p.skin, 120, { hat: p.hat, face: p.face }));
    const names = { hat: HATS.find(h => h.id === p.hat)?.name, face: FACES.find(f => f.id === p.face)?.name, skin: `Pele ${p.skin + 1}` };
    document.querySelectorAll('.stepper').forEach(st => { st.querySelector('span').textContent = names[st.dataset.look]; });
    if (MESA) this.mesaLobby();
  }

  start() {
    if (MESA) return this.mesaPlay();
    this.sfx.unlock();
    const p = this.prefs;
    const myName = (p.name || '').trim().slice(0, 12) || THEME.players[p.color].name;
    store.set('name', p.name); store.set('color', p.color); store.set('count', p.count); store.set('imps', p.imps);
    const colors = [p.color, ...[...Array(12).keys()].filter(i => i !== p.color).sort(() => Math.random() - 0.5)];
    const names = BOT_NAMES.filter(n => n.toLowerCase() !== myName.toLowerCase()).sort(() => Math.random() - 0.5);
    const players = Array.from({ length: p.count }, (_, i) => ({
      id: i === 0 ? 'me' : 'bot' + i,
      name: i === 0 ? myName : names[i - 1],
      color: colors[i],
      colorName: THEME.players[colors[i]].name,
      skin: i === 0 ? p.skin : Math.floor(Math.random() * THEME.skins.length),
      hat: i === 0 ? p.hat : botLook(HATS, 0.35, 'cap'),
      face: i === 0 ? p.face : botLook(FACES, 0.55, 'none'),
      bot: i !== 0,
    }));
    const settings = { impostors: p.imps };
    if (p.role !== 'random') settings.forceRole = { me: p.role };
    this.stopTable();
    if (location.hash === '#rede') {
      // teste do modo online: servidor dentro da página, com atraso de rede
      const links = {};
      const room = new TrairaRoom({ players, settings, send: (id, st) => links[id]?.deliver(st) });
      links.me = loopback(room, 'me', 90);
      this.table = new NetTable(links.me, 'me');
      this.table.room = room;
      room.start();
    } else {
      this.table = new LocalTable(players, settings, 'me');
    }
    this.startedAt = this.t;
    this.lastEv = 0;
    this.meetingKey = null;
    this.lastRoom = null;
    this.closeTask();
    this.hideAll();
    $('#hud').hidden = false;
    this.snap = true;
    this.view = null;
    this.pendingReveal = true;
    this.sfx.play('reveal');
  }

  hideAll() {
    for (const id of ['#lobby', '#reveal', '#meeting', '#eject', '#over', '#death', '#mapModal', '#cams', '#help', '#alarm']) $(id).hidden = true;
  }

  // ------------------------------------------------------------ entrada
  bindInput() {
    const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
    this.MOVE = MOVE;
    window.addEventListener('keydown', e => {
      if (e.target.matches('input, textarea')) return;
      this.sfx.unlock();
      if (MOVE[e.code]) { this.keys.add(e.code); e.preventDefault(); return; }
      if (e.repeat) return;
      if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); this.doUse(); }
      else if (e.code === 'KeyQ') this.doKill();
      else if (e.code === 'KeyR') this.doReport();
      else if (e.code === 'KeyF') this.doSabotage();
      else if (e.code === 'KeyM' || e.code === 'Tab') { e.preventDefault(); this.toggleMap(); }
      else if (e.code === 'Escape') { if (this.task) this.closeTask(); else if (!$('#mapModal').hidden) this.toggleMap(false); }
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    // joystick: toque na metade esquerda da tela
    const zone = $('#joyZone'), base = $('#joy'), knob = $('#joyKnob');
    zone.addEventListener('pointerdown', e => {
      if (this.joy.id !== null) return;
      this.sfx.unlock();
      this.joy.id = e.pointerId; this.joy.ox = e.clientX; this.joy.oy = e.clientY;
      zone.setPointerCapture(e.pointerId);
      base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px';
      base.classList.add('on');
      knob.style.transform = 'translate(-50%, -50%)';
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== this.joy.id) return;
      const R = { low: 70, mid: 52, high: 34 }[this.prefs.joy] || 52;
      let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const m = Math.min(1, d / R);
      this.joy.x = d > 6 ? (dx / (Math.hypot(dx, dy) || 1)) * m : 0;
      this.joy.y = d > 6 ? (dy / (Math.hypot(dx, dy) || 1)) * m : 0;
    });
    const end = e => {
      if (e.pointerId !== this.joy.id) return;
      this.joy = { x: 0, y: 0, id: null };
      base.classList.remove('on');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    $('#btnUse').addEventListener('click', () => this.doUse());
    $('#btnKill').addEventListener('click', () => this.doKill());
    $('#btnReport').addEventListener('click', () => this.doReport());
    $('#btnMap').addEventListener('click', () => this.toggleMap());
    $('#mapModal').addEventListener('click', () => this.toggleMap(false));
    $('#btnSab').addEventListener('click', () => this.doSabotage());
    $('#btnMusic').addEventListener('click', () => this.toggleMusic());
    $('#lobbyMusic').addEventListener('click', () => this.toggleMusic());
    for (const id of ['#helpBtn', '#btnHelp']) $(id).addEventListener('click', () => this.openHelp());
    $('#helpClose').addEventListener('click', () => { $('#help').hidden = true; });
    document.querySelectorAll('[data-joy]').forEach(b => b.addEventListener('click', () => { this.prefs.joy = b.dataset.joy; store.set('joy', b.dataset.joy); this.refreshSettings(); }));
    $('#bigBtns').addEventListener('click', () => { this.prefs.bigBtns = !this.prefs.bigBtns; store.set('bigBtns', this.prefs.bigBtns); document.body.classList.toggle('big-btns', this.prefs.bigBtns); this.refreshSettings(); });
    $('#helpReset').addEventListener('click', () => { this.hintsSeen.clear(); store.set('hints', []); $('#helpReset').textContent = 'Dicas ligadas de novo'; });
    $('#camsClose').addEventListener('click', () => this.closeCams());
    $('#btnMute').addEventListener('click', () => { this.sfx.unlock(); this.sfx.muted = !this.sfx.muted; $('#btnMute').classList.toggle('off', this.sfx.muted); });
    $('#btnExit').addEventListener('click', () => (MESA ? MESA.leave() : this.toLobby()));
    $('#taskClose').addEventListener('click', () => this.closeTask());
    $('#tasksHead').addEventListener('click', () => $('#tasks').classList.toggle('collapsed'));
    $('#againBtn').addEventListener('click', () => this.start());
    $('#menuBtn').addEventListener('click', () => this.toLobby());
    $('#chatForm').addEventListener('submit', e => {
      e.preventDefault();
      const inp = $('#chatInput');
      if (inp.value.trim()) { this.send({ type: 'chat', text: inp.value }); inp.value = ''; }
    });
    document.querySelectorAll('.quick').forEach(b => b.addEventListener('click', () => this.send({ type: 'chat', text: b.textContent })));
    $('#skipBtn').addEventListener('click', () => this.vote('skip'));
  }

  stopTable() { if (this.table?.room) this.table.room.stop(); this.closeCams(true); }

  toLobby() {
    this.stopTable();
    this.table = null; this.view = null;
    this.closeTask();
    this.hideAll();
    $('#hud').hidden = true;
    $('#lobby').hidden = false;
    this.refreshLobby();
  }

  send(a) { return this.table ? this.table.send(a) : { ok: false }; }

  // ------------------------------------------------------------ Mesa dos Crias (só com a ponte MESA)
  // A sala da Mesa decide quem está na partida; o jogo chega por traira:state e os comandos saem por MESA.send.
  mesaInit() {
    this.mesa = null; this.mesaRound = 0; this.mesaFeed = null;
    if (!MESA.sound()) { this.sfx.muted = true; $('#btnMute').classList.add('off'); }
    // nome vem do perfil da Mesa; quantidade, Traíras e papel vêm da mesa criada
    $('#nameInput').closest('.field').hidden = true;
    $('#countInput').closest('.row2').hidden = true;
    document.querySelector('[data-role]').closest('.field').hidden = true;
    const crew = document.createElement('div');
    crew.className = 'field';
    crew.innerHTML = '<span class="lbl" id="mesaCrewLbl">Na estação</span><div id="mesaCrew" style="display:flex;flex-wrap:wrap;gap:8px"></div>';
    $('#playBtn').before(crew);
    MESA.onState(st => { if (this.mesaFeed) this.mesaFeed(st); });
    MESA.onTable(s => this.mesaTable(s));
    if (MESA.table()) this.mesaTable(MESA.table());
  }

  mesaTable(s) {
    const first = !this.mesa;
    this.mesa = s;
    // partida nova (ou voltou no meio dela): entra no jogo
    if (s.inGame && this.mesaRound !== s.round) { this.mesaRound = s.round; this.mesaStart(s.inGame); }
    if (first && s.you >= 0) this.mesaLook(true);
    this.mesaLobby();
  }

  mesaStart(id) {
    this.sfx.unlock();
    this.stopTable();
    this.table = new NetTable({ send: a => MESA.send(a), onState: f => { this.mesaFeed = f; } }, id);
    this.startedAt = this.t;
    this.lastEv = 0;
    this.meetingKey = null;
    this.lastRoom = null;
    this.closeTask();
    this.hideAll();
    $('#hud').hidden = false;
    this.snap = true;
    this.view = null;
    this.pendingReveal = true;
    this.sfx.play('reveal');
  }

  mesaPlay() {
    const s = this.mesa;
    if (!s) return;
    this.sfx.unlock(); this.sfx.play('click');
    if (s.you < 0) { MESA.sit().then(r => { if (r && r.error) this.toast(r.error); }); return; }
    if (!s.isHost) { this.toast(`Quem começa é ${s.host ? s.host.name : 'o anfitrião'}.`); return; }
    this.mesaLook(true);
    MESA.act('go').then(r => { if (r && r.error) this.toast(r.error); });
  }

  // manda cor, pele, chapéu e rosto para a sala (vale na próxima partida)
  mesaLook(now) {
    clearTimeout(this.mesaLookT);
    const go = () => { const p = this.prefs; if (this.mesa && this.mesa.you >= 0) MESA.act('look', { color: p.color, skin: p.skin, hat: p.hat, face: p.face }); };
    if (now) go(); else this.mesaLookT = setTimeout(go, 300);
  }

  mesaLobby() {
    const s = this.mesa;
    if (!s) return;
    const me = s.you >= 0 ? s.seats[s.you] : null;
    if (me) {
      const L = me.look || {}, p = this.prefs;
      if (L.color !== p.color || L.skin !== p.skin || L.hat !== p.hat || L.face !== p.face) this.mesaLook();
    }
    // cor de quem já está na estação fica bloqueada (quem sentou antes fica com ela)
    const taken = new Map();
    s.seats.forEach((x, i) => { if (x && i !== s.you && x.look && Number.isInteger(x.look.color)) taken.set(x.look.color, i); });
    document.querySelectorAll('.swatch').forEach((b, i) => { b.disabled = taken.has(i); b.style.opacity = taken.has(i) ? 0.3 : ''; });
    if (me && taken.has(this.prefs.color) && taken.get(this.prefs.color) < s.you) {
      this.prefs.color = THEME.players.findIndex((_, i) => !taken.has(i));
      return this.refreshLobby();
    }
    const people = s.seats.filter(Boolean);
    $('#mesaCrewLbl').textContent = `Na estação · ${people.length}/${s.count} crias · o resto vira bot · ${s.imps} ${s.imps > 1 ? 'Traíras' : 'Traíra'}`;
    const box = $('#mesaCrew');
    const sig = JSON.stringify(people.map(p => [p.name, p.look, p.connected]));
    if (box.dataset.sig !== sig) {
      box.dataset.sig = sig;
      box.innerHTML = '';
      for (const p of people) {
        const L = p.look || {};
        const d = document.createElement('div');
        d.title = p.name;
        d.style.cssText = `display:grid;justify-items:center;gap:2px;font-size:11px;font-weight:800;opacity:${p.connected ? 1 : 0.45}`;
        d.appendChild(avatarCanvas(L.color ?? 0, L.skin ?? 0, 44, { hat: L.hat || 'cap', face: L.face || 'none' }));
        const nm = document.createElement('span'); nm.textContent = p.name.slice(0, 10); d.appendChild(nm);
        box.appendChild(d);
      }
    }
    const busy = s.phase === 'playing';
    const label = s.you < 0 ? (s.seats.some(x => !x) ? 'Entrar na estação' : 'Estação cheia')
      : busy ? 'Partida rolando…' : s.isHost ? (s.round ? 'Jogar de novo' : 'Começar') : 'Esperando o anfitrião…';
    const wait = (s.you < 0 && !s.seats.some(x => !x)) || (s.you >= 0 && (busy || !s.isHost));
    for (const b of [$('#playBtn'), $('#againBtn')]) {
      b.textContent = b.id === 'againBtn' && s.isHost && !busy ? 'Jogar de novo' : label;
      b.disabled = wait;
      b.style.opacity = wait ? 0.6 : '';
    }
  }

  moveVector() {
    let mx = 0, my = 0;
    for (const k of this.keys) { const v = this.MOVE[k]; if (v) { mx += v[0]; my += v[1]; } }
    const l = Math.hypot(mx, my);
    if (l > 0) { mx /= l; my /= l; }
    if (this.joy.id !== null && (this.joy.x || this.joy.y)) { mx = this.joy.x; my = this.joy.y; }
    if (this.camsOpen && (mx || my)) this.closeCams();
    if (this.task || !$('#mapModal').hidden || !$('#help').hidden) { mx = 0; my = 0; }
    return { mx, my };
  }

  // ------------------------------------------------------------ alvos
  computeTargets(v) {
    const me = v.players.find(p => p.id === v.you.id);
    const out = { use: null, report: null, kill: null };
    if (!me || v.phase !== 'play') return out;
    const imp = v.you.role === 'impostor';
    // tarefa
    if (!imp || !v.you.alive) {
      let best = null, bd = Infinity;
      for (const t of v.you.tasks) {
        if (t.done || imp) continue;
        const d = Math.hypot(t.x - me.x, t.y - me.y);
        if (d <= USE_RANGE && d < bd) { bd = d; best = t; }
      }
      if (best) out.use = { kind: 'task', id: best.station, task: best };
    }
    if (!out.use && v.you.alive && dist(me, MAP.button) <= BUTTON_RANGE) out.use = { kind: 'button' };
    if (!out.use && dist(me, MAP.camDesk) <= DEVICE_RANGE) out.use = { kind: 'cams' };
    if (v.sabotage && v.you.alive && dist(me, MAP.lights) <= DEVICE_RANGE) out.use = { kind: 'lights' };
    if (imp && v.you.alive) {
      const vent = MAP.vents.find(x => dist(me, x) <= VENT_RANGE);
      if (vent && (!out.use || dist(me, vent) < 50)) out.use = { kind: 'vent', id: vent.id };
      if (v.you.killCd <= 0 || true) {
        let best = null, bd = Infinity;
        for (const p of v.players) {
          if (p.id === me.id || !p.alive || p.role === 'impostor') continue;
          const d = dist(me, p);
          if (d <= v.settings.killRange && d < bd && canSee(me.x, me.y, p.x, p.y, v.settings.impVision)) { bd = d; best = p; }
        }
        out.kill = best;
      }
    }
    if (v.you.alive) {
      out.report = v.bodies.find(b => dist(me, b) <= REPORT_RANGE && canSee(me.x, me.y, b.x, b.y, REPORT_RANGE + 10)) || null;
    }
    return out;
  }

  doUse() {
    const v = this.view;
    if (!v || v.phase !== 'play' || this.task) return;
    const tg = this.targets?.use;
    if (!tg) return;
    if (tg.kind === 'task') this.openTask(tg.task);
    else if (tg.kind === 'cams') this.openCams();
    else if (tg.kind === 'lights') this.openTask({ type: 'lights', label: 'Religar as luzes', room: 'Elétrica', station: '__lights' });
    else if (tg.kind === 'vent') this.send({ type: 'vent', vent: tg.id });
    else if (tg.kind === 'button') {
      const r = this.send({ type: 'emergency' });
      if (!r.ok) this.toast(v.you.emergencies <= 0 ? 'Você já usou seu botão.' : `Botão liberado em ${Math.ceil(v.emergencyCd)}s`);
    }
  }
  doKill() {
    const k = this.targets?.kill;
    if (k && this.view.you.killCd <= 0) this.send({ type: 'kill', target: k.id });
  }
  doReport() { if (this.targets?.report) this.send({ type: 'report' }); }

  // ------------------------------------------------------------ tarefas
  openTask(task) {
    const modal = $('#taskModal');
    const body = $('#taskBody');
    body.innerHTML = '';
    $('#taskTitle').textContent = task.label;
    $('#taskRoom').textContent = task.room;
    modal.hidden = false;
    const cleanup = TASKS[task.type](body, {
      done: () => {
        if (!this.task || this.task.station !== task.station) return;
        const r = this.send(task.station === '__lights' ? { type: 'fixLights' } : { type: 'task', station: task.station });
        this.closeTask();
        if (r.ok) { this.sfx.play('task'); this.toast('Tarefa concluída!', 'ok'); }
      },
      sfx: n => this.sfx.play(n),
    });
    this.task = { station: task.station, cleanup };
  }
  closeTask() {
    if (this.task) { try { this.task.cleanup?.(); } catch { /* */ } }
    this.task = null;
    $('#taskModal').hidden = true;
  }

  // ------------------------------------------------------------ quadro
  frame(ts) {
    const dt = Math.min(0.05, ((ts - (this.lastTs || ts)) / 1000) || 0.016);
    this.lastTs = ts;
    this.t += dt;
    if (this.table) {
      const mv = this.moveVector();
      if (mv.mx !== this.lastMove.mx || mv.my !== this.lastMove.my) { this.send({ type: 'move', ...mv }); this.lastMove = mv; }
      this.table.advance(dt);
      const st = this.table.state();
      if (st) this.update(st, dt);
    } else {
      this.drawIdle(dt);
    }
    requestAnimationFrame(t => this.frame(t));
  }

  drawIdle(dt) {
    // fundo do menu: a estação com alguns crias passeando
    const r = this.r;
    if (!this.demo) {
      this.demo = new LocalTable(Array.from({ length: 6 }, (_, i) => ({ id: 'd' + i, name: BOT_NAMES[i], color: (i * 2 + 1) % 12, skin: i % 5, hat: HATS[(i * 2) % HATS.length].id, face: FACES[i % FACES.length].id, bot: true })), {}, 'd0');
      this.demo.s.phase = 'play';
    }
    this.demo.advance(dt);
    const v = this.demo.state();
    v.you.role = 'crew';
    if (this.sfx.ctx) this.music.set('ambient');
    const me = v.players[0];
    r.draw(v, { meId: me.id, t: this.t, dt, vis: null, assigned: new Set(), snap: false });
  }

  update(v, dt) {
    this.view = v;
    if (this.pendingReveal) { this.pendingReveal = false; this.lastEv = v.events.length ? v.events[v.events.length - 1].id : 0; this.showReveal(v); this.snap = true; }
    const me = v.players.find(p => p.id === v.you.id);
    this.targets = this.computeTargets(v);

    // eventos
    for (const e of v.events) {
      if (e.id <= this.lastEv) continue;
      this.lastEv = e.id;
      this.onEvent(e, v);
    }

    // mundo
    const imp = v.you.role === 'impostor';
    const vision = v.you.vision ?? (imp ? v.settings.impVision : v.settings.crewVision);
    const vis = me && v.you.alive ? visibility(me.x, me.y - 10, vision) : null;
    const assigned = new Set(imp ? [] : v.you.tasks.filter(t => !t.done).map(t => t.station));
    const arrows = imp ? [] : v.you.tasks.filter(t => !t.done).map(t => ({ x: t.x, y: t.y }));
    if (v.sabotage && v.you.alive && !imp) arrows.push({ x: MAP.lights.x, y: MAP.lights.y, color: THEME.alarm });
    if (me && me.moving && Math.random() < dt * 9 && me.alive) this.r.addDust(me.x, me.y);
    // passos
    if (me && me.moving && me.alive && v.phase === 'play') {
      this.stepAcc += v.settings.speed * dt;
      if (this.stepAcc > 38) { this.stepAcc = 0; this.sfx.play('step'); }
    }
    // alarme da sabotagem
    if (v.sabotage && v.phase === 'play') { this.alarmT -= dt; if (this.alarmT <= 0) { this.alarmT = 1.6; this.sfx.play('alarm'); } }
    $('#alarm').hidden = !(v.sabotage && v.phase === 'play');
    this.music.set(v.phase === 'meeting' ? 'meeting' : 'ambient');
    if (v.phase === 'play') this.hints(v, me);
    if (this.camsOpen) { if (v.phase !== 'play') this.closeCams(true); else this.drawCams(v); }
    this.r.draw(v, {
      meId: v.you.id, t: this.t, dt, vis, assigned, arrows,
      useTarget: this.targets.use, killTarget: this.targets.kill?.id, snap: this.snap,
    });
    this.snap = false;

    // sala atual
    if (me && v.phase === 'play') {
      const room = placeName(me.x, me.y);
      if (room !== this.lastRoom && room !== 'corredor' && this.lastRoom !== null) this.roomToast(room);
      if (room !== 'corredor' || this.lastRoom === null) this.lastRoom = room;
    }

    // tarefa aberta: fecha se a fase mudar ou se ficou longe
    if (this.task && (v.phase !== 'play')) this.closeTask();

    this.updateHUD(v);
    this.updatePhase(v);
  }

  onEvent(e, v) {
    const me = v.you.id;
    const meP = v.players.find(p => p.id === me);
    const seen = (x, y) => !v.you.alive || (meP && canSee(meP.x, meP.y, x, y, (v.you.role === 'impostor' ? v.settings.impVision : v.settings.crewVision) + 30));
    switch (e.type) {
      case 'kill':
        if (e.victim === me) { this.showDeath(e.killer, v); this.sfx.play('kill'); this.r.shake = 1; }
        else if (e.killer === me) { this.sfx.play('kill'); this.r.shake = 0.8; this.fx('kill'); this.r.addBurst(e.x, e.y - 20, '#ffe27a', 18, 180, 0.7, 3); this.r.addBurst(e.x, e.y - 20, '#ff4057', 12, 120, 0.6, 4); }
        else if (seen(e.x, e.y)) { this.sfx.play('kill'); this.fx('seen'); this.r.shake = 0.35; this.r.addBurst(e.x, e.y - 20, '#ffe27a', 10, 140, 0.5, 3); }
        break;
      case 'sabotage':
        this.sfx.play('sabotage');
        this.toast(v.you.role === 'impostor' ? 'Luzes apagadas!' : 'Sabotagem! As luzes apagaram.', 'bad');
        break;
      case 'fixed':
        this.sfx.play('fixed');
        this.toast('Luzes de volta!', 'ok');
        break;
      case 'vent':
        this.r.openVent(e.from, this.t); this.r.openVent(e.to, this.t);
        if (e.player === me || seen(e.x, e.y)) {
          this.r.addBurst(e.x, e.y, 'rgba(200,210,240,0.8)', 14, 120, 0.5, 5);
          const to = MAP.vents.find(x => x.id === e.to);
          if (to) this.r.addBurst(to.x, to.y, 'rgba(200,210,240,0.8)', 14, 120, 0.5, 5);
          this.sfx.play('vent');
          if (e.player === me) { this.snap = true; this.fx('vent'); }
        }
        break;
      case 'task':
        if (e.player === me) { const st = MAP.stations.find(x => x.id === e.station); if (st) this.r.addSparkle(st.x, st.y - 20); }
        break;
      case 'meeting':
        this.sfx.play('meeting');
        this.closeTask();
        $('#mapModal').hidden = true;
        break;
      case 'chat': if (e.from !== me) this.sfx.play('chat'); break;
      case 'react': break; // mostrado pela lista da reunião
      case 'vote': this.sfx.play('vote'); break;
      case 'eject': this.sfx.play('eject'); break;
      case 'resume': this.snap = true; this.lastRoom = null; break;
      case 'gameover': {
        const won = (v.winner.team === 'crew') === (v.you.role === 'crew');
        this.sfx.play(won ? 'win' : 'lose');
        break;
      }
    }
  }

  fx(kind) {
    const el = $('#fx');
    el.className = '';
    void el.offsetWidth;
    el.className = 'fx-' + kind;
  }

  // ------------------------------------------------------------ HUD
  updateHUD(v) {
    const imp = v.you.role === 'impostor';
    const tp = v.taskProgress;
    $('#teamBar').style.width = (tp.total ? (tp.done / tp.total) * 100 : 0) + '%';
    const key = JSON.stringify([imp, v.you.alive, v.you.tasks.map(t => t.done)]);
    if (key !== this.hudKey) {
      this.hudKey = key;
      $('#tasks').classList.toggle('imp', imp);
      $('#roleLine').innerHTML = imp
        ? (v.you.alive ? '<b>Você é o Traíra.</b> Elimine sem ser visto. Tarefas falsas:' : '<b>Você foi pego.</b> Torça pelos parceiros.')
        : (v.you.alive ? '<b>Tripulante.</b> Faça suas tarefas e ache o Traíra.' : '<b>Você é um fantasma.</b> Termine as tarefas pra ajudar.');
      $('#taskList').innerHTML = v.you.tasks.map(t => `<li class="${t.done ? 'done' : ''}"><span>${esc(t.room)}:</span> ${esc(t.label)}</li>`).join('');
    }
    const tg = this.targets;
    const use = $('#btnUse');
    use.disabled = !tg.use;
    $('#useLabel').textContent = { vent: 'Duto', button: 'Reunião', cams: 'Câmeras', lights: 'Consertar' }[tg.use?.kind] || 'Usar';
    const sb = $('#btnSab');
    sb.hidden = !(imp && v.you.alive);
    sb.disabled = !!v.sabotage || v.sabotageCd > 0;
    $('#sabCd').textContent = !v.sabotage && v.sabotageCd > 0 ? Math.ceil(v.sabotageCd) : '';
    sb.classList.toggle('cooling', v.sabotageCd > 0 && !v.sabotage);
    use.dataset.kind = tg.use?.kind || 'task';
    $('#btnReport').disabled = !tg.report;
    $('#btnReport').hidden = !v.you.alive;
    const kb = $('#btnKill');
    kb.hidden = !(imp && v.you.alive);
    kb.disabled = !(tg.kill && v.you.killCd <= 0);
    const cd = Math.ceil(v.you.killCd);
    $('#killCd').textContent = cd > 0 ? cd : '';
    kb.classList.toggle('cooling', cd > 0);
  }

  toast(text, kind = '') {
    const t = $('#toast');
    t.textContent = text;
    t.className = 'toast show ' + kind;
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => t.classList.remove('show'), 1800);
  }
  roomToast(name) {
    const t = $('#roomToast');
    t.textContent = name;
    t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  }

  // ------------------------------------------------------------ fases
  updatePhase(v) {
    $('#reveal').hidden = v.phase !== 'reveal';
    const inMeeting = v.phase === 'meeting';
    $('#meeting').hidden = !inMeeting;
    if (inMeeting) this.updateMeeting(v); else this.meetingKey = null;
    $('#eject').hidden = v.phase !== 'ejection';
    if (v.phase === 'ejection') this.updateEject(v);
    else this.ejectKey = null;
    const over = v.phase === 'over';
    if (over && $('#over').hidden) this.showOver(v);
    if (!over) $('#over').hidden = true;
    $('#hud').classList.toggle('dim', v.phase !== 'play');
  }

  showReveal(v) {
    const imp = v.you.role === 'impostor';
    const el = $('#reveal');
    el.hidden = false;
    el.className = 'overlay reveal ' + (imp ? 'imp' : 'crew');
    $('#revealRole').textContent = imp ? 'Traíra' : 'Tripulante';
    const n = v.roster.length;
    const nImp = Math.max(1, Math.min(this.prefs.imps, Math.floor((n - 1) / 3) || 1));
    $('#revealSub').textContent = imp
      ? (nImp > 1 ? 'Elimine a tripulação com seu parceiro. Use os dutos pra fugir.' : 'Elimine a tripulação sem ser visto. Use os dutos pra fugir.')
      : `Tem ${nImp === 1 ? '1 Traíra' : nImp + ' Traíras'} entre nós.`;
    const row = $('#revealCrew');
    row.innerHTML = '';
    const team = imp ? v.roster.filter(p => p.role === 'impostor') : v.roster;
    const meFirst = [...team].sort((a, b) => (a.id === v.you.id ? -1 : b.id === v.you.id ? 1 : 0));
    meFirst.forEach((p, i) => {
      const d = document.createElement('div');
      d.className = 'rv-p' + (p.id === v.you.id ? ' me' : '');
      d.style.animationDelay = (0.15 + i * 0.05) + 's';
      d.appendChild(avatarCanvas(p, null, p.id === v.you.id ? 110 : 70));
      const nm = document.createElement('span'); nm.textContent = p.name; d.appendChild(nm);
      row.appendChild(d);
    });
  }

  showDeath(killerId, v) {
    const k = v.roster.find(p => p.id === killerId);
    const meR = v.roster.find(p => p.id === v.you.id);
    const el = $('#death');
    el.hidden = false;
    const box = $('#deathKiller');
    box.innerHTML = '';
    if (k) { const a = avatarCanvas(k, null, 110); a.className = 'killer'; box.appendChild(a); }
    const slash = document.createElement('i'); slash.className = 'slash'; box.appendChild(slash);
    if (meR) { const a = avatarCanvas(meR, null, 110, { facing: -1, eyes: 'x' }); a.className = 'victim'; box.appendChild(a); }
    $('#deathText').textContent = v.you.role === 'crew' ? 'Agora você é um fantasma. Termine suas tarefas pra ajudar a equipe.' : '';
    $('#deathBy').textContent = k ? `${k.name} era o Traíra` : '';
    clearTimeout(this.deathT);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    this.deathT = setTimeout(() => { el.hidden = true; }, 3200);
  }

  // ------------------------------------------------------------ reunião
  updateMeeting(v) {
    const m = v.meeting;
    const key = m.caller + ':' + m.reason + ':' + v.time.toFixed(0).slice(0, -1);
    if (!this.meetingKey) {
      this.meetingKey = key;
      setTimeout(() => this.hint('meeting', 'Escreva no chat citando um nome ou uma cor. Os bots leem e reagem.'), 2600);
      this.selVote = null;
      this.chatCount = 0;
      $('#chatLog').innerHTML = '';
      this.buildMeeting(v);
    }
    // intro
    const intro = m.stage === 'intro';
    $('#mtIntro').hidden = !intro;
    $('#mtMain').hidden = intro;
    // timer
    const stageTxt = { intro: '', discuss: 'Discussão', vote: 'Votação', result: 'Resultado' }[m.stage];
    $('#mtStage').textContent = stageTxt;
    $('#mtTimer').textContent = m.stage === 'result' ? '' : Math.max(0, Math.ceil(m.timeLeft)) + 's';
    $('#mtTimerBar').style.width = (m.stage === 'discuss' ? m.timeLeft / v.settings.discussTime : m.stage === 'vote' ? m.timeLeft / v.settings.voteTime : 0) * 100 + '%';
    const canVote = m.stage === 'vote' && v.you.alive && !m.myVote;
    $('#meeting').classList.toggle('can-vote', canVote);
    $('#skipBtn').disabled = !canVote;
    $('#mtHint').textContent = !v.you.alive ? 'Fantasmas não votam nem falam.' : m.stage === 'discuss' ? 'Conversem. A votação abre já já.' : m.stage === 'vote' ? (m.myVote ? 'Voto registrado.' : 'Toque em alguém pra votar, ou pule.') : m.stage === 'result' ? '' : '';
    // cards
    for (const p of v.roster) {
      const card = this.cards[p.id];
      if (!card) continue;
      card.classList.toggle('voted', m.voted.includes(p.id));
      card.classList.toggle('sel', this.selVote === p.id && canVote);
      card.classList.toggle('mine', m.myVote === p.id);
    }
    this.skipSel(canVote && this.selVote === 'skip');
    // resultado
    if (m.stage === 'result' && m.votes && !this.resultShown) {
      this.resultShown = true;
      for (const [voter, target] of Object.entries(m.votes)) {
        const vp = v.roster.find(p => p.id === voter);
        const holder = target === 'skip' ? $('#skipVotes') : this.cards[target]?.querySelector('.votes');
        if (holder && vp) { const d = document.createElement('i'); d.style.background = THEME.players[vp.color].body; d.title = vp.name; holder.appendChild(d); }
      }
      if (m.result.ejected && this.cards[m.result.ejected]) this.cards[m.result.ejected].classList.add('out');
    }
    if (m.stage !== 'result') this.resultShown = false;
    // chat
    if (m.chat.length !== this.chatCount) {
      const log = $('#chatLog');
      for (let i = this.chatCount; i < m.chat.length; i++) {
        const c = m.chat[i];
        const p = v.roster.find(x => x.id === c.from);
        const row = document.createElement('div');
        row.className = 'msg' + (c.from === v.you.id ? ' me' : '');
        row.appendChild(avatarCanvas(p, null, 34));
        const b = document.createElement('div');
        b.className = 'bubble';
        b.innerHTML = `<b><i style="background:${THEME.players[p.color].body}"></i>${esc(p.name)}</b><span>${esc(c.text)}</span>`;
        row.appendChild(b);
        log.appendChild(row);
      }
      this.chatCount = m.chat.length;
      log.scrollTop = log.scrollHeight;
    }
    // reações
    for (const r of m.reactions || []) {
      if (r.n <= (this.reactSeen || 0)) continue;
      this.reactSeen = r.n;
      if (s_now(this) - r.t > 3) continue;
      this.popReaction(r.from, r.emoji);
    }
    document.querySelectorAll('.react').forEach(b => { b.disabled = !v.you.alive || m.stage === 'intro'; });
    const canChat = v.you.alive && m.stage !== 'intro' && m.stage !== 'result';
    $('#chatInput').disabled = !canChat;
    document.querySelectorAll('.quick').forEach(b => { b.disabled = !canChat; });
  }

  popReaction(pid, emoji) {
    const card = this.cards?.[pid];
    if (!card) return;
    const e = document.createElement('span');
    e.className = 'rpop';
    e.textContent = emoji;
    e.style.left = (25 + Math.random() * 50) + '%';
    card.appendChild(e);
    setTimeout(() => e.remove(), 1700);
    this.sfx.play('bubble');
  }

  buildReactBar() {
    const bar = $('#reactBar');
    if (bar.childElementCount) return;
    for (const em of REACTIONS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'react'; b.textContent = em; b.setAttribute('aria-label', 'Reagir ' + em);
      b.addEventListener('click', () => { this.send({ type: 'react', emoji: em }); });
      bar.appendChild(b);
    }
  }

  buildMeeting(v) {
    this.buildReactBar();
    this.reactSeen = Math.max(0, ...(v.meeting.reactions || []).map(r => r.n));
    const m = v.meeting;
    const caller = v.roster.find(p => p.id === m.caller);
    const victim = m.victim ? v.roster.find(p => p.id === m.victim) : null;
    $('#mtIntroTitle').textContent = m.reason === 'body' ? 'Corpo encontrado!' : 'Reunião de emergência!';
    $('#meeting').classList.toggle('body', m.reason === 'body');
    const ia = $('#mtIntroArt');
    ia.innerHTML = '';
    ia.appendChild(avatarCanvas(caller, null, 120));
    if (victim) {
      const vb = document.createElement('div');
      vb.className = 'victim';
      vb.appendChild(avatarCanvas(victim, null, 90, { eyes: 'x' }));
      ia.appendChild(vb);
    }
    $('#mtIntroSub').textContent = m.reason === 'body' ? `${caller.name} achou o corpo de ${victim?.name ?? '?'} no ${m.bodyRoom}.` : `${caller.name} apertou o botão.`;
    $('#mtCaller').textContent = m.reason === 'body' ? `${caller.name} reportou ${victim?.name ?? ''} (${m.bodyRoom})` : `${caller.name} chamou a reunião`;

    const grid = $('#mtGrid');
    grid.innerHTML = '';
    this.cards = {};
    for (const p of v.roster) {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'pcard' + (p.alive ? '' : ' dead') + (p.id === v.you.id ? ' self' : '') + (p.id === m.caller ? ' caller' : '');
      if (v.you.role === 'impostor' && p.role === 'impostor') c.classList.add('ally');
      const av = avatarCanvas(p, null, 50, { dead: !p.alive });
      av.className = 'av';
      c.appendChild(av);
      const info = document.createElement('div');
      info.className = 'info';
      info.innerHTML = `<span class="nm">${esc(p.name)}</span><span class="votes"></span>`;
      c.appendChild(info);
      const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = 'Votou'; c.appendChild(badge);
      const conf = document.createElement('span');
      conf.className = 'confirm';
      conf.innerHTML = '<span class="yes" role="button" aria-label="Confirmar voto">✓</span><span class="no" role="button" aria-label="Cancelar">✕</span>';
      c.appendChild(conf);
      c.addEventListener('click', e => {
        const vv = this.view;
        if (!vv || vv.phase !== 'meeting' || vv.meeting.stage !== 'vote' || !vv.you.alive || vv.meeting.myVote || !p.alive) return;
        if (e.target.closest('.yes')) { this.vote(p.id); return; }
        if (e.target.closest('.no')) { this.selVote = null; e.stopPropagation(); return; }
        this.selVote = p.id;
        this.sfx.play('click');
      });
      grid.appendChild(c);
      this.cards[p.id] = c;
    }
    $('#skipVotes').innerHTML = '';
  }

  skipSel(on) { $('#skipBtn').classList.toggle('sel', on); }

  vote(target) {
    const v = this.view;
    if (!v?.meeting || v.meeting.stage !== 'vote') return;
    if (target === 'skip' && this.selVote !== 'skip') { this.selVote = 'skip'; $('#skipBtn').textContent = 'Confirmar pulo'; return; }
    const r = this.send({ type: 'vote', target });
    if (r.ok) { this.selVote = null; $('#skipBtn').textContent = 'Pular voto'; }
  }

  // ------------------------------------------------------------ ejeção
  updateEject(v) {
    const e = v.ejection;
    const cv = $('#ejectCanvas');
    if (!this.ejectKey) {
      this.ejectKey = true;
      this.ejectT = 0;
      $('#ejectText').textContent = '';
      $('#ejectSub').textContent = '';
      $('#skipVotes').innerHTML = '';
      $('#skipBtn').textContent = 'Pular voto';
    }
    this.ejectT += 1 / 60;
    const T = 6.2 - e.timeLeft;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = THEME.space; ctx.fillRect(0, 0, W, H);
    if (!this.ejStars) this.ejStars = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() * 0.9 + 0.1 }));
    ctx.fillStyle = THEME.star;
    for (const s of this.ejStars) {
      const x = ((s.x * W + T * 260 * s.z) % (W + 20)) - 10;
      ctx.globalAlpha = s.z;
      ctx.fillRect(x, s.y * H, 2 + s.z * 14, 1.6);
    }
    ctx.globalAlpha = 1;
    if (e.id) {
      const k = Math.min(1, T / 4.6);
      const x = -80 + (W + 160) * k, y = H * 0.42 + Math.sin(T * 1.7) * 14;
      ctx.save(); ctx.translate(x, y); ctx.rotate(T * 2.4);
      drawCrew(ctx, 0, 30, { color: e.color, skin: e.skin, hat: e.hat, face: e.face, noShadow: true, scale: 1.6, t: T });
      ctx.restore();
    }
    const full = e.text;
    const n = Math.max(0, Math.floor((T - 0.8) * 22));
    $('#ejectText').textContent = full.slice(0, n);
    $('#ejectSub').textContent = n >= full.length && T > 2.6 ? e.sub : '';
  }

  // ------------------------------------------------------------ fim
  showOver(v) {
    const w = v.winner;
    const won = (w.team === 'crew') === (v.you.role === 'crew');
    const el = $('#over');
    el.hidden = false;
    el.className = 'overlay over ' + (won ? 'won' : 'lost') + ' ' + w.team;
    $('#overTitle').textContent = won ? 'Vitória' : 'Derrota';
    $('#overReason').textContent = w.reason;
    const row = $('#overTeam');
    row.innerHTML = '';
    const team = v.roster.filter(p => (w.team === 'impostor') === (p.role === 'impostor'));
    for (const p of team) {
      const d = document.createElement('div');
      d.className = 'rv-p';
      d.appendChild(avatarCanvas(p, null, 80));
      const nm = document.createElement('span'); nm.textContent = p.name; d.appendChild(nm);
      row.appendChild(d);
    }
    this.showStats(v);
    const imps = v.roster.filter(p => p.role === 'impostor').map(p => p.name).join(' e ');
    $('#overImps').textContent = `${w.impostors.length > 1 ? 'Os Traíras eram' : 'O Traíra era'} ${imps}.`;
    this.closeTask();
  }

  showStats(v) {
    const w = v.winner;
    const box = $('#overStats');
    box.innerHTML = '';
    if (!w.players) return;
    const ros = id => v.roster.find(p => p.id === id);
    const best = (key, filter = () => true) => {
      const l = w.players.filter(filter).filter(p => p[key] > 0).sort((a, b) => b[key] - a[key]);
      return l[0] ? l[0] : null;
    };
    const mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const tiles = [];
    const tile = (label, p, value) => tiles.push({ label, p, value });
    const t1 = best('tasks', p => p.role === 'crew'); if (t1) tile('Mais tarefas', ros(t1.id), `${t1.tasks} feitas`);
    const k1 = best('kills'); if (k1) tile('Mais eliminações', ros(k1.id), `${k1.kills}`);
    const r1 = best('votesRight'); if (r1) tile('Votou certo', ros(r1.id), `${r1.votesRight}x`);
    const d1 = best('distance'); if (d1) tile('Rodou a nave', ros(d1.id), `${Math.round(d1.distance / 100)} m`);
    const v1 = best('vents'); if (v1) tile('Rato de duto', ros(v1.id), `${v1.vents} dutos`);
    for (const t of tiles.slice(0, 4)) {
      if (!t.p) continue;
      const d = document.createElement('div');
      d.className = 'stat';
      d.appendChild(avatarCanvas(t.p, null, 46));
      const tx = document.createElement('div');
      tx.innerHTML = `<small>${esc(t.label)}</small><b>${esc(t.p.name)}</b><span>${esc(t.value)}</span>`;
      d.appendChild(tx);
      box.appendChild(d);
    }
    const me = w.players.find(p => p.id === v.you.id);
    const line = $('#overLine');
    line.textContent = `Partida de ${mm(w.duration || 0)} · ${w.meetings || 0} ${w.meetings === 1 ? 'reunião' : 'reuniões'}` +
      (me ? ` · você: ${me.role === 'impostor' ? `${me.kills} ${me.kills === 1 ? 'eliminação' : 'eliminações'}` : `${me.tasks} ${me.tasks === 1 ? 'tarefa' : 'tarefas'}`}, ${Math.round(me.distance / 100)} m andados` : '');
  }

  // ------------------------------------------------------------ sabotagem e câmeras
  doSabotage() {
    const v = this.view;
    if (!v || v.phase !== 'play' || v.you.role !== 'impostor' || !v.you.alive) return;
    const r = this.send({ type: 'sabotage' });
    if (!r.ok && v.sabotageCd > 0) this.toast(`Sabotagem liberada em ${Math.ceil(v.sabotageCd)}s`);
  }

  openCams() {
    if (this.camsOpen) return;
    this.camsOpen = true;
    this.send({ type: 'cams', on: true });
    $('#cams').hidden = false;
    this.sfx.play('cams');
    const grid = $('#camsGrid');
    if (!grid.children.length) {
      for (const c of MAP.cameras) {
        const cell = document.createElement('div');
        cell.className = 'cam';
        cell.innerHTML = `<canvas></canvas><span class="cam-name">${esc(c.name)}</span><span class="rec">REC</span>`;
        grid.appendChild(cell);
      }
    }
  }
  closeCams(silent) {
    if (!this.camsOpen) return;
    this.camsOpen = false;
    $('#cams').hidden = true;
    if (!silent) this.send({ type: 'cams', on: false });
  }
  drawCams(v) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    [...$('#camsGrid').children].forEach((cell, i) => {
      const cv = cell.querySelector('canvas'), c = MAP.cameras[i];
      const W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      const ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.r.drawFeed(ctx, v, c.x, c.y, W, H, Math.min(W / 640, H / 420) * 1.15, this.t);
    });
  }

  toggleMusic() {
    this.sfx.unlock();
    this.music.on = !this.music.on;
    store.set('music', this.music.on);
    this.music.refresh();
    for (const id of ['#btnMusic', '#lobbyMusic']) $(id).classList.toggle('off', !this.music.on);
  }

  // ------------------------------------------------------------ ajuda e dicas
  refreshSettings() {
    document.querySelectorAll('[data-joy]').forEach(b => b.classList.toggle('on', b.dataset.joy === this.prefs.joy));
    $('#bigBtns').classList.toggle('on', !!this.prefs.bigBtns);
    $('#bigBtns').textContent = this.prefs.bigBtns ? 'Botões grandes: ligado' : 'Botões grandes: desligado';
  }

  openHelp() { this.refreshSettings(); this.sfx.unlock(); $('#help').hidden = false; $('#helpReset').textContent = 'Mostrar as dicas de novo'; }

  hint(key, text) {
    if (this.hintsSeen.has(key) || this.tipUntil > this.t) return;
    this.hintsSeen.add(key);
    store.set('hints', [...this.hintsSeen]);
    const el = $('#tip');
    el.querySelector('span').textContent = text;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    this.tipUntil = this.t + 6;
    clearTimeout(this.tipT);
    this.tipT = setTimeout(() => el.classList.remove('show'), 6000);
  }

  hints(v, me) {
    if (!me) return;
    const since = this.t - (this.startedAt || 0);
    const imp = v.you.role === 'impostor';
    if (since < 4.5) return;
    if (!v.you.alive) return this.hint('ghost', 'Você virou fantasma. Ainda dá pra terminar as tarefas e ajudar a equipe.');
    if (imp) {
      this.hint('kill', 'Chegue perto de alguém sozinho e aperte Eliminar (Q). Os dutos (E) servem pra fugir.');
      if (since > 30) this.hint('sab', 'O botão Sabotar (F) apaga as luzes: a tripulação quase não enxerga.');
    } else {
      this.hint('arrows', 'Siga as setas amarelas até suas tarefas e aperte Usar (E).');
      if (this.targets.use?.kind === 'task') this.hint('use', 'Aperte Usar (E) pra abrir a tarefa.');
      if (v.sabotage) this.hint('lights', 'As luzes apagaram! Vá até o painel piscando na Elétrica pra religar.');
    }
    if (this.targets.report) this.hint('body', 'Achou um corpo? Aperte Reportar (R) e todo mundo vai pra reunião.');
    if (this.targets.use?.kind === 'cams') this.hint('cams', 'Aqui na Segurança dá pra ver as câmeras da estação.');
  }

  // ------------------------------------------------------------ mapa
  toggleMap(force) {
    const el = $('#mapModal');
    const show = force ?? el.hidden;
    if (!this.view && show) return;
    el.hidden = !show;
    if (show) this.drawMiniMap();
  }
  drawMiniMap() {
    const cv = $('#mapCanvas');
    const v = this.view;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const maxW = Math.min(window.innerWidth - 40, 900), maxH = window.innerHeight - 140;
    const s = Math.min(maxW / MAP.w, maxH / MAP.h);
    const W = MAP.w * s, H = MAP.h * s;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    ctx.fillStyle = '#2b3a66';
    for (const f of MAP.floors) ctx.fillRect(f.x - 18, f.y - 18, f.w + 36, f.h + 36);
    ctx.fillStyle = '#5d72ad';
    for (const f of MAP.floors) ctx.fillRect(f.x, f.y, f.w, f.h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `800 ${Math.round(15 / s)}px ${THEME.font.display}`;
    ctx.textAlign = 'center';
    for (const r of MAP.rooms) ctx.fillText(r.name, r.x + r.w / 2, r.y + r.h / 2);
    if (v.you.role === 'impostor') {
      ctx.fillStyle = THEME.ui.danger;
      for (const vt of MAP.vents) { ctx.beginPath(); ctx.arc(vt.x, vt.y, 7 / s, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.fillStyle = THEME.ui.task;
      for (const t of v.you.tasks) if (!t.done) { ctx.beginPath(); ctx.arc(t.x, t.y + 20, 8 / s, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.fillStyle = '#ff4057';
    ctx.beginPath(); ctx.arc(MAP.button.x, MAP.button.y, 6 / s, 0, Math.PI * 2); ctx.fill();
    const me = v.players.find(p => p.id === v.you.id);
    if (me) {
      ctx.save(); ctx.translate(me.x, me.y); ctx.scale(1 / s * 0.5, 1 / s * 0.5);
      drawCrew(ctx, 0, 30, { color: me.color, skin: me.skin, hat: me.hat, face: me.face, facing: me.facing, noShadow: true });
      ctx.restore();
    }
  }
}

new TrairaView();
