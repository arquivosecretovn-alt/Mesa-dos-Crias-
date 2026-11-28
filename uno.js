// UNO com as regras da casa: +2 e +4 acumulam, e quem compra compra até poder jogar.
// Cartas: {id, c: 'r'|'y'|'g'|'b'|'w', v: '0'..'9' | 'S' (bloqueio) | 'R' (inverter) | 'D' (+2) | 'W' (curinga) | 'F' (+4)}
const crypto = require('crypto');
const { BaseTable } = require('./base');

const COLORS = ['r', 'y', 'g', 'b'];
const TARGET = 500;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function newDeck() {
  let id = 0;
  const d = [];
  for (const c of COLORS) {
    d.push({ id: id++, c, v: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'R', 'D']) {
      d.push({ id: id++, c, v }, { id: id++, c, v });
    }
  }
  for (let k = 0; k < 4; k++) d.push({ id: id++, c: 'w', v: 'W' }, { id: id++, c: 'w', v: 'F' });
  return shuffle(d);
}

const cardPoints = k => (/^[0-9]$/.test(k.v) ? Number(k.v) : 'SRD'.includes(k.v) ? 20 : 50);
const sortKey = k => (k.c === 'w' ? 40 : COLORS.indexOf(k.c) * 10) + ('0123456789SRDWF'.indexOf(k.v) / 2);

class UnoTable extends BaseTable {
  constructor(opts, hooks) {
    super(opts, hooks);
    this.game = 'uno';
    this.deck = [];
    this.discard = [];
    this.color = null;
    this.dir = 1;
    this.pending = 0;
    this.drawn = null;
    this.dealer = -1;
    this.result = null;
  }

  extraSeat() { return { hand: [], inRound: false, score: 0 }; }
  players() { return this.seats.filter(p => p && p.inRound); }
  top() { return this.discard[this.discard.length - 1]; }

  next(i, steps = 1) {
    let k = i;
    for (let s = 0; s < steps; s++) {
      for (let n = 1; n <= this.maxSeats; n++) {
        const j = ((k + this.dir * n) % this.maxSeats + this.maxSeats) % this.maxSeats;
        if (this.seats[j] && this.seats[j].inRound) { k = j; break; }
      }
    }
    return k;
  }

