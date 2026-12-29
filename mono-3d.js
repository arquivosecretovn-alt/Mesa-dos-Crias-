// Magnata em 3D (three.js): o centro do tabuleiro é uma maquete da cidade que cresce com a partida. Cada imóvel tem um lote
// ao lado da casa dele: vazio com placa → prédio com a bandeira do dono → mais alto a cada casa → marco da cidade no hotel.
// A tela fica ENTRE as casas (que continuam em HTML, com texto nítido) e o que fica no meio (dados, cartas, roleta).
// Projeção "de maquete": o chão não inclina nem distorce; só o que tem altura sobe (K) e puxa para a esquerda (KX).
// Tudo é gerado no aparelho, sem baixar imagem. Sem WebGL, o tabuleiro continua em 2D.
import * as T from './fut-three.js';
import { Bag, hex, mix3, cvs } from './war-3d.js';

const K = 0.72, KX = -0.24, NL = 48;
const SUN = [-0.42, -0.36, 0.83];
let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
const pick = a => a[Math.floor(rnd() * a.length)];
const C = Object.fromEntries(Object.entries({
  wh: '#f3f1ea', cr: '#e8dcc2', gy: '#9aa3ae', dk: '#4a5160', st: '#c9c4b8', wd: '#8a5a34', wd2: '#6d4526', br: '#b5603c', rf: '#d0693a', rd: '#d2453b', gr: '#4f9a45', gr2: '#3b7a38', gl: '#6fb2dd', gl2: '#4d86c4', tl: '#3fb0a5',
  gd: '#f0c04a', bk: '#2b2f38', ye: '#f6cf3c', pk: '#ee6fa8', pu: '#8d5fd8', or: '#f0893a', bl: '#3f7fd8', sn: '#e6cf9c', win: '#2f4a68', win2: '#3d5f80'
}).map(([k, v]) => [k, hex(v)]));

// peças com "luz" (em): 0 = parede · 0,01 = janela apagada · até 1,2 = janela acesa à noite · 2 ou mais = luminoso que pisca
class City extends Bag {
  constructor() { super(); this.e = []; this.em = 0; }
  tri(a, b, c, col, t) { super.tri(a, b, c, col, t); this.e.push(this.em, this.em, this.em); }
  lit(em, f) { const o = this.em; this.em = em; f(); this.em = o; }
  gable(x, y, z, w, d, h, col, i) { const a = x - w / 2, b = x + w / 2, s = y - d / 2, n = y + d / 2; this.quad([a, s, z], [b, s, z], [b, y, z + h], [a, y, z + h], col, i); this.quad([b, n, z], [a, n, z], [a, y, z + h], [b, y, z + h], col, i); this.tri([b, s, z], [b, n, z], [b, y, z + h], mix3(col, C.wh, 0.4), i); }
  // janelas nas duas faces que aparecem (frente e lado direito)
  wins(x, y, z, w, d, h, nx, nz, i, o = {}) {
    const cw = w / nx, ch = h / nz, k = o.k || 0.56, kh = o.kh || 0.58, nd = Math.max(1, Math.round(nx * d / w)), cd = d / nd, on = o.on == null ? 0.62 : o.on, col = o.col || C.win, Y = y - d / 2 - 0.08, X = x + w / 2 + 0.08;
    const one = (f) => { this.em = rnd() < on ? 0.72 + rnd() * 0.45 : 0.01; f(rnd() < 0.5 ? col : mix3(col, C.wh, 0.12)); this.em = 0; };
    for (let r = 0; r < nz; r++) { const z0 = z + ch * (r + (1 - kh) / 2), z1 = z0 + ch * kh; for (let q = 0; q < nx; q++) { const x0 = x - w / 2 + cw * (q + (1 - k) / 2), x1 = x0 + cw * k; one(c => this.quad([x0, Y, z0], [x1, Y, z0], [x1, Y, z1], [x0, Y, z1], c, i)); } for (let q = 0; q < nd; q++) { const y0 = y - d / 2 + cd * (q + (1 - k) / 2), y1 = y0 + cd * k; one(c => this.quad([X, y0, z0], [X, y1, z0], [X, y1, z1], [X, y0, z1], c, i)); } }
  }
  tower(x, y, z, w, d, h, col, i, nx, nz, o = {}) { this.box(x, y, z, w, d, h, col, i, o.top || mix3(col, C.gy, 0.45)); if (nz > 0) this.wins(x, y, z + (o.z0 || 0), w, d, h - (o.z0 || 0), nx, nz, i, o); }
  tree(x, y, s, i = -1) { const c = pick([C.gr, C.gr2, mix3(C.gr, C.ye, 0.2)]); this.cone(x, y, 0, 5, 0.09 * s, 0.07 * s, 0.32 * s, C.wd2, i); this.cone(x, y, 0.26 * s, 7, 0.2 * s, 0.34 * s, 0.24 * s, mix3(c, [0, 0, 0], 0.2), i, rnd() * 3); this.cone(x, y, 0.5 * s, 7, 0.34 * s, 0.12 * s, 0.34 * s, c, i, rnd() * 3, mix3(c, C.ye, 0.25)); }
  palm(x, y, s, i = -1) { this.cone(x, y, 0, 5, 0.06 * s, 0.045 * s, 0.85 * s, C.wd, i); for (let k = 0; k < 6; k++) { const a = k * 1.047 + 0.3, ca = Math.cos(a), sa = Math.sin(a), z = 0.85 * s; this.tri([x, y, z + 0.05 * s], [x + ca * 0.3 * s - sa * 0.09 * s, y + sa * 0.3 * s + ca * 0.09 * s, z + 0.08 * s], [x + ca * 0.52 * s, y + sa * 0.52 * s, z - 0.16 * s], C.gr, i); this.tri([x, y, z + 0.05 * s], [x + ca * 0.52 * s, y + sa * 0.52 * s, z - 0.16 * s], [x + ca * 0.3 * s + sa * 0.09 * s, y + sa * 0.3 * s - ca * 0.09 * s, z + 0.08 * s], C.gr2, i); } }
  // casinha branca de telhado verde, de frente (dá para contar) · placa redonda com o H do hotel
  casinha(x, y, z, a, i) {
    const w = a * 0.42, d = a * 0.5, h = a * 0.5, t = a * 0.95, W = C.wh, ol = [0.05, 0.14, 0.09]; const A = [x - w, y - d, z], B = [x + w, y - d, z], c = [x + w, y - d, z + h], e = [x, y - d, z + t], f = [x - w, y - d, z + h];
    const o = a * 0.07; this.lit(0.02, () => { this.quad([x - w - o, y - d + 0.2, z - o], [x + w + o, y - d + 0.2, z - o], [x + w + o, y - d + 0.2, z + h], [x - w - o, y - d + 0.2, z + h], ol, i); });
    this.lit(1.02, () => { this.quad(A, B, c, f, W, i); this.tri(f, c, e, W, i); this.quad([x - w * 0.3, y - d - 0.2, z], [x + w * 0.3, y - d - 0.2, z], [x + w * 0.3, y - d - 0.2, z + h * 0.72], [x - w * 0.3, y - d - 0.2, z + h * 0.72], C.wd, i); });
    const q = a * 0.13, r = a * 0.1, g1 = [0.1, 0.72, 0.36], g2 = [0.05, 0.5, 0.24], y0 = y - d - 0.35, y1 = y + d; this.quad([x + w, y - d, z], [x + w, y1, z], [x + w, y1, z + h], c, C.st, i);
    this.quad([x - w - q, y0, z + h - r], [x, y0, z + t], [x, y1, z + t], [x - w - q, y1, z + h - r], g1, i); this.quad([x, y0, z + t], [x + w + q, y0, z + h - r], [x + w + q, y1, z + h - r], [x, y1, z + t], g2, i);
    this.quad([x - w - q, y0, z + h - r], [x, y0, z + t], [x, y0 - 0.1, z + t + a * 0.13], [x - w - q, y0 - 0.1, z + h - r + a * 0.13], g2, i); this.quad([x, y0, z + t], [x + w + q, y0, z + h - r], [x + w + q, y0 - 0.1, z + h - r + a * 0.13], [x, y0 - 0.1, z + t + a * 0.13], ol, i);
  }
  placaH(x, y, z, r, u, i) {
    this.box(x, y + 0.02 * u, 0, 0.06 * u, 0.05 * u, z, C.gd, i); const n = 20, k = 1 / 0.72, disc = (R, yy, col, em) => this.lit(em, () => { for (let q = 0; q < n; q++) { const a = q / n * 6.2832, b = (q + 1) / n * 6.2832; this.tri([x, yy, z + r * k], [x + Math.cos(a) * R, yy, z + r * k + Math.sin(a) * R * k], [x + Math.cos(b) * R, yy, z + r * k + Math.sin(b) * R * k], col, i); } });
    disc(r * 1.16, y, C.wh, 0.02); disc(r * 1.08, y - 0.3, C.gd, 2.3); disc(r * 0.92, y - 0.6, [0.93, 0.11, 0.14], 2.3); const q = (x0, x1, z0, z1) => this.lit(2.3, () => this.quad([x + x0 * r, y - 0.9, z + r * k + z0 * r * k], [x + x1 * r, y - 0.9, z + r * k + z0 * r * k], [x + x1 * r, y - 0.9, z + r * k + z1 * r * k], [x + x0 * r, y - 0.9, z + r * k + z1 * r * k], C.wh, i)); q(-0.46, -0.2, -0.52, 0.52); q(0.2, 0.46, -0.52, 0.52); q(-0.22, 0.22, -0.13, 0.13);
  }
  geo() { const g = super.geo(); g.setAttribute('em', new T.BufferAttribute(new Float32Array(this.e), 1)); return g; }
}

