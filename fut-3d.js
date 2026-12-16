// Modo Treinador · ao vivo em 3D (fase 1): campo, estádio simples, jogadores, goleiros, árbitro e bola em three.js.
// Só desenha: lê a mesma simulação do fut-pitch.js (S.ps, S.ball, S.meta…, coordenadas 0..1) e o placar/HUD continuam no fut-tv.js (canvas 2D por cima).
import * as T from './kart-three.js?v=11';

const L = 105, WD = 68, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hashN = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5d', '#a96b43', '#8a5232', '#5c3822', '#3f2615'];
const HAIR = ['#14110f', '#2b1d12', '#4a3320', '#7a5a2c', '#b8914a', '#1b1b1b', '#6b2d14'];
const BOOT = ['#111111', '#f2f2f2', '#e8481c', '#1d7bd8', '#d6f022', '#e63d8c'];
const wx3 = x => (x - 0.5) * L, wz3 = y => (y - 0.5) * WD;

function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rep) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }

// gramado com faixas de corte e as marcações oficiais
function pitchTexture() {
  const PX = 20, c = cvs(L * PX, WD * PX), g = c.getContext('2d');
  const n = 14; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#2f7d3a' : '#378a43'; g.fillRect(i * c.width / n, 0, c.width / n + 1, c.height); }
  g.globalAlpha = 0.05; for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 3); } g.globalAlpha = 1;
  g.strokeStyle = 'rgba(255,255,255,.92)'; g.fillStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 0.13 * PX;
  const X = x => x * PX, Y = y => y * PX, R = (x, y, w, h) => g.strokeRect(X(x), Y(y), X(w), Y(h)), A = (cx, cy, r, a0, a1) => { g.beginPath(); g.arc(X(cx), Y(cy), X(r), a0, a1); g.stroke(); };
  R(0.07, 0.07, L - 0.14, WD - 0.14); g.beginPath(); g.moveTo(X(L / 2), Y(0)); g.lineTo(X(L / 2), Y(WD)); g.stroke();
  A(L / 2, WD / 2, 9.15, 0, 7); g.beginPath(); g.arc(X(L / 2), Y(WD / 2), 0.28 * PX, 0, 7); g.fill();
  for (const s of [0, 1]) {
    const x0 = s ? L : 0, d = s ? -1 : 1, bx = (w) => (s ? L - w : 0);
    R(bx(16.5), WD / 2 - 20.16, 16.5, 40.32); R(bx(5.5), WD / 2 - 9.16, 5.5, 18.32);
    g.beginPath(); g.arc(X(x0 + d * 11), Y(WD / 2), 0.28 * PX, 0, 7); g.fill();
    A(x0 + d * 11, WD / 2, 9.15, s ? Math.PI - 0.93 : -0.93, s ? Math.PI + 0.93 : 0.93);
  }
  for (const [cx, cy, a] of [[0, 0, 0], [L, 0, Math.PI / 2], [L, WD, Math.PI], [0, WD, -Math.PI / 2]]) A(cx, cy, 1, a, a + Math.PI / 2);
  return tex(c);
}
function crowdTexture(k1, k2) {
  const c = cvs(1024, 256), g = c.getContext('2d'); g.fillStyle = '#10151c'; g.fillRect(0, 0, 1024, 256);
  const cols = [k1, k2, '#2a313b', '#cfd6dd', '#586274', '#8a2f2f', '#1d3b5c'];
  for (let r = 0; r < 24; r++) for (let i = 0; i < 128; i++) {
    const x = i * 8 + (r % 2) * 4 + Math.random() * 2, y = r * 10.6 + 4, col = cols[(Math.random() * cols.length) | 0];
    g.fillStyle = SKIN[(Math.random() * SKIN.length) | 0]; g.beginPath(); g.arc(x, y - 2, 2, 0, 7); g.fill();
    g.fillStyle = col; g.fillRect(x - 3, y, 6, 6);
  }
  return tex(c, [3, 1]);
}
function adTexture() {
  const c = cvs(1024, 64), g = c.getContext('2d'); g.fillStyle = '#0c1a2a'; g.fillRect(0, 0, 1024, 64);
  const t = ['MESA DOS CRIAS', 'TREINADOR', 'FUTEBOL DOS CRIAS', 'RESENHA FC']; g.font = '900 34px Outfit, Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
  t.forEach((s, i) => { g.fillStyle = ['#ffd24a', '#7ee0a0', '#ff8a5c', '#7cc4ff'][i]; g.fillText(s, 128 + i * 256, 34); });
  return tex(c, [4, 1]);
}
function ballTexture() {
  const c = cvs(256, 128), g = c.getContext('2d'); g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#16181c';
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const x = i * 43 + (j % 2) * 21 + 20, y = 20 + j * 44; g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; g.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11); } g.fill(); }
  return tex(c);
}
// camisa: cor principal e o desenho do clube (listras, metades, faixas…)
function kitTexture(k, num) {
  const c = cvs(128, 128), g = c.getContext('2d'), pat = k[2]; g.fillStyle = k[0]; g.fillRect(0, 0, 128, 128); g.fillStyle = k[1];
  if (pat === 'v') for (let i = 0; i < 5; i++) { if (i % 2) g.fillRect(i * 128 / 5, 0, 128 / 5, 128); }
  else if (pat === 'h') g.fillRect(64, 0, 64, 128); else if (pat === 'c') g.fillRect(46, 0, 36, 128);
  else if (pat === 'z') for (let i = 0; i < 4; i++) { if (i % 2) g.fillRect(0, i * 32, 128, 32); }
  else if (pat === 'b') g.fillRect(0, 38, 128, 38);
  else if (pat === 'd') { g.beginPath(); g.moveTo(0, 100); g.lineTo(90, 0); g.lineTo(128, 0); g.lineTo(128, 28); g.lineTo(38, 128); g.lineTo(0, 128); g.fill(); }
  if (num != null) { g.fillStyle = k[1] === k[0] ? '#fff' : k[1]; g.font = '900 54px Outfit, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4; g.strokeText(String(num), 64, 70); g.fillText(String(num), 64, 70); }
  return tex(c);
}

export class Pit3D {
  constructor(box, opts = {}) {
    this.box = box; this.canvas = document.createElement('canvas'); this.canvas.id = 'fl-cv3'; this.canvas.className = 'fl-cv3';
    box.insertBefore(this.canvas, box.firstChild);
    this.r = new T.WebGLRenderer({ canvas: this.canvas, antialias: !opts.lite, alpha: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = T.SRGBColorSpace; this.lite = !!opts.lite; this.setQuality(this.lite);
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1.6, 1, 600); this.cam.position.set(0, 34, 88);
    this.fr = []; this.onLost = null; this.onSlow = null; this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (this.onLost) this.onLost(); });
    this.pl = {}; this.kitKey = ''; this.cache = {}; this.last = 0; this.camX = null; this.sz = '';
    this.build();
  }
  setQuality(lite) {
    this.lite = lite; this.r.shadowMap.enabled = !lite; this.r.shadowMap.type = T.PCFSoftShadowMap;
    if (this.sun) { this.sun.castShadow = !lite; }
  }
  build() {
    const sc = this.scene;
    this.hemi = new T.HemisphereLight(0xcfe6ff, 0x1d3a22, 0.85); sc.add(this.hemi);
    const sun = this.sun = new T.DirectionalLight(0xffffff, 1.5); sun.position.set(-20, 60, 30); sun.castShadow = !this.lite;
    const sh = sun.shadow; sh.mapSize.set(1536, 1536); const cm = sh.camera; cm.left = -48; cm.right = 48; cm.top = 36; cm.bottom = -36; cm.near = 10; cm.far = 160; sh.bias = -0.0004;
    sc.add(sun); sc.add(sun.target);
    // gramado e entorno
    const pitch = new T.Mesh(new T.PlaneGeometry(L, WD), new T.MeshLambertMaterial({ map: pitchTexture() })); pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; sc.add(pitch);
    const apron = new T.Mesh(new T.PlaneGeometry(L + 40, WD + 40), new T.MeshLambertMaterial({ color: 0x246b31 })); apron.rotation.x = -Math.PI / 2; apron.position.y = -0.03; apron.receiveShadow = true; sc.add(apron);
    // gols com rede
    const post = new T.MeshLambertMaterial({ color: 0xf5f5f5 }), netT = (() => { const c = cvs(64, 64), g = c.getContext('2d'); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); const t = tex(c, [18, 6]); return t; })();
    const netM = new T.MeshBasicMaterial({ map: netT, transparent: true, side: T.DoubleSide, depthWrite: false });
    this.goals = [];
    for (const s of [-1, 1]) {
      const g = new T.Group(); g.position.x = s * L / 2;
      for (const z of [-3.66, 3.66]) { const p = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 2.44, 8), post); p.position.set(0, 1.22, z); p.castShadow = true; g.add(p); }
      const bar = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 7.44, 8), post); bar.rotation.x = Math.PI / 2; bar.position.set(0, 2.44, 0); g.add(bar);
      const back = new T.Mesh(new T.PlaneGeometry(7.32, 2.44), netM); back.position.set(s * 2.1, 1.22, 0); back.rotation.y = Math.PI / 2; g.add(back);
      const top = new T.Mesh(new T.PlaneGeometry(2.1, 7.32), netM); top.rotation.x = Math.PI / 2; top.position.set(s * 1.05, 2.44, 0); g.add(top);
      for (const z of [-3.66, 3.66]) { const sd = new T.Mesh(new T.PlaneGeometry(2.1, 2.44), netM); sd.position.set(s * 1.05, 1.22, z); g.add(sd); }
      sc.add(g); this.goals.push(g);
    }
    // placas de publicidade
    const adM = new T.MeshBasicMaterial({ map: adTexture() });
    const ad = (w, x, z, ry) => { const m = new T.Mesh(new T.BoxGeometry(w, 1, 0.2), adM); m.position.set(x, 0.5, z); m.rotation.y = ry; sc.add(m); };
    ad(L + 12, 0, WD / 2 + 5, 0); ad(L + 12, 0, -WD / 2 - 5, Math.PI); ad(WD + 10, L / 2 + 6, 0, -Math.PI / 2); ad(WD + 10, -L / 2 - 6, 0, Math.PI / 2);
    // arquibancadas (plano inclinado com torcida) + muro e cobertura
    this.stands = [];
    const stand = (cx, cz, w, nx, nz, rise = 22) => {
      const run = 26, len = Math.hypot(run, rise);
      const m = new T.Mesh(new T.PlaneGeometry(w, len), new T.MeshBasicMaterial({ color: 0xffffff }));
      const n = new T.Vector3(-nx * rise, run, -nz * rise).normalize(); // aponta para o campo e para cima
      m.position.set(cx + nx * run / 2, rise / 2 + 0.5, cz + nz * run / 2); m.lookAt(m.position.clone().add(n)); sc.add(m); this.stands.push(m);
      const roof = new T.Mesh(new T.BoxGeometry(nz ? w : 8, 0.6, nz ? 8 : w), new T.MeshLambertMaterial({ color: 0x1b222c })); roof.position.set(cx + nx * (run - 2), rise + 6, cz + nz * (run - 2)); sc.add(roof);
      return m;
    };
    stand(0, WD / 2 + 7, L + 40, 0, 1, 11); stand(0, -WD / 2 - 7, L + 40, 0, -1, 24); stand(L / 2 + 8, 0, WD + 22, 1, 0, 22); stand(-L / 2 - 8, 0, WD + 22, -1, 0, 22);
    // torres de refletores
    this.lamps = [];
    for (const [x, z] of [[-L / 2 - 14, -WD / 2 - 14], [L / 2 + 14, -WD / 2 - 14], [-L / 2 - 14, WD / 2 + 14], [L / 2 + 14, WD / 2 + 14]]) {
      const t = new T.Mesh(new T.CylinderGeometry(0.4, 0.6, 36, 8), new T.MeshLambertMaterial({ color: 0x4a525c })); t.position.set(x, 18, z); sc.add(t);
      const h = new T.Mesh(new T.BoxGeometry(7, 3.5, 0.6), new T.MeshBasicMaterial({ color: 0xfff2c8 })); h.position.set(x, 37, z); h.lookAt(0, 8, 0); sc.add(h); this.lamps.push(h);
    }
    // bola
    this.ballM = new T.Mesh(new T.SphereGeometry(0.16, 18, 14), new T.MeshLambertMaterial({ map: ballTexture() })); this.ballM.castShadow = true; sc.add(this.ballM);
    this.ballShadow = null;
  }
  // um jogador feito de caixas e cápsulas: pernas e braços com articulação, número nas costas
  person(o, k, isGk, isRef) {
    const root = new T.Group(), sc = 0.95 + hashN(o.id + 'h') * 0.12, bw = 0.94 + hashN(o.id + 'b') * 0.14;
    const skin = SKIN[Math.floor(hashN(o.id + 's') * SKIN.length)], hair = HAIR[Math.floor(hashN(o.id + 'c') * HAIR.length)], boot = BOOT[Math.floor(hashN(o.id + 'b2') * BOOT.length)];
    const shirtC = k[0], shortsC = k[3] || '#111', sockC = k[2] === 'z' || k[2] === 'v' ? k[1] : k[0];
    const m = c => (this.cache['m' + c] || (this.cache['m' + c] = new T.MeshLambertMaterial({ color: c }))), kc = k.join(), shirtM = this.cache['s' + kc] || (this.cache['s' + kc] = new T.MeshLambertMaterial({ map: kitTexture(k, null) })), backM = this.cache['b' + kc + (o.num || '')] || (this.cache['b' + kc + (o.num || '')] = new T.MeshLambertMaterial({ map: kitTexture(k, o.num || '') }));
    const body = new T.Group(); root.add(body);
    const torso = new T.Mesh(new T.BoxGeometry(0.44 * bw, 0.58, 0.26), [shirtM, shirtM, shirtM, shirtM, shirtM, backM]); torso.position.y = 1.14; torso.castShadow = true; body.add(torso);
    const shorts = new T.Mesh(new T.BoxGeometry(0.42 * bw, 0.24, 0.27), m(isRef ? '#111' : shortsC)); shorts.position.y = 0.78; shorts.castShadow = true; body.add(shorts);
    const head = new T.Mesh(new T.SphereGeometry(0.115, 14, 12), m(skin)); head.position.y = 1.58; head.castShadow = true; body.add(head);
    const cap = new T.Mesh(new T.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), m(hair)); cap.position.y = 1.59; cap.rotation.x = -0.25; body.add(cap);
    const arm = side => {
      const sh = new T.Group(); sh.position.set(side * 0.27 * bw, 1.38, 0);
      const up = new T.Mesh(new T.BoxGeometry(0.1, 0.3, 0.1), m(k[2] === 'l' ? k[1] : shirtC)); up.position.y = -0.14; up.castShadow = true; sh.add(up);
      const el = new T.Group(); el.position.y = -0.3; sh.add(el);
      const lo = new T.Mesh(new T.BoxGeometry(0.085, 0.28, 0.085), m(isGk ? (k[0]) : skin)); lo.position.y = -0.14; el.add(lo);
      if (isGk) { const gl = new T.Mesh(new T.BoxGeometry(0.11, 0.1, 0.11), m('#ffffff')); gl.position.y = -0.31; el.add(gl); }
      body.add(sh); return { sh, el };
    };
    const leg = side => {
      const hip = new T.Group(); hip.position.set(side * 0.1 * bw, 0.78, 0);
      const th = new T.Mesh(new T.BoxGeometry(0.17, 0.34, 0.18), m(isRef ? '#111' : shortsC)); th.position.y = -0.14; hip.add(th);
      const kn = new T.Group(); kn.position.y = -0.34; hip.add(kn);
      const sk = new T.Mesh(new T.BoxGeometry(0.13, 0.4, 0.13), m(isRef ? '#111' : isGk ? shirtC : sockC)); sk.position.y = -0.2; sk.castShadow = true; kn.add(sk);
      const ft = new T.Mesh(new T.BoxGeometry(0.12, 0.08, 0.26), m(boot)); ft.position.set(0, -0.42, 0.05); kn.add(ft);
      body.add(hip); return { hip, kn };
    };
    const A = [arm(-1), arm(1)], Lg = [leg(-1), leg(1)];
    root.scale.set(sc, sc, sc);
    this.scene.add(root);
    return { root, body, A, Lg, ph: Math.random() * 6, ang: o.home ? Math.PI / 2 : -Math.PI / 2, sp: 0, id: o.id };
  }
  kits(S, KH, KA) {
    const key = KH.join() + KA.join(); if (key === this.kitKey) return; this.kitKey = key;
    for (const id in this.pl) { this.scene.remove(this.pl[id].root); } this.pl = {};
    for (const m of this.stands) { if (m.material.map) m.material.map.dispose(); m.material.map = crowdTexture(KH[0], KA[0]); m.material.needsUpdate = true; }
  }
  size(W, H, dpr) {
    const k = W + 'x' + H + '@' + dpr; if (k === this.sz) return; this.sz = k; this.r.setPixelRatio(Math.min(dpr, 1.5)); this.r.setSize(W, H, false);
    this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px'; this.cam.aspect = W / H; this.cam.updateProjectionMatrix();
  }
  // E = { W, H, dpr, now, dt, KH, KA, lite, narrow }
  render(S, M, E) {
    const { now, KH, KA } = E; const dt = Math.min(0.05, E.dt || 0.016);
    if (!!E.lite !== this.lite) this.setQuality(!!E.lite);
    this.size(E.W, E.H, E.dpr || 1); this.kits(S, KH, KA);
    const wx = S.wx || { tod: 'noite', kind: 'limpo' }, tod = wx.tod;
    const sky = tod === 'tarde' ? 0x8fc2ea : tod === 'entardecer' ? 0xe39a63 : 0x0a1220;
    this.scene.background = new T.Color(sky);
    for (const m of this.stands) m.material.color.set(tod === 'tarde' ? 0xd8d8d8 : tod === 'entardecer' ? 0xb8a898 : 0x8a8f9a);
    this.scene.fog = wx.kind === 'neblina' ? new T.Fog(sky, 40, 150) : (tod === 'noite' ? new T.Fog(sky, 140, 420) : null);
    const day = tod === 'tarde', dusk = tod === 'entardecer';
    this.hemi.intensity = day ? 1.05 : dusk ? 0.75 : 0.62; this.hemi.color.set(day ? 0xdff0ff : dusk ? 0xffd2a8 : 0x9fb8e6);
    this.sun.intensity = (day ? 1.9 : dusk ? 1.35 : 1.1) * (wx.kind === 'chuva' || wx.kind === 'neblina' ? 0.65 : 1);
    this.sun.color.set(day ? 0xfff3d6 : dusk ? 0xffb070 : 0xeaf2ff);
    this.sun.position.set((this.camX || 0) + (dusk ? -50 : -22), dusk ? 26 : 62, dusk ? 28 : 30); this.sun.target.position.set(this.camX || 0, 0, 0);
    for (const l of this.lamps) l.material.color.set(day ? 0xb7a98a : 0xfff2c8);
    // bola
    const B = S.ball, bx = wx3(B.x), bz = wz3(B.y), by = 0.16 + (B.z || 0);
    if (this._bx == null) { this._bx = bx; this._bz = bz; }
    const vx = (bx - this._bx) / Math.max(dt, 0.001), vz = (bz - this._bz) / Math.max(dt, 0.001); this._bx = bx; this._bz = bz;
    this.ballM.position.set(bx, by, bz); const spd = Math.hypot(vx, vz);
    if (spd > 0.05 && spd < 60) { const ax = new T.Vector3(vz, 0, -vx).normalize(); this.ballM.rotateOnWorldAxis(ax, spd * dt / 0.16); }
    // jogadores
    const kick = S.kick && now - S.kick.t0 < 360 ? S.kick : null, party = S.cele && now < S.cele.until ? S.cele : null;
    const seen = new Set();
    const put = (o, p, k, isGk, isRef) => {
      let pp = this.pl[o.id]; if (!pp) pp = this.pl[o.id] = this.person(o, k, isGk, isRef);
      seen.add(o.id); pp.root.visible = true;
      const X = wx3(p.x), Z = wz3(p.y), vxm = (p.vx || 0) * L, vzm = (p.vy || 0) * WD, spm = Math.hypot(vxm, vzm);
      pp.root.position.set(X, 0, Z);
      const want = spm > 0.6 ? Math.atan2(vxm, vzm) : (p.face ? (p.face > 0 ? Math.PI / 2 : -Math.PI / 2) : pp.ang);
      let d = want - pp.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); pp.ang += d * Math.min(1, dt * (spm > 3 ? 9 : 4)); pp.root.rotation.y = pp.ang;
      pp.sp += (spm - pp.sp) * Math.min(1, dt * 8); const s = pp.sp;
      pp.ph += s * dt * 2.3; const sw = Math.sin(pp.ph), amp = clamp(s / 6.5, 0, 1) * 0.95, idle = 1 - clamp(s / 1.2, 0, 1);
      pp.Lg[0].hip.rotation.x = sw * amp; pp.Lg[1].hip.rotation.x = -sw * amp;
      pp.Lg[0].kn.rotation.x = Math.max(0, -sw) * amp * 1.15; pp.Lg[1].kn.rotation.x = Math.max(0, sw) * amp * 1.15;
      pp.A[0].sh.rotation.x = -sw * amp * 0.9; pp.A[1].sh.rotation.x = sw * amp * 0.9; pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -0.25 - amp * 0.8;
      pp.body.rotation.x = clamp(s / 8, 0, 1) * 0.2; pp.body.position.y = Math.abs(sw) * amp * 0.05 - idle * 0.0;
      pp.root.position.y = 0;
      pp.A[0].sh.rotation.z = pp.A[1].sh.rotation.z = 0;
      if (kick && kick.id === o.id) { const u = (now - kick.t0) / 360, sw2 = u < 0.35 ? -(u / 0.35) * 0.9 : -0.9 + ((u - 0.35) / 0.65) * 2.2; pp.Lg[1].hip.rotation.x = sw2; pp.Lg[1].kn.rotation.x = u < 0.35 ? 0.8 : 0.1; pp.body.rotation.x = -0.1; }
      if (party && party.by && o.n === party.by) { const u = (now - (party.t0 || now)) / 1000; pp.root.position.y = Math.abs(Math.sin(u * 5)) * 0.35; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -2.7; pp.A[0].sh.rotation.z = -0.35; pp.A[1].sh.rotation.z = 0.35; }
      if (S.dive && S.dive.id === o.id) { const dv = S.dive, u = clamp((now - dv.t0) / 420, 0, 1); pp.root.rotation.z = (dv.dir || 1) * Math.sin(u * Math.PI / 2) * 1.35; pp.root.position.y = Math.sin(u * Math.PI) * 0.5 + 0.15 * u; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -2.9; } else pp.root.rotation.z = 0;
    };
    for (const id in S.meta) {
      const o = S.meta[id]; if (o.off) continue; const p = S.ps[id]; if (!p) continue;
      const kk = o.pos === 'GOL' ? [o.sd === 'h' ? '#e6c200' : '#17a2c9', '#ffffff', 's', '#222222'] : (o.sd === 'h' ? KH : KA);
      put(o, p, kk, o.pos === 'GOL', false);
    }
    if (S.ref && S.refK) put({ id: 'ref', num: '', home: true, n: 'ref' }, S.ref, S.refK.k, false, true);
    for (const id in this.pl) if (!seen.has(id)) this.pl[id].root.visible = false;
    // câmera de TV: segue a bola como no 2D (S.camX / S.camZ calculados pelo fut-tv.js)
    const cx = wx3(S.camX != null ? S.camX : B.x); if (this.camX == null) this.camX = cx; this.camX += (cx - this.camX) * Math.min(1, dt * 12);
    const zoom = S.camZ || 1, VISm = (E.narrow ? 0.44 : 0.56) * zoom * L, dist = 90, hgt = 38 * (0.85 + 0.15 * zoom), aspect = E.W / E.H;
    this.cam.position.set(this.camX * 0.97, hgt, 90); this.cam.lookAt(this.camX, 0, 5);
    const d0 = this.cam.position.distanceTo(new T.Vector3(this.camX, 0, 5)), hf = 2 * Math.atan(VISm / 2 / d0);
    const fov = 2 * Math.atan(Math.tan(hf / 2) / aspect) * 180 / Math.PI; if (Math.abs(fov - this.cam.fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    if (S.shk && now - S.shk.t0 < 380) { const e = Math.exp(-(now - S.shk.t0) / 130) * S.shk.amp * 0.5; this.cam.position.x += Math.sin(now * 0.11) * e; this.cam.position.y += Math.cos(now * 0.1) * e; }
    const t0 = performance.now(); this.r.render(this.scene, this.cam);
    if (this.lastT) { this.fr.push(t0 - this.lastT); if (this.fr.length > 90) { this.fr.shift(); const avg = this.fr.reduce((a, b) => a + b, 0) / this.fr.length; if (avg > 90 && !this.warned) { this.warned = 1; if (this.onSlow) this.onSlow(); } } } this.lastT = t0;
  }
  dispose() { try { this.r.dispose(); if (this.r.forceContextLoss) this.r.forceContextLoss(); } catch { /* */ } if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas); }
}
