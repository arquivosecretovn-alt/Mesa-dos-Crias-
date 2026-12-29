// Bots: jogadores do computador para quem quer jogar sozinho (ou completar a mesa).
// Eles ficam sentados como qualquer jogador e o servidor joga por eles na vez deles.
const crypto = require('crypto');
const { bestHand, compare } = require('./handEval');
const { Chess } = require('./chesslib');
const SCALE = Number(process.env.TIME_SCALE || 1);
const { Worker } = require('worker_threads');
const path = require('path');

const NAMES = ['Robozinho', 'Tia Robô', 'Bot Zé', 'R2-Cria', 'Botafogo', 'Roboteco', 'Maria Bit', 'Chip', 'Bip Bop', 'Dona Lógica', 'Seu Algoritmo', 'Ciborgue'];
const isBot = p => !!(p && p.bot);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
// nível dos bots da mesa: 1 fácil, 2 médio, 3 difícil
const LEVELS = { facil: 1, medio: 2, dificil: 3 };
const lvl = (t, i) => LEVELS[(i != null && t.seats && t.seats[i] && t.seats[i].botLevel) || (t && t.botLevel)] || 2;

function makeBot(table) {
  const used = new Set(table.seats.filter(Boolean).map(p => p.name));
  const name = '🤖 ' + (NAMES.filter(n => !used.has('🤖 ' + n))[0] || 'Bot ' + crypto.randomInt(100));
  const token = 'bot:' + crypto.randomBytes(12).toString('hex');
  return { token, pid: 'bot' + crypto.randomBytes(5).toString('hex').slice(0, 9), name, bot: true };
}

// avatar de robô desenhado na hora (cor muda por bot)
function botAvatarSVG(pid) {
  const h = parseInt(crypto.createHash('md5').update(pid).digest('hex').slice(0, 6), 16) % 360;
  const c1 = `hsl(${h},70%,58%)`, c2 = `hsl(${(h + 40) % 360},65%,32%)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="100" height="100" fill="url(#g)"/><line x1="50" y1="14" x2="50" y2="26" stroke="#e8eef7" stroke-width="4"/><circle cx="50" cy="12" r="5" fill="#ffd36b"/>
<rect x="22" y="26" width="56" height="46" rx="14" fill="#e8eef7"/><rect x="29" y="35" width="42" height="22" rx="10" fill="#1d2433"/>
<circle cx="40" cy="46" r="6" fill="#5fe3ff"/><circle cx="60" cy="46" r="6" fill="#5fe3ff"/><circle cx="41.5" cy="44.5" r="2" fill="#fff"/><circle cx="61.5" cy="44.5" r="2" fill="#fff"/>
<rect x="38" y="62" width="24" height="4" rx="2" fill="#9aa6b8"/><rect x="14" y="40" width="8" height="16" rx="3" fill="#cfd8e6"/><rect x="78" y="40" width="8" height="16" rx="3" fill="#cfd8e6"/>
<rect x="30" y="76" width="40" height="24" rx="8" fill="#e8eef7"/></svg>`;
}

// ---------------------------------------------------------------- poker
const RANKS = '23456789TJQKA';
function equity(hole, board, opponents, sims = 220) {
  const used = new Set([...hole, ...board]);
  const deck = [];
  for (const s of 'shdc') for (const r of RANKS) { const c = r + s; if (!used.has(c)) deck.push(c); }
  let win = 0;
  for (let n = 0; n < sims; n++) {
    // embaralha parcialmente o necessário
    const need = 5 - board.length + opponents * 2;
    for (let k = 0; k < need; k++) { const j = k + Math.floor(Math.random() * (deck.length - k)); [deck[k], deck[j]] = [deck[j], deck[k]]; }
    const full = board.concat(deck.slice(0, 5 - board.length));
    const mine = bestHand(hole.concat(full)).score;
    let best = 1, tie = 0;
    for (let o = 0; o < opponents; o++) {
      const off = 5 - board.length + o * 2;
      const sc = bestHand([deck[off], deck[off + 1]].concat(full)).score;
      const c = compare(mine, sc);
      if (c < 0) { best = 0; break; }
      if (c === 0) tie++;
    }
    if (best) win += tie ? 1 / (tie + 1) : 1;
  }
  return win / sims;
}

// projetos (flush/sequência) e quem foi o último a aumentar no pré-flop: base para blefes com sentido
function pokerDraw(cards, board) {
  if (!board || board.length < 3 || board.length > 4) return 0;
  const all = [...cards, ...board], RK = '23456789TJQKA';
  const suit = {}; all.forEach(c => { suit[c[1]] = (suit[c[1]] || 0) + 1; });
  const fd = Object.entries(suit).some(([su, n]) => n === 4 && cards.some(c => c[1] === su));
  const vals = [...new Set(all.map(c => RK.indexOf(c[0]) + 2))]; if (vals.includes(14)) vals.push(1);
  let sd = false;
  for (let lo = 1; lo <= 10; lo++) { const n = vals.filter(v => v >= lo && v < lo + 5).length; if (n === 4) sd = true; }
  return (fd ? 2 : 0) + (sd ? 1 : 0);
}
function pokerAggressor(t) {
  const H = t.hist; if (!H) return -1;
  const pre = H.steps.filter(x => x.st === 'preflop' && (x.t === 'raise' || x.t === 'bet' || x.t === 'allin'));
  return pre.length ? pre[pre.length - 1].seat : -1;
}
function pokerMove(t, i) {
  const p = t.seats[i];
  const L = t.legal(p);
  const opp = t.seats.filter((q, k) => q && k !== i && q.inHand && !q.folded).length;
  const lv = lvl(t, i);
  const sims = (t.board && t.board.length ? 200 : opp > 4 ? 110 : 160) * (lv === 3 ? 2 : lv === 1 ? 0.35 : 1);
  // fácil enxerga a mão com "erro" (avalia mal), difícil avalia bem
  const e = Math.max(0, Math.min(1, equity(p.cards, t.board || [], Math.max(1, opp), Math.round(sims)) + (lv === 1 ? (Math.random() - 0.5) * 0.3 : 0)));
  const pot = (t.pot || 0) + t.seats.reduce((a, q) => a + (q ? q.bet : 0), 0);
  const odds = L.toCall / Math.max(1, pot + L.toCall);
  const raiseTo = frac => {
    const want = t.currentBet + Math.max(t.minRaise || t.bb, Math.round(pot * frac / (t.bb || 1)) * (t.bb || 1));
    return Math.max(L.minRaiseTo, Math.min(L.maxRaiseTo, want));
  };
  const r = Math.random();
  if (lv === 1) {
    // fácil: paga quase tudo, quase nunca aumenta, não blefa
    if (e > 0.8 && L.canRaise && r < 0.5) return ['raise', raiseTo(0.5)];
    if (L.canCheck) return ['check'];
    if (e > odds - 0.08 || r < 0.35 || L.toCall <= (t.bb || 1) * 2) return ['call'];
    return ['fold'];
  }
  const B = t.board || [], street = B.length, draw = pokerDraw(p.cards, B), aggr = pokerAggressor(t) === i;
  const bluffy = lv === 3 ? 1 : 0.7;
  // continuação: quem aumentou no pré-flop aposta no flop quando passam até ele (poucos na mão)
  if (street === 3 && aggr && L.canCheck && L.canRaise && opp <= 2 && r < 0.62 * bluffy) return ['raise', raiseTo(r < 0.3 ? 0.33 : 0.55)];
  // semi-blefe com projeto de flush/sequência
  if (draw && street <= 4 && L.canRaise && r < (draw >= 2 ? 0.38 : 0.25) * bluffy && (L.canCheck || L.toCall < p.stack * 0.15)) return ['raise', raiseTo(0.6)];
  // projeto pagando aposta com preço implícito
  if (draw && !L.canCheck && L.toCall < p.stack * 0.2 && e + (draw >= 2 ? 0.14 : 0.08) >= odds) return ['call'];
  // river: blefe quando o projeto não fechou, contra 1 só, e passaram até ele
  if (street === 5 && L.canCheck && L.canRaise && opp === 1 && e < 0.35 && r < 0.2 * bluffy) return ['raise', raiseTo(0.7)];
  if (lv === 3) {
    // difícil: aposta por valor, semi-blefa com projeto e paga só com preço
    const late = (t.board || []).length >= 3;
    if (e > 0.78 && L.canRaise) return e > 0.9 && r < 0.3 ? ['allin'] : ['raise', raiseTo(r < 0.5 ? 0.7 : 1)];
    if (e > 0.6 && L.canRaise && r < 0.6) return ['raise', raiseTo(0.55)];
    if (L.canCheck) {
      if (L.canRaise && late && opp <= 2 && r < 0.18) return ['raise', raiseTo(0.6)]; // blefe com poucos na mão
      if (L.canRaise && e > 0.45 && r < 0.2) return ['raise', raiseTo(0.45)];
      return ['check'];
    }
    if (e >= odds + 0.02) return ['call'];
    if (L.toCall <= (t.bb || 1) && e > 0.22) return ['call'];
    return ['fold'];
  }
  const strong = e > 0.72;
  if (strong && L.canRaise) {
    if (e > 0.85 && r < 0.25) return ['allin'];
    return ['raise', raiseTo(r < 0.5 ? 0.75 : 1)];
  }
  if (e > 0.55 && L.canRaise && r < 0.45) return ['raise', raiseTo(0.6)];
  if (L.canCheck) {
    if (L.canRaise && r < 0.1) return ['raise', raiseTo(0.5)]; // blefe de vez em quando
    return ['check'];
  }
  if (e >= odds + 0.04 || (L.toCall <= (t.bb || 1) && e > 0.25)) return ['call'];
  if (r < 0.04 && L.toCall < p.stack * 0.1) return ['call'];
  return ['fold'];
}

