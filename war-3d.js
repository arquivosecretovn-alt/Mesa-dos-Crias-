// Conquista em 3D (three.js): terra com altura e barranco, serras, matas, monumentos, mar com ondas e moldura de madeira.
// Fica ATRÁS do mapa em SVG: os toques, setas, exércitos e nomes continuam no SVG. A projeção é "de tabuleiro": o topo da
// terra cai exatamente em cima do desenho 2D (não inclina, não distorce o nome) e a altura aparece como parede para baixo.
// Tudo é gerado no aparelho a partir do mapa (MAP.terr + MAP.decor); nenhuma imagem é baixada. Sem WebGL, o jogo segue em 2D.
import * as T from './fut-three.js';

const K = 0.72, H = 7;                       // quanto a altura "sobe" na tela · altura da terra acima do mar
const SUN = [-0.655, 0.12, 0.746];           // luz vindo da esquerda, um pouco de cima
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const SEA = { // cores do mar por versão: fundo, meio, raso, espuma
  classico: ['#0c2f4c', '#17567c', '#3fa3b5', '#e6f7ff'], aviacao: ['#0c1a33', '#1c3a63', '#4b86b0', '#dcecff'], medieval: ['#8a6a3a', '#b99557', '#dcc288', '#fff6dc'],
  mitologico: ['#190f36', '#37246b', '#7a5fc0', '#efe4ff'], relampago: ['#0a3a44', '#127080', '#45c0b8', '#eafffb'], imperios: ['#0d2c35', '#1a5361', '#4f9d9c', '#eef9f4']
};
const BIOC = { base: '#7d9a4c', n: '#f2f6fb', a: '#dfc081', m: '#3f7a3a', s: '#b3a856' };
let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };

// ---------- ruído e desfoque (para o relevo e as ondas) ----------
function lattice(n) { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; }
const LN = 64; let LAT = null;
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = xi & 63, x1 = (xi + 1) & 63, y0 = (yi & 63) * LN, y1 = ((yi + 1) & 63) * LN, a = LAT[y0 + x0], b = LAT[y0 + x1], c = LAT[y1 + x0], d = LAT[y1 + x1];
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
function blur(src, w, h, r) { // caixa em duas direções, duas vezes (parece um desfoque redondo)
  r = Math.max(1, Math.round(r)); let a = src; const n = 2 * r + 1;
  for (let k = 0; k < 2; k++) {
    const b = new Float32Array(a.length), c = new Float32Array(a.length);
    for (let y = 0; y < h; y++) { const o = y * w; let s = a[o] * (r + 1); for (let i = 1; i <= r; i++) s += a[o + Math.min(w - 1, i)]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    const col = new Float32Array(w); for (let x = 0; x < w; x++) col[x] = b[x] * (r + 1); for (let i = 1; i <= r; i++) { const o = Math.min(h - 1, i) * w; for (let x = 0; x < w; x++) col[x] += b[o + x]; }
    for (let y = 0; y < h; y++) { const o = y * w, p = Math.min(h - 1, y + r + 1) * w, q = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { c[o + x] = col[x] / n; col[x] += b[p + x] - b[q + x]; } }
    a = c;
  }
  return a;
}
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const alphaOf = (c, ch = 3) => { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, a = new Float32Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + ch] / 255; return a; };
function dataTex(data, w, h, aniso) { const t = new T.DataTexture(data, w, h); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }

// ---------- montador de peças (triângulos com cor; luz por face) ----------
class Bag {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; }
  tri(a, b, c, col, tid) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) { this.n.push(nx, ny, nz); this.c.push(...col); this.t.push(tid); }
  }
  quad(a, b, c, d, col, tid) { this.tri(a, b, c, col, tid); this.tri(a, c, d, col, tid); }
  // tronco de cone/pirâmide em pé: centro (x,y,z), n lados, raio de baixo e de cima, altura
  cone(x, y, z, n, r0, r1, h, col, tid, rot = 0, top = col, sy = 1) {
    const P = (k, r, zz) => { const a = rot + k / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r * sy, zz]; };
    for (let k = 0; k < n; k++) { const a = P(k, r0, z), b = P(k + 1, r0, z); if (r1 > 0.01) { const c = P(k + 1, r1, z + h), d = P(k, r1, z + h); this.quad(a, b, c, d, col, tid); this.tri(d, c, [x, y, z + h], top, tid); } else this.tri(a, b, [x, y, z + h], col, tid); }
  }
  box(x, y, z, w, d, h, col, tid, top = col) { this.cone(x, y, z, 4, 1, 1, h, col, tid, Math.PI / 4, top); const s = this.p, m = this.t.length - 4 * 9; for (let i = m; i < this.t.length; i++) { s[i * 3] = x + (s[i * 3] - x) * w * 0.7071; s[i * 3 + 1] = y + (s[i * 3 + 1] - y) * d * 0.7071; } }
  dome(x, y, z, n, r, h, col, tid, lv = 3) { let pr = r, pz = z; for (let k = 1; k <= lv; k++) { const a = k / lv * Math.PI / 2, nr = r * Math.cos(a), nz = z + h * Math.sin(a); this.cone(x, y, pz, n, pr, k === lv ? 0 : nr, nz - pz, col, tid); pr = nr; pz = nz; } }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('tid', new T.BufferAttribute(new Float32Array(this.t), 1)); return g; }
}
const C = Object.fromEntries(Object.entries({ st: '#d9d2c0', br: '#a9744a', wh: '#f4f4f0', gd: '#e2b23c', dk: '#5a5f6b', gl: '#8fc3e0', rd: '#c8503c', gr: '#4c8a4a', sn: '#e4c078', ic: '#dff0fa', wd: '#6b4527', gy: '#9aa0a8', tl: '#3f9a92' }).map(([k, v]) => [k, hex(v)]));
// monumentos (desenho próprio, só formas simples)
const janelas = (b, x, y, w, z, i) => { for (let q = 1.4; q < z - 0.8; q += 1.9) b.quad([x - w * 0.36, y - w / 2 - 0.05, H + q], [x + w * 0.36, y - w / 2 - 0.05, H + q], [x + w * 0.36, y - w / 2 - 0.05, H + q + 0.95], [x - w * 0.36, y - w / 2 - 0.05, H + q + 0.95], C.dk, i); };
const quarteirao = (b, x, y, i, P, cs) => { b.cone(x, y - 0.4, H - 0.1, 12, 6.4, 6, 0.35, C.gy, i, 0, C.st, 0.62); P.forEach(([dx, dy, w, h], k) => { const c = cs[k % cs.length]; b.box(x + dx, y + dy, H, w, w, h, c, i, C.wh); janelas(b, x + dx, y + dy, w, h, i); }); };
const MARK = {
  cidade(b, x, y, i) { quarteirao(b, x, y, i, [[-3.6, 1, 2.5, 7], [-0.6, 1.5, 2.7, 11.5], [2.6, 1.1, 2.5, 8.6], [-2.2, -1.5, 2.3, 4.6], [1, -1.6, 2.4, 6.2], [4, -1.1, 2, 4]], [C.st, C.gl, C.sn]); },
  cidade2(b, x, y, i) { quarteirao(b, x, y, i, [[-3.2, 1.2, 2.6, 9.4], [0.2, 1.4, 2.4, 6.6], [3.2, 1, 2.5, 10.6], [-1.6, -1.5, 2.4, 5.4], [1.8, -1.5, 2.3, 4.2]], [C.gl, C.st, C.br]); b.cone(x + 3.2, y + 1, H + 10.6, 4, 0.5, 0, 3.4, C.rd, i); },
  cidade3(b, x, y, i) { quarteirao(b, x, y, i, [[-3.8, 1, 2.3, 5.6], [2.8, 1.2, 2.6, 7.6], [-1.8, -1.6, 2.2, 4.4], [1.4, -1.6, 2.3, 5]], [C.sn, C.st, C.gl]); b.cone(x - 0.4, y + 1.4, H, 9, 1.7, 1.5, 9, C.wh, i); b.dome(x - 0.4, y + 1.4, H + 9, 9, 1.7, 2, C.tl, i, 2); },
  vila(b, x, y, i) { [[-3.4, 0.8, C.rd], [0, 1.4, C.gl], [3.3, 0.7, C.sn], [-1.6, -1.6, C.gr], [1.8, -1.7, C.br]].forEach(([dx, dy, c]) => { b.box(x + dx, y + dy, H, 2.5, 2.2, 2.4, c, i); b.cone(x + dx, y + dy, H + 2.4, 4, 2.1, 0, 2, C.wh, i, Math.PI / 4); }); },
  obelisco(b, x, y, i) { b.box(x, y, H, 5.4, 4, 0.9, C.st, i); b.cone(x, y, H + 0.9, 4, 1.5, 0.95, 12.5, C.wh, i, Math.PI / 4); b.cone(x, y, H + 13.4, 4, 0.95, 0, 2, C.st, i, Math.PI / 4); [[-4.6, 0.8, 5], [4.6, 0.9, 6]].forEach(([d, e, h]) => { b.box(x + d, y + e, H, 2.4, 2.4, h, C.sn, i, C.wh); janelas(b, x + d, y + e, 2.4, h, i); }); },
  atomium(b, x, y, i) { const P = [[0, 0, 1.4], [-3, 0, 4.4], [3, 0, 4.4], [0, 0, 6], [-3, 0, 8.2], [3, 0, 8.2], [0, 0, 11]], R = 1.35, bola = ([a, c, z]) => { b.dome(x + a, y + c, H + z, 8, R, R, C.wh, i, 3); b.cone(x + a, y + c, H + z - R, 8, R * 0.35, R, R, C.gy, i); }; [[0, 1], [0, 2], [1, 4], [2, 5], [4, 6], [5, 6], [0, 6]].forEach(([p, q]) => { const A = P[p], D = P[q], w = 0.28; b.quad([x + A[0] - w, y + 0.3, H + A[2]], [x + A[0] + w, y + 0.3, H + A[2]], [x + D[0] + w, y + 0.3, H + D[2]], [x + D[0] - w, y + 0.3, H + D[2]], C.gy, i); }); P.forEach(bola); },
  burj(b, x, y, i) { [[2.6, 0, 5], [2.05, 5, 4.5], [1.5, 9.5, 4], [1, 13.5, 3.4]].forEach(([r, z, h]) => { b.cone(x, y, H + z, 6, r, r * 0.9, h, C.gl, i, 0.3, C.wh); }); b.cone(x, y, H + 16.9, 5, 0.5, 0, 5, C.gy, i); [[-4.4, 0.6, 2.4, 5.4], [4.2, 0.8, 2.4, 7], [-2.8, -1.8, 2, 3.4], [2.9, -1.8, 2, 4]].forEach(([dx, dy, w, h]) => { b.box(x + dx, y + dy, H, w, w, h, C.sn, i, C.wh); janelas(b, x + dx, y + dy, w, h, i); }); },
  igloo(b, x, y, i) { b.dome(x, y, H, 9, 4.2, 4.6, C.ic, i); b.box(x - 1, y - 4, H, 2.6, 2.4, 2.4, C.wh, i, C.ic); },
  predios(b, x, y, i) { [[-4.6, 1, 3.2, 9], [-1.4, 2, 3.4, 15], [2, 1.4, 3.2, 12], [5, 2, 2.8, 8], [-3, -2, 2.8, 6], [0.6, -2.2, 3, 8.5], [3.8, -1.8, 2.8, 5.5]].forEach(([dx, dy, w, h], k) => { const c = [C.gl, C.st, C.gy][k % 3], z = h * 1.15; b.box(x + dx, y + dy, H, w, w, z, c, i, C.gy); for (let q = 1.6; q < z - 1; q += 2.2) b.quad([x + dx - w * 0.36, y + dy - w / 2 - 0.05, H + q], [x + dx + w * 0.36, y + dy - w / 2 - 0.05, H + q], [x + dx + w * 0.36, y + dy - w / 2 - 0.05, H + q + 1], [x + dx - w * 0.36, y + dy - w / 2 - 0.05, H + q + 1], C.dk, i); }); b.cone(x - 1.4, y + 2, H + 17, 4, 0.7, 0, 5, C.gy, i); },
  ponte(b, x, y, i) { b.box(x, y, H + 2.4, 15, 1.8, 0.9, C.rd, i); [-4.4, 4.4].forEach(d => { b.box(x + d, y, H, 1.2, 2.2, 10, C.rd, i); }); for (let k = -3; k <= 3; k++) b.box(x + k * 1.25, y, H + 3.2, 0.35, 0.35, 1 + Math.abs(k) * 1.6, C.rd, i); },
  foguete(b, x, y, i) { b.box(x + 3, y + 1, H, 1.6, 1.6, 12, C.gy, i); b.cone(x, y, H + 1, 8, 1.8, 1.7, 9, C.wh, i); b.cone(x, y, H + 10, 8, 1.7, 0, 4, C.rd, i); [0, 2.1, 4.2].forEach(a => b.box(x + Math.cos(a) * 2, y + Math.sin(a) * 2, H, 0.9, 0.9, 3, C.rd, i)); },
  maia(b, x, y, i) { for (let k = 0; k < 4; k++) b.box(x, y, H + k * 1.9, 9 - k * 2, 9 - k * 2, 1.9, k % 2 ? C.sn : C.st, i, C.st); b.box(x, y - 4.2, H, 1.6, 1, 6.5, C.st, i); b.box(x, y, H + 7.6, 2.6, 2.6, 2.4, C.br, i, C.sn); },
  cristo(b, x, y, i) { b.cone(x, y, H, 7, 5, 1.6, 8, C.gr, i, 0.4); b.box(x, y, H + 8, 1.5, 1.2, 5.6, C.wh, i); b.box(x, y, H + 11.6, 7.4, 1, 1.1, C.wh, i); b.cone(x, y, H + 13.6, 6, 0.8, 0.5, 1.5, C.wh, i); },
  inca(b, x, y, i) { for (let k = 0; k < 4; k++) b.box(x + k * 0.6, y + k * 1.3, H + k * 1.6, 9 - k * 1.7, 5 - k * 0.7, 1.6, C.gy, i, C.gr); b.cone(x + 3, y + 3, H, 5, 3, 0, 12, C.gr, i); },
  moai(b, x, y, i) { [[-3, 0, 1], [0, 1, 1.2], [3, 0, 0.95]].forEach(([dx, dy, s]) => { b.box(x + dx, y + dy, H, 2 * s, 1.8 * s, 6.4 * s, C.gy, i); b.box(x + dx, y + dy - 0.9 * s, H + 3 * s, 0.7 * s, 0.8 * s, 1.8 * s, C.dk, i); }); },
  relogio(b, x, y, i) { b.box(x, y, H, 2.6, 2.6, 11, C.sn, i); b.box(x, y, H + 11, 3.2, 3.2, 2.8, C.wh, i); b.cone(x, y, H + 13.8, 4, 2.3, 0, 4.2, C.tl, i, Math.PI / 4); },
  torre(b, x, y, i) { [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]].forEach(([a, c]) => b.cone(x + a * 0.8, y + c * 0.8, H, 4, 1, 0.7, 4, C.br, i, Math.PI / 4)); b.box(x, y, H + 4, 4.6, 4.6, 0.8, C.br, i); b.cone(x, y, H + 4.8, 4, 2.4, 0.9, 6, C.br, i, Math.PI / 4); b.cone(x, y, H + 10.8, 4, 0.9, 0.2, 6, C.br, i, Math.PI / 4); },
  moinho(b, x, y, i) { b.cone(x, y, H, 8, 2.4, 1.6, 7, C.wh, i); b.cone(x, y, H + 7, 8, 1.9, 0, 2.4, C.br, i); for (let k = 0; k < 4; k++) { const a = 0.5 + k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), y0 = y - 2.4, q = (u, v) => [x + c * u - s * v, y0, H + 7 + s * u + c * v]; b.quad(q(0.4, -0.2), q(5, -0.2), q(5, 1), q(0.4, 1), C.st, i); b.quad(q(0.4, 1), q(5, 1), q(5, -0.2), q(0.4, -0.2), C.st, i); } },
  coliseu(b, x, y, i) { b.cone(x, y, H, 14, 5, 4.8, 4, C.st, i, 0, C.br, 0.8); b.cone(x, y + 0.4, H + 4, 14, 4.8, 4.7, 1.6, C.sn, i, 0, C.wd, 0.8); },
  templo(b, x, y, i) { b.box(x, y, H, 9, 6, 1, C.st, i); for (let k = 0; k < 5; k++) b.cone(x - 3.6 + k * 1.8, y - 2.2, H + 1, 6, 0.55, 0.5, 4.2, C.wh, i); b.box(x, y + 0.6, H + 1, 6.6, 3.4, 4.2, C.st, i); b.box(x, y, H + 5.2, 9, 6, 0.9, C.wh, i); b.cone(x, y, H + 6.1, 4, 5.4, 0, 2.6, C.st, i, Math.PI / 4, C.st, 0.66); },
  templo2(b, x, y, i) { b.box(x, y, H, 8, 5, 2, C.st, i); [[-2.8, 5.5], [0, 8.5], [2.8, 5.5]].forEach(([d, h]) => b.cone(x + d, y, H + 2, 7, 1.5, 0.2, h, C.br, i)); },
  cupula(b, x, y, i) { b.box(x, y, H, 6, 4, 3.4, C.rd, i); [[-2.2, 0.6, 5, C.gr], [0, 1, 7.4, C.gd], [2.2, 0.6, 5, C.tl]].forEach(([dx, dy, h, c]) => { b.cone(x + dx, y + dy, H, 7, 1, 1, h, C.wh, i); b.cone(x + dx, y + dy, H + h, 8, 1, 1.7, 1, c, i); b.cone(x + dx, y + dy, H + h + 1, 8, 1.7, 0, 3.2, c, i); }); },
  mesquita(b, x, y, i) { b.box(x, y, H, 6.4, 5, 3, C.st, i); b.dome(x, y, H + 3, 9, 2.8, 3.2, C.tl, i); [-4, 4].forEach(d => { b.cone(x + d, y, H, 6, 0.6, 0.5, 9, C.wh, i); b.cone(x + d, y, H + 9, 6, 0.7, 0, 2.4, C.tl, i); }); },
  piramide(b, x, y, i) { [[-3.4, 1.4, 5.2, 8], [3.2, 0, 4.2, 6.4], [0.4, -3, 2.6, 3.8]].forEach(([dx, dy, r, h]) => b.cone(x + dx, y + dy, H, 4, r, 0, h, C.sn, i, Math.PI / 4)); },
  taj(b, x, y, i) { b.box(x, y, H, 9, 6, 1, C.st, i); b.box(x, y, H + 1, 5, 4, 3.4, C.wh, i); b.cone(x, y, H + 4.4, 9, 1.7, 2, 1, C.wh, i); b.cone(x, y, H + 5.4, 9, 2, 0, 3.8, C.wh, i); [-4, 4].forEach(d => { b.cone(x + d, y - 1.6, H + 1, 6, 0.5, 0.4, 6.4, C.wh, i); }); },
  pagode(b, x, y, i) { for (let k = 0; k < 4; k++) { const r = 3 - k * 0.5; b.box(x, y, H + k * 3, r * 1.3, r * 1.3, 2.2, C.rd, i); b.cone(x, y, H + k * 3 + 2, 4, r * 1.25, r * 0.6, 1.1, C.dk, i, Math.PI / 4); } b.cone(x, y, H + 12, 4, 0.3, 0, 3, C.gd, i); },
  oasis(b, x, y, i) { b.cone(x, y, H - 0.1, 10, 3.6, 3.4, 0.3, C.gl, i, 0, C.gl, 0.7); [[-3, 1.2], [3.2, 0.6], [0.6, 2.6]].forEach(([dx, dy], k) => { b.cone(x + dx, y + dy, H, 5, 0.45, 0.3, 5.5 + k, C.br, i); b.cone(x + dx, y + dy, H + 5.2 + k, 6, 2.4, 0, 1.5, C.gr, i); }); },
  opera(b, x, y, i) { b.box(x, y, H, 11, 5, 1.2, C.st, i); [[-3.6, 4.6], [-0.8, 6.4], [2.2, 5.2], [4.4, 3.2]].forEach(([d, h]) => { b.tri([x + d - 1.8, y - 1.6, H + 1.2], [x + d + 1.6, y - 1.6, H + 1.2], [x + d + 1.4, y, H + 1.2 + h], C.wh, i); b.tri([x + d + 1.6, y - 1.6, H + 1.2], [x + d + 1.8, y + 1.8, H + 1.2], [x + d + 1.4, y, H + 1.2 + h], C.st, i); b.tri([x + d + 1.8, y + 1.8, H + 1.2], [x + d - 1.8, y - 1.6, H + 1.2], [x + d + 1.4, y, H + 1.2 + h], C.wh, i); }); },
  cabana(b, x, y, i) { [[-2.8, 0], [2.6, 0.8], [0, -2.4]].forEach(([dx, dy]) => { b.cone(x + dx, y + dy, H, 8, 1.7, 1.7, 2.2, C.st, i); b.cone(x + dx, y + dy, H + 2.2, 8, 2.5, 0, 2.8, C.sn, i); }); },
  farol(b, x, y, i) { for (let k = 0; k < 4; k++) b.cone(x, y, H + k * 2.6, 9, 1.9 - k * 0.25, 1.65 - k * 0.25, 2.6, k % 2 ? C.wh : C.rd, i); b.cone(x, y, H + 10.4, 8, 1.1, 1.1, 1.6, C.gd, i); b.cone(x, y, H + 12, 8, 1.5, 0, 1.6, C.dk, i); }
};

