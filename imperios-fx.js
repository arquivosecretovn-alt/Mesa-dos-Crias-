// Conquista: animações de batalha de todas as versões (tiros ou flechas, explosão, onda de cor, marcha e câmera)
// e, só na versão Impérios, o pacote visual do Mundo Antigo.
// Exércitos em miniatura, flechas e explosões, onda de cor na conquista, tropas marchando,
// dia e noite com clima, câmera que acompanha a batalha e resumo da rodada.
// Tudo aqui é enfeite: as regras continuam no servidor (war.js).

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIO = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const mix = (hex, k, to) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(to ? v + (255 - v) * k : v * (1 - k)));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
};
const lighten = (h, k) => mix(h, k, true);
const darken = (h, k) => mix(h, k, false);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- figuras (SVG, desenho próprio) ----------
function soldier(col, x = 0, y = 0, s = 1, d = 0) {
  const dk = darken(col, 0.4), lt = lighten(col, 0.3);
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="imp-fig" style="animation-delay:${d}s">
    <ellipse cy=".2" rx="2.4" ry=".8" fill="rgba(0,0,0,.35)"/>
    <path d="M-1.3 0 L-.9 -3.2 H.9 L1.3 0 H.3 L0 -1.6 L-.3 0Z" fill="${dk}"/>
    <path d="M-1.6 -3 L-1.3 -6.2 H1.3 L1.6 -3Z" fill="${col}"/>
    <circle cy="-7.2" r="1.15" fill="#f0c49a"/>
    <path d="M-1.35 -7.5 a1.35 1.35 0 0 1 2.7 0 Z M-.25 -8.85 h.5 v-1 h-.5z" fill="#b8c0c8"/>
    <line x1="2.1" y1="-10.6" x2="2.1" y2=".2" stroke="#d8c08f" stroke-width=".45"/>
    <path d="M2.1 -11.6 L2.65 -10.2 H1.55Z" fill="#e7edf2"/>
    <circle cx="-1.7" cy="-4.5" r="1.55" fill="${lt}" stroke="${dk}" stroke-width=".35"/>
    <circle cx="-1.7" cy="-4.5" r=".45" fill="${dk}"/>
  </g></g>`;
}
function rider(col, x = 0, y = 0, s = 1, d = 0) {
  const dk = darken(col, 0.4), lt = lighten(col, 0.35);
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="imp-fig gallop" style="animation-delay:${d}s">
    <ellipse cy=".2" rx="4" ry=".9" fill="rgba(0,0,0,.35)"/>
    <path d="M-3 0 L-2.6 -2.6 M-1.4 0 L-1.6 -2.6 M1.6 0 L1.4 -2.6 M3 0 L2.6 -2.6" stroke="#5a3a22" stroke-width=".7" stroke-linecap="round"/>
    <ellipse cy="-3.3" rx="3.6" ry="1.5" fill="#7a4e2d"/>
    <path d="M2.6 -4 L4.6 -6.6 L5.5 -6.1 L4.3 -3.6Z" fill="#7a4e2d"/>
    <path d="M3.9 -6.3 L4.4 -7.4 L4.8 -6.4Z M-3.6 -3.6 Q-5 -3 -4.6 -1.2" fill="#3b2414" stroke="#3b2414" stroke-width=".5"/>
    <path d="M-1.6 -4.3 h3 v.9 h-3z" fill="${dk}"/>
    <path d="M-1 -4.4 L-.8 -7.6 H1 L1.2 -4.4Z" fill="${col}"/>
    <circle cy="-8.5" r="1.05" fill="#f0c49a"/>
    <path d="M-1.2 -8.8 a1.2 1.2 0 0 1 2.4 0Z" fill="#b8c0c8"/>
    <line x1="-1.6" y1="-12" x2="-1.6" y2="-4" stroke="#d8c08f" stroke-width=".4"/>
    <path class="imp-flag" d="M-1.6 -12 L1.6 -11.2 L-1.6 -10.2Z" fill="${lt}"/>
  </g></g>`;
}
function siege(col, x = 0, y = 0, s = 1) {
  const dk = darken(col, 0.45);
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="imp-fig siege">
    <ellipse cy=".3" rx="5" ry="1" fill="rgba(0,0,0,.35)"/>
    <path d="M-4.4 -1.4 H4.4 V-2.6 H-4.4Z" fill="#8a5a33" stroke="#4a2d17" stroke-width=".3"/>
    <circle cx="-3" cy="-.7" r="1.2" fill="#3e2a1a" stroke="#c9a46a" stroke-width=".35"/>
    <circle cx="3" cy="-.7" r="1.2" fill="#3e2a1a" stroke="#c9a46a" stroke-width=".35"/>
    <path d="M-1.6 -2.6 L0 -6.4 L1.6 -2.6" fill="none" stroke="#6b4426" stroke-width=".7"/>
    <g class="imp-arm"><path d="M0 -5.6 L-4.6 -9.6" stroke="#a87444" stroke-width=".7" stroke-linecap="round"/><circle cx="-4.9" cy="-9.9" r=".9" fill="#6b6f75"/></g>
    <path d="M2 -2.6 h2.6 v-2 h-2.6z" fill="${col}" stroke="${dk}" stroke-width=".3"/>
  </g></g>`;
}
// exército em miniatura: cresce com as tropas (infantaria, cavaleiros e catapultas)
export function armyHTML(n, col) {
  if (n <= 0) return { html: '', top: -4 };
  const cat = Math.min(2, Math.floor(n / 10));
  const hor = Math.floor((n % 10) / 5) + (n >= 30 ? 1 : 0);
  const ft = Math.max(n >= 5 ? 1 : 0, Math.min(3, n % 5 || (n >= 5 ? 1 : 0)));
  const back = [], front = [];
  for (let k = 0; k < cat; k++) back.push(s => siege(col, 0, -3 * s, 0.85 * s));
  for (let k = 0; k < hor; k++) (cat ? front : back).push(s => rider(col, 0, cat ? 0 : -2.5 * s, 0.8 * s));
  for (let k = 0; k < ft; k++) front.push(s => soldier(col, 0, 0, 0.92 * s));
  let html = '';
  const row = (list, y, gap, s) => {
    const w = (list.length - 1) * gap;
    list.forEach((f, k) => { html += `<g transform="translate(${(-w / 2 + k * gap).toFixed(1)} ${y})">${f(s)}</g>`; });
  };
  const S = 1.3;
  row(back, 0, (back.length > 2 ? 6 : 7.5) * S, S);
  row(front, 3.2, (front.length > 3 ? 3.8 : 4.6) * S, S);
  const top = back.length ? -18 : -15.5;
  return { html, top };
}

// ---------- base das batalhas (todas as versões) ----------
const small = v => v.box().w < 620; // celular: menos fumaça e menos tiros
const camS = v => v.camS || (v.camS = { cam: null, user: false, camT: 0 });
export function base(v, MAP) {
  v.camS = null; v.hold = {}; v.mapW = MAP.W;
  v.svg.querySelector('defs').insertAdjacentHTML('beforeend', '<radialGradient id="impFire" cx="50%" cy="60%" r="50%"><stop offset="0" stop-color="#fff6c2"/><stop offset=".45" stop-color="#ffb43b"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></radialGradient>');
  const zoom = document.querySelector('#war-wrap .war-zoom');
  zoom.insertAdjacentHTML('beforeend', `<button data-cam="1" class="${camOn() ? 'on' : ''}" title="Câmera esperta: chega perto nas suas batalhas">🎥</button>`);
  zoom.querySelector('[data-cam]').addEventListener('click', e => {
    e.stopPropagation();
    const on = !camOn();
    try { localStorage.setItem('mdc-imp-cam', on ? '1' : '0'); } catch { /* */ }
    e.currentTarget.classList.toggle('on', on);
    v.app.toast(on ? '🎥 Câmera esperta ligada' : '🎥 Câmera esperta desligada');
  });
  v.svg.addEventListener('pointerdown', () => { const C = camS(v), on = C.cam || v._cam; if (C.cam) C.user = true; if (on) v.stopVB(); });
}

// soldado e tanque das versões modernas
function trooper(col, x = 0, y = 0, s = 1) {
  const dk = darken(col, 0.45), md = darken(col, 0.2);
  return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy=".2" rx="2.6" ry=".8" fill="rgba(0,0,0,.4)"/>
    <path d="M-1.5 0 L-1 -3.4 H1 L1.5 0 H.4 L0 -1.7 L-.4 0Z" fill="${dk}"/>
    <path d="M-2.6 -6.2 h1.2 v3 h-1.2z" fill="${dk}"/><path d="M-1.6 -3 L-1.4 -6.5 H1.4 L1.6 -3Z" fill="${col}"/>
    <circle cy="-7.4" r="1.15" fill="#f0c49a"/><path d="M-1.6 -7.5 a1.6 1.6 0 0 1 3.2 0 l.5 .25 h-3.7Z" fill="${md}" stroke="${dk}" stroke-width=".25"/>
    <path d="M-1.2 -4.2 L3.8 -5.6" stroke="#23262b" stroke-width=".8" stroke-linecap="round"/><path d="M-.6 -4.1 L-.2 -3" stroke="#23262b" stroke-width=".6"/></g>`;
}
function tank(col, x = 0, y = 0, s = 1) {
  const dk = darken(col, 0.45), lt = lighten(col, 0.25);
  return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy=".3" rx="6" ry="1.1" fill="rgba(0,0,0,.4)"/>
    <rect x="-5.4" y="-2.5" width="10.8" height="2.7" rx="1.35" fill="#23262b"/>${[-3.8, -1.3, 1.3, 3.8].map(c => `<circle cx="${c}" cy="-1.15" r=".85" fill="#6d747d"/>`).join('')}
    <path d="M-5 -2.4 L-4 -4.3 H4 L5.2 -2.4Z" fill="${col}" stroke="${dk}" stroke-width=".3"/><path d="M-2.4 -4.3 L-1.8 -6.6 H1.6 L2.3 -4.3Z" fill="${lt}" stroke="${dk}" stroke-width=".3"/>
    <path d="M1.8 -5.5 H7" stroke="${dk}" stroke-width="1" stroke-linecap="round"/></g>`;
}
// quem vai do Alasca à Sibéria sai por um lado do mapa e entra pelo outro (dois trechos ao mesmo tempo)
function legs(v, A, B) {
  const W = v.mapW || 0;
  if (Math.abs(A.x - B.x) <= 500 || !W) return [[A, B]];
  const s = A.x > B.x ? W : -W;
  return [[A, { ...B, x: B.x + s }], [{ ...A, x: A.x - s }, B]];
}
const inside = (v, p) => p.x > -14 && p.x < (v.mapW || 1e9) + 14;
const old = v => ['medieval', 'mitologico', 'imperios'].includes(v.st && v.st.versao); // flechas e cavaleiros

// troca de tiros de um lado para o outro; não segura o jogo (acontece enquanto os dados rolam)
export function shots(v, a, b, arm) {
  if (a < 0 || b < 0) return;
  const T = v.T(), L = legs(v, T[a], T[b]), fx = v.fxG, n = Math.min(small(v) ? 4 : 7, 3 + Math.floor(arm / 3)), arrows = old(v), dist = Math.hypot(L[0][1].x - L[0][0].x, L[0][1].y - L[0][0].y), dur = v.S.ms(arrows ? 480 : 230 + Math.min(170, dist));
  for (let k = 0; k < n; k++) {
    const o1 = { x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 4 - 5 }, o2 = { x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 9 - 2 }, up = arrows ? Math.min(46, 16 + dist * 0.3) : Math.min(12, 3 + dist * 0.07);
    setTimeout(() => {
      if (!fx.isConnected) return;
      const P = L.map(([A, B]) => arc({ x: A.x + o1.x, y: A.y + o1.y }, { x: B.x + o2.x, y: B.y + o2.y }, up));
      if (!arrows) flash(v, P[0](0), 2.6);
      const els = P.map(() => { const g = arrows ? svgEl('g', { class: 'imp-arrow' }) : svgEl('line', { class: 'imp-arrow', stroke: '#ffe9a6', 'stroke-width': 1.25, 'stroke-linecap': 'round' }); if (arrows) g.innerHTML = '<path d="M-4 0 H3" stroke="#3b2414" stroke-width=".7"/><path d="M3 -1 L5 0 L3 1Z" fill="#dfe6ee"/><path d="M-4 0 L-5.4 -1.2 M-4 0 L-5.4 1.2" stroke="#e8d6b0" stroke-width=".5"/>'; fx.appendChild(g); return g; });
      v.tween(dur, q => els.forEach((g, j) => {
        const p = P[j](q), t = P[j](Math.max(0, q - 0.14)); g.style.display = inside(v, p) ? '' : 'none';
        if (arrows) { const z = P[j](Math.min(1, q + 0.02)); g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(Math.atan2(z.y - p.y, z.x - p.x) * 57.3).toFixed(0)})`); }
        else { g.setAttribute('x1', t.x.toFixed(1)); g.setAttribute('y1', t.y.toFixed(1)); g.setAttribute('x2', p.x.toFixed(1)); g.setAttribute('y2', p.y.toFixed(1)); }
      }), () => { els.forEach(g => g.remove()); const p = P[P.length - 1](1); spark(v, p); if (k % 2) smoke(v, p, 1.4, 480); });
    }, k * v.S.ms(80));
  }
  // exército grande: uma bala de canhão (ou pedra de catapulta) no meio dos tiros
  if (arm >= 8) setTimeout(() => {
    if (!fx.isConnected) return;
    const P = L.map(([A, B]) => arc({ x: A.x, y: A.y - 6 }, { x: B.x, y: B.y - 2 }, Math.min(50, 16 + dist * 0.32)));
    const els = P.map(() => { const g = svgEl('g', { class: 'imp-arrow' }); g.innerHTML = '<circle r="4.2" fill="url(#impFire)"/><circle r="1.6" fill="#3a3d42"/>'; fx.appendChild(g); return g; });
    flash(v, P[0](0), 5); let last = 0;
    v.tween(v.S.ms(560), q => { els.forEach((g, j) => { const p = P[j](q); g.style.display = inside(v, p) ? '' : 'none'; g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`); if (q - last > 0.12 && inside(v, p)) smoke(v, p, 1.4, 420); }); if (q - last > 0.12) last = q; },
      () => { els.forEach(g => g.remove()); const p = P[P.length - 1](1); flash(v, p, 9); for (let k = 0; k < 3; k++) smoke(v, { x: p.x + k * 3 - 3, y: p.y }, 2, 700); });
  }, v.S.ms(160));
}
function flash(v, p, r) {
  const c = svgEl('circle', { cx: p.x, cy: p.y, r, fill: 'url(#impFire)' });
  v.fxG.appendChild(c);
  v.tween(v.S.ms(150 + r * 14), q => { c.setAttribute('r', r * (0.6 + 0.7 * q)); c.setAttribute('opacity', 1 - q); }, () => c.remove());
}
// ataque aéreo: os aviões passam por cima do alvo soltando bombas
export function raid(v, i, n, col) {
  const t = v.T()[i], fx = v.fxG, dk = darken(col, 0.45);
  for (let k = 0; k < Math.min(3, n); k++) setTimeout(() => {
    if (!fx.isConnected) return;
    const y = t.y - 24 - k * 7, g = svgEl('g', { class: 'imp-arrow' }); let bomb = false;
    g.innerHTML = `<path d="M8 0 Q5 -1.5 2 -1.4 L-2.4 -7.4 H-4.4 L-2.6 -1.2 L-6 -1 L-7.6 -3 H-8.8 L-8 0 L-8.8 3 H-7.6 L-6 1 L-2.6 1.2 L-4.4 7.4 H-2.4 L2 1.4 Q5 1.5 8 0Z" fill="${col}" stroke="${dk}" stroke-width=".5"/><circle cx="3.6" r=".9" fill="#dff1ff"/>`;
    const sh = svgEl('ellipse', { rx: 7, ry: 2, fill: 'rgba(0,0,0,.28)' }); fx.append(sh, g);
    v.tween(v.S.ms(950), q => {
      const x = t.x - 130 + 260 * q; g.setAttribute('transform', `translate(${x.toFixed(1)} ${(y - Math.sin(q * 3.1416) * 5).toFixed(1)})`); sh.setAttribute('cx', x); sh.setAttribute('cy', t.y + 5); const o = Math.min(1, q * 6, (1 - q) * 6); g.setAttribute('opacity', o); sh.setAttribute('opacity', o);
      if (!bomb && q > 0.36) { bomb = true; const b = svgEl('ellipse', { rx: 1.1, ry: 2, fill: '#24272c' }); fx.appendChild(b); const x1 = t.x + (Math.random() - 0.5) * 12; v.tween(v.S.ms(300), z => { b.setAttribute('cx', x + (x1 - x) * z); b.setAttribute('cy', y + (t.y - y) * z * z); }, () => { b.remove(); flash(v, { x: x1, y: t.y }, 8); smoke(v, { x: x1, y: t.y }, 2, 700); }); }
    }, () => { g.remove(); sh.remove(); });
  }, k * v.S.ms(130));
}
// antiaérea: riscos subindo do território
export function flak(v, i) {
  const t = v.T()[i], fx = v.fxG;
  for (let k = 0; k < 6; k++) setTimeout(() => {
    if (!fx.isConnected) return;
    const x1 = t.x + (Math.random() - 0.5) * 50, y1 = t.y - 26 - Math.random() * 14, l = svgEl('line', { stroke: '#ffd36b', 'stroke-width': 1, 'stroke-linecap': 'round', class: 'imp-arrow' }); fx.appendChild(l);
    const at = q => [t.x + (x1 - t.x) * q, t.y - 5 + (y1 - t.y + 5) * q];
    v.tween(v.S.ms(260), q => { const [a, b] = at(Math.max(0, q - 0.25)), [c, d] = at(q); l.setAttribute('x1', a); l.setAttribute('y1', b); l.setAttribute('x2', c); l.setAttribute('y2', d); }, () => { l.remove(); smoke(v, { x: x1, y: y1 }, 1.3, 420); });
  }, k * v.S.ms(75));
}
// cartão da batalha: vai para o lado oposto ao da luta, para ela aparecer
export function cardSide(v, a, b) {
  const el = document.getElementById('war-battle'); if (!el) return;
  const T = v.T(), { w, h } = v.box(), B = v.toScreen(T[b].x, T[b].y), A = a >= 0 && Math.abs(T[a].x - T[b].x) <= 500 ? v.toScreen(T[a].x, T[a].y) : B;
  el.classList.toggle('esq', (A.x + B.x) / 2 > w / 2); el.classList.toggle('alto', (A.y + B.y) / 2 > h / 2);
}

// ---------- montagem do Impérios ----------
export function mount(v, st, MAP) {
  v.imp = { round: 0, sky: -1, wx: '', rec: null, recSeats: null, lights: '' };
  const svg = v.svg;
  const defs = svg.querySelector('defs');
  defs.insertAdjacentHTML('beforeend', `
    <radialGradient id="woceanImp" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#1d4f5c"/><stop offset=".6" stop-color="#123a46"/><stop offset="1" stop-color="#0a2029"/></radialGradient>
    <radialGradient id="impGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd27a" stop-opacity=".9"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/></radialGradient>`);
  // terras sem dono (fundo) logo abaixo dos territórios
  const coast = svg.querySelector('.w-coast');
  if (MAP.land) svg.insertBefore(svgEl('path', { d: MAP.land, class: 'imp-bgland' }), coast);
  // céu (dia/noite) por cima da terra e embaixo das miniaturas
  v.imp.skyR = svgEl('rect', { x: -2000, y: -2000, width: 5000, height: 5000, class: 'imp-sky', opacity: 0 });
  v.imp.lightG = svgEl('g', { class: 'imp-lights' });
  const badges = svg.querySelector('.w-badges');
  svg.insertBefore(v.imp.skyR, v.marksG);
  svg.insertBefore(v.imp.lightG, badges);
  // enfeites: rosa dos ventos, cartela e monstros marinhos
  const deco = svg.querySelector('.w-deco');
  if (MAP.land) deco.innerHTML = `
    <rect x="4" y="4" width="${MAP.W - 8}" height="${MAP.H - 8}" rx="10" class="w-frame"/>
    <rect x="9" y="9" width="${MAP.W - 18}" height="${MAP.H - 18}" rx="7" class="w-frame2"/>
    <g transform="translate(46 362) scale(.72)" class="w-compass">
      <circle r="34" class="c1"/><circle r="27" class="c2"/>
      <path d="M0 -40 L6 -6 L0 0 L-6 -6Z M0 40 L-6 6 L0 0 L6 6Z" class="n"/>
      <path d="M-40 0 L-6 -6 L0 0 L-6 6Z M40 0 L6 6 L0 0 L6 -6Z" class="e"/>
      <text y="-44" class="ct">N</text>
    </g>
    <g class="imp-cart" transform="translate(122 ${MAP.H - 58})"><path d="M-62 -12 H62 l6 12 -6 12 H-62 l-6 -12Z"/><text y="1" class="t1">IMPÉRIOS</text><text y="9" class="t2">· mundo antigo ·</text></g>
    <g class="imp-ship" transform="translate(275 280)">${shipSVG('#c9a46a')}</g>
    <g class="imp-ship s2" transform="translate(680 400)">${shipSVG('#b07a4a')}</g>
    <g class="imp-serpent" transform="translate(520 22)"><path d="M-14 0 q4 -7 8 0 t8 0 t8 0" /><circle cx="12" cy="-1.5" r=".9"/></g>`;
  // clima, hud do céu e resumo
  const wrap = document.getElementById('war-wrap');
  wrap.classList.add('imp');
  wrap.insertAdjacentHTML('beforeend', `<div class="imp-wx" id="imp-wx"><i class="l1"></i><i class="l2"></i><b class="flash"></b></div>
    <div class="imp-hud" id="imp-hud"></div><div class="imp-recap" id="imp-recap"></div>`);
  $('#imp-recap').onclick = () => $('#imp-recap').classList.remove('show');
  sky(v, st, true);
}
const $ = s => document.querySelector(s);
// sem escolha feita, segue o aparelho: com "menos movimento" ligado a câmera começa desligada (o botão 🎥 liga)
function camOn() { let k = null; try { k = localStorage.getItem('mdc-imp-cam'); } catch { /* */ } return k == null ? !reduced() : k !== '0'; }
function shipSVG(sail) {
  return `<g class="imp-boat"><path d="M-9 0 H9 L6 4 H-6Z" fill="#5a3a22"/><path d="M0 0 V-13" stroke="#3b2414" stroke-width=".8"/>
    <path d="M.6 -12 Q8 -7 .6 -1.5Z" fill="${sail}"/><path d="M-.6 -10 Q-6 -6 -.6 -2.5Z" fill="${lighten(sail, 0.25)}"/>
    <path class="wk" d="M-13 3 q3 -1.6 6 0 M7 3 q3 -1.6 6 0" fill="none" stroke="rgba(200,235,255,.35)" stroke-width=".6"/></g>`;
}

// ---------- dia/noite e clima ----------
const SKY = [
  { k: 'aurora', ico: '🌅', name: 'Amanhecer', fill: '#ff9a6a', op: 0.14 },
  { k: 'dia', ico: '☀️', name: 'Dia', fill: '#fff3c4', op: 0.0 },
  { k: 'tarde', ico: '🌇', name: 'Entardecer', fill: '#ff6a2a', op: 0.2 },
  { k: 'noite', ico: '🌙', name: 'Noite', fill: '#0a1238', op: 0.5 }
];
const WX = { limpo: { ico: '', name: '' }, chuva: { ico: '🌧️', name: 'Chuva' }, neve: { ico: '❄️', name: 'Neve' }, neblina: { ico: '🌫️', name: 'Neblina' }, tempestade: { ico: '⛈️', name: 'Tempestade' } };
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function weatherOf(id, round) {
  if (round <= 1) return 'limpo';
  const r = hash(id + ':' + round) % 20;
  // neblina saiu a pedido do dono (escondia o mapa)
  return r < 12 ? 'limpo' : r < 15 ? 'chuva' : r < 17 ? 'neve' : 'tempestade';
}
export function sky(v, st, instant) {
  const I = v.imp;
  if (!I) return;
  const round = Math.max(1, st.round || 1);
  const si = st.phase === 'playing' ? (round - 1) % 4 : 1;
  const wx = st.phase === 'playing' ? weatherOf(st.id, round) : 'limpo';
  if (si === I.sky && wx === I.wx) { lights(v, st); return; }
  const S = SKY[si];
  I.skyR.setAttribute('fill', S.fill);
  I.skyR.style.transition = instant ? 'none' : 'opacity 1.6s ease, fill 1.6s ease';
  I.skyR.setAttribute('opacity', S.op + (wx === 'tempestade' ? 0.12 : wx === 'chuva' ? 0.06 : 0));
  v.svg.classList.toggle('imp-night', S.k === 'noite');
  const box = $('#imp-wx');
  if (box) box.className = 'imp-wx ' + wx + (S.k === 'noite' ? ' night' : '');
  const hud = $('#imp-hud');
  if (hud) {
    hud.innerHTML = `<span>${S.ico} ${S.name}</span>${WX[wx].name ? `<span>${WX[wx].ico} ${WX[wx].name}</span>` : ''}${st.phase === 'playing' ? `<span>Rodada ${round}</span>` : ''}`;
    if (!instant && I.sky !== -1) { hud.classList.remove('pop'); void hud.offsetWidth; hud.classList.add('pop'); }
  }
  I.sky = si; I.wx = wx;
  lights(v, st);
}
// fogueiras nos acampamentos quando escurece
function lights(v, st) {
  const I = v.imp;
  const night = I.sky === 3 || I.sky === 2;
  const key = night ? (v.dOwn || st.own).map(o => (o >= 0 ? 1 : 0)).join('') + I.sky : '';
  if (key === I.lights) return;
  I.lights = key;
  if (!night) { I.lightG.innerHTML = ''; return; }
  const T = v.T();
  let html = '';
  T.forEach((t, i) => {
    if ((v.dOwn || st.own)[i] < 0) return;
    const x = t.x + 10, y = t.y + 6;
    html += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${I.sky === 3 ? 9 : 6}" fill="url(#impGlow)" class="imp-glow" style="animation-delay:${(i % 7) * 0.21}s"/><path d="M-1.2 0 L0 -2.8 L1.2 0Z" fill="#ffcf5a"/><path d="M-1.6 .4 H1.6" stroke="#4a2d17" stroke-width=".6"/></g>`;
  });
  I.lightG.innerHTML = html;
}

// ---------- câmera esperta ----------
function visibleRegion(v) {
  const { w, h, r } = v.box();
  const card = document.querySelector('#war-battle.show .wbt-card');
  let reg = { x: 0, y: 0, w, h };
  if (card) {
    // tamanho final do cartão (ele entra crescendo; medir durante a animação daria errado)
    const o = card.parentNode.getBoundingClientRect(), cl = o.left + card.offsetLeft, ct = o.top + card.offsetTop;
    const c = { left: cl, right: cl + card.offsetWidth, top: ct, bottom: ct + card.offsetHeight };
    if (c.right - r.left < w * 0.65) reg = { x: c.right - r.left + 8, y: 0, w: w - (c.right - r.left) - 8, h };
    else if (c.left - r.left > w * 0.35) reg = { x: 0, y: 0, w: c.left - r.left - 8, h };
    else if (c.top - r.top > h * 0.25) reg = { x: 0, y: 0, w, h: c.top - r.top - 8 };
    else if (c.bottom - r.top < h * 0.75) reg = { x: 0, y: c.bottom - r.top + 8, w, h: h - (c.bottom - r.top) - 8 };
  }
  return { reg, w, h };
}
export function camIn(v, a, b) {
  const I = camS(v);
  if (!camOn() || !v.vb) return;
  const T = v.T();
  if (!I.cam) { I.cam = { ...v.vb }; I.user = false; }
  if (I.user) return;
  clearTimeout(I.camT);
  const pts = [T[b]];
  if (a >= 0 && Math.abs(T[a].x - T[b].x) <= 500) pts.push(T[a]);
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const pad = v.imp ? 70 : 55;
  const bw = Math.max(v.imp ? 320 : 250, Math.max(...xs) - Math.min(...xs) + pad * 2), bh = Math.max(v.imp ? 200 : 150, Math.max(...ys) - Math.min(...ys) + pad * 2);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  // espera o cartão da batalha aparecer para saber quanto espaço sobra
  requestAnimationFrame(() => {
    const { reg, w, h } = visibleRegion(v);
    const vw = Math.max(bw * w / reg.w, bh * (w / h) * h / reg.h);
    const vwC = Math.max(v.minW || 100, Math.min(I.cam.w, vw));
    const vh = vwC / (w / h);
    const sx = (reg.x + reg.w / 2) / w, sy = (reg.y + reg.h / 2) / h;
    if (!I.cam || I.user) return;
    v._cam = !v.imp;
    v.animateVB({ x: cx - sx * vwC, y: cy - sy * vh, w: vwC }, 650);
  });
}
export function camOut(v, delay = 700) {
  const I = camS(v);
  if (!I.cam) return;
  clearTimeout(I.camT);
  I.camT = setTimeout(() => {
    if (!I.cam) return;
    if (!I.user && !document.querySelector('#war-battle.show')) v.animateVB({ ...I.cam }, 700);
    I.cam = null; I.user = false;
  }, delay);
}

// ---------- ataque animado ----------
function arc(A, B, lift) {
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 - lift;
  return k => ({ x: (1 - k) * (1 - k) * A.x + 2 * (1 - k) * k * mx + k * k * B.x, y: (1 - k) * (1 - k) * A.y + 2 * (1 - k) * k * my + k * k * B.y });
}
// chuva de flechas (e uma pedra de catapulta se o exército for grande)
export function volley(v, a, b, armA, ms) {
  if (a < 0) return Promise.resolve();
  if (reduced()) { shots(v, a, b, armA); return Promise.resolve(); } // não segura a partida
  const T = v.T();
  const A = T[a], B = T[b];
  const n = Math.min(9, 4 + Math.floor(armA / 3));
  const dur = v.S.ms(ms || 620);
  const fx = v.fxG;
  const dist = Math.hypot(B.x - A.x, B.y - A.y);
  const lift = Math.min(60, 18 + dist * 0.35);
  const jobs = [];
  for (let k = 0; k < n; k++) {
    const off = { x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 10 };
    const P = arc({ x: A.x + (Math.random() - 0.5) * 8, y: A.y - 4 }, { x: B.x + off.x, y: B.y + off.y }, lift * (0.85 + Math.random() * 0.3));
    const g = svgEl('g', { class: 'imp-arrow' });
    g.innerHTML = '<path d="M-4 0 H3" stroke="#3b2414" stroke-width=".7"/><path d="M3 -1 L5 0 L3 1Z" fill="#dfe6ee"/><path d="M-4 0 L-5.4 -1.2 M-4 0 L-5.4 1.2" stroke="#e8d6b0" stroke-width=".5"/>';
    g.style.opacity = 0;
    fx.appendChild(g);
    jobs.push(new Promise(res => setTimeout(() => {
      g.style.opacity = 1;
      v.tween(dur, q => {
        const p = P(q), p2 = P(Math.min(1, q + 0.02));
        const ang = Math.atan2(p2.y - p.y, p2.x - p.x) * 180 / Math.PI;
        g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${ang.toFixed(0)})`);
      }, () => { spark(v, P(1)); g.remove(); res(); });
    }, k * v.S.ms(55))));
  }
  if (armA >= 10) {
    const P = arc({ x: A.x, y: A.y - 6 }, B, lift * 1.4);
    const rock = svgEl('g');
    rock.innerHTML = '<circle r="5" fill="url(#impFire)"/><circle r="1.8" fill="#55595e"/>';
    fx.appendChild(rock);
    jobs.push(new Promise(res => v.tween(dur * 1.25, q => { const p = P(q); rock.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${q * 540})`); if (Math.random() < 0.5) smoke(v, p, 1.6, 420); }, () => { rock.remove(); blast(v, b, 1); res(); })));
  }
  return Promise.all(jobs);
}
function spark(v, p) {
  const fx = v.fxG;
  for (let k = 0; k < 3; k++) {
    const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 4;
    const l = svgEl('line', { x1: p.x, y1: p.y, x2: p.x, y2: p.y, stroke: '#ffe28a', 'stroke-width': 0.7, 'stroke-linecap': 'round' });
    fx.appendChild(l);
    v.tween(260, q => { const e = easeOut(q); l.setAttribute('x2', p.x + Math.cos(a) * d * e); l.setAttribute('y2', p.y + Math.sin(a) * d * e); l.setAttribute('opacity', 1 - q); }, () => l.remove());
  }
}
function smoke(v, p, r, ms) {
  if (small(v) && Math.random() < 0.45) return;
  const c = svgEl('circle', { cx: p.x, cy: p.y, r, fill: '#9a948a', opacity: 0.45 });
  v.fxG.appendChild(c);
  v.tween(ms, q => { c.setAttribute('r', r + r * 2.2 * q); c.setAttribute('cy', p.y - 6 * q); c.setAttribute('opacity', 0.45 * (1 - q)); }, () => c.remove());
}
// explosão no território que perdeu tropas
export function blast(v, i, power = 1) {
  if (i < 0) return;
  const T = v.T();
  const p = { x: T[i].x + (Math.random() - 0.5) * 6, y: T[i].y - 2 };
  const fx = v.fxG;
  const R = 9 + 5 * Math.min(3, power);
  const ball = svgEl('circle', { cx: p.x, cy: p.y, r: 2, fill: 'url(#impFire)' });
  fx.appendChild(ball);
  v.tween(v.S.ms(520), q => { ball.setAttribute('r', 2 + R * easeOut(q)); ball.setAttribute('opacity', q < 0.4 ? 1 : 1 - (q - 0.4) / 0.6); }, () => ball.remove());
  const ring = svgEl('circle', { cx: p.x, cy: p.y, r: 3, fill: 'none', stroke: '#fff1c2', 'stroke-width': 1.2 });
  fx.appendChild(ring);
  v.tween(v.S.ms(420), q => { ring.setAttribute('r', 3 + R * 1.5 * easeOut(q)); ring.setAttribute('opacity', 1 - q); }, () => ring.remove());
  for (let k = 0; k < 4 + power * 2; k++) setTimeout(() => smoke(v, { x: p.x + (Math.random() - 0.5) * R, y: p.y + (Math.random() - 0.5) * R * 0.6 }, 2 + Math.random() * 2, 900), k * 50);
  for (let k = 0; k < 2; k++) spark(v, p);
  const b = v.badges[i];
  if (b) { b.inner.classList.remove('imp-hit'); void b.inner.getBBox(); b.inner.classList.add('imp-hit'); }
}
// onda de cor do conquistador varrendo o território
export function wave(v, i, col, from) {
  const T = v.T();
  const t = T[i];
  const antes = v.badges[i].own, g3 = !!v.g3; // no mapa 3D a cor antiga espera a onda passar
  if (g3) v.hold[i] = antes;
  const id = 'impclip' + i + '_' + Math.floor(Math.random() * 1e6);
  const clip = svgEl('clipPath', { id });
  clip.appendChild(svgEl('path', { d: t.d }));
  v.svg.querySelector('defs').appendChild(clip);
  const g = svgEl('g', { 'clip-path': `url(#${id})` }), tr = v.paths[i].getAttribute('transform');
  if (tr) g.setAttribute('transform', tr);
  const s = from >= 0 ? T[from] : t;
  const ox = s.x + (t.x - s.x) * 0.55, oy = s.y + (t.y - s.y) * 0.55;
  const fill = svgEl('circle', { cx: ox, cy: oy, r: 1, fill: g3 ? lighten(col, 0.2) : darken(col, 0.18), opacity: g3 ? 0.82 : 1 });
  const edge = svgEl('circle', { cx: ox, cy: oy, r: 1, fill: 'none', stroke: lighten(col, 0.6), 'stroke-width': 3 });
  g.append(fill, edge);
  v.landG.parentNode.insertBefore(g, v.landG.nextSibling);
  const R = 30 + Math.hypot(t.x - ox, t.y - oy) * 2.2;
  v.tween(v.S.ms(760), q => {
    const e = easeIO(q);
    fill.setAttribute('r', R * e); edge.setAttribute('r', R * e);
    edge.setAttribute('opacity', 1 - q * 0.7);
  }, () => {
    delete v.hold[i];
    v.paintTerr(i);
    v.tween(260, q => g.setAttribute('opacity', 1 - q), () => { g.remove(); clip.remove(); });
  });
  // bandeira fincada
  const flag = svgEl('g', { transform: `translate(${t.x + 6} ${t.y - 4})`, class: 'imp-flagdrop' });
  flag.innerHTML = `<path d="M0 0 V-12" stroke="#3b2414" stroke-width=".8"/><path d="M0 -12 L7 -10 L0 -7.5Z" fill="${col}" stroke="#fff" stroke-width=".4"/>`;
  v.fxG.appendChild(flag);
  setTimeout(() => flag.remove(), v.S.ms(1500));
}

// ---------- tropas marchando (ou navegando, nas rotas por mar) ----------
export function march(v, a, b, n, col, MAP) {
  return new Promise(res => {
    const T = v.T();
    const A = T[a], B = T[b];
    const L = legs(v, A, B), nova = !old(v); // nova: soldados e tanque no lugar de lanceiros e cavaleiros
    const bySea = MAP.sea.some(([x, y]) => (x === A.id && y === B.id) || (x === B.id && y === A.id));
    const dist = Math.hypot(L[0][1].x - A.x, L[0][1].y - A.y);
    const dur = v.imp ? v.S.ms(Math.max(700, Math.min(1500, 500 + dist * 6))) : v.S.ms(Math.max(480, Math.min(680, 380 + dist * 1.8))) * (v.hurry ? 0.6 : 1);
    const arcs = L.map(([p, q]) => arc({ x: p.x, y: p.y + 2 }, { x: q.x, y: q.y + 2 }, bySea ? 14 : 6));
    const P = t => { const p = arcs[0](t); return arcs[1] && !inside(v, p) ? arcs[1](t) : p; }; // dando a volta no mapa, reaparece do outro lado
    const g = svgEl('g', { class: 'imp-march' });
    const k = bySea ? 1 : Math.min(4, Math.max(1, Math.ceil(n / 2)));
    const units = [];
    for (let j = 0; j < k; j++) {
      const u = svgEl('g');
      u.innerHTML = bySea ? shipSVG(lighten(col, 0.2)) : nova ? (n >= 5 && j === 0 ? tank(col, 0, 0, 1.1) : trooper(col, 0, 0, 1.15)) : (n >= 5 && j === 0 ? rider(col, 0, 0, 1.15) : soldier(col, 0, 0, 1.15, j * 0.1));
      g.appendChild(u);
      units.push(u);
    }
    const tag = svgEl('g', { class: 'w-token' });
    tag.innerHTML = `<circle r="5" fill="${col}" stroke="#fff" stroke-width="1"/><text y="2.2" style="font-size:6px">${n}</text>`;
    g.appendChild(tag);
    v.fxG.appendChild(g);
    let lastDust = 0;
    v.tween(dur, q => {
      units.forEach((u, j) => {
        const qq = Math.max(0, Math.min(1, q * (1 + k * 0.12) - j * 0.12));
        const p = P(easeIO(qq));
        const step = bySea ? Math.sin(qq * 18) * 0.6 : -Math.abs(Math.sin(qq * 26 + j)) * 1.2;
        const flip = L[0][1].x < A.x ? -1 : 1;
        u.setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y + step).toFixed(1)}) scale(${flip} 1)`);
      });
      const p0 = P(easeIO(Math.min(1, q * (1 + k * 0.12))));
      tag.setAttribute('transform', `translate(${p0.x.toFixed(1)} ${(p0.y - 17).toFixed(1)})`);
      if (!bySea && q - lastDust > 0.08) { lastDust = q; const pl = P(easeIO(Math.max(0, q - 0.05))); smoke(v, { x: pl.x, y: pl.y + 1 }, 1.1, 500); }
    }, () => { g.remove(); res(); });
  });
}

// ---------- resumo da rodada ----------
function seatTerr(st) { const c = {}; st.own.forEach(o => { if (o >= 0) c[o] = (c[o] || 0) + 1; }); return c; }
export function track(v, e, lostA, lostD) {
  const I = v.imp;
  if (!I) return;
  if (!I.rec) I.rec = {};
  const R = I.rec;
  const get = s => (R[s] = R[s] || { conq: 0, kill: 0, lost: 0 });
  if (e.seat >= 0) { get(e.seat).kill += Math.max(0, lostD); get(e.seat).lost += Math.max(0, lostA); if (e.won) get(e.seat).conq++; }
  if (e.def >= 0) { get(e.def).kill += Math.max(0, lostA); get(e.def).lost += Math.max(0, lostD); }
}
export function onTurn(v, e, st, fast) {
  const I = v.imp;
  if (!I) return;
  if (e.round !== I.round) {
    const prev = I.round;
    I.round = e.round;
    if (prev >= 2 && I.rec && Object.keys(I.rec).length && !fast) recap(v, st, prev);
    I.rec = {};
    I.recSeats = seatTerr(st);
    sky(v, { ...st, round: e.round });
  }
}
function recap(v, st, round) {
  const el = $('#imp-recap');
  if (!el) return;
  const now = seatTerr({ own: v.dOwn });
  const before = v.imp.recSeats || now;
  const rows = st.order.filter(s => st.seats[s]).map(s => {
    const r = v.imp.rec[s] || { conq: 0, kill: 0, lost: 0 };
    return { s, d: (now[s] || 0) - (before[s] || 0), terr: now[s] || 0, ...r };
  }).sort((x, y) => y.d - x.d || y.kill - x.kill);
  const best = rows[0] && (rows[0].d > 0 || rows[0].kill > 0) ? rows[0].s : -1;
  el.innerHTML = `<div class="imp-rc-card"><b class="imp-rc-t">📜 Crônica da rodada ${round}</b>
    ${rows.map(r => `<div class="imp-rc-row ${r.terr ? '' : 'out'}"><i style="background:${v.color(r.s)}"></i><span class="nm">${esc(st.seats[r.s].name)}${r.s === best ? ' 👑' : ''}</span>
      <span class="d ${r.d > 0 ? 'up' : r.d < 0 ? 'down' : ''}">${r.d > 0 ? '▲ +' + r.d : r.d < 0 ? '▼ ' + r.d : '='}</span>
      <span class="k">⚔ ${r.kill}</span><span class="l">💀 ${r.lost}</span><span class="t">🏳 ${r.terr}</span></div>`).join('')}
    <small>toque para fechar</small></div>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(v.imp.recT);
  v.imp.recT = setTimeout(() => el.classList.remove('show'), 5200);
}
