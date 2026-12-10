// Modo Treinador: regras do mundo (criação, valores, escalação, simulação de partida, evolução, virada de temporada).
// Tudo puro (sem rede): o futebol.js usa estas funções e guarda o mundo no banco.
const { LEAGUES, CLUBS, STARS } = require('./fut-data');

// ---------- sorte "com semente" (o mesmo nome sempre gera o mesmo jogador) ----------
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = Math.random;
const rnd = (a, b, r = R) => a + (b - a) * r();
const irnd = (a, b, r = R) => Math.floor(rnd(a, b + 1, r));
const pick = (arr, r = R) => arr[Math.floor(r() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const POS = { G: 'GOL', D: 'DEF', M: 'MEI', F: 'ATA' };
const FORMS = { '4-4-2': [4, 4, 2], '4-3-3': [4, 3, 3], '4-2-3-1': [4, 5, 1], '4-1-4-1': [4, 5, 1], '3-5-2': [3, 5, 2], '3-4-3': [3, 4, 3], '5-3-2': [5, 3, 2], '5-4-1': [5, 4, 1] };
const STYLES = { defensivo: 'Defensivo', equilibrado: 'Equilibrado', ofensivo: 'Ofensivo', contra: 'Contra-ataque', posse: 'Toque de bola' };

// valor de mercado (€) e salário por rodada (€)
function valueOf(p) {
  const o = p.ovr, a = p.age;
  const af = a <= 19 ? 1.5 : a <= 22 ? 1.35 : a <= 25 ? 1.15 : a <= 28 ? 1.0 : a <= 30 ? 0.75 : a <= 32 ? 0.45 : 0.25;
  const pf = p.pot > o + 4 && a <= 23 ? 1 + (p.pot - o) * 0.03 : 1;
  return Math.max(100000, Math.round(0.5e6 * Math.pow(1.21, o - 60) * af * pf / 50000) * 50000);
}
const wageOf = p => Math.max(8000, Math.round(valueOf(p) * 0.0045 / 1000) * 1000);

// ---------- nomes para a base (jovens gerados) ----------
const FIRST = {
  pl: ['Jack', 'Harry', 'Oliver', 'Charlie', 'George', 'Alfie', 'Leo', 'Archie', 'Theo', 'Freddie', 'Kian', 'Tyler', 'Mason', 'Reggie', 'Jayden', 'Callum', 'Ethan', 'Noah', 'Rio', 'Kobe', 'Jude', 'Zack'],
  sa: ['Luca', 'Matteo', 'Lorenzo', 'Alessandro', 'Leonardo', 'Francesco', 'Andrea', 'Gabriele', 'Riccardo', 'Tommaso', 'Edoardo', 'Federico', 'Samuele', 'Davide', 'Pietro', 'Nicolò', 'Christian', 'Filippo', 'Simone', 'Kevin', 'Emanuele', 'Giorgio']
};
const LAST = {
  pl: ['Smith', 'Walker', 'Hughes', 'Clarke', 'Bennett', 'Harrison', 'Wright', 'Mitchell', 'Turner', 'Barnes', 'Fletcher', 'Okafor', 'Mensah', 'Doyle', 'Kelly', 'Morgan', 'Price', 'Reid', 'Shaw', 'Cole', 'Adeyemi', 'Knight', 'Palmer', 'Webb'],
  sa: ['Rossi', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Caruso', 'Ferrara', 'Galli']
};

// ---------- mundo novo ----------
function newWorld(id, name) {
  const W = { v: 2, id, name, created: Date.now(), season: 2026, round: 0, clubs: {}, players: {}, nid: 1, fixtures: {}, results: {}, news: [], hist: [], managers: {}, offers: [], scorers: {} };
  for (const c of CLUBS) {
    const [cid, lg, nm, short, c1, c2, std, cap, rep, squad] = c;
    const club = { id: cid, lg, name: nm, short, c1, c2, std, cap, rep, cash: Math.round((5 + Math.pow(rep / 10, 3) * 0.15) * 1e6 / 1e5) * 1e5, ticket: LEAGUES[lg].ticket + Math.round((rep - 70) * 0.6),
      train: rep >= 85 ? 4 : rep >= 72 ? 3 : 2, acad: rep >= 85 ? 4 : rep >= 70 ? 3 : 2, tactic: { form: '4-3-3', style: 'equilibrado', press: false }, xi: [], bench: [], squad: [], youth: [],
      st: { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] }, build: null, fin: { last: null, season: { in: 0, out: 0 } } };
    W.clubs[cid] = club;
    const groups = squad.split('|').map(s => s.trim());
    for (const g of groups) {
      const key = g[0], names = g.slice(2).split(';').map(x => x.trim()).filter(Boolean);
      names.forEach((n, k) => {
        const r = seeded(hash(n + cid)), star = STARS[n];
        const base = 47 + rep * 0.3 - k * (key === 'G' ? 4 : 0.7);
        const ovr = star ? star[0] : clamp(Math.round(base + rnd(-4, 3, r)), 52, 83);
        const age = star ? star[1] : clamp(Math.round(rnd(19, 31, r) + (ovr > 74 ? 2 : 0)), 17, 36);
        const pot = age <= 23 ? clamp(ovr + irnd(2, 14 - Math.max(0, age - 19) * 2, r), ovr, 94) : ovr;
        addPlayer(W, { n, pos: POS[key], age, ovr, pot, cl: cid });
      });
    }
    // base: 5 garotos de cada clube
    for (let i = 0; i < 5; i++) youthPlayer(W, club);
    autoLineup(W, club);
  }
  for (const c of Object.values(W.clubs)) { c.board = 60; c.fans = 60; }
  setGoals(W);
  newSeasonFixtures(W);
  return W;
}
// atributos (Ataque, Defesa, Passe, Físico, Goleiro): desvio fixo em relação ao geral; o geral evolui e eles acompanham
const AT = ['atk', 'def', 'pas', 'fis', 'gol'];
function makeAt(p, r) {
  r = r || seeded(hash(p.n + p.pos + p.id));
  const n = (a, b) => Math.round(rnd(a, b, r));
  if (p.pos === 'GOL') return [n(-45, -30), n(-18, -8), n(-22, -8), n(-10, 2), n(0, 4)];
  if (p.pos === 'DEF') return [n(-20, -6), n(1, 6), n(-10, 2), n(-4, 5), -55];
  if (p.pos === 'MEI') return [n(-8, 3), n(-14, -1), n(1, 6), n(-5, 3), -55];
  return [n(1, 7), n(-32, -14), n(-12, 1), n(-4, 5), -55];
}
const attr = (p, k) => clamp(Math.round(p.ovr + (p.at ? p.at[k] : 0)), 15, 99);
const attrs = p => p.at.map((_, k) => attr(p, k));
// janela de transferências: rodadas 1–4 (verão) e 19–22 (inverno); a última rodada de cada uma é o "último dia"
const windowOpen = r => r <= 3 || (r >= 18 && r <= 21);
const lastDay = r => r === 3 || r === 21;
const nextWindow = r => (r < 18 ? 18 : 38);
// metas da diretoria pela força do elenco (reputação) dentro da liga
const GOALS = [[1, 'Ser campeão'], [4, 'Ficar no top 4'], [6, 'Ficar no top 6'], [10, 'Terminar na metade de cima'], [14, 'Terminar entre os 14 primeiros'], [17, 'Não ficar entre os 3 últimos']];
function setGoals(W) {
  for (const lg of Object.keys(LEAGUES)) {
    Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.rep - a.rep).forEach((c, i) => {
      const k = i + 1, pos = k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17;
      c.goal = { pos, t: GOALS.find(g => g[0] === pos)[1] };
    });
  }
}
// carreiras salvas antes destas novidades ganham os campos novos
function migrate(W) {
  if ((W.v || 1) >= 2) return W;
  for (const p of Object.values(W.players)) { if (!p.at) p.at = makeAt(p); if (p.ct == null) p.ct = irnd(1, 4); if (p.idle == null) p.idle = 0; }
  for (const c of Object.values(W.clubs)) { if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; }
  setGoals(W);
  W.v = 2;
  return W;
}
function addPlayer(W, o) {
  const id = 'p' + (W.nid++);
  const p = { id, n: o.n, pos: o.pos, age: o.age, ovr: o.ovr, pot: o.pot, cl: o.cl, fit: 100, mor: 70, inj: 0, sus: 0, yc: 0, g: 0, a: 0, apps: 0, rt: 0, yth: !!o.yth, nat: o.nat || '' };
  p.wage = wageOf(p);
  p.at = makeAt(p, seeded(hash(p.n + p.pos)));
  p.ct = o.ct || (o.yth ? 3 : irnd(1, 5)); p.idle = 0;
  W.players[id] = p;
  if (o.cl) { const c = W.clubs[o.cl]; (o.yth ? c.youth : c.squad).push(id); }
  return p;
}
// garoto da base: qualidade e potencial dependem do nível da academia
function youthPlayer(W, club, age) {
  const lg = club.lg, a = age || irnd(15, 18);
  const lvl = club.acad || 2;
  const pos = pick(['GOL', 'DEF', 'DEF', 'DEF', 'MEI', 'MEI', 'MEI', 'ATA', 'ATA']);
  const ovr = Math.round(rnd(40, 52) + lvl * 1.6 + (a - 15) * 2);
  const star = R() < 0.03 + lvl * 0.012;
  const pot = clamp(Math.round(ovr + rnd(12, 26) + lvl * 2 + (star ? rnd(8, 14) : 0)), ovr + 6, 95);
  return addPlayer(W, { n: pick(FIRST[lg]) + ' ' + pick(LAST[lg]), pos, age: a, ovr, pot, cl: club.id, yth: true });
}

// ---------- escalação automática (melhor time disponível para a formação) ----------
const avail = p => p && !p.inj && !p.sus;
function eff(p) { return p.ovr * (0.72 + 0.28 * p.fit / 100); }
function autoLineup(W, club) {
  const f = FORMS[club.tactic.form] || FORMS['4-3-3'];
  const need = { GOL: 1, DEF: f[0], MEI: f[1], ATA: f[2] };
  const pool = club.squad.map(id => W.players[id]).filter(avail).sort((a, b) => eff(b) - eff(a));
  const xi = [], used = new Set();
  for (const pos of ['GOL', 'DEF', 'MEI', 'ATA']) {
    for (const p of pool) { if (xi.filter(id => W.players[id].pos === pos).length >= need[pos]) break; if (p.pos === pos && !used.has(p.id)) { xi.push(p.id); used.add(p.id); } }
  }
  // faltou gente na posição: completa com o melhor que sobrou
  for (const p of pool) { if (xi.length >= 11) break; if (!used.has(p.id) && p.pos !== 'GOL') { xi.push(p.id); used.add(p.id); } }
  const rest = pool.filter(p => !used.has(p.id));
  const gk2 = rest.find(p => p.pos === 'GOL');
  const bench = [];
  if (gk2) bench.push(gk2.id);
  for (const p of rest) { if (bench.length >= 9) break; if (!bench.includes(p.id) && p.pos !== 'GOL') bench.push(p.id); }
  club.xi = xi; club.bench = bench;
}
// confere a escalação salva (alguém se machucou, foi vendido...) e conserta
function fixLineup(W, club) {
  const ok = id => club.squad.includes(id) && avail(W.players[id]);
  if (club.xi.length !== 11 || !club.xi.every(ok) || !club.xi.some(id => W.players[id].pos === 'GOL')) {
    const keep = club.xi.filter(ok);
    autoLineup(W, club);
    if (keep.length >= 9) { /* mantém o máximo possível do que o técnico escolheu */
      const xi = keep.slice(0, 11), used = new Set(xi);
      const lines = id => W.players[id].pos;
      for (const id of club.xi) { if (xi.length >= 11) break; if (!used.has(id)) { xi.push(id); used.add(id); } }
      if (xi.some(id => lines(id) === 'GOL')) club.xi = xi;
      club.bench = club.squad.filter(id => !club.xi.includes(id) && avail(W.players[id])).sort((a, b) => W.players[b].ovr - W.players[a].ovr).slice(0, 9);
    }
  } else club.bench = club.bench.filter(id => ok(id) && !club.xi.includes(id));
}

// ---------- calendário: turno e returno (método do círculo) ----------
function roundRobin(ids) {
  const t = ids.slice(); const n = t.length, rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const games = [];
    for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; games.push(r % 2 ? [b, a] : [a, b]); }
    rounds.push(games);
    t.splice(1, 0, t.pop());
  }
  return rounds.concat(rounds.map(g => g.map(([a, b]) => [b, a])));
}
function newSeasonFixtures(W) {
  for (const lg of Object.keys(LEAGUES)) {
    const ids = Object.values(W.clubs).filter(c => c.lg === lg).map(c => c.id).sort(() => R() - 0.5);
    W.fixtures[lg] = roundRobin(ids);
    W.results[lg] = W.fixtures[lg].map(r => r.map(() => null));
  }
}
const ROUNDS = 38;