// ---------- jeito de cada bairro (x, y = centro do lote · w, d = largura e fundo · h = altura do nível · lv 0–5) ----------
const FL = [1, 2, 3, 4, 5, 7]; // andares por nível
const STYLE = [
  // Beira-Rio: casas de madeira sobre estacas
  (b, x, y, w, d, h, lv, i) => { const n = lv < 1 ? 1 : lv < 4 ? 2 : 3; for (let k = 0; k < n; k++) { const ww = w * (n === 1 ? 0.8 : 0.52), xx = x + (n === 1 ? 0 : (k - (n - 1) / 2) * w * (n === 2 ? 0.48 : 0.36)), yy = y + (k % 2 ? d * 0.2 : -d * 0.12), hh = h * (k % 2 ? 0.75 : 0.55), z = h * 0.16, c = [C.or, C.tl, C.ye][k]; [[-1, -1], [1, -1], [1, 1]].forEach(([p, q]) => b.box(xx + p * ww * 0.38, yy + q * d * 0.2, 0, ww * 0.1, ww * 0.1, z, C.wd2, i)); b.box(xx, yy, z, ww, d * 0.55, h * 0.05, C.wd, i); b.tower(xx, yy, z + h * 0.05, ww * 0.84, d * 0.46, hh, c, i, 2, Math.max(1, Math.round(lv / 2))); b.gable(xx, yy, z + h * 0.05 + hh, ww, d * 0.6, h * 0.2, C.wd2, i); } },
  // Cinturão Verde: celeiro, silos e, no topo, o moinho
  (b, x, y, w, d, h, lv, i) => { const hh = h * 0.42; b.tower(x - w * 0.12, y, 0, w * 0.66, d * 0.74, hh, C.rd, i, 2, 1, { col: C.wh, on: 0.4 }); b.gable(x - w * 0.12, y, hh, w * 0.72, d * 0.82, h * 0.26, C.wh, i); for (let k = 0; k < Math.min(3, 1 + Math.floor(lv / 2)); k++) { const sx = x + w * (0.34 + 0.02 * k), sy = y + d * (0.24 - k * 0.3), sh = h * (0.62 + 0.12 * k); b.cone(sx, sy, 0, 8, w * 0.13, w * 0.13, sh, C.gy, i); b.dome(sx, sy, sh, 8, w * 0.13, w * 0.12, C.wh, i, 2); } if (lv === 5) { b.cone(x - w * 0.14, y + d * 0.2, 0, 8, w * 0.2, w * 0.12, h, C.cr, i); for (let k = 0; k < 4; k++) { const a = 0.5 + k * 1.571, ca = Math.cos(a), sa = Math.sin(a), Y = y - d * 0.02, L = w * 0.46, q = (u, v) => [x - w * 0.14 + ca * u - sa * v, Y, h * 0.95 + sa * u + ca * v]; b.quad(q(0, 0), q(L, 0), q(L, w * 0.11), q(0, w * 0.11), C.gd, i); } } },
  // Subúrbio: sobrados de telha e depois o predinho
  (b, x, y, w, d, h, lv, i) => { const hh = h * (lv > 2 ? 0.72 : 0.56), n = FL[lv] > 3 ? 3 : Math.max(1, lv); b.tower(x - w * 0.16, y + d * 0.06, 0, w * 0.6, d * 0.7, hh, lv % 2 ? C.cr : C.wh, i, 2, n); b.gable(x - w * 0.16, y + d * 0.06, hh, w * 0.7, d * 0.84, h * 0.2, C.rf, i); if (lv > 0) { const h2 = hh * (lv > 3 ? 0.8 : 0.5); b.tower(x + w * 0.3, y - d * 0.08, 0, w * 0.34, d * 0.6, h2, C.sn, i, 1, Math.max(1, Math.round(n * 0.7))); b.gable(x + w * 0.3, y - d * 0.08, h2, w * 0.4, d * 0.7, h * 0.14, C.br, i); } if (lv === 5) { b.box(x - w * 0.16, y, hh + h * 0.12, w * 0.09, w * 0.09, h * 0.16, C.dk, i); b.cone(x - w * 0.16, y, hh + h * 0.24, 8, w * 0.17, w * 0.17, h * 0.16, C.gl2, i, 0, C.wh); } },
  // Zona Industrial: galpão dentado e chaminés
  (b, x, y, w, d, h, lv, i) => { const hh = h * 0.36, n = 3; b.tower(x, y, 0, w * 0.92, d * 0.74, hh, C.gy, i, 4, 1, { kh: 0.4 }); for (let k = 0; k < n; k++) { const x0 = x - w * 0.46 + k * w * 0.307, x1 = x0 + w * 0.307, s = y - d * 0.37, e = y + d * 0.37; b.quad([x0, s, hh], [x1, s, hh], [x1, e, hh], [x0, e, hh], C.dk, i); b.tri([x0, s, hh], [x1, s, hh], [x0, s, hh + h * 0.17], C.st, i); b.quad([x1, s, hh], [x1, e, hh], [x0, e, hh + h * 0.17], [x0, s, hh + h * 0.17], C.gl2, i); } for (let k = 0; k < Math.max(1, Math.min(3, lv)); k++) { const cx = x + w * (0.3 - k * 0.28), cy = y + d * 0.2, ch = h * (1 - k * 0.14), r = w * 0.075; for (let q = 0; q < 4; q++) b.cone(cx, cy, ch * q / 4, 8, r * (1.15 - q * 0.08), r * (1.07 - q * 0.08), ch / 4, lv === 5 && q % 2 ? C.wh : C.br, i); } },
  // Morro dos Crias: casinhas coloridas subindo o morro
  (b, x, y, w, d, h, lv, i) => { const cs = [C.or, C.ye, C.tl, C.pk, C.bl, C.br, C.cr], rows = 2 + Math.ceil(lv * 0.8), fh = h / (rows + 0.6); b.cone(x, y + d * 0.08, 0, 9, w * 0.6, w * 0.24, h * 0.62, C.gr2, i, 0.4, C.gr, 0.72); for (let r = 0; r < rows; r++) { const n = Math.max(1, 3 - Math.floor(r * 0.7)), z = r * fh * 0.9, yy = y - d * 0.36 + r * d * 0.17; for (let k = 0; k < n; k++) { const ww = w * 0.3, xx = x + (k - (n - 1) / 2) * w * 0.32 + (r % 2 ? w * 0.06 : 0); b.tower(xx, yy, z, ww, d * 0.36, fh * (0.95 + rnd() * 0.25), pick(cs), i, 2, 1, { kh: 0.46, on: 0.8, top: C.st }); } } if (lv === 5) { b.lit(2.3, () => b.box(x, y + d * 0.3, h * 0.92, w * 0.44, w * 0.06, h * 0.1, C.ye, i)); } },
  // Vila Universitária: tijolinho, colunas e torre do relógio
  (b, x, y, w, d, h, lv, i) => { const hh = h * 0.5; b.tower(x, y + d * 0.06, 0, w * 0.92, d * 0.66, hh, C.br, i, 4, Math.max(1, Math.min(3, lv)), { col: C.cr, on: 0.5 }); for (let k = 0; k < 4; k++) b.box(x + (k - 1.5) * w * 0.13, y - d * 0.36, 0, w * 0.05, w * 0.05, hh * 0.86, C.wh, i); b.box(x, y - d * 0.32, hh * 0.86, w * 0.52, d * 0.2, hh * 0.12, C.wh, i); if (lv < 5) { if (lv > 0) { const th = h * (0.62 + lv * 0.08); b.tower(x + w * 0.26, y + d * 0.1, 0, w * 0.22, d * 0.3, th, C.br, i, 1, 1, { z0: th * 0.72, col: C.wh, on: 1 }); b.cone(x + w * 0.26, y + d * 0.1, th, 4, w * 0.18, 0, h * 0.16, C.tl, i, 0.785); } } else { b.cone(x, y + d * 0.06, hh, 12, w * 0.27, w * 0.27, h * 0.14, C.cr, i); b.dome(x, y + d * 0.06, hh + h * 0.14, 12, w * 0.28, h * 0.26, C.tl, i, 3); b.cone(x, y + d * 0.06, hh + h * 0.4, 6, w * 0.05, 0, h * 0.14, C.gd, i); } },
  // Centro Histórico: igreja barroca com torres e casarões de azulejo
  (b, x, y, w, d, h, lv, i) => { const hh = h * 0.46, bl = hex('#2f6fb5'), cs = [hex('#f5c451'), hex('#f2a7b5'), hex('#a7d3e8')]; const n = lv < 1 ? 2 : 3; for (let k = 0; k < n; k++) { const ww = w * 0.86 / n, xx = x + (k - (n - 1) / 2) * ww, h1 = hh * (lv < 1 ? 0.95 : 0.62 + 0.1 * (k % 2) + lv * 0.05), yy = lv > 1 ? y + d * 0.16 : y; b.tower(xx, yy, 0, ww * 0.96, d * 0.56, h1, cs[k], i, 2, lv > 2 ? 2 : 1, { col: C.wh, on: 0.7 }); b.box(xx, yy, h1, ww, d * 0.62, h * 0.035, C.wh, i); b.gable(xx, yy, h1 + h * 0.035, ww, d * 0.6, h * 0.1, C.rf, i); } if (lv > 1) { const H2 = h * (0.5 + lv * 0.05), two = lv > 2 ? [-1, 1] : [-1]; b.box(x, y - d * 0.16, 0, w * 0.5, d * 0.34, H2 * 0.74, C.wh, i); b.gable(x, y - d * 0.16, H2 * 0.74, w * 0.36, d * 0.36, h * 0.14, C.wh, i); b.box(x, y - d * 0.34, 0, w * 0.11, w * 0.03, H2 * 0.32, C.wd2, i); b.lit(0.95, () => b.box(x, y - d * 0.34, H2 * 0.5, w * 0.09, w * 0.03, w * 0.09, C.gl2, i)); two.forEach(s => { const X = x + s * w * 0.28; b.tower(X, y - d * 0.18, 0, w * 0.17, w * 0.17, H2, C.wh, i, 1, 1, { z0: H2 * 0.72, on: 1, k: 0.5 }); b.box(X, y - d * 0.18, H2 * 0.68, w * 0.2, w * 0.2, h * 0.025, bl, i); b.dome(X, y - d * 0.18, H2, 8, w * 0.1, h * 0.09, bl, i, 2); if (lv === 5) b.box(X, y - d * 0.18, H2 + h * 0.08, w * 0.02, w * 0.02, h * 0.1, C.gd, i); }); if (lv === 5) { b.cone(x, y + d * 0.1, hh * 0.9, 10, w * 0.17, w * 0.17, h * 0.2, C.cr, i); b.dome(x, y + d * 0.1, hh * 0.9 + h * 0.2, 10, w * 0.18, h * 0.2, bl, i, 3); b.lit(2.2, () => b.cone(x, y + d * 0.1, hh * 0.9 + h * 0.39, 6, w * 0.04, 0, h * 0.13, C.gd, i)); } } },
  // Bairro Boêmio: fachadas coladas e letreiro de neon
  (b, x, y, w, d, h, lv, i) => { const cs = [C.pk, C.pu, C.tl]; [0.62, 0.92, 0.74].forEach((k, q) => { const hh = h * k * (lv === 5 && q === 1 ? 1 : 0.9), xx = x + (q - 1) * w * 0.31; b.tower(xx, y, 0, w * 0.3, d * 0.72, hh, cs[q], i, 2, Math.max(1, FL[lv] - (q === 1 ? 0 : 1)), { on: 0.85 }); b.box(xx, y - d * 0.02, hh, w * 0.32, d * 0.78, h * 0.05, C.cr, i); }); b.lit(2.1, () => b.box(x, y - d * 0.42, h * 0.16, w * 0.84, w * 0.09, h * 0.06, C.ye, i)); if (lv > 2) b.lit(2.6, () => b.box(x + w * 0.02, y - d * 0.4, h * 0.42, w * 0.1, w * 0.05, h * 0.4, C.pk, i)); },
  // Bairro Oriental: portal, lanternas acesas e o pagode que ganha andares
  (b, x, y, w, d, h, lv, i) => { const f = Math.max(1, Math.min(5, lv + 1)), fh = h * 0.88 / (f + 0.5), tl = hex('#1f5c55'), X = x + (lv < 1 ? 0 : w * 0.1), Y = y + d * 0.1; for (let k = 0; k < f; k++) { const s = 1 - k * 0.13, ww = w * 0.5 * s, z = k * fh; b.tower(X, Y, z, ww, d * 0.5 * s, fh * 0.62, C.rd, i, 3, 1, { col: C.cr, on: 0.9 }); b.cone(X, Y, z + fh * 0.6, 4, w * 0.54 * s, w * 0.27 * s, fh * 0.36, tl, i, 0.785, tl, 0.86); b.cone(X, Y, z + fh * 0.57, 4, w * 0.56 * s, w * 0.54 * s, fh * 0.05, C.gd, i, 0.785, C.gd, 0.86); } b.cone(X, Y, f * fh, 6, w * 0.05, 0, h * 0.16, C.gd, i); if (lv > 0) { const px = x - w * 0.33, py = y - d * 0.26, ph = h * 0.3; [-1, 1].forEach(s => b.box(px + s * w * 0.12, py, 0, w * 0.045, w * 0.045, ph, C.rd, i)); b.box(px, py, ph * 0.76, w * 0.3, w * 0.04, ph * 0.09, C.rd, i); b.box(px, py, ph, w * 0.4, w * 0.07, ph * 0.13, C.bk, i); } for (let k = 0; k < 1 + Math.min(4, lv); k++) b.lit(1.18, () => b.dome(x - w * 0.42 + k * w * 0.2, y - d * 0.42, h * 0.1, 6, w * 0.05, w * 0.07, C.rd, i, 2)); if (lv === 5) b.lit(2.3, () => b.box(X, Y - d * 0.3, fh * 0.98, w * 0.34, w * 0.04, h * 0.07, C.ye, i)); },
  // Zona Portuária: contêineres empilhados e guindaste
  (b, x, y, w, d, h, lv, i) => { const cs = [C.rd, C.bl, C.or, C.gr, C.ye, C.tl], ch = h * (lv < 2 ? 0.3 : 0.2), n = 2 + lv; let q = 0; for (let k = 0; k < n; k++) for (let c = 0; c < 2; c++) { const r = Math.floor(k / 2); if (r > 2) continue; b.box(x + (c - 0.5) * w * 0.44 - w * 0.06, y + (k % 2 ? d * 0.2 : -d * 0.18), r * ch, w * 0.4, d * 0.32, ch * 0.94, cs[(q++ * 5 + lv) % 6], i); } if (lv > 0) { const H2 = h * (0.66 + lv * 0.07), X = x + w * 0.34; b.box(X, y + d * 0.1, 0, w * 0.08, w * 0.08, H2, C.ye, i); b.box(X - w * 0.24, y + d * 0.1, H2, w * 0.96, w * 0.07, h * 0.05, C.ye, i); b.box(X, y + d * 0.1, H2, w * 0.14, w * 0.12, h * 0.1, C.rd, i); b.box(X - w * 0.56, y + d * 0.1, H2 - h * 0.24, w * 0.02, w * 0.02, h * 0.24, C.bk, i); if (lv === 5) b.lit(2.4, () => b.box(X, y + d * 0.1, H2 + h * 0.1, w * 0.07, w * 0.07, h * 0.05, C.rd, i)); } },
  // Orla: hotel branco de varandas, palmeiras e piscina
  (b, x, y, w, d, h, lv, i) => { const f = FL[lv], fh = h * 0.9 / f, bw = w * (lv === 5 ? 0.62 : 0.56); b.tower(x - w * 0.1, y + d * 0.1, 0, bw, d * 0.5, f * fh, C.wh, i, 3, f, { col: C.gl2, kh: 0.62, k: 0.72, on: 0.7 }); for (let k = 1; k <= f; k++) b.box(x - w * 0.1, y + d * 0.02, k * fh - fh * 0.1, bw * 1.12, d * 0.66, fh * 0.1, lv === 5 && k % 2 ? C.gl : C.cr, i); b.cone(x + w * 0.32, y - d * 0.24, 0, 10, w * 0.15, w * 0.15, h * 0.02, C.gl, i, 0, C.gl, 0.7); b.palm(x + w * 0.36, y + d * 0.2, h * 0.5 + w * 0.2, i); if (lv > 1) b.palm(x - w * 0.46, y - d * 0.3, h * 0.34 + w * 0.2, i); if (lv === 5) b.lit(2.2, () => b.box(x - w * 0.1, y - d * 0.1, f * fh + h * 0.03, bw * 0.8, w * 0.06, h * 0.08, C.ye, i)); },
  // Polo Tech: vidro redondo, faixas de luz e antena
  (b, x, y, w, d, h, lv, i) => { const f = FL[lv], fh = h * 0.86 / f; for (let k = 0; k < f; k++) { b.cone(x - w * 0.08, y, k * fh, 12, w * 0.32, w * 0.32, fh * 0.72, C.gl2, i, 0, C.gl2, 0.8); b.lit(0.9, () => b.cone(x - w * 0.08, y, k * fh + fh * 0.72, 12, w * 0.34, w * 0.34, fh * 0.28, C.pu, i, 0, C.wh, 0.8)); } b.tower(x + w * 0.32, y - d * 0.08, 0, w * 0.26, d * 0.56, h * (0.3 + lv * 0.07), C.wh, i, 1, 1 + Math.floor(lv / 2), { col: C.pu }); const z = f * fh; if (lv < 5) { b.box(x - w * 0.08, y, z, w * 0.03, w * 0.03, h * 0.16, C.gy, i); b.lit(2.5, () => b.box(x - w * 0.08, y, z + h * 0.16, w * 0.06, w * 0.06, h * 0.03, C.rd, i)); } else { b.dome(x - w * 0.08, y, z, 12, w * 0.33, h * 0.18, C.gl, i, 3); b.lit(2.5, () => b.cone(x - w * 0.08, y, z + h * 0.17, 6, w * 0.05, 0, h * 0.14, C.pu, i)); } },
  // Centro Financeiro: torre espelhada em degraus
  (b, x, y, w, d, h, lv, i) => { const f = FL[lv] + 1, h1 = h * (lv > 1 ? 0.55 : 0.92); b.tower(x, y, 0, w * 0.74, d * 0.72, h1, C.gl2, i, 4, Math.max(2, Math.round(f * h1 / h)), { col: C.gl, k: 0.74, kh: 0.74, on: 0.6, top: C.dk }); if (lv > 1) { b.tower(x - w * 0.03, y + d * 0.04, h1, w * 0.54, d * 0.54, h * 0.3, C.gl2, i, 3, Math.max(1, Math.round(f * 0.3)), { col: C.gl, k: 0.74, kh: 0.74, on: 0.6, top: C.dk }); b.tower(x - w * 0.03, y + d * 0.06, h1 + h * 0.3, w * 0.34, d * 0.36, h * 0.13, C.gl, i, 2, 1, { col: C.wh, on: 1, top: C.dk }); } if (lv === 5) { b.cone(x - w * 0.03, y + d * 0.06, h * 0.98, 4, w * 0.12, 0, h * 0.24, C.gd, i, 0.785); b.lit(2.8, () => b.box(x - w * 0.03, y - d * 0.15, h1 + h * 0.3, w * 0.3, w * 0.04, h * 0.1, C.gr, i)); } },
  // Alto da Cobertura: torre clara com jardins e coroa dourada
  (b, x, y, w, d, h, lv, i) => { const f = FL[lv] + 1, h1 = h * 0.86; b.tower(x, y, 0, w * 0.62, d * 0.62, h1, C.wh, i, 3, f, { col: C.win2, on: 0.75, k: 0.66 }); [0.3, 0.62].forEach((k, q) => { if (lv < 1 + q) return; b.box(x, y - d * 0.04, h1 * k, w * 0.8, d * 0.78, h * 0.035, C.gd, i); for (let j = 0; j < 3; j++) b.cone(x + (j - 1) * w * 0.28, y - d * 0.34, h1 * k + h * 0.035, 6, w * 0.08, 0, h * 0.09, C.gr, i); }); b.box(x, y, h1, w * 0.7, d * 0.7, h * 0.04, C.gd, i); if (lv > 2) b.lit(0.9, () => b.cone(x, y, h1 + h * 0.04, 8, w * 0.2, w * 0.24, h * 0.1, C.gl, i, 0.4)); if (lv === 5) { for (let k = 0; k < 8; k++) { const a = k * 0.785; b.cone(x + Math.cos(a) * w * 0.26, y + Math.sin(a) * w * 0.22, h1 + h * 0.04, 4, w * 0.06, 0, h * 0.26, C.gd, i, 0.785); } b.lit(2.2, () => b.dome(x, y, h1 + h * 0.14, 8, w * 0.13, h * 0.12, C.ye, i, 2)); } }
];
// transportes: metrô, rodoviária, barca e heliporto · companhias: usina solar e torre de internet
const RAIL = [
  (b, x, y, w, d, i) => { b.box(x, y, 0, w, d * 0.8, w * 0.08, C.gy, i); for (let k = 0; k < 3; k++) b.cone(x - w * 0.3 + k * w * 0.3, y + d * 0.1, w * 0.08, 10, w * 0.17, w * 0.13, w * 0.3, C.gl2, i, 0, C.wh); b.box(x, y - d * 0.26, w * 0.08, w * 0.94, d * 0.2, w * 0.2, C.or, i, C.wh); b.lit(0.95, () => b.quad([x - w * 0.42, y - d * 0.37, w * 0.16], [x + w * 0.42, y - d * 0.37, w * 0.16], [x + w * 0.42, y - d * 0.37, w * 0.24], [x - w * 0.42, y - d * 0.37, w * 0.24], C.gl, i)); },
  (b, x, y, w, d, i) => { b.tower(x, y + d * 0.16, 0, w * 0.96, d * 0.46, w * 0.34, C.cr, i, 5, 1); b.box(x, y + d * 0.06, w * 0.34, w * 1.04, d * 0.7, w * 0.05, C.bl, i); [-0.28, 0.12].forEach((k, q) => { b.box(x + k * w, y - d * 0.32, 0, w * 0.34, d * 0.2, w * 0.17, q ? C.ye : C.rd, i, C.wh); }); },
  (b, x, y, w, d, i) => { b.cone(x, y, 0, 14, w * 0.56, w * 0.56, w * 0.02, C.gl2, i, 0, C.gl, 0.74); b.box(x - w * 0.02, y - d * 0.05, w * 0.02, w * 0.66, d * 0.34, w * 0.13, C.wh, i, C.cr); b.tower(x, y - d * 0.03, w * 0.15, w * 0.44, d * 0.24, w * 0.15, C.bl, i, 4, 1, { col: C.wh, top: C.wh }); b.cone(x - w * 0.08, y, w * 0.3, 7, w * 0.06, w * 0.06, w * 0.15, C.rd, i); b.box(x + w * 0.4, y + d * 0.26, 0, w * 0.2, d * 0.3, w * 0.2, C.wd, i); },
  (b, x, y, w, d, i) => { b.tower(x, y + d * 0.08, 0, w * 0.8, d * 0.74, w * 0.3, C.gy, i, 4, 1); b.cone(x, y + d * 0.08, w * 0.3, 14, w * 0.44, w * 0.44, w * 0.04, C.dk, i, 0, C.bk, 0.76); const z = w * 0.345, q = (u, v) => [x + u * w, y + d * 0.08 + v * w * 0.76, z]; [[-0.17, -0.2, -0.08, 0.2], [0.08, -0.2, 0.17, 0.2], [-0.08, -0.05, 0.08, 0.05]].forEach(([a, e, c, f]) => b.quad(q(a, e), q(c, e), q(c, f), q(a, f), C.ye, i)); }
];
const UTIL = [
  (b, x, y, w, d, i) => { for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const X = x + (c - 1) * w * 0.33, Y = y + (r - 0.5) * d * 0.46, a = w * 0.14, e = d * 0.17; b.quad([X - a, Y - e, w * 0.04], [X + a, Y - e, w * 0.04], [X + a, Y + e, w * 0.24], [X - a, Y + e, w * 0.24], C.bl, i); b.quad([X - a * 0.06, Y - e, w * 0.05], [X + a * 0.06, Y - e, w * 0.05], [X + a * 0.06, Y + e, w * 0.25], [X - a * 0.06, Y + e, w * 0.25], C.wh, i); } },
  (b, x, y, w, d, i) => { b.tower(x + w * 0.2, y - d * 0.1, 0, w * 0.4, d * 0.5, w * 0.3, C.wh, i, 2, 1); const H = w * 1.35, X = x - w * 0.14; for (let k = 0; k < 5; k++) { const r = w * (0.16 - k * 0.026); b.cone(X, y, H * k / 5, 4, r, r - w * 0.026, H / 5, k % 2 ? C.wh : C.rd, i, 0.785); } b.lit(2.5, () => b.dome(X, y, H, 6, w * 0.05, w * 0.05, C.rd, i, 2)); [0.62, 0.8].forEach((k, q) => b.cone(X + (q ? -1 : 1) * w * 0.09, y - d * 0.12, H * k, 8, w * 0.09, w * 0.09, w * 0.03, C.cr, i)); }
];

