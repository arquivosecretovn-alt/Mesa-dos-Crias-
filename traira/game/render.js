// ============================================================================
// RENDER — desenha o estado no canvas: espaço, mapa 3/4, objetos, personagens,
// luz com sombra das paredes, brilhos, partículas e câmeras de segurança.
// Só lê o "view"; nunca muda regras.
// ============================================================================
import { MAP } from './map.js';
import { THEME, shade } from './theme.js';
import { canSee } from './geo.js';
import { drawCrew, drawBody, drawGhost } from './sprites.js';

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

function star4(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// ---------------------------------------------------------------- texturas de piso
function makeTile(style, a, b) {
  const S = 2; // super-amostragem
  const size = { checker: 80, plates: 80, tiles: 40, grate: 40, carpet: 60, diamond: 40, hall: 70 }[style] || 60;
  const c = document.createElement('canvas');
  c.width = c.height = size * S;
  const g = c.getContext('2d');
  g.scale(S, S);
  g.fillStyle = a; g.fillRect(0, 0, size, size);
  const line = shade(a, -0.18), hi = shade(a, 0.1);
  switch (style) {
    case 'checker':
      g.fillStyle = b; g.fillRect(0, 0, size / 2, size / 2); g.fillRect(size / 2, size / 2, size / 2, size / 2);
      g.strokeStyle = line; g.lineWidth = 1.5; g.strokeRect(0.75, 0.75, size / 2 - 1.5, size / 2 - 1.5); g.strokeRect(size / 2 + 0.75, size / 2 + 0.75, size / 2 - 1.5, size / 2 - 1.5);
      g.strokeRect(size / 2 + 0.75, 0.75, size / 2 - 1.5, size / 2 - 1.5); g.strokeRect(0.75, size / 2 + 0.75, size / 2 - 1.5, size / 2 - 1.5);
      break;
    case 'plates':
      g.fillStyle = b; g.fillRect(3, 3, size - 6, size - 6);
      g.strokeStyle = hi; g.lineWidth = 1; g.strokeRect(3.5, 3.5, size - 7, size - 7);
      g.fillStyle = shade(a, 0.2);
      for (const [x, y] of [[9, 9], [size - 9, 9], [9, size - 9], [size - 9, size - 9]]) { g.beginPath(); g.arc(x, y, 2, 0, TAU); g.fill(); }
      break;
    case 'tiles':
      g.strokeStyle = b; g.lineWidth = 2; g.strokeRect(1, 1, size - 2, size - 2);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(4, 4, 10, 3);
      break;
    case 'grate':
      g.fillStyle = b;
      for (let x = 4; x < size; x += 8) g.fillRect(x, 3, 4, size - 6);
      g.strokeStyle = shade(a, 0.12); g.lineWidth = 1.2; g.strokeRect(0.6, 0.6, size - 1.2, size - 1.2);
      break;
    case 'carpet':
      g.fillStyle = b;
      g.beginPath(); g.moveTo(size / 2, 6); g.lineTo(size - 6, size / 2); g.lineTo(size / 2, size - 6); g.lineTo(6, size / 2); g.closePath(); g.fill();
      g.fillStyle = shade(a, 0.14);
      g.beginPath(); g.arc(size / 2, size / 2, 3, 0, TAU); g.fill();
      break;
    case 'diamond':
      g.fillStyle = hi;
      for (const [x, y, r] of [[10, 10, 0.6], [30, 30, 0.6], [30, 10, -0.6], [10, 30, -0.6]]) {
        g.save(); g.translate(x, y); g.rotate(r); g.fillRect(-6, -1.5, 12, 3); g.restore();
      }
      g.strokeStyle = b; g.lineWidth = 1; g.strokeRect(0.5, 0.5, size - 1, size - 1);
      break;
    case 'hall':
      g.fillStyle = b; g.fillRect(2, 2, size - 4, size - 4);
      g.fillStyle = a; g.fillRect(8, 8, size - 16, size - 16);
      g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(8.5, 8.5, size - 17, size - 17);
      break;
  }
  return c;
}

export class Renderer {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.light = document.createElement('canvas');
    this.lctx = this.light.getContext('2d');
    this.cam = { x: MAP.button.x, y: MAP.button.y, zoom: 1 };
    this.shake = 0;
    this.particles = [];
    this.patterns = {};
    this.ventOpen = {};
    this.stars = Array.from({ length: 240 }, () => ({ x: Math.random() * 4000 - 700, y: Math.random() * 3000 - 700, r: Math.random() * 1.4 + 0.3, a: Math.random() * 0.7 + 0.3, p: Math.random() * TAU }));
    this.motes = Array.from({ length: 70 }, () => ({ x: Math.random() * 1600, y: Math.random() * 1200, s: Math.random() * 1.6 + 0.6, p: Math.random() * TAU, v: Math.random() * 8 + 4 }));
    this.faces = this.computeFaces();
    this.fixtures = this.computeFixtures();
    this.emitters = this.computeEmitters();
    this.canBlur = 'filter' in this.lctx;
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.c.clientWidth, h = this.c.clientHeight;
    this.dpr = dpr; this.w = w; this.h = h;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    const ls = Math.min(1, dpr) * 0.6;
    this.ls = ls;
    this.light.width = Math.max(1, Math.round(w * ls)); this.light.height = Math.max(1, Math.round(h * ls));
    const g = this.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(2,3,10,0.55)');
    this.vignette = g;
  }

  // trechos de parede "de frente" (topo de cada piso sem piso acima)
  computeFaces() {
    const out = [];
    for (const F of MAP.floors) {
      let segs = [[F.x, F.x + F.w]];
      for (const G of MAP.floors) {
        if (G === F) continue;
        if (G.y < F.y && G.y + G.h >= F.y - 1) {
          const a = G.x, b = G.x + G.w;
          segs = segs.flatMap(([s, e]) => (b <= s || a >= e) ? [[s, e]] : [[s, a], [b, e]].filter(([x0, x1]) => x1 - x0 > 1));
        }
      }
      for (const [s, e] of segs) out.push({ x: s, y: F.y, w: e - s, room: MAP.rooms.includes(F) });
    }
    return out;
  }

  // janelas pro espaço e luminárias nas paredes das salas
  computeFixtures() {
    const windows = [], lamps = [];
    const blocked = [
      ...MAP.stations.filter(s => s.side === 'n').map(s => ({ x: s.x, y: s.y })),
      ...MAP.obstacles.filter(o => o.kind === 'camdesk' || o.kind === 'panel').map(o => ({ x: o.x + o.w / 2, y: o.y, half: o.w / 2 })),
    ];
    for (const fc of this.faces) {
      if (!fc.room || fc.w < 150) continue;
      let k = 0;
      for (let x = fc.x + 80; x <= fc.x + fc.w - 60; x += 115) {
        if (blocked.some(b => Math.abs(b.y - fc.y) < 50 && Math.abs(b.x - x) < 70 + (b.half || 0))) continue;
        (k++ % 2 === 0 ? windows : lamps).push({ x, y: fc.y });
      }
    }
    return { windows, lamps };
  }

  // fontes de brilho que aparecem até no escuro
  computeEmitters() {
    const E = [];
    const colOf = { wires: '255,214,95', unlock: '141,255,154', calibrate: '95,240,255', fuel: '255,160,80', align: '190,140,255', scan: '80,255,170' };
    for (const st of MAP.stations) E.push({ x: st.x, y: st.side === 'pad' ? st.y : st.y - 12, r: st.side === 'pad' ? 90 : 70, c: colOf[st.type] || '95,240,255', a: 0.22 });
    for (const o of MAP.obstacles) {
      if (o.kind === 'core') E.push({ x: o.x, y: o.y, r: 260, c: '89,230,255', a: 0.32, pulse: 3 });
      if (o.kind === 'button') E.push({ x: o.x, y: o.y, r: 120, c: '255,64,87', a: 0.25, pulse: 4 });
      if (o.kind === 'holo') E.push({ x: o.x, y: o.y - 30, r: 150, c: '120,230,255', a: 0.25 });
      if (o.kind === 'camdesk') E.push({ x: o.x + o.w / 2, y: o.y, r: 140, c: '110,170,255', a: 0.25 });
      if (o.kind === 'panel') E.push({ x: o.x + o.w / 2, y: o.y, r: 90, c: '255,210,90', a: 0.18, panel: true });
      if (o.kind === 'gen') E.push({ x: o.x + o.w / 2, y: o.y, r: 80, c: '110,255,160', a: 0.14 });
    }
    for (const l of this.fixtures.lamps) E.push({ x: l.x, y: l.y + 30, r: 150, c: '255,217,154', a: 0.2, lamp: true });
    return E;
  }

  pattern(key) {
    if (!this.patterns[key]) {
      const fl = THEME.floors[key];
      const p = this.ctx.createPattern(makeTile(fl.style, fl.a, fl.b), 'repeat');
      p.setTransform(new DOMMatrix().scale(0.5));
      this.patterns[key] = p;
    }
    return this.patterns[key];
  }

  addBurst(x, y, color, n = 16, speed = 160, life = 0.7, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life, max: life, color, size: size * (0.6 + Math.random() * 0.8) });
    }
  }
  addSparkle(x, y) {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU, v = 90 + Math.random() * 90;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.9, max: 0.9, color: i % 2 ? '#ffe27a' : '#7dffb0', size: 3.5, star: true });
    }
  }
  addDust(x, y) {
    this.particles.push({ x: x + (Math.random() - 0.5) * 14, y: y - 2, vx: (Math.random() - 0.5) * 20, vy: -12 - Math.random() * 10, life: 0.45, max: 0.45, color: 'rgba(220,230,255,0.35)', size: 3 + Math.random() * 2, dust: true });
  }
  openVent(id, t) { this.ventOpen[id] = t; }

  // ------------------------------------------------------------------ frame
  // local: { meId, vis, t, dt, assigned:Set, useTarget, killTarget, arrows, snap }
  draw(view, local) {
    const ctx = this.ctx, w = this.w, h = this.h, t = local.t;
    const me = view.players.find(p => p.id === local.meId);
    const imp = view.you?.role === 'impostor';
    const vision = view.you?.vision ?? (imp ? view.settings.impVision : view.settings.crewVision);
    const lightsOut = !!(view.sabotage && view.sabotage.kind === 'lights');

    // câmera
    const short = Math.min(w, h), long = Math.max(w, h);
    const want = Math.max(short / (view.settings.crewVision * 2.15), long / (view.settings.crewVision * 3.6));
    this.cam.zoom = Math.max(0.45, Math.min(1.7, want));
    if (me) {
      const k = 1 - Math.pow(0.0006, local.dt);
      this.cam.x += (me.x - this.cam.x) * k;
      this.cam.y += (me.y - 28 - this.cam.y) * k;
      if (local.snap) { this.cam.x = me.x; this.cam.y = me.y - 28; }
    }
    this.shake = Math.max(0, this.shake - local.dt * 1.8);
    const sx = (Math.random() - 0.5) * this.shake * 14, sy = (Math.random() - 0.5) * this.shake * 14;
    const z = this.cam.zoom;
    const ox = w / 2 - this.cam.x * z + sx, oy = h / 2 - this.cam.y * z + sy;
    this.view = { ox, oy, z };

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawSpace(ctx, w, h, t);

    ctx.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * ox, this.dpr * oy);
    const bounds = { x0: -ox / z - 200, y0: -oy / z - 200, x1: (w - ox) / z + 200, y1: (h - oy) / z + 200 };
    const seeAll = !view.you?.alive;
    const visible = this.drawWorld(ctx, view, local, { bounds, see: (x, y) => seeAll || (me && canSee(me.x, me.y, x, y, vision + 30)), lightsOut });

    // partículas (atualiza aqui, só no quadro principal)
    this.particles = this.particles.filter(pt => (pt.life -= local.dt) > 0);
    for (const pt of this.particles) {
      pt.x += pt.vx * local.dt; pt.y += pt.vy * local.dt;
      pt.vx *= 0.94; pt.vy = pt.vy * 0.94 + (pt.dust ? 0 : 160 * local.dt);
    }
    this.drawParticles(ctx);
    this.drawMotes(ctx, t, local.dt);

    // luz
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (me && local.vis) this.drawLight(local.vis, me, vision, !view.you?.alive, lightsOut);
    ctx.drawImage(this.light, 0, 0, this.c.width, this.c.height);

    // brilhos por cima do escuro
    ctx.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * ox, this.dpr * oy);
    this.drawGlows(ctx, t, bounds, lightsOut, view);

    // nomes
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(Math.max(11, 13 * Math.min(1.15, z * 1.1)))}px ${THEME.font.body}`;
    ctx.lineJoin = 'round';
    for (const p of view.players) {
      if (!visible.has(p.id)) continue;
      const X = ox + p.x * z, Y = oy + (p.y - (p.alive ? 70 : 64)) * z;
      ctx.globalAlpha = p.alive ? 1 : 0.6;
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(8,10,24,0.85)';
      ctx.strokeText(p.name, X, Y);
      ctx.fillStyle = p.role === 'impostor' && imp ? THEME.ui.danger : '#fff';
      ctx.fillText(p.name, X, Y);
    }
    ctx.globalAlpha = 1;

    // alarme da sabotagem
    if (lightsOut) {
      const a = 0.08 + 0.08 * Math.max(0, Math.sin(t * 5));
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, 'rgba(255,30,60,0)'); g.addColorStop(1, `rgba(255,30,60,${a * 3})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = this.vignette; ctx.fillRect(0, 0, w, h);

    if (local.arrows) this.drawArrows(ctx, local.arrows, ox, oy, z, t);
  }

  // Desenha o mundo (mapa, objetos, corpos, gente). Devolve quem foi desenhado.
  drawWorld(ctx, view, local, o) {
    const t = local.t, B = o.bounds;
    const inB = (x, y, m = 0) => x > B.x0 - m && x < B.x1 + m && y > B.y0 - m && y < B.y1 + m;
    this.drawMap(ctx, t, local, B, o.lightsOut);
    const items = [];
    for (const ob of MAP.obstacles) {
      const cx = ob.c ? ob.x : ob.x + ob.w / 2, cy = ob.c ? ob.y : ob.y + ob.h / 2;
      if (!inB(cx, cy, 150)) continue;
      items.push({ y: ob.c ? ob.y + ob.r * 0.4 : ob.y + ob.h, fn: () => this.drawProp(ctx, ob, t, local, view) });
    }
    const visible = new Set();
    for (const b of view.bodies) {
      if (inB(b.x, b.y) && o.see(b.x, b.y)) items.push({ y: b.y, fn: () => drawBody(ctx, b.x, b.y, { color: b.color, skin: b.skin, hat: b.hat, face: b.face, facing: b.facing, t }) });
    }
    for (const p of view.players) {
      const isMe = p.id === local.meId;
      if (!inB(p.x, p.y)) continue;
      if (!isMe && !o.see(p.x, p.y)) continue;
      visible.add(p.id);
      if (!p.alive) items.push({ y: p.y + 1000, fn: () => drawGhost(ctx, p.x, p.y, { color: p.color, facing: p.facing, t }) });
      else {
        items.push({ y: p.y, fn: () => {
          if (local.killTarget === p.id) {
            ctx.save(); ctx.strokeStyle = THEME.ui.danger; ctx.lineWidth = 3; ctx.globalAlpha = 0.6 + Math.sin(t * 10) * 0.3;
            ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 24, 9, 0, 0, TAU); ctx.stroke(); ctx.restore();
          }
          drawCrew(ctx, p.x, p.y, { color: p.color, skin: p.skin, hat: p.hat, face: p.face, facing: p.facing, back: p.back, step: p.step, moving: p.moving, t });
        } });
      }
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.fn();
    return visible;
  }

  // Câmera de segurança: o mundo sem escuridão, centrado num ponto
  drawFeed(ctx, view, cx, cy, w, h, z, t) {
    ctx.save();
    ctx.fillStyle = THEME.space; ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2 - cx * z, h / 2 - cy * z);
    ctx.scale(z, z);
    const bounds = { x0: cx - w / 2 / z, y0: cy - h / 2 / z, x1: cx + w / 2 / z, y1: cy + h / 2 / z };
    const live = { ...view, players: view.players.filter(p => p.alive) };
    this.drawWorld(ctx, live, { t, meId: null, assigned: new Set() }, { bounds, see: () => true, lightsOut: view.sabotage });
    this.drawParticles(ctx);
    ctx.restore();
  }

  drawParticles(ctx) {
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      if (pt.star) { star4(ctx, pt.x, pt.y, pt.size * (0.6 + pt.life / pt.max)); continue; }
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (pt.dust ? 1 + (1 - pt.life / pt.max) : 1), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // poeirinha flutuando no ar (só aparece onde tem luz)
  drawMotes(ctx, t, dt) {
    const W = 1600, H = 1200, bx = this.cam.x - W / 2, by = this.cam.y - H / 2;
    ctx.fillStyle = '#dfe8ff';
    for (const m of this.motes) {
      m.y -= m.v * dt * 0.5; m.x += Math.sin(t * 0.6 + m.p) * dt * 6;
      const x = bx + ((m.x - bx) % W + W) % W, y = by + ((m.y - by) % H + H) % H;
      ctx.globalAlpha = 0.12 + 0.12 * Math.sin(t * 1.3 + m.p);
      ctx.beginPath(); ctx.arc(x, y, m.s, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawGlows(ctx, t, B, lightsOut, view) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of this.emitters) {
      if (e.x < B.x0 - e.r || e.x > B.x1 + e.r || e.y < B.y0 - e.r || e.y > B.y1 + e.r) continue;
      let c = e.c, a = e.a;
      if (lightsOut) {
        if (e.lamp) { c = '255,40,70'; a = 0.12 + 0.2 * Math.max(0, Math.sin(t * 5)); }
        else if (e.panel) { c = '255,60,80'; a = 0.35 + 0.2 * Math.sin(t * 8); }
        else a *= 0.6;
      } else if (e.pulse) a *= 0.8 + 0.2 * Math.sin(t * e.pulse);
      if (e.panel && !lightsOut) a = 0.1;
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r);
      g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(e.x - e.r, e.y - e.r, e.r * 2, e.r * 2);
    }
    ctx.restore();
  }

  drawSpace(ctx, w, h, t) {
    ctx.fillStyle = THEME.space;
    ctx.fillRect(0, 0, w, h);
    const g1 = ctx.createRadialGradient(w * 0.2, h * 0.25, 0, w * 0.2, h * 0.25, Math.max(w, h) * 0.6);
    g1.addColorStop(0, THEME.nebulaA); g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h);
    const g2 = ctx.createRadialGradient(w * 0.85, h * 0.8, 0, w * 0.85, h * 0.8, Math.max(w, h) * 0.5);
    g2.addColorStop(0, THEME.nebulaB); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);
    const par = 0.25, z = this.cam.zoom;
    ctx.fillStyle = THEME.star;
    for (const s of this.stars) {
      const x = ((s.x - this.cam.x * par) * z * 0.6) % (w + 40), y = ((s.y - this.cam.y * par) * z * 0.6) % (h + 40);
      ctx.globalAlpha = s.a * (0.65 + 0.35 * Math.sin(t * 1.5 + s.p));
      ctx.beginPath(); ctx.arc(x < 0 ? x + w + 40 : x, y < 0 ? y + h + 40 : y, s.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawMap(ctx, t, local, B, lightsOut) {
    const T = THEME.wallThickness;
    const near = f => f.x + f.w > B.x0 - 60 && f.x < B.x1 + 60 && f.y + f.h > B.y0 - 60 && f.y < B.y1 + 60;
    const floors = MAP.floors.filter(near);
    // contorno + topo das paredes
    ctx.fillStyle = THEME.wallEdge;
    for (const f of floors) { rr(ctx, f.x - T - 3, f.y - T - 3, f.w + 2 * T + 6, f.h + 2 * T + 6, 14); ctx.fill(); }
    ctx.fillStyle = THEME.wallTop;
    for (const f of floors) { rr(ctx, f.x - T, f.y - T, f.w + 2 * T, f.h + 2 * T, 11); ctx.fill(); }
    // canos em cima das paredes
    ctx.strokeStyle = 'rgba(120,135,190,0.35)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const f of floors) {
      if (!MAP.rooms.includes(f)) continue;
      ctx.beginPath(); ctx.moveTo(f.x - 6, f.y - T + 9); ctx.lineTo(f.x + f.w + 6, f.y - T + 9); ctx.stroke();
    }
    ctx.lineCap = 'butt';

    // pisos
    for (const f of floors) {
      ctx.fillStyle = this.pattern(f.floor);
      ctx.fillRect(f.x, f.y, f.w, f.h);
    }
    this.drawDecals(ctx, t, B, lightsOut);
    // sombra suave nas bordas das salas
    for (const f of MAP.rooms) {
      if (!near(f)) continue;
      for (const [x0, dir] of [[f.x, 1], [f.x + f.w, -1]]) {
        const g = ctx.createLinearGradient(x0, 0, x0 + 46 * dir, 0);
        g.addColorStop(0, 'rgba(0,0,0,0.26)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(dir > 0 ? x0 : x0 - 46, f.y, 46, f.h);
      }
      const g3 = ctx.createLinearGradient(0, f.y + f.h, 0, f.y + f.h - 30);
      g3.addColorStop(0, 'rgba(0,0,0,0.22)'); g3.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g3; ctx.fillRect(f.x, f.y + f.h - 30, f.w, 30);
    }
    // faixas de alerta nos corredores
    for (const hl of MAP.halls) {
      if (!near(hl)) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(hl.x, hl.y, hl.w, hl.h); ctx.clip();
      ctx.fillStyle = 'rgba(255, 210, 63, 0.16)';
      if (hl.w > hl.h) {
        for (let i = -hl.h; i < hl.w + hl.h; i += 26) { ctx.beginPath(); ctx.moveTo(hl.x + i, hl.y + hl.h); ctx.lineTo(hl.x + i + 12, hl.y + hl.h); ctx.lineTo(hl.x + i + 22, hl.y + hl.h - 10); ctx.lineTo(hl.x + i + 10, hl.y + hl.h - 10); ctx.fill(); }
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(hl.x + hl.w / 2 - 3, hl.y, 6, hl.h);
      }
      ctx.restore();
    }

    // paredes de frente (3/4) com janelas e luminárias
    const H = THEME.wallFaceHeight;
    for (const fc of this.faces) {
      if (fc.x + fc.w < B.x0 || fc.x > B.x1 || fc.y < B.y0 - 60 || fc.y > B.y1) continue;
      const g = ctx.createLinearGradient(0, fc.y, 0, fc.y + H);
      g.addColorStop(0, THEME.wallFaceTop); g.addColorStop(1, THEME.wallFaceBottom);
      ctx.fillStyle = g; ctx.fillRect(fc.x, fc.y, fc.w, H);
      ctx.fillStyle = THEME.wallFaceLine;
      for (let x = Math.ceil(fc.x / 64) * 64; x < fc.x + fc.w; x += 64) ctx.fillRect(x, fc.y + 3, 2, H - 8);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(fc.x, fc.y, fc.w, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(fc.x, fc.y + H - 4, fc.w, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(fc.x, fc.y + H, fc.w, 12);
    }
    for (const wdw of this.fixtures.windows) {
      if (wdw.x < B.x0 - 60 || wdw.x > B.x1 + 60 || wdw.y < B.y0 - 60 || wdw.y > B.y1) continue;
      const x = wdw.x - 34, y = wdw.y + 6, ww = 68, wh = 24;
      ctx.fillStyle = '#2a3150'; rr(ctx, x - 4, y - 3, ww + 8, wh + 6, 9); ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + wh);
      g.addColorStop(0, '#1a2a6a'); g.addColorStop(1, THEME.windowSpace);
      ctx.fillStyle = g; rr(ctx, x, y, ww, wh, 7); ctx.fill();
      ctx.fillStyle = '#cfe0ff';
      for (let i = 0; i < 5; i++) { const sx = x + ((wdw.x * 7 + i * 37) % ww), sy = y + ((wdw.x * 3 + i * 13) % wh); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + i + wdw.x); ctx.fillRect(sx, sy, 1.6, 1.6); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.moveTo(x + 10, y); ctx.lineTo(x + 22, y); ctx.lineTo(x + 8, y + wh); ctx.lineTo(x - 4 + 4, y + wh); ctx.closePath(); ctx.fill();
    }
    for (const l of this.fixtures.lamps) {
      if (l.x < B.x0 - 60 || l.x > B.x1 + 60 || l.y < B.y0 - 60 || l.y > B.y1) continue;
      const on = !lightsOut;
      ctx.fillStyle = '#2a3150'; rr(ctx, l.x - 14, l.y + 9, 28, 14, 5); ctx.fill();
      ctx.fillStyle = on ? THEME.lamp : (Math.sin(t * 5) > 0 ? THEME.alarm : '#5a1424');
      rr(ctx, l.x - 10, l.y + 12, 20, 8, 4); ctx.fill();
      if (on) {
        const g = ctx.createLinearGradient(0, l.y + 20, 0, l.y + 70);
        g.addColorStop(0, 'rgba(255,217,154,0.22)'); g.addColorStop(1, 'rgba(255,217,154,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(l.x - 10, l.y + 20); ctx.lineTo(l.x + 10, l.y + 20); ctx.lineTo(l.x + 40, l.y + 70); ctx.lineTo(l.x - 40, l.y + 70); ctx.closePath(); ctx.fill();
      }
    }

    // nomes das salas no chão
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 46px ${THEME.font.display}`;
    for (const r of MAP.rooms) {
      if (!near(r)) continue;
      ctx.fillStyle = r.floor === 'lab' ? 'rgba(40,60,100,0.13)' : 'rgba(255,255,255,0.07)';
      ctx.font = `800 ${r.h < 300 ? 34 : 46}px ${THEME.font.display}`;
      ctx.fillText(r.name.toUpperCase(), r.x + r.w / 2, r.y + r.h - (r.h < 300 ? 32 : 46));
    }
    ctx.textBaseline = 'alphabetic';

    // dutos
    for (const v of MAP.vents) {
      if (v.x < B.x0 || v.x > B.x1 || v.y < B.y0 || v.y > B.y1) continue;
      const hl = local.useTarget && local.useTarget.kind === 'vent' && local.useTarget.id === v.id;
      const open = this.ventOpen[v.id] != null && t - this.ventOpen[v.id] < 0.6;
      ctx.fillStyle = '#141a2e'; rr(ctx, v.x - 25, v.y - 16, 50, 32, 6); ctx.fill();
      if (open) {
        const k = Math.sin(Math.min(1, (t - this.ventOpen[v.id]) / 0.6) * Math.PI);
        ctx.fillStyle = '#05070f'; rr(ctx, v.x - 21, v.y - 12, 42, 24, 4); ctx.fill();
        ctx.save(); ctx.translate(v.x, v.y - 12); ctx.scale(1, 1 - k * 1.6);
        ctx.fillStyle = '#4c5677'; rr(ctx, -21, 0, 42, 24, 4); ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = '#4c5677'; rr(ctx, v.x - 21, v.y - 12, 42, 24, 4); ctx.fill();
        ctx.fillStyle = '#20263d';
        for (let i = -15; i <= 15; i += 7.5) ctx.fillRect(v.x + i - 1.8, v.y - 10, 3.6, 20);
      }
      if (hl) this.outline(ctx, () => rr(ctx, v.x - 27, v.y - 18, 54, 36, 8), THEME.ui.danger, t);
    }
  }

  // detalhes pintados no chão de cada sala
  drawDecals(ctx, t, B, lightsOut) {
    const R = id => MAP.rooms.find(r => r.id === id);
    const vis = r => r.x + r.w > B.x0 && r.x < B.x1 && r.y + r.h > B.y0 && r.y < B.y1;
    ctx.save();
    // refeitório: tapete redondo sob o botão
    if (vis(R('cafe'))) {
      ctx.fillStyle = 'rgba(30,40,80,0.28)';
      ctx.beginPath(); ctx.ellipse(1300, 400, 175, 150, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,63,0.25)'; ctx.lineWidth = 4; ctx.setLineDash([14, 12]);
      ctx.beginPath(); ctx.ellipse(1300, 400, 160, 136, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    // reator: trilhas de energia pulsando
    const re = R('reactor');
    if (vis(re)) {
      ctx.lineWidth = 5; ctx.lineCap = 'round';
      const pulse = (t * 120) % 60;
      for (const [x, y] of [[re.x + 30, re.y + 60], [re.x + re.w - 40, re.y + 120], [re.x + 40, re.y + re.h - 40], [re.x + re.w - 60, re.y + re.h - 50], [400, re.y + re.h]]) {
        ctx.strokeStyle = 'rgba(89,230,255,0.18)';
        ctx.beginPath(); ctx.moveTo(330, 500); ctx.lineTo(x, 500); ctx.lineTo(x, y); ctx.stroke();
        ctx.strokeStyle = lightsOut ? 'rgba(89,230,255,0.25)' : 'rgba(150,245,255,0.55)';
        ctx.setLineDash([10, 50]); ctx.lineDashOffset = -pulse;
        ctx.beginPath(); ctx.moveTo(330, 500); ctx.lineTo(x, 500); ctx.lineTo(x, y); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.lineCap = 'butt';
    }
    // laboratório: anel de risco no scanner
    if (vis(R('lab'))) {
      ctx.strokeStyle = 'rgba(255,190,40,0.45)'; ctx.lineWidth = 8; ctx.setLineDash([12, 10]);
      ctx.beginPath(); ctx.ellipse(545, 1330, 70, 58, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(80,140,200,0.12)'; rr(ctx, 160, 1270, 300, 100, 14); ctx.fill();
    }
    // elétrica: cabos no chão
    if (vis(R('elec'))) {
      ctx.lineCap = 'round';
      for (const [a, b, c] of [[[1035, 1340], [1100, 1200], [1160, 1080]], [[1330, 1340], [1260, 1220], [1170, 1085]], [[1035, 1330], [980, 1200], [1040, 1085]]]) {
        ctx.strokeStyle = '#111421'; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...b, ...c); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,210,63,0.35)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...b, ...c); ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
    // navegação: mapa estelar no chão
    if (vis(R('nav'))) {
      ctx.strokeStyle = 'rgba(120,230,255,0.16)'; ctx.lineWidth = 2;
      for (const r of [90, 130, 170]) { ctx.beginPath(); ctx.ellipse(2190, 520, r, r * 0.8, 0, 0, TAU); ctx.stroke(); }
      ctx.save(); ctx.translate(2190, 520); ctx.rotate(t * 0.15);
      ctx.beginPath(); ctx.moveTo(-180, 0); ctx.lineTo(180, 0); ctx.moveTo(0, -150); ctx.lineTo(0, 150); ctx.stroke();
      ctx.restore();
    }
    // armazém: área de carga pintada
    const st = R('storage');
    if (vis(st)) {
      ctx.strokeStyle = 'rgba(255,210,63,0.4)'; ctx.lineWidth = 5; ctx.setLineDash([22, 14]);
      ctx.strokeRect(st.x + 70, st.y + 190, 230, 200); ctx.setLineDash([]);
    }
    // segurança: carpete
    const se = R('sec');
    if (vis(se)) { ctx.fillStyle = 'rgba(150,40,60,0.22)'; rr(ctx, se.x + 120, se.y + 80, 210, 130, 12); ctx.fill(); }
    // comunicações: cabo até a antena
    if (vis(R('comms'))) {
      ctx.strokeStyle = '#111421'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(1790, 860); ctx.quadraticCurveTo(1680, 800, 1580, 745); ctx.stroke(); ctx.lineCap = 'butt';
    }
    ctx.restore();
  }

  outline(ctx, pathFn, color, t) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 4;
    ctx.shadowColor = color; ctx.shadowBlur = 14;
    ctx.globalAlpha = 0.75 + Math.sin(t * 8) * 0.25;
    pathFn(); ctx.stroke();
    ctx.restore();
  }

  drawLight(vis, me, vision, ghost, lightsOut) {
    const l = this.lctx, ls = this.ls, { ox, oy, z } = this.view;
    const W = this.light.width, H = this.light.height;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'source-over';
    l.filter = 'none';
    l.clearRect(0, 0, W, H);
    l.fillStyle = ghost ? THEME.ghostDarkness : lightsOut ? 'rgba(2,3,8,0.96)' : THEME.darkness;
    l.fillRect(0, 0, W, H);
    if (ghost) return;
    l.globalCompositeOperation = 'destination-out';
    if (this.canBlur) l.filter = `blur(${Math.max(2, Math.round(5 * ls * z))}px)`;
    l.setTransform(ls * z, 0, 0, ls * z, ls * ox, ls * oy);
    const cx = me.x, cy = me.y - 20;
    const g = l.createRadialGradient(cx, cy, 0, cx, cy, vision);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.68, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = g;
    l.beginPath();
    l.moveTo(vis[0], vis[1]);
    for (let i = 2; i < vis.length; i += 2) l.lineTo(vis[i], vis[i + 1]);
    l.closePath();
    l.fill();
    l.filter = 'none';
    l.globalCompositeOperation = 'source-over';
    l.setTransform(1, 0, 0, 1, 0, 0);
  }

  drawProp(ctx, o, t, local, view) {
    const P = THEME.prop, ol = THEME.outline;
    ctx.lineWidth = 2.5; ctx.strokeStyle = ol;
    switch (o.kind) {
      case 'table':
      case 'button': {
        const r = o.r;
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(o.x, o.y + 14, r + 6, r * 0.75, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = P.tableRim; ctx.beginPath(); ctx.ellipse(o.x, o.y + 10, r, r * 0.92, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = P.table; ctx.beginPath(); ctx.ellipse(o.x, o.y, r, r * 0.92, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = P.tableTop; ctx.beginPath(); ctx.ellipse(o.x, o.y - 2, r - 8, r * 0.92 - 8, 0, 0, TAU); ctx.fill();
        if (o.kind === 'table') {
          ctx.fillStyle = '#eef2fb';
          for (let i = 0; i < 3; i++) { const a = i * 2.1 + o.x; ctx.beginPath(); ctx.ellipse(o.x + Math.cos(a) * r * 0.5, o.y + Math.sin(a) * r * 0.45, 8, 6.5, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
        } else {
          const pulse = 0.5 + 0.5 * Math.sin(t * 4);
          ctx.fillStyle = `rgba(255,64,87,${0.18 + pulse * 0.22})`; ctx.beginPath(); ctx.ellipse(o.x, o.y - 4, 34 + pulse * 6, 30 + pulse * 5, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#8a1424'; ctx.beginPath(); ctx.ellipse(o.x, o.y + 2, 22, 17, 0, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.fillStyle = P.danger; ctx.beginPath(); ctx.ellipse(o.x, o.y - 4, 21, 16, 0, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(o.x - 7, o.y - 9, 7, 4, -0.4, 0, TAU); ctx.fill();
          if (local.useTarget?.kind === 'button') this.outline(ctx, () => { ctx.beginPath(); ctx.ellipse(o.x, o.y + 4, r + 8, r + 2, 0, 0, TAU); }, THEME.ui.task, t);
        }
        break;
      }
      case 'core': {
        const r = o.r;
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(o.x, o.y + 16, r + 8, r * 0.7, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = P.metalDark; ctx.beginPath(); ctx.ellipse(o.x, o.y + 12, r, r * 0.85, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = P.metal; ctx.beginPath(); ctx.ellipse(o.x, o.y, r, r * 0.85, 0, 0, TAU); ctx.fill(); ctx.stroke();
        const pulse = 0.5 + 0.5 * Math.sin(t * 3);
        const g = ctx.createRadialGradient(o.x, o.y - 4, 4, o.x, o.y - 4, r * 0.8);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, P.reactorGlow); g.addColorStop(1, 'rgba(89,230,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(o.x, o.y - 4, r * (0.66 + pulse * 0.08), r * 0.56, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(150,240,255,${0.5 - pulse * 0.3})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(o.x, o.y - 4, r * 0.4 + pulse * 18, r * 0.34 + pulse * 15, 0, 0, TAU); ctx.stroke();
        break;
      }
      case 'holo': {
        const r = o.r;
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(o.x, o.y + 12, r + 6, r * 0.7, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = P.metalDark; ctx.beginPath(); ctx.ellipse(o.x, o.y + 8, r, r * 0.8, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1b2a4d'; ctx.beginPath(); ctx.ellipse(o.x, o.y, r, r * 0.8, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.save();
        ctx.globalAlpha = 0.85;
        const fy = o.y - 34 + Math.sin(t * 1.6) * 3;
        const g = ctx.createRadialGradient(o.x - 6, fy - 6, 2, o.x, fy, 22);
        g.addColorStop(0, '#d9fbff'); g.addColorStop(1, 'rgba(70,200,255,0.25)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, fy, 20, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(120,230,255,0.7)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(o.x, fy, 34, 9, Math.sin(t * 0.7) * 0.3, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(120,230,255,0.12)';
        ctx.beginPath(); ctx.moveTo(o.x - 26, o.y - 2); ctx.lineTo(o.x - 14, fy); ctx.lineTo(o.x + 14, fy); ctx.lineTo(o.x + 26, o.y - 2); ctx.fill();
        ctx.restore();
        break;
      }
      case 'scanner': {
        const r = o.r;
        ctx.fillStyle = P.metalDark; ctx.beginPath(); ctx.ellipse(o.x, o.y + 5, r, r * 0.8, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#16303a'; ctx.beginPath(); ctx.ellipse(o.x, o.y, r, r * 0.8, 0, 0, TAU); ctx.fill(); ctx.stroke();
        const k = (t * 0.6) % 1;
        ctx.strokeStyle = `rgba(80,255,170,${1 - k})`; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(o.x, o.y, r * k, r * 0.8 * k, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(80,255,170,0.6)';
        ctx.beginPath(); ctx.ellipse(o.x, o.y, r * 0.75, r * 0.6, 0, 0, TAU); ctx.stroke();
        if (local.assigned && local.assigned.has('l3')) {
          this.outline(ctx, () => { ctx.beginPath(); ctx.ellipse(o.x, o.y + 2, r + 8, r * 0.8 + 8, 0, 0, TAU); }, THEME.ui.task, t);
          this.bang(ctx, o.x, o.y - 52, t);
        }
        break;
      }
      case 'camdesk': {
        const on = view && view.camsOn;
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; rr(ctx, o.x - 4, o.y + 8, o.w + 8, o.h + 6, 8); ctx.fill();
        ctx.fillStyle = '#3c4565'; rr(ctx, o.x, o.y + 6, o.w, o.h, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#6f7ba3'; rr(ctx, o.x, o.y - 10, o.w, o.h * 0.7, 6); ctx.fill(); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const mx = o.x + 10 + i * 39, my = o.y - 30;
          ctx.fillStyle = '#20263d'; rr(ctx, mx, my, 34, 26, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(110,170,255,' + (0.55 + 0.25 * Math.sin(t * 3 + i)) + ')'; rr(ctx, mx + 4, my + 4, 26, 18, 2); ctx.fill();
        }
        if (on && Math.sin(t * 6) > 0) { ctx.fillStyle = '#ff3355'; ctx.beginPath(); ctx.arc(o.x + o.w - 10, o.y + 2, 4, 0, TAU); ctx.fill(); }
        if (local.useTarget?.kind === 'cams') this.outline(ctx, () => rr(ctx, o.x - 8, o.y - 38, o.w + 16, o.h + 52, 10), THEME.ui.task, t);
        break;
      }
      case 'dish': {
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(o.x, o.y + 10, o.r + 6, o.r * 0.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = THEME.prop.metalDark; ctx.beginPath(); ctx.ellipse(o.x, o.y + 4, o.r * 0.55, o.r * 0.4, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = THEME.prop.metal; ctx.fillRect(o.x - 4, o.y - 30, 8, 32); ctx.strokeRect(o.x - 4, o.y - 30, 8, 32);
        ctx.save(); ctx.translate(o.x, o.y - 38); ctx.rotate(Math.sin(t * 0.5) * 0.5);
        ctx.fillStyle = '#d9e0f2'; ctx.beginPath(); ctx.ellipse(0, 0, 34, 15, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#aab4d2'; ctx.beginPath(); ctx.ellipse(0, 2, 24, 9, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = THEME.outline; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -18); ctx.stroke();
        ctx.fillStyle = Math.sin(t * 4) > 0 ? '#ff5a6e' : '#7a2a3a'; ctx.beginPath(); ctx.arc(0, -19, 3, 0, TAU); ctx.fill();
        ctx.restore();
        break;
      }
      case 'panel': {
        const sab = view && view.sabotage;
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, o.x - 3, o.y + 4, o.w + 6, o.h + 4, 6); ctx.fill();
        ctx.fillStyle = '#5d4a1e'; rr(ctx, o.x, o.y - 18 + o.h * 0.5, o.w, o.h * 0.5 + 18, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c9a43a'; rr(ctx, o.x, o.y - 18, o.w, o.h * 0.7, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1b1d26';
        for (let i = 0; i < 4; i++) { ctx.fillRect(o.x + 9 + i * 12, o.y - 12, 6, 14); }
        ctx.fillStyle = sab ? (Math.sin(t * 8) > 0 ? '#ff3355' : '#5a1424') : '#6dff9e';
        ctx.beginPath(); ctx.arc(o.x + o.w - 9, o.y + o.h * 0.4, 4, 0, TAU); ctx.fill();
        if (sab) this.outline(ctx, () => rr(ctx, o.x - 7, o.y - 25, o.w + 14, o.h + 32, 10), THEME.alarm, t);
        break;
      }
      case 'bench':
      case 'crate':
      case 'gen': {
        const fh = o.kind === 'crate' ? 26 : 22; // altura da face frontal
        const top = o.kind === 'crate' ? P.crate : o.kind === 'bench' ? '#e9eef7' : P.metal;
        const face = o.kind === 'crate' ? P.crateDark : o.kind === 'bench' ? '#9aa6c0' : P.metalDark;
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; rr(ctx, o.x - 4, o.y + 6, o.w + 10, o.h + 6, 8); ctx.fill();
        ctx.fillStyle = face; rr(ctx, o.x, o.y - fh + o.h * 0.35, o.w, o.h - o.h * 0.35 + fh, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = top; rr(ctx, o.x, o.y - fh, o.w, o.h * 0.7, 6); ctx.fill(); ctx.stroke();
        if (o.kind === 'crate') {
          ctx.strokeStyle = shade(P.crate, -0.25); ctx.lineWidth = 2;
          for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(o.x + 4, o.y - fh + (o.h * 0.7 * i) / 3); ctx.lineTo(o.x + o.w - 4, o.y - fh + (o.h * 0.7 * i) / 3); ctx.stroke(); }
          ctx.fillStyle = '#3a2b18'; ctx.fillRect(o.x + o.w / 2 - 3, o.y - fh + o.h * 0.7 + 2, 6, o.h * 0.3 + fh - 6);
        } else if (o.kind === 'bench') {
          const cols = ['#58e0ff', '#ff6fb5', '#8dff7a', '#ffd23f'];
          for (let i = 0; i < 4; i++) {
            const bx = o.x + 26 + i * 55, by = o.y - fh + 12;
            ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.strokeStyle = ol; ctx.lineWidth = 1.8;
            rr(ctx, bx - 6, by - 10, 12, 18, 4); ctx.fill(); ctx.stroke();
            ctx.fillStyle = cols[i]; rr(ctx, bx - 5, by - 1, 10, 8, 3); ctx.fill();
          }
        } else {
          // gerador: faixa de alerta + luzes
          ctx.save(); rr(ctx, o.x + 6, o.y + o.h * 0.4, o.w - 12, 12, 3); ctx.clip();
          ctx.fillStyle = '#ffd23f'; ctx.fillRect(o.x, o.y + o.h * 0.4, o.w, 12);
          ctx.fillStyle = '#1b1d26';
          for (let i = -12; i < o.w; i += 14) { ctx.beginPath(); ctx.moveTo(o.x + i, o.y + o.h * 0.4 + 12); ctx.lineTo(o.x + i + 7, o.y + o.h * 0.4 + 12); ctx.lineTo(o.x + i + 14, o.y + o.h * 0.4); ctx.lineTo(o.x + i + 7, o.y + o.h * 0.4); ctx.fill(); }
          ctx.restore();
          for (let i = 0; i < 3; i++) {
            const on = Math.sin(t * 5 + i * 2 + o.x) > 0;
            ctx.fillStyle = on ? '#6dff9e' : '#245c3a';
            ctx.beginPath(); ctx.arc(o.x + 18 + i * 18, o.y - fh + 14, 4, 0, TAU); ctx.fill();
          }
        }
        break;
      }
      case 'console': this.drawConsole(ctx, o, t, local); break;
    }
  }

  drawConsole(ctx, o, t, local) {
    const st = MAP.stations.find(s => s.id === o.station);
    const ol = THEME.outline;
    const assigned = local.assigned && local.assigned.has(st.id);
    const isTarget = local.useTarget && local.useTarget.kind === 'task' && local.useTarget.id === st.id;
    const scr = st.type === 'wires' ? THEME.prop.screenWarm : st.type === 'unlock' ? '#8dff9a' : THEME.prop.screen;
    ctx.lineWidth = 2.5; ctx.strokeStyle = ol;
    if (st.side === 'n' || st.side === 's') {
      const fh = 18;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, o.x - 3, o.y + 4, o.w + 6, o.h + 4, 6); ctx.fill();
      ctx.fillStyle = '#3c4565'; rr(ctx, o.x, o.y - fh + o.h * 0.5, o.w, o.h * 0.5 + fh, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6f7ba3'; rr(ctx, o.x, o.y - fh, o.w, o.h * 0.65, 6); ctx.fill(); ctx.stroke();
      // tela
      ctx.fillStyle = '#0d1a2a'; rr(ctx, o.x + 7, o.y - fh + 5, o.w - 14, o.h * 0.65 - 10, 3); ctx.fill();
      ctx.fillStyle = scr; ctx.globalAlpha = 0.85;
      for (let i = 0; i < 3; i++) ctx.fillRect(o.x + 11, o.y - fh + 9 + i * 5, (o.w - 22) * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + i + o.x))), 2.5);
      ctx.globalAlpha = 1;
      ctx.fillStyle = Math.sin(t * 4 + o.x) > 0 ? '#ff5a6e' : '#55243a';
      ctx.beginPath(); ctx.arc(o.x + o.w - 10, o.y + o.h * 0.5 - 2, 3, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, o.x - 3, o.y + 6, o.w + 6, o.h + 2, 6); ctx.fill();
      ctx.fillStyle = '#3c4565'; rr(ctx, o.x, o.y - 6, o.w, o.h + 6, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6f7ba3'; rr(ctx, o.x, o.y - 14, o.w, o.h, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0d1a2a'; rr(ctx, o.x + 6, o.y - 8, o.w - 12, o.h - 14, 3); ctx.fill();
      ctx.fillStyle = scr; ctx.globalAlpha = 0.85;
      for (let i = 0; i < 4; i++) ctx.fillRect(o.x + 10, o.y - 3 + i * 9, (o.w - 20) * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + i))), 3);
      ctx.globalAlpha = 1;
    }
    if (assigned) {
      const pad = 7;
      this.outline(ctx, () => rr(ctx, o.x - pad, o.y - (st.side === 'n' || st.side === 's' ? 18 : 14) - pad, o.w + pad * 2, o.h + 18 + pad * 2, 10), THEME.ui.task, t);
      if (isTarget) { ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = THEME.ui.task; rr(ctx, o.x - 7, o.y - 25, o.w + 14, o.h + 32, 10); ctx.fill(); ctx.restore(); }
      this.bang(ctx, o.x + o.w / 2, o.y - 44, t);
    }
  }

  bang(ctx, x, y, t) {
    const by = y + Math.sin(t * 4) * 3;
    ctx.fillStyle = THEME.ui.task; ctx.strokeStyle = THEME.outline; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, by, 10, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = THEME.outline; ctx.font = `900 15px ${THEME.font.display}`; ctx.textAlign = 'center'; ctx.fillText('!', x, by + 5.5);
  }

  drawArrows(ctx, targets, ox, oy, z, t) {
    const w = this.w, h = this.h, m = 34;
    for (const tg of targets) {
      const X = ox + tg.x * z, Y = oy + tg.y * z;
      if (X > m && X < w - m && Y > m + 40 && Y < h - m) continue;
      const cx = w / 2, cy = h / 2;
      const a = Math.atan2(Y - cy, X - cx);
      const k = Math.min((w / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (h / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
      const px = cx + Math.cos(a) * k, py = cy + Math.sin(a) * k;
      ctx.save();
      ctx.translate(px, py); ctx.rotate(a);
      ctx.globalAlpha = 0.75 + Math.sin(t * 5) * 0.2;
      ctx.fillStyle = tg.color || THEME.ui.task; ctx.strokeStyle = THEME.outline; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  toScreen(x, y) { const { ox, oy, z } = this.view || { ox: 0, oy: 0, z: 1 }; return [ox + x * z, oy + y * z]; }
}