// ---------- força de cada setor ----------
function sideStr(W, club, xi, sentOff, home) {
  const f = FORMS[club.tactic.form] || FORMS['4-3-3'];
  const lines = { GOL: [], DEF: [], MEI: [], ATA: [] };
  // cada um conta na linha em que foi escalado (ordem do XI segue GOL, DEF, MEI, ATA da formação)
  const slots = ['GOL', ...Array(f[0]).fill('DEF'), ...Array(f[1]).fill('MEI'), ...Array(f[2]).fill('ATA')];
  xi.forEach((id, k) => {
    if (sentOff.has(id)) return;
    const p = W.players[id], slot = slots[k] || p.pos;
    let v = p.ovr * (0.7 + 0.3 * p.fit / 100) * (0.96 + 0.08 * p.mor / 100);
    if (p.pos !== slot) v *= p.pos === 'GOL' || slot === 'GOL' ? 0.55 : 0.88;
    lines[slot].push(v);
  });
  const avg = (a, n) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 40) * Math.min(1, a.length / Math.max(1, n)) ** 0.6;
  let gk = avg(lines.GOL, 1), def = avg(lines.DEF, f[0]) * 0.75 + avg(lines.MEI, f[1]) * 0.25, mid = avg(lines.MEI, f[1]), atk = avg(lines.ATA, f[2]) * 0.65 + avg(lines.MEI, f[1]) * 0.35;
  const st = club.tactic.style;
  if (st === 'defensivo') { def *= 1.06; atk *= 0.93; }
  if (st === 'ofensivo') { atk *= 1.06; def *= 0.95; }
  if (st === 'posse') { mid *= 1.05; atk *= 0.98; }
  if (st === 'contra') { def *= 1.02; mid *= 0.96; }
  if (club.tactic.press) mid *= 1.04;
  const men = xi.filter(id => !sentOff.has(id)).length;
  if (men < 11) { const k = 1 - (11 - men) * 0.06; mid *= k; atk *= k; def *= k; }
  if (home) { gk += 1; def += 2; mid += 2; atk += 2; }
  return { gk, def, mid, atk };
}

