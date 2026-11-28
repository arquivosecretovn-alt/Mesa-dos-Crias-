// Magnata: jogo de compra e venda de propriedades com as cidades dos crias
// (Teresópolis, Rio, Porto, Lisboa e Bruxelas). Dados, aluguel, casas e hotéis, cartas,
// prisão, hipoteca, negociação entre jogadores e falência.
const { BaseTable, SCALE } = require('./base');

const GROUPS = [
  { name: 'Teresópolis', color: '#8b5a2b', house: 50 },
  { name: 'Serra', color: '#7cc8f0', house: 50 },
  { name: 'Rio de Janeiro', color: '#e0559b', house: 100 },
  { name: 'Porto', color: '#f08a2c', house: 100 },
  { name: 'Bruxelas', color: '#e0383e', house: 150 },
  { name: 'Lisboa', color: '#f2cc2f', house: 150 },
  { name: 'Lisboa Nobre', color: '#2f9e5a', house: 200 },
  { name: 'Luxo', color: '#2b4fb3', house: 200 }
];

const P = (name, g, price, city) => ({ k: 'prop', name, g, price, city });
const BOARD = [
  { k: 'go', name: 'Início' },
  P('Várzea', 0, 60, 'Teresópolis'), { k: 'chest', name: 'Surpresa' }, P('Feirinha do Alto', 0, 60, 'Teresópolis'),
  { k: 'tax', name: 'Imposto de Renda', amount: 200 }, { k: 'rail', name: 'Aeroporto do Galeão', price: 200, city: 'Rio de Janeiro' },
  P('Agriões', 1, 100, 'Teresópolis'), { k: 'chance', name: 'Sorte' }, P('Soberbo', 1, 100, 'Teresópolis'), P('Dedo de Deus', 1, 120, 'Teresópolis'),
  { k: 'jail', name: 'Prisão' },
  P('Lapa', 2, 140, 'Rio de Janeiro'), { k: 'util', name: 'Companhia de Luz', price: 150 }, P('Copacabana', 2, 140, 'Rio de Janeiro'), P('Ipanema', 2, 160, 'Rio de Janeiro'),
  { k: 'rail', name: 'Estação de São Bento', price: 200, city: 'Porto' },
  P('Ribeira', 3, 180, 'Porto'), { k: 'chest', name: 'Surpresa' }, P('Foz do Douro', 3, 180, 'Porto'), P('Avenida dos Aliados', 3, 200, 'Porto'),
  { k: 'free', name: 'Descanso' },
  P('Ixelles', 4, 220, 'Bruxelas'), { k: 'chance', name: 'Sorte' }, P('Atomium', 4, 220, 'Bruxelas'), P('Grand-Place', 4, 240, 'Bruxelas'),
  { k: 'rail', name: 'Metro de Lisboa', price: 200, city: 'Lisboa' },
  P('Alfama', 5, 260, 'Lisboa'), P('Bairro Alto', 5, 260, 'Lisboa'), { k: 'util', name: 'Águas da Serra', price: 150 }, P('Belém', 5, 280, 'Lisboa'),
  { k: 'gojail', name: 'Vá para a prisão' },
  P('Chiado', 6, 300, 'Lisboa'), P('Avenida da Liberdade', 6, 300, 'Lisboa'), { k: 'chest', name: 'Surpresa' }, P('Cascais', 6, 320, 'Lisboa'),
  { k: 'rail', name: 'Estação Bruxelas-Sul', price: 200, city: 'Bruxelas' },
  { k: 'chance', name: 'Sorte' }, P('Leblon', 7, 350, 'Rio de Janeiro'), { k: 'tax', name: 'Taxa de Luxo', amount: 100 }, P('Avenue Louise', 7, 400, 'Bruxelas')
];
const r10 = v => Math.round(v / 10) * 10;
BOARD.forEach((b, i) => {
  b.i = i;
  if (b.k === 'prop') {
    const f = 0.6 + 0.4 * b.price / 400;
    b.rent = [Math.max(2, Math.round(b.price * 0.1 / 2) * 2), ...[0.5, 1.5, 3.3, 4.2, 5.2].map(m => r10(b.price * m * f))];
    b.house = GROUPS[b.g].house;
  }
});
const GROUP_IDX = GROUPS.map((_, g) => BOARD.filter(b => b.g === g).map(b => b.i));
const RAILS = BOARD.filter(b => b.k === 'rail').map(b => b.i);
const UTILS = BOARD.filter(b => b.k === 'util').map(b => b.i);
const BUYABLE = b => b.k === 'prop' || b.k === 'rail' || b.k === 'util';

