// Corre da Vida: de 2 a 8 crias na estrada da vida. Roleta de 1 a 10, faculdade ou trampo, salário,
// juntar os trapos, filhos, casa própria, morar fora ou não, e a aposentadoria (do jeito que o anfitrião escolheu).
const { BaseTable } = require('./base');
const { BOARD, CAREERS, HOUSES, MODES, validate } = require('./vida-board');

const bad = validate();
if (bad.length) throw new Error('Corre da Vida: estrada inválida: ' + bad.join('; '));

const COLORS = ['#e8394f', '#2a6fdb', '#1fa463', '#f6c12b', '#9b59d0', '#ff8a3c', '#2ec4b6', '#f25ca2'];
const LOAN = 20, LOAN_COST = 25;   // empréstimo de $20, devolvido com $5 de juros no fim
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const spinNum = () => 1 + Math.floor(Math.random() * 10);

class VidaTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: Math.max(2, Math.min(8, Math.floor(opts.maxSeats) || 6)), turnTime: Math.max(15, Math.min(90, opts.turnTime || 30)) }, hooks);
    this.game = 'vida';
    this.mode = MODES[opts.mode] ? opts.mode : 'rico';
    this.reset();
  }

  reset() {
    this.ps = Array(this.maxSeats).fill(null);
    this.order = [];
    this.seat = -1;
    this.stage = null;
    this.opts = null;
    this.lastSpin = null;
    this.result = null;
    this.retiredCount = 0;
  }

  minPlayers() { return 2; }
  extraSeat() { return {}; }

  maybeStart() {
    if (this.phase !== 'waiting' || this.timers.flow || !this.started) return;
    if (this.seats.filter(p => p && p.connected && !p.leaving).length < 2) return;
    this.later(1200, () => this.startGame());
  }

  startGame() {
    const seated = this.seats.map((p, i) => (p && !p.leaving && p.connected ? i : -1)).filter(i => i >= 0);
    if (seated.length < 2) { this.phase = 'waiting'; this.update(); return; }
    this.reset();
    this.handId++;
    this.order = shuffle(seated.slice());
    this.order.forEach((i, k) => {
      this.ps[i] = { name: this.seats[i].name, pos: BOARD.start, cash: 10, loans: 0, career: null, salary: 0, degree: false, kids: 0, spouse: false,
        house: null, via: {}, retired: false, out: false, color: COLORS[k % COLORS.length], bet: null, place: 0, juizo: false };
    });
    this.phase = 'playing';
    this.push({ type: 'start', order: this.order });
    this.log(`🚦 Corre da Vida começou! ${MODES[this.mode].name}: ${MODES[this.mode].hint}`);
    this.seat = this.order[0];
    this.beginTurn();
  }

  pname(s) { return this.seats[s] ? this.seats[s].name : 'Alguém'; }
  fortune(s) { const P = this.ps[s]; if (!P || P.out) return 0; return P.cash + (P.house ? P.house.price : 0) - P.loans * LOAN_COST; }

  // ---------------------------------------------------------------- vez
  beginTurn() {
    const P = this.ps[this.seat];
    if (P.via[BOARD.start] == null) { this.stage = 'path'; this.opts = BOARD.forkOpts[BOARD.start]; }
    else { this.stage = 'spin'; this.opts = null; }
    this.setTurn(this.seat);
    this.push({ type: 'turn', seat: this.seat });
    this.update();
  }

  endTurn() {
    this.clearTimer('turn');
    this.stage = null; this.opts = null;
    if (this.checkEnd()) return;
    const n = this.order.length, k0 = this.order.indexOf(this.seat);
    for (let k = 1; k <= n; k++) {
      const s = this.order[(k0 + k) % n];
      const P = this.ps[s];
      if (P && !P.retired && !P.out && this.seats[s]) { this.seat = s; this.beginTurn(); return; }
    }
    this.finish(-1);
  }

  // quem saiu da mesa no meio do jogo vira "aposentado" com o que tinha
  checkEnd() {
    const alive = this.order.filter(s => this.ps[s] && !this.ps[s].retired && !this.ps[s].out && this.seats[s]);
    if (!alive.length) { this.finish(-1); return true; }
    return false;
  }

  // cobra: se faltar dinheiro, pega empréstimos de $20 automaticamente
  charge(s, amt, why) {
    const P = this.ps[s];
    P.cash -= amt;
    let n = 0;
    while (P.cash < 0) { P.cash += LOAN; P.loans++; n++; }
    if (n) { this.push({ type: 'loan', seat: s, n }); this.log(`🏦 ${this.pname(s)} pegou ${n} empréstimo${n > 1 ? 's' : ''} (${why}).`); }
  }
  gift(s, amt, why) {
    // cada um dos outros dá um presente (até o que tiver)
    let total = 0;
    this.order.forEach(k => { const Q = this.ps[k]; if (k === s || !Q || Q.out) return; const v = Math.min(Q.cash, amt); Q.cash -= v; total += v; });
    this.ps[s].cash += total;
    if (total) this.push({ type: 'cash', seat: s, amt: total, why });
  }

  act(token, type, d = {}) {
    const i = this.seatOf(token);
    if (this.phase !== 'playing') return 'A partida não está rolando.';
    if (i !== this.seat) return 'Não é a sua vez.';
    const P = this.ps[i];
    const opt = Math.floor(Number(d.opt));
    if (type === 'path' && this.stage === 'path') {
      if (opt !== 0 && opt !== 1) return 'Escolha um caminho.';
      P.via[BOARD.start] = opt;
      if (opt === 0) {
        P.degree = true; P.loans += 2;
        this.push({ type: 'path', seat: i, opt });
        this.log(`🎓 ${this.pname(i)} foi para a faculdade (empréstimo de $40).`);
        this.stage = 'spin'; this.opts = null; this.setTurn(i); this.update(); return null;
      }
      this.push({ type: 'path', seat: i, opt });
      this.log(`🛠️ ${this.pname(i)} foi direto pro trampo.`);
      this.offerCareers(i, false, 2);
      return null;
    }
    if (type === 'career' && this.stage === 'career') {
      const c = this.opts && this.opts[opt];
      if (!c) return 'Escolha uma profissão.';
      P.career = c.id; P.salary = c.salary;
      this.push({ type: 'career', seat: i, career: c.id });
      this.log(`${c.icon} ${this.pname(i)} agora é ${c.name} (salário $${c.salary}).`);
      // no começo (trampo) a vez continua com a roleta; no Primeiro emprego a vez acaba
      if (this.ps[i].pos === BOARD.start) { this.stage = 'spin'; this.opts = null; this.setTurn(i); this.update(); }
      else this.endTurn();
      return null;
    }
    if (type === 'spin' && this.stage === 'spin') { this.spinMove(i); return null; }
    if (type === 'fork' && this.stage === 'fork') {
      if (opt !== 0 && opt !== 1) return 'Escolha um caminho.';
      P.via[P.pos] = opt;
      this.push({ type: 'fork', seat: i, opt, at: P.pos });
      this.log(`${BOARD.forkOpts[P.pos][opt].icon} ${this.pname(i)} escolheu: ${BOARD.forkOpts[P.pos][opt].label}.`);
      this.endTurn();
      return null;
    }
    if (type === 'house' && this.stage === 'house') {
      if (opt === -1) { this.log(`🏠 ${this.pname(i)} continuou no aluguel.`); this.endTurn(); return null; }
      const h = this.opts && this.opts[opt];
      if (!h) return 'Escolha uma casa.';
      P.house = h;
      this.charge(i, h.price, 'casa própria');
      this.push({ type: 'house', seat: i, house: h.id });
      this.log(`${h.icon} ${this.pname(i)} comprou ${h.name} por $${h.price}.`);
      this.endTurn();
      return null;
    }
    if (type === 'retire' && this.stage === 'retire') return this.retireChoice(i, String(d.choice), Array.isArray(d.nums) ? d.nums.map(Number) : []);
    return 'Ação inválida.';
  }

  offerCareers(s, degree, n) {
    const pool = shuffle(CAREERS.filter(c => c.degree === degree));
    this.stage = 'career';
    this.opts = pool.slice(0, n).sort((a, b) => b.salary - a.salary);
    this.setTurn(s);
    this.update();
  }

  spinMove(s) {
    const P = this.ps[s];
    const n = spinNum();
    this.lastSpin = { seat: s, n };
    this.push({ type: 'spin', seat: s, n });
    const path = [];
    let pos = P.pos;
    for (let k = 0; k < n; k++) {
      const c = BOARD.cells[pos];
      const nxt = c.next.length > 1 ? c.next[P.via[c.id] ?? 0] : c.next[0];
      if (nxt == null) break;
      pos = nxt;
      path.push(pos);
      const cell = BOARD.cells[pos];
      // passou por um Dia do pagamento: recebe (parando nele também recebe, uma vez)
      if (cell.k === 'pay' && k < n - 1 && !cell.stop && P.salary) { P.cash += P.salary; this.push({ type: 'cash', seat: s, amt: P.salary, why: 'salário', at: pos }); }
      if (cell.stop) break;
    }
    P.pos = pos;
    this.push({ type: 'move', seat: s, path });
    this.land(s);
  }

  land(s) {
    const P = this.ps[s];
    const c = BOARD.cells[P.pos];
    switch (c.k) {
      case 'pay':
        if (P.salary) { P.cash += P.salary; this.push({ type: 'cash', seat: s, amt: P.salary, why: 'salário', at: c.id }); }
        else this.push({ type: 'note', seat: s, t: 'Sem salário ainda: termine a facul!' });
        return this.endTurn();
      case 'gain':
        P.cash += c.amt; this.push({ type: 'cash', seat: s, amt: c.amt, why: c.name, at: c.id });
        return this.endTurn();
      case 'loss':
        this.charge(s, c.amt, c.name); this.push({ type: 'cash', seat: s, amt: -c.amt, why: c.name, at: c.id });
        return this.endTurn();
      case 'tax': {
        const v = Math.round(P.salary * 0.3);
        if (v) { this.charge(s, v, 'imposto'); this.push({ type: 'cash', seat: s, amt: -v, why: 'Leão do imposto', at: c.id }); }
        return this.endTurn();
      }
      case 'baby':
        P.kids += c.n;
        this.push({ type: 'baby', seat: s, n: c.n });
        this.log(`${c.icon} ${this.pname(s)} ${c.n > 1 ? 'teve gêmeos' : 'teve um cria'}! A galera manda presente.`);
        this.gift(s, 5 * c.n, 'presentes do chá');
        return this.endTurn();
      case 'job':
        if (!P.career) { this.push({ type: 'note', seat: s, t: 'Formou! Escolha a profissão.' }); return this.offerCareers(s, true, 3); }
        P.salary += 5; this.push({ type: 'note', seat: s, t: 'Promoção: +$5 no salário' }); this.log(`📈 ${this.pname(s)} ganhou uma promoção (+$5 no salário).`);
        return this.endTurn();
      case 'marry':
        P.spouse = true;
        this.push({ type: 'marry', seat: s });
        this.log(`💍 ${this.pname(s)} juntou os trapos! Cada um manda $10 de presente.`);
        this.gift(s, 10, 'presentes do casamento');
        return this.endTurn();
      case 'house':
        if (P.house) { this.push({ type: 'note', seat: s, t: 'Já tem casa própria.' }); return this.endTurn(); }
        this.stage = 'house'; this.opts = shuffle(HOUSES.slice()).slice(0, 2).sort((a, b) => a.price - b.price);
        this.setTurn(s); this.update(); return null;
      case 'fork':
        this.stage = 'fork'; this.opts = BOARD.forkOpts[c.id]; this.setTurn(s); this.update(); return null;
      case 'end':
        return this.arrive(s);
      default:
        return this.endTurn();
    }
  }

  // ---------------------------------------------------------------- aposentadoria e fim
  arrive(s) {
    const P = this.ps[s];
    if (!this.retiredCount) { P.cash += 10; this.push({ type: 'cash', seat: s, amt: 10, why: 'primeiro a se aposentar' }); }
    if (this.mode === 'rico') return this.retire(s, 'calm');
    this.stage = 'retire';
    this.opts = this.mode === 'aposta' ? [{ id: 'calm', label: 'Aposentadoria tranquila', hint: 'Recebe $20 e fica seguro' }, { id: 'bet', label: 'Tudo ou nada', hint: 'Escolha 2 números: acertou dobra o dinheiro, errou perde metade', nums: 2 }]
      : [{ id: 'calm', label: 'Aposentadoria tranquila', hint: 'Fica com o que tem' }, { id: 'juizo', label: 'Juízo Final', hint: 'Escolha 1 número: acertou, vence na hora; errou, falência', nums: 1 }];
    this.setTurn(s); this.update();
    return null;
  }

  retireChoice(s, choice, nums) {
    const o = (this.opts || []).find(x => x.id === choice);
    if (!o) return 'Escolha uma opção.';
    if (o.nums) {
      const ok = [...new Set(nums)].filter(v => Number.isInteger(v) && v >= 1 && v <= 10);
      if (ok.length !== o.nums) return `Escolha ${o.nums === 1 ? '1 número' : '2 números diferentes'} de 1 a 10.`;
      return this.retire(s, choice, ok);
    }
    return this.retire(s, choice);
  }

  retire(s, choice, nums = []) {
    const P = this.ps[s];
    this.clearTimer('turn');
    if (choice === 'calm') {
      if (this.mode === 'aposta') P.cash += 20;
      P.retired = true; P.place = ++this.retiredCount;
      this.push({ type: 'retire', seat: s, choice });
      this.log(`🏖️ ${this.pname(s)} se aposentou com $${this.fortune(s)}.`);
      return this.endTurn();
    }
    const n = spinNum(), hit = nums.includes(n);
    this.lastSpin = { seat: s, n };
    P.bet = { nums, n, hit, kind: choice };
    this.push({ type: 'spin', seat: s, n, bet: nums });
    if (choice === 'bet') {
      const before = P.cash;
      P.cash = hit ? P.cash * 2 : Math.floor(P.cash / 2);
      P.retired = true; P.place = ++this.retiredCount;
      this.push({ type: 'bet', seat: s, nums, n, hit, delta: P.cash - before });
      this.log(hit ? `🎉 ${this.pname(s)} apostou tudo no ${nums.join(' e ')} e deu ${n}: dobrou para $${P.cash}!` : `😬 ${this.pname(s)} apostou no ${nums.join(' e ')}, deu ${n}: perdeu metade.`);
      return this.endTurn();
    }
    // juízo final
    this.push({ type: 'bet', seat: s, nums, n, hit, juizo: true });
    if (hit) { P.retired = true; P.juizo = true; P.place = ++this.retiredCount; this.log(`⚡ JUÍZO FINAL: ${this.pname(s)} cravou o ${n} e venceu a vida!`); this.later(2600, () => this.finish(s)); this.stage = null; this.update(); return null; }
    P.out = true; P.retired = true; P.cash = 0; P.house = null; P.place = ++this.retiredCount;
    this.log(`💥 Juízo Final: ${this.pname(s)} escolheu ${nums[0]}, deu ${n}. Falência!`);
    return this.endTurn();
  }

  finish(winner) {
    if (this.phase !== 'playing') return;
    this.clearTimer('turn');
    const ranking = this.order.filter(s => this.ps[s]).map(s => ({ seat: s, fortune: this.fortune(s), kids: this.ps[s].kids, out: this.ps[s].out, juizo: this.ps[s].juizo }))
      .sort((a, b) => (b.juizo - a.juizo) || (b.fortune - a.fortune) || (b.kids - a.kids));
    if (winner < 0) winner = ranking.length ? ranking[0].seat : -1;
    this.phase = 'ended';
    this.stage = null; this.toAct = -1;
    this.result = { winner, ranking, mode: this.mode };
    this.push({ type: 'end', winner });
    this.log(winner >= 0 ? `🏆 ${this.pname(winner)} venceu o Corre da Vida com $${this.fortune(winner)}!` : '🏁 Fim de jogo.');
    this.order.forEach(s => {
      const p = this.seats[s], P = this.ps[s];
      if (!p || !P) return;
      this.hooks.stat(p.pid, p.name, 'vida', st => {
        st.games = (st.games || 0) + 1;
        if (s === winner) st.wins = (st.wins || 0) + 1;
        st.best = Math.max(st.best || 0, this.fortune(s));
        st.kids = (st.kids || 0) + P.kids;
        if (P.juizo) st.juizo = (st.juizo || 0) + 1;
      });
    });
    this.update();
    this.later(15000, () => {
      this.phase = 'waiting';
      this.started = false; // a próxima partida só começa quando o anfitrião apertar Iniciar
      this.seats.forEach((p, k) => { if (p && p.leaving) this.seats[k] = null; });
      this.reset();
      this.update();
    });
  }

  // ---------------------------------------------------------------- tempo e bots
  // o que um bot (ou o relógio) faria agora
  autoStep(s) {
    const P = this.ps[s];
    switch (this.stage) {
      case 'path': return ['path', { opt: Math.random() < 0.5 ? 0 : 1 }];
      case 'career': return ['career', { opt: 0 }];
      case 'spin': return ['spin', {}];
      case 'fork': return ['fork', { opt: Math.random() < 0.55 ? 0 : 1 }];
      case 'house': {
        const can = (this.opts || []).map((h, k) => [h, k]).filter(([h]) => h.price <= P.cash + 120);
        return ['house', { opt: can.length ? can[can.length - 1][1] : (P.cash > 20 ? 0 : -1) }];
      }
      case 'retire': {
        const me = this.fortune(s), best = Math.max(...this.order.filter(k => k !== s && this.ps[k] && !this.ps[k].out).map(k => this.fortune(k)), 0);
        const pick2 = () => shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, 2);
        if (this.mode === 'aposta') return me >= best ? ['retire', { choice: 'calm' }] : ['retire', { choice: 'bet', nums: pick2() }];
        return me >= best || Math.random() < 0.6 ? ['retire', { choice: 'calm' }] : ['retire', { choice: 'juizo', nums: [1 + Math.floor(Math.random() * 10)] }];
      }
      default: return null;
    }
  }

  onTimeout() {
    if (this.phase !== 'playing' || this.seat < 0 || !this.seats[this.seat]) return;
    const step = this.autoStep(this.seat);
    if (!step) return;
    this.log(`⏰ Tempo esgotado para ${this.pname(this.seat)}.`);
    const err = this.act(this.seats[this.seat].token, step[0], step[1]);
    if (err) this.endTurn();
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (this.phase === 'playing' && this.ps[i]) {
      // sai da partida: fica com o que tem, como aposentado
      p.leaving = true;
      this.ps[i].retired = true;
      this.log(`${p.name} saiu da mesa (fica com o que tinha).`);
      if (this.seat === i) { this.endTurn(); return; }
      this.update();
      return;
    }
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa.`);
    this.update();
  }

  snapshot(token) {
    const you = this.seatOf(token);
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, you, phase: this.phase, handId: this.handId, mode: this.mode,
      stage: this.stage, turn: this.phase === 'playing' ? this.seat : -1, myTurn: this.phase === 'playing' && you === this.seat, opts: this.opts,
      lastSpin: this.lastSpin, result: this.result, order: this.order,
      seats: this.seats.map((p, i) => {
        if (!p) return null;
        const P = this.ps[i];
        return { ...this.seatInfo(p), inGame: !!P, ...(P ? { pos: P.pos, cash: P.cash, loans: P.loans, career: P.career, salary: P.salary, degree: P.degree, kids: P.kids, spouse: P.spouse,
          house: P.house ? P.house.id : null, retired: P.retired, out: P.out, color: P.color, place: P.place, fortune: this.fortune(i), bet: P.bet } : {}) };
      }),
      ev: this.ev, hostPid: this.hostPid, isHost: you !== -1 && you === this.hostSeat(),
      toAct: this.phase === 'playing' ? this.seat : -1, turnLeft: this.phase === 'playing' ? Math.max(0, this.deadline - Date.now()) : 0, turnTime: this.turnTime,
      ...this.common()
    };
  }

  summary() { return { ...super.summary(), mode: this.mode }; }
}

module.exports = { VidaTable };
