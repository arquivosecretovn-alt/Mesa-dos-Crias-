// Poker na mesa 3D: distribuição, flop espalhando, fichas em arco, showdown e ações
import { createCard, setCard, resetCard } from './cards.js';
import { play, vibrate } from './sound.js';
import { fmt, esc, avatarHTML } from './stage.js';

const BETTING = ['preflop', 'flop', 'turn', 'river'];
const ACTION_TEXT = {
  fold: () => 'Desistiu', check: () => 'Passou', call: a => 'Pagou ' + fmt(a),
  bet: a => 'Apostou ' + fmt(a), raise: a => 'Aumentou ' + fmt(a), allin: () => 'ALL-IN',
  sb: a => 'SB ' + fmt(a), bb: a => 'BB ' + fmt(a)
};
const $ = s => document.querySelector(s);

export class PokerView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app; // { emit, toast, settings(), confetti(), me() }
    this.st = null;
    this.pre = { key: '', checkFold: false, callAny: false };
    this.raiseOpen = false;
    this.raiseValue = 0;
    this.lastTurnKey = '';
    this.bindDock();
  }

  // ---------- montagem ----------
  mount(st) {
    const layer = document.getElementById('game-layer');
    layer.innerHTML = `
      <div class="pot" id="pot"><span class="pot-chips"></span><span class="pot-label">Pote</span><b class="pot-amount">0</b></div>
      <div class="board" id="board"></div>
      <div class="hand-label" id="hand-label"></div>
      <div id="bets"></div>`;
    document.getElementById('hand').innerHTML = '';
    document.getElementById('hud').innerHTML = '';
    this.boardEl = $('#board');
    this.potEl = $('#pot');
    this.labelEl = $('#hand-label');
    this.boardCards = [];
    for (let k = 0; k < 5; k++) { const c = createCard('??'); this.boardEl.appendChild(c); this.boardCards.push(c); }
    this.betEls = [];
    for (let i = 0; i < st.maxSeats; i++) {
      const b = document.createElement('div');
      b.className = 'bet';
      b.innerHTML = '<span class="pot-chips"></span><span class="bet-amt"></span>';
      $('#bets').appendChild(b);
      this.betEls.push(b);
    }
    this.S.seatEls.forEach(el => {
      const box = el.querySelector('.seat-cards');
      box.innerHTML = '';
      box.append(createCard('??', { small: true }), createCard('??', { small: true }));
    });
    this.dealt = new Set();
    this.dealingHand = -1;
    this.heroShown = st.handId;
    this.boardShown = 0;
    this.boardHand = -1;
    this.lastResultKey = null;
    this.S.onLayout = () => { this.place(); if (this.st) this.render(this.st); };
  }

  place() {
    const S = this.S, g = S.g;
    if (!g) return;
    const portrait = g.portrait;
    const cw = Math.round(Math.max(32, Math.min(portrait ? 54 : 66, (portrait ? g.tw - 2 * 14 : g.th * 1.75) / 5.7)));
    const b = S.project(0, -g.th * 0.05);
    this.cw = cw * b.f;
    this.boardCards.forEach(c => c.style.setProperty('--cw', Math.round(this.cw) + 'px'));
    Object.assign(this.boardEl.style, { left: b.x + 'px', top: b.y + 'px' });
    const pot = { x: b.x, y: b.y - this.cw * 0.7 - 24 };
    Object.assign(this.potEl.style, { left: pot.x + 'px', top: pot.y + 'px' });
    const lab = { x: b.x, y: b.y + this.cw * 0.7 + 26 };
    Object.assign(this.labelEl.style, { left: lab.x + 'px', top: lab.y + 'px' });
    Object.assign(S.centerMsg.style, { left: b.x + 'px', top: b.y + 'px' });
    this.posBoard = b; this.posPot = pot;
    this.deck = S.project(0, -g.th * 0.24);
    const hcw = Math.round(portrait ? Math.min(68, g.W * 0.17) : Math.min(76, g.H * 0.13));
    S.stage.style.setProperty('--hcw', hcw + 'px');
    S.stage.style.setProperty('--ocw', Math.round(Math.max(26, cw * 0.74)) + 'px');
    this.bets = [];
    this.dealerPlane = [];
    for (let i = 0; i < this.st.maxSeats; i++) {
      const me = i === this.st.you;
      const D = me ? hcw * 1.4 + 26 : (portrait ? 64 : 84);
      const p = S.toward(i, D);
      this.bets.push(p);
      Object.assign(this.betEls[i].style, { left: p.x + 'px', top: p.y + 'px', '--depth': p.f.toFixed(3) });
      const ps = S.planeSeats[i];
      const len = Math.hypot(ps.x, ps.y) || 1;
      const ux = -ps.x / len, uy = -ps.y / len;
      const dd = me ? hcw * 1.1 : 46, side = me ? hcw * 1.7 : 30;
      this.dealerPlane.push({ x: ps.x + ux * dd - uy * side, y: ps.y + uy * dd + ux * side });
    }
  }

  // ---------- estado ----------
  update(st) {
    const prev = this.st;
    const S = this.S;
    this.st = st;
    const rebuilt = S.configure({ key: 'poker:' + st.id, n: st.maxSeats, you: st.you, handSpace: 0, kind: 'poker' });
    if (rebuilt || !prev || prev.id !== st.id) {
      this.mount(st);
      this.place();
      this.syncBoard(st, true);
      this.render(st);
      this.lastResultKey = st.result ? st.handId + JSON.stringify(st.result) : null;
      if (st.result) this.showResult(st, true);
      this.turnCheck(null, st);
      this.updateDock();
      return;
    }
    if (prev.you !== st.you) this.place();

    const sameHand = prev.handId === st.handId;
    const newHand = !sameHand && st.phase !== 'waiting';
    if (newHand) this.startDeal(st);
    if (newHand && st.blindUp) S.later(S.ms(300), () => { S.pop({ x: this.posBoard.x, y: this.posBoard.y - 40 }, `⏫ Blinds ${fmt(st.sb)}/${fmt(st.bb)}`, 'gold big-ish'); play('allin'); });
    if (!sameHand && st.phase === 'waiting') this.resetVisuals();

    // fichas indo para a frente do jogador
    st.seats.forEach((p, i) => {
      if (!p) return;
      const before = sameHand && prev.seats[i] ? prev.seats[i].bet : 0;
      if (p.bet > before) {
        const be = this.betEls[i];
        be.classList.remove('show');
        be.dataset.pending = '1';
        const d = newHand ? S.ms(900) : 0;
        S.flyChips(S.seatPos[i], this.bets[i], Math.min(5, 2 + Math.floor((p.bet - before) / Math.max(1, st.bb * 4))), {
          delay: d, done: () => { delete be.dataset.pending; if (this.st && this.st.seats[i] && this.st.seats[i].bet > 0) { be.classList.add('show', 'land'); setTimeout(() => be.classList.remove('land'), 400); } }
        });
      }
    });

    // recolhe as apostas para o pote
    const prevBets = prev.seats.reduce((s, p) => s + (p ? p.bet : 0), 0);
    const nowBets = st.seats.reduce((s, p) => s + (p ? p.bet : 0), 0);
    let collected = false;
    if (sameHand && prevBets > 0 && nowBets === 0) {
      collected = true;
      prev.seats.forEach((p, i) => { if (p && p.bet > 0) S.flyChips(this.bets[i], this.posPot, 3, { delay: i * 45, dur: 520 }); });
      S.later(S.ms(560), () => { this.potEl.classList.remove('bump'); void this.potEl.offsetWidth; this.potEl.classList.add('bump'); });
    }

    // falas e desistências
    st.seats.forEach((p, i) => {
      if (!p) return;
      const q = sameHand ? prev.seats[i] : null;
      const lk = p.last ? p.last.type + ':' + (p.last.amount || 0) : '';
      const pk = q && q.last ? q.last.type + ':' + (q.last.amount || 0) : '';
      if (lk && lk !== pk) this.bubble(i, p.last);
      if (q && p.folded && !q.folded && i !== st.you) this.foldAnim(i);
    });

    this.syncBoard(st, false);
    this.turnCheck(prev, st);
    this.render(st);

    const rk = st.result ? st.handId + JSON.stringify(st.result) : null;
    if (rk && rk !== this.lastResultKey) S.later(collected ? S.ms(650) : S.ms(150), () => this.showResult(st, false));
    if (!rk && this.lastResultKey) this.clearResult();
    this.lastResultKey = rk;
    this.updateDock();
  }

  turnCheck(prev, st) {
    if (!prev || st.toAct !== prev.toAct || (st.toAct >= 0 && (prev.phase !== st.phase || prev.handId !== st.handId))) {
      this.S.setTurn(st.toAct, st.turnLeft, st.turnTime, st.toAct >= 0 && st.toAct === st.you);
      if (prev && st.toAct >= 0 && st.toAct === st.you) {
        play('turn');
        if (this.app.settings().vibrate) vibrate([20, 40, 20]);
      }
    }
  }

  resetVisuals() {
    this.clearResult();
    this.boardCards.forEach(c => c.classList.remove('show'));
    this.boardShown = 0;
  }

  startDeal(st) {
    const S = this.S;
    this.clearResult();
    S.fx.innerHTML = '';
    this.dealingHand = st.handId;
    this.dealt = new Set();
    this.heroShown = -1;
    this.boardCards.forEach(c => { c.classList.remove('show'); resetCard(c); });
    this.boardShown = 0;
    this.boardHand = st.handId;
    S.seatEls.forEach(el => {
      el.classList.remove('winner');
      el.querySelector('.seat-cards').classList.remove('revealed');
      el.querySelectorAll('.seat-cards .card').forEach(c => resetCard(c));
      el.querySelector('.hand-tag').classList.remove('show');
    });
    const n = st.maxSeats;
    const order = [];
    for (let k = 1; k <= n; k++) { const i = (st.dealer + k) % n; if (st.seats[i] && st.seats[i].inHand) order.push(i); }
    const wait = S.shuffle(this.deck, () => createCard('??'), Math.round(this.cw));
    const step = S.ms(120);
    let idx = 0;
    for (let r = 0; r < 2; r++) {
      order.forEach(i => {
        const delay = wait + idx * step;
        idx++;
        S.later(delay, () => {
          if (this.dealingHand !== st.handId) return;
          const target = S.seatEls[i].querySelectorAll('.seat-cards .card')[r];
          if (!target) return;
          const t = S.rel(target);
          const c = createCard('??');
          c.style.setProperty('--cw', target.offsetWidth + 'px');
          S.fly(c, this.deck, t, {
            arc: 50, r0: -180 + Math.random() * 40, r1: (r ? 9 : -9) * (i === st.you ? 0.6 : 1), s0: 0.5, o0: 0.9, dur: 430,
            done: () => { this.dealt.add(i + '-' + r); if (this.st) this.render(this.st); }
          });
          play('card');
        });
      });
    }
    S.later(wait + idx * step + S.ms(460), () => {
      if (this.dealingHand !== st.handId) return;
      this.heroShown = st.handId;
      if (this.st && this.st.you >= 0) play('flip');
      if (this.st) this.render(this.st);
    });
  }

  foldAnim(i) {
    const S = this.S;
    S.seatEls[i].querySelectorAll('.seat-cards .card').forEach((c, k) => {
      if (c.classList.contains('undealt')) return;
      const r = S.rel(c);
      const clone = createCard('??', { small: true });
      clone.style.setProperty('--cw', c.offsetWidth + 'px');
      S.fly(clone, r, this.deck, { arc: 20, r0: k ? 9 : -9, r1: k ? 200 : -200, s0: 1, s1: 0.4, o0: 1, o1: 0, dur: 480 });
    });
    play('fold');
  }

  syncBoard(st, instant) {
    const S = this.S;
    if (this.boardHand !== st.handId) {
      this.boardHand = st.handId;
      this.boardCards.forEach(c => { c.classList.remove('show'); resetCard(c); });
      this.boardShown = 0;
    }
    const target = st.board.length;
    if (target < this.boardShown) { this.boardCards.forEach(c => { c.classList.remove('show'); resetCard(c); }); this.boardShown = 0; }
    if (instant) {
      st.board.forEach((code, k) => { const c = this.boardCards[k]; c.classList.add('show'); setCard(c, code, { instant: true }); });
      this.boardShown = target;
      return;
    }
    const start = this.boardShown;
    if (target === start) return;
    if (start === 0 && target >= 3) {
      // flop: as três chegam empilhadas e se espalham
      const slot0 = this.boardCards[0];
      for (let k = 0; k < 3; k++) {
        const c = this.boardCards[k];
        resetCard(c);
        c.classList.add('show');
        const r = S.rel(c), r0 = S.rel(slot0);
        const dx = this.deck.x - r.x, dy = this.deck.y - r.y, sx = r0.x - r.x;
        c.animate([
          { transform: `translate(${dx}px, ${dy}px) scale(.55) rotate(-25deg)`, opacity: 0 },
          { transform: `translate(${sx}px, 0) scale(1.05) rotate(0deg)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${sx}px, 0)`, offset: 0.6 },
          { transform: 'none' }
        ], { duration: S.ms(760), delay: k * 60, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'backwards' });
        S.later(S.ms(820) + k * S.ms(130), () => { setCard(c, st.board[k]); play('flip'); });
      }
      play('whoosh');
      this.boardShown = 3;
      if (target > 3) this.dealOne(st, 3, S.ms(1300));
      if (target > 4) this.dealOne(st, 4, S.ms(1900));
      this.boardShown = target;
      return;
    }
    for (let k = start; k < target; k++) this.dealOne(st, k, (k - start) * S.ms(600));
    this.boardShown = target;
  }

  dealOne(st, k, delay) {
    const S = this.S;
    S.later(delay, () => {
      const c = this.boardCards[k];
      resetCard(c);
      c.classList.add('show');
      const r = S.rel(c);
      c.animate([
        { transform: `translate(${this.deck.x - r.x}px, ${this.deck.y - r.y}px) scale(.55) rotate(-25deg)`, opacity: 0 },
        { transform: 'translateY(-10px) scale(1.12)', opacity: 1, offset: 0.7 },
        { transform: 'none' }
      ], { duration: S.ms(480), easing: 'cubic-bezier(.3,.8,.3,1)' });
      S.later(S.ms(380), () => { setCard(c, st.board[k]); play('slam'); });
    });
  }

  bubble(i, last) {
    const fn = ACTION_TEXT[last.type];
    if (!fn) return;
    this.S.bubble(i, fn(last.amount || 0), 't-' + last.type);
    if (last.type === 'check') play('check');
    if (last.type === 'allin') {
      play('allin');
      if (this.app.settings().vibrate) vibrate(40);
      const el = this.S.seatEls[i];
      el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
    }
  }

  showResult(st, instant) {
    const S = this.S;
    const res = st.result;
    if (!res || !this.st || this.st.handId !== st.handId) return;
    const w0 = res.winners[0];
    const wp = st.seats[w0.seat];
    let text;
    if (res.winners.length > 1) text = `Pote dividido · ${w0.handName || ''}`;
    else if (res.showdown) text = `${wp ? wp.name : 'Alguém'} ganhou ${fmt(w0.amount)} com ${w0.handName}`;
    else text = `${wp ? wp.name : 'Alguém'} levou ${fmt(w0.amount)}`;
    this.labelEl.innerHTML = `<span class="hl-av">${avatarHTML(wp ? wp.name : '?', wp ? wp.photo : null)}</span><span>${esc(text)}</span>`;
    this.labelEl.classList.remove('show'); void this.labelEl.offsetWidth; this.labelEl.classList.add('show');
    this.potEl.classList.add('drain');
    res.winners.forEach((w, k) => {
      const el = S.seatEls[w.seat];
      if (el) el.classList.add('winner');
      if (!instant && S.seatPos[w.seat]) {
        S.rays(S.seatPos[w.seat]);
        S.flyChips(this.posPot, S.seatPos[w.seat], 8, { delay: k * 260, dur: 620 });
      }
    });
    if (res.showdown) {
      const best = new Set(res.winners.flatMap(w => w.best || []));
      S.later(instant ? 0 : S.ms(350), () => {
        this.boardCards.forEach((c, k) => {
          if (k >= st.board.length) return;
          c.classList.toggle('glow', best.has(st.board[k]));
          c.classList.toggle('dim', !best.has(st.board[k]));
        });
        res.winners.forEach(w => {
          const p = st.seats[w.seat];
          if (!p) return;
          S.seatEls[w.seat].querySelectorAll('.seat-cards .card').forEach((c, k) => c.classList.toggle('glow', best.has(p.cards[k])));
        });
      });
    }
    const iWon = res.winners.some(w => w.seat === st.you);
    if (!instant) {
      if (iWon) S.later(S.ms(400), () => { play('win'); this.app.confetti(); if (this.app.settings().vibrate) vibrate([30, 60, 30, 60, 60]); });
      else if (st.you >= 0 && st.seats[st.you] && st.seats[st.you].inHand && !st.seats[st.you].folded && res.showdown) S.later(S.ms(400), () => play('lose'));
    }
  }

  clearResult() {
    if (!this.labelEl) return;
    this.labelEl.classList.remove('show');
    this.potEl.classList.remove('drain');
    this.S.seatEls.forEach(el => { el.classList.remove('winner'); el.querySelectorAll('.card').forEach(c => c.classList.remove('glow', 'dim')); });
    this.boardCards.forEach(c => c.classList.remove('glow', 'dim'));
  }

  render(st) {
    const S = this.S;
    if (!this.bets) return;
    const dealing = this.dealingHand === st.handId;
    st.seats.forEach((p, i) => {
      const isMe = i === st.you;
      const el = S.seatEls[i];
      if (!p) {
        S.renderSeat(i, null, { canSit: st.you === -1 });
        el.querySelector('.seat-cards').style.display = 'none';
        this.betEls[i].classList.remove('show');
        return;
      }
      S.renderSeat(i, p, {
        me: isMe, turn: st.toAct === i, folded: p.folded && p.inHand, allin: p.allIn && p.inHand && !p.folded,
        away: p.sitOut || p.leaving, tag: (p.allIn && p.inHand && !p.folded) ? 'ALL-IN' : p.sitOut ? 'AUSENTE' : '',
        subNum: p.stack, subText: p.stack === 0 && !p.allIn ? 'Sem fichas' : null
      });
      const box = el.querySelector('.seat-cards');
      const cards = box.querySelectorAll('.card');
      const has = p.cards.length === 2;
      box.style.display = has ? '' : 'none';
      if (has) {
        box.classList.toggle('revealed', p.cards[0] !== '??' && !isMe);
        cards.forEach((c, k) => {
          const undealt = dealing && !this.dealt.has(i + '-' + k);
          c.classList.toggle('undealt', undealt);
          let code = p.cards[k];
          if ((isMe && this.heroShown !== st.handId) || undealt) code = '??';
          if (setCard(c, code) && code !== '??' && !isMe) play('flip');
        });
      }
      const ht = el.querySelector('.hand-tag');
      if (p.handName && !p.folded) { ht.textContent = p.handName; ht.classList.add('show'); } else ht.classList.remove('show');
      const bet = this.betEls[i];
      if (p.bet > 0) {
        bet.querySelector('.pot-chips').innerHTML = S.chipStack(p.bet, st.bb);
        bet.querySelector('.bet-amt').textContent = fmt(p.bet);
        if (!bet.dataset.pending) bet.classList.add('show');
      } else bet.classList.remove('show');
    });

    const showPot = st.totalPot > 0;
    this.potEl.classList.toggle('show', showPot);
    if (showPot) {
      S.animateNumber(this.potEl.querySelector('.pot-amount'), st.totalPot);
      this.potEl.querySelector('.pot-chips').innerHTML = st.pot > 0 ? S.chipStack(st.pot, st.bb, 5) : '';
    }

    const db = document.getElementById('dealer-btn');
    if (st.dealer >= 0 && st.seats[st.dealer] && (st.phase !== 'waiting' || st.result) && this.dealerPlane[st.dealer]) {
      Object.assign(db.style, S.planeCss(this.dealerPlane[st.dealer].x, this.dealerPlane[st.dealer].y));
      db.classList.add('show');
    } else db.classList.remove('show');

    let msg = '';
    if (st.phase === 'waiting' && !st.result) {
      const seated = st.seats.filter(Boolean).length;
      const ready = st.seats.filter(p => p && p.stack > 0 && !p.sitOut && p.connected).length;
      if (seated === 0) msg = 'Mesa vazia — toque em um lugar para sentar';
      else if (ready < 2) msg = '<span class="dots">Esperando mais jogadores</span>';
      else msg = '<span class="dots">Embaralhando</span>';
    }
    S.message(msg);
  }

  // ---------- barra de ações ----------
  bindDock() {
    $('#action-bar').addEventListener('pointerdown', e => {
      const b = e.target.closest('.act');
      if (!b) return;
      const r = b.getBoundingClientRect();
      b.style.setProperty('--x', (e.clientX - r.left) + 'px');
      b.style.setProperty('--y', (e.clientY - r.top) + 'px');
      b.classList.add('ripple');
      setTimeout(() => b.classList.remove('ripple'), 30);
    });
    $('#action-bar').addEventListener('click', e => {
      const b = e.target.closest('.act');
      if (!b || !this.st || !this.st.actions || this.app.game() !== 'poker') return;
      this.handleAct(b.dataset.act);
    });
    $('#wait-bar').addEventListener('click', async e => {
      if (this.app.game() !== 'poker') return;
      const p = e.target.closest('[data-pre]');
      if (p) {
        const k = p.dataset.pre, other = k === 'checkFold' ? 'callAny' : 'checkFold';
        this.pre[k] = !this.pre[k];
        if (this.pre[k]) this.pre[other] = false;
        play('click');
        this.updateDock();
        return;
      }
      const d = e.target.closest('[data-do]');
      if (!d) return;
      play('click');
      if (d.dataset.do === 'rebuy') { const r = await this.app.emit('table:rebuy'); if (r.error) this.app.toast(r.error, true); else play('chips'); }
      if (d.dataset.do === 'back') await this.app.emit('table:sitout', { value: false });
      if (d.dataset.do === 'show') await this.app.emit('table:show');
    });
    const range = $('#rp-range');
    range.max = 1000;
    const inp = $('#rp-input');
    inp.addEventListener('focus', () => inp.select());
    inp.addEventListener('change', () => { if (this.st && this.st.actions) this.setRaise(Number(inp.value) || 0); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); if (this.st && this.st.actions) { this.setRaise(Number(inp.value) || 0); this.handleAct('raise'); } } });
    range.addEventListener('input', () => { if (this.st && this.st.actions) this.setRaise(this.rangeToValue(Number(range.value), this.st.actions), true); });
    $('#rp-minus').addEventListener('click', () => this.setRaise(this.raiseValue - this.st.bb));
    $('#rp-plus').addEventListener('click', () => this.setRaise(this.raiseValue + this.st.bb));
    document.addEventListener('keydown', e => {
      if (this.app.game() !== 'poker' || !this.st || !this.st.actions) return;
      if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
      const k = e.key.toLowerCase();
      if (k === 'f') this.handleAct('fold');
      else if (k === 'c' || k === ' ') { e.preventDefault(); this.handleAct('call'); }
      else if (k === 'r' || k === 'enter') this.handleAct('raise');
      else if (this.raiseOpen && k === 'arrowup') this.setRaise(this.raiseValue + this.st.bb);
      else if (this.raiseOpen && k === 'arrowdown') this.setRaise(this.raiseValue - this.st.bb);
      else if (k === 'escape' && this.raiseOpen) { this.raiseOpen = false; this.updateDock(); }
    });
  }

  updateDock() {
    const st = this.st;
    const dock = $('#dock');
    const a = st.actions;
    const me = st.you >= 0 ? st.seats[st.you] : null;
    const inHand = me && me.inHand && !me.folded && BETTING.includes(st.phase);
    const preKey = st.handId + ':' + st.phase;
    if (this.pre.key !== preKey) this.pre = { key: preKey, checkFold: false, callAny: false };
    const turnKey = a ? `${st.handId}:${st.phase}:${st.currentBet}:${a.myBet}` : '';
    if (a && turnKey !== this.lastTurnKey) {
      this.lastTurnKey = turnKey;
      this.raiseOpen = false;
      if (this.pre.checkFold) { this.pre.checkFold = false; this.act(a.canCheck ? 'check' : 'fold'); return; }
      if (this.pre.callAny) { this.pre.callAny = false; this.act(a.canCheck ? 'check' : 'call'); return; }
    }
    if (!a) { this.lastTurnKey = ''; this.raiseOpen = false; }
    dock.classList.toggle('my-turn', !!a);
    $('#raise-panel').classList.toggle('open', !!a && this.raiseOpen);
    const hn = $('#my-hand-name');
    const hText = me && me.inHand && !me.folded && st.myHand ? 'Seu jogo: ' + st.myHand : '';
    hn.textContent = hText;
    hn.classList.toggle('show', !!hText);

    if (a) {
      if (a.canCheck) $('#call-label').innerHTML = 'Passar';
      else if (a.toCall >= me.stack) $('#call-label').innerHTML = `All-in<small>${fmt(a.toCall)}</small>`;
      else $('#call-label').innerHTML = `Pagar<small>${fmt(a.toCall)}</small>`;
      const raiseBtn = $('[data-act=raise]');
      const onlyAllIn = a.canRaise && a.maxRaiseTo <= a.minRaiseTo;
      raiseBtn.style.visibility = a.canRaise && a.toCall < me.stack ? 'visible' : 'hidden';
      if (onlyAllIn) $('#raise-label').innerHTML = `All-in<small>${fmt(a.maxRaiseTo)}</small>`;
      else if (this.raiseOpen) $('#raise-label').innerHTML = `${this.raiseValue >= a.maxRaiseTo ? 'All-in' : 'Confirmar'}<small>${fmt(this.raiseValue)}</small>`;
      else $('#raise-label').innerHTML = a.isBet ? 'Apostar' : 'Aumentar';
      if (this.raiseOpen) this.syncRaise();
      return;
    }
    let html;
    if (st.you < 0) {
      const free = st.seats.some(p => !p);
      html = `<div class="wait-msg">${free ? '👀 Você está assistindo. Toque em <b>＋ Sentar</b> para jogar.' : 'Mesa cheia — assistindo a partida 🍿'}</div>`;
    } else if (inHand) {
      html = `<button class="pre ${this.pre.checkFold ? 'on' : ''}" data-pre="checkFold">Passar / Desistir</button>
              <button class="pre ${this.pre.callAny ? 'on' : ''}" data-pre="callAny">Pagar qualquer</button>`;
    } else if (st.me && st.me.stack === 0 && st.me.canRebuy) {
      html = `<button class="btn btn-primary" data-do="rebuy">💰 Recomprar ${fmt(st.startStack)}</button>`;
    } else if (st.me && st.me.sitOut) {
      html = `<button class="btn btn-primary" data-do="back">▶️ Voltar ao jogo</button>`;
    } else if (me && me.folded && BETTING.includes(st.phase)) {
      html = `<div class="wait-msg">Você desistiu desta mão · aguarde a próxima</div>`;
    } else if (st.phase === 'ended' && st.result && !st.result.showdown && st.result.winners.some(w => w.seat === st.you) && me && !me.shown) {
      html = `<button class="btn btn-ghost" data-do="show">👀 Mostrar minhas cartas</button>`;
    } else if (me && !me.inHand && BETTING.includes(st.phase)) {
      html = `<div class="wait-msg">Você entra na próxima mão 🃏</div>`;
    } else html = `<div class="wait-msg">&nbsp;</div>`;
    const wb = $('#wait-bar');
    if (wb.innerHTML !== html) wb.innerHTML = html;
  }

  async act(type, amount) {
    $('#dock').classList.remove('my-turn');
    $('#raise-panel').classList.remove('open');
    this.raiseOpen = false;
    if (this.app.settings().vibrate) vibrate(12);
    const r = await this.app.emit('table:action', { type, amount });
    if (r.error) { this.app.toast(r.error, true); if (this.st) this.updateDock(); }
  }

  handleAct(kind) {
    const a = this.st.actions;
    if (!a) return;
    if (kind === 'fold') {
      if (a.canCheck && !confirm('Você pode passar de graça. Quer mesmo desistir?')) return;
      return this.act('fold');
    }
    if (kind === 'call') return this.act(a.canCheck ? 'check' : 'call');
    if (kind === 'raise') {
      if (!a.canRaise) return;
      if (a.maxRaiseTo <= a.minRaiseTo) return this.act('allin');
      if (!this.raiseOpen) { this.raiseOpen = true; this.raiseValue = a.minRaiseTo; play('click'); this.updateDock(); return; }
      return this.raiseValue >= a.maxRaiseTo ? this.act('allin') : this.act('raise', this.raiseValue);
    }
  }

  valueToRange(v, a) { const t = (v - a.minRaiseTo) / Math.max(1, a.maxRaiseTo - a.minRaiseTo); return Math.round(Math.sqrt(Math.max(0, t)) * 1000); }
  rangeToValue(r, a) {
    let v = a.minRaiseTo + Math.pow(r / 1000, 2) * (a.maxRaiseTo - a.minRaiseTo);
    if (v < a.maxRaiseTo) v = Math.max(a.minRaiseTo, Math.round(v / this.st.sb) * this.st.sb);
    return Math.min(a.maxRaiseTo, Math.round(v));
  }
  setRaise(v, fromRange = false) {
    const a = this.st.actions; if (!a) return;
    const nv = Math.max(a.minRaiseTo, Math.min(a.maxRaiseTo, Math.round(v)));
    if (nv !== this.raiseValue) play('tick');
    this.raiseValue = nv;
    if (!fromRange) $('#rp-range').value = this.valueToRange(nv, a);
    this.syncRaise();
    $('#raise-label').innerHTML = `${nv >= a.maxRaiseTo ? 'All-in' : 'Confirmar'}<small>${fmt(nv)}</small>`;
  }
  syncRaise() {
    const st = this.st, a = st.actions; if (!a) return;
    const range = $('#rp-range');
    $('#rp-title').textContent = a.isBet ? 'Apostar' : 'Aumentar para';
    $('#rp-value').textContent = fmt(this.raiseValue);
    const inp = $('#rp-input');
    if (document.activeElement !== inp) inp.value = this.raiseValue;
    inp.min = a.minRaiseTo; inp.max = a.maxRaiseTo;
    range.value = this.valueToRange(this.raiseValue, a);
    range.style.setProperty('--p', (range.value / 10) + '%');
    const pac = st.totalPot + a.toCall;
    const presets = [['Mín', a.minRaiseTo], ['½ Pote', a.currentBet + pac / 2], ['¾ Pote', a.currentBet + pac * 0.75], ['Pote', a.currentBet + pac], ['All-in', a.maxRaiseTo]];
    const box = $('#rp-presets');
    if (!box.children.length) {
      presets.forEach(([label], k) => {
        const b = document.createElement('button');
        b.textContent = label;
        if (k === 4) b.className = 'allin';
        b.onclick = () => this.setRaise(Number(b.dataset.v));
        box.appendChild(b);
      });
    }
    [...box.children].forEach((b, k) => { b.dataset.v = Math.round(presets[k][1]); });
  }
}
