// Sueca: leque de cartas na mão, vazas no centro, trunfo e placar das equipas
import { createCard, setCard } from './cards.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_NAME = { s: 'Espadas', h: 'Copas', d: 'Ouros', c: 'Paus' };
const $ = s => document.querySelector(s);

export function fanLayout(n, W, cw, maxSpread) {
  const overlap = n > 1 ? Math.min(cw * 0.78, (Math.min(W, maxSpread) - cw) / (n - 1)) : 0;
  const total = cw + overlap * (n - 1);
  return Array.from({ length: n }, (_, k) => {
    const t = n > 1 ? k / (n - 1) - 0.5 : 0;
    return { x: (W - total) / 2 + k * overlap, rot: t * Math.min(24, n * 2.4), lift: Math.abs(t) * Math.abs(t) * 26 };
  });
}

export class SuecaView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.sel = null;
    const hand = document.getElementById('hand');
    hand.addEventListener('click', e => {
      if (this.app.game() !== 'sueca') return;
      const c = e.target.closest('.card');
      if (c && !(c._noClick && Date.now() - c._noClick < 400)) this.tapCard(c.dataset.code);
    });
    // arrastar a carta e soltar na mesa
    stage.enableDrag(hand, '.card', {
      canDrag: el => this.app.game() === 'sueca' && this.st && this.st.toAct === this.st.you && this.st.legal.includes(el.dataset.code) && !this.st.paused,
      onDrop: el => this.playCard(el.dataset.code)
    });
  }

  mount(st) {
    document.getElementById('game-layer').innerHTML = `<div id="trick"></div>`;
    document.getElementById('hud').innerHTML = `
      <div class="hud-box trump-box" id="hud-trump"><small>Trunfo</small><div class="tb-in"><span class="tb-card" id="hud-trump-card"></span><b id="hud-trump-s">—</b></div></div>
      <div class="hud-box score big" id="hud-score"></div>`;
    document.getElementById('hand').innerHTML = '';
    this.trickEls = {};
    this.lastSeq = Math.max(0, ...st.ev.map(e => e.seq));
    this.S.onLayout = () => { this.place(); this.render(this.st); };
    this.S.seatEls.forEach(el => { el.querySelector('.seat-cards').innerHTML = ''; });
  }

  handCw() {
    const g = this.S.g || { W: this.S.stage.clientWidth, portrait: true };
    const W = this.S.stage.clientWidth, H = this.S.stage.clientHeight;
    return Math.round(Math.max(50, Math.min(W > H ? 82 : 70, W / 6.4, H / 7.5)));
  }

  place() {
    const S = this.S, g = S.g;
    if (!g) return;
    this.center = S.project(0, -g.th * 0.04);
    this.deck = S.project(0, -g.th * 0.04);
    this.slots = [];
    for (let i = 0; i < 4; i++) {
      const ps = S.planeSeats[i];
      const len = Math.hypot(ps.x, ps.y) || 1;
      const r = Math.min(g.tw, g.th) * 0.24;
      this.slots.push(S.project(-ps.x / len * -r * 0.9, -ps.y / len * -r));
    }
    const tcw = Math.round(Math.max(44, Math.min(78, Math.min(g.tw, g.th) * 0.23)));
    this.tcw = tcw;
    Object.assign(S.centerMsg.style, { left: this.center.x + 'px', top: this.center.y + 'px' });
  }

  update(st) {
    const prev = this.st;
    const S = this.S;
    this.st = st;
    const handSpace = Math.round(this.handCw() * 1.4) + 18;
    const rebuilt = S.configure({ key: 'sueca:' + st.id, n: 4, you: st.you, handSpace: st.you >= 0 ? handSpace : 0, kind: 'cards' });
    if (rebuilt || !prev || prev.id !== st.id) { this.mount(st); this.place(); this.render(st); this.turn(null, st); return; }
    if (prev.you !== st.you) this.place();

    // guarda posições antes de redesenhar (para as cartas saírem do lugar certo)
    const handRects = {};
    document.querySelectorAll('#hand .card').forEach(c => { handRects[c.dataset.code] = S.rel(c); });
    const trickRects = {};
    Object.entries(this.trickEls).forEach(([seat, el]) => { trickRects[seat] = { el, r: S.rel(el) }; });

    const evs = st.ev.filter(e => e.seq > this.lastSeq);
    this.lastSeq = Math.max(this.lastSeq, ...st.ev.map(e => e.seq));
    const dealing = evs.find(e => e.type === 'deal');
    if (dealing) this.handHiddenUntil = performance.now() + S.ms(2300);

    // vaza recolhida: as cartas voam para quem ganhou
    evs.filter(e => e.type === 'collect').forEach(e => {
      Object.values(trickRects).forEach(({ el, r }, k) => {
        const clone = el.cloneNode(true);
        clone.classList.remove('win');
        S.fly(clone, r, S.seatPos[e.winner], { arc: 10, s0: 1, s1: 0.4, o0: 1, o1: 0, dur: 520, delay: k * 40, r1: 0 });
      });
      this.trickEls = {};
      document.getElementById('trick').innerHTML = '';
      const mine = st.you >= 0 && e.winner % 2 === st.you % 2;
      S.bubble(e.winner, 'Vaza!', mine ? 't-raise' : 't-call');
      play('whoosh');
    });

    this.render(st);

    evs.forEach(e => {
      if (e.type === 'deal') this.dealAnim(st, e);
      if (e.type === 'play') {
        const el = this.trickEls[e.seat];
        if (!el) return;
        const from = e.seat === st.you && handRects[e.card] ? handRects[e.card] : S.seatPos[e.seat];
        const to = S.rel(el);
        el.animate([
          { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) rotate(${el._rot - 30}deg) scale(${e.seat === st.you ? 1.2 : 0.6})`, opacity: e.seat === st.you ? 1 : 0.3 },
          { transform: `translate(0, -8px) rotate(${el._rot}deg) scale(1.08)`, opacity: 1, offset: 0.75 },
          { transform: `rotate(${el._rot}deg)` }
        ], { duration: S.ms(420), easing: 'cubic-bezier(.25,.8,.3,1)' });
        play(e.card === (st.trump || '') ? 'slam' : 'card');
        if (e.card[1] === (st.trump || ' ')[1] && st.trick.length > 1 && st.trick[0].card[1] !== e.card[1]) S.later(S.ms(400), () => S.bubble(e.seat, 'Cortou! ✂️', 't-allin'));
      }
      if (e.type === 'match') {
        const mine = st.you >= 0 && e.winner === st.you % 2;
        if (mine) { this.app.confetti(); play('win'); }
      }
    });
    this.turn(prev, st);
    if (st.phase === 'handEnd' && prev.phase !== 'handEnd') this.showResult(st);
    if (st.phase !== 'handEnd') this.hideResult();
  }

  turn(prev, st) {
    if (!prev || prev.toAct !== st.toAct) {
      this.S.setTurn(st.toAct, st.turnLeft, st.turnTime, st.toAct >= 0 && st.toAct === st.you);
      this.sel = null;
      if (prev && st.toAct >= 0 && st.toAct === st.you) { play('turn'); if (this.app.settings().vibrate) vibrate([20, 40, 20]); }
    }
  }

  dealAnim(st, e) {
    const S = this.S;
    const wait = S.shuffle(this.deck, () => createCard('??'), this.tcw);
    // dois pacotes de 5 cartas para cada jogador, começando à direita do baralhador
    for (let pack = 0; pack < 2; pack++) {
      for (let k = 0; k < 4; k++) {
        const seat = (e.dealer + 3 - k + 4) % 4;
        const delay = wait + (pack * 4 + k) * S.ms(150);
        S.later(delay, () => {
          for (let c = 0; c < 2; c++) {
            const card = createCard('??');
            card.style.setProperty('--cw', this.tcw * 0.8 + 'px');
            S.fly(card, this.deck, S.seatPos[seat], { arc: 40, r0: -90, r1: Math.random() * 30 - 15, s0: 0.6, s1: 0.7, o1: 0, dur: 380, delay: c * 40 });
          }
          play('card');
        });
      }
    }
    // revela o trunfo
    S.later(wait + S.ms(1250), () => {
      const big = createCard('??');
      big.style.setProperty('--cw', this.tcw * 1.3 + 'px');
      big.classList.add('trump-show');
      S.fly(big, S.seatPos[e.dealer], this.center, { arc: 30, s0: 0.5, s1: 1, o0: 1, dur: 420, keep: true, done: () => {
        setCard(big, e.trump);
        play('slam');
        S.pop({ x: this.center.x, y: this.center.y - this.tcw }, `Trunfo: ${SUIT_NAME[e.trump[1]]}`, 'gold');
        S.later(S.ms(2600), () => {
          const hud = document.getElementById('hud-trump');
          const to = hud ? S.rel(hud) : this.center;
          big.animate([{ transform: big.style.transform || getComputedStyle(big).transform, opacity: 1 },
            { transform: `translate(${to.x - big.offsetWidth / 2}px, ${to.y - big.offsetHeight / 2}px) scale(.3)`, opacity: 0 }],
            { duration: S.ms(500), easing: 'ease-in', fill: 'forwards' }).onfinish = () => big.remove();
          this.render(this.st);
        });
      } });
    });
    this.handHiddenUntil = performance.now() + wait + S.ms(1250);
    S.later(wait + S.ms(1250), () => this.render(this.st));
  }

  tapCard(code) {
    const st = this.st;
    if (!st || st.toAct !== st.you || !st.legal.includes(code)) {
      if (st && st.toAct === st.you) { this.app.toast('Você tem que assistir ao naipe da mesa.', true); play('lose'); }
      return;
    }
    if (this.sel !== code) { this.sel = code; play('click'); this.renderHand(st); return; }
    this.playCard(code);
  }

  playCard(code) {
    this.sel = null;
    if (this.app.settings().vibrate) vibrate(12);
    this.app.emit('table:action', { card: code }).then(r => { if (r.error) this.app.toast(r.error, true); });
  }

  render(st) {
    if (!st) return;
    const S = this.S;
    st.seats.forEach((p, i) => {
      if (!p) { S.renderSeat(i, null, { canSit: st.you === -1 }); return; }
      const team = st.you >= 0 ? (i % 2 === st.you % 2 ? 0 : 1) : i % 2;
      S.renderSeat(i, p, {
        pc: p.pc,
        me: i === st.you, turn: st.toAct === i, team,
        subText: (i === st.dealer && st.phase !== 'waiting' ? '● Baralha' : i === st.you ? 'Você' : st.you < 0 ? (team === 0 ? 'Equipa A' : 'Equipa B') : team === 0 ? 'Parceiro' : 'Adversário'),
        count: i !== st.you ? p.cards : null
      });
    });
    // vaza atual
    const trickBox = document.getElementById('trick');
    const want = new Set(st.trick.map(t => String(t.seat)));
    Object.keys(this.trickEls).forEach(seat => { if (!want.has(seat)) { this.trickEls[seat].remove(); delete this.trickEls[seat]; } });
    let winSeat = -1;
    if (st.phase === 'trick' && st.trick.length === 4) {
      const trump = st.trump[1];
      let w = st.trick[0];
      const ord = '23456QJK7A';
      st.trick.slice(1).forEach(t => {
        if (t.card[1] === trump && w.card[1] !== trump) w = t;
        else if (t.card[1] === w.card[1] && ord.indexOf(t.card[0]) > ord.indexOf(w.card[0])) w = t;
      });
      winSeat = w.seat;
    }
    st.trick.forEach(t => {
      let el = this.trickEls[t.seat];
      if (!el) {
        el = createCard(t.card, { instant: true });
        el._rot = Math.round(Math.random() * 16 - 8);
        el.classList.add('trick-card');
        trickBox.appendChild(el);
        this.trickEls[t.seat] = el;
      }
      const p = this.slots[t.seat];
      const w = Math.round(this.tcw * p.f);
      el.style.setProperty('--cw', w + 'px');
      Object.assign(el.style, { left: p.x - w / 2 + 'px', top: p.y - w * 0.7 + 'px', transform: `rotate(${el._rot}deg)` });
      el.classList.toggle('win', t.seat === winSeat);
    });

    // HUD
    const hudT = document.getElementById('hud-trump-s');
    if (hudT) {
      const showTrump = st.trump && st.phase !== 'waiting' && !(this.handHiddenUntil && performance.now() < this.handHiddenUntil);
      hudT.innerHTML = showTrump ? `<span class="s-${st.trump[1]}">${SUIT[st.trump[1]]}</span><em>${SUIT_NAME[st.trump[1]]}</em>` : '—';
      const tc = document.getElementById('hud-trump-card');
      if (tc) {
        const key = showTrump && !st.trumpOut ? st.trump : '';
        if (tc.dataset.k !== key) { tc.dataset.k = key; tc.innerHTML = ''; if (key) tc.appendChild(createCard(key, { instant: true })); }
      }
    }
    const mt = st.you >= 0 ? st.you % 2 : 0;
    const usLabel = st.you >= 0 ? 'Nós' : 'Equipa A', themLabel = st.you >= 0 ? 'Eles' : 'Equipa B';
    const dots = n => Array.from({ length: 4 }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('');
    const score = document.getElementById('hud-score');
    if (score) score.innerHTML = `
      <div class="sc us"><span>${usLabel}</span><b>${st.match[mt]}</b><em>${dots(st.match[mt])}</em></div>
      <div class="sc them"><span>${themLabel}</span><b>${st.match[1 - mt]}</b><em>${dots(st.match[1 - mt])}</em></div>
      <div class="sc-v">Vazas ${st.tricks[mt]} × ${st.tricks[1 - mt]}</div>`;

    // mensagem central
    let msg = '';
    if (st.phase === 'waiting') {
      const n = st.seats.filter(Boolean).length;
      msg = n < 4 ? `<span class="dots">Esperando jogadores (${n}/4)</span><br><small>Parceiros sentam frente a frente</small>` : '<span class="dots">Baralhando</span>';
      if (st.result && st.result.aborted) msg = esc(st.result.msg) + '<br>' + msg;
    }
    S.message(msg);
    this.renderHand(st);
    this.renderDock(st);
  }

  renderHand(st) {
    const box = document.getElementById('hand');
    const S = this.S;
    if (st.you < 0) { box.innerHTML = ''; return; }
    const hidden = this.handHiddenUntil && performance.now() < this.handHiddenUntil;
    const cards = hidden ? [] : st.hand;
    const cw = this.handCw();
    const W = S.stage.clientWidth;
    const pos = fanLayout(cards.length, W - 16, cw, Math.min(W - 56, cw * 7.2));
    const old = {};
    box.querySelectorAll('.card').forEach(c => { old[c.dataset.code] = c; });
    const myTurn = st.toAct === st.you && st.phase === 'playing';
    cards.forEach((code, k) => {
      let el = old[code];
      const isNew = !el;
      if (isNew) { el = createCard(code, { instant: true }); box.appendChild(el); }
      delete old[code];
      el.style.setProperty('--cw', cw + 'px');
      const legal = st.legal.includes(code);
      el.classList.toggle('playable', myTurn && legal);
      el.classList.toggle('blocked', myTurn && !legal);
      el.classList.toggle('sel', this.sel === code);
      el.classList.toggle('trumpc', !!st.trump && code[1] === st.trump[1]);
      const p = pos[k];
      const up = this.sel === code ? 26 : myTurn && legal ? 10 : 0;
      el.style.zIndex = String(k + 1);
      el.style.transform = `translate(${8 + p.x}px, ${p.lift - up}px) rotate(${p.rot}deg)`;
      if (isNew) el.animate([{ transform: `translate(${W / 2 - cw / 2}px, -160px) rotate(${p.rot - 40}deg) scale(.5)`, opacity: 0 }, { opacity: 1 }],
        { duration: S.ms(380), delay: k * S.ms(45), easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'backwards' });
    });
    Object.values(old).forEach(c => c.remove());
    box.style.height = Math.round(cw * 1.4 + 34) + 'px';
  }

  renderDock(st) {
    document.getElementById('dock').classList.remove('my-turn');
    const wb = document.getElementById('wait-bar');
    let html;
    if (st.you < 0) html = `<div class="wait-msg">${st.seats.some(p => !p) ? '👀 Toque em <b>＋ Sentar</b>. Quem senta à sua frente é seu parceiro.' : 'Mesa cheia — assistindo 🍿'}</div>`;
    else if (st.toAct === st.you && st.phase === 'playing') html = `<div class="wait-msg go">Sua vez! Arraste a carta para a mesa (ou toque 2×).</div>`;
    else if (st.phase === 'playing' || st.phase === 'trick') html = `<div class="wait-msg">Vez de <b>${esc(st.seats[st.toAct] ? st.seats[st.toAct].name : '…')}</b></div>`;
    if (st.you < 0 && st.phase !== 'waiting') html = '<div class="wait-msg">👀 Assistindo a partida</div>';
    else html = '<div class="wait-msg">&nbsp;</div>';
    if (wb.innerHTML !== html) wb.innerHTML = html;
    const hn = document.getElementById('my-hand-name');
    hn.classList.remove('show');
  }

  showResult(st) {
    const r = st.result;
    if (!r || r.aborted) return;
    const mt = st.you >= 0 ? st.you % 2 : 0;
    const names = t => [0, 1, 2, 3].filter(i => i % 2 === t && st.seats[i]).map(i =>
      `<span class="mini-av">${avatarHTML(st.seats[i].name, st.seats[i].photo)}</span>`).join('');
    const won = r.gain[mt] > 0, lost = r.gain[1 - mt] > 0;
    let title = r.tie ? 'Empate 60 a 60' : won ? `+${r.gain[mt]} ${r.gain[mt] > 1 ? 'jogos' : 'jogo'} para ${st.you >= 0 ? 'nós' : 'a Equipa A'}!` : `+${r.gain[1 - mt]} ${r.gain[1 - mt] > 1 ? 'jogos' : 'jogo'} para ${st.you >= 0 ? 'eles' : 'a Equipa B'}`;
    if (r.matchWinner !== -1) title = (r.matchWinner === mt ? (st.you >= 0 ? '🏆 Ganhamos a partida!' : '🏆 Equipa A venceu!') : (st.you >= 0 ? 'Eles ganharam a partida' : '🏆 Equipa B venceu!'));
    const ov = document.getElementById('overlay');
    ov.innerHTML = `
      <div class="ov-card ${won ? 'good' : lost ? 'bad' : ''}">
        <h3>${title}</h3>
        <div class="ov-teams">
          <div class="ov-team"><div class="ov-avs">${names(mt)}</div><b class="big">${r.points[mt]}</b><small>pontos</small></div>
          <div class="ov-vs">×</div>
          <div class="ov-team"><div class="ov-avs">${names(1 - mt)}</div><b class="big">${r.points[1 - mt]}</b><small>pontos</small></div>
        </div>
        <div class="ov-sub">Partida: <b>${r.match[mt]}</b> × <b>${r.match[1 - mt]}</b> (a 4 jogos)</div>
      </div>`;
    ov.classList.add('show');
    if (won && st.you >= 0) { play('win'); if (r.points[mt] === 120) this.app.confetti(); }
    else if (lost && st.you >= 0) play('lose');
  }

  hideResult() { document.getElementById('overlay').classList.remove('show'); }
}