// ---------- partida (um minuto por vez) ----------
function newMatch(W, lg, h, a) {
  const H = W.clubs[h], A = W.clubs[a];
  fixLineup(W, H); fixLineup(W, A);
  return { lg, h, a, min: 0, gh: 0, ga: 0, ev: [], hx: H.xi.slice(), ax: A.xi.slice(), hb: H.bench.slice(), ab: A.bench.slice(), subs: { h: 0, a: 0 }, off: [], yel: {}, st: { sh: [0, 0], ps: [0, 0], on: [0, 0] }, rt: {}, ball: { x: 0.5, y: 0.5, side: 0 }, done: false, att: 0, sub: [] };
}
function pickWeighted(W, ids, w) { const arr = ids.map(id => [id, Math.max(0.01, w(W.players[id]))]); let t = arr.reduce((s, x) => s + x[1], 0) * R(); for (const [id, v] of arr) { t -= v; if (t <= 0) return id; } return arr[0][0]; }
const rate = (M, id, d) => { M.rt[id] = (M.rt[id] == null ? 6.2 : M.rt[id]) + d; };
function stepMatch(W, M) {
  if (M.done) return;
  M.min++;
  const off = new Set(M.off);
  const H = W.clubs[M.h], A = W.clubs[M.a];
  const sh = sideStr(W, H, M.hx, off, true), sa = sideStr(W, A, M.ax, off, false);
  const pH = Math.pow(sh.mid, 3) / (Math.pow(sh.mid, 3) + Math.pow(sa.mid, 3));
  const home = R() < pH; const t = home ? 0 : 1;
  M.st.ps[t]++;
  const [AS, DS, XI, OXI, club, oclub] = home ? [sh, sa, M.hx, M.ax, H, A] : [sa, sh, M.ax, M.hx, A, H];
  const team = home ? 'h' : 'a';
  // bola no campinho 2D: avança para o gol de quem defende
  const dir = home ? 1 : -1;
  M.ball = { x: clamp(0.5 + dir * rnd(0.05, 0.32), 0.05, 0.95), y: rnd(0.15, 0.85), side: t };
  let chP = 0.098 * Math.pow(AS.atk / DS.def, 2.2);
  if (club.tactic.style === 'contra' && !home === (pH > 0.5)) chP *= 1.12;
  chP = clamp(chP, 0.035, 0.2);
  const onField = ids => ids.filter(id => !off.has(id));
  // notas mexem um pouco a cada lance (quem tem a bola cresce, quem é envolvido cai)
  { const mine = onField(XI), oth = onField(OXI); if (mine.length) rate(M, pick(mine), 0.05); if (oth.length && R() < 0.6) rate(M, pick(oth), -0.035); }
  if (R() < chP) {
    const shooters = onField(XI).filter(id => W.players[id].pos !== 'GOL');
    const sc = pickWeighted(W, shooters, p => (p.pos === 'ATA' ? 6 : p.pos === 'MEI' ? 2.6 : 0.6) * Math.pow(attr(p, 0) / 70, 4));
    const q = AS.atk / (AS.atk + DS.def);
    let gP = 0.3 * Math.pow(q / 0.5, 1.6) * (1 - (DS.gk - 70) / 110) * (0.82 + attr(W.players[sc], 0) / 450);
    gP = clamp(gP, 0.1, 0.55);
    M.st.sh[t]++;
    M.ball = { x: home ? 0.92 : 0.08, y: rnd(0.35, 0.65), side: t, shot: 1 };
    const gkId = onField(OXI).find(id => W.players[id].pos === 'GOL');
    if (R() < gP) {
      M.st.on[t]++;
      const assistants = shooters.filter(id => id !== sc);
      const as = R() < 0.72 && assistants.length ? pickWeighted(W, assistants, p => (p.pos === 'MEI' ? 4 : p.pos === 'ATA' ? 2.5 : 1) * Math.pow(p.ovr / 70, 3)) : null;
      if (home) M.gh++; else M.ga++;
      const ps = W.players[sc]; ps.g++; if (as) W.players[as].a++;
      rate(M, sc, 1.1); if (as) rate(M, as, 0.6); if (gkId) rate(M, gkId, -0.35);
      onField(OXI).filter(id => W.players[id].pos === 'DEF').forEach(id => rate(M, id, -0.12));
      M.ev.push({ m: M.min, t: 'gol', s: team, p: sc, as, txt: pick(['GOOOL', 'GOL', 'GOLAÇO']) });
      M.ball = { x: home ? 0.99 : 0.01, y: 0.5, side: t, goal: 1 };
    } else {
      const r = R(), out = r < 0.45 ? 'defesa' : r < 0.9 ? 'fora' : 'trave';
      if (out === 'defesa') { M.st.on[t]++; if (gkId) rate(M, gkId, 0.15); }
      M.ev.push({ m: M.min, t: out, s: team, p: sc });
    }
  }
  // cartões e lesões (para cada time)
  for (const [ids, tm] of [[M.hx, 'h'], [M.ax, 'a']]) {
    const live = onField(ids), cl = tm === 'h' ? H : A;
    if (R() < 0.021 * (cl.tactic.press ? 1.2 : 1)) {
      const id = pick(live.filter(x => W.players[x].pos !== 'GOL').length ? live.filter(x => W.players[x].pos !== 'GOL') : live);
      if (M.yel[id]) { M.off.push(id); off.add(id); W.players[id].sus = 1; W.players[id].justSus = 1; rate(M, id, -1.2); M.ev.push({ m: M.min, t: 'verm', s: tm, p: id, two: 1 }); }
      else { M.yel[id] = 1; W.players[id].yc++; rate(M, id, -0.2); M.ev.push({ m: M.min, t: 'amar', s: tm, p: id }); if (W.players[id].yc % 5 === 0) { W.players[id].sus = Math.max(W.players[id].sus, 1); W.players[id].justSus = 1; } }
    } else if (R() < 0.0007) {
      const id = pick(live); M.off.push(id); off.add(id); W.players[id].sus = 2; W.players[id].justSus = 1; rate(M, id, -1.5); M.ev.push({ m: M.min, t: 'verm', s: tm, p: id });
    }
    if (R() < 0.0022) {
      const id = pick(live); const p = W.players[id]; p.inj = irnd(1, 6); M.ev.push({ m: M.min, t: 'lesao', s: tm, p: id, r: p.inj });
      autoSub(W, M, tm, id, true);
    }
    // cansaço
    const drain = cl.tactic.press ? 0.15 : 0.115;
    live.forEach(id => { const p = W.players[id]; p.fit = Math.max(30, p.fit - drain * (p.age > 31 ? 1.15 : 1)); });
  }
  // substituições do computador (e de quem deixou no automático)
  for (const tm of ['h', 'a']) {
    const cl = W.clubs[tm === 'h' ? M.h : M.a];
    if (cl.mgr && !cl.autoSub) continue;
    if ([60, 70, 80].includes(M.min) && M.subs[tm] < 5) {
      const ids = tm === 'h' ? M.hx : M.ax;
      const tired = onField(ids).filter(id => W.players[id].pos !== 'GOL').sort((a, b) => W.players[a].fit - W.players[b].fit)[0];
      if (tired && W.players[tired].fit < 72) autoSub(W, M, tm, tired, false);
    }
  }
  if (M.min >= 90 + (M.extra || 0)) finishMatch(W, M);
  if (M.min === 90 && !M.extra) M.extra = irnd(1, 5);
}
function autoSub(W, M, tm, outId, forced) {
  const xi = tm === 'h' ? M.hx : M.ax, bench = tm === 'h' ? M.hb : M.ab;
  if (M.subs[tm] >= 5) return false;
  const po = W.players[outId].pos;
  const cand = bench.filter(id => avail(W.players[id]) && !M.sub.includes(id));
  const inId = cand.filter(id => W.players[id].pos === po).sort((a, b) => W.players[b].ovr - W.players[a].ovr)[0] || (po !== 'GOL' ? cand.filter(id => W.players[id].pos !== 'GOL').sort((a, b) => W.players[b].ovr - W.players[a].ovr)[0] : null);
  if (!inId) return false;
  return doSub(W, M, tm, outId, inId, forced);
}
function doSub(W, M, tm, outId, inId) {
  const xi = tm === 'h' ? M.hx : M.ax, bench = tm === 'h' ? M.hb : M.ab;
  const k = xi.indexOf(outId); if (k < 0 || M.off.includes(outId)) return false;
  if (!bench.includes(inId) || M.sub.includes(inId) || M.subs[tm] >= 5) return false;
  xi[k] = inId; bench.splice(bench.indexOf(inId), 1); bench.push(outId); M.sub.push(inId, outId); M.subs[tm]++;
  M.ev.push({ m: M.min, t: 'sub', s: tm, p: inId, o: outId });
  return true;
}
function finishMatch(W, M) {
  M.done = true;
  const H = W.clubs[M.h], A = W.clubs[M.a];
  const res = M.gh > M.ga ? 'h' : M.gh < M.ga ? 'a' : 'd';
  for (const [c, gf, ga, me] of [[H, M.gh, M.ga, 'h'], [A, M.ga, M.gh, 'a']]) {
    c.st.P++; c.st.GF += gf; c.st.GA += ga;
    const r = res === 'd' ? 'E' : res === me ? 'V' : 'D';
    if (r === 'V') { c.st.W++; c.st.Pts += 3; } else if (r === 'E') { c.st.D++; c.st.Pts += 1; } else c.st.L++;
    c.st.form.push(r); if (c.st.form.length > 5) c.st.form.shift();
    const played = [...(me === 'h' ? M.hx : M.ax), ...M.sub.filter(id => W.players[id].cl === c.id)];
    new Set(played).forEach(id => {
      const p = W.players[id]; if (!p) return;
      p.apps++; p.lastR = W.round;
      const rt = clamp((M.rt[id] == null ? 6.2 : M.rt[id]) + (r === 'V' ? 0.4 : r === 'D' ? -0.3 : 0) + (p.pos === 'DEF' || p.pos === 'GOL' ? (ga === 0 ? 0.5 : -0.15 * ga) : 0), 3, 10);
      p.rt += rt; p.last = Math.round(rt * 10) / 10;
      p.mor = clamp(p.mor + (r === 'V' ? 6 : r === 'D' ? -5 : 1), 10, 100);
    });
  }
}

