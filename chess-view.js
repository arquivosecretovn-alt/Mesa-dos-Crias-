// Xadrez 3D: tabuleiro e peças modelados com Three.js, temas, animações de movimento,
// captura, roque, promoção, xeque e mate. As regras ficam no servidor.
import * as THREE from './three-lite.js';
import { openAnalysis } from './chess-analysis.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

export const CHESS_THEMES = [
  // v54: tabuleiro de torneio (casas vermelhas e grafite, filetes e coordenadas douradas, peças Staunton marfim e chocolate)
  { id: 'torneio', name: 'Torneio', light: '#c8464e', dark: '#2a2a2e', frame: '#c34650', pw: '#e2cc94', pb: '#3a2a25', r: 0.34, m: 0.05, tex: 'torneio', ow: '#3a2410', ob: '#16100e', rim: '#fff1cf', label: '#f0cc78', flat: true },
  { id: 'madeira', name: 'Madeira Clássica', light: '#dcbc8c', dark: '#8a5730', frame: '#3e2410', pw: '#fff8ea', pb: '#2a1a10', r: 0.38, m: 0.02, tex: 'wood', ow: '#2a1806', ob: '#d8b98a', rim: '#ffcf8a' },
  { id: 'marmore', name: 'Mármore', light: '#dcdcd8', dark: '#5f6c72', frame: '#22272b', pw: '#ffffff', pb: '#14181c', r: 0.16, m: 0.05, tex: 'marble', ow: '#1a1f24', ob: '#c9d3da', rim: '#cfe3ff' },
  { id: 'neon', name: 'Neon', light: '#262d58', dark: '#0d1129', frame: '#07080f', pw: '#3dd6ff', pb: '#ff3df2', r: 0.3, m: 0.2, glow: 0.65, tex: 'neon', ow: '#001a26', ob: '#2a0026', rim: '#ffffff' },
  { id: 'gelo', name: 'Gelo', light: '#e4f2fc', dark: '#86b2d3', frame: '#cfe5f5', pw: '#ffffff', pb: '#1f4568', r: 0.08, m: 0.1, glass: 0.86, tex: 'ice', ow: '#2c5a80', ob: '#e8f6ff', rim: '#bfe8ff' },
  { id: 'ouro', name: 'Ouro & Prata', light: '#efdcaa', dark: '#94702a', frame: '#1f170d', pw: '#e3e8ee', pb: '#d8ab3e', r: 0.24, m: 0.85, tex: 'gold', ow: '#1b1d22', ob: '#3a2a08', rim: '#fff1c2' },
  { id: 'esmeralda', name: 'Esmeralda', light: '#e2ebdc', dark: '#2a6e49', frame: '#12301d', pw: '#fffaf0', pb: '#161616', r: 0.35, m: 0.05, tex: 'stone', ow: '#0f2a1a', ob: '#b9e3c8', rim: '#d6ffe6' }
];

const SYM = { w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' }, b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' } };
const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const $ = s => document.querySelector(s);
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function sqPos(sq) {
  const f = sq.charCodeAt(0) - 97, r = Number(sq[1]) - 1;
  return new THREE.Vector3(f - 3.5, 0, 3.5 - r);
}

function parseFen(fen) {
  const map = {};
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      const sq = String.fromCharCode(97 + f) + (8 - i);
      map[sq] = { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? 'w' : 'b' };
      f++;
    }
  });
  return map;
}

// ---------- modelos das peças (Staunton, perfis suaves) ----------
// suaviza um perfil com Catmull-Rom para as curvas ficarem finas e elegantes
function smooth(pts, per = 5) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([Math.max(0, f(p0[0], p1[0], p2[0], p3[0])), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const lathe = (pts, seg = 48) => new THREE.LatheGeometry(smooth(pts).map(([r, y]) => new THREE.Vector2(r, y)), seg);
// base comum: disco com degrau e um anel fino
const BASE = [[0, 0], [0.37, 0], [0.385, 0.02], [0.385, 0.05], [0.35, 0.075], [0.32, 0.085], [0.32, 0.1], [0.345, 0.115], [0.33, 0.135], [0.28, 0.15]];
const geoCache = {};
const prep = g => { if (g.index) g = g.toNonIndexed(); if (!g.attributes.uv) return g; return g; };
function merged(list) {
  // junta as partes numa geometria só (1 desenho por peça)
  const gs = list.map(({ g, x = 0, y = 0, z = 0, ry = 0, rz = 0 }) => {
    let q = prep(g.clone());
    if (rz) q.rotateZ(rz);
    if (ry) q.rotateY(ry);
    q.translate(x, y, z);
    ['uv1', 'uv2'].forEach(k => q.deleteAttribute && q.attributes[k] && q.deleteAttribute(k));
    return q;
  });
  const m = THREE.mergeGeometries(gs, false);
  m.computeBoundingSphere();
  return m;
}
function knightHead() {
  const s = new THREE.Shape();
  s.moveTo(-0.2, 0);
  s.lineTo(0.2, 0);
  s.bezierCurveTo(0.19, 0.1, 0.12, 0.18, 0.14, 0.27);           // peito
  s.bezierCurveTo(0.2, 0.35, 0.31, 0.39, 0.37, 0.43);           // mandíbula
  s.bezierCurveTo(0.43, 0.46, 0.44, 0.53, 0.4, 0.57);           // focinho
  s.bezierCurveTo(0.33, 0.63, 0.23, 0.67, 0.16, 0.72);          // testa
  s.lineTo(0.15, 0.81);                                           // orelha
  s.lineTo(0.09, 0.9);
  s.lineTo(0.05, 0.79);
  s.bezierCurveTo(-0.07, 0.78, -0.19, 0.66, -0.23, 0.5);        // nuca
  s.bezierCurveTo(-0.27, 0.32, -0.26, 0.14, -0.2, 0);           // pescoço
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.035, bevelSegments: 4, curveSegments: 14 });
  g.translate(0, 0, -0.1);
  return g;
}
function knightMane() {
  // crina em dentes de serra pelas costas da cabeça
  const s = new THREE.Shape();
  const P = [[0.04, 0.8], [-0.02, 0.84], [-0.06, 0.76], [-0.12, 0.79], [-0.15, 0.69], [-0.21, 0.71], [-0.22, 0.59], [-0.28, 0.6], [-0.26, 0.47], [-0.31, 0.46], [-0.28, 0.33], [-0.32, 0.3], [-0.27, 0.18], [-0.23, 0.2], [-0.2, 0.5], [-0.05, 0.74]];
  s.moveTo(P[0][0], P[0][1]);
  P.slice(1).forEach(([x, y]) => s.lineTo(x, y));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2 });
  g.translate(0, 0, -0.045);
  return g;
}
// retorna { body, dark } — dark são os detalhes escuros (olho, fenda do bispo)
function pieceGeo(type) {
  if (geoCache[type]) return geoCache[type];
  let body, dark = null;
  const sph = (r, y, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 32, 20); g.scale(sx, sy, sz); return { g, y }; };
  if (type === 'p') {
    body = merged([{ g: lathe([...BASE, [0.22, 0.17], [0.16, 0.22], [0.115, 0.32], [0.09, 0.44], [0.17, 0.47], [0.185, 0.495], [0.1, 0.52], [0.08, 0.56], [0, 0.57]]) }, sph(0.15, 0.68)]);
  } else if (type === 'r') {
    const parts = [{ g: lathe([...BASE, [0.26, 0.17], [0.22, 0.24], [0.195, 0.4], [0.2, 0.6], [0.23, 0.66], [0.27, 0.7], [0.28, 0.72], [0.28, 0.86], [0.2, 0.86], [0.2, 0.8], [0, 0.8]]) }];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; parts.push({ g: new THREE.BoxGeometry(0.1, 0.1, 0.075), x: Math.cos(a) * 0.24, z: Math.sin(a) * 0.24, y: 0.905, ry: -a + Math.PI / 2 }); }
    body = merged(parts);
  } else if (type === 'n') {
    body = merged([{ g: lathe([...BASE, [0.27, 0.17], [0.25, 0.2], [0.27, 0.23], [0.24, 0.26], [0, 0.26]]) }, { g: knightHead(), y: 0.22 }, { g: knightMane(), y: 0.22 }]);
    dark = merged([sph(0.032, 0.22 + 0.6), sph(0.032, 0.22 + 0.6)].map((e, k) => ({ ...e, x: 0.25, z: k ? 0.122 : -0.122 })).concat([{ g: new THREE.SphereGeometry(0.022, 12, 8), x: 0.41, y: 0.22 + 0.5, z: 0.06 }, { g: new THREE.SphereGeometry(0.022, 12, 8), x: 0.41, y: 0.22 + 0.5, z: -0.06 }]));
  } else if (type === 'b') {
    body = merged([
      { g: lathe([...BASE, [0.24, 0.17], [0.16, 0.25], [0.11, 0.42], [0.09, 0.58], [0.18, 0.62], [0.19, 0.65], [0.1, 0.68], [0.09, 0.71], [0, 0.71]]) },
      { g: lathe([[0, 0.69], [0.1, 0.72], [0.15, 0.8], [0.155, 0.9], [0.13, 0.99], [0.08, 1.06], [0.03, 1.1], [0, 1.11]], 40) },
      sph(0.045, 1.15)
    ]);
    dark = merged([{ g: new THREE.BoxGeometry(0.022, 0.2, 0.34), y: 0.95, x: 0.035, rz: 0.55 }]);
  } else if (type === 'q') {
    const parts = [{ g: lathe([...BASE, [0.26, 0.17], [0.18, 0.26], [0.12, 0.5], [0.1, 0.78], [0.2, 0.82], [0.21, 0.855], [0.12, 0.88], [0.11, 0.92], [0.16, 1.04], [0.21, 1.14], [0.2, 1.17], [0.1, 1.15], [0, 1.17]]) }, sph(0.075, 1.24)];
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; parts.push({ ...sph(0.035, 1.18), x: Math.cos(a) * 0.19, z: Math.sin(a) * 0.19 }); }
    body = merged(parts);
  } else {
    body = merged([
      { g: lathe([...BASE, [0.27, 0.17], [0.19, 0.27], [0.125, 0.55], [0.11, 0.84], [0.22, 0.88], [0.23, 0.915], [0.13, 0.95], [0.12, 0.99], [0.19, 1.16], [0.17, 1.2], [0.08, 1.22], [0, 1.23]]) },
      { g: new THREE.BoxGeometry(0.06, 0.26, 0.06), y: 1.35 }, { g: new THREE.BoxGeometry(0.2, 0.06, 0.06), y: 1.39 }
    ]);
  }
  geoCache[type] = { body, dark };
  return geoCache[type];
}

