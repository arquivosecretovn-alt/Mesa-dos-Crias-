// Conquista: jogo de estratégia de territórios (inspirado nos clássicos de guerra de tabuleiro).
// Reforço com bônus de continente, ataque com até 3 dados de cada lado, ocupação, remanejamento,
// cartas com troca e objetivos secretos (ou conquista do mundo, à escolha do anfitrião).
const { BaseTable, SCALE } = require('./base');
const MAPDATA = require('./war-data');

const TERR = MAPDATA.terr.map(t => t.id);
const IDX = Object.fromEntries(TERR.map((id, i) => [id, i]));
const ADJ = TERR.map(id => MAPDATA.adj[id].map(n => IDX[n]));
const CONT = MAPDATA.cont;
const CONT_OF = MAPDATA.terr.map(t => t.cont);
const CONT_TERR = {};
MAPDATA.terr.forEach((t, i) => { (CONT_TERR[t.cont] = CONT_TERR[t.cont] || []).push(i); });

const COLORS = [
  { id: 'azul', name: 'azuis', hex: '#3b82f6' }, { id: 'vermelho', name: 'vermelhos', hex: '#ef4444' },
  { id: 'verde', name: 'verdes', hex: '#22c55e' }, { id: 'amarelo', name: 'amarelos', hex: '#eab308' },
  { id: 'roxo', name: 'roxos', hex: '#a855f7' }, { id: 'laranja', name: 'laranjas', hex: '#f97316' }
];
const TRADE = [4, 6, 8, 10, 12, 15];
const tradeValue = n => (n < TRADE.length ? TRADE[n] : 15 + (n - TRADE.length + 1) * 5);
const SYMS = ['▲', '■', '●', '★'];

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const d6 = () => 1 + Math.floor(Math.random() * 6);

const CONT_GOALS = [
  { c: ['an', 'af'] }, { c: ['an', 'oc'] }, { c: ['asia', 'as'] }, { c: ['asia', 'af'] },
  { c: ['eu', 'as'], plus: true }, { c: ['eu', 'oc'], plus: true }
];

class WarTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: Math.max(2, Math.min(6, opts.maxSeats || 6)) }, hooks);
    this.game = 'war';
    this.mode = opts.mode === 'mundo' ? 'mundo' : 'objetivos';
    this.reset();
  }

  reset() {
    this.own = TERR.map(() => -1);
    this.arm = TERR.map(() => 0);
    this.ps = Array(this.maxSeats).fill(null);
    this.order = [];
    this.cur = 0;
    this.stage = null;
    this.pools = [];
    this.occ = null;
    this.frozen = {};
    this.conquered = false;
    this.trades = 0;
    this.deck = [];
    this.discard = [];
    this.round = 0;
    this.result = null;
    this.lastRoll = null;
  }

  minPlayers() { return 2; }
  extraSeat() { return {}; }

  maybeStart() {
    if (this.phase !== 'waiting' || this.timers.flow || !this.started) return;
    const ready = this.seats.filter(p => p && p.connected && !p.leaving).length;
    if (ready < 2) return;
    this.later(1500, () => this.startGame());
  }

  // ---------- início ----------
  startGame() {
    const seated = this.seats.map((p, i) => (p && !p.leaving && p.connected ? i : -1)).filter(i => i >= 0);
    if (seated.length < 2) { this.phase = 'waiting'; this.update(); return; }
    this.reset();
    this.handId++;
    this.order = shuffle(seated.slice());
    this.order.forEach(i => { this.ps[i] = { alive: true, cards: [], goal: null, color: i, kills: 0, conquests: 0 }; });
    // territórios distribuídos como nas cartas: um exército em cada
    const terrs = shuffle(TERR.map((_, i) => i));
    terrs.forEach((t, k) => { this.own[t] = this.order[k % this.order.length]; this.arm[t] = 1; });
    // baralho: um por território (símbolos alternados) + 2 coringas
    this.deck = shuffle([...TERR.map((_, i) => ({ t: i, s: i % 3 })), { t: -1, s: 3 }, { t: -1, s: 3 }]);
    if (this.mode === 'objetivos') this.dealGoals();
    this.phase = 'playing';
    this.round = 1;
    this.cur = 0;
    this.push({ type: 'start' });
    this.log(`🌍 Começou o Conquista (${this.mode === 'mundo' ? 'conquistar o mundo' : 'objetivos secretos'})! Na 1ª rodada só se distribuem exércitos.`);
    this.beginTurn();
  }

  dealGoals() {
    const pool = [];
    CONT_GOALS.forEach(g => pool.push({ k: 'conts', c: g.c, plus: !!g.plus }));
    pool.push({ k: 'terr', n: 24, min: 1 });
    pool.push({ k: 'terr', n: 18, min: 2 });
    this.order.forEach(s => pool.push({ k: 'kill', target: s }));
    shuffle(pool);
    for (const s of this.order) {
      const k = pool.findIndex(g => !(g.k === 'kill' && g.target === s));
      this.ps[s].goal = pool.splice(k, 1)[0];
    }
  }

  goalText(g) {
    if (!g) return 'Conquistar todos os territórios do mapa.';
    if (g.k === 'terr') return g.min > 1 ? `Conquistar ${g.n} territórios com pelo menos ${g.min} exércitos em cada.` : `Conquistar ${g.n} territórios à sua escolha.`;
    if (g.k === 'kill') return `Destruir totalmente os exércitos ${COLORS[g.target].name}. (Se outro jogador fizer isso antes, seu objetivo vira conquistar 24 territórios.)`;
    const names = g.c.map(c => CONT[c].name);
    return `Conquistar ${names.join(' e ')}${g.plus ? ' e mais um continente à sua escolha' : ''}.`;
  }

  // ---------- turno ----------
  get seat() { return this.order[this.cur]; }

  beginTurn() {
    const s = this.seat;
    const P = this.ps[s];
    this.stage = 'reinforce';
    this.frozen = {};
    this.conquered = false;
    this.occ = null;
    const mine = this.terrOf(s);
    this.pools = [{ n: Math.max(3, Math.floor(mine.length / 2)), cont: null }];
    Object.keys(CONT_TERR).forEach(c => { if (CONT_TERR[c].every(t => this.own[t] === s)) this.pools.push({ n: CONT[c].bonus, cont: c }); });
    this.push({ type: 'turn', seat: s, round: this.round });
    this.armTurn();
    this.update();
    if (P.cards.length >= 5) this.log(`🃏 ${this.seats[s] ? this.seats[s].name : 'Jogador'} tem 5 cartas e precisa trocar.`);
  }

  armTurn() {
    const p = this.seats[this.seat];
    if (p && !p.connected) {
      this.toAct = this.seat;
      this.deadline = Date.now() + 4000;
      this.clearTimer('turn');
      if (!this.paused) this.timers.turn = setTimeout(() => { this.timers.turn = null; this.onTimeout(); }, 4000 * SCALE);
      return;
    }
    this.setTurn(this.seat);
  }

  poolLeft() { return this.pools.reduce((a, p) => a + p.n, 0); }
  terrOf(s) { const r = []; this.own.forEach((o, i) => { if (o === s) r.push(i); }); return r; }

  nextTurn() {
    const s = this.seat;
    const P = this.ps[s];
    if (P && P.alive && this.conquered && this.round > 1) {
      const c = this.draw();
      if (c) { P.cards.push(c); this.push({ type: 'card', seat: s }); }
    }
    let k = this.cur;
    for (let n = 0; n < this.order.length; n++) {
      k = (k + 1) % this.order.length;
      if (k === 0) this.round++;
      const ps = this.ps[this.order[k]];
      if (ps && ps.alive) break;
    }
    this.cur = k;
    this.beginTurn();
  }

  draw() {
    if (!this.deck.length) { this.deck = shuffle(this.discard); this.discard = []; }
    return this.deck.pop() || null;
  }

  // ---------- ações ----------
  act(token, type, d = {}) {
    const i = this.seatOf(token);
    if (i === -1) return 'Você não está jogando.';
    if (this.phase !== 'playing') return 'A partida não está em andamento.';
    if (this.paused) return 'O jogo está pausado.';
    if (!this.ps[i] || !this.ps[i].alive) return 'Você está fora desta partida.';
    if (type === 'trade') return this.trade(i, d.cards);
    if (i !== this.seat) return 'Não é a sua vez.';
    const t = Number.isInteger(d.t) ? d.t : IDX[d.t];
    const from = Number.isInteger(d.from) ? d.from : IDX[d.from];
    const to = Number.isInteger(d.to) ? d.to : IDX[d.to];
    let err;
    if (type === 'place') err = this.place(i, t, Math.floor(Number(d.n) || 1));
    else if (type === 'attack') err = this.attack(i, from, to, false);
    else if (type === 'blitz') err = this.attack(i, from, to, true);
    else if (type === 'occupy') err = this.occupy(i, Math.floor(Number(d.n) || 0));
    else if (type === 'endAttack') { if (this.stage !== 'attack') return 'Agora não.'; this.stage = 'fortify'; this.push({ type: 'stage', stage: 'fortify' }); }
    else if (type === 'move') err = this.move(i, from, to, Math.floor(Number(d.n) || 1));
    else if (type === 'endTurn') {
      if (this.stage === 'reinforce' || this.stage === 'occupy') return 'Termine esta etapa primeiro.';
      this.clearTimer('turn');
      this.nextTurn();
      return null;
    } else return 'Ação inválida.';
    if (err) return err;
    if (this.phase === 'playing' && this.stage !== 'done') this.armTurn();
    if (this.phase === 'playing') this.update();
    return null;
  }

  place(s, t, n) {
    if (this.stage !== 'reinforce') return 'A distribuição de exércitos já acabou.';
    if (t == null || this.own[t] !== s) return 'Escolha um território seu.';
    if (this.ps[s].cards.length >= 5) return 'Você tem 5 cartas: troque antes de distribuir.';
    const c = CONT_OF[t];
    const avail = this.pools.filter(p => p.cont === null || p.cont === c).reduce((a, p) => a + p.n, 0);
    if (avail <= 0) return this.pools.some(p => p.n > 0 && p.cont) ? `Esses exércitos são do bônus de ${CONT[this.pools.find(p => p.n > 0 && p.cont).cont].name}.` : 'Sem exércitos para colocar.';
    n = Math.max(1, Math.min(n, avail));
    let left = n;
    // usa primeiro o bônus do continente
    for (const p of this.pools.filter(p => p.cont === c).concat(this.pools.filter(p => p.cont === null))) {
      const k = Math.min(p.n, left); p.n -= k; left -= k;
    }
    this.arm[t] += n;
    this.push({ type: 'place', seat: s, t, n });
    if (this.poolLeft() === 0) this.afterReinforce();
    this.checkWin(s);
    return null;
  }

  afterReinforce() {
    if (this.round === 1) {
      // primeira rodada: ninguém ataca
      this.clearTimer('turn');
      this.later(700, () => this.nextTurn());
      this.stage = 'done';
      return;
    }
    this.stage = 'attack';
    this.push({ type: 'stage', stage: 'attack' });
  }

  validSet(cards) {
    if (cards.length !== 3) return false;
    const syms = cards.map(c => c.s).filter(s => s !== 3);
    if (syms.length < 3) return true; // com coringa sempre forma
    return new Set(syms).size === 1 || new Set(syms).size === 3;
  }

  findSet(cards) {
    const n = cards.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) if (this.validSet([cards[a], cards[b], cards[c]])) return [a, b, c];
    return null;
  }

  trade(s, idx) {
    if (s !== this.seat || this.stage !== 'reinforce') return 'Só dá para trocar cartas no início da sua vez.';
    const P = this.ps[s];
    if (!Array.isArray(idx)) idx = this.findSet(P.cards);
    if (!idx) return 'Você não tem uma troca válida.';
    idx = [...new Set(idx.map(Number))].filter(k => k >= 0 && k < P.cards.length);
    const cards = idx.map(k => P.cards[k]);
    if (!this.validSet(cards)) return 'Troca inválida: 3 símbolos iguais ou 3 diferentes (o ★ vale qualquer um).';
    const value = tradeValue(this.trades++);
    P.cards = P.cards.filter((_, k) => !idx.includes(k));
    this.discard.push(...cards);
    this.pools[0].n += value;
    const bonus = [];
    cards.forEach(c => { if (c.t >= 0 && this.own[c.t] === s) { this.arm[c.t] += 2; bonus.push(c.t); } });
    this.push({ type: 'trade', seat: s, value, bonus });
    this.log(`🃏 ${this.seats[s].name} trocou cartas e recebeu ${value} exércitos${bonus.length ? ` (+2 em ${bonus.map(t => MAPDATA.terr[t].name).join(', ')})` : ''}.`);
    this.armTurn();
    this.update();
    return null;
  }

  roll(from, to) {
    const ad = Math.min(3, this.arm[from] - 1), dd = Math.min(3, this.arm[to]);
    const a = Array.from({ length: ad }, d6).sort((x, y) => y - x);
    const d = Array.from({ length: dd }, d6).sort((x, y) => y - x);
    let la = 0, ld = 0;
    for (let k = 0; k < Math.min(ad, dd); k++) { if (a[k] > d[k]) ld++; else la++; }
    this.arm[from] -= la;
    this.arm[to] -= ld;
    return { a, d, la, ld, ad };
  }

  attack(s, from, to, blitz) {
    if (this.stage !== 'attack') return this.round === 1 ? 'Na primeira rodada ninguém ataca.' : 'Agora não é hora de atacar.';
    if (from == null || to == null || this.own[from] !== s) return 'Ataque a partir de um território seu.';
    if (this.own[to] === s) return 'Esse território já é seu.';
    if (!ADJ[from].includes(to)) return 'Os territórios precisam fazer fronteira.';
    if (this.arm[from] < 2) return 'Precisa de pelo menos 2 exércitos para atacar.';
    const def = this.own[to];
    const rolls = [];
    let r;
    do {
      r = this.roll(from, to);
      rolls.push({ a: r.a, d: r.d, la: r.la, ld: r.ld });
    } while (blitz && this.arm[to] > 0 && this.arm[from] > 1 && rolls.length < 60);
    const won = this.arm[to] === 0;
    this.lastRoll = { from, to, seat: s, def, rolls: rolls.slice(-1)[0] };
    this.push({ type: 'roll', seat: s, def, from, to, rolls: rolls.slice(-4), n: rolls.length, won, armFrom: this.arm[from], armTo: this.arm[to] });
    if (won) this.conquer(s, from, to, def, r.ad);
    return null;
  }

  conquer(s, from, to, def, dice) {
    this.own[to] = s;
    this.conquered = true;
    this.ps[s].conquests++;
    // move pelo menos tantos exércitos quantos dados atacaram (e no máximo todos menos 1)
    const max = this.arm[from] - 1;
    const min = Math.max(1, Math.min(dice, max));
    this.log(`⚔️ ${this.seats[s].name} conquistou ${MAPDATA.terr[to].name}${def >= 0 && this.seats[def] ? ` de ${this.seats[def].name}` : ''}!`);
    // eliminado?
    if (def >= 0 && this.ps[def] && this.terrOf(def).length === 0) this.eliminate(def, s);
    if (max <= min) { this.arm[from] -= min; this.arm[to] = min; this.push({ type: 'occupy', seat: s, from, to, n: min }); this.stage = 'attack'; }
    else { this.arm[to] = 0; this.stage = 'occupy'; this.occ = { from, to, min, max: Math.max(min, max) }; }
    this.checkWin(s);
  }

  occupy(s, n) {
    if (this.stage !== 'occupy' || !this.occ) return 'Nada para ocupar.';
    const { from, to, min, max } = this.occ;
    n = Math.max(min, Math.min(max, n || min));
    this.arm[from] -= n;
    this.arm[to] += n;
    this.push({ type: 'occupy', seat: s, from, to, n });
    this.occ = null;
    this.stage = 'attack';
    this.checkWin(s);
    return null;
  }

  move(s, from, to, n) {
    if (this.stage === 'attack') { this.stage = 'fortify'; this.push({ type: 'stage', stage: 'fortify' }); }
    if (this.stage !== 'fortify') return 'Agora não dá para remanejar.';
    if (from == null || to == null || this.own[from] !== s || this.own[to] !== s) return 'Remaneje entre territórios seus.';
    if (!ADJ[from].includes(to)) return 'Só entre territórios vizinhos.';
    const can = this.arm[from] - 1 - (this.frozen[from] || 0);
    if (can <= 0) return 'Esses exércitos não podem se mover (precisa ficar 1, e quem chegou agora não sai de novo).';
    n = Math.max(1, Math.min(n, can));
    this.arm[from] -= n;
    this.arm[to] += n;
    this.frozen[to] = (this.frozen[to] || 0) + n;
    this.push({ type: 'move', seat: s, from, to, n });
    this.checkWin(s);
    return null;
  }

  eliminate(def, by) {
    const D = this.ps[def];
    D.alive = false;
    if (by >= 0) {
      this.ps[by].kills++;
      this.ps[by].cards.push(...D.cards);
      D.cards = [];
    }
    this.push({ type: 'elim', seat: def, by });
    this.log(`☠️ Os exércitos ${COLORS[def].name} foram destruídos${by >= 0 && this.seats[by] ? ` por ${this.seats[by].name}` : ''}!`);
    // quem tinha que destruir essa cor e não foi quem destruiu, passa a ter que conquistar 24
    this.order.forEach(s => {
      const P = this.ps[s];
      if (P && P.alive && P.goal && P.goal.k === 'kill' && P.goal.target === def && s !== by) P.goal = { k: 'terr', n: 24, min: 1, from: 'kill' };
    });
  }

  goalDone(s) {
    const P = this.ps[s];
    const alive = this.order.filter(k => this.ps[k] && this.ps[k].alive);
    if (alive.length === 1 && alive[0] === s) return true;
    if (this.mode === 'mundo' || !P.goal) return this.own.every(o => o === s);
    const g = P.goal;
    const mine = this.terrOf(s);
    if (g.k === 'terr') return mine.filter(t => this.arm[t] >= g.min).length >= g.n;
    if (g.k === 'kill') {
      if (g.target === s) return mine.length >= 24;
      return !this.ps[g.target] || !this.ps[g.target].alive;
    }
    const has = c => CONT_TERR[c].every(t => this.own[t] === s);
    if (!g.c.every(has)) return false;
    if (!g.plus) return true;
    return Object.keys(CONT_TERR).some(c => !g.c.includes(c) && has(c));
  }

  checkWin(s) {
    if (this.phase !== 'playing') return;
    if (this.goalDone(s)) this.end(s);
  }

  end(winner) {
    this.clearTimer('turn');
    if (this.occ) { this.arm[this.occ.from] -= this.occ.min; this.arm[this.occ.to] += this.occ.min; this.occ = null; }
    this.phase = 'ended';
    this.stage = null;
    this.toAct = -1;
    const W = this.ps[winner];
    this.result = { winner, goal: this.goalText(W ? W.goal : null), round: this.round };
    this.push({ type: 'end', winner });
    this.log(`🏆 ${this.seats[winner] ? this.seats[winner].name : 'Alguém'} venceu o Conquista! Objetivo: ${this.result.goal}`);
    this.order.forEach(s => {
      const p = this.seats[s], P = this.ps[s];
      if (!p || !P) return;
      this.hooks.stat(p.pid, p.name, 'war', st => {
        st.games++;
        if (s === winner) st.wins++;
        st.conquests = (st.conquests || 0) + P.conquests;
        st.kills = (st.kills || 0) + P.kills;
      });
    });
    this.update();
    this.later(15000, () => {
      this.phase = 'waiting';
      this.seats.forEach((p, k) => { if (p && p.leaving) this.seats[k] = null; });
      this.reset();
      this.update();
      this.maybeStart();
    });
  }

  // tempo esgotado: termina a vez sozinho
  onTimeout() {
    if (this.phase !== 'playing' || this.stage === 'done') return;
    const s = this.seat;
    const P = this.ps[s];
    if (this.stage === 'reinforce') {
      while (P.cards.length >= 5) { const set = this.findSet(P.cards); if (!set) break; this.trade(s, set); }
      const mine = this.terrOf(s);
      const front = mine.filter(t => ADJ[t].some(n => this.own[n] !== s));
      for (const p of this.pools) {
        while (p.n > 0) {
          const opts = (p.cont ? CONT_TERR[p.cont].filter(t => this.own[t] === s) : (front.length ? front : mine));
          const t = opts[Math.floor(Math.random() * opts.length)];
          this.arm[t]++; p.n--;
          this.push({ type: 'place', seat: s, t, n: 1 });
        }
      }
      this.checkWin(s);
      if (this.phase !== 'playing') return;
    }
    if (this.stage === 'occupy') this.occupy(s, 0);
    if (this.phase !== 'playing') return;
    this.log(`⏰ ${this.seats[s] ? this.seats[s].name : 'Jogador'} passou a vez.`);
    this.nextTurn();
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (this.phase === 'playing' && this.ps[i] && this.ps[i].alive) {
      // os territórios ficam neutros
      this.own.forEach((o, t) => { if (o === i) this.own[t] = -1; });
      this.eliminate(i, -1);
      this.log(`🏳️ ${p.name} saiu: os territórios dele ficaram neutros.`);
      const alive = this.order.filter(k => this.ps[k] && this.ps[k].alive);
      this.seats[i] = null;
      if (alive.length === 1) { this.end(alive[0]); return; }
      if (this.seat === i) { this.clearTimer('turn'); this.nextTurn(); return; }
      this.update();
      return;
    }
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa.`);
    this.update();
  }

  setConnected(token, connected) {
    super.setConnected(token, connected);
    const i = this.seatOf(token);
    if (i !== -1 && i === this.seat && this.phase === 'playing') { this.armTurn(); this.update(); }
  }

  snapshot(token) {
    const you = this.seatOf(token);
    const ended = this.phase === 'ended';
    const myTurn = this.phase === 'playing' && you === this.seat;
    const mine = you >= 0 && this.ps[you] ? this.ps[you] : null;
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, you, phase: this.phase, handId: this.handId,
      mode: this.mode, round: this.round, stage: this.stage, turn: this.phase === 'playing' ? this.seat : -1, myTurn,
      own: this.own, arm: this.arm, pools: this.pools, occ: this.occ, frozen: this.frozen,
      nextTrade: tradeValue(this.trades), colors: COLORS,
      seats: this.seats.map((p, i) => {
        if (!p) return null;
        const P = this.ps[i];
        return {
          ...this.seatInfo(p), color: i, inGame: !!P, alive: P ? P.alive : false,
          terr: P ? this.terrOf(i).length : 0, armies: P ? this.terrOf(i).reduce((a, t) => a + this.arm[t], 0) : 0,
          cards: P ? P.cards.length : 0,
          goal: P && (ended || i === you) ? this.goalText(P.goal) : null
        };
      }),
      myCards: mine ? mine.cards : [], myGoal: mine ? this.goalText(mine.goal) : null,
      canTrade: !!(mine && myTurn && this.stage === 'reinforce' && this.findSet(mine.cards)),
      order: this.order, result: this.result, ev: this.ev, hostPid: this.hostPid,
      toAct: this.phase === 'playing' ? this.seat : -1, turnLeft: this.phase === 'playing' && !this.paused ? Math.max(0, this.deadline - Date.now()) : 0,
      ...this.common()
    };
  }

  summary() { return { ...super.summary(), mode: this.mode }; }
}

module.exports = { WarTable, TERR, ADJ, IDX, COLORS };