// ---------------------------------------------------------------- sueca
const S_ORDER = '23456QJK7A';
const S_VAL = { A: 11, 7: 10, K: 4, J: 3, Q: 2 };
const sStr = c => S_ORDER.indexOf(c[0]);
const sPts = c => S_VAL[c[0]] || 0;
function sWinner(trick, trump) {
  let w = trick[0];
  for (const x of trick.slice(1)) {
    if (x.card[1] === trump && w.card[1] !== trump) w = x;
    else if (x.card[1] === w.card[1] && sStr(x.card) > sStr(w.card)) w = x;
  }
  return w;
}
function suecaMove(t, i) {
  const legal = t.legal(i);
  const lv = lvl(t, i);
  if (Math.random() < (lv === 1 ? 0.5 : lv === 2 ? 0.08 : 0)) return pick(legal);
  const trump = t.trump[1];
  const trick = t.trick;
  const cheap = arr => [...arr].sort((a, b) => sPts(a) - sPts(b) || sStr(a) - sStr(b) || (a[1] === trump) - (b[1] === trump))[0];
  if (!trick.length) {
    // sai com ás de naipe que não é trunfo, senão com a carta mais barata
    const aces = legal.filter(c => c[0] === 'A' && c[1] !== trump);
    if (aces.length && (lv === 3 || Math.random() < 0.8)) return pick(aces);
    // difícil: com muitos trunfos, puxa os trunfos dos outros
    const trumps = legal.filter(c => c[1] === trump);
    if (lv === 3 && trumps.length >= 4) return trumps.sort((a, b) => sStr(b) - sStr(a))[0];
    const nonTrump = legal.filter(c => c[1] !== trump);
    return cheap(nonTrump.length ? nonTrump : legal);
  }
  const w = sWinner(trick, trump);
  const partnerWins = w.seat % 2 === i % 2;
  const last = trick.length === 3;
  const pts = trick.reduce((a, x) => a + sPts(x.card), 0);
  const winners = legal.filter(c => sWinner([...trick, { seat: i, card: c }], trump).seat === i);
  if (partnerWins && (last || sStr(w.card) >= S_ORDER.indexOf('7') || w.card[1] === trump)) {
    // parceiro ganhando: carrega pontos (sem gastar trunfo)
    const give = legal.filter(c => c[1] !== trump).sort((a, b) => sPts(b) - sPts(a));
    if (give.length && sPts(give[0]) > 0) return give[0];
    return cheap(legal);
  }
  if (winners.length && (pts > 0 || last || Math.random() < 0.5)) {
    // ganha com a carta mais fraca que ganha
    return [...winners].sort((a, b) => (a[1] === trump) - (b[1] === trump) || sStr(a) - sStr(b))[0];
  }
  return cheap(legal);
}

// ---------------------------------------------------------------- uno
const UCOLORS = ['r', 'y', 'g', 'b'];
function unoMove(t, i) {
  const p = t.seats[i];
  const legal = t.legal(i).map(id => p.hand.find(k => k.id === id));
  const bestColor = () => {
    const cnt = { r: 0, y: 0, g: 0, b: 0 };
    p.hand.forEach(k => { if (cnt[k.c] !== undefined) cnt[k.c]++; });
    return UCOLORS.slice().sort((a, b) => cnt[b] - cnt[a])[0];
  };
  if (t.drawn != null) {
    const k = legal[0];
    return k ? ['play', [k.id], k.c === 'w' ? bestColor() : undefined] : ['pass'];
  }
  if (!legal.length) return ['draw'];
  const lv = lvl(t, i);
  if (lv === 1 && t.pending <= 0 && Math.random() < 0.6) { const k = pick(legal); return ['play', [k.id], k.c === 'w' ? pick(UCOLORS) : undefined]; }
  if (t.pending > 0) { const k = legal.find(x => x.v === 'D') || legal[0]; return ['play', [k.id], k.c === 'w' ? bestColor() : undefined]; }
  const nxt = t.next(i);
  const nxtCards = t.seats[nxt] ? t.seats[nxt].hand.length : 7;
  const score = k => {
    let s = 0;
    if (k.c === 'w') s -= 30;                    // guarda os curingas
    if ('SRD'.includes(k.v)) s += nxtCards <= 2 ? 25 : 6;
    if (/^[0-9]$/.test(k.v)) s += 5 + p.hand.filter(x => x.v === k.v).length * 4;
    s += p.hand.filter(x => x.c === k.c).length * 2;
    return s + Math.random() * (lv === 3 ? 1 : 6);
  };
  const k = legal.sort((a, b) => score(b) - score(a))[0];
  if (k.c === 'w') return ['play', [k.id], bestColor()];
  const ids = [k.id];
  if (/^[0-9]$/.test(k.v)) {
    // descarta junto as outras cartas do mesmo número (a da cor mais comum por último)
    const same = p.hand.filter(x => x.id !== k.id && x.v === k.v);
    ids.push(...same.map(x => x.id));
  }
  return ['play', ids];
}

// ---------------------------------------------------------------- xadrez
const PV = { p: 100, n: 310, b: 330, r: 500, q: 900, k: 0 };
function evalBoard(ch) {
  let s = 0;
  const b = ch.board();
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const x = b[r][f];
    if (!x) continue;
    let v = PV[x.type];
    // centro e avanço
    const cd = Math.abs(3.5 - f) + Math.abs(3.5 - r);
    if (x.type === 'n' || x.type === 'b') v += 14 - cd * 4;
    if (x.type === 'p') v += (x.color === 'w' ? 6 - r : r - 1) * 6 - (Math.abs(3.5 - f) < 1 ? 0 : 4);
    if (x.type === 'q') v += 4 - cd;
    s += x.color === 'w' ? v : -v;
  }
  return s;
}
function chessBest(fen, ms = 900, maxDepth = 4, noise = 8, withScore = false) {
  const ch = new Chess(fen);
  const me = ch.turn();
  const sign = me === 'w' ? 1 : -1;
  const t0 = Date.now();
  let aborted = false;
  const order = ms2 => ms2.sort((a, b) => (b.captured ? PV[b.captured] * 10 - PV[b.piece] : 0) - (a.captured ? PV[a.captured] * 10 - PV[a.piece] : 0) + (b.promotion ? 800 : 0) - (a.promotion ? 800 : 0));
  function search(depth, alpha, beta) {
    if (Date.now() - t0 > ms) { aborted = true; return 0; }
    if (ch.isCheckmate()) return -100000 - depth;
    if (ch.isDraw() || ch.isStalemate()) return 0;
    if (depth === 0) return (ch.turn() === 'w' ? 1 : -1) * evalBoard(ch);
    let best = -Infinity;
    for (const m of order(ch.moves({ verbose: true }))) {
      ch.move(m);
      const v = -search(depth - 1, -beta, -alpha);
      ch.undo();
      if (aborted) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  let bestMove = null, bestScore = 0;
  const root = order(ch.moves({ verbose: true }));
  if (!root.length) return null;
  for (let depth = 1; depth <= maxDepth; depth++) {
    let bm = null, bv = -Infinity;
    const list = bestMove ? [bestMove, ...root.filter(m => m.san !== bestMove.san)] : root;
    for (const m of list) {
      ch.move(m);
      const v = -search(depth - 1, -Infinity, -bv) + Math.random() * noise;
      ch.undo();
      if (aborted) break;
      if (v > bv) { bv = v; bm = m; }
    }
    if (aborted) break;
    bestMove = bm; bestScore = bv;
  }
  void sign;
  if (withScore) return { move: bestMove || root[0], score: bestScore };
  return bestMove || root[0];
}

let worker = null, reqId = 0;
const waiting = new Map();
function think(fen, ms, maxDepth = 4, noise = 8) {
  return new Promise(res => {
    try {
      if (!worker) {
        worker = new Worker(path.join(__dirname, 'chess-worker.js'));
        worker.on('message', ({ id, move }) => { const r = waiting.get(id); waiting.delete(id); if (r) r(move); });
        worker.on('error', e => { console.error('[bot] worker', e); worker = null; for (const r of waiting.values()) r(null); waiting.clear(); });
        worker.unref();
      }
      const id = ++reqId;
      waiting.set(id, res);
      worker.postMessage({ id, fen, ms, maxDepth, noise });
      setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); res(chessBest(fen, 150, maxDepth, noise)); } }, ms + 3000);
    } catch (e) { res(chessBest(fen, 300, maxDepth, noise)); }
  });
}

