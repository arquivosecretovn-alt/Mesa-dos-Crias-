// Magnata: tabuleiro com as cidades dos crias, peões com a foto de cada um, dados animados,
// cartas, imóveis, negociação e falência. As regras ficam no servidor.
import { BOARD, GROUPS } from './magnata-board.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

const $ = s => document.querySelector(s);
const money = v => '$' + Math.round(v).toLocaleString('pt-BR');
const GROUP_IDX = GROUPS.map((_, g) => BOARD.filter(b => b.g === g).map(b => b.i));
const BUYABLE = b => b.k === 'prop' || b.k === 'rail' || b.k === 'util';
const ICON = { go: '🏁', chest: '🎁', chance: '🍀', tax: '💸', rail: '🚆', util: '💡', jail: '🚔', free: '🏖️', gojail: '👮' };
const RAIL_ICON = { 5: '✈️', 15: '🚂', 25: '🚇', 35: '🚄' };
const UTIL_ICON = { 12: '💡', 28: '🚰' };

// posição de cada casa na grade 11×11 (o Início fica no canto inferior direito)
function cellPos(i) {
  if (i <= 10) return { r: 11, c: 11 - i, side: 'b' };
  if (i <= 20) return { r: 11 - (i - 10), c: 1, side: 'l' };
  if (i <= 30) return { r: 1, c: 1 + (i - 20), side: 't' };
  return { r: 1 + (i - 30), c: 11, side: 'r' };
}
const short = n => n.replace('Avenida', 'Av.').replace('Estação', 'Est.').replace('Companhia', 'Cia.').replace('Aeroporto do', 'Aerop.');

const PROP_ICON = { 1: '🏘️', 3: '🧺', 6: '🌿', 8: '🌄', 9: '⛰️', 11: '🎶', 13: '🏖️', 14: '🌅', 16: '⛵', 18: '🌊', 19: '🏛️', 21: '🍺', 23: '⚛️', 24: '🏰',
  26: '🎸', 27: '🍷', 29: '🥧', 31: '☕', 32: '🛍️', 34: '🏝️', 37: '💎', 39: '👜' };
