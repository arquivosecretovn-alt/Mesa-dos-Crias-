// Sinuca: mesa vista de cima num canvas, no estilo dos jogos de celular.
// Arraste na mesa para mirar, ajuste fino na régua, puxe a barra de força e solte para tacar.
// A tacada é reproduzida aqui com a mesma física do servidor (sinuca-phys.js).
import { PH } from './sinuca-phys.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

const { L, W, R } = PH;
const RAIL = 6.4, WOOD = 9, M = RAIL + WOOD;
const COL = { 1: '#f2c014', 2: '#1d4fd6', 3: '#d42a22', 4: '#6a2c9c', 5: '#f07818', 6: '#178a46', 7: '#8a2323', 8: '#121214' };
const COL_BR = { 1: '#d42a22', 2: '#f2c014', 3: '#178a46', 4: '#6b3b1c', 5: '#1d4fd6', 6: '#ff7fb0', 7: '#121214' };
let MODE = 'bola8';   // modo da mesa (muda as cores na sinuca brasileira)
const MEXM = () => MODE === 'mexicana' || MODE === 'mexicana2';
const ballColor = n => (MODE === 'brasileira' ? COL_BR[n] : MEXM() && n > 0 ? (n > 8 ? '#f2c014' : '#d42a22') : COL[n > 8 ? n - 8 : n]) || '#fff';
const MODE_NAME = { bola8: 'Bola 8', bola9: 'Bola 9', brasileira: 'Sinuca brasileira', dupla: 'Bola 8 em duplas', mexicana: 'Sinuca Mexicana', mexicana2: 'Sinuca Mexicana em duplas' };
const BR_NAME = { 1: 'vermelha', 2: 'amarela', 3: 'verde', 4: 'marrom', 5: 'azul', 6: 'rosa', 7: 'preta' };
const groupOf = n => (n >= 1 && n <= 7 ? 'solid' : n >= 9 ? 'stripe' : null);
const GNAME = { solid: 'lisas', stripe: 'listradas' };
const $ = s => document.querySelector(s);