// ---------------------------------------------------------------- conquista
function warPower(t, s, enemyNb) {
  const P = t.ps[s];
  if (t.versao !== 'mitologico' || !P.power || P.powerUsed || t._botNoPower || t.round < 2) return null;
  const own = t.own, arm = t.arm;
  const mine = own.map((o, i) => (o === s ? i : -1)).filter(i => i >= 0);
  const front = mine.filter(i => enemyNb(i).length);
  const k = P.power;
  if (k === 'hades' && t.stage === 'reinforce' && front.length) return ['power', { t: front.sort((a, b) => arm[b] - arm[a])[0] }];
  if (t.stage !== 'attack') {
    if (k === 'atena' && t.stage === 'fortify' && t.round >= 3) return ['power', {}];
    if (k === 'hermes' && t.stage === 'fortify' && mine.some(i => !enemyNb(i).length && arm[i] >= 5)) return ['power', {}];
    return null;
  }
  if (k === 'zeus') {
    const tg = [...new Set(front.flatMap(enemyNb))].filter(j => arm[j] >= 4).sort((a, b) => arm[b] - arm[a])[0];
    if (tg != null) return ['power', { t: tg }];
  }
  if (k === 'poseidon') {
    const best = front.map(i => ({ i, v: enemyNb(i).filter(j => arm[j] > 1).length })).sort((a, b) => b.v - a.v)[0];
    if (best && best.v >= 2) return ['power', { t: best.i }];
  }
  if (k === 'ares' && front.some(i => arm[i] >= 6)) return ['power', {}];
  return null;
}

// ---------- Impérios: bots usando as cartas ----------
const { CARDS: ICARDS } = require('./imperios-cards');
function impFront(t, s) {
  const own = t.own, arm = t.arm, A = t.M.ADJ;
  const mine = own.map((o, i) => (o === s ? i : -1)).filter(i => i >= 0);
  const threat = i => A[i].filter(j => own[j] !== s).reduce((a, j) => a + arm[j], 0) - arm[i];
  const front = mine.filter(i => A[i].some(j => own[j] !== s));
  return { mine, front: front.sort((x, y) => threat(y) - threat(x)), threat };
}
function impBotTurn(t, s) {
  const I = t.ps[s].imp;
  if (!I || t._impSkip === t.handId + ':' + t.round + ':' + s) return null;
  const actLeft = I.actions < (t.impRules().actions || 2);
  const S = t.impSt;
  const own = t.own, arm = t.arm, A = t.M.ADJ;
  const { mine, front } = impFront(t, s);
  const cost = h => t.impCost(s, ICARDS[h.id]);
  const can = h => cost(h) <= I.gold;
  const hand = I.hand.slice();
  const play = (h, d = {}) => ['card', { u: h.u, ...d }];
  // recursos primeiro
  const res = hand.find(h => ICARDS[h.id].fx === 'gold' && (!ICARDS[h.id].p.sac || hand.filter(x => ICARDS[x.id].tipo === 'exercito').length > 1));
  if (res) return play(res);
  if (I.civ === 'astecas' && !I.sacUsed && I.gold < 2) { const arms = hand.filter(h => ICARDS[h.id].tipo === 'exercito').sort((x, y) => ICARDS[x.id].pw - ICARDS[y.id].pw); if (arms.length >= 3) return ['sac', { u: arms[0].u }]; }
  const attackable = mine.some(i => arm[i] >= 4 && A[i].some(j => own[j] !== s && arm[j] * 1.6 < arm[i]));
  // postura: ataca se tiver boas chances; defende se estiver cercado e fraco
  if (t.stage === 'reinforce' && t._impStance !== t.handId + ':' + t.round + ':' + s) {
    t._impStance = t.handId + ':' + t.round + ':' + s;
    const strong = mine.filter(i => arm[i] >= 5 && A[i].some(j => own[j] !== s && arm[j] * 2 <= arm[i])).length;
    const danger = front.filter(i => A[i].some(j => own[j] !== s && arm[j] >= arm[i] * 2)).length;
    const v = strong >= 2 ? 'atk' : danger >= Math.max(2, front.length / 2) && !strong ? 'def' : 'eq';
    if (v !== I.stance) return ['stance', { v }];
  }
  if (!actLeft) return !I.bought && I.gold >= 4 ? (() => { const k = t.impMarket().findIndex(id => t.impBuyCost(id) <= I.gold - 2); return k >= 0 ? ['buy', { k }] : null; })() : null;
  for (const h of hand) {
    const c = ICARDS[h.id];
    if (!can(h) || c.when === 'battle') continue;
    const tgtFront = front[0] != null ? front[0] : mine[0];
    if (c.fx === 'build') {
      const L = c.p.b === 'wall' ? S.walls : c.p.b === 'wonder' ? S.wonders : S.roads;
      if (c.p.b === 'wonder' && t.impOwned(S.wonders, s).length >= 2) continue;
      const pool = (c.p.b === 'wonder' ? mine.filter(i => !front.includes(i)).concat(mine) : front.concat(mine)).filter(i => !L.includes(i));
      if (pool.length) return play(h, { t: pool[0] });
      continue;
    }
    if (c.fx === 'polvora') {
      const tg = mine.filter(i => S.walls.includes(i)).flatMap(i => A[i].filter(j => own[j] !== s && own[j] >= 0 && arm[j] >= 3)).sort((x, y) => arm[y] - arm[x])[0];
      if (tg != null) return play(h, { t: tg });
      continue;
    }
    if (c.fx === 'flag') { if (t.stage === 'attack' && attackable) return play(h); continue; }
    if (c.fx === 'sabotage') {
      const foes = t.order.filter(k => k !== s && t.ps[k] && t.ps[k].alive && t.ps[k].imp).sort((x, y) => t.ps[y].imp.hand.length - t.ps[x].imp.hand.length);
      const tg = foes.length ? own.findIndex(o => o === foes[0]) : -1;
      if (tg >= 0 && t.ps[foes[0]].imp.hand.length >= 3 && I.gold >= cost(h) + 1) return play(h, { t: tg });
      continue;
    }
    if (c.fx === 'ritual') { if (I.gold < 3 && hand.filter(x => x.u !== h.u && ICARDS[x.id].tipo === 'exercito').length >= 2) return play(h); continue; }
    if (['draw', 'drawArmy', 'drawTactic'].includes(c.fx)) { if (I.gold >= cost(h) + 1 && I.hand.length < 6) return play(h); continue; }
  }
  // exércitos: recruta com as fracas e guarda até 2 fortes para as batalhas
  const arms = hand.filter(h => ICARDS[h.id].tipo === 'exercito').sort((x, y) => ICARDS[y.id].pw - ICARDS[x.id].pw);
  const keep = new Set(arms.filter(h => ICARDS[h.id].pw >= 3).slice(0, 2).map(h => h.u));
  const rec = arms.filter(h => !keep.has(h.u) && can(h)).sort((x, y) => (ICARDS[y.id].n / Math.max(1, cost(y))) - (ICARDS[x.id].n / Math.max(1, cost(x))))[0]
    || (I.gold >= 8 ? arms.find(h => can(h)) : null);
  if (rec && (front[0] != null || mine.length)) return play(rec, { t: front[0] != null ? front[0] : mine[0] });
  if (!I.bought && I.hand.length < 6) {
    const shop = t.impMarket();
    const k = shop.findIndex(id => t.impBuyCost(id) <= I.gold - 1);
    if (k >= 0) return ['buy', { k }];
  }
  return null;
}
// escolha secreta na batalha (cartas), janela de reação (táticas) e ajuste da Emboscada
function impBotPick(t, s, side) {
  const b = t.bt, I = t.ps[s].imp;
  const n = (side === 'a' ? b.ad : b.dd) - (side === 'd' && (b.guardU != null || (t.impGuardOf && t.impGuardOf(b))) ? 1 : 0);
  const arms = t.impEligible(b, side).sort((x, y) => ICARDS[y.id].pw - ICARDS[x.id].pw);
  const big = (side === 'a' ? t.arm[b.to] : t.arm[b.from]) >= 3 || Math.random() < 0.5;
  const cards = arms.slice(0, big ? n : Math.min(1, n)).map(h => h.u);
  if (b.step === 'react') {
    const tacs = [];
    if (Math.random() < 0.7 && !(side === 'd' && I.weak)) {
      const tac = I.hand.filter(h => { const c = ICARDS[h.id]; return (c.when === 'battle' || c.when === 'both') && c.fx !== 'cancel' && !(c.p.defOnly && side !== 'd'); })
        .find(h => t.impCost(s, ICARDS[h.id]) <= I.gold);
      if (tac) tacs.push(tac.u);
    }
    return { tacs };
  }
  if (b.step === 'adjust') {
    const pool = [...b.cards[side], ...arms].sort((x, y) => ICARDS[y.id].pw - ICARDS[x.id].pw);
    return { cards: pool.slice(0, n).map(h => h.u) };
  }
  return { cards, loot: side === 'a' && cards.length <= 1 && Math.random() < 0.5 };
}