const VS = `uniform vec4 uG[${NL}]; uniform vec3 sun; uniform float n; attribute vec3 color; attribute float tid, em; varying vec3 vC, vE; uniform float t;
void main(){ vec3 q=position; vec3 c=color; if(tid>=0.){ vec4 G=uG[int(tid+.5)]; q.z*=G.x; float g=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(g)*.62,G.y); }
 vec3 p=(modelMatrix*vec4(q,1.)).xyz, N=normalize(mat3(modelMatrix)*normal); float l=.50+.62*max(0.,dot(N,sun))+.05*max(0.,-N.y);
 vec3 L=mix(vec3(1.03,1.,.94),vec3(.36,.43,.70),n)+vec3(.30,.05,-.14)*4.*n*(1.-n)*max(0.,-N.x*.6-N.y*.8+N.z*.25); vC=c*l*L; vE=vec3(0.);
 float mg=tid>=0.?1.-uG[int(tid+.5)].y:1.; if(em>=2.){ vC=c*(.62+.55*(.5+.5*sin(t*2.6+em*21.)))*mix(1.,1.35,n)*mix(.5,1.,mg); } else if(em>.02) vC=mix(vC,vec3(1.,.83,.50)*em,smoothstep(.30,.62,n+(em-.95)*.35)*mg);
 gl_Position=projectionMatrix*vec4(p,1.); }`;
