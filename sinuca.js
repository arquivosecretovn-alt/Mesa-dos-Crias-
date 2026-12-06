// Sinuca no estilo dos jogos de celular. Modos: bola 8 (lisas × listradas), bola 9, sinuca brasileira (bola da vez e
// bola livre, por pontos) e bola 8 em duplas (4 jogadores, cada dupla mata 6 bolas e depois a 8).
// O servidor recebe a tacada (direção, força, efeito), roda a física e aplica as regras.
// Cada tela reproduz a mesma tacada com a mesma física (sinuca-phys.js).
const { BaseTable, SCALE } = require('./base');
const PH = require('./sinuca-phys');

const SOLIDS = [1, 2, 3, 4, 5, 6, 7], STRIPES = [9, 10, 11, 12, 13, 14, 15];
const GROUP_NAME = { solid: 'lisas', stripe: 'listradas' };
const groupOf = n => (n >= 1 && n <= 7 ? 'solid' : n >= 9 ? 'stripe' : null);
const q = (v, k = 1e6) => Math.round(v * k) / k;
const MODES = { bola8: 'Bola 8', bola9: 'Bola 9', brasileira: 'Sinuca brasileira', dupla: 'Bola 8 em duplas', mexicana: 'Sinuca Mexicana', mexicana2: 'Sinuca Mexicana em duplas' };
// Sinuca Mexicana (Bolinha de 6 / mata-mata com bolas na tabela): 4 bolas de cada lado, encostadas no meio das
// tabelas menores (2 de cada cor em cada ponta, espelhado). Mata as suas 4 primeiro e vence; matou a branca, perde.
const MEX = { solid: [1, 2, 3, 4], stripe: [9, 10, 11, 12] };
const isMex = m => m === 'mexicana' || m === 'mexicana2';
const isTeamMode = m => m === 'dupla' || m === 'mexicana2';
// duplas: 6 lisas (1–6) e 6 listradas (9–14) + a 8
const DUO = { solid: [1, 2, 3, 4, 5, 6], stripe: [9, 10, 11, 12, 13, 14] };
// sinuca brasileira: 1 vermelha + 6 cores, cada uma vale o seu número
const BR_NAME = { 1: 'vermelha', 2: 'amarela', 3: 'verde', 4: 'marrom', 5: 'azul', 6: 'rosa', 7: 'preta' };
const BR_SPOT = {
  1: { x: PH.L * 0.75 + 2 * PH.R + 0.6, y: PH.W / 2 }, 2: { x: PH.HEAD_X, y: PH.W / 2 + PH.W * 0.17 }, 3: { x: PH.HEAD_X, y: PH.W / 2 - PH.W * 0.17 },
  4: { x: PH.HEAD_X, y: PH.W / 2 }, 5: { x: PH.L / 2, y: PH.W / 2 }, 6: { x: PH.L * 0.75, y: PH.W / 2 }, 7: { x: PH.L - PH.L * 0.09, y: PH.W / 2 }
};
const OFF = n => ({ n, x: -1000, y: -1000, in: true, off: true });   // bola que não entra neste modo
function spotFree(balls, x, y, except) {
  if (!(x >= PH.R && x <= PH.L - PH.R && y >= PH.R && y <= PH.W - PH.R)) return false;
  for (const o of balls) { if (!o || o.in || o.n === except) continue; const dx = o.x - x, dy = o.y - y; if (dx * dx + dy * dy < 4 * PH.R * PH.R * 1.03) return false; }
  return true;
}
// recoloca uma bola na marca dela (ou o mais perto possível, andando para o fundo e depois para a frente)
function respot(balls, n, spot) {
  for (let k = 0; k < 200; k++) {
    const dir = k % 2 ? -1 : 1, x = spot.x + dir * Math.ceil(k / 2) * 1.2;
    if (spotFree(balls, x, spot.y, n)) { balls[n] = { n, x: q(x, 1000), y: spot.y, in: false }; return; }
  }
  balls[n] = { n, x: spot.x, y: spot.y, in: false };
}
function rackFor(mode, rnd = Math.random) {
  if (mode === 'bola8') return PH.rack(rnd);
  const balls = Array.from({ length: 16 }, (_, n) => OFF(n));
  balls[0] = { n: 0, x: PH.HEAD_X * 0.62, y: PH.W / 2, in: false };
  const dxr = 2 * PH.R * 0.8661 + 0.03, dyr = 2 * PH.R + 0.03;
  const put = (n, r, k, rows) => { balls[n] = { n, x: q(PH.FOOT.x + r * dxr + (rnd() - 0.5) * 0.04, 1000), y: q(PH.FOOT.y + (k - (rows - 1) / 2) * dyr + (rnd() - 0.5) * 0.04, 1000), in: false }; };
  const sh = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  if (mode === 'bola9') {
    // losango: 1 na frente, 9 no meio
    const rest = sh([2, 3, 4, 5, 6, 7, 8]);
    [1, 2, 3, 2, 1].forEach((rows, r) => { for (let k = 0; k < rows; k++) put(r === 0 ? 1 : r === 2 && k === 1 ? 9 : rest.pop(), r, k, rows); });
    return balls;
  }
  if (mode === 'dupla') {
    // triângulo de 5 fileiras sem as pontas de trás: 13 bolas, a 8 no meio
    const rest = sh([...DUO.solid, ...DUO.stripe]);
    for (let r = 0; r < 5; r++) for (let k = 0; k <= r; k++) {
      if (r === 4 && (k === 0 || k === 4)) continue;
      put(r === 2 && k === 1 ? 8 : rest.pop(), r, k, r + 1);
    }
    return balls;
  }
  if (isMex(mode)) {
    // em cada tabela menor, no centro: 2 vermelhas juntas em cima e 2 amarelas juntas embaixo (igual nas duas pontas)
    const e = PH.R + 0.05, cy = PH.W / 2, d = 2 * PH.R + 0.05;
    const ys = [cy - 1.5 * d, cy - 0.5 * d, cy + 0.5 * d, cy + 1.5 * d];
    [[1, 2, 9, 10], [3, 4, 11, 12]].forEach((ns, side) => ns.forEach((n, k) => { balls[n] = { n, x: q(side ? PH.L - e : e, 1000), y: q(ys[k], 1000), in: false }; }));
    balls[0] = { n: 0, x: PH.L / 2, y: PH.W / 2, in: false };
    return balls;
  }
  // brasileira: cada bola na sua marca
  for (let n = 1; n <= 7; n++) balls[n] = { n, x: q(BR_SPOT[n].x, 1000), y: BR_SPOT[n].y, in: false };
  return balls;
}

