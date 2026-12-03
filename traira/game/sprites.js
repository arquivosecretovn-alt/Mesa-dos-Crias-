// ============================================================================
// SPRITES — os "crias": boné, moletom, olhão. Tudo desenhado em canvas.
// (x, y) = ponto dos pés. Para mudar o visual dos personagens, é aqui.
// ============================================================================
import { THEME, shade } from './theme.js';

const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function playerColor(i) { return THEME.players[i % THEME.players.length].body; }
export function skinColor(i) { return THEME.skins[i % THEME.skins.length]; }

// opts: { color, skin, hat, face, facing, step, moving, t, alpha, scale, eyes:'normal'|'x', bob }
export function drawCrew(ctx, x, y, o = {}) {
  const body = playerColor(o.color ?? 0);
  const skin = skinColor(o.skin ?? 0);
  const f = o.facing ?? 1;
  const sc = o.scale ?? 1;
  const ol = THEME.outline;
  const lw = 2.6;
  const ph = o.moving ? (o.step ?? 0) * 0.11 : 0;
  const swing = o.moving ? Math.sin(ph) : 0;
  const bob = o.moving ? Math.abs(Math.cos(ph)) * 2.2 : Math.sin((o.t ?? 0) * 2.4 + (o.color ?? 0)) * 0.6;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * f, sc);
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;

  // sombra
  if (!o.noShadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(0, 1, 17, 6, 0, 0, TAU); ctx.fill();
  }

  ctx.translate(0, -bob);
  ctx.lineWidth = lw; ctx.strokeStyle = ol; ctx.lineJoin = 'round';

  // pernas
  ctx.fillStyle = THEME.pants;
  for (const side of [-1, 1]) {
    const off = side * swing * 4;
    rr(ctx, side * 6.5 - 4.5 + off, -11, 9, 12 + bob * 0.4, 4);
    ctx.fill(); ctx.stroke();
    // tênis
    ctx.fillStyle = '#f2f4fa';
    rr(ctx, side * 6.5 - 5 + off + 1.5, -2 + bob * 0.4, 10, 5, 2.5);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = THEME.pants;
  }

  // braço de trás
  ctx.fillStyle = shade(body, -0.22);
  rr(ctx, -17 - swing * 2.5, -29, 8, 17, 4); ctx.fill(); ctx.stroke();

  // moletom
  ctx.fillStyle = body;
  rr(ctx, -14, -34, 28, 26, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = shade(body, -0.18);
  rr(ctx, -12.5, -17, 25, 7.5, 4); ctx.fill();          // barra
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, -10, -31, 7, 12, 3.5); ctx.fill();            // brilho
  if (o.back) {
    // capuz caído nas costas
    ctx.fillStyle = shade(body, -0.25);
    ctx.beginPath(); ctx.ellipse(0, -30, 11, 6, 0, 0, TAU); ctx.fill();
  } else {
    ctx.strokeStyle = shade(body, -0.35); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-1, -27); ctx.lineTo(-1, -17); ctx.stroke(); // zíper
    ctx.strokeStyle = '#f2f4fa'; ctx.lineWidth = 1.4;                         // cordinhas do capuz
    ctx.beginPath(); ctx.moveTo(-5, -32); ctx.lineTo(-5.5, -25); ctx.moveTo(3, -32); ctx.lineTo(3.5, -25); ctx.stroke();
  }
  // luz de contorno
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(-4, -21, 13, Math.PI * 1.05, Math.PI * 1.4); ctx.stroke();
  ctx.strokeStyle = ol; ctx.lineWidth = lw;

  // braço da frente
  ctx.fillStyle = shade(body, -0.06);
  rr(ctx, 9 + swing * 2.5, -29, 8, 17, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(13 + swing * 2.5, -11.5, 3.6, 0, TAU); ctx.fill(); ctx.stroke();

  // cabeça
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(1, -45, 13.5, 0, TAU); ctx.fill(); ctx.stroke();

  if (o.back) {
    drawHat(ctx, o.hat || 'cap', body, true);
    ctx.restore();
    return;
  }

  // olhos
  if (o.eyes === 'x') {
    ctx.strokeStyle = ol; ctx.lineWidth = 2.2;
    for (const ex of [4, 10.5]) {
      ctx.beginPath(); ctx.moveTo(ex - 2.6, -42.5); ctx.lineTo(ex + 2.6, -37.5); ctx.moveTo(ex + 2.6, -42.5); ctx.lineTo(ex - 2.6, -37.5); ctx.stroke();
    }
  } else {
    const blink = ((o.t ?? 0) + (o.color ?? 0) * 0.37) % 3.7 < 0.12;
    ctx.fillStyle = ol;
    for (const ex of [4.5, 11]) {
      ctx.beginPath(); ctx.ellipse(ex, -40, 2.4, blink ? 0.6 : 3.4, 0, 0, TAU); ctx.fill();
      if (!blink) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + 0.8, -41.4, 1, 0, TAU); ctx.fill(); ctx.fillStyle = ol; }
    }
    // bochecha
    ctx.fillStyle = 'rgba(255,110,110,0.28)';
    ctx.beginPath(); ctx.ellipse(-1.5, -35.5, 3, 1.8, 0, 0, TAU); ctx.fill();
  }
  drawFace(ctx, o.face || 'none');
  drawHat(ctx, o.hat || 'cap', body, false);

  ctx.restore();
}