const FS = 'varying vec3 vC, vE; void main(){ gl_FragColor=vec4(vC+vE,1.); }';

export class Mono3D {
  // v: a tela do Magnata · B: dados do tabuleiro · cells: elementos das casas · center: o meio do tabuleiro
  constructor(v, canvas, B, o = {}) {
    this.v = v; this.canvas = canvas; this.B = B; this.onLost = o.onLost; this.dead = false; this.z = 1;
    const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
    this.Q = phone ? { mp: 1.5e6, fps: 24, cars: 7, tex: 1.4 } : { mp: 3.6e6, fps: 36, cars: 13, tex: 2 };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.Q.fps = 0;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' }); r.setClearColor(0, 0);
    this.lost = e => { e.preventDefault(); this.dispose(); if (this.onLost) this.onLost(); }; canvas.addEventListener('webglcontextlost', this.lost);
    this.scene = new T.Scene(); this.cam = new T.Camera(); this.cam.matrixAutoUpdate = false; this.tick = this.tick.bind(this);
    this.U = { uG: { value: Array.from({ length: NL }, () => new T.Vector4(1, 0, 0, 0)) }, sun: { value: new T.Vector3(...SUN) }, n: { value: 0.12 }, t: { value: 0 } };
    this.t0 = performance.now(); this.time = 0; this.last = 0; this.wave = 0; this.slow = 0; this.lv = []; this.grow = []; this.sig = '';
    this.layout(true); this.raf = requestAnimationFrame(this.tick);
  }

