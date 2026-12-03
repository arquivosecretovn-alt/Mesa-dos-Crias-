// ============================================================================
// BOTS — tripulantes que fazem tarefas e reportam corpos, Traíras que caçam
// gente sozinha, e todo mundo conversa e vota na reunião.
// Os bots só agem pela função act(id, ação), igual a um jogador de verdade.
// ============================================================================
import { MAP, REPORT_RANGE } from './map.js';
import { findPath, canSee, dist, placeName, randomWalkablePoint } from './geo.js';

const R = Math.random;
// mesma regra do engine (sem importar, pra não criar ciclo)
const visionOf = (s, p) => p.role === 'impostor' ? s.settings.impVision
  : s.settings.crewVision * (s.sabotage && s.sabotage.kind === 'lights' ? s.settings.lightsVision : 1);
const pick = a => a[Math.floor(R() * a.length)];
// mesma reunião não repete frase
let usedLines = new Set();
const pickU = a => { const free = a.filter(x => !usedLines.has(x)); const t = pick(free.length ? free : a); usedLines.add(t); return t; };

export function newBrain() {
  return {
    path: [], goal: null, mode: 'idle', wait: 0, doing: null, think: R() * 0.25,
    stuck: 0, lastX: 0, lastY: 0, repath: 0,
    seen: {}, witness: null, sus: {}, chatPlan: [], voteAt: 0,
    targetBody: null, reportDelay: 0, prey: null, afterKill: null,
  };
}

const stationById = id => MAP.stations.find(s => s.id === id);

export function standPoint(st) {
  switch (st.side) {
    case 'pad': return { x: st.x - 66, y: st.y };
    case 'n': return { x: st.x, y: st.y + st.h / 2 + 34 };
    case 's': return { x: st.x, y: st.y - st.h / 2 - 22 };
    case 'e': return { x: st.x - st.w / 2 - 24, y: st.y };
    default:  return { x: st.x + st.w / 2 + 24, y: st.y };
  }
}

function setGoal(p, x, y, mode) {
  const b = p.brain;
  b.path = findPath(p.x, p.y, x, y);
  b.goal = { x, y };
  b.mode = mode;
  b.stuck = 0;
}

// segue o caminho; devolve true quando chegou
function follow(p, dt, speed) {
  const b = p.brain;
  if (!b.path.length) { p.mx = p.my = 0; return true; }
  const moved = Math.hypot(p.x - b.lastX, p.y - b.lastY);
  b.lastX = p.x; b.lastY = p.y;
  if (moved < speed * dt * 0.2) b.stuck += dt; else b.stuck = 0;
  if (b.stuck > 0.7 && b.goal) {
    b.path = findPath(p.x, p.y, b.goal.x, b.goal.y);
    b.stuck = 0;
    if (!b.path.length) { p.mx = p.my = 0; return true; }
  }
  const wp = b.path[0];
  const dx = wp.x - p.x, dy = wp.y - p.y, d = Math.hypot(dx, dy);
  if (d < 7) {
    b.path.shift();
    if (!b.path.length) { p.mx = p.my = 0; return true; }
    return follow(p, 0, speed);
  }
  p.mx = dx / d; p.my = dy / d;
  return false;
}

function crewAlive(s) { return s.players.filter(o => o.alive && o.role === 'crew'); }

// quantos tripulantes (fora a vítima) conseguem ver o Traíra agora
function witnesses(s, imp, victim) {
  let n = 0;
  for (const o of s.players) {
    if (!o.alive || o === imp || o === victim || o.role === 'impostor') continue;
    if (canSee(o.x, o.y, imp.x, imp.y, visionOf(s, o) * 0.95)) n++;
  }
  return n;
}

