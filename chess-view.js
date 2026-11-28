// Xadrez 3D: tabuleiro e peças modelados com Three.js, temas, animações de movimento,
// captura, roque, promoção, xeque e mate. As regras ficam no servidor.
import * as THREE from './three-lite.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

export const CHESS_THEMES = [
  { id: 'madeira', name: 'Madeira Clássica', light: '#ead3a8', dark: '#9b6a3d', frame: '#4a2c14', pw: '#f3e8d2', pb: '#2c1e15', r: 0.42, m: 0.02 },
  { id: 'marmore', name: 'Mármore', light: '#efedea', dark: '#6b787e', frame: '#2a2f33', pw: '#fbfbfb', pb: '#1b1f24', r: 0.16, m: 0.05 },
  { id: 'neon', name: 'Neon', light: '#262d58', dark: '#0d1129', frame: '#07080f', pw: '#3dd6ff', pb: '#ff3df2', r: 0.3, m: 0.2, glow: 0.65 },
  { id: 'gelo', name: 'Gelo', light: '#eef8ff', dark: '#93bddb', frame: '#d6eaf8', pw: '#ffffff', pb: '#2b5378', r: 0.08, m: 0.1, glass: 0.82 },
  { id: 'ouro', name: 'Ouro & Prata', light: '#f2e1b2', dark: '#9e772b', frame: '#241b10', pw: '#dfe5ec', pb: '#d8ab3e', r: 0.24, m: 0.85 },
  { id: 'esmeralda', name: 'Esmeralda', light: '#e9f0e4', dark: '#2f7a52', frame: '#15331f', pw: '#f4f0e6', pb: '#1c1c1c', r: 0.35, m: 0.05 }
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

// ---------- modelos das peças ----------
const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40);
const BASE = [[0, 0], [0.4, 0], [0.41, 0.05], [0.37, 0.09], [0.34, 0.1], [0.34, 0.14], [0.29, 0.17]];
const geoCache = {};