// ---------- entre as rodadas: recuperação, lesões, evolução ----------
function afterRound(W) {
  for (const p of Object.values(W.players)) {
    if (!p.cl) continue;
    const c = W.clubs[p.cl];
    p.fit = Math.min(100, p.fit + 16 + (c.train || 2) * 2);
    if (p.inj > 0) p.inj--;
    else if (p.sus > 0) { if (p.justSus) p.justSus = 0; else p.sus--; }
    // evolução: jovem com potencial cresce (mais se joga e se o CT é bom); veterano cai devagar
    const tf = (0.7 + (c.train || 2) * 0.15) * (p.loan ? 1.35 : 1);
    p.idle = p.lastR === W.round ? 0 : (p.idle || 0) + 1;
    if (p.wo) p.mor = Math.max(10, p.mor - 1);
    if (p.age <= 24 && p.pot > p.ovr) p.ovr = Math.min(p.pot, p.ovr + (p.pot - p.ovr) * 0.011 * tf * (p.yth ? 0.8 : 1) * (p.apps > 0 ? 1.3 : 1));
    else if (p.age >= 31) p.ovr = Math.max(40, p.ovr - 0.012 * (p.age - 29) * R());
    p.mor = clamp(p.mor + (p.mor < 65 ? 1 : p.mor > 75 ? -1 : 0), 10, 100);
  }
}

