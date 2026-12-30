// Modo Treinador · ao vivo em 3D (v145): estádio com arquibancadas em degraus e torcida 3D, gramado com textura de corte,
// jogadores com corpo arredondado (cápsulas), materiais PBR com reflexo do ambiente, tone mapping de cinema, brilho nos
// refletores à noite (bloom, só no Alto), chuva/neve 3D, sombras e qualidade Baixo/Médio/Alto (e automática).
// Só desenha: lê a mesma simulação do fut-pitch.js (S.ps, S.ball, S.meta…, coordenadas 0..1); o placar/HUD continua no fut-tv.js por cima.
import * as T from './fut-three.js'; // v153: three.js completo (com animações) só para o futebol

const L = 105, WD = 68, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ACES = 4, ADD = 2; // T.ACESFilmicToneMapping e T.AdditiveBlending (constantes do three.js)
const hashN = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const hashM = s => { let h = Math.floor(hashN(s) * 4294967296); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; // v154: sorteio mais espalhado
const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5d', '#a96b43', '#8a5232', '#5c3822', '#3f2615'];
const HAIR = ['#14110f', '#2b1d12', '#4a3320', '#7a5a2c', '#b8914a', '#1b1b1b', '#6b2d14', '#d9c27a'];
const BOOT = ['#111111', '#f2f2f2', '#e8481c', '#1d7bd8', '#d6f022', '#e63d8c', '#ff9b1a'];
const wx3 = x => (x - 0.5) * L, wz3 = y => (y - 0.5) * WD;
// níveis de qualidade: o PC aguenta o Alto; o celular fica no Médio/Baixo
export const Q3 = {
  baixo: { px: 1, shadow: 0, crowd: 0, bloom: 0, aa: false, grass: 14, rain: 500, pbr: 0, ms: 0, fine: 0 },
  medio: { px: 1.25, shadow: 1024, crowd: 0.35, bloom: 0, aa: true, grass: 20, rain: 1200, pbr: 1, ms: 2, fine: 0, fl: 1 },
  alto: { px: 1.5, shadow: 2048, crowd: 1, bloom: 1, aa: true, grass: 26, rain: 2600, pbr: 1, ms: 4, fine: 1, fl: 2 }
};

function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rep) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
const rnd = (() => { let s = 12345; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();

// v226: sorteio próprio dos enfeites novos (não mexe na sequência do rnd antigo: estádios e torcida continuam iguais)
const rnd2 = (() => { let s = 9871; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
// v226: junta geometrias simples numa só (uma chamada de desenho); parts = [geometria, matriz, valor do atributo aArm]
function mergeG(parts) {
  const P = [], N = [], A = [], I = []; let off = 0;
  for (const [g, m, a] of parts) { if (m) g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, ix = g.index; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); A.push(a || 0); } if (ix) for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + off); else for (let i = 0; i < p.count; i++) I.push(i + off); off += p.count; g.dispose(); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.setAttribute('aArm', new T.Float32BufferAttribute(A, 1)); o.setIndex(I); return o;
}
const mTR = (x, y, z, sx, sy, sz) => new T.Matrix4().makeTranslation(x, y, z).multiply(new T.Matrix4().makeScale(sx || 1, sy || 1, sz || 1));
// v226: ruído suave (nuvens do céu)
const vnoise = (x, y, wrap) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, h = (a, b) => { let k = Math.imul((((a % wrap) + wrap) % wrap) * 374761393 + b * 668265263, 1274126177); k ^= k >>> 13; k = Math.imul(k, 1103515245); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; }, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v; };

// gramado: faixas de corte nos dois sentidos, variação de cor, desgaste na pequena área/meio e as marcações oficiais
function pitchTexture(PX) {
  const c = cvs(L * PX, WD * PX), g = c.getContext('2d'), w = c.width, h = c.height;
  g.fillStyle = '#467f33'; g.fillRect(0, 0, w, h); // v226: verde de grama natural (as faixas de corte vêm do shader)
  // manchas grandes e suaves (o gramado nunca é de uma cor só)
  for (let i = 0; i < 90; i++) { const x = rnd() * w, y = rnd() * h, r = (4 + rnd() * 10) * PX, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rnd() < 0.5 ? 'rgba(20,60,20,.10)' : 'rgba(150,210,110,.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  // fiapos de grama
  g.globalAlpha = 0.09; for (let i = 0; i < w * h / 160; i++) { g.fillStyle = rnd() < 0.5 ? '#0b2a0e' : '#c8f0a8'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 3); } g.globalAlpha = 1;
  // desgaste: pequena área, marca do pênalti e círculo central
  for (const [cx, cy, rx, ry] of [[2.5, WD / 2, 5, 9], [L - 2.5, WD / 2, 5, 9], [L / 2, WD / 2, 6, 5], [11, WD / 2, 2.5, 2.5], [L - 11, WD / 2, 2.5, 2.5]]) {
    const gr = g.createRadialGradient(cx * PX, cy * PX, 0, cx * PX, cy * PX, Math.max(rx, ry) * PX); gr.addColorStop(0, 'rgba(150,140,84,.26)'); gr.addColorStop(0.6, 'rgba(130,130,72,.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(cx * PX, cy * PX); g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); g.translate(-cx * PX, -cy * PX); g.fillStyle = gr; g.fillRect((cx - rx * 2) * PX, (cy - ry * 2) * PX, rx * 4 * PX, ry * 4 * PX); g.restore();
  }
  // v161: as linhas também ficam pintadas na textura (de longe a malha fina some entre os pixels); a malha (pitchLines) deixa nítido de perto
  g.strokeStyle = 'rgba(244,246,240,.8)'; g.fillStyle = 'rgba(244,246,240,.8)'; g.lineWidth = 0.12 * PX;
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
// v159: marcações oficiais como faixas de tinta (malhas finas logo acima da grama): ficam nítidas em qualquer zoom
function pitchLines() {
  const g = new T.Group(), m = new T.MeshStandardMaterial({ color: 0xf2f4ee, roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), W2 = 0.12, Y = 0.006;
  const wx = x => x - L / 2, wz = z => z - WD / 2;
  const seg = (x1, z1, x2, z2) => { const len = Math.hypot(x2 - x1, z2 - z1), wl = Math.abs(z2 - z1) < 0.01 ? W2 * 1.35 : W2, me = new T.Mesh(new T.PlaneGeometry(len + wl, wl), m); me.rotation.x = -Math.PI / 2; me.rotation.z = -Math.atan2(z2 - z1, x2 - x1); me.position.set(wx((x1 + x2) / 2), Y, wz((z1 + z2) / 2)); me.receiveShadow = true; g.add(me); };
  const arc = (cx, cz, r, a0, a1) => { const me = new T.Mesh(new T.RingGeometry(r - W2 / 2, r + W2 / 2, Math.max(12, Math.round((a1 - a0) * r * 3)), 1, -a1, a1 - a0), m); me.rotation.x = -Math.PI / 2; me.position.set(wx(cx), Y, wz(cz)); me.receiveShadow = true; g.add(me); };
  const dot = (cx, cz, r) => { const me = new T.Mesh(new T.CircleGeometry(r, 16), m); me.rotation.x = -Math.PI / 2; me.position.set(wx(cx), Y, wz(cz)); g.add(me); };
  const rect = (x, z, w, h) => { seg(x, z, x + w, z); seg(x, z + h, x + w, z + h); seg(x, z, x, z + h); seg(x + w, z, x + w, z + h); };
  rect(0.06, 0.06, L - 0.12, WD - 0.12); seg(L / 2, 0.06, L / 2, WD - 0.06); arc(L / 2, WD / 2, 9.15, 0, Math.PI * 2); dot(L / 2, WD / 2, 0.22);
  for (const sd of [0, 1]) { const x0 = sd ? L : 0, d = sd ? -1 : 1, bx = w => (sd ? L - w : 0);
    rect(bx(16.5), WD / 2 - 20.16, 16.5, 40.32); rect(bx(5.5), WD / 2 - 9.16, 5.5, 18.32); dot(x0 + d * 11, WD / 2, 0.2);
    arc(x0 + d * 11, WD / 2, 9.15, sd ? Math.PI - 0.927 : -0.927, sd ? Math.PI + 0.927 : 0.927); }
  for (const [cx, cz, a] of [[0, 0, 0], [L, 0, Math.PI / 2], [L, WD, Math.PI], [0, WD, -Math.PI / 2]]) arc(cx, cz, 1, a, a + Math.PI / 2);
  return g;
}
// assentos em degraus (fileiras de cadeiras nas cores do clube da casa)
function seatTexture(c1, c2) {
  const c = cvs(512, 256), g = c.getContext('2d'); g.fillStyle = '#23272d'; g.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 16; r++) { g.fillStyle = r % 2 ? '#2b3037' : '#3a4048'; g.fillRect(0, r * 16, 512, 4); for (let i = 0; i < 64; i++) { g.fillStyle = (i + r) % 9 === 0 ? c2 : c1; g.fillRect(i * 8 + 1, r * 16 + 5, 6, 9); } }
  return tex(c, [10, 1]);
}
function concreteTexture() { // geral de concreto: degraus cinza com marcas
  const c = cvs(512, 256), g = c.getContext('2d'); g.fillStyle = '#8b8e93'; g.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 16; r++) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, r * 16 + 12, 512, 4); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, r * 16, 512, 2); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${(rnd() * 0.12).toFixed(2)})`; g.fillRect(rnd() * 512, rnd() * 256, 2 + rnd() * 6, 2 + rnd() * 3); }
  return tex(c, [10, 1]);
}
function stadiumType(sd) {
  const cap = sd.cap || 30000, lg = sd.lg || '';
  if (sd.neutral) return 'arena';
  if (['br', 'bb', 'ar', 'am'].includes(lg)) return cap >= 65000 ? 'arena' : cap < 15000 ? 'pequeno' : 'sul';
  if (cap < 20000) return 'pequeno';
  if (['pl', 'ch'].includes(lg)) return cap >= 60000 ? 'arena' : 'eng';
  return cap >= 50000 ? 'arena' : 'medio';
}
function adTexture() {
  const c = cvs(2048, 64), g = c.getContext('2d'), t = ['MESA DOS CRIAS', 'TREINADOR', 'FUTEBOL DOS CRIAS', 'RESENHA FC', 'KART DOS CRIAS', 'DC DOS CRIAS', 'MAGNATA', 'SUECA'];
  const bg = ['#0c1a2a', '#1a0c22', '#0a2418', '#24120a']; g.font = '900 34px Outfit, Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
  t.forEach((s, i) => { g.fillStyle = bg[i % 4]; g.fillRect(i * 256, 0, 256, 64); g.fillStyle = ['#ffd24a', '#7ee0a0', '#ff8a5c', '#7cc4ff'][i % 4]; let fz = 34; do { g.font = `900 ${fz}px Outfit, Arial, sans-serif`; } while (g.measureText(s).width > 226 && --fz > 16); g.fillText(s, 128 + i * 256, 34); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(i * 256, 0, 2, 64); });
  return tex(c, [2, 1]);
}
// v169: bola de verdade — 12 pentágonos pretos + costuras (icosaedro truncado), com um friso cinza nas bordas dos gomos pretos
function ballTexture() {
  const W = 1024, H = 512, c = cvs(W, H), g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data, ph = (1 + Math.sqrt(5)) / 2, HT = new Float32Array(W * H);
  const P = [[0, 1, ph], [0, -1, ph], [0, 1, -ph], [0, -1, -ph], [1, ph, 0], [-1, ph, 0], [1, -ph, 0], [-1, -ph, 0], [ph, 0, 1], [-ph, 0, 1], [ph, 0, -1], [-ph, 0, -1]].map(v => { const l = Math.hypot(...v); return v.map(x => x / l); });
  const F = []; for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let e = b + 1; e < 12; e++) { const dd = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; if (dd(P[a], P[b]) > 0.4 && dd(P[a], P[e]) > 0.4 && dd(P[b], P[e]) > 0.4) { const m = [0, 1, 2].map(k => P[a][k] + P[b][k] + P[e][k]), l = Math.hypot(...m); F.push(m.map(x => x / l)); } }
  const C = P.map(v => [v, 1]).concat(F.map(v => [v, 0])); // 12 centros de pentágono (pretos) + 20 de hexágono (brancos)
  for (let j = 0; j < H; j++) { const th = j / H * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let i = 0; i < W; i++) { const phi = i / W * Math.PI * 2, x = -Math.cos(phi) * st, y = ct, z = Math.sin(phi) * st;
      let b1 = -2, b2 = -2, k1 = 0; for (const [v, k] of C) { const q = x * v[0] + y * v[1] + z * v[2]; if (q > b1) { b2 = b1; b1 = q; k1 = k; } else if (q > b2) b2 = q; }
      const edge = Math.acos(Math.min(1, b2)) - Math.acos(Math.min(1, b1)); // distância até a costura (rad)
      let r = 246, gg = 246, bb = 242; if (k1) { r = 20; gg = 22; bb = 27; if (edge < 0.035) { r = 58; gg = 62; bb = 70; } } else { const sh = 1 - Math.max(0, 0.07 - edge) * 1.2; r *= sh; gg *= sh; bb *= sh; } // gomo branco um pouco mais escuro perto da costura (volume)
      if (edge < 0.012) { r *= 0.5; gg *= 0.5; bb *= 0.5; } // costura
      HT[j * W + i] = Math.min(1, edge / 0.03); // altura: costura afundada
      const o = (j * W + i) * 4; d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255; } }
  g.putImageData(img, 0, 0); const t = tex(c);
  // v175: mapa de normais das costuras (a luz marca os gomos)
  const cn = cvs(W, H), gn = cn.getContext('2d'), im2 = gn.createImageData(W, H), d2 = im2.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const hL = HT[j * W + (i + W - 1) % W], hR = HT[j * W + (i + 1) % W], hU = HT[Math.max(0, j - 1) * W + i], hD = HT[Math.min(H - 1, j + 1) * W + i];
    let nx = (hL - hR) * 2.2, ny = (hD - hU) * 2.2, nz = 1; const l = Math.hypot(nx, ny, nz); const o = (j * W + i) * 4; d2[o] = (nx / l * 0.5 + 0.5) * 255; d2[o + 1] = (ny / l * 0.5 + 0.5) * 255; d2[o + 2] = (nz / l * 0.5 + 0.5) * 255; d2[o + 3] = 255; }
  gn.putImageData(im2, 0, 0); const nt = new T.CanvasTexture(cn); t.userData = { normal: nt }; return t;
}
function glowTexture() {
  const c = cvs(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,252,240,1)'); gr.addColorStop(0.07, 'rgba(255,248,228,.62)'); gr.addColorStop(0.18, 'rgba(250,244,230,.26)'); gr.addColorStop(0.42, 'rgba(236,238,244,.07)'); gr.addColorStop(1, 'rgba(230,236,250,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return tex(c);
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
  for (let i = 0; i < 14; i++) { const x = rnd() * 256, w = 3 + rnd() * 6; const gr = g.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.09)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - w, 20 + rnd() * 40, w * 2, 50 + rnd() * 40); } // v151: dobras do tecido
  g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, 0, 256, 10); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 118, 256, 10); // gola e barra
  return tex(c);
}
function nameTexture(n, col) {
  const c = cvs(256, 48), g = c.getContext('2d'); g.font = `900 ${n.length > 9 ? 28 : 34}px Outfit, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = col === '#ffffff' ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.75)'; g.strokeText(n, 128, 26); g.fillStyle = col; g.fillText(n, 128, 26); return tex(c);
}
function plateTexture(num, name, bg, fg) { // faixa com número e nome (como no FM)
  const c = cvs(512, 96), g = c.getContext('2d'); g.fillStyle = 'rgba(10,14,20,.88)'; g.beginPath(); g.roundRect ? g.roundRect(4, 8, 504, 80, 16) : g.rect(4, 8, 504, 80); g.fill();
  g.fillStyle = bg; g.fillRect(4, 8, 96, 80); g.font = '900 54px Outfit, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; g.fillText(String(num || ''), 52, 50);
  g.fillStyle = '#ffffff'; g.font = `800 ${name.length > 12 ? 40 : 48}px Outfit, Arial, sans-serif`; g.textAlign = 'left'; g.fillText(name, 118, 50); return tex(c);
}
function chevTexture() { const c = cvs(64, 64), g = c.getContext('2d'); g.fillStyle = '#ffd84a'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 5; g.beginPath(); g.moveTo(10, 14); g.lineTo(54, 14); g.lineTo(32, 50); g.closePath(); g.stroke(); g.fill(); return tex(c); }
function numTexture(n, col) {
  const c = cvs(128, 128), g = c.getContext('2d'); g.font = '900 86px Outfit, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = col === '#ffffff' ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.75)'; g.strokeText(String(n), 64, 70); g.fillStyle = col; g.fillText(String(n), 64, 70); return tex(c);
}
const lumOf = h => { const n = parseInt(String(h).slice(1), 16); return 0.3 * (n >> 16 & 255) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255); };

/* v234: passada de cada clipe, MEDIDA nos dados: [passadas no clipe, fase (momento em que o pé esquerdo está no alto), velocidade do pé de apoio em m/s para o boneco de tamanho 1, direção em graus].
   Com isso andar, trotar, correr e o pique dividem a mesma passada (os pés não se cruzam na troca de ritmo) e o pé pisa onde o corpo passa. */
const GAIT = { Walk_Loop: [1, -0.284, 0.78, 0], Jog_Fwd_Loop: [1, -0.477, 4.9, 0], Sprint_Loop: [1, -0.463, 7.4, 0], Sprint_A: [1, -0.463, 7.4, 0], Run_M: [1, -0.163, 4.7, 0], M_jog: [1, -0.146, 1.98, 0], M_run2: [1, -0.069, 3.39, 0], M_mrun: [1, -0.165, 4.61, 0], M_mwalk: [1, -0.054, 1.32, 0], M_walk2: [1, -0.068, 1.33, 0], M_dribble: [2, -0.167, 2.21, 0],
  M_dFL: [1, 0.351, 2.12, 49], M_left: [1, 0.064, 2.4, 90], M_dBL: [1, 0.102, 1.96, 133], M_back: [1, 0.11, 1.85, 180], M_dBR: [1, -0.342, 1.77, -139], M_right: [1, -0.421, 1.9, -90], M_dFR: [1, 0.399, 2.26, -45], G_sideL: [1, -0.221, 1.96, 90], G_sideR: [1, 0.305, 2.62, -91] };