// ---------- texturas do relevo e do mar ----------
function bake(MAP, s) {
  sd = 11; LAT = lattice(LN);
  const W = MAP.W, Hh = MAP.H, w = Math.round(W * s), h = Math.round(Hh * s), paths = MAP.terr.map(t => new Path2D(t.d));
  const draw = (k, f) => { const c = cvs(Math.round(W * k), Math.round(Hh * k)), g = c.getContext('2d', { willReadFrequently: true }); g.scale(c.width / W, c.height / Hh); g.lineJoin = 'round'; f(g); return c; };
  const land = alphaOf(draw(s, g => { paths.forEach(p => g.fill(p)); }));
  const bev = alphaOf(draw(s, g => { paths.forEach(p => g.fill(p)); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 1.1; paths.forEach(p => g.stroke(p)); }));
  const D = MAP.decor, RK = Object.keys(MAP.cont);
  // qual região em cada ponto (para o filete colorido na borda da região)
  const rgd = draw(s, g => { MAP.terr.forEach((t, i) => { g.fillStyle = g.strokeStyle = `rgb(${(RK.indexOf(t.cont) + 1) * 20},0,0)`; g.lineWidth = 0.5; g.fill(paths[i]); }); }).getContext('2d').getImageData(0, 0, w, h).data, reg = new Uint8Array(w * h); for (let i = 0; i < reg.length; i++) reg[i] = rgd[i * 4 + 3] > 80 ? Math.round(rgd[i * 4] / 20) : 0;
  const rr = Math.max(1, Math.round(2 * s)), rd = Math.max(1, Math.round(1.4 * s)), NB = [rr, -rr, rr * w, -rr * w, rd * w + rd, rd * w - rd, -rd * w + rd, -rd * w - rd];
  // onde há serra o chão é mais enrugado
  const mw = alphaOf(draw(s, g => { const q = draw(0.25, g2 => { D.m.forEach(([x, y, z]) => { const r = 13 * z, G = g2.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, 'rgba(0,0,0,.6)'); G.addColorStop(1, 'rgba(0,0,0,0)'); g2.fillStyle = G; g2.fillRect(x - r, y - r, r * 2, r * 2); }); }); g.imageSmoothingEnabled = true; g.drawImage(q, 0, 0, W, Hh); }));
  // sombra das serras, árvores e monumentos no chão (a luz vem da esquerda)
  const shd = blur(alphaOf(draw(s, g => {
    const tr = (x, y, r, L) => { g.beginPath(); g.moveTo(x - r * 0.2, y - r * 0.75); g.lineTo(x + L, y + L * 0.16); g.lineTo(x, y + r * 0.8); g.arc(x, y, r * 0.8, Math.PI / 2, Math.PI * 1.5); g.fill(); };
    D.m.forEach(([x, y, z]) => tr(x, y, 5.6 * z, 13 * z)); D.t.forEach(([x, y, z]) => tr(x, y, 1.7 * z, 4.4 * z)); D.l.forEach(([k, x, y]) => tr(x, y, 4.4, 12));
  })), w, h, 0.9 * s);
  const b1 = blur(bev, w, h, 0.9 * s), b2 = blur(bev, w, h, 2.6 * s), hg = new Float32Array(w * h), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (land[i] < 0.02 && b1[i] < 0.02) continue; const X = x / s, Y = y / s;
    let n = 0; if (b2[i] > 0.05) { n = vnoise(X * 0.09, Y * 0.09) * 1.6 + vnoise(X * 0.21 + 9, Y * 0.21) * 0.9 + vnoise(X * 0.5, Y * 0.5 + 5) * 0.42; const m = mw[i]; if (m > 0.02) n += (1 - Math.abs(vnoise(X * 0.3 + 3, Y * 0.3) * 2 - 1)) * 3.2 * m + vnoise(X * 0.8, Y * 0.8) * 1.1 * m; }
    hg[i] = b1[i] * 0.9 + b2[i] * 2.4 + n * b2[i];
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = i * 4; if (land[i] < 0.004) { out[j] = 118; out[j + 1] = 255; out[j + 3] = 255; continue; }
    const dx = (hg[y * w + Math.min(w - 1, x + 1)] - hg[y * w + Math.max(0, x - 1)]) * 0.5 * s, dy = (hg[Math.min(h - 1, y + 1) * w + x] - hg[Math.max(0, y - 1) * w + x]) * 0.5 * s;
    const l = 1 / Math.sqrt(dx * dx * 1.2 + dy * dy * 1.2 + 1), d = (-dx * 1.1 * SUN[0] + dy * 1.1 * SUN[1] * 3 + SUN[2]) * l; // reforça um pouco o norte/sul para a borda aparecer
    out[j] = clamp((0.36 + 0.86 * Math.max(0, d)) * (1 - 0.42 * shd[i]) * 127, 0, 255); out[j + 1] = clamp((0.97 - b2[i]) * 1.7 * 255, 0, 255); let ed = 0; const me = reg[i]; for (let k = 0; k < 8; k++) if (reg[i + NB[k]] !== me) ed++; out[j + 2] = Math.min(255, ed * 52); out[j + 3] = 255;
  }
  // biomas
  const bio = draw(0.75, g => { const col = k => hex(BIOC[k]).map(v => Math.round(v * 255)).join(','); g.fillStyle = BIOC.base; g.fillRect(0, 0, W, Hh); D.b.forEach(([k, x, y, rx, ry]) => { g.save(); g.translate(x, y); g.scale(rx, ry); const G = g.createRadialGradient(0, 0, 0.15, 0, 0, 1); G.addColorStop(0, `rgba(${col(k)},.95)`); G.addColorStop(0.6, `rgba(${col(k)},.6)`); G.addColorStop(1, `rgba(${col(k)},0)`); g.fillStyle = G; g.fillRect(-1, -1, 2, 2); g.restore(); }); });
  // mar: R perto da costa · G faixa da espuma · B sombra da terra na água
  const q = 0.75, m0 = alphaOf(draw(q, g => { paths.forEach(p => g.fill(p)); })), mwid = Math.round(W * q), mh = Math.round(Hh * q), far = blur(m0, mwid, mh, 11 * q), nr = blur(m0, mwid, mh, 2.6 * q), sm = blur(m0, mwid, mh, 1.6 * q), sea = new Uint8Array(mwid * mh * 4), ox = Math.round(6 * q), oy = Math.round(2 * q);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mwid; x++) { const i = y * mwid + x; sea[i * 4] = clamp(far[i] * 1.9, 0, 1) * 255; sea[i * 4 + 1] = nr[i] * 255; sea[i * 4 + 2] = sm[Math.max(0, y - oy) * mwid + Math.max(0, x - ox)] * 255; sea[i * 4 + 3] = 255; }
  return { land: [out, w, h], bio, sea: [sea, mwid, mh] };
}
function waveTile() { // ondinhas que se repetem sem emenda: RG = inclinação, B = altura
  const n = 256, a = new Float32Array(n * n), L = lattice(LN), at = (x, y, f) => { const u = x / n * f, v = y / n * f, xi = Math.floor(u), yi = Math.floor(v); let fx = u - xi, fy = v - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const g = (p, q) => L[((q % f + f) % f) * LN + ((p % f + f) % f)]; return mix(mix(g(xi, yi), g(xi + 1, yi), fx), mix(g(xi, yi + 1), g(xi + 1, yi + 1), fx), fy); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[y * n + x] = at(x, y, 8) * 0.5 + at(x, y, 16) * 0.28 + at(x, y, 32) * 0.15 + at(x, y, 64) * 0.07;
  const o = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, dx = a[y * n + (x + 1) % n] - a[y * n + (x + n - 1) % n], dy = a[((y + 1) % n) * n + x] - a[((y + n - 1) % n) * n + x]; o[i * 4] = clamp(0.5 - dx * 5, 0, 1) * 255; o[i * 4 + 1] = clamp(0.5 + dy * 5, 0, 1) * 255; o[i * 4 + 2] = a[i] * 255; o[i * 4 + 3] = 255; }
  const t = dataTex(o, n, n, 1); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}

