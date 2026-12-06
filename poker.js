// Motor de Texas Hold'em No-Limit. O servidor é a autoridade: embaralha,
// distribui, valida jogadas e calcula os potes. Cada jogador só recebe as
// próprias cartas (as dos outros só aparecem no showdown).

const crypto = require('crypto');
const { bestHand, compare } = require('./handEval');

const SUITS = 'shdc';
const RANKS = '23456789TJQKA';
const BETTING = ['preflop', 'flop', 'turn', 'river'];

function newDeck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push(r + s);
  for (let i = d.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

const fmt = n => n.toLocaleString('pt-BR');
const SCALE = Number(process.env.TIME_SCALE || 1); // só para testes automáticos

class PokerTable {
  constructor(opts, hooks) {
    this.id = opts.id;
    this.game = 'poker';
    this.name = opts.name;
    this.sb = opts.smallBlind;
    this.bb = opts.bigBlind;
    this.startStack = opts.startStack;
    this.maxSeats = opts.maxSeats;
    this.turnTime = opts.turnTime;
    this.hostPid = opts.hostPid;
    this.createdAt = Date.now();
    this.hooks = hooks; // { update(table), log(table, text) }

    this.seats = Array(this.maxSeats).fill(null);
    this.phase = 'waiting'; // waiting | preflop | flop | turn | river | showdown | ended
    this.handId = 0;
    this.dealer = -1;
    this.sbSeat = -1;
    this.bbSeat = -1;
    this.board = [];
    this.deck = [];
    this.pot = 0;
    this.currentBet = 0;
    this.minRaise = this.bb;
    this.toAct = -1;
    this.deadline = 0;
    this.result = null;
    this.runout = false;
    this.timers = { turn: null, flow: null };
    this.paused = null;      // { by, left, at } — pausa geral (só lógica; não mexe no visual do pôquer)
    this.lastActivity = Date.now();
    this.started = false;
    // níveis de blind (estrutura de torneio): sobem a cada `levelMinutes`
    this.sb0 = this.sb;
    this.levelMinutes = opts.levelMinutes || 0;
    this.level = 0;
    this.levelStart = 0;
    // torneio: sem recompra; quem zera é eliminado; o último com fichas vence
    this.mode = opts.mode === 'torneio' ? 'torneio' : 'cash';
    if (this.mode === 'torneio' && !this.levelMinutes) this.levelMinutes = 10;
    this.places = []; // eliminados na ordem (o primeiro a sair fica em último)
    this.champion = null;
    this.hist = null; this.lastHand = null; // histórico para o replay da última mão
  }

  minPlayers() { return 2; }
  hostSeat() {
    const h = this.seats.findIndex(p => p && p.pid === this.hostPid);
    return h !== -1 ? h : this.seats.findIndex(p => p && !p.bot);
  }
  isHost(token) { const i = this.seatOf(token); return i !== -1 && i === this.hostSeat(); }
  hostInfo() { const h = this.hostSeat(); return h === -1 ? null : { seat: h, name: this.seats[h].name }; }
  start(token) {
    if (this.started) return null;
    if (!this.isHost(token)) return 'Só o anfitrião pode iniciar.';
    if (this.seats.filter(p => this.eligible(p)).length < 2) return 'Precisa de pelo menos 2 jogadores sentados.';
    this.started = true;
    this.levelStart = Date.now();
    this.log('▶️ A partida começou!');
    this.update();
    this.maybeStart();
    return null;
  }

  static blindFor(sb0, level) {
    const MULT = [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200];
    let v = sb0 * MULT[Math.min(level, MULT.length - 1)];
    const step = v < 10 ? 1 : v < 100 ? 5 : v < 1000 ? 25 : 100;
    return Math.max(1, Math.round(v / step) * step);
  }

  levelInfo() {
    if (!this.levelMinutes || !this.started) return null;
    const dur = this.levelMinutes * 60000;
    const next = this.levelStart + (this.level + 1) * dur;
    const nsb = PokerTable.blindFor(this.sb0, this.level + 1);
    return { level: this.level + 1, nextIn: Math.max(0, next - Date.now()), nextSb: nsb, nextBb: nsb * 2, minutes: this.levelMinutes };
  }

  // ---------- utilidades ----------
  update() { this.lastActivity = Date.now(); this.hooks.update(this); }
  log(text) { this.hooks.log(this, text); }
  seatOf(token) { return this.seats.findIndex(p => p && p.token === token); }
  seatedCount() { return this.seats.filter(Boolean).length; }
  isBetting() { return BETTING.includes(this.phase); }
  inHandPlayers() { return this.seats.filter(p => p && p.inHand && !p.folded); }

  eligible(p) { return p && p.stack > 0 && !p.sitOut && p.connected && !p.leaving; }

  nextSeat(from, pred) {
    for (let k = 1; k <= this.maxSeats; k++) {
      const i = (from + k + this.maxSeats) % this.maxSeats;
      if (pred(this.seats[i], i)) return i;
    }
    return -1;
  }

  clearTimer(name) {
    if (this.timers[name]) { clearTimeout(this.timers[name]); this.timers[name] = null; }
  }

  later(ms, fn) {
    this.clearTimer('flow');
    this._flow = { fn, at: Date.now() + ms * SCALE };
    this.timers.flow = setTimeout(() => { this.timers.flow = null; this._flow = null; if (this.paused) this._flowFn = fn, this._flowLeft = 0; else fn(); }, ms * SCALE);
  }

  // pausa geral: a vez, o andamento da mão e o nível dos blinds congelam
  pause(token, on) {
    const i = this.seatOf(token);
    if (i === -1) return 'Só quem está jogando pode pausar.';
    if (on) {
      if (this.paused) return null;
      if (!this.started || ['waiting', 'ended'].includes(this.phase)) return 'Não dá para pausar agora.';
      const left = this.timers.turn ? Math.max(1000, this.deadline - Date.now()) : this.turnTime * 1000;
      this.clearTimer('turn');
      if (this.timers.flow && this._flow) { this._flowLeft = Math.max(0, this._flow.at - Date.now()); this._flowFn = this._flow.fn; this.clearTimer('flow'); }
      this.paused = { by: this.seats[i].name, left, at: Date.now() };
      this.log(`⏸️ ${this.seats[i].name} pausou o jogo.`);
    } else {
      if (!this.paused) return null;
      const { left, at } = this.paused;
      this.paused = null;
      if (this.levelStart) this.levelStart += Date.now() - at;
      this.log(`▶️ ${this.seats[i].name} retomou o jogo.`);
      if (this.toAct >= 0) {
        this.deadline = Date.now() + left;
        this.timers.turn = setTimeout(() => this.onTimeout(), left * SCALE);
      }
      if (this._flowFn) { const fn = this._flowFn, ms = this._flowLeft; this._flowFn = null; this.later(ms / SCALE, fn); }
    }
    this.update();
    return null;
  }

  destroy() { this.clearTimer('turn'); this.clearTimer('flow'); clearTimeout(this._botTimer); this._botTimer = null; }

  // ---------- jogadores ----------
  sit(player, seatIdx) {
    const existing = this.seatOf(player.token);
    if (existing !== -1) {
      const p = this.seats[existing];
      if (p.leaving) { p.leaving = false; this.update(); return null; }
      return 'Você já está sentado nesta mesa.';
    }
    if (this.mode === 'torneio' && this.started && !player.bot) return 'O torneio já começou: assista e entre no próximo.';
    if (seatIdx == null || seatIdx < 0 || seatIdx >= this.maxSeats) {
      seatIdx = this.seats.findIndex(s => !s);
    }
    if (seatIdx === -1 && !player.bot) {
      // mesa cheia: a pessoa entra no lugar de um bot (na hora, ou na próxima mão se o bot estiver jogando)
      const bi = this.seats.findIndex(s => s && s.bot && !s.leaving);
      if (bi === -1) return 'A mesa está cheia.';
      const busy = this.isBetting() || this.phase === 'showdown';
      if (!busy) { this.log(`🤖 ${this.seats[bi].name} cedeu o lugar.`); this.seats[bi] = null; seatIdx = bi; }
      else {
        if ((this.waitSeat || []).some(w => w.token === player.token)) return null;
        this.seats[bi].leaving = true;
        (this.waitSeat = this.waitSeat || []).push({ token: player.token, pid: player.pid, name: player.name });
        this.log(`${player.name} entra no lugar de 🤖 ${this.seats[bi].name} na próxima mão.`);
        this.update(); return null;
      }
    }
    if (seatIdx === -1) return 'A mesa está cheia.';
    if (this.seats[seatIdx]) return 'Esse lugar já está ocupado.';
    this.seats[seatIdx] = {
      token: player.token, pid: player.pid, name: player.name, bot: !!player.bot,
      stack: this.startStack, cards: [], bet: 0, total: 0,
      folded: false, allIn: false, acted: false, inHand: false,
      sitOut: false, connected: true, leaving: false, last: null,
      timeouts: 0, shown: false, discAt: 0, rebuys: 0
    };
    this.log(`${player.name} sentou na mesa.`);
    this.update();
    this.maybeStart();
    return null;
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (this.isBetting() && p.inHand) {
      p.leaving = true;
      if (p.folded) { this.update(); return; }
      if (this.toAct === i) { this.act(token, 'fold'); }
      else {
        p.folded = true; p.last = { type: 'fold' };
        if (this.inHandPlayers().length === 1) { this.clearTimer('turn'); this.winWithoutShowdown(); }
        else this.update();
      }
      this.log(`${p.name} saiu da mesa.`);
      return; // o lugar é liberado no fim da mão
    }
    if (p.inHand && (this.phase === 'showdown')) { p.leaving = true; this.update(); return; }
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa.`);
    this.update();
  }

  updateProfile(token, name) {
    const i = this.seatOf(token);
    if (i === -1) return;
    this.seats[i].name = name;
    this.update();
  }

  setConnected(token, connected) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    p.connected = connected;
    p.discAt = connected ? 0 : Date.now();
    if (connected && p.discOut) { p.sitOut = false; p.discOut = false; p.timeouts = 0; }
    if (connected) this.maybeStart();
    this.update();
  }

  setSitOut(token, value) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (p.out && !value) return; // eliminado do torneio
    p.sitOut = !!value;
    if (!value) p.timeouts = 0;
    this.update();
    if (!value) this.maybeStart();
  }

  rebuy(token) {
    const i = this.seatOf(token);
    if (i === -1) return 'Você não está sentado.';
    if (this.mode === 'torneio') return 'No torneio não tem recompra.';
    const p = this.seats[i];
    if (p.inHand && this.isBetting()) return 'Espere a mão acabar.';
    if (p.stack >= this.startStack) return 'Você ainda tem fichas suficientes.';
    p.stack = this.startStack;
    p.rebuys++;
    p.sitOut = false;
    this.log(`${p.name} recomprou ${fmt(this.startStack)} fichas.`);
    this.update();
    this.maybeStart();
    return null;
  }

  showCards(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (!p.cards.length || this.isBetting()) return;
    p.shown = true;
    this.update();
  }

  // Remove quem saiu ou ficou desconectado por muito tempo (entre mãos)
  sweep() {
    if (this.isBetting() || this.phase === 'showdown') return;
    let changed = false;
    this.seats.forEach((p, i) => {
      if (!p) return;
      if (p.leaving || (!p.connected && Date.now() - p.discAt > 10 * 60 * 1000)) {
        this.seats[i] = null; changed = true;
      }
    });
    // quem pediu para entrar no lugar de um bot senta agora
    while (this.waitSeat && this.waitSeat.length && this.seats.some(s => !s)) { const w = this.waitSeat.shift(); if (this.seatOf(w.token) === -1) this.sit(w, null); changed = true; }
    if (changed) this.update();
  }

  // ---------- fluxo da mão ----------
  maybeStart() {
    if (this.phase !== 'waiting' || !this.started) return;
    if (this.timers.flow) return;
    if (this.seats.filter(p => this.eligible(p)).length < 2) return;
    this.later(1800, () => this.startHand());
  }

  startHand() {
    this.sweep();
    const players = this.seats.filter(p => this.eligible(p));
    if (players.length < 2) {
      this.phase = 'waiting';
      this.toAct = -1;
      this.update();
      return;
    }
    this.handId++;
    this.result = null;
    this.board = [];
    this.pot = 0;
    this.runout = false;
    if (this.levelMinutes) {
      const lvl = Math.floor((Date.now() - this.levelStart) / (this.levelMinutes * 60000));
      if (lvl !== this.level) {
        this.level = lvl;
        this.sb = PokerTable.blindFor(this.sb0, lvl);
        this.bb = this.sb * 2;
        this.log(`⏫ Blinds subiram para ${fmt(this.sb)}/${fmt(this.bb)} (nível ${lvl + 1}).`);
        this.blindUp = this.handId;
      }
    }
    this.deck = newDeck();
    this.seats.forEach(p => {
      if (!p) return;
      Object.assign(p, {
        cards: [], bet: 0, total: 0, folded: false, allIn: false,
        acted: false, last: null, shown: false, inHand: this.eligible(p)
      });
    });

    const inHand = p => p && p.inHand;
    this.dealer = this.nextSeat(this.dealer, inHand);
    if (players.length === 2) {
      this.sbSeat = this.dealer;
      this.bbSeat = this.nextSeat(this.dealer, inHand);
    } else {
      this.sbSeat = this.nextSeat(this.dealer, inHand);
      this.bbSeat = this.nextSeat(this.sbSeat, inHand);
    }
    this.currentBet = 0;
    this.postBlind(this.sbSeat, this.sb, 'sb');
    this.postBlind(this.bbSeat, this.bb, 'bb');
    this.currentBet = this.bb;
    this.minRaise = this.bb;

    for (let r = 0; r < 2; r++) {
      let i = this.dealer;
      for (let k = 0; k < players.length; k++) {
        i = this.nextSeat(i, inHand);
        this.seats[i].cards.push(this.deck.pop());
      }
    }
    this.phase = 'preflop';
    this.toAct = -1;
    this.hist = { handId: this.handId, sb: this.sb, bb: this.bb, dealer: this.dealer, sbSeat: this.sbSeat, bbSeat: this.bbSeat,
      seats: this.seats.map((p, i) => (p && p.inHand ? { i, pid: p.pid, name: p.name, stack: p.stack + p.bet, cards: p.cards.slice() } : null)).filter(Boolean),
      steps: [], board: [] };
    this.update();

    // tempo para a animação de distribuição antes da primeira jogada
    const dealMs = 600 + players.length * 2 * 140;
    this.later(dealMs, () => {
      const n = this.nextToAct(this.bbSeat);
      if (n === -1) this.endRound(); else this.setTurn(n);
    });
  }

  postBlind(i, amount, type) {
    const p = this.seats[i];
    const amt = Math.min(amount, p.stack);
    this.put(p, amt);
    p.last = { type, amount: amt };
  }

  put(p, amt) {
    p.stack -= amt;
    p.bet += amt;
    p.total += amt;
    if (p.stack === 0) p.allIn = true;
  }

  nextToAct(from) {
    const canAct = this.seats.filter(p => p && p.inHand && !p.folded && !p.allIn);
    if (canAct.length === 0) return -1;
    if (canAct.length === 1 && canAct[0].bet >= this.currentBet) {
      // ninguém mais pode responder; se ainda não agiu e não deve nada, encerra
      const others = this.inHandPlayers().length;
      if (others > 1) return -1;
    }
    return this.nextSeat(from, p =>
      p && p.inHand && !p.folded && !p.allIn && (!p.acted || p.bet < this.currentBet));
  }

  setTurn(i) {
    this.toAct = i;
    this.deadline = Date.now() + this.turnTime * 1000;
    this.clearTimer('turn');
    if (this.paused) { this.paused.left = this.turnTime * 1000; this.update(); return; }
    this.timers.turn = setTimeout(() => this.onTimeout(), (this.turnTime * 1000 + 300) * SCALE);
    this.update();
  }

  onTimeout() {
    this.timers.turn = null;
    const p = this.seats[this.toAct];
    if (!p) return;
    p.timeouts++;
    const canCheck = p.bet >= this.currentBet;
    if (!p.connected) { p.sitOut = true; p.discOut = true; } else if (p.timeouts >= 2) p.sitOut = true;
    this.act(p.token, canCheck ? 'check' : 'fold', 0, true);
  }

  legal(p) {
    const toCall = Math.max(0, this.currentBet - p.bet);
    const maxTo = p.bet + p.stack;
    const minTo = Math.min(maxTo, this.currentBet === 0 ? this.bb : this.currentBet + this.minRaise);
    return {
      toCall: Math.min(toCall, p.stack),
      canCheck: toCall === 0,
      canRaise: maxTo > this.currentBet,
      minRaiseTo: minTo,
      maxRaiseTo: maxTo,
      isBet: this.currentBet === 0,
      currentBet: this.currentBet,
      myBet: p.bet
    };
  }

  act(token, type, amount = 0, fromTimeout = false) {
    if (this.paused && !fromTimeout) return 'O jogo está pausado.';
    if (!this.isBetting()) return 'Nenhuma mão em andamento.';
    const i = this.seatOf(token);
    if (i === -1 || i !== this.toAct) return 'Não é a sua vez.';
    const p = this.seats[i];
    const toCall = this.currentBet - p.bet;

    switch (type) {
      case 'fold':
        p.folded = true;
        p.last = { type: 'fold' };
        break;
      case 'check':
        if (toCall > 0) return 'Você precisa pagar ou desistir.';
        p.last = { type: 'check' };
        break;
      case 'call': {
        if (toCall <= 0) { p.last = { type: 'check' }; break; }
        const amt = Math.min(toCall, p.stack);
        this.put(p, amt);
        p.last = { type: p.allIn ? 'allin' : 'call', amount: p.bet };
        break;
      }
      case 'raise': {
        amount = Math.floor(Number(amount) || 0);
        const maxTo = p.bet + p.stack;
        if (amount >= maxTo) return this.act(token, 'allin');
        const minTo = this.currentBet === 0 ? this.bb : this.currentBet + this.minRaise;
        if (amount < minTo) return `A aposta mínima é ${fmt(minTo)}.`;
        const wasBet = this.currentBet === 0;
        this.minRaise = amount - this.currentBet;
        this.currentBet = amount;
        this.put(p, amount - p.bet);
        this.reopen(i);
        p.last = { type: wasBet ? 'bet' : 'raise', amount };
        break;
      }
      case 'allin': {
        const newBet = p.bet + p.stack;
        if (newBet > this.currentBet) {
          const raise = newBet - this.currentBet;
          if (raise >= this.minRaise) this.minRaise = raise;
          this.currentBet = newBet;
          this.reopen(i);
        }
        this.put(p, p.stack);
        p.last = { type: 'allin', amount: p.bet };
        break;
      }
      default:
        return 'Jogada inválida.';
    }
    p.acted = true;
    if (this.hist) this.hist.steps.push({ st: this.phase, seat: i, t: p.last.type, amt: p.last.amount || 0, pot: this.pot + this.seats.reduce((a, q) => a + (q ? q.bet : 0), 0) });
    if (!fromTimeout) p.timeouts = 0;
    this.clearTimer('turn');
    this.toAct = -1;
    this.afterAction(i);
    return null;
  }

  reopen(raiser) {
    this.seats.forEach((q, j) => { if (q && j !== raiser && q.inHand && !q.folded && !q.allIn) q.acted = false; });
  }

  afterAction(i) {
    if (this.inHandPlayers().length === 1) { this.winWithoutShowdown(); return; }
    const n = this.nextToAct(i);
    if (n === -1) this.endRound();
    else this.setTurn(n);
  }

  collectBets() {
    this.seats.forEach(p => {
      if (!p) return;
      this.pot += p.bet;
      p.bet = 0;
      p.acted = false;
      if (p.last && !['fold', 'allin'].includes(p.last.type)) p.last = null;
    });
    this.currentBet = 0;
    this.minRaise = this.bb;
  }

  endRound() {
    this.clearTimer('turn');
    this.toAct = -1;
    this.update(); // mostra a última jogada antes de recolher as fichas
    this.later(650, () => {
      this.collectBets();
      this.update();
      if (this.phase === 'river') { this.later(700, () => this.showdown()); return; }
      const canAct = this.seats.filter(p => p && p.inHand && !p.folded && !p.allIn).length;
      if (canAct <= 1) this.runout = true; // todos all-in: revela e corre o board
      this.later(this.runout ? 1100 : 600, () => this.nextStreet());
    });
  }

  nextStreet() {
    this.deck.pop(); // queima
    if (this.phase === 'preflop') { this.board.push(this.deck.pop(), this.deck.pop(), this.deck.pop()); this.phase = 'flop'; }
    else if (this.phase === 'flop') { this.board.push(this.deck.pop()); this.phase = 'turn'; }
    else if (this.phase === 'turn') { this.board.push(this.deck.pop()); this.phase = 'river'; }
    if (this.hist) { this.hist.board = this.board.slice(); this.hist.steps.push({ st: this.phase, board: this.board.slice(), pot: this.pot }); }
    this.update();
    const flipMs = this.phase === 'flop' ? 900 : 550;
    if (this.runout) {
      this.later(flipMs + 1300, () => {
        if (this.phase === 'river') this.showdown(); else this.nextStreet();
      });
      return;
    }
    this.later(flipMs, () => {
      const n = this.nextToAct(this.dealer);
      if (n === -1) this.endRound(); else this.setTurn(n);
    });
  }

  winWithoutShowdown() {
    this.clearTimer('turn');
    this.toAct = -1;
    this.update();
    this.later(600, () => {
      this.collectBets();
      const winIdx = this.seats.findIndex(p => p && p.inHand && !p.folded);
      const w = this.seats[winIdx];
      const amount = this.pot;
      w.stack += amount;
      this.pot = 0;
      this.result = { showdown: false, winners: [{ seat: winIdx, amount, handName: null, best: [] }], pots: [amount] };
      this.recordStats({ [winIdx]: amount });
      this.phase = 'ended';
      this.log(`${w.name} levou ${fmt(amount)} fichas.`);
      this.update();
      this.later(3800, () => this.finishHand());
    });
  }

  recordStats(won) {
    this.seats.forEach((p, i) => {
      if (!p || !p.inHand) return;
      const w = won[i] || 0;
      this.hooks.stat(p.pid, p.name, 'poker', st => {
        st.hands++;
        st.net += w - p.total;
        if (w > 0) { st.won++; st.best = Math.max(st.best, w); }
      });
    });
  }

  buildPots() {
    const contrib = this.seats.map((p, i) => p && p.inHand ? { i, total: p.total, folded: p.folded } : null).filter(Boolean);
    const levels = [...new Set(contrib.map(c => c.total).filter(t => t > 0))].sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    for (const lvl of levels) {
      let amount = 0;
      contrib.forEach(c => { amount += Math.max(0, Math.min(c.total, lvl) - prev); });
      const eligible = contrib.filter(c => !c.folded && c.total >= lvl).map(c => c.i);
      if (eligible.length === 0 && pots.length) pots[pots.length - 1].amount += amount;
      else if (amount > 0) pots.push({ amount, eligible });
      prev = lvl;
    }
    // segurança: qualquer diferença vai para o pote principal
    const sum = pots.reduce((s, p) => s + p.amount, 0);
    if (pots.length && sum !== this.pot) pots[0].amount += this.pot - sum;
    // junta potes com os mesmos elegíveis
    const merged = [];
    pots.forEach(pt => {
      const last = merged[merged.length - 1];
      if (last && last.eligible.join() === pt.eligible.join()) last.amount += pt.amount;
      else merged.push({ ...pt });
    });
    return merged;
  }

  showdown() {
    this.phase = 'showdown';
    const hands = {};
    this.seats.forEach((p, i) => {
      if (p && p.inHand && !p.folded) hands[i] = bestHand([...p.cards, ...this.board]);
    });
    const pots = this.buildPots();
    const won = {};
    pots.forEach(pot => {
      let best = null, winners = [];
      pot.eligible.forEach(i => {
        const h = hands[i];
        const c = best ? compare(h.score, best) : 1;
        if (c > 0) { best = h.score; winners = [i]; }
        else if (c === 0) winners.push(i);
      });
      // ordem a partir da esquerda do dealer para a ficha ímpar
      winners.sort((a, b) => ((a - this.dealer - 1 + this.maxSeats) % this.maxSeats) - ((b - this.dealer - 1 + this.maxSeats) % this.maxSeats));
      const share = Math.floor(pot.amount / winners.length);
      let rest = pot.amount - share * winners.length;
      winners.forEach(i => {
        const amt = share + (rest > 0 ? 1 : 0);
        if (rest > 0) rest--;
        won[i] = (won[i] || 0) + amt;
      });
    });
    const winners = Object.entries(won).map(([i, amount]) => {
      i = Number(i);
      this.seats[i].stack += amount;
      return { seat: i, amount, handName: hands[i].name, best: hands[i].cards };
    }).sort((a, b) => b.amount - a.amount);
    const reveals = {};
    Object.keys(hands).forEach(i => { reveals[i] = hands[i].name; });
    this.pot = 0;
    this.result = { showdown: true, winners, reveals, pots: pots.map(p => p.amount) };
    this.recordStats(won);
    winners.forEach(w => {
      const p = this.seats[w.seat];
      const cat = hands[w.seat].score[0];
      this.hooks.stat(p.pid, p.name, 'poker', st => {
        if (cat === 9) st.royal = (st.royal || 0) + 1;
        if (cat >= 7) st.monster = (st.monster || 0) + 1;
        if (p.allIn) st.allinWins = (st.allinWins || 0) + 1;
      });
    });
    winners.forEach(w => this.log(`${this.seats[w.seat].name} ganhou ${fmt(w.amount)} com ${w.handName}.`));
    this.update();
    this.later(6500, () => this.finishHand());
  }

  finishHand() {
    // replay: guarda a mão que acabou (as cartas de cada um só são mostradas a quem tem direito)
    if (this.hist && this.result) {
      const r = this.result;
      this.lastHand = { ...this.hist, board: this.board.slice(), showdown: !!r.showdown, reveals: r.reveals || {},
        winners: (r.winners || []).map(w => ({ seat: w.seat, amount: w.amount, handName: w.handName || null })),
        shown: this.seats.map((p, i) => (p && p.shown ? i : -1)).filter(i => i >= 0) };
    }
    this.hist = null;
    if (this.mode === 'torneio' && this.started) {
      // quem zerou está fora (ordem: quem tinha menos antes da mão sai antes)
      const out = this.seats.map((p, i) => (p && p.stack <= 0 && !p.out ? i : -1)).filter(i => i >= 0);
      out.forEach(i => { const p = this.seats[i]; p.out = true; p.sitOut = true; this.places.unshift({ pid: p.pid, name: p.name }); this.log(`☠️ ${p.name} foi eliminado do torneio.`); });
      const alive = this.seats.filter(p => p && !p.out && p.stack > 0);
      if (alive.length === 1 && this.seats.filter(p => p && (p.out || p.stack > 0)).length >= 2) {
        const w = alive[0];
        this.champion = { pid: w.pid, name: w.name };
        this.places.unshift({ pid: w.pid, name: w.name });
        this.log(`🏆 ${w.name} venceu o torneio!`);
        this.hooks.stat(w.pid, w.name, 'poker', st => { st.titles = (st.titles || 0) + 1; });
        this.phase = 'waiting'; this.toAct = -1; this.started = false;
        this.seats.forEach(p => { if (p) { p.inHand = false; p.cards = []; p.last = null; p.bet = 0; } });
        this.board = [];
        this.update();
        // nova rodada do torneio quando o anfitrião apertar Iniciar: todo mundo volta com as fichas iniciais
        this.later(12000, () => { this.seats.forEach(p => { if (p) { p.stack = this.startStack; p.out = false; p.sitOut = false; } }); this.sb = this.sb0; this.bb = this.sb0 * 2; this.level = 0; this.places = []; this.champion = null; this.update(); });
        return;
      }
    }
    this.phase = 'waiting';
    this.toAct = -1;
    this.seats.forEach((p, i) => {
      if (!p) return;
      if (p.leaving) this.seats[i] = null;
    });
    // mantém o resultado visível até a próxima distribuição
    const players = this.seats.filter(p => this.eligible(p));
    if (players.length >= 2) { this.startHand(); }
    else {
      this.seats.forEach(p => { if (p) { p.inHand = false; p.cards = []; p.last = null; p.bet = 0; } });
      this.board = [];
      this.result = null;
      this.update();
    }
  }

  // ---------- visão de cada jogador ----------
  snapshot(token) {
    const you = this.seatOf(token);
    const showdown = this.result && this.result.showdown;
    const seats = this.seats.map((p, i) => {
      if (!p) return null;
      let cards = [];
      if (p.cards.length && p.inHand) {
        const reveal = p.token === token
          || (showdown && this.result.reveals[i] && (this.phase === 'showdown'))
          || (this.runout && !p.folded)
          || p.shown;
        if (reveal) cards = p.cards;
        else if (!p.folded) cards = ['??', '??'];
      }
      return {
        pid: p.pid, name: p.name, photo: this.hooks.photo(p.pid), stack: p.stack, bet: p.bet,
        folded: p.folded, allIn: p.allIn, inHand: p.inHand, sitOut: p.sitOut,
        connected: p.connected, leaving: p.leaving, last: p.last, cards, shown: p.shown, bot: !!p.bot,
        handName: showdown && this.phase === 'showdown' ? this.result.reveals[i] || null : null
      };
    });
    const me = you >= 0 ? this.seats[you] : null;
    let myHand = null;
    if (me && me.inHand && me.cards.length === 2) {
      if (this.board.length >= 3) myHand = bestHand([...me.cards, ...this.board]).desc;
      else {
        // antes do flop: par na mão, ou as duas cartas (mesmo naipe ajuda)
        const RK = '23456789TJQKA', v = c => RK.indexOf(c[0]) + 2, NM = { 14: 'Ás', 13: 'Rei', 12: 'Dama', 11: 'Valete' }, PL = { 14: 'Ases', 13: 'Reis', 12: 'Damas', 11: 'Valetes' };
        const [x, y] = me.cards.map(v).sort((p, q) => q - p), n1 = k => NM[k] || String(k);
        myHand = x === y ? 'Par de ' + (PL[x] || x) : n1(x) + ' e ' + n1(y) + (me.cards[0][1] === me.cards[1][1] ? ' do mesmo naipe' : '');
      }
    }
    const totalBets = this.seats.reduce((s, p) => s + (p ? p.bet : 0), 0);
    return {
      id: this.id, game: this.game, name: this.name, sb: this.sb, bb: this.bb,
      startStack: this.startStack, maxSeats: this.maxSeats, turnTime: this.turnTime,
      handId: this.handId, phase: this.phase, board: this.board, pot: this.pot,
      totalPot: this.pot + totalBets, currentBet: this.currentBet,
      dealer: this.dealer, sbSeat: this.sbSeat, bbSeat: this.bbSeat,
      toAct: this.toAct, turnLeft: this.toAct >= 0 ? (this.paused ? this.paused.left : Math.max(0, this.deadline - Date.now())) : 0, paused: this.paused ? { by: this.paused.by } : null,
      seats, you, myHand,
      actions: me && this.toAct === you && this.isBetting() ? this.legal(me) : null,
      result: this.result, hostPid: this.hostPid,
      started: this.started, host: this.hostInfo(), botLevel: this.botLevel, minPlayers: 2, levelInfo: this.levelInfo(), blindUp: this.blindUp === this.handId,
      me: me ? { sitOut: me.sitOut, stack: me.stack, canRebuy: this.mode !== 'torneio' && me.stack < this.startStack && !(me.inHand && this.isBetting()) } : null,
      mode: this.mode, places: this.places, champion: this.champion, lastHand: this.replayFor(token)
    };
  }

  // replay da última mão visto por este jogador: cartas próprias, as mostradas e as do showdown
  replayFor(token) {
    const H = this.lastHand;
    if (!H) return null;
    const mePid = (this.seats.find(p => p && p.token === token) || {}).pid;
    return { ...H, seats: H.seats.map(x => ({ ...x, cards: x.pid === mePid || (H.showdown && H.reveals[x.i]) || H.shown.includes(x.i) ? x.cards : null })) };
  }

  summary() {
    const players = this.seats.filter(Boolean);
    return {
      id: this.id, game: this.game, name: this.name, sb: this.sb, bb: this.bb, hostPid: this.hostPid,
      startStack: this.startStack, maxSeats: this.maxSeats, turnTime: this.turnTime,
      seated: players.length,
      players: players.map(p => ({ name: p.name, photo: this.hooks.photo(p.pid) })),
      playing: this.phase !== 'waiting', mode: this.mode, started: this.started, createdAt: this.createdAt, botLevel: this.botLevel, bots: this.seats.filter(p => p && p.bot).length
    };
  }
}

module.exports = { PokerTable };