// ---------- dinheiro da rodada ----------
function roundMoney(W, club, homeGame) {
  const L = LEAGUES[club.lg], m = { bil: 0, tv: 0, pat: 0, sal: 0, man: 0 };
  if (homeGame) {
    const formB = club.st.form.filter(x => x === 'V').length * 0.025;
    const priceK = (club.ticket - L.ticket) / L.ticket;
    const demand = clamp(0.6 + club.rep / 260 + formB - priceK * 0.65, 0.2, 1);
    const att = Math.round(club.cap * demand);
    m.pub = att; m.bil = att * club.ticket;
  }
  m.tv = Math.round(L.tv * Math.pow(club.rep / 85, 2) * 1e6);
  m.pat = Math.round(1.2e6 * Math.pow(club.rep / 80, 3));
  m.sal = club.squad.reduce((s, id) => s + (W.players[id] ? W.players[id].wage : 0), 0) + club.youth.length * 1500;
  m.man = Math.round(club.cap * 3 + 0.8e6 * Math.pow(club.rep / 80, 2));
  const net = m.bil + m.tv + m.pat - m.sal - m.man;
  club.cash += net; club.fin.last = { ...m, net };
  club.fin.season.in += m.bil + m.tv + m.pat; club.fin.season.out += m.sal + m.man;
  // obra no estádio
  if (club.build) { club.build.left--; if (club.build.left <= 0) { club.cap += club.build.seats; W.news.unshift({ r: W.round, t: `🏟️ ${club.name} inaugurou ${club.build.seats.toLocaleString('pt-BR')} lugares novos (agora ${club.cap.toLocaleString('pt-BR')}).` }); club.build = null; } }
}

