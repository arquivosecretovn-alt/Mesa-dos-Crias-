// ============================================================================
// ENGINE — regras do jogo. Estado puro + ações. Sem DOM, sem desenho.
//
//   createGame(players, settings) → estado
//   applyAction(estado, playerId, ação) → { ok, error? }
//   tick(estado, dt)                 → avança o tempo (movimento, bots, timers)
//   viewFor(estado, playerId)        → o que aquele jogador pode ver
//
// Na Mesa dos Crias: o servidor guarda o estado, roda tick() num intervalo,
// recebe table:action → applyAction(), e manda table:state = viewFor() a cada um.
// ============================================================================
import { MAP, USE_RANGE, VENT_RANGE, REPORT_RANGE, BUTTON_RANGE, DEVICE_RANGE } from './map.js';
import { validPos, moveBody, canSee, dist, placeName } from './geo.js';
import { newBrain, botThink, botOnKill, botOnMeetingStart, botOnChat, botMeeting } from './bots.js';

export const REACTIONS = ['😂', '😱', '🤔', '😤', '👀', '👍', '🔪', '🙏'];

export const DEFAULT_SETTINGS = {
  impostors: 1,
  killCooldown: 20,
  killRange: 95,
  speed: 235,
  crewVision: 330,
  impVision: 450,
  discussTime: 15,
  voteTime: 30,
  tasksPerPlayer: 5,
  emergencies: 1,
  confirmEjects: true,
  botAggro: 0.7,
  sabotageCooldown: 30,
  lightsVision: 0.38,
};

// raio de visão de alguém agora (luz apagada só afeta tripulante)
export function visionFor(s, p) {
  if (p.role === 'impostor') return s.settings.impVision;
  return s.settings.crewVision * (s.sabotage && s.sabotage.kind === 'lights' ? s.settings.lightsVision : 1);
}

const R = Math.random;
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function spawnPoints(n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    let rad = 120, p;
    do { p = { x: MAP.button.x + Math.cos(a) * rad, y: MAP.button.y + Math.sin(a) * rad * 0.85 }; rad += 6; }
    while (!validPos(p.x, p.y) && rad < 260);
    pts.push(p);
  }
  return pts;
}

// players: [{ id, name, color, colorName, skin, bot }]
// settings.forceRole: { [playerId]: 'impostor' | 'crew' }
export function createGame(players, settings = {}) {
  const n = players.length;
  const wantImp = settings.impostors ?? DEFAULT_SETTINGS.impostors;
  const nImp = Math.max(1, Math.min(wantImp, Math.floor((n - 1) / 3) || 1));
  // balanceamento por quantidade de Traíras (medido em partidas só de bots)
  // o tempo de recarga cai quando o Traíra precisa eliminar mais gente
  const need = Math.max(1, n - 2 * nImp);
  const cd = Math.round(Math.max(6, Math.min(45, nImp === 1 ? 40 * Math.pow(2 / need, 1.6) : 46 * Math.pow(3 / need, 1.6))));
  const preset = nImp === 1
    ? { killCooldown: cd, botAggro: 1, tasksPerPlayer: 6 }
    : { killCooldown: cd, botAggro: 0.45, tasksPerPlayer: 4 };
  const st = { ...DEFAULT_SETTINGS, ...preset, ...settings };
  const force = st.forceRole || {};
  const ids = players.map(p => p.id);
  let imps = ids.filter(id => force[id] === 'impostor');
  const pool = shuffle(ids.filter(id => !force[id]));
  while (imps.length < nImp && pool.length) imps.push(pool.pop());
  imps = imps.slice(0, Math.max(nImp, imps.length));

  const spawns = spawnPoints(n);
  const s = {
    phase: 'reveal', phaseT: 3.4, time: 0,
    settings: st,
    players: players.map((p, i) => {
      const role = imps.includes(p.id) ? 'impostor' : 'crew';
      const tasks = dealTasks(st.tasksPerPlayer);
      return {
        id: p.id, name: p.name, color: p.color, colorName: p.colorName || '', skin: p.skin ?? 0, hat: p.hat || 'cap', face: p.face || 'none', bot: !!p.bot,
        role, alive: true, ejected: false,
        x: spawns[i].x, y: spawns[i].y, mx: 0, my: 0, facing: spawns[i].x < MAP.button.x ? 1 : -1, moving: false, step: 0,
        killCd: 12, ventCd: 0, emergencies: st.emergencies, back: false, watching: false, away: false,
        stats: { kills: 0, tasks: 0, meetings: 0, votesRight: 0, reports: 0, vents: 0, distance: 0 },
        tasks,
        brain: p.bot ? newBrain() : null,
      };
    }),
    bodies: [],
    meeting: null,
    ejection: null,
    winner: null,
    emergencyCd: 15,
    sabotage: null, sabotageCd: 15,
    events: [], evSeq: 0,
  };
  return s;
}