// ---------------------------------------------------------------- em jogo
export function botThink(s, p, dt, act) {
  const b = p.brain;
  if (s.phase !== 'play') { p.mx = p.my = 0; return; }
  const speed = s.settings.speed;
  const vision = visionOf(s, p);

  b.think -= dt;
  const perceive = b.think <= 0;
  if (perceive) {
    b.think = 0.25;
    if (p.alive) {
      for (const o of s.players) {
        if (o !== p && o.alive && canSee(p.x, p.y, o.x, o.y, vision))
          b.seen[o.id] = { t: s.time, room: placeName(o.x, o.y) };
      }
    }
    // tripulante vivo vê corpo → vai reportar
    if (p.alive && p.role === 'crew' && !b.targetBody) {
      for (const body of s.bodies) {
        if (canSee(p.x, p.y, body.x, body.y, vision)) {
          b.targetBody = body.id;
          b.reportDelay = 0.35 + R() * 0.9;
          b.wait = 0; b.doing = null;
          setGoal(p, body.x, body.y, 'body');
          break;
        }
      }
    }
  }

  // indo reportar
  if (b.targetBody) {
    const body = s.bodies.find(x => x.id === b.targetBody);
    if (!body) { b.targetBody = null; b.mode = 'idle'; }
    else {
      b.reportDelay -= dt;
      if (dist(p, body) <= REPORT_RANGE * 0.85 && b.reportDelay <= 0) {
        p.mx = p.my = 0;
        act(p.id, { type: 'report' });
        b.targetBody = null;
        return;
      }
      if (follow(p, dt, speed) && dist(p, body) > REPORT_RANGE * 0.85) setGoal(p, body.x, body.y, 'body');
      return;
    }
  }

  // luz apagada: alguns tripulantes vão consertar
  if (s.sabotage && p.alive && p.role === 'crew') {
    if (b.fixer === undefined) b.fixer = R() < 0.45;
    if (b.fixer) {
      if (b.mode !== 'fix') { setGoal(p, MAP.lights.stand.x, MAP.lights.stand.y, 'fix'); b.wait = 0; b.doing = null; b.fixT = 1.5 + R() * 1.5; }
      if (follow(p, dt, speed)) {
        b.fixT -= dt;
        if (b.fixT <= 0) { act(p.id, { type: 'fixLights' }); b.mode = 'idle'; }
      }
      return;
    }
  } else if (b.fixer !== undefined) { b.fixer = undefined; if (b.mode === 'fix') b.mode = 'idle'; }

  if (p.role === 'impostor' && p.alive) return impostorThink(s, p, dt, act, perceive, vision, speed);

  // tripulante (vivo ou fantasma) fazendo tarefas
  if (b.wait > 0) {
    b.wait -= dt; p.mx = p.my = 0;
    if (b.wait <= 0 && b.doing) { act(p.id, { type: 'task', station: b.doing }); b.doing = null; }
    return;
  }
  if (b.mode === 'idle') chooseErrand(s, p, p.role === 'crew');
  if (follow(p, dt, speed)) arrive(p);
}

function chooseErrand(s, p, real) {
  const b = p.brain;
  const pending = p.tasks.filter(t => !t.done);
  if (real && pending.length && R() < 0.85) {
    const st = stationById(pending[0].station);
    const sp = standPoint(st);
    b.doing = null;
    b.taskId = st.id;
    setGoal(p, sp.x, sp.y, 'task');
  } else if (!real && R() < 0.65) {
    const st = pick(MAP.stations);
    const sp = standPoint(st);
    b.taskId = null;
    setGoal(p, sp.x, sp.y, 'fake');
  } else {
    const room = pick(MAP.rooms);
    const pt = randomWalkablePoint(R, room);
    setGoal(p, pt.x, pt.y, 'wander');
  }
}

function arrive(p) {
  const b = p.brain;
  if (b.mode === 'task') { b.wait = 3.5 + R() * 3.5; b.doing = b.taskId; }
  else if (b.mode === 'fake') { b.wait = 2 + R() * 3.5; b.doing = null; }
  else if (b.mode === 'wander') { b.wait = 0.6 + R() * 2.2; b.doing = null; }
  b.mode = 'idle';
}