export class SinucaView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.queue = [];
    this.busy = false;
    this.lastSeq = 0;
    this.dir = { x: 1, y: 0 };
    this.power = 0;
    this.spin = 0;
    this.anim = null;
    this.opp = null;
  }

  // ---------- montagem ----------
  mount(st) {
    document.getElementById('game-layer').innerHTML = `
      <div class="war-players sn-players" id="sn-players"></div>
      <div class="sn-wrap" id="sn-wrap">
        <canvas id="sn-cv"></canvas>
        <div class="sn-power" id="sn-power"><div class="sn-pw-track"><i class="sn-pw-fill"></i><span class="sn-pw-cue"></span></div><small>FORÇA</small></div>
        <div class="sn-fine" id="sn-fine" title="Ajuste fino da mira"><i></i><small>MIRA</small></div>
        <button class="sn-spin" id="sn-spin" title="Efeito na branca"><span class="sn-ball"><i></i></span><small>efeito</small></button>
        <div class="sn-banner" id="sn-banner"></div>
      </div>`;
    document.getElementById('hud').innerHTML = '';
    document.getElementById('hand').innerHTML = '';
    this.cv = $('#sn-cv');
    this.ctx = this.cv.getContext('2d');
    this.dBalls = st.balls.map(b => ({ ...b }));
    this.lastSeq = Math.max(0, ...st.ev.map(e => e.seq));
    this.queue = [];
    this.busy = false;
    this.anim = null;
    this.bg = null;
    this.initInput();
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe($('#sn-wrap'));
    this.S.onLayout = () => this.resize();
    this.resize();
    this.aimAtBall();
    window.__mdcSn = this;
  }

  resize() {
    const wrap = $('#sn-wrap');
    if (!wrap || !this.cv) return;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (w < 50 || h < 50) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.rot = h > w * 1.05; // celular em pé: mesa de pé
    const side = Math.min(64, Math.max(46, w * 0.13)); // espaço da barra de força
    const ow = L + 2 * M, oh = W + 2 * M;
    let k;
    if (this.rot) k = Math.min((w - side - 10) / oh, (h - 8) / ow);
    else k = Math.min((w - side - 10) / ow, (h - 64) / oh);
    this.k = k;
    const tw = (this.rot ? oh : ow) * k, th = (this.rot ? ow : oh) * k;
    this.ox = Math.max(4, (w - side - tw) / 2) + M * k * (this.rot ? 1 : 1);
    this.oy = (h - th) / 2 + M * k;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    this.dpr = dpr;
    this.bg = null;
    // barra de força ao lado da mesa
    const pw = $('#sn-power');
    pw.style.left = Math.min(w - side + 6, this.ox - M * k + tw + 8) + 'px';
    pw.style.top = ((h - Math.min(h * 0.62, 330)) / 2) + 'px';
    pw.style.height = Math.min(h * 0.62, 330) + 'px';
    const fine = $('#sn-fine');
    fine.style.left = pw.style.left;
    fine.style.top = (parseFloat(pw.style.top) + parseFloat(pw.style.height) + 12) + 'px';
    const spin = $('#sn-spin');
    spin.style.left = pw.style.left;
    spin.style.top = Math.max(6, parseFloat(pw.style.top) - 70) + 'px';
    this.draw();
  }

  // tabela → tela (pixels CSS)
  toScreen(x, y) { return this.rot ? { x: this.ox + y * this.k, y: this.oy + (L - x) * this.k } : { x: this.ox + x * this.k, y: this.oy + y * this.k }; }
  toTable(sx, sy) { return this.rot ? { x: L - (sy - this.oy) / this.k, y: (sx - this.ox) / this.k } : { x: (sx - this.ox) / this.k, y: (sy - this.oy) / this.k }; }
  setT(ctx) {
    const d = this.dpr, k = this.k;
    if (this.rot) ctx.setTransform(0, -k * d, k * d, 0, this.ox * d, (this.oy + L * k) * d);
    else ctx.setTransform(k * d, 0, 0, k * d, this.ox * d, this.oy * d);
  }

  // ---------- desenho ----------
  drawBg() {
    const c = document.createElement('canvas');
    c.width = this.cv.width; c.height = this.cv.height;
    const g = c.getContext('2d');
    this.setT(g);
    // madeira
    const wood = g.createLinearGradient(0, -M, 0, W + M);
    wood.addColorStop(0, '#6b3a1c'); wood.addColorStop(0.5, '#4a2410'); wood.addColorStop(1, '#2e1608');
    g.fillStyle = wood;
    rr(g, -M, -M, L + 2 * M, W + 2 * M, 7); g.fill();
    g.strokeStyle = 'rgba(255,220,160,.25)'; g.lineWidth = 0.5; rr(g, -M + 0.8, -M + 0.8, L + 2 * M - 1.6, W + 2 * M - 1.6, 6); g.stroke();
    // veios da madeira
    g.save(); g.globalAlpha = 0.09; g.strokeStyle = '#000'; g.lineWidth = 0.35;
    for (let i = 0; i < 26; i++) { const y = -M + (i / 26) * (W + 2 * M); g.beginPath(); g.moveTo(-M, y); for (let x = -M; x <= L + M; x += 12) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 0.8); g.stroke(); }
    g.restore();
    // losangos (marcas)
    g.fillStyle = '#f3e3c3';
    for (let k = 1; k < 8; k++) { if (k === 4) continue; dia(g, (L / 8) * k, -RAIL - WOOD / 2); dia(g, (L / 8) * k, W + RAIL + WOOD / 2); }
    for (let k = 1; k < 4; k++) { dia(g, -RAIL - WOOD / 2, (W / 4) * k); dia(g, L + RAIL + WOOD / 2, (W / 4) * k); }
    // tabelas (borracha)
    g.fillStyle = '#0f5e33';
    g.fillRect(-RAIL, -RAIL, L + 2 * RAIL, W + 2 * RAIL);
    // pano
    const cloth = g.createRadialGradient(L / 2, W / 2, 10, L / 2, W / 2, L * 0.62);
    cloth.addColorStop(0, '#22a058'); cloth.addColorStop(0.65, '#178347'); cloth.addColorStop(1, '#0e6235');
    g.fillStyle = cloth;
    g.fillRect(0, 0, L, W);
    // sombra das tabelas no pano
    const sh = (x, y, w, h, x1, y1, x2, y2) => { const gr = g.createLinearGradient(x1, y1, x2, y2); gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h); };
    sh(0, 0, L, 3, 0, 0, 0, 3); sh(0, W - 3, L, 3, 0, W, 0, W - 3); sh(0, 0, 3, W, 0, 0, 3, 0); sh(L - 3, 0, 3, W, L, 0, L - 3, 0);
    // textura do feltro
    g.save(); g.globalAlpha = 0.06;
    for (let i = 0; i < 1400; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(Math.random() * L, Math.random() * W, 0.35, 0.35); }
    g.restore();
    // borracha das tabelas com chanfro nas caçapas
    g.fillStyle = '#137a40';
    const cush = (pts) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fill(); };
    const c2 = 2.2;
    cush([[PH.CM, 0], [L / 2 - PH.SM, 0], [L / 2 - PH.SM - 1.2, -c2], [PH.CM - c2, -c2]]);
    cush([[L / 2 + PH.SM, 0], [L - PH.CM, 0], [L - PH.CM + c2, -c2], [L / 2 + PH.SM + 1.2, -c2]]);
    cush([[PH.CM, W], [L / 2 - PH.SM, W], [L / 2 - PH.SM - 1.2, W + c2], [PH.CM - c2, W + c2]]);
    cush([[L / 2 + PH.SM, W], [L - PH.CM, W], [L - PH.CM + c2, W + c2], [L / 2 + PH.SM + 1.2, W + c2]]);
    cush([[0, PH.CM], [0, W - PH.CM], [-c2, W - PH.CM + c2], [-c2, PH.CM - c2]]);
    cush([[L, PH.CM], [L, W - PH.CM], [L + c2, W - PH.CM + c2], [L + c2, PH.CM - c2]]);
    // linha de saída e marca do pé
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 0.3;
    g.beginPath(); g.moveTo(PH.HEAD_X, 0); g.lineTo(PH.HEAD_X, W); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(PH.FOOT.x, PH.FOOT.y, 0.6, 0, 7); g.fill();
    g.beginPath(); g.arc(PH.HEAD_X, W / 2, 0.6, 0, 7); g.fill();
    // caçapas
    PH.POCKETS.forEach(P => {
      const r = P.r * 0.98;
      const gr = g.createRadialGradient(P.x, P.y, 0, P.x, P.y, r);
      gr.addColorStop(0, '#000'); gr.addColorStop(0.75, '#0a0a0a'); gr.addColorStop(1, '#2a2a2a');
      g.fillStyle = gr; g.beginPath(); g.arc(P.x, P.y, r, 0, 7); g.fill();
      g.strokeStyle = 'rgba(190,150,80,.55)'; g.lineWidth = 0.6; g.beginPath(); g.arc(P.x, P.y, r + 0.3, 0, 7); g.stroke();
    });
    this.bg = c;
  }

  draw() {
    const ctx = this.ctx;
    if (!ctx || !this.k) return;
    if (!this.bg) this.drawBg();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    ctx.drawImage(this.bg, 0, 0);
    this.setT(ctx);
    const st = this.st;
    const balls = this.anim ? this.anim.cur : this.dBalls;
    // área da bola na mão no break
    const canPlace = st && st.myTurn && st.hand && !this.anim && !this.busy;
    if (canPlace && st.kitchen) { ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(0, 0, PH.HEAD_X, W); }
    // sombras
    balls.forEach(b => { if (b.in) return; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(b.x + 0.7, b.y + 0.9, R * 1.02, R * 0.92, 0, 0, 7); ctx.fill(); });
    // mira
    const aiming = st && st.phase === 'playing' && !this.anim && !this.busy;
    if (aiming && st.myTurn && !balls[0].in && !this.dragCue) this.drawGuide(ctx, balls, this.dir, true);
    else if (aiming && this.opp && !st.myTurn && Date.now() - this.opp.at < 4000) this.drawGuide(ctx, balls, this.opp, false);
    balls.forEach(b => { if (!b.in) this.drawBall(ctx, b); });
    if (canPlace && !balls[0].in) {
      const c = balls[0];
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 0.35; ctx.setLineDash([1, 0.8]);
      ctx.beginPath(); ctx.arc(c.x, c.y, R + 1.6, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      this.drawHand(ctx, c);
    }
    if (aiming && !balls[0].in && !this.dragCue) {
      if (st.myTurn) this.drawCue(ctx, balls[0], this.dir, this.power);
      else if (this.opp && Date.now() - this.opp.at < 4000) this.drawCue(ctx, { x: this.opp.x || balls[0].x, y: this.opp.y || balls[0].y }, this.opp, this.opp.p);
    }
    if (this.anim && this.anim.cueT != null) this.drawCue(ctx, this.anim.start[0], this.anim.shot, Math.max(0, 1 - this.anim.cueT) * this.anim.shot.p);
  }

  drawBall(ctx, b) {
    const n = b.n;
    ctx.save();
    ctx.translate(b.x, b.y);
    if (this.rot) ctx.rotate(Math.PI / 2);
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.save(); ctx.clip();
    if (n === 0) { ctx.fillStyle = '#f7f4ea'; ctx.fillRect(-R, -R, 2 * R, 2 * R); }
    else if (n > 8 && MODE !== 'brasileira' && !MEXM()) {
      ctx.fillStyle = '#f7f4ea'; ctx.fillRect(-R, -R, 2 * R, 2 * R);
      ctx.fillStyle = ballColor(n); ctx.fillRect(-R, -R * 0.56, 2 * R, R * 1.12);
    } else { ctx.fillStyle = ballColor(n); ctx.fillRect(-R, -R, 2 * R, 2 * R); }
    if (n > 0 && !MEXM()) {
      ctx.fillStyle = '#fbf8ef'; ctx.beginPath(); ctx.arc(0, 0, R * 0.47, 0, 7); ctx.fill();
      ctx.fillStyle = '#151515'; ctx.font = `800 ${(R * (n > 9 ? 0.56 : 0.62)).toFixed(2)}px Outfit, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(n), 0, R * 0.04);
    } else { ctx.fillStyle = 'rgba(200,30,30,.55)'; ctx.beginPath(); ctx.arc(0, 0, R * 0.14, 0, 7); ctx.fill(); }
    // volume: luz em cima à esquerda, sombra embaixo
    const gr = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.05, 0, 0, R * 1.05);
    gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(0.22, 'rgba(255,255,255,.12)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = gr; ctx.fillRect(-R, -R, 2 * R, 2 * R);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.18; ctx.stroke();
    ctx.restore();
  }

  drawHand(ctx, c) {
    ctx.save(); ctx.translate(c.x, c.y); if (this.rot) ctx.rotate(Math.PI / 2);
    ctx.font = `${(R * 1.6).toFixed(1)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.9; ctx.fillText('✋', R * 1.5, -R * 1.5);
    ctx.restore();
  }

  // linha guia com bola fantasma e desvios (como nos jogos de celular)
  drawGuide(ctx, balls, d, mine) {
    const c = balls[0];
    const hit = this.cast(balls, c.x, c.y, d.dx ?? d.x, d.dy ?? d.y);
    const dx = d.dx ?? d.x, dy = d.dy ?? d.y;
    const gx = c.x + dx * hit.t, gy = c.y + dy * hit.t;
    const st = this.st;
    let bad = false;
    if (hit.ball && mine && st) bad = st.breakShot ? false : !(st.targets || []).includes(hit.ball.n);
    ctx.strokeStyle = mine ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.4)';
    ctx.lineWidth = 0.32;
    ctx.beginPath(); ctx.moveTo(c.x + dx * R, c.y + dy * R); ctx.lineTo(gx, gy); ctx.stroke();
    ctx.beginPath(); ctx.arc(gx, gy, R, 0, 7); ctx.stroke();
    if (bad) {
      ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(gx - 1.6, gy - 1.6); ctx.lineTo(gx + 1.6, gy + 1.6); ctx.moveTo(gx + 1.6, gy - 1.6); ctx.lineTo(gx - 1.6, gy + 1.6); ctx.stroke();
      return;
    }
    if (hit.ball) {
      const nx = (hit.ball.x - gx) / (2 * R), ny = (hit.ball.y - gy) / (2 * R);
      const cos = dx * nx + dy * ny;
      const len = 5 + 11 * cos; // guia curta: precisa de pontaria
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath(); ctx.moveTo(hit.ball.x, hit.ball.y); ctx.lineTo(hit.ball.x + nx * len, hit.ball.y + ny * len); ctx.stroke();
      // a branca sai pela tangente
      let tx = dx - cos * nx, ty = dy - cos * ny;
      const tl = Math.sqrt(tx * tx + ty * ty);
      if (tl > 0.05) {
        tx /= tl; ty /= tl;
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([0.9, 0.9]);
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + tx * 7 * tl, gy + ty * 7 * tl); ctx.stroke(); ctx.setLineDash([]);
      }
    } else if (hit.rail) {
      // reflexo na tabela
      const rx = hit.rail === 'x' ? -dx : dx, ry = hit.rail === 'y' ? -dy : dy;
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([0.9, 0.9]);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + rx * 9, gy + ry * 9); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  cast(balls, x, y, dx, dy) {
    let best = { t: 1e9, ball: null, rail: null };
    for (let i = 1; i < balls.length; i++) {
      const b = balls[i];
      if (b.in) continue;
      const fx = x - b.x, fy = y - b.y;
      const bq = fx * dx + fy * dy, cq = fx * fx + fy * fy - 4 * R * R;
      const disc = bq * bq - cq;
      if (disc < 0) continue;
      const t = -bq - Math.sqrt(disc);
      if (t > 0.01 && t < best.t) best = { t, ball: b, rail: null };
    }
    const tx = dx > 0 ? (L - R - x) / dx : dx < 0 ? (R - x) / dx : 1e9;
    const ty = dy > 0 ? (W - R - y) / dy : dy < 0 ? (R - y) / dy : 1e9;
    if (tx < best.t) best = { t: tx, ball: null, rail: 'x' };
    if (ty < best.t) best = { t: ty, ball: null, rail: 'y' };
    best.t = Math.max(0, best.t);
    return best;
  }

  drawCue(ctx, c, d, p) {
    const dx = d.dx ?? d.x, dy = d.dy ?? d.y;
    const back = R + 1.2 + (p || 0) * 22;
    const len = 140;
    const px = -dy, py = dx;
    const seg = (a, b, w1, w2, fill) => {
      const ax = c.x - dx * a, ay = c.y - dy * a, bx = c.x - dx * b, by = c.y - dy * b;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(ax + px * w1, ay + py * w1); ctx.lineTo(bx + px * w2, by + py * w2); ctx.lineTo(bx - px * w2, by - py * w2); ctx.lineTo(ax - px * w1, ay - py * w1);
      ctx.closePath(); ctx.fill();
    };
    // sombra do taco
    ctx.save(); ctx.translate(1.4, 2); seg(back, back + len, 0.55, 1.3, 'rgba(0,0,0,.28)'); ctx.restore();
    const wood = ctx.createLinearGradient(c.x - px * 1.2, c.y - py * 1.2, c.x + px * 1.2, c.y + py * 1.2);
    wood.addColorStop(0, '#8a5a2a'); wood.addColorStop(0.45, '#e6c48a'); wood.addColorStop(1, '#7a4a1e');
    seg(back, back + 1.2, 0.5, 0.52, '#3a6fd8');        // ponta (giz azul)
    seg(back + 1.2, back + 3.2, 0.52, 0.55, '#f4efe2');  // virola
    seg(back + 3.2, back + 88, 0.55, 0.95, wood);        // haste
    seg(back + 88, back + 92, 0.95, 1.0, '#d9b45a');     // anel
    seg(back + 92, back + len, 1.0, 1.3, '#1d1410');     // cabo
    seg(back + 100, back + 118, 1.06, 1.2, '#7a1f1f');
  }

  // ---------- controles ----------
  initInput() {
    const cv = this.cv;
    const pt = e => { const r = cv.getBoundingClientRect(); return this.toTable(e.clientX - r.left, e.clientY - r.top); };
    let mode = null;
    cv.addEventListener('pointerdown', e => {
      const st = this.st;
      if (!st || !st.myTurn || this.anim || this.busy) return;
      const p = pt(e);
      const c = this.dBalls[0];
      try { cv.setPointerCapture(e.pointerId); } catch { /* */ }
      if (st.hand && Math.hypot(p.x - c.x, p.y - c.y) < R * 3.2) { mode = 'place'; this.dragCue = { x: c.x, y: c.y }; return; }
      mode = 'aim';
      this.aimTo(p);
    });
    cv.addEventListener('pointermove', e => {
      if (!mode) return;
      const p = pt(e);
      if (mode === 'aim') this.aimTo(p);
      else if (mode === 'place') {
        const x = Math.max(R, Math.min(this.st.kitchen ? PH.HEAD_X : L - R, p.x)), y = Math.max(R, Math.min(W - R, p.y));
        if (PH.freeSpot(this.dBalls, x, y, this.st.kitchen)) { this.dBalls[0] = { ...this.dBalls[0], x, y, in: false }; this.draw(); }
      }
    });
    const up = () => {
      if (mode === 'place') {
        const c = this.dBalls[0];
        this.dragCue = null;
        this.app.emit('table:action', { type: 'place', x: c.x, y: c.y }).then(r => { if (r.error) { this.app.toast(r.error, true); this.dBalls[0] = { ...this.st.balls[0] }; this.draw(); } });
        play('chip');
        this.sendAim();
      }
      mode = null;
      this.draw();
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    // força: puxa para baixo e solta
    const pw = $('#sn-power');
    let pwOn = false, y0 = 0;
    const track = pw.querySelector('.sn-pw-track');
    const setP = e => {
      const r = track.getBoundingClientRect();
      this.power = Math.max(0, Math.min(1, (e.clientY - y0) / (r.height * 0.92)));
      pw.style.setProperty('--p', this.power.toFixed(3));
      this.draw();
      this.sendAim();
    };
    pw.addEventListener('pointerdown', e => {
      if (!this.st || !this.st.myTurn || this.anim || this.busy || this.dBalls[0].in) return;
      pwOn = true; y0 = Math.min(e.clientY, track.getBoundingClientRect().top + 12);
      try { pw.setPointerCapture(e.pointerId); } catch { /* */ }
      setP(e);
    });
    pw.addEventListener('pointermove', e => { if (pwOn) setP(e); });
    const release = () => {
      if (!pwOn) return;
      pwOn = false;
      const p = this.power;
      this.power = 0;
      pw.style.setProperty('--p', 0);
      if (p < 0.03) { this.draw(); return; }
      this.shoot(p);
    };
    pw.addEventListener('pointerup', release);
    pw.addEventListener('pointercancel', () => { pwOn = false; this.power = 0; pw.style.setProperty('--p', 0); this.draw(); });
    // ajuste fino: arrasta para girar devagar
    const fine = $('#sn-fine');
    let fy = null;
    fine.addEventListener('pointerdown', e => { fy = e.clientY; try { fine.setPointerCapture(e.pointerId); } catch { /* */ } });
    fine.addEventListener('pointermove', e => {
      if (fy == null || !this.st || !this.st.myTurn) return;
      const a = (e.clientY - fy) * 0.0016;
      fy = e.clientY;
      const c = Math.cos(a), s = Math.sin(a);
      this.dir = { x: this.dir.x * c - this.dir.y * s, y: this.dir.x * s + this.dir.y * c };
      fine.style.setProperty('--o', ((parseFloat(fine.style.getPropertyValue('--o')) || 0) + a * 400) + 'px');
      this.draw();
      this.sendAim();
    });
    fine.addEventListener('pointerup', () => { fy = null; });
    fine.addEventListener('pointercancel', () => { fy = null; });
    // efeito: normal → segue → puxa
    $('#sn-spin').onclick = () => {
      this.spin = this.spin === 0 ? 0.75 : this.spin > 0 ? -0.75 : 0;
      $('#sn-spin').style.setProperty('--sy', (-this.spin * 9).toFixed(1) + 'px');
      $('#sn-spin').querySelector('small').textContent = this.spin > 0 ? 'segue ▲' : this.spin < 0 ? 'puxa ▼' : 'efeito';
      $('#sn-spin').classList.toggle('on', this.spin !== 0);
      play('click');
    };
  }

  aimTo(p) {
    const c = this.dBalls[0];
    const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
    if (d < R * 0.8) return;
    this.dir = { x: dx / d, y: dy / d };
    this.draw();
    this.sendAim();
  }

  sendAim() {
    const now = Date.now();
    if (now - (this._aimAt || 0) < 70) { clearTimeout(this._aimT); this._aimT = setTimeout(() => this.sendAim(), 80); return; }
    this._aimAt = now;
    const c = this.dBalls[0];
    this.app.raw('table:aim', { dx: this.dir.x, dy: this.dir.y, p: this.power, x: c.x, y: c.y });
  }

  onAim(d) {
    if (!this.st || d.seat === this.st.you) return;
    const l = Math.hypot(d.dx, d.dy) || 1;
    this.opp = { dx: d.dx / l, dy: d.dy / l, p: d.p, x: d.x, y: d.y, at: Date.now() };
    if (!this.anim) this.draw();
  }

  // mira inicial: na bola mais perto que vale
  aimAtBall() {
    const st = this.st;
    if (!st) return;
    const c = this.dBalls[0];
    let best = null;
    const tg = st.targets || [];
    this.dBalls.forEach(b => {
      if (b.in || b.n === 0) return;
      if (tg.length && !tg.includes(b.n)) return;
      const d = Math.hypot(b.x - c.x, b.y - c.y);
      if (!best || d < best.d) best = { d, b };
    });
    if (best) this.dir = { x: (best.b.x - c.x) / best.d, y: (best.b.y - c.y) / best.d };
    this.draw();
  }

  shoot(p) {
    this.locked = true;
    play('cue');
    if (this.app.settings().vibrate) vibrate(18);
    this.app.emit('table:action', { type: 'shoot', dx: this.dir.x, dy: this.dir.y, p, spin: this.spin }).then(r => {
      this.locked = false;
      if (r.error) { this.app.toast(r.error, true); this.draw(); }
    });
  }

  // ---------- estado e animação ----------
  update(st) {
    const prev = this.st;
    this.st = st;
    MODE = st.smode || 'bola8';
    const rebuilt = this.S.configure({ key: 'sinuca:' + st.id, n: 2, you: st.you, handSpace: 0, kind: 'sinuca' });
    if (rebuilt || !prev || prev.id !== st.id || !document.getElementById('sn-cv')) {
      this.mount(st);
    } else {
      const evs = st.ev.filter(e => e.seq > this.lastSeq);
      this.lastSeq = Math.max(this.lastSeq, ...st.ev.map(e => e.seq));
      if (evs.some(e => e.type === 'start')) { this.queue = []; this.anim = null; this.dBalls = st.balls.map(b => ({ ...b })); this.hideResult(); this.aimAtBall(); }
      else this.queue.push(...evs);
      if (!this.busy) this.runQueue();
      // bola na mão mexida pelo outro jogador ou posição nova
      if (!this.busy && !this.queue.length && !this.dragCue) { this.dBalls = st.balls.map(b => ({ ...b })); }
    }
    if (prev && !prev.myTurn && st.myTurn && st.phase === 'playing') {
      play('turn'); if (this.app.settings().vibrate) vibrate([20, 40, 20]);
      if (!this.busy) this.aimAtBall();
    }
    this.renderPlayers(st);
    this.renderDock(st);
    $('#sn-wrap').classList.toggle('mine', !!st.myTurn);
    if (st.phase !== 'ended') this.hideResult();
    this.draw();
  }

  async runQueue() {
    this.busy = true;
    while (this.queue.length) {
      const e = this.queue.shift();
      try { await this.play(e, this.queue.length); } catch (err) { console.error(err); }
    }
    this.busy = false;
    if (this.st) {
      this.dBalls = this.st.balls.map(b => ({ ...b }));
      if (this.st.myTurn) this.aimAtBall();
      this.renderDock(this.st);
      this.draw();
    }
  }

  wait(ms) { return new Promise(r => setTimeout(r, this.S.ms(ms))); }

  async play(e, backlog) {
    const st = this.st;
    const nm = s => (st.seats[s] ? esc(st.seats[s].name) : 'Jogador');
    switch (e.type) {
      case 'shot': await this.animateShot(e, backlog > 1); break;
      case 'timeout': this.banner(`⏰ ${nm(e.seat)} demorou: bola na mão para o adversário`); break;
      case 'end': await this.wait(400); this.showResult(this.st); break;
      default: break;
    }
  }

  animateShot(e, fast) {
    return new Promise(res => {
      const sim = PH.simulate(e.start, e.shot, { frames: true });
      const frames = sim.frames;
      const evs = sim.events.slice();
      const start = e.start.map(b => ({ ...b }));
      if (fast) { this.dBalls = sim.balls.map(b => ({ ...b })); this.afterShot(e, sim); res(); return; }
      if (e.seat !== st0(this)) play('cue');
      this.anim = { cur: start.map(b => ({ ...b })), start, shot: e.shot, cueT: 0 };
      const t0 = performance.now();
      const PULL = 140; // taco indo para a bola
      const step = now => {
        const el = (now - t0) / this.S.ms(1000) * 1000;
        if (el < PULL) { this.anim.cueT = el / PULL; this.draw(); requestAnimationFrame(step); return; }
        this.anim.cueT = null;
        const t = (el - PULL) / 1000;
        const fi = Math.min(frames.length - 1, Math.floor(t * 60));
        const f = frames[fi];
        this.anim.cur.forEach((b, i) => { if (f[2 * i] < -500) b.in = true; else { b.x = f[2 * i]; b.y = f[2 * i + 1]; b.in = false; } });
        while (evs.length && evs[0].t <= t) {
          const v = evs.shift();
          if (v.k === 'hit') play('ball', v.v / 300);
          else if (v.k === 'rail') { if (v.v > 30) play('cushion', v.v / 300); }
          else if (v.k === 'pocket') { play('pocket'); this.pocketFx(v); }
        }
        this.draw();
        if (fi < frames.length - 1) requestAnimationFrame(step);
        else { this.anim = null; this.dBalls = sim.balls.map(b => ({ ...b })); this.afterShot(e, sim); setTimeout(res, this.S.ms(350)); }
      };
      requestAnimationFrame(step);
    });
  }

  pocketFx(v) {
    const P = PH.POCKETS[v.p];
    const s = this.toScreen(P.x, P.y);
    const el = document.createElement('div');
    el.className = 'sn-pop';
    el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
    const n = this.anim ? this.anim.cur[v.a].n : v.a;
    el.innerHTML = n === 0 ? '⚪' : `<span class="snb ${n > 8 && !MEXM() ? 'st' : ''}" style="--c:${ballColor(n)}"><b>${MEXM() ? '' : n}</b></span>`;
    $('#sn-wrap').appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  afterShot(e, sim) {
    const st = this.st;
    const r = e.res;
    const nm = s => (st.seats[s] ? esc(st.seats[s].name) : 'Jogador');
    if (r.end) return;
    if (r.foul) { this.banner(`⚠️ Falta: ${esc(r.why)}<small>${r.penalty ? `+${r.penalty} pontos e ` : ''}bola na mão para ${nm(r.next)}</small>`, true); play('lose'); }
    else if (r.points) { this.banner(`🎯 ${nm(e.seat)} +${r.points}${st.free ? '<small>Bola livre: pode mirar em qualquer bola</small>' : ''}`); play('chips'); }
    else if (r.groupSet) this.banner(`🎱 ${st.smode === 'dupla' ? `A dupla de ${nm(e.seat)}` : nm(e.seat)} fica com as <b>${GNAME[r.groupSet]}</b>`);
    else if (r.next === e.seat && r.pocketed.length) { this.banner(`✅ ${nm(e.seat)} continua!`); play('chips'); }
    else if (r.respot8) this.banner('🎱 A 8 caiu no break e voltou para a mesa');
  }

  banner(html, bad) {
    const b = $('#sn-banner');
    if (!b) return;
    b.innerHTML = html;
    b.classList.toggle('bad', !!bad);
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this._bt);
    this._bt = setTimeout(() => b.classList.remove('show'), 2600);
  }

  // ---------- jogadores e barra de baixo ----------
  renderPlayers(st) {
    const el = $('#sn-players');
    if (!el) return;
    const n = st.maxSeats || 2, duo = st.smode === 'dupla' || st.smode === 'mexicana2', br = st.smode === 'brasileira', mex = st.smode === 'mexicana' || st.smode === 'mexicana2';
    const chip = i => {
      const p = st.seats[i];
      if (!p) return st.you < 0 ? `<button class="wp empty" data-sit="${i}"><span class="wp-av">＋</span><span class="wp-info"><b>Sentar</b><small>${duo ? `dupla ${i % 2 ? 'B' : 'A'}` : `lugar ${i + 1}`}</small></span></button>` : `<div class="wp empty"><span class="wp-av">…</span><span class="wp-info"><b>Esperando</b><small>${duo ? `dupla ${i % 2 ? 'B' : 'A'}` : 'adversário'}</small></span></div>`;
      const g = p.group, tray = p.tray || [];
      const balls = tray.length ? tray.map(b => `<span class="snb mini ${b.n > 8 && !br && !mex ? 'st' : ''} ${b.n === 8 && g ? 'eight' : ''} ${b.gone ? 'gone' : ''} ${b.n === 8 && g && p.left === 0 ? 'go' : ''}" style="--c:${ballColor(b.n)}"></span>`).join('') : '<small class="sn-open">mesa aberta</small>';
      const turn = st.turn === i;
      return `<div class="wp sn-p ${turn ? 'turn' : ''} ${i === st.you ? 'me' : ''} ${duo ? 'duo' : ''}" data-seat="${i}" style="--c:${p.pc || '#888'}">
        <span class="wp-av">${avatarHTML(p.name, p.photo)}</span>
        <span class="wp-info"><b>${esc(p.name)}${i === st.you ? ' (você)' : ''}${g ? ` <em class="sn-g">${mex ? (g === 'solid' ? 'vermelhas' : 'amarelas') : GNAME[g]}</em>` : ''}${br ? ` <em class="sn-g sn-pts">${(st.score || [0, 0])[i]} pts</em>` : ''}</b>${duo && i > 1 ? '' : `<span class="sn-balls">${balls}</span>`}</span>
        ${turn ? '<i class="wp-time"></i>' : ''}</div>`;
    };
    const html = duo ? `<div class="sn-team a">${chip(0)}${chip(2)}</div><span class="sn-vs">VS</span><div class="sn-team b">${chip(1)}${chip(3)}</div>`
      : [...Array(n).keys()].map(chip).join('<span class="sn-vs">VS</span>');
    if (el.innerHTML !== html) {
      el.innerHTML = html;
      el.querySelectorAll('[data-sit]').forEach(b => { b.onclick = () => this.app.emit('table:sit', { seat: Number(b.dataset.sit) }).then(r => r.error && this.app.toast(r.error, true)); });
      this._tkey = null;
    }
    const tk = st.turn >= 0 ? st.turn + ':' + Math.round((Date.now() + st.turnLeft) / 1500) : '';
    if (tk !== this._tkey) {
      this._tkey = tk;
      const t = el.querySelector('.wp-time');
      if (t) { t.classList.remove('run'); t.style.setProperty('--t', Math.round(st.turnLeft) + 'ms'); void t.offsetWidth; requestAnimationFrame(() => t.classList.add('run')); }
    }
    this.S.seatPos = st.seats.map((p, i) => { const a = el.querySelector(`[data-seat="${i}"] .wp-av`); return a ? this.S.rel(a) : { x: 0, y: 0 }; });
    const bar = document.getElementById('emo-bar');
    const mine = st.you >= 0 ? el.querySelector(`[data-seat="${st.you}"]`) : null;
    if (mine && bar) {
      const r = this.S.rel(mine);
      bar.classList.remove('rev'); bar.classList.add('down');
      bar.style.left = Math.min(this.S.stage.clientWidth - 24, r.x + mine.offsetWidth / 2 + 20) + 'px';
      bar.style.top = (r.y + 2) + 'px';
      bar.classList.add('show');
    } else if (bar) bar.classList.remove('show');
  }

  renderDock(st) {
    document.getElementById('dock').classList.remove('my-turn');
    const wb = document.getElementById('wait-bar');
    let html;
    const me = st.you >= 0 ? st.seats[st.you] : null;
    if (st.phase === 'waiting') html = `<div class="wait-msg">${st.started ? 'Arrumando o triângulo…' : `🎱 Esperando a partida começar · ${MODE_NAME[st.smode] || 'Bola 8'}`}</div>`;
    else if (st.phase === 'ended') html = '<div class="wait-msg">Fim de jogo!</div>';
    else if (!st.myTurn) {
      const t = st.turn >= 0 && st.seats[st.turn] ? st.seats[st.turn].name : '…';
      html = `<div class="wait-msg wmsg">🎱 Vez de ${esc(t)}${st.hand ? ' · bola na mão' : ''}${me && me.group ? `<small>Você: ${GNAME[me.group]} (${me.left} ${me.left === 1 ? 'falta' : 'faltam'})</small>` : st.smode === 'brasileira' ? `<small>${MODE_NAME[st.smode]} · ${(st.score || [0, 0]).join(' × ')}</small>` : ''}</div>`;
    } else {
      const goal = st.goal || '';
      html = `<div class="wait-msg go wmsg">${st.hand ? '✋ Arraste a branca e mire' : '🎯 Mire na mesa e puxe a força'}<small>${goal}</small></div>`;
    }
    if (wb.innerHTML !== html) wb.innerHTML = html;
    document.getElementById('my-hand-name').classList.remove('show');
    const pw = $('#sn-power');
    if (pw) pw.classList.toggle('off', !(st.myTurn && !this.busy));
  }

  showResult(st) {
    const r = st.result;
    if (!r || st.phase !== 'ended') return;
    const w = st.seats[r.winner];
    const ov = document.getElementById('overlay');
    const mine = (r.winners || [r.winner]).includes(st.you);
    const why = { '8': 'encaçapou a 8 no fim', '8cedo': 'o adversário encaçapou a 8 antes da hora', falta8: 'o adversário fez falta na 8', abandono: 'o adversário saiu', '9': 'encaçapou a 9', mex: 'matou as 4 primeiro', branca: 'o adversário matou a branca',
      mesa: `mesa limpa · ${(r.score || []).join(' × ')}`, virada: `sem chance de virada · ${(r.score || []).join(' × ')}` }[r.reason] || '';
    const wn = r.team != null ? (r.winners || []).map(s => (st.seats[s] ? esc(st.seats[s].name) : '')).filter(Boolean).join(' e ') : null;
    ov.innerHTML = `<div class="ov-card ${mine ? 'good' : ''}">
      ${w ? `<div class="ov-winner"><span class="mini-av big">${avatarHTML(w.name, w.photo)}</span></div>` : ''}
      <h3>${wn ? `${wn} venceram! 🎱` : w ? `${esc(w.name)} venceu! 🎱` : 'Fim de jogo'}</h3>
      <div class="ov-sub">${esc(why)}</div>
      <div class="ov-sub">Revanche em instantes</div></div>`;
    ov.classList.add('show');
    if (mine) { this.app.confetti(); play('win'); } else if (st.you >= 0) play('lose');
  }

  hideResult() { const ov = document.getElementById('overlay'); if (ov) ov.classList.remove('show'); }
  deactivate() { this.hideResult(); }
}

function st0(v) { return v.st ? v.st.you : -1; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function dia(g, x, y) { g.beginPath(); g.moveTo(x, y - 0.9); g.lineTo(x + 0.6, y); g.lineTo(x, y + 0.9); g.lineTo(x - 0.6, y); g.closePath(); g.fill(); }