function emit(s, ev) {
  ev.id = ++s.evSeq;
  ev.t = s.time;
  s.events.push(ev);
  if (s.events.length > 60) s.events.shift();
}

const byId = (s, id) => s.players.find(p => p.id === id);
const stationById = id => MAP.stations.find(x => x.id === id);

export function taskProgress(s) {
  let done = 0, total = 0;
  for (const p of s.players) {
    if (p.role !== 'crew') continue;
    for (const t of p.tasks) { total++; if (t.done) done++; }
  }
  return { done, total };
}

function checkWin(s) {
  if (s.phase === 'over') return true;
  const imp = s.players.filter(p => p.alive && p.role === 'impostor').length;
  const crew = s.players.filter(p => p.alive && p.role === 'crew').length;
  const tp = taskProgress(s);
  if (imp === 0) return end(s, 'crew', 'Os Traíras foram descobertos!');
  if (imp >= crew) return end(s, 'impostor', 'Os Traíras tomaram a estação.');
  if (tp.total > 0 && tp.done >= tp.total) return end(s, 'crew', 'Todas as tarefas foram concluídas!');
  return false;
}

function dealTasks(n) {
  const pool = shuffle([...MAP.stations]);
  const out = [], types = {}, rooms = {};
  for (const pass of [0, 1, 2]) {
    for (const x of pool) {
      if (out.length >= n) break;
      if (out.includes(x)) continue;
      if (pass === 0 && (types[x.type] || (rooms[x.room] || 0) >= 1)) continue;
      if (pass === 1 && ((types[x.type] || 0) >= 2 || (rooms[x.room] || 0) >= 2)) continue;
      out.push(x); types[x.type] = (types[x.type] || 0) + 1; rooms[x.room] = (rooms[x.room] || 0) + 1;
    }
  }
  return out.map(x => ({ station: x.id, done: false }));
}

function end(s, team, reason) {
  s.phase = 'over';
  s.winner = {
    team, reason,
    impostors: s.players.filter(p => p.role === 'impostor').map(p => p.id),
    // resumo pro Ranking / Maestrias da Mesa
    players: s.players.map(p => ({ id: p.id, name: p.name, role: p.role, won: (p.role === 'impostor') === (team === 'impostor'), alive: p.alive, bot: p.bot, ...p.stats, distance: Math.round(p.stats.distance) })),
    duration: Math.round(s.playTime || s.time),
    meetings: s.meetingCount || 0,
  };
  for (const p of s.players) { p.mx = p.my = 0; p.moving = false; }
  emit(s, { type: 'gameover', team });
  return true;
}

