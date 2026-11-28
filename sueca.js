// Sueca (regras portuguesas): 4 jogadores em duas equipas (lugares 0+2 contra 1+3),
// baralho de 40 cartas, trunfo = última carta do baralhador, joga-se no sentido
// contrário aos ponteiros do relógio. 61+ pontos = 1 jogo, 91+ = 2, 120 = 4. Partida a 4 jogos.
const crypto = require('crypto');
const { BaseTable } = require('./base');

const SUITS = 'shdc';
const ORDER = '23456QJK7A'; // força dentro do naipe (do mais fraco ao mais forte)
const VALUE = { A: 11, 7: 10, K: 4, J: 3, Q: 2 };
const strength = c => ORDER.indexOf(c[0]);
const points = c => VALUE[c[0]] || 0;

function deck40() {
  const d = [];
  for (const s of SUITS) for (const r of ORDER) d.push(r + s);
  for (let i = d.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

function sortHand(h, trump) {
  const suitOrder = ['s', 'h', 'c', 'd'];
  return [...h].sort((a, b) => {
    const sa = suitOrder.indexOf(a[1]) + (a[1] === trump ? -10 : 0);
    const sb = suitOrder.indexOf(b[1]) + (b[1] === trump ? -10 : 0);
    return sa - sb || strength(b) - strength(a);
  });
}

class SuecaTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: 4 }, hooks);
    this.game = 'sueca';
    this.dealer = 0;
    this.trump = null;      // carta de trunfo
    this.trumpOut = false;  // já foi jogada?
    this.trick = [];        // [{seat, card}]
    this.lastTrick = null;
    this.tricks = [0, 0];
    this.pts = [0, 0];
    this.match = [0, 0];
    this.result = null;
  }

  extraSeat() { return { hand: [] }; }
  next(i) { return (i + 3) % 4; } // sentido anti-horário: o próximo é quem está à direita
  team(i) { return i % 2; }
  ready() { return this.seats.every(p => p && !p.leaving); }
  minPlayers() { return 4; }

  maybeStart() {
    if (this.phase !== 'waiting' || this.timers.flow || !this.started) return;
    if (!this.ready()) return;
    this.later(1500, () => this.startHand());
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa.`);
    if (this.phase !== 'waiting') this.abort(`${p.name} saiu — a partida foi interrompida.`);
    else this.update();
  }

  abort(msg) {
    this.clearTimer('turn'); this.clearTimer('flow');
    this.phase = 'waiting'; this.toAct = -1; this.trick = []; this.trump = null;
    this.match = [0, 0]; this.tricks = [0, 0]; this.pts = [0, 0];
    this.seats.forEach(p => { if (p) p.hand = []; });
    this.result = { aborted: true, msg };
    this.log(msg);
    this.update();
  }

  startHand() {
    if (!this.ready()) { this.phase = 'waiting'; this.update(); return; }
    this.handId++;
    this.result = null;
    const d = deck40();
    this.dealer = this.handId === 1 ? crypto.randomInt(4) : this.next(this.dealer);
    // dá 10 cartas a cada um, começando à direita do baralhador; a última é do baralhador
    for (let k = 0; k < 4; k++) {
      const seat = (this.dealer + 3 - k + 4) % 4; // next(dealer), next(next(dealer))..., dealer por último
      this.seats[seat].hand = d.slice(k * 10, k * 10 + 10);
    }
    const dealerHand = this.seats[this.dealer].hand;
    this.trump = dealerHand[dealerHand.length - 1];
    this.trumpOut = false;
    this.seats.forEach(p => { p.hand = sortHand(p.hand, this.trump[1]); });
    this.trick = []; this.lastTrick = null;
    this.tricks = [0, 0]; this.pts = [0, 0];
    this.phase = 'dealing';
    this.toAct = -1;
    this.push({ type: 'deal', dealer: this.dealer, trump: this.trump });
    this.update();
    // tempo para todo mundo ver o trunfo
    this.later(4800, () => { this.phase = 'playing'; this.setTurn(this.next(this.dealer)); this.update(); });
  }

  legal(i) {
    const hand = this.seats[i].hand;
    if (!this.trick.length) return hand;
    const lead = this.trick[0].card[1];
    const follow = hand.filter(c => c[1] === lead);
    return follow.length ? follow : hand;
  }

  play(token, card) {
    if (this.phase !== 'playing') return 'Espere a sua vez.';
    if (this.paused) return 'O jogo está pausado.';
    const i = this.seatOf(token);
    if (i !== this.toAct) return 'Não é a sua vez.';
    const p = this.seats[i];
    if (!p.hand.includes(card)) return 'Carta inválida.';
    if (!this.legal(i).includes(card)) return 'Você tem que assistir ao naipe.';
    p.hand = p.hand.filter(c => c !== card);
    if (card === this.trump) this.trumpOut = true;
    this.trick.push({ seat: i, card });
    this.clearTimer('turn');
    this.push({ type: 'play', seat: i, card });
    if (this.trick.length < 4) { this.setTurn(this.next(i)); this.update(); return null; }

    // vaza completa
    const lead = this.trick[0].card[1];
    const trump = this.trump[1];
    let win = this.trick[0];
    // quem ganha: o trunfo mais alto; sem trunfo, a carta mais alta do naipe de saída
    for (const t of this.trick.slice(1)) {
      if (t.card[1] === trump && win.card[1] !== trump) win = t;
      else if (t.card[1] === win.card[1] && strength(t.card) > strength(win.card)) win = t;
    }
    void lead;
    const tp = this.trick.reduce((s, t) => s + points(t.card), 0);
    this.phase = 'trick';
    this.toAct = -1;
    this.update();
    this.later(1500, () => {
      const team = this.team(win.seat);
      this.tricks[team]++;
      this.pts[team] += tp;
      this.lastTrick = { cards: this.trick, winner: win.seat, points: tp };
      this.push({ type: 'collect', winner: win.seat, points: tp });
      this.trick = [];
      if (this.seats.every(q => q && q.hand.length === 0)) { this.endHand(); return; }
      this.phase = 'playing';
      this.setTurn(win.seat);
      this.update();
    });
    return null;
  }

  onTimeout() {
    if (this.phase !== 'playing' || this.toAct < 0) return;
    const p = this.seats[this.toAct];
    if (!p) return;
    // joga a carta legal de menor valor
    const opts = [...this.legal(this.toAct)].sort((a, b) => points(a) - points(b) || strength(a) - strength(b));
    this.play(p.token, opts[0]);
  }

  endHand() {
    const [a, b] = this.pts;
    const gain = [0, 0];
    const award = v => (v === 120 ? 4 : v >= 91 ? 2 : 1);
    if (a > 60) gain[0] = award(a);
    else if (b > 60) gain[1] = award(b);
    this.match[0] += gain[0];
    this.match[1] += gain[1];
    const names = t => [0, 1, 2, 3].filter(i => this.team(i) === t).map(i => this.seats[i].name).join(' e ');
    let matchWinner = -1;
    if (this.match[0] >= 4 || this.match[1] >= 4) matchWinner = this.match[0] >= 4 ? 0 : 1;
    this.result = { points: [a, b], gain, match: [...this.match], matchWinner, tie: a === 60 };
    this.phase = 'handEnd';
    this.toAct = -1;
    if (a === 60) this.log('Empate 60 a 60 — ninguém marca.');
    else {
      const w = gain[0] ? 0 : 1;
      this.log(`${names(w)} fizeram ${this.pts[w]} pontos (+${gain[w]} ${gain[w] > 1 ? 'jogos' : 'jogo'}).`);
    }
    this.seats.forEach((p, i) => {
      const t = this.team(i);
      this.hooks.stat(p.pid, p.name, 'sueca', s => {
        s.hands++; s.games += gain[t];
        if (this.pts[t] === 120) s.capotes = (s.capotes || 0) + 1;
        if (matchWinner === t) s.matches++;
        if (matchWinner !== -1) s.played++;
      });
    });
    if (matchWinner !== -1) {
      this.log(`🏆 ${names(matchWinner)} venceram a partida ${this.match[0]} a ${this.match[1]}!`);
      this.push({ type: 'match', winner: matchWinner });
    }
    this.update();
    this.later(matchWinner !== -1 ? 9000 : 6500, () => {
      if (matchWinner !== -1) this.match = [0, 0];
      this.phase = 'waiting';
      if (this.ready()) this.startHand(); else this.update();
    });
  }

  snapshot(token) {
    const you = this.seatOf(token);
    const me = you >= 0 ? this.seats[you] : null;
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: 4, turnTime: this.turnTime,
      handId: this.handId, phase: this.phase, dealer: this.dealer, you,
      seats: this.seats.map(p => p ? { ...this.seatInfo(p), cards: p.hand.length } : null),
      hand: me ? me.hand : [],
      legal: me && this.toAct === you && this.phase === 'playing' ? this.legal(you) : [],
      trump: this.trump, trumpOut: this.trumpOut, trick: this.trick, lastTrick: this.lastTrick,
      tricks: this.tricks, match: this.match, result: this.result,
      // os pontos da mão só aparecem no fim (como na mesa de verdade)
      pts: this.phase === 'handEnd' ? this.pts : null,
      toAct: this.toAct, turnLeft: this.toAct >= 0 ? (this.paused ? this.paused.left : Math.max(0, this.deadline - Date.now())) : 0,
      ev: this.ev, hostPid: this.hostPid, ...this.common()
    };
  }
}

module.exports = { SuecaTable, points, strength };