function impostorThink(s, p, dt, act, perceive, vision, speed) {
  const b = p.brain;
  const kr = s.settings.killRange;

  // depois de matar: foge (por duto se tiver um perto)
  if (b.afterKill) {
    const ak = b.afterKill;
    ak.t -= dt;
    const arrived = follow(p, dt, speed);
    if (ak.vent && dist(p, ak.vent) < 40) {
      act(p.id, { type: 'vent', vent: ak.vent.id });
      b.afterKill = null; b.mode = 'idle'; b.wait = 0.5;
      return;
    }
    if (arrived || ak.t <= 0) { b.afterKill = null; b.mode = 'idle'; }
    return;
  }

  // de vez em quando apaga as luzes
  if (perceive && !s.sabotage && s.sabotageCd <= 0 && R() < 0.02) act(p.id, { type: 'sabotage' });

  // procura vítima sozinha
  if (perceive && p.killCd <= 0 && b.mode !== 'hunt') {
    let best = null, bd = Infinity;
    for (const o of crewAlive(s)) {
      const d = dist(p, o);
      if (d < vision * 0.9 && d < bd && canSee(p.x, p.y, o.x, o.y, vision) && witnesses(s, p, o) === 0) { best = o; bd = d; }
    }
    if (best && R() < (s.settings.botAggro ?? 0.7)) { b.prey = best.id; b.mode = 'hunt'; b.repath = 0; b.wait = 0; }
  }

  if (b.mode === 'hunt') {
    const t = s.players.find(o => o.id === b.prey);
    if (!t || !t.alive || p.killCd > 0) { b.mode = 'idle'; b.prey = null; return; }
    if (dist(p, t) <= kr * 0.8) {
      if (witnesses(s, p, t) === 0) {
        act(p.id, { type: 'kill', target: t.id });
        b.prey = null;
        // plano de fuga
        const vent = MAP.vents.filter(v => dist(v, p) < 320).sort((a, c) => dist(a, p) - dist(c, p))[0];
        if (vent && R() < 0.7) {
          setGoal(p, vent.x, vent.y, 'flee');
          b.afterKill = { vent, t: 4 };
        } else {
          const room = pick(MAP.rooms);
          const pt = randomWalkablePoint(R, room);
          setGoal(p, pt.x, pt.y, 'flee');
          b.afterKill = { t: 3 + R() * 2 };
        }
      } else { b.mode = 'idle'; b.prey = null; }
      return;
    }
    b.repath -= dt;
    if (b.repath <= 0) { b.repath = 0.35; setGoal(p, t.x, t.y, 'hunt'); }
    follow(p, dt, speed);
    if (!canSee(p.x, p.y, t.x, t.y, vision * 1.1)) { b.mode = 'idle'; b.prey = null; }
    return;
  }

  // finge tarefa / passeia
  if (b.wait > 0) { b.wait -= dt; p.mx = p.my = 0; return; }
  if (b.mode === 'idle') chooseErrand(s, p, false);
  if (follow(p, dt, speed)) arrive(p);
}

// ---------------------------------------------------------------- eventos
export function botOnKill(s, killer, victim) {
  const room = placeName(victim.x, victim.y);
  for (const o of s.players) {
    if (!o.bot || !o.alive || o === killer || o.role !== 'crew') continue;
    if (canSee(o.x, o.y, killer.x, killer.y, visionOf(s, o)))
      o.brain.witness = { killer: killer.id, room, t: s.time };
  }
}

// ---------------------------------------------------------------- reunião
const norm = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nameOf = (s, id) => s.players.find(p => p.id === id)?.name ?? '?';

const LINES = {
  filler: [
    'Não vi nada, tava fazendo tarefa.',
    'Eu tava no {room}, de boa.',
    'Sem prova não dá, eu vou pular.',
    'Quem tá suspeito aí? Fala logo.',
    'Tô limpo, fiz minhas tarefas.',
    'Alguém viu alguma coisa?',
  ],
  witness: ['Foi o {k}! Eu vi com meus olhos, no {room}!', 'Papo reto: {k} matou no {room}. Eu vi.', '{k} é Traíra, vi a cena no {room}!',
    'Eu tava no {room} e vi o {k} fazendo o serviço.', 'Também vi! {k}, no {room}.', 'Confirmo, foi o {k}.', '{k} não tem desculpa, eu tava lá.',
    'Mesma coisa que eu vi: {k}.', 'Vi de longe, mas era o {k} sim.'],
  sight: ['Vi o {k} no {room} agora há pouco...', '{k} tava rondando o {room}, suspeito.', 'O {k} tava perto do {room}, hein.'],
  defend: ['Eu? Tava no {room} fazendo tarefa!', 'Tá viajando, não fui eu.', 'Me tira dessa, eu tava no {room}.'],
  counter: ['{k} tá querendo jogar a culpa nos outros...', 'Achei estranho o {k} acusar tão rápido.'],
  bodyCall: ['Corpo no {room}! Era o {v}.', 'Achei o {v} caído no {room}!'],
  buttonCall: ['Reunião! Cadê todo mundo?', 'Apertei o botão, bora conversar.'],
  buttonWitness: ['Apertei porque vi o {k} matando!'],
  agree: ['Concordo, vota no {k}.', 'É o {k} mesmo.', 'Fechou, {k}.', 'Vou no {k} também.', 'Faz sentido, {k}.'],
};
const fmt = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