function warStep(t, s) {
  const WADJ = t.M.ADJ, WDATA = t.M;
  const own = t.own, arm = t.arm;
  const enemyNb = i => WADJ[i].filter(j => own[j] !== s);
  const P = t.ps[s];
  const goalConts = P.goal && P.goal.k === 'conts' ? P.goal.c : [];
  if (t.stage === 'reinforce') t._botNoPower = false;
  const lv = lvl(t, s);
  if (t.impOn && t.impOn() && ['reinforce', 'attack', 'fortify'].includes(t.stage) && !(t.stage === 'reinforce' && P.cards.length >= 5)) { const ic = impBotTurn(t, s); if (ic) return ic; }
  const pw = warPower(t, s, enemyNb);
  if (pw && (lv > 1 || Math.random() < 0.3)) return pw;
  if (lv === 1) {
    // fácil: espalha exércitos, ataca pouco e sem plano
    if (t.stage === 'reinforce') {
      if (P.cards.length >= 5 && t.findSet(P.cards)) return ['trade', {}];
      const pool = t.pools.find(p => p.n > 0);
      if (!pool) return null;
      const mine = own.map((o, i) => (o === s && (!pool.cont || WDATA.terr[i].cont === pool.cont) ? i : -1)).filter(i => i >= 0);
      return ['place', { t: pick(mine), n: Math.min(pool.n, 1 + Math.floor(Math.random() * 3)) }];
    }
    if (t.stage === 'attack') {
      const opts = [];
      own.forEach((o, i) => { if (o === s && arm[i] >= 4) WADJ[i].forEach(j => { if (own[j] !== s && arm[i] >= arm[j] * 2.5 && !(t.impOn && t.impOn() && own[j] >= 0 && t.impTruced(s, own[j]))) opts.push([i, j]); }); });
      if (!opts.length || Math.random() < 0.35) return ['endAttack', {}];
      const [i, j] = pick(opts);
      return ['attack', { from: i, to: j }];
    }
    if (t.stage === 'fortify') return ['endTurn', {}];
  }
  if (t.stage === 'reinforce') {
    if (P.cards.length >= 5 || (P.cards.length >= 3 && Math.random() < 0.7)) {
      const set = t.findSet(P.cards);
      if (set) return ['trade', {}];
    }
    const pool = t.pools.find(p => p.n > 0);
    if (!pool) return null;
    let mine = own.map((o, i) => (o === s && (!pool.cont || WDATA.terr[i].cont === pool.cont) ? i : -1)).filter(i => i >= 0);
    const front = mine.filter(i => enemyNb(i).length);
    const cand = front.length ? front : mine;
    // prefere onde dá para atacar alguém fraco e os continentes do objetivo
    const sc = i => {
      const weak = Math.min(...enemyNb(i).map(j => arm[j]), 99);
      return arm[i] * 0.6 - weak * 1.2 + (goalConts.includes(WDATA.terr[i].cont) ? 4 : 0) + Math.random() * 2;
    };
    const t1 = cand.sort((a, b) => sc(b) - sc(a))[0];
    return ['place', { t: t1, n: pool.n }];
  }
  if (t.stage === 'occupy') {
    const { from, max, min } = t.occ;
    const stillFront = enemyNb(from).length > 0;
    return ['occupy', { n: stillFront ? Math.max(min, Math.ceil(max * 0.7)) : max }];
  }
  if (t.stage === 'attack') {
    if (t.impOn && t.impOn() && t.ps[s].imp.stance === 'def') return ['endAttack', {}];
    const opts = [];
    own.forEach((o, i) => {
      if (o !== s || arm[i] < 2) return;
      WADJ[i].forEach(j => {
        if (own[j] === s) return;
        if (t.impOn && t.impOn() && own[j] >= 0 && t.impTruced(s, own[j])) return; // trégua: não ataca
        const ratio = (arm[i] - 1) / Math.max(1, arm[j]);
        if (arm[i] >= 3 && (ratio >= (lv === 3 ? 1.3 : 1.6) || arm[j] === 1 && arm[i] >= 3)) opts.push({ i, j, v: ratio + (goalConts.includes(WDATA.terr[j].cont) ? 1 : 0) + Math.random() * 0.3 });
      });
    });
    // aviação: bombardeia o vizinho inimigo mais forte antes de atacar
    if (t.versao === 'aviacao' && P.planes - (P.flown || 0) >= 2 && !t._botAir) {
      const tg = [...new Set(own.map((o, i) => (o === s ? i : -1)).filter(i => i >= 0).flatMap(enemyNb))].filter(j => arm[j] >= 3).sort((a, b) => arm[b] - arm[a])[0];
      if (tg != null) { t._botAir = true; return ['air', { to: tg, n: Math.min(3, P.planes - (P.flown || 0)) }]; }
    }
    t._botAir = false;
    if (!opts.length) return ['endAttack', {}];
    const o = opts.sort((a, b) => b.v - a.v)[0];
    // contra gente de verdade, batalha rodada a rodada (a pessoa rola a defesa); contra bot/neutro, mais rápido
    const vsHuman = own[o.j] >= 0 && t.seats[own[o.j]] && !t.seats[own[o.j]].bot;
    return [vsHuman ? 'attack' : o.v > 2.5 ? 'blitz' : 'attack', { from: o.i, to: o.j }];
  }
  if (t.stage === 'fortify') {
    if (t.impOn && t.impOn() && t.impMoveBlock(s)) { t._botMoved = false; return ['endTurn', {}]; }
    if (!t._botMoved) {
      t._botMoved = true;
      // puxa o maior exército do interior para a fronteira
      const inner = own.map((o, i) => i).filter(i => own[i] === s && !enemyNb(i).length && arm[i] - 1 - (t.frozen[i] || 0) > 0).sort((a, b) => arm[b] - arm[a]);
      const far = P.wings || (t.versao === 'aviacao' && t.ce);
      for (const i of inner) {
        let pool = WADJ[i].filter(j => own[j] === s);
        if (P.wings) pool = own.map((o, k) => (o === s && k !== i && enemyNb(k).length ? k : -1)).filter(k => k >= 0);
        else if (far && t.ce.includes(i)) pool = pool.concat(t.ce.filter(k => k !== i && own[k] === s && enemyNb(k).length));
        const threat = k => enemyNb(k).reduce((a, j) => a + arm[j], 0) - arm[k];
        const to = pool.sort((a, b) => (P.wings ? threat(b) - threat(a) : enemyNb(b).length - enemyNb(a).length))[0];
        if (to != null) return ['move', { from: i, to, n: arm[i] - 1 - (t.frozen[i] || 0) }];
      }
    }
    t._botMoved = false;
    return ['endTurn', {}];
  }
  return null;
}

