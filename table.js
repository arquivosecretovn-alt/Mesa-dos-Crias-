// Desenho da mesa + animações (distribuição, fichas, flop, vitória)
import { createCard, setCard, resetCard } from './cards.js';
import { play, vibrate } from './sound.js';

export const fmt = n => {
  n = Math.round(n || 0);
  if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 >= 1e5 ? 1 : 0).replace('.', ',') + 'M';
  if (n >= 1e5) return Math.round(n / 1e3) + 'K';
  return n.toLocaleString('pt-BR');
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function chipsHTML(amount, bb) {
  const ratio = amount / Math.max(1, bb);
  const tier = ratio < 2 ? 1 : ratio < 5 ? 2 : ratio < 15 ? 3 : ratio < 40 ? 4 : ratio < 100 ? 5 : 6;
  const n = Math.max(1, Math.min(4, Math.ceil(Math.log2(ratio + 1) / 1.4)));
  let h = '';
  for (let k = n - 1; k >= 0; k--) h += `<i class="chip c${Math.max(1, tier - k)}"></i>`;
  return h;
}

function stadiumPoint(w, h, pad, frac) {
  const vertical = h >= w;
  const R = (vertical ? w : h) / 2 + pad;
  const L = Math.max(0, ((vertical ? h : w) - (vertical ? w : h)) / 2);
  const P = 2 * Math.PI * R + 4 * L;
  let s = ((frac % 1) + 1) % 1 * P;
  if (vertical) {
    const q = Math.PI * R / 2;
    if (s <= q) { const a = Math.PI / 2 + s / R; return { x: R * Math.cos(a), y: L + R * Math.sin(a) }; }
    s -= q;
    if (s <= 2 * L) return { x: -R, y: L - s };
    s -= 2 * L;
    if (s <= Math.PI * R) { const a = Math.PI + s / R; return { x: R * Math.cos(a), y: -L + R * Math.sin(a) }; }
    s -= Math.PI * R;
    if (s <= 2 * L) return { x: R, y: -L + s };
    s -= 2 * L;
    const a = s / R; return { x: R * Math.cos(a), y: L + R * Math.sin(a) };
  }
  if (s <= L) return { x: -s, y: R };
  s -= L;
  if (s <= Math.PI * R) { const a = Math.PI / 2 + s / R; return { x: -L + R * Math.cos(a), y: R * Math.sin(a) }; }
  s -= Math.PI * R;
  if (s <= 2 * L) return { x: -L + s, y: -R };
  s -= 2 * L;
  if (s <= Math.PI * R) { const a = -Math.PI / 2 + s / R; return { x: L + R * Math.cos(a), y: R * Math.sin(a) }; }
  s -= Math.PI * R;
  return { x: L - s, y: R };
}

const ACTION_TEXT = {
  fold: () => 'Desistiu', check: () => 'Passou', call: a => 'Pagou ' + fmt(a),
  bet: a => 'Apostou ' + fmt(a), raise: a => 'Aumentou ' + fmt(a), allin: () => 'ALL-IN',
  sb: a => 'SB ' + fmt(a), bb: a => 'BB ' + fmt(a)
};

const RING_C = 2 * Math.PI * 27;

export class TableView {
  constructor(opts) {
    this.opts = opts; // { onSit(seat), onMyTurn(), spd() }
    this.stage = document.getElementById('stage');
    this.tableEl = document.getElementById('poker-table');
    this.seatsEl = document.getElementById('seats');
    this.fx = document.getElementById('fx');
    this.boardEl = document.getElementById('board');
    this.potEl = document.getElementById('pot');
    this.handLabel = document.getElementById('hand-label');
    this.dealerBtn = document.getElementById('dealer-btn');
    this.centerMsg = document.getElementById('center-msg');
    this.st = null;
    this.seatEls = [];
    this.betEls = [];
    this.pos = null;
    this.dealt = new Set();
    this.dealingHand = -1;
    this.heroShown = -1;
    this.timers = [];
    this.boardCards = [];
    for (let k = 0; k < 5; k++) {
      const c = createCard('??');
      this.boardEl.appendChild(c);
      this.boardCards.push(c);
    }
    this.boardShown = 0;
    this.boardHand = -1;
    this.ringLoop = this.ringLoop.bind(this);
    requestAnimationFrame(this.ringLoop);
    new ResizeObserver(() => { if (this.st) { this.layout(); this.render(this.st); } }).observe(this.stage);
  }