const CHANCE = [
  { t: 'Avance até o Início e receba $200.', go: 0 },
  { t: 'Pegue um voo até a Avenue Louise.', go: 39 },
  { t: 'Vá passear em Ixelles. Se passar pelo Início, receba $200.', go: 21 },
  { t: 'Noite de fado: vá para Alfama. Se passar pelo Início, receba $200.', go: 26 },
  { t: 'Vá até o transporte mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
  { t: 'Vá até a companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
  { t: 'Volte 3 casas.', back: 3 },
  { t: 'Vá direto para a prisão, sem passar pelo Início.', jail: true },
  { t: 'Habeas corpus! Guarde esta carta para sair da prisão.', jailCard: true },
  { t: 'Você acertou o bolão: receba $150.', cash: 150 },
  { t: 'Multa por estacionar na calçada: pague $25.', cash: -25 },
  { t: 'Reforma geral: pague $25 por casa e $100 por hotel.', repair: [25, 100] },
  { t: 'Você virou síndico do prédio: pague $50 a cada jogador.', payEach: 50 },
  { t: 'Vendeu a coleção de figurinhas: receba $50.', cash: 50 },
  { t: 'Bora pro Porto! Vá até a Estação de São Bento.', go: 15 }
];
const CHEST = [
  { t: 'Erro do banco a seu favor: receba $200.', cash: 200 },
  { t: 'Consulta no dentista: pague $50.', cash: -50 },
  { t: 'Dividendos das ações: receba $50.', cash: 50 },
  { t: 'Habeas corpus! Guarde esta carta para sair da prisão.', jailCard: true },
  { t: 'Vá direto para a prisão, sem passar pelo Início.', jail: true },
  { t: 'Restituição do imposto: receba $20.', cash: 20 },
  { t: 'É seu aniversário! Cada jogador te dá $10.', collectEach: 10 },
  { t: 'O seguro venceu: receba $100.', cash: 100 },
  { t: 'Conta do hospital: pague $100.', cash: -100 },
  { t: 'Matrícula da escola: pague $50.', cash: -50 },
  { t: 'Freela de fim de semana: receba $25.', cash: 25 },
  { t: 'Obras na rua: pague $40 por casa e $115 por hotel.', repair: [40, 115] },
  { t: 'Ganhou o concurso de churrasco: receba $10.', cash: 10 },
  { t: 'Herança da tia: receba $100.', cash: 100 },
  { t: 'Avance até o Início e receba $200.', go: 0 }
];

const TOKENS = ['#f6c453', '#5fd3e6', '#ff6b8a', '#7ee081', '#c084fc', '#ff9f43'];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const d6 = () => 1 + Math.floor(Math.random() * 6);
const START_CASH = 1500, GO = 200, BAIL = 50;

class MagnataTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: Math.max(2, Math.min(6, opts.maxSeats || 6)) }, hooks);
    this.game = 'mono';
    this.limit = [0, 30, 45, 60, 90].includes(Number(opts.limit)) ? Number(opts.limit) : 60;
    this.reset();
  }

  reset() {
    this.owner = BOARD.map(() => -1);
    this.houses = BOARD.map(() => 0);
    this.mort = BOARD.map(() => false);
    this.ps = Array(this.maxSeats).fill(null);
    this.order = [];
    this.cur = 0;
    this.stage = null;
    this.dice = null;
    this.doubles = 0;
    this.again = false;
    this.debt = null;
    this.offer = null;
    this.card = null;
    this.result = null;
    this.endsAt = 0;
    this.chance = shuffle(CHANCE.map((_, i) => i));
    this.chest = shuffle(CHEST.map((_, i) => i));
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
    this.order.forEach(i => { this.ps[i] = { name: this.seats[i].name, pos: 0, cash: START_CASH, jail: 0, jailCards: 0, alive: true, color: TOKENS[i % TOKENS.length], bought: 0, rentGot: 0 }; });
    this.phase = 'playing';
    this.endsAt = this.limit ? Date.now() + this.limit * 60000 : 0;
    this.push({ type: 'start' });
    this.log(`🎩 Começou o Magnata! Cada um com $${START_CASH.toLocaleString('pt-BR')}.${this.limit ? ` Em ${this.limit} minutos vence quem tiver o maior patrimônio.` : ' Vence o último que não falir.'}`);
    this.cur = 0;
    this.beginTurn();
  }

  get seat() { return this.order[this.cur]; }
  pname(s) { return this.seats[s] ? this.seats[s].name : (this.ps[s] && this.ps[s].name) || 'Jogador'; }

  beginTurn() {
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
    this.offer = null;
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
  ownsGroup(s, g) { return GROUP_IDX[g].every(i => this.owner[i] === s); }
  rentOf(i, diceSum) {
    const b = BOARD[i], o = this.owner[i];
    if (o < 0 || this.mort[i]) return 0;
    if (b.k === 'prop') {
      const h = this.houses[i];
      if (h > 0) return b.rent[h];
      return b.rent[0] * (this.ownsGroup(o, b.g) && GROUP_IDX[b.g].every(k => !this.mort[k]) ? 2 : 1);
    }
    if (b.k === 'rail') { const n = RAILS.filter(k => this.owner[k] === o).length; return 25 * Math.pow(2, n - 1); }
    if (b.k === 'util') { const n = UTILS.filter(k => this.owner[k] === o).length; return (diceSum || 7) * (n === 2 ? 10 : 4); }
    return 0;
  }
  worth(s) {
    const P = this.ps[s];
    if (!P || !P.alive) return 0;
    let w = P.cash;
    BOARD.forEach((b, i) => { if (this.owner[i] === s) w += (this.mort[i] ? b.price / 2 : b.price) + this.houses[i] * (b.house || 0); });
    return w;
  }
  liquid(s) {
    // quanto o jogador consegue levantar vendendo casas e hipotecando
    let v = this.ps[s].cash;
    BOARD.forEach((b, i) => { if (this.owner[i] === s) { v += this.houses[i] * (b.house || 0) / 2; if (!this.mort[i]) v += b.price / 2; } });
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
    // respostas de negociação podem vir de quem não está na vez
    if (type === 'accept' || type === 'decline') return this.answer(i, type === 'accept');
    if (i !== this.seat) return 'Não é a sua vez.';
    let err = null;
    switch (type) {
      case 'roll': err = this.roll(i); break;
      case 'buy': err = this.buy(i); break;
      case 'pass': if (this.stage !== 'buy') return 'Agora não.'; this.push({ type: 'pass', seat: i, i: this.ps[i].pos }); this.afterLand(); break;
      case 'build': err = this.build(i, sq); break;
      case 'sell': err = this.sell(i, sq); break;
      case 'mortgage': err = this.mortgage(i, sq); break;
      case 'unmortgage': err = this.unmortgage(i, sq); break;
      case 'bail': err = this.bail(i, false); break;
      case 'jailcard': err = this.bail(i, true); break;
      case 'offer': err = this.makeOffer(i, d); break;
      case 'cancel': this.offer = null; break;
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
    if (this.phase === 'playing') { this.armTurn(); this.update(); }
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
        this.log(`🔓 ${this.pname(s)} cumpriu a pena e pagou $${BAIL}.`);
        P.jail = 0;
        this.charge(s, [[-1, BAIL]], 'fiança', () => this.moveBy(s, a + b, false));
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
    const to = (from + n) % BOARD.length;
    const passed = from + n >= BOARD.length;
    P.pos = to;
    if (passed) P.cash += GO;
    this.push({ type: 'move', seat: s, from, to, steps: n, passGo: passed });
    this.again = dbl;
    this.land(s);
  }

  moveTo(s, to, collect = true) {
    const P = this.ps[s];
    const from = P.pos;
    const steps = (to - from + BOARD.length) % BOARD.length;
    const passed = collect && to < from;
    P.pos = to;
    if (passed) P.cash += GO;
    this.push({ type: 'move', seat: s, from, to, steps, passGo: passed, jump: true });
  }

  toJail(s) {
    const P = this.ps[s];
    P.pos = 10;
    P.jail = 1;
    this.again = false;
    this.push({ type: 'jail', seat: s });
    this.stage = 'post';
  }

  land(s, mult = 1) {
    const P = this.ps[s];
    const b = BOARD[P.pos];
    if (BUYABLE(b)) {
      const o = this.owner[b.i];
      if (o === -1) { this.stage = 'buy'; return; }
      if (o === s || this.mort[b.i] || !this.ps[o] || !this.ps[o].alive) { this.afterLand(); return; }
      let rent = this.rentOf(b.i, this.dice ? this.dice[0] + this.dice[1] : 7);
      if (mult === 'util10' && b.k === 'util') rent = (this.dice ? this.dice[0] + this.dice[1] : 7) * 10;
      else if (mult === 2) rent *= 2;
      this.ps[o].rentGot += rent;
      this.push({ type: 'rent', seat: s, to: o, amount: rent, i: b.i });
      this.charge(s, [[o, rent]], `aluguel de ${b.name}`, () => this.afterLand());
      return;
    }
    if (b.k === 'tax') { this.push({ type: 'tax', seat: s, amount: b.amount, i: b.i }); this.charge(s, [[-1, b.amount]], b.name, () => this.afterLand()); return; }
    if (b.k === 'gojail') { this.log(`🚔 ${this.pname(s)} foi para a prisão!`); this.toJail(s); return; }
    if (b.k === 'chance' || b.k === 'chest') { this.drawCard(s, b.k); return; }
    this.afterLand();
  }

  afterLand() {
    if (this.phase !== 'playing') return;
    this.debt = null;
    this.stage = this.again && this.ps[this.seat].jail === 0 ? 'roll' : 'post';
  }

  drawCard(s, kind) {
    const deck = kind === 'chance' ? this.chance : this.chest;
    const list = kind === 'chance' ? CHANCE : CHEST;
    const idx = deck.shift();
    const c = list[idx];
    const P = this.ps[s];
    if (!c.jailCard) deck.push(idx);
    this.card = { kind, t: c.t, seat: s };
    this.push({ type: 'card', seat: s, kind, t: c.t });
    if (c.jailCard) { P.jailCards++; P.cardsHeld = (P.cardsHeld || []).concat([[kind, idx]]); this.afterLand(); return; }
    if (c.jail) { this.toJail(s); return; }
    if (c.go != null) { this.moveTo(s, c.go); this.land(s); return; }
    if (c.back) { P.pos = (P.pos - c.back + BOARD.length) % BOARD.length; this.push({ type: 'move', seat: s, from: (P.pos + c.back) % BOARD.length, to: P.pos, steps: -c.back, back: true }); this.land(s); return; }
    if (c.near) {
      const list2 = c.near === 'rail' ? RAILS : UTILS;
      const to = list2.find(k => k > P.pos) ?? list2[0];
      this.moveTo(s, to);
      this.land(s, c.near === 'rail' ? 2 : 'util10');
      return;
    }
    if (c.cash > 0) { P.cash += c.cash; this.afterLand(); return; }
    if (c.cash < 0) { this.charge(s, [[-1, -c.cash]], 'carta', () => this.afterLand()); return; }
    if (c.repair) {
      let total = 0;
      BOARD.forEach((b, i) => { if (this.owner[i] === s) total += this.houses[i] === 5 ? c.repair[1] : this.houses[i] * c.repair[0]; });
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
    const b = BOARD[P.pos];
    if (P.cash < b.price) return 'Dinheiro insuficiente. Hipoteque algo ou passe.';
    P.cash -= b.price;
    P.bought++;
    this.owner[b.i] = s;
    this.push({ type: 'buy', seat: s, i: b.i, price: b.price });
    this.log(`🏠 ${this.pname(s)} comprou ${b.name} por $${b.price}.`);
    this.afterLand();
    return null;
  }

  canManage(s) { return ['roll', 'post', 'buy', 'debt'].includes(this.stage); }

  build(s, i) {
    const b = BOARD[i];
    if (!b || b.k !== 'prop' || this.owner[i] !== s) return 'Escolha uma propriedade sua.';
    if (!this.canManage(s) || this.stage === 'debt') return 'Agora não dá para construir.';
    if (!this.ownsGroup(s, b.g)) return `Você precisa ter todas as de ${GROUPS[b.g].name}.`;
    if (GROUP_IDX[b.g].some(k => this.mort[k])) return 'Resgate as hipotecas do grupo primeiro.';
    if (this.houses[i] >= 5) return 'Já tem hotel.';
    const min = Math.min(...GROUP_IDX[b.g].map(k => this.houses[k]));
    if (this.houses[i] > min) return 'Construa por igual: coloque casas nas outras do grupo primeiro.';
    if (this.ps[s].cash < b.house) return 'Dinheiro insuficiente.';
    this.ps[s].cash -= b.house;
    this.houses[i]++;
    this.push({ type: 'build', seat: s, i, n: this.houses[i] });
    return null;
  }

  sell(s, i) {
    const b = BOARD[i];
    if (!b || b.k !== 'prop' || this.owner[i] !== s || this.houses[i] === 0) return 'Não há casas para vender aí.';
    if (!this.canManage(s)) return 'Agora não.';
    const max = Math.max(...GROUP_IDX[b.g].map(k => this.houses[k]));
    if (this.houses[i] < max) return 'Venda por igual: tire das outras do grupo primeiro.';
    this.houses[i]--;
    this.ps[s].cash += b.house / 2;
    this.push({ type: 'sell', seat: s, i, n: this.houses[i] });
    return null;
  }

  mortgage(s, i) {
    const b = BOARD[i];
    if (!b || !BUYABLE(b) || this.owner[i] !== s) return 'Escolha uma propriedade sua.';
    if (this.mort[i]) return 'Já está hipotecada.';
    if (!this.canManage(s)) return 'Agora não.';
    if (b.k === 'prop' && GROUP_IDX[b.g].some(k => this.houses[k] > 0)) return 'Venda as casas do grupo antes de hipotecar.';
    this.mort[i] = true;
    this.ps[s].cash += b.price / 2;
    this.push({ type: 'mortgage', seat: s, i });
    return null;
  }

  unmortgage(s, i) {
    const b = BOARD[i];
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
      if (P.cash < BAIL) return `Precisa de $${BAIL}.`;
      P.cash -= BAIL;
    }
    P.jail = 0;
    this.push({ type: 'free', seat: s });
    this.log(`🔓 ${this.pname(s)} saiu da prisão${useCard ? ' com o habeas corpus' : ` pagando $${BAIL}`}.`);
    return null;
  }

  // ---------- negociação ----------
  makeOffer(s, d) {
    const to = Number(d.to);
    if (!this.ps[to] || !this.ps[to].alive || to === s) return 'Escolha com quem negociar.';
    if (this.stage === 'debt') return 'Resolva a dívida primeiro.';
    const give = [...new Set((d.give || []).map(Number))].filter(i => BOARD[i] && this.owner[i] === s);
    const get = [...new Set((d.get || []).map(Number))].filter(i => BOARD[i] && this.owner[i] === to);
    const cashGive = Math.max(0, Math.floor(Number(d.cashGive) || 0)), cashGet = Math.max(0, Math.floor(Number(d.cashGet) || 0));
    if (!give.length && !get.length && !cashGive && !cashGet) return 'A proposta está vazia.';
    const built = [...give, ...get].some(i => BOARD[i].k === 'prop' && GROUP_IDX[BOARD[i].g].some(k => this.houses[k] > 0));
    if (built) return 'Não dá para negociar propriedades de grupos com casas.';
    if (cashGive > this.ps[s].cash) return 'Você não tem esse dinheiro.';
    if (cashGet > this.ps[to].cash) return 'O outro jogador não tem esse dinheiro.';
    this.offer = { from: s, to, give, get, cashGive, cashGet, id: Date.now() };
    this.push({ type: 'offer', seat: s, to });
    this.log(`🤝 ${this.pname(s)} fez uma proposta para ${this.pname(to)}.`);
    return null;
  }

  answer(i, accept) {
    const o = this.offer;
    if (!o || o.to !== i) return 'Não há proposta para você.';
    this.offer = null;
    if (accept) {
      const A = this.ps[o.from], B = this.ps[o.to];
      if (A.cash < o.cashGive || B.cash < o.cashGet) { this.update(); return 'Alguém não tem mais o dinheiro.'; }
      if (o.give.some(k => this.owner[k] !== o.from) || o.get.some(k => this.owner[k] !== o.to)) { this.update(); return 'As propriedades mudaram.'; }
      o.give.forEach(k => { this.owner[k] = o.to; });
      o.get.forEach(k => { this.owner[k] = o.from; });
      A.cash += o.cashGet - o.cashGive;
      B.cash += o.cashGive - o.cashGet;
      this.push({ type: 'deal', seat: o.from, to: o.to, give: o.give, get: o.get });
      this.log(`✅ ${this.pname(o.to)} aceitou a proposta de ${this.pname(o.from)}!`);
    } else {
      this.push({ type: 'nodeal', seat: o.from, to: o.to });
      this.log(`❌ ${this.pname(o.to)} recusou a proposta.`);
    }
    this.update();
    return null;
  }

  // ---------- falência e fim ----------
  bankrupt(s, list, auto = false) {
    const P = this.ps[s];
    const creditors = (list || []).filter(([to]) => to >= 0 && this.ps[to] && this.ps[to].alive);
    const heir = creditors.length === 1 ? creditors[0][0] : -1;
    // vende as casas para o banco
    BOARD.forEach((b, i) => { if (this.owner[i] === s && this.houses[i]) { P.cash += this.houses[i] * b.house / 2; this.houses[i] = 0; } });
    if (heir >= 0) {
      this.ps[heir].cash += Math.max(0, P.cash);
      BOARD.forEach((b, i) => { if (this.owner[i] === s) this.owner[i] = heir; });
    } else {
      // divide o que sobrou entre os credores
      let left = Math.max(0, P.cash);
      creditors.forEach(([to, v]) => { const x = Math.min(left, v); this.ps[to].cash += x; left -= x; });
      BOARD.forEach((b, i) => { if (this.owner[i] === s) { this.owner[i] = -1; this.mort[i] = false; } });
    }
    P.cash = 0;
    P.alive = false;
    if (this.seat === s) this.debt = null;
    this.push({ type: 'bankrupt', seat: s, to: heir });
    this.log(`💸 ${this.pname(s)} faliu${heir >= 0 ? ` e tudo foi para ${this.pname(heir)}` : ''}!${auto ? ' (tempo esgotado)' : ''}`);
    const alive = this.order.filter(k => this.ps[k] && this.ps[k].alive);
    if (alive.length <= 1) { this.end(alive[0] ?? -1, 'todos os outros faliram'); return; }
    if (this.seat === s) { this.clearTimer('turn'); this.nextTurn(); return; }
    this.update();
  }

  endByWorth() {
    const alive = this.order.filter(k => this.ps[k] && this.ps[k].alive);
    alive.sort((a, b) => this.worth(b) - this.worth(a));
    this.end(alive[0], 'maior patrimônio no fim do tempo');
  }

  end(winner, reason) {
    this.clearTimer('turn');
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
      this.seats.forEach((p, k) => { if (p && p.leaving) this.seats[k] = null; });
      this.reset();
      this.update();
      this.maybeStart();
    });
  }

  onTimeout() {
    if (this.phase !== 'playing') return;
    const s = this.seat;
    const P = this.ps[s];
    if (this.offer && this.offer.from === s) this.offer = null;
    if (this.stage === 'debt') {
      // vende e hipoteca o que for preciso
      const mine = BOARD.filter((b, i) => this.owner[i] === s);
      for (let round = 0; round < 6 && P.cash < this.debt.total; round++) mine.forEach(b => { if (P.cash < this.debt.total && this.houses[b.i] > 0) this.sell(s, b.i); });
      mine.forEach(b => { if (P.cash < this.debt.total && !this.mort[b.i] && !(b.k === 'prop' && GROUP_IDX[b.g].some(k => this.houses[k] > 0))) this.mortgage(s, b.i); });
      if (P.cash >= this.debt.total) this.payDebt(s); else { this.bankrupt(s, this.debt.list, true); return; }
    }
    if (this.stage === 'buy') { this.push({ type: 'pass', seat: s, i: P.pos }); this.afterLand(); }
    if (this.stage === 'roll') {
      // rola sozinho (preso: tenta a dupla)
      this.roll(s);
      if (this.phase !== 'playing') return;
      if (this.stage === 'buy') { this.push({ type: 'pass', seat: s, i: P.pos }); this.afterLand(); }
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
      if (this.offer && (this.offer.from === i || this.offer.to === i)) this.offer = null;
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
      limit: this.limit, endsIn: this.endsAt && this.phase === 'playing' ? Math.max(0, this.endsAt - Date.now()) : 0,
      owner: this.owner, houses: this.houses, mort: this.mort, stage: this.stage, dice: this.dice,
      turn: this.phase === 'playing' ? this.seat : -1, myTurn, again: this.again,
      debt: this.debt ? { total: this.debt.total, reason: this.debt.reason } : null,
      offer: this.offer, card: this.card,
      seats: this.seats.map((p, i) => {
        if (!p) return null;
        const Q = this.ps[i];
        return { ...this.seatInfo(p), inGame: !!Q, alive: Q ? Q.alive : false, pos: Q ? Q.pos : 0, cash: Q ? Q.cash : 0,
          jail: Q ? Q.jail : 0, jailCards: Q ? Q.jailCards : 0, color: Q ? Q.color : TOKENS[i % TOKENS.length], worth: Q ? this.worth(i) : 0 };
      }),
      order: this.order, result: this.result, ev: this.ev, hostPid: this.hostPid,
      toAct: this.phase === 'playing' ? this.seat : -1, turnLeft: this.phase === 'playing' && !this.paused ? Math.max(0, this.deadline - Date.now()) : 0,
      ...this.common()
    };
  }

  summary() { return { ...super.summary(), limit: this.limit }; }
}

module.exports = { MagnataTable, BOARD, GROUPS, GROUP_IDX };