function plan(s, p, at, text, weight = 0, target = null) {
  if ((p.brain.planned = (p.brain.planned || 0) + 1) > 3) return;
  p.brain.chatPlan.push({ at: s.time + at, text, weight, target });
}

export function botOnMeetingStart(s) {
  const m = s.meeting;
  const intro = 2.4;
  const disc = s.settings.discussTime;
  m.heat = {};
  usedLines = new Set();
  for (const p of s.players) {
    if (!p.bot) continue;
    const b = p.brain;
    b.chatPlan = []; b.reactPlan = []; b.planned = 0; b.voteAt = 0; b.sus = {}; b.mode = 'idle'; b.path = []; b.wait = 0;
    b.targetBody = null; b.afterKill = null; b.prey = null;
    if (!p.alive) continue;
    const myRoom = placeName(p.x, p.y);
    let delay = intro + 0.6 + R() * Math.max(2, disc * 0.85);

    if (p.role === 'crew') {
      if (b.witness && s.players.find(o => o.id === b.witness.killer)?.alive) {
        b.sus[b.witness.killer] = 10;
      }
      if (m.reason === 'body') {
        for (const [pid, seen] of Object.entries(b.seen)) {
          if (pid === p.id || pid === m.victim) continue;
          if (seen.room === m.bodyRoom && s.time - seen.t < 30) b.sus[pid] = (b.sus[pid] || 0) + 1.2 + (s.time - seen.t < 12 ? 0.8 : 0);
        }
      }
    } else {
      // Traíra escolhe alguém pra culpar
      const crew = crewAlive(s).filter(o => o.id !== m.caller);
      if (crew.length && R() < 0.5) b.sus[pick(crew).id] = 1.5;
    }

    // fala do quem chamou
    if (m.caller === p.id) {
      const k = b.witness ? nameOf(s, b.witness.killer) : null;
      if (m.reason === 'body') plan(s, p, intro + 0.3, fmt(pickU(LINES.bodyCall), { room: m.bodyRoom, v: nameOf(s, m.victim) }));
      else if (k) plan(s, p, intro + 0.3, fmt(pickU(LINES.buttonWitness), { k }), 3, b.witness.killer);
      else plan(s, p, intro + 0.3, pickU(LINES.buttonCall));
      delay += 1.2;
    }

    const top = Object.entries(b.sus).sort((a, c) => c[1] - a[1])[0];
    if (p.role === 'crew' && top && top[1] >= 10) {
      plan(s, p, intro + 0.8 + R() * 2, fmt(pickU(LINES.witness), { k: nameOf(s, top[0]), room: b.witness.room }), 3, top[0]);
    } else if (top && top[1] >= 1.4 && R() < 0.75) {
      const seenRoom = b.seen[top[0]]?.room || m.bodyRoom || myRoom;
      plan(s, p, delay, fmt(pickU(LINES.sight), { k: nameOf(s, top[0]), room: seenRoom }), 1.5, top[0]);
    } else if (R() < 0.55) {
      plan(s, p, delay, fmt(pickU(LINES.filler), { room: myRoom }));
    }
  }
}