const parse = d => d.split('Z').filter(s => s.trim()).map(r => r.replace('M', '').split('L').map(p => p.trim().split(/\s+/).map(Number)));
const VS_T = n => `uniform vec4 uT[${n}]; uniform vec2 uS[${n}]; attribute float tid;`;

export class War3D {
  // v: a WarView (dela saem a cor de cada território, o que está escolhido e o enquadramento)
  constructor(v, canvas, MAP, o = {}) {
    this.v = v; this.canvas = canvas; this.MAP = MAP; this.n = MAP.terr.length; this.onLost = o.onLost; this.dead = false;
    const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
    this.Q = phone ? { s: 1.25, px: 1.75, fps: 24, clouds: 4, aniso: 2 } : { s: 2, px: 2, fps: 36, clouds: 7, aniso: 8 };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.Q.fps = 0;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' });
    r.setClearColor(0, 0); r.autoClear = true;
    this.lost = e => { e.preventDefault(); this.dispose(); if (this.onLost) this.onLost(); }; canvas.addEventListener('webglcontextlost', this.lost);
    this.scene = new T.Scene(); this.cam = new T.Camera(); this.cam.matrixAutoUpdate = false;
    this.cur = MAP.terr.map(() => ({ c: [0.36, 0.38, 0.41], z: 0, b: 1, g: 0, hop: 0, own: null })); this.tick = this.tick.bind(this);
    this.U = { uT: { value: MAP.terr.map(() => new T.Vector4(0.4, 0.4, 0.4, 0)) }, uS: { value: MAP.terr.map(() => new T.Vector2(1, 0)) }, wh: { value: new T.Vector2(MAP.W, MAP.H) }, sun: { value: new T.Vector3(...SUN) }, t: { value: 0 } };
    const b0 = performance.now(); this.build(o.palette); this.t0 = performance.now(); this.ms = Math.round(this.t0 - b0); this.time = 0; this.move(16); this.last = 0; this.wave = 0; this.slow = 0; this.dirty = true;
    this.raf = requestAnimationFrame(this.tick);
  }