function startMeeting(s, caller, reason, body) {
  s.phase = 'meeting';
  s.meeting = {
    caller: caller.id, reason,
    victim: body ? body.id : null,
    bodyRoom: body ? placeName(body.x, body.y) : null,
    stage: 'intro', timeLeft: 2.4,
    votes: {}, chat: [], result: null, heat: {}, reactions: [], reactN: 0,
  };
  s.meetingCount = (s.meetingCount || 0) + 1;
  for (const p of s.players) { p.mx = p.my = 0; p.moving = false; p.watching = false; }
  caller.stats.meetings++;
  if (s.sabotage) { s.sabotage = null; s.sabotageCd = Math.max(s.sabotageCd, 15); }
  emit(s, { type: 'meeting', reason, caller: caller.id, victim: body ? body.id : null });
  botOnMeetingStart(s);
}

function kill(s, killer, victim) {
  victim.alive = false;
  victim.mx = victim.my = 0;
  s.bodies.push({ id: victim.id, color: victim.color, skin: victim.skin, hat: victim.hat, face: victim.face, x: victim.x, y: victim.y, facing: victim.facing, t: s.time });
  // o Traíra "pula" pra cima da vítima
  if (validPos(victim.x, victim.y)) { killer.x = victim.x; killer.y = victim.y; }
  killer.killCd = s.settings.killCooldown;
  killer.stats.kills++;
  emit(s, { type: 'kill', killer: killer.id, victim: victim.id, x: victim.x, y: victim.y });
  botOnKill(s, killer, victim);
  checkWin(s);
}

function endVoting(s) {
  const m = s.meeting;
  const counts = {};
  let skip = 0;
  for (const [, target] of Object.entries(m.votes)) {
    if (target === 'skip') skip++;
    else counts[target] = (counts[target] || 0) + 1;
  }
  let top = null, topN = 0, tie = false;
  for (const [id, n] of Object.entries(counts)) {
    if (n > topN) { top = id; topN = n; tie = false; }
    else if (n === topN) tie = true;
  }
  let ejected = null;
  if (top && !tie && topN > skip) ejected = top;
  m.result = { counts, skip, ejected, tie: tie && topN >= skip };
  for (const [voter, target] of Object.entries(m.votes)) {
    const v = byId(s, voter), t = byId(s, target);
    if (v && t && v.role === 'crew' && t.role === 'impostor') v.stats.votesRight++;
  }
  m.stage = 'result';
  m.timeLeft = 4.5;
  emit(s, { type: 'votes', ejected });
}

function startEjection(s) {
  const m = s.meeting;
  const id = m.result.ejected;
  const p = id ? byId(s, id) : null;
  let text, sub = '';
  if (p) {
    p.alive = false; p.ejected = true;
    text = s.settings.confirmEjects
      ? `${p.name} ${p.role === 'impostor' ? 'era um Traíra.' : 'não era o Traíra.'}`
      : `${p.name} foi ejetado.`;
    const left = s.players.filter(o => o.alive && o.role === 'impostor').length;
    sub = s.settings.confirmEjects ? `${left} Traíra${left === 1 ? '' : 's'} restante${left === 1 ? '' : 's'}.` : '';
  } else {
    text = m.result.tie ? 'Ninguém foi ejetado. (Empate)' : 'Ninguém foi ejetado. (Pulado)';
  }
  s.phase = 'ejection';
  s.ejection = { id, color: p?.color ?? null, skin: p?.skin ?? 0, hat: p?.hat, face: p?.face, text, sub, timeLeft: 6.2, wasImpostor: p ? p.role === 'impostor' : null };
  emit(s, { type: 'eject', player: id });
}

function resumePlay(s) {
  s.meeting = null;
  s.ejection = null;
  s.bodies = [];
  const spawns = spawnPoints(s.players.length);
  s.players.forEach((p, i) => {
    p.x = spawns[i].x; p.y = spawns[i].y; p.mx = p.my = 0;
    if (p.role === 'impostor') p.killCd = Math.max(p.killCd, s.settings.killCooldown * 0.6);
    if (p.brain) { p.brain.path = []; p.brain.mode = 'idle'; p.brain.wait = 0.3 + R(); p.brain.seen = {}; }
  });
  s.emergencyCd = 12;
  s.sabotageCd = Math.max(s.sabotageCd, 15);
  s.phase = 'play';
  emit(s, { type: 'resume' });
  checkWin(s);
}