// traço fino em volta da peça: casca de costas empurrada pela normal (o "contorno" dos desenhos)
function outlineMaterial(color, w) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(normal) * ${w.toFixed(4)};`); };
  return m;
}
// brilho de borda (fresnel) para a silhueta se destacar do tabuleiro
function addRim(m, color, power = 2.6, k = 0.55) {
  m.onBeforeCompile = sh => {
    sh.uniforms.rimColor = { value: new THREE.Color(color).multiplyScalar(k) };
    sh.fragmentShader = 'uniform vec3 rimColor;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n { float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), ${power.toFixed(2)}); totalEmissiveRadiance += rimColor * rimF; }`);
  };
  m.customProgramCacheKey = () => 'rim' + color + k;
  return m;
}

// veio de madeira para as peças (gerado na hora, nada para baixar)
let grainTex = null;
function pieceGrain() {
  if (grainTex) return grainTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 70; k++) {
    const x = Math.random() * 256, w = 1 + Math.random() * 3, a = 0.04 + Math.random() * 0.1;
    g.strokeStyle = `rgba(90,55,20,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) g.lineTo(x + Math.sin(y / 30 + k) * 4, y);
    g.stroke();
  }
  grainTex = new THREE.CanvasTexture(c); grainTex.colorSpace = THREE.SRGBColorSpace;
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
  return grainTex;
}
const FELT_GEO = () => new THREE.CylinderGeometry(0.25, 0.25, 0.012, 32);
const HQ = () => !document.body.classList.contains('eco') && Math.min(window.innerWidth, window.innerHeight) > 600;

// textura do tabuleiro feita na hora (veios, mármore, gelo...)
function boardTexture(t) {
  const N = 1024, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const cell = N / 8;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
    const x = f * cell, y = r * cell, darkSq = (f + r) % 2 === 1;
    g.fillStyle = darkSq ? t.dark : t.light;
    g.fillRect(x, y, cell, cell);
    g.save();
    g.beginPath(); g.rect(x, y, cell, cell); g.clip();
    if (t.tex === 'wood' || t.tex === 'stone') {
      const vert = (f + r) % 2 === 0;
      for (let k = 0; k < 26; k++) {
        g.strokeStyle = `rgba(${darkSq ? '40,20,5' : '120,80,40'},${0.05 + rnd() * 0.09})`;
        g.lineWidth = 1 + rnd() * 2.5;
        g.beginPath();
        const o = rnd() * cell, amp = 3 + rnd() * 6, ph = rnd() * 6;
        for (let q = 0; q <= cell; q += 8) {
          const a = o + Math.sin(q / 22 + ph) * amp;
          if (vert) (q ? g.lineTo(x + a, y + q) : g.moveTo(x + a, y + q)); else (q ? g.lineTo(x + q, y + a) : g.moveTo(x + q, y + a));
        }
        g.stroke();
      }
    } else if (t.tex === 'marble') {
      for (let k = 0; k < 5; k++) {
        g.strokeStyle = `rgba(${darkSq ? '230,235,240' : '90,95,105'},${0.08 + rnd() * 0.12})`;
        g.lineWidth = 0.8 + rnd() * 1.8;
        g.beginPath();
        g.moveTo(x + rnd() * cell, y);
        g.bezierCurveTo(x + rnd() * cell, y + cell * 0.3, x + rnd() * cell, y + cell * 0.7, x + rnd() * cell, y + cell);
        g.stroke();
      }
    } else if (t.tex === 'ice') {
      for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.25})`; g.fillRect(x + rnd() * cell, y + rnd() * cell, 2, 2); }
    } else if (t.tex === 'gold') {
      for (let q = 0; q < cell; q += 3) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.06})`; g.fillRect(x, y + q, cell, 1); }
    } else if (t.tex === 'torneio') {
      // acabamento acetinado: granulado bem fino
      for (let k = 0; k < 140; k++) { g.fillStyle = `rgba(${darkSq ? '255,255,255' : '0,0,0'},${rnd() * 0.035})`; g.fillRect(x + rnd() * cell, y + rnd() * cell, 2, 2); }
    } else if (t.tex === 'neon') {
      g.strokeStyle = 'rgba(61,214,255,.35)'; g.lineWidth = 2; g.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
    }
    g.restore();
  }
  // linha fina entre as casas (dourada no tabuleiro de torneio)
  g.strokeStyle = t.tex === 'torneio' ? 'rgba(240,204,120,.95)' : 'rgba(0,0,0,.12)'; g.lineWidth = t.tex === 'torneio' ? 3 : 1.5;
  if (t.tex === 'torneio') g.strokeRect(2, 2, N - 4, N - 4);
  for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo(k * cell, 0); g.lineTo(k * cell, N); g.stroke(); g.beginPath(); g.moveTo(0, k * cell); g.lineTo(N, k * cell); g.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// cor com que eu joguei a partida analisada (as cores trocam depois do fim)
function myAnColor(st) {
  const me = st.seats[st.you];
  const n = st.analysis.names;
  if (me && n.w === me.name && n.b !== me.name) return 'w';
  if (me && n.b === me.name && n.w !== me.name) return 'b';
  return me ? me.color : null;
}

export class ChessView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.ready = false;
    this.pieces = {};       // casa -> mesh
    this.anims = [];
    this.sel = null;
    this.themeId = app.settings().chess || 'madeira';
  }

  // ---------- 3D ----------
  init3d(host) {
    window.__mdcChess = this; this.__T = THREE; // ajuda nos testes automáticos
    const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFShadowMap; // o PCFSoft foi descontinuado (r182); o PCF já é suave
    R.shadowMap.autoUpdate = false;        // sombra só é recalculada quando algo se mexe
    R.toneMapping = THREE.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.0;
    R.outputColorSpace = THREE.SRGBColorSpace;
    this.R = R;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camAngle = 0; // 0 = brancas embaixo, PI = pretas embaixo
    this.camAngleNow = 0;
    // reflexos de verdade sem baixar nenhuma imagem: um "estúdio" gerado na hora
    const pmrem = new THREE.PMREMGenerator(R);
    const room = new THREE.RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    room.dispose(); pmrem.dispose();
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0x1d1d2a, 0.5);
    const dir = new THREE.DirectionalLight(0xffffff, 1.8);
    dir.position.set(4, 11, 6);
    dir.castShadow = true;
    dir.shadow.mapSize.set(HQ() ? 2048 : 1024, HQ() ? 2048 : 1024);
    Object.assign(dir.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    dir.shadow.bias = -0.0005;
    dir.shadow.normalBias = 0.025; // evita listras de "acne" de sombra no tabuleiro
    const rim = new THREE.PointLight(0xffd9a0, 14, 30); // luz física: intensidade em candela
    rim.position.set(-6, 5, -6);
    const cool = new THREE.DirectionalLight(0xbfd4ff, 0.45); // contorno frio do outro lado (dá volume)
    cool.position.set(-7, 6, 5);
    this.checkLight = new THREE.PointLight(0xff3040, 0, 4); this.checkLight.position.set(0, 0.6, 0);
    this.scene.add(hemi, dir, rim, cool, this.checkLight);
    this.trayGroup = new THREE.Group();
    this.scene.add(this.trayGroup);
    this.camOff = 0; this.camOffNow = 0; this.elev = 0.84; this.elevNow = 0.84; this.zoom = 1; this.zoomNow = 1;
    this.boardGroup = new THREE.Group();
    this.pieceGroup = new THREE.Group();
    this.markGroup = new THREE.Group();
    this.scene.add(this.boardGroup, this.pieceGroup, this.markGroup);
    host.appendChild(R.domElement);
    this.host = host;
    this.ray = new THREE.Raycaster();
    R.domElement.style.touchAction = 'none';
    R.domElement.addEventListener('pointerdown', e => this.onDown(e));
    R.domElement.addEventListener('pointermove', e => this.onMove(e));
    window.addEventListener('pointerup', e => this.onUp(e));
    R.domElement.addEventListener('wheel', e => { e.preventDefault(); this.zoom = Math.max(0.72, Math.min(1.3, this.zoom * (e.deltaY > 0 ? 1.07 : 0.93))); this.dirty = true; }, { passive: false });
    R.domElement.addEventListener('dblclick', () => { this.camOff = 0; this.elev = 0.84; this.zoom = 1; this.dirty = true; });
    R.domElement.addEventListener('contextmenu', e => e.preventDefault());
    this.buildBoard();
    this.ready = true;
    this.dirty = true;
    this.lastDraw = 0;
    this.loop = this.loop.bind(this);
    R.setAnimationLoop(this.loop);
  }

  theme() { return CHESS_THEMES.find(t => t.id === this.themeId) || CHESS_THEMES[0]; }

  setTheme(id) {
    if (id === this.themeId) return;
    this.themeId = id;
    if (!this.ready) return;
    this.buildBoard();
    this.mats = null;
    Object.values(this.pieces).forEach(m => this.disposePiece(m));
    this.pieces = {};
    if (this.st) this.reconcile(this.st.fen, false);
  }

  pieceMat(color) {
    const t = this.theme();
    if (!this.mats) {
      const mk = c => {
        const col = new THREE.Color(c === 'w' ? t.pw : t.pb);
        const m = new THREE.MeshPhysicalMaterial({ color: col, roughness: t.r, metalness: t.m,
          clearcoat: t.flat ? (c === 'w' ? 0.35 : 0.25) : t.m > 0.5 || t.glass ? 0.2 : c === 'w' ? 0.6 : 0.3, clearcoatRoughness: c === 'w' ? 0.22 : 0.35, sheen: t.tex === 'wood' && c === 'w' ? 0.3 : 0, sheenColor: new THREE.Color('#fff1d6') });
        if (t.tex === 'wood') { m.map = pieceGrain(); m.roughness = Math.max(0.28, t.r - 0.06); }
        if (t.glow) { m.emissive = col.clone(); m.emissiveIntensity = t.glow; }
        if (t.glass) { m.transparent = true; m.opacity = t.glass; }
        return addRim(m, t.rim || '#ffffff', c === 'w' ? 3.4 : 2.6, c === 'w' ? 0.16 : 0.42);
      };
      this.mats = {
        w: mk('w'), b: mk('b'),
        dark: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }),
        ow: outlineMaterial(t.ow || '#000000', 0.008), ob: outlineMaterial(t.ob || '#ffffff', 0.007),
        felt: new THREE.MeshStandardMaterial({ color: '#173d26', roughness: 1 })
      };
    }
    return this.mats[color];
  }

  buildBoard() {
    this.dirty = true;
    const t = this.theme();
    const G = this.boardGroup;
    while (G.children.length) { const c = G.children.pop(); c.geometry && c.geometry.dispose(); }
    this.squares = {};
    // moldura chanfrada (forma com furo, extrudada) com letras e números
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1024;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = t.frame;
    ctx.fillRect(0, 0, 1024, 1024);
    const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
    grad.addColorStop(0, 'rgba(255,255,255,.14)'); grad.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1024, 1024);
    if (t.flat) { ctx.fillStyle = t.frame; ctx.fillRect(0, 0, 1024, 1024); const g2 = ctx.createLinearGradient(0, 0, 0, 1024); g2.addColorStop(0, 'rgba(255,255,255,.06)'); g2.addColorStop(1, 'rgba(0,0,0,.12)'); ctx.fillStyle = g2; ctx.fillRect(0, 0, 1024, 1024); }
    if (t.tex === 'wood' || t.tex === 'stone') {
      for (let k = 0; k < 160; k++) { ctx.strokeStyle = `rgba(0,0,0,${Math.random() * 0.12})`; ctx.lineWidth = 1 + Math.random() * 2; const y = Math.random() * 1024; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(300, y + 8, 700, y - 8, 1024, y + 4); ctx.stroke(); }
    }
    ctx.fillStyle = t.label || 'rgba(255,255,255,.7)';
    ctx.font = t.flat ? '600 40px Outfit, sans-serif' : '700 30px Outfit, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cell = 1024 / 9.6, off = (1024 - cell * 8) / 2;
    for (let k = 0; k < 8; k++) {
      const L = String.fromCharCode(97 + k), N = String(8 - k);
      ctx.fillText(L, off + cell * (k + 0.5), 1024 - off / 2);
      ctx.fillText(L, off + cell * (k + 0.5), off / 2);
      ctx.fillText(N, off / 2, off + cell * (k + 0.5));
      ctx.fillText(N, 1024 - off / 2, off + cell * (k + 0.5));
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.repeat.set(1 / 9.6, 1 / 9.6);
    tex.offset.set(0.5, 0.5);
    const frameMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: tex, roughness: t.flat ? 0.55 : 0.42, metalness: t.m * 0.6, clearcoat: t.flat ? 0.15 : 0.6, clearcoatRoughness: 0.35 });
    const sideMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(t.frame).multiplyScalar(0.75), roughness: 0.5, metalness: t.m * 0.5 });
    const R = 4.8, rr = 0.35;
    const outer = new THREE.Shape();
    outer.moveTo(-R + rr, -R); outer.lineTo(R - rr, -R); outer.quadraticCurveTo(R, -R, R, -R + rr); outer.lineTo(R, R - rr); outer.quadraticCurveTo(R, R, R - rr, R);
    outer.lineTo(-R + rr, R); outer.quadraticCurveTo(-R, R, -R, R - rr); outer.lineTo(-R, -R + rr); outer.quadraticCurveTo(-R, -R, -R + rr, -R);
    const hole = new THREE.Path();
    hole.moveTo(-4.12, -4.12); hole.lineTo(-4.12, 4.12); hole.lineTo(4.12, 4.12); hole.lineTo(4.12, -4.12); hole.lineTo(-4.12, -4.12);
    outer.holes.push(hole);
    const fg = new THREE.ExtrudeGeometry(outer, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 4, curveSegments: 6 });
    fg.rotateX(-Math.PI / 2);
    const frame = new THREE.Mesh(fg, [frameMat, sideMat]);
    frame.position.y = -0.33;
    frame.receiveShadow = true;
    G.add(frame);
    // filete dourado entre a moldura e as casas
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(8.16, 0.07, 8.16), new THREE.MeshStandardMaterial({ color: '#d8b25a', metalness: 0.9, roughness: 0.3 }));
    inlay.position.y = -0.05; // topo 1,5 mm abaixo das casas (sem briga de profundidade)
    G.add(inlay);
    // casas: um plano só com textura (1 desenho em vez de 64)
    const sqMat = new THREE.MeshPhysicalMaterial({ map: boardTexture(t), roughness: Math.min(0.75, t.r + 0.12), metalness: t.m * 0.3, clearcoat: t.tex === 'wood' || t.tex === 'marble' ? 0.25 : 0.1, clearcoatRoughness: 0.45 });
    if (t.glow) { sqMat.emissive = new THREE.Color('#3dd6ff'); sqMat.emissiveIntensity = 0.06; }
    const top = new THREE.Mesh(new THREE.BoxGeometry(8, 0.1, 8), [sqMat, sqMat, sqMat, sqMat, sqMat, sqMat]);
    top.geometry.groups.forEach((gr, k) => { if (k !== 2) gr.materialIndex = 0; });
    top.position.y = -0.05;
    top.receiveShadow = true;
    G.add(top);
    this.boardTop = top;
    // sombra suave embaixo do tabuleiro (assenta na "mesa")
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const sg = sc.getContext('2d'); const rg = sg.createRadialGradient(64, 64, 10, 64, 64, 64);
    rg.addColorStop(0, 'rgba(0,0,0,.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = rg; sg.fillRect(0, 0, 128, 128);
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = -0.72;
    G.add(blob);
  }

  makePiece(type, color) {
    const g = new THREE.Group();
    const { body, dark } = pieceGeo(type);
    const m = new THREE.Mesh(body, this.pieceMat(color));
    m.castShadow = true;
    m.receiveShadow = true;
    const ol = new THREE.Mesh(body, this.pieceMat(color === 'w' ? 'ow' : 'ob'));
    g.add(ol, m);
    if (dark) { const d = new THREE.Mesh(dark, this.pieceMat('dark')); g.add(d); }
    this.feltGeo = this.feltGeo || FELT_GEO();
    const felt = new THREE.Mesh(this.feltGeo, this.pieceMat('felt')); felt.position.y = 0.006; g.add(felt);
    // cavalo de perfil (fácil de reconhecer), olhando para o lado de dentro do tabuleiro
    if (type === 'n') g.children.forEach(c => { c.rotation.y = color === 'w' ? Math.PI - 0.35 : -0.35; });
    g.userData = { type, color };
    g.scale.setScalar(0.92);
    return g;
  }

  disposePiece(m) { this.pieceGroup.remove(m); }

  reconcile(fen, animateNew = true) {
    this.dirty = true;
    const want = parseFen(fen);
    this.inflight = this.inflight || {};
    // tira o que sobrou
    Object.keys(this.pieces).forEach(sq => {
      const m = this.pieces[sq], w = want[sq];
      if (!w || w.type !== m.userData.type || w.color !== m.userData.color) { this.disposePiece(m); delete this.pieces[sq]; }
    });
    // coloca o que falta (peças que ainda estão voando para a casa contam como presentes)
    Object.entries(want).forEach(([sq, w]) => {
      if (this.pieces[sq]) { const p = sqPos(sq); this.pieces[sq].position.set(p.x, 0, p.z); this.pieces[sq].rotation.set(0, 0, 0); return; }
      const fl = this.inflight[sq];
      if (fl && fl.userData.type === w.type && fl.userData.color === w.color) return;
      const m = this.makePiece(w.type, w.color);
      const p = sqPos(sq);
      m.position.set(p.x, 0, p.z);
      m.userData.sq = sq;
      this.pieceGroup.add(m);
      this.pieces[sq] = m;
      if (animateNew) {
        m.position.y = 3;
        const d = Math.random() * 300;
        this.tween(500, t => { m.position.y = 3 * (1 - ease(t)) + Math.sin(t * Math.PI) * 0.1; }, d);
      }
    });
    Object.entries(this.pieces).forEach(([sq, m]) => { m.userData.sq = sq; });
    this.sweepOrphans();
  }

  // segurança contra peças duplicadas: qualquer modelo que não esteja numa casa, voando ou sendo capturado sai da cena
  sweepOrphans() {
    const keep = new Set([...Object.values(this.pieces), ...Object.values(this.inflight || {})]);
    [...this.pieceGroup.children].forEach(m => { if (!keep.has(m) && !m.userData.dying) this.pieceGroup.remove(m); });
  }

  // a peça chegou na casa: entra no mapa (e se já houver outra lá, a de agora vale)
  land(m, sq) {
    if (this.inflight && this.inflight[sq] === m) delete this.inflight[sq];
    const prev = this.pieces[sq];
    if (prev && prev !== m) this.disposePiece(prev);
    this.pieces[sq] = m;
    m.userData.sq = sq;
  }

  tween(dur, fn, delay = 0, done) {
    const spd = this.S.spd;
    this.anims.push({ t0: performance.now() + delay * spd, dur: dur * spd, fn, done });
  }

  loop(now) {
    now = now || performance.now();
    if (!this.active) return;
    const moving = this.anims.length > 0;
    this.anims = this.anims.filter(a => {
      if (now < a.t0) return true;
      const t = Math.min(1, (now - a.t0) / a.dur);
      a.fn(t);
      if (t >= 1) { a.done && a.done(); return false; }
      return true;
    });
    // câmera gira suave quando as cores trocam
    const d = this.camAngle - this.camAngleNow;
    if (Math.abs(d) > 0.001) this.camAngleNow += d * 0.08;
    const dU = (this.camOff - this.camOffNow) + (this.elev - this.elevNow) + (this.zoom - this.zoomNow);
    if (Math.abs(dU) > 0.0005) { this.camOffNow += (this.camOff - this.camOffNow) * 0.2; this.elevNow += (this.elev - this.elevNow) * 0.2; this.zoomNow += (this.zoom - this.zoomNow) * 0.2; this.dirty = true; }
    if (this.checkSqNow) this.checkLight.intensity = 2.2 + Math.sin(now / 160) * 1.4;
    this.placeCamera();
    if (this.checkMark) this.checkMark.material.opacity = 0.35 + Math.sin(now / 180) * 0.2;
    if (this.selMesh) this.selMesh.position.y = 0.28 + Math.sin(now / 220) * 0.05;
    // só desenha quando algo muda (economiza bateria no celular); de vez em quando redesenha por garantia
    const need = moving || this.dirty || Math.abs(d) > 0.001 || this.checkMark || this.selMesh || this.dragging || now - this.lastDraw > 600;
    if (need) {
      if (moving || this.dirty || this.selMesh || this.dragging) this.R.shadowMap.needsUpdate = true;
      this.R.render(this.scene, this.cam);
      this.dirty = false;
      this.lastDraw = now;
    }
    this.tickClocks();
  }

  resize() {
    if (!this.ready) return;
    this.dirty = true;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.R.setSize(w, h, false);
    this.R.domElement.style.width = w + 'px';
    this.R.domElement.style.height = h + 'px';
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    const tanV = Math.tan((this.cam.fov / 2) * Math.PI / 180);
    this.wide = this.cam.aspect > 1.15; // tela larga: cabe a bandeja das capturadas dos lados
    const Dh = (this.wide ? 5.95 : 5.3) / (this.cam.aspect * tanV);
    const Dv = 5.0 / tanV;
    this.camDist = Math.max(Dh, Dv);
    if (this.st) this.syncTray();
  }

  placeCamera() {
    const a = this.camAngleNow + (this.camOffNow || 0), D = (this.camDist || 14) * (this.zoomNow || 1);
    const elev = this.elevNow || 0.92; // ~53 graus (o jogador pode girar e inclinar arrastando fora do tabuleiro)
    this.cam.position.set(Math.sin(a) * Math.cos(elev) * D, Math.sin(elev) * D, Math.cos(a) * Math.cos(elev) * D);
    this.cam.lookAt(this.camTarget.x, -0.3, this.camTarget.z + Math.cos(a) * 0.4);
  }

  // ---------- marcações ----------
  clearMarks() {
    this.dirty = true;
    while (this.markGroup.children.length) this.markGroup.remove(this.markGroup.children[0]);
    this.checkMark = null;
  }

  mark(sq, color, opacity, kind = 'square') {
    const p = sqPos(sq);
    let m;
    if (kind === 'dot') m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    else if (kind === 'ring') { m = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity })); m.rotation.x = Math.PI / 2; }
    else { m = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.rotation.x = -Math.PI / 2; }
    m.position.set(p.x, 0.012, p.z);
    this.markGroup.add(m);
    this.dirty = true;
    return m;
  }

  drawMarks() {
    if (!this.ready || !this.st) return;
    const st = this.st;
    this.clearMarks();
    if (st.lastMove) { this.mark(st.lastMove.from, 0xf6c453, 0.32); this.mark(st.lastMove.to, 0xf6c453, 0.42); }
    if (st.checkSq) this.checkMark = this.mark(st.checkSq, 0xff2a3d, 0.5);
    this.checkSqNow = st.checkSq || null;
    if (st.checkSq) { const p = sqPos(st.checkSq); this.checkLight.position.set(p.x, 0.7, p.z); } else this.checkLight.intensity = 0;
    if (this.sel) {
      this.mark(this.sel, 0x36d399, 0.5);
      const targets = st.legal.filter(m => m.from === this.sel);
      const seen = new Set();
      targets.forEach(m => {
        if (seen.has(m.to)) return;
        seen.add(m.to);
        if (this.pieces[m.to]) this.mark(m.to, 0x36d399, 0.85, 'ring');
        else this.mark(m.to, 0x36d399, 0.75, 'dot');
      });
    }
  }

  // ---------- interação ----------
  // o que está embaixo do ponteiro: casa (com ou sem peça) e o ponto no plano do tabuleiro
  pick(e, y = 0) {
    const r = this.R.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.cam);
    const hit = new THREE.Vector3();
    const ok = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), hit);
    let sq = null;
    if (ok) { const f = Math.floor(hit.x + 4), rk = Math.floor(4 - hit.z); if (f >= 0 && f < 8 && rk >= 0 && rk < 8) sq = String.fromCharCode(97 + f) + (rk + 1); }
    return { sq, pt: ok ? hit : null };
  }
  onDown(e) {
    if (!this.ready || this.app.game() !== 'chess') return;
    const before = this.sel;
    const sq = this.onPointer(e);
    const p = sq ? this.pieces[sq] : null;
    if (p && this.st && this.st.myTurn && p.userData.color === this.st.myColor && e.button === 0) {
      // segurou uma peça sua: pode arrastar até a casa
      this.drag = { sq, mesh: p, x0: e.clientX, y0: e.clientY, was: before };
      try { this.R.domElement.setPointerCapture(e.pointerId); } catch { /* */ }
    } else if (!sq || e.button === 2) {
      // fora do tabuleiro (ou botão direito): gira e inclina a câmera
      this.orbit = { x0: e.clientX, y0: e.clientY, a0: this.camOff, e0: this.elev };
      try { this.R.domElement.setPointerCapture(e.pointerId); } catch { /* */ }
    }
  }
  onMove(e) {
    if (!this.ready) return;
    if (this.orbit) {
      this.camOff = Math.max(-0.9, Math.min(0.9, this.orbit.a0 - (e.clientX - this.orbit.x0) * 0.006));
      this.elev = Math.max(0.5, Math.min(1.38, this.orbit.e0 + (e.clientY - this.orbit.y0) * 0.004));
      this.dirty = true; return;
    }
    const D = this.drag;
    if (D) {
      if (!this.dragging && Math.hypot(e.clientX - D.x0, e.clientY - D.y0) > 7) { this.dragging = true; this.selMesh = null; this.R.domElement.style.cursor = 'grabbing'; }
      if (this.dragging) {
        const { pt } = this.pick(e, 0.55), { sq } = this.pick(e);
        if (pt) D.mesh.position.set(pt.x, 0.55, pt.z);
        if (sq !== D.over) { D.over = sq; if (this.hoverMark) { this.markGroup.remove(this.hoverMark); this.hoverMark = null; }
          if (sq && this.st.legal.some(m => m.from === D.sq && m.to === sq)) this.hoverMark = this.mark(sq, 0x36d399, 0.55); }
        this.dirty = true;
      }
      return;
    }
    // mouse passando por cima: a peça que dá para mexer levanta um pouquinho
    if (e.pointerType !== 'mouse' || !this.st) return;
    const { sq } = this.pick(e);
    const p = sq ? this.pieces[sq] : null;
    const can = p && this.st.myTurn && p.userData.color === this.st.myColor;
    const tgt = this.sel && sq && this.st.legal.some(m => m.from === this.sel && m.to === sq);
    this.R.domElement.style.cursor = can ? 'grab' : tgt ? 'pointer' : sq ? 'default' : 'move';
    const h = can && p !== this.selMesh ? p : null;
    if (h !== this.hover) {
      if (this.hover && this.hover !== this.selMesh && !this.hover.userData.dying) { const m = this.hover; const y0 = m.position.y; this.tween(120, t => { m.position.y = y0 * (1 - t); }); }
      this.hover = h;
      if (h) { const y0 = h.position.y; this.tween(120, t => { h.position.y = y0 + (0.1 - y0) * t; }); }
    }
  }
  onUp(e) {
    if (this.orbit) { this.orbit = null; return; }
    const D = this.drag;
    if (!D) return;
    this.drag = null;
    if (this.hoverMark) { this.markGroup.remove(this.hoverMark); this.hoverMark = null; }
    if (!this.dragging) return;
    this.dragging = false;
    this.R.domElement.style.cursor = '';
    const { sq } = this.pick(e);
    const home = sqPos(D.sq);
    if (sq && sq !== D.sq && this.st && this.st.legal.some(m => m.from === D.sq && m.to === sq)) {
      // solta na casa: a peça já pousa ali enquanto o servidor confirma
      const a = D.mesh.position.clone(), b = sqPos(sq);
      this.tween(110, t => { D.mesh.position.set(a.x + (b.x - a.x) * t, a.y * (1 - t), a.z + (b.z - a.z) * t); });
      this.sel = D.sq;
      this.tryMove(D.sq, sq);
      return;
    }
    // casa inválida: volta para o lugar
    const a = D.mesh.position.clone();
    this.tween(220, t => { const k = ease(t); D.mesh.position.set(a.x + (home.x - a.x) * k, a.y * (1 - k) + Math.sin(Math.PI * t) * 0.15, a.z + (home.z - a.z) * k); }, 0, () => { if (this.sel === D.sq) this.selMesh = D.mesh; });
    if (sq && sq !== D.sq) { this.app.toast('Lance inválido'); play('click'); }
  }
  onPointer(e) {
    const st = this.st;
    if (!st || !this.ready || this.app.game() !== 'chess') return null;
    const r = this.R.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.cam);
    const hits = this.ray.intersectObjects(this.pieceGroup.children, true);
    let sq = null;
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.sq) o = o.parent;
      if (o && !o.userData.dying) { sq = o.userData.sq; break; }
    }
    if (!sq) {
      // casa vazia: ponto onde o raio cruza o plano do tabuleiro
      const hit = new THREE.Vector3();
      if (this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) {
        const f = Math.floor(hit.x + 4), r = Math.floor(4 - hit.z);
        if (f >= 0 && f < 8 && r >= 0 && r < 8) sq = String.fromCharCode(97 + f) + (r + 1);
      }
    }
    if (!sq) { this.select(null); return null; }
    if (!st.myTurn) {
      const p = this.pieces[sq];
      if (p && st.myColor && p.userData.color === st.myColor) this.app.toast('Espere a sua vez ⏳');
      return sq;
    }
    if (this.sel && st.legal.some(m => m.from === this.sel && m.to === sq)) { this.tryMove(this.sel, sq); return null; }
    const p = this.pieces[sq];
    if (p && p.userData.color === st.myColor) { this.select(sq); play('click'); return sq; }
    this.select(null);
    return sq;
  }

  select(sq) {
    if (this.selMesh) { const m = this.selMesh; this.tween(160, t => { m.position.y = m.position.y * (1 - t); }); }
    this.sel = sq;
    this.selMesh = sq ? this.pieces[sq] : null;
    this.drawMarks();
  }

  tryMove(from, to) {
    const promos = this.st.legal.filter(m => m.from === from && m.to === to && m.promotion);
    if (promos.length) { this.askPromotion(from, to); return; }
    this.send(from, to);
  }

  askPromotion(from, to) {
    const c = this.st.myColor;
    const box = $('#promo');
    box.innerHTML = `<div class="promo-box"><h4>Promover para</h4><div>${['q', 'r', 'b', 'n'].map(p => `<button data-p="${p}">${SYM[c][p]}</button>`).join('')}</div></div>`;
    box.classList.add('show');
    box.onclick = e => {
      const b = e.target.closest('[data-p]');
      box.classList.remove('show');
      if (b) this.send(from, to, b.dataset.p); else if (this.st) this.reconcile(this.st.fen, false);
    };
  }

  send(from, to, promotion) {
    this.select(null);
    if (this.app.settings().vibrate) vibrate(12);
    this.app.emit('table:action', { type: 'move', from, to, promotion }).then(r => { if (r.error) { this.app.toast(r.error, true); if (this.st) this.reconcile(this.st.fen, false); } });
  }

  // ---------- animações dos lances ----------
  animateMove(e, fen) {
    const mover = this.pieces[e.from];
    if (!mover) { this.reconcile(fen); return; }
    this.inflight = this.inflight || {};
    delete this.pieces[e.from];
    this.inflight[e.to] = mover;
    let capSq = e.captured ? e.to : null;
    if (e.flags && e.flags.includes('e')) capSq = e.to[0] + e.from[1];
    const victim = capSq ? this.pieces[capSq] : null;
    if (victim) { delete this.pieces[capSq]; victim.userData.dying = true; }
    const a = mover.position.clone(), b = sqPos(e.to);
    const hop = mover.userData.type === 'n' ? 1.3 : victim ? 0.8 : 0.45;
    const dur = 460 + a.distanceTo(b) * 30;
    this.tween(dur, t => {
      const k = ease(t);
      mover.position.set(a.x + (b.x - a.x) * k, Math.sin(Math.PI * t) * hop, a.z + (b.z - a.z) * k);
      mover.rotation.z = Math.sin(Math.PI * t) * 0.12 * (b.x > a.x ? -1 : 1);
    }, 0, () => {
      mover.rotation.z = 0;
      this.land(mover, e.to);
      this.tween(160, t => { const s = 0.92 * (1 + Math.sin(Math.PI * t) * 0.06); mover.scale.set(0.92, s, 0.92); });
      play(victim ? 'slam' : 'check');
      if (e.promotion) this.promoteAnim(mover, e.promotion, e.color, e.to);
      if (!e.promotion) setTimeout(() => this.finishMove(e, fen), 200);
    });
    if (victim) {
      // a peça capturada é arremessada para fora do tabuleiro girando
      const side = victim.userData.color === 'w' ? 1 : -1;
      const v0 = victim.position.clone();
      const slot = this.wide ? this.traySlot(victim.userData.color, (this.trayCount(victim.userData.color) || 0)) : null;
      const out = slot ? slot.pos : new THREE.Vector3(side * 6.5, -1.5, v0.z * 0.6 + (Math.random() - 0.5) * 2);
      const s1 = slot ? 0.62 : 0.28;
      this.tween(slot ? 820 : 700, t => {
        const k = ease(t);
        victim.position.set(v0.x + (out.x - v0.x) * k, v0.y + (out.y - v0.y) * k + Math.sin(Math.PI * t) * 2.0, v0.z + (out.z - v0.z) * k);
        victim.rotation.x = slot ? Math.sin(Math.PI * t) * 2.4 : t * 5; victim.rotation.z = (slot ? Math.sin(Math.PI * t) : t * 3) * side;
        victim.scale.setScalar(0.92 + (s1 - 0.92) * k);
      }, dur * 0.55, () => { this.pieceGroup.remove(victim); this.syncTray(); });
    }
    // roque: a torre também anda
    if (e.flags && (e.flags.includes('k') || e.flags.includes('q'))) {
      const rank = e.from[1];
      const rf = e.flags.includes('k') ? 'h' + rank : 'a' + rank, rt = e.flags.includes('k') ? 'f' + rank : 'd' + rank;
      const rook = this.pieces[rf];
      if (rook) {
        delete this.pieces[rf];
        this.inflight[rt] = rook;
        const ra = rook.position.clone(), rb = sqPos(rt);
        this.tween(420, t => { const k = ease(t); rook.position.set(ra.x + (rb.x - ra.x) * k, Math.sin(Math.PI * t) * 0.9, ra.z); }, dur * 0.6, () => this.land(rook, rt));
      }
    }
  }

  trayCount(color) { return (this.tray && this.tray[color] ? this.tray[color].length : 0); }
  traySlot(color, k) {
    // peças brancas capturadas ficam à direita das brancas; pretas, do outro lado
    const side = color === 'w' ? 1 : -1;
    const col = Math.floor(k / 8), row = k % 8;
    return { pos: new THREE.Vector3(side * (5.45 + col * 0.62), -0.72 + 0.02, side * (-3.6 + row * 0.95) * -1) };
  }
  syncTray() {
    if (!this.trayGroup || !this.st) return;
    const want = { w: [], b: [] };
    if (this.wide) {
      const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
      Object.values(parseFen(this.st.fen)).forEach(p => { if (have[p.color][p.type] !== undefined) have[p.color][p.type]++; });
      for (const c of ['w', 'b']) ['q', 'r', 'b', 'n', 'p'].forEach(t => { for (let k = 0; k < Math.max(0, START_COUNT[t] - have[c][t]); k++) want[c].push(t); });
    }
    this.tray = this.tray || { w: [], b: [] };
    for (const c of ['w', 'b']) {
      const sig = want[c].join('');
      if (this.tray[c].sig === sig) continue;
      this.tray[c].forEach(m => this.trayGroup.remove(m));
      this.tray[c] = want[c].map((t, k) => { const m = this.makePiece(t, c); m.scale.setScalar(0.62); m.position.copy(this.traySlot(c, k).pos); m.traverse(o => { o.castShadow = false; }); this.trayGroup.add(m); return m; });
      this.tray[c].sig = sig;
    }
    this.dirty = true;
  }

  promoteAnim(pawn, type, color, sq) {
    pawn.userData.dying = true;
    this.tween(300, t => pawn.scale.setScalar(0.92 * (1 - t)), 0, () => {
      this.pieceGroup.remove(pawn);
      if (this.pieces[sq] === pawn) delete this.pieces[sq];
      const q = this.makePiece(type, color);
      const p = sqPos(sq);
      q.position.set(p.x, 0, p.z);
      q.userData.sq = sq;
      this.pieceGroup.add(q);
      this.pieces[sq] = q;
      this.tween(420, t => { const s = 0.92 * (t < 0.7 ? t / 0.7 * 1.25 : 1.25 - (t - 0.7) / 0.3 * 0.25); q.scale.setScalar(s); q.rotation.y = (1 - t) * 6; });
      play('win');
      this.S.pop(this.screenOf(sq), 'Promoção! ✨', 'gold');
      setTimeout(() => this.finishMove({}, this.st.fen), 500);
    });
  }

  finishMove(e, fen) {
    this.reconcile(fen, false);
    this.syncTray();
    this.drawMarks();
  }

  screenOf(sq) {
    const p = sqPos(sq).clone();
    p.y = 1.2;
    p.project(this.cam);
    const r = this.host.getBoundingClientRect(), s = this.S.stage.getBoundingClientRect();
    return { x: (p.x + 1) / 2 * r.width + r.left - s.left, y: (1 - p.y) / 2 * r.height + r.top - s.top };
  }

  kingTopple(color) {
    const sq = Object.keys(this.pieces).find(k => this.pieces[k].userData.type === 'k' && this.pieces[k].userData.color === color);
    if (!sq) return;
    const k = this.pieces[sq];
    const dirx = Math.random() > 0.5 ? 1 : -1;
    this.tween(900, t => { const e = ease(t); k.rotation.z = dirx * e * (Math.PI / 2 - 0.15); k.position.y = Math.sin(e * Math.PI / 2) * 0.32; }, 500);
  }

  // ---------- estado ----------
  mount(st) {
    document.getElementById('game-layer').innerHTML = `
      <div class="chess3d" id="chess3d"></div>
      <div class="chess-bar top" id="cb-top"></div>
      <div class="chess-bar bottom" id="cb-bot"></div>
      <div class="chess-moves" id="chess-moves"></div>
      <div class="promo" id="promo"></div>`;
    document.getElementById('hud').innerHTML = '';
    document.getElementById('hand').innerHTML = '';
    const host = document.getElementById('chess3d');
    if (!this.ready) this.init3d(host);
    else host.appendChild(this.R.domElement);
    this.host = host;
    this.pieces = {};
    while (this.pieceGroup.children.length) this.pieceGroup.remove(this.pieceGroup.children[0]);
    this.sel = null; this.selMesh = null;
    this.lastSeq = Math.max(0, ...st.ev.map(e => e.seq));
    this.S.onLayout = () => this.resize();
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.camAngle = this.camAngleNow = st.myColor === 'b' ? Math.PI : 0;
    this.reconcile(st.fen, true);
    if (this.tray) { ['w', 'b'].forEach(c => this.tray[c].forEach(m => this.trayGroup.remove(m))); this.tray = null; }
    this.syncTray();
    play('shuffle');
  }

  update(st) {
    const prev = this.st;
    this.st = st;
    this.active = true;
    this.dirty = true;
    const S = this.S;
    const rebuilt = S.configure({ key: 'chess:' + st.id, n: 2, you: st.you, handSpace: 0, kind: 'chess' });
    if (rebuilt || !prev || prev.id !== st.id) { this.mount(st); this.renderUi(st); this.drawMarks(); return; }
    const wantAngle = st.myColor === 'b' ? Math.PI : 0;
    if (Math.abs(this.camAngle - wantAngle) > 0.01) this.camAngle = wantAngle;
    const evs = st.ev.filter(e => e.seq > this.lastSeq);
    this.lastSeq = Math.max(this.lastSeq, ...st.ev.map(e => e.seq));
    let moved = false;
    evs.forEach(e => {
      if (e.type === 'start') { [...this.pieceGroup.children].forEach(m => this.pieceGroup.remove(m)); this.pieces = {}; this.inflight = {}; this.reconcile(st.fen, true); play('shuffle'); this.hideResult(); }
      if (e.type === 'move') {
        moved = true;
        this.animateMove(e, st.fen);
        if (e.check && !e.mate) S.later(S.ms(500), () => { S.pop(this.screenOf(e.to), 'Xeque!', 'red big-ish'); play('allin'); });
      }
      if (e.type === 'drawOffer' && e.seat !== st.you) { this.app.toast('🤝 Seu adversário propôs empate'); play('pop'); }
      if (e.type === 'drawDecline' && e.seat !== st.you) this.app.toast('Empate recusado');
      if (e.type === 'end') {
        if (e.mate) { const loser = st.seats[1 - e.winner] ? st.seats[1 - e.winner].color : null; if (loser) this.kingTopple(loser); }
        S.later(S.ms(e.mate ? 1500 : 400), () => this.showResult(this.st));
      }
    });
    if (!moved && !evs.some(e => e.type === 'start')) { this.reconcile(st.fen, false); this.syncTray(); }
    if (evs.some(e => e.type === 'start')) this.syncTray();
    if (this.sel && !st.myTurn) this.select(null);
    if (prev && !prev.myTurn && st.myTurn && st.phase === 'playing') { play('turn'); if (this.app.settings().vibrate) vibrate([20, 40, 20]); }
    this.renderUi(st);
    if (!moved) this.drawMarks();
    if (st.phase !== 'ended') this.hideResult();
  }

  capturedBy(color) {
    // peças que `color` capturou = peças do adversário que sumiram
    const opp = color === 'w' ? 'b' : 'w';
    const have = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    Object.values(parseFen(this.st.fen)).forEach(p => { if (p.color === opp && have[p.type] !== undefined) have[p.type]++; });
    const out = [];
    let pts = 0;
    ['q', 'r', 'b', 'n', 'p'].forEach(t => { const n = Math.max(0, START_COUNT[t] - have[t]); for (let k = 0; k < n; k++) { out.push(SYM[opp][t]); pts += VAL[t]; } });
    return { list: out, pts };
  }

  renderUi(st) {
    const me = st.you >= 0 ? st.you : null;
    const bottomSeat = me != null ? me : st.white;
    const topSeat = 1 - bottomSeat;
    const bar = (seat, el) => {
      const p = st.seats[seat];
      const color = p ? p.color : (seat === st.white ? 'w' : 'b');
      const cap = this.capturedBy(color), capOpp = this.capturedBy(color === 'w' ? 'b' : 'w');
      const adv = cap.pts - capOpp.pts;
      const turn = st.phase === 'playing' && st.turn === color;
      el.className = `chess-bar ${el.id === 'cb-top' ? 'top' : 'bottom'}${turn ? ' turn' : ''}`;
      el.dataset.color = color;
      el.innerHTML = p
        ? `<span class="cb-av">${avatarHTML(p.name, p.photo)}<i class="cb-dot ${color}"></i></span>
           <div class="cb-info"><b>${esc(p.name)}${seat === st.you ? ' (você)' : ''}</b><span class="cb-cap">${cap.list.join('')}${adv > 0 ? ` <em>+${adv}</em>` : ''}</span></div>
           <span class="cb-clock" id="clk-${color}"></span>`
        : `<button class="cb-sit" data-seat="${seat}">${st.you === -1 ? `＋ Sentar de ${color === 'w' ? 'brancas' : 'pretas'}` : 'Esperando adversário…'}</button>`;
    };
    bar(bottomSeat, $('#cb-bot'));
    bar(topSeat, $('#cb-top'));
    $('#game-layer').querySelectorAll('.cb-sit').forEach(b => { b.onclick = () => { if (st.you === -1) this.app.emit('table:sit', { seat: Number(b.dataset.seat) }).then(r => r.error && this.app.toast(r.error, true)); }; });
    // lista de lances
    const mv = $('#chess-moves');
    const h = st.history;
    let html = '';
    for (let k = 0; k < h.length; k += 2) html += `<span><i>${Math.floor((k + (st.historyStart || 0)) / 2) + 1}.</i>${esc(h[k])} ${h[k + 1] ? esc(h[k + 1]) : ''}</span>`;
    mv.innerHTML = html;
    mv.scrollLeft = mv.scrollWidth;
    // assentos invisíveis (para as reações saírem da foto certa)
    this.S.seatPos = [0, 1].map(i => {
      const el = i === bottomSeat ? $('#cb-bot .cb-av') : $('#cb-top .cb-av');
      return el ? this.S.rel(el) : { x: 0, y: 0 };
    });
    this.clockAt = performance.now();
    this.renderDock(st);
    this.S.message('');
  }

  tickClocks() {
    const st = this.st;
    if (!st) return;
    const now = performance.now();
    if (this._lastTick && now - this._lastTick < 200) return;
    this._lastTick = now;
    ['w', 'b'].forEach((c, k) => {
      const el = document.getElementById('clk-' + c);
      if (!el) return;
      if (!st.times) { el.textContent = st.phase === 'playing' && st.turn === c ? '● vez' : ''; el.className = 'cb-clock nolimit'; return; }
      let ms = st.times[k];
      if (st.phase === 'playing' && st.turn === c && !st.paused) ms -= now - this.clockAt;
      ms = Math.max(0, ms);
      const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, t = ms < 10000 ? `${s}.${Math.floor(ms / 100) % 10}` : `${m}:${String(s).padStart(2, '0')}`;
      el.textContent = t;
      el.className = 'cb-clock' + (st.phase === 'playing' && st.turn === c && !st.paused ? ' run' : '') + (ms < 20000 ? ' low' : '');
    });
  }

  renderDock(st) {
    document.getElementById('dock').classList.remove('my-turn');
    const wb = document.getElementById('wait-bar');
    let html;
    if (st.you < 0) html = `<div class="wait-msg">${st.seats.some(p => !p) ? '👀 Assistindo. Toque em ＋ Sentar para jogar.' : '👀 Assistindo a partida'}</div>`;
    else if (st.phase === 'playing') {
      const offered = st.drawOffer === 1 - st.you;
      html = offered
        ? `<button class="btn btn-primary" data-ch="draw">🤝 Aceitar empate</button><button class="btn btn-ghost" data-ch="decline">Recusar</button>`
        : `<div class="wait-msg ${st.myTurn ? 'go' : ''}">${st.myTurn ? 'Sua vez!' : 'Vez do adversário…'}</div>
           <button class="btn btn-ghost btn-sm" data-ch="draw" ${st.drawOffer === st.you ? 'disabled' : ''}>🤝 ${st.drawOffer === st.you ? 'Empate proposto' : 'Empate'}</button>
           <button class="btn btn-ghost btn-sm" data-ch="resign">🏳️ Desistir</button>`;
    } else {
      const an = st.analysis;
      html = an && an.status === 'done' ? `<button class="btn btn-primary" data-ch="analysis">📊 Ver análise da partida</button>`
        : an && an.status === 'running' ? '<div class="wait-msg">⏳ Analisando a partida…</div>' : '<div class="wait-msg">&nbsp;</div>';
    }
    if (wb.innerHTML !== html) wb.innerHTML = html;
    wb.onclick = e => {
      const b = e.target.closest('[data-ch]');
      if (!b || this.app.game() !== 'chess') return;
      if (b.dataset.ch === 'analysis') { const me = st.you >= 0 && st.seats[st.you] ? st.seats[st.you].color : null; openAnalysis(this.st.analysis, { theme: this.theme(), color: this.st.analysis && this.st.analysis.names && st.you >= 0 ? myAnColor(this.st) : me }); return; }
      if (b.dataset.ch === 'resign' && !confirm('Desistir desta partida?')) return;
      this.app.emit('table:action', { type: b.dataset.ch }).then(r => r.error && this.app.toast(r.error, true));
    };
    document.getElementById('my-hand-name').classList.remove('show');
  }

  showResult(st) {
    const r = st.result;
    if (!r || st.phase !== 'ended') return;
    const w = r.winner >= 0 ? st.seats[r.winner] : null;
    const ov = document.getElementById('overlay');
    const mine = r.winner === st.you;
    ov.innerHTML = `<div class="ov-card ${mine ? 'good' : ''}">
      ${w ? `<div class="ov-winner"><span class="mini-av big">${avatarHTML(w.name, w.photo)}</span></div>` : '<div class="ov-draw">🤝</div>'}
      <h3>${w ? `${esc(w.name)} venceu!` : 'Empate!'}</h3>
      <div class="ov-sub">${esc(r.reason)} · ${r.moves} lances</div>
      <div class="ov-sub">${r.moves >= 6 ? '📊 A análise aparece no botão de baixo' : 'Nova partida em instantes'} · as cores trocam</div></div>`;
    ov.classList.add('show');
    if (mine) { this.app.confetti(); play('win'); } else if (st.you >= 0 && w) play('lose');
  }

  hideResult() { const ov = document.getElementById('overlay'); if (ov) ov.classList.remove('show'); }

  deactivate() { this.active = false; }
}