// alguém falou no chat: bots "leem" e reagem
export function botOnChat(s, author, text, weight, target) {
  const m = s.meeting;
  if (!m) return;
  // descobre quem foi citado
  if (!target) {
    const t = ' ' + norm(text).replace(/[^a-z0-9 ]/g, ' ') + ' ';
    const exonerate = /nao foi|limpo|inocente|confio/.test(t);
    for (const o of s.players) {
      if (o.id === author.id || !o.alive) continue;
      const keys = [norm(o.name), norm(o.colorName || '')].filter(k => k.length >= 3);
      if (keys.some(k => t.includes(' ' + k + ' '))) { target = o.id; break; }
    }
    if (!target) return;
    weight = exonerate ? -1 : (author.bot ? 1.5 : 2);
  }
  if (!target || !weight) return;
  m.heat[target] = (m.heat[target] || 0) + weight;
  for (const p of s.players) {
    if (!p.bot || !p.alive || p === author) continue;
    const b = p.brain;
    // reação rápida
    if (R() < (target === p.id ? 0.6 : 0.16)) {
      const e = target === p.id ? (weight > 0 ? pick(['😤', '🙏', '😱']) : '🙏') : weight > 0 ? pick(['😱', '🤔', '👀', '🔪', '😂']) : pick(['👍', '🤔']);
      (b.reactPlan ||= []).push({ at: s.time + 0.4 + R() * 1.4, emoji: e });
    }
    if (target === p.id && weight > 0) {
      if (R() < 0.7) plan(s, p, 0.8 + R() * 1.6, fmt(pickU(LINES.defend), { room: placeName(p.x, p.y) }));
      if (R() < 0.35) plan(s, p, 2.5 + R() * 2, fmt(pickU(LINES.counter), { k: author.name }), 1, author.id);
      continue;
    }
    if (p.role === 'crew') {
      // quem testemunhou confia no que viu
      if (b.witness && b.witness.killer !== target) continue;
      b.sus[target] = (b.sus[target] || 0) + weight * 0.75;
      if (weight >= 2 && R() < 0.12) plan(s, p, 1 + R() * 2.5, fmt(pickU(LINES.agree), { k: nameOf(s, target) }), 0.5, target);
    }
  }
}

export function botMeeting(s, dt, act) {
  const m = s.meeting;
  for (const p of s.players) {
    if (!p.bot || !p.alive) continue;
    const b = p.brain;
    if (m.stage === 'discuss' || m.stage === 'vote') {
      for (let i = b.chatPlan.length - 1; i >= 0; i--) {
        const c = b.chatPlan[i];
        if (s.time >= c.at) {
          b.chatPlan.splice(i, 1);
          act(p.id, { type: 'chat', text: c.text, weight: c.weight, target: c.target });
        }
      }
      const rp = b.reactPlan || [];
      for (let i = rp.length - 1; i >= 0; i--) if (s.time >= rp[i].at) { act(p.id, { type: 'react', emoji: rp[i].emoji }); rp.splice(i, 1); }
    }
    if (m.stage === 'vote' && !(p.id in m.votes)) {
      if (!b.voteAt) {
        const sure = Object.values(b.sus).some(v => v >= 10);
        b.voteAt = s.time + (sure ? 1 + R() * 2.5 : 2.5 + R() * Math.min(12, s.settings.voteTime * 0.55));
      }
      if (s.time >= b.voteAt) act(p.id, { type: 'vote', target: decideVote(s, p) });
    }
  }
}

function decideVote(s, p) {
  const m = s.meeting;
  const alive = new Set(s.players.filter(o => o.alive).map(o => o.id));
  if (p.role === 'impostor') {
    // vai na onda contra um tripulante, nunca contra parceiro
    const crewIds = s.players.filter(o => o.alive && o.role === 'crew').map(o => o.id);
    const hot = Object.entries(m.heat).filter(([id, v]) => crewIds.includes(id) && v >= 1.5).sort((a, c) => c[1] - a[1])[0];
    if (hot) return hot[0];
    const mine = Object.entries(p.brain.sus).filter(([id]) => crewIds.includes(id))[0];
    if (mine && R() < 0.6) return mine[0];
    return 'skip';
  }
  const score = { ...p.brain.sus };
  for (const [id, v] of Object.entries(m.heat)) score[id] = (score[id] || 0) + v * 0.35;
  const top = Object.entries(score).filter(([id]) => alive.has(id) && id !== p.id).sort((a, c) => c[1] - a[1])[0];
  if (!top) return 'skip';
  if (top[1] >= 3) return top[0];
  if (top[1] >= 2.2 && R() < 0.45) return top[0];
  return 'skip';
}