// silhueta das cidades no centro do tabuleiro (desenho próprio)
const SKYLINE = `<svg class="mc-sky" viewBox="0 0 400 70" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <path d="M0 70 L0 52 L18 40 L30 46 L44 22 L50 30 L54 8 L60 30 L68 26 L84 44 L96 38 L110 50 L110 70Z" class="m"/>
  <path d="M120 70 V48 H128 V40 H136 V48 H146 V34 H156 V48 H162 V70Z" class="b"/>
  <path d="M168 70 Q200 22 232 70" class="br"/><path d="M168 70 Q200 30 232 70 M176 70 V58 M188 70 V48 M200 70 V44 M212 70 V48 M224 70 V58" class="brl"/>
  <g class="at"><circle cx="262" cy="28" r="5"/><circle cx="250" cy="40" r="4"/><circle cx="274" cy="40" r="4"/><circle cx="262" cy="52" r="4"/><circle cx="250" cy="16" r="3.4"/><circle cx="274" cy="16" r="3.4"/>
  <path d="M262 28 L250 40 M262 28 L274 40 M262 28 L262 52 M262 28 L250 16 M262 28 L274 16 M262 56 V70 M256 70 L262 56 L268 70"/></g>
  <path d="M290 70 V54 Q290 48 296 48 H326 Q332 48 332 54 V70Z M294 56 h8 v6 h-8z M306 56 h8 v6 h-8z M318 56 h8 v6 h-8z M311 48 V40 L320 38" class="tr"/>
  <path d="M340 70 V44 H352 V30 H362 V44 H372 V36 H384 V70Z M400 70 V50 H388 V70Z" class="b"/>
</svg>`;
const CUBE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
function cubeHTML() {
  return `<div class="cube">${[1, 6, 3, 4, 5, 2].map(v => `<div class="cf f${v}">${dieFace(v)}</div>`).join('')}</div>`;
}
function dieFace(v) {
  const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[v] || [];
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<i class="${pips.includes(k) ? 'on' : ''}"></i>`).join('');
}

export class MagnataView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.queue = [];
    this.busy = false;
    this.lastSeq = 0;
    this.modal = null;
  }

  mount(st) {
    document.getElementById('game-layer').innerHTML = `
      <div class="war-players mono-players" id="mono-players"></div>
      <div class="mono-wrap" id="mono-wrap">
        <div class="mono-cam" id="mono-cam"><div class="mono-board" id="mono-board">
          ${BOARD.map(b => this.cellHTML(b)).join('')}
          <div class="mono-center" id="mono-center">
            ${SKYLINE}
            <div class="mc-deck chance" id="deck-chance"><i></i><i></i><span>🍀<b>SORTE</b></span></div>
            <div class="mc-deck chest" id="deck-chest"><i></i><i></i><span>🎁<b>SURPRESA</b></span></div>
            <div class="mc-logo"><span>MAGNATA</span><small>edição dos crias</small></div>
            <div class="mc-dice" id="mc-dice"><div class="d3">${cubeHTML()}</div><div class="d3">${cubeHTML()}</div></div>
            <div class="mc-last" id="mc-last"></div>
            <div class="mc-card" id="mc-card"></div>
          </div>
          <div class="mono-tokens" id="mono-tokens"></div>
        </div></div>
        <div class="war-zoom mono-zoom"><button data-z="in" title="Aproximar">＋</button><button data-z="out" title="Afastar">－</button><button data-z="fit" title="Ver o tabuleiro todo">⤢</button><button data-z="follow" title="Seguir a vez">🎯</button></div>
        <div class="mono-tip" id="mono-tip"></div>
      </div>
      <div class="war-modal mono-modal" id="mono-modal"></div>`;
    document.getElementById('hud').innerHTML = '';
    document.getElementById('hand').innerHTML = '';
    this.cells = BOARD.map(b => document.querySelector(`.mcell[data-i="${b.i}"]`));
    $('#mono-board').onclick = e => { if (this._dragged) return; const c = e.target.closest('.mcell'); if (c) { play('click'); this.openModal('prop', Number(c.dataset.i)); } };
    $('#game-layer').querySelector('.mono-zoom').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      play('click');
      const z = b.dataset.z;
      if (z === 'fit') { this.follow = false; this.cam = { z: 1, x: 0, y: 0 }; this.applyCam(true); }
      else if (z === 'follow') { this.follow = true; this.cam.z = Math.max(this.cam.z, this.zoomDefault()); this.focusTurn(true); }
      else this.zoomBy(z === 'in' ? 1.35 : 1 / 1.35);
      this.paintZoomBtns();
    };
    $('#mono-modal').onclick = e => this.onModal(e);
    this.initTip();
    this.spins = [[0, 0], [0, 0]];
    this.dPos = st.seats.map(p => (p ? p.pos : 0));
    this.cash = st.seats.map(p => (p ? p.cash : 0));
    this.lastSeq = Math.max(0, ...st.ev.map(e => e.seq));
    this.queue = [];
    this.busy = false;
    this.tokens = {};
    this.cam = { z: 1, x: 0, y: 0 };
    this._zInit = false;
    this.follow = false;
    // no celular em pé o tabuleiro fica pequeno: começa mais perto, seguindo quem joga (ver fitBoard)
    this.fitBoard();
    this.initCam();
    this.paintZoomBtns();
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => { this.fitBoard(); this.placeTokens(true); });
    this.ro.observe($('#mono-wrap'));
    this.S.onLayout = () => { this.fitBoard(); this.placeTokens(true); };
  }

  cellHTML(b) {
    const p = cellPos(b.i);
    const corner = [0, 10, 20, 30].includes(b.i);
    const grp = b.k === 'prop' ? GROUPS[b.g] : null;
    const icon = b.k === 'rail' ? RAIL_ICON[b.i] : b.k === 'util' ? UTIL_ICON[b.i] : b.k === 'prop' ? PROP_ICON[b.i] : ICON[b.k] || '';
    return `<div class="mcell s-${p.side} ${corner ? 'corner' : ''} k-${b.k}" data-i="${b.i}" style="grid-row:${p.r};grid-column:${p.c};${grp ? `--g:${grp.color}` : ''}">
      ${grp ? '<i class="mc-strip"><span class="mc-houses"></span></i>' : ''}
      <div class="mc-body">${icon ? `<span class="mc-ico">${icon}</span>` : ''}<span class="mc-name">${esc(corner ? b.name : short(b.name))}</span>${b.price ? `<span class="mc-price">${money(b.price)}</span>` : b.amount ? `<span class="mc-price">${money(b.amount)}</span>` : ''}</div>
      <i class="mc-own"></i><span class="mc-owner"></span></div>`;
  }

  fitBoard() {
    const wrap = $('#mono-wrap');
    const bd = $('#mono-board');
    if (!wrap || !bd) return;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    const tilt = w > h * 1.25 && h > 480;
    const size = Math.max(240, Math.min(w - 8, (h - 8) * (tilt ? 0.9 : 1), 980));
    bd.style.width = bd.style.height = size + 'px';
    bd.style.setProperty('--u', (size / 12.4).toFixed(2) + 'px');
    wrap.classList.toggle('tilt', tilt && (!this.cam || this.cam.z <= 1.01));
    this.size = size;
    // zoom inicial só depois que a tela tem tamanho de verdade
    if (this.cam && !this._zInit && w > 100 && h > 100) { this._zInit = true; this.cam.z = this.zoomDefault(); this.follow = this.cam.z > 1; this.paintZoomBtns(); this.focusTurn(false); }
    if (this.cam) this.applyCam(false);
  }

  // ---------- câmera: zoom, arrastar e seguir a vez ----------
  zoomDefault() {
    const wrap = $('#mono-wrap');
    if (!wrap) return 1;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return 1;
    return w < 620 && h > w * 1.15 ? Math.min(1.8, (h / w) * 1.1) : 1;
  }

  clampCam() {
    const wrap = $('#mono-wrap');
    if (!wrap || !this.size) return;
    const c = this.cam, S = this.size;
    c.z = Math.max(1, Math.min(3, c.z));
    const mx = Math.max(0, (S * c.z - wrap.clientWidth) / 2 + 12), my = Math.max(0, (S * c.z - wrap.clientHeight) / 2 + 12);
    c.x = Math.max(-mx, Math.min(mx, c.x));
    c.y = Math.max(-my, Math.min(my, c.y));
  }

  applyCam(animate, ms = 550) {
    const cam = $('#mono-cam');
    if (!cam) return;
    this.clampCam();
    const c = this.cam;
    cam.style.transition = animate ? `transform ${this.S.ms(ms)}ms cubic-bezier(.2,.8,.25,1)` : 'none';
    cam.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px) scale(${c.z.toFixed(3)})`;
    const wrap = $('#mono-wrap');
    if (wrap) { wrap.classList.toggle('zoomed', c.z > 1.01); wrap.classList.toggle('tilt', wrap.classList.contains('tilt') && c.z <= 1.01); }
  }

  // centra um ponto do tabuleiro (coordenadas dentro dele) na tela
  camTo(px, py, animate = true, ms) {
    if (!this.size || this.cam.z <= 1.01) return;
    const S = this.size;
    this.cam.x = (S / 2 - px) * this.cam.z;
    this.cam.y = (S / 2 - py) * this.cam.z;
    this.applyCam(animate, ms);
  }

  camCell(i, animate = true, ms) { if (!this.follow || !this.cells) return; const c = this.cellCenter(i); this.camTo(c.x, c.y, animate, ms); }
  camCenter() { if (this.follow && this.size) this.camTo(this.size / 2, this.size / 2); }
  focusTurn(animate = true) {
    const st = this.st;
    if (!st || !this.follow) return;
    const s = st.turn >= 0 ? st.turn : st.you;
    if (s >= 0 && st.seats[s]) this.camCell(this.dPos[s] ?? st.seats[s].pos, animate);
  }

  zoomBy(k, sx, sy) {
    const wrap = $('#mono-wrap');
    const r = wrap.getBoundingClientRect();
    const c = this.cam;
    const nz = Math.max(1, Math.min(3, c.z * k));
    // mantém o ponto sob o dedo/mouse no lugar
    const px = (sx == null ? r.left + r.width / 2 : sx) - (r.left + r.width / 2), py = (sy == null ? r.top + r.height / 2 : sy) - (r.top + r.height / 2);
    c.x = px - (px - c.x) * nz / c.z;
    c.y = py - (py - c.y) * nz / c.z;
    c.z = nz;
    if (nz <= 1.01) this.follow = false;
    this.applyCam(true, 250);
    this.paintZoomBtns();
  }

  paintZoomBtns() {
    const z = $('#game-layer') && $('#game-layer').querySelector('.mono-zoom');
    if (!z) return;
    z.querySelector('[data-z=follow]').classList.toggle('on', !!this.follow);
    z.querySelector('[data-z=fit]').classList.toggle('on', this.cam.z <= 1.01);
  }

  initCam() {
    const wrap = $('#mono-wrap');
    const pts = new Map();
    let g = null;
    wrap.addEventListener('pointerdown', e => {
      if (e.target.closest('.mono-zoom')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this._dragged = false;
      if (pts.size === 1) g = { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false };
      else if (pts.size === 2) { const [a, b] = [...pts.values()]; g = { pinch: true, d: Math.hypot(a.x - b.x, a.y - b.y), z: this.cam.z, moved: true }; }
    });
    wrap.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !g) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (g.pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const k = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(10, g.d);
        const target = Math.max(1, Math.min(3, g.z * k));
        this.zoomBy(target / this.cam.z, (a.x + b.x) / 2, (a.y + b.y) / 2);
        this._dragged = true;
        return;
      }
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.moved && Math.hypot(dx, dy) > 8 && this.cam.z > 1.01) { g.moved = true; this.follow = false; this.paintZoomBtns(); try { wrap.setPointerCapture(e.pointerId); } catch { /* */ } }
      if (g.moved) { this._dragged = true; this.cam.x = g.cx + dx; this.cam.y = g.cy + dy; this.applyCam(false); }
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (pts.size === 0) { g = null; setTimeout(() => { this._dragged = false; }, 30); }
    };
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('wheel', e => { e.preventDefault(); this.zoomBy(e.deltaY > 0 ? 1 / 1.15 : 1.15, e.clientX, e.clientY); }, { passive: false });
    wrap.addEventListener('dblclick', e => { if (e.target.closest('.mono-zoom')) return; this.zoomBy(this.cam.z > 1.3 ? 1 / this.cam.z : 1.8 / this.cam.z, e.clientX, e.clientY); });
  }

  update(st) {
    const prev = this.st;
    this.st = st;
    const rebuilt = this.S.configure({ key: 'mono:' + st.id, n: st.maxSeats, you: st.you, handSpace: 0, kind: 'mono' });
    if (rebuilt || !prev || prev.id !== st.id || !document.getElementById('mono-board')) {
      this.mount(st);
      this.paintBoard(st);
      this.placeTokens(true);
    } else {
      const evs = st.ev.filter(e => e.seq > this.lastSeq);
      this.lastSeq = Math.max(this.lastSeq, ...st.ev.map(e => e.seq));
      if (evs.some(e => e.type === 'start')) { this.queue = []; this.dPos = st.seats.map(p => (p ? p.pos : 0)); this.hideResult(); this.placeTokens(true); }
      else this.queue.push(...evs);
      if (!this.busy) this.runQueue();
      this.paintBoard(st);
    }
    if (prev && !prev.myTurn && st.myTurn && st.phase === 'playing') { play('turn'); if (this.app.settings().vibrate) vibrate([20, 40, 20]); }
    this.renderPlayers(st);
    this.renderDock(st);
    this.refreshModal();
    if (st.offer && st.offer.to === st.you && this.modal !== 'offer') this.openModal('offer');
    if ((!st.offer || st.offer.to !== st.you) && this.modal === 'offer') this.closeModal();
    if (st.phase !== 'ended') this.hideResult();
  }

  paintBoard(st) {
    BOARD.forEach((b, i) => {
      const c = this.cells[i];
      if (!c) return;
      const o = st.owner[i];
      const own = c.querySelector('.mc-own');
      const col = o >= 0 && st.seats[o] ? st.seats[o].color : null;
      own.style.background = col || '';
      c.classList.toggle('owned', !!col);
      c.classList.toggle('mort', !!st.mort[i]);
      c.classList.toggle('mine', o === st.you && st.you >= 0);
      const ow = c.querySelector('.mc-owner');
      const oh = col && st.seats[o] ? avatarHTML(st.seats[o].name, st.seats[o].photo) : '';
      if (ow._h !== oh) { ow.innerHTML = oh; ow._h = oh; ow.style.setProperty('--c', col || 'transparent'); }
      const pr = c.querySelector('.mc-price');
      if (pr && BUYABLE(b)) {
        const txt = o >= 0 ? (st.mort[i] ? 'hipotecada' : '⇢ ' + this.rentText(i, st)) : money(b.price);
        if (pr.textContent !== txt) pr.textContent = txt;
        pr.classList.toggle('rent', o >= 0);
      }
      c.classList.toggle('grp', b.k === 'prop' && o >= 0 && GROUP_IDX[b.g].every(k => st.owner[k] === o));
      const h = c.querySelector('.mc-houses');
      if (h) {
        const n = st.houses[i];
        const html = n === 5 ? '<b class="hotel"></b>' : '<b class="house"></b>'.repeat(n);
        if (h.innerHTML !== html) { h.innerHTML = html; if (n) { h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); } }
      }
    });
  }

  rentText(i, st) {
    const b = BOARD[i], o = st.owner[i];
    if (b.k === 'prop') {
      const h = st.houses[i];
      if (h) return money(b.rent[h]);
      const full = GROUP_IDX[b.g].every(k => st.owner[k] === o && !st.mort[k]);
      return money(b.rent[0] * (full ? 2 : 1));
    }
    if (b.k === 'rail') { const n = BOARD.filter(x => x.k === 'rail' && st.owner[x.i] === o).length; return money(25 * Math.pow(2, n - 1)); }
    if (b.k === 'util') { const n = BOARD.filter(x => x.k === 'util' && st.owner[x.i] === o).length; return n === 2 ? '10× dados' : '4× dados'; }
    return '';
  }

  initTip() {
    const tip = $('#mono-tip'), bd = $('#mono-board');
    bd.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const c = e.target.closest('.mcell');
      if (!c) { tip.classList.remove('show'); return; }
      const i = Number(c.dataset.i), b = BOARD[i], st = this.st;
      const r = $('#mono-wrap').getBoundingClientRect();
      tip.style.left = (e.clientX - r.left + 14) + 'px';
      tip.style.top = (e.clientY - r.top + 14) + 'px';
      if (tip._i !== i) {
        tip._i = i;
        const o = st.owner[i];
        const grp = b.k === 'prop' ? GROUPS[b.g] : null;
        tip.innerHTML = `<b style="${grp ? `border-color:${grp.color}` : ''}">${esc(b.name)}</b>${grp ? `<small>${esc(grp.name)}</small>` : b.city ? `<small>${esc(b.city)}</small>` : ''}
          ${BUYABLE(b) ? (o >= 0 && st.seats[o] ? `<span><i style="background:${st.seats[o].color}"></i>${esc(st.seats[o].name)}${st.mort[i] ? ' · hipotecada' : ''}</span><span class="big">Aluguel ${this.rentText(i, st)}</span>${b.k === 'prop' && st.houses[i] ? `<span>${st.houses[i] === 5 ? '🏨 hotel' : '🏠'.repeat(st.houses[i])}</span>` : ''}` : `<span class="big">${money(b.price)}</span><span>à venda</span>`) : ''}
          ${this.st.seats.filter(p => p && p.inGame && p.alive && p.pos === i).map(p => `<span>📍 ${esc(p.name)} está aqui</span>`).join('')}<small>clique para ver detalhes</small>`;
      }
      tip.classList.add('show');
    });
    bd.addEventListener('pointerleave', () => { tip.classList.remove('show'); tip._i = -1; });
  }

  highlightSeat(s) {
    const st = this.st;
    if (this.cam && this.cam.z > 1.01 && st.seats[s]) { const c = this.cellCenter(this.dPos[s] ?? st.seats[s].pos); this.camTo(c.x, c.y); }
    this.cells.forEach((c, i) => c.classList.toggle('dimc', BUYABLE(BOARD[i]) ? st.owner[i] !== s : true));
    clearTimeout(this._dim);
    this._dim = setTimeout(() => this.cells.forEach(c => c.classList.remove('dimc')), 2800);
  }

  // ---------- peões ----------
  cellCenter(i, k = 0, n = 1) {
    const c = this.cells[i];
    const x = c.offsetLeft + c.offsetWidth / 2, y = c.offsetTop + c.offsetHeight / 2;
    if (n <= 1) return { x, y };
    const a = (Math.PI * 2 * k) / n - Math.PI / 2, r = Math.min(c.offsetWidth, c.offsetHeight) * 0.22;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  }

  tokenEl(s) {
    const st = this.st;
    const p = st.seats[s];
    let el = this.tokens[s];
    if (!el) {
      el = document.createElement('div');
      el.className = 'mtoken';
      $('#mono-tokens').appendChild(el);
      this.tokens[s] = el;
    }
    const html = avatarHTML(p.name, p.photo);
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
    el.style.setProperty('--c', p.color);
    el.classList.toggle('jail', p.jail > 0);
    el.classList.toggle('turn', st.turn === s);
    return el;
  }

  placeTokens(instant) {
    const st = this.st;
    if (!st || !this.cells) return;
    const live = st.seats.map((p, s) => (p && p.inGame && p.alive ? s : -1)).filter(s => s >= 0);
    Object.keys(this.tokens).forEach(s => { if (!live.includes(Number(s))) { this.tokens[s].remove(); delete this.tokens[s]; } });
    const by = {};
    live.forEach(s => { const pos = this.dPos[s] ?? st.seats[s].pos; (by[pos] = by[pos] || []).push(s); });
    Object.entries(by).forEach(([pos, list]) => list.forEach((s, k) => {
      const el = this.tokenEl(s);
      if (el._moving) return;
      const c = this.cellCenter(Number(pos), k, list.length);
      el.style.transition = instant ? 'none' : '';
      el.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -60%)`;
    }));
  }

  async hop(s, from, steps) {
    const st0 = s;
    const el = this.tokenEl(s);
    el._moving = true;
    el.style.transition = 'none';
    const dir = steps < 0 ? -1 : 1;
    const n = Math.abs(steps);
    const per = this.S.ms(n > 8 ? 120 : 170);
    let pos = from;
    for (let k = 0; k < n; k++) {
      const a = this.cellCenter(pos);
      pos = (pos + dir + BOARD.length) % BOARD.length;
      const b = this.cellCenter(pos);
      if (this.follow && st0 === this.st.turn) this.camTo(b.x, b.y, true, per * 1.4);
      await new Promise(res => {
        const anim = el.animate([
          { transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -60%)` },
          { transform: `translate(${(a.x + b.x) / 2}px, ${(a.y + b.y) / 2 - 16}px) translate(-50%, -60%) scale(1.15)` },
          { transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)` }
        ], { duration: per, easing: 'ease-in-out', fill: 'forwards' });
        anim.onfinish = () => { el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)`; anim.cancel(); res(); };
      });
      if (pos === 0 && dir > 0) this.floatCash(s, 200);
      play('chip');
    }
    el._moving = false;
    this.dPos[s] = pos;
    this.cells[pos].classList.remove('land'); void this.cells[pos].offsetWidth; this.cells[pos].classList.add('land');
  }

  async jump(s, to) {
    const el = this.tokenEl(s);
    el._moving = true;
    const a = this.cellCenter(this.dPos[s] ?? 0), b = this.cellCenter(to);
    if (this.follow) this.camTo(b.x, b.y, true, 650);
    await new Promise(res => {
      const anim = el.animate([
        { transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -60%)` },
        { transform: `translate(${(a.x + b.x) / 2}px, ${(a.y + b.y) / 2 - 60}px) translate(-50%, -60%) scale(1.5)` },
        { transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)` }
      ], { duration: this.S.ms(650), easing: 'ease-in-out', fill: 'forwards' });
      anim.onfinish = () => { el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)`; anim.cancel(); res(); };
    });
    el._moving = false;
    this.dPos[s] = to;
  }

  // ---------- fila de animações ----------
  async runQueue() {
    this.busy = true;
    while (this.queue.length) {
      const e = this.queue.shift();
      try { await this.play(e, this.queue.length); } catch (err) { console.error(err); }
    }
    this.busy = false;
    if (this.st) { this.dPos = this.st.seats.map(p => (p ? p.pos : 0)); this.placeTokens(false); this.focusTurn(); }
  }

  wait(ms) { return new Promise(r => setTimeout(r, this.S.ms(ms))); }

  async play(e, backlog) {
    const st = this.st;
    const nm = s => (st.seats[s] ? esc(st.seats[s].name) : 'Jogador');
    const fast = backlog > 5;
    switch (e.type) {
      case 'dice': if (!fast) this.camCenter(); await this.rollDice(e.dice, fast); break;
      case 'move':
        if (fast) { this.dPos[e.seat] = e.to; this.placeTokens(true); break; }
        if (e.jump) await this.jump(e.seat, e.to);
        else await this.hop(e.seat, e.from, e.steps);
        if (e.passGo && e.jump) this.floatCash(e.seat, 200);
        break;
      case 'jail':
        if (!fast) await this.jump(e.seat, 10);
        this.last(`🚔 ${nm(e.seat)} foi para a prisão`);
        play('lose');
        break;
      case 'free': this.last(`🔓 ${nm(e.seat)} saiu da prisão`); break;
      case 'buy':
        this.last(`🏠 ${nm(e.seat)} comprou <b>${esc(BOARD[e.i].name)}</b>`);
        this.floatCash(e.seat, -e.price);
        this.flash(e.i, st.seats[e.seat] ? st.seats[e.seat].color : '#fff');
        play('chips');
        break;
      case 'rent':
        this.last(`💰 ${nm(e.seat)} paga ${money(e.amount)} de aluguel a ${nm(e.to)}`);
        this.flyMoney(e.seat, e.to, e.amount);
        play('chips');
        await this.wait(450);
        break;
      case 'tax': this.last(`💸 ${nm(e.seat)}: ${esc(BOARD[e.i].name)} (${money(e.amount)})`); this.floatCash(e.seat, -e.amount); break;
      case 'card': if (!fast) this.camCenter(); await this.showCard(e, fast); if (!fast) this.focusTurn(); break;
      case 'build': this.last(`🏗️ ${nm(e.seat)} construiu em ${esc(BOARD[e.i].name)}`); play('chip'); break;
      case 'sell': this.last(`🔨 ${nm(e.seat)} vendeu casa em ${esc(BOARD[e.i].name)}`); break;
      case 'mortgage': this.last(`📄 ${nm(e.seat)} hipotecou ${esc(BOARD[e.i].name)}`); break;
      case 'unmortgage': this.last(`✅ ${nm(e.seat)} resgatou ${esc(BOARD[e.i].name)}`); break;
      case 'pass': break;
      case 'debt': if (e.seat === st.you) { this.app.toast(`Você deve ${money(e.amount)}! Venda casas ou hipoteque.`, true); play('lose'); } break;
      case 'offer': if (e.to === st.you) play('pop'); this.last(`🤝 ${nm(e.seat)} fez uma proposta a ${nm(e.to)}`); break;
      case 'deal': this.last(`✅ Negócio fechado entre ${nm(e.seat)} e ${nm(e.to)}!`); play('win'); [...e.give, ...e.get].forEach(i => this.flash(i, '#fff')); break;
      case 'nodeal': this.last(`❌ ${nm(e.to)} recusou a proposta`); break;
      case 'bankrupt': this.last(`💸 ${nm(e.seat)} faliu!`); play('allin'); await this.wait(700); break;
      case 'turn': this.last(e.seat === st.you ? '<b>Sua vez!</b> Role os dados' : `Vez de <b>${nm(e.seat)}</b>`); if (!fast && this.follow && st.seats[e.seat]) this.camCell(this.dPos[e.seat] ?? st.seats[e.seat].pos); break;
      case 'end': await this.wait(600); this.showResult(this.st); break;
      default: break;
    }
  }

  async rollDice(d, fast) {
    const box = $('#mc-dice');
    if (!box) return;
    const cubes = box.querySelectorAll('.cube');
    box.classList.remove('double', 'land');
    d.forEach((v, k) => {
      const [rx, ry] = CUBE_ROT[v];
      const sp = this.spins[k];
      sp[0] += 720 + (fast ? 0 : 360 * (k + 1));
      sp[1] += 720 + (fast ? 0 : 360 * (2 - k));
      cubes[k].style.transition = fast ? 'transform .2s ease-out' : `transform ${this.S.ms(1000 + k * 150)}ms cubic-bezier(.15,.75,.25,1)`;
      cubes[k].style.transform = `rotateX(${sp[0] + rx}deg) rotateY(${sp[1] + ry}deg)`;
    });
    if (!fast) {
      play('shuffle');
      box.classList.add('rolling');
      await this.wait(1000);
      box.classList.remove('rolling');
    }
    box.classList.toggle('double', d[0] === d[1]);
    void box.offsetWidth; box.classList.add('land');
    play('chip');
    if (!fast) await this.wait(200);
  }

  async showCard(e, fast) {
    const deck = $('#deck-' + e.kind);
    if (deck) { deck.classList.remove('draw'); void deck.offsetWidth; deck.classList.add('draw'); }
    if (!fast) await this.wait(250);
    const c = $('#mc-card');
    c.className = 'mc-card ' + e.kind;
    c.innerHTML = `<small>${e.kind === 'chance' ? '🍀 Sorte' : '🎁 Surpresa'}</small><p>${esc(e.t)}</p>`;
    void c.offsetWidth;
    c.classList.add('show');
    play('pop');
    clearTimeout(this._ct);
    this._ct = setTimeout(() => c.classList.remove('show'), this.S.ms(3200));
    if (!fast) await this.wait(1300);
  }

  last(html) { const el = $('#mc-last'); if (el) { el.innerHTML = html; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); } }

  flash(i, color) {
    const c = this.cells[i];
    if (!c) return;
    c.style.setProperty('--fl', color);
    c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
  }

  chipOf(s) { return document.querySelector(`#mono-players [data-seat="${s}"]`); }

  floatCash(s, v) {
    const chip = this.chipOf(s);
    if (!chip) return;
    const p = this.S.rel(chip);
    const el = document.createElement('div');
    el.className = 'cash-float ' + (v >= 0 ? 'up' : 'down');
    el.textContent = (v >= 0 ? '+' : '−') + money(Math.abs(v));
    el.style.left = p.x + 'px';
    el.style.top = p.y + 20 + 'px';
    this.S.fx.appendChild(el);
    el.animate([{ transform: 'translate(-50%,0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,8px) scale(1.1)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,30px)', opacity: 0 }],
      { duration: this.S.ms(1500), easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
  }

  flyMoney(from, to, v) {
    const a = this.chipOf(from), b = this.chipOf(to);
    this.floatCash(from, -v);
    if (!a || !b) return;
    const pa = this.S.rel(a), pb = this.S.rel(b);
    for (let k = 0; k < 4; k++) {
      const el = document.createElement('div');
      el.className = 'bill';
      el.textContent = '$';
      this.S.fx.appendChild(el);
      this.S.fly(el, { x: pa.x, y: pa.y + 10 }, { x: pb.x, y: pb.y + 10 }, { dur: 600, delay: k * 80, arc: 40 });
    }
    setTimeout(() => this.floatCash(to, v), this.S.ms(650));
  }

  // ---------- jogadores ----------
  renderPlayers(st) {
    const el = $('#mono-players');
    if (!el) return;
    const idx = [...Array(st.maxSeats).keys()];
    const order = st.order && st.order.length ? [...st.order, ...idx.filter(i => !st.order.includes(i))] : idx;
    const html = order.map(i => {
      const p = st.seats[i];
      if (!p) return st.you < 0 ? `<button class="wp empty" data-sit="${i}" style="--c:#888"><span class="wp-av">＋</span><span class="wp-info"><b>Sentar</b><small>lugar livre</small></span></button>` : '';
      const turn = st.turn === i;
      return `<div class="wp ${turn ? 'turn' : ''} ${p.inGame && !p.alive ? 'dead' : ''} ${i === st.you ? 'me' : ''}" data-seat="${i}" style="--c:${p.color}">
        <span class="wp-av">${avatarHTML(p.name, p.photo)}</span>
        <span class="wp-info"><b>${esc(p.name)}${i === st.you ? ' (você)' : ''}</b>
        <small>${p.inGame ? (p.alive ? `<span class="cash">${money(p.cash)}</span>${p.jail ? ' · 🔒' : ''}${p.jailCards ? ' · 🎫' : ''}` : '💸 faliu') : 'próxima partida'}</small></span>
        ${turn ? '<i class="wp-time"></i>' : ''}
      </div>`;
    }).join('');
    if (el.innerHTML !== html) {
      el.innerHTML = html;
      el.querySelectorAll('[data-sit]').forEach(b => { b.onclick = () => this.app.emit('table:sit', { seat: Number(b.dataset.sit) }).then(r => r.error && this.app.toast(r.error, true)); });
      el.querySelectorAll('.wp[data-seat]').forEach(c => { c.onclick = () => { if (!this.st.seats[Number(c.dataset.seat)].inGame) return; this.openModal('folio', Number(c.dataset.seat)); this.highlightSeat(Number(c.dataset.seat)); }; });
      this._tkey = null;
    }
    // relógio da vez: só reinicia quando o prazo muda (sem redesenhar a faixa toda)
    const tk = st.turn >= 0 ? st.turn + ':' + Math.round((Date.now() + st.turnLeft) / 1500) : '';
    if (tk !== this._tkey) {
      const turnChanged = !this._tkey || this._tkey.split(':')[0] !== tk.split(':')[0];
      this._tkey = tk;
      const t = el.querySelector('.wp-time');
      if (t) {
        t.classList.remove('run');
        t.style.setProperty('--t', Math.round(st.turnLeft) + 'ms');
        void t.offsetWidth;
        requestAnimationFrame(() => t.classList.add('run'));
      }
      const cur = el.querySelector('.wp.turn');
      if (cur && turnChanged && el.scrollWidth > el.clientWidth) el.scrollTo({ left: cur.offsetLeft - (el.clientWidth - cur.offsetWidth) / 2, behavior: 'smooth' });
    }
    this.S.seatPos = st.seats.map((p, i) => { const a = el.querySelector(`[data-seat="${i}"] .wp-av`); return a ? this.S.rel(a) : { x: 0, y: 0 }; });
    const bar = document.getElementById('emo-bar');
    const mine = st.you >= 0 ? el.querySelector(`[data-seat="${st.you}"]`) : null;
    if (mine && bar) {
      const r = this.S.rel(mine);
      bar.classList.remove('rev'); bar.classList.add('down');
      bar.style.left = Math.min(this.S.stage.clientWidth - 24, r.x + mine.offsetWidth / 2 + 20) + 'px';
      bar.style.top = (r.y + 2) + 'px';
      bar.classList.add('show');
    } else if (bar) bar.classList.remove('show');
    this.placeTokens(false);
  }

  // ---------- barra de ações ----------
  renderDock(st) {
    document.getElementById('dock').classList.remove('my-turn');
    const wb = document.getElementById('wait-bar');
    const me = st.you >= 0 ? st.seats[st.you] : null;
    const inGame = me && me.inGame && me.alive;
    const props = inGame ? '<button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button><button class="btn btn-ghost btn-sm wbtn" data-ma="trade">🤝</button>' : '';
    let html;
    if (st.phase === 'waiting') html = `<div class="wait-msg">${st.started ? 'Embaralhando as cartas…' : '🎩 Esperando a partida começar'}</div>`;
    else if (st.phase === 'ended') html = '<div class="wait-msg">Fim de jogo!</div>';
    else if (!st.myTurn) {
      const t = st.turn >= 0 && st.seats[st.turn] ? st.seats[st.turn].name : '…';
      const clock = st.endsIn ? ` · ⏱ ${Math.ceil(st.endsIn / 60000)} min` : '';
      html = `<div class="wait-msg wmsg">${st.you >= 0 && !inGame ? (me && me.inGame ? '💸 Você faliu · ' : '👀 Entra na próxima · ') : ''}Vez de ${esc(t)}${clock}</div>${inGame ? '<button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button>' : ''}`;
    } else if (st.stage === 'roll') {
      const jail = me.jail > 0;
      html = jail
        ? `<div class="wait-msg go wmsg">🔒 Preso (${me.jail}ª tentativa)</div><button class="btn btn-ghost btn-sm" data-ma="bail">Pagar $50</button>${me.jailCards ? '<button class="btn btn-ghost btn-sm" data-ma="jailcard">🎫 Usar</button>' : ''}<button class="btn btn-primary btn-sm" data-ma="roll">🎲 Tentar dupla</button>`
        : `${props}<button class="btn btn-primary mono-roll" data-ma="roll">🎲 ${st.again ? 'Dupla! Rolar de novo' : 'Rolar dados'}</button>`;
    } else if (st.stage === 'buy') {
      const b = BOARD[me.pos];
      html = `<div class="wait-msg go wmsg"><b>${esc(b.name)}</b> · ${money(b.price)}</div><button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button><button class="btn btn-ghost btn-sm" data-ma="pass">Passar</button><button class="btn btn-primary btn-sm" data-ma="buy" ${me.cash < b.price ? 'disabled' : ''}>Comprar</button>`;
    } else if (st.stage === 'debt') {
      html = `<div class="wait-msg go wmsg bad">Deve <b>${money(st.debt.total)}</b><small>${esc(st.debt.reason || '')}</small></div><button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button><button class="btn btn-ghost btn-sm" data-ma="bankrupt">Falir</button><button class="btn btn-primary btn-sm" data-ma="pay" ${me.cash < st.debt.total ? 'disabled' : ''}>Pagar</button>`;
    } else if (st.stage === 'post') {
      html = `${props}<button class="btn btn-primary btn-sm mono-end" data-ma="end">Encerrar vez ✓</button>`;
    } else html = '<div class="wait-msg">…</div>';
    if (st.offer && st.offer.from === st.you) html = `<div class="wait-msg wmsg">⏳ Proposta enviada…</div><button class="btn btn-ghost btn-sm" data-ma="cancel">Cancelar</button>` + html.replace(/<div class="wait-msg[^]*?<\/div>/, '');
    if (wb.innerHTML !== html) wb.innerHTML = html;
    wb.onclick = e => this.onDock(e);
    document.getElementById('my-hand-name').classList.remove('show');
  }

  onDock(e) {
    const b = e.target.closest('[data-ma]');
    if (!b || this.app.game() !== 'mono') return;
    const k = b.dataset.ma;
    if (k === 'props') { this.openModal('props'); return; }
    if (k === 'trade') { this.openModal('trade'); return; }
    if (k === 'bankrupt' && !confirm('Declarar falência? Você sai da partida.')) return;
    play('click');
    this.send(k);
  }

  send(type, data = {}) {
    return this.app.emit('table:action', { type, ...data }).then(r => { if (r.error) this.app.toast(r.error, true); return r; });
  }

  // ---------- janelas ----------
  openModal(kind, arg) {
    this.modal = kind;
    this.marg = arg;
    if (kind === 'trade') this.trade = { to: -1, give: [], get: [], cashGive: 0, cashGet: 0 };
    this.refreshModal(true);
    play('pop');
  }

  closeModal() { this.modal = null; const m = $('#mono-modal'); if (m) m.classList.remove('show'); }

  rentLine(b, i, st) {
    if (b.k === 'prop') return b.rent.map((r, k) => `<tr class="${st.owner[i] >= 0 && st.houses[i] === k && !(k === 0 && st.houses[i] > 0) ? 'cur' : ''}"><td>${['Terreno', '1 casa', '2 casas', '3 casas', '4 casas', 'Hotel'][k]}</td><td>${money(r)}</td></tr>`).join('')
      + `<tr><td colspan="2" class="note">Com o grupo todo, o aluguel do terreno dobra. Casa: ${money(b.house)}</td></tr>`;
    if (b.k === 'rail') return [1, 2, 3, 4].map(n => `<tr><td>${n} transporte${n > 1 ? 's' : ''}</td><td>${money(25 * Math.pow(2, n - 1))}</td></tr>`).join('');
    if (b.k === 'util') return '<tr><td>1 companhia</td><td>4× os dados</td></tr><tr><td>2 companhias</td><td>10× os dados</td></tr>';
    return '';
  }

  refreshModal(force) {
    const m = $('#mono-modal');
    if (!m || !this.modal) return;
    const st = this.st;
    let html = '';
    if (this.modal === 'prop') {
      const i = this.marg, b = BOARD[i];
      const o = st.owner[i];
      const col = b.k === 'prop' ? GROUPS[b.g].color : '#3a3f4f';
      html = `<div class="wm-card deed"><div class="deed-top" style="background:${col}"><small>${b.k === 'prop' ? esc(GROUPS[b.g].name) : b.city ? esc(b.city) : ''}</small><b>${esc(b.name)}</b></div>
        ${BUYABLE(b) ? `<table class="deed-t">${this.rentLine(b, i, st)}</table>
        <div class="deed-foot"><span>Preço ${money(b.price)}</span><span>Hipoteca ${money(b.price / 2)}</span></div>
        <div class="deed-own">${o >= 0 && st.seats[o] ? `<span class="wb-dot" style="background:${st.seats[o].color}"></span>${esc(st.seats[o].name)}${st.mort[i] ? ' · hipotecada' : ''}` : 'Disponível'}</div>`
        : `<p class="deed-txt">${{ go: 'Ganhe $200 cada vez que passar por aqui.', jail: 'Só visitando… ou preso. Saia tirando dupla, pagando $50 ou com o habeas corpus.', free: 'Descanso: nada acontece, aproveite a praia.', gojail: 'Vá direto para a prisão, sem passar pelo Início.', chance: 'Tire uma carta de Sorte.', chest: 'Tire uma carta de Surpresa.', tax: `Pague ${money(b.amount || 0)} ao banco.` }[b.k] || ''}</p>`}
        <button class="btn btn-ghost" data-m="close">Fechar</button></div>`;
    } else if (this.modal === 'folio') {
      const S = this.marg, p = st.seats[S];
      if (!p) { this.closeModal(); return; }
      const mine = BOARD.filter(b => st.owner[b.i] === S);
      const byG = {};
      mine.forEach(b => { const k = b.k === 'prop' ? 'g' + b.g : b.k; (byG[k] = byG[k] || []).push(b); });
      const groups = Object.entries(byG).map(([k, list]) => {
        const g = k[0] === 'g' ? GROUPS[Number(k.slice(1))] : null;
        const all = g ? GROUP_IDX[Number(k.slice(1))].length : BOARD.filter(b => b.k === k).length;
        return `<div class="fo-g" style="--g:${g ? g.color : '#6b7080'}"><div class="fo-h"><i></i><b>${g ? esc(g.name) : k === 'rail' ? 'Transportes' : 'Companhias'}</b><span>${list.length}/${all}${list.length === all ? ' ✓' : ''}</span></div>
          ${list.map(b => `<button class="fo-row ${st.mort[b.i] ? 'mort' : ''}" data-deed="${b.i}"><span>${PROP_ICON[b.i] || (b.k === 'rail' ? RAIL_ICON[b.i] : UTIL_ICON[b.i])} ${esc(b.name)}</span><small>${b.k === 'prop' && st.houses[b.i] ? (st.houses[b.i] === 5 ? '🏨' : '🏠'.repeat(st.houses[b.i])) : ''}</small><b>${st.mort[b.i] ? 'hipot.' : this.rentText(b.i, st)}</b></button>`).join('')}</div>`;
      }).join('');
      html = `<div class="wm-card folio" style="--c:${p.color}">
        <div class="fo-top"><span class="fo-av">${avatarHTML(p.name, p.photo)}</span><div><b>${esc(p.name)}</b><small>${p.alive ? (p.jail ? '🔒 na prisão · ' : '') + `casa ${esc(BOARD[p.pos].name)}` : '💸 faliu'}</small></div></div>
        <div class="ar-sum" style="--c:${p.color}"><div><b>${money(p.cash)}</b><small>dinheiro</small></div><div><b>${money(p.worth)}</b><small>patrimônio</small></div><div><b>${mine.length}</b><small>imóveis</small></div><div><b>${mine.reduce((a, b) => a + (st.houses[b.i] || 0), 0)}</b><small>construções</small></div></div>
        <div class="ar-list">${groups || '<p class="wc-empty">Nenhum imóvel ainda.</p>'}</div>
        <button class="btn btn-ghost" data-m="close">Fechar</button></div>`;
    } else if (this.modal === 'props') {
      const mineIdx = BOARD.filter(b => st.owner[b.i] === st.you).map(b => b.i);
      const can = st.myTurn;
      const rows = mineIdx.map(i => {
        const b = BOARD[i];
        const full = b.k === 'prop' && GROUP_IDX[b.g].every(k => st.owner[k] === st.you);
        return `<div class="pr-row ${st.mort[i] ? 'mort' : ''}" style="--g:${b.k === 'prop' ? GROUPS[b.g].color : '#5a5f70'}">
          <i class="pr-dot"></i><span class="pr-name"><b>${esc(b.name)}</b><small>${b.k === 'prop' ? `${st.houses[i] === 5 ? '🏨 hotel' : st.houses[i] ? '🏠'.repeat(st.houses[i]) : full ? 'grupo completo' : 'terreno'}` : b.k === 'rail' ? 'transporte' : 'companhia'}${st.mort[i] ? ' · hipotecada' : ''}</small></span>
          ${can ? `<span class="pr-btns">${full && !st.mort[i] && st.houses[i] < 5 ? `<button data-pa="build" data-i="${i}" title="Construir (${money(b.house)})">＋🏠</button>` : ''}${b.k === 'prop' && st.houses[i] ? `<button data-pa="sell" data-i="${i}" title="Vender casa">－🏠</button>` : ''}${st.mort[i] ? `<button data-pa="unmortgage" data-i="${i}">Resgatar</button>` : (!st.houses[i] ? `<button data-pa="mortgage" data-i="${i}">Hipotecar</button>` : '')}</span>` : ''}
        </div>`;
      }).join('');
      html = `<div class="wm-card props"><b>Meus imóveis</b><small>${st.seats[st.you] ? `Dinheiro: <b>${money(st.seats[st.you].cash)}</b> · Patrimônio: ${money(st.seats[st.you].worth)}` : ''}${can ? '' : ' · gerencie na sua vez'}</small>
        <div class="pr-list">${rows || '<p class="wc-empty">Você ainda não tem imóveis. Caia numa casa livre e compre!</p>'}</div>
        <button class="btn btn-ghost" data-m="close">Fechar</button></div>`;
    } else if (this.modal === 'trade') {
      const T = this.trade;
      const others = st.order.filter(s => s !== st.you && st.seats[s] && st.seats[s].alive);
      if (T.to < 0 && others.length === 1) T.to = others[0];
      const list = (s, sel, key) => BOARD.filter(b => st.owner[b.i] === s).map(b => `<button class="tr-p ${sel.includes(b.i) ? 'on' : ''}" data-tp="${key}" data-i="${b.i}" style="--g:${b.k === 'prop' ? GROUPS[b.g].color : '#5a5f70'}">${esc(short(b.name))}</button>`).join('') || '<small class="muted">nada</small>';
      html = `<div class="wm-card trade"><b>🤝 Negociar</b>
        <div class="tr-who">${others.map(s => `<button class="${T.to === s ? 'on' : ''}" data-to="${s}" style="--c:${st.seats[s].color}">${avatarHTML(st.seats[s].name, st.seats[s].photo)}<span>${esc(st.seats[s].name)}</span></button>`).join('')}</div>
        ${T.to >= 0 ? `<div class="tr-cols"><div><small>Você dá</small><div class="tr-list">${list(st.you, T.give, 'give')}</div><label>$ <input type="number" min="0" step="10" data-cash="cashGive" value="${T.cashGive || ''}" placeholder="0"></label></div>
          <div><small>Você recebe</small><div class="tr-list">${list(T.to, T.get, 'get')}</div><label>$ <input type="number" min="0" step="10" data-cash="cashGet" value="${T.cashGet || ''}" placeholder="0"></label></div></div>` : '<p class="wc-empty">Escolha com quem negociar.</p>'}
        <div class="wm-row">${st.myTurn ? `<button class="btn btn-primary" data-m="offer" ${T.to < 0 ? 'disabled' : ''}>Enviar proposta</button>` : '<small class="muted">Propostas só na sua vez</small>'}<button class="btn btn-ghost" data-m="close">Fechar</button></div></div>`;
    } else if (this.modal === 'offer') {
      const o = st.offer;
      if (!o) { this.closeModal(); return; }
      const names = l => l.map(i => `<span class="tr-p on" style="--g:${BOARD[i].k === 'prop' ? GROUPS[BOARD[i].g].color : '#5a5f70'}">${esc(short(BOARD[i].name))}</span>`).join('');
      html = `<div class="wm-card trade"><b>🤝 Proposta de ${esc(st.seats[o.from] ? st.seats[o.from].name : '')}</b>
        <div class="tr-cols"><div><small>Você recebe</small><div class="tr-list">${names(o.give)}${o.cashGive ? `<span class="tr-cash">${money(o.cashGive)}</span>` : ''}${!o.give.length && !o.cashGive ? '<small class="muted">nada</small>' : ''}</div></div>
        <div><small>Você dá</small><div class="tr-list">${names(o.get)}${o.cashGet ? `<span class="tr-cash">${money(o.cashGet)}</span>` : ''}${!o.get.length && !o.cashGet ? '<small class="muted">nada</small>' : ''}</div></div></div>
        <div class="wm-row"><button class="btn btn-primary" data-m="accept">Aceitar</button><button class="btn btn-ghost" data-m="decline">Recusar</button></div></div>`;
    }
    if (force || m._h !== html) {
      const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.cash : null;
      if (focused && !force) return; // não atrapalha quem está digitando
      const sc = m.querySelector('.ar-list, .pr-list');
      const top = sc ? sc.scrollTop : 0;
      m.innerHTML = html;
      m._h = html;
      const sc2 = m.querySelector('.ar-list, .pr-list');
      if (sc2 && !force) sc2.scrollTop = top;
    }
    m.classList.add('show');
    m.querySelectorAll('[data-cash]').forEach(inp => { inp.oninput = () => { this.trade[inp.dataset.cash] = Math.max(0, Math.floor(Number(inp.value) || 0)); }; });
  }

  onModal(e) {
    const m = $('#mono-modal');
    if (e.target === m) { if (this.modal !== 'offer') this.closeModal(); return; }
    const st = this.st;
    const dd = e.target.closest('[data-deed]');
    if (dd) { this.openModal('prop', Number(dd.dataset.deed)); return; }
    const pa = e.target.closest('[data-pa]');
    if (pa) { play('click'); this.send(pa.dataset.pa, { i: Number(pa.dataset.i) }); return; }
    const to = e.target.closest('[data-to]');
    if (to) { this.trade = { to: Number(to.dataset.to), give: [], get: [], cashGive: 0, cashGet: 0 }; play('click'); this.refreshModal(true); return; }
    const tp = e.target.closest('[data-tp]');
    if (tp) {
      const list = this.trade[tp.dataset.tp], i = Number(tp.dataset.i);
      this.trade[tp.dataset.tp] = list.includes(i) ? list.filter(x => x !== i) : [...list, i];
      play('click');
      this.refreshModal(true);
      return;
    }
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const k = b.dataset.m;
    if (k === 'close') this.closeModal();
    if (k === 'offer') { const T = this.trade; this.send('offer', { to: T.to, give: T.give, get: T.get, cashGive: T.cashGive, cashGet: T.cashGet }).then(r => { if (!r.error) { this.closeModal(); this.app.toast('Proposta enviada 🤝'); } }); }
    if (k === 'accept' || k === 'decline') { this.send(k).then(() => this.closeModal()); }
    void st;
  }

  // ---------- resultado ----------
  showResult(st) {
    const r = st.result;
    if (!r || st.phase !== 'ended') return;
    const w = r.winner >= 0 ? st.seats[r.winner] : null;
    const ov = document.getElementById('overlay');
    const mine = r.winner === st.you;
    ov.innerHTML = `<div class="ov-card ${mine ? 'good' : ''}">
      ${w ? `<div class="ov-winner"><span class="mini-av big">${avatarHTML(w.name, w.photo)}</span></div>` : ''}
      <h3>${w ? `${esc(w.name)} é o Magnata! 🎩` : 'Fim de jogo'}</h3>
      <div class="ov-sub">${esc(r.reason)}</div>
      <ol class="mono-rank">${r.ranking.map(x => `<li class="${x.alive ? '' : 'out'}"><b>${st.seats[x.seat] ? esc(st.seats[x.seat].name) : 'Jogador'}</b><span>${x.alive ? money(x.worth) : 'faliu'}</span></li>`).join('')}</ol>
      <div class="ov-sub">Nova partida em instantes</div></div>`;
    ov.classList.add('show');
    if (mine) { this.app.confetti(); play('win'); } else if (st.you >= 0) play('lose');
  }

  hideResult() { const ov = document.getElementById('overlay'); if (ov) ov.classList.remove('show'); }

  deactivate() { this.closeModal(); }
}
