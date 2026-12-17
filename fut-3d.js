// Modo Treinador · ao vivo em 3D (v145): estádio com arquibancadas em degraus e torcida 3D, gramado com textura de corte,
// jogadores com corpo arredondado (cápsulas), materiais PBR com reflexo do ambiente, tone mapping de cinema, brilho nos
// refletores à noite (bloom, só no Alto), chuva/neve 3D, sombras e qualidade Baixo/Médio/Alto (e automática).
// Só desenha: lê a mesma simulação do fut-pitch.js (S.ps, S.ball, S.meta…, coordenadas 0..1); o placar/HUD continua no fut-tv.js por cima.
import * as T from './kart-three.js?v=11';

const L = 105, WD = 68, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ACES = 4, ADD = 2; // T.ACESFilmicToneMapping e T.AdditiveBlending (constantes do three.js)
const hashN = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5d', '#a96b43', '#8a5232', '#5c3822', '#3f2615'];
const HAIR = ['#14110f', '#2b1d12', '#4a3320', '#7a5a2c', '#b8914a', '#1b1b1b', '#6b2d14', '#d9c27a'];
const BOOT = ['#111111', '#f2f2f2', '#e8481c', '#1d7bd8', '#d6f022', '#e63d8c', '#ff9b1a'];
const wx3 = x => (x - 0.5) * L, wz3 = y => (y - 0.5) * WD;
// níveis de qualidade: o PC aguenta o Alto; o celular fica no Médio/Baixo
export const Q3 = {
  baixo: { px: 1, shadow: 0, crowd: 0, bloom: 0, aa: false, grass: 14, rain: 500, pbr: 0 },
  medio: { px: 1.25, shadow: 1024, crowd: 0.35, bloom: 0, aa: true, grass: 20, rain: 1200, pbr: 1 },
  alto: { px: 1.5, shadow: 2048, crowd: 1, bloom: 1, aa: true, grass: 26, rain: 2600, pbr: 1 }
};

function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rep) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
const rnd = (() => { let s = 12345; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();

// gramado: faixas de corte nos dois sentidos, variação de cor, desgaste na pequena área/meio e as marcações oficiais
function pitchTexture(PX) {
  const c = cvs(L * PX, WD * PX), g = c.getContext('2d'), w = c.width, h = c.height;
  const n = 18; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#2e7f39' : '#379044'; g.fillRect(i * w / n, 0, w / n + 1, h); }
  g.globalAlpha = 0.07; for (let j = 0; j < 8; j++) { if (j % 2) continue; g.fillStyle = '#103a14'; g.fillRect(0, j * h / 8, w, h / 8); } g.globalAlpha = 1;
  // manchas grandes e suaves (o gramado nunca é de uma cor só)
  for (let i = 0; i < 90; i++) { const x = rnd() * w, y = rnd() * h, r = (4 + rnd() * 10) * PX, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rnd() < 0.5 ? 'rgba(20,60,20,.10)' : 'rgba(150,210,110,.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  // fiapos de grama
  g.globalAlpha = 0.09; for (let i = 0; i < w * h / 160; i++) { g.fillStyle = rnd() < 0.5 ? '#0b2a0e' : '#c8f0a8'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 3); } g.globalAlpha = 1;
  // desgaste: pequena área, marca do pênalti e círculo central
  for (const [cx, cy, rx, ry] of [[2.5, WD / 2, 5, 9], [L - 2.5, WD / 2, 5, 9], [L / 2, WD / 2, 6, 5], [11, WD / 2, 2.5, 2.5], [L - 11, WD / 2, 2.5, 2.5]]) {
    const gr = g.createRadialGradient(cx * PX, cy * PX, 0, cx * PX, cy * PX, Math.max(rx, ry) * PX); gr.addColorStop(0, 'rgba(160,140,90,.32)'); gr.addColorStop(0.6, 'rgba(140,130,80,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(cx * PX, cy * PX); g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); g.translate(-cx * PX, -cy * PX); g.fillStyle = gr; g.fillRect((cx - rx * 2) * PX, (cy - ry * 2) * PX, rx * 4 * PX, ry * 4 * PX); g.restore();
  }
  g.strokeStyle = 'rgba(250,252,248,.95)'; g.fillStyle = 'rgba(250,252,248,.95)'; g.lineWidth = 0.12 * PX;
  const X = x => x * PX, Y = y => y * PX, R = (x, y, ww, hh) => g.strokeRect(X(x), Y(y), X(ww), Y(hh)), A = (cx, cy, r, a0, a1) => { g.beginPath(); g.arc(X(cx), Y(cy), X(r), a0, a1); g.stroke(); };
  R(0.07, 0.07, L - 0.14, WD - 0.14); g.beginPath(); g.moveTo(X(L / 2), Y(0)); g.lineTo(X(L / 2), Y(WD)); g.stroke();
  A(L / 2, WD / 2, 9.15, 0, 7); g.beginPath(); g.arc(X(L / 2), Y(WD / 2), 0.25 * PX, 0, 7); g.fill();
  for (const s of [0, 1]) {
    const x0 = s ? L : 0, d = s ? -1 : 1, bx = ww => (s ? L - ww : 0);
    R(bx(16.5), WD / 2 - 20.16, 16.5, 40.32); R(bx(5.5), WD / 2 - 9.16, 5.5, 18.32);
    g.beginPath(); g.arc(X(x0 + d * 11), Y(WD / 2), 0.22 * PX, 0, 7); g.fill();
    A(x0 + d * 11, WD / 2, 9.15, s ? Math.PI - 0.93 : -0.93, s ? Math.PI + 0.93 : 0.93);
  }
  for (const [cx, cy, a] of [[0, 0, 0], [L, 0, Math.PI / 2], [L, WD, Math.PI], [0, WD, -Math.PI / 2]]) A(cx, cy, 1, a, a + Math.PI / 2);
  return tex(c);
}
// assentos em degraus (fileiras de cadeiras nas cores do clube da casa)
function seatTexture(c1, c2) {
  const c = cvs(512, 256), g = c.getContext('2d'); g.fillStyle = '#5d636c'; g.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 16; r++) { g.fillStyle = r % 2 ? '#4d535b' : '#6a7079'; g.fillRect(0, r * 16, 512, 4); for (let i = 0; i < 64; i++) { g.fillStyle = (i + r) % 9 === 0 ? c2 : c1; g.fillRect(i * 8 + 1, r * 16 + 5, 6, 9); } }
  return tex(c, [10, 1]);
}
function adTexture() {
  const c = cvs(2048, 64), g = c.getContext('2d'), t = ['MESA DOS CRIAS', 'TREINADOR', 'FUTEBOL DOS CRIAS', 'RESENHA FC', 'KART DOS CRIAS', 'DC DOS CRIAS', 'MAGNATA', 'SUECA'];
  const bg = ['#0c1a2a', '#1a0c22', '#0a2418', '#24120a']; g.font = '900 34px Outfit, Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
  t.forEach((s, i) => { g.fillStyle = bg[i % 4]; g.fillRect(i * 256, 0, 256, 64); g.fillStyle = ['#ffd24a', '#7ee0a0', '#ff8a5c', '#7cc4ff'][i % 4]; g.fillText(s, 128 + i * 256, 34); });
  return tex(c, [2, 1]);
}
function ballTexture() {
  const c = cvs(512, 256), g = c.getContext('2d'); g.fillStyle = '#f6f6f3'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#16181c';
  for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const x = i * 64 + (j % 2) * 32 + 16, y = 18 + j * 66; g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; g.lineTo(x + Math.cos(a) * 15, y + Math.sin(a) * 15); } g.fill(); }
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 256); g.stroke(); }
  return tex(c);
}
function glowTexture() {
  const c = cvs(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,250,230,1)'); gr.addColorStop(0.25, 'rgba(255,240,200,.55)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return tex(c);
}
function blobTexture() {
  const c = cvs(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); return t;
}
// camisa: cor principal e o desenho do clube (listras, metades, faixas…); a textura dá a volta no tronco
function kitTexture(k) {
  const c = cvs(256, 128), g = c.getContext('2d'), pat = k[2]; g.fillStyle = k[0]; g.fillRect(0, 0, 256, 128); g.fillStyle = k[1];
  if (pat === 'v') for (let i = 0; i < 10; i++) { if (i % 2) g.fillRect(i * 25.6, 0, 25.6, 128); }
  else if (pat === 'h') { g.fillRect(64, 0, 128, 128); }
  else if (pat === 'c') { g.fillRect(46, 0, 36, 128); g.fillRect(174, 0, 36, 128); }
  else if (pat === 'z') for (let i = 0; i < 4; i++) { if (i % 2) g.fillRect(0, i * 32, 256, 32); }
  else if (pat === 'b') g.fillRect(0, 44, 256, 34);
  else if (pat === 'd') { g.beginPath(); g.moveTo(0, 100); g.lineTo(80, 0); g.lineTo(118, 0); g.lineTo(38, 128); g.lineTo(0, 128); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, 0, 256, 10); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 118, 256, 10); // gola e barra
  return tex(c);
}
function numTexture(n, col) {
  const c = cvs(128, 128), g = c.getContext('2d'); g.font = '900 86px Outfit, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeText(String(n), 64, 70); g.fillStyle = col; g.fillText(String(n), 64, 70); return tex(c);
}
const lumOf = h => { const n = parseInt(String(h).slice(1), 16); return 0.3 * (n >> 16 & 255) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255); };