function pieceParts(type) {
  if (geoCache[type]) return geoCache[type];
  const parts = [];
  const add = (geo, y = 0, opts = {}) => parts.push({ geo, y, ...opts });
  if (type === 'p') {
    add(lathe([...BASE, [0.22, 0.22], [0.16, 0.34], [0.13, 0.48], [0.21, 0.52], [0.21, 0.56], [0.12, 0.6], [0, 0.6]]));
    add(new THREE.SphereGeometry(0.17, 32, 24), 0.74);
  } else if (type === 'r') {
    add(lathe([...BASE, [0.27, 0.22], [0.24, 0.32], [0.23, 0.72], [0.28, 0.78], [0.3, 0.8], [0.3, 0.95], [0.21, 0.95], [0.21, 0.88], [0, 0.88]]));
    for (let k = 0; k < 6; k++) {
      const g = new THREE.BoxGeometry(0.09, 0.12, 0.11);
      parts.push({ geo: g, y: 1.0, rotY: (k * Math.PI) / 3, off: 0.25 });
    }
  } else if (type === 'n') {
    add(lathe([...BASE, [0.27, 0.22], [0.25, 0.28], [0.29, 0.31], [0, 0.31]]));
    const s = new THREE.Shape();
    const P = [[-0.24, 0], [0.24, 0], [0.21, 0.2], [0.3, 0.38], [0.38, 0.5], [0.39, 0.6], [0.3, 0.68], [0.16, 0.66], [0.1, 0.76],
      [0.03, 0.92], [-0.03, 0.97], [-0.07, 0.86], [-0.18, 0.78], [-0.27, 0.6], [-0.3, 0.38], [-0.27, 0.18]];
    s.moveTo(P[0][0], P[0][1]);
    P.slice(1).forEach(([x, y]) => s.lineTo(x, y));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 5, curveSegments: 8 });
    g.translate(0, 0, -0.15);
    parts.push({ geo: g, y: 0.28, knight: true });
  } else if (type === 'b') {
    add(lathe([...BASE, [0.24, 0.22], [0.17, 0.36], [0.12, 0.66], [0.22, 0.7], [0.22, 0.74], [0.13, 0.78], [0, 0.78]]));
    const head = new THREE.SphereGeometry(0.19, 32, 24);
    head.scale(1, 1.4, 1);
    add(head, 1.0);
    add(new THREE.SphereGeometry(0.065, 16, 12), 1.3);
    const slit = new THREE.BoxGeometry(0.02, 0.2, 0.42);
    parts.push({ geo: slit, y: 1.06, rotZ: 0.6, dark: true });
  } else if (type === 'q') {
    add(lathe([...BASE, [0.27, 0.22], [0.19, 0.38], [0.13, 0.82], [0.24, 0.88], [0.24, 0.92], [0.15, 0.96], [0.22, 1.18], [0.24, 1.22], [0, 1.18]]));
    for (let k = 0; k < 8; k++) parts.push({ geo: new THREE.SphereGeometry(0.05, 12, 10), y: 1.26, rotY: (k * Math.PI) / 4, off: 0.2 });
    add(new THREE.SphereGeometry(0.09, 20, 14), 1.3);
  } else if (type === 'k') {
    add(lathe([...BASE, [0.28, 0.22], [0.2, 0.4], [0.14, 0.9], [0.25, 0.96], [0.25, 1.0], [0.16, 1.04], [0.24, 1.26], [0.2, 1.3], [0, 1.3]]));
    parts.push({ geo: new THREE.BoxGeometry(0.08, 0.3, 0.08), y: 1.45 });
    parts.push({ geo: new THREE.BoxGeometry(0.24, 0.08, 0.08), y: 1.48 });
  }
  geoCache[type] = parts;
  return parts;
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
    const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.05;
    R.outputColorSpace = THREE.SRGBColorSpace;
    this.R = R;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camAngle = 0; // 0 = brancas embaixo, PI = pretas embaixo
    this.camAngleNow = 0;
    const hemi = new THREE.HemisphereLight(0xfff3df, 0x1d1d2a, 0.85);
    const dir = new THREE.DirectionalLight(0xffffff, 1.7);
    dir.position.set(4, 11, 6);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    Object.assign(dir.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    dir.shadow.bias = -0.0008;
    const rim = new THREE.PointLight(0xffd9a0, 0.9, 30);
    rim.position.set(-6, 5, -6);
    this.scene.add(hemi, dir, rim);
    this.boardGroup = new THREE.Group();
    this.pieceGroup = new THREE.Group();
    this.markGroup = new THREE.Group();
    this.scene.add(this.boardGroup, this.pieceGroup, this.markGroup);
    host.appendChild(R.domElement);
    this.host = host;
    this.ray = new THREE.Raycaster();
    R.domElement.addEventListener('pointerdown', e => this.onPointer(e));
    this.buildBoard();
    this.ready = true;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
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
        const m = new THREE.MeshStandardMaterial({ color: col, roughness: t.r, metalness: t.m });
        if (t.glow) { m.emissive = col.clone(); m.emissiveIntensity = t.glow; }
        if (t.glass) { m.transparent = true; m.opacity = t.glass; }
        return m;
      };
      this.mats = { w: mk('w'), b: mk('b'), dark: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }) };
    }
    return this.mats[color];
  }

  buildBoard() {
    const t = this.theme();
    const G = this.boardGroup;
    while (G.children.length) { const c = G.children.pop(); c.geometry && c.geometry.dispose(); }
    this.squares = {};
    // moldura com letras e números
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1024;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = t.frame;
    ctx.fillRect(0, 0, 1024, 1024);
    const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
    grad.addColorStop(0, 'rgba(255,255,255,.12)'); grad.addColorStop(1, 'rgba(0,0,0,.25)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.font = 'bold 34px Outfit, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cell = 1024 / 9.4, off = (1024 - cell * 8) / 2;
    for (let k = 0; k < 8; k++) {
      const L = String.fromCharCode(97 + k), N = String(8 - k);
      ctx.fillText(L, off + cell * (k + 0.5), 1024 - off / 2);
      ctx.fillText(L, off + cell * (k + 0.5), off / 2);
      ctx.fillText(N, off / 2, off + cell * (k + 0.5));
      ctx.fillText(N, 1024 - off / 2, off + cell * (k + 0.5));
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.5, metalness: t.m * 0.6 });
    const sideMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(t.frame).multiplyScalar(0.7), roughness: 0.6, metalness: t.m * 0.5 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.42, 9.4), [sideMat, sideMat, frameMat, sideMat, sideMat, sideMat]);
    frame.position.y = -0.27;
    frame.receiveShadow = true;
    G.add(frame);
    const lightM = new THREE.MeshStandardMaterial({ color: t.light, roughness: Math.min(0.8, t.r + 0.1), metalness: t.m * 0.3 });
    const darkM = new THREE.MeshStandardMaterial({ color: t.dark, roughness: Math.min(0.8, t.r + 0.1), metalness: t.m * 0.3 });
    if (t.glow) { lightM.emissive = new THREE.Color('#3dd6ff'); lightM.emissiveIntensity = 0.08; }
    const sqGeo = new THREE.BoxGeometry(1, 0.1, 1);
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
      const sq = String.fromCharCode(97 + f) + (r + 1);
      const m = new THREE.Mesh(sqGeo, (f + r) % 2 === 0 ? darkM : lightM);
      const p = sqPos(sq);
      m.position.set(p.x, -0.05, p.z);
      m.receiveShadow = true;
      m.userData.sq = sq;
      G.add(m);
      this.squares[sq] = m;
    }
  }

  makePiece(type, color) {
    const g = new THREE.Group();
    const mat = this.pieceMat(color);
    pieceParts(type).forEach(p => {
      const m = new THREE.Mesh(p.geo, p.dark ? this.pieceMat('dark') : mat);
      m.castShadow = true;
      m.receiveShadow = true;
      if (p.off) { m.position.set(Math.cos(p.rotY) * p.off, p.y, Math.sin(p.rotY) * p.off); m.rotation.y = -p.rotY; }
      else m.position.y = p.y;
      if (p.rotZ) m.rotation.z = p.rotZ;
      // cavalo olhando para o adversário, de três quartos (dá para ver o perfil da cabeça)
      if (p.knight) m.rotation.y = color === 'w' ? -Math.PI / 2 + 0.75 : Math.PI / 2 + 0.75;
      g.add(m);
    });
    g.userData = { type, color };
    g.scale.setScalar(0.92);
    return g;
  }

  disposePiece(m) { this.pieceGroup.remove(m); }

  reconcile(fen, animateNew = true) {
    const want = parseFen(fen);
    // tira o que sobrou
    Object.keys(this.pieces).forEach(sq => {
      const m = this.pieces[sq], w = want[sq];
      if (!w || w.type !== m.userData.type || w.color !== m.userData.color) { this.disposePiece(m); delete this.pieces[sq]; }
    });
    // coloca o que falta
    Object.entries(want).forEach(([sq, w]) => {
      if (this.pieces[sq]) { const p = sqPos(sq); this.pieces[sq].position.set(p.x, 0, p.z); this.pieces[sq].rotation.set(0, 0, 0); return; }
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
  }

  tween(dur, fn, delay = 0, done) {
    const spd = this.S.spd;
    this.anims.push({ t0: performance.now() + delay * spd, dur: dur * spd, fn, done });
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    if (!this.active) return;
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
    this.placeCamera();
    if (this.checkMark) this.checkMark.material.opacity = 0.35 + Math.sin(now / 180) * 0.2;
    if (this.selMesh) this.selMesh.position.y = 0.28 + Math.sin(now / 220) * 0.05;
    this.R.render(this.scene, this.cam);
    this.tickClocks();
  }

  resize() {
    if (!this.ready) return;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.R.setSize(w, h, false);
    this.R.domElement.style.width = w + 'px';
    this.R.domElement.style.height = h + 'px';
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    const tanV = Math.tan((this.cam.fov / 2) * Math.PI / 180);
    const Dh = 5.3 / (this.cam.aspect * tanV);
    const Dv = 5.0 / tanV;
    this.camDist = Math.max(Dh, Dv);
  }

  placeCamera() {
    const a = this.camAngleNow, D = this.camDist || 14;
    const elev = 0.92; // ~53 graus
    this.cam.position.set(Math.sin(a) * Math.cos(elev) * D, Math.sin(elev) * D, Math.cos(a) * Math.cos(elev) * D);
    this.cam.lookAt(this.camTarget.x, -0.3, this.camTarget.z + Math.cos(a) * 0.4);
  }

  // ---------- marcações ----------
  clearMarks() {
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
    return m;
  }

  drawMarks() {
    if (!this.ready || !this.st) return;
    const st = this.st;
    this.clearMarks();
    if (st.lastMove) { this.mark(st.lastMove.from, 0xf6c453, 0.32); this.mark(st.lastMove.to, 0xf6c453, 0.42); }
    if (st.checkSq) this.checkMark = this.mark(st.checkSq, 0xff2a3d, 0.5);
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
  onPointer(e) {
    const st = this.st;
    if (!st || !this.ready || this.app.game() !== 'chess') return;
    const r = this.R.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.cam);
    const hits = this.ray.intersectObjects([...this.pieceGroup.children, ...Object.values(this.squares)], true);
    let sq = null;
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.sq) o = o.parent;
      if (o) { sq = o.userData.sq; break; }
    }
    if (!sq) { this.select(null); return; }
    if (!st.myTurn) {
      const p = this.pieces[sq];
      if (p && st.myColor && p.userData.color === st.myColor) this.app.toast('Espere a sua vez ⏳');
      return;
    }
    if (this.sel && st.legal.some(m => m.from === this.sel && m.to === sq)) { this.tryMove(this.sel, sq); return; }
    const p = this.pieces[sq];
    if (p && p.userData.color === st.myColor) { this.select(sq); play('click'); return; }
    this.select(null);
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
      if (b) this.send(from, to, b.dataset.p);
    };
  }

  send(from, to, promotion) {
    this.select(null);
    if (this.app.settings().vibrate) vibrate(12);
    this.app.emit('table:action', { type: 'move', from, to, promotion }).then(r => { if (r.error) this.app.toast(r.error, true); });
  }

  // ---------- animações dos lances ----------
  animateMove(e, fen) {
    const mover = this.pieces[e.from];
    if (!mover) { this.reconcile(fen); return; }
    delete this.pieces[e.from];
    let capSq = e.captured ? e.to : null;
    if (e.flags && e.flags.includes('e')) capSq = e.to[0] + e.from[1];
    const victim = capSq ? this.pieces[capSq] : null;
    if (victim) delete this.pieces[capSq];
    const a = mover.position.clone(), b = sqPos(e.to);
    const hop = mover.userData.type === 'n' ? 1.3 : victim ? 0.8 : 0.45;
    const dur = 460 + a.distanceTo(b) * 30;
    this.tween(dur, t => {
      const k = ease(t);
      mover.position.set(a.x + (b.x - a.x) * k, Math.sin(Math.PI * t) * hop, a.z + (b.z - a.z) * k);
      mover.rotation.z = Math.sin(Math.PI * t) * 0.12 * (b.x > a.x ? -1 : 1);
    }, 0, () => {
      mover.rotation.z = 0;
      this.pieces[e.to] = mover;
      mover.userData.sq = e.to;
      this.tween(160, t => { const s = 0.92 * (1 + Math.sin(Math.PI * t) * 0.06); mover.scale.set(0.92, s, 0.92); });
      play(victim ? 'slam' : 'check');
      if (e.promotion) this.promoteAnim(mover, e.promotion, e.color, e.to);
      if (!e.promotion) setTimeout(() => this.finishMove(e, fen), 200);
    });
    if (victim) {
      // a peça capturada é arremessada para fora do tabuleiro girando
      const side = victim.userData.color === 'w' ? 1 : -1;
      const v0 = victim.position.clone();
      const out = new THREE.Vector3(side * 6.5, 0, v0.z * 0.6 + (Math.random() - 0.5) * 2);
      this.tween(700, t => {
        victim.position.set(v0.x + (out.x - v0.x) * t, Math.sin(Math.PI * t) * 2.2 - t * t * 1.5, v0.z + (out.z - v0.z) * t);
        victim.rotation.x = t * 5; victim.rotation.z = t * 3 * side;
        victim.scale.setScalar(0.92 * (1 - t * 0.7));
      }, dur * 0.55, () => this.disposePiece(victim));
    }
    // roque: a torre também anda
    if (e.flags && (e.flags.includes('k') || e.flags.includes('q'))) {
      const rank = e.from[1];
      const rf = e.flags.includes('k') ? 'h' + rank : 'a' + rank, rt = e.flags.includes('k') ? 'f' + rank : 'd' + rank;
      const rook = this.pieces[rf];
      if (rook) {
        delete this.pieces[rf];
        const ra = rook.position.clone(), rb = sqPos(rt);
        this.tween(420, t => { const k = ease(t); rook.position.set(ra.x + (rb.x - ra.x) * k, Math.sin(Math.PI * t) * 0.9, ra.z); }, dur * 0.6, () => { this.pieces[rt] = rook; rook.userData.sq = rt; });
      }
    }
  }

  promoteAnim(pawn, type, color, sq) {
    this.tween(300, t => pawn.scale.setScalar(0.92 * (1 - t)), 0, () => {
      this.disposePiece(pawn);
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
    play('shuffle');
  }

  update(st) {
    const prev = this.st;
    this.st = st;
    this.active = true;
    const S = this.S;
    const rebuilt = S.configure({ key: 'chess:' + st.id, n: 2, you: st.you, handSpace: 0, kind: 'chess' });
    if (rebuilt || !prev || prev.id !== st.id) { this.mount(st); this.renderUi(st); this.drawMarks(); return; }
    const wantAngle = st.myColor === 'b' ? Math.PI : 0;
    if (Math.abs(this.camAngle - wantAngle) > 0.01) this.camAngle = wantAngle;
    const evs = st.ev.filter(e => e.seq > this.lastSeq);
    this.lastSeq = Math.max(this.lastSeq, ...st.ev.map(e => e.seq));
    let moved = false;
    evs.forEach(e => {
      if (e.type === 'start') { Object.values(this.pieces).forEach(m => this.disposePiece(m)); this.pieces = {}; this.reconcile(st.fen, true); play('shuffle'); this.hideResult(); }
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
    if (!moved && !evs.some(e => e.type === 'start')) this.reconcile(st.fen, false);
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
      if (st.phase === 'playing' && st.turn === c) ms -= now - this.clockAt;
      ms = Math.max(0, ms);
      const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, t = ms < 10000 ? `${s}.${Math.floor(ms / 100) % 10}` : `${m}:${String(s).padStart(2, '0')}`;
      el.textContent = t;
      el.className = 'cb-clock' + (st.phase === 'playing' && st.turn === c ? ' run' : '') + (ms < 20000 ? ' low' : '');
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
    } else html = '<div class="wait-msg">&nbsp;</div>';
    if (wb.innerHTML !== html) wb.innerHTML = html;
    wb.onclick = e => {
      const b = e.target.closest('[data-ch]');
      if (!b || this.app.game() !== 'chess') return;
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
      <div class="ov-sub">Nova partida em instantes — as cores trocam</div></div>`;
    ov.classList.add('show');
    if (mine) { this.app.confetti(); play('win'); } else if (st.you >= 0 && w) play('lose');
  }

  hideResult() { const ov = document.getElementById('overlay'); if (ov) ov.classList.remove('show'); }

  deactivate() { this.active = false; }
}