class SinucaTable extends BaseTable {
  constructor(opts, hooks) {
    const mode = MODES[opts.smode] ? opts.smode : 'bola8';
    super({ ...opts, maxSeats: isTeamMode(mode) ? 4 : 2, turnTime: Math.max(20, Math.min(90, opts.turnTime || 40)) }, hooks);
    this.game = 'sinuca';
    this.mode = mode;
    this.reset();
    this.breaker = Math.random() < 0.5 ? 0 : 1;
  }

  reset() {
    this.balls = rackFor(this.mode);
    this.turn = 0;
    this.score = [0, 0];     // brasileira: pontos de cada jogador
    this.free = false;       // brasileira: bola livre (acabou de matar a bola da vez)
    this.lastPot = -1;
    this.groups = [null, null];
    this.hand = true;        // bola na mão
    this.kitchen = true;     // no break, só atrás da linha
    this.breakShot = true;
    this.result = null;
    this.lastShot = null;
    this.shots = Array(this.maxSeats).fill(0);
    this.potted = Array(this.maxSeats).fill(0);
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
    this.breaker = (this.breaker + 1) % this.maxSeats;
    this.turn = this.breaker;
    if (this.mode === 'brasileira') this.breakShot = false;
    if (isMex(this.mode)) { this.breakShot = false; this.kitchen = false; this.groups = ['solid', 'stripe']; }
    this.phase = 'playing';
    this.push({ type: 'start', breaker: this.turn });
    this.log(`🎱 Começou a Sinuca (${MODES[this.mode]})! ${this.seats[this.turn].name} abre a mesa.`);
    this.setTurn(this.turn);
    this.update();
  }