// ---------------------------------------------------------------- ações
export function applyAction(s, pid, a) {
  const p = byId(s, pid);
  if (!p || !a) return { ok: false, error: 'jogador' };
  const st = s.settings;
  switch (a.type) {
    case 'move': {
      if (s.phase !== 'play') { p.mx = p.my = 0; return { ok: false }; }
      let mx = +a.mx || 0, my = +a.my || 0;
      const l = Math.hypot(mx, my);
      if (l > 1) { mx /= l; my /= l; }
      p.mx = mx; p.my = my;
      return { ok: true };
    }
    case 'task': {
      if (s.phase !== 'play') return { ok: false };
      const t = p.tasks.find(x => x.station === a.station);
      const sta = stationById(a.station);
      if (!t || t.done || !sta || dist(p, sta) > USE_RANGE + 20) return { ok: false, error: 'longe' };
      t.done = true;
      if (p.role === 'crew') p.stats.tasks++;
      emit(s, { type: 'task', player: p.id, station: a.station });
      if (p.role === 'crew') checkWin(s);
      return { ok: true };
    }
    case 'kill': {
      if (s.phase !== 'play' || p.role !== 'impostor' || !p.alive || p.killCd > 0) return { ok: false };
      const v = byId(s, a.target);
      if (!v || !v.alive || v.role === 'impostor' || dist(p, v) > st.killRange) return { ok: false };
      kill(s, p, v);
      return { ok: true };
    }
    case 'report': {
      if (s.phase !== 'play' || !p.alive) return { ok: false };
      const body = s.bodies.find(b => dist(p, b) <= REPORT_RANGE && canSee(p.x, p.y, b.x, b.y, REPORT_RANGE + 10));
      if (!body) return { ok: false };
      p.stats.reports++;
      startMeeting(s, p, 'body', body);
      return { ok: true };
    }
    case 'emergency': {
      if (s.phase !== 'play' || !p.alive || p.emergencies <= 0 || s.emergencyCd > 0) return { ok: false };
      if (dist(p, MAP.button) > BUTTON_RANGE) return { ok: false };
      p.emergencies--;
      startMeeting(s, p, 'button', null);
      return { ok: true };
    }
    case 'vent': {
      if (s.phase !== 'play' || p.role !== 'impostor' || !p.alive || p.ventCd > 0) return { ok: false };
      const v = MAP.vents.find(x => x.id === a.vent) || MAP.vents.find(x => dist(p, x) <= VENT_RANGE);
      if (!v || dist(p, v) > VENT_RANGE + 10) return { ok: false };
      const to = MAP.vents.find(x => x.id === (a.to && v.links.includes(a.to) ? a.to : v.links[0]));
      emit(s, { type: 'vent', player: p.id, from: v.id, to: to.id, x: v.x, y: v.y });
      p.x = to.x; p.y = to.y + 4;
      if (!validPos(p.x, p.y)) p.y = to.y - 20;
      p.ventCd = 1.2;
      p.stats.vents++;
      return { ok: true };
    }
    case 'sabotage': {
      if (s.phase !== 'play' || p.role !== 'impostor' || !p.alive || s.sabotage || s.sabotageCd > 0) return { ok: false };
      s.sabotage = { kind: 'lights', t: s.time, by: p.id };
      emit(s, { type: 'sabotage', kind: 'lights' });
      return { ok: true };
    }
    case 'fixLights': {
      if (s.phase !== 'play' || !s.sabotage || !p.alive || dist(p, MAP.lights) > DEVICE_RANGE + 20) return { ok: false };
      s.sabotage = null;
      s.sabotageCd = st.sabotageCooldown;
      emit(s, { type: 'fixed', kind: 'lights', player: p.id });
      return { ok: true };
    }
    case 'cams': {
      if (s.phase !== 'play') return { ok: false };
      if (a.on && dist(p, MAP.camDesk) > DEVICE_RANGE + 20) return { ok: false };
      p.watching = !!a.on;
      if (p.watching) { p.mx = p.my = 0; }
      return { ok: true };
    }
    case 'react': {
      const m = s.meeting;
      if (s.phase !== 'meeting' || !m || !p.alive || !REACTIONS.includes(a.emoji)) return { ok: false };
      if (s.time - (p.lastReact || -9) < 0.7) return { ok: false };
      p.lastReact = s.time;
      m.reactions.push({ from: p.id, emoji: a.emoji, t: s.time, n: ++m.reactN });
      if (m.reactions.length > 24) m.reactions.shift();
      emit(s, { type: 'react', from: p.id, emoji: a.emoji });
      return { ok: true };
    }
    case 'chat': {
      const m = s.meeting;
      if (s.phase !== 'meeting' || !m || m.stage === 'intro' || !p.alive) return { ok: false };
      const text = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!text) return { ok: false };
      m.chat.push({ from: p.id, text, t: s.time });
      if (m.chat.length > 80) m.chat.shift();
      emit(s, { type: 'chat', from: p.id });
      botOnChat(s, p, text, p.bot ? a.weight : 0, p.bot ? a.target : null);
      return { ok: true };
    }
    case 'vote': {
      const m = s.meeting;
      if (s.phase !== 'meeting' || !m || m.stage !== 'vote' || !p.alive || pid in m.votes) return { ok: false };
      const target = a.target === 'skip' ? 'skip' : byId(s, a.target);
      if (target !== 'skip' && (!target || !target.alive)) return { ok: false };
      m.votes[pid] = target === 'skip' ? 'skip' : target.id;
      emit(s, { type: 'vote', from: pid });
      const voters = s.players.filter(o => o.alive).length;
      if (Object.keys(m.votes).length >= voters) endVoting(s);
      return { ok: true };
    }
  }
  return { ok: false, error: 'ação desconhecida' };
}

