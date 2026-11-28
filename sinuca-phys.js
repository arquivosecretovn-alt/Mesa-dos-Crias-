// Física da Sinuca (bola 8). Mesa vista de cima, em centímetros.
// Só usa + − × ÷ e raiz quadrada, então dá o mesmo resultado no servidor e em qualquer navegador:
// o servidor manda a tacada e cada tela reproduz a jogada inteira sozinha.
const L = 224, W = 112, R = 3.9;   // bolas um pouco maiores que no real, como nos jogos de celular
const CM = 11.4;         // boca das caçapas de canto (medida ao longo da tabela)
const SM = 8.2;          // meia boca das caçapas do meio
const POCKETS = [
  { x: -0.8, y: -0.8, r: 8.8 }, { x: L / 2, y: -2.9, r: 8.1 }, { x: L + 0.8, y: -0.8, r: 8.8 },
  { x: -0.8, y: W + 0.8, r: 8.8 }, { x: L / 2, y: W + 2.9, r: 8.1 }, { x: L + 0.8, y: W + 0.8, r: 8.8 }
];
// pontas das tabelas na boca das caçapas: a bola pode bater nelas ("espirrar")
const JAWS = [[CM, 0], [L / 2 - SM, 0], [L / 2 + SM, 0], [L - CM, 0], [CM, W], [L / 2 - SM, W], [L / 2 + SM, W], [L - CM, W], [0, CM], [0, W - CM], [L, CM], [L, W - CM]];
const MAXV = 580;        // velocidade da tacada mais forte (cm/s)
const DT = 1 / 480;      // passo da simulação
const DEC = 34, KV = 0.27;   // atrito de rolamento (constante + proporcional)
const EB = 0.95, ER = 0.74;  // restituição bola-bola e bola-tabela
const HEAD_X = L / 4;        // linha de saída (a bola branca fica atrás dela no break)
const FOOT = { x: L * 0.73, y: W / 2 };
const FRAME = 8;             // grava um quadro a cada 8 passos (60 por segundo)

const sqrt = Math.sqrt;
const onTopBottom = x => (x > CM && x < L / 2 - SM) || (x > L / 2 + SM && x < L - CM);
const onSide = y => y > CM && y < W - CM;

function rack(rnd = Math.random) {
  // triângulo com a 8 no meio, uma lisa e uma listrada nos cantos de trás
  const solids = [1, 2, 3, 4, 5, 6, 7], stripes = [9, 10, 11, 12, 13, 14, 15];
  const sh = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  sh(solids); sh(stripes);
  const cornerA = solids.pop(), cornerB = stripes.pop();
  const rest = sh([...solids, ...stripes]);
  const order = [];
  for (let r = 0; r < 5; r++) for (let k = 0; k <= r; k++) order.push([r, k]);
  const balls = [{ n: 0, x: HEAD_X * 0.62, y: W / 2, in: false }];
  const pos = {};
  order.forEach(([r, k], idx) => {
    let n;
    if (r === 2 && k === 1) n = 8;
    else if (r === 4 && k === 0) n = rnd() < 0.5 ? cornerA : cornerB;
    else if (r === 4 && k === 4) n = pos.c40 === cornerA ? cornerB : cornerA;
    else n = rest.pop();
    if (r === 4 && k === 0) pos.c40 = n;
    const jx = (rnd() - 0.5) * 0.04, jy = (rnd() - 0.5) * 0.04;
    balls[n] = { n, x: FOOT.x + r * (2 * R * 0.8661 + 0.03) + jx, y: FOOT.y + (k - r / 2) * (2 * R + 0.03) + jy, in: false };
  });
  return balls;
}