// ---------- satisfação da diretoria e da torcida (0 a 100) ----------
function moodRound(W, c, gf, ga, pos) {
  const r = gf > ga ? 1 : gf < ga ? -1 : 0;
  c.fans = clamp(c.fans + (r > 0 ? 4 : r < 0 ? -4 : 0) + (gf >= 3 ? 1.5 : 0) - (ga - gf >= 3 ? 4 : 0) + (55 - c.fans) * 0.03 - (c.ticket > LEAGUES[c.lg].ticket * 1.6 ? 1 : 0), 0, 100);
  let b = (r > 0 ? 1 : r < 0 ? -1.2 : 0) + (55 - c.board) * 0.02 + (c.fans - 50) * 0.02;
  if (W.round >= 5 && c.goal) b += clamp((c.goal.pos - pos) * 0.35, -2.5, 2);
  if (c.cash < 0) b -= 2;
  c.board = clamp(c.board + b, 0, 100);
}

// ---------- tabela ----------
function standings(W, lg) {
  return Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.st.Pts - a.st.Pts || (b.st.GF - b.st.GA) - (a.st.GF - a.st.GA) || b.st.GF - a.st.GF || a.name.localeCompare(b.name));
}

// ---------- virada de temporada ----------
const PRIZE = [60, 50, 42, 36, 30, 26, 22, 19, 16, 14, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2];
function newSeason(W) {
  const summary = { season: W.season, lgs: {} };
  for (const lg of Object.keys(LEAGUES)) {
    const tab = standings(W, lg);
    const top = Object.values(W.players).filter(p => p.cl && W.clubs[p.cl].lg === lg).sort((a, b) => b.g - a.g)[0];
    const ps = Object.values(W.players).filter(p => p.cl && W.clubs[p.cl].lg === lg && p.apps);
    const best = (f, min) => ps.filter(f).filter(p => p.apps >= min).sort((a, b) => b.rt / b.apps - a.rt / a.apps)[0] || ps.filter(f).sort((a, b) => b.rt / b.apps - a.rt / a.apps)[0];
    const cr = best(() => true, 15), rv = best(p => p.age <= 21, 8);
    const aw = p => (p ? { n: p.n, cl: p.cl, v: Math.round(p.rt / p.apps * 100) / 100, id: p.id } : null);
    summary.lgs[lg] = { champ: tab[0].id, champName: tab[0].name, table: tab.map(c => [c.id, c.st.Pts]), top: top ? { n: top.n, g: top.g, cl: top.cl } : null,
      awards: { craque: aw(cr), art: top ? { n: top.n, cl: top.cl, v: top.g, id: top.id } : null, rev: aw(rv) } };
    summary.goals = summary.goals || {};
    tab.forEach((c, k) => {
      const pos = k + 1, met = !!c.goal && pos <= c.goal.pos;
      summary.goals[c.id] = { pos, goal: c.goal ? c.goal.t : '', gpos: c.goal ? c.goal.pos : 20, met, bonus: met ? Math.round((lg === 'pl' ? 12 : 8) * (c.goal.pos <= 4 ? 1.5 : 1) * 1e6) : 0 };
      if (met) c.cash += summary.goals[c.id].bonus;
      c.board = clamp(c.board + (met ? 18 : pos - (c.goal ? c.goal.pos : 20) >= 5 ? -35 : -22), 0, 100);
      c.fans = clamp(c.fans + (met ? 10 : -8) + (pos === 1 ? 15 : 0), 0, 100);
    });
    tab.forEach((c, k) => { const pr = PRIZE[k] * (lg === 'pl' ? 1.3 : 1) * 1e6; c.cash += pr; c.rep = clamp(c.rep + (10 - k) * 0.25, 40, 99); });
  }
  W.hist.unshift(summary);
  // emprestados voltam para casa
  summary.back = [];
  for (const p of Object.values(W.players)) {
    if (!p.loan || !p.cl) continue;
    const from = W.clubs[p.loan.from], cur = W.clubs[p.cl];
    cur.squad = cur.squad.filter(x => x !== p.id); cur.xi = cur.xi.filter(x => x !== p.id); cur.bench = cur.bench.filter(x => x !== p.id);
    if (from) { from.squad.push(p.id); p.cl = from.id; summary.back.push([p.id, from.id]); }
    delete p.loan;
  }
  // contratos: menos uma temporada; quem chega a zero sai (no computador, a maioria renova)
  summary.free = [];
  for (const p of Object.values(W.players)) {
    if (!p.cl || p.yth) continue;
    p.ct = (p.ct || 1) - 1;
    if (p.ct > 0) continue;
    const c = W.clubs[p.cl];
    if (!c.mgr && R() < 0.75) { p.ct = irnd(1, 4); continue; }
    const dest = Object.values(W.clubs).filter(b => !b.mgr && b.id !== c.id && b.squad.length < 30 && Math.abs(b.rep - p.ovr) < 12).sort(() => R() - 0.5)[0];
    if (!dest) { p.ct = 1; continue; }
    c.squad = c.squad.filter(x => x !== p.id); c.xi = c.xi.filter(x => x !== p.id); c.bench = c.bench.filter(x => x !== p.id);
    dest.squad.push(p.id); p.cl = dest.id; p.ct = irnd(2, 4); p.wo = false; p.mor = 70;
    if (c.mgr) summary.free.push([p.id, c.id, dest.id]);
  }
  const retired = [];
  for (const p of Object.values(W.players)) {
    if (!p.cl) continue;
    p.age++; p.g = 0; p.a = 0; p.apps = 0; p.rt = 0; p.yc = 0; p.sus = 0;
    p.pot = Math.max(p.ovr, p.age > 24 ? Math.round(p.ovr) : p.pot);
    p.wage = Math.max(p.wage, Math.round(wageOf(p) * 0.8));
    if ((p.age >= 35 && R() < 0.5) || (p.age >= 33 && p.ovr < 64 && R() < 0.5) || p.age >= 39) retired.push(p);
  }
  for (const p of retired) { const c = W.clubs[p.cl]; c.squad = c.squad.filter(id => id !== p.id); c.youth = c.youth.filter(id => id !== p.id); p.cl = null; p.ret = W.season; }
  if (retired.length) W.news.unshift({ r: 0, t: `👋 ${retired.length} jogadores se aposentaram, entre eles ${retired.sort((a, b) => b.ovr - a.ovr).slice(0, 3).map(p => p.n).join(', ')}.` });
  for (const c of Object.values(W.clubs)) {
    c.st = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] };
    c.fin.season = { in: 0, out: 0 };
    // base nova: 3 + nível da academia
    for (let i = 0; i < 2 + Math.ceil(c.acad / 2); i++) youthPlayer(W, c, 15);
    // garotos com 19 sobem sozinhos no clube do computador; no humano ficam esperando a decisão
    c.youth.slice().forEach(id => { const p = W.players[id]; if (p.age >= 19 && !c.mgr) promote(W, c, id); });
    // clube do computador completa o elenco
    if (!c.mgr) aiFill(W, c);
    autoLineup(W, c);
  }
  W.season++; W.round = 0;
  setGoals(W);
  newSeasonFixtures(W);
  W.news.unshift({ r: 0, t: `🏆 Temporada ${summary.season}/${String(summary.season + 1).slice(2)}: ${summary.lgs.pl.champName} campeão da Premier League e ${summary.lgs.sa.champName} campeão da Serie A!` });
  // limpa aposentados antigos da memória
  for (const [id, p] of Object.entries(W.players)) if (!p.cl && p.ret && p.ret < W.season - 2) delete W.players[id];
  return summary;
}
function promote(W, c, id) {
  const p = W.players[id]; if (!p || !c.youth.includes(id)) return false;
  c.youth = c.youth.filter(x => x !== id); c.squad.push(id); p.yth = false; p.wage = wageOf(p); p.ct = Math.max(p.ct || 0, 3);
  return true;
}
// clube do computador repõe posições com gente livre (gerada) quando o elenco fica curto
function aiFill(W, c) {
  const need = { GOL: 3, DEF: 7, MEI: 7, ATA: 4 };
  for (const pos of Object.keys(need)) {
    let have = c.squad.filter(id => W.players[id].pos === pos).length;
    while (have < need[pos]) {
      const yp = c.youth.map(id => W.players[id]).filter(p => p.pos === pos && p.age >= 17).sort((a, b) => b.ovr - a.ovr)[0];
      if (yp) promote(W, c, yp.id);
      else addPlayer(W, { n: pick(FIRST[c.lg]) + ' ' + pick(LAST[c.lg]), pos, age: irnd(22, 31), ovr: Math.round(45 + c.rep * 0.28 + rnd(-3, 2)), pot: 0, cl: c.id, nat: '' }).pot = 0;
      have++;
    }
  }
  c.squad.forEach(id => { const p = W.players[id]; if (p.pot < p.ovr) p.pot = p.ovr; });
}

