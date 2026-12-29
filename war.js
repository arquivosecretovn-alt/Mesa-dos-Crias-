// Conquista: jogo de estratégia de territórios (inspirado nos clássicos de guerra de tabuleiro).
// Reforço com bônus de continente, ataque com até 3 dados de cada lado, ocupação, remanejamento,
// cartas com troca e objetivos secretos (ou conquista do mundo, à escolha do anfitrião).
const { BaseTable, SCALE, PALETTE } = require('./base');
const IMP = require('./imperios-rules');
// cada mapa vira um "contexto" com índices prontos; a mesa guarda o seu em this.M
function mapCtx(D, GOALS, o = {}) {
  const TERR = D.terr.map(t => t.id);
  const IDX = Object.fromEntries(TERR.map((id, i) => [id, i]));
  const ADJ = TERR.map(id => D.adj[id].map(n => IDX[n]));
  const CONT_TERR = {};
  D.terr.forEach((t, i) => { (CONT_TERR[t.cont] = CONT_TERR[t.cont] || []).push(i); });
  const n = TERR.length;
  const coast = new Set((o.sea || D.sea || []).flat().map(id => IDX[id]));
  return { coast, terr: D.terr, TERR, IDX, ADJ, CONT: D.cont, CONT_OF: D.terr.map(t => t.cont), CONT_TERR, GOALS,
    N1: o.N1 || Math.round(n * 24 / 42), N2: o.N2 || Math.round(n * 18 / 42), MIN2: o.MIN2 || 2, KILL_T: o.KILL_T || 0 };
}

// cores dos exércitos: as mesmas que cada jogador escolhe na sala (nome no plural para os textos)
const COLORS = PALETTE.map(c => ({ id: c.id, name: c.pl, hex: c.hex }));
const TRADE = [4, 6, 8, 10, 12, 15];
const tradeValue = n => (n < TRADE.length ? TRADE[n] : 15 + (n - TRADE.length + 1) * 5);
const SYMS = ['▲', '■', '●', '★'];

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const d6 = () => 1 + Math.floor(Math.random() * 6);

// versões do jogo (inspiradas nas variações famosas do jogo de guerra de tabuleiro)
const VERSOES = {
  classico: { name: 'Clássico', icon: '🌍', desc: 'As regras de sempre: objetivos, cartas e dados.' },
  aviacao: { name: 'Aviação', icon: '✈️', desc: 'Centros estratégicos dão aviões a cada vez. Bombardeie qualquer lugar do mapa e faça ponte aérea entre os seus centros.' },
  medieval: { name: 'Medieval', icon: '🏰', desc: 'Castelos defendem melhor (+1 no maior dado), dão +1 exército por vez e quem toma um castelo saqueia uma carta.' },
  mitologico: { name: 'Mitológico', icon: '⚡', desc: 'Cada general recebe um poder de um deus, para usar uma vez na partida.' },
  relampago: { name: 'Relâmpago', icon: '⏱️', desc: 'Reforços em dobro: partida rápida e cheia de batalhas.' },
  imperios: { name: 'Impérios', icon: '🏛️', desc: '10 civilizações com baralho, batalha com cartas secretas e dados, posturas de ataque e defesa, objetivos mais difíceis, exércitos em miniatura, dia e noite com clima.' }
};
const POWERS = {
  zeus: { name: 'Raio de Zeus', icon: '⚡', desc: 'Destrói até 3 exércitos de um território inimigo (fica pelo menos 1).', when: 'attack', target: 'enemy' },
  ares: { name: 'Fúria de Ares', icon: '🔥', desc: 'Nesta vez, todos os seus dados de ataque ganham +1.', when: 'attack' },
  atena: { name: 'Escudo de Atena', icon: '🛡️', desc: 'Até a sua próxima vez, seus dados de defesa ganham +1.', when: 'any' },
  hermes: { name: 'Asas de Hermes', icon: '🪽', desc: 'Nesta vez, remaneje entre quaisquer territórios seus, mesmo longe.', when: 'any' },
  hades: { name: 'Legião de Hades', icon: '💀', desc: '+6 exércitos num território seu.', when: 'any', target: 'mine' },
  poseidon: { name: 'Maremoto de Poseidon', icon: '🌊', desc: 'Cada inimigo vizinho de um território seu perde 1 exército (fica pelo menos 1).', when: 'attack', target: 'mine' }
};
const MAX_PLANES = 12;
const BATTLE_MS = 15000;