// ---------------------------------------------------------------- acessórios
// Chapéus e rostos. Para criar um novo: adicione em HATS/FACES e um case abaixo.
export const HATS = [
  { id: 'cap', name: 'Boné' }, { id: 'capBack', name: 'Boné pra trás' }, { id: 'beanie', name: 'Touca' },
  { id: 'bucket', name: 'Bucket' }, { id: 'crown', name: 'Coroa' }, { id: 'phones', name: 'Fone' },
  { id: 'mohawk', name: 'Moicano' }, { id: 'hair', name: 'Cabelo' }, { id: 'antenna', name: 'Antena' },
];
export const FACES = [
  { id: 'none', name: 'Nada' }, { id: 'shades', name: 'Óculos escuros' }, { id: 'glasses', name: 'Óculos' },
  { id: 'stache', name: 'Bigode' }, { id: 'bandaid', name: 'Curativo' },
];
const HAIR = '#2b2230';

function hairCap(ctx, back) {
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  if (back) { ctx.arc(1, -45.5, 14.2, Math.PI * 0.9, Math.PI * 2.1); ctx.quadraticCurveTo(1, -40, -13, -42.5); }
  else {
    ctx.arc(1, -46, 14.2, Math.PI * 0.98, Math.PI * 1.9);
    ctx.quadraticCurveTo(12, -48, 9, -50.5); ctx.quadraticCurveTo(5, -47, 2, -50); ctx.quadraticCurveTo(-4, -46, -9, -44);
    ctx.quadraticCurveTo(-12, -40, -13.4, -44);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

function capDome(ctx, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0.5, -47, 14.2, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(10, -44, 0.5, -44.5);
  ctx.quadraticCurveTo(-10, -44, -13.7, -49);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

function drawHat(ctx, hat, body, back) {
  const ol = THEME.outline;
  ctx.strokeStyle = ol; ctx.lineWidth = 2.6;
  switch (hat) {
    case 'capBack':
      if (back) {
        capDome(ctx, shade(body, -0.1));
        ctx.fillStyle = shade(body, -0.3);
        ctx.beginPath(); ctx.ellipse(1, -45.5, 8.5, 4, 0, 0, TAU); ctx.fill(); ctx.stroke();
        break;
      }
      capDome(ctx, shade(body, -0.1));
      ctx.fillStyle = shade(body, -0.3);
      ctx.beginPath(); ctx.ellipse(-13, -48.5, 8.5, 3.4, 0.12, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(body, 0.25); ctx.beginPath(); ctx.arc(0.5, -60.5, 2.2, 0, TAU); ctx.fill();
      break;
    case 'beanie': {
      const c = shade(body, 0.15);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(1, -47, 14.6, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(body, -0.25);
      rr(ctx, -14, -50, 30, 7, 3.5); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1.4;
      for (let x = -9; x <= 12; x += 4.2) { ctx.beginPath(); ctx.moveTo(x, -49); ctx.lineTo(x, -44); ctx.stroke(); }
      ctx.strokeStyle = ol; ctx.lineWidth = 2.6;
      ctx.fillStyle = '#f2f4fa'; ctx.beginPath(); ctx.arc(1, -62.5, 4.2, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    }
    case 'bucket':
      ctx.fillStyle = '#e8dcc0';
      ctx.beginPath(); ctx.moveTo(-10, -50); ctx.quadraticCurveTo(-9, -62, 1, -62); ctx.quadraticCurveTo(11, -62, 12, -50); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d3c29d';
      ctx.beginPath(); ctx.ellipse(1, -49.5, 19.5, 4.8, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(body, -0.1); rr(ctx, -9.5, -54.5, 21, 3.6, 1.5); ctx.fill();
      break;
    case 'crown':
      hairCap(ctx, back);
      ctx.fillStyle = '#ffcf3a';
      ctx.beginPath();
      ctx.moveTo(-9, -54); ctx.lineTo(-11, -66); ctx.lineTo(-4.5, -59.5); ctx.lineTo(1, -69); ctx.lineTo(6.5, -59.5); ctx.lineTo(13, -66); ctx.lineTo(11, -54);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff4057'; ctx.beginPath(); ctx.arc(1, -57.5, 2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4cc3ff'; ctx.beginPath(); ctx.arc(-6, -56.5, 1.5, 0, TAU); ctx.arc(8, -56.5, 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-9.5, -63, 1.2, 0, TAU); ctx.fill();
      break;
    case 'phones':
      hairCap(ctx, back);
      ctx.strokeStyle = '#2a2f45'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(1, -45, 16.5, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      ctx.strokeStyle = ol; ctx.lineWidth = 2.2;
      ctx.fillStyle = shade(body, 0.1);
      if (back) { rr(ctx, -17.5, -50, 7, 12, 3); ctx.fill(); ctx.stroke(); rr(ctx, 12.5, -50, 7, 12, 3); ctx.fill(); ctx.stroke(); }
      else { rr(ctx, -6, -51, 10, 13, 4); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#2a2f45'; ctx.beginPath(); ctx.arc(-1, -44.5, 2.4, 0, TAU); ctx.fill(); }
      break;
    case 'mohawk':
      hairCap(ctx, back);
      ctx.fillStyle = shade(body, 0.2);
      ctx.beginPath();
      ctx.moveTo(-11, -52);
      for (let i = 0; i < 5; i++) { const x = -11 + i * 5.2; ctx.lineTo(x + 1, -66 + Math.abs(i - 2) * 2); ctx.lineTo(x + 5.2, -56); }
      ctx.lineTo(14, -52); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    case 'hair':
      hairCap(ctx, back);
      break;
    case 'antenna':
      hairCap(ctx, back);
      ctx.strokeStyle = ol; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-2, -58); ctx.quadraticCurveTo(-6, -66, -4, -72); ctx.moveTo(4, -58); ctx.quadraticCurveTo(8, -66, 7, -72); ctx.stroke();
      ctx.fillStyle = shade(body, 0.3); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(-4, -73, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(7, -73, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    default: // boné
      if (back) {
        ctx.fillStyle = shade(body, -0.1);
        ctx.beginPath(); ctx.arc(1, -46.5, 14.3, Math.PI * 0.92, Math.PI * 2.08); ctx.quadraticCurveTo(1, -38, -13, -43); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = shade(body, -0.4); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-3, -41.5); ctx.lineTo(5, -41.5); ctx.stroke();
        ctx.fillStyle = shade(body, 0.25); ctx.beginPath(); ctx.arc(1, -60.5, 2.2, 0, TAU); ctx.fill();
        break;
      }
      capDome(ctx, shade(body, -0.1));
      ctx.fillStyle = shade(body, -0.3);
      ctx.beginPath(); ctx.ellipse(13, -47.2, 9.5, 3.6, -0.08, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(body, 0.25); ctx.beginPath(); ctx.arc(0.5, -60.5, 2.2, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = ol; ctx.lineWidth = 2.6;
}

function drawFace(ctx, face) {
  const ol = THEME.outline;
  ctx.save();
  switch (face) {
    case 'shades':
      ctx.fillStyle = '#14161f'; ctx.strokeStyle = ol; ctx.lineWidth = 1.4;
      rr(ctx, 0.8, -43.8, 7.6, 6, 2.4); ctx.fill(); ctx.stroke();
      rr(ctx, 8.8, -43.8, 6.8, 6, 2.4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.8, -42.5); ctx.lineTo(-10, -44); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; rr(ctx, 2.4, -42.8, 2.5, 1.4, 0.7); ctx.fill(); rr(ctx, 10.2, -42.8, 2.3, 1.4, 0.7); ctx.fill();
      break;
    case 'glasses':
      ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 1.6; ctx.fillStyle = 'rgba(170,220,255,0.22)';
      for (const ex of [4.5, 11]) { ctx.beginPath(); ctx.arc(ex, -40, 3.9, 0, TAU); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(8.4, -40.5); ctx.lineTo(7.1, -40.5); ctx.moveTo(0.6, -40.5); ctx.lineTo(-10, -43); ctx.stroke();
      break;
    case 'stache':
      ctx.fillStyle = HAIR;
      ctx.beginPath(); ctx.ellipse(6, -34.3, 4.2, 1.9, 0.25, 0, TAU); ctx.ellipse(11.5, -34.3, 3.6, 1.8, -0.25, 0, TAU); ctx.fill();
      break;
    case 'bandaid':
      ctx.translate(-2, -37); ctx.rotate(-0.5);
      ctx.fillStyle = '#f3c59a'; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
      rr(ctx, -4.5, -1.8, 9, 3.6, 1.6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e3a979'; rr(ctx, -1.5, -1.4, 3, 2.8, 0.8); ctx.fill();
      break;
  }
  ctx.restore();
}

// Corpo caído (vítima)
export function drawBody(ctx, x, y, o = {}) {
  ctx.save();
  ctx.translate(x, y);
  // marca no chão
  ctx.fillStyle = 'rgba(120, 10, 30, 0.45)';
  ctx.beginPath(); ctx.ellipse(-24 * (o.facing ?? 1), 4, 36, 14, 0.05, 0, TAU); ctx.fill();
  ctx.rotate(-Math.PI / 2 * (o.facing ?? 1));
  drawCrew(ctx, 0, 16, { ...o, moving: false, eyes: 'x', noShadow: true, facing: 1 });
  ctx.restore();
  // estrelinhas girando
  const t = o.t ?? 0;
  ctx.save();
  ctx.fillStyle = '#ffe27a';
  for (let i = 0; i < 3; i++) {
    const a = t * 2.2 + (i * TAU) / 3;
    const sx = x - 28 * (o.facing ?? 1) + Math.cos(a) * 12, sy = y - 12 + Math.sin(a) * 4;
    star(ctx, sx, sy, 3.2);
  }
  ctx.restore();
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2, rad = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fill();
}

// Fantasma (quem morreu e continua jogando)
export function drawGhost(ctx, x, y, o = {}) {
  const body = playerColor(o.color ?? 0);
  const t = o.t ?? 0;
  const f = o.facing ?? 1;
  ctx.save();
  ctx.translate(x, y - 10 + Math.sin(t * 3 + (o.color ?? 0)) * 3);
  ctx.scale(f * (o.scale ?? 1), o.scale ?? 1);
  ctx.globalAlpha *= o.alpha ?? 0.55;
  ctx.fillStyle = body; ctx.strokeStyle = THEME.outline; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, -36, 17, Math.PI, 0);
  ctx.lineTo(17, -6);
  for (let i = 0; i <= 4; i++) {
    const px = 17 - (i * 34) / 4;
    ctx.quadraticCurveTo(px - 4, -6 + (i % 2 ? -7 : 7) + Math.sin(t * 6 + i) * 2, px - 8.5, -6);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = THEME.outline;
  ctx.beginPath(); ctx.ellipse(4, -38, 2.4, 3.4, 0, 0, TAU); ctx.ellipse(11, -38, 2.4, 3.4, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

// Avatar estático para menus (reunião, lobby, fim de jogo)
export function avatarCanvas(color, skin, size = 64, opts = {}) {
  if (color && typeof color === 'object') { const p = color; color = p.color; skin = p.skin; opts = { hat: p.hat, face: p.face, ...opts }; }
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = size * dpr;
  c.style.width = c.style.height = size + 'px';
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const s = size / 72;
  if (opts.dead) drawGhost(ctx, size / 2, size * 0.98, { color, t: 0, scale: s * 1.05, alpha: 0.5 });
  else {
    const tall = ['crown', 'antenna', 'mohawk', 'beanie'].includes(opts.hat);
    drawCrew(ctx, size / 2 - 2 * s, size * (tall ? 0.95 : 0.93), { color, skin, hat: opts.hat, face: opts.face, scale: s * (tall ? 0.88 : 1.0), facing: opts.facing ?? 1, noShadow: true, eyes: opts.eyes });
  }
  return c;
}
