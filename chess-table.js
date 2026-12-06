// Xadrez: regras completas pelo chess.js, relógio no servidor, desistir e empate combinado.
// Lugar 0 e 1; as cores trocam a cada partida.
const { Chess } = require('./chesslib');
const { BaseTable, SCALE } = require('./base');
const path = require('path');
const { Worker } = require('worker_threads');

// nota → chance de vitória (0..100), como no lichess; serve para classificar os lances e dar a precisão
const MATE = 100000;
const clampE = e => (Math.abs(e) >= MATE / 2 ? Math.sign(e) * 2000 : Math.max(-2000, Math.min(2000, e)));
const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
const CLASS = [['capivarada', 20], ['erro', 12], ['imprecisao', 7]];   // queda na chance de vitória (pontos de %)

const CLOCKS = { none: null, '3+2': [180, 2], '5+0': [300, 0], '10+0': [600, 0], '15+10': [900, 10] };

class ChessTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: 2, turnTime: 0 }, hooks);
    this.game = 'chess';
    this.clockKey = CLOCKS[opts.clock] !== undefined ? opts.clock : '10+0';
    this.clock = CLOCKS[this.clockKey];
    this.chess = new Chess();
    this.white = 0;          // lugar que joga de brancas
    this.times = [0, 0];     // ms restantes por COR: [brancas, pretas]
    this.turnStart = 0;
    this.lastMove = null;
    this.result = null;
    this.drawOffer = -1;
    this.history = [];
    this.plies = [];
    this.startFen = null;
    this.analysis = null;
  }

  minPlayers() { return 2; }
  extraSeat() { return {}; }
  colorOfSeat(i) { return i === this.white ? 'w' : 'b'; }
  seatOfColor(c) { return c === 'w' ? this.white : 1 - this.white; }

  maybeStart() {
    if (this.phase !== 'waiting' || this.timers.flow || !this.started) return;
    if (!this.seats.every(p => p && p.connected && !p.leaving)) return;
    this.later(1500, () => this.startGame());
  }

  startGame() {
    if (!this.seats.every(p => p && !p.leaving)) { this.phase = 'waiting'; this.update(); return; }
    this.handId++;
    this.chess = new Chess();
    this.result = null;
    this.lastMove = null;
    this.drawOffer = -1;
    this.history = [];
    this.plies = [];
    this.startFen = this.chess.fen();
    this.analysis = null;
    this.stopAnalysis();
    const base = this.clock ? this.clock[0] * 1000 : 0;
    this.times = [base, base];
    this.phase = 'playing';
    this.turnStart = Date.now();
    this.push({ type: 'start', white: this.white });
    this.log(`♟️ Nova partida: ${this.seats[this.white].name} de brancas, ${this.seats[1 - this.white].name} de pretas.`);
    this.armClock();
    this.update();
  }

  // pausa: o relógio de quem está na vez congela e volta de onde parou
  onPause() {
    if (!this.clock || this.phase !== 'playing') return;
    const c = this.chess.turn() === 'w' ? 0 : 1;
    this.times[c] = Math.max(1000, this.times[c] - (Date.now() - this.turnStart));
    this.turnStart = Date.now();
  }
  onResume() { this.turnStart = Date.now(); this.armClock(); }

  armClock() {
    this.clearTimer('turn');
    if (!this.clock || this.phase !== 'playing') return;
    const c = this.chess.turn() === 'w' ? 0 : 1;
    const left = this.times[c] - (Date.now() - this.turnStart);
    this.timers.turn = setTimeout(() => { this.timers.turn = null; this.flag(); }, Math.max(0, left) * SCALE + 50);
  }

  flag() {
    if (this.phase !== 'playing') return;
    const c = this.chess.turn();
    const loserSeat = this.seatOfColor(c);
    // se o adversário não tem material para dar mate, é empate
    const opp = c === 'w' ? 'b' : 'w';
    const pieces = this.chess.board().flat().filter(x => x && x.color === opp && x.type !== 'k');
    const canMate = pieces.some(x => ['q', 'r', 'p'].includes(x.type)) || pieces.length >= 2;
    if (!canMate) this.end(-1, 'tempo esgotado sem material para mate');
    else this.end(1 - loserSeat, 'tempo esgotado');
  }

  act(token, type, data = {}) {
    const i = this.seatOf(token);
    if (i === -1) return 'Você não está jogando.';
    if (this.phase !== 'playing') return 'A partida não está em andamento.';
    if (type === 'move') return this.move(i, data);
    if (type === 'resign') { this.end(1 - i, 'desistência'); return null; }
    if (type === 'draw') {
      if (this.drawOffer === 1 - i) { this.end(-1, 'empate combinado'); return null; }
      this.drawOffer = i;
      this.push({ type: 'drawOffer', seat: i });
      this.log(`🤝 ${this.seats[i].name} propôs empate.`);
      this.update();
      return null;
    }
    if (type === 'decline') { if (this.drawOffer === 1 - i) { this.drawOffer = -1; this.push({ type: 'drawDecline', seat: i }); this.update(); } return null; }
    return 'Jogada inválida.';
  }

  move(i, data) {
    if (this.chess.turn() !== this.colorOfSeat(i)) return 'Não é a sua vez.';
    let m;
    try {
      m = this.chess.move({ from: String(data.from), to: String(data.to), promotion: ['q', 'r', 'b', 'n'].includes(data.promotion) ? data.promotion : 'q' });
    } catch { return 'Movimento inválido.'; }
    if (!m) return 'Movimento inválido.';
    const c = m.color === 'w' ? 0 : 1;
    if (this.clock) {
      this.times[c] -= Date.now() - this.turnStart;
      if (this.times[c] <= 0) { this.chess.undo(); this.flag(); return null; }
      this.times[c] += this.clock[1] * 1000;
    }
    this.turnStart = Date.now();
    if (this.drawOffer === 1 - i) this.drawOffer = -1;
    this.lastMove = { from: m.from, to: m.to };
    this.history.push(m.san);
    this.plies.push({ from: m.from, to: m.to, san: m.san, color: m.color, fen: this.chess.fen() });
    const check = this.chess.inCheck();
    this.push({ type: 'move', seat: i, from: m.from, to: m.to, piece: m.piece, color: m.color, captured: m.captured || null,
      flags: m.flags, promotion: m.promotion || null, san: m.san, check, mate: this.chess.isCheckmate() });
    if (this.chess.isCheckmate()) { this.end(i, 'xeque-mate', true); return null; }
    if (this.chess.isStalemate()) { this.end(-1, 'afogamento'); return null; }
    if (this.chess.isInsufficientMaterial()) { this.end(-1, 'material insuficiente'); return null; }
    if (this.chess.isThreefoldRepetition()) { this.end(-1, 'repetição tripla'); return null; }
    if (this.chess.isDraw()) { this.end(-1, 'regra dos 50 lances'); return null; }
    this.armClock();
    this.update();
    return null;
  }

  end(winner, reason, mate = false) {
    this.clearTimer('turn');
    if (this.clock && this.phase === 'playing') {
      const c = this.chess.turn() === 'w' ? 0 : 1;
      this.times[c] = Math.max(0, this.times[c] - (Date.now() - this.turnStart));
    }
    this.phase = 'ended';
    this.result = { winner, reason, mate, moves: this.history.length };
    this.push({ type: 'end', winner, reason, mate });
    this.analyze();
    if (winner === -1) this.log(`🤝 Empate (${reason}).`);
    else this.log(`🏆 ${this.seats[winner] ? this.seats[winner].name : 'Alguém'} venceu por ${reason}!`);
    this.seats.forEach((p, i) => {
      if (!p) return;
      this.hooks.stat(p.pid, p.name, 'chess', s => {
        s.games++;
        if (winner === -1) s.draws++;
        if (winner === i) { s.wins++; if (mate) s.mates = (s.mates || 0) + 1; if (mate && this.history.length <= 40) s.quick = (s.quick || 0) + 1; }
      });
    });
    this.update();
    this.later(9000, () => {
      this.phase = 'waiting';
      this.started = false; // a próxima partida só começa quando o anfitrião apertar Iniciar
      this.white = 1 - this.white;
      this.seats.forEach((p, k) => { if (p && p.leaving) this.seats[k] = null; });
      this.update();
      this.maybeStart();
    });
  }

  // ---------------------------------------------------------------- análise depois da partida
  // roda numa thread separada (não trava o servidor nem os bots das outras mesas)
  analyze() {
    this.stopAnalysis();
    if (this.plies.length < 6 || !this.startFen) { this.analysis = null; return; }
    const plies = this.plies.slice(0, 160), fens = [this.startFen, ...plies.map(p => p.fen)];
    const hand = this.handId;
    const names = { w: this.seats[this.white] ? this.seats[this.white].name : 'Brancas', b: this.seats[1 - this.white] ? this.seats[1 - this.white].name : 'Pretas' };
    this.anNames = names;
    this.analysis = { hand, status: 'running', total: plies.length, names };
    const ms = Math.max(120, Math.min(350, Math.round(30000 / fens.length)));
    let w;
    try { w = new Worker(path.join(__dirname, 'chess-worker.js')); } catch (e) { this.analysis = null; return; }
    this.anWorker = w;
    w.on('message', ({ evals }) => {
      if (this.anWorker !== w) return;
      this.anWorker = null; w.terminate();
      if (this.handId !== hand || !evals) return;
      this.analysis = this.buildAnalysis(hand, plies, evals);
      this.log('📊 A análise da partida está pronta.');
      this.update();
    });
    w.on('error', () => { if (this.anWorker === w) { this.anWorker = null; this.analysis = null; this.update(); } });
    w.postMessage({ kind: 'analyze', id: 1, fens, ms, depth: 3 });
  }

  stopAnalysis() { if (this.anWorker) { try { this.anWorker.terminate(); } catch (e) { /* já parou */ } this.anWorker = null; } }

  buildAnalysis(hand, plies, evals) {
    const acc = { w: [], b: [] }, counts = { w: { melhor: 0, boa: 0, imprecisao: 0, erro: 0, capivarada: 0 }, b: { melhor: 0, boa: 0, imprecisao: 0, erro: 0, capivarada: 0 } };
    const out = plies.map((p, i) => {
      const sg = p.color === 'w' ? 1 : -1;
      const before = clampE(evals[i].e), after = clampE(evals[i + 1].e);
      const drop = Math.max(0, (winPct(before * sg) - winPct(after * sg)));
      const best = evals[i].best;
      let cls = best && best.from === p.from && best.to === p.to ? 'melhor' : 'boa';
      if (cls !== 'melhor') for (const [c, lim] of CLASS) if (drop >= lim) { cls = c; break; }
      // mate dado é sempre o melhor
      if (p.san.endsWith('#')) cls = 'melhor';
      counts[p.color][cls]++;
      acc[p.color].push(Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669)));
      return { san: p.san, from: p.from, to: p.to, color: p.color, fen: p.fen, e: after, cls, best: cls === 'melhor' ? null : best };
    });
    const avg = a => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
    return { hand, status: 'done', startFen: this.startFen, e0: clampE(evals[0].e), plies: out, acc: { w: avg(acc.w), b: avg(acc.b) }, counts, cut: this.plies.length > plies.length, names: this.anNames };
  }

  destroy() { this.stopAnalysis(); if (super.destroy) super.destroy(); }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (this.phase === 'playing') this.end(1 - i, 'abandono');
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa.`);
    this.update();
  }

  onTimeout() {}

  snapshot(token) {
    const you = this.seatOf(token);
    const myColor = you >= 0 ? this.colorOfSeat(you) : null;
    const turn = this.chess.turn();
    const myTurn = this.phase === 'playing' && myColor === turn;
    const now = Date.now();
    const times = this.clock ? this.times.map((t, c) => (this.phase === 'playing' && !this.paused && (c === 0 ? 'w' : 'b') === turn ? t - (now - this.turnStart) : t)) : null;
    let checkSq = null;
    if (this.chess.inCheck()) {
      const b = this.chess.board();
      for (const row of b) for (const sq of row) if (sq && sq.type === 'k' && sq.color === turn) checkSq = sq.square;
    }
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: 2, you, phase: this.phase, handId: this.handId,
      seats: this.seats.map((p, i) => p ? { ...this.seatInfo(p), color: this.colorOfSeat(i) } : null),
      fen: this.chess.fen(), turn, myColor, myTurn, white: this.white,
      legal: myTurn ? this.chess.moves({ verbose: true }).map(m => ({ from: m.from, to: m.to, promotion: m.promotion || null })) : [],
      lastMove: this.lastMove, checkSq, history: this.history.slice(-60), clock: this.clockKey, times,
      result: this.result, drawOffer: this.drawOffer, ev: this.ev, analysis: this.phase === 'playing' ? null : this.analysis, hostPid: this.hostPid, toAct: -1, turnLeft: 0,
      ...this.common()
    };
  }

  summary() { return { ...super.summary(), clock: this.clockKey }; }
}

module.exports = { ChessTable };
