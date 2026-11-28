// Sinuca (bola 8), no estilo dos jogos de celular: 2 jogadores, lisas × listradas.
// O servidor recebe a tacada (direção, força, efeito), roda a física e aplica as regras.
// Cada tela reproduz a mesma tacada com a mesma física (sinuca-phys.js).
const { BaseTable, SCALE } = require('./base');
const PH = require('./sinuca-phys');

const SOLIDS = [1, 2, 3, 4, 5, 6, 7], STRIPES = [9, 10, 11, 12, 13, 14, 15];
const GROUP_NAME = { solid: 'lisas', stripe: 'listradas' };
const groupOf = n => (n >= 1 && n <= 7 ? 'solid' : n >= 9 ? 'stripe' : null);
const q = (v, k = 1e6) => Math.round(v * k) / k;

class SinucaTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: 2, turnTime: Math.max(20, Math.min(90, opts.turnTime || 40)) }, hooks);
    this.game = 'sinuca';
    this.reset();
    this.breaker = Math.random() < 0.5 ? 0 : 1;
  }

  reset() {
    this.balls = PH.rack();
    this.turn = 0;
    this.groups = [null, null];
    this.hand = true;        // bola na mão
    this.kitchen = true;     // no break, só atrás da linha
    this.breakShot = true;
    this.result = null;
    this.lastShot = null;
    this.shots = [0, 0];
    this.potted = [0, 0];
    this.busyUntil = 0;
    this.aim = null;
  }

  minPlayers() { return 2; }
  extraSeat() { return {}; }

  maybeStart() {
    if (this.phase !== 'waiting' || this.timers.flow || !this.started) return;
    if (!this.seats.every(p => p && p.connected && !p.leaving)) return;
    this.later(1200, () => this.startGame());
  }

  startGame() {
    if (!this.seats.every(p => p && !p.leaving)) { this.phase = 'waiting'; this.update(); return; }
    this.handId++;
    this.reset();
    this.breaker = 1 - this.breaker;
    this.turn = this.breaker;
    this.phase = 'playing';
    this.push({ type: 'start', breaker: this.turn });
    this.log(`🎱 Começou a Sinuca! ${this.seats[this.turn].name} abre a mesa.`);
    this.setTurn(this.turn);
    this.update();
  }

  remaining(seat) {
    const g = this.groups[seat];
    if (!g) return 7;
    return (g === 'solid' ? SOLIDS : STRIPES).filter(n => !this.balls[n].in).length;
  }

  act(token, type, d = {}) {
    const i = this.seatOf(token);
    if (i === -1) return 'Você não está jogando.';
    if (this.phase !== 'playing') return 'A partida não está em andamento.';
    if (this.paused) return 'O jogo está pausado.';
    if (i !== this.turn) return 'Não é a sua vez.';
    if (Date.now() < this.busyUntil - 400 * SCALE) return 'Espere as bolas pararem.';
    if (type === 'place') return this.place(i, Number(d.x), Number(d.y));
    if (type === 'shoot') return this.shoot(i, Number(d.dx), Number(d.dy), Number(d.p), Number(d.spin) || 0);
    return 'Ação inválida.';
  }

  place(i, x, y) {
    if (!this.hand) return 'A bola branca não está na sua mão.';
    if (!isFinite(x) || !isFinite(y)) return 'Posição inválida.';
    x = q(x, 1000); y = q(y, 1000);
    if (!PH.freeSpot(this.balls, x, y, this.kitchen)) return this.kitchen ? 'No break a branca fica atrás da linha.' : 'Não dá para colocar a branca aí.';
    this.balls[0] = { n: 0, x, y, in: false };
    this.update();
    return null;
  }

  shoot(i, dx, dy, p, spin) {
    if (!isFinite(dx) || !isFinite(dy) || !isFinite(p)) return 'Tacada inválida.';
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-6) return 'Tacada inválida.';
    dx = q(dx / len); dy = q(dy / len);
    const len2 = Math.sqrt(dx * dx + dy * dy);
    dx = dx / len2; dy = dy / len2;
    p = q(Math.max(0.03, Math.min(1, p)), 1000);
    spin = q(Math.max(-1, Math.min(1, spin)), 100);
    if (this.balls[0].in) return 'Coloque a branca primeiro.';
    const start = this.balls.map(b => ({ n: b.n, x: b.x, y: b.y, in: b.in }));
    const shot = { dx, dy, p, spin };
    const r = PH.simulate(start, shot);
    this.shots[i]++;
    this.clearTimer('turn');
    const res = this.judge(i, r);
    this.balls = r.balls;
    this.aim = null;
    this.push({ type: 'shot', seat: i, start, shot, res, dur: Math.round(r.t * 1000) });
    // espera a animação nas telas antes de liberar a próxima tacada
    this.busyUntil = Date.now() + Math.min(30000, r.t * 1000 + 900) * SCALE;
    if (res.cue) this.balls[0] = { n: 0, x: PH.HEAD_X * 0.62, y: PH.W / 2, in: false };
    if (res.respot8) this.respot8();
    if (res.end) { this.end(res.winner, res.reason); return null; }
    this.turn = res.next;
    this.hand = res.foul;
    this.kitchen = false;
    if (this.hand) this.findFreeForCue();
    this.setTurnAfter(r.t * 1000 + 700);
    this.update();
    return null;
  }

  // regras de uma tacada
  judge(i, r) {
    const me = this.seats[i] ? this.seats[i].name : 'Jogador';
    const opp = 1 - i;
    const pocketed = r.pocketed.map(x => x.n);
    const cue = pocketed.includes(0);
    const eight = pocketed.includes(8);
    const objs = pocketed.filter(n => n !== 0 && n !== 8);
    const brk = this.breakShot;
    this.breakShot = false;
    let foul = null;
    const g = this.groups[i];
    const ownLeftBefore = this.remaining(i);
    if (cue) foul = 'a branca caiu';
    else if (r.first < 0) foul = 'não acertou nenhuma bola';
    else if (!brk) {
      const fg = groupOf(r.first);
      if (g) {
        if (ownLeftBefore > 0 && fg !== g) foul = r.first === 8 ? 'bateu primeiro na 8' : 'bateu primeiro numa bola do adversário';
        if (ownLeftBefore === 0 && r.first !== 8) foul = 'tinha que bater na 8';
      } else if (r.first === 8) foul = 'bateu primeiro na 8';
      if (!foul && !pocketed.length && !r.railAfter) foul = 'nenhuma bola tocou a tabela';
    }
    const res = { foul: !!foul, why: foul, pocketed, first: r.first, next: i, end: false, groupSet: null };
    this.potted[i] += objs.filter(n => !g || groupOf(n) === g).length;
    // a 8 caiu
    if (eight) {
      if (brk) { res.respot8 = true; }
      else {
        const cleared = g && ownLeftBefore === 0;
        const win = cleared && !foul;
        res.end = true; res.winner = win ? i : opp;
        res.reason = win ? '8' : !g || !cleared ? '8cedo' : 'falta8';
        res.why = win ? null : (!g || !cleared ? 'encaçapou a 8 antes da hora' : `encaçapou a 8 com falta (${foul})`);
        this.log(win ? `🎱 ${me} encaçapou a 8 e venceu!` : `💥 ${me} ${res.why}. Vitória de ${this.seats[opp] ? this.seats[opp].name : 'adversário'}!`);
        return res;
      }
    }
    // define os grupos na primeira bola legal depois do break
    if (!foul && !g && !brk && objs.length) {
      const firstIn = r.pocketed.find(x => x.n !== 0 && x.n !== 8).n;
      const mine = groupOf(firstIn);
      this.groups[i] = mine;
      this.groups[opp] = mine === 'solid' ? 'stripe' : 'solid';
      res.groupSet = mine;
      this.log(`🎱 ${me} fica com as ${GROUP_NAME[mine]}.`);
    }
    const g2 = this.groups[i];
    const ownIn = objs.filter(n => !g2 || groupOf(n) === g2).length;
    if (foul) {
      res.next = opp;
      this.log(`⚠️ Falta de ${me}: ${foul}. Bola na mão para ${this.seats[opp] ? this.seats[opp].name : 'o adversário'}.`);
    } else if (brk ? objs.length > 0 : ownIn > 0) res.next = i;
    else res.next = opp;
    res.cue = cue;
    return res;
  }

  respot8() {
    const b = this.balls;
    let x = PH.FOOT.x;
    while (!PH.freeSpot(b.map(o => (o.n === 8 ? { ...o, in: true } : o)), x, PH.FOOT.y, false) && x < PH.L - PH.R) x += 0.5;
    b[8] = { n: 8, x, y: PH.FOOT.y, in: false };
  }

  findFreeForCue() {
    const c = this.balls[0];
    if (!c.in && PH.freeSpot(this.balls, c.x, c.y, false)) return;
    for (let k = 0; k < 400; k++) {
      const x = PH.HEAD_X * 0.62 + (k % 20) * 3, y = PH.W / 2 + (Math.floor(k / 20) - 10) * 3;
      if (PH.freeSpot(this.balls, x, y, false)) { this.balls[0] = { n: 0, x, y, in: false }; return; }
    }
  }

  setTurnAfter(ms) {
    this.toAct = this.turn;
    this.deadline = Date.now() + ms + this.turnTime * 1000;
    this.clearTimer('turn');
    if (this.paused) { this.paused.left = this.turnTime * 1000; return; }
    this.timers.turn = setTimeout(() => { this.timers.turn = null; this.onTimeout(); }, (ms + this.turnTime * 1000 + 300) * SCALE);
  }

  onTimeout() {
    if (this.phase !== 'playing') return;
    const i = this.turn;
    const nm = this.seats[i] ? this.seats[i].name : 'Jogador';
    this.log(`⏰ ${nm} demorou demais: bola na mão para o adversário.`);
    this.push({ type: 'timeout', seat: i });
    this.turn = 1 - i;
    this.hand = true;
    this.kitchen = this.breakShot;
    this.findFreeForCue();
    this.setTurn(this.turn);
    this.update();
  }

  setAim(token, a) {
    const i = this.seatOf(token);
    if (i === -1 || i !== this.turn || this.phase !== 'playing') return false;
    this.aim = a;
    return i;
  }

  end(winner, reason) {
    this.clearTimer('turn');
    this.phase = 'ended';
    this.toAct = -1;
    this.result = { winner, reason };
    this.push({ type: 'end', winner, reason });
    if (reason === 'abandono' && this.seats[winner]) this.log(`🏳️ Vitória de ${this.seats[winner].name} por abandono.`);
    this.seats.forEach((p, s) => {
      if (!p) return;
      this.hooks.stat(p.pid, p.name, 'sinuca', st => {
        st.games++;
        if (s === winner) st.wins++;
        st.balls = (st.balls || 0) + this.potted[s];
        if (s === winner && reason === '8') st.eights = (st.eights || 0) + 1;
      });
    });
    this.update();
    this.later(9000, () => {
      this.phase = 'waiting';
      this.seats.forEach((p, k) => { if (p && p.leaving) this.seats[k] = null; });
      this.reset();
      this.update();
      this.maybeStart();
    });
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (this.phase === 'playing') this.end(1 - i, 'abandono');
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa.`);
    this.update();
  }

  snapshot(token) {
    const you = this.seatOf(token);
    const playing = this.phase === 'playing';
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: 2, you, phase: this.phase, handId: this.handId,
      seats: this.seats.map((p, i) => (p ? { ...this.seatInfo(p), group: this.groups[i], left: this.remaining(i), potted: this.potted[i] } : null)),
      balls: this.balls, turn: playing ? this.turn : -1, myTurn: playing && you === this.turn,
      hand: playing && this.hand, kitchen: this.kitchen, breakShot: this.breakShot, groups: this.groups,
      result: this.result, ev: this.ev, hostPid: this.hostPid,
      toAct: playing ? this.turn : -1, turnLeft: playing && !this.paused ? Math.max(0, this.deadline - Date.now()) : 0,
      busyLeft: Math.max(0, this.busyUntil - Date.now()), turnTime: this.turnTime,
      ...this.common()
    };
  }

  summary() { return { ...super.summary() }; }
}

module.exports = { SinucaTable, groupOf };