  // ---------------------------------------------------------------- quem é quem
  team(seat) { return isTeamMode(this.mode) ? seat % 2 : seat; }
  nextSeat(seat) { return (seat + 1) % this.maxSeats; }
  groupBalls(g) { return isMex(this.mode) ? MEX[g] : this.mode === 'dupla' ? DUO[g] : g === 'solid' ? SOLIDS : STRIPES; }
  remaining(seat) {
    const g = this.groups[this.team(seat)];
    if (!g) return isMex(this.mode) ? 4 : this.mode === 'dupla' ? 6 : 7;
    return this.groupBalls(g).filter(n => !this.balls[n].in).length;
  }
  onTable() { return this.balls.filter(b => b.n > 0 && !b.in).map(b => b.n); }
  lowest() { const t = this.onTable(); return t.length ? Math.min(...t) : -1; }
  // bolas em que dá para bater primeiro sem falta (a tela usa na mira; o bot também)
  targets(seat) {
    const on = this.onTable();
    if (this.mode === 'bola9') return on.length ? [Math.min(...on)] : [];
    if (this.mode === 'brasileira') return this.free ? on : on.length ? [Math.min(...on)] : [];
    if (isMex(this.mode)) return on;
    if (this.breakShot) return on;
    const g = this.groups[this.team(seat)];
    if (!g) return on.filter(n => n !== 8);
    return this.remaining(seat) > 0 ? on.filter(n => groupOf(n) === g) : [8];
  }
  // bolas que contam a favor se caírem
  goodPots(seat, pk) {
    if (this.mode === 'bola9') return pk.filter(n => n > 0).length;
    if (this.mode === 'brasileira') { const t = this.targets(seat); return pk.filter(n => t.includes(n)).length; }
    if (isMex(this.mode)) { const own = this.groupBalls(this.groups[this.team(seat)]); return pk.filter(n => own.includes(n)).length - pk.filter(n => n > 0 && !own.includes(n)).length * 0.5; }
    const g = this.groups[this.team(seat)];
    return pk.filter(n => n > 0 && (g ? (this.remaining(seat) > 0 ? groupOf(n) === g : n === 8) : n !== 8)).length;
  }
  // a tacada simulada daria falta? (sem mexer em nada; usado pelos bots)
  wouldFoul(seat, r) {
    const pk = r.pocketed.map(x => x.n);
    if (pk.includes(0) || r.first < 0) return true;
    if (isMex(this.mode)) return false;
    const t = this.targets(seat);
    if (!this.breakShot && !t.includes(r.first)) return true;
    if (this.mode === 'brasileira') return pk.some(n => !t.includes(n) && !(this.free && n > 0));
    if (this.mode === 'bola9') return !pk.length && !r.railAfter;
    if (pk.includes(8) && !(this.groups[this.team(seat)] && this.remaining(seat) === 0)) return true;
    if (!this.breakShot && !pk.length && !r.railAfter) return true;
    return false;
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
    const res = this.mode === 'bola9' ? this.judge9(i, r) : this.mode === 'brasileira' ? this.judgeBR(i, r) : isMex(this.mode) ? this.judgeMex(i, r) : this.judge(i, r);
    this.balls = r.balls;
    (res.respot || []).forEach(n => respot(this.balls, n, this.mode === 'brasileira' ? BR_SPOT[n] : PH.FOOT));
    this.aim = null;
    this.push({ type: 'shot', seat: i, start, shot, res, dur: Math.round(r.t * 1000) });
    // espera a animação nas telas antes de liberar a próxima tacada
    this.busyUntil = Date.now() + Math.min(30000, r.t * 1000 + 900) * SCALE;
    if (res.cue) this.balls[0] = { n: 0, x: PH.HEAD_X * 0.62, y: PH.W / 2, in: false };
    if (res.respot8) this.respot8();
    if (res.end) { this.end(res.winner, res.reason); return null; }
    this.turn = res.next;
    this.hand = res.foul;
    this.kitchen = !!(res.foul && res.kitchen);
    if (this.hand) this.findFreeForCue();
    this.setTurnAfter(r.t * 1000 + 700);
    this.update();
    return null;
  }

