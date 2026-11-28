// Conquista: mapa-múndi em SVG com zoom e arrasto, exércitos, dados animados e fluxo de turno.
// As regras ficam no servidor; aqui só mostramos o estado e mandamos as jogadas.
import { MAP } from './war-map.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

const NS = 'http://www.w3.org/2000/svg';
const T = MAP.terr;
const IDX = Object.fromEntries(T.map((t, i) => [t.id, i]));
const ADJ = T.map(t => MAP.adj[t.id].map(id => IDX[id]));
const NEUTRAL = '#7c808a';
const SYM = ['▲', '■', '●', '★'];
const $ = s => document.querySelector(s);
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const easeOut = t => 1 - Math.pow(1 - t, 3);
const lighten = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (255 - v) * k));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
};
const darken = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * (1 - k)));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
};
const STAGE_NAME = { reinforce: 'distribuindo exércitos', attack: 'atacando', occupy: 'ocupando', fortify: 'remanejando', done: 'terminando' };

const CONT_LABEL_OFF = { an: [0, 28], as: [18, 40], eu: [0, -36], af: [-6, 34], asia: [30, -30], oc: [10, 40] };
let _noise = null;
function noiseURL() {
  if (_noise) return _noise;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let k = 0; k < img.data.length; k += 4) {
    const v = Math.random();
    const on = v > 0.5;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = on ? 255 : 0;
    img.data[k + 3] = Math.floor(Math.abs(v - 0.5) * 70);
  }
  g.putImageData(img, 0, 0);
  _noise = c.toDataURL();
  return _noise;
}
function diceHTML(v, cls) {
  const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[v] || [];
  return `<span class="die ${cls}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<i class="${pips.includes(k) ? 'on' : ''}"></i>`).join('')}</span>`;
}

export class WarView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.sel = -1;
    this.target = -1;
    this.dest = -1;
    this.moveN = 1;
    this.placeAmt = 1;
    this.vb = null;
    this.queue = [];
    this.busy = false;
    this.lastSeq = 0;
  }

  color(seat) { return seat >= 0 && this.st && this.st.colors[seat] ? this.st.colors[seat].hex : NEUTRAL; }

  // ---------- montagem ----------
  mount(st) {
    document.getElementById('game-layer').innerHTML = `
      <div class="war-players" id="war-players"></div>
      <div class="war-wrap" id="war-wrap">
        <svg class="war-map" id="war-map" preserveAspectRatio="none"></svg>
        <div class="war-zoom"><button data-z="in">＋</button><button data-z="out">－</button><button data-z="fit">⤢</button></div>
        <div class="war-pop" id="war-pop"></div>
        <div class="war-dice" id="war-dice"></div>
        <div class="war-banner" id="war-banner"></div>
        <div class="war-legend" id="war-legend"></div>
        <div class="war-tip" id="war-tip"></div>
      </div>
      <div class="war-modal" id="war-modal"></div>`;
    document.getElementById('hud').innerHTML = '';
    document.getElementById('hand').innerHTML = '';
    const svg = $('#war-map');
    this.svg = svg;
    // oceano com grade de latitude/longitude
    const defs = svgEl('defs');
    defs.innerHTML = `
      <radialGradient id="wocean" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#1b4a6b"/><stop offset=".6" stop-color="#123650"/><stop offset="1" stop-color="#0a2133"/></radialGradient>
      <pattern id="wgrid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="rgba(160,210,255,.07)" stroke-width=".6"/></pattern>
      <pattern id="wwaves" width="24" height="12" patternUnits="userSpaceOnUse"><path d="M0 8 Q6 4 12 8 T24 8" fill="none" stroke="rgba(170,220,255,.06)" stroke-width=".7"/></pattern>
      <filter id="wglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <filter id="wshadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.6" flood-color="#000" flood-opacity=".55"/></filter>
      <linearGradient id="wshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
      <marker id="warrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#fff"/></marker>`;
    defs.insertAdjacentHTML('beforeend', `
      <pattern id="wtex" width="128" height="128" patternUnits="userSpaceOnUse"><image href="${noiseURL()}" width="128" height="128"/></pattern>
      <radialGradient id="wvig" cx="50%" cy="50%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
      <linearGradient id="wstack" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>`);
    svg.appendChild(defs);
    svg.appendChild(svgEl('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: 'url(#wocean)' }));
    svg.appendChild(svgEl('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: 'url(#wwaves)', class: 'w-waves' }));
    svg.appendChild(svgEl('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: 'url(#wgrid)' }));
    // moldura de carta náutica, rosa dos ventos e enfeites no oceano
    const deco = svgEl('g', { class: 'w-deco' });
    deco.innerHTML = `
      <rect x="4" y="4" width="${MAP.W - 8}" height="${MAP.H - 8}" rx="10" class="w-frame"/>
      <rect x="9" y="9" width="${MAP.W - 18}" height="${MAP.H - 18}" rx="7" class="w-frame2"/>
      <g transform="translate(92 410)" class="w-compass">
        <circle r="34" class="c1"/><circle r="27" class="c2"/>
        <path d="M0 -40 L6 -6 L0 0 L-6 -6Z M0 40 L-6 6 L0 0 L6 6Z" class="n"/>
        <path d="M-40 0 L-6 -6 L0 0 L-6 6Z M40 0 L6 6 L0 0 L6 -6Z" class="e"/>
        <path d="M-22 -22 L-3 -5 L0 0 L-5 -3Z M22 22 L3 5 L0 0 L5 3Z M22 -22 L5 -3 L0 0 L3 -5Z M-22 22 L-5 3 L0 0 L-3 5Z" class="d"/>
        <text y="-44" class="ct">N</text>
      </g>
      <text x="${MAP.W - 120}" y="${MAP.H - 26}" class="w-title">CONQUISTA</text>
      <text x="${MAP.W - 120}" y="${MAP.H - 15}" class="w-sub">· mesa dos crias ·</text>
      <text x="300" y="250" class="w-ship">⛵</text><text x="640" y="430" class="w-ship">🐋</text><text x="210" y="120" class="w-ship">⚓</text>`;
    svg.appendChild(deco);
    // ligações por mar
    const sea = svgEl('g', { class: 'w-sea' });
    MAP.sea.forEach(([a, b]) => {
      const A = T[IDX[a]], B = T[IDX[b]];
      if (Math.abs(A.x - B.x) > 500) {
        const [L, R] = A.x < B.x ? [A, B] : [B, A];
        sea.appendChild(svgEl('path', { d: `M${L.x} ${L.y} L${-30} ${L.y - 10}` }));
        sea.appendChild(svgEl('path', { d: `M${R.x} ${R.y} L${MAP.W + 30} ${R.y - 10}` }));
      } else sea.appendChild(svgEl('path', { d: `M${A.x} ${A.y} Q${(A.x + B.x) / 2} ${(A.y + B.y) / 2 - 12} ${B.x} ${B.y}` }));
    });
    // territórios
    this.landG = svgEl('g', { class: 'w-land', filter: 'url(#wshadow)' });
    this.paths = T.map((t, i) => {
      const p = svgEl('path', { d: t.d, 'data-t': i, class: 'wt' });
      this.landG.appendChild(p);
      return p;
    });
    const shade = svgEl('g', { class: 'w-shade' });
    T.forEach(t => shade.appendChild(svgEl('path', { d: t.d })));
    // brilho do litoral (atrás da terra)
    const coast = svgEl('g', { class: 'w-coast' });
    T.forEach(t => coast.appendChild(svgEl('path', { d: t.d })));
    svg.appendChild(coast);
    svg.appendChild(this.landG);
    svg.appendChild(shade);
    const tex = svgEl('g', { class: 'w-tex' });
    T.forEach(t => tex.appendChild(svgEl('path', { d: t.d })));
    svg.appendChild(tex);
    // nomes dos continentes, bem discretos
    const cl = svgEl('g', { class: 'w-cont' });
    Object.entries(MAP.cont).forEach(([k, c]) => {
      const ts = T.filter(t => t.cont === k);
      const x = ts.reduce((a, t) => a + t.x, 0) / ts.length, y = ts.reduce((a, t) => a + t.y, 0) / ts.length;
      const off = CONT_LABEL_OFF[k] || [0, 0];
      const tx = svgEl('text', { x: x + off[0], y: y + off[1] });
      tx.textContent = c.name.toUpperCase();
      cl.appendChild(tx);
    });
    svg.appendChild(cl);
    svg.appendChild(sea);
    this.arrowG = svgEl('g', { class: 'w-arrows' });
    svg.appendChild(this.arrowG);
    // exércitos e nomes
    const badges = svgEl('g', { class: 'w-badges' });
    this.badges = T.map((t, i) => {
      const g = svgEl('g', { class: 'wb', transform: `translate(${t.x} ${t.y + 4})`, 'data-t': i });
      const sh = svgEl('ellipse', { class: 'wb-sh', rx: 9.5, ry: 3.6, cy: 1.2 });
      const stk = svgEl('g', { class: 'wb-stk' });
      const tag = svgEl('g', { class: 'wb-tag' });
      const tagBg = svgEl('rect', { x: -7.5, y: -6, width: 15, height: 11, rx: 5.5 });
      const tx = svgEl('text', { y: 2.6 });
      tag.append(tagBg, tx);
      const nm = svgEl('text', { class: 'wn', y: 11 });
      nm.textContent = t.name;
      const inner = svgEl('g', { class: 'wb-in' });
      inner.append(stk, tag);
      g.append(sh, inner, nm);
      badges.appendChild(g);
      return { g, inner, stk, tag, tagBg, tx, nm, n: -1, own: -2, h: -1 };
    });
    svg.appendChild(badges);
    this.fxG = svgEl('g', { class: 'w-fx' });
    svg.appendChild(this.fxG);
    this.dOwn = st.own.slice();
    this.dArm = st.arm.slice();
    this.lastSeq = Math.max(0, ...st.ev.map(e => e.seq));
    this.queue = [];
    this.busy = false;
    this.sel = this.target = this.dest = -1;
    this.initPanZoom();
    this.vb = null;
    this.fitted = false;
    this.svg.setAttribute('viewBox', `0 0 ${MAP.W} ${MAP.H}`);
    this.fit(true);
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => this.fit(false));
    this.ro.observe($('#war-wrap'));
    this.S.onLayout = () => this.fit(false);
    $('#game-layer').querySelector('.war-zoom').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.z === 'fit') this.fit(true, true);
      else this.zoomAt(b.dataset.z === 'in' ? 0.7 : 1.4);
      play('click');
    };
    $('#war-pop').onclick = e => this.onPop(e);
    $('#war-legend').onclick = e => { const b = e.target.closest('[data-cont]'); if (b) { play('click'); this.zoomToCont(b.dataset.cont); } };
    this.initTip();
    $('#war-modal').onclick = e => this.onModal(e);
    this.paintAll(true);
  }

  // ---------- zoom e arrasto ----------
  box() { const r = $('#war-wrap').getBoundingClientRect(); return { w: Math.max(50, r.width), h: Math.max(50, r.height), r }; }

  fit(reset, all = false) {
    const { w, h } = this.box();
    if (w < 120 || h < 120) return;
    if (!this.fitted) { reset = true; this.fitted = true; }
    const a = w / h;
    const full = a > MAP.W / MAP.H ? { w: MAP.H * a, h: MAP.H } : { w: MAP.W, h: MAP.W / a };
    this.maxW = full.w * 1.05;
    this.minW = Math.min(full.w, 170);
    if (!this.vb || reset) {
      if (all || a > 1.25) this.vb = { x: (MAP.W - full.w) / 2, y: (MAP.H - full.h) / 2, w: full.w, h: full.h };
      else {
        // celular em pé: altura do mapa inteira e centro nos seus territórios
        const vh = MAP.H * 1.02, vw = vh * a;
        let cx = 470;
        const st = this.st;
        if (st && st.you >= 0) {
          const mine = T.map((t, i) => i).filter(i => st.own[i] === st.you);
          if (mine.length) cx = mine.reduce((s, i) => s + T[i].x, 0) / mine.length;
        }
        this.vb = { x: cx - vw / 2, y: (MAP.H - vh) / 2, w: vw, h: vh };
      }
    } else {
      // mantém o centro e a escala, ajusta a proporção
      const cx = this.vb.x + this.vb.w / 2, cy = this.vb.y + this.vb.h / 2;
      const nw = this.vb.w, nh = nw / a;
      this.vb = { x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh };
    }
    this.applyVB();
  }

  clampVB() {
    const v = this.vb;
    const { w, h } = this.box();
    const a = w / h;
    v.w = Math.max(this.minW, Math.min(this.maxW, v.w));
    v.h = v.w / a;
    const padX = 40, padY = 30;
    if (v.w >= MAP.W + padX * 2) v.x = (MAP.W - v.w) / 2; else v.x = Math.max(-padX, Math.min(MAP.W + padX - v.w, v.x));
    if (v.h >= MAP.H + padY * 2) v.y = (MAP.H - v.h) / 2; else v.y = Math.max(-padY, Math.min(MAP.H + padY - v.h, v.y));
  }

  applyVB() {
    if (!this.vb) return;
    this.clampVB();
    const v = this.vb;
    this.svg.setAttribute('viewBox', `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`);
    const { w } = this.box();
    this.svg.classList.toggle('names', w / v.w > 1.15);
    this.placePop();
  }

  zoomAt(k, sx, sy) {
    const { w, h, r } = this.box();
    const v = this.vb;
    if (!v) return;
    const px = sx == null ? 0.5 : (sx - r.left) / w, py = sy == null ? 0.5 : (sy - r.top) / h;
    const mx = v.x + px * v.w, my = v.y + py * v.h;
    const nw = Math.max(this.minW, Math.min(this.maxW, v.w * k));
    v.h = v.h * nw / v.w; v.w = nw;
    v.x = mx - px * v.w; v.y = my - py * v.h;
    this.applyVB();
  }

  toScreen(x, y) {
    const { w, h } = this.box();
    const v = this.vb || { x: 0, y: 0, w: MAP.W, h: MAP.H };
    return { x: (x - v.x) / v.w * w, y: (y - v.y) / v.h * h };
  }

  initPanZoom() {
    const svg = this.svg;
    const pts = new Map();
    let g = null;
    svg.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { svg.setPointerCapture(e.pointerId); } catch { /* */ }
      if (pts.size === 1) g = { x: e.clientX, y: e.clientY, vb: { ...this.vb }, moved: false, t: e.target.closest('[data-t]') };
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        g = { pinch: true, d: Math.hypot(a.x - b.x, a.y - b.y), vb: { ...this.vb }, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, moved: true };
      }
    });
    svg.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !g) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const { w, r } = this.box();
      if (g.pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const k = g.d / Math.max(10, d);
        const v0 = g.vb;
        const px = (g.mx - r.left) / w, py = (g.my - r.top) / this.box().h;
        const nw = Math.max(this.minW, Math.min(this.maxW, v0.w * k));
        const nh = v0.h * nw / v0.w;
        const mx = v0.x + px * v0.w, my = v0.y + py * v0.h;
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        this.vb = { x: mx - px * nw - (cx - g.mx) / w * nw, y: my - py * nh - (cy - g.my) / this.box().h * nh, w: nw, h: nh };
        this.applyVB();
        return;
      }
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.moved && Math.hypot(dx, dy) > 7) g.moved = true;
      if (g.moved) {
        const k = g.vb.w / w;
        this.vb = { ...g.vb, x: g.vb.x - dx * k, y: g.vb.y - dy * k };
        this.applyVB();
      }
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (g && !g.moved && !g.pinch && pts.size === 0) {
        const t = g.t ? Number(g.t.getAttribute('data-t')) : -1;
        this.tap(t);
      }
      if (pts.size === 0) g = null;
      else if (pts.size === 1) { const [a] = [...pts.values()]; g = { x: a.x, y: a.y, vb: { ...this.vb }, moved: true }; }
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.deltaY > 0 ? 1.15 : 0.87, e.clientX, e.clientY); }, { passive: false });
  }

  // ---------- pintura ----------
  paintAll(instant) {
    T.forEach((_, i) => this.paintTerr(i, instant));
    this.paintMarks();
  }

  paintTerr(i, instant = false) {
    const o = this.dOwn[i], n = this.dArm[i];
    const b = this.badges[i];
    const col = this.color(o);
    const ownChanged = b.own !== o;
    if (ownChanged) {
      this.paths[i].style.fill = o >= 0 ? darken(col, 0.18) : '#5d6068';
      b.tagBg.style.fill = o >= 0 ? darken(col, 0.45) : '#3c3f47';
      b.tagBg.style.stroke = o >= 0 ? lighten(col, 0.35) : '#9a9da6';
      if (!instant && b.own !== -2) this.pulse(i, col);
      b.own = o;
    }
    if (b.n !== n || ownChanged) {
      // pilha de fichas: quanto mais exércitos, mais alta
      const discs = n <= 0 ? 0 : n <= 5 ? n : Math.min(10, 5 + Math.ceil((n - 5) / 4));
      const base = o >= 0 ? col : '#8d9099';
      const side = darken(base, 0.35), top = lighten(base, 0.18), rim = lighten(base, 0.55);
      let html = '';
      for (let k = 0; k < discs; k++) {
        const y = -k * 2.3;
        html += `<path d="M-7.4 ${y} v-2.3 a7.4 3 0 0 0 14.8 0 v2.3 a7.4 3 0 0 1 -14.8 0z" fill="${side}"/><path d="M-7.4 ${y} v-2.3 a7.4 3 0 0 0 14.8 0 v2.3 a7.4 3 0 0 1 -14.8 0z" fill="url(#wstack)"/>`;
      }
      const ty = -discs * 2.3;
      html += `<ellipse cx="0" cy="${ty}" rx="7.4" ry="3" fill="${top}" stroke="${rim}" stroke-width=".6"/>`;
      if (n >= 10) html += `<ellipse cx="0" cy="${ty}" rx="4.4" ry="1.7" fill="none" stroke="${rim}" stroke-width=".7" stroke-dasharray="1.2 1"/>`;
      b.stk.innerHTML = html;
      b.tag.setAttribute('transform', `translate(0 ${ty - 7})`);
      const wide = String(n).length > 1;
      b.tagBg.setAttribute('x', wide ? -9.5 : -7.5); b.tagBg.setAttribute('width', wide ? 19 : 15);
      b.tx.textContent = n;
      b.nm.setAttribute('y', 9.5);
      if (!instant && b.n !== -1 && b.n !== n) { b.inner.classList.remove('bump'); void b.inner.getBBox(); b.inner.classList.add('bump'); }
      b.n = n;
    }
  }

  paintMarks() {
    const st = this.st;
    if (!st) return;
    const my = st.myTurn ? st.you : -2;
    const actable = new Set();
    if (st.myTurn && st.stage === 'attack' && this.sel < 0) T.forEach((_, i) => { if (st.own[i] === my && st.arm[i] >= 2 && ADJ[i].some(j => st.own[j] !== my)) actable.add(i); });
    if (st.myTurn && st.stage === 'reinforce') {
      const pools = st.pools.filter(p => p.n > 0);
      const contOnly = pools.length && pools.every(p => p.cont);
      T.forEach((t, i) => { if (st.own[i] === my && (!contOnly || pools.some(p => p.cont === t.cont))) actable.add(i); });
    }
    if (st.myTurn && st.stage === 'fortify' && this.sel < 0) T.forEach((_, i) => { if (st.own[i] === my && st.arm[i] - 1 - (st.frozen[i] || 0) > 0 && ADJ[i].some(j => st.own[j] === my)) actable.add(i); });
    const targets = new Set();
    if (this.sel >= 0 && st.myTurn) {
      if (st.stage === 'attack') ADJ[this.sel].forEach(j => { if (st.own[j] !== my) targets.add(j); });
      if (st.stage === 'fortify') ADJ[this.sel].forEach(j => { if (st.own[j] === my) targets.add(j); });
    }
    this.paths.forEach((p, i) => {
      p.classList.toggle('act', actable.has(i));
      p.classList.toggle('sel', i === this.sel);
      p.classList.toggle('tgt', targets.has(i));
      p.classList.toggle('dst', i === this.target || i === this.dest);
    });
    this.badges.forEach((b, i) => b.g.classList.toggle('hi', i === this.sel || i === this.target || i === this.dest));
    // seta
    this.arrowG.innerHTML = '';
    const to = this.target >= 0 ? this.target : this.dest;
    if (this.sel >= 0 && to >= 0) this.arrowG.appendChild(this.arrowPath(this.sel, to, st.stage === 'attack' ? '#ff5a4a' : '#7ee081'));
  }

  arrowPath(a, b, color) {
    const A = T[a], B = T[b];
    let bx = B.x, by = B.y;
    if (Math.abs(A.x - B.x) > 500) bx = A.x < B.x ? -20 : MAP.W + 20;
    const mx = (A.x + bx) / 2, my = (A.y + by) / 2 - Math.min(40, Math.hypot(bx - A.x, by - A.y) * 0.25);
    const len = Math.hypot(bx - A.x, by - A.y);
    const k = Math.max(0, (len - 12) / len);
    const ex = A.x + (bx - A.x) * k, ey = A.y + (by - A.y) * k;
    const p = svgEl('path', { d: `M${A.x} ${A.y} Q${mx} ${my} ${ex} ${ey}`, stroke: color, 'marker-end': 'url(#warrow)', class: 'w-arrow' });
    return p;
  }

  pulse(i, col) {
    const t = T[i];
    const c = svgEl('circle', { cx: t.x, cy: t.y, r: 6, fill: 'none', stroke: col, 'stroke-width': 3 });
    this.fxG.appendChild(c);
    this.tween(700, k => { c.setAttribute('r', 6 + 34 * easeOut(k)); c.setAttribute('opacity', 1 - k); }, () => c.remove());
  }

  floatText(i, text, color) {
    const t = T[i];
    const el = svgEl('text', { x: t.x + 10, y: t.y - 8, class: 'w-float', fill: color });
    el.textContent = text;
    this.fxG.appendChild(el);
    this.tween(1100, k => { el.setAttribute('y', t.y - 8 - 18 * easeOut(k)); el.setAttribute('opacity', k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3); }, () => el.remove());
  }

  flyArmy(a, b, n, color) {
    return new Promise(res => {
      const A = T[a], B = T[b];
      let bx = B.x, by = B.y;
      const wrap = Math.abs(A.x - B.x) > 500;
      const g = svgEl('g', { class: 'w-token' });
      const c = svgEl('circle', { r: 7, fill: color, stroke: '#fff', 'stroke-width': 1.4 });
      const tx = svgEl('text', { y: 3 });
      tx.textContent = n;
      g.append(c, tx);
      this.fxG.appendChild(g);
      if (wrap) bx = A.x < B.x ? -20 : MAP.W + 20;
      const mx = (A.x + bx) / 2, my = (A.y + by) / 2 - 30;
      this.tween(this.S.ms(520), k => {
        const e = easeOut(k);
        const x = (1 - e) * (1 - e) * A.x + 2 * (1 - e) * e * mx + e * e * bx;
        const y = (1 - e) * (1 - e) * A.y + 2 * (1 - e) * e * my + e * e * by;
        g.setAttribute('transform', `translate(${x} ${y}) scale(${1 + Math.sin(k * Math.PI) * 0.35})`);
      }, () => { g.remove(); res(); });
    });
  }

  tween(ms, fn, done) {
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / Math.max(1, ms));
      fn(k);
      if (k < 1) requestAnimationFrame(step); else if (done) done();
    };
    requestAnimationFrame(step);
  }

  // ---------- estado novo ----------
  update(st) {
    const prev = this.st;
    this.st = st;
    const S = this.S;
    const rebuilt = S.configure({ key: 'war:' + st.id, n: st.maxSeats, you: st.you, handSpace: 0, kind: 'war' });
    if (rebuilt || !prev || prev.id !== st.id || !document.getElementById('war-map')) {
      this.mount(st);
    } else {
      const evs = st.ev.filter(e => e.seq > this.lastSeq);
      this.lastSeq = Math.max(this.lastSeq, ...st.ev.map(e => e.seq));
      if (evs.some(e => e.type === 'start')) { this.queue = []; this.dOwn = st.own.slice(); this.dArm = st.arm.slice(); this.paintAll(false); this.hideResult(); this.sel = this.target = this.dest = -1; }
      else this.queue.push(...evs);
      if (!this.busy) this.runQueue();
    }
    if (!st.myTurn || (prev && prev.stage !== st.stage)) { this.sel = this.target = this.dest = -1; }
    if (st.stage === 'occupy' && st.occ) this.moveN = st.occ.max;
    if (prev && !prev.myTurn && st.myTurn && st.phase === 'playing') { play('turn'); if (this.app.settings().vibrate) vibrate([20, 40, 20]); }
    this.renderPlayers(st);
    this.renderDock(st);
    this.renderLegend(st);
    this.paintMarks();
    this.placePop();
    if (st.phase === 'waiting') this.S.message('');
    if (st.phase !== 'ended') this.hideResult();
    this.refreshModal();
  }

  async runQueue() {
    this.busy = true;
    while (this.queue.length) {
      const e = this.queue.shift();
      try { await this.play(e, this.queue.length); } catch (err) { console.error(err); }
    }
    this.busy = false;
    // sincroniza tudo com o estado verdadeiro
    if (this.st) {
      this.dOwn = this.st.own.slice();
      this.dArm = this.st.arm.slice();
      T.forEach((_, i) => this.paintTerr(i));
      this.paintMarks();
      this.placePop();
    }
  }

  wait(ms) { return new Promise(r => setTimeout(r, this.S.ms(ms))); }

  async play(e, backlog) {
    const st = this.st;
    const fast = backlog > 6;
    const name = s => (st.seats[s] ? st.seats[s].name : 'Jogador');
    switch (e.type) {
      case 'turn':
        this.banner(`<span class="wb-dot" style="background:${this.color(e.seat)}"></span>${e.seat === st.you ? 'Sua vez!' : `Vez de ${esc(name(e.seat))}`}${e.round === 1 ? '<small>1ª rodada: só distribuir exércitos</small>' : ''}`);
        if (!fast) await this.wait(250);
        break;
      case 'place':
        this.dArm[e.t] += e.n;
        this.paintTerr(e.t);
        this.floatText(e.t, '+' + e.n, '#9ff5a6');
        if (!fast) { play('chip'); await this.wait(120); }
        break;
      case 'trade':
        e.bonus.forEach(t => { this.dArm[t] += 2; this.paintTerr(t); this.floatText(t, '+2', '#ffd36b'); });
        this.banner(`🃏 ${esc(name(e.seat))} trocou cartas: <b>+${e.value}</b> exércitos`);
        play('shuffle');
        await this.wait(500);
        break;
      case 'roll':
        await this.showDice(e, fast);
        break;
      case 'occupy':
      case 'move':
        if (!fast) await this.flyArmy(e.from, e.to, e.n, this.color(e.seat));
        this.dArm[e.from] -= e.n;
        this.dArm[e.to] += e.n;
        this.paintTerr(e.from); this.paintTerr(e.to);
        if (!fast) play('chips');
        break;
      case 'card':
        if (e.seat === st.you) { this.app.toast('🃏 Você ganhou uma carta!'); play('pop'); }
        break;
      case 'elim':
        this.banner(`☠️ Os exércitos <b style="color:${this.color(e.seat)}">${esc(st.colors[e.seat].name)}</b> foram destruídos!`);
        play('allin');
        await this.wait(900);
        break;
      case 'end':
        await this.wait(500);
        this.showResult(this.st);
        break;
      default: break;
    }
  }

  async showDice(e, fast) {
    const st = this.st;
    const box = $('#war-dice');
    const r = e.rolls[e.rolls.length - 1];
    const atkC = this.color(e.seat), defC = this.color(e.def);
    const render = (a, d, settled) => {
      box.innerHTML = `
        <div class="wd-side atk" style="--c:${atkC}"><small>${esc(T[e.from].name)}</small><div>${a.map((v, k) => diceHTML(v, 'red' + (settled && k < d.length && !(v > d[k]) ? ' lost' : ''))).join('')}</div></div>
        <span class="wd-vs">⚔</span>
        <div class="wd-side def" style="--c:${defC}"><small>${esc(T[e.to].name)}</small><div>${d.map((v, k) => diceHTML(v, 'yel' + (settled && k < a.length && a[k] > v ? ' lost' : ''))).join('')}</div></div>
        ${e.n > 1 ? `<span class="wd-n">${e.n} rodadas</span>` : ''}`;
    };
    this.target = e.to; this.sel = e.from;
    this.paintMarks();
    box.classList.add('show');
    if (!fast) {
      play('shuffle');
      for (let k = 0; k < 6; k++) {
        render(r.a.map(() => 1 + Math.floor(Math.random() * 6)), r.d.map(() => 1 + Math.floor(Math.random() * 6)), false);
        box.querySelectorAll('.die').forEach(d => d.classList.add('rolling'));
        await this.wait(70);
      }
    }
    render(r.a, r.d, true);
    play('chip');
    // perdas
    const lostA = this.dArm[e.from] - e.armFrom, lostD = this.dArm[e.to] - e.armTo;
    this.dArm[e.from] = e.armFrom;
    this.dArm[e.to] = e.armTo;
    if (lostA > 0) this.floatText(e.from, '−' + lostA, '#ff7a6b');
    if (lostD > 0) this.floatText(e.to, '−' + lostD, '#ff7a6b');
    this.paintTerr(e.from); this.paintTerr(e.to);
    if (e.won) {
      this.dOwn[e.to] = e.seat;
      this.paintTerr(e.to);
      this.boom(e.to, atkC);
      play('win');
      if (e.seat === st.you && this.app.settings().vibrate) vibrate([30, 30, 60]);
    }
    await this.wait(fast ? 250 : e.won ? 900 : 650);
    box.classList.remove('show');
    const keep = this.st.myTurn && this.st.stage === 'attack' && !e.won && this.st.own[e.from] === this.st.you && this.st.arm[e.from] >= 2 && this.st.own[e.to] !== this.st.you;
    if (!keep) { this.target = -1; this.sel = -1; }
    this.paintMarks();
  }

  boom(i, col) {
    const t = T[i];
    for (let k = 0; k < 3; k++) {
      const c = svgEl('circle', { cx: t.x, cy: t.y, r: 4, fill: 'none', stroke: k === 1 ? '#fff' : col, 'stroke-width': 2.5 - k * 0.5 });
      this.fxG.appendChild(c);
      this.tween(800 + k * 200, q => { c.setAttribute('r', 4 + (30 + k * 12) * easeOut(q)); c.setAttribute('opacity', 1 - q); }, () => c.remove());
    }
    this.floatText(i, '⚑', col);
  }

  banner(html) {
    const b = $('#war-banner');
    if (!b) return;
    b.innerHTML = html;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this._bt);
    this._bt = setTimeout(() => b.classList.remove('show'), 2200);
  }

  // ---------- toque no mapa ----------
  tap(i) {
    const st = this.st;
    if (!st || i < 0) { this.clearSel(); return; }
    if (!st.myTurn) { this.peek(i); return; }
    const my = st.you;
    const mine = st.own[i] === my;
    if (st.stage === 'reinforce') {
      if (!mine) { this.peek(i); return; }
      const avail = this.availFor(i);
      const n = this.placeAmt === 'all' ? avail : Math.min(this.placeAmt, avail);
      if (n <= 0) { this.app.toast('Esses exércitos são do bônus de outro continente.', true); return; }
      this.send('place', { t: i, n });
      play('chip');
      return;
    }
    if (st.stage === 'attack') {
      if (mine) {
        if (st.arm[i] < 2) { this.app.toast('Precisa de 2 ou mais exércitos para atacar.', true); return; }
        this.sel = this.sel === i ? -1 : i; this.target = -1;
      } else if (this.sel >= 0 && ADJ[this.sel].includes(i)) { this.target = i; }
      else { this.peek(i); return; }
      play('click');
      this.paintMarks(); this.renderDock(st); this.placePop();
      return;
    }
    if (st.stage === 'fortify') {
      if (!mine) { this.clearSel(); return; }
      if (this.sel >= 0 && this.sel !== i && ADJ[this.sel].includes(i)) {
        this.dest = i;
        const can = st.arm[this.sel] - 1 - (st.frozen[this.sel] || 0);
        this.moveN = Math.max(1, can);
      } else {
        const can = st.arm[i] - 1 - (st.frozen[i] || 0);
        if (can <= 0) { this.app.toast('Nenhum exército livre para sair daí.', true); return; }
        this.sel = this.sel === i ? -1 : i; this.dest = -1;
      }
      play('click');
      this.paintMarks(); this.renderDock(st); this.placePop();
    }
  }

  peek(i) {
    const st = this.st;
    const o = st.own[i];
    const who = o >= 0 && st.seats[o] ? st.seats[o].name : o >= 0 ? st.colors[o].name : 'neutro';
    this.banner(`<span class="wb-dot" style="background:${this.color(o)}"></span><b>${esc(T[i].name)}</b> · ${st.arm[i]} exército${st.arm[i] === 1 ? '' : 's'} · ${esc(who)}<small>${MAP.cont[T[i].cont].name} (+${MAP.cont[T[i].cont].bonus})</small>`);
  }

  clearSel() { this.sel = this.target = this.dest = -1; this.paintMarks(); this.placePop(); if (this.st) this.renderDock(this.st); }

  availFor(i) {
    const st = this.st;
    return st.pools.filter(p => p.cont === null || p.cont === T[i].cont).reduce((a, p) => a + p.n, 0);
  }

  send(type, data = {}) {
    return this.app.emit('table:action', { type, ...data }).then(r => { if (r.error) this.app.toast(r.error, true); return r; });
  }

  // menu flutuante perto do alvo (ataque)
  placePop() {
    const pop = $('#war-pop');
    if (!pop) return;
    const st = this.st;
    if (!st || !st.myTurn || st.stage !== 'attack' || this.sel < 0 || this.target < 0 || this.busy) { pop.classList.remove('show'); return; }
    const p = this.toScreen(T[this.target].x, T[this.target].y);
    const { w, h } = this.box();
    pop.innerHTML = `<b>${esc(T[this.sel].name)} → ${esc(T[this.target].name)}</b><small>${st.arm[this.sel]} contra ${st.arm[this.target]}</small>
      <div><button class="btn btn-primary btn-sm" data-w="attack">🎲 Atacar</button><button class="btn btn-ghost btn-sm" data-w="blitz">⚡ Até o fim</button><button class="btn btn-ghost btn-sm" data-w="x">✕</button></div>`;
    pop.style.left = Math.max(120, Math.min(w - 120, p.x)) + 'px';
    const below = p.y < 150;
    pop.classList.toggle('below', below);
    pop.style.top = (below ? Math.min(h - 120, p.y + 18) : Math.min(h - 10, p.y - 18)) + 'px';
    pop.classList.add('show');
  }

  onPop(e) {
    const b = e.target.closest('[data-w]');
    if (!b) return;
    const k = b.dataset.w;
    if (k === 'x') { this.target = -1; this.paintMarks(); this.placePop(); return; }
    const from = this.sel, to = this.target;
    $('#war-pop').classList.remove('show');
    this.send(k, { from, to });
  }

  // ---------- legenda dos continentes, dica ao passar o mouse, zoom animado ----------
  renderLegend(st) {
    const el = $('#war-legend');
    if (!el) return;
    const SHORT = { an: 'Am. Norte', as: 'Am. Sul', eu: 'Europa', af: 'África', asia: 'Ásia', oc: 'Oceania' };
    const html = Object.entries(MAP.cont).map(([k, c]) => {
      const ts = T.map((t, i) => i).filter(i => T[i].cont === k);
      const o = st.own[ts[0]];
      const whole = o >= 0 && ts.every(i => st.own[i] === o);
      const mine = st.you >= 0 ? ts.filter(i => st.own[i] === st.you).length : -1;
      return `<button data-cont="${k}" style="--cc:${c.color}" class="${whole ? 'owned' : ''}"><i></i><b>${SHORT[k]}</b><span>+${c.bonus}</span>${whole ? `<em style="background:${this.color(o)}"></em>` : mine > 0 ? `<small>${mine}/${ts.length}</small>` : ''}</button>`;
    }).join('');
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  animateVB(to, ms = 480) {
    const from = { ...this.vb };
    const { w, h } = this.box();
    to.h = to.w / (w / h);
    this.tween(ms, k => {
      const e = easeOut(k);
      this.vb = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e };
      this.applyVB();
    });
  }

  zoomToCont(k) {
    const ts = T.filter(t => t.cont === k);
    const xs = ts.map(t => t.x), ys = ts.map(t => t.y);
    const minX = Math.min(...xs) - 50, maxX = Math.max(...xs) + 50, minY = Math.min(...ys) - 45, maxY = Math.max(...ys) + 45;
    const { w, h } = this.box();
    const a = w / h;
    let vw = Math.max(maxX - minX, (maxY - minY) * a);
    vw = Math.max(this.minW, Math.min(this.maxW, vw));
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    this.animateVB({ x: cx - vw / 2, y: cy - vw / a / 2, w: vw });
    ts.forEach(t => this.pulse(IDX[t.id], MAP.cont[k].color));
  }

  zoomToTerr(i) {
    const { w, h } = this.box();
    const a = w / h;
    const vw = Math.max(this.minW, Math.min(this.vb.w, 300));
    this.animateVB({ x: T[i].x - vw / 2, y: T[i].y - vw / a / 2, w: vw });
    setTimeout(() => { this.boom(i, this.color(this.st.own[i])); this.peek(i); }, 420);
  }

  initTip() {
    const tip = $('#war-tip');
    let last = -1;
    this.svg.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || e.buttons) { tip.classList.remove('show'); return; }
      const g = e.target.closest('[data-t]');
      const i = g ? Number(g.getAttribute('data-t')) : -1;
      if (i < 0) { tip.classList.remove('show'); this.hoverNb(-1); last = -1; return; }
      const r = $('#war-wrap').getBoundingClientRect();
      tip.style.left = (e.clientX - r.left + 14) + 'px';
      tip.style.top = (e.clientY - r.top + 14) + 'px';
      if (i !== last) {
        last = i;
        const st = this.st, o = st.own[i];
        const who = o >= 0 && st.seats[o] ? st.seats[o].name : o >= 0 ? st.colors[o].name : 'neutro';
        const enemies = ADJ[i].filter(j => st.own[j] !== o).length;
        tip.innerHTML = `<b>${esc(T[i].name)}</b><span><i style="background:${this.color(o)}"></i>${esc(who)}</span>
          <span class="big">⚔ ${st.arm[i]} exército${st.arm[i] === 1 ? '' : 's'}</span><small>${MAP.cont[T[i].cont].name} · ${ADJ[i].length} vizinhos${enemies ? ` · ${enemies} inimigo${enemies > 1 ? 's' : ''}` : ''}</small>`;
        this.hoverNb(i);
      }
      tip.classList.add('show');
    });
    this.svg.addEventListener('pointerleave', () => { tip.classList.remove('show'); this.hoverNb(-1); last = -1; });
  }

  hoverNb(i) {
    if (this._nb === i) return;
    this._nb = i;
    const nb = i >= 0 ? new Set(ADJ[i]) : null;
    this.paths.forEach((p, k) => { p.classList.toggle('nb', !!nb && nb.has(k)); p.classList.toggle('hov', k === i); });
  }

  // ---------- jogadores ----------
  renderPlayers(st) {
    const el = $('#war-players');
    if (!el) return;
    const idx = [...Array(st.maxSeats).keys()];
    const order = st.order && st.order.length ? [...st.order, ...idx.filter(i => !st.order.includes(i))] : idx;
    const html = order.map(i => {
      const p = st.seats[i];
      const col = st.colors[i].hex;
      if (!p) return st.you < 0 ? `<button class="wp empty" data-sit="${i}" style="--c:${col}"><span class="wp-av">＋</span><span class="wp-info"><b>Sentar</b><small>${st.colors[i].name.replace(/s$/, '')}</small></span></button>` : '';
      const turn = st.turn === i;
      return `<div class="wp ${turn ? 'turn' : ''} ${p.inGame && !p.alive ? 'dead' : ''} ${i === st.you ? 'me' : ''}" data-seat="${i}" style="--c:${col}">
        <span class="wp-av">${avatarHTML(p.name, p.photo)}</span>
        <span class="wp-info"><b>${esc(p.name)}${i === st.you ? ' (você)' : ''}</b>
        <small>${p.inGame ? (p.alive ? `🗺 ${p.terr} · ⚔ ${p.armies} · 🃏 ${p.cards}` : '☠️ fora') : 'próxima partida'}</small></span>
        ${turn ? `<i class="wp-time" style="--t:${Math.round(st.turnLeft)}ms"></i>` : ''}
      </div>`;
    }).join('');
    if (el.innerHTML !== html) {
      el.innerHTML = html;
      el.querySelectorAll('[data-sit]').forEach(b => { b.onclick = () => this.app.emit('table:sit', { seat: Number(b.dataset.sit) }).then(r => r.error && this.app.toast(r.error, true)); });
      el.querySelectorAll('.wp[data-seat]').forEach(c => { c.onclick = () => { if (this.st.phase !== 'playing') return; this.armSeat = Number(c.dataset.seat); this.modal = 'armies'; this.refreshModal(true); play('pop'); this.flashSeat(this.armSeat); }; });
      const t = el.querySelector('.wp-time');
      if (t) requestAnimationFrame(() => t.classList.add('run'));
      const cur = el.querySelector('.wp.turn');
      if (cur) cur.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }
    // posição das fotos (reações saem delas) e barra de emojis ao lado da sua foto
    this.S.seatPos = st.seats.map((p, i) => { const a = el.querySelector(`[data-seat="${i}"] .wp-av`); return a ? this.S.rel(a) : { x: 0, y: 0 }; });
    const bar = document.getElementById('emo-bar');
    const mine = st.you >= 0 ? el.querySelector(`[data-seat="${st.you}"]`) : null;
    if (mine && bar) {
      const r = this.S.rel(mine);
      const half = mine.offsetWidth / 2;
      bar.classList.remove('rev'); bar.classList.add('down');
      bar.style.left = Math.min(this.S.stage.clientWidth - 24, r.x + half + 20) + 'px';
      bar.style.top = (r.y + 2) + 'px';
      bar.classList.add('show');
    } else if (bar) bar.classList.remove('show');
  }

  flashSeat(seat) {
    this.paths.forEach((p, i) => p.classList.toggle('dim', this.st.own[i] !== seat));
    clearTimeout(this._dim);
    this._dim = setTimeout(() => this.paths.forEach(p => p.classList.remove('dim')), 2600);
  }

  // ---------- barra de ações ----------
  renderDock(st) {
    document.getElementById('dock').classList.remove('my-turn');
    const wb = document.getElementById('wait-bar');
    const me = st.you >= 0 ? st.seats[st.you] : null;
    const inGame = me && me.inGame && me.alive;
    const cards = st.myCards ? st.myCards.length : 0;
    const extras = (st.phase === 'playing' ? '<button class="btn btn-ghost btn-sm wbtn" data-wa="armies" title="Exércitos">📊</button>' : '')
      + (inGame ? `<button class="btn btn-ghost btn-sm wbtn" data-wa="goal">🎯</button><button class="btn btn-ghost btn-sm wbtn ${st.canTrade ? 'glow' : ''}" data-wa="cards">🃏 ${cards}</button>` : '');
    let html;
    if (st.phase === 'waiting') html = `<div class="wait-msg">${st.started ? 'Preparando o mapa…' : '🌍 Esperando a partida começar'}</div>`;
    else if (st.phase === 'ended') html = '<div class="wait-msg">Fim de jogo!</div>';
    else if (!st.myTurn) {
      const t = st.turn >= 0 && st.seats[st.turn] ? st.seats[st.turn].name : '…';
      html = `<div class="wait-msg wmsg"><span class="wb-dot" style="background:${this.color(st.turn)}"></span>${st.you >= 0 && !inGame ? (me && me.inGame ? '☠️ Você foi eliminado · ' : '👀 Entra na próxima · ') : ''}${esc(t)} está ${STAGE_NAME[st.stage] || 'jogando'}…</div>${extras}`;
    } else if (st.stage === 'reinforce') {
      const left = st.pools.reduce((a, p) => a + p.n, 0);
      const bonus = st.pools.filter(p => p.cont && p.n > 0).map(p => `+${p.n} ${MAP.cont[p.cont].name}`).join(' · ');
      const must = cards >= 5;
      html = `<div class="wait-msg go wmsg">${must ? '🃏 Troque suas cartas!' : `Coloque <b>${left}</b> exército${left === 1 ? '' : 's'}`}${bonus ? `<small>${bonus}</small>` : ''}</div>
        <div class="wseg">${[1, 3, 'all'].map(v => `<button data-amt="${v}" class="${this.placeAmt === v ? 'sel' : ''}">${v === 'all' ? 'Tudo' : '+' + v}</button>`).join('')}</div>${extras}`;
    } else if (st.stage === 'attack') {
      const msg = this.sel < 0 ? 'Toque num território seu para atacar' : this.target < 0 ? `De <b>${esc(T[this.sel].name)}</b>: escolha o alvo` : 'Role os dados!';
      html = `<div class="wait-msg go wmsg">${msg}</div>${extras}<button class="btn btn-primary btn-sm" data-wa="endAttack">Remanejar ➜</button>`;
    } else if (st.stage === 'occupy' && st.occ) {
      html = `<div class="wait-msg go wmsg">Mover para <b>${esc(T[st.occ.to].name)}</b></div>
        <div class="wnum"><button data-n="-1">−</button><b>${this.moveN}</b><button data-n="1">＋</button></div>
        <button class="btn btn-primary btn-sm" data-wa="occupy">Ocupar</button>`;
    } else if (st.stage === 'fortify') {
      if (this.sel >= 0 && this.dest >= 0) {
        html = `<div class="wait-msg go wmsg">${esc(T[this.sel].name)} → <b>${esc(T[this.dest].name)}</b></div>
          <div class="wnum"><button data-n="-1">−</button><b>${this.moveN}</b><button data-n="1">＋</button></div>
          <button class="btn btn-primary btn-sm" data-wa="move">Mover</button><button class="btn btn-ghost btn-sm" data-wa="x">✕</button>`;
      } else html = `<div class="wait-msg go wmsg">${this.sel < 0 ? 'Remaneje: toque na origem' : 'Agora no destino (vizinho seu)'}</div>${extras}<button class="btn btn-primary btn-sm" data-wa="endTurn">Encerrar vez ✓</button>`;
    } else html = `<div class="wait-msg wmsg">…</div>${extras}`;
    if (wb.innerHTML !== html) wb.innerHTML = html;
    wb.onclick = e => this.onDock(e);
    document.getElementById('my-hand-name').classList.remove('show');
  }

  onDock(e) {
    const st = this.st;
    if (!st || this.app.game() !== 'war') return;
    const amt = e.target.closest('[data-amt]');
    if (amt) { this.placeAmt = amt.dataset.amt === 'all' ? 'all' : Number(amt.dataset.amt); play('click'); this.renderDock(st); return; }
    const nb = e.target.closest('[data-n]');
    if (nb) {
      const max = st.stage === 'occupy' ? st.occ.max : st.arm[this.sel] - 1 - (st.frozen[this.sel] || 0);
      const min = st.stage === 'occupy' ? st.occ.min : 1;
      this.moveN = Math.max(min, Math.min(max, this.moveN + Number(nb.dataset.n)));
      play('click');
      this.renderDock(st);
      return;
    }
    const b = e.target.closest('[data-wa]');
    if (!b) return;
    const k = b.dataset.wa;
    if (k === 'goal') { this.openModal('goal'); return; }
    if (k === 'armies') { this.armSeat = null; this.openModal('armies'); return; }
    if (k === 'cards') { this.openModal('cards'); return; }
    if (k === 'x') { this.clearSel(); return; }
    if (k === 'occupy') { this.send('occupy', { n: this.moveN }); return; }
    if (k === 'move') { const from = this.sel, to = this.dest, n = this.moveN; this.sel = this.dest = -1; this.send('move', { from, to, n }); return; }
    if (k === 'endAttack') { this.sel = this.target = -1; this.send('endAttack'); return; }
    if (k === 'endTurn') { this.sel = this.dest = -1; this.send('endTurn'); }
  }

  // ---------- janelas: objetivo e cartas ----------
  openModal(kind) {
    this.modal = kind;
    this.pick = null;
    this.refreshModal(true);
    play('pop');
  }

  refreshModal(force) {
    const m = $('#war-modal');
    if (!m || !this.modal) return;
    const st = this.st;
    let html = '';
    if (this.modal === 'armies') {
      const seats = (st.order && st.order.length ? st.order : st.seats.map((p, i) => i)).filter(i => st.seats[i] || st.own.includes(i));
      if (this.armSeat == null || !seats.includes(this.armSeat)) this.armSeat = st.you >= 0 && seats.includes(st.you) ? st.you : seats[0];
      const S = this.armSeat;
      const mine = T.map((t, i) => i).filter(i => st.own[i] === S);
      const total = mine.reduce((a, i) => a + st.arm[i], 0);
      const max = Math.max(1, ...mine.map(i => st.arm[i]));
      const conts = Object.keys(MAP.cont).filter(k => T.every((t, i) => t.cont !== k || st.own[i] === S));
      const p = st.seats[S];
      const groups = Object.entries(MAP.cont).map(([k, c]) => {
        const list = mine.filter(i => T[i].cont === k).sort((a, b) => st.arm[b] - st.arm[a]);
        if (!list.length) return '';
        const all = T.filter(t => t.cont === k).length;
        return `<div class="ar-cont" style="--cc:${c.color}"><div class="ar-ch"><i></i><b>${c.name}</b><span>${list.length}/${all}${list.length === all ? ' · +' + c.bonus + ' ✓' : ''}</span></div>
          ${list.map(i => `<button class="ar-row" data-zt="${i}"><span class="ar-n">${esc(T[i].name)}</span><span class="ar-bar"><i style="width:${Math.max(6, 100 * st.arm[i] / max)}%;background:${this.color(S)}"></i></span><b>${st.arm[i]}</b></button>`).join('')}</div>`;
      }).join('');
      html = `<div class="wm-card armies"><b>📊 Exércitos no mapa</b>
        <div class="ar-tabs">${seats.map(i => `<button data-as="${i}" class="${i === S ? 'on' : ''}" style="--c:${this.color(i)}">${st.seats[i] ? `<span class="ar-av">${avatarHTML(st.seats[i].name, st.seats[i].photo)}</span>${esc(st.seats[i].name)}` : esc(st.colors[i].name)}</button>`).join('')}</div>
        <div class="ar-sum" style="--c:${this.color(S)}"><div><b>${mine.length}</b><small>territórios</small></div><div><b>${total}</b><small>exércitos</small></div><div><b>${p && p.inGame ? p.cards : 0}</b><small>cartas</small></div><div><b>${conts.length}</b><small>continentes</small></div></div>
        <div class="ar-list">${groups || '<p class="wc-empty">Sem territórios.</p>'}</div>
        <small>Toque num país para vê-lo no mapa.</small>
        <button class="btn btn-ghost" data-m="close">Fechar</button></div>`;
    } else if (this.modal === 'goal') {
      html = `<div class="wm-card goal"><span class="wm-ico">🎯</span><small>Seu objetivo ${st.mode === 'mundo' ? '' : 'secreto'}</small>
        <p>${esc(st.myGoal || 'Você não está nesta partida.')}</p><button class="btn btn-primary" data-m="close">Entendi</button></div>`;
    } else {
      const cards = st.myCards || [];
      if (!this.pick) this.pick = this.autoPick(cards);
      const can = st.myTurn && st.stage === 'reinforce';
      html = `<div class="wm-card cards"><b>Suas cartas</b><small>Troque 3 com o mesmo símbolo ou 3 diferentes (★ vale qualquer um). Próxima troca: <b>+${st.nextTrade}</b> exércitos.</small>
        <div class="wcards">${cards.length ? cards.map((c, k) => `<button class="wcard ${this.pick.includes(k) ? 'on' : ''} ${c.t >= 0 && st.own[c.t] === st.you ? 'owned' : ''}" data-k="${k}" style="--cc:${c.t >= 0 ? MAP.cont[T[c.t].cont].color : '#d4af37'}">
          <span class="wc-sym">${SYM[c.s]}</span><span class="wc-name">${c.t >= 0 ? esc(T[c.t].name) : 'Coringa'}</span>${c.t >= 0 && st.own[c.t] === st.you ? '<em>+2</em>' : ''}</button>`).join('') : '<p class="wc-empty">Você ainda não tem cartas. Conquiste pelo menos um território na sua vez para ganhar uma.</p>'}</div>
        <div class="wm-row">${can ? `<button class="btn btn-primary" data-m="trade" ${this.pick.length === 3 ? '' : 'disabled'}>Trocar 3 cartas</button>` : ''}<button class="btn btn-ghost" data-m="close">Fechar</button></div></div>`;
    }
    if (force || m._h !== html) {
      const sc = m.querySelector('.ar-list');
      const top = sc ? sc.scrollTop : 0;
      m.innerHTML = html;
      m._h = html;
      const sc2 = m.querySelector('.ar-list');
      if (sc2 && !force) sc2.scrollTop = top;
    }
    m.classList.add('show');
  }

  autoPick(cards) {
    const n = cards.length;
    const ok = idx => { const s = idx.map(k => cards[k].s).filter(v => v !== 3); return s.length < 3 || new Set(s).size === 1 || new Set(s).size === 3; };
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) if (ok([a, b, c])) return [a, b, c];
    return [];
  }

  onModal(e) {
    const m = $('#war-modal');
    if (e.target === m) { this.closeModal(); return; }
    const as = e.target.closest('[data-as]');
    if (as) { this.armSeat = Number(as.dataset.as); play('click'); this.refreshModal(true); return; }
    const zt = e.target.closest('[data-zt]');
    if (zt) { this.closeModal(); this.zoomToTerr(Number(zt.dataset.zt)); return; }
    const c = e.target.closest('[data-k]');
    if (c) {
      const k = Number(c.dataset.k);
      this.pick = this.pick.includes(k) ? this.pick.filter(x => x !== k) : [...this.pick, k].slice(-3);
      play('click');
      this.refreshModal(true);
      return;
    }
    const b = e.target.closest('[data-m]');
    if (!b) return;
    if (b.dataset.m === 'close') this.closeModal();
    if (b.dataset.m === 'trade') { this.send('trade', { cards: this.pick }).then(r => { if (!r.error) this.closeModal(); }); }
  }

  closeModal() { this.modal = null; const m = $('#war-modal'); if (m) m.classList.remove('show'); }

  // ---------- resultado ----------
  showResult(st) {
    const r = st.result;
    if (!r || st.phase !== 'ended') return;
    const w = st.seats[r.winner];
    const ov = document.getElementById('overlay');
    const mine = r.winner === st.you;
    const goals = st.seats.map((p, i) => (p && p.goal && i !== r.winner ? `<li><span class="wb-dot" style="background:${this.color(i)}"></span><b>${esc(p.name)}:</b> ${esc(p.goal)}</li>` : '')).join('');
    ov.innerHTML = `<div class="ov-card ${mine ? 'good' : ''}">
      ${w ? `<div class="ov-winner"><span class="mini-av big" style="box-shadow:0 0 0 4px ${this.color(r.winner)}">${avatarHTML(w.name, w.photo)}</span></div>` : ''}
      <h3>${w ? `${esc(w.name)} conquistou!` : 'Fim de jogo'}</h3>
      <div class="ov-sub">🎯 ${esc(r.goal)}</div>
      ${goals ? `<ul class="war-goals">${goals}</ul>` : ''}
      <div class="ov-sub">Nova partida em instantes</div></div>`;
    ov.classList.add('show');
    if (mine) { this.app.confetti(); play('win'); } else if (st.you >= 0) play('lose');
  }

  hideResult() { const ov = document.getElementById('overlay'); if (ov) ov.classList.remove('show'); }

  deactivate() { this.closeModal(); }
}