  get spd() { return this.opts.spd(); }
  ms(v) { return v * this.spd; }
  later(ms, fn) { const t = setTimeout(fn, ms); this.timers.push(t); return t; }
  clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }

  // ---------- montagem ----------
  build(n) {
    this.seatsEl.innerHTML = '';
    this.seatEls = [];
    this.betEls.forEach(b => b.remove());
    this.betEls = [];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div');
      el.className = 'seat empty';
      el.innerHTML = `
        <div class="seat-cards"></div>
        <div class="row">
          <div class="av"><svg viewBox="0 0 60 60"><circle class="ring-bg" cx="30" cy="30" r="27"/><circle class="ring" cx="30" cy="30" r="27" stroke-dasharray="${RING_C}" stroke-dashoffset="0"/></svg><span class="emo">＋</span></div>
          <div class="plate"><div class="nm">Livre</div><div class="st"></div></div>
        </div>
        <div class="tag"></div><div class="bubble"></div><div class="hand-tag"></div>`;
      const cardsBox = el.querySelector('.seat-cards');
      cardsBox.append(createCard('??', { small: true }), createCard('??', { small: true }));
      el.addEventListener('click', () => {
        if (el.classList.contains('can-sit')) this.opts.onSit(i);
      });
      this.seatsEl.appendChild(el);
      this.seatEls.push(el);
      const bet = document.createElement('div');
      bet.className = 'bet';
      bet.innerHTML = '<div class="pot-chips"></div><span class="bet-amt"></span>';
      this.stage.appendChild(bet);
      this.betEls.push(bet);
    }
    this.builtFor = n;
  }

  layout() {
    const st = this.st;
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    if (!W || !H) return;
    const n = st.maxSeats;
    const portrait = H > W * 1.1;
    let tw, th, cy;
    if (portrait) {
      tw = Math.min(W - 92, H * 0.58);
      th = Math.min(H - 175, tw * 1.8);
      cy = H * 0.455;
    } else {
      th = Math.min(H - 170, W * 0.42);
      tw = Math.min(W - 190, th * 2.15);
      cy = H * 0.46;
    }
    const cx = W / 2;
    const rail = Math.max(10, Math.min(18, tw * 0.045));
    Object.assign(this.tableEl.style, { left: cx - tw / 2 + 'px', top: cy - th / 2 + 'px', width: tw + 'px', height: th + 'px' });
    this.tableEl.style.setProperty('--rail', rail + 'px');

    const innerW = (portrait ? tw : th * 1.6) - 2 * rail;
    const cw = Math.round(Math.max(30, Math.min(portrait ? 44 : 58, innerW / (portrait ? 6.6 : 5.9))));
    const ocw = Math.round(Math.max(24, cw * 0.7));
    const hcw = Math.round(portrait ? Math.min(66, W * 0.165) : Math.min(72, H * 0.13));
    this.stage.style.setProperty('--ocw', ocw + 'px');
    this.stage.style.setProperty('--hcw', hcw + 'px');
    this.boardCards.forEach(c => c.style.setProperty('--cw', cw + 'px'));

    const base = st.you >= 0 ? st.you : 0;
    const seats = [], bets = [], dealers = [];
    for (let i = 0; i < n; i++) {
      const rel = (i - base + n) % n;
      const isMe = st.you >= 0 && rel === 0;
      let p = stadiumPoint(tw, th, isMe ? 0 : 2, rel / n);
      if (isMe) p = { x: 0, y: th / 2 - (portrait ? 6 : 10) };
      const sx = cx + p.x, sy = cy + p.y;
      const dist = Math.hypot(p.x, p.y) || 1;
      const ux = -p.x / dist, uy = -p.y / dist;
      const D = isMe ? hcw * 1.4 + 40 : (portrait ? 76 : 80);
      seats.push({ x: sx, y: sy });
      bets.push({ x: sx + ux * D, y: sy + uy * D });
      const dd = isMe ? hcw * 1.4 + 6 : 50;
      const side = isMe ? 1.9 * hcw : 34;
      dealers.push({ x: sx + ux * dd - uy * side, y: sy + uy * dd + ux * side });
    }
    const boardY = cy - (portrait ? th * 0.07 : th * 0.06);
    this.pos = {
      cx, cy, tw, th, cw, portrait, seats, bets, dealers,
      board: { x: cx, y: boardY },
      pot: { x: cx, y: boardY - cw * 0.7 - 22 },
      label: { x: cx, y: boardY + cw * 0.7 + 22 },
      deck: { x: cx, y: cy - th * 0.18 }
    };
    seats.forEach((p, i) => { Object.assign(this.seatEls[i].style, { left: p.x + 'px', top: p.y + 'px' }); });
    bets.forEach((p, i) => { Object.assign(this.betEls[i].style, { left: p.x + 'px', top: p.y + 'px' }); });
    Object.assign(this.boardEl.style, { left: cx + 'px', top: boardY + 'px' });
    Object.assign(this.potEl.style, { left: cx + 'px', top: this.pos.pot.y + 'px' });
    Object.assign(this.handLabel.style, { left: cx + 'px', top: this.pos.label.y + 'px' });
    Object.assign(this.centerMsg.style, { left: cx + 'px', top: (boardY + 4) + 'px' });
    this.layoutKey = `${n}:${st.you}:${W}x${H}`;
  }

  // ---------- atualização ----------
  update(st) {
    const prev = this.st;
    this.st = st;
    if (!prev || prev.id !== st.id || this.builtFor !== st.maxSeats) {
      this.clearTimers();
      this.fx.innerHTML = '';
      this.build(st.maxSeats);
      this.layout();
      this.dealingHand = -1;
      this.heroShown = st.handId;
      this.syncBoard(st, true);
      this.render(st);
      this.lastResultKey = st.result ? st.handId + JSON.stringify(st.result) : null;
      if (st.result) this.showResult(st, true);
      return;
    }
    if (prev.you !== st.you) this.layout();

    const sameHand = prev.handId === st.handId;
    const newHand = !sameHand && st.phase !== 'waiting';

    if (newHand) this.startDeal(st);
    if (!sameHand && st.phase === 'waiting') this.resetTableVisuals();

    // fichas indo para a frente do jogador
    st.seats.forEach((p, i) => {
      if (!p) return;
      const before = sameHand && prev.seats[i] ? prev.seats[i].bet : 0;
      if (p.bet > before) {
        const d = newHand ? this.ms(120) : 0;
        const be = this.betEls[i];
        be.classList.remove('show');
        be.dataset.pending = '1';
        this.later(d, () => this.flyChips(this.pos.seats[i], this.pos.bets[i], 2, () => { delete be.dataset.pending; if (this.st.seats[i] && this.st.seats[i].bet > 0) be.classList.add('show'); }));
      }
    });

    // recolhe as apostas para o pote
    const prevBets = prev.seats.reduce((s, p) => s + (p ? p.bet : 0), 0);
    const nowBets = st.seats.reduce((s, p) => s + (p ? p.bet : 0), 0);
    let collected = false;
    if (sameHand && prevBets > 0 && nowBets === 0) {
      collected = true;
      prev.seats.forEach((p, i) => {
        if (p && p.bet > 0) this.flyChips(this.pos.bets[i], this.pos.pot, 3, null, i * 40);
      });
      play('chips');
    }

    // falas (check, raise...) e desistências
    st.seats.forEach((p, i) => {
      if (!p) return;
      const q = sameHand ? prev.seats[i] : null;
      const lastKey = p.last ? p.last.type + ':' + (p.last.amount || 0) : '';
      const prevKey = q && q.last ? q.last.type + ':' + (q.last.amount || 0) : '';
      if (lastKey && lastKey !== prevKey) this.bubble(i, p.last);
      if (q && p.folded && !q.folded && i !== st.you) this.foldAnim(i);
    });

    // cartas da mesa
    this.syncBoard(st, false);

    // vez de jogar
    if (st.toAct !== prev.toAct || (st.toAct >= 0 && (prev.phase !== st.phase || !sameHand))) {
      this.turnStart = performance.now() - Math.max(0, st.turnTime * 1000 - st.turnLeft);
      this.turnTotal = st.turnTime * 1000;
      this.tickedAt = 0;
      if (st.toAct >= 0 && st.toAct === st.you) {
        play('turn');
        if (this.opts.vibrate()) vibrate([20, 40, 20]);
        this.opts.onMyTurn();
      }
    }

    this.render(st);

    // resultado
    const rk = st.result ? st.handId + JSON.stringify(st.result) : null;
    if (rk && rk !== this.lastResultKey) {
      this.later(collected ? this.ms(550) : this.ms(150), () => this.showResult(st, false));
    }
    if (!rk && this.lastResultKey) this.clearResult();
    this.lastResultKey = rk;
  }

  resetTableVisuals() {
    this.clearResult();
    this.boardCards.forEach(c => { c.classList.remove('show'); });
    this.boardShown = 0;
  }

  // ---------- distribuição ----------
  startDeal(st) {
    this.clearResult();
    this.fx.innerHTML = '';
    this.dealingHand = st.handId;
    this.dealt = new Set();
    this.heroShown = -1;
    this.boardCards.forEach(c => { c.classList.remove('show'); resetCard(c); });
    this.boardShown = 0;
    this.boardHand = st.handId;
    this.seatEls.forEach(el => {
      el.classList.remove('winner');
      el.querySelector('.seat-cards').classList.remove('gone', 'revealed');
      el.querySelectorAll('.seat-cards .card').forEach(c => resetCard(c));
      el.querySelector('.hand-tag').classList.remove('show');
    });
    const n = st.maxSeats;
    const order = [];
    for (let k = 1; k <= n; k++) {
      const i = (st.dealer + k) % n;
      const p = st.seats[i];
      if (p && p.inHand) order.push(i);
    }
    const step = this.ms(140);
    let idx = 0;
    for (let r = 0; r < 2; r++) {
      order.forEach(i => {
        const delay = 250 + idx * step;
        idx++;
        this.later(delay, () => {
          if (this.dealingHand !== st.handId) return;
          const target = this.seatEls[i].querySelectorAll('.seat-cards .card')[r];
          this.flyCard(this.pos.deck, target, () => {
            this.dealt.add(i + '-' + r);
            if (this.st) this.render(this.st);
          });
          play('card');
        });
      });
    }
    const total = 250 + idx * step + this.ms(420);
    this.later(total, () => {
      if (this.dealingHand !== st.handId) return;
      this.heroShown = st.handId;
      if (this.st && this.st.you >= 0) play('flip');
      if (this.st) this.render(this.st);
    });
  }

  rel(el) {
    const a = el.getBoundingClientRect(), s = this.stage.getBoundingClientRect();
    return { x: a.left - s.left + a.width / 2, y: a.top - s.top + a.height / 2, w: a.width, h: a.height };
  }

  flyCard(from, targetEl, done) {
    if (!targetEl) { done && done(); return; }
    const t = this.rel(targetEl);
    const w = targetEl.offsetWidth || t.w;
    const c = createCard('??');
    c.classList.add('fly');
    c.style.setProperty('--cw', w + 'px');
    this.fx.appendChild(c);
    const hw = w / 2, hh = (w * 1.4) / 2;
    const anim = c.animate([
      { transform: `translate(${from.x - hw}px, ${from.y - hh}px) rotate(-30deg) scale(.7)`, opacity: 0.2 },
      { opacity: 1, offset: 0.2 },
      { transform: `translate(${t.x - hw}px, ${t.y - hh}px) rotate(${(Math.random() * 10 - 5).toFixed(1)}deg) scale(1)`, opacity: 1 }
    ], { duration: this.ms(400), easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'forwards' });
    anim.onfinish = () => { c.remove(); done && done(); };
  }

  flyChips(from, to, count = 2, done, delay = 0) {
    if (!from || !to) { done && done(); return; }
    for (let k = 0; k < count; k++) {
      const ch = document.createElement('i');
      ch.className = 'chip fly c' + (2 + (k % 4));
      this.fx.appendChild(ch);
      const midX = (from.x + to.x) / 2 + (Math.random() * 16 - 8);
      const midY = Math.min(from.y, to.y) - 18 - Math.random() * 10;
      const a = ch.animate([
        { transform: `translate(${from.x - 9}px, ${from.y - 9}px) scale(.8)`, opacity: 0 },
        { transform: `translate(${midX - 9}px, ${midY - 9}px) scale(1.1)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${to.x - 9}px, ${to.y - 9}px) scale(1)`, opacity: 1 }
      ], { duration: this.ms(420), delay: delay + k * this.ms(55), easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
      a.onfinish = () => { ch.remove(); if (k === count - 1) done && done(); };
    }
    this.later(delay, () => play('chip'));
  }

  foldAnim(i) {
    const box = this.seatEls[i].querySelector('.seat-cards');
    box.querySelectorAll('.card').forEach((c, k) => {
      if (c.classList.contains('undealt')) return;
      const r = this.rel(c);
      const clone = createCard('??', { small: true });
      clone.classList.add('fly');
      const w = c.offsetWidth;
      clone.style.setProperty('--cw', w + 'px');
      this.fx.appendChild(clone);
      const hw = w / 2, hh = w * .7;
      const a = clone.animate([
        { transform: `translate(${r.x - hw}px, ${r.y - hh}px) rotate(${k ? 9 : -9}deg)`, opacity: 1 },
        { transform: `translate(${this.pos.deck.x - hw}px, ${this.pos.deck.y - hh}px) rotate(${k ? 120 : -120}deg) scale(.5)`, opacity: 0 }
      ], { duration: this.ms(450), easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' });
      a.onfinish = () => clone.remove();
    });
    play('fold');
  }

  syncBoard(st, instant) {
    if (this.boardHand !== st.handId) {
      this.boardHand = st.handId;
      this.boardCards.forEach(c => { c.classList.remove('show'); resetCard(c); });
      this.boardShown = 0;
    }
    const target = st.board.length;
    if (target < this.boardShown) {
      this.boardCards.forEach(c => { c.classList.remove('show'); resetCard(c); });
      this.boardShown = 0;
    }
    if (instant) {
      st.board.forEach((code, k) => { const c = this.boardCards[k]; c.classList.add('show'); setCard(c, code, { instant: true }); });
      this.boardShown = target;
      return;
    }
    const start = this.boardShown;
    for (let k = start; k < target; k++) {
      const c = this.boardCards[k];
      const code = st.board[k];
      const delay = (k - start) * this.ms(150);
      this.later(delay, () => {
        resetCard(c);
        c.classList.add('show');
        const r = this.rel(c);
        const dx = this.pos.deck.x - r.x, dy = this.pos.deck.y - r.y;
        c.animate([
          { transform: `translate(${dx}px, ${dy}px) scale(.6) rotate(-12deg)`, opacity: 0 },
          { transform: 'none', opacity: 1 }
        ], { duration: this.ms(340), easing: 'cubic-bezier(.2,.9,.3,1.1)' });
        play('card');
        this.later(this.ms(300) + (target - start > 1 ? this.ms(120) : 0), () => { setCard(c, code); play('flip'); });
      });
    }
    this.boardShown = target;
  }

  bubble(i, last) {
    const b = this.seatEls[i].querySelector('.bubble');
    const fn = ACTION_TEXT[last.type];
    if (!fn) return;
    b.className = 'bubble t-' + last.type;
    b.textContent = fn(last.amount || 0);
    void b.offsetWidth;
    b.classList.add('show');
    if (last.type === 'check') play('check');
    if (last.type === 'allin') { play('allin'); if (this.opts.vibrate()) vibrate(40); }
  }

  // ---------- resultado ----------
  showResult(st, instant) {
    const res = st.result;
    if (!res || !this.st || this.st.handId !== st.handId) return;
    const names = res.winners.map(w => st.seats[w.seat] ? st.seats[w.seat].name : 'Alguém');
    let text;
    if (res.winners.length > 1) text = `Pote dividido · ${res.winners[0].handName || ''}`;
    else if (res.showdown) text = `${names[0]} ganhou com ${res.winners[0].handName}`;
    else text = `${names[0]} levou o pote`;
    this.handLabel.textContent = text;
    this.handLabel.classList.remove('show');
    void this.handLabel.offsetWidth;
    this.handLabel.classList.add('show');

    res.winners.forEach((w, k) => {
      const el = this.seatEls[w.seat];
      if (el) el.classList.add('winner');
      if (!instant && this.pos.seats[w.seat]) this.flyChips(this.pos.pot, this.pos.seats[w.seat], 6, null, k * 250);
    });
    if (!instant) play('chips');

    if (res.showdown) {
      const best = new Set(res.winners.flatMap(w => w.best || []));
      this.later(instant ? 0 : this.ms(300), () => {
        this.boardCards.forEach((c, k) => {
          if (k >= st.board.length) return;
          c.classList.toggle('glow', best.has(st.board[k]));
          c.classList.toggle('dim', !best.has(st.board[k]));
        });
        res.winners.forEach(w => {
          const el = this.seatEls[w.seat];
          const p = st.seats[w.seat];
          if (!el || !p) return;
          el.querySelectorAll('.seat-cards .card').forEach((c, k) => c.classList.toggle('glow', best.has(p.cards[k])));
        });
      });
    }
    const iWon = res.winners.some(w => w.seat === st.you);
    if (!instant) {
      if (iWon) {
        this.later(this.ms(350), () => { play('win'); this.opts.confetti(); if (this.opts.vibrate()) vibrate([30, 60, 30, 60, 60]); });
      } else if (st.you >= 0 && st.seats[st.you] && st.seats[st.you].inHand && !st.seats[st.you].folded && res.showdown) {
        this.later(this.ms(350), () => play('lose'));
      }
    }
  }

  clearResult() {
    this.handLabel.classList.remove('show');
    this.seatEls.forEach(el => el.classList.remove('winner'));
    this.boardCards.forEach(c => c.classList.remove('glow', 'dim'));
    this.seatEls.forEach(el => el.querySelectorAll('.card').forEach(c => c.classList.remove('glow', 'dim')));
  }

  // ---------- render estático ----------
  render(st) {
    if (!this.pos) return;
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    if (this.layoutKey !== `${st.maxSeats}:${st.you}:${W}x${H}`) this.layout();
    const seated = st.seats.filter(Boolean).length;
    const dealing = this.dealingHand === st.handId;

    st.seats.forEach((p, i) => {
      const el = this.seatEls[i];
      const isMe = i === st.you;
      el.classList.toggle('me', isMe);
      if (!p) {
        el.className = 'seat empty' + (st.you === -1 ? ' can-sit' : ' hide');
        el.querySelector('.emo').textContent = '＋';
        el.querySelector('.nm').textContent = st.you === -1 ? 'Sentar' : 'Livre';
        el.querySelector('.st').textContent = '';
        el.querySelector('.seat-cards').style.display = 'none';
        this.betEls[i].classList.remove('show');
        return;
      }
      const winner = el.classList.contains('winner');
      el.className = 'seat' + (isMe ? ' me' : '') + (winner ? ' winner' : '');
      el.classList.toggle('folded', p.folded && p.inHand);
      el.classList.toggle('turn', st.toAct === i);
      el.classList.toggle('allin', p.allIn && p.inHand && !p.folded);
      el.classList.toggle('away', p.sitOut);
      el.classList.toggle('offline', !p.connected);
      const tag = el.querySelector('.tag');
      tag.textContent = !p.connected ? 'OFFLINE' : p.leaving ? 'SAINDO' : (p.allIn && p.inHand && !p.folded) ? 'ALL-IN' : p.sitOut ? 'AUSENTE' : '';
      if (p.leaving) el.classList.add('away');
      const emo = el.querySelector('.emo');
      if (emo.textContent !== p.avatar) emo.textContent = p.avatar;
      const nm = el.querySelector('.nm');
      const nmText = isMe ? p.name + ' (você)' : p.name;
      if (nm.textContent !== nmText) nm.textContent = nmText;
      this.animateNumber(el.querySelector('.st'), p.stack, p.stack === 0 && !p.allIn ? 'Sem fichas' : null);

      // cartas
      const box = el.querySelector('.seat-cards');
      const cards = box.querySelectorAll('.card');
      const hasCards = p.cards.length === 2;
      box.style.display = hasCards ? '' : 'none';
      if (hasCards) {
        const real = p.cards[0] !== '??';
        box.classList.toggle('revealed', real && !isMe);
        cards.forEach((c, k) => {
          const undealt = dealing && !this.dealt.has(i + '-' + k);
          c.classList.toggle('undealt', undealt);
          let code = p.cards[k];
          if (isMe && this.heroShown !== st.handId) code = '??';
          if (undealt) code = '??';
          if (setCard(c, code) && code !== '??' && !isMe) play('flip');
        });
      }
      const ht = el.querySelector('.hand-tag');
      if (p.handName && !p.folded) { ht.textContent = p.handName; ht.classList.add('show'); }
      else ht.classList.remove('show');

      // aposta
      const bet = this.betEls[i];
      if (p.bet > 0) {
        bet.querySelector('.pot-chips').innerHTML = chipsHTML(p.bet, st.bb);
        bet.querySelector('.bet-amt').textContent = fmt(p.bet);
        if (!bet.dataset.pending) bet.classList.add('show');
      } else bet.classList.remove('show');
    });

    // pote
    const showPot = st.totalPot > 0;
    this.potEl.classList.toggle('show', showPot);
    if (showPot) {
      this.animateNumber(this.potEl.querySelector('.pot-amount'), st.totalPot);
      this.potEl.querySelector('.pot-chips').innerHTML = st.pot > 0 ? chipsHTML(st.pot, st.bb) : '';
    }

    // botão do dealer
    if (st.dealer >= 0 && st.seats[st.dealer] && st.phase !== 'waiting' || (st.dealer >= 0 && st.result)) {
      const d = this.pos.dealers[st.dealer];
      if (d) { this.dealerBtn.style.left = d.x + 'px'; this.dealerBtn.style.top = d.y + 'px'; this.dealerBtn.classList.add('show'); }
    } else this.dealerBtn.classList.remove('show');

    // mensagem central
    let msg = '';
    if (st.phase === 'waiting' && !st.result) {
      const ready = st.seats.filter(p => p && p.stack > 0 && !p.sitOut && p.connected).length;
      if (seated === 0) msg = 'Mesa vazia — toque em um lugar para sentar';
      else if (ready < 2) msg = '<span class="dots">Esperando mais jogadores</span>';
      else msg = '<span class="dots">Embaralhando</span>';
    }
    if (this.centerMsg.innerHTML !== msg) this.centerMsg.innerHTML = msg;
  }

  animateNumber(el, to, overrideText) {
    if (overrideText) { el.textContent = overrideText; el._v = to; return; }
    const from = el._v ?? to;
    el._v = to;
    if (el._raf) cancelAnimationFrame(el._raf);
    if (from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), dur = this.ms(650);
    const stepFn = now => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (k < 1) el._raf = requestAnimationFrame(stepFn);
    };
    el._raf = requestAnimationFrame(stepFn);
  }

  ringLoop(now) {
    requestAnimationFrame(this.ringLoop);
    const st = this.st;
    if (!st || st.toAct < 0 || !this.seatEls[st.toAct]) return;
    const ring = this.seatEls[st.toAct].querySelector('.ring');
    const left = Math.max(0, 1 - (now - this.turnStart) / this.turnTotal);
    ring.setAttribute('stroke-dashoffset', (RING_C * (1 - left)).toFixed(1));
    ring.style.stroke = left > 0.5 ? '#36d399' : left > 0.22 ? '#f6c453' : '#ff5a6a';
    if (st.toAct === st.you && left < 0.2 && left > 0) {
      const sec = Math.ceil(left * this.turnTotal / 1000);
      if (sec !== this.tickedAt) { this.tickedAt = sec; play('tick'); }
    }
  }

  // ---------- reações e chat ----------
  seatOfPid(pid) { return this.st ? this.st.seats.findIndex(p => p && p.pid === pid) : -1; }

  reaction(pid, emoji) {
    const i = this.seatOfPid(pid);
    const from = i >= 0 ? this.pos.seats[i] : { x: this.stage.clientWidth / 2, y: this.stage.clientHeight - 20 };
    const el = document.createElement('div');
    el.className = 'react-fly';
    el.textContent = emoji;
    this.fx.appendChild(el);
    const drift = Math.random() * 60 - 30;
    const a = el.animate([
      { transform: `translate(${from.x - 21}px, ${from.y - 25}px) scale(.3)`, opacity: 0 },
      { transform: `translate(${from.x - 21}px, ${from.y - 60}px) scale(1.3)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${from.x - 21 + drift / 2}px, ${from.y - 85}px) scale(1) rotate(-8deg)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${from.x - 21 + drift}px, ${from.y - 140}px) scale(.9) rotate(8deg)`, opacity: 0 }
    ], { duration: this.ms(1900), easing: 'ease-out', fill: 'forwards' });
    a.onfinish = () => el.remove();
    play('pop');
  }

  chatPop(pid, text) {
    const i = this.seatOfPid(pid);
    if (i < 0) return;
    const seat = this.seatEls && this.seatEls[i]; if (!seat) return; /* v223 */
    seat.querySelectorAll('.chat-pop').forEach(e => e.remove());
    const el = document.createElement('div');
    el.className = 'chat-pop';
    el.textContent = text.length > 60 ? text.slice(0, 58) + '…' : text;
    seat.appendChild(el);
    setTimeout(() => el.remove(), 4100);
  }
}

export { esc };