// ---------------------------------------------------------------- tempo
export function tick(s, dt) {
  s.time += dt;
  const act = (id, a) => applyAction(s, id, a);
  switch (s.phase) {
    case 'reveal':
      s.phaseT -= dt;
      if (s.phaseT <= 0) { s.phase = 'play'; emit(s, { type: 'start' }); }
      break;

    case 'play': {
      s.playTime = (s.playTime || 0) + dt;
      s.emergencyCd = Math.max(0, s.emergencyCd - dt);
      if (!s.sabotage) s.sabotageCd = Math.max(0, s.sabotageCd - dt);
      for (const p of s.players) {
        if (s.phase !== 'play') break;
        if (p.role === 'impostor' && p.alive) p.killCd = Math.max(0, p.killCd - dt);
        if (p.ventCd > 0) p.ventCd -= dt;
        if (p.bot) botThink(s, p, dt, act);
        if (s.phase !== 'play') break;
        const l = Math.hypot(p.mx, p.my);
        if (l > 0.05) {
          const spd = s.settings.speed * (p.alive ? 1 : 1.12);
          const ox = p.x, oy = p.y;
          moveBody(p, p.mx * spd * dt, p.my * spd * dt);
          const moved = Math.hypot(p.x - ox, p.y - oy);
          p.step += moved;
          p.stats.distance += moved;
          p.moving = moved > 0.2;
          if (Math.abs(p.mx) > 0.2) p.facing = p.mx > 0 ? 1 : -1;
          if (Math.abs(p.my) > 0.3) p.back = p.my < 0;
          if (moved > 0.2) p.watching = false;
        } else p.moving = false;
      }
      break;
    }

    case 'meeting': {
      const m = s.meeting;
      m.timeLeft -= dt;
      botMeeting(s, dt, act);
      if (s.phase !== 'meeting') break;
      if (m.timeLeft <= 0) {
        if (m.stage === 'intro') { m.stage = 'discuss'; m.timeLeft = s.settings.discussTime; }
        else if (m.stage === 'discuss') { m.stage = 'vote'; m.timeLeft = s.settings.voteTime; emit(s, { type: 'voting' }); }
        else if (m.stage === 'vote') endVoting(s);
        else if (m.stage === 'result') startEjection(s);
      }
      break;
    }

    case 'ejection':
      s.ejection.timeLeft -= dt;
      if (s.ejection.timeLeft <= 0) resumePlay(s);
      break;
  }
}