  // regras de uma tacada
  judge(i, r) {
    const me = this.seats[i] ? this.seats[i].name : 'Jogador';
    const opp = this.nextSeat(i);
    const ti = this.team(i), to = 1 - ti;
    const pocketed = r.pocketed.map(x => x.n);
    const cue = pocketed.includes(0);
    const eight = pocketed.includes(8);
    const objs = pocketed.filter(n => n !== 0 && n !== 8);
    const brk = this.breakShot;
    this.breakShot = false;
    let foul = null;
    const g = this.groups[ti];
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
        res.end = true; res.winner = win ? i : opp; res.team = win ? ti : to;
        res.reason = win ? '8' : !g || !cleared ? '8cedo' : 'falta8';
        res.why = win ? null : (!g || !cleared ? 'encaçapou a 8 antes da hora' : `encaçapou a 8 com falta (${foul})`);
        this.log(win ? `🎱 ${me} encaçapou a 8 e venceu${this.mode === 'dupla' ? ' com a dupla' : ''}!` : `💥 ${me} ${res.why}. Vitória ${this.mode === 'dupla' ? 'da outra dupla' : `de ${this.seats[opp] ? this.seats[opp].name : 'adversário'}`}!`);
        return res;
      }
    }
    // define os grupos na primeira bola legal depois do break
    if (!foul && !g && !brk && objs.length) {
      const firstIn = r.pocketed.find(x => x.n !== 0 && x.n !== 8).n;
      const mine = groupOf(firstIn);
      this.groups[ti] = mine;
      this.groups[to] = mine === 'solid' ? 'stripe' : 'solid';
      res.groupSet = mine;
      this.log(`🎱 ${me} fica com as ${GROUP_NAME[mine]}${this.mode === 'dupla' ? ' (pela dupla)' : ''}.`);
    }
    const g2 = this.groups[ti];
    const ownIn = objs.filter(n => !g2 || groupOf(n) === g2).length;
    if (foul) {
      res.next = opp;
      this.log(`⚠️ Falta de ${me}: ${foul}. Bola na mão para ${this.seats[opp] ? this.seats[opp].name : 'o adversário'}.`);
    } else if (brk ? objs.length > 0 : ownIn > 0) res.next = i;
    else res.next = opp;
    res.cue = cue;
    return res;
  }

  // ---------------------------------------------------------------- sinuca mexicana
  judgeMex(i, r) {
    const me = this.seats[i] ? this.seats[i].name : 'Jogador', opp = this.nextSeat(i);
    const ti = this.team(i), team2 = isTeamMode(this.mode);
    const pk = r.pocketed.map(x => x.n);
    const own = this.groupBalls(this.groups[ti]);
    const res = { foul: false, why: null, pocketed: pk, first: r.first, next: i, end: false, cue: false };
    const ownIn = pk.filter(n => own.includes(n));
    this.potted[i] += ownIn.length;
    // matou a branca: perde na hora
    if (pk.includes(0)) {
      res.end = true; res.winner = opp; res.team = 1 - ti; res.reason = 'branca'; res.why = 'matou a branca';
      this.log(`💥 ${me} matou a branca e perdeu! Vitória ${team2 ? 'da outra dupla' : `de ${this.seats[opp] ? this.seats[opp].name : 'adversário'}`}.`);
      return res;
    }
    const left = t => this.groupBalls(this.groups[t]).filter(n => !this.balls[n].in && !pk.includes(n)).length;
    // quem acabou as 4 primeiro (se as duas acabarem na mesma tacada, vale quem tacou)
    if (left(ti) === 0 || left(1 - ti) === 0) {
      const wt = left(ti) === 0 ? ti : 1 - ti;
      res.end = true; res.team = wt; res.winner = wt === ti ? i : opp; res.reason = 'mex';
      this.log(wt === ti ? `🎱 ${me} matou a última e venceu${team2 ? ' com a dupla' : ''}!` : `😅 ${me} matou a última bola do adversário. Vitória ${team2 ? 'da outra dupla' : `de ${this.seats[opp] ? this.seats[opp].name : 'adversário'}`}!`);
      return res;
    }
    if (r.first < 0) {
      res.foul = true; res.why = 'não acertou nenhuma bola'; res.next = opp; res.kitchen = false;
      this.log(`⚠️ Falta de ${me}: não acertou nenhuma bola. Bola na mão para ${this.seats[opp] ? this.seats[opp].name : 'o adversário'}.`);
      return res;
    }
    res.next = ownIn.length ? i : opp;
    return res;
  }

  // ---------------------------------------------------------------- bola 9
  judge9(i, r) {
    const me = this.seats[i] ? this.seats[i].name : 'Jogador', opp = this.nextSeat(i);
    const low = this.lowest();
    const pk = r.pocketed.map(x => x.n);
    const objs = pk.filter(n => n !== 0);
    this.breakShot = false;
    let foul = null;
    if (pk.includes(0)) foul = 'a branca caiu';
    else if (r.first < 0) foul = 'não acertou nenhuma bola';
    else if (r.first !== low) foul = `tinha que bater primeiro na ${low}`;
    else if (!objs.length && !r.railAfter) foul = 'nenhuma bola tocou a tabela';
    const res = { foul: !!foul, why: foul, pocketed: pk, first: r.first, next: i, end: false, cue: pk.includes(0), low };
    if (!foul) this.potted[i] += objs.length;
    if (pk.includes(9)) {
      if (!foul) { res.end = true; res.winner = i; res.reason = '9'; this.log(`🎱 ${me} encaçapou a 9 e venceu!`); return res; }
      res.respot = [9];
    }
    if (foul) { res.next = opp; res.kitchen = false; this.log(`⚠️ Falta de ${me}: ${foul}. Bola na mão (em qualquer lugar) para ${this.seats[opp] ? this.seats[opp].name : 'o adversário'}.`); }
    else res.next = objs.length ? i : opp;
    return res;
  }

  // ---------------------------------------------------------------- sinuca brasileira
  // bola da vez = a de menor valor na mesa. Matou a da vez: ganha os pontos e a próxima é "livre" (qualquer bola;
  // se matar outra cor, ganha o valor dela e ela volta para a marca). Falta: o adversário ganha max(4, valor) e bola na mão.
  judgeBR(i, r) {
    const me = this.seats[i] ? this.seats[i].name : 'Jogador', opp = this.nextSeat(i);
    const low = this.lowest(), free = this.free;
    const pk = r.pocketed.map(x => x.n);
    const objs = pk.filter(n => n !== 0);
    const allowed = free ? this.onTable() : [low];
    let foul = null;
    if (pk.includes(0)) foul = 'a branca caiu';
    else if (r.first < 0) foul = 'não acertou nenhuma bola';
    else if (!allowed.includes(r.first)) foul = `tinha que bater primeiro na ${BR_NAME[low]} (${low})`;
    else {
      // na bola livre só pode cair a bola em que bateu (ou a da vez); fora disso só a da vez
      const ok = n => n === low || (free && n === r.first);
      const bad = objs.find(n => !ok(n));
      if (bad) foul = `encaçapou a ${BR_NAME[bad]} sem poder`;
    }
    const res = { foul: !!foul, why: foul, pocketed: pk, first: r.first, next: i, end: false, cue: pk.includes(0), points: 0, low, free };
    if (foul) {
      const pen = Math.max(4, low, r.first > 0 ? r.first : 0, ...objs);
      this.score[opp] += pen;
      res.penalty = pen; res.next = opp; res.kitchen = false; res.respot = objs.slice();
      this.free = false;
      this.log(`⚠️ Falta de ${me}: ${foul}. +${pen} para ${this.seats[opp] ? this.seats[opp].name : 'o adversário'}.`);
    } else if (objs.length) {
      let pts = 0;
      const back = [];
      objs.forEach(n => { pts += n; if (n !== low) back.push(n); });
      this.score[i] += pts; this.potted[i] += objs.length; this.lastPot = i;
      res.points = pts; res.respot = back;
      // matou a da vez → próxima é livre; matou na livre (outra cor) → volta a ser a da vez
      this.free = objs.includes(low) && !back.length;
      res.next = i;
      this.log(`🎯 ${me} matou ${objs.map(n => `a ${BR_NAME[n]}`).join(' e ')} (+${pts}).${this.free ? ' Bola livre!' : ''}`);
    } else { res.next = opp; this.free = false; }
    // acabou? mesa limpa ou não dá mais para virar
    const left = this.onTable().filter(n => !pk.includes(n)).reduce((a, n) => a + n, 0) + (res.respot || []).reduce((a, n) => a + n, 0);
    const lead = this.score[0] - this.score[1];
    const tableLeft = this.onTable().filter(n => !pk.includes(n)).length + (res.respot || []).length;
    if (!tableLeft || Math.abs(lead) > left) {
      res.end = true;
      res.winner = lead > 0 ? 0 : lead < 0 ? 1 : (this.lastPot >= 0 ? this.lastPot : i);
      res.reason = !tableLeft ? 'mesa' : 'virada';
      this.log(`🏁 ${this.seats[res.winner] ? this.seats[res.winner].name : 'Alguém'} venceu por ${Math.max(...this.score)} a ${Math.min(...this.score)}!`);
    }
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
    this.turn = this.nextSeat(i);
    this.hand = true;
    this.kitchen = this.breakShot;
    this.free = false;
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
    const wt = winner >= 0 ? this.team(winner) : -1;
    const winners = this.seats.map((p, s) => (p && this.team(s) === wt ? s : -1)).filter(s => s >= 0);
    this.result = { winner, reason, team: isTeamMode(this.mode) ? wt : undefined, winners, score: this.mode === 'brasileira' ? this.score.slice() : undefined, mode: this.mode };
    this.push({ type: 'end', winner, reason });
    if (reason === 'abandono' && this.seats[winner]) this.log(`🏳️ Vitória de ${this.seats[winner].name} por abandono.`);
    this.seats.forEach((p, s) => {
      if (!p) return;
      this.hooks.stat(p.pid, p.name, 'sinuca', st => {
        st.games++;
        if (winners.includes(s)) st.wins++;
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
    if (this.phase === 'playing') this.end(this.nextSeat(i), 'abandono');
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa.`);
    this.update();
  }

  snapshot(token) {
    const you = this.seatOf(token);
    const playing = this.phase === 'playing';
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: 2, you, phase: this.phase, handId: this.handId,
      smode: this.mode, score: this.score, free: this.free, targets: playing ? this.targets(this.turn) : [], goal: playing && you >= 0 ? this.goal(you) : '',
      seats: this.seats.map((p, i) => (p ? { ...this.seatInfo(p), group: this.mode === 'bola8' || this.mode === 'dupla' || isMex(this.mode) ? this.groups[this.team(i)] : null, left: this.remaining(i), potted: this.potted[i], team: this.team(i), tray: this.tray(i) } : null)),
      balls: this.balls, turn: playing ? this.turn : -1, myTurn: playing && you === this.turn,
      hand: playing && this.hand, kitchen: this.kitchen, breakShot: this.breakShot, groups: this.groups,
      result: this.result, ev: this.ev, hostPid: this.hostPid,
      toAct: playing ? this.turn : -1, turnLeft: playing && !this.paused ? Math.max(0, this.deadline - Date.now()) : 0,
      busyLeft: Math.max(0, this.busyUntil - Date.now()), turnTime: this.turnTime,
      ...this.common()
    };
  }

  // bolinhas que aparecem embaixo do nome
  tray(i) {
    const st = n => ({ n, gone: !!this.balls[n].in });
    if (this.mode === 'bola9') return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(st);
    if (this.mode === 'brasileira') return [1, 2, 3, 4, 5, 6, 7].map(st);
    if (isMex(this.mode)) return this.groupBalls(this.groups[this.team(i)]).map(st);
    const g = this.groups[this.team(i)];
    return g ? [...this.groupBalls(g), 8].map(st) : [];
  }

  // o que fazer agora (texto para quem está na vez)
  goal(you) {
    if (you !== this.turn) return '';
    const t = this.targets(you);
    if (this.mode === 'bola9') return this.breakShot ? 'Abra a mesa: bata na <b>1</b> com força' : `Bata primeiro na <b>${t[0]}</b> · quem mata a 9 vence`;
    if (this.mode === 'brasileira') return this.free ? 'Bola livre: mire em qualquer bola' : `Bola da vez: <b>${BR_NAME[t[0]] || ''} (${t[0]})</b>`;
    if (isMex(this.mode)) { const l = this.remaining(you); return `Mate as suas <b>${this.team(you) ? 'amarelas' : 'vermelhas'}</b> (${l} ${l === 1 ? 'falta' : 'faltam'}) · não mate a branca!${isTeamMode(this.mode) ? ' · da dupla' : ''}`; }
    if (this.breakShot) return 'Abra a mesa com força!';
    const g = this.groups[this.team(you)];
    if (!g) return 'Mesa aberta: qualquer bola menos a 8';
    const left = this.remaining(you);
    return left === 0 ? 'Agora é a <b>8</b>!' : `Suas: <b>${GROUP_NAME[g]}</b> (${left})${this.mode === 'dupla' ? ' · da dupla' : ''}`;
  }

  summary() { return { ...super.summary(), smode: this.mode }; }
}

module.exports = { SinucaTable, groupOf, MODES, rackFor };