  mesh(geo, vs, fs, u, extra = {}, keep) { const m = new T.Mesh(geo, new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...this.U, ...u }, side: T.DoubleSide, ...extra })); m.frustumCulled = false; m.matrixAutoUpdate = false; this.scene.add(m); (keep || this.fixed).push(m); return m; }
  drop(list) { (list || []).forEach(m => { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }); }

  // ---------- medidas: tudo em pixels do tabuleiro (y para baixo; no 3D vira −y) ----------
  layout(force) {
    const v = this.v, bw = v.sw, bh = v.sh, ce = document.getElementById('mono-center'); if (!bw || !bh || this.dead || !ce || ce.offsetWidth < 60 || ce.offsetHeight < 60) return; const k = bw.toFixed(1) + '|' + bh.toFixed(1); if (!force && k === this.lk) return; this.lk = k;
    const u = this.u = parseFloat(getComputedStyle(document.getElementById('mono-board')).getPropertyValue('--u')) || bw / 20, mg = this.mg = Math.round(u * 0.62);
    this.bw = bw; this.bh = bh; this.c = { x: ce.offsetLeft, y: ce.offsetTop, w: ce.offsetWidth, h: ce.offsetHeight };
    Object.assign(this.canvas.style, { left: -mg + 'px', top: -mg + 'px', width: bw + 2 * mg + 'px', height: bh + 2 * mg + 'px' });
    const W = bw + 2 * mg, Hh = bh + 2 * mg, sx = 2 / W, sy = 2 / Hh, d0 = -K * (mg + 40) - 40, d1 = K * (bh + mg) + bw * 0.3 + 12 * u, dz = 2 / (d1 - d0); // tela x = x + KX·z · tela y = −y + K·z · profundidade na direção de quem olha
    this.cam.projectionMatrix.set(sx, 0, KX * sx, -1 + mg * sx, 0, sy, K * sy, 1 - mg * sy, KX * dz, K * dz, -dz, 1 + d0 * dz, 0, 0, 0, 1); this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
    this.places(); this.drop(this.fixed); this.fixed = []; (this.tex || []).forEach(t => t.dispose()); this.tex = [];
    this.ground(); this.frame(); this.decor(); this.traffic(); this.sig = ''; this.size(); if (v.st) this.update(v.st, true); this.move(16); this.dirty = true;
  }

  size() { if (!this.bw) return; const W = this.bw + 2 * this.mg, Hh = this.bh + 2 * this.mg, want = (devicePixelRatio || 1) * Math.max(1, this.z), pr = Math.max(0.75, Math.min(Math.max(1.4, want), Math.sqrt(this.Q.mp / (W * Hh)))); if (Math.abs(pr - (this.pr || 0)) < 0.04 && W === this.sW && Hh === this.sH) return; this.pr = pr; this.sW = W; this.sH = Hh; this.r.setPixelRatio(pr); this.r.setSize(W, Hh, false); this.dirty = true; }
  zoom(z) { if (Math.abs(z - this.z) < 0.02) return; this.z = z; clearTimeout(this._zt); this._zt = setTimeout(() => { if (!this.dead) this.size(); }, 320); }

  // lote de cada casa que dá para comprar (e as duas estações do teleférico)
  places() {
    const B = this.B, u = this.u, c = this.c, q = B.size / 4, cells = this.v.cells, lots = this.lots = [], st = this.stops = []; const side = i => (i < q ? 'b' : i < 2 * q ? 'l' : i < 3 * q ? 't' : 'r'); const cnt = { l: 0, r: 0 }, tot = { l: 0, r: 0 }; let nr = 0, nu = 0;
    B.cells.forEach(b => { if (['prop', 'rail', 'util'].includes(b.k)) { const s = side(b.i); if (s in tot) tot[s]++; } });
    B.cells.forEach(b => {
      const buy = ['prop', 'rail', 'util'].includes(b.k); if (!buy && b.k !== 'coaster') return; const s = side(b.i), e = cells[b.i], cx = e.offsetLeft + e.offsetWidth / 2, W = Math.min(e.offsetWidth * 0.8, u); let L;
      if (s === 'b') L = { x: cx, y: c.y + c.h - 0.72 * u, w: W, d: 0.74 * u, f: 1 };
      else if (s === 't') L = { x: cx, y: c.y + 2.42 * u, w: W, d: 0.74 * u, f: 0.94 };
      else { const k = cnt[s], n = Math.max(1, tot[s] - 1), y0 = c.y + 3.55 * u, y1 = c.y + c.h - 2.25 * u, yy = s === 'l' ? y1 - (y1 - y0) * k / n : y0 + (y1 - y0) * k / n; if (buy) cnt[s]++; L = { x: s === 'l' ? c.x + (k % 2 ? 1.78 : 0.92) * u : c.x + c.w - (k % 2 ? 1.52 : 0.66) * u, y: yy, w: 0.78 * u, d: 0.62 * u, f: 0.64 }; }
      if (b.k === 'coaster') { st.push(L); return; } L.b = b; L.id = lots.length; if (b.k === 'rail') L.r = nr++; if (b.k === 'util') L.r = nu++; lots.push(L);
    });
    this.road = { x0: c.x + 2.62 * u, x1: c.x + c.w - 2.36 * u, y0: c.y + 3.12 * u, y1: c.y + c.h - 1.52 * u, w: 0.68 * u, r: 0.62 * u };
  }

  // ---------- chão pintado (asfalto, calçada, praça, lago) + mapa das luzes da noite ----------
  ground() {
    const c = this.c, u = this.u, q = Math.min(this.Q.tex, 2000 / Math.max(c.w, c.h)), cv = cvs(Math.round(c.w * q), Math.round(c.h * q)), g = cv.getContext('2d'), R = this.road, rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }; sd = 41;
    g.scale(q, q); g.fillStyle = '#a9aeb4'; g.fillRect(0, 0, c.w, c.h); g.strokeStyle = 'rgba(70,78,90,.16)'; g.lineWidth = 0.6; const p = u * 0.34; for (let x = 0; x < c.w; x += p) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.h); g.stroke(); } for (let y = 0; y < c.h; y += p) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.w, y); g.stroke(); }
    // praia e mar na faixa de cima (é ali que ficam a Zona Portuária e a Orla)
    { const y1 = u * 1.5, wv = k => u * 0.06 * Math.sin(k * 0.9) + u * 0.03 * Math.sin(k * 2.3); const band = (y, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.lineTo(c.w, 0); for (let k = 40; k >= 0; k--) g.lineTo(c.w * k / 40, y + wv(k)); g.fill(); }; band(y1 + u * 0.2, '#efdcae'); band(y1 - u * 0.16, '#d9c08a'); band(y1 - u * 0.22, '#f4fbff'); band(y1 - u * 0.3, '#5fc3dc'); band(y1 - u * 0.62, '#3a9fca'); band(y1 - u * 1.0, '#2b7fb4'); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = u * 0.03; for (let k = 0; k < 46; k++) { const x = rnd() * c.w, y = u * (0.12 + rnd() * 0.95), w = u * (0.1 + rnd() * 0.16); g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w / 2, y - u * 0.05, x, y); g.quadraticCurveTo(x + w / 2, y - u * 0.05, x + w, y); g.stroke(); }
      for (let k = 0; k < 26; k++) { const x = c.w * (0.03 + 0.94 * (k + rnd() * 0.6) / 26), y = y1 - u * 0.02 + rnd() * u * 0.12; g.fillStyle = ['#e5484d', '#ffd43b', '#4dabf7', '#ffffff', '#f783ac'][k % 5]; g.beginPath(); g.arc(x, y, u * 0.085, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = u * 0.02; for (let a = 0; a < 3; a++) { g.beginPath(); g.moveTo(x - Math.cos(a * 1.05) * u * 0.08, y - Math.sin(a * 1.05) * u * 0.08); g.lineTo(x + Math.cos(a * 1.05) * u * 0.08, y + Math.sin(a * 1.05) * u * 0.08); g.stroke(); } } }
    const X = R.x0 - c.x, Y = R.y0 - c.y, RW = Math.max(u * 2, R.x1 - R.x0), RH = Math.max(u * 2, R.y1 - R.y0); // canteiros dos lotes
    this.lots.concat(this.stops).forEach(l => { const w = l.w * 1.18, d = l.d * 1.24; g.fillStyle = '#7f8790'; rr(l.x - c.x - w / 2 - u * 0.04, l.y - c.y - d / 2 - u * 0.04, w + u * 0.08, d + u * 0.08, u * 0.07); g.fill(); g.fillStyle = l.b && l.b.k === 'prop' ? '#7fae57' : '#b9bec4'; rr(l.x - c.x - w / 2, l.y - c.y - d / 2, w, d, u * 0.05); g.fill(); });
    rr(X, Y, RW, RH, R.r); g.lineWidth = R.w + u * 0.16; g.strokeStyle = '#d3d6d8'; g.stroke(); g.lineWidth = R.w; g.strokeStyle = '#41464f'; g.stroke();
    const ix = X + R.w / 2 + u * 0.08, iy = Y + R.w / 2 + u * 0.08, iw = Math.max(u, RW - R.w - u * 0.16), ih = Math.max(u, RH - R.w - u * 0.16); rr(ix, iy, iw, ih, R.r * 0.6); const G = g.createLinearGradient(0, iy, 0, iy + ih); G.addColorStop(0, '#6fb052'); G.addColorStop(1, '#5a9a46'); g.fillStyle = G; g.fill(); g.save(); g.clip();
    for (let k = 0; k < 420; k++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,180,.10)' : 'rgba(20,60,20,.10)'; g.beginPath(); g.arc(ix + rnd() * iw, iy + rnd() * ih, u * (0.03 + rnd() * 0.1), 0, 7); g.fill(); }
    const cx = ix + iw / 2, cy = iy + ih * 0.52; g.strokeStyle = '#dccda6'; g.lineWidth = u * 0.24; g.lineCap = 'round'; [[ix, iy + ih * 0.2, cx, cy], [ix + iw, iy + ih * 0.2, cx, cy], [ix, iy + ih, cx, cy], [ix + iw, iy + ih, cx, cy], [cx, iy, cx, iy + ih], [ix, cy, ix + iw, cy]].forEach(([a, b, d, e]) => { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + d) / 2 + (e - b) * 0.12, (b + e) / 2, d, e); g.stroke(); });
    const lk = (x, y, rx, ry) => { [['#d9cfa6', 1.09], ['#2f8fc4', 1], ['#49a9d8', 0.8], ['#6cc0e4', 0.5]].forEach(([f, s]) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx * s, ry * s, -0.15, 0, 7); g.fill(); }); }; lk(ix + iw * 0.13, iy + ih * 0.8, iw * 0.1, ih * 0.12); lk(ix + iw * 0.88, iy + ih * 0.22, iw * 0.085, ih * 0.1);
    const pr = Math.min(iw * 0.3, ih * 0.44); [['#b9ae96', 1.04], ['#dfd5bd', 1], ['#cfc2a4', 0.84], ['#e6dcc4', 0.8], ['#cbbd9d', 0.5], ['#ded3b8', 0.47]].forEach(([f, s]) => { g.fillStyle = f; g.beginPath(); g.ellipse(cx, cy, pr * s * 1.25, pr * s * 0.92, 0, 0, 7); g.fill(); }); g.strokeStyle = 'rgba(120,100,70,.25)'; g.lineWidth = 0.8; for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832; g.beginPath(); g.moveTo(cx + Math.cos(a) * pr * 0.58, cy + Math.sin(a) * pr * 0.43); g.lineTo(cx + Math.cos(a) * pr * 1.24, cy + Math.sin(a) * pr * 0.91); g.stroke(); }
    g.restore(); this.inn = { x: ix + c.x, y: iy + c.y, w: iw, h: ih, cx: cx + c.x, cy: cy + c.y, pr };
    rr(X, Y, RW, RH, R.r); g.lineWidth = u * 0.035; g.setLineDash([u * 0.2, u * 0.16]); g.strokeStyle = '#f3d067'; g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(245,245,245,.85)'; // faixas de pedestre no meio de cada lado
    for (let k = 0; k < 6; k++) { const o = (k - 2.5) * R.w / 6.4; [Y, Y + RH].forEach(yy => g.fillRect(X + RW / 2 - u * 0.2, yy + o - u * 0.03, u * 0.4, u * 0.06)); [X, X + RW].forEach(xx => g.fillRect(xx + o - u * 0.03, Y + RH / 2 - u * 0.2, u * 0.06, u * 0.4)); }
    let S = g.createLinearGradient(0, 0, 0, u * 0.9); S.addColorStop(0, 'rgba(8,12,24,.55)'); S.addColorStop(1, 'rgba(8,12,24,0)'); g.fillStyle = S; g.fillRect(0, 0, c.w, u * 0.9); S = g.createLinearGradient(0, 0, u * 0.6, 0); S.addColorStop(0, 'rgba(8,12,24,.5)'); S.addColorStop(1, 'rgba(8,12,24,0)'); g.fillStyle = S; g.fillRect(0, 0, u * 0.6, c.h);
    // luzes: poças dos postes, praça e entorno dos lotes
    const lc = cvs(Math.round(c.w * 0.4), Math.round(c.h * 0.4)), a = lc.getContext('2d'); a.scale(0.4, 0.4); a.globalCompositeOperation = 'lighter'; const glow = (x, y, r, k) => { const G2 = a.createRadialGradient(x, y, 0, x, y, r); G2.addColorStop(0, `rgba(255,205,120,${k})`); G2.addColorStop(0.5, `rgba(255,180,90,${k * 0.35})`); G2.addColorStop(1, 'rgba(255,170,80,0)'); a.fillStyle = G2; a.fillRect(x - r, y - r, r * 2, r * 2); };
    a.fillStyle = '#000'; a.fillRect(0, 0, c.w, c.h); this.lamps = []; const per = [[X, Y, RW, 0], [X + RW, Y, 0, RH], [X, Y + RH, RW, 0], [X, Y, 0, RH]]; per.forEach(([x, y, dx, dy], s) => { const L = Math.max(dx, dy), n = Math.max(3, Math.round(L / (2.1 * u))); for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, of = (R.w / 2 + u * 0.13) * (s === 0 || s === 3 ? 1 : -1), lx = x + dx * f + (dy ? of : 0), ly = y + dy * f + (dx ? of : 0); this.lamps.push([lx + c.x, ly + c.y]); glow(lx, ly, u * 1.05, 0.5); } });
    glow(cx, cy, pr * 1.7, 0.3); this.lots.forEach(l => glow(l.x - c.x, l.y - c.y + u * 0.3, u * 0.9, 0.24));
    const mk = k => { const t = new T.CanvasTexture(k); t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; this.tex.push(t); return t; }, geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array([c.x, -c.y, 0, c.x + c.w, -c.y, 0, c.x + c.w, -c.y - c.h, 0, c.x, -c.y - c.h, 0]), 3)); geo.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); geo.setIndex([0, 2, 1, 0, 3, 2]);
    this.mesh(geo, 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*vec4(position,1.); }', 'uniform sampler2D tG,tL; uniform float n; varying vec2 vU; void main(){ vec3 c=texture2D(tG,vU).rgb, l=texture2D(tL,vU).rgb; vec3 d=mix(vec3(1.),vec3(.30,.36,.62),n)+vec3(.24,.03,-.12)*4.*n*(1.-n)*.6; float k=smoothstep(.28,.7,n); gl_FragColor=vec4(c*d+c*l*2.3*k+l*.16*k,1.); }', { tG: { value: mk(cv) }, tL: { value: mk(lc) } });
  }

  // moldura (metal escuro com filete dourado) e o degrau da fileira de cima sobre a maquete
  frame() {
    const f = new City(), u = this.u, W = this.bw, H = this.bh, c = this.c, nv = hex('#1d2740'), n2 = hex('#2c3a5c'), gd = hex('#e2b34a'), g2 = hex('#ffd97a');
    const prof = [[0.56, -0.1, nv], [0.55, 0.2, nv], [0.47, 0.3, n2], [0.4, 0.34, gd], [0.32, 0.34, g2], [0.12, 0.31, n2], [0.05, 0.27, gd], [0.0, 0.14, nv], [-0.02, 0.0, nv]], ring = d => { const e = d * u; return [[-e, e], [W + e, e], [W + e, -H - e], [-e, -H - e]]; };
    for (let k = 1; k < prof.length; k++) { const a = ring(prof[k - 1][0]), b = ring(prof[k][0]); for (let e = 0; e < 4; e++) { const g = (e + 1) % 4; f.quad([...a[g], prof[k - 1][1] * u], [...a[e], prof[k - 1][1] * u], [...b[e], prof[k][1] * u], [...b[g], prof[k][1] * u], prof[k][2], -1); } }
    [[-0.28, 0.28], [W / u + 0.28, 0.28], [W / u + 0.28, -H / u - 0.28], [-0.28, -H / u - 0.28]].forEach(([x, y]) => { f.cone(x * u, y * u, 0.3 * u, 8, 0.24 * u, 0.2 * u, 0.08 * u, gd, -1, 0.39, g2); });
    const h = 0.2 * u, y = -c.y - K * h; f.quad([c.x, y, 0], [c.x + c.w, y, 0], [c.x + c.w, y, h], [c.x, y, h], hex('#39466a'), -1);
    this.mesh(f.geo(), VS.replace('mix(vec3(1.03,1.,.94),vec3(.36,.43,.70),n)', 'vec3(1.)').replace('+vec3(.30,.05,-.14)*4.*n*(1.-n)*max(0.,-N.x*.6-N.y*.8+N.z*.25)', ''), FS, {});
  }

  // árvores, postes, bancos, chafariz, estações e cabo do teleférico
  decor() {
    const b = new City(), sh = new Shade(), u = this.u, I = this.inn, R = this.road; sd = 99; const tree = (x, y, s) => { b.tree(x, -y, s); sh.disc(x + 0.16 * s, y + 0.05 * s, 0.4 * s, 0.26 * s); };
    const free = (x, y) => Math.hypot((x - I.cx) / (I.pr * 1.36), (y - I.cy) / (I.pr * 1.04)) > 1 && Math.hypot((x - I.x - I.w * 0.13) / (I.w * 0.125), (y - I.y - I.h * 0.8) / (I.h * 0.15)) > 1 && Math.hypot((x - I.x - I.w * 0.88) / (I.w * 0.11), (y - I.y - I.h * 0.22) / (I.h * 0.13)) > 1;
    const T1 = []; for (let k = 0; k < 400 && T1.length < 46; k++) { const x = I.x + I.w * (0.02 + rnd() * 0.96), y = I.y + I.h * (0.05 + rnd() * 0.92); if (free(x, y) && T1.every(p => Math.hypot(p[0] - x, p[1] - y) > u * 0.42)) T1.push([x, y]); } T1.sort((p, q) => p[1] - q[1]).forEach(([x, y]) => tree(x, y, u * (0.62 + rnd() * 0.42)));
    this.lamps.forEach(([x, y]) => { b.box(x, -y, 0, 0.045 * u, 0.045 * u, 0.62 * u, C.dk, -1); b.lit(1.15, () => b.dome(x, -y, 0.62 * u, 6, 0.09 * u, 0.09 * u, C.wh, -1, 2)); });
    // chafariz na parte de baixo da praça (o meio fica livre para os dados)
    const fy = -I.cy - I.pr * 0.68; b.cone(I.cx, fy, 0, 16, 0.5 * u, 0.48 * u, 0.12 * u, C.st, -1, 0, C.gl, 0.74); b.cone(I.cx, fy, 0.1 * u, 8, 0.09 * u, 0.06 * u, 0.36 * u, C.wh, -1); b.cone(I.cx, fy, 0.42 * u, 12, 0.07 * u, 0.2 * u, 0.06 * u, C.st, -1, 0, C.gl); sh.disc(I.cx + 0.12 * u, -fy + 0.03 * u, 0.54 * u, 0.4 * u);
    // teleférico: duas estações e o cabo por cima da cidade
    const st = this.stops; if (st.length === 2) { const z = this.cz = 2.0 * u; st.forEach(p => { const x = p.x, y = -p.y; b.box(x, y, 0, p.w * 0.7, p.d * 0.7, 0.3 * u, C.wh, -1, C.rd); [-1, 1].forEach(k => b.box(x + k * p.w * 0.2, y, 0.3 * u, 0.07 * u, 0.07 * u, z - 0.3 * u, C.gy, -1)); b.box(x, y, z, p.w * 0.66, 0.2 * u, 0.12 * u, C.rd, -1); }); const [A, D] = st, L = Math.hypot(D.x - A.x, D.y - A.y), nx = (D.y - A.y) / L * 0.011 * u, ny = (D.x - A.x) / L * 0.011 * u; [-0.07, 0.07].forEach(o => { const e = o * u; b.quad([A.x - nx + e, -A.y - ny, z], [A.x + nx + e, -A.y + ny, z], [D.x + nx + e, -D.y + ny, z], [D.x - nx + e, -D.y - ny, z], C.bk, -1); });
      const q = new City(), s = 0.23 * u; q.box(0, 0, -s * 0.9, 0.05 * u, 0.05 * u, s * 0.9, C.bk, -1); q.tower(0, 0, -s * 2.1, s * 1.7, s * 1.1, s * 1.2, C.rd, -1, 2, 1, { col: C.gl, on: 1, k: 0.76, top: C.ye }); this.gon = this.mesh(q.geo(), VS, FS, {}); }
    this.mesh(sh.geo(), SV, SF, {}, SX); this.mesh(b.geo(), VS, FS, {});
  }

  // ---------- carros dando a volta na avenida ----------
  traffic() {
    const u = this.u, R = this.road, w = 0.15 * u; this.cars = []; const lane = off => { const x0 = R.x0 - off, x1 = R.x1 + off, y0 = R.y0 - off, y1 = R.y1 + off, r = R.r + off, P = []; const arc = (cx, cy, a0) => { for (let k = 0; k <= 6; k++) { const a = a0 + k / 6 * Math.PI / 2; P.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } }; arc(x1 - r, y1 - r, 0); arc(x0 + r, y1 - r, Math.PI / 2); arc(x0 + r, y0 + r, Math.PI); arc(x1 - r, y0 + r, Math.PI * 1.5); P.push(P[0]); const D = [0]; for (let k = 1; k < P.length; k++) D.push(D[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); return { P, D, L: D[D.length - 1] }; };
    const A = lane(R.w * 0.23), Z = lane(-R.w * 0.23), cols = [C.ye, C.rd, C.bl, C.wh, C.tl, C.bk, C.ye, C.or, C.gy, C.pk, C.gr, C.ye, C.wh]; sd = 21;
    for (let k = 0; k < this.Q.cars; k++) {
      const q = new City(), c = cols[k % cols.length], bus = k === 4, pol = k === 5, L = w * (bus ? 3.3 : 2.1), h = w * (bus ? 1.5 : 0.66), body = bus ? C.bl : pol ? C.wh : c; q.quad([-L * 0.56, -w * 0.62, 0.4], [L * 0.56, -w * 0.62, 0.4], [L * 0.56, w * 0.62, 0.4], [-L * 0.56, w * 0.62, 0.4], hex('#23262c'), -1);
      q.box(0, 0, w * 0.16, L, w, h, body, -1, mix3(body, C.wh, 0.15)); if (!bus) q.tower(-L * 0.06, 0, w * 0.16 + h, L * 0.5, w * 0.84, w * 0.42, C.win, -1, 1, 0, { top: body }); else q.wins(0, 0, w * 0.16 + h * 0.4, L, w, h * 0.5, 5, 1, -1, { on: 1, k: 0.7 });
      if (k % 6 === 0) q.lit(1.1, () => q.box(-L * 0.06, 0, w * 0.58 + h, L * 0.16, w * 0.34, w * 0.18, C.wh, -1)); if (pol) { q.lit(2.05, () => q.box(-L * 0.06, w * 0.18, w * 0.58 + h, L * 0.12, w * 0.3, w * 0.2, C.rd, -1)); q.lit(2.2, () => q.box(-L * 0.06, -w * 0.18, w * 0.58 + h, L * 0.12, w * 0.3, w * 0.2, C.bl, -1)); }
      q.lit(1.2, () => q.box(L * 0.5, 0, w * 0.3, w * 0.08, w * 0.8, w * 0.2, C.cr, -1)); this.cars.push({ m: this.mesh(q.geo(), VS, FS, {}), l: k % 2 ? A : Z, dir: k % 2 ? 1 : -1, s: rnd() * 0.06 + (k >> 1) / Math.ceil(this.Q.cars / 2), v: u * (0.62 + rnd() * 0.3), k: 1 });
    }
  }

  // ---------- lotes: refaz só quando muda dono, casa ou hipoteca ----------
  update(st, now) {
    if (this.dead || !this.lots) return; const L = this.lots.map(l => { const i = l.b.i, o = st.owner[i], own = o >= 0 && st.seats[o]; return { lv: own ? st.houses[i] || 0 : -1, col: own ? st.seats[o].color : '', m: st.mort[i] ? 1 : 0 }; }), sig = L.map(l => l.lv + l.col + l.m).join(); if (sig === this.sig) return; const old = this.lvs; this.sig = sig; this.lvs = L; sd = 5;
    const b = new City(), sh = new Shade(this.c.x + this.c.w - 1), u = this.u, hs = [0.86, 1.12, 1.42, 1.76, 2.12, 2.75];
    this.lots.forEach((l, k) => {
      const s = L[k], x = l.x, y = -l.y, g = l.b.g, G = l.b.k === 'prop' ? hex(this.B.groups[g].color) : C.gy, own = s.lv >= 0, R = own ? hex(s.col) : null; sd = 1000 + k * 37; let top = 0.5 * u;
      if (own) { const pw = l.w * 1.16, pd = l.d * 1.2, ph = 0.07 * u; b.box(x, y, 0, pw, pd, ph, R, k, mix3(R, C.wh, 0.12)); b.box(x, y, ph, pw * 0.88, pd * 0.86, ph * 0.25, l.b.k === 'prop' ? hex('#86b55c') : C.st, k); }
      if (l.b.k === 'prop') {
        if (own) { const h = hs[s.lv] * u * l.f * (0.84 + 0.3 * g / (this.B.groups.length - 1)); const fr = s.lv > 0 && s.lv < 5 ? l.d * 0.1 : 0; STYLE[g % STYLE.length](b, x, y + fr, l.w, l.d * (fr ? 0.86 : 1), h, s.lv, k); top = h; sh.box(x, l.y - fr, l.w * 0.8, l.d * 0.72, h, k); if (fr) { const n = s.lv, a = Math.min(0.24 * u, l.w * 0.255), gp = a * 1.13; for (let j = 0; j < n; j++) b.casinha(x - l.w * 0.04 + (j - (n - 1) / 2) * gp, y - l.d * 0.44, 0.09 * u, a, k); } if (s.lv === 5) b.placaH(x + l.w * 0.1, y - l.d * 0.44, Math.min(h * 0.5, 0.95 * u), 0.33 * u, u, k); }
        else { b.box(x - l.w * 0.2, y, 0, 0.05 * u, 0.05 * u, 0.42 * u, C.wd2, k); b.box(x + l.w * 0.2, y, 0, 0.05 * u, 0.05 * u, 0.42 * u, C.wd2, k); b.box(x, y - 0.02 * u, 0.2 * u, l.w * 0.66, 0.05 * u, 0.32 * u, C.wh, k); const Y = y - 0.05 * u; b.quad([x - l.w * 0.28, Y, 0.24 * u], [x + l.w * 0.28, Y, 0.24 * u], [x + l.w * 0.28, Y, 0.48 * u], [x - l.w * 0.28, Y, 0.48 * u], G, k); sh.box(x, l.y, l.w * 0.6, 0.05 * u, 0.5 * u, k); }
      } else { (l.b.k === 'rail' ? RAIL[l.r % 4] : UTIL[l.r % 2])(b, x, y, l.w * 1.02, l.d, k); top = l.w * 0.8; sh.box(x, l.y, l.w * 0.8, l.d * 0.6, l.w * 0.36, k); }
      if (own) { const X = x + l.w * 0.5, Y = y - l.d * 0.46, fh = Math.max(0.72 * u, Math.min(1.3 * u, top * 0.62)), fw = 0.36 * u; b.box(X, Y, 0, 0.045 * u, 0.045 * u, fh, C.wh, k); b.quad([X, Y - 0.04 * u, fh - 0.25 * u], [X + fw, Y - 0.04 * u, fh - 0.22 * u], [X + fw * 0.92, Y - 0.04 * u, fh - 0.03 * u], [X, Y - 0.04 * u, fh], R, k); }
      const G4 = this.U.uG.value[k]; G4.y = s.m ? 0.85 : 0; const o = old && old[k], ch = !o || o.lv !== s.lv; if (ch && !now && this.Q.fps) { this.grow[k] = { t: 0, from: o && s.lv > 0 && o.lv >= 0 ? 0.62 : 0.02 }; G4.x = this.grow[k].from; } else if (!this.grow[k]) G4.x = 1;
    });
    const mk = (m, geo) => { if (m) { m.geometry.dispose(); m.geometry = geo; return m; } return null; };
    if (!mk(this.mL, b.geo())) this.mL = this.mesh(b.geo(), VS, FS, {}, {}, this.keep || (this.keep = [])); if (!mk(this.mS, sh.geo())) this.mS = this.mesh(sh.geo(), SV, SF, {}, SX, this.keep); this.tris = b.t.length / 3; this.dirty = true;
  }

  tick(now) {
    if (this.dead) return; if (!this.canvas.isConnected) { this.dispose(); return; } this.raf = requestAnimationFrame(this.tick); if (document.hidden || !this.sW) return; const dt = Math.min(100, now - (this.last || now)); this.last = now;
    for (const k in this.grow) { const g = this.grow[k]; g.t += dt / 900; const q = Math.min(1, g.t), e = q === 1 ? 1 : 1 + Math.pow(2, -9 * q) * Math.sin((q * 8 - 0.75) * 2.0944); this.U.uG.value[k].x = g.from + (1 - g.from) * Math.max(0, e); if (q === 1) { this.U.uG.value[k].x = 1; delete this.grow[k]; } this.dirty = true; }
    if (this.Q.fps && now - this.wave >= 1000 / this.Q.fps - 3) { this.move(now - this.wave); this.wave = now; this.dirty = true; } if (!this.dirty) return; this.dirty = false; this.time = (now - this.t0) / 1000; this.U.t.value = this.time; this.r.render(this.scene, this.cam); this.frames = (this.frames || 0) + 1;
    if (dt > 48) this.slow += 1; else if (this.slow > 0) this.slow -= 0.5; if (this.slow > 28 && this.frames > 40) { this.slow = 0; this.frames = 0; if (this.Q.mp > 9e5) this.Q.mp = 9e5; else if (this.Q.fps > 12) this.Q.fps = 12; else this.Q.fps = 0; this.size(); } // aparelho fraco: menos nitidez, depois menos movimento
  }

  move(ms) {
    const dt = Math.min(200, ms) / 1000, m = this._m || (this._m = new T.Matrix4()), put = (o, x, y, z, a, tilt = 0) => { const c = Math.cos(a), s = Math.sin(a); m.set(c, -s, tilt, x, s, c, 0, -y, -tilt, 0, 1, z, 0, 0, 0, 1); o.matrix.copy(m); o.matrixWorld.copy(m); };
    // dia → fim de tarde → noite → dia (uma volta a cada 5 minutos; parado, fica no fim de tarde)
    const f = ((this.hour == null ? this.Q.fps ? this.time / 300 + 0.06 : 0.3 : this.hour) % 1 + 1) % 1, k = 0.5 - 0.5 * Math.cos(f * 6.2832); this.U.n.value = k * k * (3 - 2 * k) * 0.94;
    this.cars.forEach(c => { const l = c.l; c.s = ((c.s + c.dir * c.v * dt / l.L) % 1 + 1) % 1; const d = c.s * l.L; let i = 1; while (i < l.D.length - 1 && l.D[i] < d) i++; const a = l.P[i - 1], b = l.P[i], q = (d - l.D[i - 1]) / Math.max(0.001, l.D[i] - l.D[i - 1]), dx = (b[0] - a[0]) * c.dir, dy = (b[1] - a[1]) * c.dir; let an = Math.atan2(-dy, dx); if (c.a != null) { let e = an - c.a; while (e > Math.PI) e -= 6.2832; while (e < -Math.PI) e += 6.2832; an = c.a + e * Math.min(1, dt * 9 + (ms < 20 ? 1 : 0)); } c.a = an; put(c.m, a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, 0, an); });
    if (this.gon) { this.gt = (this.gt || 0.2) + dt * (this.ride > 0 ? 0.32 : 0.045); if (this.ride > 0) this.ride -= dt; const p = this.gt % 2, q = p < 1 ? p : 2 - p, e = q * q * (3 - 2 * q), [A, D] = this.stops; put(this.gon, A.x + (D.x - A.x) * e, A.y + (D.y - A.y) * e, this.cz, 0, Math.sin(this.time * 1.8) * 0.06); }
  }

  coaster() { this.ride = 3; }
  dispose() { if (this.dead) return; this.dead = true; cancelAnimationFrame(this.raf); clearTimeout(this._zt); this.canvas.removeEventListener('webglcontextlost', this.lost); this.drop(this.fixed); this.drop(this.keep); (this.tex || []).forEach(t => t.dispose()); try { this.r.dispose(); this.r.forceContextLoss(); } catch { /* */ } }
}