  mesh(geo, vs, fs, uniforms, extra = {}) { const m = new T.Mesh(geo, new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...this.U, ...uniforms }, side: T.DoubleSide, ...extra })); m.frustumCulled = false; this.scene.add(m); return m; }

  build(pal) {
    const MAP = this.MAP, W = MAP.W, Hh = MAP.H, B = bake(MAP, this.Q.s), N = this.n, D = MAP.decor;
    const tL = dataTex(...B.land, this.Q.aniso), tB = new T.CanvasTexture(B.bio); tB.flipY = false; tB.generateMipmaps = false; tB.minFilter = T.LinearFilter; const tS = dataTex(...B.sea, 1), tN = waveTile();
    this.tex = [tL, tB, tS, tN];
    // topo da terra
    const RC = MAP.terr.map(t => hex(MAP.cont[t.cont].color)), P = [], TI = [], CR = [], wall = new Bag2(); let up = [], ix = [];
    MAP.terr.forEach((t, i) => parse(t.d).forEach(r => {
      if (r.length < 3) return; let a = 0; for (let k = 0; k < r.length; k++) { const p = r[k], q = r[(k + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } if (Math.abs(a) < 0.6) return;
      const base = P.length / 3; r.forEach(p => { P.push(p[0], -p[1], H); TI.push(i); CR.push(...RC[i]); });
      T.ShapeUtils.triangulateShape(r.map(p => new T.Vector2(p[0], -p[1])), []).forEach(f => ix.push(base + f[0], base + f[1], base + f[2]));
      const sg = a > 0 ? 1 : -1; for (let k = 0; k < r.length; k++) { const p = r[k], q = r[(k + 1) % r.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (l < 0.01) continue; const nx = dy / l * sg, ny = -dx / l * sg; if (ny > 0.03) wall.add(p, q, nx, -ny, i); } // só as paredes que olham para quem joga (sul)
    }));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('tid', new T.BufferAttribute(new Float32Array(TI), 1)); g.setAttribute('reg', new T.BufferAttribute(new Float32Array(CR), 3)); g.setIndex(ix);
    this.mesh(g, `${VS_T(N)} attribute vec3 reg; varying vec3 vC, vR; varying vec2 vP, vS; void main(){ int k=int(tid+.5); vR=reg; vC=uT[k].rgb; vS=uS[k]; vec3 p=position; vP=vec2(p.x,-p.y); p.z+=uT[k].a; gl_Position=projectionMatrix*vec4(p,1.); }`,
      `uniform sampler2D tL,tB; uniform vec2 wh; varying vec3 vC, vR; varying vec2 vP, vS;
      void main(){ vec2 uv=vP/wh; vec4 L=texture2D(tL,uv); vec3 b=texture2D(tB,uv).rgb; float bl=dot(b,vec3(.33));
        vec3 inn=mix(vC*(.46+.92*bl), b, .34); vec3 c=mix(inn, vC*1.06, clamp(L.g,0.,1.)*.8); c=mix(c,mix(vR,vec3(1.),.10)*1.12,smoothstep(.10,.6,L.b)*.96); c*=L.r*2.; c+=vec3(.05)*smoothstep(.55,.9,L.r);
        float g=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(g),vS.y)*vS.x; gl_FragColor=vec4(c,1.); }`, { tL: { value: tL }, tB: { value: tB } });
    this.mesh(wall.geo(), `${VS_T(N)} attribute vec3 nv; uniform vec3 sun; varying vec3 vC; varying float vL, vV; void main(){ int k=int(tid+.5); vC=uT[k].rgb*uS[k].x; vec3 p=position; vV=nv.z; vL=.62+.5*max(0.,dot(vec3(nv.xy,0.),sun)); if(p.z>0.) p.z+=uT[k].a; gl_Position=projectionMatrix*vec4(p,1.); }`,
      `varying vec3 vC; varying float vL, vV; void main(){ vec3 e=vec3(.45,.33,.22); vec3 c=mix(e,vC*.62,.52)*vL*(.62+.5*vV); c=mix(c,vC*1.12,smoothstep(.8,.96,vV)*.7); c*=1.-.35*(1.-smoothstep(0.,.18,vV)); gl_FragColor=vec4(c,1.); }`, {});
    // mar
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, W, 0, 0, W, -Hh, 0, 0, -Hh, 0]), 3)); sg.setIndex([0, 2, 1, 0, 3, 2]);
    const pc = (SEA[pal] || SEA.classico).map(h => ({ value: new T.Vector3(...hex(h)) }));
    this.sea = this.mesh(sg, `varying vec2 vP; void main(){ vP=vec2(position.x,-position.y); gl_Position=projectionMatrix*vec4(position,1.); }`,
      `uniform sampler2D tS,tN; uniform vec2 wh; uniform vec3 cD,cM,cS,cF,sun; uniform float t; varying vec2 vP;
      void main(){ vec4 s=texture2D(tS,vP/wh); vec3 a=texture2D(tN,vP/150.+vec2(t*.008,t*.005)).rgb, b=texture2D(tN,vP.yx/97.+vec2(-t*.007,t*.009)).rgb, g=texture2D(tN,vP/430.+vec2(t*.0012,0.)).rgb;
        float near=clamp(s.r+(g.b-.5)*.35,0.,1.); vec3 c=mix(cD,cM,smoothstep(.0,.42,near)+(g.b-.45)*.5); c=mix(c,cS,smoothstep(.38,1.,near)*.8);
        vec2 n=(a.rg+b.rg-1.); vec3 N=normalize(vec3(n*.95,1.)); float d=dot(N,sun); c*=.52+.64*d; float sp=pow(max(dot(N,normalize(sun+vec3(0.,-.584,.812))),0.),70.); c+=cF*sp*.11;
        float f=s.g+(a.b-.5)*.16; float w=.5+.5*sin(f*30.-t*1.3+a.b*6.); c=mix(c,cF,smoothstep(.10,.34,f)*(.30+.42*w)*.75);
        c*=1.-.42*s.b*(1.-smoothstep(.55,.9,s.g)*.0); vec2 e=min(vP,wh-vP); c*=.72+.28*smoothstep(0.,26.,min(e.x,e.y)); gl_FragColor=vec4(c,1.); }`,
      { tS: { value: tS }, tN: { value: tN }, cD: pc[0], cM: pc[1], cS: pc[2], cF: pc[3] });
    // serras, árvores e monumentos: tudo numa malha só
    const bg = B.bio.getContext('2d', { willReadFrequently: true }), bw = B.bio.width, bd = bg.getImageData(0, 0, bw, B.bio.height).data, bioAt = (x, y) => { const i = (Math.min(B.bio.height - 1, Math.round(y * B.bio.height / Hh)) * bw + Math.min(bw - 1, Math.round(x * bw / W))) * 4; return [bd[i] / 255, bd[i + 1] / 255, bd[i + 2] / 255]; };
    const b = new Bag(), rock = hex('#8b8478'), rock2 = hex('#6d675e'), snow = hex('#f6f9fd'); sd = 77;
    D.m.forEach(([x, y, z, i]) => {
      const n = 7, r = 6.2 * z, hh = 17 * z * (0.9 + rnd() * 0.25), by = bioAt(x, y), cold = by[2] > 0.72 || z > 0.85, c0 = mix3(rock2, by, 0.4), c1 = mix3(rock, by, 0.22), rot = rnd() * 6, A = [], M = [], px = x + (rnd() - 0.5) * 1.6 * z, py = -y + (rnd() - 0.5) * z, k0 = 0.52;
      for (let k = 0; k < n; k++) { const a = rot + k / n * 6.2832, q = r * (0.82 + rnd() * 0.36), m = r * k0 * (0.7 + rnd() * 0.5); A.push([x + Math.cos(a) * q, -y + Math.sin(a) * q * 0.8, H - 0.3]); M.push([mix(x, px, 0.6) + Math.cos(a) * m, mix(-y, py, 0.6) + Math.sin(a) * m * 0.8, H + hh * (0.45 + rnd() * 0.16)]); }
      for (let k = 0; k < n; k++) { const q = (k + 1) % n; b.quad(A[k], A[q], M[q], M[k], k % 2 ? c0 : mix3(c0, c1, 0.6), i); b.tri(M[k], M[q], [px, py, H + hh], cold ? snow : c1, i); }
    });
    const pin = [hex('#2c5a3b'), hex('#386b45')], lf = [hex('#3c7a34'), hex('#55933f'), hex('#2f6a33')];
    D.t.forEach(([x, y, z, k, i]) => { z *= 1.28;
      if (k === 0) { const c = pin[rnd() < 0.5 ? 0 : 1], sn = bioAt(x, y)[2] > 0.78 ? mix3(c, snow, 0.35) : c; b.cone(x, -y, H, 5, 1.9 * z, 0.5 * z, 2.6 * z, c, i, rnd() * 6); b.cone(x, -y, H + 2 * z, 5, 1.4 * z, 0, 3.6 * z, sn, i, rnd() * 6); }
      else { const c = lf[Math.floor(rnd() * 3)]; b.cone(x, -y, H, 6, 1.3 * z, 2 * z, 1.6 * z, mix3(c, [0, 0, 0], 0.25), i, rnd() * 6); b.cone(x, -y, H + 1.6 * z, 6, 2 * z, 0.9 * z, 1.8 * z, c, i, rnd() * 6, mix3(c, [1, 1, 0.6], 0.18)); }
    });
    D.l.forEach(([k, x, y, i]) => { if (MARK[k]) MARK[k](b, x, -y, i); });
    const VS_D = `${VS_T(N)} attribute vec3 color; uniform vec3 sun; varying vec3 vC; void main(){ int k=int(max(tid,0.)+.5); vec3 p=(modelMatrix*vec4(position,1.)).xyz; vec3 nn=normalize(mat3(modelMatrix)*normal); float l=.56+.62*max(0.,dot(nn,sun))+.10*max(0.,nn.z)+.08*max(0.,-nn.y); vC=color*l; if(tid>=0.){ vC=mix(vC,uT[k].rgb*l,.14); float g=dot(vC,vec3(.3,.59,.11)); vC=mix(vC,vec3(g),uS[k].y)*mix(1.,uS[k].x,.8); p.z+=uT[k].a; } gl_Position=projectionMatrix*vec4(p,1.); }`, FS_D = `varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }`;
    this.mesh(b.geo(), VS_D, FS_D, {});
    // barquinhos
    this.boats = D.r.map((lane, k) => { const q = new Bag(), sail = [C.wh, C.rd, C.gd, C.gl, C.st][k % 5]; q.quad([-5, -1.6, 2.6], [5, -1.6, 2.6], [3.4, 0, 0], [-3.4, 0, 0], C.wd, -1); q.quad([5, 1.6, 2.6], [-5, 1.6, 2.6], [-3.4, 0, 0], [3.4, 0, 0], C.wd, -1); q.quad([-5, 1.6, 2.6], [5, 1.6, 2.6], [5, -1.6, 2.6], [-5, -1.6, 2.6], C.br, -1); q.box(0, 0, 2.6, 0.5, 0.5, 11, C.wd, -1); q.tri([0.4, 0, 4], [5.4, 0, 4], [0.4, 0, 13.4], sail, -1); q.tri([-0.4, 0, 4], [-4, 0, 4], [-0.4, 0, 11.4], mix3(sail, [0, 0, 0], 0.12), -1);
      const m = this.mesh(q.geo(), VS_D, FS_D, {}); m.matrixAutoUpdate = false; return { m, lane, u: rnd(), sp: 0.006 + rnd() * 0.004 }; });
    // moldura de madeira com filete de latão
    const f = new Bag(), wd = hex('#5a3319'), wd2 = hex('#7a4a26'), brs = hex('#d8a94a'), prof = [[14, -3, wd], [13.4, 8, wd], [12.4, 9.4, wd2], [11.4, 9.8, brs], [10.2, 9.8, wd2], [4, 9.8, wd2], [2.8, 9.8, brs], [1.6, 9, wd], [0.4, 6, wd], [-0.6, -1, wd]], ring = d => [[-d, d], [W + d, d], [W + d, -Hh - d], [-d, -Hh - d]];
    for (let k = 1; k < prof.length; k++) { const a = ring(prof[k - 1][0]), c = ring(prof[k][0]); for (let e = 0; e < 4; e++) { const g2 = (e + 1) % 4; f.quad([...a[g2], prof[k - 1][1]], [...a[e], prof[k - 1][1]], [...c[e], prof[k][1]], [...c[g2], prof[k][1]], prof[k][2], -1); } }
    [[-7, 7], [W + 7, 7], [W + 7, -Hh - 7], [-7, -Hh - 7]].forEach(([x, y]) => { f.cone(x, y, 9.6, 10, 6.4, 5.6, 1.4, brs, -1, 0.4); f.dome(x, y, 11, 10, 3.2, 2.6, hex('#f0cd7a'), -1); });
    this.mesh(f.geo(), `attribute vec3 color; uniform vec3 sun; attribute float tid; varying vec3 vC; varying vec2 vP; varying float vN; void main(){ vP=vec2(position.x,-position.y); vN=color.g>.6?0.:1.; vC=color*(.5+.72*max(0.,dot(normal,sun))+.06*max(0.,-normal.y)); gl_Position=projectionMatrix*vec4(position,1.); }`,
      `uniform sampler2D tN; uniform vec2 wh; varying vec3 vC; varying vec2 vP; varying float vN; void main(){ bool h=vP.y<0.||vP.y>wh.y; vec2 q=h?vP:vP.yx; float g=texture2D(tN,vec2(q.x/420.,q.y/26.)).b*.6+texture2D(tN,vec2(q.x/90.,q.y/9.)).b*.4; gl_FragColor=vec4(vC*mix(1.,.72+.56*g,vN),1.); }`, { tN: { value: tN } });
    // nuvens (só passeiam por cima; transparentes o bastante para não esconder a cor)
    const cc = cvs(128, 64), cg = cc.getContext('2d'); sd = 5; for (let k = 0; k < 26; k++) { const x = 24 + rnd() * 80, y = 22 + rnd() * 22, r = 9 + rnd() * 14, G = cg.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, 'rgba(255,255,255,.30)'); G.addColorStop(1, 'rgba(255,255,255,0)'); cg.fillStyle = G; cg.fillRect(0, 0, 128, 64); }
    const ct = new T.CanvasTexture(cc); this.tex.push(ct); this.clouds = [];
    for (let k = 0; k < this.Q.clouds; k++) { const w = 90 + rnd() * 80, h = w * 0.45, y = 105 + (k + rnd() * 0.6) / this.Q.clouds * (Hh - 130), cg2 = new T.BufferGeometry(); cg2.setAttribute('position', new T.BufferAttribute(new Float32Array([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0]), 3)); cg2.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); cg2.setIndex([0, 1, 2, 0, 2, 3]);
      const vs = `varying vec2 vU; varying float vX; uniform vec3 off; void main(){ vU=uv; vec3 p=position+off; vX=p.x; gl_Position=projectionMatrix*vec4(p,1.); }`, fs = `uniform sampler2D tC; uniform vec3 col; uniform float op; uniform vec2 wh; varying vec2 vU; varying float vX; void main(){ float a=texture2D(tC,vU).a*op*smoothstep(0.,60.,vX)*smoothstep(0.,60.,wh.x-vX); gl_FragColor=vec4(col,a); }`, ex = { transparent: true, depthWrite: false, depthTest: false };
      const off = { value: new T.Vector3() }, of2 = { value: new T.Vector3() }; const s = this.mesh(cg2, vs, fs, { tC: { value: ct }, col: { value: new T.Vector3(0.02, 0.04, 0.08) }, op: { value: 0.30 }, off: of2 }, ex), m = this.mesh(cg2, vs, fs, { tC: { value: ct }, col: { value: new T.Vector3(1, 1, 1) }, op: { value: 0.42 }, off }, ex); s.renderOrder = 5; m.renderOrder = 6; this.clouds.push({ off, of2, x: rnd() * (W + 200) - 100, y, sp: 1.6 + rnd() * 1.6 }); }
  }

  // ---------- enquadramento: o mesmo retângulo (viewBox) do SVG ----------
  setView(vb, w, h) {
    const k = `${vb.x.toFixed(2)}|${vb.y.toFixed(2)}|${vb.w.toFixed(2)}|${vb.h.toFixed(2)}|${w}|${h}`; if (k === this.vk || this.dead) return; this.vk = k; this.dirty = true;
    if (w !== this.cw || h !== this.ch) { this.cw = w; this.ch = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.Q.px)); this.r.setSize(w, h, false); }
    const sx = 2 / vb.w, sy = 2 / vb.h, d0 = -K * 400 - 60, d1 = K * (this.MAP.H + 400) + 160, dz = 2 / (d1 - d0); // linhas da matriz: tela x · tela y (altura sobe K) · profundidade (z − K·y)
    this.cam.projectionMatrix.set(sx, 0, 0, -1 - vb.x * sx, 0, sy, K * sy, 1 + vb.y * sy - H * K * sy, 0, K * dz, -dz, 1 + d0 * dz, 0, 0, 0, 1);
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
  }

  // cor, altura e brilho de cada território saem do que a tela 2D já marcou (escolhido, alvo, apagado…)
  sync(dt) {
    const v = this.v, e = 1 - Math.exp(-dt / 130), ez = 1 - Math.exp(-dt / 90); let ch = false;
    for (let i = 0; i < this.n; i++) {
      const s = this.cur[i], own = v.hold && v.hold[i] != null ? v.hold[i] : v.dOwn[i], hx = own >= 0 ? v.color(own) : '#6a6e78', cl = v.paths[i].classList; if (hx !== s.hx) { if (s.hx) s.hop = 1; s.hx = hx; s.to = hex(hx); }
      const sel = cl.contains('sel') || cl.contains('dst'), tgt = cl.contains('tgt'), hov = cl.contains('hov'), dim = cl.contains('dim'), act = cl.contains('act');
      if (s.hop > 0) s.hop = Math.max(0, s.hop - dt / 620);
      const z = (sel ? 5 : tgt ? 2.6 : hov ? 2 : 0) + Math.sin(s.hop * Math.PI) * 7, pu = act || tgt ? 0.09 * (1 + Math.sin(this.time * 4)) : 0, bt = (dim ? 0.5 : sel ? 1.28 : hov ? 1.16 : cl.contains('nb') ? 1.08 : 1) + pu + s.hop * 0.35, gt = dim ? 0.8 : 0;
      const a = s.c, o0 = a[0] + a[1] * 3 + a[2] * 7 + s.z * 11 + s.b * 13 + s.g * 17; for (let k = 0; k < 3; k++) a[k] += (s.to[k] - a[k]) * e; s.z += (z - s.z) * ez; s.b += (bt - s.b) * ez; s.g += (gt - s.g) * ez;
      if (Math.abs(a[0] + a[1] * 3 + a[2] * 7 + s.z * 11 + s.b * 13 + s.g * 17 - o0) > 0.0008) { ch = true; this.U.uT.value[i].set(a[0], a[1], a[2], s.z); this.U.uS.value[i].set(s.b, s.g); }
      const y = Math.round(s.z * K * 10) / 10; if (y !== s.y) { s.y = y; const tr = y ? `translate(0 ${-y})` : ''; if (tr) v.paths[i].setAttribute('transform', tr); else v.paths[i].removeAttribute('transform'); v.badges[i].inner.setAttribute('transform', tr); }
    }
    return ch;
  }

  tick(now) {
    if (this.dead) return; if (!this.canvas.isConnected) { this.dispose(); return; } this.raf = requestAnimationFrame(this.tick); if (document.hidden || !this.cw) return;
    const dt = Math.min(100, now - (this.last || now)); this.last = now; this.time = (now - this.t0) / 1000; if (this.sync(dt)) this.dirty = true;
    if (this.Q.fps && now - this.wave >= 1000 / this.Q.fps - 3) { this.move(now - this.wave); this.wave = now; this.dirty = true; }
    if (!this.dirty) return; this.dirty = false; this.U.t.value = this.time; this.r.render(this.scene, this.cam); this.frames = (this.frames || 0) + 1;
    // aparelho fraco: baixa a nitidez e, se ainda pesar, deixa o mar parado (o mapa continua em 3D)
    if (dt > 48) this.slow += 1; else if (this.slow > 0) this.slow -= 0.5; if (this.slow > 28 && this.frames > 40) { this.slow = 0; this.frames = 0; if (this.Q.px > 1) this.Q.px = 1; else if (this.Q.fps > 12) this.Q.fps = 12; else this.Q.fps = 0; this.cw = 0; const k = this.vk; this.vk = ''; if (k) this.v.applyVB(); }
  }

  move(ms) {
    const dt = Math.min(200, ms) / 1000, m4 = this._m || (this._m = new T.Matrix4());
    this.boats.forEach((b, k) => { b.u = (b.u + b.sp * dt) % 1; const L = b.lane, n = L.length, p = b.u * n, i = Math.floor(p), f = p - i, q = j => L[(j + n) % n], cr = (a, b2, c, d) => 0.5 * (2 * b2 + (c - a) * f + (2 * a - 5 * b2 + 4 * c - d) * f * f + (3 * b2 - a - 3 * c + d) * f * f * f), x = cr(q(i - 1)[0], q(i)[0], q(i + 1)[0], q(i + 2)[0]), y = cr(q(i - 1)[1], q(i)[1], q(i + 1)[1], q(i + 2)[1]), dir = q(i + 1)[0] >= q(i)[0] ? 1 : -1; b.d = b.d == null ? dir : b.d + (dir - b.d) * Math.min(1, dt * 1.5); const r = Math.sin(this.time * 1.7 + k) * 0.07, sc = 1.25; m4.set(sc * (Math.abs(b.d) < 0.15 ? 0.15 : b.d), 0, -r * sc, x, 0, sc, 0, -y, r * sc, 0, sc, Math.sin(this.time * 1.3 + k * 2) * 0.5, 0, 0, 0, 1); b.m.matrixWorld.copy(m4); b.m.matrix.copy(m4); });
    this.clouds.forEach(c => { c.x += c.sp * dt; if (c.x > this.MAP.W + 90) c.x = -90; c.off.value.set(c.x, -c.y, 58); c.of2.value.set(c.x + 22, -c.y - 6, H); });
  }

  palette(p) { const c = SEA[p] || SEA.classico; ['cD', 'cM', 'cS', 'cF'].forEach((k, i) => this.sea.material.uniforms[k].value.set(...hex(c[i]))); this.dirty = true; }
  dispose() { if (this.dead) return; this.dead = true; cancelAnimationFrame(this.raf); this.canvas.removeEventListener('webglcontextlost', this.lost); this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.tex.forEach(t => t.dispose()); try { this.r.dispose(); this.r.forceContextLoss(); } catch { /* */ } if (this.v.paths) this.v.paths.forEach((p, i) => { p.removeAttribute('transform'); this.v.badges[i].inner.removeAttribute('transform'); }); }
}
export { Bag, hex, mix3, cvs }; // usados também no tabuleiro 3D do Magnata
class Bag2 { // paredes: nv = normal (x,y) + 0 embaixo / 1 em cima
  constructor() { this.p = []; this.q = []; this.t = []; this.i = []; }
  add(a, b, nx, ny, tid) { const o = this.t.length; this.p.push(a[0], -a[1], -2, b[0], -b[1], -2, b[0], -b[1], H, a[0], -a[1], H); for (let k = 0; k < 4; k++) { this.q.push(nx, ny, k < 2 ? 0 : 1); this.t.push(tid); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('nv', new T.BufferAttribute(new Float32Array(this.q), 3)); g.setAttribute('tid', new T.BufferAttribute(new Float32Array(this.t), 1)); g.setIndex(this.i); return g; }
}