// tacada: dx,dy direção (normalizada), p força 0..1, spin −1 (puxa) … 1 (segue)
function simulate(start, shot, opts = {}) {
  const b = start.map(o => ({ n: o.n, x: o.x, y: o.y, vx: 0, vy: 0, in: !!o.in, moving: false }));
  const cue = b[0];
  const v0 = shot.p * MAXV;
  cue.vx = shot.dx * v0; cue.vy = shot.dy * v0; cue.moving = true;
  const out = { first: -1, firstT: -1, railAfter: false, cueRail: false, pocketed: [], events: [], frames: opts.frames ? [] : null, t: 0 };
  let spinDone = false;
  const rec = () => { const f = new Array(b.length * 2); for (let i = 0; i < b.length; i++) { f[2 * i] = b[i].in ? -1000 : b[i].x; f[2 * i + 1] = b[i].in ? -1000 : b[i].y; } out.frames.push(f); };
  if (out.frames) rec();
  let steps = 0;
  const maxSteps = 30 / DT;
  while (steps < maxSteps) {
    steps++;
    const t = steps * DT;
    let any = false;
    // move e atrito
    for (let i = 0; i < b.length; i++) {
      const o = b[i];
      if (o.in || !o.moving) continue;
      o.x += o.vx * DT; o.y += o.vy * DT;
      const s = sqrt(o.vx * o.vx + o.vy * o.vy);
      const ns = s - (DEC + KV * s) * DT;
      if (ns <= 0.6) { o.vx = 0; o.vy = 0; o.moving = false; } else { const k = ns / s; o.vx *= k; o.vy *= k; any = true; }
    }
    // bola com bola
    for (let i = 0; i < b.length; i++) {
      const A = b[i];
      if (A.in) continue;
      for (let j = i + 1; j < b.length; j++) {
        const B = b[j];
        if (B.in || (!A.moving && !B.moving)) continue;
        let dx = B.x - A.x, dy = B.y - A.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R) continue;
        let d = sqrt(d2);
        if (d < 1e-9) { dx = 1; dy = 0; d = 1; }
        const nx = dx / d, ny = dy / d;
        const ov = (2 * R - d) / 2;
        A.x -= nx * ov; A.y -= ny * ov; B.x += nx * ov; B.y += ny * ov;
        const rel = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny;
        if (rel <= 0) continue;
        const jm = rel * (1 + EB) / 2;
        A.vx -= jm * nx; A.vy -= jm * ny; B.vx += jm * nx; B.vy += jm * ny;
        A.moving = true; B.moving = true;
        if (i === 0 && out.first < 0) { out.first = j; out.firstT = t; }
        // efeito: depois do primeiro toque a branca segue (topo) ou volta (baixo)
        if (i === 0 && !spinDone && shot.spin) {
          spinDone = true;
          const k = shot.spin * 0.45 * rel;
          A.vx += shot.dx * k; A.vy += shot.dy * k;
        }
        if (out.events.length < 400) out.events.push({ t, k: 'hit', a: i, b: j, v: rel });
      }
    }
    // tabelas, pontas e caçapas
    for (let i = 0; i < b.length; i++) {
      const o = b[i];
      if (o.in) continue;
      let rail = false;
      if (o.y < R && onTopBottom(o.x)) { o.y = R + (R - o.y); if (o.vy < 0) { o.vy = -o.vy * ER; o.vx *= 0.97; rail = true; } }
      else if (o.y > W - R && onTopBottom(o.x)) { o.y = W - R - (o.y - (W - R)); if (o.vy > 0) { o.vy = -o.vy * ER; o.vx *= 0.97; rail = true; } }
      if (o.x < R && onSide(o.y)) { o.x = R + (R - o.x); if (o.vx < 0) { o.vx = -o.vx * ER; o.vy *= 0.97; rail = true; } }
      else if (o.x > L - R && onSide(o.y)) { o.x = L - R - (o.x - (L - R)); if (o.vx > 0) { o.vx = -o.vx * ER; o.vy *= 0.97; rail = true; } }
      for (let k = 0; k < JAWS.length; k++) {
        const dx = o.x - JAWS[k][0], dy = o.y - JAWS[k][1];
        const d2 = dx * dx + dy * dy;
        if (d2 >= R * R || d2 < 1e-12) continue;
        const d = sqrt(d2), nx = dx / d, ny = dy / d;
        o.x = JAWS[k][0] + nx * R; o.y = JAWS[k][1] + ny * R;
        const vn = o.vx * nx + o.vy * ny;
        if (vn < 0) { o.vx -= (1 + 0.5) * vn * nx; o.vy -= (1 + 0.5) * vn * ny; rail = true; }
      }
      if (rail) {
        if (out.first >= 0) out.railAfter = true;
        if (i === 0) out.cueRail = true;
        if (out.events.length < 400) out.events.push({ t, k: 'rail', a: i, v: sqrt(o.vx * o.vx + o.vy * o.vy) });
      }
      // caiu?
      let p = -1;
      for (let k = 0; k < POCKETS.length; k++) {
        const P = POCKETS[k];
        const dx = o.x - P.x, dy = o.y - P.y;
        if (dx * dx + dy * dy < P.r * P.r) { p = k; break; }
      }
      if (p < 0 && (o.x < -R || o.x > L + R || o.y < -R || o.y > W + R)) {
        // passou da linha da mesa pela boca: vai para a caçapa mais perto
        let best = 1e9;
        for (let k = 0; k < POCKETS.length; k++) { const dx = o.x - POCKETS[k].x, dy = o.y - POCKETS[k].y, d2 = dx * dx + dy * dy; if (d2 < best) { best = d2; p = k; } }
      }
      if (p >= 0) {
        o.in = true; o.moving = false; o.vx = 0; o.vy = 0;
        out.pocketed.push({ n: o.n, p, t });
        out.events.push({ t, k: 'pocket', a: i, p });
      }
    }
    if (out.frames && steps % FRAME === 0) rec();
    if (!any) {
      let still = true;
      for (let i = 0; i < b.length; i++) if (!b[i].in && b[i].moving) { still = false; break; }
      if (still) break;
    }
  }
  if (out.frames) rec();
  out.t = steps * DT;
  out.balls = b.map(o => ({ n: o.n, x: Math.round(o.x * 1000) / 1000, y: Math.round(o.y * 1000) / 1000, in: o.in }));
  return out;
}

// a bola branca pode ficar aqui? (dentro da mesa e sem encostar em outra bola)
function freeSpot(balls, x, y, kitchen) {
  if (!(x >= R && x <= L - R && y >= R && y <= W - R)) return false;
  if (kitchen && x > HEAD_X) return false;
  for (let i = 1; i < balls.length; i++) {
    const o = balls[i];
    if (o.in) continue;
    const dx = o.x - x, dy = o.y - y;
    if (dx * dx + dy * dy < 4 * R * R * 1.02) return false;
  }
  return true;
}

module.exports = { L, W, R, POCKETS, JAWS, CM, SM, MAXV, DT, HEAD_X, FOOT, FRAME, rack, simulate, freeSpot };