// ---------- sombras no chão (a luz vem da esquerda; cada ponto só escurece uma vez) ----------
const SX = { transparent: true, depthWrite: true, depthFunc: T.LessDepth };
const SV = `uniform vec4 uG[${NL}]; attribute vec2 of; attribute float tid; void main(){ float g=tid>=0.?uG[int(tid+.5)].x:1.; gl_Position=projectionMatrix*vec4(position.xy+of*g,.6,1.); }`;
const SF = 'uniform float n; void main(){ gl_FragColor=vec4(.02,.04,.10,mix(.34,.16,n)); }';
class Shade {
  constructor(lim = 1e9) { this.p = []; this.o = []; this.t = []; this.lim = lim; } // lim: a sombra não passa da borda da maquete
  poly(P, tid) { for (let k = 1; k < P.length - 1; k++) [P[0], P[k], P[k + 1]].forEach(q => { this.p.push(q[0], -q[1], 0); this.o.push(q[2] || 0, -(q[3] || 0)); this.t.push(tid); }); }
  box(x, y, w, d, h, tid) { const a = x - w / 2, b = x + w / 2, s = y + d / 2, n = y - d / 2, X = Math.min(h * 0.5, Math.max(0, this.lim - b)), Y = h * 0.1; this.poly([[a, n], [b, n], [b, n, X, Y], [b, s, X, Y], [a, s, X, Y], [a, s]], tid); }
  disc(x, y, rx, ry) { this.poly(Array.from({ length: 9 }, (_, k) => [x + Math.cos(k * 0.698) * rx, y + Math.sin(k * 0.698) * ry]), -1); }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('of', new T.BufferAttribute(new Float32Array(this.o), 2)); g.setAttribute('tid', new T.BufferAttribute(new Float32Array(this.t), 1)); return g; }
}