// ---------------------------------------------------------------- sinuca
const PH = require('./sinuca-phys');
const sgroup = n => (n >= 1 && n <= 7 ? 'solid' : n >= 9 ? 'stripe' : null);
function segClear(balls, ax, ay, bx, by, skip) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
  for (const o of balls) {
    if (o.in || skip.includes(o.n)) continue;
    const k = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / L2));
    const px = ax + dx * k - o.x, py = ay + dy * k - o.y;
    if (px * px + py * py < (2 * PH.R) * (2 * PH.R) * 0.98) return false;
  }
  return true;
}
function sinucaTargets(t, s) {
  if (t.targets) return t.targets(s).map(n => t.balls[n]);
  const g = t.groups[s], left = t.remaining(s);
  return t.balls.filter(b => !b.in && b.n !== 0 && (g ? (left > 0 ? sgroup(b.n) === g : b.n === 8) : b.n !== 8));
}
// encaçapar: bola fantasma atrás da bola-alvo, na linha da caçapa
function sinucaPlans(t, s, cue) {
  const out = [];
  for (const o of sinucaTargets(t, s)) {
    PH.POCKETS.forEach((P, k) => {
      // mira um pouco para dentro da boca
      const mx = P.x + (P.x < 1 ? 3 : P.x > PH.L - 1 ? -3 : 0), my = P.y + (P.y < 1 ? 3 : -3);
      let ox = mx - o.x, oy = my - o.y;
      const d2 = Math.sqrt(ox * ox + oy * oy); ox /= d2; oy /= d2;
      const gx = o.x - ox * 2 * PH.R, gy = o.y - oy * 2 * PH.R;
      let cx = gx - cue.x, cy = gy - cue.y;
      const d1 = Math.sqrt(cx * cx + cy * cy); if (d1 < 0.5) return;
      cx /= d1; cy /= d1;
      const cos = cx * ox + cy * oy;
      if (cos < 0.3) return;
      if (!segClear(t.balls, cue.x, cue.y, gx, gy, [0, o.n]) || !segClear(t.balls, o.x, o.y, mx, my, [0, o.n])) return;
      const p = Math.max(0.22, Math.min(0.9, 0.18 + (d1 + d2 * 1.6) / (520 * Math.max(0.45, cos))));
      out.push({ n: o.n, k, dx: cx, dy: cy, p, gx, gy, ox, oy, score: cos * 2 - (d1 + d2) / 260 });
    });
  }
  return out.sort((a, b) => b.score - a.score);
}
function sinucaFoul(t, s, r) {
  if (t.wouldFoul) return t.wouldFoul(s, r);
  const pk = r.pocketed.map(x => x.n);
  if (pk.includes(0) || r.first < 0) return true;
  const g = t.groups[s], left = t.remaining(s);
  if (g && left > 0 && sgroup(r.first) !== g) return true;
  if (g && left === 0 && r.first !== 8) return true;
  if (!g && r.first === 8) return true;
  if (pk.includes(8) && !(g && left === 0)) return true;
  if (!pk.length && !r.railAfter) return true;
  return false;
}
function sinucaShot(t, s) {
  const start = t.balls;
  const cue = start[0];
  if (t.breakShot) {
    const dx = PH.FOOT.x - cue.x, dy = PH.FOOT.y - cue.y + (Math.random() - 0.5) * 1.6, d = Math.sqrt(dx * dx + dy * dy);
    return { dx: dx / d, dy: dy / d, p: 0.92 + Math.random() * 0.08, spin: 0 };
  }
  const g = t.groups[s];
  const lv = lvl(t, s);
  let best = null;
  const plans = sinucaPlans(t, s, cue);
  if (lv === 1 && plans.length) {
    // fácil: mira na melhor bola "no olho", sem conferir, com mão tremida
    const c = plans[Math.floor(Math.random() * Math.min(3, plans.length))];
    const err = (Math.random() - 0.5) * 0.11;
    const ca = Math.cos(err), sa = Math.sin(err);
    return { dx: c.dx * ca - c.dy * sa, dy: c.dx * sa + c.dy * ca, p: Math.min(1, c.p * (0.75 + Math.random() * 0.6)), spin: 0 };
  }
  for (const c of plans.slice(0, lv === 3 ? 12 : 6)) {
    const r = PH.simulate(start, { dx: c.dx, dy: c.dy, p: c.p, spin: 0 });
    if (sinucaFoul(t, s, r)) continue;
    const pk = r.pocketed.map(x => x.n).filter(n => n !== 0);
    const good = t.goodPots ? t.goodPots(s, pk) : pk.filter(n => (g ? (t.remaining(s) > 0 ? sgroup(n) === g : n === 8) : n !== 8)).length;
    const v = good * 10 + c.score;
    if (!best || v > best.v) best = { ...c, v, good };
    if (good) break;
  }
  if (!best || !best.good) {
    // jogada de segurança: bate de leve numa bola sua sem fazer falta
    for (const o of sinucaTargets(t, s).sort((a, b) => ((a.x - cue.x) ** 2 + (a.y - cue.y) ** 2) - ((b.x - cue.x) ** 2 + (b.y - cue.y) ** 2)).slice(0, 4)) {
      let dx = o.x - cue.x, dy = o.y - cue.y; const d = Math.sqrt(dx * dx + dy * dy); dx /= d; dy /= d;
      for (const p of [0.32, 0.5]) {
        const r = PH.simulate(start, { dx, dy, p, spin: 0 });
        if (!sinucaFoul(t, s, r)) { if (!best) best = { dx, dy, p, v: 0 }; break; }
      }
      if (best) break;
    }
  }
  if (!best) { const a = Math.random() * Math.PI * 2; best = { dx: Math.cos(a), dy: Math.sin(a), p: 0.5 }; }
  // mão humana: um errinho de mira
  const err = (Math.random() - 0.5) * (lv === 3 ? 0.007 : best.good ? 0.022 : 0.04);
  const ca = Math.cos(err), sa = Math.sin(err);
  return { dx: best.dx * ca - best.dy * sa, dy: best.dx * sa + best.dy * ca, p: best.p, spin: best.good ? (Math.random() - 0.5) * 0.4 : 0 };
}
function sinucaPlace(t, s) {
  const kitchen = t.kitchen;
  if (!kitchen) {
    // bola na mão: põe a branca reta atrás da bola, na linha da caçapa
    const opts = [];
    for (const o of sinucaTargets(t, s)) PH.POCKETS.forEach(P => {
      const mx = P.x + (P.x < 1 ? 3 : P.x > PH.L - 1 ? -3 : 0), my = P.y + (P.y < 1 ? 3 : -3);
      let ox = mx - o.x, oy = my - o.y; const d = Math.sqrt(ox * ox + oy * oy); ox /= d; oy /= d;
      if (!segClear(t.balls, o.x, o.y, mx, my, [0, o.n])) return;
      opts.push({ o, ox, oy, d });
    });
    opts.sort((a, b) => a.d - b.d);
    for (const c of opts.slice(0, 10)) for (const back of [16, 26, 40, 10]) {
      const gx = c.o.x - c.ox * 2 * PH.R, gy = c.o.y - c.oy * 2 * PH.R;
      const x = gx - c.ox * back, y = gy - c.oy * back;
      if (PH.freeSpot(t.balls, x, y, false) && segClear(t.balls, x, y, gx, gy, [0, c.o.n])) return { x, y };
    }
  }
  for (let k = 0; k < 200; k++) {
    const x = kitchen ? 10 + Math.random() * (PH.HEAD_X - 12) : 10 + Math.random() * (PH.L - 20), y = 10 + Math.random() * (PH.W - 20);
    if (PH.freeSpot(t.balls, x, y, kitchen)) return { x, y };
  }
  return null;
}
// ---------------------------------------------------------------- magnata
function monoValue(t, s, list) { return list.reduce((a, i) => a + t.B.cells[i].price, 0); }
function monoStep(t, s) {
  const P = t.ps[s];
  const lv = lvl(t, s);
  const reserve = (lv === 3 ? 80 : lv === 1 ? 260 : 120) + t.order.filter(k => t.ps[k].alive).length * 20;
  if (t.stage === 'debt') {
    const mine = t.B.cells.filter(b => t.owner[b.i] === s);
    const withH = mine.filter(b => t.houses[b.i] > 0).sort((a, b) => t.houses[b.i] - t.houses[a.i]);
    if (P.cash < t.debt.total && withH.length) return ['sell', { i: withH[0].i }];
    const canMort = mine.filter(b => !t.mort[b.i] && !(b.k === 'prop' && t.B.gidx[b.g].some(k => t.houses[k] > 0))).sort((a, b) => a.price - b.price);
    if (P.cash < t.debt.total && canMort.length) return ['mortgage', { i: canMort[0].i }];
    return [P.cash >= t.debt.total ? 'pay' : 'bankrupt', {}];
  }
  if (t.stage === 'roll' || t.stage === 'post') {
    // constrói onde tem o grupo
    if (P.cash > reserve + 150 && (lv > 1 || Math.random() < 0.25)) {
      const opts = t.B.cells.filter(b => b.k === 'prop' && t.owner[b.i] === s && t.houses[b.i] < 5 && t.B.gidx[b.g].every(k => t.owner[k] === s && !t.mort[k])
        && t.houses[b.i] === Math.min(...t.B.gidx[b.g].map(k => t.houses[k])) && P.cash - b.house > reserve);
      if (opts.length) return ['build', { i: opts.sort((a, b) => b.g - a.g)[0].i }];
    }
    // resgata hipoteca se sobrar
    if (P.cash > reserve + 400) {
      const m = t.B.cells.find(b => t.owner[b.i] === s && t.mort[b.i]);
      if (m) return ['unmortgage', { i: m.i }];
    }
  }
  if (t.stage === 'roll') {
    if (P.jail > 0) {
      if (P.jailCards) return ['jailcard', {}];
      const late = t.B.cells.filter(b => (b.k === 'prop' || b.k === 'rail') && t.owner[b.i] === -1).length < Math.round(t.B.props * 0.35);
      if (!late && P.cash > 300) return ['bail', {}];
    }
    return ['roll', {}];
  }
  if (t.stage === 'buy') {
    const b = t.B.cells[P.pos];
    const completes = b.k === 'prop' && t.B.gidx[b.g].filter(k => k !== b.i).every(k => t.owner[k] === s);
    const blocks = b.k === 'prop' && t.B.gidx[b.g].filter(k => k !== b.i).some(k => t.owner[k] >= 0 && t.owner[k] !== s);
    const room = P.cash - b.price;
    if (lv === 1) return room >= 50 && Math.random() < 0.55 ? ['buy', {}] : ['pass', {}];
    if (room >= (completes ? 0 : blocks ? (lv === 3 ? 20 : 60) : reserve * 0.6)) return ['buy', {}];
    return ['pass', {}];
  }
  if (t.stage === 'post') return ['end', {}];
  return null;
}
function monoAnswer(t, s) {
  const o = t.offer;
  // o bot recebe o que o outro dá (give) e entrega o que o outro pede (get)
  const gain = monoValue(t, s, o.give) + o.cashGive;
  const loss = monoValue(t, s, o.get) + o.cashGet;
  const breaks = o.get.some(i => t.B.cells[i].k === 'prop' && t.B.gidx[t.B.cells[i].g].every(k => t.owner[k] === s));
  const completes = o.give.some(i => t.B.cells[i].k === 'prop' && t.B.gidx[t.B.cells[i].g].filter(k => k !== i).every(k => t.owner[k] === s));
  if (!breaks && (gain >= loss * 1.15 + 20 || (completes && gain >= loss * 0.9))) return true;
  // o negócio também serve se, contando os bairros que se fecham, o bot sai ganhando e não fica sem dinheiro
  return monoGanho(t, s, o) >= 40 && t.ps[s].cash - o.cashGet >= 60;
}
// ---------- trocas: o bot calcula quanto cada lado ganha e propõe na própria vez, depois de jogar ----------
const FECHA = 1.7; // quanto vale a mais um bairro completo (em cima do preço dele)
const MONO_COMECA = 0.75; // parte dos imóveis já com dono para os bots começarem a propor
const MONO_MESA = 2; // rodadas entre duas propostas de bot, na mesa toda
const MONO_DOIS = 0.3; // preferência por trocas em que os dois fecham bairro
const MONO_BOT = 6; // rodadas que um bot espera depois de fechar negócio
const usaBairro = (t, l) => l.some(k => t.houses[k] > 0);
// valor de tudo que p tem, com os donos dados por own(i): preço, bairro completo, quase completo, transportes e serviços
function monoBens(t, p, own, f) {
  const C = t.B.cells; let v = 0, r = 0, rp = 0, u = 0, up = 0;
  for (const b of C) {
    if (own(b.i) !== p || !(b.price > 0)) continue;
    v += b.price * (t.mort[b.i] ? 0.55 : 1);
    if (b.k === 'rail') { r++; rp += b.price; } else if (b.k === 'util') { u++; up += b.price; }
  }
  v += rp * [0, 0, 0.12, 0.25, 0.35][Math.min(4, r)] + (u > 1 ? up * 0.2 : 0);
  for (const l of t.B.gidx) {
    const k = l.filter(i => own(i) === p).length, G = l.reduce((a, i) => a + C[i].price, 0);
    if (k === l.length) v += G * f; else if (l.length > 2 && k === l.length - 1) v += G * 0.15;
  }
  return v;
}
// ganho líquido de p num negócio {from,to,give,get,cashGive,cashGet}: o que entra, o que sai e o perigo de o outro fechar bairro
function monoGanho(t, p, o, tinha) {
  const antes = i => t.owner[i];
  const depois = i => (o.give.includes(i) ? o.to : o.get.includes(i) ? o.from : t.owner[i]);
  const vivos = t.order.filter(k => t.ps[k] && t.ps[k].alive).length, perigo = Math.max(0.2, 0.85 / Math.max(1, vivos - 1));
  let g = monoBens(t, p, depois, FECHA) - (tinha == null ? monoBens(t, p, antes, FECHA) : tinha) + (p === o.from ? 1 : -1) * (o.cashGet - o.cashGive);
  for (const l of t.B.gidx) {
    const d = depois(l[0]), a = antes(l[0]), G = l.reduce((x, i) => x + t.B.cells[i].price, 0);
    if (d >= 0 && d !== p && l.every(i => depois(i) === d) && !l.every(i => antes(i) === d)) g -= G * FECHA * perigo;
    if (a >= 0 && a !== p && l.every(i => antes(i) === a) && !l.every(i => depois(i) === a)) g += G * FECHA * perigo;
  }
  return g;
}
// memória das propostas dos bots (some ao salvar a partida: nomes com _bot não vão para o arquivo)
function monoMem(t) {
  if (!t._botTroca || t._botTroca.mao !== t.handId) t._botTroca = { mao: t.handId, pend: null, alvo: {}, quem: {}, vez: {}, mesa: 0 };
  return t._botTroca;
}
// anota como terminou a última proposta de bot: recusou espera mais, não respondeu espera mais ainda
function monoFim(t) {
  const M = monoMem(t), P = M.pend, F = t._botFim;
  if (t.offer && !isBot(t.seats[t.offer.from]) && M.quem[t.offer.from]) M.quem[t.offer.from].sumiu = 0;
  if (!P || !F || F.id !== P.id) return;
  M.pend = null;
  const volta = t.order.filter(k => t.ps[k] && t.ps[k].alive).length, q = M.quem[P.to] = M.quem[P.to] || { ate: 0, sumiu: 0 };
  q.sumiu = F.how === 'tempo' ? q.sumiu + 1 : 0;
  if (!isBot(t.seats[P.to])) q.ate = t.giro + volta * (F.how === 'tempo' ? 6 : F.how === 'sim' ? 2 : 4);
  M.mesa = t.giro + Math.round(volta * MONO_MESA);
  if (F.how === 'sim') M.vez[P.de] = t.giro + volta * MONO_BOT;
  if (F.how !== 'sim') { const A = M.alvo[P.key] = M.alvo[P.key] || { n: 0, ate: 0, valor: 0 }; A.n++; A.ate = t.giro + volta * 5; A.valor = P.valor; }
}
// procura a melhor troca que fecha um bairro do bot s; devolve { to, give, get, cashGive, cashGet, msg } ou null
function monoTroca(t, s) {
  const M = monoMem(t), lv = lvl(t, s), P = t.ps[s], C = t.B.cells, giro = t.giro || 0;
  if (t.offer || t.auction || giro < (M.vez[s] || 0) || giro < M.mesa) return null;
  M.vez[s] = giro + 1; // no máximo uma tentativa por vez
  if (Math.random() > (lv === 3 ? 0.8 : lv === 1 ? 0.25 : 0.5)) return null;
  const vivos = t.order.filter(k => t.ps[k] && t.ps[k].alive), meu = i => t.owner[i] === s;
  const venda = C.filter(b => b.k === 'prop' || b.k === 'rail' || b.k === 'util');
  if (venda.filter(b => t.owner[b.i] >= 0).length < venda.length * MONO_COMECA) return null; // ainda tem muita coisa no banco: cedo para trocar
  const fechaDele = (to, give) => t.B.gidx.findIndex(l => l.some(i => give.includes(i)) && l.every(i => t.owner[i] === to || give.includes(i)));
  const reserva = (lv === 3 ? 80 : lv === 1 ? 260 : 120) + vivos.length * 15;
  const comGente = vivos.some(k => t.seats[k] && !isBot(t.seats[k]));
  let best = null;
  t.B.gidx.forEach((l, g) => {
    const get = l.filter(i => !meu(i)), to = get.length ? t.owner[get[0]] : -1;
    if (!get.length || get.length === l.length || get.length > 2 || to < 0 || get.some(i => t.owner[i] !== to) || usaBairro(t, l)) return;
    const Q = t.ps[to], gente = !isBot(t.seats[to]), quem = M.quem[to], key = s + '>' + to + ':' + g, A = M.alvo[key];
    if (!Q || !Q.alive || !t.seats[to] || (gente && !t.seats[to].connected)) return;
    if (lv === 1 && comGente && !gente) return; // no fácil os bots não se juntam contra quem está jogando
    if (gente && quem && (giro < quem.ate || quem.sumiu >= 2)) return;
    if (A && (giro < A.ate || A.n >= (gente ? 3 : 6))) return;
    // o que dá para oferecer: nada de bairro completo, com casas ou o próprio bairro que quer fechar
    // (até 14, começando pelos que interessam ao outro: a conta é feita no servidor, no meio do jogo)
    const quer = b => (b.k === 'prop' ? t.B.gidx[b.g].filter(k => t.owner[k] === to).length / t.B.gidx[b.g].length : 0);
    const livres = C.filter(b => meu(b.i) && b.price > 0 && !(b.k === 'prop' && (b.g === g || usaBairro(t, t.B.gidx[b.g]) || t.B.gidx[b.g].every(meu)))).sort((a, b) => quer(b) - quer(a) || a.price - b.price).slice(0, 14).map(b => b.i);
    const tenho = monoBens(t, s, i => t.owner[i], FECHA), tem = monoBens(t, to, i => t.owner[i], FECHA);
    const packs = [[], ...livres.map(i => [i])];
    livres.forEach((i, x) => { for (let y = x + 1; y < livres.length; y++) packs.push([i, livres[y]]); });
    for (const give of packs) {
      const o = { from: s, to, give, get, cashGive: 0, cashGet: 0 };
      const eu = monoGanho(t, s, o, tenho); if (eu < 60) continue;
      const ele = monoGanho(t, to, o, tem), soma = eu + ele; if (soma < 80) continue;
      // o dinheiro acerta a conta: o outro fica com parte do ganho (mais quando é gente)
      let cash = Math.round((soma * (gente ? 0.5 : 0.4) - ele) / 10) * 10;
      cash = Math.max(-Math.floor(Math.max(0, Q.cash - 100) * 0.4 / 10) * 10, Math.min(cash, Math.floor((P.cash - reserva) / 10) * 10));
      if (gente) { // para gente, a proposta nunca fica abaixo do valor de tabela que a janela mostra
        const tab = L => L.reduce((a, i) => a + C[i].price * (t.mort[i] ? 0.5 : 1), 0);
        cash = Math.max(cash, Math.ceil((tab(get) - tab(give)) / 10) * 10);
        if (cash > P.cash - reserva) continue;
      }
      const sobra = eu - cash, dele = ele + cash;
      if (sobra < 50 || dele < 40 + (gente ? soma * 0.2 : 0)) continue;
      if (A && dele < A.valor * 1.15 + 20) continue; // já recusou: só volta com algo melhor
      const fd = give.length ? fechaDele(to, give) : -1; // troca em que os dois fecham bairro tem preferência
      const nota = (sobra + (fd >= 0 ? MONO_DOIS : 0) * soma - give.length * 15 - (cash < 0 ? 20 : 0)) * rnd(0.9, 1.1);
      if (!best || nota > best.nota) best = { nota, to, give, get, cashGive: Math.max(0, cash), cashGet: Math.max(0, -cash), key, valor: dele, g, fd };
    }
  });
  if (!best) return null;
  const nome = g => t.B.groups[g].name;
  best.msg = [best.fd >= 0 ? `Eu fecho ${nome(best.g)} e você fecha ${nome(best.fd)}!` : `Quero fechar ${nome(best.g)}. Topa?`, `Quero fechar ${nome(best.g)}. Topa?`, 'Bom para nós dois. Topa?'].find(x => x.length <= 60);
  return best;
}