/* v234: quanto tempo cada gesto leva para entrar e sair (s): chute entra rápido (o pé já encosta na bola), reclamação e comemoração entram devagar */
const fadeOf = n => /^M_(kick|pass|pass2|strike|chip|scissor|pen|mkick|rk_pass|rk_strike)~?$/.test(n) ? [0.085, 0.26] : /^(M_header|M_knee|M_chest|M_slide|M_trip|Death01)$/.test(n) ? [0.11, 0.26] : /^M_recv$/.test(n) ? [0.15, 0.24] : /^G_(dive|high|block|rk_|side|catch|scoop)/.test(n) ? [0.1, 0.3] : /^M_turn/.test(n) ? [0.18, 0.2] : /^M_m?spin$/.test(n) ? [0.12, 0.24] : /^M_standup$/.test(n) ? [0.16, 0.3] : [0.26, 0.32];
const EMO = /^M_(thought|headno|annoy|dismiss|sarc|nod|ack|hnod|lnod|relief|angry|look|disap|happy|cele1)$/;
const TURNY = { M_turnL: 2.13, M_turnR: -1.68, M_rturnR: -0.63, M_injL: 1.57, M_injR: -1.55, M_turn180: -3.14 }; // v164: quanto cada animação de virada gira o corpo (rad)
/* v241: em cada ritmo, o ponto da passada em que o pé esquerdo chega na bola e até onde ele alcança à frente do corpo (m, boneco de tamanho 1), medidos nos dados */
const TOQ = { Walk_Loop: [0.28, 0.29], M_walk2: [0.28, 0.39], M_mwalk: [0.26, 0.37], M_jog: [0.38, 0.17], M_run2: [0.38, 0.33], M_mrun: [0.42, 0.33], Run_M: [0.41, 0.37], Sprint_A: [0.38, 0.35], Sprint_Loop: [0.38, 0.35], M_dribble: [0.4, 0.46] };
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
    this.u = { time: { value: 0 }, jump: { value: 0 }, jumpA: { value: 0 }, flash: { value: 0 } }; this.kitU = { uRim: { value: new T.Color(0, 0, 0) }, uFold: { value: 0 } };
    this.env = null; // v226: o reflexo do ambiente é gerado do céu do horário (envSky)
    this.build(); this.applyQuality();
    this.rig = null; if (this.qn !== 'baixo') this.loadRig(); // v154: jogador e goleiro próprios (Meshy); v168: também na Média
  }
  // troca de qualidade na hora (sombras, resolução, torcida, bloom)
  setQualityName(q) { if (!Q3[q] || q === this.qn) return; this.qn = q; this.Q = Q3[q]; this.sz = ''; this.applyQuality(); this.kitKey = ''; if (q !== 'baixo' && !this.rig) this.loadRig(); }
  setQuality(lite) { if (lite) this.setQualityName('baixo'); }
  applyQuality() {
    const Q = this.Q;
    this.r.shadowMap.enabled = !!Q.shadow; this.sun.castShadow = !!Q.shadow;
    if (Q.shadow) { this.sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this._ek = ''; if (!Q.pbr) this.scene.environment = null; // v226: refeito no próximo quadro (envSky)
    if (this.fineU) this.fineU.value = Q.fine; if (this.staff) for (const m of this.staff) m.visible = this.qn !== 'baixo';
    for (const c of this.crowds || []) { c.mesh.count = Math.floor(c.max * Q.crowd); if (c.heads) c.heads.count = c.mesh.count; }
    if (this.blobs) { this.blobs.visible = true; this.blobM.opacity = Q.shadow ? 0.55 : 0.6; } /* v221: sem sombra de verdade (celular) a sombra redonda fica mais clara — antes pareciam buracos */ // v151: sombra de contato sempre (pé no gramado)
    if (this.composer) { try { this.composer.dispose(); } catch { /* */ } } this.composer = null;
    this.bloom = null;
    if (Q.pbr) { try { const cp = new T.EffectComposer(this.r, new T.WebGLRenderTarget(16, 16, { type: T.HalfFloatType, samples: Q.ms || 0 })); /* v226: com suavização (MSAA): antes a imagem passava por aqui sem nenhuma e as linhas/jogadores ficavam serrilhados */ cp.addPass(new T.RenderPass(this.scene, this.cam)); if (Q.bloom) { this.bloom = new T.UnrealBloomPass(new T.Vector2(512, 512), 0.3, 0.35, 0.95); cp.addPass(this.bloom); } cp.addPass(new T.OutputPass());
      // v151: cores de transmissão de TV — contraste e saturação um pouco maiores, vinheta leve nos cantos
      this.grade = new T.ShaderPass({ uniforms: { tDiffuse: { value: null }, uC: { value: 1.07 }, uS: { value: 1.08 }, uV: { value: 0.2 }, uPx: { value: new T.Vector2(1 / 1280, 1 / 720) }, uSh: { value: Q.fine ? 0.42 : 0.22 }, uLo: { value: new T.Vector3(0, 0, 0) }, uHi: { value: new T.Vector3(0, 0, 0) } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* v226: nitidez leve de transmissão (limitada, para não criar contorno) e tom por horário: sombras frias, luzes quentes */ 'uniform sampler2D tDiffuse; uniform float uC, uS, uV, uSh; uniform vec2 uPx; uniform vec3 uLo, uHi; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 b = 0.25 * (texture2D(tDiffuse, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uPx.y)).rgb); vec3 x = c.rgb + clamp((c.rgb - b) * uSh, -0.06, 0.06); x = (x - 0.5) * uC + 0.5; float l = dot(x, vec3(0.299, 0.587, 0.114)); x = mix(vec3(l), x, uS); x += mix(uLo, uHi, smoothstep(0.1, 0.8, l)); vec2 d = vUv - 0.5; x *= 1.0 - uV * smoothstep(0.35, 0.85, length(d * vec2(1.25, 1.0))); gl_FragColor = vec4(clamp(x, 0.0, 1.0), c.a); }' });
      cp.addPass(this.grade); this.composer = cp; } catch { this.composer = null; } }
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
    const sh = sun.shadow; sh.mapSize.set(2048, 2048); const cm = sh.camera; cm.left = -46; cm.right = 46; cm.top = 40; cm.bottom = -40; cm.near = 5; cm.far = 190; sh.bias = -0.0003; sh.normalBias = 0.02; sh.radius = 2.2; /* v226: sombra segue a câmera e cobre só o que aparece (mais nítida) */
    sc.add(sun); sc.add(sun.target);
    /* v212: luz de contorno azulada vinda do outro lado do campo — destaca os jogadores do gramado (como na TV), sem sombra para não pesar */
    this.rim = new T.DirectionalLight(0xcfe0ff, 0.75); this.rim.position.set(25, 30, -70); sc.add(this.rim); sc.add(this.rim.target);
    // céu: domo com degradê (muda com o horário) e cidade ao fundo
    { const c = Q.fine ? cvs(2048, 1024) : cvs(1024, 512); this.skyC = c; this.skyT = tex(c); this.skyT.wrapS = T.RepeatWrapping; const dome = new T.Mesh(new T.SphereGeometry(480, 48, 24), new T.MeshBasicMaterial({ map: this.skyT, side: 1, fog: false, depthWrite: false })); dome.position.y = -40; sc.add(dome); this.dome = dome; }
    { const c = cvs(2048, 128), g = c.getContext('2d'); for (let i = 0; i < 160; i++) { const x = rnd() * 2048, w = 14 + rnd() * 40, h = 20 + rnd() * 100; g.fillStyle = `rgb(${18 + rnd() * 20},${22 + rnd() * 20},${32 + rnd() * 20})`; g.fillRect(x, 128 - h, w, h); g.fillStyle = 'rgba(255,214,140,.55)'; for (let k = 0; k < h * w / 90; k++) if (rnd() < 0.3) g.fillRect(x + 2 + rnd() * (w - 4), 128 - h + 3 + rnd() * (h - 6), 2, 3); }
      const t = tex(c, [3, 1]); const city = new T.Mesh(new T.CylinderGeometry(330, 330, 70, 48, 1, true), new T.MeshBasicMaterial({ map: t, transparent: true, side: 1, fog: false, depthWrite: false })); city.position.y = 10; sc.add(city); this.city = city; }
    // gramado e entorno (pista ao redor mais escura)
    const pt = pitchTexture(Q.grass); try { pt.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); } catch { /* */ }
    this.pitchM = new T.MeshStandardMaterial({ map: pt, roughness: 0.92, metalness: 0 });
    if (Q.pbr) { const c = cvs(4, 4), g = c.getContext('2d'); g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, 4, 4); this.pitchM.normalMap = new T.CanvasTexture(c); this.pitchM.normalScale = new T.Vector2(0.55, 0.55); } // v226: o relevo (fios e faixas deitadas para lados opostos) é somado no shader
    { // v159: textura de grama de verdade repetida a cada ~2,6 m (cor e relevo dos fios), misturada com as faixas de corte
      const LDt = new T.TextureLoader(), rep = new T.Vector2(L / 2.6, WD / 2.6), U2 = { tDet: { value: null }, tDN: { value: null }, uRep: { value: rep }, uDet: { value: 0 }, uDN: { value: 0 }, uPat: { value: 0 }, uPool: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uFine: { value: Q.fine } }; this.fineU = U2.uFine;
      const ld = (f, cb) => LDt.load(f, t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; try { t.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); } catch { /* */ } cb(t); this.pitchM.needsUpdate = true; });
      ld('fut-grass.jpg', t => { U2.tDet.value = t; U2.uDet.value = 1; }); if (Q.pbr) ld('fut-grassn.jpg', t => { U2.tDN.value = t; U2.uDN.value = 1; });
      this.grassU = U2;
      this.pitchM.onBeforeCompile = sh => { Object.assign(sh.uniforms, U2);
        sh.fragmentShader = `uniform sampler2D tDet, tDN; uniform vec2 uRep; uniform float uDet, uDN, uPat, uPool, uWet, uSnow, uFine; float gMow = 0.0;
        float gH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), f.x), f.y); }
        float gB(float x){ float t = abs(fract(x * 0.5) - 0.5) * 2.0; float w = max(fwidth(x), 0.012); return smoothstep(0.5 - w, 0.5 + w, t) * 2.0 - 1.0; }\n` + sh.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>
          { vec2 gm = vMapUv * vec2(105.0, 68.0); float jt = (gN(gm * 1.7) - 0.5) * 0.05; // metros; borda do corte levemente irregular
            float s1 = gB(vMapUv.x * 18.0 + jt), s2 = gB(vMapUv.y * 12.0 + jt); gMow = uPat < 0.5 ? s1 : uPat < 1.5 ? s1 * s2 : gB((vMapUv.x * 105.0 + vMapUv.y * 68.0) / 8.2 + jt); // faixas, xadrez ou diagonal (cada estádio tem o seu corte)
            float inkM = smoothstep(0.42, 0.62, min(diffuseColor.r, diffuseColor.b)); // tinta das linhas não recebe corte nem mancha
            float mac = gN(gm * 0.085 + 3.1) * 0.6 + gN(gm * 0.31) * 0.4; vec3 gv = mix(vec3(0.93, 0.98, 0.94), vec3(1.10, 1.03, 0.92), mac); // manchas grandes: mais escuro/mais amarelado
            float fib = uFine > 0.5 ? (gN(gm * vec2(9.0, 3.2)) - 0.5) * 0.10 + (gN(gm * vec2(23.0, 11.0)) - 0.5) * 0.08 : 0.0;
            diffuseColor.rgb *= mix(gv * (1.0 + gMow * 0.105 + fib), vec3(1.0), inkM);
            if (uDet > 0.5) { vec3 dt = texture2D(tDet, vMapUv * uRep).rgb * 1.99; vec2 q2 = mat2(0.86, -0.5, 0.5, 0.86) * (vMapUv * uRep) * 0.27 + 0.37; vec3 dt2 = texture2D(tDet, q2).rgb * 1.99; float nr = 1.0 - smoothstep(10.0, 40.0, vViewPosition.z); dt = pow(max(dt, vec3(0.02)), vec3(1.0 + 1.1 * nr)) * (1.0 + 0.12 * nr); diffuseColor.rgb *= mix(vec3(1.0), dt * mix(vec3(1.0), dt2, 0.4), 0.8 * (1.0 - 0.6 * inkM)); }
            // refletores à noite: manchas de luz que clareiam a própria grama (antes era um véu cinza por cima)
            if (uPool > 0.0) { vec2 c = vMapUv - 0.5; float pl = 0.0; for (int i = 0; i < 4; i++) { vec2 sg = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); vec2 d1 = (c - sg * vec2(0.185, 0.235)) * vec2(105.0, 68.0) / vec2(24.0, 17.0), d2 = (c - sg * vec2(0.4, 0.03)) * vec2(105.0, 68.0) / vec2(22.0, 17.0); pl += exp(-dot(d1, d1)) + 0.7 * exp(-dot(d2, d2)); } diffuseColor.rgb *= 1.0 + uPool * (pl - 0.45); }
            diffuseColor.rgb *= 1.0 - 0.18 * uWet;
            if (uSnow > 0.5) { float sn = smoothstep(0.35, 0.8, gN(gm * 0.3) * 0.4 + gN(gm * 2.3) * 0.35 + gN(gm * 8.0) * 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.9), (0.05 + 0.15 * sn) * (1.0 - inkM)); } }`)
          .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; mapN = normalize(vec3(mapN.x + gMow * 0.16, mapN.y + gMow * 0.34, mapN.z)); if (uDN > 0.5) { vec3 dn = texture2D(tDN, vNormalMapUv * uRep).xyz * 2.0 - 1.0; mapN = normalize(vec3(mapN.xy + dn.xy * 0.9, mapN.z)); }'); };
      this.pitchM.customProgramCacheKey = () => 'grass226' + (Q.pbr ? 'n' : '');
    }
    const pitch = new T.Mesh(new T.PlaneGeometry(L, WD), this.pitchM); pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; sc.add(pitch); sc.add(pitchLines());
    this.apronM = new T.MeshStandardMaterial({ color: 0x3a6a2c, roughness: 0.95 });
    const apron = new T.Mesh(new T.PlaneGeometry(L + 30, WD + 26), this.apronM); apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02; apron.receiveShadow = true; sc.add(apron);
    const track = new T.Mesh(new T.PlaneGeometry(L + 60, WD + 56), this.mat('#3b4048', 0.95)); track.rotation.x = -Math.PI / 2; track.position.y = -0.05; track.receiveShadow = true; sc.add(track);
    // poças de chuva (aparecem só na chuva) — v225: grama encharcada, contorno irregular e borda suave (antes eram ovais escuras que pareciam buracos)
    this.puddles = new T.Group(); {
      const c = cvs(128, 128), g = c.getContext('2d');
      for (const [x, y, r] of [[60, 62, 40], [38, 74, 28], [88, 54, 30], [76, 86, 26], [48, 40, 24], [100, 74, 20]]) { const gr = g.createRadialGradient(x, y, r * 0.25, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
      const pm = new T.MeshStandardMaterial({ map: tex(c), color: 0x50695f, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.34, depthWrite: false });
      for (let i = 0; i < 9; i++) { const R = 1.4 + rnd() * 2.2, m = new T.Mesh(new T.PlaneGeometry(R * 2.6, R * 2.6), pm); m.rotation.set(-Math.PI / 2, 0, i * 1.7); m.scale.set(1, 0.6 + rnd() * 0.5, 1); m.position.set((rnd() - 0.5) * L * 0.9, 0.012, (rnd() - 0.5) * WD * 0.85); this.puddles.add(m); } } sc.add(this.puddles);
    // gols com rede de verdade (malha que dá para ver), fundo inclinado, teto e laterais em trapézio; a rede estufa no gol
    const post = new T.MeshPhysicalMaterial({ color: 0xfafafa, roughness: 0.18, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.15 }); // v175: trave branca brilhante (pintura)
    // v175: rede de verdade — malha hexagonal de cordas (com nó e sombra fina), véu leve de longe
    const netT = (() => { const c = cvs(128, 128), g = c.getContext('2d'), S3 = Math.sqrt(3), sx = 128 / (2 * S3), sy = 128 / 3; g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, 0, 128, 128);
      const cen = []; for (let j = -1; j <= 3; j++) for (let i = -1; i <= 3; i++) cen.push([(i + (j % 2 ? 0.5 : 0)) * S3, j * 1.5]);
      const vtx = (x, y) => Array.from({ length: 6 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI / 3; return [(x + Math.cos(a)) * sx, (y + Math.sin(a)) * sy]; });
      g.lineJoin = 'round'; for (const [w, col] of [[6.5, 'rgba(50,56,64,.5)'], [3.8, 'rgba(255,255,255,1)']]) { g.lineWidth = w; g.strokeStyle = col; for (const [x, y] of cen) { g.beginPath(); for (const [px, py] of vtx(x, y)) g.lineTo(px, py); g.closePath(); g.stroke(); } }
      g.fillStyle = '#fff'; for (const [x, y] of cen) for (const [px, py] of vtx(x, y)) { g.beginPath(); g.arc(px, py, 2.6, 0, 7); g.fill(); } // nós
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t; })();
    try { netT.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); } catch { /* */ }
    this.netM = new T.MeshStandardMaterial({ map: netT, color: 0xffffff, emissive: 0x202428, transparent: true, depthWrite: false, side: T.DoubleSide, roughness: 0.85 }); // véu branco + malha (de longe fica como no FM)
    const GW = 7.32, GH = 2.44, DB = 2.0, DT = 1.05, YT = 2.28, CELL = 0.2;
    // malha deformável: f(u, v) -> [profundidade (para fora), altura, lateral]
    const net = (nu, nv, f) => {
      const geo = new T.PlaneGeometry(1, 1, nu, nv), pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * (nu + 1) + i, [d, y, z] = f(i / nu, j / nv); pos.setXYZ(k, d, y, z); uv.setXY(k, (z + d * 0.7) / CELL, (y + d * 0.3) / CELL); }
      pos.needsUpdate = true; uv.needsUpdate = true; geo.computeBoundingSphere(); return geo;
    };
    this.goals = [];
    for (const s of [-1, 1]) {
      const g = new T.Group(); g.position.x = s * L / 2;
      for (const z of [-GW / 2, GW / 2]) { const p = new T.Mesh(new T.CylinderGeometry(0.065, 0.065, GH + 0.02, 24), post); p.position.set(0, GH / 2, z); p.castShadow = true; g.add(p); const j = new T.Mesh(new T.SphereGeometry(0.065, 20, 14), post); j.position.set(0, GH, z); g.add(j); }
      const bar = new T.Mesh(new T.CylinderGeometry(0.065, 0.065, GW, 24), post); bar.rotation.x = Math.PI / 2; bar.position.set(0, GH, 0); bar.castShadow = true; g.add(bar);
      // ferros de trás (seguram a rede)
      const iron = this.mat('#d8dde2', 0.4, 0.6);
      for (const z of [-GW / 2, GW / 2]) { const a = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, Math.hypot(DT, GH - YT) + 0.02, 6), iron); a.position.set(s * DT / 2, (GH + YT) / 2, z); a.rotation.z = Math.atan2(-s * DT, YT - GH); g.add(a);
        const b = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, Math.hypot(DB - DT, YT), 6), iron); b.position.set(s * (DB + DT) / 2, YT / 2, z); b.rotation.z = Math.atan2(-s * (DB - DT), -YT); g.add(b);
        const gr = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, DB, 6), iron); gr.rotation.z = Math.PI / 2; gr.position.set(s * DB / 2, 0.02, z); g.add(gr); }
      const back = new T.Mesh(net(40, 16, (u, v) => [s * (DB + (DT - DB) * v + 0.12 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)), YT * v - 0.06 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), -GW / 2 + GW * u]), this.netM); // v175: a rede pende um pouco (não é uma chapa reta)
      const roof = new T.Mesh(net(40, 7, (u, v) => [s * DT * v, GH + (YT - GH) * v - 0.1 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), -GW / 2 + GW * u]), this.netM);
      const side = zz => new T.Mesh(net(12, 14, (u, v) => { const fd = 0, fy = GH * v, bd = DB + (DT - DB) * v, by = YT * v; return [s * (fd + (bd - fd) * u), fy + (by - fy) * u, zz]; }), this.netM);
      { const sm = new T.MeshBasicMaterial({ map: netT, color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }); const shp = new T.Mesh(new T.PlaneGeometry(DB, GW), sm); shp.rotation.x = -Math.PI / 2; shp.position.set(s * DB / 2, 0.015, 0); sm.map = netT.clone(); sm.map.repeat.set(DB / CELL, GW / CELL); sm.map.needsUpdate = true; g.add(shp); g.userData.shadow = shp; } // sombra da rede no gramado
      const parts = [back, roof, side(-GW / 2), side(GW / 2)];
      for (const m of parts) { m.userData.base = Float32Array.from(m.geometry.attributes.position.array); g.add(m); }
      g.userData = { s, parts, active: false };
      sc.add(g); this.goals.push(g);
    }
    // bandeirinhas de escanteio
    for (const [x, z] of [[-L / 2, -WD / 2], [L / 2, -WD / 2], [-L / 2, WD / 2], [L / 2, WD / 2]]) { const p = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1.5, 6), this.mat('#f2f2f2')); p.position.set(x, 0.75, z); sc.add(p); const f = new T.Mesh(new T.PlaneGeometry(0.4, 0.3), new T.MeshStandardMaterial({ color: 0xffd400, side: T.DoubleSide })); f.position.set(x + 0.2, 1.35, z); sc.add(f); }
    // placas de LED em volta do campo (brilham de noite; o texto anda)
    this.adT = adTexture(); this.adM = new T.MeshStandardMaterial({ map: this.adT, emissive: 0xffffff, emissiveMap: this.adT, emissiveIntensity: 0.55, roughness: 0.5 });
    const ad = (w, x, z, ry) => { const m = new T.Mesh(new T.BoxGeometry(w, 0.9, 0.15), [this.mat('#15181d'), this.mat('#15181d'), this.mat('#15181d'), this.mat('#15181d'), this.adM, this.mat('#15181d')]); m.position.set(x, 0.45, z); m.rotation.y = ry; m.castShadow = true; sc.add(m); };
    ad(L + 12, 0, -WD / 2 - 4.5, 0); ad(WD + 8, L / 2 + 5.5, 0, -Math.PI / 2); ad(WD + 8, -L / 2 - 5.5, 0, Math.PI / 2); /* v159: sem a placa do lado da câmera (de costas ela virava uma faixa preta embaixo da tela) */
    // bancos de reservas cobertos
    { // v226: bancos com teto transparente, encosto e reservas sentados; técnicos na área técnica, quarto árbitro, gandulas, fotógrafos e seguranças (tudo em 2 chamadas de desenho)
      const glass = new T.MeshStandardMaterial({ color: 0xb9cbd8, transparent: true, opacity: 0.42, roughness: 0.12, metalness: 0.2, side: T.DoubleSide, depthWrite: false }), dark = this.mat('#1a2028', 0.7, 0.2), alu = this.mat('#c3c9d0', 0.35, 0.7);
      for (const s of [-1, 1]) { const b = new T.Group(), rf = new T.Mesh(new T.BoxGeometry(9.2, 0.06, 1.75), glass); rf.rotation.x = -0.16; rf.position.set(0, 1.98, -0.08); b.add(rf); const vg = new T.Mesh(new T.BoxGeometry(9.2, 0.14, 0.06), alu); vg.position.set(0, 1.84, 0.78); b.add(vg);
        const bk = new T.Mesh(new T.BoxGeometry(9, 1.1, 0.1), dark); bk.position.set(0, 0.55, -0.85); b.add(bk); const st = new T.Mesh(new T.BoxGeometry(8.6, 0.16, 0.6), dark); st.position.set(0, 0.45, -0.3); b.add(st); const fl = new T.Mesh(new T.BoxGeometry(9.2, 0.08, 2), this.mat('#454c55', 0.95)); fl.position.set(0, 0.04, 0); fl.receiveShadow = true; b.add(fl);
        for (const x of [-4.5, 4.5]) { const p = new T.Mesh(new T.BoxGeometry(0.07, 1.9, 0.07), alu); p.position.set(x, 0.95, -0.85); b.add(p); const p2 = new T.Mesh(new T.BoxGeometry(0.06, 0.06, 1.6), alu); p2.position.set(x, 1.9, -0.1); b.add(p2); }
        b.position.set(s * 9, 0, -WD / 2 - 2.6); sc.add(b); }
      const bx = (w, h, d, x, y, z) => [new T.BoxGeometry(w, h, d), mTR(x, y, z)];
      const stand = mergeG([[new T.CapsuleGeometry(0.19, 0.36, 3, 8), mTR(0, 1.15, 0, 1.12, 1, 0.72)], bx(0.14, 0.86, 0.17, -0.1, 0.43, 0), bx(0.14, 0.86, 0.17, 0.1, 0.43, 0), bx(0.1, 0.56, 0.12, -0.28, 1.12, 0.02), bx(0.1, 0.56, 0.12, 0.28, 1.12, 0.02)]);
      const sit = mergeG([[new T.CapsuleGeometry(0.19, 0.34, 3, 8), mTR(0, 0.9, 0, 1.12, 1, 0.72)], bx(0.34, 0.15, 0.5, 0, 0.58, 0.26), bx(0.34, 0.5, 0.14, 0, 0.28, 0.46), bx(0.1, 0.42, 0.12, -0.27, 0.88, 0.1), bx(0.1, 0.42, 0.12, 0.27, 0.88, 0.1)]);
      const P1 = [], P2 = [], zB = -WD / 2; // [x, z, giro, cor, altura]
      P1.push([-5.2, zB - 1.1, 0.25, '#2a3140'], [5.6, zB - 1.2, -0.3, '#3a4c63'], [0.2, zB - 1.5, 0, '#2e2e2e'], [-13.8, zB - 1.6, 0.4, '#3a4c63'], [13.9, zB - 1.7, -0.4, '#2a3140']);
      for (let i = 0; i < 7; i++) { const x = -48 + i * 16; if (Math.abs(x) > 15) P1.push([x + 2, zB - 3.4, 0, '#e8e23a']); } // gandulas
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -26 + i * 10.4 + (rnd2() - 0.5) * 3; if (Math.abs(z) < 5) continue; (rnd2() < 0.6 ? P2 : P1).push([sx * (L / 2 + 6.5), z, -sx * Math.PI / 2, rnd2() < 0.7 ? '#3d4654' : '#c8551e']); } // fotógrafos e seguranças atrás dos gols
      for (const s of [-1, 1]) for (let i = 0; i < 8; i++) P2.push([s * 9 - 3.7 + i * 1.05, zB - 2.9, 0, i < 6 ? (s < 0 ? 'KH' : 'KA') : '#2a2f38']);
      this.staffG = new T.Group(); this.staff = []; const mt = new T.MeshLambertMaterial({ color: 0xffffff }), hd = new T.SphereGeometry(0.125, 10, 8), o3 = new T.Object3D(), cc = new T.Color(), all = [...P1.map(p => [p, 1.62, 1]), ...P2.map(p => [p, 1.36, 0])];
      const hm = new T.InstancedMesh(hd, mt, all.length * 2); let hi = 0;
      for (const [L0, geo] of [[P1, stand], [P2, sit]]) { const im = new T.InstancedMesh(geo, mt, L0.length); im.castShadow = true; L0.forEach((p, i) => { o3.position.set(p[0], 0, p[1]); o3.rotation.set(0, p[2] + (rnd2() - 0.5) * 0.5, 0); o3.scale.setScalar(0.96 + rnd2() * 0.1); o3.updateMatrix(); im.setMatrixAt(i, o3.matrix); im.setColorAt(i, cc.set(p[3][0] === '#' ? p[3] : '#888888')); }); im.userData.cols = L0.map(p => p[3]); this.staffG.add(im); this.staff.push(im); }
      for (const [p, y] of all) { o3.rotation.set(0, 0, 0); o3.scale.setScalar(1); o3.position.set(p[0], y, p[1]); o3.updateMatrix(); hm.setMatrixAt(hi, o3.matrix); hm.setColorAt(hi++, cc.set(SKIN[Math.floor(rnd2() * SKIN.length)])); o3.position.y += 0.045; o3.position.z -= 0.02; o3.scale.set(1.06, 0.9, 1.06); o3.updateMatrix(); hm.setMatrixAt(hi, o3.matrix); hm.setColorAt(hi++, cc.set(HAIR[Math.floor(rnd2() * HAIR.length)])); }
      this.staffG.add(hm); this.staff.push(hm); sc.add(this.staffG); this.staffM = mt; }
    // arquibancadas: anel inferior em degraus (cadeiras), anel superior no fundo, cobertura com fileira de luzes, torcida 3D
    const crowdGeo = this.crowdGeo = mergeG([[new T.CapsuleGeometry(0.2, 0.42, 2, 6), mTR(0, 0, 0, 1.12, 1, 0.78)], [new T.BoxGeometry(0.09, 0.44, 0.1), mTR(-0.27, 0.06, 0.04), 1], [new T.BoxGeometry(0.09, 0.44, 0.1), mTR(0.27, 0.06, 0.04), 1]]); /* v226: torso com ombros e dois braços */
    this.headGeo = new T.SphereGeometry(0.13, 8, 6); this.headGeo.setAttribute('aArm', new T.Float32BufferAttribute(new Array(this.headGeo.attributes.position.count).fill(0), 1)); this.headGeo._keep = 1; crowdGeo._keep = 1;
    const crowdMat = this.crowdMat = new T.MeshLambertMaterial({ color: 0xffffff });
    crowdMat.onBeforeCompile = sh2 => { // a torcida pula (gol e ataque perigoso), cada um no seu tempo
      sh2.uniforms.uTime = this.u.time; sh2.uniforms.uJump = this.u.jump; sh2.uniforms.uJumpA = this.u.jumpA; sh2.uniforms.uFl = this.u.flash;
      sh2.fragmentShader = 'varying float vFl;\n' + sh2.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += vec3(0.9, 0.95, 1.0) * vFl;\n#include <opaque_fragment>');
      sh2.vertexShader = 'uniform float uTime; uniform float uJump; uniform float uJumpA; uniform float uFl; attribute float aArm; varying float vFl;\n' + sh2.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3][0] * 0.71 + instanceMatrix[3][2] * 1.37;
        float side = step(0.0, instanceMatrix[3][2]);
        float j = mix(uJumpA, uJump, side);
        float h1 = fract(sin(ph * 12.9898) * 43758.5453), lift = clamp(j * 1.5 - h1 * 0.7, 0.0, 1.0) + step(0.93, h1) * (0.5 + 0.5 * sin(uTime * 2.2 + ph)) * 0.8; // braços para o alto na festa; alguns cantam com o braço erguido o jogo todo
        if (aArm > 0.5) { transformed.y = mix(transformed.y, 0.56 - transformed.y, clamp(lift, 0.0, 1.0)); transformed.x *= 1.0 + 0.25 * lift; }
        transformed.y += j * abs(sin(uTime * 7.0 + ph)) * 0.45 + 0.03 * sin(uTime * 1.3 + ph * 3.0); transformed.x += 0.05 * sin(uTime * 1.1 + ph * 2.0) * (0.4 + j);
        vFl = uFl * step(0.9988 - j * 0.003, fract(sin(floor(uTime * 7.0) * 3.17 + ph * 78.233) * 43758.5453)) * 1.7; // flash de celular
        #ifdef USE_INSTANCING_COLOR
        vColor.rgb *= (0.55 + 0.45 * smoothstep(-0.45, 0.4, position.y)) * (0.82 + 0.3 * h1); // mais escuro embaixo (sombra da fileira da frente) e tons diferentes por pessoa
        #endif
        #else
        vFl = 0.0;
        #endif`);
    };
    this.headMat = new T.MeshLambertMaterial({ color: 0xffffff }); this.headMat.onBeforeCompile = crowdMat.onBeforeCompile; // cabeça pula junto com o corpo
    this.buildStadium('medio');

    // torres de refletores com brilho (sprite) e luz de verdade à noite
    this.lamps = []; this.glows = []; const gT = glowTexture();
    for (const [x, z] of [[-L / 2 - 16, -WD / 2 - 16], [L / 2 + 16, -WD / 2 - 16], [-L / 2 - 16, WD / 2 + 16], [L / 2 + 16, WD / 2 + 16]]) {
      const t = new T.Mesh(new T.CylinderGeometry(0.45, 0.8, 44, 10), this.mat('#59616c', 0.5, 0.5)); t.position.set(x, 22, z); sc.add(t);
      const hgr = new T.Group(); hgr.position.set(x, 45, z); hgr.lookAt(0, 6, 0); sc.add(hgr);
      const frame = new T.Mesh(new T.BoxGeometry(9, 4.8, 0.6), this.mat('#2a2f36', 0.5, 0.6)); hgr.add(frame);
      const face = new T.Mesh(new T.PlaneGeometry(8.4, 4.2), new T.MeshBasicMaterial({ color: 0xfff6dc })); face.position.z = 0.32; hgr.add(face); this.lamps.push(face);
      const sp = new T.Sprite(new T.SpriteMaterial({ map: gT, color: 0xfff1cf, transparent: true, depthWrite: false, blending: ADD, fog: false })); sp.scale.set(26, 26, 1); sp.position.set(x, 45, z); sc.add(sp); this.glows.push(sp);
    }
    // v169: luz dos refletores à noite — fachos de luz saindo das torres do fundo e manchas claras no gramado onde eles batem
    { const mkG = () => { const c = cvs(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,248,225,1)'); gr.addColorStop(0.5, 'rgba(255,248,225,.45)'); gr.addColorStop(1, 'rgba(255,248,225,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c); };
      const poolT = mkG(); this.beams = []; this.lpools = [];
      const bMat = new T.ShaderMaterial({ uniforms: { uOp: { value: 0 } }, transparent: true, depthWrite: false, blending: ADD, side: 2, fog: false,
        vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec2 vU; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; vU = uv; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uOp; varying vec3 vN; varying vec3 vV; varying vec2 vU; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 1.6) * (0.25 + 0.75 * pow(clamp(vU.y, 0.0, 1.0), 0.8)) * uOp; gl_FragColor = vec4(vec3(1.0, 0.97, 0.88) * a, a); }' });
      for (const [x, z] of [[-L / 2 - 16, -WD / 2 - 16], [L / 2 + 16, -WD / 2 - 16], [-L / 2 - 16, WD / 2 + 16], [L / 2 + 16, WD / 2 + 16]]) {
        for (const [ax, az] of [[0.28, 0.32], [0.62, -0.05]]) {
          const tg = new T.Vector3(x * ax, 0, z * az), hd = new T.Vector3(x, 45, z), dir = hd.clone().sub(tg), len = dir.length();
          const pl = new T.Mesh(new T.PlaneGeometry(30, 22), new T.MeshBasicMaterial({ map: poolT, transparent: true, depthWrite: false, blending: ADD, opacity: 0, fog: false })); pl.rotation.x = -Math.PI / 2; pl.position.set(tg.x, 0.05, tg.z); sc.add(pl); this.lpools.push(pl);
          if (z > 0) continue; // fachos só das torres do fundo (os da frente ficariam na frente da câmera)
          const cone = new T.Mesh(new T.CylinderGeometry(0.9, 11, len, 24, 1, true), bMat); cone.position.copy(hd.clone().add(tg).multiplyScalar(0.5)); cone.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()); cone.renderOrder = 3; sc.add(cone); this.beams.push(cone);
        } }
      this.beamMat = bMat; }
    // bola e sombra redonda da bola (sempre) + sombras redondas dos jogadores (quando não há sombra de verdade)
    { const bt = ballTexture(); try { bt.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); } catch { /* */ } this.ballM = new T.Mesh(new T.SphereGeometry(0.15, 48, 32), new T.MeshPhysicalMaterial({ map: bt, normalMap: bt.userData.normal, normalScale: new T.Vector2(0.9, 0.9), roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.22 })); } /* v175: bola com costuras em relevo e verniz */ this.ballM.castShadow = true; sc.add(this.ballM);
    const bT = blobTexture(); this.blobM = new T.MeshBasicMaterial({ map: bT, transparent: true, depthWrite: false });
    this.ballBlob = new T.Mesh(new T.PlaneGeometry(0.7, 0.7), this.blobM); this.ballBlob.rotation.x = -Math.PI / 2; this.ballBlob.position.y = 0.02; sc.add(this.ballBlob);
    // círculo embaixo de quem está com a bola (como no FM), na cor do time
    this.ring = new T.Mesh(new T.RingGeometry(0.55, 0.72, 32), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.ring.visible = false; sc.add(this.ring);
    this.towerL = []; for (const [x, z] of [[L / 2 + 16, -WD / 2 - 16], [-L / 2 - 16, WD / 2 + 16], [L / 2 + 16, WD / 2 + 16]]) { const l = new T.DirectionalLight(0xf4f7ff, 0); l.position.set(x, 45, z); l.target.position.set(0, 0, 0); sc.add(l); sc.add(l.target); this.towerL.push(l); }
    { const c = cvs(32, 128), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(4, 0, 24, 128); const t = new T.CanvasTexture(c);
      this.xSh = new T.InstancedMesh(new T.PlaneGeometry(0.55, 2.3), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.55 }), 4 * 32); this.xSh.count = 0; this.xSh.frustumCulled = false; sc.add(this.xSh); }
    this.TW = [[-L / 2 - 16, -WD / 2 - 16], [L / 2 + 16, -WD / 2 - 16], [-L / 2 - 16, WD / 2 + 16], [L / 2 + 16, WD / 2 + 16]];
    { const c = cvs(256, 160), g = c.getContext('2d'), gr = g.createRadialGradient(128, 80, 20, 128, 80, 150); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(0,0,0,.06)'); gr.addColorStop(1, 'rgba(0,0,0,.32)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 160);
      this.pool = new T.Mesh(new T.PlaneGeometry(L + 30, WD + 26), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); this.pool.rotation.x = -Math.PI / 2; this.pool.position.y = 0.013; sc.add(this.pool); }
    this.plate = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false })); this.plate.renderOrder = 10; this.plate.visible = false; this.plate.center.set(0.5, 0); sc.add(this.plate); this.plateKey = '';
    this.chevM = new T.SpriteMaterial({ map: chevTexture(), transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }); this.chevs = [];
    for (let i = 0; i < 11; i++) { const sp = new T.Sprite(this.chevM); sp.scale.set(0.0105, 0.0105, 1); sp.renderOrder = 9; sp.visible = false; sc.add(sp); this.chevs.push(sp); }
    this.trail = []; this.trailM = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false });
    for (let i = 0; i < 12; i++) { const m = new T.Mesh(this.cache['tr'] || (this.cache['tr'] = new T.SphereGeometry(0.12, 8, 6)), this.trailM.clone()); m.visible = false; sc.add(m); this.trail.push(m); }
    this.tpos = [];
    this.blobs = new T.InstancedMesh(new T.PlaneGeometry(1.1, 1.1), this.blobM, 32); this.blobs.count = 0; sc.add(this.blobs);
    // chuva e neve: gotas instanciadas que caem no shader (uma chamada de desenho)
    const rainMat = new T.MeshBasicMaterial({ color: 0xcfe0f0, transparent: true, opacity: 0.45, depthWrite: false, fog: false });
    rainMat.onBeforeCompile = sh2 => { sh2.uniforms.uTime = this.u.time; sh2.uniforms.uSpd = this.rainSpd = { value: 22 }; sh2.vertexShader = 'uniform float uTime; uniform float uSpd;\n' + sh2.vertexShader.replace('#include <project_vertex>', `
      #ifdef USE_INSTANCING
      vec4 ip = instanceMatrix[3]; float yy = mod(ip.y - uTime * uSpd, 34.0) - 2.0; vec3 base = vec3(ip.x + sin(uTime * 0.7 + ip.z) * (40.0 - uSpd) * 0.02, yy, ip.z);
      vec4 mvPosition = modelViewMatrix * vec4(base + position * (uSpd < 10.0 ? vec3(3.6, 0.15, 3.6) : vec3(1.0)), 1.0); gl_Position = projectionMatrix * mvPosition;
      #else
      #include <project_vertex>
      #endif`); };
    this.rain = new T.InstancedMesh(new T.BoxGeometry(0.03, 0.7, 0.03), rainMat, 2600);
    { const o3 = new T.Object3D(); for (let i = 0; i < 2600; i++) { o3.position.set((rnd() - 0.5) * 140, rnd() * 34, (rnd() - 0.5) * 100); o3.updateMatrix(); this.rain.setMatrixAt(i, o3.matrix); } }
    this.rain.frustumCulled = false; this.rain.visible = false; sc.add(this.rain);
  }
  // v152: estádios diferentes — inglês compacto, arena moderna, sul-americano (geral de concreto + alambrado), pequeno, médio
  buildStadium(type, c1) {
    if (this.stadG) { this.stadG.traverse(o => { if (o.geometry && o.geometry !== this.crowdGeo && !o.geometry._keep) o.geometry.dispose(); }); for (const m of this.seatMs || []) m.dispose(); this.scene.remove(this.stadG); }
    const sc = this.stadG = new T.Group(); this.scene.add(sc); this.stType = type; this.kitKey = '';
    this.stands = []; this.crowds = []; this.seatMs = []; this.roofLights = [];
    const crowdGeo = this.crowdGeo, crowdMat = this.crowdMat;
    const tier = (cx, cz, w, nx, nz, rows, rise0, d0, stepH, stepD, home) => {
      // degraus (uma rampa com textura de cadeiras) + torcida em cima de cada fileira
      const run = rows * stepD, rise = rows * stepH, len = Math.hypot(run, rise);
      const sm = new T.MeshStandardMaterial({ color: 0x9a9ea6, roughness: 0.75 }); this.seatMs.push(sm); /* v226: cadeiras menos lavadas (a torcida destaca) */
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
      im.count = k; im.instanceMatrix.needsUpdate = true; sc.add(im);
      // v152: cabeças (cor de pele variada), na mesma posição de cada torcedor
      const hm = new T.InstancedMesh(this.headGeo, this.headMat, max), mm = new T.Matrix4(), up = new T.Matrix4().makeTranslation(0, 0.47, 0), cc = new T.Color();
      for (let i = 0; i < k; i++) { im.getMatrixAt(i, mm); mm.multiply(up); hm.setMatrixAt(i, mm); hm.setColorAt(i, cc.set(SKIN[Math.floor(rnd() * SKIN.length)])); }
      hm.count = k; hm.instanceMatrix.needsUpdate = true; sc.add(hm);
      this.crowds.push({ mesh: im, heads: hm, max: k, home, nz });
      return { run, rise };
    };
    const roof = (cx, cz, w, d, y, nx, nz) => {
      const r = new T.Mesh(new T.BoxGeometry(nz ? w : d, 0.8, nz ? d : w), this.mat('#1c2128', 0.6, 0.4)); r.position.set(cx, y, cz); r.castShadow = false; sc.add(r);
      const lt = new T.Mesh(new T.BoxGeometry(nz ? w * 0.96 : 0.4, 0.25, nz ? 0.4 : w * 0.96), new T.MeshBasicMaterial({ color: 0xfff3d0 })); lt.position.set(cx - nx * (d / 2 - 0.5), y - 0.5, cz - nz * (d / 2 - 0.5)); sc.add(lt); this.roofLights.push(lt);
      for (let i = -2; i <= 2; i++) { const p = new T.Mesh(new T.CylinderGeometry(0.35, 0.35, y, 8), this.mat('#2a3038')); p.position.set(cx + (nz ? i * w / 5 : nx * d / 2), y / 2, cz + (nx ? i * w / 5 : nz * d / 2)); sc.add(p); }
    };

    const N = WD / 2, E2 = L / 2, conc = this.mat('#8d9096', 0.95);
    const fence = (x, z, w, h, ry) => { const c = cvs(32, 32), g = c.getContext('2d'); g.strokeStyle = 'rgba(200,210,220,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(32, 32); g.moveTo(32, 0); g.lineTo(0, 32); g.stroke(); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(w / 0.6, h / 0.6);
      const f = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, transparent: true, side: T.DoubleSide, depthWrite: false })); f.position.set(x, h / 2 + 0.6, z); f.rotation.y = ry; sc.add(f); };
    if (type === 'eng') { // inglês: colado no campo, íngreme, coberto
      tier(0, N + 4, L + 16, 0, 1, 11, 1.0, 0.5, 0.62, 0.85, true);
      tier(0, -N - 4, L + 16, 0, -1, 28, 1.0, 0.5, 0.82, 0.9, false); roof(0, -N - 4 - 27, L + 18, 26, 26, 0, -1);
      tier(E2 + 4, 0, WD + 10, 1, 0, 24, 1.0, 0.5, 0.8, 0.9, true); roof(E2 + 4 + 13, 0, WD + 12, 24, 22, 1, 0);
      tier(-E2 - 4, 0, WD + 10, -1, 0, 24, 1.0, 0.5, 0.8, 0.9, false); roof(-E2 - 4 - 13, 0, WD + 12, 24, 22, -1, 0);
    } else if (type === 'arena') { // arena: dois anéis em volta, faixa de LED entre eles, cobertura em anel
      tier(0, N + 6, L + 34, 0, 1, 12, 1.2, 1, 0.62, 0.9, true);
      tier(0, -N - 6, L + 34, 0, -1, 20, 1.2, 1, 0.75, 0.95, false); tier(0, -N - 6, L + 40, 0, -1, 18, 18, 22, 0.9, 1.0, false);
      for (const sx of [1, -1]) { tier(sx * (E2 + 6), 0, WD + 18, sx, 0, 18, 1.2, 1, 0.75, 0.95, sx > 0); tier(sx * (E2 + 6), 0, WD + 26, sx, 0, 14, 16, 20, 0.85, 1.0, sx > 0); roof(sx * (E2 + 6 + 30), 0, WD + 30, 16, 33, sx, 0); }
      roof(0, -N - 6 - 38, L + 40, 20, 38, 0, -1);
      const led = new T.Mesh(new T.BoxGeometry(L + 40, 1.2, 0.3), new T.MeshBasicMaterial({ color: new T.Color(c1 || '#2a7fff') })); led.position.set(0, 16.6, -N - 6 - 20.5); sc.add(led); this.roofLights.push(led);
    } else if (type === 'sul') { // sul-americano: geral de concreto (sem cadeiras), alambrado na frente, cobertura só no meio do fundo
      tier(0, N + 6, L + 30, 0, 1, 10, 1.6, 1.5, 0.55, 0.8, true); fence(0, N + 6 + 1.2, L + 30, 3, 0);
      tier(0, -N - 6, L + 34, 0, -1, 26, 1.6, 1.5, 0.6, 0.8, false); fence(0, -N - 6 - 1.2, L + 34, 3, 0); roof(0, -N - 6 - 18, L * 0.55, 18, 21, 0, -1);
      for (const sx of [1, -1]) { tier(sx * (E2 + 6), 0, WD + 14, sx, 0, 22, 1.6, 1.5, 0.6, 0.8, sx > 0); fence(sx * (E2 + 6 + 1.2), 0, WD + 14, 3, Math.PI / 2); }
      for (let i = 0; i < 9; i++) { const x = -L / 2 + 6 + i * (L - 12) / 8, pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 6, 6), this.mat('#cccccc')); pole.position.set(x, 18 + 3, -N - 6 - 1.5 - 20 * 0.8); sc.add(pole);
        const fl = new T.Mesh(new T.PlaneGeometry(2.4, 1.5), new T.MeshStandardMaterial({ color: new T.Color(i % 2 ? (c1 || '#c00') : '#ffffff'), side: T.DoubleSide, roughness: 0.9 })); fl.position.set(x + 1.2, 18 + 5.2, -N - 6 - 1.5 - 20 * 0.8); sc.add(fl); }
    } else if (type === 'pequeno') { // pequeno: uma arquibancada principal coberta e degraus baixos nos outros lados, árvores atrás
      tier(0, N + 5, L * 0.7, 0, 1, 6, 0.8, 1, 0.5, 0.8, true);
      tier(0, -N - 5, L * 0.6, 0, -1, 14, 1.0, 1, 0.6, 0.85, false); roof(0, -N - 5 - 13, L * 0.62, 14, 11, 0, -1);
      for (const sx of [1, -1]) tier(sx * (E2 + 5), 0, WD * 0.7, sx, 0, 6, 0.8, 1, 0.5, 0.8, sx > 0);
      const trunk = this.mat('#5a4030'), leaf = this.mat('#2f5a2a', 0.95);
      for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, rx = (E2 + 25 + rnd() * 25) * Math.cos(a), rz = (N + 22 + rnd() * 20) * Math.sin(a); if (rz > N + 10 && Math.abs(rx) < E2) continue; const h = 6 + rnd() * 6;
        const t = new T.Mesh(new T.CylinderGeometry(0.3, 0.4, h * 0.4, 6), trunk); t.position.set(rx, h * 0.2, rz); sc.add(t); const c = new T.Mesh(new T.ConeGeometry(2 + rnd() * 1.5, h * 0.8, 8), leaf); c.position.set(rx, h * 0.4 + h * 0.4, rz); sc.add(c); }
    } else { // médio (o de antes)
      tier(0, N + 6, L + 34, 0, 1, 12, 1.2, 1, 0.62, 0.9, true);
      tier(0, -N - 6, L + 34, 0, -1, 20, 1.2, 1, 0.75, 0.95, false); tier(0, -N - 6, L + 26, 0, -1, 14, 18, 24, 0.85, 1.0, false);
      tier(E2 + 6, 0, WD + 18, 1, 0, 18, 1.2, 1, 0.75, 0.95, true); tier(-E2 - 6, 0, WD + 18, -1, 0, 18, 1.2, 1, 0.75, 0.95, false);
      roof(0, -N - 6 - 30, L + 30, 22, 33, 0, -1); roof(E2 + 6 + 12, 0, WD + 16, 14, 17, 1, 0); roof(-E2 - 6 - 12, 0, WD + 16, 14, 17, -1, 0);
    }
    void conc;
    // v152: bandeirões tremulando no meio da torcida e faixas na frente da arquibancada do fundo (cores do clube da casa em kits())
    this.flags = []; this.banners = [];
    const flagMat = this.flagMat = new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide, roughness: 0.9 });
    flagMat.onBeforeCompile = sh2 => { sh2.uniforms.uTime = this.u.time; sh2.vertexShader = 'uniform float uTime;\n' + sh2.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float ww = (position.x + 3.0) / 6.0; transformed.z += sin(uTime * 4.0 + position.x * 1.3 + position.y * 0.7) * 0.35 * ww + sin(uTime * 7.0 + position.x * 2.5) * 0.08;'); };
    const nF = type === 'pequeno' ? 2 : type === 'sul' ? 6 : 4;
    for (let i = 0; i < nF; i++) { const f = new T.Mesh(this.flagGeo || (this.flagGeo = Object.assign(new T.PlaneGeometry(6, 4, 14, 8), { _keep: 1 })), flagMat); const fx = (i - (nF - 1) / 2) * (L * 0.6 / Math.max(1, nF - 1));
      f.position.set(fx, type === 'pequeno' ? 5 : 9, -WD / 2 - (type === 'eng' ? 4 : 6) - (type === 'pequeno' ? 7 : 11)); f.rotation.x = -0.45; sc.add(f); this.flags.push(f); }
    const bz = -WD / 2 - (type === 'eng' ? 4 : type === 'pequeno' ? 5 : 6) - 0.9;
    for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.PlaneGeometry(12, 1.3), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })); b.position.set((i - 1) * 32, 2.2, bz + 0.3); b.rotation.x = -0.35; sc.add(b); this.banners.push(b); }
    if (this.Q) for (const c of this.crowds) { c.mesh.count = Math.floor(c.max * this.Q.crowd); c.heads.count = c.mesh.count; }
  }
  // v154: jogador e goleiro próprios (Meshy, rig Mixamo) + animações passadas para o esqueleto deles; enquanto não chegam, ficam os bonecos de cápsula
  async loadRig() {
    if (this._rigLoading) return; this._rigLoading = 1;
    try {
      const LD = new T.GLTFLoader();
      // v159: 4 bonecos de linha (Meshy original, 2 variações do Meshy com o mesmo esqueleto e o Shannon do Mixamo) + goleiro; cada jogador recebe um fixo (pelo id)
      /* v196: carrega só o que vai ser usado (boneco novo + goleiro novo); os antigos só se os novos faltarem — antes baixava e montava 7 bonecos ao abrir (travada no início do jogo) */
      const [pl, p4, gk2, A] = await Promise.all([LD.loadAsync('fut-pl.glb'), LD.loadAsync('fut-pl4.glb').catch(() => null), LD.loadAsync('fut-gk2.glb').catch(() => null), fetch('fut-anim8.json').then(r => r.json())]);
      const [p2, p3, sh] = p4 ? [null, null, null] : await Promise.all([LD.loadAsync('fut-pl2.glb').catch(() => null), LD.loadAsync('fut-pl3.glb').catch(() => null), LD.loadAsync('fut-sh.glb').catch(() => null)]);
      const gk = gk2 ? null : await LD.loadAsync('fut-gk.glb');
      const clipsOf = set => { const c = {}; for (const [name, [dur, trs]] of Object.entries(set)) c[name] = new T.AnimationClip(name, dur, trs.map(([b, k, t, v]) => k === 'q' ? new T.QuaternionKeyframeTrack(b + '.quaternion', t, v) : new T.VectorKeyframeTrack(b + '.position', t, v))); return c; };
      /* v194: clipes de chute/passe espelhados (esquerda <-> direita: troca os nomes dos ossos e vira o quaternion (x,-y,-z,w) e a posição do quadril em x); conferido nos dados: erro < 2 cm */
      const KN = ['M_kick', 'M_pass', 'M_pass2', 'M_strike', 'M_chip', 'M_scissor', 'M_pen', 'M_mkick', 'M_rk_pass', 'M_rk_strike', 'M_rk_pen1', 'M_rk_pen2']; /* v203: mocap Rokoko */
      const mirOf = set => { const o = {}; for (const n of KN) if (set[n]) { const [dur, trs] = set[n]; o[n + '~'] = [dur, trs.map(([b, k, t, v]) => { const w = v.slice(); if (k === 'q') for (let i = 0; i < w.length; i += 4) { w[i + 1] = -w[i + 1]; w[i + 2] = -w[i + 2]; } else for (let i = 0; i < w.length; i += 3) w[i] = -w[i]; return [b.startsWith('Left') ? 'Right' + b.slice(4) : b.startsWith('Right') ? 'Left' + b.slice(5) : b, k, t, w]; })]; } return o; };
      const CL = { pl: clipsOf({ ...A.pl, ...mirOf(A.pl) }), gk: clipsOf(A.gk), sh: A.sh && sh ? clipsOf({ ...A.sh, ...mirOf(A.sh) }) : null };
      /* v234: pique = pernas do Sprint_Loop (passada longa) com os braços da corrida (cotovelo dobrado, mão até o peito), na mesma passada */
      for (const c of Object.values(CL)) { const A0 = c && c.Sprint_Loop, B0 = c && (c.M_mrun || c.Run_M); if (!A0 || !B0) continue; const arm = /^(Left|Right)(Shoulder|Arm|ForeArm|Hand)/, N = 17, trs = A0.tracks.filter(t => !arm.test(t.name));
        for (const t of B0.tracks) { if (!arm.test(t.name) || !/quaternion$/.test(t.name)) continue; const ip = t.createInterpolant(), tm = [], vl = []; for (let i = 0; i < N; i++) { const q = (i / (N - 1) + 0.2) % 1; tm.push(A0.duration * i / (N - 1)); vl.push(...ip.evaluate(q * B0.duration)); } trs.push(new T.QuaternionKeyframeTrack(t.name, tm, vl)); }
        c.Sprint_A = new T.AnimationClip('Sprint_A', A0.duration, trs); }
      const prep = (g, clips, refL, id, smooth) => {
        g.scene.updateMatrixWorld(true); let m = null; g.scene.traverse(o => { if (o.isSkinnedMesh) m = o; });
        if (smooth && !m.geometry.attributes.normal) m.geometry.computeVertexNormals();
        { const g0 = m.geometry, ix = g0.index, si = g0.attributes.skinIndex, sw = g0.attributes.skinWeight, ps = g0.attributes.position; // v226
          if (ix && si && sw) { const bn = m.skeleton.bones.map(b => /^Left(UpLeg|Leg|Foot|Toe)/.test(b.name) ? 1 : /^Right(UpLeg|Leg|Foot|Toe)/.test(b.name) ? -1 : 0), kb = m.skeleton.bones.find(b => b.name === 'LeftLeg'), kv = new T.Vector3(); if (kb) kb.getWorldPosition(kv);
            const side = i => { let s = 0; for (let k = 0; k < 4; k++) s += (bn[si.getComponent(i, k)] || 0) * sw.getComponent(i, k); return s; }, keep = [];
            for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2), y = Math.max(ps.getY(a), ps.getY(b), ps.getY(c)); if (kb && y < kv.y + 0.1) { const s = [side(a), side(b), side(c)]; if (Math.max(...s) > 0.3 && Math.min(...s) < -0.3) continue; } keep.push(a, b, c); }
            if (keep.length < ix.count) g0.setIndex(keep); } }
        // regiões do corpo (chuteira, meião, calção, camisa, manga) a partir dos ossos na pose de base
        const bp = n => { const b = m.skeleton.bones.find(x => x.name === n), v = new T.Vector3(); b.getWorldPosition(v); return v; };
        const R = { ank: bp('LeftFoot').y, knee: bp('LeftLeg').y, hip: bp('LeftUpLeg').y, neck: bp('neck').y, sh: Math.abs(bp('LeftArm').x), el: Math.abs(bp('LeftForeArm').x), wr: Math.abs(bp('LeftHand').x) };
        const map = m.material.map, cls = m.material.aoMap; // aoMap guarda a máscara: 1 cor do clube, 2 branco, 3 pele, 4 cabelo (0 = cor original da textura)
        if (cls) { cls.minFilter = cls.magFilter = T.NearestFilter; cls.generateMipmaps = false; cls.needsUpdate = true; }
        if (map) { map.anisotropy = 4; map.needsUpdate = true; }
        return { scene: g.scene, clips, R, map, cls, refL, id, smooth: !!smooth };
      };
      const pls = [prep(pl, CL.pl, [0.094, 0.521, 0.327, 0.016], 'pl', 0)];
      if (p2) pls.push(prep(p2, CL.pl, [0.069, 0.949, 0.3, 0.02], 'p2', 1));
      if (p3) pls.push(prep(p3, CL.pl, [0.061, 0.94, 0.3, 0.02], 'p3', 1));
      if (sh && CL.sh) pls.push(prep(sh, CL.sh, [0.545, 0.525, 0.244, 0.02], 'sh', 1));
      if (p4) { pls.length = 0; pls.push(prep(p4, CL.pl, [0.076, 0.52, 0.272, 0.015], 'p4', 1)); } // v172: boneco novo do dono (Meshy, texturas novas) substitui os antigos em campo; sem ele, ficam os antigos
      this.rig = { pl: pls[0], pls, gk: gk2 ? prep(gk2, CL.gk, [0.815, 0.5, 0.274, 0.026], 'g2', 1) : prep(gk, CL.gk, [0.494, 0.164, 0.328, 0.015], 'gk', 0) }; /* v175: goleiro novo do dono (Meshy) quando carrega */ this.kitKey = ''; // refaz os jogadores com o boneco novo
    } catch (e) { this.rig = null; console.warn('3D: boneco não carregou', e); }
  }
  kitMat(k, isGk, isRef, skin, hair, num, name, RG) {
    RG = RG || (isGk ? this.rig.gk : this.rig.pl); const R = RG.R, kc = 'm' + RG.id + k.join() + (isGk ? 'g' : '') + (isRef ? 'r' : '') + skin + hair + '|' + num + '|' + name; if (this.cache[kc]) return this.cache[kc];
    const mat = new T.MeshStandardMaterial({ map: RG.map, roughness: 0.82, flatShading: !RG.smooth });
    const ink = lumOf(k[0]) > 150 ? '#141414' : '#ffffff', kt = kitTexture(k), nt = num ? numTexture(num, ink) : null, nm = name ? nameTexture(name, ink) : null;
    const c1 = k[0], c2 = k[1] || '#ffffff', shortsC = isRef ? '#111111' : (k[3] || '#111111'), sockC = isRef ? '#111111' : isGk ? k[0] : (k[2] === 'z' || k[2] === 'v' ? c2 : c1);
    const col = c => new T.Color(c);
    const U = { tCls: { value: RG.cls }, tKit: { value: kt }, tNum: { value: nt || kt }, tName: { value: nm || kt }, uHasN: { value: nt ? 1 : 0 }, uGk: { value: isGk ? 1 : 0 },
      uSkin: { value: col(skin) }, uHair: { value: col(hair) }, uC1: { value: col(c1) }, uC2: { value: col(isRef ? '#f2f2f2' : c2) }, uShorts: { value: col(shortsC) }, uShT: { value: col(shortsC === c1 ? c2 : c1) },
      uSock: { value: col(sockC) }, uSoT: { value: col(sockC === c2 ? c1 : c2) }, uBoot: { value: col(isRef ? '#111111' : BOOT[Math.floor(hashN(kc) * BOOT.length)]) }, uSleeve: { value: col(k[2] === 'l' ? c2 : c1) },
      uR: { value: new T.Vector4(R.ank, R.knee, R.hip, R.neck) }, uA: { value: new T.Vector3(R.sh, R.el, R.wr) }, uRefL: { value: new T.Vector4(...RG.refL) } };
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, this.kitU);
      sh.vertexShader = 'varying vec3 vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position;');
      sh.fragmentShader = 'varying vec3 vB; uniform sampler2D tCls, tKit, tNum, tName; uniform float uHasN, uGk; uniform vec3 uSkin, uHair, uC1, uC2, uShorts, uShT, uSock, uSoT, uBoot, uSleeve; uniform vec4 uR, uRefL; uniform vec3 uA, uRim; uniform float uFold; float kH(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float kN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(kH(i), kH(i + vec3(1,0,0)), f.x), mix(kH(i + vec3(0,1,0)), kH(i + vec3(1,1,0)), f.x), f.y), mix(mix(kH(i + vec3(0,0,1)), kH(i + vec3(1,0,1)), f.x), mix(kH(i + vec3(0,1,1)), kH(i + vec3(1,1,1)), f.x), f.y), f.z); }\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec3 tc = texture2D(map, vMapUv).rgb; int c = int(texture2D(tCls, vMapUv).r * 255.0 / 60.0 + 0.5);
        float Lm = dot(tc, vec3(0.2126, 0.7152, 0.0722)), y = vB.y, ax = abs(vB.x); vec3 col = tc;
        if (c == 1) { vec3 b; float sh = clamp(Lm / uRefL.x, 0.35, 1.5);
          if (uGk > 0.5) b = y < uR.x + 0.03 ? uBoot : uC1;
          else if (y < uR.x + 0.04) b = uBoot;
          else if (y < uR.y + 0.08) b = uSock;
          else if (y < uR.z + 0.07) b = uShT;
          else if (ax > uA.x + 0.03) b = uSleeve;
          else { float u = atan(vB.x, vB.z) / 6.2832 + 0.5, v = clamp((y - uR.z) / (uR.w - uR.z), 0.0, 1.0); b = texture2D(tKit, vec2(u, 0.15 + v * 0.7)).rgb; }
          col = b * sh; }
        else if (c == 2) { vec3 b; float sh = clamp(Lm / uRefL.y, 0.4, 1.25);
          if (y < uR.x + 0.04) b = vec3(0.85); else if (y < uR.y + 0.08) b = uSoT; else if (y < uR.z + 0.12) b = uShorts; else b = uC2;
          col = b * sh; }
        else if (c == 3) col = uSkin * clamp(Lm / uRefL.z, 0.45, 1.4);
        else if (c == 4) col = uHair * clamp(Lm / uRefL.w, 0.5, 2.2);
        // número e nome nas costas, número pequeno na frente (projetados na pose de base; só no pano da camisa)
        if (uHasN > 0.5 && (c == 1 || c == 2) && ax < uA.x) {
          if (vB.z < -0.03) { vec2 nu = vec2(0.5 - vB.x / 0.26, (y - (uR.w - 0.40)) / 0.24); if (nu.x > 0.0 && nu.x < 1.0 && nu.y > 0.0 && nu.y < 1.0) { vec4 n = texture2D(tNum, nu); col = mix(col, n.rgb, n.a); }
            vec2 mu = vec2(0.5 - vB.x / 0.34, (y - (uR.w - 0.145)) / 0.06); if (mu.x > 0.0 && mu.x < 1.0 && mu.y > 0.0 && mu.y < 1.0) { vec4 n2 = texture2D(tName, mu); col = mix(col, n2.rgb, n2.a); } }
          else if (vB.z > 0.03) { vec2 fu = vec2(0.5 + vB.x / 0.13, (y - (uR.w - 0.29)) / 0.12); if (fu.x > 0.0 && fu.x < 1.0 && fu.y > 0.0 && fu.y < 1.0) { vec4 n3 = texture2D(tNum, fu); col = mix(col, n3.rgb, n3.a); } }
        }
        diffuseColor.rgb *= col;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = c == 3 ? 0.56 : c == 4 ? 0.62 : y < uR.x + 0.04 ? 0.34 : 0.86;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (uFold > 0.5 && (c == 1 || c == 2) && y > uR.y + 0.08) { vec3 fp = vB * vec3(15.0, 8.0, 15.0); float f0 = kN(fp); normal = normalize(normal + 0.55 * vec3(f0 - kN(fp + vec3(0.35, 0.0, 0.0)), f0 - kN(fp + vec3(0.0, 0.35, 0.0)), 0.0)); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4); totalEmissiveRadiance += (diffuseColor.rgb * 0.75 + 0.06) * uRim * fr; }');
    };
    mat.customProgramCacheKey = () => 'futkit226' + (RG.smooth ? 's' : '');
    return (this.cache[kc] = mat);
  }
  rigPerson(o, k, isGk, isRef) {
    const PLS = this.rig.pls || [this.rig.pl], RG = isGk ? this.rig.gk : isRef ? this.rig.pl : PLS[Math.floor(hashM(o.id + 'v') * PLS.length) % PLS.length]; // v159: cada jogador com um dos bonecos (fixo pelo id)
    const model = T.cloneSkinned(RG.scene), root = new T.Group(), body = new T.Group(); root.add(body); body.add(model);
    const si = Math.floor(hashM(o.id + 's') * SKIN.length), hr = hashM(o.id + 'c'), skin = SKIN[si], hair = HAIR[si >= 4 ? (hr < 0.85 ? [0, 1, 5][Math.floor(hr / 0.85 * 3)] : 7) : Math.floor(hr * HAIR.length)]; // cabelo combina com a pele (às vezes descolorido)
    const PH = { GOL: 1.0, ZAG: 1.03, CA: 1.015, PD: 0.965, PE: 0.965, MEI: 0.975 }, fo = o.fo || 65, sc = (PH[o.pp] || 1) * (0.935 + hashN(o.id + 'h') * 0.13) /* v209: alturas mais variadas (~1,68 a 1,95 m) */, bw = clamp(0.88 + (fo - 50) / 50 * 0.16 + (hashN(o.id + 'bw') - 0.5) * 0.06, 0.85, 1.13); /* v209: corpos mais finos e mais fortes */
    const sur = o.n && !isRef ? String(o.n).split(' ').slice(-1)[0].toUpperCase().slice(0, 12) : '';
    const bald = !isRef && hashN(o.id + 'bald') < 0.12; /* v213: ~12% carecas (o cabelo vira da cor da pele) */
    const km = this.kitMat(k, isGk, isRef, skin, bald ? skin : hair, o.num || '', sur, RG);
    model.traverse(m => { if (!m.isMesh) return; m.castShadow = !!this.Q.shadow; m.frustumCulled = false; m.material = km; });
    model.scale.set(sc * bw, sc, sc * bw);
    const mixer = new T.AnimationMixer(model), act = n => RG.clips[n] ? mixer.clipAction(RG.clips[n]) : null;
    // v157: Mixamo — goleiro parado na posição de espera; de costas e de lado quando acompanha o lance olhando a bola
    const loc = { idle: act(isGk && RG.clips.G_idle ? 'G_idle' : !isRef && RG.clips.M_sidle && hashM(o.id + 'idl') < 0.5 ? 'M_sidle' /* v170: Soccer Idle (metade dos jogadores) */ : !isRef && RG.clips.M_idle2 ? 'M_idle2' : 'Idle_Loop'), wsh: !isGk && !isRef && RG.clips.M_wshift ? act('M_wshift') : null, dFL: !isGk && RG.clips.M_dFL ? act('M_dFL') : null, dFR: !isGk && RG.clips.M_dFR ? act('M_dFR') : null, dBL: !isGk && RG.clips.M_dBL ? act('M_dBL') : null, dBR: !isGk && RG.clips.M_dBR ? act('M_dBR') : null, ready: !isGk && !isRef && RG.clips.M_oidle ? act('M_oidle') : null, walk: act(!isGk && RG.id === 'p4' && RG.clips.M_mwalk ? 'M_mwalk' : !isGk && RG.clips.M_walk2 ? 'M_walk2' : 'Walk_Loop'), jog: act(RG.clips.M_jog && !isGk ? 'M_jog' : 'Jog_Fwd_Loop'), run: act(!isGk && RG.id === 'p4' && RG.clips.M_mrun ? 'M_mrun' : RG.clips.M_run2 && !isGk ? 'M_run2' : 'Run_M'), spr: act(RG.clips.Sprint_A ? 'Sprint_A' : 'Sprint_Loop') /* v234: pique com passada longa (antes a corrida era acelerada até 2,3x) */, drib: !isGk && !isRef && RG.clips.M_dribble ? act('M_dribble') : null, back: act('M_back'), left: act(isGk && RG.clips.G_sideL ? 'G_sideL' : 'M_left'), right: act(isGk && RG.clips.G_sideR ? 'G_sideR' : 'M_right') };
    for (const k2 of Object.keys(loc)) if (!loc[k2]) delete loc[k2];
    for (const a of Object.values(loc)) { a.play(); a.setEffectiveWeight(0); } loc.idle.setEffectiveWeight(1); loc.idle.time = hashN(o.id) * 2; if (loc.ready) loc.ready.time = hashN(o.id + 'o') * 10; if (loc.wsh) loc.wsh.time = hashN(o.id + 'w') * 9; if (loc.idle) loc.idle.time = hashN(o.id + 'i') * 8; loc.run.time = hashN(o.id + 'r') * 0.6;
    const bones = {}; model.traverse(b => { if (b.isBone) bones[b.name] = b; });
    this.scene.add(root);
    return { rig: 1, RG, root, body, model, mixer, loc, act, bones, one: null, ang: o.home ? Math.PI / 2 : -Math.PI / 2, sp: 0, id: o.id, A: null, Lg: null };
  }
  // gira um osso em torno de um eixo do mundo (os ossos do rig Mixamo têm eixos próprios)
  /* v243: BUG — o tronco e a cabeça rodavam sozinhos no pique: a animação só reescreve o osso quando a pose dela muda, e no Sprint_A o tronco fica fixo; o giro para olhar a bola somava de novo a cada quadro. Agora cada osso mexido aqui volta à pose da animação antes do quadro seguinte */
  tlCut(pp) { const a = pp.oneA, tl = pp.tl; if (a && tl) { const dA = tl.dA * (1 - Math.exp(-10 * clamp(a.time / a.getClip().duration, 0, 1))); pp.ang += dA; for (const q of pp.lay || []) if (q.a === a) q.dA = dA; } pp.ev = null; pp.tl = null; pp.oneA = null; pp.one = null; } /* v243 */
  rotW(b, axis, ang) { if (!b || !b.parent) return; if (this._rq && !b._rs) { b._rs = 1; (b._r0 || (b._r0 = new T.Quaternion())).copy(b.quaternion); this._rq.push(b); } const pq = this._q1 || (this._q1 = new T.Quaternion()), r = this._q2 || (this._q2 = new T.Quaternion()); b.parent.getWorldQuaternion(pq); r.setFromAxisAngle(axis, ang); b.quaternion.premultiply(pq.clone().invert().multiply(r).multiply(pq)); b.updateMatrixWorld(true); }
  // anima o boneco. v157: animações do Mixamo (Soccer Game Pack) para cada lance; o resto como antes
  rigPut(pp, o, p, X, Z, spm, dt, now, S, isGk, isRef, toBall, party) {
    const RG = pp.RG || (isGk ? this.rig.gk : this.rig.pl), has = n => !!RG.clips[n], B = S.ball || {};
    // lance da vez (um por vez; fica até a animação terminar)
    const K = S.kick && S.kick.id === o.id ? S.kick : null, Tp = S.trap && S.trap.id === o.id && S.trap.t0 ? S.trap : null, dv = S.dive && S.dive.id === o.id ? S.dive : null;
    const start = (n, ts, off, key, mxMs) => { if (spm > 1.8 && EMO.test(n) && !party) return; /* v234: reclamar, acenar ou lamentar só parado ou andando (antes o jogador atravessava o campo com as pernas paradas) */ if (!has(n) || pp.evKey === key || (pp.evO && pp.evO.includes(key))) return; if (pp.evKey) { (pp.evO || (pp.evO = [])).unshift(pp.evKey); if (pp.evO.length > 5) pp.evO.length = 5; } /* v239: gesto trocado por outro não volta (carrinho e cartão se alternavam a cada quadro) */ pp.evKey = key; pp.ev = { n, t0: now, ts: ts || 1, off: off || 0, until: now + ((RG.clips[n].duration - (off || 0)) / (ts || 1)) * 1000 - 120 }; if (mxMs) pp.ev.until = Math.min(pp.ev.until, now + mxMs); /* v234: em velocidade, termina o gesto e já segue correndo (antes as pernas ficavam plantadas e o corpo deslizava) */
      if (TURNY[n]) pp.tl = { until: pp.ev.until, dA: TURNY[n] }; else if (pp.tl && now < pp.tl.until) pp.tl = null; }; // v164: virada da animação: soma o giro no fim
    /* v194: chute/passe: o clipe começa no ponto certo para o pé bater na bola no instante em que ela sai (CT = instante do contato medido nos dados do clipe: pico de velocidade da ponta do pé) e usa o pé certo (canhoto = clipe espelhado) */
    const CT = { M_kick: 0.2, M_pass: 0.42, M_pass2: 0.4, M_strike: 0.38, M_chip: 0.48, M_scissor: 0.75, M_pen: 0.7, M_mkick: 0.48, M_rk_pass: 0.8, M_rk_strike: 0.9, M_rk_pen1: 1.13, M_rk_pen2: 1.13 }, LDT = { M_scissor: 0.12, M_pen: 0.12, M_rk_pen1: 0.14, M_rk_pen2: 0.14 };
    const strongF = id => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 1000; return h < 780 ? 'R' : 'L'; };
    const kst = (n, ts, key) => { if (!has(n)) return; const f = (K && K.ft) || strongF(o.id), m = f !== (n === 'M_kick' || n === 'M_rk_strike' ? 'L' : 'R') /* v203: M_rk_strike também é de pé esquerdo */ && has(n + '~'); const D = LDT[n] || 0.09; if (this.bLag && this.bLag.k !== key) this.bLag = null; if (!this.bLag) { const C = this._cb; this.bLag = { k: key, t0: now, D: D * 1000, cr: C && C.on === o.id && C.raw && now - C.raw[0] < 60 && now - C.t0 > 130 ? C.raw : 0 }; /* v241: só quando a bola já estava no pé (no toque de primeira ela ainda vem chegando) */ if (this.bLag.cr && K && !K.head && !/pen|scissor/.test(n)) pp.kf = { f: f === 'R' ? 1 : 0, tc: now + D * 1000, a: KF != null ? KF : pp.ang, p: null }; } /* a bola só sai quando o pé encosta: a bola desenhada atrasa D ms e alcança aos poucos */ start(m ? n + '~' : n, ts, Math.max(0, (CT[n] || 0.3) - D * ts), key, spm > 2.2 && !S.pkm && n !== 'M_scissor' && !/pen/.test(n) ? D * 1000 + (K && K.shot ? 330 : 210) : 0); };
    const pick1 = (arr, k) => arr.filter(has)[Math.floor(hashN(o.id + k) * arr.filter(has).length)];
    /* v215: o marcador mais perto de quem tem a bola fica em posição de combate (mocap "Defending"), de frente, joelhos dobrados, dando o bote */
    if (this._dfT !== now) { this._dfT = now; this._dfId = null; const cr = S.car && S.meta && S.meta[S.car], cp = cr && S.ps[S.car];
      if (cp && !(S.setp && now < S.setp.until) && !(S.restart && now < S.restart.until) && !S.pkm) { let bd = 4.5; for (const id in S.meta) { const m = S.meta[id]; if (m.sd === cr.sd || m.off || m.pos === 'GOL') continue; const q = S.ps[id]; if (!q) continue; const dm = Math.hypot((q.x - cp.x) * L, (q.y - cp.y) * WD); if (dm < bd) { bd = dm; this._dfId = id; } } } }
    if (!isGk && !isRef && this._dfId === o.id && spm < 0.8 && !(K) && has('M_rk_def')) start('M_rk_def', 1, hashN(o.id + 'df') * 2, 'df' + o.id + Math.floor((now + hashN(o.id) * 4000) / 4400));
    else if (pp.evKey && /^df/.test(pp.evKey) && pp.ev && (this._dfId !== o.id || spm >= 1.3)) { pp.ev.until = now; } /* saiu da marcação: volta a correr normal */
    /* v214: goleiro esperando o pênalti na posição de defesa do mocap */
    /* v239: espera o pênalti na posição de pronto, com as mãos abertas */
    /* v214: pênalti — a animação de cobrança começa antes, com a corrida inteira, e o pé encosta na bola na hora do chute */
    if (pp._nw != null && Math.abs(now - pp._nw) > 500) { pp.evO = null; pp.rcK = pp.hTk = pp.cst = null; } pp._nw = now; /* replay: o tempo voltou */
    const PR = S.penRun && S.penRun.id === o.id ? S.penRun : null;
    /* v239: corpo certo para cada lance — SF: passe chegando para ele; KF: direção do toque que ele acabou de dar; fcT: para onde o motor pede que ele vire */
    const lin = !isGk && !isRef && !party, SF = lin && S.step && S.step.k === 'fly' && S.step.toId === o.id && !S.step.shot && !S.step.pk ? S.step : null;
    const KF = K && lin && !K.head && now - K.t0 < 420 && S.step && S.step.k === 'fly' && S.step.t0 >= K.t0 - 1 ? Math.atan2((S.step.x1 - S.step.x0) * L, (S.step.y1 - S.step.y0) * WD) : null, fcT = KF != null ? KF : lin && p.bW ? Math.atan2(p.bX, p.bY) : null;
    if (PR && !isGk) { const pn = hashN(o.id + PR.at) < 0.5 && has('M_rk_pen1') ? 'M_rk_pen1' : has('M_rk_pen2') ? 'M_rk_pen2' : null, tl = (PR.at - now) / 1000, cT = 1.13, tsP = 0.82; /* v235: corrida mais cadenciada (era 0,95) */
      if (PR.st) { const mir = PR.ft === 'L' ? '~' : '', n0 = PR.st === 'panenka' && has('M_chip') ? 'M_chip' : PR.cross ? 'M_rk_pen2' : 'M_rk_pen1', n1 = has(n0 + mir) ? n0 + mir : n0, c1 = n0 === 'M_chip' ? 0.48 : 1.13; if (tl <= 0.46 && tl > -0.3) start(n1, 1, Math.max(0, c1 - tl), 'pr' + PR.at); } /* v239: pé certo, gesto conforme o lado do chute */
      else
      if (pn && tl * tsP <= cT && tl > -0.3) start(pn, tsP, Math.max(0, cT - tl * tsP), 'pr' + PR.at); }
    const GA = isGk && S.gkAct && S.gkAct.id === o.id && now > S.gkAct.at - 900 && now < S.gkAct.at + 700 ? S.gkAct : null;
    if (GA && now < GA.at) { const dr = GA.k === 'drop' && has('G_drop'), ts = 1.7; start(dr ? 'G_drop' : 'G_throw', ts, Math.max(0, (dr ? 2.1 : 1.46) - (GA.at - now) / 1000 * ts), 'ga' + GA.at); } /* v239 */
    if (K && now - K.t0 < 250 && !(PR && pp.evKey === 'pr' + PR.at) && !(GA && pp.evKey === 'ga' + GA.at)) {
      const lat = !isGk && (B.y < 0.012 || B.y > 0.988) && !K.shot, lbl = S.label && S.label.t;
      if (K.head) start(has('M_header') ? 'M_header' : 'Jump_Start', 1.5, 0.25, 'k' + K.t0);
      else if (isGk && K.hnd && !K.long) start(has('G_pass') && hashN(o.id + K.t0) < 0.33 ? 'G_pass' : has('G_throw2') && hashN(o.id + K.t0) > 0.66 ? 'G_throw2' : 'G_throw', has('G_pass') && hashN(o.id + K.t0) < 0.33 ? 1.8 : 1.7, has('G_pass') && hashN(o.id + K.t0) < 0.33 ? 1.2 : 0.55, 'k' + K.t0);
      else if (lat) { if (has('M_rk_throw')) start('M_rk_throw', 1.3, 1.35, 'k' + K.t0); else start('M_throw', 1.6, 0.6, 'k' + K.t0); } /* v203: lateral com mocap */
      else if (K.shot && S.pkm) { const pn = hashN(o.id + K.t0); kst(pn < 0.4 && has('M_rk_pen1') ? 'M_rk_pen1' : pn < 0.8 && has('M_rk_pen2') ? 'M_rk_pen2' : 'M_pen', pn < 0.8 ? 1.15 : 1.4, 'k' + K.t0); } /* v203: pênalti com mocap */
      else if (K.shot && (K.tp === 'bicicleta' || K.tp === 'voleio') && has('M_scissor')) kst('M_scissor', K.tp === 'bicicleta' ? 1.3 : 1.6, 'k' + K.t0); // v176: voleio e bicicleta
      else if (K.shot && K.tp === 'cavadinha' && has('M_chip')) kst('M_chip', 1.5, 'k' + K.t0); // v191: cavadinha com o gesto de bico por baixo da bola
      else if (K.shot && (K.tp === 'colocado' || K.tp === 'chapa' || K.tp === 'trivela' || K.tp === 'angulo') && has('M_pass')) kst('M_pass', 1.5, 'k' + K.t0); // v201: chute colocado com o passe normal (o M_pass2 parecia calcanhar)
      else if (K.shot && (K.tp === 'bomba' || K.tp === 'forte' || K.tp === 'bico') && has('M_strike')) kst(has('M_rk_strike') && hashN(o.id + K.t0 + 'b') < 0.55 ? 'M_rk_strike' : 'M_strike', 1.8, 'k' + K.t0); // v203: metade com o chute forte do mocap; v191: bomba com o peito do pé, golpe seco
      else if (K.shot && spm > 3.5 && has('M_strike')) kst('M_strike', 1.5, 'k' + K.t0);
      else if (isGk && K.hnd && K.long && has('G_drop')) start('G_drop', 2.2, 1.3, 'k' + K.t0); // v162: chutão com a bola na mão
      else if (K.shot && (B.z || 0) > 0.4 && !K.head && has('M_scissor')) kst('M_scissor', 1.7, 'k' + K.t0); // bola alta: voleio
      else if (!K.shot && K.long && (K.h || 0) > 0.5 && has('M_chip')) kst('M_chip', 1.6, 'k' + K.t0); // lançamento por cima
      else if (!K.shot && K.pt === 'pt_trivela' && has('M_pass2')) kst('M_pass2', 2.0, 'k' + K.t0); // v189: trivela (rápida, de lado do pé) e letra (mais lenta, de calcanhar)
      else if (!K.shot && K.pt === 'pt_primeira') kst('M_pass', 1.7, 'k' + K.t0); // v189: toque de primeira, sem preparar
      else if (!K.shot && K.wk) kst('M_pass', 0.95, 'k' + K.t0); // v189: pé fraco, toque desajeitado e mais lento
      else if (!K.shot && !K.long && has('M_pass2') && hashN(o.id + K.t0) < 0.04) /* v201: 45% → 4% (excesso de passe de calcanhar) */ kst('M_pass2', 1.7, 'k' + K.t0); // passe de lado do pé
      else if (K.shot && has('M_mkick') && hashN(o.id + K.t0) < 0.5) kst('M_mkick', 1.25, 'k' + K.t0); // v172: chute do boneco novo
      else if (!K.shot && has('M_rk_pass') && hashN(o.id + K.t0 + 'p') < 0.5) kst('M_rk_pass', K.long ? 1.35 : 1.5, 'k' + K.t0); /* v203: passe de chapa do mocap (metade) */
      else kst(K.shot || K.long ? 'M_kick' : 'M_pass', K.shot ? 1.1 : 1.25, 'k' + K.t0);
    }
    if (isGk && !(dv && now < dv.until)) { const SF = S.step; if (SF && SF.k === 'fly' && SF.toId === o.id && !SF.shot && SF.src === 'cross') { const hi = (SF.hEnd || 0) > 0.23, ct = hi ? 0.83 : 0.38, l = (SF.t1 - now) / 1000; if (l > 0 && l * 1.5 <= ct) { start(hi ? 'G_high' : 'G_catch', 1.5, ct - l * 1.5, 'pc' + SF.t1); pp.pc = { t0: now, tc: SF.t1, until: SF.t1 + 400, bx: SF.x1, by: SF.y1, bz: SF.hEnd || 0, kd: 'segura' }; } } } /* v239 */
    if (SF && pp.rcK !== SF.t0) { const nq = S.queue && S.queue[0], l = (SF.t1 - now) / 1000, zA = 0.15 + (SF.hEnd || 0) * 7, go = () => { pp.rcK = SF.t0; pp.rcT = SF.t1; };
      if (!(nq && (nq.k === 'sh' || nq.one)) && zA < 1.6) { if (zA > 1.02) { if (l < 0.28) { go(); pp.cst = SF.t1; } } else if (zA > 0.5) { if (l * 1.3 <= 0.3 && spm < 5) { go(); start('M_knee', 1.3, Math.max(0, 0.3 - l * 1.3), 'r' + SF.t0); } } else if (has('M_recv') && spm < 2.4 && l * 1.7 <= 0.35) { go(); start('M_recv', 1.7, Math.max(0, 0.35 - l * 1.7), 'r' + SF.t0, spm > 1.6 ? 300 : 0); } } } /* v239 */
    if (Tp && now - Tp.t0 < 250 && !(K && K.t0 >= Tp.t0 - 1) /* v239: dominou e tocou no mesmo instante: vale o toque (os dois gestos ficavam se alternando a cada quadro) */ && !(pp.rcT && Math.abs(Tp.t0 - pp.rcT) < 250) && !(isGk && ((dv && dv.tc && now < dv.until) || (pp.pc && Math.abs(Tp.t0 - pp.pc.tc) < 300) || !(S.gkHold && S.gkHold.id === o.id)))) { /* v239: agarrou no mergulho: continua o mergulho (antes ficava de pé de repente) */
      const hi = isGk ? Math.min(1, (Tp.h || 0) + (Tp.hEnd || 0) * 0.5) : (Tp.hEnd || 0) > 0.125 ? 1 : (Tp.hEnd || 0) > 0.05 ? 0.5 : 0; /* v239: pela altura em que a bola chega (antes era pela altura do voo) */
      if (isGk) start(hi > 0.85 && has('G_high') ? 'G_high' : hi < 0.15 && has('G_scoop') ? 'G_scoop' : has('G_catch2') && hashN(o.id + Tp.t0) < 0.4 ? 'G_catch2' : 'G_catch', hi > 0.85 ? 1.6 : 1.4, hi > 0.85 ? 0.6 : 0.2, 't' + Tp.t0);
      else if (hi >= 0.72) { if (pp.cst !== Tp.t0) pp.cst = Tp.t0; } else if (hi >= 0.3) start('M_knee', 1.3, 0.05, 't' + Tp.t0); else if (has('M_recv') && spm < 3.2) start('M_recv', 1.7, 0.35, 't' + Tp.t0, spm > 1.6 ? 300 : 0); /* v234: correndo, o domínio é o próprio toque da condução */ // v162: domínio rasteiro
    }
    /* v239: defesas. Cada animação tem medido o instante em que as mãos chegam ao ponto mais longe (ct), a hora do impulso (pu) e a altura das mãos nesse instante (hy):
       ela começa no ponto certo para as mãos encontrarem a bola quando ela passa, e o resto (cair, levantar) cabe no tempo que ele tem */
    if (dv && dv.tc && now >= dv.t0 - 30 && now < dv.until) {
      const ck = 'd' + dv.t0;
      if (pp.dvK !== ck) { pp.dvK = ck; pp.dvS = 0;
        const out = X > 0 ? -Math.PI / 2 : Math.PI / 2, sh0 = dv.fx != null ? Math.atan2(wx3(dv.fx) - X, wz3(dv.fy) - Z) : out; pp.dvA = out + 0.5 * Math.atan2(Math.sin(sh0 - out), Math.cos(sh0 - out)); // de frente para o chute
        const rx = -Math.cos(pp.dvA), rz = Math.sin(pp.dvA), side = dv.no ? (dv.s || 1) * rz * 2.5 : (wx3(dv.bx) - X) * rx + (wz3(dv.by) - Z) * rz, lat = Math.abs(side), R = side > 0, hM = 0.15 + (dv.bz || 0) * 7;
        let C = dv.kd === 'abafa' ? ['G_block', 0.85, 0.4, 0.27] : dv.full ? (hM < 0.5 ? (R ? ['G_diveR', 1.28, 0.5, 0.4, 1] : ['G_diveL', 1.22, 0.55, 0.25, 1]) : (R ? ['G_diveR', 0.9, 0.45, 1.3, 1] : ['G_diveL', 0.95, 0.5, 0.97, 1]))
          : hM > 1.75 ? (lat < 0.45 ? ['G_high', 0.83, 0.33, 2.28, 1] : [R ? 'G_rk_lungeR' : 'G_rk_lungeL', 0.85, 0.48, 1.79, 1]) : hM > 0.8 ? (lat < 0.4 ? [hashN(o.id + ck) < 0.5 ? 'G_catch' : 'G_catch2', 0.38, 0.06, 1.42] : [R ? 'G_rk_stepL' : 'G_rk_stepR', 0.72, 0.4, 1.38])
          : lat < 0.45 || dv.kd === 'pe' ? ['G_scoop', hM < 0.5 ? 0.75 : 0.62, 0.4, 0.25] : R ? ['G_rk_low', 1.5, 1, 0.49] : ['G_block', 0.85, 0.4, 0.27];
        if (dv.kd === 'pe') C = [R ? 'G_rk_stepL' : 'G_rk_stepR', 0.6, 0.35, 1.2]; if (!has(C[0])) C = [R ? 'G_diveR' : 'G_diveL', 0.92, 0.48, 1.1, 1];
        const ld = Math.max(0.08, (dv.tc - now) / 1000), ts = clamp((C[1] - C[2] * 0.7) / ld, 1, 2.6); pp.dvR = R; pp.dvL = C[4] ? clamp(hM - C[3], -0.25, 0.7) : 0; start(C[0], ts, Math.max(0, C[1] - ld * ts), ck);
      }
      if (!pp.dvS && now > dv.tc + 80 && pp.oneA && pp.ev && pp.evKey === ck) { pp.dvS = 1; const rem = Math.max(0.1, RG.clips[pp.ev.n].duration - pp.oneA.time), t2 = clamp(rem / Math.max(0.25, (dv.until - now) / 1000), 1, 2.8); pp.oneA.timeScale = t2; pp.ev.until = Math.min(dv.until, now + rem / t2 * 1000 - 120); }
    }
    if (dv && !dv.tc && now >= (dv.t0 || 0) - 160) { // mergulho para o lado da bola (pula a preparação e acelera)
      const tx = wx3(dv.x), tz = wz3(dv.y), rx = -Math.cos(pp.ang), rz = Math.sin(pp.ang), side = (tx - X) * rx + (tz - Z) * rz;
      const dd = Math.hypot(tx - X, tz - Z), hiD = (dv.z || 0) > 0.6, ck = 'd' + dv.t0;
      if (dd < 0.8 && has('G_block')) start('G_block', 1.6, 0.35, ck);
      else if (hiD && dd < 1.3 && has('G_high')) start('G_high', 1.9, 0.3, ck); /* v191: bola no alto perto do corpo: pula e espalma */
      else if (dd < 1.2 && !hiD && has('G_rk_stepL') && hashN(o.id + ck) < 0.5) start(side > 0 ? 'G_rk_stepL' : 'G_rk_stepR', 1.6, 0.6, ck); /* v203: passo lateral e defesa (mocap) */
      else if (dd < 2.1 && !hiD && has(side > 0 ? 'G_sideR' : 'G_sideL')) start(side > 0 ? 'G_sideR' : 'G_sideL', 1.9, 0.3, ck); /* v191: bola rasteira perto: passo lateral e defesa */
      else if (!hiD && (dv.z || 0) < 0.15 && dd < 1.4 && has('G_rk_low')) start('G_rk_low', 1.8, 0.75, ck); /* v203: bola rasteira no corpo: agacha e segura (mocap) */
      else if (!hiD && dd < 2.3 && has('G_rk_lungeL') && (S.pkm || (S.setp && S.setp.type === 'pen') || hashN(o.id + ck) < 0.6) /* v214: no pênalti sempre o movimento do mocap */) start(side > 0 ? 'G_rk_lungeL' : 'G_rk_lungeR', 1.7, 0.9, ck); /* v203: estica o corpo sem mergulhar (os nomes do mocap são espelhados) */
      else start(side > 0 ? 'G_diveR' : 'G_diveL', hiD ? 2.3 : 2, hiD ? 0.3 : 0.45, ck);
    }
    const DWo = S.down && S.down.id === o.id ? S.down : S.down2 && S.down2.id === o.id ? S.down2 : null, downNow = DWo && now < Math.max(DWo.until - 450, (pp.dnK === DWo.until ? pp.dn0 : (pp.dnK = DWo.until, pp.dn0 = now)) + 420) /* v234: começa a levantar antes de sair andando (antes levantava já correndo) */; /* v182: no choque os dois caem */
    if (downNow) { if (!pp.wasDown) { pp.wasDown = 1; start(has('M_trip') ? 'M_trip' : 'Death01', 1.3, 0.25, 'dn' + DWo.until); } }
    else if (pp.wasDown) { pp.wasDown = 0; start('M_standup', 1.5, 0.2, 'up' + now); }
    if (S.slide && S.slide.id === o.id && now < S.slide.until) start('M_slide', 1.5, 0.15, 's' + S.slide.until);
    if (pp.ev && /^M_turn[LR]$/.test(pp.ev.n) && spm > 1.0) this.tlCut(pp); /* v202: virada parada cancelada quando ele começa a andar */
    if (pp.ev && spm > 2.2 && ((!party && EMO.test(pp.ev.n)) || (now - pp.ev.t0 > 320 && /^M_(recv|chest|knee|header|pass|pass2|kick|strike|chip|mkick|rk_pass|rk_strike|throw|rk_throw|standup)~?$/.test(pp.ev.n)))) pp.ev.until = now; else if (pp.ev && party && spm > (/^M_(disap|look)$/.test(pp.ev.n) ? 1.3 : 2.2) && now - pp.ev.t0 > 350 && (EMO.test(pp.ev.n) || /^(M_cele1|Jump_Start|G_miss)$/.test(pp.ev.n))) pp.ev.until = now; /* v234: saiu correndo: larga o gesto */
    let ev = pp.ev && now < pp.ev.until ? pp.ev : null; if (!ev) pp.ev = null;
    let one = null;
    { // v162: drible com giro, meia-volta correndo, reclamação, lamento e comemoração (Mixamo)
      const lb = S.label && now < S.label.until ? S.label : null;
      if (lb && lb.n === o.n && /^skill_/.test(lb.t) && S.car === o.id) start(has('M_mspin') && hashN(o.id + lb.until) < 0.5 ? 'M_mspin' : 'M_spin', 1.3, 0.1, 'sp' + lb.until); // v172: drible com giro do boneco novo
      if (lb && lb.n === o.n && (lb.t === 'card_y' || lb.t === 'card_r') && !(S.slide && S.slide.id === o.id && now < S.slide.until)) start('M_angry', 1.4, 0.3, 'cd' + lb.until);
      if (isRef && lb && (lb.t === 'card_y' || lb.t === 'card_r') && has(lb.t === 'card_r' ? 'M_rk_card2' : 'M_rk_card1')) start(lb.t === 'card_r' ? 'M_rk_card2' : 'M_rk_card1', 1.1, 0.2, 'rc' + lb.until); /* v203: o juiz mostra o cartão */
      if (lb && lb.n === o.n && lb.t === 'erra') { const g2 = pick1(['M_headno', 'M_annoy', 'M_dismiss', 'M_thought', 'M_sarc'], 'er' + lb.until); if (g2) start(g2, 1.3, 0.1, 'er' + lb.until); }
      if (Tp && now - Tp.t0 > 600 && now - Tp.t0 < 760 && !isGk && spm < 2.5 && hashN(o.id + Tp.t0) < 0.1) { const g3 = pick1(['M_nod', 'M_ack', 'M_hnod', 'M_lnod'], 'ap' + Tp.t0); if (g3) start(g3, 1.4, 0.2, 'ap' + Tp.t0); } // v164: recebeu bem: acena
      if (lb && ['espalma', 'encaixa', 'abafa', 'segura', 'soco', 'esp'].includes(lb.t) && !isGk && !(S.kick && S.kick.id === o.id) && (o.home ? S.poss !== 'h' : S.poss !== 'a') && Math.hypot(X - (o.home ? -L / 2 : L / 2), Z) < 24 && hashN(o.id + lb.until) < 0.5) start('M_relief', 1.4, 0.3, 'rl' + lb.until); // a zaga respira aliviada
      if (lb && lb.t === 'tm' && isGk && has('G_place') && S.poss === (o.home ? 'h' : 'a')) start('G_place', 1.8, 0.8, 'gp' + lb.until); // tiro de meta: o goleiro ajeita a bola
      { const Mm = S.M, inj = Mm && Mm.ev && Mm.ev.find(e => e.t === 'lesao' && e.n === o.n && Mm.min - e.m <= 2); if (inj && !isGk && spm < 1.5) start(hashN(o.id) < 0.5 ? 'M_injL' : 'M_injR', 0.9, 0, 'inj' + inj.m); } // machucou: anda mancando
      if (lb && ['espalma', 'encaixa', 'abafa', 'segura', 'soco', 'esp'].includes(lb.t) && S.kick && S.kick.shot && S.kick.id === o.id) { const g4 = pick1(['M_headno', 'M_annoy', 'M_thought'], 'ms' + lb.until); if (g4) start(g4, 1.2, 0.1, 'ms' + lb.until); }
      const FX = S.penFx && now - S.penFx.t0 < 2600 && now > S.penFx.t0 ? S.penFx : null;
      if (FX && !party && !isRef && pp.fxK !== FX.t0) { const el = now - FX.t0, me = o.home ? 'h' : 'a', kf = 'fx' + FX.t0, go = (n, ts, off) => { if (n && spm < 1.6) { pp.fxK = FX.t0; start(n, ts, off || 0, kf); } };
        if (FX.tk === o.id) { if (el > 260) { if (FX.r !== 'gol') { if (S.pkm || FX.r === 'fora') go(pick1(['M_disap', 'M_headno', 'M_disap'], kf), 1.05, 0.1); } else if (S.pkm) go(pick1(['M_cele1', 'M_happy'], kf), 1.1); } }
        else if (FX.gk === o.id) { if (el > 300 && FX.r !== 'gol' && !(dv && now < dv.until) && !(S.gkHold && S.gkHold.id === o.id)) go(pick1(['M_cele1', 'M_happy'], kf), 1.15); }
        else if (S.pkm && !isGk && el > 200 + hashN(o.id + kf) * 500) { if (hashN(o.id + kf + 'r') < 0.75) go((FX.r === 'gol') === (me === FX.side) ? pick1(['M_cele1', 'M_happy'], o.id + kf) : pick1(['M_disap', 'M_headno'], o.id + kf), 1.1); else pp.fxK = FX.t0; } } /* v239 */
      if (party && party.t0 && now - party.t0 < 400) {
        if (party.side !== (o.home ? 'h' : 'a')) { if (isGk) { if (!(dv && now < dv.until)) start('G_miss', 1.4, 0.9, 'gm' + party.t0); /* v239: termina o mergulho */ } else if (hashN(o.id + party.t0) < 0.6) start(hashN(o.id + 'lk' + party.t0) < 0.35 && has('M_look') ? 'M_look' : 'M_disap', 1.25, 0.2, 'ds' + party.t0); }
        else if (party.by !== o.n && isGk && has('M_happy')) start('M_happy', 1.2, 0, 'cl' + party.t0);
      }
      if (party && party.t0 && party.side === (o.home ? 'h' : 'a') && party.by !== o.n && !isGk && pp.hugK !== party.t0) { /* v182: comemoração em grupo — cada companheiro chega correndo e, perto de quem fez o gol, pula/abraça/vibra */
        const sc = this._scP; if (sc && Math.hypot(X - sc[0], Z - sc[1]) < 3.2) { pp.hugK = party.t0; const r = hashN(o.id + 'hg' + party.t0), an = r < 0.3 && has('Jump_Start') ? 'Jump_Start' : r < 0.6 && has('M_happy') ? 'M_happy' : 'M_cele1'; start(an, 1.1, 0, 'cl' + party.t0); } }
      if (false && !ev && spm > 4 && !isGk && has('M_turn180')) { /* v202: desligada (corpo de costas enquanto anda = deslizamento) */ const mv0 = Math.atan2((p.vx || 0) * L, (p.vy || 0) * WD), dd = Math.atan2(Math.sin(mv0 - pp.ang), Math.cos(mv0 - pp.ang)); if (Math.abs(dd) > 2.7 && (!pp.lt180 || now - pp.lt180 > 3500)) { pp.lt180 = now; start('M_turn180', 1.5, 0.05, 'tr' + now); } }
      if (!pp.ev && !isRef) { const dd2 = Math.atan2(Math.sin(toBall - pp.ang), Math.cos(toBall - pp.ang)), mv1 = Math.atan2((p.vx || 0) * L, (p.vy || 0) * WD), dr2 = Math.atan2(Math.sin(mv1 - pp.ang), Math.cos(mv1 - pp.ang));
        if (spm < 0.5 && fcT == null && Math.abs(dd2) > 1.4 && (!pp.ltT || now - pp.ltT > 3000)) { pp.ltT = now; start(dd2 > 0 ? 'M_turnL' : 'M_turnR', 1.3, 0.05, 'tn' + now); }
        else if (false && !isGk && spm > 3.5 && dr2 < -0.5 && dr2 > -1.2 && S.car !== o.id && /* v202: virada correndo desligada (gira no lugar enquanto anda) */ (!pp.ltR || now - pp.ltR > 4000) && hashN(o.id + Math.floor(now / 4000)) < 0.2) { pp.ltR = now; start('M_rturnR', 1.2, 0.05, 'rt' + now); } }
      ev = pp.ev && now < pp.ev.until ? pp.ev : null;
    }
    pp.celOn = party && party.by && o.n === party.by ? (pp.celOn ? spm < 3.4 : spm < 2.4) : false; /* v234: quem fez o gol corre de verdade e comemora quando chega (antes dançava deslizando ~9 m) */
    if (pp.celOn) one = !ev ? (() => { const r = hashN(o.id + (party.t0 || 0)), rk = ['M_rk_cel1', 'M_rk_cel2', 'M_rk_cel3'].filter(n => RG.clips[n]); return r < 0.55 && rk.length ? rk[Math.floor(r / 0.55 * rk.length)] : r < 0.75 && RG.clips.M_cocky ? 'M_cocky' : RG.clips.M_cele2 ? 'M_cele2' : 'Dance_Loop'; })() /* v203: comemorações do mocap */ : 'Dance_Loop';
    else if (ev) one = ev.n;
    else if (S.jump && S.jump.ids && S.jump.ids.includes(o.id) && now < S.jump.until) one = has('M_header') ? 'M_header' : 'Jump_Start';
    else if (S.step && S.step.k === 'tk' && S.step.shd && (S.step.tk === o.id || S.step.vic === o.id)) one = 'Push_Loop';
    const oneKey = one ? one + '|' + (ev ? pp.evKey : '') : null;
    /* v234: gestos em camadas — cada gesto entra e sai no tempo dele e a corrida ocupa exatamente o que sobra (a soma dá sempre 1). Antes a corrida era desligada no mesmo quadro
       em que o gesto ainda estava entrando, e o corpo puxava para a pose de base do boneco: era o "tranco" no começo de cada passe, chute e domínio */
    if (oneKey !== pp.one) { pp.one = oneKey; if (one) { const LY = pp.lay || (pp.lay = []); let a = pp.act(one); if (LY.some(q => q.a === a)) { const C2 = RG.clips2 || (RG.clips2 = {}); a = pp.mixer.clipAction(C2[one] || (C2[one] = RG.clips[one].clone())); const i = LY.findIndex(q => q.a === a); if (i >= 0) { a.stop(); LY.splice(i, 1); } } /* o mesmo gesto de novo: outra cópia, para misturar em vez de pular */
      a.reset(); a.setLoop(one === 'Dance_Loop' || one === 'Push_Loop' || one === 'M_cele2' || one === 'M_cocky' ? T.LoopRepeat : T.LoopOnce, Infinity); a.clampWhenFinished = true; a.timeScale = ev ? ev.ts : 1; a.time = ev ? ev.off : 0; a.setEffectiveWeight(0); a.play(); pp.oneA = a; const fd = fadeOf(one); LY.push({ a, u: 0, i: fd[0], o: fd[1], dA: 0 }); } else pp.oneA = null; }
    // direção: correndo para frente vira para onde vai; acompanhando o lance devagar fica de frente para a bola e anda de costas/de lado
    const idle = spm < 0.6, mv = Math.atan2((p.vx || 0) * L, (p.vy || 0) * WD), relB = Math.atan2(Math.sin(mv - toBall), Math.cos(mv - toBall));
    { const wS = p.wS || 0; if (isGk) pp.go = 0; else if (!pp.go) { if (wS > 3.9 || spm > 3.4) pp.go = 1; } else if (wS < 3.1 && spm < 2.9) pp.go = 0; } const go = pp.go && S.car !== o.id && Math.hypot((p.vx || 0) * L, (p.vy || 0) * WD) > 0.5; /* v243 */
    const carrier = S.car === o.id, side = !idle && !carrier && !one && fcT == null && (isGk ? spm < 4 : !go) && Math.abs(relB) > 0.95 && pp.loc.back && (isGk || Math.hypot(wx3(B.x || 0.5) - X, wz3(B.y || 0.5) - Z) < 32);
    const dvN = isGk && dv && dv.tc && now >= dv.t0 && now < dv.until, fLim = spm < 2.6 ? 9 : clamp(2.6 - (spm - 2.6) * 0.8, 0.3, 9), want = dvN && pp.dvA != null ? pp.dvA : fcT != null ? (fLim > 3.2 ? fcT : mv + clamp(Math.atan2(Math.sin(fcT - mv), Math.cos(fcT - mv)), -fLim, fLim)) : (idle && !go) || side ? toBall : mv; /* v239: no mergulho o corpo continua de frente para o chute (antes virava para onde ia, no meio do ar) */
    if (pp.tl && pp.one && /^M_turn[LR]\|/.test(pp.one) && spm > 1.0) this.tlCut(pp); /* v202: começou a andar no meio da virada parada: cancela (senão o corpo girava no lugar deslizando) */
    if (pp.tl && now >= pp.tl.until) { pp.ang += pp.tl.dA; for (const q of pp.lay || []) if (q.a === pp.oneA) q.dA = pp.tl.dA; pp.tl = null; pp.oneA = null; pp.one = null; } // fim da virada: o corpo já está virado
    if (!pp.tl) { let d = want - pp.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); if (S.car !== o.id && Math.abs(d) > 2.5 && Math.abs(pp.av || 0) > 1.5 && pp.av * d < 0) d += d < 0 ? 2 * Math.PI : -2 * Math.PI; /* v243: meia-volta termina para o lado em que começou */ const cr = carrier && !isGk && KF == null, wm = (KF != null ? 11 : cr ? (idle ? 3.2 : 5.2) : fcT != null ? 8 : idle && !go ? 3.2 : spm > 5 ? 7.5 : 9) * dt, a0 = pp.ang; pp.ang += clamp(d * Math.min(1, dt * (KF != null ? 14 : fcT != null ? 9 : idle && !go ? 2.4 : side ? 6 : spm > 3 || go ? 13 : 8)), -wm, wm); /* v202: corpo acompanha a direção mais rápido; v226: com limite de giro (ninguém vira de costas num quadro) */
      if (cr && dt > 0) { const v = (pp.ang - a0) / dt, v1 = (pp.av || 0) + clamp(v - (pp.av || 0), -34 * dt, 34 * dt); if (Math.abs(v1) < Math.abs(v)) pp.ang = a0 + v1 * dt; } pp.av = dt > 0 ? (pp.ang - a0) / dt : 0; /* v241: com a bola, o giro começa aos poucos e vai no máximo a ~300°/s (era 458) */ }
    pp.root.rotation.y = pp.ang;
    pp.sp += (spm - pp.sp) * Math.min(1, dt * 12); /* v202: acompanha a aceleração mais rápido (6 → 12) */ const s = pp.sp, sz = pp.model.scale.y || 1;
    if (!pp.gt) { pp.gt = {}; for (const [n, a] of Object.entries(pp.loc)) { const nm = a.getClip().name, g = GAIT[nm]; if (g) pp.gt[n] = { m: g[0], ph: g[1], v: g[2] * sz, dir: g[3] * Math.PI / 180, dur: a.getClip().duration, L: g[2] * sz * a.getClip().duration / g[0] }; } pp.gp = hashN(o.id + 'r'); pp.lw = {}; pp.fwd = ['walk', 'jog', 'run', 'spr'].filter(n => pp.gt[n] && !(n === 'jog' && pp.gt.jog.v > pp.gt.run.v * 0.8)); pp.dirs = ['dFL', 'left', 'dBL', 'back', 'dBR', 'right', 'dFR'].filter(n => pp.gt[n]); }
    const w = { idle: clamp(1 - s / 0.8, 0, 1) }, G = pp.gt, mvW = 1 - w.idle;
    { // para a frente: mistura os dois ritmos vizinhos (andar → trotar → correr → pique) conforme a velocidade
      const F = pp.fwd; let i = 0; while (i < F.length - 2 && s > G[F[i + 1]].v) i++; const a = F[i], b = F[i + 1], k = b ? clamp((s - G[a].v) / Math.max(0.1, G[b].v - G[a].v), 0, 1) : 0; w[a] = mvW * (1 - k); if (b) w[b] = mvW * k; }
    if (G.drib) { const dw = carrier && !idle ? clamp(1 - (s - 4.2) / 1.6, 0.35, 1) : 0; pp.dribW = (pp.dribW || 0) + (dw - (pp.dribW || 0)) * Math.min(1, dt * 7); for (const n of pp.fwd) if (w[n]) w[n] *= 1 - pp.dribW; w.drib = mvW * pp.dribW; }
    { // de lado, na diagonal e de costas: mistura as duas direções vizinhas (antes trocava de uma para a outra num quadro só)
      const vv = pp._va || [Math.sin(mv), Math.cos(mv)], rel0 = Math.atan2(vv[0], vv[1]) - pp.ang, kD = Math.min(1, dt * 9); pp.dx = (pp.dx == null ? 1 : pp.dx) + (Math.cos(rel0) - (pp.dx == null ? 1 : pp.dx)) * kD; pp.dy = (pp.dy || 0) + (Math.sin(rel0) - (pp.dy || 0)) * kD;
      const rel = Math.atan2(pp.dy, pp.dx), q = pp.dirs.length > 2 ? clamp((4.4 - s) / 1.2, 0, 1) : 0;
      if (q > 0 && Math.abs(rel) > 0.12) { const R = pp.dirs.map(n => [n, G[n].dir]).concat([['F', 0]]), nx = [null, 9], pv = [null, 9]; for (const [n, d] of R) { const e = Math.atan2(Math.sin(d - rel), Math.cos(d - rel)); if (e >= 0 && e < nx[1]) { nx[0] = n; nx[1] = e; } if (e < 0 && -e < pv[1]) { pv[0] = n; pv[1] = -e; } }
        const tot = nx[1] + pv[1] || 1, sh = {}; if (nx[0]) sh[nx[0]] = pv[1] / tot; if (pv[0]) sh[pv[0]] = (sh[pv[0]] || 0) + nx[1] / tot; const keep = 1 - q + q * (sh.F || 0); for (const n of pp.fwd) if (w[n]) w[n] *= keep; if (w.drib) w.drib *= keep; for (const n in sh) if (n !== 'F') w[n] = (w[n] || 0) + mvW * q * sh[n]; } }
    if (pp.loc.wsh) { const far = Math.hypot(wx3(B.x || 0.5) - X, wz3(B.y || 0.5) - Z) > 45 ? 1 : 0; pp.wshW = (pp.wshW || 0) + (far - (pp.wshW || 0)) * Math.min(1, dt * 1.5); w.wsh = w.idle * pp.wshW; w.idle *= 1 - pp.wshW; }
    if (pp.loc.ready) { const near = Math.hypot(wx3(B.x || 0.5) - X, wz3(B.y || 0.5) - Z) < 28 ? 1 : 0; pp.rdy = (pp.rdy || 0) + (near - (pp.rdy || 0)) * Math.min(1, dt * 2); w.ready = w.idle * pp.rdy; w.idle *= 1 - pp.rdy; }
    // peso dos gestos (o mais novo por cima) e o que sobra para a corrida
    let rest = 1; { const LY = pp.lay || (pp.lay = []); let bodyY = 0; for (let i = LY.length - 1; i >= 0; i--) { const q = LY[i], on = q.a === pp.oneA; q.u = clamp(q.u + (on ? dt / q.i : -dt / q.o), 0, 1); const e = q.u * q.u * (3 - 2 * q.u), ww = rest * e; rest -= ww; if (!on && q.u <= 0) { q.a.stop(); LY.splice(i, 1); continue; } q.a.setEffectiveWeight(ww); bodyY -= q.dA * ww; /* fim da virada: o corpo já girou, o clipe ainda sai */ } pp.body.rotation.y = bodyY; }
    const ow = 1 - rest;
    { // uma passada só para todos os ritmos: a cadência sai do comprimento da passada misturada, então o pé acompanha o chão
      let sum = 0, Lm = 0, r0 = 0, wg = 0; const kW = Math.min(1, dt * 14); for (const n in pp.loc) { const c = pp.lw[n] || 0; pp.lw[n] = c + ((w[n] || 0) - c) * kW; sum += pp.lw[n]; } sum = sum || 1;
      for (const n in G) { const c = pp.lw[n] / sum; if (c > 0.001) { Lm += c * G[n].L; r0 += c * G[n].m / G[n].dur; wg += c; } } r0 = wg > 0 ? r0 / wg : 1;
      const rate = wg > 0.02 ? clamp((s + (spm - s) * 0.8) / Math.max(0.2, Lm), r0 * 0.55, r0 * 1.82 /* v236: no pique mais rápido a perna acompanha (era 1,6) */) : 0; pp.gp = (pp.gp + rate * dt) % 1000; if (this._rp && S.gait && S.gait.id === o.id) { const d = S.gait.p - pp.gp; pp.gp = (pp.gp + (d - Math.round(d)) * Math.min(1, dt * 12) + 1000) % 1000; } /* v241 */
      if (carrier && !isGk && !this._rp) { let c = 0, x = 0, cw = 0; for (const n in G) { const k = pp.lw[n] || 0, q = TOQ[pp.loc[n].getClip().name]; if (q && k > 0.001) { c += k * q[0]; x += k * q[1]; cw += k; } } if (cw > 0.02) (S.__b || S).gait = { id: o.id, p: pp.gp, r: rate, a: S.__b ? -pp.ang : pp.ang, c: c / cw, x: (x / cw + 0.22) * sz, m: S.__b ? -1 : 1, t: now }; } /* v241: a simulação põe a bola no ritmo desta passada (no 2º tempo o campo é espelhado: m = -1) */
      for (const n in pp.loc) { const a = pp.loc[n], g = G[n], c = pp.lw[n] / sum * rest; a.setEffectiveWeight(c > 0.002 ? c : 0); if (g) { a.timeScale = 0; const t = (pp.gp + g.ph) / g.m; a.time = (t - Math.floor(t)) * g.dur; } } }
    if (pp.ikQ && pp.ikQ.length) { for (let i = pp.ikQ.length - 1; i >= 0; i--) pp.ikQ[i][0].quaternion.copy(pp.ikQ[i][1]); pp.ikQ.length = 0; } /* v239 */
    { const R = this._rq = pp.rq || (pp.rq = []); for (const b of R) { b.quaternion.copy(b._r0); b._rs = 0; } R.length = 0; } /* v243 */
    pp.mixer.update(dt);
    // por cima: cabeça olhando a bola (parado/andando)
    pp.root.rotation.z = 0; pp.root.position.y = dvN && pp.dvL ? pp.dvL * (now < dv.tc ? Math.sin(clamp((now - dv.t0) / Math.max(1, dv.tc - dv.t0), 0, 1) * Math.PI / 2) : Math.max(0, 1 - ((now - dv.tc) / 320) ** 2)) : 0; /* v239: salto mais alto ou mais rasteiro, conforme a bola */
    { // v226: peso do corpo — inclina para a frente na arrancada, para trás na freada e para dentro da curva (pela aceleração de verdade)
      const va = pp._va, pv = pp._vb; if (va && pv && dt > 0.001) { const k = Math.min(1, dt * 7); pp._ax = (pp._ax || 0) + ((va[0] - pv[0]) / dt - (pp._ax || 0)) * k; pp._az = (pp._az || 0) + ((va[1] - pv[1]) / dt - (pp._az || 0)) * k; } if (va) pp._vb = [va[0], va[1]];
      const sn = Math.sin(pp.ang), cs = Math.cos(pp.ang), on = one || idle ? 0 : 1; let af = (pp._ax || 0) * sn + (pp._az || 0) * cs, al = (pp._ax || 0) * cs - (pp._az || 0) * sn, bk = 0;
      /* v244: freada e corte — quem freia ou muda de lado correndo finca o pé: o corpo cai contra o movimento, o quadril baixa e os braços abrem */
      { const wx = (p.vx || 0) * L, wz = (p.vy || 0) * WD, q = pp.sa || (pp.sa = { x: wx, z: wz, ax: 0, az: 0, k: 0 }); if (dt > 0.001) { const k = Math.min(1, dt * 13); let ax = (wx - q.x) / dt, az = (wz - q.z) / dt; const m = Math.hypot(ax, az); if (m > 11) { ax *= 11 / m; az *= 11 / m; } q.ax += (ax - q.ax) * k; q.az += (az - q.az) * k; q.x = wx; q.z = wz; }
        if (lin && on && pp.wasDown !== 1) { const v = Math.hypot(wx, wz), vm = Math.max(v, spm), a = Math.hypot(q.ax, q.az), fw = vm > 0.5 ? clamp((q.ax * (pp._va ? pp._va[0] : wx) + q.az * (pp._va ? pp._va[1] : wz)) / (Math.max(0.5, spm) * Math.max(0.5, a)), -1, 1) : 1; bk = clamp((a - 4.6) / 4.4, 0, 1) * clamp((vm - 1.2) / 2, 0, 1) * clamp((0.75 - fw) / 0.6, 0, 1) * (carrier ? 0.6 : 1) * (pp.bl && pp.bl.on ? 1 : 0.35); }
        q.k += (bk - q.k) * Math.min(1, dt * (bk > q.k ? 16 : 7)); bk = q.k; if (bk > 0.01) { af += (q.ax * sn + q.az * cs - af) * bk; al += (q.ax * cs - q.az * sn - al) * bk; } }
      const k2 = Math.min(1, dt * (9 + 8 * bk));
      pp.lnX = (pp.lnX || 0) + (on * clamp(af * (0.03 + 0.03 * bk) + Math.max(0, s - 4) * 0.012 * (1 - bk), -0.2 - 0.24 * bk, 0.24 + 0.14 * bk) - (pp.lnX || 0)) * k2; pp.lnZ = (pp.lnZ || 0) + (on * clamp(-al * (0.036 + 0.026 * bk), -0.24 - 0.2 * bk, 0.24 + 0.2 * bk) * Math.min(1, Math.max(s, bk * 3) / 3) - (pp.lnZ || 0)) * k2;
      const bl = pp.bl || (pp.bl = { x: 0, z: 0, vx: 0, vz: 0, c: 0, s: 0, cr: 0, d: 9, l: 0 }), floor = downNow || dvN || (one && /^(M_slide|M_trip|M_fallen|Death01|M_standup|Roll|G_)/.test(one));
      if (p.hT && p.hT !== pp.hTk && now >= p.hT) { pp.hTk = p.hT; if (now - p.hT < 300 && !floor) { bl.vx += (p.hX * sn + p.hY * cs) * 1.7; bl.vz -= (p.hX * cs - p.hY * sn) * 1.7; } }
      { const h = Math.min(dt, 0.04); bl.vx += (-95 * bl.x - 11 * bl.vx) * h; bl.vz += (-95 * bl.z - 11 * bl.vz) * h; bl.x = clamp(bl.x + bl.vx * h, -0.35, 0.35); bl.z = clamp(bl.z + bl.vz * h, -0.35, 0.35); }
      const op = lin && !floor && p.cI ? this.pl[p.cI] : null; bl.d = 9; if (op && op._sx != null) { const dx = op._sx - X, dz = op._sz - Z; bl.d = Math.hypot(dx, dz) || 0.01; bl.l = (dx * cs - dz * sn) / bl.d; bl.f = (dx * sn + dz * cs) / bl.d; }
      bl.c += ((bl.d < 1.4 ? -bl.l * 0.13 * clamp((1.5 - bl.d) / 0.7, 0, 1) : 0) - bl.c) * Math.min(1, dt * 8); const su = p.tT && !floor ? (now - p.tT) / 560 : 2; bl.s = su > 0 && su < 1 ? Math.sin(Math.PI * su) : 0;
      const am = Math.hypot(pp._ax || 0, pp._az || 0), fl = lin && !floor && this.Q.fl && Math.hypot(wx3(B.x || 0.5) - X, wz3(B.y || 0.5) - Z) < (this.Q.fl > 1 ? 45 : 20); bl.on = fl; bl.cr += ((fl && !one ? clamp((am - 3.5) * 0.013, 0, 0.07) * (1 - bk) + bk * 0.15 + bl.s * 0.04 : 0) - bl.cr) * Math.min(1, dt * (9 + 5 * bk)); bl.bk = bk; if (!dvN) pp.root.position.y -= bl.cr;
      pp.body.rotation.x = pp.lnX + bl.x + bl.s * 0.36; pp.body.rotation.z = pp.lnZ + bl.z + bl.c; }
    pp.tcF = -1; if (lin) this.footBall(pp, o, S, now, s, sz, ow); /* v241 */
    if (pp.bones.Head) { // v226: olha a bola também correndo (de costas para ela, espia por cima do ombro), com o pescoço girando aos poucos; tronco acompanha um pouco
      const rel = Math.atan2(Math.sin(toBall - pp.ang), Math.cos(toBall - pp.ang)), tg = one ? 0 : clamp(rel, -1.15, 1.15) * (s < 3 ? 0.62 : Math.abs(rel) > 2.5 ? 0.3 : 0.55); pp.hdY = (pp.hdY || 0) + (tg - (pp.hdY || 0)) * Math.min(1, dt * 6);
      if (Math.abs(pp.hdY) > 0.02) { const Y3 = this._ay || (this._ay = new T.Vector3(0, 1, 0)); pp.root.updateMatrixWorld(true); const sp2 = pp.bones.Spine2 || pp.bones.Spine1 || pp.bones.Spine02; if (sp2 && ow < 0.98) this.rotW(sp2, Y3, pp.hdY * 0.22 * (1 - ow)); /* v234 */ this.rotW(pp.bones.Head, Y3, pp.hdY * 0.8); } }
    { const tl = PR && PR.st && !one && !isGk ? PR.at - now : -1, wt = tl > (PR && PR.run || 1500) ? 1 : 0; pp.pbr = (pp.pbr || 0) + (wt - (pp.pbr || 0)) * Math.min(1, dt * 5);
      if (pp.pbr > 0.02 && pp.bones.Head) { const LX = this._lx || (this._lx = new T.Vector3()); LX.set(Math.cos(pp.ang), 0, -Math.sin(pp.ang)); pp.pbh = (pp.pbh || 0) + ((tl > (S.pkm ? 2050 : 2750) ? 0.42 : -0.04) - (pp.pbh || 0)) * Math.min(1, dt * 4); pp.root.updateMatrixWorld(true);
        if (pp.bones.Spine) this.rotW(pp.bones.Spine, LX, Math.sin(now / 480) * 0.05 * pp.pbr); this.rotW(pp.bones.Head, LX, pp.pbh * pp.pbr); } } /* v239 */
    if (isGk) this.gkArms(pp, o, dv, S, now, dt); else if (lin) this.bodyArms(pp, X, Z, now, dt, one);
    if (pp.bl && (pp.bl.on || pp.flA)) this.feet(pp, dt, pp.bl.on, pp.bl.cr); /* v239 */
  }
  /* v239: braços no contato (encosta no marcador e protege), no tropeço (abre para equilibrar) e no domínio no peito (tronco para trás) */
  bodyArms(pp, X, Z, now, dt, one) {
    const b = pp.bones, bl = pp.bl; if (!bl || !b.LeftHand || !b.RightHand || !b.LeftArm || !b.RightArm) return;
    const cu = pp.cst ? now - pp.cst : 999, ce0 = cu > -260 && cu < 360 ? (cu < 0 ? 1 + cu / 260 : cu < 90 ? 1 : 1 - (cu - 90) / 270) : 0, ce = ce0 * ce0 * (3 - 2 * ce0);
    bl.a = clamp((bl.a || 0) + (bl.d < 1.45 && !one ? dt * 5 : -dt * 7), 0, 1); const out = Math.max(ce * 0.75, bl.s * 0.85, bl.on ? (bl.bk || 0) * 0.5 : 0) /* v244 */; if (bl.a < 0.02 && out < 0.02 && !(bl.bk > 0.03)) return;
    const cs = Math.cos(pp.ang), sn = Math.sin(pp.ang), sz = pp.model.scale.y || 1, t = this._bv || (this._bv = new T.Vector3()); pp.root.updateMatrixWorld(true);
    if (bl.bk > 0.03 && b.Spine && pp.sa) { const q = pp.sa, m = Math.hypot(q.ax, q.az); if (m > 0.5) { const N = this._bn || (this._bn = new T.Vector3()); N.set(q.az / m, 0, -q.ax / m); this.rotW(b.Spine, N, -0.6 * Math.hypot(pp.lnX || 0, pp.lnZ || 0) * bl.bk); } if (bl.a < 0.02 && out < 0.02) return; } /* v244 */
    if (ce > 0.02 && b.Spine) { const LX = this._lx || (this._lx = new T.Vector3()); LX.set(cs, 0, -sn); this.rotW(b.Spine, LX, -0.3 * ce); }
    if (bl.d < 8) bl.rs = bl.l < 0; // o braço do lado do marcador (à direita do corpo = -x)
    for (const R of [true, false]) { const m = R ? -1 : 1, A = R ? 'RightArm' : 'LeftArm', F = R ? 'RightForeArm' : 'LeftForeArm', H = R ? 'RightHand' : 'LeftHand';
      if (out > 0.02) { const l = 0.62 * m, f = 0.12 + bl.s * 0.16, y = 1.16 + ce * 0.08 + bl.s * 0.1 * (R ? 1 : 0.4); t.set(X + (cs * l + sn * f) * sz, y * sz, Z + (-sn * l + cs * f) * sz); this.reach(pp, A, F, H, t, out); }
      else if (bl.a > 0.02 && R === bl.rs) { const k = clamp((bl.d < 8 ? bl.d : 0.8) - 0.24, 0.3, 0.56), lt = (Math.abs(bl.l) < 0.35 ? 0.35 * m : bl.l) * k, f = (bl.f || 0) * k + 0.06; t.set(X + (cs * lt + sn * f) * sz, 1.12 * sz, Z + (-sn * lt + cs * f) * sz); this.reach(pp, A, F, H, t, bl.a * bl.a * (3 - 2 * bl.a) * 0.8); } }
  }
  /* v241: a perna do toque vai até a bola: na condução, o pé da passada chega nela na hora do toque e a acompanha um instante; no passe e no chute, o pé que bate encosta nela antes de ela sair */
  footBall(pp, o, S, now, s, sz, ow) {
    const D = S.drb, b = pp.bones, m = S.__b ? -1 : 1, kt = pp.kf ? pp.kf.tc - (this._rp ? 90 : 0) : 0 /* no replay a bola não espera o pé */, V = this._fb || (this._fb = { t: new T.Vector3(), a: new T.Vector3() }), kf = pp.kf; let ft = -1, w = 0, x = 0, z = 0, h = 0;
    if (kf && now < kt + 90 && now > kt - 100) { const u = clamp(now < kt ? 1 - (kt - now) / 100 : 1 - (now - kt) / 90, 0, 1); if (now < kt || !kf.p) kf.p = [this._bd ? this._bd[0] - pp.root.position.x : 0, this._bd ? this._bd[1] - pp.root.position.z : 0]; ft = kf.f; w = u * u * (3 - 2 * u); [x, z] = kf.p; h = kf.a; if (Math.hypot(x, z) > 1.1) w = 0; }
    else if (D && D.id === o.id && S.car === o.id && !D.st && D.qn != null && !(S.step && S.step.k === 'fly')) {
      const sps = Math.max(1, 2 * D.cad), l0 = (D.q - D.qa) / sps, l1 = (D.qn - D.q) / sps; h = D.th;
      if (D.real && l0 < 0.1 && this._bd) { const u = 1 - l0 / 0.1; ft = Math.abs(Math.round(D.qa)) % 2; w = u * u * (3 - 2 * u); x = this._bd[0] - pp.root.position.x; z = this._bd[1] - pp.root.position.z; }
      else if (l1 < 0.17) { const u = 1 - l1 / 0.17; ft = Math.abs(Math.round(D.qn)) % 2; w = u * u * (3 - 2 * u); x = D.cx * m; z = D.cy; }
      if (m < 0) h = -h; w *= 1 - ow; }
    if (ft < 0 || w < 0.02) return; const sd = ft ? 'Right' : 'Left', F = b[sd + 'Foot']; if (!F) return;
    pp.root.updateMatrixWorld(true); F.getWorldPosition(V.a); const bk = 0.15 + 0.17 * sz; V.t.set(pp.root.position.x + x - Math.sin(h) * bk, V.a.y + (0.15 * sz - V.a.y) * 0.8, pp.root.position.z + z - Math.cos(h) * bk);
    const dd = V.t.distanceTo(V.a), mx = (kf && now < kt + 90 && now > kt - 100 ? 0.6 : 0.42) * sz; if (dd > mx) V.t.lerpVectors(V.a, V.t, mx / dd); pp.tcF = ft; this.reach(pp, sd + 'UpLeg', sd + 'Leg', sd + 'Foot', V.t, w);
  }
  /* v239: pé de apoio preso no gramado — quando o pé pisa, fica onde pisou até levantar (viradas, freadas, arrancadas e chutes sem escorregar) */
  feet(pp, dt, on, cr) {
    const b = pp.bones, FL = pp.fl || (pp.fl = [{ on: 0, x: 0, z: 0, dx: 0, dz: 0 }, { on: 0, x: 0, z: 0, dx: 0, dz: 0 }]); if (!b.LeftFoot || !b.RightFoot || !b.LeftToeBase || !b.RightToeBase) return; const sz = pp.model.scale.y || 1, V = this._ff || (this._ff = { a: new T.Vector3(), t: new T.Vector3(), q: new T.Quaternion(), p: new T.Quaternion() }), bk = (pp.bl && pp.bl.bk) || 0, Lv = this._fl2 || (this._fl2 = new T.Vector3()), ly = v => bk > 0.03 ? pp.body.worldToLocal(Lv.copy(v)).y * pp.root.scale.y : v.y + cr; /* v244 */
    pp.root.updateMatrixWorld(true); pp.flA = 0;
    for (let i = 0; i < 2; i++) { const s = i ? 'Right' : 'Left', F = b[s + 'Foot'], q = FL[i]; b[s + 'ToeBase'].getWorldPosition(V.t); F.getWorldPosition(V.a); const h = ly(V.t);
      const dn = q.h != null && h < q.h - 0.35 * dt; q.h = h; if (on && i !== pp.tcF /* v241 */ && h < (q.on ? 0.1 : 0.075) * sz && (q.on || !dn)) { if (!q.on) { q.on = 1; q.x = V.t.x + q.dx; q.z = V.t.z + q.dz; } let ex = q.x - V.t.x, ez = q.z - V.t.z; const e = Math.hypot(ex, ez), mx = 0.3 * sz; if (e > 1.2) { q.on = 0; ex = ez = 0; } else if (e > mx) { ex *= mx / e; ez *= mx / e; q.x = V.t.x + ex; q.z = V.t.z + ez; } q.dx = ex; q.dz = ez; }
      else { q.on = 0; const k = Math.exp(-dt * 13); q.dx *= k; q.dz *= k; }
      const d = Math.hypot(q.dx, q.dz); if (d > 0.004) pp.flA = 1; if (d < 0.004 && cr < 0.012 && bk <= 0.03) continue;
      F.getWorldQuaternion(V.q); (pp.ikQ || (pp.ikQ = [])).push([F, F.quaternion.clone()]); V.t.set(V.a.x + q.dx, ly(V.a), V.a.z + q.dz); this.reach(pp, s + 'UpLeg', s + 'Leg', s + 'Foot', V.t, 1); F.parent.getWorldQuaternion(V.p); F.quaternion.copy(V.p.invert().multiply(V.q)); F.updateMatrixWorld(true); }
  }
  /* v239: braço (ou perna) que alcança um ponto: dobra o cotovelo para a distância certa e aponta o ombro. w = quanto do gesto (0 a 1) */
  reach(pp, A, F, H, t, w, ext) {
    const a = pp.bones[A], f = pp.bones[F], h = pp.bones[H]; if (!a || !f || !h || w < 0.01) return;
    const V = this._rv || (this._rv = [0, 1, 2, 3, 4, 5].map(() => new T.Vector3())), [pa, pf, ph, u, v, n] = V, qa = a.quaternion.clone(), qf = f.quaternion.clone(); (pp.ikQ || (pp.ikQ = [])).push([a, qa], [f, qf]);
    a.getWorldPosition(pa); f.getWorldPosition(pf); h.getWorldPosition(ph); const l1 = pa.distanceTo(pf), l2 = pf.distanceTo(ph), d = clamp(t.distanceTo(pa) - (ext || 0), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
    u.subVectors(pf, pa).normalize(); v.subVectors(ph, pf).normalize(); n.crossVectors(u, v); if (n.lengthSq() < 1e-5) n.set(0, 1, 0).cross(u); if (n.lengthSq() < 1e-6) n.set(1, 0, 0); n.normalize();
    const cur = Math.acos(clamp(u.dot(v), -1, 1)), need = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)); this.rotW(f, n, need - cur);
    h.getWorldPosition(ph); u.subVectors(ph, pa).normalize(); v.subVectors(t, pa).normalize(); n.crossVectors(u, v); const s = n.length(); if (s > 1e-5) this.rotW(a, n.divideScalar(s), Math.atan2(s, u.dot(v)));
    if (w < 0.99) { const ka = a.quaternion.clone(), kf = f.quaternion.clone(); a.quaternion.copy(qa).slerp(ka, w); f.quaternion.copy(qf).slerp(kf, w); a.updateMatrixWorld(true); }
  }
  /* v239: mãos do goleiro — vão até a bola na defesa, seguram depois dela, e a bola desenhada fica entre as duas luvas */
  gkArms(pp, o, dv, S, now, dt) {
    const b = pp.bones; if (!b.LeftHand || !b.RightHand || !b.LeftArm || !b.RightArm) return;
    const hold = !!(S.gkHold && S.gkHold.id === o.id && S.car === o.id), act = S.gkAct && S.gkAct.id === o.id && now > S.gkAct.at - 900 && now < S.gkAct.at + 60 ? S.gkAct : null;
    const c = dv && dv.tc && now >= dv.t0 && now < dv.until ? dv : pp.pc && now < pp.pc.until ? pp.pc : null, down = c === dv && dv && now < dv.until - 260;
    pp.hw = clamp((pp.hw || 0) + (hold && !down && !act ? dt * 5 : -dt * 8), 0, 1);
    const V = S.gkPv && S.gkPv.id === o.id && S.penRun && S.penRun.st ? S.gkPv : null, tl = V ? S.penRun.at - now : -1, pv = V && tl > -60 && tl < 7500 && !(dv && dv.tc && now >= dv.t0 && now < dv.until) && ((S.setp && S.setp.type === 'pen' && S.setp.side !== o.sd) || (S.pkm && S.pkm.gk === o.id)) ? 1 : 0; pp.pvw = clamp((pp.pvw || 0) + (pv ? dt * 3.5 : -dt * 9), 0, 1);
    if (pp.pvw > 0.01 && !hold) { const G = this._gv || (this._gv = { t: new T.Vector3(), p: new T.Vector3(), q: new T.Vector3() }), cs = Math.cos(pp.ang), sn = Math.sin(pp.ang), sz = pp.model.scale.y || 1, e = pp.pvw * pp.pvw * (3 - 2 * pp.pvw), set = clamp((1350 - tl) / 260, 0, 1), k = V ? V.k : pp.pvk || 'parado', a = now / 1000; pp.pvk = k; pp.root.updateMatrixWorld(true);
      for (const R of [true, false]) { const m = R ? 1 : -1; let l = 0.42, y = 0.98, f = 0.26; // mãos prontas
        if (k === 'grande') { l = 0.62 + 0.06 * Math.sin(a * 5); y = 1.62 + 0.3 * Math.sin(a * 5 + (R ? 0 : 0.5)); f = 0.05; } else if (k === 'danca') { l = 0.56; y = 1.18 + 0.12 * Math.sin(a * 4.6 + (R ? 0 : Math.PI)); f = 0.18; }
        else if (k === 'palmas') { l = 0.06 + 0.2 * Math.abs(Math.sin(a * 4.2)); y = 1.22; f = 0.4; } else if (k === 'aponta' && V && (V.sd > 0) === R) { const q = clamp((4200 - tl) / 380, 0, 1) * clamp((tl - 1500) / 380, 0, 1), w = q * q * (3 - 2 * q); l += 0.33 * w; y += 0.32 * w; f -= 0.14 * w; }
        l += (0.42 - l) * set; y += (0.98 - y) * set; f += (0.26 - f) * set;
        G.t.set(pp.root.position.x + (-cs * m * l + sn * f) * sz, y * sz, pp.root.position.z + (sn * m * l + cs * f) * sz); this.reach(pp, R ? 'RightArm' : 'LeftArm', R ? 'RightForeArm' : 'LeftForeArm', R ? 'RightHand' : 'LeftHand', G.t, e); }
    } /* v239 */
    if (!c && !hold && pp.hw <= 0) return;
    const G = this._gv || (this._gv = { t: new T.Vector3(), p: new T.Vector3(), q: new T.Vector3() }), cs = Math.cos(pp.ang), sn = Math.sin(pp.ang), rx = -cs, rz = sn, sz = pp.model.scale.y || 1; pp.root.updateMatrixWorld(true);
    if (c && !c.no && c.kd !== 'nut') {
      const catchB = c.kd === 'segura' || c.kd === 'encaixa' || c.kd === 'abafa', u = now < c.tc ? clamp((now - (c.tc - 230)) / 190, 0, 1) : clamp(1 - (now - c.tc) / (catchB ? 320 : 210), 0, 1), w = u * u * (3 - 2 * u);
      if (w > 0.01) { const x = wx3(c.bx), y = 0.15 + (c.bz || 0) * 7, z = wz3(c.by), sR = (x - pp.root.position.x) * rx + (z - pp.root.position.z) * rz > 0;
        if (c.kd === 'pe') { G.t.set(x, Math.max(0.12, y), z); this.reach(pp, sR ? 'RightUpLeg' : 'LeftUpLeg', sR ? 'RightLeg' : 'LeftLeg', sR ? 'RightFoot' : 'LeftFoot', G.t, w); }
        else for (const R of [true, false]) { const near = R === sR, k = catchB ? 0.11 : near ? 0 : 0.12; G.t.set(x + (R ? 1 : -1) * rx * k, y + (catchB ? 0 : near ? 0 : -0.06), z + (R ? 1 : -1) * rz * k); this.reach(pp, R ? 'RightArm' : 'LeftArm', R ? 'RightForeArm' : 'LeftForeArm', R ? 'RightHand' : 'LeftHand', G.t, catchB || near ? w : w * 0.6, 0.08); } }
    }
    if (pp.hw > 0.01) { const e = pp.hw * pp.hw * (3 - 2 * pp.hw); for (const R of [true, false]) { const k = (R ? 1 : -1) * 0.12; G.t.set(pp.root.position.x + sn * 0.36 * sz + rx * k, pp.root.position.y + 1.1 * sz, pp.root.position.z + cs * 0.36 * sz + rz * k); this.reach(pp, R ? 'RightArm' : 'LeftArm', R ? 'RightForeArm' : 'LeftForeArm', R ? 'RightHand' : 'LeftHand', G.t, e); } }
    if (hold && !(act && act.k === 'drop' && now > act.at - 260)) { // a bola acompanha as luvas (no arremesso, só a mão direita)
      b.RightHand.getWorldPosition(G.p); if (act && act.k === 'thr') { b.RightForeArm.getWorldPosition(G.q); G.q.subVectors(G.p, G.q).normalize(); G.p.addScaledVector(G.q, 0.14); } else { b.LeftHand.getWorldPosition(G.q); G.p.add(G.q).multiplyScalar(0.5); G.p.x += sn * 0.06; G.p.z += cs * 0.06; }
      const g = this._gkB || (this._gkB = { x: 0, y: 0, z: 0, w: 0, t: 0 }); if (now - g.t > 400) g.w = 0; g.x = G.p.x; g.y = Math.max(0.12, G.p.y); g.z = G.p.z; g.t = now; g.w = Math.min(1, g.w + dt * 14); }
  }

  // jogador com corpo arredondado: tronco, ombros, braços e pernas em cápsulas, número nas costas, cabelo (6 estilos)
  person(o, k, isGk, isRef) {
    const PH = { GOL: 1.06, ZAG: 1.045, CA: 1.025, VOL: 1.0, LD: 0.98, LE: 0.98, MC: 0.99, MEI: 0.97, MD: 0.975, ME: 0.975, PD: 0.955, PE: 0.955, SA: 0.97 }; // v149: goleiro/zagueiro mais altos, ponta mais baixo
    const fo = o.fo || 65, root = new T.Group(), sc = (PH[o.pp] || 1) * (0.95 + hashN(o.id + 'h') * 0.1), bw = clamp(0.86 + (fo - 50) / 50 * 0.17 + (hashN(o.id + 'b') - 0.5) * 0.08, 0.84, 1.16); // Força = mais encorpado
    const skin = SKIN[Math.floor(hashN(o.id + 's') * SKIN.length)], hair = HAIR[Math.floor(hashN(o.id + 'c') * HAIR.length)], boot = BOOT[Math.floor(hashN(o.id + 'b2') * BOOT.length)], hs = Math.floor(hashN(o.id + 'hs') * 6);
    const shirtC = k[0], shortsC = isRef ? '#111111' : (k[3] || '#111'), sockC = isRef ? '#111111' : isGk ? shirtC : (k[2] === 'z' || k[2] === 'v' ? k[1] : k[0]);
    const m = (c, r = 0.75) => this.mat(c, r), kc = k.join(), shirtM = this.cache['s' + kc] || (this.cache['s' + kc] = new T.MeshStandardMaterial({ map: kitTexture(k), roughness: 0.72 }));
    const CAP = (r, h, c) => { const me = new T.Mesh(this.cache['cg' + r + h] || (this.cache['cg' + r + h] = new T.CapsuleGeometry(r, h, 3, 10)), c); me.castShadow = !!this.Q.shadow; return me; };
    const body = new T.Group(); root.add(body);
    const torso = new T.Mesh(this.cache['tg' + bw.toFixed(2)] || (this.cache['tg' + bw.toFixed(2)] = new T.CylinderGeometry(0.26 * bw, 0.2 * bw, 0.56, 16, 1)), shirtM); torso.position.y = 1.13; torso.castShadow = !!this.Q.shadow; body.add(torso);
    const chest = new T.Mesh(this.cache['ch'] || (this.cache['ch'] = new T.SphereGeometry(0.235, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), shirtM); chest.scale.set(bw, 0.35, 0.75); chest.position.y = 1.41; body.add(chest);
    torso.scale.z = 0.72;
    if (o.n && !isRef && o.num) { const sur = String(o.n).split(' ').slice(-1)[0].toUpperCase().slice(0, 12), nk2 = 'nm' + sur + (lumOf(shirtC) > 150 ? 'd' : 'l'), nm2 = this.cache[nk2] || (this.cache[nk2] = new T.MeshBasicMaterial({ map: nameTexture(sur, lumOf(shirtC) > 150 ? '#141414' : '#ffffff'), transparent: true, depthWrite: false }));
      const npn = new T.Mesh(this.cache['nmg'] || (this.cache['nmg'] = new T.PlaneGeometry(0.4, 0.075)), nm2); npn.position.set(0, 1.335, -0.205 * bw); npn.rotation.x = 0.12; npn.rotation.y = Math.PI; body.add(npn); } // v149: nome nas costas
    if (o.num) { const nk = 'n' + o.num + (lumOf(shirtC) > 150 ? 'd' : 'l'), nm = this.cache[nk] || (this.cache[nk] = new T.MeshBasicMaterial({ map: numTexture(o.num, lumOf(shirtC) > 150 ? '#141414' : '#ffffff'), transparent: true, depthWrite: false })); const np = new T.Mesh(this.cache['npg'] || (this.cache['npg'] = new T.PlaneGeometry(0.3, 0.3)), nm); np.position.set(0, 1.16, -0.192 * bw); np.rotation.y = Math.PI; np.rotation.x = 0.1; body.add(np); }
    const shorts = new T.Mesh(this.cache['sg'] || (this.cache['sg'] = new T.CylinderGeometry(0.21, 0.245, 0.26, 16)), m(shortsC)); shorts.scale.z = 0.75; shorts.scale.x = bw; shorts.position.y = 0.78; shorts.castShadow = !!this.Q.shadow; body.add(shorts);
    const neck = new T.Mesh(this.cache['nk'] || (this.cache['nk'] = new T.CylinderGeometry(0.05, 0.06, 0.1, 8)), m(skin)); neck.position.y = 1.47; body.add(neck);
    const hg = new T.Group(); hg.position.y = 1.6; body.add(hg); // cabeça e cabelo giram juntos (olhar para a bola)
    const head = new T.Mesh(this.cache['hd'] || (this.cache['hd'] = new T.SphereGeometry(0.115, 18, 14)), m(skin, 0.6)); head.scale.set(0.92, 1.05, 1); head.position.y = 0; head.castShadow = !!this.Q.shadow; hg.add(head);
    { const sm = m(skin, 0.6), nose = new T.Mesh(this.cache['ns'] || (this.cache['ns'] = new T.SphereGeometry(0.022, 6, 5)), sm); nose.scale.set(0.8, 1, 1.2); nose.position.set(0, -0.01, 0.112); hg.add(nose);
      for (const sd of [-1, 1]) { const ear = new T.Mesh(this.cache['er'] || (this.cache['er'] = new T.SphereGeometry(0.028, 6, 5)), sm); ear.scale.set(0.5, 1, 0.8); ear.position.set(sd * 0.106, 0, 0); hg.add(ear); }
      const brow = new T.Mesh(this.cache['bw'] || (this.cache['bw'] = new T.BoxGeometry(0.1, 0.012, 0.012)), m(hair, 0.9)); brow.position.set(0, 0.032, 0.108); hg.add(brow); } // v151: rosto (nariz, orelhas, sobrancelha)
    const hm = m(hair, 0.85);
    if (!isRef && hs === 1) { const af = new T.Mesh(this.cache['af'] || (this.cache['af'] = new T.SphereGeometry(0.16, 14, 10)), hm); af.position.set(0, 0.06, -0.02); hg.add(af); }
    else if (!isRef && hs === 2) { const mo = new T.Mesh(this.cache['mo'] || (this.cache['mo'] = new T.BoxGeometry(0.05, 0.07, 0.22)), hm); mo.position.set(0, 0.12, 0); hg.add(mo); }
    else if (!isRef && hs === 3) { const bn = new T.Mesh(this.cache['bn'] || (this.cache['bn'] = new T.SphereGeometry(0.05, 8, 6)), hm); bn.position.set(0, 0.08, -0.12); hg.add(bn); const cp = new T.Mesh(this.cache['cp'] || (this.cache['cp'] = new T.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), hm); cp.position.y = 0.01; hg.add(cp); }
    else if (isRef || hs !== 4) { const cp = new T.Mesh(this.cache['cp'] || (this.cache['cp'] = new T.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), hm); cp.position.y = 0.01; cp.rotation.x = -0.2; hg.add(cp); }
    const sleeveC = isGk ? shirtC : (k[2] === 'l' ? k[1] : shirtC);
    const arm = side => {
      const sh = new T.Group(); sh.position.set(side * 0.27 * bw, 1.36, 0);
      const ball = new T.Mesh(this.cache['shb'] || (this.cache['shb'] = new T.SphereGeometry(0.088, 12, 10)), side ? shirtM : shirtM); sh.add(ball);
      const up = CAP(0.062, 0.19, m(sleeveC)); up.position.y = -0.14; sh.add(up);
      const el = new T.Group(); el.position.y = -0.29; sh.add(el);
      const lo = CAP(0.047, 0.2, m(isGk ? sleeveC : skin, 0.6)); lo.position.y = -0.13; el.add(lo);
      if (!isGk && !isRef && hashN(o.id + 'wb' + side) < 0.22) { const wb = new T.Mesh(this.cache['wb'] || (this.cache['wb'] = new T.CylinderGeometry(0.052, 0.052, 0.06, 10)), m(hashN(o.id + 'wc') < 0.5 ? '#f2f2f2' : '#151515')); wb.position.y = -0.24; el.add(wb); } // munhequeira
      const hand = new T.Mesh(this.cache['hn'] || (this.cache['hn'] = new T.SphereGeometry(0.05, 8, 6)), m(isGk ? '#f4f4f4' : skin, 0.6)); hand.position.y = -0.29; hand.scale.setScalar(isGk ? 1.45 : 1); el.add(hand);
      body.add(sh); return { sh, el };
    };
    const leg = side => {
      const hip = new T.Group(); hip.position.set(side * 0.1 * bw, 0.78, 0); hip.scale.set(0.9 + bw * 0.1, 1, 0.9 + bw * 0.1);
      const th = CAP(0.088, 0.2, m(skin, 0.6)); th.position.y = -0.18; hip.add(th);
      const kn = new T.Group(); kn.position.y = -0.36; hip.add(kn);
      const low = !isGk && !isRef && hashN(o.id + 'sd') < 0.15; // meião abaixado
      const sk = CAP(0.068, low ? 0.16 : 0.27, m(sockC)); sk.position.y = low ? -0.26 : -0.18; kn.add(sk); if (low) { const shin = CAP(0.06, 0.1, m(skin, 0.6)); shin.position.y = -0.08; kn.add(shin); }
      const ft = new T.Mesh(this.cache['ft'] || (this.cache['ft'] = new T.RoundedBoxGeometry(0.11, 0.08, 0.27, 2, 0.03)), m(boot, 0.4)); ft.position.set(0, -0.4, 0.05); ft.castShadow = !!this.Q.shadow; kn.add(ft);
      body.add(hip); return { hip, kn };
    };
    const A = [arm(-1), arm(1)], Lg = [leg(-1), leg(1)];
    root.scale.set(sc, sc, sc);
    this.scene.add(root);
    return { root, body, hg, A, Lg, ph: Math.random() * 6, ang: o.home ? Math.PI / 2 : -Math.PI / 2, sp: 0, id: o.id, idle: Math.floor(hashN(o.id + 'i') * 4), idleT: 0 };
  }
  kits(S, KH, KA) {
    const key = KH.join() + KA.join(); if (key === this.kitKey) return; this.kitKey = key;
    for (const id in this.pl) this.scene.remove(this.pl[id].root); this.pl = {};
    // torcida com as cores dos dois times (a casa em mais lugares), roupas comuns misturadas
    const pal = (k, other) => [k[0], k[0], k[0], k[0], k[1], '#232a34', '#c9ccd0', '#33415c', '#5f3a2c', '#3a3f3a', '#7d6a52', other[0]]; if (this.staff) for (const im of this.staff) if (im.userData.cols) { const cS = new T.Color(); im.userData.cols.forEach((c, i) => { if (c === 'KH' || c === 'KA') im.setColorAt(i, cS.set((c === 'KH' ? KH : KA)[0])); }); im.instanceColor.needsUpdate = true; }
    for (const c of this.crowds) { const P = c.home ? pal(KH, KA) : rnd() < 0.5 ? pal(KH, KA) : pal(KA, KH), col = new T.Color(); for (let i = 0; i < c.max; i++) c.mesh.setColorAt(i, col.set(P[Math.floor(rnd() * P.length)])); c.mesh.instanceColor.needsUpdate = true; }
    { const ph = ['FORÇA, TIME!', 'SEMPRE CONTIGO', 'ALMA E CORAÇÃO', 'AQUI É NOSSA CASA', 'ATÉ O FIM'], ft = (a, b, pat) => { const c = cvs(256, 170), g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, 256, 170); g.fillStyle = b; if (pat === 0) for (let i = 0; i < 5; i++) { if (i % 2) g.fillRect(i * 51.2, 0, 51.2, 170); } else if (pat === 1) g.fillRect(0, 57, 256, 56); else { g.beginPath(); g.moveTo(0, 170); g.lineTo(256, 0); g.lineTo(256, 60); g.lineTo(80, 170); g.fill(); } return tex(c); };
      (this.flags || []).forEach((f, i) => { if (f.material.map) f.material.map.dispose(); f.material = this.flagMat.clone(); f.material.onBeforeCompile = this.flagMat.onBeforeCompile; f.material.map = ft(i % 2 ? KH[1] : KH[0], i % 2 ? KH[0] : KH[1], i % 3); });
      (this.banners || []).forEach((b, i) => { const c = cvs(512, 56), g = c.getContext('2d'); g.fillStyle = i % 2 ? KH[1] : KH[0]; g.fillRect(0, 0, 512, 56); g.fillStyle = lumOf(g.fillStyle) > 150 ? '#111' : '#fff'; g.font = '900 38px Outfit, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ph[Math.floor(rnd() * ph.length)], 256, 30); if (b.material.map) b.material.map.dispose(); b.material.map = tex(c); b.material.needsUpdate = true; }); }
    const st = this.stType === 'sul' ? concreteTexture() : seatTexture(KH[0], KH[1]); for (const sm of this.seatMs) { if (sm.map) sm.map.dispose(); sm.map = st; sm.needsUpdate = true; }
  }
  size(W, H, dpr) {
    const k = W + 'x' + H + '@' + dpr + this.qn; if (k === this.sz) return; this.sz = k; this.r.setPixelRatio(Math.min(dpr, this.Q.px)); this.r.setSize(W, H, false);
    if (this.composer) { const pr = Math.min(dpr, this.Q.px); this.composer.setPixelRatio(pr); this.composer.setSize(W, H); if (this.grade) this.grade.uniforms.uPx.value.set(1 / (W * pr), 1 / (H * pr)); }
    this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px'; this.cam.aspect = W / H; this.cam.updateProjectionMatrix();
  }
  sky(tod, kind) {
    const key = tod + kind; if (this._sk === key) return; this._sk = key;
    const W = this.skyC.width, H = this.skyC.height, g = this.skyC.getContext('2d'), gray = kind === 'chuva' || kind === 'neblina' || kind === 'neve', day = tod === 'tarde', dusk = tod === 'entardecer', night = !day && !dusk;
    // v226: céu de verdade — degradê até o horizonte, nuvens (ruído em camadas) com luz de um lado, sol/lua com halo e estrelas à noite
    const C = gray ? (night ? ['#0d131d', '#1b2431', '#2c3745'] : ['#5d6976', '#87929d', '#aab3bb']) : day ? ['#2566b8', '#6fa8dc', '#cfe5f4'] : dusk ? ['#1d2a58', '#a85a7c', '#f9b266'] : ['#03060f', '#0a142c', '#1d2c4c'];
    const gr = g.createLinearGradient(0, 0, 0, H * 0.56); gr.addColorStop(0, C[0]); gr.addColorStop(0.62, C[1]); gr.addColorStop(1, C[2]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const sx = W * 0.64, sy = day ? H * 0.2 : dusk ? H * 0.45 : H * 0.17;
    if (!gray) { const rr = day ? 170 : dusk ? 300 : 70, hg = g.createRadialGradient(sx, sy, 0, sx, sy, rr); hg.addColorStop(0, day ? 'rgba(255,250,230,.95)' : dusk ? 'rgba(255,214,140,.95)' : 'rgba(220,230,255,.35)'); hg.addColorStop(0.12, day ? 'rgba(255,244,214,.5)' : dusk ? 'rgba(255,170,90,.55)' : 'rgba(170,190,240,.14)'); hg.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = hg; g.fillRect(sx - rr, sy - rr, rr * 2, rr * 2); }
    if (night && !gray) { for (let i = 0; i < 520; i++) { const a = rnd2(); g.fillStyle = `rgba(${200 + Math.floor(rnd2() * 55)},${215 + Math.floor(rnd2() * 40)},255,${(0.12 + a * a * a * 0.8).toFixed(2)})`; const z = a > 0.97 ? 2 : 1; g.fillRect(rnd2() * W, rnd2() * H * 0.46, z, z); } g.fillStyle = '#eef2fb'; g.beginPath(); g.arc(sx, sy, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(150,160,185,.35)'; for (const [mx, my, mr] of [[-3, -2, 2.4], [3, 3, 1.8], [2, -4, 1.4]]) { g.beginPath(); g.arc(sx + mx, sy + my, mr, 0, 7); g.fill(); } }
    { const w = 512, h = 256, c2 = cvs(w, h), g2 = c2.getContext('2d'), im = g2.createImageData(w, h), D = im.data, cov = gray ? 0.3 : day ? 0.56 : dusk ? 0.52 : 0.6, lit = gray ? (night ? [58, 68, 84] : [190, 198, 206]) : day ? [255, 255, 255] : dusk ? [255, 190, 150] : [52, 64, 94], drk = gray ? (night ? [22, 28, 38] : [104, 114, 126]) : day ? [168, 188, 212] : dusk ? [116, 70, 110] : [14, 20, 38];
      const f = (x, y) => vnoise(x, y, 8) * 0.52 + vnoise(x * 2, y * 2 + 7, 16) * 0.26 + vnoise(x * 4, y * 4 + 3, 32) * 0.14 + vnoise(x * 8, y * 8 + 9, 64) * 0.08;
      for (let y = 0; y < h * 0.53; y++) { const el = 1 - y / (h * 0.5), v = 7 / (0.35 + Math.max(0, el)) * 1.25; for (let x = 0; x < w; x++) { const u = x / w * 8, n1 = f(u, v), n2 = f(u + 0.1, v - 0.14), a = clamp((n1 - cov) / 0.2, 0, 1) * clamp(el * 7, 0, 1), s = clamp(0.55 + (n1 - n2) * 5.5, 0, 1), k = (y * w + x) * 4; D[k] = drk[0] + (lit[0] - drk[0]) * s; D[k + 1] = drk[1] + (lit[1] - drk[1]) * s; D[k + 2] = drk[2] + (lit[2] - drk[2]) * s; D[k + 3] = a * (night ? 150 : 225); } }
      g2.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(c2, 0, 0, W, H); }
    this.skyT.needsUpdate = true;
    this.city.material.opacity = tod === 'tarde' ? 0.55 : 1;
  }
  // v226: reflexo/luz do ambiente a partir de um miniestádio com o céu do horário (à noite, os 4 refletores e a cobertura acesa); refeito só quando o horário/clima muda
  envSky(tod, kind) {
    if (!this.Q.pbr) return; const key = tod + kind + this.qn; if (this._ek === key) return; this._ek = key;
    const day = tod === 'tarde', dusk = tod === 'entardecer', night = !day && !dusk, gray = kind === 'chuva' || kind === 'neblina' || kind === 'neve', s = new T.Scene(), G = [], M = [], add = (g, m, x, y, z, look) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); if (look) o.lookAt(0, 0, 0); s.add(o); G.push(g); M.push(m); return o; }, bm = (c, k, o) => { const m = new T.MeshBasicMaterial(Object.assign({ color: c }, o)); m.color.multiplyScalar(k); return m; };
    try {
      add(new T.SphereGeometry(90, 32, 16), new T.MeshBasicMaterial({ map: this.skyT, side: T.BackSide }), 0, 0, 0).material.color.setScalar(night ? 1.2 : gray ? 1.0 : 1.25);
      add(new T.CircleGeometry(85, 32), bm(0x2f5a22, night ? 0.5 : 0.7), 0, -3, 0).rotation.x = -Math.PI / 2; // o gramado devolve luz verde por baixo
      add(new T.CylinderGeometry(60, 48, 17, 32, 1, true), bm(night ? 0x141922 : dusk ? 0x4a3c3e : 0x5b636e, 0.9, { side: T.BackSide }), 0, 5, 0); // arquibancadas
      if (night || dusk) for (const [x, z] of [[-50, -38], [50, -38], [-50, 38], [50, 38]]) add(new T.PlaneGeometry(11, 7), bm(0xfff4dc, night ? 34 : 9, { side: T.DoubleSide }), x, 32, z, 1);
      if (!night && !gray) add(new T.SphereGeometry(day ? 5 : 7, 12, 8), bm(day ? 0xfff2d0 : 0xffa050, day ? 42 : 22), dusk ? -60 : -24, dusk ? 20 : 62, dusk ? 34 : 30);
      const pm = new T.PMREMGenerator(this.r), rt = pm.fromScene(s, 0.035); pm.dispose(); if (this.envRT) this.envRT.dispose(); this.envRT = rt; this.env = rt.texture; this.scene.environment = this.env;
    } catch { this.scene.environment = null; }
    for (const g of G) g.dispose(); for (const m of M) m.dispose();
  }
  // E = { W, H, dpr, now, dt, KH, KA, lite, narrow, q }
  render(S, M, E) {
    this._rp = !!E.rp; // v241
    const { now, KH, KA } = E; const dt = Math.min(0.05, E.dt || 0.016);
    if (E.lite && this.qn !== 'baixo') this.setQualityName('baixo'); else if (!E.lite && E.q && Q3[E.q] && E.q !== this.qn && !this.autoDown) this.setQualityName(E.q);
    { const sd = E.std || {}, ty = stadiumType(sd), kk = ty + (sd.c1 || ''); if (kk !== this.stKey) { this.stKey = kk; this.buildStadium(ty, sd.c1); } } // v152: estádio do mandante
    this.size(E.W, E.H, E.dpr || 1); this.kits(S, KH, KA);
    const wx = S.wx || { tod: 'noite', kind: 'limpo' }, tod = wx.tod, day = tod === 'tarde', dusk = tod === 'entardecer', night = !day && !dusk, wet = wx.kind === 'chuva', snow = wx.kind === 'neve', fogK = wx.kind === 'neblina';
    this.sky(tod, wx.kind); this.envSky(tod, wx.kind);
    this.scene.environmentIntensity = day ? 0.5 : dusk ? 0.55 : 0.42;
    const fogC = fogK ? 0x8f99a5 : day ? 0xbcd6ee : dusk ? 0xd89a7a : 0x0b1224;
    if (!this.scene.fog || this._fk !== fogK + tod) { this._fk = fogK + tod; this.scene.fog = fogK ? new T.Fog(fogC, 35, 150) : new T.Fog(fogC, night ? 220 : 260, 640); }
    this.scene.background = new T.Color(fogC);
    this.u.time.value = (now - this.t0) / 1000;
    // luz: sol de tarde, entardecer laranja de lado, noite com refletores (luz branca de cima) e brilho
    this.hemi.intensity = day ? 0.42 : dusk ? 0.75 : 0.3; this.hemi.color.set(day ? 0xdff0ff : dusk ? 0xffd2a8 : 0xb9cff5); this.hemi.groundColor.set(0x1d3a22);
    this.sun.intensity = (day ? 2.35 : dusk ? 2.55 : 2.0) * (wet || fogK || snow ? 0.72 : 1); if (this.rim) this.rim.intensity = night ? 0.95 : dusk ? 0.85 : 0.6; /* v212: contorno mais forte à noite (refletores do outro lado) */
    this.sun.color.set(day ? 0xfff1d2 : dusk ? 0xffcda0 : 0xf4f7ff); this.kitU.uRim.value.set(day ? 0xfff4e0 : dusk ? 0xffc08a : 0xd5e4ff).multiplyScalar(day ? 0.35 : dusk ? 0.6 : 0.85); this.kitU.uFold.value = this.Q.fine; this.u.flash.value = night ? 1 : dusk ? 0.6 : 0;
    if (this.grade) { const U = this.grade.uniforms; U.uC.value = day ? 1.06 : 1.08; U.uS.value = day ? 1.04 : 1.06; if (day) { U.uLo.value.set(-0.006, 0.0, 0.012); U.uHi.value.set(0.014, 0.006, -0.01); } else if (dusk) { U.uLo.value.set(0.0, -0.002, 0.018); U.uHi.value.set(0.014, 0.004, -0.006); } else { U.uLo.value.set(-0.008, 0.0, 0.016); U.uHi.value.set(0.004, 0.005, 0.006); } } // v226: tom de transmissão por horário
    const cx0 = Math.round((this.camX || 0) * 4) / 4; // v226: anda em passos de 25 cm (a sombra não treme)
    if (night) this.sun.position.set(cx0 - 10, 70, 12); else this.sun.position.set(cx0 + (dusk ? -60 : -24), dusk ? 24 : 64, dusk ? 34 : 30);
    this.sun.target.position.set(cx0, 0, 0);
    this.r.toneMappingExposure = (day ? 0.94 : dusk ? 1.24 : 0.98) * (wet || snow ? 1.12 : 1);
    for (const l of this.lamps) l.material.color.set(day ? 0x8f8a7c : 0xfff6dc);
    // v149: à noite a luz vem das 4 torres (4 sombras em X por jogador), o centro do campo é mais claro e a torcida fica na penumbra
    for (const l of this.towerL) l.intensity = night ? 0.55 : dusk ? 0.2 : 0; this.pool.visible = night || dusk; this.pool.material.opacity = night ? 1 : 0.5;
    this.crowdMat.color.set(night ? 0x9298a4 : dusk ? 0xd2c4b6 : 0xffffff); this.headMat.color.set(night ? 0x9298a4 : dusk ? 0xd2c4b6 : 0xffffff);
    { const hz = wet || fogK || snow ? 1.7 : 1; this.beamMat.uniforms.uOp.value = (night ? 0.2 : dusk ? 0.07 : 0) * hz; for (const b of this.beams) b.visible = !day; for (const p of this.lpools) { p.visible = !day; p.material.opacity = night ? 0.035 : 0.015; } } if (this.grassU) { this.grassU.uPool.value = night ? 0.3 : dusk ? 0.12 : 0; this.grassU.uWet.value = wet ? 1 : 0; this.grassU.uPat.value = this.stType === 'arena' ? 1 : this.stType === 'medio' ? 2 : 0; } if (this.staffM) this.staffM.color.set(night ? 0xc9ccd2 : 0xffffff); // v169: fachos dos refletores
    for (const gl of this.glows) { gl.visible = !day && gl.position.z < 0; gl.material.opacity = night ? 1 : 0.55; gl.scale.setScalar(night ? (this.bloom ? 30 : 38) : 26); } /* só as torres do fundo (as da frente ficariam na cara da câmera) */
    for (const l of this.roofLights) l.material.color.set(day ? 0x6c6c66 : 0xfff3d0);
    this.adM.emissiveIntensity = day ? 0.25 : 0.75; this.adT.offset.x = (this.u.time.value * 0.02) % 1;
    if (this.bloom) this.bloom.strength = night ? 0.38 : dusk ? 0.22 : 0.08;
    // gramado molhado brilha; poças só na chuva; neve deixa o campo mais claro
    this.pitchM.roughness = wet ? 0.74 : 0.92; this.pitchM.color.set(snow ? 0xeef3f5 : 0xffffff); if (this.grassU) this.grassU.uSnow.value = snow ? 1 : 0; this.puddles.visible = wet;
    this.rain.visible = (wet || snow) && this.Q.rain > 0; this.rain.count = Math.min(2600, this.Q.rain); this.rain.material.color.set(snow ? 0xffffff : 0xcfe0f0); this.rain.material.opacity = snow ? 0.85 : 0.4;
    if (this.rainSpd) this.rainSpd.value = snow ? 3.5 : 24; this.rain.position.x = cx0;
    // torcida: pula no gol e quando a casa ataca perto da área
    { const pc = S.cele && now < S.cele.until ? S.cele : null, so = pc && pc.by && Object.values(S.meta).find(q => q.n === pc.by && q.sd === pc.side), sp = so && S.ps[so.id]; this._scP = sp ? [wx3(sp.x), wz3(sp.y)] : null; } /* v182: onde está quem fez o gol (os companheiros vão até ele) */
    const party = S.cele && now < S.cele.until ? S.cele : null, B = S.ball, homeAtk = S.poss === 'h' && B.x > 0.78, awayAtk = S.poss === 'a' && B.x < 0.22;
    const jH = party ? (party.side === 'h' ? 1 : 0.1) : homeAtk ? 0.35 : 0, jA = party ? (party.side === 'a' || party.s === 'a' ? 1 : 0.1) : awayAtk ? 0.35 : 0;
    this.u.jump.value += (jH - this.u.jump.value) * Math.min(1, dt * 4); this.u.jumpA.value += (jA - this.u.jumpA.value) * Math.min(1, dt * 4);
    // rede estufa quando a bola entra: onda que sai do ponto onde a bola bateu, balança e para
    this._bulge = null;
    for (const [i, g] of this.goals.entries()) {
      const nh = S.netHit, t = nh && (nh.side === 'h') === (i === 1) ? (now - nh.t) / 1000 : 9, ud = g.userData;
      if (t < 2.4) { // v170: estufada maior e mais longa (a bola empurra a rede, ela volta balançando); bola de fora na rede lateral afunda a lateral para dentro
        const env = Math.sin(Math.min(1, t / 0.12) * Math.PI / 2) * Math.exp(-t * 1.7) * (0.7 + 0.3 * Math.cos(t * 12)), zI = wz3(nh.y), yI = clamp(Math.min(2.2, (nh.z || 0) * 7 + 0.3), 0.25, 2.1), sOut = ud.s;
        if (nh.out) { for (const [pi, m] of ud.parts.entries()) { const pos = m.geometry.attributes.position, b = m.userData.base, zz = b[2];
            if (pi < 2 || Math.sign(zz) !== Math.sign(zI)) { pos.array.set(b); pos.needsUpdate = true; continue; }
            for (let k = 0; k < pos.count; k++) { const d = Math.abs(b[k * 3]), y = b[k * 3 + 1], w = Math.exp(-((d - 0.6) ** 2) / 0.9 - ((y - yI) ** 2) / 0.7) * 0.55 * env; pos.array[k * 3] = b[k * 3]; pos.array[k * 3 + 1] = y; pos.array[k * 3 + 2] = zz - Math.sign(zz) * w; }
            pos.needsUpdate = true; }
          ud.active = true; continue; }
        for (const [pi, m] of ud.parts.entries()) {
          const pos = m.geometry.attributes.position, b = m.userData.base, amp = pi === 0 ? 1.9 : pi === 1 ? 1.0 : 0.8;
          for (let k = 0; k < pos.count; k++) { const d = b[k * 3], y = b[k * 3 + 1], z = b[k * 3 + 2], w = Math.exp(-((z - zI) ** 2) / 2.0 - ((y - yI) ** 2) / 1.3) * amp * env;
            pos.array[k * 3] = d + sOut * w; pos.array[k * 3 + 1] = y + (pi === 1 ? w * 0.35 : 0); pos.array[k * 3 + 2] = z + (pi > 1 ? (z > 0 ? 1 : -1) * w * 0.4 : 0); }
          pos.needsUpdate = true;
        }
        ud.active = true; this._bulge = { s: sOut, env, zI, yI, t };
      } else if (ud.active) { for (const m of ud.parts) { m.geometry.attributes.position.array.set(m.userData.base); m.geometry.attributes.position.needsUpdate = true; } ud.active = false; }
    }
    // bola
    let bx = wx3(B.x), bz = wz3(B.y), by = 0.15 + (B.z || 0) * 7; /* v196: altura na mesma escala da simulação e da TV 2D (1 = 7 m); antes 1 = 1 m e o chute por cima do travessão atravessava a rede */
    // gol: a bola afunda na rede junto com a estufada e depois cai no fundo do gol
    const bg = this._bulge; if (bg && (B.x > 0.998 || B.x < 0.002) && Math.sign(wx3(B.x)) === bg.s) { const hb = Math.max(0.16, bg.yI * Math.max(0, 1 - bg.t * 1.6) + 0.16), deep = 2.0 + (1.05 - 2.0) * Math.min(1, hb / 2.28) + 1.25 * bg.env - 0.22; bx = bg.s * (L / 2 + Math.max(0.3, deep)); bz = bg.zI + (bz - bg.zI) * 0.3; by = hb; /* a bola fica colada na rede por dentro */ }
    if (this._bx == null) { this._bx = bx; this._bz = bz; }
    const vx = (bx - this._bx) / Math.max(dt, 0.001), vz = (bz - this._bz) / Math.max(dt, 0.001); this._bx = bx; this._bz = bz;
    // v150: bola que cai do alto e fica solta dá 2–3 quiques (cada um menor); rastro no chute forte; efeito de lado na bola curva
    { const z0 = B.z || 0; if (this._bzPrev > 0.6 && z0 < 0.05 && !S.car) this._bounce = { t0: now, a: Math.min(1.1, this._bzPrev * 0.45) }; this._bzPrev = Math.max(z0, (this._bzPrev || 0) * 0.9); if (z0 > 0.6) this._bzPrev = z0;
      if (false && this._bounce && !S.car) /* v239: o quique agora é da simulação */ { const t = (now - this._bounce.t0) / 1000, per = 0.42; let a = this._bounce.a, tt = t, k = 0; while (tt > per * Math.pow(0.7, k) && k < 4) { tt -= per * Math.pow(0.7, k); a *= 0.5; k++; } if (k < 4) by += Math.sin(Math.PI * tt / (per * Math.pow(0.7, k))) * a; else this._bounce = null; } else this._bounce = null; }
    { /* v194: atraso da bola no chute: guarda as últimas posições e desenha a bola um pouco antes (D ms, some em ~1,4 s), para o pé bater nela no instante em que sai */
      const H = this.bHist || (this.bHist = []); if (H.length && (now < H[H.length - 1][0] || now - H[H.length - 1][0] > 400)) H.length = 0; /* v196: replay/pausa: tempo voltou ou pulou, zera o histórico */ if (E.rp) this.bLag = null; H.push([now, bx, by, bz]); while (H.length > 2 && now - H[0][0] > 500) H.shift();
      const BL = this.bLag; let lag = 0; if (BL) { const SK = S.step; if (SK && SK.k === 'fly' && (SK.shot || SK.pk || BL.cr)) BL.L = clamp((SK.t1 - SK.t0) * 0.7, 160, 1400); lag = now < BL.t0 ? 0 : BL.cr ? BL.D * clamp(1 - (now - BL.t0 - BL.D) / Math.min(BL.L || 1400, Math.max(120, (BL.L || 1400) / 0.7 - BL.D)), 0, 1) /* v241: sai do pé exatamente na hora do contato */ : BL.D * Math.max(0, 1 - (now - BL.t0) / (BL.L || 1400)); /* v239: no chute, a bola desenhada alcança a de verdade antes de chegar ao goleiro (chegava até 2 m atrasada) */ if (now - BL.t0 > 1500) this.bLag = null; }
      { const C = this._cb, R = C && C.raw; if (R && C.on && now - C.t0 > 130 && S.kick && S.kick.id === C.on && S.kick.t0 >= R[0] && !S.kick.head && now > R[0] && now - R[0] < 60 && !E.rp) { bx = R[1] + R[3] * (now - R[0]); bz = R[2] + R[4] * (now - R[0]); } } /* v241: no quadro em que o passe começa a bola ainda está no pé */
      if (lag > 8 && H.length > 1) { const tt = now - lag; let i = 0; while (i < H.length - 2 && H[i + 1][0] <= tt) i++; const a = H[i], c = H[i + 1], u = c[0] > a[0] ? Math.max(0, Math.min(1, (tt - a[0]) / (c[0] - a[0]))) : 1; bx = a[1] + (c[1] - a[1]) * u; by = a[2] + (c[2] - a[2]) * u; bz = a[3] + (c[3] - a[3]) * u;
        if (BL.cr) { const at = t => { let j = 0; while (j < H.length - 2 && H[j + 1][0] <= t) j++; const a = H[j], c = H[j + 1], u = c[0] > a[0] ? clamp((t - a[0]) / (c[0] - a[0]), 0, 1) : 1; return [a[1] + (c[1] - a[1]) * u, a[3] + (c[3] - a[3]) * u]; }; if (!BL.c) { const cr = BL.cr, q = at(cr[0] - BL.D); BL.c = [cr[1] - q[0], cr[2] - q[1]]; { const l = Math.hypot(cr[5], cr[6]) || 1, k = 1 - Math.max(Math.min(l, 0.36), l - 0.46) / l; BL.s = [cr[5] * k, cr[6] * k]; } /* s: o quanto o jogador alcança a bola enquanto arma o toque */ if (Math.hypot(...BL.c) > 1.2) BL.c = [0, 0]; }
          const u2 = clamp((now - BL.t0 - BL.D) / 280, 0, 1), k = 1 - u2 * u2 * (3 - 2 * u2); const e1 = clamp((now - BL.t0) / BL.D, 0, 1), e = e1 * e1 * (3 - 2 * e1); bx += (BL.c[0] - BL.s[0] * e) * k; bz += (BL.c[1] - BL.s[1] * e) * k; } /* v241: enquanto o pé vem, a bola segue à frente dele (antes dava um pulinho para trás, para debaixo do corpo) */ }
    }
    this.ballM.position.set(bx, by, bz); this.ballM.visible = !(S.bHide && now < S.bHide && now > S.bHide - 2000); /* v210 */ const spd = Math.hypot(vx, vz);
    { const fast = spd > 16 || (S.step && S.step.shot); this.tpos.unshift([bx, by, bz]); if (this.tpos.length > 12) this.tpos.length = 12;
      this.trail.forEach((m, i) => { const q = this.tpos[i + 1]; m.visible = !!(fast && q && this.Q.rain > 0); if (m.visible) { m.position.set(q[0], q[1], q[2]); const f = 1 - i / 12; m.scale.setScalar(f * 0.9); m.material.opacity = 0.32 * f; } }); }
    if (S.step && S.step.k === 'fly' && Math.abs(S.step.cy || 0) > 0.01) this.ballM.rotateY((S.step.cy > 0 ? 1 : -1) * dt * 18); // efeito: a bola gira de lado na curva
    if (spd > 0.05 && spd < 60) { const ax = new T.Vector3(vz, 0, -vx).normalize(); this.ballM.rotateOnWorldAxis(ax, Math.min(0.42, spd * dt / 0.15)); } /* v181: no máx. ~24° por quadro: girando mais rápido que isso os gomos "piscam" no mesmo lugar e a bola parece parada */
    this.ballBlob.position.set(bx, 0.02, bz); const bs = 1 + (B.z || 0) * 0.35; this.ballBlob.scale.set(bs, bs, 1); this.ballBlob.material.opacity = 1;
    // jogadores
    const kick = S.kick && now - S.kick.t0 < 360 ? S.kick : null;
    const seen = new Set(), o3 = this._o3 || (this._o3 = new T.Object3D()); let nb = 0; this._nx = 0;
    const put = (o, p, k, isGk, isRef) => {
      let pp = this.pl[o.id]; if (!pp) pp = this.pl[o.id] = (this.rig && this.qn !== 'baixo') ? this.rigPerson(o, k, isGk, isRef) : this.person(o, k, isGk, isRef);
      seen.add(o.id); pp.root.visible = true;
      let X = wx3(p.x), Z = wz3(p.y); let vxm = (p.vx || 0) * L, vzm = (p.vy || 0) * WD;
      if (pp.rig && !E.rp && pp._sx != null && Math.hypot(X - pp._sx, Z - pp._sz) < 3 && dt > 0 && dt < 0.2) { const k = Math.min(1, dt * (isGk && S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until ? 45 : 14)); /* v239: no mergulho sem atraso */ pp._sx += (X - pp._sx) * k; pp._sz += (Z - pp._sz) * k; X = pp._sx; Z = pp._sz; } else { pp._sx = X; pp._sz = Z; } /* v202: caminho suavizado na tela (a simulação corrige a posição aos trancos e os pés escorregavam) */
      { const pv = pp._pv; if (pv && dt > 0.001 && dt < 0.2 && !E.rp) { const ax = (X - pv[0]) / dt, az = (Z - pv[1]) / dt; if (Math.hypot(ax, az) < 14) { pp._va = [(pp._va ? pp._va[0] : ax) * 0.7 + ax * 0.3, (pp._va ? pp._va[1] : az) * 0.7 + az * 0.3]; vxm = pp._va[0]; vzm = pp._va[1]; } } pp._pv = [X, Z]; } /* v202: velocidade pelo deslocamento real na tela (a da simulação nem sempre bate e os pés escorregavam) */
      const spm = Math.hypot(vxm, vzm);
      pp.root.position.set(X, 0, Z);
      if ((night || dusk) && this._nx < 128) { for (const [tx, tz] of this.TW) { const dx = X - tx, dz = Z - tz, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl; o3.position.set(X + ux * 1.15, 0.016, Z + uz * 1.15); o3.rotation.set(-Math.PI / 2, 0, Math.atan2(ux, uz)); o3.scale.set(1, night ? 1 : 1.6, 1); o3.updateMatrix(); this.xSh.setMatrixAt(this._nx++, o3.matrix); } } // v149
      if (nb < 32) { o3.position.set(X, 0.015, Z); o3.rotation.set(-Math.PI / 2, 0, 0); const cs = this.Q.shadow ? 0.7 : 0.72; o3.scale.set(cs, cs * 0.8, 1); /* v221: menor no celular */ o3.updateMatrix(); this.blobs.setMatrixAt(nb++, o3.matrix); }
      if (pp.rig) { this.rigPut(pp, o, p, X, Z, spm, dt, now, S, isGk, isRef, Math.atan2(bx - X, bz - Z), party); return; }
      // v148: parado, o jogador vira para a bola (devagar, com passinhos); correndo, vira para onde vai
      const idle = spm < 0.6, toBall = Math.atan2(bx - X, bz - Z), want = idle ? toBall : Math.atan2(vxm, vzm);
      let d = want - pp.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); pp.ang += d * Math.min(1, dt * (idle ? 2.4 : spm > 3 ? 9 : 5)); pp.root.rotation.y = pp.ang;
      const acc = (spm - pp.sp) / Math.max(dt, 0.001); pp.sp += (spm - pp.sp) * Math.min(1, dt * 8); const s = pp.sp;
      // v148: passada ligada à distância percorrida (o pé não patina): ciclo de 2 passos de ~1,3 m andando a ~3,8 m no sprint
      const cyc = s < 2 ? 1.3 : s < 5 ? 1.3 + (s - 2) * 0.33 : s < 7 ? 2.3 + (s - 5) * 0.35 : 3.0 + Math.min(0.8, (s - 7) * 0.2), gait = s < 2 ? 0 : s < 5 ? 1 : s < 7 ? 2 : 3;
      const shuffle = idle && Math.abs(d) > 0.35; // virando parado: passinhos curtos em vez de girar no lugar
      pp.ph += (s * dt / cyc) * Math.PI * 2 + (shuffle ? dt * 9 : 0);
      const sw = Math.sin(pp.ph), amp = shuffle ? 0.26 : clamp(s / 7, 0, 1) * 0.95 + (s > 0.3 ? 0.1 : 0);
      pp.Lg[0].hip.rotation.x = sw * amp; pp.Lg[1].hip.rotation.x = -sw * amp; pp.Lg[0].hip.rotation.z = pp.Lg[1].hip.rotation.z = 0;
      pp.Lg[0].kn.rotation.x = Math.max(0, -sw) * amp * (0.9 + gait * 0.3) + amp * 0.12; pp.Lg[1].kn.rotation.x = Math.max(0, sw) * amp * (0.9 + gait * 0.3) + amp * 0.12;
      pp.A[0].sh.rotation.x = -sw * amp * (0.55 + gait * 0.15); pp.A[1].sh.rotation.x = sw * amp * (0.55 + gait * 0.15); pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -0.25 - amp * (0.55 + gait * 0.22);
      pp.A[0].sh.rotation.z = 0.08; pp.A[1].sh.rotation.z = -0.08;
      // inclina para frente correndo, para trás freando, e para dentro da curva
      const lean = clamp(s / 8, 0, 1) * (0.12 + gait * 0.04) - clamp(-acc / 40, 0, 0.12); pp.body.rotation.x = lean; pp.body.rotation.z = clamp(-d * s * 0.03, -0.18, 0.18);
      pp.body.position.y = Math.abs(Math.cos(pp.ph)) * amp * 0.055;
      pp.root.position.y = 0;
      // v148: cabeça acompanha a bola (até ~50° para cada lado) e olha para baixo quando ela está perto
      { const rel = Math.atan2(Math.sin(toBall - pp.ang), Math.cos(toBall - pp.ang)), db = Math.hypot(bx - X, bz - Z); pp.hg.rotation.y += (clamp(rel, -0.9, 0.9) - pp.hg.rotation.y) * Math.min(1, dt * 6); pp.hg.rotation.x += ((db < 3 ? 0.35 : 0.05) - pp.hg.rotation.x) * Math.min(1, dt * 5); }
      // v148: parado nunca é estátua — cada um com seu jeito (troca a cada ~5 s): mão na cintura, pulinhos, peso de uma perna para outra, braços soltos;
      // goleiro em posição de espera quando a bola chega perto
      if (idle && !shuffle) {
        const t = now / 1000, hsd = hashN(o.id + 'idle'), st = (pp.idle + Math.floor(t / 5 + hsd * 7)) % 4, B0 = S.ball;
        const gkReady = isGk && Math.abs(B0.x - (p.x < 0.5 ? 0 : 1)) < 0.38;
        if (gkReady) { pp.Lg[0].kn.rotation.x = pp.Lg[1].kn.rotation.x = 0.5; pp.Lg[0].hip.rotation.x = pp.Lg[1].hip.rotation.x = -0.32; pp.Lg[0].hip.rotation.z = -0.12; pp.Lg[1].hip.rotation.z = 0.12; pp.body.rotation.x = 0.28; pp.root.position.y = -0.07 + Math.abs(Math.sin(t * 7 + hsd * 6)) * 0.03; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -0.6; pp.A[0].sh.rotation.z = 0.45; pp.A[1].sh.rotation.z = -0.45; pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -0.7; }
        else if (st === 0 && !isRef) { pp.A[0].sh.rotation.z = 0.55; pp.A[1].sh.rotation.z = -0.55; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = 0.25; pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -1.75; pp.body.rotation.z = Math.sin(t * 0.9 + hsd * 5) * 0.03; } // mãos na cintura
        else if (st === 1) { const b = Math.abs(Math.sin(t * 8.5 + hsd * 9)); pp.root.position.y = b * 0.05; pp.Lg[0].kn.rotation.x = pp.Lg[1].kn.rotation.x = 0.18 + b * 0.12; pp.Lg[0].hip.rotation.x = pp.Lg[1].hip.rotation.x = -0.08 - b * 0.06; pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -0.7; } // pulinhos, pronto para sair
        else if (st === 2) { const w = Math.sin(t * 1.1 + hsd * 6); pp.body.rotation.z = w * 0.07; pp.Lg[w > 0 ? 0 : 1].kn.rotation.x = 0.28 * Math.abs(w); pp.Lg[w > 0 ? 0 : 1].hip.rotation.x = -0.12 * Math.abs(w); pp.A[0].sh.rotation.x = 0.05; pp.A[1].sh.rotation.x = -0.05; } // peso de uma perna para a outra
        else { const w = Math.sin(t * 1.6 + hsd * 4); pp.A[0].sh.rotation.x = w * 0.18; pp.A[1].sh.rotation.x = -w * 0.18; pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -0.15; pp.body.rotation.x = 0.04; } // braços soltos, respirando
        if (!gkReady) pp.body.position.y += Math.sin(t * 2.2 + hsd * 3) * 0.006; // respiração
      }
      // v147: cabeceio com salto (sobe, arqueia para trás e bate com o pescoço para frente), também quem disputa o alto
      const jmp = (kick && kick.id === o.id && kick.head) ? { t0: kick.t0, d: 420 } : (S.jump && S.jump.ids && S.jump.ids.includes(o.id) && now < S.jump.until + 120) ? { t0: S.jump.t0, d: S.jump.until - S.jump.t0 + 120 } : null;
      if (jmp) { const u = clamp((now - jmp.t0) / jmp.d, 0, 1), up = Math.sin(u * Math.PI); pp.root.position.y = up * 0.62; pp.body.rotation.x = u < 0.5 ? -0.35 * (u / 0.5) : -0.35 + 0.75 * ((u - 0.5) / 0.5); pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -1.1 * up; pp.A[0].sh.rotation.z = 0.5 * up; pp.A[1].sh.rotation.z = -0.5 * up; pp.Lg[0].kn.rotation.x = pp.Lg[1].kn.rotation.x = 0.9 * up; pp.Lg[0].hip.rotation.x = pp.Lg[1].hip.rotation.x = -0.3 * up; }
      else if (kick && kick.id === o.id) { const u = (now - kick.t0) / 360, sw2 = u < 0.35 ? -(u / 0.35) * 0.95 : -0.95 + ((u - 0.35) / 0.65) * 2.3; pp.Lg[1].hip.rotation.x = sw2; pp.Lg[1].kn.rotation.x = u < 0.35 ? 0.9 : 0.1; pp.body.rotation.x = -0.12; pp.A[0].sh.rotation.z = 0.6; }
      // v147: drible (finta para um lado, corpo balança, perna passa por cima da bola)
      const lb = S.label && S.label.n === o.n && now < S.label.until && (S.label.t === 'drible' || String(S.label.t).startsWith('skill_')) && S.car === o.id;
      if (lb) { const ph = (now % 520) / 520, f = Math.sin(ph * Math.PI * 2); pp.body.rotation.z = f * 0.32; pp.Lg[f > 0 ? 0 : 1].hip.rotation.z = f * 0.45; pp.Lg[f > 0 ? 0 : 1].hip.rotation.x = -0.5 * Math.abs(f); pp.A[0].sh.rotation.z = 0.5 + f * 0.3; pp.A[1].sh.rotation.z = -0.5 + f * 0.3; }
      // v147: goleiro encaixa a bola no peito (braços juntos à frente, corpo encolhe)
      if (isGk && S.trap && S.trap.id === o.id && now - S.trap.t0 < 700) { const u = clamp((now - S.trap.t0) / 700, 0, 1), c = Math.sin(Math.min(1, u * 1.6) * Math.PI / 2); pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -1.35 * c; pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -0.9 * c; pp.A[0].sh.rotation.z = -0.35 * c; pp.A[1].sh.rotation.z = 0.35 * c; pp.body.rotation.x = 0.28 * c; pp.Lg[0].kn.rotation.x = pp.Lg[1].kn.rotation.x = 0.5 * c; pp.Lg[0].hip.rotation.x = pp.Lg[1].hip.rotation.x = -0.35 * c; pp.root.position.y = -0.08 * c; }
      // v147: queda e levantada (derrubado na falta/dividida): cai de frente, fica no chão e levanta apoiando as mãos
      const dw = S.down && S.down.id === o.id ? S.down : S.down2 && S.down2.id === o.id ? S.down2 : null;
      if (dw && now < dw.until + 650) { const tIn = clamp((now - (dw.until - 900)) / 260, 0, 1), tUp = now > dw.until ? clamp((now - dw.until) / 650, 0, 1) : 0, f = (tIn < 1 ? tIn * tIn : 1) * (1 - tUp);
        pp.body.rotation.x = 1.45 * f; pp.root.position.y = 0.1 * f; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -1.4 * f; pp.Lg[0].kn.rotation.x = pp.Lg[1].kn.rotation.x = (tUp > 0 ? 1.2 * Math.sin(tUp * Math.PI) : 0.2) ; pp.Lg[0].hip.rotation.x = pp.Lg[1].hip.rotation.x = tUp > 0 ? -0.8 * Math.sin(tUp * Math.PI) : 0.1; }
      if (S.trap && S.trap.id === o.id && now - S.trap.t0 < 380) { const u = (now - S.trap.t0) / 380, hi = Math.min(1, (S.trap.h || 0) + (S.trap.hEnd || 0) * 0.5); if (hi >= 0.72) { pp.body.rotation.x = -0.25 * Math.sin(Math.PI * u); pp.A[0].sh.rotation.z = 0.9; pp.A[1].sh.rotation.z = -0.9; } else { pp.Lg[1].hip.rotation.x = -(0.6 + hi) * Math.sin(Math.PI * u); pp.Lg[1].kn.rotation.x = 0.6 * Math.sin(Math.PI * u); } }
      if (party && party.by && o.n === party.by) { const u = (now - (party.t0 || now)) / 1000; pp.root.position.y = Math.abs(Math.sin(u * 5)) * 0.35; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -2.7; pp.A[0].sh.rotation.z = 0.35; pp.A[1].sh.rotation.z = -0.35; }
      if (S.adj && S.adj.id === o.id && now < S.adj.until) { const u = (now - S.adj.t0) / (S.adj.until - S.adj.t0), b = Math.sin(Math.PI * Math.min(1, u * 1.4)); pp.body.rotation.x = 0.75 * b; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -0.9 * b; pp.A[0].el.rotation.x = pp.A[1].el.rotation.x = -0.2; pp.Lg[0].kn.rotation.x = pp.Lg[1].kn.rotation.x = 0.55 * b; pp.Lg[0].hip.rotation.x = pp.Lg[1].hip.rotation.x = -0.4 * b; } // v150: ajeita a bola
      if (isRef && S.whistleAt && Math.abs(now - S.whistleAt) < 700) { pp.A[1].sh.rotation.x = -2.9; pp.A[1].el.rotation.x = 0; pp.A[0].sh.rotation.x = -0.4; } // v150: juiz apita com o braço para cima
      if (S.gest && S.gest[o.id] && now < S.gest[o.id].until && !isGk) { const gs = S.gest[o.id]; if (gs.k === 'up') { pp.A[1].sh.rotation.x = -2.8; pp.A[1].el.rotation.x = 0; } else { pp.A[1].sh.rotation.z = -1.4; pp.A[1].el.rotation.x = 0; } }
      if (S.slide && S.slide.id === o.id && now < S.slide.until) { pp.body.rotation.x = -1.15; pp.root.position.y = -0.55; pp.Lg[1].hip.rotation.x = -1.4; pp.Lg[0].hip.rotation.x = -1.0; pp.Lg[0].kn.rotation.x = 0.6; }
      if (S.dive && S.dive.id === o.id) { const dv = S.dive, u = clamp((now - dv.t0) / 420, 0, 1); pp.root.rotation.z = (dv.dir || dv.s || (dv.y < p.y ? -1 : 1)) * Math.sin(u * Math.PI / 2) * 1.35; pp.root.position.y = Math.sin(u * Math.PI) * 0.5 + 0.15 * u; pp.A[0].sh.rotation.x = pp.A[1].sh.rotation.x = -2.9; } else pp.root.rotation.z = 0;
    };
    for (const id in S.meta) {
      const o = S.meta[id]; if (o.off) continue; const p = S.ps[id]; if (!p) continue;
      const kk = o.pos === 'GOL' ? [o.sd === 'h' ? '#e6c200' : '#17a2c9', '#ffffff', 'l', '#222222'] : (o.sd === 'h' ? KH : KA);
      put(o, p, kk, o.pos === 'GOL', false);
    }
    if (S.ref && S.refK) put({ id: 'ref', num: '', home: true, n: 'ref' }, S.ref, S.refK.k, false, true);
    for (const id in this.pl) if (!seen.has(id)) this.pl[id].root.visible = false;
    { /* v241: o jogador é desenhado com o caminho suavizado (um pouco atrás da simulação); a bola no pé acompanha o jogador desenhado, senão ficava até meio metro longe do pé */
      const C = this._cb || (this._cb = { x: 0, z: 0, on: null }), id = S.car, pp = id && this.pl[id], q = id && S.ps[id], on = pp && pp.rig && q && pp._sx != null && S.meta[id] && S.meta[id].pos !== 'GOL' && S.drb && S.drb.id === id && !(S.step && S.step.k === 'fly') && !(S.setp && now < S.setp.until);
      const tx = on ? pp._sx - wx3(q.x) : 0, tz = on ? pp._sz - wz3(q.y) : 0, k = Math.min(1, dt * (C.k = on ? (C.on === id ? Math.min(14, (C.k || 0) + 45 * dt) : 2) : 7)); C.x += (tx - C.x) * k; C.z += (tz - C.z) * k; if (on) { const R = C.raw, x = wx3(B.x), z = wz3(B.y), g = now - (R ? R[0] : 0); C.raw = [now, x, z, C.on === id && g > 0 && g < 60 ? (x - R[1]) / g : 0, C.on === id && g > 0 && g < 60 ? (z - R[2]) / g : 0, x - wx3(q.x), z - wz3(q.y)]; } if (on && C.on !== id) C.t0 = now; C.on = on ? id : null; if (Math.hypot(C.x, C.z) > 1.5) C.x = C.z = 0;
      const m = this.ballM.position; m.x += C.x; m.z += C.z; this.ballBlob.position.x += C.x; this.ballBlob.position.z += C.z; this._bd = [m.x, m.z]; }
    { const g = this._gkB; if (g && g.w > 0) { if (g.t !== now) g.w = Math.max(0, g.w - dt * 7); const m = this.ballM.position; m.set(m.x + (g.x - m.x) * g.w, m.y + (g.y - m.y) * g.w, m.z + (g.z - m.z) * g.w); this.ballBlob.position.set(m.x, 0.02, m.z); } } /* v239: bola nas luvas */
    // v150: faixa com número e nome em cima de quem está com a bola (cor do time) e setinha amarela em cima dos seus jogadores
    { const id = S.car, o = id && S.meta[id], pp = id && this.pl[id];
      if (o && pp && !party) { const k = o.pos === 'GOL' ? ['#e6c200', '#111111'] : (o.sd === 'h' ? KH : KA), key = id + k[0];
        if (key !== this.plateKey) { this.plateKey = key; if (this.plate.material.map) this.plate.material.map.dispose(); const sur = String(o.n).split(' ').slice(-1)[0]; this.plate.material.map = plateTexture(o.num, sur, k[0], lumOf(k[0]) > 150 ? '#111111' : '#ffffff'); this.plate.material.needsUpdate = true; }
        this.plate.visible = true; this.plate.position.set(pp.root.position.x, 2.02 * pp.root.scale.y + pp.root.position.y, pp.root.position.z); const ps = (E.narrow ? 0.1 : 0.085) * (S.camZ || 1); this.plate.scale.set(ps, ps * 96 / 512, 1); /* o zoom é feito pelo ângulo da câmera: a faixa acompanha para manter o tamanho na tela (v161: a escala estava dentro do comentário e a faixa ficava gigante no topo da tela) */
      } else this.plate.visible = false;
      let ci = 0; if (false && E.mine) for (const id2 in S.meta) { /* v169: setas amarelas desligadas a pedido do dono (só a faixa de quem está com a bola) */ const o2 = S.meta[id2]; if (o2.off || o2.sd !== E.mine || id2 === S.car || ci >= this.chevs.length) continue; const p2 = this.pl[id2]; if (!p2 || !p2.root.visible) continue; const ch = this.chevs[ci++]; ch.visible = true; ch.scale.setScalar(0.0105 * (S.camZ || 1)); ch.position.set(p2.root.position.x, 2.0 * p2.root.scale.y + p2.root.position.y, p2.root.position.z); }
      for (; ci < this.chevs.length; ci++) this.chevs[ci].visible = false; }
    { const c = S.car && S.meta[S.car] && S.ps[S.car]; this.ring.visible = !!c && !party; if (c) { const o = S.meta[S.car], kc = o.pos === 'GOL' ? '#ffffff' : (o.sd === 'h' ? KH : KA)[0]; this.ring.position.set(wx3(c.x), 0.03, wz3(c.y)); this.ring.material.color.set(lumOf(kc) < 40 ? '#ffffff' : kc); const pu = 1 + 0.08 * Math.sin(now / 160); this.ring.scale.set(pu, pu, pu); } }
    this.blobs.count = nb; this.blobs.instanceMatrix.needsUpdate = true; this.xSh.count = this._nx; this.xSh.instanceMatrix.needsUpdate = true; this.xSh.material.opacity = night ? 0.5 : 0.3;
    // câmera de TV: segue a bola como no 2D (S.camX / S.camZ calculados pelo fut-tv.js), um pouco mais baixa e perto no Alto
    const cx = wx3(S.camX != null ? S.camX : B.x); if (this.camX == null) this.camX = cx; this.camX += (cx - this.camX) * Math.min(1, dt * 6); /* v208 */ { const tz = clamp(wz3(B.y) * 0.18, -5, 5); this.camZz = this.camZz == null ? tz : this.camZz + (tz - this.camZz) * Math.min(1, dt * 1.2); }
    const zoom = (S.camZ || 1) * (E.tense ? 0.86 : 1) /* v200: fim de jogo apertado: câmera mais perto */, VISm = (E.narrow ? 0.36 /* v221: celular mais perto (antes 0,44) — jogadores maiores */ : 0.56) * zoom * L, hgt = 36 * (0.85 + 0.15 * zoom) /* v212: um pouco mais perto (v208: 38) — jogadores maiores na tela */, aspect = E.W / E.H;
    this.cam.position.set(this.camX * 0.94, hgt, 86 + this.camZz * 0.5); this.cam.lookAt(this.camX, 0, 4 + this.camZz);
    const d0 = this.cam.position.distanceTo(new T.Vector3(this.camX, 0, 4 + this.camZz)), hf = 2 * Math.atan(VISm / 2 / d0);
    const fov = 2 * Math.atan(Math.tan(hf / 2) / aspect) * 180 / Math.PI; if (Math.abs(fov - this.cam.fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    /* v200: pênalti — câmera atrás do batedor e depois close no goleiro se mexendo; depois do chute volta para trás do batedor até a bola chegar */
    { const tk = !E.rp && (S.setp && S.setp.type === 'pen' && now < S.setp.until ? S.setp.taker : S.pkm ? S.pkm.tk : null), onSpot = Math.abs(Math.abs(B.x - 0.5) - 0.385) < 0.03 && Math.abs(B.y - 0.5) < 0.04, shot = (S.step && (S.step.shot || S.step.pk)) || (S.pkm && this._pen && this._pen.tk === tk && this._pen.kick && now - this._pen.kick < 1600); /* v235: na disputa a câmera também fica atrás do batedor até a bola chegar */
      if (tk && S.ps[tk] && (onSpot || shot)) { const sg = B.x > 0.5 ? 1 : -1, gx = sg * L / 2, sx = wx3(clamp(B.x, 0.05, 0.95)) /* v235: a câmera para antes do gol, que cabe inteiro na tela */, sz = wz3(B.y);
        if (!this._pen || this._pen.tk !== tk || now - this._pen.last > 1500) this._pen = { tk, t0: now, kick: 0 }; this._pen.last = now; if (shot && !this._pen.kick) this._pen.kick = now;
        const close = false; /* v201: só a câmera atrás do batedor (pedido do dono; o close no goleiro saiu) */
        let p, l, f;
        if (close) { p = [gx - sg * 9, 1.7, 2.2]; l = [gx, 1.1, 0]; f = 22; } // close no goleiro
        else { const u = clamp(((this._pen.kick || now) - this._pen.t0) / (S.pkm ? 4200 : 9000), 0, 1), e = u * u * (3 - 2 * u); p = [sx - sg * (10.2 - 3 * e), 2.6 - 0.75 * e, sz * 0.4 + sg * (1.5 - 1.1 * e)]; l = [gx, 1.0, sz * 0.2]; f = 38 - 7 * e; } // atrás do batedor; v235: chega perto bem devagar enquanto ele se prepara e para no chute
        this.cam.position.set(p[0], p[1], p[2]); this.cam.lookAt(l[0], l[1], l[2]); if (Math.abs(this.cam.fov - f) > 0.01) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } }
      else if (this._pen && now - this._pen.last > 1500) this._pen = null; }
    if (E.rp) { /* v182: replay do gol com 3 ângulos — atrás do gol, lateral baixa e do alto por trás de quem atacou */
      const bx = wx3(B.x), bz = wz3(B.y), sg = B.x > 0.5 ? 1 : -1, a = E.rp.ang | 0; let p, f;
      if (a === 0) { p = [sg * (L / 2 + 9), 14, bz * 0.35 + (bz > 0 ? -15 : 15)]; f = 40; } /* v199: alta, atrás e na diagonal do gol, olhando por cima da rede (antes 2,9 m de altura atrás da rede: o gol tapava o lance) */ else if (a === 1) { p = [bx - sg * 5, 1.6, bz + (bz > 0 ? -26 : 26)]; f = 30; } else { p = [bx - sg * 24, 20, bz * 0.5 + (bz > 0 ? -14 : 14)]; f = 34; }
      this.cam.position.set(p[0], p[1], p[2]); this.cam.lookAt(a === 0 ? bx * 0.7 + sg * (L / 2 - 11) * 0.3 : bx * 0.85 + sg * (L / 2) * 0.15, 0.8 + (B.z || 0) * 0.5, bz * 0.85); if (Math.abs(this.cam.fov - f) > 0.01) { this.cam.fov = f; this.cam.updateProjectionMatrix(); }
    } else
    if (S.shk && now - S.shk.t0 < 380) { const e = Math.exp(-(now - S.shk.t0) / 130) * S.shk.amp * 0.5; this.cam.position.x += Math.sin(now * 0.11) * e; this.cam.position.y += Math.cos(now * 0.1) * e; }
    const t0 = performance.now();
    if (this.composer) this.composer.render(); else this.r.render(this.scene, this.cam);
    // vigia: se ficar pesado, desce a qualidade sozinho (Alto → Médio → Baixo) e só no Baixo devolve para a TV
    // v169: BUG da câmera trocando sozinha — a pausa entre quadros quando a aba fica escondida, no intervalo ou num travamento curto entrava na média
    // e derrubava a qualidade / voltava para a TV. Agora um buraco de mais de 250 ms zera a contagem em vez de contar.
    if (this.lastT && (t0 - this.lastT > 250 || (typeof document !== 'undefined' && document.hidden))) this.fr.length = 0;
    else if (this.lastT) { this.fr.push(t0 - this.lastT); if (this.fr.length > 90) { this.fr.shift(); const avg = this.fr.reduce((a, b) => a + b, 0) / this.fr.length;
      if (avg <= 55) { this.slowW = 0; this.slowB = 0; } /* v177: só desce a qualidade depois de ~3 s seguidos pesados (antes descia na hora e refazia os bonecos = travada) */
      if (avg > 55 && this.qn !== 'baixo' && (this.slowW = (this.slowW || 0) + 1) >= 180) { this.slowW = 0; this.fr.length = 0; const nq = this.qn === 'alto' ? 'medio' : 'baixo'; this.autoDown = 1; this.setQualityName(nq); if (this.onQuality) this.onQuality(nq); }
      else if (avg > 90 && this.qn === 'baixo' && !this.warned && (this.slowB = (this.slowB || 0) + 1) >= 240) { this.warned = 1; if (this.onSlow) this.onSlow(); } } } /* v213: só volta para a câmera de TV se já estiver na qualidade Baixa e continuar travando (~4 s); antes uns quadros lentos no começo (3D ainda carregando) já tiravam o 3D */
    this.lastT = t0;
  }
  dispose() { try { this.r.dispose(); if (this.r.forceContextLoss) this.r.forceContextLoss(); } catch { /* */ } if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas); }
}
