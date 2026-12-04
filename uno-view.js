// UNO: monte, descarte com cor da vez, sentido do jogo, +2/+4 acumulando e leque de cartas
import { createUnoCard } from './cards.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';
import { fanLayout } from './sueca-view.js';

const COLOR_NAME = { r: 'Vermelho', y: 'Amarelo', g: 'Verde', b: 'Azul' };
const COLOR_HEX = { r: '#e8394f', y: '#f6c12b', g: '#1fa463', b: '#2a6fdb' };
const $ = s => document.querySelector(s);
const rotOf = id => ((id * 47) % 34) - 17;

export class UnoView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.sel = [];
    const hand = document.getElementById('hand');
    hand.addEventListener('click', e => {
      if (this.app.game() !== 'uno') return;
      const c = e.target.closest('.uno');
      if (c && !(c._noClick && Date.now() - c._noClick < 400)) this.tapCard(Number(c.dataset.id));
    });
    stage.enableDrag(hand, '.uno', {
      canDrag: el => {
        const st = this.st, id = Number(el.dataset.id);
        return this.app.game() === 'uno' && st && st.toAct === st.you && (this.sel.includes(id) || st.legal.includes(id));
      },
      onDrop: el => {
        const id = Number(el.dataset.id);
        const ids = this.sel.includes(id) ? this.sel : [id];
        this.playIds(ids);
      }
    });
    document.getElementById('wait-bar').addEventListener('click', e => {
      if (this.app.game() !== 'uno') return;
      const b = e.target.closest('[data-uno]');
      if (!b) return;
      if (b.dataset.uno === 'multi') { this.playIds(this.sel); return; }
      if (b.dataset.uno === 'one') { this.playIds(this.sel.slice(0, 1)); return; }
      if (b.dataset.uno === 'all') { this.playIds(this.allSame(b.dataset.top)); return; }
      if (b.dataset.uno === 'clear') { this.sel = []; this.renderHand(this.st); this.renderDock(this.st); return; }
      this.send({ type: b.dataset.uno });
    });
    document.getElementById('stage').addEventListener('click', e => {
      if (this.app.game() !== 'uno') return;
      if (e.target.closest('#uno-deck') && this.st && this.st.toAct === this.st.you && this.st.drawn == null) this.send({ type: 'draw' });
      const cp = e.target.closest('[data-color]');
      if (cp) { const ids = this.pendingWild; this.closePicker(); if (ids) this.send({ type: 'play', cards: ids, color: cp.dataset.color }); }
      if (e.target.closest('#color-picker') && !cp) this.closePicker();
    });
  }

  mount(st) {
    document.getElementById('game-layer').innerHTML = `
      <div class="dir-ring" id="dir-ring"><i></i><i></i></div>
      <div class="color-glow" id="color-glow"></div>
      <div class="uno-pile" id="uno-deck"><span class="deck-count" id="deck-count"></span></div>
      <div class="uno-discard" id="uno-discard"></div>
      <div class="pending-badge" id="pending-badge"></div>
      <div class="color-picker" id="color-picker"><div class="cp-box"><h4>Escolha a cor</h4><div class="cp-grid">
        <button data-color="r" style="--c:${COLOR_HEX.r}">Vermelho</button><button data-color="y" style="--c:${COLOR_HEX.y}">Amarelo</button>
        <button data-color="g" style="--c:${COLOR_HEX.g}">Verde</button><button data-color="b" style="--c:${COLOR_HEX.b}">Azul</button></div></div></div>`;
    document.getElementById('hud').innerHTML = `<div class="hud-box" id="hud-uno"><small>Meta</small><b>${st.target} pts</b></div>`;
    document.getElementById('hand').innerHTML = '';
    const deck = $('#uno-deck');
    for (let k = 0; k < 4; k++) { const b = createUnoCard(null); b.style.setProperty('--k', k); deck.prepend(b); }
    this.lastSeq = Math.max(0, ...st.ev.map(e => e.seq));
    this.discardIds = '';
    this.S.onLayout = () => { this.place(); this.render(this.st); };
    this.S.seatEls.forEach(el => { el.querySelector('.seat-cards').innerHTML = ''; });
  }

  handCw() {
    const W = this.S.stage.clientWidth, H = this.S.stage.clientHeight;
    return Math.round(Math.max(48, Math.min(W > H ? 80 : 66, W / 6.6, H / 7.5)));
  }

  place() {
    const S = this.S, g = S.g;
    if (!g) return;
    const c = S.project(0, -g.th * 0.04);
    this.center = c;
    const cw = Math.round(Math.max(46, Math.min(84, Math.min(g.tw, g.th) * 0.2)) * c.f);
    this.cw = cw;
    const gap = cw * 0.75;
    this.deckPos = { x: c.x - gap, y: c.y };
    this.discPos = { x: c.x + gap, y: c.y };
    const set = (id, p, w) => { const el = document.getElementById(id); if (el) Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px' }); if (el && w) el.style.setProperty('--cw', w + 'px'); };
    set('uno-deck', this.deckPos, cw);
    set('uno-discard', this.discPos, cw);
    set('color-glow', this.discPos, cw);
    set('pending-badge', { x: this.discPos.x + cw * 0.55, y: this.discPos.y - cw * 0.75 });
    set('dir-ring', c, cw);
    Object.assign(S.centerMsg.style, { left: c.x + 'px', top: c.y + cw * 1.05 + 'px' });
  }

  update(st) {
    const prev = this.st;
    const S = this.S;
    this.st = st;
    const handSpace = Math.round(this.handCw() * 1.45) + 18;
    const rebuilt = S.configure({ key: 'uno:' + st.id, n: st.maxSeats, you: st.you, handSpace: st.you >= 0 ? handSpace : 0, kind: 'cards' });
    if (rebuilt || !prev || prev.id !== st.id) { this.mount(st); this.place(); this.render(st); this.turn(null, st); return; }
    if (prev.you !== st.you) this.place();

    const handRects = {};
    document.querySelectorAll('#hand .uno').forEach(c => { handRects[c.dataset.id] = this.S.rel(c); });
    const evs = st.ev.filter(e => e.seq > this.lastSeq);
    this.lastSeq = Math.max(this.lastSeq, ...st.ev.map(e => e.seq));
    if (evs.find(e => e.type === 'deal')) this.handHiddenUntil = performance.now() + S.ms(2000);

    this.render(st);

    let delay = 0;
    evs.forEach(e => {
      if (e.type === 'deal') this.dealAnim(st);
      if (e.type === 'play') {
        const played = e.cards || [e.card];
        played.forEach((card, k) => {
          const el = document.querySelector(`#uno-discard .uno[data-id="${card.id}"]`);
          if (!el) return;
          const from = e.seat === st.you && handRects[card.id] ? handRects[card.id] : S.seatPos[e.seat];
          const to = S.rel(el);
          const rot = rotOf(card.id);
          el.animate([
            { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) rotate(${rot - 120}deg) scale(${e.seat === st.you ? 1.15 : 0.55})` },
            { transform: `translateY(-14px) rotate(${rot}deg) scale(1.15)`, offset: 0.72 },
            { transform: `rotate(${rot}deg)` }
          ], { duration: S.ms(430), delay: k * S.ms(170), easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'backwards' });
        });
        if (played.length > 1) S.later(S.ms(300), () => S.pop({ x: this.discPos.x, y: this.discPos.y - this.cw * 1.1 }, `${played.length}× ${played[0].v}!`, 'gold big'));
        play(e.card.v === 'F' || e.card.v === 'D' ? 'slam' : 'card');
        if (e.card.c === 'w') S.later(S.ms(380), () => this.splash(e.color));
        if (e.card.v === 'R') { const ring = $('#dir-ring'); ring.classList.remove('spin'); void ring.offsetWidth; ring.classList.add('spin'); S.later(S.ms(200), () => S.pop(this.center, '⇄ Inverteu!', 'gold')); }
        if (e.pending) { const pb = $('#pending-badge'); pb.classList.remove('boom'); void pb.offsetWidth; pb.classList.add('boom'); }
      }
      if (e.type === 'skip') S.later(S.ms(350), () => { S.pop({ x: S.seatPos[e.seat].x, y: S.seatPos[e.seat].y - 40 }, '🚫', 'big'); S.bubble(e.seat, 'Bloqueado!', 't-allin'); });
      if (e.type === 'draw') {
        const n = Math.min(e.n, 8);
        const target = e.seat === st.you ? { x: S.stage.clientWidth / 2, y: S.stage.clientHeight - this.handCw() * 0.7 } : S.seatPos[e.seat];
        for (let k = 0; k < n; k++) {
          const b = createUnoCard(null);
          b.style.setProperty('--cw', this.cw + 'px');
          S.fly(b, this.deckPos, target, { arc: 30, s0: 1, s1: e.seat === st.you ? 1 : 0.5, o0: 1, o1: e.seat === st.you ? 0.6 : 0, dur: 380, delay: delay + k * S.ms(90), r1: Math.random() * 40 - 20 });
        }
        S.later(delay, () => play('card'));
        if (e.forced) S.later(S.ms(200), () => { S.pop({ x: S.seatPos[e.seat].x, y: S.seatPos[e.seat].y - 40 }, `+${e.n}`, 'red big'); play('lose'); });
        else if (e.n > 1) S.bubble(e.seat, `Comprou ${e.n}`, 't-call');
        delay += S.ms(120);
      }
      if (e.type === 'pass') S.bubble(e.seat, 'Passou', 't-fold');
      if (e.type === 'uno') S.later(S.ms(300), () => { S.pop({ x: S.seatPos[e.seat].x, y: S.seatPos[e.seat].y - 50 }, 'UNO!', 'uno'); play('uno'); if (this.app.settings().vibrate) vibrate(30); });
      if (e.type === 'reshuffle') S.pop(this.deckPos, 'Embaralhando…', 'gold');
      if (e.type === 'win') {
        S.later(S.ms(300), () => {
          S.rays(S.seatPos[e.seat]);
          if (e.seat === st.you) { this.app.confetti(); play('win'); } else play('lose');
        });
      }
    });
    this.turn(prev, st);
    if (st.phase === 'roundEnd' && prev.phase !== 'roundEnd') S.later(S.ms(900), () => this.showResult(this.st));
    if (st.phase !== 'roundEnd') document.getElementById('overlay').classList.remove('show');
  }

  turn(prev, st) {
    const myTurnKey = st.toAct + ':' + st.drawn;
    if (!prev || prev.toAct !== st.toAct || this.turnKey !== myTurnKey) {
      if (!prev || prev.toAct !== st.toAct) this.S.setTurn(st.toAct, st.turnLeft, st.turnTime, st.toAct >= 0 && st.toAct === st.you);
      this.sel = st.drawn != null ? [st.drawn] : [];
      if (prev && prev.toAct !== st.toAct && st.toAct >= 0 && st.toAct === st.you) { play('turn'); if (this.app.settings().vibrate) vibrate([20, 40, 20]); }
      this.renderHand(st);
    }
    this.turnKey = myTurnKey;
  }

  dealAnim(st) {
    const S = this.S;
    const wait = S.shuffle(this.center, () => createUnoCard(null), this.cw);
    const seats = st.seats.map((p, i) => (p && p.inRound ? i : -1)).filter(i => i >= 0);
    for (let k = 0; k < 7; k++) {
      seats.forEach((i, j) => {
        S.later(wait + (k * seats.length + j) * S.ms(55), () => {
          const b = createUnoCard(null);
          b.style.setProperty('--cw', this.cw * 0.8 + 'px');
          const to = i === st.you ? { x: S.stage.clientWidth / 2, y: S.stage.clientHeight - 60 } : S.seatPos[i];
          S.fly(b, this.deckPos, to, { arc: 30, s0: 0.8, s1: 0.6, o0: 1, o1: 0, dur: 360, r1: Math.random() * 60 - 30 });
          if (j === 0) play('card');
        });
      });
    }
    const total = wait + 7 * seats.length * S.ms(55) + S.ms(380);
    this.handHiddenUntil = performance.now() + total;
    S.later(total, () => { this.render(this.st); play('flip'); });
  }

  splash(color) {
    const S = this.S;
    const el = document.createElement('div');
    el.className = 'splash';
    el.style.setProperty('--c', COLOR_HEX[color]);
    el.style.left = this.discPos.x + 'px';
    el.style.top = this.discPos.y + 'px';
    S.fx.appendChild(el);
    setTimeout(() => el.remove(), S.ms(900));
    S.pop({ x: this.discPos.x, y: this.discPos.y - this.cw }, COLOR_NAME[color], 'gold');
  }

  tapCard(id) {
    const st = this.st;
    if (!st || st.toAct !== st.you) return;
    const card = st.hand.find(k => k.id === id);
    if (!card) return;
    if (this.sel.includes(id)) { this.playIds(this.sel); return; }
    const first = this.sel.length ? st.hand.find(k => k.id === this.sel[0]) : null;
    // acrescenta outra carta com o mesmo número
    if (first && st.drawn == null && /^[0-9]$/.test(first.v) && card.v === first.v) {
      this.sel.push(id);
      play('click');
      this.renderHand(st); this.renderDock(st);
      return;
    }
    if (!st.legal.includes(id)) { play('lose'); this.app.toast(st.pending ? `Só +2/+4 agora, ou compre ${st.pending}.` : 'Essa carta não combina com a mesa.', true); return; }
    this.sel = [id];
    play('click');
    this.renderHand(st); this.renderDock(st);
  }

  // cartas com o mesmo número da selecionada (só número, e não vale com a carta recém-comprada)
  companions() {
    const st = this.st;
    if (!st || this.sel.length !== 1 || st.drawn != null) return [];
    const f = st.hand.find(k => k.id === this.sel[0]);
    if (!f || !/^[0-9]$/.test(f.v) || !st.legal.includes(f.id)) return [];
    return st.hand.filter(k => k.v === f.v && k.id !== f.id);
  }

  // todas as iguais de uma vez: a escolhida primeiro, e a da cor pedida por último (é a cor que fica na mesa)
  allSame(top) {
    const comp = this.companions();
    const last = comp.find(k => k.c === top) || comp[comp.length - 1];
    return [this.sel[0], ...comp.filter(k => k !== last).map(k => k.id), last.id];
  }

  playIds(ids) {
    const st = this.st;
    if (!ids || !ids.length || !st) return;
    if (!st.legal.includes(ids[0])) { this.app.toast('A primeira carta precisa combinar com a mesa.', true); return; }
    const first = st.hand.find(k => k.id === ids[0]);
    if (first && first.c === 'w') { this.openPicker(ids); return; }
    this.send({ type: 'play', cards: ids });
  }

  openPicker(ids) { this.pendingWild = ids; $('#color-picker').classList.add('show'); play('pop'); }
  closePicker() { this.pendingWild = null; const p = $('#color-picker'); if (p) p.classList.remove('show'); }

  send(data) {
    if (this.app.settings().vibrate) vibrate(12);
    this.sel = [];
    this.app.emit('table:action', data).then(r => { if (r.error) this.app.toast(r.error, true); });
  }

  render(st) {
    if (!st) return;
    const S = this.S;
    st.seats.forEach((p, i) => {
      if (!p) { S.renderSeat(i, null, { canSit: st.you === -1 }); return; }
      S.renderSeat(i, p, {
        pc: p.pc,
        me: i === st.you, turn: st.toAct === i, away: !p.inRound && st.phase !== 'waiting',
        tag: !p.inRound && st.phase !== 'waiting' ? 'PRÓXIMA' : p.cards === 1 ? 'UNO!' : '',
        subText: `${p.score} pts`, count: i !== st.you && p.inRound ? p.cards : null
      });
      const box = S.seatEls[i].querySelector('.seat-cards');
      const n = i === st.you ? 0 : Math.min(p.cards, 7);
      if (box.childElementCount !== n) {
        box.innerHTML = '';
        for (let k = 0; k < n; k++) {
          const b = createUnoCard(null, { small: true });
          b.style.transform = `rotate(${(k - (n - 1) / 2) * 9}deg)`;
          box.appendChild(b);
        }
      }
      box.style.display = n ? '' : 'none';
      box.classList.toggle('one', p.cards === 1);
    });

    // descarte
    const disc = $('#uno-discard');
    const ids = st.discard.map(k => k.id).join(',');
    if (ids !== this.discardIds) {
      this.discardIds = ids;
      disc.innerHTML = '';
      st.discard.forEach(k => {
        const el = createUnoCard(k);
        el.style.transform = `rotate(${rotOf(k.id)}deg)`;
        disc.appendChild(el);
      });
    }
    const glow = $('#color-glow');
    glow.style.setProperty('--c', st.color ? COLOR_HEX[st.color] : 'transparent');
    glow.classList.toggle('on', !!st.color && st.phase !== 'waiting');
    $('#dir-ring').classList.toggle('ccw', st.dir === -1);
    $('#dir-ring').classList.toggle('on', st.phase === 'playing');
    const pb = $('#pending-badge');
    pb.textContent = st.pending ? '+' + st.pending : '';
    pb.classList.toggle('show', st.pending > 0);
    const dc = $('#deck-count');
    if (dc) dc.textContent = st.phase === 'waiting' ? '' : st.deckCount;
    $('#uno-deck').classList.toggle('can', st.toAct === st.you && st.you >= 0 && st.drawn == null && st.phase === 'playing');
    $('#uno-deck').style.visibility = st.phase === 'waiting' && !st.discard.length ? 'hidden' : '';

    let msg = '';
    if (st.phase === 'waiting') {
      const n = st.seats.filter(Boolean).length;
      msg = n < 2 ? '<span class="dots">Esperando jogadores</span>' : '<span class="dots">Embaralhando</span>';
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
    const pos = fanLayout(cards.length, W - 16, cw, Math.min(W - 56, cw * 8));
    const old = {};
    box.querySelectorAll('.uno').forEach(c => { old[c.dataset.id] = c; });
    const myTurn = st.toAct === st.you && st.phase === 'playing';
    cards.forEach((k, idx) => {
      let el = old[k.id];
      const isNew = !el;
      if (isNew) { el = createUnoCard(k); box.appendChild(el); }
      delete old[k.id];
      el.style.setProperty('--cw', cw + 'px');
      const legal = st.legal.includes(k.id);
      el.classList.toggle('playable', myTurn && legal);
      el.classList.toggle('blocked', myTurn && !legal);
      const si = this.sel.indexOf(k.id);
      el.classList.toggle('sel', si !== -1);
      el.dataset.n = si !== -1 && this.sel.length > 1 ? si + 1 : '';
      const companion = myTurn && this.sel.length && si === -1 && (() => { const f = st.hand.find(x => x.id === this.sel[0]); return f && /^[0-9]$/.test(f.v) && f.v === k.v && st.drawn == null; })();
      el.classList.toggle('companion', !!companion);
      if (companion) el.classList.remove('blocked');
      const p = pos[idx];
      const up = si !== -1 ? 28 : myTurn && (legal || companion) ? 12 : 0;
      el.style.zIndex = String(idx + 1);
      el.style.transform = `translate(${8 + p.x}px, ${p.lift - up}px) rotate(${p.rot}deg)`;
      if (isNew) el.animate([{ transform: `translate(${W / 2 - cw / 2}px, -180px) rotate(${p.rot - 30}deg) scale(.5)`, opacity: 0 }, { opacity: 1 }],
        { duration: S.ms(360), delay: Math.min(idx, 10) * S.ms(30), easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'backwards' });
    });
    Object.values(old).forEach(c => c.remove());
    box.style.height = Math.round(cw * 1.45 + 34) + 'px';
  }

  renderDock(st) {
    document.getElementById('dock').classList.remove('my-turn');
    const wb = document.getElementById('wait-bar');
    let html;
    const myTurn = st.toAct === st.you && st.phase === 'playing' && st.you >= 0;
    if (st.you < 0) html = `<div class="wait-msg">${st.seats.some(p => !p) ? '👀 Toque em <b>＋ Sentar</b> para entrar na próxima rodada.' : 'Mesa cheia — assistindo 🍿'}</div>`;
    else if (myTurn && st.drawn != null) html = `<div class="wait-msg go">Comprou uma que serve! Jogue ela ou passe.</div><button class="btn btn-ghost" data-uno="pass">Passar a vez</button>`;
    else if (myTurn && st.pending) html = `<button class="btn btn-danger" data-uno="draw">Comprar +${st.pending}</button><div class="wait-msg go">ou jogue um +2/+4 para acumular</div>`;
    else if (myTurn && this.sel.length > 1) html = `<button class="btn btn-primary" data-uno="multi">Jogar ${this.sel.length} cartas</button><button class="btn btn-ghost" data-uno="clear">Limpar</button>`;
    else if (myTurn && this.companions().length) {
      // tem outras com o mesmo número: um toque joga todas, escolhendo a cor que fica por cima
      const comp = this.companions(), f = st.hand.find(k => k.id === this.sel[0]);
      const tops = [...new Set(comp.map(k => k.c))];
      const SHORT = { r: 'Verm.', y: 'Amar.', g: 'Verde', b: 'Azul' };
      html = `<button class="btn btn-ghost btn-sm" data-uno="one">Só esta</button>
        <div class="uno-all"><span><b>${comp.length + 1}</b> cartas ${esc(f.v)} juntas${tops.length > 1 ? ' · por cima:' : ''}</span>${tops.map(c => `<button class="btn uno-top" data-uno="all" data-top="${c}" style="--c:${COLOR_HEX[c]}" title="Fica ${COLOR_NAME[c]} na mesa">${tops.length > 1 ? SHORT[c] : '▶ Jogar'}</button>`).join('')}</div>`;
    }
    else if (myTurn) html = `<button class="btn btn-primary" data-uno="draw">🂠 Comprar</button><div class="wait-msg go">${st.legal.length ? 'Sua vez! Arraste para a mesa ou toque 2×.' : 'Nenhuma carta serve — compre.'}</div>`;
    else if (st.phase === 'playing' && st.you < 0) html = '<div class="wait-msg">👀 Assistindo a partida</div>';
    else if (st.phase === 'playing') html = `<div class="wait-msg">Vez de <b>${esc(st.seats[st.toAct] ? st.seats[st.toAct].name : '…')}</b>${st.seats[st.you] && !st.seats[st.you].inRound ? ' · você entra na próxima rodada' : ''}</div>`;
    else html = '<div class="wait-msg">&nbsp;</div>';
    if (wb.innerHTML !== html) wb.innerHTML = html;
    document.getElementById('my-hand-name').classList.remove('show');
  }

  showResult(st) {
    const r = st.result;
    if (!r || r.aborted || st.phase !== 'roundEnd') return;
    const w = st.seats[r.winner];
    const rows = st.seats.map((p, i) => p ? { p, i, s: r.scores[i] ?? p.score } : null).filter(Boolean).sort((a, b) => b.s - a.s);
    const ov = document.getElementById('overlay');
    ov.innerHTML = `
      <div class="ov-card ${r.winner === st.you ? 'good' : ''}">
        <div class="ov-winner"><span class="mini-av big">${avatarHTML(w ? w.name : '?', w ? w.photo : null)}</span></div>
        <h3>${r.champion ? '🏆 ' : ''}${esc(w ? w.name : 'Alguém')} ${r.champion ? 'é o campeão!' : 'bateu!'}</h3>
        <div class="ov-sub">+${r.points} pontos com as cartas que sobraram</div>
        <div class="ov-rank">${rows.map((x, k) => `<div class="ov-row ${x.i === r.winner ? 'me' : ''}"><span>${k + 1}º</span><span class="mini-av">${avatarHTML(x.p.name, x.p.photo)}</span><span class="nm">${esc(x.p.name)}</span><b>${x.s}</b></div>`).join('')}</div>
        <div class="ov-sub">Primeiro a ${st.target} pontos é campeão</div>
      </div>`;
    ov.classList.add('show');
  }
}