// ---------------------------------------------------------------- agenda
function humansHere(t, io) {
  const room = io.sockets.adapter.rooms.get('t:' + t.id);
  return (room && room.size > 0) || t.seats.some(p => p && !p.bot && p.connected);
}

function schedule(t, io) {
  if (t.game === 'sinuca') t._io = io;
  if (t._botTimer || t.paused) return;
  const job = nextJob(t);
  if (!job) return;
  if (!humansHere(t, io)) return;
  t._botTimer = setTimeout(() => {
    t._botTimer = null;
    if (t.paused) return;
    const j = nextJob(t);
    if (!j) return;
    try {
      const err = j.run();
      if (err && typeof err === 'string') { t._botErr = (t._botErr || 0) + 1; console.warn('[bot]', t.game, err); }
    } catch (e) { console.error('[bot] erro', e); }
    // algumas jogadas não chamam update (ou chamam antes): garante a próxima
    setTimeout(() => schedule(t, io), 30);
  }, Math.max(5, job.delay * SCALE));
}

function nextJob(t) {
  const seat = i => (i >= 0 ? t.seats[i] : null);
  switch (t.game) {
    case 'poker': {
      if (t.isBetting && t.isBetting() && t.toAct >= 0 && isBot(seat(t.toAct))) {
        const i = t.toAct, p = seat(i);
        return { delay: rnd(900, 1900), run: () => { if (t.toAct !== i) return; const [type, amt] = pokerMove(t, i); return t.act(p.token, type, amt || 0); } };
      }
      const broke = t.seats.findIndex(p => isBot(p) && p.stack <= 0 && !(p.inHand && t.isBetting()));
      if (broke >= 0) return { delay: 2500, run: () => t.rebuy(t.seats[broke].token) };
      return null;
    }
    case 'sueca':
      if (t.phase === 'playing' && t.toAct >= 0 && isBot(seat(t.toAct))) {
        const i = t.toAct;
        return { delay: rnd(800, 1500), run: () => (t.toAct === i ? t.play(seat(i).token, suecaMove(t, i)) : null) };
      }
      return null;
    case 'uno':
      if (t.phase === 'playing' && t.toAct >= 0 && isBot(seat(t.toAct))) {
        const i = t.toAct;
        return { delay: rnd(800, 1500), run: () => {
          if (t.toAct !== i) return null;
          const [type, cards, color] = unoMove(t, i);
          return t.act(seat(i).token, type, { cards, color });
        } };
      }
      return null;
    case 'chess': {
      if (t.phase !== 'playing') return null;
      const off = t.drawOffer;
      if (off >= 0 && isBot(seat(1 - off))) {
        const b = 1 - off;
        return { delay: 1200, run: () => {
          const v = evalBoard(t.chess) * (t.colorOfSeat(b) === 'w' ? 1 : -1);
          return t.act(seat(b).token, v < -250 ? 'draw' : 'decline');
        } };
      }
      const i = t.seatOfColor(t.chess.turn());
      if (!isBot(seat(i))) return null;
      if (t._botThinking) return null;
      return { delay: rnd(300, 700), run: () => {
        if (t.seatOfColor(t.chess.turn()) !== i || t.phase !== 'playing') return null;
        // pensa numa thread separada para não travar as outras mesas
        const fen = t.chess.fen();
        t._botThinking = true;
        // fácil: pensa raso e com muito "chute"; difícil: pensa mais fundo e mais tempo
        const lv = lvl(t, i);
        const prm = lv === 1 ? [150, 2, 160] : lv === 3 ? [t.clock ? 1400 : 2200, 6, 3] : [t.clock ? 700 : 1000, 4, 8];
        think(fen, prm[0], prm[1], prm[2]).then(m => {
          t._botThinking = false;
          if (!m || t.phase !== 'playing' || t.chess.fen() !== fen || !t.seats[i]) return;
          t.act(t.seats[i].token, 'move', { from: m.from, to: m.to, promotion: m.promotion || 'q' });
        });
        return null;
      } };
    }
    case 'war': {
      if (t.phase !== 'playing' || t.stage === 'done') return null;
      // batalha interativa: bots rolam os próprios dados (o defensor espera o atacante, para dar suspense)
      if (t.stage === 'battle' && t.bt) {
        const b = t.bt;
        if (b.step === 'pick' || b.step === 'react' || b.step === 'adjust') {
          const st0 = b.step;
          const waiting = k => (st0 === 'pick' ? !b.pick[k] : st0 === 'react' ? !b.react[k] : b.adjust.includes(k));
          const pend = ['a', 'd'].find(k => waiting(k) && (k === 'a' ? b.seat : b.def) >= 0 && isBot(seat(k === 'a' ? b.seat : b.def)));
          if (!pend) return null;
          const ps = pend === 'a' ? b.seat : b.def;
          return { delay: rnd(700, 1300), run: () => {
            if (!t.bt || t.bt.id !== b.id || t.bt.step !== st0 || !waiting(pend) || !seat(ps)) return null;
            const ch = impBotPick(t, ps, pend);
            const err = t.act(seat(ps).token, { pick: 'bpick', react: 'breact', adjust: 'badjust' }[st0], ch);
            if (err) t.impAutoStep(pend);
            return null;
          } };
        }
        if (!b.a && isBot(seat(b.seat))) return { delay: rnd(900, 1500), run: () => (t.bt && t.bt.id === b.id && !t.bt.a ? t.act(seat(b.seat).token, 'rollAtk', {}) : null) };
        if (b.a && !b.d && b.def >= 0 && isBot(seat(b.def))) return { delay: rnd(1000, 1700), run: () => (t.bt && t.bt.id === b.id && !t.bt.d && seat(b.def) ? t.act(seat(b.def).token, 'rollDef', {}) : null) };
        return null;
      }
      const s = t.seat;
      if (!isBot(seat(s)) || !t.ps[s] || !t.ps[s].alive) return null;
      // dá tempo para a animação da batalha terminar na tela de quem assiste
      const last = t.ev[t.ev.length - 1];
      const settle = last && last.type === 'roll' ? (last.duel ? 2900 : 1500) : last && (last.type === 'occupy' || last.type === 'power' || last.type === 'cont') ? 900 : 0;
      return { delay: Math.max(settle, t.stage === 'reinforce' ? rnd(600, 900) : rnd(700, 1100)), run: () => {
        if (t.seat !== s || t.phase !== 'playing' || t.stage === 'battle') return null;
        const step = warStep(t, s);
        if (!step) return null;
        const r = t.act(seat(s).token, step[0], step[1]);
        if (r && step[0] === 'power') { t._botNoPower = true; return null; }
        if (r && (step[0] === 'card' || step[0] === 'sac' || step[0] === 'buy' || step[0] === 'stance')) { t._impSkip = t.handId + ':' + t.round + ':' + s; return null; }
        if (r) { t._botMoved = false; return t.act(seat(s).token, t.stage === 'attack' ? 'endAttack' : 'endTurn', {}) || r; }
        return null;
      } };
    }
    case 'sinuca': {
      if (t.phase !== 'playing' || t._botBusy) return null;
      const s = t.turn;
      if (!isBot(seat(s))) return null;
      const wait = Math.max(0, t.busyUntil - Date.now());
      return { delay: wait + rnd(900, 1500), run: () => {
        if (t.turn !== s || t.phase !== 'playing' || Date.now() < t.busyUntil - 400 * SCALE) return null;
        const tok = seat(s).token;
        if (t.hand) { const pl = sinucaPlace(t, s); if (pl) t.act(tok, 'place', pl); }
        const shot = sinucaShot(t, s);
        // mostra o taco mirando antes de bater (todo mundo vê)
        const io = t._io;
        const aim = p => { if (io) io.to('t:' + t.id).emit('table:aim', { seat: s, dx: shot.dx, dy: shot.dy, p, x: t.balls[0].x, y: t.balls[0].y }); };
        t._botBusy = true;
        aim(0);
        setTimeout(() => aim(shot.p * 0.5), 450 * SCALE);
        setTimeout(() => aim(shot.p), 800 * SCALE);
        setTimeout(() => {
          t._botBusy = false;
          if (t.turn !== s || t.phase !== 'playing' || !seat(s)) return;
          const err = t.act(seat(s).token, 'shoot', shot);
          if (err) console.warn('[bot] sinuca', err);
        }, 1150 * SCALE);
        return null;
      } };
    }
    case 'mono': {
      if (t.phase !== 'playing') return null;
      monoFim(t);
      // leilão: bots dão lance até o quanto o imóvel vale para eles
      if (t.auction && t.auction.i >= 0) {
        const A = t.auction, b = t.B.cells[A.i];
        const need = A.high >= 0 ? A.amt + 10 : A.min;
        const cands = t.order.filter(k => k !== A.seller && k !== A.high && t.ps[k] && t.ps[k].alive && isBot(seat(k))).map(k => {
          const lv = lvl(t, k), P = t.ps[k];
          const group = b.k === 'prop' ? t.B.gidx[b.g] : [];
          const closes = group.length && group.every(j => j === A.i || t.owner[j] === k);
          const cap = Math.min(P.cash - (lv === 1 ? 300 : 150), b.price * (lv === 3 ? 1.0 : lv === 1 ? 0.6 : 0.8) * (closes ? 1.6 : 1) * (t.mort[A.i] ? 0.6 : 1));
          return { k, cap };
        }).filter(x => x.cap >= need).sort((a, c) => c.cap - a.cap);
        const w = cands[0];
        if (!w) { // ninguém dos bots quer o lote: aproveita para responder proposta, se tiver
          if (t.offer && isBot(seat(t.offer.to))) { const b2 = t.offer.to; return { delay: 1600, run: () => (t.offer && t.offer.to === b2 ? t.act(seat(b2).token, monoAnswer(t, b2) ? 'accept' : 'decline') : null) }; }
          return null;
        }
        return { delay: rnd(1100, 2600), run: () => {
          const A2 = t.auction;
          if (!A2 || A2.i !== A.i || A2.high === w.k) return null;
          const n2 = A2.high >= 0 ? A2.amt + 10 : A2.min;
          if (n2 > w.cap) return null;
          const jump = Math.min(w.cap, n2 + (Math.random() < 0.4 ? 40 : 0));
          return t.act(seat(w.k).token, 'bid', { amt: Math.floor(jump / 10) * 10 >= n2 ? Math.floor(jump / 10) * 10 : n2 });
        } };
      }
      if (t.offer && isBot(seat(t.offer.to))) {
        const b = t.offer.to;
        return { delay: 1600, run: () => (t.offer && t.offer.to === b ? t.act(seat(b).token, monoAnswer(t, b) ? 'accept' : 'decline') : null) };
      }
      if (t.auction) return null;
      const s = t.seat;
      if (!isBot(seat(s)) || !t.ps[s] || !t.ps[s].alive) return null;
      if (t.offer) return null; // espera a resposta (a de outro jogador ou a dele mesmo)
      return { delay: t.stage === 'roll' ? rnd(700, 1100) : rnd(600, 1000), run: () => {
        if (t.seat !== s || t.phase !== 'playing') return null;
        const step = monoStep(t, s);
        if (!step) return null;
        // antes de passar a vez, tenta uma troca
        const tr = step[0] === 'end' && monoTroca(t, s);
        if (tr && !t.act(seat(s).token, 'offer', tr)) { if (t.offer) monoMem(t).pend = { id: t.offer.id, de: s, to: tr.to, key: tr.key, valor: tr.valor }; return null; }
        const r = t.act(seat(s).token, step[0], step[1]);
        if (r && t.stage === 'post') return t.act(seat(s).token, 'end');
        if (r && t.stage === 'roll') return t.act(seat(s).token, 'roll');
        if (r && t.stage === 'buy') return t.act(seat(s).token, 'pass');
        return r;
      } };
    }
    case 'vida': {
      if (t.phase !== 'playing' || !t.stage) return null;
      const s = t.seat;
      if (!isBot(seat(s))) return null;
      return { delay: t.stage === 'spin' ? rnd(800, 1300) : rnd(900, 1600), run: () => {
        if (t.seat !== s || t.phase !== 'playing' || !t.stage) return null;
        const step = t.autoStep(s);
        return step ? t.act(seat(s).token, step[0], step[1]) : null;
      } };
    }
    default: return null;
  }
}

module.exports = { chessBest, makeBot, schedule, isBot, botAvatarSVG, _test: { pokerMove, suecaMove, unoMove, chessBest, warStep, monoStep, monoTroca, monoGanho, monoAnswer, equity, sinucaShot, sinucaPlace } };