// ---------- mercado ----------
function askPrice(W, p) {
  const c = W.clubs[p.cl]; if (!c) return valueOf(p);
  const key = c.xi.includes(p.id) ? 0.35 : 0.1;
  return Math.round(valueOf(p) * (1.12 + key + (c.rep > 85 ? 0.1 : 0)) / 50000) * 50000;
}
function canSell(W, c, p) {
  const left = c.squad.filter(id => id !== p.id);
  if (left.length < 16) return 'O clube vendedor ficaria com menos de 16 jogadores.';
  if (p.pos === 'GOL' && left.filter(id => W.players[id].pos === 'GOL').length < 2) return 'Eles não vendem: ficariam sem goleiro reserva.';
  return null;
}
function transfer(W, p, to, fee) {
  const from = W.clubs[p.cl], dest = W.clubs[to];
  from.squad = from.squad.filter(id => id !== p.id); from.xi = from.xi.filter(id => id !== p.id); from.bench = from.bench.filter(id => id !== p.id);
  from.cash += fee; dest.cash -= fee;
  p.cl = to; dest.squad.push(p.id); p.wage = Math.max(wageOf(p), Math.round(p.wage * 1.1)); p.mor = 75;
  if (!from.mgr) { aiFill(W, from); autoLineup(W, from); }
}

module.exports = { AT, attr, attrs, makeAt, migrate, setGoals, moodRound, windowOpen, lastDay, nextWindow, LEAGUES, FORMS, STYLES, ROUNDS, valueOf, wageOf, newWorld, autoLineup, fixLineup, newMatch, stepMatch, doSub, autoSub, afterRound, roundMoney, standings, newSeason, promote, youthPlayer, askPrice, canSell, transfer, aiFill, clamp };
