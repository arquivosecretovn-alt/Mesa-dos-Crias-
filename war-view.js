// Conquista: mapa-múndi em SVG com zoom e arrasto, exércitos, dados animados e fluxo de turno.
// As regras ficam no servidor; aqui só mostramos o estado e mandamos as jogadas.
import { MAP as MAP_CL } from './war-map.js';
import { MAP as MAP_MUN } from './war-map-mundao.js';
import * as IMP from './imperios-fx.js';
import * as IMPUI from './imperios-ui.js';
import * as COACH from './imperios-coach.js';
import { setEstado } from './soldado-animado.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

const NS = 'http://www.w3.org/2000/svg';
// o mapa depende da versão da mesa (Impérios usa o Mundo Antigo)
let MAP, T, IDX, ADJ;
function useMap(m) {
  if (MAP === m) return;
  MAP = m;
  T = MAP.terr;
  IDX = Object.fromEntries(T.map((t, i) => [t.id, i]));
  ADJ = T.map(t => MAP.adj[t.id].map(id => IDX[id]));
}
useMap(MAP_CL);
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
const STAGE_NAME = { reinforce: 'distribuindo exércitos', attack: 'atacando', occupy: 'ocupando', fortify: 'remanejando', done: 'terminando', battle: 'em batalha' };
const VTITLE = { classico: 'CONQUISTA', aviacao: 'CONQUISTA · AVIAÇÃO', medieval: 'CONQUISTA · MEDIEVAL', mitologico: 'CONQUISTA · MITOLÓGICO', relampago: 'CONQUISTA · RELÂMPAGO', imperios: 'IMPÉRIOS' };
const VCLASS = { aviacao: 'v-air', medieval: 'v-med', mitologico: 'v-myth', relampago: 'v-fast', imperios: 'v-imp' };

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
function pipsHTML(v) {
  const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[v] || [];
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<b class="${pips.includes(k) ? 'on' : ''}"></b>`).join('');
}
// dado 3D de verdade (6 faces em CSS 3D)
function cubeHTML(cls) {
  return `<div class="dcube ${cls}">${[1, 2, 3, 4, 5, 6].map(v => `<i class="f f${v}">${pipsHTML(v)}</i>`).join('')}</div>`;
}
const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
function cubeRot(v, spins = 2) {
  const [x, y] = FACE_ROT[v] || [0, 0];
  const tilt = (Math.random() - 0.5) * 14;
  return `rotateZ(${tilt.toFixed(1)}deg) rotateX(${x + 360 * spins}deg) rotateY(${y + 360 * spins}deg)`;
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

  T() { return T; }
  color(seat) { return seat >= 0 && this.st && this.st.colors[seat] ? this.st.colors[seat].hex : NEUTRAL; }

  // ---------- montagem ----------
  mount(st) {
    // o mapa vem da mesa: Mundo (42) ou Mundão (60). O do Mundo Antigo fica guardado
    useMap(st.mapa === 'mundao' ? MAP_MUN : MAP_CL);
    this.imp = null;
    this.drop3d();
    document.getElementById('game-layer').innerHTML = `
      <div class="war-players" id="war-players"></div>
      <div class="war-wrap${MAP === MAP_MUN ? ' m60' : MAP === MAP_CL ? ' m42' : ''}" id="war-wrap">
        <svg class="war-map" id="war-map" preserveAspectRatio="none"></svg>
        <div class="war-zoom"><button data-z="in">＋</button><button data-z="out">－</button><button data-z="fit">⤢</button>${MAP.decor ? '<button data-3d="1" title="Mapa em 3D">3D</button>' : ''}</div>
        <div class="war-pop" id="war-pop"></div>
        <div class="war-dice" id="war-dice"></div>
        <div class="war-banner" id="war-banner"></div>
        <div class="war-battle" id="war-battle"></div>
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
    defs.insertAdjacentHTML('beforeend', `
      <radialGradient id="woceanMed" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#e9d6a8"/><stop offset=".65" stop-color="#d3b57a"/><stop offset="1" stop-color="#a5824a"/></radialGradient>
      <radialGradient id="woceanAir" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#20385a"/><stop offset=".6" stop-color="#14243d"/><stop offset="1" stop-color="#0a1222"/></radialGradient>
      <radialGradient id="woceanMyth" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#3a2a66"/><stop offset=".6" stop-color="#231a45"/><stop offset="1" stop-color="#120c26"/></radialGradient>`);
    svg.appendChild(svgEl('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: 'url(#wocean)', class: 'w-ocean' }));
    svg.appendChild(svgEl('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: 'url(#wwaves)', class: 'w-waves' }));
    svg.appendChild(svgEl('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: 'url(#wgrid)' }));
    // moldura de carta náutica, rosa dos ventos e enfeites no oceano
    const deco = svgEl('g', { class: 'w-deco' });
    deco.innerHTML = `
      <rect x="4" y="4" width="${MAP.W - 8}" height="${MAP.H - 8}" rx="10" class="w-frame"/>
      <rect x="9" y="9" width="${MAP.W - 18}" height="${MAP.H - 18}" rx="7" class="w-frame2"/>
      <g transform="translate(${(MAP.compass || [92, 410]).join(' ')})" class="w-compass">
        <circle r="34" class="c1"/><circle r="27" class="c2"/>
        <path d="M0 -40 L6 -6 L0 0 L-6 -6Z M0 40 L-6 6 L0 0 L6 6Z" class="n"/>
        <path d="M-40 0 L-6 -6 L0 0 L-6 6Z M40 0 L6 6 L0 0 L6 -6Z" class="e"/>
        <path d="M-22 -22 L-3 -5 L0 0 L-5 -3Z M22 22 L3 5 L0 0 L5 3Z M22 -22 L5 -3 L0 0 L3 -5Z M-22 22 L-5 3 L0 0 L-3 5Z" class="d"/>
        <text y="-44" class="ct">N</text>
      </g>
      <text x="${MAP.W - (st.versao && st.versao !== 'classico' ? 185 : 120)}" y="${MAP.H - 26}" class="w-title">${VTITLE[st.versao] || 'CONQUISTA'}</text>
      <text x="${MAP.W - (st.versao && st.versao !== 'classico' ? 185 : 120)}" y="${MAP.H - 15}" class="w-sub">· mesa dos crias ·</text>
      ${(MAP.ships || [[300, 250], [640, 430], [210, 120]]).map(([x, y], k) => `<text x="${x}" y="${y}" class="w-ship">${['⛵', '🐋', '⚓'][k]}</text>`).join('')}`;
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
      const off = CONT_LABEL_OFF[k] || [0, 0], at = MAP.labAt && MAP.labAt[k]; // no Mundão os nomes ficam no mar, fora dos exércitos
      const tx = svgEl('text', at ? { x: at[0], y: at[1] } : { x: x + off[0], y: y + off[1] });
      if (at) { tx.innerHTML = at.slice(2).map((w, j) => `<tspan x="${at[0]}" dy="${j ? 13 : 0}">${w}</tspan>`).join(''); tx.style.fill = c.color; } else tx.textContent = c.name.toUpperCase();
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
      const cut = t.name.length > 13 ? t.name.lastIndexOf(' ') : -1; // "Cidade do / México"
      if (cut > 0) [t.name.slice(0, cut), t.name.slice(cut + 1)].forEach((w, j) => { const s = svgEl('tspan', { x: 0, dy: j ? '1.02em' : 0 }); s.textContent = w; nm.appendChild(s); }); else nm.textContent = t.name;
      const inner = svgEl('g', { class: 'wb-in' });
      inner.append(stk, tag);
      g.append(sh, inner, nm);
      badges.appendChild(g);
      return { g, inner, stk, tag, tagBg, tx, nm, n: -1, own: -2, h: -1 };
    });
    this.marksG = svgEl('g', { class: 'w-marks' });
    svg.appendChild(this.marksG);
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
    IMP.base(this, MAP);
    if (st.versao === 'imperios') IMP.mount(this, st, MAP);
    this.vb = null; this._nk = null; this._nw = null; this._mv = 0; this._cam = false;
    this.fitted = false;
    this.svg.setAttribute('viewBox', `0 0 ${MAP.W} ${MAP.H}`);
    this.fit(true);
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => this.fit(false));
    this.ro.observe($('#war-wrap'));
    this.S.onLayout = () => this.fit(false);
    $('#game-layer').querySelector('.war-zoom').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset['3d']) { this.toggle3d(); play('click'); return; }
      if (b.dataset.z === 'fit') this.fit(true, true);
      else this.zoomAt(b.dataset.z === 'in' ? 0.7 : 1.4);
      play('click');
    };
    $('#war-pop').onclick = e => this.onPop(e);
    $('#war-legend').onclick = e => { const b = e.target.closest('[data-cont]'); if (b) { play('click'); this.zoomToCont(b.dataset.cont); } };
    this.initTip();
    $('#war-modal').onclick = e => this.onModal(e);
    this.svg.setAttribute('class', 'war-map ' + (VCLASS[st.versao] || ''));
    this._mkey = null;
    this.bv = null;
    this.paintAll(true);
    this.paintVersionMarks(st);
    $("#war-battle").onclick = e => this.onBattle(e);
    window.__mdcWar = this;
    this.start3d(st);
  }

  // ---------- mapa em 3D (só nos mapas com relevo): a cena fica atrás do SVG, que continua com os toques ----------
  want3d() { try { return localStorage.getItem('mdc_war3d') !== '0'; } catch { return true; } }
  drop3d() { this.g3n = (this.g3n || 0) + 1; if (this.g3) { try { this.g3.dispose(); } catch { /* */ } this.g3 = null; } const w = $('#war-wrap'); if (w) { w.classList.remove('g3'); const c = $('#war-gl'); if (c) c.remove(); } if (this.landG) this.landG.setAttribute('filter', 'url(#wshadow)'); }
  async start3d(st) {
    const btn = document.querySelector('.war-zoom [data-3d]'); if (!MAP.decor || !btn) return;
    btn.classList.toggle('on', this.want3d()); if (!this.want3d()) return;
    const id = this.g3n = (this.g3n || 0) + 1, wrap = $('#war-wrap'), map = MAP;
    try {
      const { War3D } = await import('./war-3d.js');
      if (id !== this.g3n || !wrap.isConnected || map !== MAP) return;
      const c = document.createElement('canvas'); c.id = 'war-gl'; c.className = 'war-gl'; wrap.insertBefore(c, wrap.firstChild);
      this.g3 = new War3D(this, c, MAP, { palette: st.versao, onLost: () => this.drop3d() });
      this.landG.removeAttribute('filter'); wrap.classList.add('g3'); this.applyVB();
    } catch (e) { console.warn('[mapa 3D] ficou em 2D:', e); this.drop3d(); btn.classList.remove('on'); }
  }
  toggle3d() {
    const on = !this.want3d(); try { localStorage.setItem('mdc_war3d', on ? '1' : '0'); } catch { /* */ }
    this.drop3d(); if (on) this.start3d(this.st); else { const b = document.querySelector('.war-zoom [data-3d]'); if (b) b.classList.remove('on'); }
    this.app.toast(on ? '🏔️ Mapa em 3D' : 'Mapa em 2D (mais leve)');
  }

  // castelos (medieval) e centros estratégicos (aviação) no mapa
  paintVersionMarks(st) {
    const key = (st.castles || []).join(',') + '|' + (st.ce || []).join(',') + (st.imp && st.imp.walls ? '|' + [st.imp.walls, st.imp.wonders, st.imp.roads].map(x => x.join(',')).join('/') + '|' + (st.imp.guards || []).map(g => g.t + ':' + g.id).join(',') : '');
    if (key === this._mkey || !this.marksG) return;
    this._mkey = key;
    let html = '';
    (st.ce || []).forEach(i => { const t = T[i]; html += `<g class="wm-ce" transform="translate(${t.x - 14} ${t.y - 5}) scale(1.2)"><circle r="5.2"/><path d="M0 -3.4 L1 -0.6 L3.4 0.4 L1 1 L0.6 3.4 L-0.4 1 L-3.4 0.4 L-1 -0.4Z"/></g>`; });
    (st.castles || []).forEach(i => { const t = T[i]; html += `<g class="wm-castle" transform="translate(${t.x - 15} ${t.y - 8}) scale(1.45)"><path d="M-5 4 V-2 H-3.4 V-4 H-1.8 V-2 H-0.8 V-4 H0.8 V-2 H1.8 V-4 H3.4 V-2 H5 V4 Z"/><path class="door" d="M-1.2 4 V1.4 a1.2 1.2 0 0 1 2.4 0 V4Z"/></g>`; });
    if (st.imp) html += IMPUI.marksHTML(st, T);
    this.marksG.innerHTML = html;
  }

  // ---------- zoom e arrasto ----------
  box() { const r = $('#war-wrap').getBoundingClientRect(); return { w: Math.max(50, r.width), h: Math.max(50, r.height), r }; }

  fit(reset, all = false) {
    const { w, h } = this.box();
    if (w < 120 || h < 120) return;
    if (!this.fitted) { reset = true; this.fitted = true; }
    const a = w / h;
    const mg = MAP.decor ? 15 : 0, fw = MAP.W + mg * 2, fh = MAP.H + mg * 2; // no mapa 3D a moldura também cabe
    const full = a > fw / fh ? { w: fh * a, h: fh } : { w: fw, h: fw / a };
    // tela larga: as etiquetas das regiões vão para a lateral vazia, sem tampar o sul do mapa
    $('#war-wrap').classList.toggle('lside', !this.imp && (w - fw * w / full.w) / 2 >= 150 && h >= 330);
    this.maxW = full.w * 1.05;
    this.minW = Math.min(full.w, 170);
    if (!this.vb || reset) {
      if (all || a > 1.25) this.vb = { x: (MAP.W - full.w) / 2, y: (MAP.H - full.h) / 2, w: full.w, h: full.h };
      else {
        // celular em pé: altura do mapa inteira e centro nos seus territórios
        const vh = fh * 1.01, vw = vh * a;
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
    if (this._cam) return; // na batalha a câmera pode passar da borda, para a luta caber ao lado do cartão
    const padX = 40, padY = 30;
    if (v.w >= MAP.W + padX * 2) v.x = (MAP.W - v.w) / 2; else v.x = Math.max(-padX, Math.min(MAP.W + padX - v.w, v.x));
    if (v.h >= MAP.H + padY * 2) v.y = (MAP.H - v.h) / 2; else v.y = Math.max(-padY, Math.min(MAP.H + padY - v.h, v.y));
  }

  applyVB() {
    if (!this.vb) return;
    this.clampVB();
    const v = this.vb;
    this.svg.setAttribute('viewBox', `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`);
    const { w, h } = this.box();
    if (MAP === MAP_MUN || MAP === MAP_CL) { this.svg.classList.toggle('names', w / v.w > 0.5); if (!this._mv) this.placeNames(w / v.w, w); }
    else this.svg.classList.toggle('names', w / v.w > 1.15);
    if (this.g3) this.g3.setView(v, w, h);
    this.placePop();
  }

  // nomes das cidades: nunca menores que o legível na tela e sempre num lugar livre em volta da peça; o que não couber só aparece ao aproximar
  placeNames(k, w) {
    const min = w < 620 ? 9.5 : Math.max(10.5, Math.min(14, w / 135)); // tela maior, letra maior
    const step = Math.round(Math.log(k) / 0.07) + ':' + min.toFixed(1);
    if (step === this._nk || !this.badges) return;
    this._nk = step;
    const f = Math.max(MAP === MAP_MUN ? 6.9 : 7.6, min / k), N = T.length;
    this.svg.style.setProperty('--nf', f.toFixed(2) + 'px'); this.svg.style.setProperty('--ns', (f * 0.28).toFixed(2) + 'px');
    if (!this._nw || this._nwMap !== MAP) {
      const c = document.createElement('canvas').getContext('2d'); c.font = "700 100px 'Outfit', sans-serif"; this._nwMap = MAP;
      this._nw = this.badges.map(b => { const l = b.nm.children.length ? [...b.nm.children].map(s => s.textContent) : [b.nm.textContent]; return { n: l.length, w: Math.max(...l.map(s => c.measureText(s).width / 100 + s.length * 0.02)) }; });
      if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { this._nw = null; this._nk = null; if (this.vb && this.svg && this.svg.isConnected) this.applyVB(); });
    }
    // obstáculos: as outras peças e os nomes dos continentes que ficam no mar
    const wall = T.map(t => [t.x - 8.5, t.y - 15, t.x + 8.5, t.y + 7]);
    if (MAP.labAt) for (const a of Object.values(MAP.labAt)) { const l = a.slice(2), h = Math.max(...l.map(s => s.length)) * 4.6; wall.push([a[0] - h, a[1] - 9, a[0] + h, a[1] + 13 * (l.length - 1) + 2]); }
    const cand = T.map((t, i) => {
      const m = this._nw[i], W = m.w * f, H = m.n * f, x = t.x, y = t.y + 4, dn = 3.2 + f * 0.86, md = -5 + f * 0.36 - (m.n - 1) * f * 0.5, up = -19 - (m.n - 1) * f;
      return [['middle', 0, dn, 0], ['start', -7, dn, 0.03], ['end', 7, dn, 0.03], ['start', 9.6, md, 0.05], ['end', -9.6, md, 0.05], ['start', 7, dn - f * 0.45, 0.06], ['end', -7, dn - f * 0.45, 0.06], ['middle', 0, up, 0.09]].map(([a, dx, dy, p]) => {
        const x0 = x + dx - (a === 'middle' ? W / 2 : a === 'end' ? W : 0), y0 = y + dy - f * 0.8;
        return { a, dx, dy, p: p + (x0 < 2 || x0 + W > MAP.W - 2 || y0 < 2 || y0 + H > MAP.H - 2 ? 1 : 0), b: [x0 - f * 0.22, y0, x0 + W + f * 0.22, y0 + H], s: W * H };
      });
    });
    const hit = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    cand.forEach((l, i) => l.forEach(c => { wall.forEach((o, j) => { if (j !== i) c.p += hit(c.b, o) / c.s; }); })); // o que não muda
    const pick = new Array(N).fill(0), off = new Set();
    const cost = (i, c) => { let v = c.p; for (let j = 0; j < N; j++) if (j !== i && !off.has(j)) v += hit(c.b, cand[j][pick[j]].b) / c.s * 3; return v; };
    const best = i => { let q = 0, m = 1e9; cand[i].forEach((c, z) => { const v = cost(i, c); if (v < m) { m = v; q = z; } }); pick[i] = q; return m; };
    for (let r = 0; r < 6; r++) for (let i = 0; i < N; i++) best(i);
    for (let g = 0; g < N; g++) { // tira primeiro quem mais atrapalha, até ninguém ficar em cima de ninguém
      let q = -1, m = 0.1; for (let i = 0; i < N; i++) if (!off.has(i)) { const v = best(i); if (v > m) { m = v; q = i; } }
      if (q < 0) break; off.add(q);
    }
    for (const i of [...off]) if (best(i) <= 0.1) off.delete(i);
    this.badges.forEach((b, i) => {
      const c = cand[i][pick[i]], s = b.nm; b.ny = true;
      s.style.textAnchor = c.a; s.setAttribute('x', c.dx.toFixed(1)); s.setAttribute('y', c.dy.toFixed(1)); s.classList.toggle('off', off.has(i));
      for (const z of s.children) z.setAttribute('x', c.dx.toFixed(1));
    });
    this._nOff = off;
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
    if ((b.n !== n || ownChanged) && this.imp) {
      // Impérios: exército em miniatura que cresce com as tropas
      const A = IMP.armyHTML(n, o >= 0 ? col : '#8d9099');
      b.stk.innerHTML = A.html;
      b.tag.setAttribute('transform', `translate(0 ${A.top})`);
      const wide = String(n).length > 1;
      b.tagBg.setAttribute('x', wide ? -9.5 : -7.5); b.tagBg.setAttribute('width', wide ? 19 : 15);
      b.tx.textContent = n;
      b.nm.setAttribute('y', 9.5);
      if (!instant && b.n !== -1 && b.n !== n) { b.inner.classList.remove('bump'); void b.inner.getBBox(); b.inner.classList.add('bump'); }
      b.n = n;
    } else if (b.n !== n || ownChanged) { // (o lugar do nome quem escolhe é placeNames)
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
      if (!b.ny) b.nm.setAttribute('y', 9.5);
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
    if (st.myTurn && st.stage === 'fortify' && this.sel < 0) T.forEach((_, i) => { if (st.own[i] === my && st.arm[i] - 1 - (st.frozen[i] || 0) > 0 && this.moveDests(i).length && this.impCanMoveFrom(i)) actable.add(i); });
    const targets = new Set();
    if (this.impAim && st.myTurn) { actable.clear(); IMPUI.aimTargets(this, st, ADJ).forEach(i => (this.impAim.t >= 0 || IMPUI.card(this.impAim.id).tgt !== 'move' ? targets : actable).add(i)); }
    else if (this.powerAim && st.myTurn && st.myPower) {
      T.forEach((_, i) => { if ((st.myPower.target === 'enemy') === (st.own[i] !== my)) targets.add(i); });
    } else if (this.sel >= 0 && st.myTurn) {
      if (st.stage === 'attack') ADJ[this.sel].forEach(j => { if (st.own[j] !== my) targets.add(j); });
      if (st.stage === 'fortify') this.moveDests(this.sel).forEach(j => targets.add(j));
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

  // destinos possíveis para remanejar: vizinhos; ponte aérea entre centros; qualquer um com Asas de Hermes
  moveDests(i) {
    const st = this.st, my = st.you;
    const me = st.seats[my];
    if (me && me.wings) return T.map((_, j) => j).filter(j => j !== i && st.own[j] === my);
    const out = ADJ[i].filter(j => st.own[j] === my);
    if (st.versao === 'aviacao' && (st.ce || []).includes(i)) st.ce.forEach(j => { if (j !== i && st.own[j] === my && !out.includes(j)) out.push(j); });
    // Impérios: entre dois territórios seus com Estrada dá para mover mesmo sem fazer fronteira
    const roads = st.imp && st.imp.roads;
    if (roads && roads.includes(i)) roads.forEach(j => { if (j !== i && st.own[j] === my && !out.includes(j)) out.push(j); });
    return out;
  }

  terrNames() { return T.map(t => t.name); }

  // Impérios: dá para remanejar daqui? (sem ações/ouro só vale entre Estradas)
  impCanMoveFrom(i) {
    const im = this.st.imp && this.st.imp.me;
    if (!im || !im.moveBlock) return true;
    const roads = this.st.imp.roads || [];
    return roads.includes(i) && this.moveDests(i).some(j => roads.includes(j));
  }

  planesFree() { const st = this.st, me = st && st.you >= 0 ? st.seats[st.you] : null; return me ? Math.max(0, me.planes - me.flown) : 0; }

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
      if (evs.some(e => e.type === 'start')) { this.queue = []; this.dOwn = st.own.slice(); this.dArm = st.arm.slice(); this.paintAll(false); this.hideResult(); this.sel = this.target = this.dest = -1; this.battleClose(true); }
      else this.queue.push(...evs);
      if (!this.busy) this.runQueue();
    }
    if ((!st.myTurn || (prev && prev.stage !== st.stage)) && !this.bv) { this.sel = this.target = this.dest = -1; this.airOnly = false; }
    if (!st.myTurn) this.powerAim = false;
    this.paintVersionMarks(st);
    if (this.imp) IMP.sky(this, st);
    if (st.imp) IMPUI.civPanel(this, st);
    if (this.impAim && (!st.myTurn || !['reinforce', 'attack', 'fortify'].includes(st.stage))) this.impAim = null;
    this.syncBattle(st);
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
    COACH.update(this, st, T, ADJ, MAP);
    // a tela do jogo nunca pode ficar "rolada" (o cabeçalho e a barra de baixo sumiam)
    for (let el = document.getElementById('game-layer'); el; el = el.parentElement) if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; }
    if (document.scrollingElement && document.scrollingElement.scrollTop) document.scrollingElement.scrollTop = 0;
  }

  async runQueue() {
    this.busy = true;
    while (this.queue.length) {
      const e = this.queue.shift();
      // se acumulou coisa na fila, acelera um pouco para alcançar o jogo
      this.hurry = this.queue.length > 3;
      try { await this.play(e, this.queue.length); } catch (err) { console.error(err); }
    }
    this.busy = false;
    this.hurry = false;
    // sincroniza tudo com o estado verdadeiro
    if (this.st) {
      this.dOwn = this.st.own.slice();
      this.dArm = this.st.arm.slice();
      T.forEach((_, i) => this.paintTerr(i));
      this.paintMarks();
      this.placePop();
    }
  }

  wait(ms) { return new Promise(r => setTimeout(r, this.S.ms(ms * (this.hurry ? 0.45 : 1)))); }

  async play(e, backlog) {
    const st = this.st;
    const fast = backlog > 6;
    const name = s => (st.seats[s] ? st.seats[s].name : 'Jogador');
    switch (e.type) {
      case 'turn':
        if (this.imp) IMP.onTurn(this, e, st, fast);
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
        if (e.duel) await this.battleResult(e, fast);
        else await this.showDice(e, fast);
        break;
      case 'battle':
        if (!this.bv || this.bv.id !== e.id) this.battleOpen(e);
        if (!fast) {
          play('drum');
          if (e.def === st.you && e.def >= 0) { if (this.app.settings().vibrate) vibrate([60, 40, 60, 40, 90]); }
          await this.wait(350);
        }
        break;
      case 'brolled':
        if (this.bv && this.bv.id === e.id && !this.bv.landed[e.side]) {
          if (!fast) { this.skirmish(e.side); this.rollingStart(e.side); await this.wait(e.auto ? 650 : 200); }
          this.bv[e.side] = e.dice;
          this.landDice(e.side, e.dice, fast);
          play('dice');
          this.battleButtons();
          if (!fast) await this.wait(1150);
        }
        break;
      case 'bend':
        if (this.bv && this.bv.id === e.id) this.battleClose();
        break;
      case 'impPicked':
        if (this.bv && this.bv.id === e.id) { IMPUI.pickPanel(this); if (!fast) play('chip'); }
        break;
      case 'impReveal': {
        if (!this.bv || this.bv.id !== e.id) break;
        if (e.cancel != null) { this.banner(`🏳️ <b>${esc(name(e.cancel))}</b> usou Retirada: batalha cancelada`); break; }
        Object.assign(this.bv, { step: 'roll', rev: e, ad: e.ad, dd: e.dd, sold: { a: 'ataque', d: 'defesa' } });
        const el = $('#war-battle');
        if (el) { el.innerHTML = this.battleHTML(); this.battleButtons(); el.querySelectorAll('.imp-rev .ic').forEach((c, k) => { c.style.animationDelay = (k * 0.12) + 's'; c.classList.add('flip'); }); }
        (e.fx || []).forEach(f => { if (f.move) { this.dArm[f.move.from]--; this.dArm[f.move.to]++; this.paintTerr(f.move.from); this.paintTerr(f.move.to); } });
        const res = $('#wbt-res');
        if (res && e.fx && e.fx.length) res.innerHTML = e.fx.map(f => esc(f.txt)).join(' · ');
        if (!fast) { play('shuffle'); await this.wait(900); }
        break;
      }
      case 'impCard': {
        const c = IMPUI.card(e.id);
        if (!c) break;
        this.banner(`<span class="wb-dot" style="background:${this.color(e.seat)}"></span><b>${esc(name(e.seat))}</b> jogou <b>${esc(c.nome)}</b>${e.t >= 0 ? ` <small>${esc(T[e.t].name)}${e.t2 >= 0 ? ' → ' + esc(T[e.t2].name) : ''}</small>` : ''}`);
        (e.hits || []).forEach(h => { this.dArm[h.t] += h.n; this.paintTerr(h.t); this.floatText(h.t, String(h.n).replace('-', '−'), '#ff7a6b'); if (this.imp && !fast) IMP.blast(this, h.t, Math.abs(h.n)); else this.boom(h.t, '#ffb347'); });
        if (e.build && e.t >= 0) { this.pulse(e.t, '#f4d03f'); this.floatText(e.t, { wall: '🧱', wonder: '🏛', road: '🛣' }[e.build] || '✦', '#f4d03f'); }
        if (e.seat === st.you) { const bits = [e.gold ? `+${e.gold}🪙` : '', e.drew ? `+${e.drew} carta${e.drew > 1 ? 's' : ''}` : '', e.give ? `−${e.give}🪙` : '', e.take ? `+${e.take}🪙` : ''].filter(Boolean); if (bits.length) this.app.toast(`🃏 ${c.nome}: ${bits.join(' · ')}`); }
        else if (e.to === st.you && (e.lost || e.give || e.take)) this.app.toast(e.lost ? `😠 ${name(e.seat)} sabotou: você perdeu ${IMPUI.card(e.lost).nome}` : e.give ? `🕊️ ${name(e.seat)} te deu ${e.give}🪙 numa trégua` : `💸 ${name(e.seat)} levou ${e.take}🪙 seu`, true);
        if (!fast) { play('pop'); await this.wait(c.tipo === 'exercito' ? 200 : 650); }
        break;
      }
      case 'impGlory':
        this.floatSeat(e.seat, `⭐ +${e.n}`);
        break;
      case 'impTurn':
        if (e.seat === st.you && (e.gold || e.drew)) this.app.toast(`🪙 +${e.gold}${e.drew ? ` · 🃏 +${e.drew}` : ''}`);
        break;
      case 'impConq':
        if (e.gold || e.stole) this.floatText(e.to, `+${e.gold + e.stole}🪙`, '#f4d03f');
        if (e.army) { this.dArm[e.to] += e.army; this.paintTerr(e.to); setTimeout(() => this.floatText(e.to, '+' + e.army, '#9ff5a6'), 350); }
        break;
      case 'impBuy':
        if (e.seat === st.you) { this.app.toast(`🛒 Você comprou ${IMPUI.card(e.id).nome}`); play('pop'); }
        break;
      case 'impSac':
        if (e.seat === st.you) this.app.toast(`🌞 Sacrifício: +${e.gold}🪙`);
        break;
      case 'impToss':
        if (e.seat === st.you) this.app.toast(`Mão cheia: ${e.n} carta${e.n > 1 ? 's' : ''} foi para o descarte`, true);
        break;
      case 'planes':
        this.floatSeat(e.seat, `✈️ +${e.n}`);
        if (e.seat === st.you) this.app.toast(`✈️ +${e.n} ${e.n > 1 ? 'aviões' : 'avião'} dos seus centros (${e.total} no total)`);
        break;
      case 'power': {
        const nm = { zeus: '⚡ Raio de Zeus', ares: '🔥 Fúria de Ares', atena: '🛡️ Escudo de Atena', hermes: '🪽 Asas de Hermes', hades: '💀 Legião de Hades', poseidon: '🌊 Maremoto de Poseidon' }[e.power] || 'Poder';
        this.banner(`<span class="wb-dot" style="background:${this.color(e.seat)}"></span><b>${esc(name(e.seat))}</b> invocou <b>${nm}</b>!`);
        play(e.power === 'zeus' || e.power === 'poseidon' ? 'boom' : 'fanfare');
        this.godFx(e);
        (e.hit || []).forEach(h => { this.dArm[h.t] += h.n; this.paintTerr(h.t); this.floatText(h.t, (h.n > 0 ? '+' : '−') + Math.abs(h.n), h.n > 0 ? '#9ff5a6' : '#ff7a6b'); });
        if (!fast) await this.wait(1100);
        break;
      }
      case 'castle':
        this.banner(`🏰 <b>${esc(name(e.seat))}</b> tomou o castelo de <b>${esc(T[e.t].name)}</b>${e.loot ? ' e saqueou uma carta!' : '!'}`);
        if (!fast) { play('fanfare'); await this.wait(700); }
        break;
      case 'cont': {
        const c = MAP.cont[e.cont];
        this.banner(`🎺 <b style="color:${this.color(e.seat)}">${esc(name(e.seat))}</b> dominou a <b>${esc(c.name)}</b>!<small>+${c.bonus} exércitos por vez enquanto mantiver</small>`);
        T.forEach((t, i) => { if (t.cont === e.cont) setTimeout(() => this.pulse(i, this.color(e.seat)), Math.random() * 400); });
        if (!fast) { play('fanfare'); await this.wait(1200); }
        break;
      }
      case 'summary':
        if (!fast && e.conq > 0) this.banner(`<span class="wb-dot" style="background:${this.color(e.seat)}"></span><b>${esc(name(e.seat))}</b> conquistou ${e.conq} território${e.conq > 1 ? 's' : ''} e derrubou ${e.killD} exército${e.killD === 1 ? '' : 's'} nesta vez`);
        if (!fast) await this.wait(900);
        break;
      case 'occupy':
      case 'move':
        if (!fast) await (e.air ? this.flyArmy(e.from, e.to, e.n, this.color(e.seat)) : IMP.march(this, e.from, e.to, e.n, this.color(e.seat), MAP));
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

  // tiros do lado que está rolando os dados (no Impérios a salva de flechas vem depois, com as cartas)
  skirmish(side) {
    const b = this.bv; if (!b || this.imp || b.shot && b.shot[side]) return;
    b.shot = b.shot || {}; b.shot[side] = true;
    if (b.kind === 'air') { if (side === 'a') IMP.raid(this, b.to, b.n, this.color(b.seat)); else IMP.flak(this, b.to); return; }
    if (side === 'a') IMP.shots(this, b.from, b.to, this.dArm[b.from]); else IMP.shots(this, b.to, b.from, this.dArm[b.to]);
  }
  // batalha que é minha: a câmera só chega perto nessas (nas dos outros o mapa fica parado)
  mineFight(e) { return !!this.st && this.st.you >= 0 && (e.seat === this.st.you || e.def === this.st.you); }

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
    if (this.imp && !fast) { IMP.camIn(this, e.from, e.to); await IMP.volley(this, e.from, e.to, this.dArm[e.from], 520); }
    else if (!fast) { if (this.mineFight(e)) IMP.camIn(this, e.from, e.to); IMP.shots(this, e.from, e.to, this.dArm[e.from]); IMP.shots(this, e.to, e.from, this.dArm[e.to]); }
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
    if (this.imp) IMP.track(this, e, lostA, lostD);
    if (!fast) { if (lostD > 0) IMP.blast(this, e.to, lostD); if (lostA > 0) IMP.blast(this, e.from, lostA); }
    this.paintTerr(e.from); this.paintTerr(e.to);
    if (e.won) {
      this.dOwn[e.to] = e.seat;
      if (!fast) IMP.wave(this, e.to, atkC, e.from); else this.paintTerr(e.to);
      if (this.imp || fast) this.boom(e.to, atkC);
      play('win');
      if (e.seat === st.you && this.app.settings().vibrate) vibrate([30, 30, 60]);
    }
    await this.wait(fast ? 250 : e.won ? 900 : 650);
    box.classList.remove('show');
    IMP.camOut(this, 300);
    const keep = this.st.myTurn && this.st.stage === 'attack' && !e.won && this.st.own[e.from] === this.st.you && this.st.arm[e.from] >= 2 && this.st.own[e.to] !== this.st.you;
    if (!keep) { this.target = -1; this.sel = -1; }
    this.paintMarks();
  }

  // ---------- batalha no centro da tela: cada lado aperta para rolar ----------
  syncBattle(st) {
    const b = st.bt;
    const queued = id => this.queue.some(e => e.id === id && (e.type === 'battle' || e.type === 'roll'));
    if (b && (!this.bv || this.bv.id !== b.id) && !this.busy && !queued(b.id)) this.battleOpen(b);
    if (!b && this.bv && !this.bv.done && !this.busy && !this.queue.length) this.battleClose();
    this.battleButtons();
  }

  battleOpen(b) {
    clearTimeout(this._bvClose);
    this.bv = { id: b.id, kind: b.kind || 'land', seat: b.seat, def: b.def, from: b.from, to: b.to, ad: b.ad, dd: b.dd, n: b.n || b.ad, a: b.a || null, d: b.d || null, landed: {}, done: false };
    // Impérios: escolha secreta das cartas antes dos dados
    const ib = this.st && this.st.imp && this.st.imp.bt && this.st.bt && this.st.bt.id === b.id ? this.st.imp.bt : null;
    if (b.imp || ib) { this.bv.imp = true; this.bv.step = ib ? ib.step : 'pick'; this.bv.rev = ib && ib.reveal ? ib.reveal : null; if (ib && ib.step === 'roll' && this.st.bt) { this.bv.ad = this.st.bt.ad; this.bv.dd = this.st.bt.dd; } }
    const el = $('#war-battle');
    if (!el) return;
    if (b.from >= 0) { this.sel = b.from; this.target = b.to; } else { this.sel = -1; this.target = b.to; }
    this.paintMarks();
    el.innerHTML = this.battleHTML();
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    if (!this.imp) IMP.cardSide(this, b.from, b.to);
    if (this.imp || this.mineFight(b)) IMP.camIn(this, b.from, b.to);
    $('#war-pop').classList.remove('show');
    ['a', 'd'].forEach(k => { if (this.bv[k]) this.landDice(k, this.bv[k], true); });
    this.battleButtons();
  }

  battleHTML() {
    const b = this.bv, st = this.st, air = b.kind === 'air';
    const rows = Math.max(b.ad, b.dd);
    const side = k => {
      const seat = k === 'a' ? b.seat : b.def;
      const p = seat >= 0 ? st.seats[seat] : null;
      const terr = k === 'a' ? (air ? -1 : b.from) : b.to;
      const n = k === 'a' ? b.ad : b.dd;
      const lab = air ? (k === 'a' ? '✈️ Bombas' : '🎯 Antiaérea') : (k === 'a' ? '⚔️ Ataque' : '🛡️ Defesa');
      const bonus = seat >= 0 && st.seats[seat] ? (k === 'a' && st.seats[seat].fury ? '<em>🔥 +1</em>' : k === 'd' && st.seats[seat].shield ? '<em>🛡️ +1</em>' : '') : '';
      const castle = k === 'd' && !air && st.versao === 'medieval' && (st.castles || []).includes(b.to) ? '<em>🏰 +1</em>' : '';
      return `<div class="wbt-side ${k}" style="--c:${this.color(seat)}">
        <div class="wbt-who"><span class="wbt-av">${p ? avatarHTML(p.name, p.photo) : '<span class="wbt-neutral">🏳️</span>'}</span>
          <b>${esc(p ? p.name : seat >= 0 ? st.colors[seat].name : 'Neutro')}</b>
          <small>${terr >= 0 ? `${esc(T[terr].name)} · <span data-arm="${k}">${this.dArm[terr]}</span> ⚔` : `${b.n} ${b.n > 1 ? 'aviões' : 'avião'}`}</small></div>
        <span class="wbt-lab">${lab}${bonus}${castle}${b.rev && b.rev.wall && k === 'd' ? '<em>🧱 +2</em>' : ''}</span>
        ${b.imp ? IMPUI.battleSoldier(st, seat, (b.sold || {})[k]) : ''}
        ${b.imp && b.rev ? IMPUI.revealHTML(b.rev, k, st.imp && st.imp.seats && st.imp.seats[seat] ? st.imp.seats[seat].civ : null) : ''}
        <div class="wbt-dice">${Array.from({ length: rows }, (_, j) => j < n
          ? `<div class="wbt-slot" data-s="${k}${j}"><div class="wbt-throw">${cubeHTML(k === 'a' ? (air ? 'blu' : 'red') : (air ? 'gry' : 'yel'))}</div><span class="wbt-q">?</span>${b.rev && IMPUI.slotBonus(b.rev, k, j) ? `<span class="imp-bon">+${IMPUI.slotBonus(b.rev, k, j)}</span>` : ''}</div>`
          : '<div class="wbt-slot none"></div>').join('')}</div>
        <div class="wbt-act" data-act="${k}"></div>
      </div>`;
    };
    return `<div class="wbt-card ${air ? 'air' : ''}">
      <div class="wbt-head"><b>${air ? '✈️ ATAQUE AÉREO' : '⚔️ BATALHA'}</b><small>${air ? '' : esc(T[b.from].name) + ' <i>➜</i> '}${esc(T[b.to].name)}</small><span class="wbt-time"><i></i></span></div>
      <div class="wbt-body">${side('a')}<div class="wbt-mid">${Array.from({ length: rows }, (_, j) => `<span class="wbt-vs" data-v="${j}">${air ? '✈' : 'VS'}</span>`).join('')}</div>${side('d')}</div>
      <div class="wbt-res" id="wbt-res">${air ? 'Antiaérea 5–6 derruba o avião · Bomba 4–5 mata 1, 6 mata 2' : 'Maior dado contra maior dado · empate é da defesa'}</div>
      <div class="wbt-stamp" id="wbt-stamp"></div>
      <div class="wbt-after" id="wbt-after"></div>
      ${b.imp ? '<div class="imp-pick" id="imp-pick"></div>' : ''}
    </div>`;
  }

  rollingStart(side) {
    const el = $('#war-battle');
    if (!el || !this.bv || this.bv.landed[side]) return;
    el.querySelectorAll(`[data-s^="${side}"]`).forEach(sl => { sl.classList.add('rolling'); sl.classList.remove('wait'); });
    const act = el.querySelector(`[data-act="${side}"]`);
    if (act) act.innerHTML = '<span class="wbt-wait">🎲 rolando…</span>';
  }

  landDice(side, vals, instant) {
    const el = $('#war-battle');
    if (!el || !this.bv) return;
    this.bv.landed[side] = true;
    vals.forEach((v, j) => {
      const sl = el.querySelector(`[data-s="${side}${j}"]`);
      if (!sl) return;
      const cube = sl.querySelector('.dcube'), thr = sl.querySelector('.wbt-throw');
      sl.classList.remove('rolling', 'wait');
      sl.classList.add('landed');
      sl.dataset.v = v;
      const fin = cubeRot(v, instant ? 0 : 2 + j);
      if (instant || !cube.animate) { cube.style.transform = fin; return; }
      const from = `rotateZ(0deg) rotateX(${Math.floor(Math.random() * 360)}deg) rotateY(${Math.floor(Math.random() * 360)}deg)`;
      const dur = 950 + j * 160;
      cube.animate([{ transform: from }, { transform: fin }], { duration: dur, easing: 'cubic-bezier(.12,.75,.22,1)', fill: 'forwards' });
      cube.style.transform = fin;
      thr.animate([
        { transform: `translate(${(Math.random() * 16 - 8).toFixed(0)}px,-34px) scale(1.3)`, offset: 0 },
        { transform: 'translate(0,0) scale(1)', offset: 0.42 },
        { transform: 'translate(0,-10px) scale(1.05)', offset: 0.62 },
        { transform: 'translate(0,0) scale(1)', offset: 0.8 },
        { transform: 'translate(0,-4px) scale(1)', offset: 0.9 },
        { transform: 'translate(0,0) scale(1)', offset: 1 }
      ], { duration: dur, easing: 'ease-in' });
    });
  }

  battleButtons() {
    const el = $('#war-battle');
    const st = this.st, b = this.bv;
    if (!el || !b || !el.classList.contains('show')) return;
    const live = st.bt && st.bt.id === b.id ? st.bt : null;
    const tm = el.querySelector('.wbt-time');
    if (tm) {
      const k = live ? live.id + ':' + Math.round((Date.now() + live.left) / 1000) : '';
      if (tm._k !== k) {
        tm._k = k;
        tm.classList.remove('run');
        if (live) { tm.style.setProperty('--t', Math.round(live.left) + 'ms'); void tm.offsetWidth; tm.classList.add('run'); }
      }
      tm.classList.toggle('off', !live);
    }
    if (b.imp) {
      IMPUI.pickPanel(this);
      if (b.step !== 'roll') { el.querySelectorAll('[data-act]').forEach(x => { x.innerHTML = ''; x._h = ''; }); return; }
    }
    ['a', 'd'].forEach(k => {
      const box = el.querySelector(`[data-act="${k}"]`);
      if (!box) return;
      const seat = k === 'a' ? b.seat : b.def;
      const rolled = b.landed[k] || (live && live[k]);
      let html = '';
      if (b.done) html = '';
      else if (rolled) html = b.landed[k] ? '<span class="wbt-ok">✓ rolou</span>' : '<span class="wbt-wait">🎲 rolando…</span>';
      else if (!live) html = '';
      else if (seat === st.you && st.you >= 0) {
        html = `<button class="btn btn-primary wbt-roll" data-roll="${k}">🎲 ${k === 'a' ? (b.kind === 'air' ? 'SOLTAR BOMBAS!' : 'ROLAR ATAQUE!') : (b.kind === 'air' ? 'ATIRAR!' : 'ROLAR DEFESA!')}</button>`
          + (k === 'a' ? '<button class="wbt-retreat" data-bx="retreat">recuar</button>' : '');
      } else {
        const p = seat >= 0 ? st.seats[seat] : null;
        html = `<span class="wbt-wait">${!p ? '🏳️ neutro rola sozinho' : p.bot ? '🤖 pensando' : !p.connected ? '📴 rola sozinho' : 'esperando ' + esc(p.name)}<i class="dots"><b></b><b></b><b></b></i></span>`;
      }
      if (box._h !== html) { box.innerHTML = html; box._h = html; }
      if (!rolled && !b.done) el.querySelectorAll(`[data-s^="${k}"]:not(.rolling):not(.landed)`).forEach(sl => sl.classList.add('wait'));
    });
  }

  onBattle(e) {
    const r = e.target.closest('[data-roll]');
    const b = this.bv;
    if (r && b) {
      const k = r.dataset.roll;
      r.disabled = true;
      this.rollingStart(k);
      play('dice');
      if (this.app.settings().vibrate) vibrate(25);
      this.send(k === 'a' ? 'rollAtk' : 'rollDef').then(res => { if (res.error) this.battleButtons(); });
      return;
    }
    const x = e.target.closest('[data-bx]');
    if (!x || !b) return;
    const k = x.dataset.bx;
    if (k === 'retreat') { this.send('retreat'); return; }
    if (k === 'close') { this.battleClose(); return; }
    if (k === 'again' || k === 'blitz') { const { from, to } = b; this.battleClose(true); this.send(k === 'again' ? 'attack' : 'blitz', { from, to }); return; }
    if (k === 'air') { const { to } = b; this.battleClose(true); this.send('air', { to, n: 3 }); }
  }

  async battleResult(e, fast) {
    const st = this.st;
    const r = e.rolls[0];
    if (!this.bv || this.bv.id !== e.id) this.battleOpen({ ...e, ad: r.a.length, dd: r.d.length, n: r.a.length, a: null, d: null });
    const b = this.bv;
    const el = $('#war-battle');
    for (const k of ['a', 'd']) if (!b.landed[k]) { if (!fast) this.skirmish(k); this.landDice(k, k === 'a' ? r.a : r.d, fast); play('dice'); if (!fast) await this.wait(1000); }
    b.done = true;
    this.battleButtons();
    const slot = (k, j) => el && el.querySelector(`[data-s="${k}${j}"]`);
    const mid = j => el && el.querySelector(`[data-v="${j}"]`);
    const res = $('#wbt-res');
    if (!fast) await this.wait(250);
    if (e.kind === 'air') {
      for (let j = 0; j < r.a.length; j++) {
        const down = r.d[j] >= 5;
        const bomb = down ? 0 : r.a[j] === 6 ? 2 : r.a[j] >= 4 ? 1 : 0;
        const sa = slot('a', j), sd = slot('d', j), m = mid(j);
        if (down) { sa && sa.classList.add('lost'); sd && sd.classList.add('won'); if (m) m.innerHTML = '<b class="lose">✈💥</b>'; play('hit'); }
        else { sd && sd.classList.add('lost'); if (bomb) { sa && sa.classList.add('won'); if (m) m.innerHTML = `<b class="win">💣 −${bomb}</b>`; play('boom'); } else { sa && sa.classList.add('miss'); if (m) m.innerHTML = '<b>errou</b>'; play('click'); } }
        if (!fast) await this.wait(430);
      }
      if (res) res.innerHTML = `💣 <b>${e.kills}</b> exército${e.kills === 1 ? '' : 's'} destruído${e.kills === 1 ? '' : 's'} · ✈ <b>${e.shot}</b> abatido${e.shot === 1 ? '' : 's'}`;
    } else {
      const pairs = Math.min(r.a.length, r.d.length);
      for (let j = 0; j < pairs; j++) {
        const aw = (r.ta ? r.ta[j] : r.a[j]) > (r.td ? r.td[j] : r.d[j]);
        const sa = slot('a', j), sd = slot('d', j), m = mid(j);
        (aw ? sa : sd) && (aw ? sa : sd).classList.add('won');
        (aw ? sd : sa) && (aw ? sd : sa).classList.add('lost');
        if (m) m.innerHTML = r.ta ? `<b class="${aw ? 'win' : 'lose'} imp-tot">${r.ta[j]}<small>${aw ? '◀' : '▶'}</small>${r.td[j]}</b>` : `<b class="${aw ? 'win' : 'lose'}">${aw ? '◀' : '▶'}<i>−1</i></b>`;
        play('hit');
        if (this.app.settings().vibrate && !fast) vibrate(15);
        const arm = el && el.querySelector(`[data-arm="${aw ? 'd' : 'a'}"]`);
        if (arm) { arm.textContent = Math.max(0, Number(arm.textContent) - 1); arm.classList.remove('hit'); void arm.offsetWidth; arm.classList.add('hit'); }
        if (!fast) await this.wait(480);
      }
      for (let j = pairs; j < Math.max(r.a.length, r.d.length); j++) { const s1 = slot('a', j), s2 = slot('d', j); [s1, s2].forEach(x => x && x.classList.add('idle')); }
      if (res) res.innerHTML = (r.la && r.ld ? `Ataque perdeu <b>${r.la}</b> · Defesa perdeu <b>${r.ld}</b>` : r.ld ? `🔥 A defesa perdeu <b>${r.ld}</b>!` : `🛡️ O ataque perdeu <b>${r.la}</b>!`)
        + (e.imp ? `<small class="imp-out">${e.imp.atkWin ? '⚔️ O ataque venceu: fica com as cartas, a defesa perde as dela.' : e.imp.defWin ? '🛡️ A defesa venceu: fica com as cartas, o ataque perde as dele.' : '🤝 Empate: os dois perdem as cartas.'}${e.imp.fx && e.imp.fx.length ? '<br>' + e.imp.fx.map(esc).join(' · ') : ''}</small>` : '');
    }
    // aplica no mapa
    if (this.imp && !fast && e.kind !== 'air') await IMP.volley(this, e.from, e.to, this.dArm[e.from], 560);
    if (this.imp) IMP.track(this, e, e.from >= 0 ? this.dArm[e.from] - e.armFrom : 0, this.dArm[e.to] - e.armTo);
    if (!fast) { const la = e.from >= 0 ? this.dArm[e.from] - e.armFrom : 0, ld = this.dArm[e.to] - e.armTo; if (ld > 0) IMP.blast(this, e.to, ld); if (la > 0) IMP.blast(this, e.from, la); }
    if (e.from >= 0) {
      const lostA = this.dArm[e.from] - e.armFrom;
      this.dArm[e.from] = e.armFrom;
      if (lostA > 0) this.floatText(e.from, '−' + lostA, '#ff7a6b');
      this.paintTerr(e.from);
    }
    const lostD = this.dArm[e.to] - e.armTo;
    this.dArm[e.to] = e.armTo;
    if (lostD > 0) this.floatText(e.to, '−' + lostD, '#ff7a6b');
    this.paintTerr(e.to);
    if (e.kind === 'air' && e.kills) this.boom(e.to, '#ffb347');
    const stamp = $('#wbt-stamp');
    if (e.imp && el) {
      const sa = el.querySelector('.wbt-side.a .imp-sold'), sd = el.querySelector('.wbt-side.d .imp-sold');
      if (e.imp.atkWin) { setEstado(sa, 'ataque'); setEstado(sd, 'dano'); }
      else if (e.imp.defWin) { setEstado(sd, 'defesa'); setEstado(sa, 'dano'); }
      else { setEstado(sa, 'dano'); setEstado(sd, 'dano'); }
    }
    if (e.won) {
      this.dOwn[e.to] = e.seat;
      if (!fast) IMP.wave(this, e.to, this.color(e.seat), e.from); else this.paintTerr(e.to);
      if (this.imp || fast) this.boom(e.to, this.color(e.seat));
      if (stamp) { stamp.innerHTML = `<span style="--c:${this.color(e.seat)}">🚩 CONQUISTADO!</span>`; stamp.classList.add('show'); }
      play('win');
      if (e.seat === st.you && this.app.settings().vibrate) vibrate([30, 30, 80]);
      if (e.seat === st.you) this.app.confetti && this.app.confetti();
    } else if (e.kind !== 'air' && r.la && !r.ld && stamp) { stamp.innerHTML = '<span class="def">🛡️ SEGUROU!</span>'; stamp.classList.add('show'); }
    // botões para seguir atacando
    const live = this.st;
    const after = $('#wbt-after');
    const mine = e.seat === live.you && live.myTurn;
    if (after && mine && !e.won && live.stage === 'attack') {
      let h = '';
      if (e.kind === 'air') { const me = live.seats[live.you]; if (me && me.planes - me.flown > 0 && live.arm[e.to] >= 2) h += '<button class="btn btn-primary btn-sm" data-bx="air">✈️ De novo</button>'; }
      else if (live.own[e.from] === live.you && live.arm[e.from] >= 2 && live.own[e.to] !== live.you) h += '<button class="btn btn-primary btn-sm" data-bx="again">🎲 Atacar de novo</button><button class="btn btn-ghost btn-sm" data-bx="blitz">⚡ Até o fim</button>';
      after.innerHTML = h + '<button class="btn btn-ghost btn-sm" data-bx="close">Fechar</button>';
    }
    const id = b.id;
    const hold = fast ? 350 : e.won ? 2000 : mine ? 3200 : 1900;
    await this.wait(Math.min(hold, 1400));
    clearTimeout(this._bvClose);
    this._bvClose = setTimeout(() => { if (this.bv && this.bv.id === id) this.battleClose(); }, this.S.ms(Math.max(0, hold - 1400)));
  }

  battleClose(silent) {
    clearTimeout(this._bvClose);
    const el = $('#war-battle');
    const b = this.bv;
    this.bv = null;
    if (el) el.classList.remove('show');
    IMP.camOut(this);
    if (b && this.st && b.seat === this.st.you) this.lastAtk = Date.now();
    if (silent || !b || !this.st) return;
    const st = this.st;
    const keep = st.myTurn && st.stage === 'attack' && b.kind !== 'air' && st.own[b.from] === st.you && st.arm[b.from] >= 2 && st.own[b.to] !== st.you;
    if (!keep) { this.target = -1; this.sel = -1; this.airOnly = false; }
    this.paintMarks();
    this.placePop();
    this.renderDock(st);
  }

  floatSeat(seat, text) {
    const a = document.querySelector(`#war-players [data-seat="${seat}"]`);
    if (!a) return;
    const f = document.createElement('span');
    f.className = 'wp-float';
    f.textContent = text;
    a.appendChild(f);
    setTimeout(() => f.remove(), 1600);
  }

  godFx(e) {
    const ts = e.t >= 0 ? [e.t, ...(e.hit || []).map(h => h.t)] : [];
    const col = { zeus: '#ffe46b', ares: '#ff5a3c', atena: '#7fd0ff', hermes: '#c9f7ff', hades: '#b18cff', poseidon: '#4fc3ff' }[e.power] || '#fff';
    ts.forEach((i, k) => setTimeout(() => this.boom(i, col), k * 120));
    if (e.power === 'zeus' && e.t >= 0) {
      const t = T[e.t];
      const bolt = svgEl('path', { d: `M${t.x - 6} ${t.y - 90} L${t.x + 4} ${t.y - 50} L${t.x - 4} ${t.y - 46} L${t.x + 6} ${t.y - 6}`, class: 'w-bolt' });
      this.fxG.appendChild(bolt);
      this.tween(700, k => bolt.setAttribute('opacity', k < 0.15 ? 1 : k < 0.3 ? 0.2 : k < 0.45 ? 1 : 1 - k), () => bolt.remove());
    }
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
    if (this.impAim) { IMPUI.aimTap(this, i, ADJ); return; }
    const my = st.you;
    const mine = st.own[i] === my;
    if (this.powerAim && st.myPower) {
      const want = st.myPower.target === 'enemy' ? !mine : mine;
      if (!want) { this.app.toast(st.myPower.target === 'enemy' ? 'Escolha um território inimigo.' : 'Escolha um território seu.', true); return; }
      this.powerAim = false;
      this.send('power', { t: i });
      this.paintMarks(); this.renderDock(st);
      return;
    }
    if (st.stage === 'battle') { this.peek(i); return; }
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
      } else if (this.sel >= 0 && ADJ[this.sel].includes(i)) { this.target = i; this.airOnly = false; }
      else if (st.versao === 'aviacao' && this.planesFree() > 0 && st.round > 1) { this.sel = -1; this.target = i; this.airOnly = true; }
      else { this.peek(i); return; }
      play('click');
      this.paintMarks(); this.renderDock(st); this.placePop();
      return;
    }
    if (st.stage === 'fortify') {
      if (!mine) { this.clearSel(); return; }
      if (this.sel >= 0 && this.sel !== i && this.moveDests(this.sel).includes(i)) {
        this.dest = i;
        const can = st.arm[this.sel] - 1 - (st.frozen[this.sel] || 0);
        this.moveN = Math.max(1, can);
      } else {
        const can = st.arm[i] - 1 - (st.frozen[i] || 0);
        if (can <= 0) { this.app.toast('Nenhum exército livre para sair daí.', true); return; }
        if (!this.moveDests(i).length) { this.app.toast('Nenhum território seu vizinho para receber.', true); return; }
        if (!this.impCanMoveFrom(i)) { this.app.toast(st.imp.me.moveBlock, true); return; }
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
    if (!st || !st.myTurn || st.stage !== 'attack' || (this.sel < 0 && !this.airOnly) || this.target < 0 || this.busy || this.bv) { pop.classList.remove('show'); return; }
    const p = this.toScreen(T[this.target].x, T[this.target].y);
    const { w, h } = this.box();
    const pf = st.versao === 'aviacao' ? this.planesFree() : 0;
    const airBtn = pf > 0 ? `<button class="btn btn-ghost btn-sm" data-w="air" ${st.arm[this.target] < 2 ? 'disabled' : ''}>✈️ Bombardear (${Math.min(3, pf)})</button>` : '';
    pop.innerHTML = this.airOnly
      ? `<b>✈️ Ataque aéreo em ${esc(T[this.target].name)}</b><small>${st.arm[this.target]} exércitos · você tem ${pf} ${pf > 1 ? 'aviões prontos' : 'avião pronto'}</small>
        <div>${airBtn}<button class="btn btn-ghost btn-sm" data-w="x">✕</button></div>`
      : `<b>${esc(T[this.sel].name)} → ${esc(T[this.target].name)}</b><small>${st.arm[this.sel]} contra ${st.arm[this.target]}</small>
      <div><button class="btn btn-primary btn-sm" data-w="attack">🎲 Atacar</button><button class="btn btn-ghost btn-sm" data-w="blitz">⚡ Até o fim</button>${airBtn}<button class="btn btn-ghost btn-sm" data-w="x">✕</button></div>`;
    pop.classList.add('measure');
    const pw = Math.min(pop.offsetWidth || 240, w - 12);
    pop.classList.remove('measure');
    pop.style.left = Math.max(pw / 2 + 6, Math.min(w - pw / 2 - 6, p.x)) + 'px';
    const below = p.y < 150;
    pop.classList.toggle('below', below);
    pop.style.top = (below ? Math.min(h - 120, p.y + 18) : Math.min(h - 10, p.y - 18)) + 'px';
    pop.classList.add('show');
  }

  onPop(e) {
    const b = e.target.closest('[data-w]');
    if (!b) return;
    const k = b.dataset.w;
    if (k === 'x') { this.target = -1; this.airOnly = false; this.paintMarks(); this.placePop(); return; }
    const from = this.sel, to = this.target;
    this.lastAtk = Date.now(); this.endArm = 0;
    $('#war-pop').classList.remove('show');
    if (k === 'air') { this.send('air', { to, n: 3 }); return; }
    this.send(k, { from, to });
  }

  // ---------- legenda dos continentes, dica ao passar o mouse, zoom animado ----------
  renderLegend(st) {
    const el = $('#war-legend');
    if (!el) return;
    const SHORT = MAP === MAP_CL ? { an: 'Am. Norte', as: 'Am. Sul', eu: 'Europa', af: 'África', asia: 'Ásia', oc: 'Oceania' } : {};
    const html = Object.entries(MAP.cont).map(([k, c]) => {
      const ts = T.map((t, i) => i).filter(i => T[i].cont === k);
      const o = st.own[ts[0]];
      const whole = o >= 0 && ts.every(i => st.own[i] === o);
      const mine = st.you >= 0 ? ts.filter(i => st.own[i] === st.you).length : -1;
      return `<button data-cont="${k}" style="--cc:${c.color}" class="${whole ? 'owned' : ''}"><i></i><b>${SHORT[k] || c.short || c.name}</b><span>+${c.bonus}</span>${whole ? `<em style="background:${this.color(o)}"></em>` : mine > 0 ? `<small>${mine}/${ts.length}</small>` : ''}</button>`;
    }).join('');
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  animateVB(to, ms = 480) {
    const from = { ...this.vb }, id = this._mv = (this._mvn = (this._mvn || 0) + 1); // os nomes só se rearrumam quando a câmera para
    const { w, h } = this.box();
    to.h = to.w / (w / h);
    this.tween(ms, k => {
      if (id !== this._mv) return;
      if (k === 1) { this._mv = 0; if (!(this.camS && this.camS.cam)) this._cam = false; }
      const e = easeOut(k);
      this.vb = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e };
      this.applyVB();
    });
  }

  stopVB() { if (this._mv || this._cam) { this._mv = 0; this._cam = false; this.applyVB(); } }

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
        <small>${p.inGame ? (p.alive ? `🗺 ${p.terr} · ⚔ ${p.armies} · ${st.imp ? IMPUI.seatInfo(st, i) : '🃏 ' + p.cards}${st.versao === 'aviacao' ? ` · ✈️ ${p.planes}` : ''}${p.power ? ` · <span class="${p.power.used ? 'pw-used' : ''}">${p.power.icon}</span>` : ''}${p.shield ? ' 🛡️' : ''}${p.fury ? ' 🔥' : ''}` : '☠️ fora') : 'próxima partida'}</small></span>
        ${turn ? '<i class="wp-time"></i>' : ''}
      </div>`;
    }).join('');
    if (el.innerHTML !== html) {
      el.innerHTML = html;
      el.querySelectorAll('[data-sit]').forEach(b => { b.onclick = () => this.app.emit('table:sit', { seat: Number(b.dataset.sit) }).then(r => r.error && this.app.toast(r.error, true)); });
      el.querySelectorAll('.wp[data-seat]').forEach(c => { c.onclick = () => { if (this.st.phase !== 'playing') return; this.armSeat = Number(c.dataset.seat); this.modal = 'armies'; this.refreshModal(true); play('pop'); this.flashSeat(this.armSeat); }; });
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
    const pw = st.myPower;
    const pwOk = pw && !pw.used && st.myTurn && (pw.when === 'any' ? ['reinforce', 'attack', 'fortify'].includes(st.stage) : st.stage === 'attack');
    const extras = (st.phase === 'playing' ? '<button class="btn btn-ghost btn-sm wbtn" data-wa="armies" title="Exércitos">📊</button>' : '')
      + (inGame ? `<button class="btn btn-ghost btn-sm wbtn" data-wa="goal">🎯</button>${st.imp ? IMPUI.dockExtras(this, st) : `<button class="btn btn-ghost btn-sm wbtn ${st.canTrade ? 'glow' : ''}" data-wa="cards">🃏 ${cards}</button>`}` : '')
      + (inGame && st.versao === 'aviacao' ? `<span class="wchip" title="Aviões prontos / total">✈️ ${this.planesFree()}/${me.planes}</span>` : '')
      + (inGame && pw ? `<button class="btn btn-ghost btn-sm wbtn ${pwOk ? 'glow' : ''} ${pw.used ? 'used' : ''}" data-wa="power" title="${esc(pw.name)}">${pw.icon}${pwOk ? ' Poder' : ''}</button>` : '');
    let html;
    if (st.phase === 'waiting') html = `<div class="wait-msg">${st.started ? 'Preparando o mapa…' : '🌍 Esperando a partida começar'}</div>`;
    else if (st.phase === 'ended') html = '<div class="wait-msg">Fim de jogo!</div>';
    else if (st.stage === 'battle' && st.bt) {
      const b = st.bt;
      if (b.seat === st.you) this.lastAtk = Date.now();
      const who = s => (s >= 0 && st.seats[s] ? st.seats[s].name : 'Neutro');
      html = `<div class="wait-msg ${b.def === st.you ? 'go' : ''} wmsg">${b.kind === 'air' ? '✈️' : '⚔️'} ${esc(who(b.seat))} × ${esc(who(b.def))}${st.imp && st.imp.bt && st.imp.bt.step !== 'roll' ? (st.imp.bt.side ? { pick: ' · <b>escolha suas cartas!</b>', react: ' · <b>táticas?</b>', adjust: ' · emboscada…' }[st.imp.bt.step] : ' · cartas em segredo…') : b.def === st.you ? ' · <b>role a defesa!</b>' : ''}</div>${extras}`;
    } else if (this.impAim && st.myTurn) {
      html = IMPUI.aimMsg(this);
    } else if (this.powerAim && st.myTurn && pw) {
      html = `<div class="wait-msg go wmsg">${pw.icon} ${esc(pw.name)}: toque num território ${pw.target === 'enemy' ? 'inimigo' : 'seu'}</div><button class="btn btn-ghost btn-sm" data-wa="noaim">Cancelar</button>`;
    } else if (!st.myTurn) {
      const t = st.turn >= 0 && st.seats[st.turn] ? st.seats[st.turn].name : '…';
      html = `<div class="wait-msg wmsg"><span class="wb-dot" style="background:${this.color(st.turn)}"></span>${st.you >= 0 && !inGame ? (me && me.inGame ? '☠️ Você foi eliminado · ' : '👀 Entra na próxima · ') : ''}${esc(t)} está ${STAGE_NAME[st.stage] || 'jogando'}…</div>${extras}`;
    } else if (st.stage === 'reinforce') {
      const left = st.pools.reduce((a, p) => a + p.n, 0);
      const bonus = st.pools.filter(p => p.cont && p.n > 0).map(p => `+${p.n} ${MAP.cont[p.cont].name}`).join(' · ');
      const must = cards >= 5;
      html = `<div class="wait-msg go wmsg">${must ? '🃏 Troque suas cartas!' : `Coloque <b>${left}</b> exército${left === 1 ? '' : 's'}`}${bonus ? `<small>${bonus}</small>` : ''}</div>
        <div class="wseg">${[1, 3, 'all'].map(v => `<button data-amt="${v}" class="${this.placeAmt === v ? 'sel' : ''}">${v === 'all' ? 'Tudo' : '+' + v}</button>`).join('')}</div>${st.imp ? IMPUI.stanceHTML(st) : ''}${extras}`;
    } else if (st.stage === 'attack') {
      const msg = this.airOnly ? '✈️ Ataque aéreo' : this.sel < 0 ? (st.versao === 'aviacao' && this.planesFree() ? 'Ataque: toque num seu · ✈️ num inimigo' : 'Toque num território seu para atacar') : this.target < 0 ? `De <b>${esc(T[this.sel].name)}</b>: escolha o alvo` : 'Role os dados!';
      // parar os ataques pede dois toques (e fica travado logo depois de um ataque): ninguém remaneja sem querer
      const armed = this.endArm && Date.now() - this.endArm < 4000;
      html = `<div class="wait-msg go wmsg">${msg}</div>${st.imp ? IMPUI.stanceHTML(st) : ''}${extras}<span class="w-endgap"></span>${armed
        ? '<button class="btn btn-sm w-end armed" data-wa="endAttackOk">✓ Sim, remanejar</button><button class="btn btn-ghost btn-sm wbtn" data-wa="endAttackNo" title="Continuar atacando">✕</button>'
        : '<button class="btn btn-ghost btn-sm w-end" data-wa="endAttack">⏹ Parar ataque…</button>'}`;
    } else if (st.stage === 'occupy' && st.occ) {
      html = `<div class="wait-msg go wmsg">Mover para <b>${esc(T[st.occ.to].name)}</b></div>
        <div class="wnum"><button data-n="-1">−</button><b>${this.moveN}</b><button data-n="1">＋</button></div>
        <button class="btn btn-primary btn-sm" data-wa="occupy">Ocupar</button>`;
    } else if (st.stage === 'fortify') {
      if (this.sel >= 0 && this.dest >= 0) {
        html = `<div class="wait-msg go wmsg">${esc(T[this.sel].name)} → <b>${esc(T[this.dest].name)}</b></div>
          <div class="wnum"><button data-n="-1">−</button><b>${this.moveN}</b><button data-n="1">＋</button></div>
          <button class="btn btn-primary btn-sm" data-wa="move">Mover</button><button class="btn btn-ghost btn-sm" data-wa="x">✕</button>`;
      } else html = `<div class="wait-msg go wmsg">${st.imp && st.imp.me ? `<small class="${st.imp.me.moveBlock ? 'imp-mv-no' : ''}">${st.imp.me.moveBlock ? '⚠️ ' + esc(st.imp.me.moveBlock) + ' Encerre a vez.' : st.imp.me.moveFree || st.imp.me.moveOpen ? '✅ Remanejamento liberado nesta vez' : '1º movimento: 1 ação + 1🪙 · depois os outros saem de graça'}</small>` : ''}${this.sel < 0 ? 'Remaneje: toque na origem' : me && me.wings ? 'Destino: qualquer território seu 🪽' : st.versao === 'aviacao' && (st.ce || []).includes(this.sel) ? 'Destino: vizinho ou outro centro ✈️' : 'Agora no destino (vizinho seu)'}</div>${extras}<button class="btn btn-primary btn-sm" data-wa="endTurn">Encerrar vez ✓</button>`;
    } else html = `<div class="wait-msg wmsg">…</div>${extras}`;
    if (wb.innerHTML !== html) wb.innerHTML = html;
    wb.onclick = e => this.onDock(e);
    document.getElementById('my-hand-name').classList.remove('show');
  }

  onDock(e) {
    const st = this.st;
    if (!st || this.app.game() !== 'war') return;
    const ib = e.target.closest('[data-imp]');
    if (ib && IMPUI.onDock(this, ib.dataset.imp)) return;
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
    if (k === 'power') { this.openModal('power'); return; }
    if (k === 'noaim') { this.powerAim = false; this.paintMarks(); this.renderDock(st); return; }
    if (k === 'x') { this.clearSel(); return; }
    if (k === 'occupy') { this.send('occupy', { n: this.moveN }); return; }
    if (k === 'move') { const from = this.sel, to = this.dest, n = this.moveN; this.sel = this.dest = -1; this.send('move', { from, to, n }); return; }
    if (k === 'endAttack') {
      if (Date.now() - (this.lastAtk || 0) < 1500) return; // toque que "vazou" de um ataque
      this.endArm = Date.now(); play('click'); this.renderDock(st);
      clearTimeout(this._endT); this._endT = setTimeout(() => { this.endArm = 0; if (this.st) this.renderDock(this.st); }, 4000);
      return;
    }
    if (k === 'endAttackNo') { this.endArm = 0; play('click'); this.renderDock(st); return; }
    if (k === 'endAttackOk') { this.endArm = 0; this.sel = this.target = -1; this.send('endAttack'); return; }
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
        <small>Toque numa cidade para vê-la no mapa.</small>
        <button class="btn btn-ghost" data-m="close">Fechar</button></div>`;
    } else if (this.modal === 'goal') {
      const V = st.versaoInfo;
      html = `<div class="wm-card goal"><span class="wm-ico">🎯</span><small>Seu objetivo ${st.mode === 'mundo' ? '' : 'secreto'}</small>
        <p>${esc(st.myGoal || 'Você não está nesta partida.')}</p>
        ${V && st.versao !== 'classico' ? `<div class="wm-ver"><b>${V.icon} Versão ${esc(V.name)}</b><small>${esc(V.desc)}</small></div>` : ''}
        <button class="btn btn-primary" data-m="close">Entendi</button></div>`;
    } else if (this.modal === 'imphand') {
      html = st.imp ? IMPUI.handModal(this, st) : '';
    } else if (this.modal === 'power') {
      const pw = st.myPower;
      const ok = pw && !pw.used && st.myTurn && (pw.when === 'any' ? ['reinforce', 'attack', 'fortify'].includes(st.stage) : st.stage === 'attack');
      html = pw ? `<div class="wm-card power"><span class="wm-ico big">${pw.icon}</span><small>Seu poder divino</small><b class="wm-pw">${esc(pw.name)}</b>
        <p>${esc(pw.desc)}</p><small>${pw.used ? 'Você já usou o seu poder nesta partida.' : pw.when === 'attack' ? 'Só dá para usar na hora de atacar (a partir da 2ª rodada). Uma vez por partida.' : 'Dá para usar em qualquer momento da sua vez. Uma vez por partida.'}</small>
        <div class="wm-row">${ok ? `<button class="btn btn-primary" data-m="power">${pw.target ? 'Escolher território' : 'Usar agora!'}</button>` : ''}<button class="btn btn-ghost" data-m="close">Fechar</button></div></div>` : '';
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
    if (this.modal === 'imphand' && IMPUI.onHandModal(this, e)) return;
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
    if (b.dataset.m === 'power') {
      const pw = this.st.myPower;
      this.closeModal();
      if (pw && pw.target) { this.powerAim = true; this.sel = this.target = this.dest = -1; this.paintMarks(); this.renderDock(this.st); this.banner(`${pw.icon} Toque num território ${pw.target === 'enemy' ? 'inimigo' : 'seu'}`); }
      else this.send('power');
    }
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