const CONT_GOALS = [
  { c: ['an', 'af'] }, { c: ['an', 'oc'] }, { c: ['asia', 'as'] }, { c: ['asia', 'af'] },
  { c: ['eu', 'as'], plus: true }, { c: ['eu', 'oc'], plus: true }
];
// Impérios (mapa do Mundo Antigo)
const GOALS_ANT = [
  { c: ['rom', 'gre', 'mag'] }, { c: ['per', 'egi'], plus: true }, { c: ['chi', 'jap'], plus: true },
  { c: ['afr', 'inc', 'azt'] }, { c: ['bar', 'vik', 'fra'] }, { c: ['ind', 'khm', 'sib'] }, { c: ['mon', 'per', 'ibe'] }
];
// rotas por mar do mapa clássico (estão no war-map.js do navegador)
const CL_SEA = (() => { try { const t = require('fs').readFileSync(require('path').join(__dirname, 'war-map.js'), 'utf8'); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)).sea || []; } catch { return []; } })();
// Impérios no mapa clássico (pedido do dono): objetivos mais difíceis
const GOALS_IMP = [
  { c: ['asia', 'af'], plus: true }, { c: ['an', 'eu'], plus: true }, { c: ['an', 'as', 'oc'] },
  { c: ['eu', 'af', 'as'] }, { c: ['asia', 'oc', 'as'] }, { c: ['an', 'af', 'oc'] }
];
// Mundão: mapa maior (60 territórios, 10 regiões), pensado para 5 jogadores. O servidor lê o mesmo arquivo do navegador.
const MUNDAO = (() => { try { const t = require('fs').readFileSync(require('path').join(__dirname, 'war-map-mundao.js'), 'utf8'); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) { console.warn('[conquista] mapa Mundão indisponível:', e.message); return null; } })();
const GOALS_MUN = [
  { c: ['an', 'af'] }, { c: ['an', 'ac', 'oc'] }, { c: ['asia', 'as'] }, { c: ['asia', 'af'] },
  { c: ['eo', 'as'], plus: true }, { c: ['eo', 'oc'], plus: true }, { c: ['el', 'ru'], plus: true }, { c: ['om', 'af'], plus: true }
];
const GOALS_MUN_IMP = [
  { c: ['asia', 'af'], plus: true }, { c: ['an', 'eo'], plus: true }, { c: ['an', 'as', 'oc'] },
  { c: ['eo', 'af', 'as'] }, { c: ['asia', 'om', 'as'] }, { c: ['el', 'ru', 'asia'] }, { c: ['an', 'af', 'oc'] }
];
const MAPAS = { classico: { name: 'Mundo', n: 42 }, mundao: { name: 'Mundão', n: 60 } };
const CTX = { classico: mapCtx(require('./war-data'), CONT_GOALS, { sea: CL_SEA }), antigo: mapCtx(require('./war-data-antigo'), GOALS_ANT),
  imperios: mapCtx(require('./war-data'), GOALS_IMP, { sea: CL_SEA, N1: 30, N2: 24, MIN2: 3, KILL_T: 18 }) };
if (MUNDAO) {
  CTX.mundao = mapCtx(MUNDAO, GOALS_MUN, { N1: 30, N2: 24 });
  CTX.mundaoImp = mapCtx(MUNDAO, GOALS_MUN_IMP, { N1: 40, N2: 32, MIN2: 3, KILL_T: 24 });
}
const pickCtx = (versao, mapa) => (mapa === 'mundao' && MUNDAO ? (versao === 'imperios' ? CTX.mundaoImp : CTX.mundao) : CTX[versao === 'imperios' ? 'imperios' : 'classico']);
const { TERR, ADJ, IDX } = CTX.classico;

class WarTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: Math.max(2, Math.min(6, opts.maxSeats || 6)) }, hooks);
    this.game = 'war';
    this.mode = opts.mode === 'mundo' ? 'mundo' : 'objetivos';
    this.versao = VERSOES[opts.versao] ? opts.versao : 'classico';
    this.mapa = opts.mapa === 'mundao' && MUNDAO ? 'mundao' : 'classico';
    this.M = pickCtx(this.versao, this.mapa);
    if (opts.mode === 'gloria' && this.versao === 'imperios') this.mode = 'gloria';
    this.btSeq = 0;
    this.reset();
  }

  afterResume() { this.M = pickCtx(this.versao, this.mapa); this.bt = null; }
  canSave() { return this.bt ? 'Espere a batalha terminar para salvar.' : null; }

  reset() {
    this.own = this.M.TERR.map(() => -1);
    this.arm = this.M.TERR.map(() => 0);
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
    this.bt = null;
    this.ce = [];
    this.castles = [];
    this.turnStats = null;
    this.clearTimer('battle'); this.clearTimer('bauto');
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
    this.order.forEach(i => { this.ps[i] = { alive: true, cards: [], goal: null, color: this.colorIdx(i), kills: 0, conquests: 0, planes: 0, power: null, powerUsed: false, shield: false, fury: false, wings: false }; });
    // territórios distribuídos como nas cartas: um exército em cada
    const terrs = shuffle(this.M.TERR.map((_, i) => i));
    terrs.forEach((t, k) => { this.own[t] = this.order[k % this.order.length]; this.arm[t] = 1; });
    // baralho: um por território (símbolos alternados) + 2 coringas
    this.deck = shuffle([...this.M.TERR.map((_, i) => ({ t: i, s: i % 3 })), { t: -1, s: 3 }, { t: -1, s: 3 }]);
    if (this.mode === 'objetivos') this.dealGoals();
    this.setupVersion();
    if (this.impOn()) this.impSetup();
    this.phase = 'playing';
    this.round = 1;
    this.cur = 0;
    this.push({ type: 'start' });
    const V = VERSOES[this.versao];
    this.log(`${V.icon} Começou o Conquista ${V.name} (${this.mode === 'mundo' ? 'conquistar o mundo' : 'objetivos secretos'})! Na 1ª rodada só se distribuem exércitos.`);
    this.beginTurn();
  }

  setupVersion() {
    const v = this.versao;
    if (v === 'aviacao') {
      // 2 centros estratégicos por continente, cada um começa com 2 exércitos
      this.ce = [];
      Object.keys(this.M.CONT_TERR).forEach(c => this.ce.push(...shuffle(this.M.CONT_TERR[c].slice()).slice(0, 2)));
      this.ce.forEach(t => { this.arm[t] = 2; });
    }
    if (v === 'medieval') {
      // um castelo para cada general + 2 castelos a mais espalhados
      this.castles = [];
      this.order.forEach(s => { const mine = shuffle(this.terrOf(s)); if (mine.length) this.castles.push(mine[0]); });
      const rest = shuffle(this.M.TERR.map((_, i) => i).filter(i => !this.castles.includes(i)));
      this.castles.push(...rest.slice(0, 2));
      this.castles.forEach(t => { this.arm[t] = Math.max(this.arm[t], 2); });
    }
    if (v === 'mitologico') {
      const keys = shuffle(Object.keys(POWERS));
      this.order.forEach((s, k) => { this.ps[s].power = keys[k % keys.length]; });
    }
  }

  dealGoals() {
    const pool = [];
    this.M.GOALS.forEach(g => pool.push({ k: 'conts', c: g.c, plus: !!g.plus }));
    pool.push({ k: 'terr', n: this.M.N1, min: 1 });
    pool.push({ k: 'terr', n: this.M.N2, min: this.M.MIN2 });
    this.order.forEach(s => pool.push({ k: 'kill', target: s }));
    shuffle(pool);
    for (const s of this.order) {
      const k = pool.findIndex(g => !(g.k === 'kill' && g.target === s));
      this.ps[s].goal = pool.splice(k, 1)[0];
    }
  }

  colorName(seat) { const P = this.ps[seat]; return COLORS[P ? P.color : this.colorIdx(seat)].name; }

  goalText(g, s) {
    if (this.mode === 'gloria') return this.impGloryText(s);
    if (!g) return 'Conquistar todos os territórios do mapa.';
    if (g.k === 'terr') return g.min > 1 ? `Conquistar ${g.n} territórios com pelo menos ${g.min} exércitos em cada.` : `Conquistar ${g.n} territórios à sua escolha.`;
    if (g.k === 'kill') return `Destruir totalmente os exércitos ${this.colorName(g.target)}${this.M.KILL_T ? ` e ter pelo menos ${this.M.KILL_T} territórios` : ''}. (Se outro jogador fizer isso antes, seu objetivo vira conquistar ${this.M.N1} territórios.)`;
    const names = g.c.map(c => this.M.CONT[c].name);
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
    this.bt = null;
    this.clearTimer('battle'); this.clearTimer('bauto'); this.clearTimer('flow');
    P.shield = false; P.fury = false; P.wings = false; P.flown = 0;
    this.turnStats = { seat: s, conq: 0, lostA: 0, killD: 0 };
    const mine = this.terrOf(s);
    const dbl = this.versao === 'relampago' ? 2 : 1;
    let base = Math.max(3, Math.floor(mine.length / 2)) * dbl;
    if (this.versao === 'medieval') base += this.castles.filter(t => this.own[t] === s).length;
    this.pools = [{ n: base, cont: null }];
    Object.keys(this.M.CONT_TERR).forEach(c => { if (this.M.CONT_TERR[c].every(t => this.own[t] === s)) this.pools.push({ n: this.M.CONT[c].bonus * dbl, cont: c }); });
    this.push({ type: 'turn', seat: s, round: this.round });
    if (this.impOn() && P.imp) this.impTurnStart(s);
    if (this.versao === 'aviacao' && this.round > 1) {
      // cada centro estratégico dá 1 exército (no próprio centro) e 1 avião
      const myCe = this.ce.filter(t => this.own[t] === s);
      myCe.forEach(t => { this.arm[t]++; this.push({ type: 'place', seat: s, t, n: 1 }); });
      const before = P.planes;
      P.planes = Math.min(MAX_PLANES, P.planes + myCe.length);
      if (P.planes > before) this.push({ type: 'planes', seat: s, n: P.planes - before, total: P.planes });
    }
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
    if (this.turnStats && this.turnStats.seat === s && (this.turnStats.conq || this.turnStats.killD) && this.round > 1) this.push({ type: 'summary', ...this.turnStats });
    this.turnStats = null;
    if (this.impOn()) this.impTurnEnd(s);
    else if (P && P.alive && this.conquered && this.round > 1) {
      const c = this.draw();
      if (c) { P.cards.push(c); this.push({ type: 'card', seat: s }); }
    }
    let k = this.cur;
    const r0 = this.round;
    for (let n = 0; n < this.order.length; n++) {
      k = (k + 1) % this.order.length;
      if (k === 0) this.round++;
      const ps = this.ps[this.order[k]];
      if (ps && ps.alive) break;
    }
    this.cur = k;
    // Impérios: fase 1 da rodada nova (glória, vitória de todos, log)
    if (this.impOn() && this.round !== r0) { this.impRoundStart(); if (this.phase !== 'playing') return; }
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
    if (type === 'civ') return this.impPickCiv(i, d.c);
    if (this.phase !== 'playing') return 'A partida não está em andamento.';
    if (this.paused) return 'O jogo está pausado.';
    if (!this.ps[i] || !this.ps[i].alive) return 'Você está fora desta partida.';
    if (type === 'trade') return this.trade(i, d.cards);
    // o defensor rola os próprios dados, mesmo fora da vez
    if (type === 'rollDef') { const e = this.rollSide(i, 'd'); if (!e) this.update(); return e; }
    if (type === 'bpick' || type === 'breact' || type === 'badjust') { if (!this.impOn()) return 'Só no Impérios.'; const e = this.impBattlePick(i, d, type); if (!e) this.update(); return e; }
    if (type === 'stance') { if (!this.impOn()) return 'Só no Impérios.'; const e = this.impStance(i, d.v); if (!e) this.update(); return e; }
    if (type === 'card' || type === 'sac' || type === 'buy' || type === 'toss') {
      if (!this.impOn()) return 'Só no Impérios.';
      const u = Math.floor(Number(d.u));
      const e = type === 'card' ? this.impPlay(i, u, { t: Number.isInteger(d.t) ? d.t : undefined, t2: Number.isInteger(d.t2) ? d.t2 : undefined, alt: !!d.alt })
        : type === 'sac' ? this.impSacrifice(i, u) : type === 'toss' ? this.impToss(i, u) : this.impBuy(i, d.k);
      if (!e) this.update();
      return e;
    }
    if (i !== this.seat) return 'Não é a sua vez.';
    const t = Number.isInteger(d.t) ? d.t : this.M.IDX[d.t];
    const from = Number.isInteger(d.from) ? d.from : this.M.IDX[d.from];
    const to = Number.isInteger(d.to) ? d.to : this.M.IDX[d.to];
    let err;
    if (this.stage === 'battle' && !['rollAtk', 'retreat'].includes(type)) return 'Termine a batalha primeiro.';
    if (type === 'place') err = this.place(i, t, Math.floor(Number(d.n) || 1));
    else if (type === 'attack') err = this.attack(i, from, to, false);
    else if (type === 'blitz') err = this.attack(i, from, to, true);
    else if (type === 'air') err = this.airAttack(i, to, Math.floor(Number(d.n) || 1));
    else if (type === 'rollAtk') err = this.rollSide(i, 'a');
    else if (type === 'retreat') err = this.retreat(i);
    else if (type === 'power') err = this.usePower(i, t);
    else if (type === 'occupy') err = this.occupy(i, Math.floor(Number(d.n) || 0));
    else if (type === 'endAttack') { if (this.stage !== 'attack') return 'Agora não.'; this.stage = 'fortify'; this.push({ type: 'stage', stage: 'fortify' }); if (this.phase === 'playing') this.armTurn(); /* tempo cheio para remanejar */ }
    else if (type === 'move') err = this.move(i, from, to, Math.floor(Number(d.n) || 1));
    else if (type === 'endTurn') {
      if (this.stage === 'reinforce' || this.stage === 'occupy' || this.stage === 'done') return 'Termine esta etapa primeiro.';
      this.clearTimer('turn');
      this.nextTurn();
      return null;
    } else return 'Ação inválida.';
    if (err) return err;
    if (this.phase === 'playing' && this.stage !== 'done' && this.stage !== 'battle') this.armTurn();
    if (this.phase === 'playing') this.update();
    return null;
  }

  place(s, t, n) {
    if (this.stage !== 'reinforce') return 'A distribuição de exércitos já acabou.';
    if (t == null || this.own[t] !== s) return 'Escolha um território seu.';
    if (this.ps[s].cards.length >= 5) return 'Você tem 5 cartas: troque antes de distribuir.';
    const c = this.M.CONT_OF[t];
    const avail = this.pools.filter(p => p.cont === null || p.cont === c).reduce((a, p) => a + p.n, 0);
    if (avail <= 0) return this.pools.some(p => p.n > 0 && p.cont) ? `Esses exércitos são do bônus de ${this.M.CONT[this.pools.find(p => p.n > 0 && p.cont).cont].name}.` : 'Sem exércitos para colocar.';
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
    this.log(`🃏 ${this.seats[s].name} trocou cartas e recebeu ${value} exércitos${bonus.length ? ` (+2 em ${bonus.map(t => this.M.terr[t].name).join(', ')})` : ''}.`);
    this.armTurn();
    this.update();
    return null;
  }

  // dados com os bônus da versão (Ares no ataque; Atena e castelo na defesa)
  diceFor(side, n, seat, terr) {
    const P = seat >= 0 ? this.ps[seat] : null;
    let v = Array.from({ length: n }, d6).sort((x, y) => y - x);
    if (side === 'a' && P && P.fury) v = v.map(x => Math.min(6, x + 1));
    if (side === 'd') {
      if (P && P.shield) v = v.map(x => Math.min(6, x + 1));
      if (this.versao === 'medieval' && this.castles.includes(terr) && v.length) v[0] = Math.min(6, v[0] + 1);
    }
    // Impérios: postura de guerra (ofensiva: +1 no maior dado atacando e −1 defendendo; defensiva: +1 defendendo)
    if (P && P.imp && v.length) {
      const st = P.imp.stance;
      if (side === 'a' && st === 'atk') v[0] = Math.min(6, v[0] + 1);
      if (side === 'd' && st === 'def') v[0] = Math.min(6, v[0] + 1);
      if (side === 'd' && st === 'atk') v[0] = Math.max(1, v[0] - 1);
    }
    return v.sort((x, y) => y - x);
  }

  roll(from, to, q) {
    const ad = Math.min(3, this.arm[from] - 1), dd = Math.min(3, this.arm[to]);
    const a = this.diceFor('a', ad, this.own[from], from);
    const d = this.diceFor('d', dd, this.own[to], to);
    let la = 0, ld = 0;
    // Impérios (batalha rápida): poder das cartas e construções somam nos dados da primeira rolagem
    const ta = q ? this.impTotals(q, 'a', a) : null, td = q ? this.impTotals(q, 'd', d) : null;
    const lost = { a: [], d: [] };
    for (let k = 0; k < Math.min(ad, dd); k++) { if ((ta ? ta[k] : a[k]) > (td ? td[k] : d[k])) { ld++; lost.d.push(k); } else { la++; lost.a.push(k); } }
    this.arm[from] -= la;
    this.arm[to] -= ld;
    if (this.turnStats) { this.turnStats.lostA += la; this.turnStats.killD += ld; }
    return { a, d, la, ld, ad, ta, td, lost };
  }

  attack(s, from, to, blitz) {
    if (this.stage !== 'attack') return this.round === 1 ? 'Na primeira rodada ninguém ataca.' : 'Agora não é hora de atacar.';
    if (from == null || to == null || this.own[from] !== s) return 'Ataque a partir de um território seu.';
    if (this.own[to] === s) return 'Esse território já é seu.';
    if (!this.M.ADJ[from].includes(to)) return 'Os territórios precisam fazer fronteira.';
    if (this.arm[from] < 2) return 'Precisa de pelo menos 2 exércitos para atacar.';
    const def = this.own[to];
    if (this.impOn() && this.ps[s].imp.stance === 'def') return 'Postura defensiva: nesta vez você não ataca.';
    if (this.impOn() && this.impTruced(s, def)) return `Trégua: você não pode atacar ${this.seats[def] ? this.seats[def].name : 'esse jogador'} agora.`;
    if (this.impOn()) { const I = this.ps[s].imp; I.atkT = I.atkT || []; I.atkT.push(to); }
    if (!blitz) {
      this.startBattle({ kind: 'land', seat: s, def, from, to, ad: Math.min(3, this.arm[from] - 1), dd: Math.min(3, this.arm[to]) });
      return null;
    }
    const rolls = [];
    let r, lost0 = null;
    const q = this.impOn() ? this.impQuick(s, def, from, to) : null;
    do {
      r = this.roll(from, to, rolls.length === 0 ? q : null);
      if (!lost0) lost0 = r.lost;
      rolls.push({ a: r.a, d: r.d, la: r.la, ld: r.ld, ta: r.ta, td: r.td });
    } while (blitz && this.arm[to] > 0 && this.arm[from] > 1 && rolls.length < 60);
    const won = this.arm[to] === 0;
    if (q) { this.impQuickEnd(q, s, def, won, lost0); this.impJapan(s, def, rolls.reduce((x, k) => x + k.la, 0)); }
    this.lastRoll = { from, to, seat: s, def, rolls: rolls.slice(-1)[0] };
    this.push({ type: 'roll', seat: s, def, from, to, rolls: rolls.slice(-4), n: rolls.length, won, armFrom: this.arm[from], armTo: this.arm[to] });
    if (won) this.conquer(s, from, to, def, r.ad);
    return null;
  }

  // ---------- batalha interativa: cada lado aperta para rolar ----------
  startBattle(b) {
    b.id = ++this.btSeq;
    b.a = null; b.d = null;
    const imp = this.impOn() && b.kind === 'land';
    if (imp) this.impBattleInit(b);
    const ms = imp ? this.impRules().pickMs : BATTLE_MS;
    b.deadline = Date.now() + ms;
    this.bt = b;
    this.stage = 'battle';
    this.push({ type: 'battle', id: b.id, kind: b.kind, seat: b.seat, def: b.def, from: b.from, to: b.to, ad: b.ad, dd: b.dd, armFrom: b.from >= 0 ? this.arm[b.from] : 0, armTo: this.arm[b.to], imp });
    this.clearTimer('battle');
    this.timers.battle = setTimeout(() => { this.timers.battle = null; this.battleTimeout(b.id); }, ms * SCALE);
    // Impérios: quem não pode escolher cartas vai sem nenhuma
    if (imp) { if (!this.defCanRoll(b)) this.impAutoPick('d'); return; }
    // defensor que não pode rolar (neutro, ausente): rola sozinho depois de um suspense
    if (!this.defCanRoll(b)) this.autoDef(b.id, 2600);
  }

  defCanRoll(b) {
    if (b.def < 0) return false;
    const p = this.seats[b.def];
    return !!(p && p.connected && !p.leaving && this.ps[b.def] && this.ps[b.def].alive && this.own[b.to] === b.def);
  }

  autoDef(id, ms) {
    this.clearTimer('bauto');
    this.timers.bauto = setTimeout(() => {
      this.timers.bauto = null;
      if (!this.bt || this.bt.id !== id || this.bt.d) return;
      if (this.paused) { this.autoDef(id, 2000); return; }
      this.rollSide(-1, 'd', true);
      this.update();
    }, ms * SCALE);
  }

  battleTimeout(id) {
    const b = this.bt;
    if (!b || b.id !== id || this.phase !== 'playing') return;
    if (this.paused) { this.timers.battle = setTimeout(() => { this.timers.battle = null; this.battleTimeout(id); }, 2000 * SCALE); return; }
    if (b.step === 'pick' || b.step === 'react' || b.step === 'adjust') {
      const st0 = b.step;
      ['a', 'd'].forEach(k => { if (this.bt && this.bt.id === id && this.bt.step === st0) this.impAutoStep(k); });
      this.update();
      return;
    }
    if (!b.a) this.rollSide(-1, 'a', true);
    if (this.bt && this.bt.id === id && !this.bt.d) this.rollSide(-1, 'd', true);
    this.update();
  }

  rollSide(i, side, auto = false) {
    const b = this.bt;
    if (!b || this.stage !== 'battle') return 'Nenhuma batalha agora.';
    if (!auto) {
      if (side === 'a' && i !== b.seat) return 'Só o atacante rola esses dados.';
      if (side === 'd' && i !== b.def) return 'Você não está sendo atacado.';
    }
    if (b[side]) return 'Esses dados já foram rolados.';
    if (b.step === 'pick') return 'Primeiro escolham as cartas.';
    if (b.kind === 'air') {
      // ar: o atacante rola 1 dado por avião (bombas), o defensor 1 dado por avião (antiaérea)
      const n = b.n;
      b[side] = Array.from({ length: n }, d6);
      const P = this.ps[side === 'a' ? b.seat : b.def];
      if (side === 'a' && P && P.fury) b.a = b.a.map(x => Math.min(6, x + 1));
      if (side === 'd' && P && P.shield) b.d = b.d.map(x => Math.min(6, x + 1));
    } else if (side === 'a') b.a = this.diceFor('a', b.ad, b.seat, b.from);
    else b.d = this.diceFor('d', b.dd, b.def, b.to);
    if (b.step === 'roll') this.impApplyRoll(b, side);
    this.push({ type: 'brolled', id: b.id, side, dice: b[side], auto });
    if (b.a && b.d) { this.resolveBattle(); return null; }
    if (side === 'a' && !this.defCanRoll(b)) this.autoDef(b.id, 1300);
    return null;
  }

  retreat(s) {
    const b = this.bt;
    if (!b || this.stage !== 'battle') return 'Nenhuma batalha agora.';
    if (b.a) return 'Os dados já foram lançados!';
    if (b.step === 'pick' || b.step === 'roll') this.impReturnCards(b);
    this.clearTimer('battle'); this.clearTimer('bauto');
    this.push({ type: 'bend', id: b.id, retreat: true });
    this.bt = null;
    this.stage = 'attack';
    return null;
  }

  resolveBattle() {
    const b = this.bt;
    this.clearTimer('battle'); this.clearTimer('bauto');
    this.bt = null;
    this.stage = 'attack';
    const s = b.seat;
    if (b.kind === 'air') {
      // antiaérea: 5 ou 6 derruba um avião; bombas dos aviões que sobraram: 4-5 mata 1, 6 mata 2
      // avião k é abatido se o dado antiaéreo k der 5 ou 6; senão solta a bomba k
      const shot = b.d.filter(v => v >= 5).length;
      const alive = b.n - shot;
      let kills = 0;
      b.a.forEach((v, k) => { if (b.d[k] < 5) kills += v === 6 ? 2 : v >= 4 ? 1 : 0; });
      kills = Math.min(kills, this.arm[b.to] - 1);
      this.arm[b.to] -= kills;
      const P = this.ps[s];
      P.planes = Math.max(0, P.planes - shot);
      P.flown = (P.flown || 0) + alive;
      if (this.turnStats) this.turnStats.killD += kills;
      this.push({ type: 'roll', duel: true, kind: 'air', id: b.id, seat: s, def: b.def, from: -1, to: b.to, a: b.a, d: b.d, shot, alive, kills, planes: P.planes,
        rolls: [{ a: b.a, d: b.d, la: 0, ld: kills }], n: 1, won: false, armFrom: 0, armTo: this.arm[b.to] });
      if (this.phase === 'playing') this.armTurn();
      this.log(`✈️ ${this.seats[s] ? this.seats[s].name : 'Alguém'} bombardeou ${this.M.terr[b.to].name}: ${kills} exército${kills === 1 ? '' : 's'} destruído${kills === 1 ? '' : 's'}${shot ? `, ${shot} ${shot > 1 ? 'aviões abatidos' : 'avião abatido'}` : ''}.`);
      return;
    }
    const { from, to, def } = b;
    const imp = b.step === 'roll';
    const a = b.a.slice(0, Math.max(1, Math.min(b.a.length, this.arm[from] - 1)));
    const d = b.d.slice(0, Math.max(1, Math.min(b.d.length, this.arm[to])));
    // Impérios: dado + carta (maior com maior) + Muralha/Estrada no maior dado
    const ta = imp ? this.impTotals(b, 'a', a) : null, td = imp ? this.impTotals(b, 'd', d) : null;
    let la = 0, ld = 0;
    const lost = { a: [], d: [] };
    for (let k = 0; k < Math.min(a.length, d.length); k++) { if ((ta ? ta[k] : a[k]) > (td ? td[k] : d[k])) { ld++; lost.d.push(k); } else { la++; lost.a.push(k); } }
    this.arm[from] -= la;
    this.arm[to] -= ld;
    const after = imp ? this.impAfterBattle(b, la, ld, this.arm[to] === 0, lost) : null;
    if (this.turnStats) { this.turnStats.lostA += la; this.turnStats.killD += ld; }
    const won = this.arm[to] === 0;
    if (this.phase === 'playing') this.armTurn(); // o tempo da defesa não conta contra o atacante
    this.lastRoll = { from, to, seat: s, def, rolls: { a, d, la, ld } };
    this.push({ type: 'roll', duel: true, kind: 'land', id: b.id, seat: s, def, from, to, rolls: [{ a, d, la, ld, ta, td }], n: 1, won, armFrom: this.arm[from], armTo: this.arm[to], imp: after ? { atkWin: after.atkWin, defWin: after.defWin, fx: after.fx, counter: after.counter || 0, cards: { a: b.cards.a.map(h => h.id), d: b.cards.d.map(h => h.id) }, gone: after.gone, pair: { a: (b.pair && b.pair.a || []).map(h => h ? h.id : null), d: (b.pair && b.pair.d || []).map(h => h ? h.id : null) }, lost } : null });
    if (won) this.conquer(s, from, to, def, a.length);
  }

  airAttack(s, to, n) {
    if (this.versao !== 'aviacao') return 'Ataque aéreo só na versão Aviação.';
    if (this.stage !== 'attack') return this.round === 1 ? 'Na primeira rodada ninguém ataca.' : 'Agora não é hora de atacar.';
    const P = this.ps[s];
    if (to == null || this.own[to] === s) return 'Escolha um território inimigo.';
    if (this.arm[to] < 2) return 'O alvo precisa ter pelo menos 2 exércitos (bombardeio não conquista).';
    const avail = P.planes - (P.flown || 0);
    if (P.planes < 1) return 'Você não tem aviões. Cada centro estratégico seu dá 1 avião por vez.';
    if (avail < 1) return 'Seus aviões já voaram nesta vez. Voltam a voar na próxima.';
    n = Math.max(1, Math.min(3, n, avail));
    this.startBattle({ kind: 'air', seat: s, def: this.own[to], from: -1, to, n, ad: n, dd: n });
    return null;
  }

  usePower(s, t) {
    if (this.versao !== 'mitologico') return 'Poderes só na versão Mitológica.';
    const P = this.ps[s];
    if (!P.power || P.powerUsed) return 'Você já usou o seu poder.';
    const W = POWERS[P.power];
    if (W.when === 'attack' && this.stage !== 'attack') return this.round === 1 ? 'Esse poder só vale a partir da 2ª rodada.' : 'Use esse poder na hora de atacar.';
    if (!['reinforce', 'attack', 'fortify'].includes(this.stage)) return 'Agora não.';
    const nm = this.seats[s] ? this.seats[s].name : 'Alguém';
    let hit = [];
    if (P.power === 'zeus') {
      if (t == null || this.own[t] === s) return 'Escolha um território inimigo.';
      const k = Math.min(3, this.arm[t] - 1);
      if (k <= 0) return 'Esse território só tem 1 exército.';
      this.arm[t] -= k; hit = [{ t, n: -k }];
    } else if (P.power === 'hades') {
      if (t == null || this.own[t] !== s) return 'Escolha um território seu.';
      this.arm[t] += 6; hit = [{ t, n: 6 }];
    } else if (P.power === 'poseidon') {
      if (t == null || this.own[t] !== s) return 'Escolha um território seu (os vizinhos inimigos sofrem a onda).';
      this.M.ADJ[t].forEach(j => { if (this.own[j] !== s && this.arm[j] > 1) { this.arm[j]--; hit.push({ t: j, n: -1 }); } });
      if (!hit.length) return 'Nenhum vizinho inimigo com mais de 1 exército.';
    } else if (P.power === 'ares') P.fury = true;
    else if (P.power === 'atena') P.shield = true;
    else if (P.power === 'hermes') P.wings = true;
    P.powerUsed = true;
    this.push({ type: 'power', seat: s, power: P.power, t: t == null ? -1 : t, hit });
    this.log(`${W.icon} ${nm} usou ${W.name}!`);
    return null;
  }

  conquer(s, from, to, def, dice) {
    this.own[to] = s;
    this.conquered = true;
    this.ps[s].conquests++;
    // move pelo menos tantos exércitos quantos dados atacaram (e no máximo todos menos 1)
    const max = this.arm[from] - 1;
    const min = Math.max(1, Math.min(dice, max));
    if (this.turnStats) this.turnStats.conq++;
    this.log(`⚔️ ${this.seats[s].name} conquistou ${this.M.terr[to].name}${def >= 0 && this.seats[def] ? ` de ${this.seats[def].name}` : ''}!`);
    // castelo tomado: saqueia uma carta
    if (this.versao === 'medieval' && this.castles.includes(to)) {
      const D = def >= 0 ? this.ps[def] : null;
      const loot = D && D.cards.length ? D.cards.splice(Math.floor(Math.random() * D.cards.length), 1)[0] : null;
      if (loot) this.ps[s].cards.push(loot);
      this.push({ type: 'castle', seat: s, def, t: to, loot: !!loot });
      this.log(`🏰 ${this.seats[s].name} tomou o castelo de ${this.M.terr[to].name}${loot ? ' e saqueou uma carta' : ''}!`);
    }
    // fechou um continente?
    const c = this.M.CONT_OF[to];
    if (this.M.CONT_TERR[c].every(k => this.own[k] === s)) this.push({ type: 'cont', seat: s, cont: c });
    // eliminado?
    if (def >= 0 && this.ps[def] && this.terrOf(def).length === 0) this.eliminate(def, s);
    if (max <= min) { this.arm[from] -= min; this.arm[to] = min; this.push({ type: 'occupy', seat: s, from, to, n: min }); this.stage = 'attack'; }
    else { this.arm[to] = 0; this.stage = 'occupy'; this.occ = { from, to, min, max: Math.max(min, max) }; }
    if (this.impOn()) { const ev = this.impOnConquer(s, from, to, def); if (ev.army) this.arm[to] += ev.army; this.push(ev); }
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
    if (this.stage !== 'attack' && this.stage !== 'fortify') return 'Agora não dá para remanejar.';
    if (from == null || to == null || this.own[from] !== s || this.own[to] !== s) return 'Remaneje entre territórios seus.';
    const P = this.ps[s];
    const airlift = (this.versao === 'aviacao' && this.ce.includes(from) && this.ce.includes(to)) || (this.impOn() && this.impSt.roads.includes(from) && this.impSt.roads.includes(to));
    if (!this.M.ADJ[from].includes(to) && !(P && P.wings) && !airlift) return this.impOn() ? 'Só entre vizinhos (ou entre dois territórios seus com Estrada).' : this.versao === 'aviacao' ? 'Só entre vizinhos (ou ponte aérea entre dois centros estratégicos seus).' : 'Só entre territórios vizinhos.';
    const can = this.arm[from] - 1 - (this.frozen[from] || 0);
    if (can <= 0) return 'Esses exércitos não podem se mover (precisa ficar 1, e quem chegou agora não sai de novo).';
    if (this.impOn()) { const e = this.impMoveCheck(s, from, to); if (e) return e; }
    // só depois de tudo conferido: sai do ataque e paga o remanejamento
    if (this.stage === 'attack') { this.stage = 'fortify'; this.push({ type: 'stage', stage: 'fortify' }); }
    if (this.impOn()) this.impMovePay(s, from, to);
    n = Math.max(1, Math.min(n, can));
    this.arm[from] -= n;
    this.arm[to] += n;
    this.frozen[to] = (this.frozen[to] || 0) + n;
    this.push({ type: 'move', seat: s, from, to, n, air: !this.M.ADJ[from].includes(to) });
    this.checkWin(s);
    if (this.phase === 'playing') this.armTurn(); // cada movimento renova o tempo da vez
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
    this.log(`☠️ Os exércitos ${this.colorName(def)} foram destruídos${by >= 0 && this.seats[by] ? ` por ${this.seats[by].name}` : ''}!`);
    // quem tinha que destruir essa cor e não foi quem destruiu, passa a ter que conquistar 24
    this.order.forEach(s => {
      const P = this.ps[s];
      if (P && P.alive && P.goal && P.goal.k === 'kill' && P.goal.target === def && s !== by) P.goal = { k: 'terr', n: this.M.N1, min: 1, from: 'kill' };
    });
  }

  goalDone(s) {
    const P = this.ps[s];
    const alive = this.order.filter(k => this.ps[k] && this.ps[k].alive);
    if (alive.length === 1 && alive[0] === s) return true;
    if (this.mode === 'gloria') return this.impGloryDone(s);
    if (this.mode === 'mundo' || !P.goal) return this.own.every(o => o === s);
    const g = P.goal;
    const mine = this.terrOf(s);
    if (g.k === 'terr') return mine.filter(t => this.arm[t] >= g.min).length >= g.n;
    if (g.k === 'kill') {
      if (g.target === s) return mine.length >= this.M.N1;
      return (!this.ps[g.target] || !this.ps[g.target].alive) && mine.length >= this.M.KILL_T;
    }
    const has = c => this.M.CONT_TERR[c].every(t => this.own[t] === s);
    if (!g.c.every(has)) return false;
    if (!g.plus) return true;
    return Object.keys(this.M.CONT_TERR).some(c => !g.c.includes(c) && has(c));
  }

  checkWin(s) {
    if (this.phase !== 'playing') return;
    if (this.goalDone(s)) this.end(s);
  }

  end(winner) {
    if (this.resumeId && this.hooks.saveDone) { this.hooks.saveDone(this.resumeId); this.resumeId = null; } // a partida salva terminou
    this.clearTimer('turn'); this.clearTimer('battle'); this.clearTimer('bauto');
    this.bt = null;
    if (this.occ) { this.arm[this.occ.from] -= this.occ.min; this.arm[this.occ.to] += this.occ.min; this.occ = null; }
    this.phase = 'ended';
    this.stage = null;
    this.toAct = -1;
    const W = this.ps[winner];
    this.result = { winner, goal: this.goalText(W ? W.goal : null, winner), round: this.round };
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
      this.started = false; // a próxima partida só começa quando o anfitrião apertar Iniciar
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
    if (this.stage === 'battle' && this.bt) {
      if (!this.bt.a) this.rollSide(-1, 'a', true);
      if (this.bt && !this.bt.d) this.rollSide(-1, 'd', true);
      if (this.phase !== 'playing') return;
    }
    if (this.stage === 'reinforce') {
      while (P.cards.length >= 5) { const set = this.findSet(P.cards); if (!set) break; this.trade(s, set); }
      const mine = this.terrOf(s);
      const front = mine.filter(t => this.M.ADJ[t].some(n => this.own[n] !== s));
      for (const p of this.pools) {
        while (p.n > 0) {
          const opts = (p.cont ? this.M.CONT_TERR[p.cont].filter(t => this.own[t] === s) : (front.length ? front : mine));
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
      if (this.bt && this.bt.def === i) { this.bt.def = -1; if (!this.bt.d) this.autoDef(this.bt.id, 1200); }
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
    if (i !== -1 && this.bt && this.bt.def === i && !connected && !this.bt.d) { this.autoDef(this.bt.id, 1500); }
    if (i !== -1 && i === this.seat && this.phase === 'playing' && this.stage !== 'battle') { this.armTurn(); this.update(); }
  }

  destroy() { super.destroy(); this.clearTimer('battle'); this.clearTimer('bauto'); }

  snapshot(token) {
    const you = this.seatOf(token);
    const ended = this.phase === 'ended';
    const myTurn = this.phase === 'playing' && you === this.seat;
    const mine = you >= 0 && this.ps[you] ? this.ps[you] : null;
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, you, phase: this.phase, handId: this.handId,
      mode: this.mode, round: this.round, stage: this.stage, turn: this.phase === 'playing' ? this.seat : -1, myTurn,
      own: this.own, arm: this.arm, pools: this.pools, occ: this.occ, frozen: this.frozen,
      versao: this.versao, mapa: this.mapa, versaoInfo: VERSOES[this.versao], ce: this.ce, castles: this.castles,
      bt: this.bt ? { id: this.bt.id, kind: this.bt.kind, seat: this.bt.seat, def: this.bt.def, from: this.bt.from, to: this.bt.to, ad: this.bt.ad, dd: this.bt.dd, n: this.bt.n || 0, a: this.bt.a, d: this.bt.d, left: Math.max(0, this.bt.deadline - Date.now()) } : null,
      myPower: mine && mine.power ? { k: mine.power, ...POWERS[mine.power], used: mine.powerUsed } : null,
      nextTrade: tradeValue(this.trades), colors: Array.from({ length: this.maxSeats }, (_, i) => COLORS[this.ps[i] ? this.ps[i].color : this.colorIdx(i)]),
      seats: this.seats.map((p, i) => {
        if (!p) return null;
        const P = this.ps[i];
        return {
          ...this.seatInfo(p), color: P ? P.color : this.colorIdx(i), inGame: !!P, alive: P ? P.alive : false,
          terr: P ? this.terrOf(i).length : 0, armies: P ? this.terrOf(i).reduce((a, t) => a + this.arm[t], 0) : 0,
          cards: P ? P.cards.length : 0, planes: P ? P.planes : 0, flown: P ? P.flown || 0 : 0,
          power: P && P.power ? { k: P.power, name: POWERS[P.power].name, icon: POWERS[P.power].icon, used: P.powerUsed } : null,
          shield: !!(P && P.shield), fury: !!(P && P.fury), wings: !!(P && P.wings),
          goal: P && (ended || i === you) ? this.goalText(P.goal, i) : null
        };
      }),
      myCards: mine ? mine.cards : [], myGoal: mine ? this.goalText(mine.goal, you) : null,
      canTrade: !this.impOn() && !!(mine && myTurn && this.stage === 'reinforce' && this.findSet(mine.cards)),
      imp: this.impOn() ? this.impSnap(you) : null,
      order: this.order, result: this.result, ev: this.ev, hostPid: this.hostPid,
      toAct: this.phase === 'playing' ? this.seat : -1, turnLeft: this.phase === 'playing' && !this.paused ? Math.max(0, this.deadline - Date.now()) : 0,
      ...this.common()
    };
  }

  summary() { return { ...super.summary(), mode: this.mode, versao: this.versao, mapa: this.mapa }; }
}

IMP.install(WarTable);
WarTable.prototype.impEstado = function () { return require('./imperios-state').estado(this); };
WarTable.prototype.impRules = () => IMP.RULES;
module.exports = { WarTable, TERR, ADJ, IDX, COLORS, VERSOES, POWERS, CTX, MAPAS };