// ---------------------------------------------------------------- visão
// O que um jogador recebe (vira o table:state na Mesa). Esconde papéis
// alheios, tarefas dos outros e fantasmas pra quem está vivo.
export function viewFor(s, pid) {
  const me = byId(s, pid);
  const over = s.phase === 'over';
  const iAmImp = me && me.role === 'impostor';
  const seeGhosts = !me || !me.alive;
  const m = s.meeting;
  return {
    game: 'traira',
    phase: s.phase,
    phaseT: s.phaseT,
    time: s.time,
    settings: { speed: s.settings.speed, crewVision: s.settings.crewVision, impVision: s.settings.impVision, killRange: s.settings.killRange, killCooldown: s.settings.killCooldown, discussTime: s.settings.discussTime, voteTime: s.settings.voteTime },
    you: me ? {
      id: me.id, role: me.role, alive: me.alive, killCd: me.killCd, ventCd: me.ventCd, emergencies: me.emergencies, watching: me.watching,
      vision: visionFor(s, me),
      tasks: me.tasks.map(t => ({ ...t, ...pickStation(t.station) })),
    } : null,
    players: s.players
      .filter(p => p.alive || seeGhosts || p.id === pid)
      .map(p => ({
        id: p.id, name: p.name, color: p.color, colorName: p.colorName, skin: p.skin, hat: p.hat, face: p.face,
        x: p.x, y: p.y, facing: p.facing, back: p.back, moving: p.moving, step: p.step, alive: p.alive, away: p.away,
        role: (over || p.id === pid || (iAmImp && p.role === 'impostor')) ? p.role : undefined,
      })),
    roster: s.players.map(p => ({
      id: p.id, name: p.name, color: p.color, skin: p.skin, hat: p.hat, face: p.face,
      alive: (s.phase === 'play' || s.phase === 'reveal') && me?.alive ? true : p.alive,
      ejected: p.ejected,
      role: (over || p.id === pid || (iAmImp && p.role === 'impostor')) ? p.role : undefined,
    })),
    bodies: s.bodies.map(b => ({ ...b })),
    emergencyCd: s.emergencyCd,
    sabotage: s.sabotage ? { kind: s.sabotage.kind } : null,
    sabotageCd: s.sabotageCd,
    camsOn: s.players.some(p => p.watching && p.alive),
    taskProgress: taskProgress(s),
    meeting: m ? {
      caller: m.caller, reason: m.reason, victim: m.victim, bodyRoom: m.bodyRoom,
      stage: m.stage, timeLeft: m.timeLeft,
      chat: m.chat.slice(),
      reactions: m.reactions.slice(-12),
      voted: Object.keys(m.votes),
      myVote: m.votes[pid],
      votes: m.stage === 'result' ? { ...m.votes } : null,
      result: m.result,
    } : null,
    ejection: s.ejection ? { ...s.ejection } : null,
    winner: s.winner,
    events: s.events.slice(-40),
  };
}

function pickStation(id) {
  const st = MAP.stations.find(x => x.id === id);
  return { label: st.label, type: st.type, room: MAP.rooms.find(r => r.id === st.room).name, x: st.x, y: st.y };
}