export class Pit3D {
  constructor(box, opts = {}) {
    this.box = box; this.canvas = document.createElement('canvas'); this.canvas.id = 'fl-cv3'; this.canvas.className = 'fl-cv3';
    box.insertBefore(this.canvas, box.firstChild);
    this.qn = opts.lite ? 'baixo' : (opts.q && Q3[opts.q] ? opts.q : 'alto'); this.Q = Q3[this.qn];
    this.r = new T.WebGLRenderer({ canvas: this.canvas, antialias: this.Q.aa, alpha: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = T.SRGBColorSpace; this.r.toneMapping = ACES; this.r.toneMappingExposure = 1.0;
    this.r.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1.6, 1, 900); this.cam.position.set(0, 34, 88);
    this.fr = []; this.onLost = null; this.onSlow = null; this.onQuality = null; this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (this.onLost) this.onLost(); });
    this.pl = {}; this.kitKey = ''; this.cache = {}; this.camX = null; this.sz = ''; this.t0 = performance.now();
    this.u = { time: { value: 0 }, jump: { value: 0 }, jumpA: { value: 0 } };
    try { const pm = new T.PMREMGenerator(this.r); this.env = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; pm.dispose(); } catch { this.env = null; }
    this.build(); this.applyQuality();
  }
  // troca de qualidade na hora (sombras, resolução, torcida, bloom)
  setQualityName(q) { if (!Q3[q] || q === this.qn) return; this.qn = q; this.Q = Q3[q]; this.sz = ''; this.applyQuality(); }
  setQuality(lite) { if (lite) this.setQualityName('baixo'); }
  applyQuality() {
    const Q = this.Q;
    this.r.shadowMap.enabled = !!Q.shadow; this.sun.castShadow = !!Q.shadow;
    if (Q.shadow) { this.sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.scene.environment = Q.pbr ? this.env : null; this.scene.environmentIntensity = 0.32; // reflexo do ambiente bem leve (sem lavar as cores)
    for (const c of this.crowds || []) c.mesh.count = Math.floor(c.max * Q.crowd);
    if (this.blobs) this.blobs.visible = !Q.shadow;
    this.composer = null;
    if (Q.bloom) { try { const cp = new T.EffectComposer(this.r); cp.addPass(new T.RenderPass(this.scene, this.cam)); this.bloom = new T.UnrealBloomPass(new T.Vector2(512, 512), 0.3, 0.35, 0.95); cp.addPass(this.bloom); cp.addPass(new T.OutputPass()); this.composer = cp; } catch { this.composer = null; } }
    this.fr = []; this.warned = 0;
  }
  mat(c, rough = 0.8, metal = 0) {
    const k = 'm' + c + rough + metal; if (this.cache[k]) return this.cache[k];
    return (this.cache[k] = new T.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }));
  }
  build() {
    const sc = this.scene, Q = this.Q;
    this.hemi = new T.HemisphereLight(0xcfe6ff, 0x1d3a22, 0.7); sc.add(this.hemi);
    const sun = this.sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(-20, 60, 30);
    const sh = sun.shadow; sh.mapSize.set(2048, 2048); const cm = sh.camera; cm.left = -62; cm.right = 62; cm.top = 44; cm.bottom = -44; cm.near = 10; cm.far = 200; sh.bias = -0.0003; sh.normalBias = 0.02;
    sc.add(sun); sc.add(sun.target);
    // céu: domo com degradê (muda com o horário) e cidade ao fundo
    { const c = cvs(4, 256); this.skyC = c; this.skyT = tex(c); const dome = new T.Mesh(new T.SphereGeometry(480, 24, 16), new T.MeshBasicMaterial({ map: this.skyT, side: 1, fog: false, depthWrite: false })); dome.position.y = -40; sc.add(dome); this.dome = dome; }
    { const c = cvs(2048, 128), g = c.getContext('2d'); for (let i = 0; i < 160; i++) { const x = rnd() * 2048, w = 14 + rnd() * 40, h = 20 + rnd() * 100; g.fillStyle = `rgb(${18 + rnd() * 20},${22 + rnd() * 20},${32 + rnd() * 20})`; g.fillRect(x, 128 - h, w, h); g.fillStyle = 'rgba(255,214,140,.55)'; for (let k = 0; k < h * w / 90; k++) if (rnd() < 0.3) g.fillRect(x + 2 + rnd() * (w - 4), 128 - h + 3 + rnd() * (h - 6), 2, 3); }
      const t = tex(c, [3, 1]); const city = new T.Mesh(new T.CylinderGeometry(330, 330, 70, 48, 1, true), new T.MeshBasicMaterial({ map: t, transparent: true, side: 1, fog: false, depthWrite: false })); city.position.y = 10; sc.add(city); this.city = city; }
    // gramado e entorno (pista ao redor mais escura)
    const pt = pitchTexture(Q.grass); try { pt.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); } catch { /* */ }
    this.pitchM = new T.MeshStandardMaterial({ map: pt, roughness: 0.92, metalness: 0 });
    const pitch = new T.Mesh(new T.PlaneGeometry(L, WD), this.pitchM); pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; sc.add(pitch);
    this.apronM = new T.MeshStandardMaterial({ color: 0x27713a, roughness: 0.95 });
    const apron = new T.Mesh(new T.PlaneGeometry(L + 30, WD + 26), this.apronM); apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02; apron.receiveShadow = true; sc.add(apron);
    const track = new T.Mesh(new T.PlaneGeometry(L + 60, WD + 56), this.mat('#3b4048', 0.95)); track.rotation.x = -Math.PI / 2; track.position.y = -0.05; track.receiveShadow = true; sc.add(track);
    // poças de chuva (aparecem só na chuva): espelhos escuros brilhantes
    this.puddles = new T.Group(); { const pm = new T.MeshStandardMaterial({ color: 0x10202a, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.55 }); for (let i = 0; i < 9; i++) { const m = new T.Mesh(new T.CircleGeometry(1.4 + rnd() * 2.2, 20), pm); m.rotation.x = -Math.PI / 2; m.scale.set(1, 0.6 + rnd() * 0.5, 1); m.position.set((rnd() - 0.5) * L * 0.9, 0.012, (rnd() - 0.5) * WD * 0.85); this.puddles.add(m); } } sc.add(this.puddles);
    // gols com rede
    const post = this.mat('#f7f7f7', 0.35, 0.1), netT = (() => { const c = cvs(64, 64), g = c.getContext('2d'); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); return tex(c, [22, 7]); })();
    const netM = new T.MeshBasicMaterial({ map: netT, transparent: true, side: T.DoubleSide, depthWrite: false });
    this.goals = [];
    for (const s of [-1, 1]) {
      const g = new T.Group(); g.position.x = s * L / 2;
      for (const z of [-3.66, 3.66]) { const p = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 2.44, 12), post); p.position.set(0, 1.22, z); p.castShadow = true; g.add(p); }
      const bar = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 7.44, 12), post); bar.rotation.x = Math.PI / 2; bar.position.set(0, 2.44, 0); bar.castShadow = true; g.add(bar);
      for (const z of [-3.66, 3.66]) { const bk = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.6, 6), post); bk.rotation.z = s * 0.72; bk.position.set(s * 0.95, 1.6, z); g.add(bk); }
      const back = new T.Mesh(new T.PlaneGeometry(7.32, 2.0), netM); back.position.set(s * 2.0, 1.0, 0); back.rotation.y = Math.PI / 2; g.add(back); g.userData.back = back;
      const top = new T.Mesh(new T.PlaneGeometry(2.1, 7.32), netM); top.rotation.x = Math.PI / 2; top.rotation.y = s * 0.15; top.position.set(s * 1.0, 2.32, 0); g.add(top);
      for (const z of [-3.66, 3.66]) { const sd = new T.Mesh(new T.PlaneGeometry(2.1, 2.44), netM); sd.position.set(s * 1.05, 1.22, z); g.add(sd); }
      sc.add(g); this.goals.push(g);
    }
    // bandeirinhas de escanteio
    for (const [x, z] of [[-L / 2, -WD / 2], [L / 2, -WD / 2], [-L / 2, WD / 2], [L / 2, WD / 2]]) { const p = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1.5, 6), this.mat('#f2f2f2')); p.position.set(x, 0.75, z); sc.add(p); const f = new T.Mesh(new T.PlaneGeometry(0.4, 0.3), new T.MeshStandardMaterial({ color: 0xffd400, side: T.DoubleSide })); f.position.set(x + 0.2, 1.35, z); sc.add(f); }
    // placas de LED em volta do campo (brilham de noite; o texto anda)
    this.adT = adTexture(); this.adM = new T.MeshStandardMaterial({ map: this.adT, emissive: 0xffffff, emissiveMap: this.adT, emissiveIntensity: 0.55, roughness: 0.5 });
    const ad = (w, x, z, ry) => { const m = new T.Mesh(new T.BoxGeometry(w, 0.9, 0.15), [this.mat('#15181d'), this.mat('#15181d'), this.mat('#15181d'), this.mat('#15181d'), this.adM, this.mat('#15181d')]); m.position.set(x, 0.45, z); m.rotation.y = ry; m.castShadow = true; sc.add(m); };
    ad(L + 12, 0, WD / 2 + 4.5, Math.PI); ad(L + 12, 0, -WD / 2 - 4.5, 0); ad(WD + 8, L / 2 + 5.5, 0, -Math.PI / 2); ad(WD + 8, -L / 2 - 5.5, 0, Math.PI / 2);
    // bancos de reservas cobertos
    for (const s of [-1, 1]) { const b = new T.Group(); const shell = new T.Mesh(new T.BoxGeometry(9, 2.2, 1.8), new T.MeshStandardMaterial({ color: 0x2b3a48, transparent: true, opacity: 0.6, roughness: 0.2, metalness: 0.3 })); shell.position.y = 1.1; b.add(shell); const seat = new T.Mesh(new T.BoxGeometry(8.6, 0.5, 1.2), this.mat('#20262f')); seat.position.y = 0.3; b.add(seat); b.position.set(s * 9, 0, WD / 2 + 2.6); sc.add(b); }
    // arquibancadas: anel inferior em degraus (cadeiras), anel superior no fundo, cobertura com fileira de luzes, torcida 3D
    this.stands = []; this.crowds = []; this.seatMs = [];
    const crowdGeo = new T.CapsuleGeometry(0.2, 0.42, 2, 6);
    const crowdMat = new T.MeshLambertMaterial({ color: 0xffffff });
    crowdMat.onBeforeCompile = sh2 => { // a torcida pula (gol e ataque perigoso), cada um no seu tempo
      sh2.uniforms.uTime = this.u.time; sh2.uniforms.uJump = this.u.jump; sh2.uniforms.uJumpA = this.u.jumpA;
      sh2.vertexShader = 'uniform float uTime; uniform float uJump; uniform float uJumpA;\n' + sh2.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3][0] * 0.71 + instanceMatrix[3][2] * 1.37;
        float side = step(0.0, instanceMatrix[3][2]);
        float j = mix(uJumpA, uJump, side);
        transformed.y += j * abs(sin(uTime * 7.0 + ph)) * 0.45 + 0.03 * sin(uTime * 1.3 + ph * 3.0);
        #endif`);
    };
    const tier = (cx, cz, w, nx, nz, rows, rise0, d0, stepH, stepD, home) => {
      // degraus (uma rampa com textura de cadeiras) + torcida em cima de cada fileira
      const run = rows * stepD, rise = rows * stepH, len = Math.hypot(run, rise);
      const sm = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }); this.seatMs.push(sm);
      const m = new T.Mesh(new T.PlaneGeometry(w, len), sm);
      const n = new T.Vector3(-nx * rise, run, -nz * rise).normalize();
      m.position.set(cx + nx * (d0 + run / 2), rise0 + rise / 2, cz + nz * (d0 + run / 2)); m.lookAt(m.position.clone().add(n)); m.receiveShadow = true; sc.add(m); this.stands.push(m);
      // muro de baixo e lateral
      const wall = new T.Mesh(new T.BoxGeometry(nz ? w : 0.5, rise0 + 0.2, nz ? 0.5 : w), this.mat('#2b3038')); wall.position.set(cx + nx * d0, (rise0 + 0.2) / 2, cz + nz * d0); sc.add(wall);
      const per = Math.floor(w / 0.72), max = per * rows, im = new T.InstancedMesh(crowdGeo, crowdMat, max), o3 = new T.Object3D(), col = new T.Color();
      let k = 0;
      for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) {
        if (rnd() < 0.08) continue; // cadeira vazia
        const along = -w / 2 + (i + 0.5 + (r % 2) * 0.4) * (w / per), out = d0 + (r + 0.55) * stepD, y = rise0 + (r + 0.5) * stepH + 0.42;
        o3.position.set(cx + nx * out + (nz ? along : 0), y, cz + nz * out + (nx ? along : 0)); o3.rotation.set(0, rnd() * 0.6 - 0.3, 0); o3.scale.setScalar(0.92 + rnd() * 0.2); o3.updateMatrix();
        im.setMatrixAt(k, o3.matrix); im.setColorAt(k, col.set(0xffffff)); k++;
      }
      // embaralha a ordem para que "count" menor (qualidade Média) tire gente de todo o anel, não só das últimas fileiras
      { const idx = [...Array(k).keys()]; for (let i = k - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } const mats = idx.map(i => { const mm = new T.Matrix4(); im.getMatrixAt(i, mm); return mm; }); mats.forEach((mm, i) => im.setMatrixAt(i, mm)); }
      im.count = k; im.instanceMatrix.needsUpdate = true; sc.add(im); this.crowds.push({ mesh: im, max: k, home, nz });
      return { run, rise };
    };
    const t1 = tier(0, WD / 2 + 6, L + 34, 0, 1, 12, 1.2, 1, 0.62, 0.9, true);   // perto da câmera (baixo, para não tapar)
    tier(0, -WD / 2 - 6, L + 34, 0, -1, 20, 1.2, 1, 0.75, 0.95, false);           // fundo, anel inferior
    const up = tier(0, -WD / 2 - 6, L + 26, 0, -1, 14, 18, 24, 0.85, 1.0, false);  // fundo, anel superior
    tier(L / 2 + 6, 0, WD + 18, 1, 0, 18, 1.2, 1, 0.75, 0.95, true); tier(-L / 2 - 6, 0, WD + 18, -1, 0, 18, 1.2, 1, 0.75, 0.95, false);
    void t1; void up;
    // cobertura do fundo e das cabeceiras com faixa de luz
    this.roofLights = [];
    const roof = (cx, cz, w, d, y, nx, nz) => {
      const r = new T.Mesh(new T.BoxGeometry(nz ? w : d, 0.8, nz ? d : w), this.mat('#1c2128', 0.6, 0.4)); r.position.set(cx, y, cz); r.castShadow = false; sc.add(r);
      const lt = new T.Mesh(new T.BoxGeometry(nz ? w * 0.96 : 0.4, 0.25, nz ? 0.4 : w * 0.96), new T.MeshBasicMaterial({ color: 0xfff3d0 })); lt.position.set(cx - nx * (d / 2 - 0.5), y - 0.5, cz - nz * (d / 2 - 0.5)); sc.add(lt); this.roofLights.push(lt);
      for (let i = -2; i <= 2; i++) { const p = new T.Mesh(new T.CylinderGeometry(0.35, 0.35, y, 8), this.mat('#2a3038')); p.position.set(cx + (nz ? i * w / 5 : nx * d / 2), y / 2, cz + (nx ? i * w / 5 : nz * d / 2)); sc.add(p); }
    };
    roof(0, -WD / 2 - 6 - 30, L + 30, 22, 33, 0, -1); roof(L / 2 + 6 + 12, 0, WD + 16, 14, 17, 1, 0); roof(-L / 2 - 6 - 12, 0, WD + 16, 14, 17, -1, 0);
    // torres de refletores com brilho (sprite) e luz de verdade à noite
    this.lamps = []; this.glows = []; const gT = glowTexture();
    for (const [x, z] of [[-L / 2 - 16, -WD / 2 - 16], [L / 2 + 16, -WD / 2 - 16], [-L / 2 - 16, WD / 2 + 16], [L / 2 + 16, WD / 2 + 16]]) {
      const t = new T.Mesh(new T.CylinderGeometry(0.45, 0.8, 44, 10), this.mat('#59616c', 0.5, 0.5)); t.position.set(x, 22, z); sc.add(t);
      const hgr = new T.Group(); hgr.position.set(x, 45, z); hgr.lookAt(0, 6, 0); sc.add(hgr);
      const frame = new T.Mesh(new T.BoxGeometry(9, 4.8, 0.6), this.mat('#2a2f36', 0.5, 0.6)); hgr.add(frame);
      const face = new T.Mesh(new T.PlaneGeometry(8.4, 4.2), new T.MeshBasicMaterial({ color: 0xfff6dc })); face.position.z = 0.32; hgr.add(face); this.lamps.push(face);
      const sp = new T.Sprite(new T.SpriteMaterial({ map: gT, color: 0xfff1cf, transparent: true, depthWrite: false, blending: ADD, fog: false })); sp.scale.set(26, 26, 1); sp.position.set(x, 45, z); sc.add(sp); this.glows.push(sp);
    }
    // bola e sombra redonda da bola (sempre) + sombras redondas dos jogadores (quando não há sombra de verdade)
    this.ballM = new T.Mesh(new T.SphereGeometry(0.16, 24, 18), new T.MeshStandardMaterial({ map: ballTexture(), roughness: 0.45 })); this.ballM.castShadow = true; sc.add(this.ballM);
    const bT = blobTexture(); this.blobM = new T.MeshBasicMaterial({ map: bT, transparent: true, depthWrite: false });
    this.ballBlob = new T.Mesh(new T.PlaneGeometry(0.7, 0.7), this.blobM); this.ballBlob.rotation.x = -Math.PI / 2; this.ballBlob.position.y = 0.02; sc.add(this.ballBlob);
    this.blobs = new T.InstancedMesh(new T.PlaneGeometry(1.1, 1.1), this.blobM, 32); this.blobs.count = 0; sc.add(this.blobs);
    // chuva e neve: gotas instanciadas que caem no shader (uma chamada de desenho)
    const rainMat = new T.MeshBasicMaterial({ color: 0xcfe0f0, transparent: true, opacity: 0.45, depthWrite: false, fog: false });
    rainMat.onBeforeCompile = sh2 => { sh2.uniforms.uTime = this.u.time; sh2.uniforms.uSpd = this.rainSpd = { value: 22 }; sh2.vertexShader = 'uniform float uTime; uniform float uSpd;\n' + sh2.vertexShader.replace('#include <project_vertex>', `
      #ifdef USE_INSTANCING
      vec4 ip = instanceMatrix[3]; float yy = mod(ip.y - uTime * uSpd, 34.0) - 2.0; vec3 base = vec3(ip.x + sin(uTime * 0.7 + ip.z) * (40.0 - uSpd) * 0.02, yy, ip.z);
      vec4 mvPosition = modelViewMatrix * vec4(base + position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #else
      #include <project_vertex>
      #endif`); };
    this.rain = new T.InstancedMesh(new T.BoxGeometry(0.03, 0.7, 0.03), rainMat, 2600);
    { const o3 = new T.Object3D(); for (let i = 0; i < 2600; i++) { o3.position.set((rnd() - 0.5) * 140, rnd() * 34, (rnd() - 0.5) * 100); o3.updateMatrix(); this.rain.setMatrixAt(i, o3.matrix); } }
    this.rain.frustumCulled = false; this.rain.visible = false; sc.add(this.rain);
  }
  // jogador com corpo arredondado: tronco, ombros, braços e pernas em cápsulas, número nas costas, cabelo (6 estilos)
  person(o, k, isGk, isRef) {
    const root = new T.Group(), sc = 0.95 + hashN(o.id + 'h') * 0.12, bw = 0.92 + hashN(o.id + 'b') * 0.16;
    const skin = SKIN[Math.floor(hashN(o.id + 's') * SKIN.length)], hair = HAIR[Math.floor(hashN(o.id + 'c') * HAIR.length)], boot = BOOT[Math.floor(hashN(o.id + 'b2') * BOOT.length)], hs = Math.floor(hashN(o.id + 'hs') * 6);
    const shirtC = k[0], shortsC = isRef ? '#111111' : (k[3] || '#111'), sockC = isRef ? '#111111' : isGk ? shirtC : (k[2] === 'z' || k[2] === 'v' ? k[1] : k[0]);
    const m = (c, r = 0.75) => this.mat(c, r), kc = k.join(), shirtM = this.cache['s' + kc] || (this.cache['s' + kc] = new T.MeshStandardMaterial({ map: kitTexture(k), roughness: 0.72 }));
    const CAP = (r, h, c) => { const me = new T.Mesh(this.cache['cg' + r + h] || (this.cache['cg' + r + h] = new T.CapsuleGeometry(r, h, 3, 10)), c); me.castShadow = !!this.Q.shadow; return me; };
    const body = new T.Group(); root.add(body);
    const torso = new T.Mesh(this.cache['tg' + bw.toFixed(2)] || (this.cache['tg' + bw.toFixed(2)] = new T.CylinderGeometry(0.26 * bw, 0.2 * bw, 0.56, 16, 1)), shirtM); torso.position.y = 1.13; torso.castShadow = !!this.Q.shadow; body.add(torso);
    const chest = new T.Mesh(this.cache['ch'] || (this.cache['ch'] = new T.SphereGeometry(0.235, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), shirtM); chest.scale.set(bw, 0.35, 0.75); chest.position.y = 1.41; body.add(chest);
    torso.scale.z = 0.72;
    if (o.num) { const nk = 'n' + o.num + (lumOf(shirtC) > 150 ? 'd' : 'l'), nm = this.cache[nk] || (this.cache[nk] = new T.MeshBasicMaterial({ map: numTexture(o.num, lumOf(shirtC) > 150 ? '#141414' : '#ffffff'), transparent: true, depthWrite: false })); const np = new T.Mesh(this.cache['npg'] || (this.cache['npg'] = new T.PlaneGeometry(0.3, 0.3)), nm); np.position.set(0, 1.18, -0.175 * bw); np.rotation.y = Math.PI; body.add(np); }
    const shorts = new T.Mesh(this.cache['sg'] || (this.cache['sg'] = new T.CylinderGeometry(0.2, 0.22, 0.24, 14)), m(shortsC)); shorts.scale.z = 0.75; shorts.scale.x = bw; shorts.position.y = 0.78; shorts.castShadow = !!this.Q.shadow; body.add(shorts);
    const neck = new T.Mesh(this.cache['nk'] || (this.cache['nk'] = new T.CylinderGeometry(0.05, 0.06, 0.1, 8)), m(skin)); neck.position.y = 1.47; body.add(neck);
    const head = new T.Mesh(this.cache['hd'] || (this.cache['hd'] = new T.SphereGeometry(0.115, 18, 14)), m(skin, 0.6)); head.scale.set(0.92, 1.05, 1); head.position.y = 1.6; head.castShadow = !!this.Q.shadow; body.add(head);
    const hm = m(hair, 0.85);
    if (!isRef && hs === 1) { const af = new T.Mesh(this.cache['af'] || (this.cache['af'] = new T.SphereGeometry(0.16, 14, 10)), hm); af.position.set(0, 1.66, -0.02); body.add(af); }
    else if (!isRef && hs === 2) { const mo = new T.Mesh(this.cache['mo'] || (this.cache['mo'] = new T.BoxGeometry(0.05, 0.07, 0.22)), hm); mo.position.set(0, 1.72, 0); body.add(mo); }
    else if (!isRef && hs === 3) { const bn = new T.Mesh(this.cache['bn'] || (this.cache['bn'] = new T.SphereGeometry(0.05, 8, 6)), hm); bn.position.set(0, 1.68, -0.12); body.add(bn); const cp = new T.Mesh(this.cache['cp'] || (this.cache['cp'] = new T.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), hm); cp.position.y = 1.61; body.add(cp); }
    else if (isRef || hs !== 4) { const cp = new T.Mesh(this.cache['cp'] || (this.cache['cp'] = new T.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), hm); cp.position.y = 1.61; cp.rotation.x = -0.2; body.add(cp); }
    const sleeveC = isGk ? shirtC : (k[2] === 'l' ? k[1] : shirtC);
    const arm = side => {
      const sh = new T.Group(); sh.position.set(side * 0.27 * bw, 1.36, 0);
      const ball = new T.Mesh(this.cache['shb'] || (this.cache['shb'] = new T.SphereGeometry(0.075, 10, 8)), side ? shirtM : shirtM); sh.add(ball);
      const up = CAP(0.062, 0.19, m(sleeveC)); up.position.y = -0.14; sh.add(up);
      const el = new T.Group(); el.position.y = -0.29; sh.add(el);
      const lo = CAP(0.047, 0.2, m(isGk ? sleeveC : skin, 0.6)); lo.position.y = -0.13; el.add(lo);
      const hand = new T.Mesh(this.cache['hn'] || (this.cache['hn'] = new T.SphereGeometry(0.05, 8, 6)), m(isGk ? '#f4f4f4' : skin, 0.6)); hand.position.y = -0.29; hand.scale.setScalar(isGk ? 1.45 : 1); el.add(hand);
      body.add(sh); return { sh, el };
    };
    const leg = side => {
      const hip = new T.Group(); hip.position.set(side * 0.1 * bw, 0.78, 0);
      const th = CAP(0.088, 0.2, m(skin, 0.6)); th.position.y = -0.18; hip.add(th);
      const kn = new T.Group(); kn.position.y = -0.36; hip.add(kn);
      const sk = CAP(0.068, 0.27, m(sockC)); sk.position.y = -0.18; kn.add(sk);
      const ft = new T.Mesh(this.cache['ft'] || (this.cache['ft'] = new T.RoundedBoxGeometry(0.11, 0.08, 0.27, 2, 0.03)), m(boot, 0.4)); ft.position.set(0, -0.4, 0.05); ft.castShadow = !!this.Q.shadow; kn.add(ft);
      body.add(hip); return { hip, kn };
    };
    const A = [arm(-1), arm(1)], Lg = [leg(-1), leg(1)];
    root.scale.set(sc, sc, sc);
    this.scene.add(root);
    return { root, body, A, Lg, ph: Math.random() * 6, ang: o.home ? Math.PI / 2 : -Math.PI / 2, sp: 0, id: o.id };
  }
  kits(S, KH, KA) {
    const key = KH.join() + KA.join(); if (key === this.kitKey) return; this.kitKey = key;
    for (const id in this.pl) this.scene.remove(this.pl[id].root); this.pl = {};
    // torcida com as cores dos dois times (a casa em mais lugares), roupas comuns misturadas
    const pal = (k, other) => [k[0], k[0], k[0], k[1], '#2a313b', '#e8e8e8', '#3d4a66', '#6b3b2b', other[0]];
    for (const c of this.crowds) { const P = c.home ? pal(KH, KA) : rnd() < 0.5 ? pal(KH, KA) : pal(KA, KH), col = new T.Color(); for (let i = 0; i < c.max; i++) c.mesh.setColorAt(i, col.set(P[Math.floor(rnd() * P.length)])); c.mesh.instanceColor.needsUpdate = true; }
    const st = seatTexture(KH[0], KH[1]); for (const sm of this.seatMs) { if (sm.map) sm.map.dispose(); sm.map = st; sm.needsUpdate = true; }
  }
  size(W, H, dpr) {
    const k = W + 'x' + H + '@' + dpr + this.qn; if (k === this.sz) return; this.sz = k; this.r.setPixelRatio(Math.min(dpr, this.Q.px)); this.r.setSize(W, H, false);
    if (this.composer) { this.composer.setPixelRatio(Math.min(dpr, this.Q.px)); this.composer.setSize(W, H); }
    this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px'; this.cam.aspect = W / H; this.cam.updateProjectionMatrix();
  }
  sky(tod, kind) {
    const key = tod + kind; if (this._sk === key) return; this._sk = key;
    const g = this.skyC.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    const C = tod === 'tarde' ? ['#3f86d8', '#8fc0ea', '#d6ecfb'] : tod === 'entardecer' ? ['#1c2650', '#c4627a', '#f7b46a'] : ['#02050c', '#0a1430', '#1a2a4a'];
    const gray = kind === 'chuva' || kind === 'neblina' || kind === 'neve';
    gr.addColorStop(0, gray ? '#3a4452' : C[0]); gr.addColorStop(0.55, gray ? '#6b7684' : C[1]); gr.addColorStop(1, gray ? '#9aa4b0' : C[2]);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); this.skyT.needsUpdate = true;
    if (tod === 'noite' && !gray) { g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 40; i++) g.fillRect(Math.floor(rnd() * 4), Math.floor(rnd() * 90), 1, 1); }
    this.city.material.opacity = tod === 'tarde' ? 0.55 : 1;
  }
  // E = { W, H, dpr, now, dt, KH, KA, lite, narrow, q }
  render(S, M, E) {
    const { now, KH, KA } = E; const dt = Math.min(0.05, E.dt || 0.016);
    if (E.lite && this.qn !== 'baixo') this.setQualityName('baixo'); else if (!E.lite && E.q && Q3[E.q] && E.q !== this.qn && !this.autoDown) this.setQualityName(E.q);
    this.size(E.W, E.H, E.dpr || 1); this.kits(S, KH, KA);
    const wx = S.wx || { tod: 'noite', kind: 'limpo' }, tod = wx.tod, day = tod === 'tarde', dusk = tod === 'entardecer', night = !day && !dusk, wet = wx.kind === 'chuva', snow = wx.kind === 'neve', fogK = wx.kind === 'neblina';
    this.sky(tod, wx.kind);
    const fogC = fogK ? 0x8f99a5 : day ? 0xbcd6ee : dusk ? 0xd89a7a : 0x0b1224;
    if (!this.scene.fog || this._fk !== fogK + tod) { this._fk = fogK + tod; this.scene.fog = fogK ? new T.Fog(fogC, 35, 150) : new T.Fog(fogC, night ? 220 : 260, 640); }
    this.scene.background = new T.Color(fogC);
    this.u.time.value = (now - this.t0) / 1000;
    // luz: sol de tarde, entardecer laranja de lado, noite com refletores (luz branca de cima) e brilho
    this.hemi.intensity = day ? 0.55 : dusk ? 0.45 : 0.26; this.hemi.color.set(day ? 0xdff0ff : dusk ? 0xffd2a8 : 0xb9cff5); this.hemi.groundColor.set(0x1d3a22);
    this.sun.intensity = (day ? 1.75 : dusk ? 1.45 : 1.4) * (wet || fogK || snow ? 0.72 : 1);
    this.sun.color.set(day ? 0xfff3d6 : dusk ? 0xffb070 : 0xf2f6ff);
    const cx0 = this.camX || 0;
    if (night) this.sun.position.set(cx0 - 10, 70, 12); else this.sun.position.set(cx0 + (dusk ? -60 : -24), dusk ? 24 : 64, dusk ? 34 : 30);
    this.sun.target.position.set(cx0, 0, 0);
    this.r.toneMappingExposure = day ? 0.92 : dusk ? 0.95 : 0.9;
    for (const l of this.lamps) l.material.color.set(day ? 0x8f8a7c : 0xfff6dc);
    for (const gl of this.glows) gl.visible = !day && gl.position.z < 0; // só as torres do fundo (as da frente ficariam na cara da câmera) for (const gl of this.glows) gl.material.opacity = night ? 1 : 0.55;
    for (const l of this.roofLights) l.material.color.set(day ? 0x6c6c66 : 0xfff3d0);
    this.adM.emissiveIntensity = day ? 0.25 : 0.75; this.adT.offset.x = (this.u.time.value * 0.02) % 1;
    if (this.bloom) this.bloom.strength = night ? 0.38 : dusk ? 0.22 : 0.08;
    // gramado molhado brilha; poças só na chuva; neve deixa o campo mais claro
    this.pitchM.roughness = wet ? 0.55 : 0.92; this.pitchM.color.set(snow ? 0xdfe8ea : 0xffffff); this.puddles.visible = wet;
    this.rain.visible = (wet || snow) && this.Q.rain > 0; this.rain.count = Math.min(2600, this.Q.rain); this.rain.material.color.set(snow ? 0xffffff : 0xcfe0f0); this.rain.material.opacity = snow ? 0.85 : 0.4;
    if (this.rainSpd) this.rainSpd.value = snow ? 3.5 : 24; this.rain.position.x = cx0;
    // torcida: pula no gol e quando a casa ataca perto da área
    const party = S.cele && now < S.cele.until ? S.cele : null, B = S.ball, homeAtk = S.poss === 'h' && B.x > 0.78, awayAtk = S.poss === 'a' && B.x < 0.22;
    const jH = party ? (party.side === 'h' ? 1 : 0.1) : homeAtk ? 0.35 : 0, jA = party ? (party.side === 'a' || party.s === 'a' ? 1 : 0.1) : awayAtk ? 0.35 : 0;
    this.u.jump.value += (jH - this.u.jump.value) * Math.min(1, dt * 4); this.u.jumpA.value += (jA - this.u.jumpA.value) * Math.min(1, dt * 4);
    // rede estufa quando a bola entra
    for (const [i, g] of this.goals.entries()) { const bk = g.userData.back, nh = S.netHit, hit = nh && now - nh.t < 1100 && ((nh.side === 'h') === (i === 1)) ? Math.sin(Math.min(1, (now - nh.t) / 180) * Math.PI / 2) * (1 - (now - nh.t) / 1100) : 0; bk.scale.set(1, 1, 1); bk.position.x = (i ? 1 : -1) * (2.0 + hit * 0.45); }
    // bola
    const bx = wx3(B.x), bz = wz3(B.y), by = 0.16 + (B.z || 0);
    if (this._bx == null) { this._bx = bx; this._bz = bz; }
    const vx = (bx - this._bx) / Math.max(dt, 0.001), vz = (bz - this._bz) / Math.max(dt, 0.001); this._bx = bx; this._bz = bz;
    this.ballM.position.set(bx, by, bz); const spd = Math.hypot(vx, vz);
    if (spd > 0.05 && spd < 60) { const ax = new T.Vector3(vz, 0, -vx).normalize(); this.ballM.rotateOnWorldAxis(ax, spd * dt / 0.16); }
    this.ballBlob.position.set(bx, 0.02, bz); const bs = 1 + (B.z || 0) * 0.35; this.ballBlob.scale.set(bs, bs, 1); this.ballBlob.material.opacity = 1;
    // jogadores
    const kick = S.kick && now - S.kick.t0 < 360 ? S.kick : null;
    const seen = new Set(), o3 = this._o3 || (this._o3 = new T.Object3D()); let nb = 0;
    const put = (o, p, k, isGk, isRef) => {
      let pp = this.pl[o.id]; if (!pp) pp = this.pl[o.id] = this.person(o, k, isGk, isRef);
      seen.add(o.id); pp.root.visible = true;
      const X = wx3(p.x), Z = wz3(p.y), vxm = (p.vx || 0) * L, vzm = (p.vy || 0) * WD, spm = Math.hypot(vxm, vzm);
      pp.root.position.set(X, 0, Z);
      if (!this.Q.shadow && nb < 32) { o3.position.set(X, 0.015, Z); o3.rotation.set(-Math.PI / 2, 0, 0); o3.scale.set(1, 0.8, 1); o3.updateMatrix(); this.blobs.setMatrixAt(nb++, o3.matrix); }
      const want = spm > 0.6 ? Math.atan2(vxm, vzm) : (p.face ? (p.face > 0 ? Math.PI / 2 : -Math.PI / 2) : pp.ang);
      let d = want - pp.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); pp.ang += d * Math.min(1, dt * (spm > 3 ? 9 : 4)); pp.root.rotation.y = pp.ang;
      const acc = (spm - pp.sp) / Math.max(dt, 0.001); pp.sp += (spm - pp.sp) * Math.min(1, dt * 8); const s = pp.sp;
      pp.ph += (1.6 + s * 0.85) * dt * (s > 0.3 ? 1 : 0); const sw = Math.sin(pp.ph * 2.2), amp = clamp(s / 6.5, 0, 1) * 0.95;
      pp.Lg[0].hip.rotation.x = sw * amp; pp.Lg[1].hip.rotation.x = -sw * amp;
      pp.Lg[0].kn.rotation.x = Math.max(0, -sw) * amp * 1.3 + amp * 0.15; pp.Lg[1].kn.rotation.x = Math.max(0, sw) * amp * 1.3 + amp * 0.15;
      pp.A[0].sh.rotation.x = -sw * amp * 0.9; pp.A[1].sh.rotation.x = sw * amp * 0.9; pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -0.3 - amp * 0.9;
      pp.A[0].sh.rotation.z = 0.08; pp.A[1].sh.rotation.z = -0.08;
      // inclina para frente correndo, para trás freando, e para dentro da curva
      const lean = clamp(s / 8, 0, 1) * 0.22 - clamp(-acc / 40, 0, 0.12); pp.body.rotation.x = lean; pp.body.rotation.z = clamp(-d * s * 0.03, -0.18, 0.18);
      pp.body.position.y = Math.abs(Math.cos(pp.ph * 2.2)) * amp * 0.06;
      pp.root.position.y = 0;
      if (kick && kick.id === o.id) { const u = (now - kick.t0) / 360, sw2 = u < 0.35 ? -(u / 0.35) * 0.95 : -0.95 + ((u - 0.35) / 0.65) * 2.3; pp.Lg[1].hip.rotation.x = sw2; pp.Lg[1].kn.rotation.x = u < 0.35 ? 0.9 : 0.1; pp.body.rotation.x = -0.12; pp.A[0].sh.rotation.z = 0.6; }
      if (S.trap && S.trap.id === o.id && now - S.trap.t0 < 380) { const u = (now - S.trap.t0) / 380, hi = Math.min(1, (S.trap.h || 0) + (S.trap.hEnd || 0) * 0.5); if (hi >= 0.72) { pp.body.rotation.x = -0.25 * Math.sin(Math.PI * u); pp.A[0].sh.rotation.z = 0.9; pp.A[1].sh.rotation.z = -0.9; } else { pp.Lg[1].hip.rotation.x = -(0.6 + hi) * Math.sin(Math.PI * u); pp.Lg[1].kn.rotation.x = 0.6 * Math.sin(Math.PI * u); } }
      if (party && party.by && o.n === party.by) { const u = (now - (party.t0 || now)) / 1000; pp.root.position.y = Math.abs(Math.sin(u * 5)) * 0.35; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -2.7; pp.A[0].sh.rotation.z = 0.35; pp.A[1].sh.rotation.z = -0.35; }
      if (S.gest && S.gest[o.id] && now < S.gest[o.id].until && !isGk) { const gs = S.gest[o.id]; if (gs.k === 'up') { pp.A[1].sh.rotation.x = -2.8; pp.A[1].el.rotation.x = 0; } else { pp.A[1].sh.rotation.z = -1.4; pp.A[1].el.rotation.x = 0; } }
      if (S.slide && S.slide.id === o.id && now < S.slide.until) { pp.body.rotation.x = -1.15; pp.root.position.y = -0.55; pp.Lg[1].hip.rotation.x = -1.4; pp.Lg[0].hip.rotation.x = -1.0; pp.Lg[0].kn.rotation.x = 0.6; }
      if (S.dive && S.dive.id === o.id) { const dv = S.dive, u = clamp((now - dv.t0) / 420, 0, 1); pp.root.rotation.z = (dv.dir || (dv.y < p.y ? -1 : 1)) * Math.sin(u * Math.PI / 2) * 1.35; pp.root.position.y = Math.sin(u * Math.PI) * 0.5 + 0.15 * u; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -2.9; } else pp.root.rotation.z = 0;
    };
    for (const id in S.meta) {
      const o = S.meta[id]; if (o.off) continue; const p = S.ps[id]; if (!p) continue;
      const kk = o.pos === 'GOL' ? [o.sd === 'h' ? '#e6c200' : '#17a2c9', '#ffffff', 'l', '#222222'] : (o.sd === 'h' ? KH : KA);
      put(o, p, kk, o.pos === 'GOL', false);
    }
    if (S.ref && S.refK) put({ id: 'ref', num: '', home: true, n: 'ref' }, S.ref, S.refK.k, false, true);
    for (const id in this.pl) if (!seen.has(id)) this.pl[id].root.visible = false;
    this.blobs.count = nb; this.blobs.instanceMatrix.needsUpdate = true;
    // câmera de TV: segue a bola como no 2D (S.camX / S.camZ calculados pelo fut-tv.js), um pouco mais baixa e perto no Alto
    const cx = wx3(S.camX != null ? S.camX : B.x); if (this.camX == null) this.camX = cx; this.camX += (cx - this.camX) * Math.min(1, dt * 10);
    const zoom = S.camZ || 1, VISm = (E.narrow ? 0.44 : 0.56) * zoom * L, hgt = 33 * (0.85 + 0.15 * zoom), aspect = E.W / E.H;
    this.cam.position.set(this.camX * 0.96, hgt, 84); this.cam.lookAt(this.camX, 0, 4);
    const d0 = this.cam.position.distanceTo(new T.Vector3(this.camX, 0, 4)), hf = 2 * Math.atan(VISm / 2 / d0);
    const fov = 2 * Math.atan(Math.tan(hf / 2) / aspect) * 180 / Math.PI; if (Math.abs(fov - this.cam.fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    if (S.shk && now - S.shk.t0 < 380) { const e = Math.exp(-(now - S.shk.t0) / 130) * S.shk.amp * 0.5; this.cam.position.x += Math.sin(now * 0.11) * e; this.cam.position.y += Math.cos(now * 0.1) * e; }
    const t0 = performance.now();
    if (this.composer) this.composer.render(); else this.r.render(this.scene, this.cam);
    // vigia: se ficar pesado, desce a qualidade sozinho (Alto → Médio → Baixo) e só no Baixo devolve para a TV
    if (this.lastT) { this.fr.push(t0 - this.lastT); if (this.fr.length > 90) { this.fr.shift(); const avg = this.fr.reduce((a, b) => a + b, 0) / this.fr.length;
      if (avg > 40 && this.qn !== 'baixo') { const nq = this.qn === 'alto' ? 'medio' : 'baixo'; this.autoDown = 1; this.setQualityName(nq); if (this.onQuality) this.onQuality(nq); }
      else if (avg > 90 && !this.warned) { this.warned = 1; if (this.onSlow) this.onSlow(); } } }
    this.lastT = t0;
  }
  dispose() { try { this.r.dispose(); if (this.r.forceContextLoss) this.r.forceContextLoss(); } catch { /* */ } if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas); }
}
