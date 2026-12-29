// Magnata: jogo de compra e venda de propriedades com as cidades dos crias
// (Teresópolis, Rio, Porto, Lisboa e Bruxelas). Dados, aluguel, casas e hotéis, cartas,
// prisão, hipoteca, negociação entre jogadores e falência.
const { BaseTable, SCALE } = require('./base');
const { BOARDS, boardOf, metroMapa } = require('./magnata-boards');
// compatibilidade: o clássico continua exportado como antes
const { cells: BOARD, groups: GROUPS, gidx: GROUP_IDX } = BOARDS.classico;
const BUYABLE = b => b.k === 'prop' || b.k === 'rail' || b.k === 'util';
const OFFER_MS = 45000;

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const d6 = () => 1 + Math.floor(Math.random() * 6);

// cartas com o nome da galera: valem em todo tabuleiro e sorteiam outro jogador da mesa ({fulano})
const GALERA = {
  chance: [
    { t: '{fulano} pagou a rodada pra você: receba $40 de {fulano}.', getFrom: 40 },
    { t: 'Você perdeu a aposta pro {fulano}: pague $50 a {fulano}.', payTo: 50 },
    { t: 'Você e {fulano} acertaram o bolão: os dois ganham $60.', bothGet: 60 },
    { t: '{fulano} esqueceu a carteira: empreste $30 a {fulano}.', payTo: 30 }
  ],
  chest: [
    { t: '{fulano} devolveu aquele dinheiro emprestado: receba $50 de {fulano}.', getFrom: 50 },
    { t: 'Você e {fulano} racharam a pizza: cada um paga $20 ao banco.', bothPay: 20 },
    { t: '{fulano} te vendeu o videogame usado: pague $70 a {fulano}.', payTo: 70 },
    { t: 'A vaquinha do churrasco na casa do {fulano} sobrou: você e {fulano} ganham $25.', bothGet: 25 }
  ]
};

class MagnataTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: Math.max(2, Math.min(6, opts.maxSeats || 6)) }, hooks);
    this.game = 'mono';
    this.limit = [0, 30, 45, 60, 90].includes(Number(opts.limit)) ? Number(opts.limit) : 60;
    // modo rápido: 30 minutos, mais dinheiro e parte dos imóveis já distribuída no começo
    this.speed = opts.speed === 'rapido' ? 'rapido' : 'normal';
    if (this.speed === 'rapido') this.limit = 30;
    this.B = boardOf(opts.board);
    this.board = this.B.id;
    this.reset();
  }

  afterResume() { this.B = boardOf(this.board); this.auction = null; this.offer = null; this.turnHeld = null; if (this.stage === 'auction') this.stage = 'post';
    if (this.board === 'metropole' && this.lists && !this.lists.chance.some(c => c.t.startsWith('Noite das lanternas'))) this.metroNova();
    if (this.board === 'metropole' && this.lists) { // jogo salvo: as cartas passam a falar os nomes de hoje (a ordem do baralho não muda)
      const L = { chance: this.B.chance.concat(GALERA.chance), chest: this.B.chest.concat(GALERA.chest) };
      ['chance', 'chest'].forEach(k => { if (this.lists[k] && this.lists[k].length === L[k].length) this.lists[k] = L[k]; });
    }
  }
  // a Metrópole ganhou dois bairros na v229: dono, casas, hipotecas e peões vão para as casas novas; os imóveis novos ficam à venda
  metroNova() {
    const M = metroMapa(this.B), novo = (v, z) => { const o = this.B.cells.map(() => z); (v || []).forEach((x, i) => { if (['prop', 'rail', 'util'].includes(this.B.cells[M[i]].k)) o[M[i]] = x; }); return o; };
    this.owner = novo(this.owner, -1); this.houses = novo(this.houses, 0); this.mort = novo(this.mort, false);
    this.ps.forEach(P => { if (P) P.pos = M[P.pos] == null ? 0 : M[P.pos]; });
    this.lists = { chance: this.B.chance.concat(GALERA.chance), chest: this.B.chest.concat(GALERA.chest) };
    this.chance = shuffle(this.lists.chance.map((_, i) => i)); this.chest = shuffle(this.lists.chest.map((_, i) => i));
  }
  canSave() { return this.auction ? 'Espere o leilão terminar para salvar.' : this.offer ? 'Espere a negociação terminar para salvar.' : null; }

  reset() {
    this.owner = this.B.cells.map(() => -1);
    this.houses = this.B.cells.map(() => 0);
    this.mort = this.B.cells.map(() => false);
    this.ps = Array(this.maxSeats).fill(null);
    this.order = [];
    this.cur = 0;
    this.stage = null;
    this.dice = null;
    this.doubles = 0;
    this.again = false;
    this.debt = null;
    this.offer = null; this.turnHeld = null; this.giro = 0;
    this.auction = null;
    this.card = null;
    this.result = null;
    this.endsAt = 0;
    this.lists = { chance: this.B.chance.concat(GALERA.chance), chest: this.B.chest.concat(GALERA.chest) };
    this.chance = shuffle(this.lists.chance.map((_, i) => i));
    this.chest = shuffle(this.lists.chest.map((_, i) => i));
  }

  minPlayers() { return 2; }
  extraSeat() { return {}; }

  maybeStart() {
    if (this.phase !== 'waiting' || this.timers.flow || !this.started) return;
    if (this.seats.filter(p => p && p.connected && !p.leaving).length < 2) return;
    this.later(1500, () => this.startGame());
  }

  startGame() {
    const seated = this.seats.map((p, i) => (p && !p.leaving && p.connected ? i : -1)).filter(i => i >= 0);
    if (seated.length < 2) { this.phase = 'waiting'; this.update(); return; }
    this.reset();
    this.handId++;
    this.order = shuffle(seated.slice());
    const cash0 = this.speed === 'rapido' ? Math.round(this.B.startCash * 1.5 / 50) * 50 : this.B.startCash;
    this.order.forEach(i => { this.ps[i] = { name: this.seats[i].name, pos: 0, cash: cash0, jail: 0, jailCards: 0, alive: true, color: this.colorHex(i), bought: 0, rentGot: 0 }; });
    if (this.speed === 'rapido') this.dealStart();
    this.phase = 'playing';
    this.endsAt = this.limit ? Date.now() + this.limit * 60000 : 0;
    this.push({ type: 'start' });
    this.log(`🎩 Começou o Magnata · ${this.B.name}${this.speed === 'rapido' ? ' ⚡ modo rápido' : ''}! Cada um com $${cash0.toLocaleString('pt-BR')}${this.speed === 'rapido' ? ' e alguns imóveis sorteados' : ''}.${this.limit ? ` Em ${this.limit} minutos vence quem tiver o maior patrimônio.` : ' Vence o último que não falir.'}`);
    this.cur = 0;
    this.beginTurn();
  }

  // modo rápido: ~40% dos imóveis sorteados igualmente entre todos (sem fechar grupo de ninguém)
  dealStart() {
    const props = shuffle(this.B.cells.filter(b => b.k === 'prop' || b.k === 'rail' || b.k === 'util').map(b => b.i));
    const per = Math.max(2, Math.floor(props.length * 0.4 / this.order.length));
    const got = {};
    for (const s of this.order) got[s] = 0;
    for (const i of props) {
      const s = this.order.filter(k => got[k] < per).sort((a, b) => got[a] - got[b])[0];
      if (s == null) break;
      const b = this.B.cells[i];
      if (b.k === 'prop' && this.B.gidx[b.g].every(k => k === i || this.owner[k] === s)) continue; // não fecha grupo
      this.owner[i] = s; got[s]++;
    }
  }

  get seat() { return this.order[this.cur]; }
  nm(i) { return this.B.cells[i].name; }
  gname(g) { return this.B.groups[g].name; }
  pname(s) { return this.seats[s] ? this.seats[s].name : (this.ps[s] && this.ps[s].name) || 'Jogador'; }

  beginTurn() {
    this.giro = (this.giro || 0) + 1; // conta as vezes jogadas
    this.stage = 'roll';
    this.doubles = 0;
    this.again = false;
    this.offer = null;
    this.card = null;
    this.dice = null;
    this.push({ type: 'turn', seat: this.seat });
    this.armTurn();
    this.update();
  }

  armTurn() {
    const p = this.seats[this.seat];
    if (p && !p.connected) {
      this.toAct = this.seat;
      this.deadline = Date.now() + 3500;
      this.clearTimer('turn');
      if (!this.paused) this.timers.turn = setTimeout(() => { this.timers.turn = null; this.onTimeout(); }, 3500 * SCALE);
      return;
    }
    this.setTurn(this.seat);
  }

  nextTurn() {
    if (this.offer) { this.offer = null; this.clearTimer('offer'); }
    this.turnHeld = null;
    if (this.endsAt && Date.now() >= this.endsAt) { this.endByWorth(); return; }
    let k = this.cur;
    for (let n = 0; n < this.order.length; n++) {
      k = (k + 1) % this.order.length;
      if (this.ps[this.order[k]] && this.ps[this.order[k]].alive) break;
    }
    this.cur = k;
    this.beginTurn();
  }

  // ---------- regras de aluguel e patrimônio ----------
  ownsGroup(s, g) { return this.B.gidx[g].every(i => this.owner[i] === s); }
  rentOf(i, diceSum) {
    const b = this.B.cells[i], o = this.owner[i];
    if (o < 0 || this.mort[i]) return 0;
    if (b.k === 'prop') {
      const h = this.houses[i];
      if (h > 0) return b.rent[h];
      return b.rent[0] * (this.ownsGroup(o, b.g) && this.B.gidx[b.g].every(k => !this.mort[k]) ? 2 : 1);
    }
    if (b.k === 'rail') { const n = this.B.rails.filter(k => this.owner[k] === o).length; return this.B.railRent * Math.pow(2, n - 1); }
    if (b.k === 'util') { const n = this.B.utils.filter(k => this.owner[k] === o).length; return (diceSum || 7) * (n === 2 ? 10 : 4); }
    return 0;
  }
  worth(s) {
    const P = this.ps[s];
    if (!P || !P.alive) return 0;
    let w = P.cash;
    this.B.cells.forEach((b, i) => { if (this.owner[i] === s) w += (this.mort[i] ? b.price / 2 : b.price) + this.houses[i] * (b.house || 0); });
    return w;
  }
  liquid(s) {
    // quanto o jogador consegue levantar vendendo casas e hipotecando
    let v = this.ps[s].cash;
    this.B.cells.forEach((b, i) => { if (this.owner[i] === s) { v += this.houses[i] * (b.house || 0) / 2; if (!this.mort[i]) v += b.price / 2; } });
    return v;
  }

  // ---------- ações ----------
  act(token, type, d = {}) {
    const i = this.seatOf(token);
    if (i === -1) return 'Você não está jogando.';
    if (this.phase !== 'playing') return 'A partida não está em andamento.';
    if (this.paused) return 'O jogo está pausado.';
    const me = this.ps[i];
    if (!me || !me.alive) return 'Você está fora desta partida.';
    const sq = Number(d.i);
    // negociação: qualquer jogador vivo, a qualquer hora (não só na vez)
    // leilão: qualquer um (menos quem vende) dá lance; enquanto rola, o resto espera
    if (type === 'bid') return this.bid(i, d);
    // propostas valem também durante o leilão (antes o leilão apagava a proposta e bloqueava novas)
    if (type === 'accept' || type === 'decline') return this.answer(i, type === 'accept');
    if (type === 'offer') return this.makeOffer(i, d);
    if (type === 'counter') return this.counter(i, d);
    if (type === 'cancel') { if (!this.offer || this.offer.from !== i) return 'Não há proposta sua.'; this.closeOffer(); this.log(`↩️ ${this.pname(i)} retirou a proposta.`); this.update(); return null; }
    if (this.auction) return 'Espere o leilão terminar.';
    if (type === 'auction') return this.startDebtAuction(i, sq);
    if (i !== this.seat) return 'Não é a sua vez.';
    let err = null;
    switch (type) {
      case 'roll': err = this.roll(i); break;
      case 'buy': err = this.buy(i); break;
      case 'pass': if (this.stage !== 'buy') return 'Agora não.'; this.passBuy(i); return null;
      case 'build': err = this.build(i, sq); break;
      case 'sell': err = this.sell(i, sq); break;
      case 'mortgage': err = this.mortgage(i, sq); break;
      case 'unmortgage': err = this.unmortgage(i, sq); break;
      case 'bail': err = this.bail(i, false); break;
      case 'jailcard': err = this.bail(i, true); break;
      case 'pay': err = this.payDebt(i); break;
      case 'bankrupt': if (!this.debt) return 'Você não está devendo.'; this.bankrupt(i, this.debt.list); return null;
      case 'end':
        if (this.stage !== 'post') return this.stage === 'roll' ? 'Role os dados primeiro.' : 'Termine esta etapa primeiro.';
        this.clearTimer('turn');
        this.nextTurn();
        return null;
      default: return 'Ação inválida.';
    }
    if (err) return err;
    if (this.phase === 'playing') { if (this.offer) this.update(); else { this.armTurn(); this.update(); } }
    return null;
  }

  roll(s) {
    if (this.stage !== 'roll') return 'Agora não é hora de rolar os dados.';
    const P = this.ps[s];
    const a = d6(), b = d6(), dbl = a === b;
    this.dice = [a, b];
    this.push({ type: 'dice', seat: s, dice: [a, b] });
    if (P.jail > 0) {
      if (dbl) { P.jail = 0; this.log(`🔓 ${this.pname(s)} tirou dupla e saiu da prisão!`); this.moveBy(s, a + b, false); return null; }
      P.jail++;
      if (P.jail > 3) {
        this.log(`🔓 ${this.pname(s)} cumpriu a pena e pagou $${this.B.bail}.`);
        P.jail = 0;
        this.charge(s, [[-1, this.B.bail]], 'fiança', () => this.moveBy(s, a + b, false));
        return null;
      }
      this.log(`🔒 ${this.pname(s)} não tirou dupla e continua preso.`);
      this.stage = 'post';
      return null;
    }
    if (dbl) {
      this.doubles++;
      if (this.doubles >= 3) { this.log(`🚔 ${this.pname(s)} tirou 3 duplas seguidas e foi preso!`); this.toJail(s); return null; }
    }
    this.moveBy(s, a + b, dbl);
    return null;
  }

  moveBy(s, n, dbl) {
    const P = this.ps[s];
    const from = P.pos;
    const to = (from + n) % this.B.cells.length;
    const passed = from + n >= this.B.cells.length;
    P.pos = to;
    if (passed) P.cash += this.B.goBonus;
    this.push({ type: 'move', seat: s, from, to, steps: n, passGo: passed });
    this.again = dbl;
    this.land(s);
  }

  moveTo(s, to, collect = true) {
    const P = this.ps[s];
    const from = P.pos;
    const steps = (to - from + this.B.cells.length) % this.B.cells.length;
    const passed = collect && to < from;
    P.pos = to;
    if (passed) P.cash += this.B.goBonus;
    this.push({ type: 'move', seat: s, from, to, steps, passGo: passed, jump: true });
  }

  toJail(s) {
    const P = this.ps[s];
    P.pos = this.B.jailPos;
    P.jail = 1;
    this.again = false;
    this.push({ type: 'jail', seat: s });
    this.stage = 'post';
  }

  land(s, mult = 1) {
    const P = this.ps[s];
    const b = this.B.cells[P.pos];
    if (BUYABLE(b)) {
      const o = this.owner[b.i];
      if (o === -1) { this.stage = 'buy'; return; }
      if (o === s || this.mort[b.i] || !this.ps[o] || !this.ps[o].alive) { this.afterLand(); return; }
      let rent = this.rentOf(b.i, this.dice ? this.dice[0] + this.dice[1] : 7);
      if (mult === 'util10' && b.k === 'util') rent = (this.dice ? this.dice[0] + this.dice[1] : 7) * 10;
      else if (mult === 2) rent *= 2;
      this.ps[o].rentGot += rent;
      this.push({ type: 'rent', seat: s, to: o, amount: rent, i: b.i });
      this.charge(s, [[o, rent]], `aluguel de ${this.nm(b.i)}`, () => this.afterLand());
      return;
    }
    if (b.k === 'tax') { this.push({ type: 'tax', seat: s, amount: b.amount, i: b.i }); this.charge(s, [[-1, b.amount]], this.nm(b.i), () => this.afterLand()); return; }
    if (b.k === 'gojail') { this.log(`🚔 ${this.pname(s)} foi para a prisão!`); this.toJail(s); return; }
    if (b.k === 'chance' || b.k === 'chest') { this.drawCard(s, b.k); return; }
    if (b.k === 'wheel') { this.spinWheel(s, b.i); return; }
    if (b.k === 'coaster') {
      // montanha-russa: leva até a outra (passando pela Entrada, recebe o bônus) e resolve a casa de chegada
      const to = this.B.cells.find(c => c.k === 'coaster' && c.i !== b.i).i;
      this.push({ type: 'coaster', seat: s, from: b.i, to });
      this.log(`${this.B.coaster.icon} ${this.pname(s)} pegou ${this.B.coaster.name === 'Lançamento' ? 'um' : this.B.coaster.name === 'Montanha-Russa' ? 'a' : 'o'} ${this.B.coaster.name}!`);
      this.moveTo(s, to);
      this.ev[this.ev.length - 1].coaster = true;
      this.afterLand();
      return;
    }
    this.afterLand();
  }

  // roda da sorte: sorteia um dos prêmios do tabuleiro (a tela gira a roda até ele)
  spinWheel(s, i) {
    const P = this.ps[s];
    const prizes = this.B.wheel.prizes;
    const slot = Math.floor(Math.random() * prizes.length);
    const z = prizes[slot];
    this.push({ type: 'wheel', seat: s, i, slot, l: z.l, big: !!z.big, bad: z.cash < 0 || z.move < 0 });
    this.log(`${this.B.wheel.icon} ${this.pname(s)} ${this.B.wheel.verb || 'girou a ' + this.B.wheel.name}: ${z.l}`);
    if (z.move > 0) { this.moveBy(s, z.move, this.again); return; }
    if (z.move < 0) { const n = this.B.cells.length; P.pos = (P.pos + z.move + n) % n; this.push({ type: 'move', seat: s, from: (P.pos - z.move) % n, to: P.pos, steps: z.move, back: true }); this.land(s); return; }
    if (z.each) {
      this.order.filter(k => k !== s && this.ps[k].alive).forEach(k => { const v = Math.min(this.ps[k].cash, z.each); this.ps[k].cash -= v; P.cash += v; });
      this.afterLand(); return;
    }
    if (z.cash > 0) { P.cash += z.cash; this.afterLand(); return; }
    if (z.cash < 0) { this.charge(s, [[-1, -z.cash]], this.B.wheel.name, () => this.afterLand()); return; }
    this.afterLand();
  }

  afterLand() {
    if (this.phase !== 'playing') return;
    this.debt = null;
    this.stage = this.again && this.ps[this.seat].jail === 0 ? 'roll' : 'post';
  }

  drawCard(s, kind) {
    const deck = kind === 'chance' ? this.chance : this.chest;
    const list = this.lists[kind];
    let idx = deck.shift();
    let c = list[idx];
    const P = this.ps[s];
    if (!c.jailCard) deck.push(idx);
    // carta da galera sem outro jogador vivo: troca por uma do tabuleiro
    const mates = this.order.filter(k => k !== s && this.ps[k] && this.ps[k].alive);
    if (c.t.includes('{fulano}') && !mates.length) { idx = deck.find(k => !list[k].t.includes('{fulano}') && !list[k].jailCard); c = list[idx]; }
    const mate = mates.length ? mates[Math.floor(Math.random() * mates.length)] : -1;
    const txt = c.t.replace(/\{fulano\}/g, mate >= 0 ? this.pname(mate) : 'alguém');
    this.card = { kind, t: txt, seat: s };
    this.push({ type: 'card', seat: s, kind, t: txt });
    if (c.jailCard) { P.jailCards++; P.cardsHeld = (P.cardsHeld || []).concat([[kind, idx]]); this.afterLand(); return; }
    if (c.jail) { this.toJail(s); return; }
    if (c.go != null) { this.moveTo(s, c.go); this.land(s); return; }
    if (c.back) { P.pos = (P.pos - c.back + this.B.cells.length) % this.B.cells.length; this.push({ type: 'move', seat: s, from: (P.pos + c.back) % this.B.cells.length, to: P.pos, steps: -c.back, back: true }); this.land(s); return; }
    if (c.near) {
      const list2 = c.near === 'rail' ? this.B.rails : this.B.utils;
      const to = list2.find(k => k > P.pos) ?? list2[0];
      this.moveTo(s, to);
      this.land(s, c.near === 'rail' ? 2 : 'util10');
      return;
    }
    if (c.cash > 0) { P.cash += c.cash; this.afterLand(); return; }
    if (c.cash < 0) { this.charge(s, [[-1, -c.cash]], 'carta', () => this.afterLand()); return; }
    if (mate >= 0 && (c.getFrom || c.payTo || c.bothGet || c.bothPay)) {
      const M = this.ps[mate];
      if (c.getFrom) { const v = Math.min(M.cash, c.getFrom); M.cash -= v; P.cash += v; this.afterLand(); return; }
      if (c.payTo) { this.charge(s, [[mate, c.payTo]], 'carta', () => this.afterLand()); return; }
      if (c.bothGet) { P.cash += c.bothGet; M.cash += c.bothGet; this.afterLand(); return; }
      if (c.bothPay) { M.cash -= Math.min(M.cash, c.bothPay); this.charge(s, [[-1, c.bothPay]], 'carta', () => this.afterLand()); return; }
    }
    if (c.repair) {
      let total = 0;
      this.B.cells.forEach((b, i) => { if (this.owner[i] === s) total += this.houses[i] === 5 ? c.repair[1] : this.houses[i] * c.repair[0]; });
      if (!total) { this.afterLand(); return; }
      this.charge(s, [[-1, total]], 'reformas', () => this.afterLand());
      return;
    }
    if (c.payEach) {
      const others = this.order.filter(k => k !== s && this.ps[k].alive);
      this.charge(s, others.map(k => [k, c.payEach]), 'carta', () => this.afterLand());
      return;
    }
    if (c.collectEach) {
      this.order.filter(k => k !== s && this.ps[k].alive).forEach(k => {
        const v = Math.min(this.ps[k].cash, c.collectEach);
        this.ps[k].cash -= v; P.cash += v;
      });
      this.afterLand();
      return;
    }
    this.afterLand();
  }

  // cobra: se não tiver dinheiro, entra em dívida (pode vender/hipotecar ou falir)
  charge(s, list, reason, then) {
    const total = list.reduce((a, [, v]) => a + v, 0);
    const P = this.ps[s];
    if (P.cash >= total) {
      P.cash -= total;
      list.forEach(([to, v]) => { if (to >= 0 && this.ps[to]) this.ps[to].cash += v; });
      then();
      return;
    }
    this.debt = { list, total, reason, then };
    this.stage = 'debt';
    this.push({ type: 'debt', seat: s, amount: total, reason });
  }

  payDebt(s) {
    if (!this.debt) return 'Você não está devendo.';
    const P = this.ps[s];
    if (P.cash < this.debt.total) return `Faltam $${this.debt.total - P.cash}. Venda casas ou hipoteque.`;
    const { list, then } = this.debt;
    P.cash -= this.debt.total;
    list.forEach(([to, v]) => { if (to >= 0 && this.ps[to]) this.ps[to].cash += v; });
    this.debt = null;
    then();
    return null;
  }

  buy(s) {
    if (this.stage !== 'buy') return 'Não há o que comprar.';
    const P = this.ps[s];
    const b = this.B.cells[P.pos];
    if (P.cash < b.price) return 'Dinheiro insuficiente. Hipoteque algo ou passe.';
    P.cash -= b.price;
    P.bought++;
    this.owner[b.i] = s;
    this.push({ type: 'buy', seat: s, i: b.i, price: b.price });
    this.log(`🏠 ${this.pname(s)} comprou ${this.nm(b.i)} por $${b.price}.`);
    this.afterLand();
    return null;
  }

  canManage(s) { return ['roll', 'post', 'buy', 'debt'].includes(this.stage); }

  build(s, i) {
    const b = this.B.cells[i];
    if (!b || b.k !== 'prop' || this.owner[i] !== s) return 'Escolha uma propriedade sua.';
    if (!this.canManage(s) || this.stage === 'debt') return 'Agora não dá para construir.';
    if (!this.ownsGroup(s, b.g)) return `Você precisa ter todas as de ${this.gname(b.g)}.`;
    if (this.B.gidx[b.g].some(k => this.mort[k])) return 'Resgate as hipotecas do grupo primeiro.';
    if (this.houses[i] >= 5) return 'Já tem hotel.';
    const min = Math.min(...this.B.gidx[b.g].map(k => this.houses[k]));
    if (this.houses[i] > min) return 'Construa por igual: coloque casas nas outras do grupo primeiro.';
    if (this.ps[s].cash < b.house) return 'Dinheiro insuficiente.';
    this.ps[s].cash -= b.house;
    this.houses[i]++;
    this.push({ type: 'build', seat: s, i, n: this.houses[i] });
    return null;
  }

  sell(s, i) {
    const b = this.B.cells[i];
    if (!b || b.k !== 'prop' || this.owner[i] !== s || this.houses[i] === 0) return 'Não há casas para vender aí.';
    if (!this.canManage(s)) return 'Agora não.';
    const max = Math.max(...this.B.gidx[b.g].map(k => this.houses[k]));
    if (this.houses[i] < max) return 'Venda por igual: tire das outras do grupo primeiro.';
    this.houses[i]--;
    this.ps[s].cash += b.house / 2;
    this.push({ type: 'sell', seat: s, i, n: this.houses[i] });
    return null;
  }

  mortgage(s, i) {
    const b = this.B.cells[i];
    if (!b || !BUYABLE(b) || this.owner[i] !== s) return 'Escolha uma propriedade sua.';
    if (this.mort[i]) return 'Já está hipotecada.';
    if (!this.canManage(s)) return 'Agora não.';
    if (b.k === 'prop' && this.B.gidx[b.g].some(k => this.houses[k] > 0)) return 'Venda as casas do grupo antes de hipotecar.';
    this.mort[i] = true;
    this.ps[s].cash += b.price / 2;
    this.push({ type: 'mortgage', seat: s, i });
    return null;
  }

  unmortgage(s, i) {
    const b = this.B.cells[i];
    if (!b || this.owner[i] !== s || !this.mort[i]) return 'Essa não está hipotecada.';
    if (!this.canManage(s) || this.stage === 'debt') return 'Agora não.';
    const cost = Math.ceil(b.price / 2 * 1.1);
    if (this.ps[s].cash < cost) return `Precisa de $${cost}.`;
    this.ps[s].cash -= cost;
    this.mort[i] = false;
    this.push({ type: 'unmortgage', seat: s, i });
    return null;
  }

  bail(s, useCard) {
    const P = this.ps[s];
    if (P.jail === 0) return 'Você não está preso.';
    if (this.stage !== 'roll') return 'Só antes de rolar os dados.';
    if (useCard) {
      if (!P.jailCards) return 'Você não tem a carta.';
      P.jailCards--;
      const held = (P.cardsHeld || []).pop();
      if (held) (held[0] === 'chance' ? this.chance : this.chest).push(held[1]);
    } else {
      if (P.cash < this.B.bail) return `Precisa de $${this.B.bail}.`;
      P.cash -= this.B.bail;
    }
    P.jail = 0;
    this.push({ type: 'free', seat: s });
    this.log(`🔓 ${this.pname(s)} saiu da prisão${useCard ? ' com o habeas corpus' : ` pagando $${this.B.bail}`}.`);
    return null;
  }

  // ---------- negociação ----------
  // enquanto há proposta, o relógio da vez para; quem recebe tem 45 s para responder
  pauseTurn() {
    if (this.turnHeld != null || this.phase !== 'playing') return;
    this.turnHeld = this.timers.turn ? Math.max(0, this.deadline - Date.now()) : (this.turnTime || 60) * 1000;
    this.clearTimer('turn');
  }
  resumeTurn() {
    if (this.turnHeld == null || this.auction) return; // o fim do leilão retoma a vez
    const left = Math.max(30000, this.turnHeld);
    this.turnHeld = null;
    if (this.phase !== 'playing') return;
    const p = this.seats[this.seat];
    if (p && !p.connected) { this.armTurn(); return; }
    this.toAct = this.seat;
    this.deadline = Date.now() + left;
    this.clearTimer('turn');
    if (!this.paused) this.timers.turn = setTimeout(() => { this.timers.turn = null; this.onTimeout(); }, (left + 300) * SCALE);
  }
  offerExpire() {
    this.timers.offer = null;
    if (!this.offer) return;
    this.log(`⌛ ${this.pname(this.offer.to)} não respondeu a tempo.`);
    this.push({ type: 'nodeal', seat: this.offer.from, to: this.offer.to });
    this.closeOffer('tempo');
    this.update();
  }
  // pausa geral: leilão e proposta congelam e voltam com o tempo que faltava
  onPause() {
    this.clearTimer('offer'); this.clearTimer('auction');
  }
  onResume(dur) {
    if (this.endsAt) this.endsAt += dur;
    if (this.offer) { this.offer.until += dur; this.timers.offer = setTimeout(() => this.offerExpire(), Math.max(1000, this.offer.until - Date.now()) * SCALE); }
    const A = this.auction;
    if (A && A.i >= 0) { A.until += dur; this.armAuction(); }
    else if (A) this.timers.auction = setTimeout(() => { this.timers.auction = null; if (this.auction) this.nextLot(); }, 1600 * SCALE);
  }
  closeOffer(how = 'fim') {
    if (this.offer) this._botFim = { id: this.offer.id, how }; // os bots lembram como terminou
    this.offer = null;
    this.clearTimer('offer');
    this.resumeTurn();
  }

  checkOffer(s, d) {
    const to = Number(d.to);
    if (!this.ps[to] || !this.ps[to].alive || to === s) return ['Escolha com quem negociar.'];
    const give = [...new Set((d.give || []).map(Number))].filter(i => this.B.cells[i] && this.owner[i] === s);
    const get = [...new Set((d.get || []).map(Number))].filter(i => this.B.cells[i] && this.owner[i] === to);
    const cashGive = Math.max(0, Math.floor(Number(d.cashGive) || 0)), cashGet = Math.max(0, Math.floor(Number(d.cashGet) || 0));
    if (!give.length && !get.length && !cashGive && !cashGet) return ['A proposta está vazia.'];
    if (cashGive && cashGet) return ['Coloque dinheiro só de um lado.'];
    const built = [...give, ...get].some(i => this.B.cells[i].k === 'prop' && this.B.gidx[this.B.cells[i].g].some(k => this.houses[k] > 0));
    if (built) return ['Venda as casas do grupo antes de negociar esses imóveis.'];
    if (this.inAuction([...give, ...get])) return ['Um desses imóveis está no leilão agora.'];
    if (cashGive > this.ps[s].cash) return ['Você não tem esse dinheiro.'];
    if (cashGet > this.ps[to].cash) return [`${this.pname(to)} não tem esse dinheiro.`];
    return [null, { from: s, to, give, get, cashGive, cashGet }];
  }

  // imóveis presos no leilão (o que está valendo agora e os que vêm na fila)
  inAuction(list) {
    const A = this.auction; if (!A) return false;
    const lock = new Set([A.i, ...(A.queue || [])]);
    return list.some(k => lock.has(k));
  }
  makeOffer(s, d, counterOf) {
    if (this.offer && this.offer.from !== s && !counterOf) return 'Já tem uma proposta na mesa. Espere a resposta.';
    const [err, o] = this.checkOffer(s, d);
    if (err) return err;
    this.clearTimer('offer');
    this.pauseTurn();
    this.offer = { ...o, id: Date.now(), until: Date.now() + OFFER_MS, counter: !!counterOf, msg: String(d.msg || '').slice(0, 60) };
    this.timers.offer = setTimeout(() => this.offerExpire(), OFFER_MS * SCALE);
    this.push({ type: 'offer', seat: s, to: o.to });
    this.log(`🤝 ${this.pname(s)} ${counterOf ? 'fez uma contraproposta' : 'fez uma proposta'} para ${this.pname(o.to)}.`);
    this.update();
    return null;
  }

  counter(i, d) {
    const o = this.offer;
    if (!o || o.to !== i) return 'Não há proposta para você.';
    const [err] = this.checkOffer(i, { ...d, to: o.from });
    if (err) return err;
    this._botFim = { id: o.id, how: 'contra' };
    this.push({ type: 'nodeal', seat: o.from, to: o.to, counter: true });
    return this.makeOffer(i, { ...d, to: o.from }, o);
  }

  answer(i, accept) {
    const o = this.offer;
    if (!o || o.to !== i) return 'Não há proposta para você.';
    this.closeOffer(accept ? 'sim' : 'nao');
    if (accept) {
      const A = this.ps[o.from], B = this.ps[o.to];
      if (A.cash < o.cashGive || B.cash < o.cashGet) { this.update(); return 'Alguém não tem mais o dinheiro.'; }
      if (o.give.some(k => this.owner[k] !== o.from) || o.get.some(k => this.owner[k] !== o.to)) { this.update(); return 'As propriedades mudaram.'; }
      if (this.inAuction([...o.give, ...o.get])) { this.update(); return 'Um desses imóveis foi para leilão.'; }
      o.give.forEach(k => { this.owner[k] = o.to; });
      o.get.forEach(k => { this.owner[k] = o.from; });
      A.cash += o.cashGet - o.cashGive;
      B.cash += o.cashGive - o.cashGet;
      this.push({ type: 'deal', seat: o.from, to: o.to, give: o.give, get: o.get, cashGive: o.cashGive, cashGet: o.cashGet });
      this.log(`✅ ${this.pname(o.to)} aceitou a proposta de ${this.pname(o.from)}!`);
    } else {
      this.push({ type: 'nodeal', seat: o.from, to: o.to });
      this.log(`❌ ${this.pname(o.to)} recusou a proposta.`);
    }
    this.update();
    return null;
  }

  // ---------- falência e fim ----------
  // ---------- leilão ----------
  // ninguém comprou: o imóvel vai a leilão para todos (inclusive quem passou); o dinheiro vai para o banco
  passBuy(s) {
    const i = this.ps[s].pos;
    this.push({ type: 'pass', seat: s, i });
    const b = this.B.cells[i];
    const min = Math.max(10, Math.round(b.price * 0.4 / 10) * 10);
    const can = this.order.some(k => this.ps[k] && this.ps[k].alive && this.ps[k].cash >= min);
    if (this.owner[i] !== -1 || !can) { this.afterLand(); this.armTurn(); this.update(); return; }
    this.stage = 'auction';
    this.openAuction({ queue: [i], seller: -1, why: 'banco', min, then: () => { this.afterLand(); this.armTurn(); this.update(); } });
  }
  // durante a dívida: o devedor leiloa um imóvel para levantar dinheiro (o lance vai para ele)
  startDebtAuction(s, i) {
    if (s !== this.seat || this.stage !== 'debt') return 'Só dá para leiloar quando você está devendo.';
    if (!this.B.cells[i] || this.owner[i] !== s) return 'Esse imóvel não é seu.';
    if (!this.order.some(k => k !== s && this.ps[k] && this.ps[k].alive)) return 'Não há ninguém para comprar.';
    this.openAuction({ queue: [i], seller: s, why: 'divida' });
    return null;
  }
  openAuction(a) {
    this.pauseTurn();
    this.auction = { ...a, min0: a.min || 0, i: -1, high: -1, amt: 0, min: 0, until: 0, sold: [] };
    this.nextLot();
  }
  nextLot() {
    const A = this.auction;
    if (!A.queue.length) return this.closeAuction();
    const i = A.queue.shift(), b = this.B.cells[i], s = A.seller;
    // casas do grupo voltam para o banco pela metade antes do lance
    if (b.k === 'prop' && s >= 0) this.B.gidx[b.g].forEach(k => { if (this.owner[k] === s && this.houses[k]) { this.ps[s].cash += this.houses[k] * b.house / 2; this.houses[k] = 0; } });
    A.i = i; A.high = -1; A.amt = 0;
    A.min = A.why === 'banco' ? A.min0 : Math.max(10, Math.round((this.mort[i] ? b.price * 0.25 : b.price * 0.4) / 10) * 10);
    A.until = Date.now() + (A.why === 'banco' ? 10000 : 15000) * SCALE;
    this.push({ type: 'auction', i, seller: s, why: A.why, min: A.min });
    this.log(`🔨 Leilão: ${this.nm(i)}${s >= 0 ? ` de ${this.pname(s)}` : ' (ninguém comprou)'}, lance mínimo $${A.min}.`);
    this.armAuction();
    this.update();
  }
  armAuction() {
    const A = this.auction;
    this.clearTimer('auction');
    this.timers.auction = setTimeout(() => { this.timers.auction = null; this.endLot(); }, Math.max(200, A.until - Date.now()));
  }
  bid(s, d) {
    const A = this.auction;
    if (!A || A.i < 0) return 'Não há leilão agora.';
    if (s === A.seller) return 'Você não pode dar lance no seu próprio imóvel.';
    const P = this.ps[s];
    const amt = Math.floor(Number(d.amt) || 0);
    const need = A.high >= 0 ? A.amt + 10 : A.min;
    if (amt < need) return `O lance precisa ser de pelo menos $${need}.`;
    if (amt > P.cash) return 'Você não tem esse dinheiro.';
    A.high = s; A.amt = amt;
    A.until = Math.max(A.until, Date.now() + 7000 * SCALE); // lance no fim dá mais 7 s
    this.push({ type: 'bid', seat: s, amt, i: A.i });
    this.armAuction();
    this.update();
    return null;
  }
  endLot() {
    const A = this.auction;
    if (!A) return;
    const i = A.i, s = A.seller;
    if (A.high >= 0 && this.ps[A.high] && this.ps[A.high].alive && this.ps[A.high].cash >= A.amt) {
      this.ps[A.high].cash -= A.amt;
      if (s >= 0) this.ps[s].cash += A.amt;
      this.owner[i] = A.high;
      this.ps[A.high].bought++;
      A.sold.push(i);
      this.push({ type: 'sold', i, to: A.high, amt: A.amt, seller: s });
      this.log(`🔨 ${this.nm(i)} vendido para ${this.pname(A.high)} por $${A.amt}.`);
    } else {
      this.push({ type: 'unsold', i, seller: s });
      this.log(`🔨 Ninguém deu lance em ${this.nm(i)}.`);
    }
    A.i = -1;
    this.clearTimer('auction');
    this.timers.auction = setTimeout(() => { this.timers.auction = null; if (this.auction) this.nextLot(); }, 1600 * SCALE);
    this.update();
  }
  // termina o leilão na hora (usado pelos testes)
  flushAuction() {
    for (let g = 0; this.auction && g < 200; g++) { this.clearTimer('auction'); if (this.auction.i >= 0) this.endLot(); else { this.clearTimer('auction'); this.nextLot(); } }
  }
  closeAuction() {
    const A = this.auction;
    this.auction = null;
    this.clearTimer('auction');
    if (A && A.why === 'falencia') { this.finishBankrupt(A.seller, A.list, A.auto); return; }
    if (A && A.then) { this.turnHeld = null; A.then(); if (this.offer) this.pauseTurn(); return; }
    if (!this.offer) this.resumeTurn();
    this.update();
  }

  bankrupt(s, list, auto = false) {
    // antes de falir, os imóveis vão a leilão para a galera (o dinheiro paga os credores)
    const mine = this.B.cells.filter((b, i) => this.owner[i] === s).map(b => b.i);
    const buyers = this.order.some(k => k !== s && this.ps[k] && this.ps[k].alive && this.seats[k]);
    if (mine.length && buyers && !this.auction && this.seats[s]) {
      this.log(`💸 ${this.pname(s)} vai falir: os imóveis vão a leilão!`);
      this.openAuction({ queue: mine.sort((a, b) => this.B.cells[b].price - this.B.cells[a].price), seller: s, why: 'falencia', list, auto });
      return;
    }
    this.finishBankrupt(s, list, auto);
  }
  finishBankrupt(s, list, auto = false) {
    const P = this.ps[s];
    const creditors = (list || []).filter(([to]) => to >= 0 && this.ps[to] && this.ps[to].alive);
    const heir = creditors.length === 1 ? creditors[0][0] : -1;
    // vende as casas para o banco
    this.B.cells.forEach((b, i) => { if (this.owner[i] === s && this.houses[i]) { P.cash += this.houses[i] * b.house / 2; this.houses[i] = 0; } });
    if (heir >= 0) {
      this.ps[heir].cash += Math.max(0, P.cash);
      this.B.cells.forEach((b, i) => { if (this.owner[i] === s) this.owner[i] = heir; });
    } else {
      // divide o que sobrou entre os credores
      let left = Math.max(0, P.cash);
      creditors.forEach(([to, v]) => { const x = Math.min(left, v); this.ps[to].cash += x; left -= x; });
      this.B.cells.forEach((b, i) => { if (this.owner[i] === s) { this.owner[i] = -1; this.mort[i] = false; } });
    }
    if (this.offer && (this.offer.from === s || this.offer.to === s)) this.closeOffer();
    P.cash = 0;
    P.alive = false;
    if (this.seat === s) this.debt = null;
    this.push({ type: 'bankrupt', seat: s, to: heir });
    this.log(`💸 ${this.pname(s)} faliu${heir >= 0 ? ` e tudo foi para ${this.pname(heir)}` : ''}!${auto ? ' (tempo esgotado)' : ''}`);
    const alive = this.order.filter(k => this.ps[k] && this.ps[k].alive);
    if (alive.length <= 1) { this.end(alive[0] ?? -1, 'todos os outros faliram'); return; }
    if (this.seat === s) { this.turnHeld = null; this.clearTimer('turn'); this.nextTurn(); return; }
    this.resumeTurn();
    this.update();
  }

  endByWorth() {
    const alive = this.order.filter(k => this.ps[k] && this.ps[k].alive);
    alive.sort((a, b) => this.worth(b) - this.worth(a));
    this.end(alive[0], 'maior patrimônio no fim do tempo');
  }

  end(winner, reason) {
    if (this.resumeId && this.hooks.saveDone) { this.hooks.saveDone(this.resumeId); this.resumeId = null; } // a partida salva terminou
    this.clearTimer('turn'); this.clearTimer('offer'); this.clearTimer('auction'); this.offer = null; this.auction = null; this.turnHeld = null;
    this.phase = 'ended';
    this.stage = null;
    this.toAct = -1;
    const ranking = this.order.map(s => ({ seat: s, worth: this.worth(s), alive: this.ps[s].alive })).sort((a, b) => b.worth - a.worth);
    this.result = { winner, reason, ranking };
    this.push({ type: 'end', winner });
    this.log(`🏆 ${winner >= 0 ? this.pname(winner) : 'Ninguém'} é o grande Magnata! (${reason})`);
    this.order.forEach(s => {
      const p = this.seats[s], P = this.ps[s];
      if (!p || !P) return;
      this.hooks.stat(p.pid, p.name, 'mono', st => {
        st.games++;
        if (s === winner) st.wins++;
        st.bought = (st.bought || 0) + P.bought;
        st.rent = (st.rent || 0) + P.rentGot;
        st.best = Math.max(st.best || 0, this.worth(s));
      });
    });
    this.update();
    this.later(15000, () => {
      this.phase = 'waiting';
      this.started = false; // a próxima partida só começa quando o anfitrião apertar Iniciar
      this.seats.forEach((p, k) => { if (p && p.leaving) this.seats[k] = null; });
      this.reset();
      this.update();
      this.maybeStart();
    });
  }

  onTimeout() {
    if (this.phase !== 'playing' || this.offer || this.auction) return;
    const s = this.seat;
    const P = this.ps[s];
    if (this.offer && this.offer.from === s) this.offer = null;
    if (this.stage === 'debt') {
      // vende e hipoteca o que for preciso
      const mine = this.B.cells.filter((b, i) => this.owner[i] === s);
      for (let round = 0; round < 6 && P.cash < this.debt.total; round++) mine.forEach(b => { if (P.cash < this.debt.total && this.houses[b.i] > 0) this.sell(s, b.i); });
      mine.forEach(b => { if (P.cash < this.debt.total && !this.mort[b.i] && !(b.k === 'prop' && this.B.gidx[b.g].some(k => this.houses[k] > 0))) this.mortgage(s, b.i); });
      if (P.cash >= this.debt.total) this.payDebt(s); else { this.bankrupt(s, this.debt.list, true); return; }
    }
    if (this.stage === 'buy') { this.passBuy(s); return; }
    if (this.stage === 'roll') {
      // rola sozinho (preso: tenta a dupla)
      this.roll(s);
      if (this.phase !== 'playing') return;
      if (this.stage === 'buy') { this.passBuy(s); return; }
      if (this.stage === 'debt') { this.armTurn(); this.update(); return; }
      if (this.stage === 'roll') { this.armTurn(); this.update(); return; }
    }
    if (this.phase !== 'playing') return;
    this.nextTurn();
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (this.phase === 'playing' && this.ps[i] && this.ps[i].alive) {
      this.log(`🏳️ ${p.name} saiu: as propriedades voltam para o banco.`);
      if (this.offer && (this.offer.from === i || this.offer.to === i)) this.closeOffer();
      this.seats[i] = null;
      this.bankrupt(i, []);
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
    const myTurn = this.phase === 'playing' && you === this.seat;
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, you, phase: this.phase, handId: this.handId,
      limit: this.limit, speed: this.speed, endsIn: this.endsAt && this.phase === 'playing' ? Math.max(0, this.endsAt - (this.paused ? this.paused.at : Date.now())) : 0,
      owner: this.owner, houses: this.houses, mort: this.mort, stage: this.stage, dice: this.dice,
      turn: this.phase === 'playing' ? this.seat : -1, myTurn, again: this.again,
      debt: this.debt ? { total: this.debt.total, reason: this.debt.reason } : null,
      auction: this.auction && this.auction.i >= 0 ? { i: this.auction.i, seller: this.auction.seller, why: this.auction.why, high: this.auction.high, amt: this.auction.amt, min: this.auction.min, left: Math.max(0, this.auction.until - Date.now()), queue: this.auction.queue.length } : null,
      offer: this.offer ? { ...this.offer, left: Math.max(0, this.offer.until - Date.now()) } : null, card: this.card, board: this.board, turnHeld: this.turnHeld != null,
      seats: this.seats.map((p, i) => {
        if (!p) return null;
        const Q = this.ps[i];
        return { ...this.seatInfo(p), inGame: !!Q, alive: Q ? Q.alive : false, pos: Q ? Q.pos : 0, cash: Q ? Q.cash : 0,
          jail: Q ? Q.jail : 0, jailCards: Q ? Q.jailCards : 0, color: Q ? Q.color : this.colorHex(i), worth: Q ? this.worth(i) : 0 };
      }),
      order: this.order, result: this.result, ev: this.ev, hostPid: this.hostPid,
      toAct: this.phase === 'playing' ? this.seat : -1, turnLeft: this.phase === 'playing' && !this.paused ? Math.max(0, this.deadline - Date.now()) : 0,
      ...this.common()
    };
  }

  summary() { return { ...super.summary(), limit: this.limit, board: this.board, speed: this.speed }; }
}

module.exports = { MagnataTable, BOARD, GROUPS, GROUP_IDX, BOARDS };
