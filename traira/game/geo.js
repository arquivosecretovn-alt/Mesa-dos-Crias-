// ============================================================================
// GEOMETRIA — colisão, caminhos (BFS em grade) e linha de visão.
// Sem DOM: roda igual no navegador e no Node (servidor).
// ============================================================================
import { MAP } from './map.js';

export const PR = 16;          // raio do jogador
const HEAD = 14;               // folga para a cabeça não entrar na parede de cima
const FLOORS = MAP.floors;
const OBST = MAP.obstacles;

export function inFloor(x, y) {
  for (let i = 0; i < FLOORS.length; i++) {
    const r = FLOORS[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
  }
  return false;
}

function hitsObstacle(x, y, r) {
  for (let i = 0; i < OBST.length; i++) {
    const o = OBST[i];
    if (o.c) {
      const dx = x - o.x, dy = y - o.y, rr = o.r + r;
      if (dx * dx + dy * dy < rr * rr) return true;
    } else {
      const cx = Math.max(o.x, Math.min(x, o.x + o.w));
      const cy = Math.max(o.y, Math.min(y, o.y + o.h));
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);

export function validPos(x, y, r = PR) {
  if (!inFloor(x, y) || !inFloor(x, y - r - HEAD)) return false;
  for (let i = 0; i < 8; i++) if (!inFloor(x + DIRS[i][0] * r, y + DIRS[i][1] * r)) return false;
  return !hitsObstacle(x, y, r);
}

// Move deslizando nas paredes (eixo a eixo)
export function moveBody(p, dx, dy, r = PR) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 6));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (sx && validPos(p.x + sx, p.y, r)) p.x += sx;
    if (sy && validPos(p.x, p.y + sy, r)) p.y += sy;
  }
}

export function roomAt(x, y) {
  for (const r of MAP.rooms) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  return null;
}
export function placeName(x, y) {
  const r = roomAt(x, y);
  return r ? r.name : 'corredor';
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------------------------------------------------------------- grade
export const CELL = 20;
export const GW = Math.ceil(MAP.w / CELL);
export const GH = Math.ceil(MAP.h / CELL);
const walk = new Uint8Array(GW * GH);
for (let gy = 0; gy < GH; gy++)
  for (let gx = 0; gx < GW; gx++)
    walk[gy * GW + gx] = validPos(gx * CELL + CELL / 2, gy * CELL + CELL / 2, PR + 3) ? 1 : 0;

const cellOf = (x, y) => [Math.floor(x / CELL), Math.floor(y / CELL)];

function nearestWalkable(x, y) {
  const [cx, cy] = cellOf(x, y);
  for (let rad = 0; rad < 8; rad++) {
    let best = null, bd = Infinity;
    for (let dy = -rad; dy <= rad; dy++)
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        const gx = cx + dx, gy = cy + dy;
        if (gx < 0 || gy < 0 || gx >= GW || gy >= GH || !walk[gy * GW + gx]) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = gy * GW + gx; }
      }
    if (best !== null) return best;
  }
  return -1;
}

const prev = new Int32Array(GW * GH);
const queue = new Int32Array(GW * GH);
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function lineClear(ax, ay, bx, by, r = PR) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.ceil(d / 8));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!validPos(ax + (bx - ax) * t, ay + (by - ay) * t, r)) return false;
  }
  return true;
}

// Caminho do ponto (sx,sy) até (tx,ty): lista de pontos já suavizada
export function findPath(sx, sy, tx, ty) {
  const s = nearestWalkable(sx, sy), g = nearestWalkable(tx, ty);
  if (s < 0 || g < 0) return [];
  prev.fill(-1);
  let head = 0, tail = 0;
  queue[tail++] = s; prev[s] = s;
  while (head < tail) {
    const c = queue[head++];
    if (c === g) break;
    const cx = c % GW, cy = (c / GW) | 0;
    for (const [dx, dy] of N8) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const ni = ny * GW + nx;
      if (!walk[ni] || prev[ni] !== -1) continue;
      if (dx && dy && (!walk[cy * GW + nx] || !walk[ny * GW + cx])) continue;
      prev[ni] = c; queue[tail++] = ni;
    }
  }
  if (prev[g] === -1) return [];
  const cells = [];
  for (let c = g; ; c = prev[c]) { cells.push(c); if (c === s) break; }
  cells.reverse();
  const pts = cells.map(c => ({ x: (c % GW) * CELL + CELL / 2, y: ((c / GW) | 0) * CELL + CELL / 2 }));
  if (validPos(tx, ty)) pts.push({ x: tx, y: ty });
  // suaviza: pula pontos enquanto a linha reta estiver livre
  const out = [];
  let cur = { x: sx, y: sy }, i = 0;
  while (i < pts.length) {
    let j = i;
    while (j + 1 < pts.length && lineClear(cur.x, cur.y, pts[j + 1].x, pts[j + 1].y, PR + 2)) j++;
    out.push(pts[j]);
    cur = pts[j];
    i = j + 1;
  }
  return out;
}

export function randomWalkablePoint(rand = Math.random, inRoom = null) {
  for (let k = 0; k < 400; k++) {
    let x, y;
    if (inRoom) { x = inRoom.x + rand() * inRoom.w; y = inRoom.y + rand() * inRoom.h; }
    else { x = rand() * MAP.w; y = rand() * MAP.h; }
    if (validPos(x, y)) return { x, y };
  }
  return { x: MAP.button.x, y: MAP.button.y + 120 };
}

// ---------------------------------------------------------------- visão
// Linha de visão: o raio só atravessa piso (paredes bloqueiam, móveis não)
export function canSee(ax, ay, bx, by, radius) {
  const d = Math.hypot(bx - ax, by - ay);
  if (d > radius) return false;
  const n = Math.max(1, Math.ceil(d / 10));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (!inFloor(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
  }
  return true;
}

// Polígono de visibilidade (lista plana x,y,x,y...) para a iluminação
export function visibility(x, y, radius, rays = 240) {
  const pts = new Float32Array(rays * 2);
  const STEP = 7, WALL_BLEED = 16;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    let d = 0;
    while (d < radius) {
      const nd = d + STEP;
      if (!inFloor(x + c * nd, y + s * nd)) {
        // refina a borda
        let lo = d, hi = nd;
        for (let k = 0; k < 4; k++) {
          const m = (lo + hi) / 2;
          if (inFloor(x + c * m, y + s * m)) lo = m; else hi = m;
        }
        d = Math.min(radius, hi + WALL_BLEED);
        break;
      }
      d = nd;
    }
    d = Math.min(d, radius);
    pts[i * 2] = x + c * d;
    pts[i * 2 + 1] = y + s * d;
  }
  return pts;
}
