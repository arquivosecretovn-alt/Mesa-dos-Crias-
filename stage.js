// Palco comum dos jogos: mesa 3D em perspectiva, lugares com foto, holofote,
// cronômetro da vez e efeitos voadores (cartas, fichas, reações).
import { play } from './sound.js';

export const fmt = n => {
  n = Math.round(n || 0);
  const neg = n < 0; n = Math.abs(n);
  let s;
  if (n >= 1e6) s = (n / 1e6).toFixed(n % 1e6 >= 1e5 ? 1 : 0).replace('.', ',') + 'M';
  else if (n >= 1e5) s = Math.round(n / 1e3) + 'K';
  else s = n.toLocaleString('pt-BR');
  return (neg ? '−' : '') + s;
};

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const hue = name => { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
export const initials = name => String(name || '?').replace(/\p{Extended_Pictographic}/gu, '').trim().split(/\s+/).filter(Boolean).map(w => Array.from(w)[0]).join('').slice(0, 2).toUpperCase() || '?';

// Avatar: foto do jogador, ou as iniciais num círculo colorido
export function avatarHTML(name, photo) {
  if (photo && /^\/p\/[0-9a-z]+\?v=[0-9a-z]+$|^data:image\//.test(photo)) return `<img src="${esc(photo)}" alt="" draggable="false">`;
  const h = hue(name);
  return `<span class="ini" style="background:linear-gradient(135deg,hsl(${h} 70% 55%),hsl(${(h + 40) % 360} 70% 38%))">${esc(initials(name))}</span>`;
}

function stadiumPoint(w, h, pad, frac) {
  const vertical = h >= w;
  const R = (vertical ? w : h) / 2 + pad;
  const L = Math.max(0, ((vertical ? h : w) - (vertical ? w : h)) / 2);
  const P = 2 * Math.PI * R + 4 * L;
  let s = ((frac % 1) + 1) % 1 * P;
  if (vertical) {
    const q = Math.PI * R / 2;
    if (s <= q) { const a = Math.PI / 2 + s / R; return { x: R * Math.cos(a), y: L + R * Math.sin(a) }; }
    s -= q;
    if (s <= 2 * L) return { x: -R, y: L - s };
    s -= 2 * L;
    if (s <= Math.PI * R) { const a = Math.PI + s / R; return { x: R * Math.cos(a), y: -L + R * Math.sin(a) }; }
    s -= Math.PI * R;
    if (s <= 2 * L) return { x: R, y: -L + s };
    s -= 2 * L;
    const a = s / R; return { x: R * Math.cos(a), y: L + R * Math.sin(a) };
  }
  if (s <= L) return { x: -s, y: R };
  s -= L;
  if (s <= Math.PI * R) { const a = Math.PI / 2 + s / R; return { x: -L + R * Math.cos(a), y: R * Math.sin(a) }; }
  s -= Math.PI * R;
  if (s <= 2 * L) return { x: -L + s, y: -R };
  s -= 2 * L;
  if (s <= Math.PI * R) { const a = -Math.PI / 2 + s / R; return { x: L + R * Math.cos(a), y: R * Math.sin(a) }; }
  s -= Math.PI * R;
  return { x: L - s, y: R };
}

const RING_C = 2 * Math.PI * 27;

export class Stage {
  constructor(opts) {
    this.opts = opts; // { spd(), vibrate(), onSit(i) }
    this.stage = document.getElementById('stage');
    this.tableEl = document.getElementById('poker-table');
    this.seatsEl = document.getElementById('seats');
    this.fx = document.getElementById('fx');
    this.spot = document.getElementById('spot');
    this.centerMsg = document.getElementById('center-msg');
    this.seatEls = [];
    this.cfg = null;
    this.turn = { seat: -1, start: 0, total: 1, me: false, ticked: 0 };
    this.timers = [];
    this.onLayout = null;
    requestAnimationFrame(this.ringLoop.bind(this));
    // no celular a barra do navegador some/aparece e muda a altura: só refaz o layout
    // quando a mudança é grande de verdade (evita a mesa "pulando")
    this.lastSize = { w: 0, h: 0 };
    let rt = null;
    new ResizeObserver(() => {
      const w = this.stage.clientWidth, h = this.stage.clientHeight;
      if (Math.abs(w - this.lastSize.w) < 2 && Math.abs(h - this.lastSize.h) < 90) return;
      clearTimeout(rt);
      rt = setTimeout(() => { if (this.cfg) { this.layout(); this.onLayout && this.onLayout(); } }, 120);
    }).observe(this.stage);
  }

  get spd() { return this.opts.spd(); }
  ms(v) { return v * this.spd; }
  later(ms, fn) { const t = setTimeout(fn, ms); this.timers.push(t); return t; }
  clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }

  // cfg: { key, n, you, handSpace, kind: 'poker'|'cards' }
  configure(cfg) {
    const same = this.cfg && this.cfg.key === cfg.key && this.cfg.n === cfg.n;
    const moved = this.cfg && (this.cfg.you !== cfg.you || this.cfg.handSpace !== cfg.handSpace);
    this.cfg = cfg;
    this.stage.dataset.game = cfg.kind;
    if (!same) { this.build(cfg.n); this.layout(); return true; }
    if (moved) this.layout();
    return false;
  }

  build(n) {
    this.clearTimers();
    this.fx.innerHTML = '';
    this.seatsEl.innerHTML = '';
    this.seatEls = [];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div');
      el.className = 'seat empty';
      el.innerHTML = `
        <div class="seat-cards"></div>
        <div class="row">
          <div class="av"><svg viewBox="0 0 60 60"><circle class="ring-bg" cx="30" cy="30" r="27"/><circle class="ring" cx="30" cy="30" r="27" stroke-dasharray="${RING_C}" stroke-dashoffset="0"/></svg><div class="avf"></div><span class="cnt"></span></div>
          <div class="plate"><div class="nm">Livre</div><div class="stw"><span class="pchips"><i></i><i></i><i></i></span><div class="st"></div></div></div>
          <span class="react-badge"></span>
        </div>
        <div class="tag"></div><div class="bubble"></div><div class="hand-tag"></div>`;
      el.addEventListener('click', () => { if (el.classList.contains('can-sit')) this.opts.onSit(i); });
      this.seatsEl.appendChild(el);
      this.seatEls.push(el);
    }
  }

  // ---------- geometria 3D ----------
  project(x, y) {
    const g = this.g;
    const z = y * g.sin;
    const f = g.d / (g.d - z);
    return { x: g.cx + x * f, y: g.cy + y * g.cos * f, f };
  }

  layout() {
    const cfg = this.cfg;
    if (!cfg) return;
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    if (!W || !H) return;
    this.lastSize = { w: W, h: H };
    const portrait = H > W * 1.1;
    const tilt = (portrait ? 17 : 32) * Math.PI / 180;
    const d = Math.max(W, H) * 1.5;
    const sin = Math.sin(tilt), cos = Math.cos(tilt);
    // poker: mesa um pouco menor, para o jogador de cima (cartas + foto) e os dos lados não ficarem tapados
    const pk = cfg.kind === 'poker';
    const mx = portrait ? (pk ? 88 : 52) : (pk ? 130 : 100);
    const top = (portrait ? 62 : 64) + (cfg.kind === 'cards' && portrait ? 88 : cfg.kind === 'cards' ? 20 : 0) + (pk ? (portrait ? 70 : 78) : 0);
    const bottom = (cfg.handSpace || 0) + (portrait ? 56 : 48) + (cfg.kind === 'poker' && !portrait ? 70 : 0);
    const availW = W - 2 * mx, availH = Math.max(120, H - top - bottom);
    let tw = portrait ? availW : availH * 2.1, th = portrait ? availW * 1.85 : availH * 1.1;
    let ft = 1, fb = 1;
    for (let k = 0; k < 5; k++) {
      ft = d / (d + (th / 2) * sin);
      fb = d / (d - (th / 2) * sin);
      const projH = (th / 2) * cos * (ft + fb);
      const projW = tw * Math.max(1, fb * 0.97);
      const s = Math.min(availW / projW, availH / projH);
      tw *= s; th *= s;
    }
    ft = d / (d + (th / 2) * sin);
    fb = d / (d - (th / 2) * sin);
    const projH = (th / 2) * cos * (ft + fb);
    const cx = W / 2;
    const cy = top + (availH - projH) / 2 + (th / 2) * cos * ft;
    this.g = { W, H, cx, cy, tw, th, tilt, d, sin, cos, portrait };
    const rail = Math.max(10, Math.min(20, Math.min(tw, th) * 0.045));
    Object.assign(this.tableEl.style, {
      left: cx - tw / 2 + 'px', top: cy - th / 2 + 'px', width: tw + 'px', height: th + 'px',
      transform: `perspective(${d}px) rotateX(${(tilt * 180 / Math.PI).toFixed(2)}deg)`
    });
    this.tableEl.style.setProperty('--rail', rail + 'px');
    const shadow = document.getElementById('table-shadow');
    const sb = this.project(0, th / 2);
    Object.assign(shadow.style, { left: cx - tw * fb * 0.55 + 'px', width: tw * fb * 1.1 + 'px', top: sb.y - 10 + 'px' });

    // lugares em volta da mesa (você sempre embaixo)
    const n = cfg.n;
    const base = cfg.you >= 0 ? cfg.you : 0;
    this.planeSeats = [];
    this.seatPos = [];
    for (let i = 0; i < n; i++) {
      const rel = (i - base + n) % n;
      const isMe = cfg.you >= 0 && rel === 0;
      let p = stadiumPoint(tw, th, 4, rel / n);
      if (isMe) p = { x: 0, y: th / 2 - (cfg.kind === 'poker' ? 2 : -6) };
      this.planeSeats.push(p);
      const q = this.project(p.x, p.y);
      this.seatPos.push(q);
      const el = this.seatEls[i];
      el.style.left = q.x + 'px';
      el.style.top = q.y + 'px';
      el.style.setProperty('--depth', Math.max(0.8, Math.min(1.08, q.f)).toFixed(3));
      el.style.zIndex = String(5 + Math.round(q.f * 10));
    }
    // barra de reações ao lado da sua foto
    const bar = document.getElementById('emo-bar');
    if (bar && cfg.kind !== 'war' && cfg.kind !== 'mono' && cfg.kind !== 'sinuca') {
      const me = cfg.you >= 0 && cfg.kind !== 'chess' ? this.seatPos[cfg.you] : null;
      if (me) {
        // fica colada à esquerda da foto
        const off = cfg.kind === 'poker' ? 84 : 38;
        const dy = cfg.kind === 'poker' ? (this.seatEls[cfg.you] ? this.seatEls[cfg.you].offsetHeight / 2 - 30 : 30) : -6;
        bar.style.left = Math.max(20, me.x - off) + 'px';
        bar.style.top = me.y + dy + 'px';
      }
      bar.classList.toggle('show', !!me); bar.classList.toggle('rev', cfg.kind === 'poker'); bar.classList.remove('down');
    }
  }

  // ponto no plano da mesa a `dist` px do lugar i, em direção ao centro
  toward(i, dist, side = 0) {
    const p = this.planeSeats[i];
    const len = Math.hypot(p.x, p.y) || 1;
    const ux = -p.x / len, uy = -p.y / len;
    return this.project(p.x + ux * dist - uy * side, p.y + uy * dist + ux * side);
  }

  // posição dentro do elemento da mesa (para coisas "deitadas" no feltro)
  planeCss(x, y) { return { left: this.g.tw / 2 + x + 'px', top: this.g.th / 2 + y + 'px' }; }

  // ---------- lugares ----------
  renderSeat(i, p, o = {}) {
    const el = this.seatEls[i];
    if (!el) return;
    if (!p) {
      el.className = 'seat empty' + (o.canSit ? ' can-sit' : ' hide');
      const face = el.querySelector('.avf');
      if (face.dataset.k !== 'empty') { face.innerHTML = '<span class="plus">＋</span>'; face.dataset.k = 'empty'; }
      el.querySelector('.nm').textContent = o.canSit ? 'Sentar' : 'Livre';
      el.querySelector('.st').textContent = '';
      el.querySelector('.cnt').textContent = '';
      return;
    }
    const keep = ['winner', 'pulse', 'hurry', 'has-chips'].filter(c => el.classList.contains(c));
    el.className = ['seat', ...keep, o.me ? 'me' : '', o.turn ? 'turn' : '', o.folded ? 'folded' : '',
      o.allin ? 'allin' : '', o.away ? 'away' : '', p.connected === false ? 'offline' : '',
      o.team != null ? 'team' + o.team : '', o.pc ? 'pcol' : ''].filter(Boolean).join(' ');
    if (o.pc) el.style.setProperty('--pc', o.pc); else if (el.style.getPropertyValue('--pc')) el.style.removeProperty('--pc');
    const face = el.querySelector('.avf');
    const k = (p.photo || '') + '|' + p.name;
    if (face.dataset.k !== k) { face.innerHTML = avatarHTML(p.name, p.photo); face.dataset.k = k; }
    const nm = el.querySelector('.nm');
    const nmText = o.me ? p.name + ' (você)' : p.name;
    if (nm.textContent !== nmText) nm.textContent = nmText;
    const st = el.querySelector('.st');
    st.classList.toggle('txt', o.subNum == null);
    el.classList.toggle('has-chips', o.subNum != null);
    if (o.subNum != null) {
      if (st._v != null && st._v !== o.subNum) {
        const pc = el.querySelector('.pchips');
        pc.classList.remove('up', 'down'); void pc.offsetWidth;
        pc.classList.add(o.subNum > st._v ? 'up' : 'down');
      }
      this.animateNumber(st, o.subNum, o.subText);
    } else st.textContent = o.subText || '';
    el.querySelector('.tag').textContent = p.connected === false ? 'OFFLINE' : p.leaving ? 'SAINDO' : (o.tag || '');
    const cnt = el.querySelector('.cnt');
    cnt.textContent = o.count != null && o.count > 0 ? o.count : '';
  }

  seatFace(i) { return this.seatEls[i] ? this.seatEls[i].querySelector('.av') : null; }

  bubble(i, text, cls) {
    const b = this.seatEls[i] && this.seatEls[i].querySelector('.bubble');
    if (!b) return;
    b.className = 'bubble ' + (cls || '');
    b.textContent = text;
    void b.offsetWidth;
    b.classList.add('show');
  }

  // holofote no feltro apontando para quem joga
  setSpot(i) {
    if (i < 0 || !this.planeSeats || !this.planeSeats[i]) { this.spot.classList.remove('on'); return; }
    const p = this.planeSeats[i];
    const k = 0.72;
    Object.assign(this.spot.style, this.planeCss(p.x * k, p.y * k));
    this.spot.classList.add('on');
  }

  setTurn(seat, turnLeft, turnTime, isMe) {
    const total = turnTime * 1000;
    this.turn = { seat, start: performance.now() - Math.max(0, total - turnLeft), total, me: isMe, ticked: 0 };
    this.setSpot(seat);
  }

  ringLoop(now) {
    requestAnimationFrame(this.ringLoop.bind(this));
    const t = this.turn;
    if (t.seat < 0 || !this.seatEls[t.seat]) return;
    const ring = this.seatEls[t.seat].querySelector('.ring');
    const left = Math.max(0, 1 - (now - t.start) / t.total);
    ring.setAttribute('stroke-dashoffset', (RING_C * (1 - left)).toFixed(1));
    ring.style.stroke = left > 0.5 ? '#36d399' : left > 0.22 ? '#f6c453' : '#ff5a6a';
    this.seatEls[t.seat].classList.toggle('hurry', left < 0.22);
    if (t.me && left < 0.2 && left > 0) {
      const sec = Math.ceil(left * t.total / 1000);
      if (sec !== t.ticked) { t.ticked = sec; play('tick'); }
    }
  }

  animateNumber(el, to, overrideText) {
    if (overrideText) { el.textContent = overrideText; el._v = to; return; }
    const from = el._v ?? to;
    el._v = to;
    if (el._raf) cancelAnimationFrame(el._raf);
    if (from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), dur = this.ms(700);
    const stepFn = now => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (k < 1) el._raf = requestAnimationFrame(stepFn);
    };
    el._raf = requestAnimationFrame(stepFn);
  }

  // ---------- efeitos ----------
  rel(el) {
    const a = el.getBoundingClientRect(), s = this.stage.getBoundingClientRect();
    return { x: a.left - s.left + a.width / 2, y: a.top - s.top + a.height / 2, w: a.width, h: a.height };
  }

  // voo com arco: elemento sai de `from` e pousa em `to` (centros)
  fly(el, from, to, o = {}) {
    el.classList.add('fly');
    el.style.left = '0px';
    el.style.top = '0px';
    this.fx.appendChild(el);
    const w = o.w || el.offsetWidth, h = o.h || el.offsetHeight;
    const arc = o.arc ?? 40;
    const mx = (from.x + to.x) / 2, my = Math.min(from.y, to.y) - arc;
    const r0 = o.r0 || 0, r1 = o.r1 || 0, s0 = o.s0 ?? 0.7, s1 = o.s1 ?? 1;
    const kf = [
      { transform: `translate(${from.x - w / 2}px, ${from.y - h / 2}px) rotate(${r0}deg) scale(${s0})`, opacity: o.o0 ?? 0 },
      { transform: `translate(${mx - w / 2}px, ${my - h / 2}px) rotate(${(r0 + r1) / 2}deg) scale(${(s0 + s1) / 2 * 1.12})`, opacity: 1, offset: 0.5 },
      { transform: `translate(${to.x - w / 2}px, ${to.y - h / 2}px) rotate(${r1}deg) scale(${s1})`, opacity: o.o1 ?? 1 }
    ];
    const a = el.animate(kf, { duration: this.ms(o.dur || 420), delay: o.delay || 0, easing: o.ease || 'cubic-bezier(.25,.75,.3,1)', fill: 'both' });
    a.onfinish = () => { if (!o.keep) el.remove(); o.done && o.done(el); };
    return a;
  }

  chipStack(amount, bb, maxChips = 4) {
    const ratio = amount / Math.max(1, bb);
    const tier = ratio < 2 ? 1 : ratio < 5 ? 2 : ratio < 15 ? 3 : ratio < 40 ? 4 : ratio < 100 ? 5 : 6;
    const n = Math.max(1, Math.min(maxChips, Math.ceil(Math.log2(ratio + 1) / 1.2)));
    let h = '<span class="stack">';
    for (let k = 0; k < n; k++) h += `<i class="chip c${Math.max(1, tier - ((n - 1 - k) % 3))}" style="--k:${k}"></i>`;
    return h + '</span>';
  }

  flyChips(from, to, count = 3, o = {}) {
    if (!from || !to) { o.done && o.done(); return; }
    for (let k = 0; k < count; k++) {
      const ch = document.createElement('i');
      ch.className = 'chip fly c' + (o.colors ? o.colors[k % o.colors.length] : 2 + (k % 4));
      const jitter = { x: to.x + (Math.random() * 14 - 7), y: to.y + (Math.random() * 8 - 4) };
      this.fly(ch, from, jitter, {
        w: 22, h: 14, arc: 30 + Math.random() * 30, s0: 0.6, s1: 1, dur: o.dur || 460, delay: (o.delay || 0) + k * this.ms(55),
        r0: Math.random() * 90 - 45, done: k === count - 1 ? () => o.done && o.done() : null
      });
    }
    this.later(o.delay || 0, () => play(count > 4 ? 'chips' : 'chip'));
  }

  // raios de luz atrás de um ponto (vitória)
  rays(point, color = '246,196,83') {
    const r = document.createElement('div');
    r.className = 'rays';
    r.style.setProperty('--rc', color);
    r.style.left = point.x + 'px';
    r.style.top = point.y + 'px';
    this.fx.appendChild(r);
    setTimeout(() => r.remove(), this.ms(2600));
  }

  pop(point, text, cls = '') {
    const el = document.createElement('div');
    el.className = 'pop-text ' + cls;
    el.textContent = text;
    el.style.left = point.x + 'px';
    el.style.top = point.y + 'px';
    this.fx.appendChild(el);
    setTimeout(() => el.remove(), this.ms(1600));
  }

  // embaralhar no centro antes de dar as cartas
  shuffle(at, makeBack, w) {
    const cards = [];
    for (let k = 0; k < 6; k++) {
      const c = makeBack();
      c.classList.add('fly');
      c.style.setProperty('--cw', w + 'px');
      this.fx.appendChild(c);
      cards.push(c);
    }
    const hw = w / 2, hh = w * 0.7;
    cards.forEach((c, k) => {
      const side = k % 2 ? 1 : -1;
      const a = c.animate([
        { transform: `translate(${at.x - hw}px, ${at.y - hh - k}px) rotate(0deg)` },
        { transform: `translate(${at.x - hw + side * w * 0.75}px, ${at.y - hh - k * 1.5}px) rotate(${side * 8}deg)`, offset: 0.35 },
        { transform: `translate(${at.x - hw + side * w * 0.6}px, ${at.y - hh - 10 - k}px) rotate(${side * -4}deg)`, offset: 0.55 },
        { transform: `translate(${at.x - hw}px, ${at.y - hh - k * 0.6}px) rotate(0deg)` }
      ], { duration: this.ms(720), delay: k * 25, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
      a.onfinish = () => setTimeout(() => c.remove(), this.ms(250));
    });
    play('shuffle');
    return this.ms(720) + 150;
  }

  seatOfPid(st, pid) { return st ? st.seats.findIndex(p => p && p.pid === pid) : -1; }

  reaction(st, pid, emoji) {
    const i = this.seatOfPid(st, pid);
    const from = i >= 0 && this.seatPos && this.seatPos[i] ? this.seatPos[i] : { x: this.stage.clientWidth / 2, y: this.stage.clientHeight - 30 };
    // emoji grande que salta da foto e uma chuva de mini-emojis
    const el = document.createElement('div');
    el.className = 'react-fly';
    el.textContent = emoji;
    el.style.left = from.x + 'px';
    el.style.top = from.y + 'px';
    this.fx.appendChild(el);
    el.animate([
      { transform: 'translate(-50%, -50%) scale(.2) rotate(-20deg)', opacity: 0 },
      { transform: 'translate(-50%, -150%) scale(1.5) rotate(8deg)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%, -140%) scale(1.25) rotate(-6deg)', opacity: 1, offset: 0.45 },
      { transform: 'translate(-50%, -150%) scale(1.3) rotate(4deg)', opacity: 1, offset: 0.7 },
      { transform: 'translate(-50%, -60%) scale(.3)', opacity: 0 }
    ], { duration: this.ms(1700), easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' }).onfinish = () => el.remove();
    for (let k = 0; k < 7; k++) {
      const m = document.createElement('div');
      m.className = 'react-mini';
      m.textContent = emoji;
      m.style.left = from.x + 'px';
      m.style.top = from.y + 'px';
      this.fx.appendChild(m);
      const a = (Math.PI * 2 * k) / 7 + Math.random() * 0.4, r = 50 + Math.random() * 40;
      m.animate([
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r - 40}px)) scale(1)`, opacity: 1, offset: 0.5 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * r * 1.3}px), calc(-50% + ${Math.sin(a) * r - 10}px)) scale(.6)`, opacity: 0 }
      ], { duration: this.ms(1100), delay: this.ms(150), easing: 'ease-out', fill: 'both' }).onfinish = () => m.remove();
    }
    // ícone pequeno ao lado da foto por alguns segundos
    if (i >= 0 && this.seatEls && this.seatEls[i] && this.seatEls[i].querySelector('.react-badge')) { /* v223 */
      const b = this.seatEls[i].querySelector('.react-badge');
      b.textContent = emoji;
      b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
      clearTimeout(b._t);
      b._t = setTimeout(() => b.classList.remove('show'), 6000);
    }
    play('pop');
  }

  // arrastar uma carta da mão e soltar na mesa
  enableDrag(container, selector, { canDrag, onDrop, onTap }) {
    let drag = null;
    container.addEventListener('pointerdown', e => {
      const el = e.target.closest(selector);
      if (!el || e.button > 0) return;
      drag = { el, x0: e.clientX, y0: e.clientY, moved: false, id: e.pointerId };
    });
    window.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved && Math.hypot(dx, dy) > 12) {
        if (!canDrag(drag.el)) { drag = null; return; }
        drag.moved = true;
        drag.base = drag.el.style.transform;
        drag.el.classList.add('dragging');
        try { drag.el.setPointerCapture(e.pointerId); } catch { /* */ }
      }
      if (drag && drag.moved) {
        drag.el.style.transform = `${drag.base} translate(${dx}px, ${dy}px) rotate(${dx * 0.04}deg) scale(1.08)`;
        const handTop = container.getBoundingClientRect().top;
        drag.el.classList.toggle('drop-ok', e.clientY < handTop - 10);
      }
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (!d.moved) return;
      d.el.classList.remove('dragging', 'drop-ok');
      const handTop = container.getBoundingClientRect().top;
      d.el.style.transform = d.base;
      d.suppressClick = true;
      d.el._noClick = Date.now();
      if (e.clientY < handTop - 10) onDrop(d.el);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  chatPop(st, pid, text) {
    const i = this.seatOfPid(st, pid);
    if (i < 0) return;
    const seat = this.seatEls && this.seatEls[i]; if (!seat) return; /* v223: Modo Treinador não tem cadeiras na tela */
    seat.querySelectorAll('.chat-pop').forEach(e => e.remove());
    const el = document.createElement('div');
    el.className = 'chat-pop';
    el.textContent = text.length > 60 ? text.slice(0, 58) + '…' : text;
    seat.appendChild(el);
    setTimeout(() => el.remove(), 4100);
  }

  message(html) { if (this.centerMsg.innerHTML !== html) this.centerMsg.innerHTML = html; }
}