  maybeStart() {
    if (this.phase !== 'waiting' || this.timers.flow || !this.started) return;
    if (this.seats.filter(p => p && p.connected && !p.leaving).length < 2) return;
    this.later(1800, () => this.startRound());
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa.`);
    if (p.inRound && this.phase === 'playing') {
      this.deck.unshift(...p.hand);
      if (this.players().length < 2) { this.endRound(null, true); return; }
      if (this.toAct === i) { this.drawn = null; this.setTurn(this.nextFrom(i)); }
    }
    this.update();
  }

  // próximo jogador a partir de um lugar que pode ter ficado vazio
  nextFrom(i) {
    for (let n = 1; n <= this.maxSeats; n++) {
      const j = ((i + this.dir * n) % this.maxSeats + this.maxSeats) % this.maxSeats;
      if (this.seats[j] && this.seats[j].inRound) return j;
    }
    return -1;
  }

  draw1() {
    if (!this.deck.length) {
      if (this.discard.length <= 1) return null;
      const top = this.discard.pop();
      this.deck = shuffle(this.discard);
      this.discard = [top];
      this.push({ type: 'reshuffle' });
    }
    return this.deck.pop();
  }

  startRound() {
    const ready = this.seats.filter(p => p && p.connected && !p.leaving);
    if (ready.length < 2) { this.phase = 'waiting'; this.update(); return; }
    this.handId++;
    this.result = null;
    this.deck = newDeck();
    this.discard = [];
    this.dir = 1;
    this.pending = 0;
    this.drawn = null;
    this.seats.forEach(p => { if (p) { p.inRound = p.connected && !p.leaving; p.hand = []; p.uno = false; } });
    for (let k = 0; k < 7; k++) this.seats.forEach(p => { if (p && p.inRound) p.hand.push(this.deck.pop()); });
    // a primeira carta da mesa é sempre um número
    let first = this.deck.pop();
    while (!/^[0-9]$/.test(first.v)) { this.deck.unshift(first); first = this.deck.pop(); }
    this.discard.push(first);
    this.color = first.c;
    this.dealer = this.nextFrom(this.dealer < 0 ? 0 : this.dealer);
    this.phase = 'dealing';
    this.toAct = -1;
    this.push({ type: 'deal' });
    this.update();
    this.later(2200, () => {
      this.phase = 'playing';
      this.setTurn(this.next(this.dealer));
      this.update();
    });
  }

  canPlay(card) {
    const top = this.top();
    if (this.pending > 0) return card.v === 'F' || (card.v === 'D' && top.v === 'D');
    return card.c === 'w' || card.c === this.color || card.v === top.v;
  }

  legal(i) {
    const p = this.seats[i];
    if (this.drawn != null) return p.hand.filter(k => k.id === this.drawn && this.canPlay(k)).map(k => k.id);
    return p.hand.filter(k => this.canPlay(k)).map(k => k.id);
  }

  // joga uma carta, ou várias com o mesmo número de uma vez (a primeira tem que servir)
  play(token, cardIds, color) {
    if (this.phase !== 'playing') return 'Espere a rodada começar.';
    const i = this.seatOf(token);
    if (i !== this.toAct) return 'Não é a sua vez.';
    const p = this.seats[i];
    const ids = (Array.isArray(cardIds) ? cardIds : [cardIds]).map(Number);
    if (!ids.length || new Set(ids).size !== ids.length) return 'Carta inválida.';
    const cards = ids.map(id => p.hand.find(k => k.id === id));
    if (cards.some(k => !k)) return 'Carta inválida.';
    const card = cards[0];
    if (this.drawn != null && (cards.length > 1 || card.id !== this.drawn)) return 'Você só pode jogar a carta que comprou.';
    if (!this.canPlay(card)) return this.pending ? `Jogue um +2/+4 ou compre ${this.pending}.` : 'Essa carta não combina.';
    if (cards.length > 1) {
      if (!/^[0-9]$/.test(card.v)) return 'Só dá para descartar juntas cartas de número.';
      if (cards.some(k => k.v !== card.v)) return 'As cartas precisam ter o mesmo número.';
    }
    if (card.c === 'w' && !COLORS.includes(color)) return 'Escolha uma cor.';
    p.hand = p.hand.filter(k => !cards.includes(k));
    this.discard.push(...cards);
    const last = cards[cards.length - 1];
    this.color = card.c === 'w' ? color : last.c;
    this.drawn = null;
    this.clearTimer('turn');
    const ev = { type: 'play', seat: i, card: last, cards, color: this.color };
    if (card.v === 'R') { this.dir *= -1; ev.dir = this.dir; }
    if (card.v === 'D') this.pending += 2;
    if (card.v === 'F') this.pending += 4;
    if (this.pending) ev.pending = this.pending;
    this.push(ev);
    if (cards.length >= 3) this.hooks.stat(p.pid, p.name, 'uno', s => { s.multi = (s.multi || 0) + 1; });
    if (this.pending >= 8 && 'DF'.includes(card.v)) this.hooks.stat(p.pid, p.name, 'uno', s => { s.stack8 = (s.stack8 || 0) + 1; });
    if (p.hand.length === 1) { this.push({ type: 'uno', seat: i }); }
    if (p.hand.length === 0) { this.endRound(i); return null; }

    let nxt;
    const twoPlayers = this.players().length === 2;
    if (card.v === 'S' || (card.v === 'R' && twoPlayers)) {
      const skipped = this.next(i);
      this.push({ type: 'skip', seat: skipped });
      nxt = this.next(i, 2);
    } else nxt = this.next(i);
    this.setTurn(nxt);
    this.update();
    return null;
  }

  draw(token) {
    if (this.phase !== 'playing') return 'Espere a rodada começar.';
    const i = this.seatOf(token);
    if (i !== this.toAct) return 'Não é a sua vez.';
    if (this.drawn != null) return 'Jogue a carta comprada ou passe a vez.';
    const p = this.seats[i];
    this.clearTimer('turn');
    if (this.pending > 0) {
      let n = 0;
      for (let k = 0; k < this.pending; k++) { const c = this.draw1(); if (!c) break; p.hand.push(c); n++; }
      this.push({ type: 'draw', seat: i, n, forced: true });
      this.pending = 0;
      this.setTurn(this.next(i));
      this.update();
      return null;
    }
    // compra até aparecer uma carta que dá para jogar
    let n = 0, got = null;
    while (true) {
      const c = this.draw1();
      if (!c) break;
      p.hand.push(c); n++;
      if (this.canPlay(c)) { got = c; break; }
    }
    this.push({ type: 'draw', seat: i, n });
    if (got) { this.drawn = got.id; this.setTurn(i); }
    else this.setTurn(this.next(i));
    this.update();
    return null;
  }

  pass(token) {
    const i = this.seatOf(token);
    if (i !== this.toAct || this.drawn == null) return 'Você não pode passar agora.';
    this.drawn = null;
    this.clearTimer('turn');
    this.push({ type: 'pass', seat: i });
    this.setTurn(this.next(i));
    this.update();
    return null;
  }

  act(token, type, data = {}) {
    if (type === 'play') return this.play(token, data.cards || data.card, data.color);
    if (type === 'draw') return this.draw(token);
    if (type === 'pass') return this.pass(token);
    return 'Jogada inválida.';
  }

  onTimeout() {
    if (this.phase !== 'playing' || this.toAct < 0) return;
    const p = this.seats[this.toAct];
    if (!p) return;
    if (this.drawn != null) { this.pass(p.token); return; }
    this.draw(p.token);
    if (this.drawn != null && this.seats[this.toAct] === p) this.pass(p.token);
  }

  endRound(winner, aborted = false) {
    this.clearTimer('turn');
    this.toAct = -1;
    this.drawn = null;
    if (aborted || winner == null) {
      this.phase = 'waiting';
      this.result = { aborted: true };
      this.log('Rodada interrompida: faltam jogadores.');
      this.update();
      this.maybeStart();
      return;
    }
    const w = this.seats[winner];
    let pts = 0;
    const hands = {};
    this.seats.forEach((p, i) => {
      if (p && p.inRound && i !== winner) { pts += p.hand.reduce((s, k) => s + cardPoints(k), 0); hands[i] = p.hand; }
    });
    w.score += pts;
    const champion = w.score >= TARGET;
    this.result = { winner, points: pts, hands, champion, scores: this.seats.map(p => p ? p.score : null) };
    this.phase = 'roundEnd';
    this.push({ type: 'win', seat: winner, points: pts });
    this.log(`${w.name} bateu e ganhou ${pts} pontos!`);
    this.seats.forEach((p, i) => {
      if (!p || !p.inRound) return;
      this.hooks.stat(p.pid, p.name, 'uno', s => {
        s.rounds++;
        if (i === winner) { s.wins++; s.points += pts; }
        if (champion && i === winner) s.titles++;
      });
    });
    if (champion) this.log(`🏆 ${w.name} chegou a ${w.score} pontos e é o campeão!`);
    this.update();
    this.later(champion ? 9000 : 6500, () => {
      if (champion) this.seats.forEach(p => { if (p) p.score = 0; });
      this.phase = 'waiting';
      this.seats.forEach((p, i) => { if (p && p.leaving) this.seats[i] = null; });
      this.maybeStart();
      this.update();
    });
  }

  snapshot(token) {
    const you = this.seatOf(token);
    const me = you >= 0 ? this.seats[you] : null;
    const showHands = this.phase === 'roundEnd' && this.result && this.result.hands;
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, turnTime: this.turnTime,
      handId: this.handId, phase: this.phase, you, dealer: this.dealer,
      seats: this.seats.map((p, i) => p ? {
        ...this.seatInfo(p), cards: p.inRound ? p.hand.length : 0, inRound: p.inRound, score: p.score,
        reveal: showHands && showHands[i] ? showHands[i] : null
      } : null),
      hand: me ? [...me.hand].sort((a, b) => sortKey(a) - sortKey(b)) : [],
      legal: me && this.toAct === you && this.phase === 'playing' ? this.legal(you) : [],
      drawn: me && this.toAct === you ? this.drawn : null,
      discard: this.discard.slice(-6), color: this.color, dir: this.dir, pending: this.pending,
      deckCount: this.deck.length, target: TARGET,
      toAct: this.toAct, turnLeft: this.toAct >= 0 ? Math.max(0, this.deadline - Date.now()) : 0,
      result: this.result, ev: this.ev, hostPid: this.hostPid, ...this.common()
    };
  }
}

module.exports = { UnoTable };
