// ============================================================================
// MINIJOGOS DE TAREFA — cada um monta dentro de um elemento e chama done().
//   wires     → ligar os fios da mesma cor (arrastar)
//   calibrate → travar o ponteiro na faixa verde (3 vezes)
//   unlock    → apertar de 1 a 10 em ordem
// ============================================================================
const SVGNS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const TASKS = { wires, calibrate, unlock };

// ------------------------------------------------------------------ fios
function wires(root, { done, sfx }) {
  const COLORS = [['#ff4a5a', 'vermelho'], ['#3d8bff', 'azul'], ['#ffd23f', 'amarelo'], ['#ff6fd0', 'rosa']];
  const W = 340, H = 280;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'task-svg wires' }, root);
  el('rect', { x: 0, y: 0, width: W, height: H, rx: 18, fill: '#252b44' }, svg);
  el('rect', { x: 6, y: 6, width: W - 12, height: H - 12, rx: 14, fill: 'none', stroke: '#3c4566', 'stroke-width': 2 }, svg);
  const left = shuffle([0, 1, 2, 3]), right = shuffle([0, 1, 2, 3]);
  const ys = [52, 112, 172, 232];
  const linesG = el('g', {}, svg);
  const plugs = { L: [], R: [] };
  for (let i = 0; i < 4; i++) {
    const cl = COLORS[left[i]][0], cr = COLORS[right[i]][0];
    el('rect', { x: 10, y: ys[i] - 11, width: 34, height: 22, rx: 5, fill: '#596383' }, svg);
    el('rect', { x: 10, y: ys[i] - 7, width: 22, height: 14, rx: 3, fill: cl }, svg);
    plugs.L.push({ x: 46, y: ys[i], c: left[i] });
    el('rect', { x: W - 44, y: ys[i] - 11, width: 34, height: 22, rx: 5, fill: '#596383' }, svg);
    el('rect', { x: W - 32, y: ys[i] - 7, width: 22, height: 14, rx: 3, fill: cr }, svg);
    const lamp = el('circle', { cx: W - 56, cy: ys[i], r: 6, fill: '#3a2230', stroke: '#141a2e', 'stroke-width': 2 }, svg);
    plugs.R.push({ x: W - 46, y: ys[i], c: right[i], lamp });
  }
  const dots = plugs.L.map(p => el('circle', { cx: p.x, cy: p.y, r: 9, fill: COLORS[p.c][0], stroke: '#141a2e', 'stroke-width': 3, class: 'grab' }, svg));
  const connected = new Set();
  let drag = null;

  const pt = e => {
    const r = svg.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const wireLine = (c) => el('line', { stroke: COLORS[c][0], 'stroke-width': 11, 'stroke-linecap': 'round' }, linesG);

  svg.addEventListener('pointerdown', e => {
    const p = pt(e);
    const i = plugs.L.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 30 && !connected.has(q.c));
    if (i < 0) return;
    svg.setPointerCapture(e.pointerId);
    drag = { i, line: wireLine(plugs.L[i].c) };
    drag.line.setAttribute('x1', plugs.L[i].x); drag.line.setAttribute('y1', plugs.L[i].y);
    drag.line.setAttribute('x2', p.x); drag.line.setAttribute('y2', p.y);
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = pt(e);
    drag.line.setAttribute('x2', p.x); drag.line.setAttribute('y2', p.y);
  });
  const up = e => {
    if (!drag) return;
    const p = pt(e);
    const L = plugs.L[drag.i];
    const R = plugs.R.find(q => Math.hypot(q.x - p.x, q.y - p.y) < 36);
    if (R && R.c === L.c) {
      drag.line.setAttribute('x2', R.x); drag.line.setAttribute('y2', R.y);
      R.lamp.setAttribute('fill', '#6dff9e');
      dots[drag.i].setAttribute('cx', L.x);
      connected.add(L.c);
      sfx('click');
      if (connected.size === 4) setTimeout(done, 350);
    } else drag.line.remove();
    drag = null;
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  return () => {};
}

// ------------------------------------------------------------------ calibrar
function calibrate(root, { done, sfx }) {
  const wrap = document.createElement('div');
  wrap.className = 'calib';
  root.appendChild(wrap);
  const bars = [];
  for (let i = 0; i < 3; i++) {
    const row = document.createElement('div');
    row.className = 'calib-row';
    const zoneW = 18 - i * 2.5;
    const zoneX = 18 + Math.random() * (64 - zoneW);
    row.innerHTML = `<div class="calib-track"><div class="calib-zone" style="left:${zoneX}%;width:${zoneW}%"></div><div class="calib-needle"></div></div><div class="calib-led"></div>`;
    wrap.appendChild(row);
    bars.push({ row, needle: row.querySelector('.calib-needle'), led: row.querySelector('.calib-led'), zoneX, zoneW, speed: 0.55 + i * 0.28, ph: Math.random() * 6, locked: false });
  }
  const btn = document.createElement('button');
  btn.className = 'calib-btn';
  btn.textContent = 'Travar';
  wrap.appendChild(btn);
  let cur = 0, raf, t0 = performance.now();
  const pos = b => { const t = (performance.now() - t0) / 1000; return 50 + 48 * Math.sin(t * b.speed * Math.PI + b.ph); };
  const loop = () => {
    bars.forEach((b, i) => {
      b.row.classList.toggle('active', i === cur);
      if (!b.locked) b.needle.style.left = pos(b) + '%';
    });
    raf = requestAnimationFrame(loop);
  };
  loop();
  const press = () => {
    const b = bars[cur];
    if (!b) return;
    const p = pos(b);
    if (p >= b.zoneX - 1 && p <= b.zoneX + b.zoneW + 1) {
      b.locked = true; b.led.classList.add('on'); sfx('click');
      cur++;
      if (cur >= bars.length) { btn.disabled = true; setTimeout(done, 400); }
    } else {
      sfx('error');
      b.row.classList.remove('shake'); void b.row.offsetWidth; b.row.classList.add('shake');
    }
  };
  btn.addEventListener('click', press);
  const key = e => { if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') { e.preventDefault(); e.stopPropagation(); press(); } };
  window.addEventListener('keydown', key, true);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key, true); };
}

// ------------------------------------------------------------------ destravar
function unlock(root, { done, sfx }) {
  const wrap = document.createElement('div');
  wrap.className = 'unlock';
  root.appendChild(wrap);
  const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  let next = 1;
  const btns = nums.map(n => {
    const b = document.createElement('button');
    b.className = 'unlock-key';
    b.textContent = n;
    b.addEventListener('click', () => {
      if (n === next) {
        b.classList.add('on'); next++; sfx('click');
        if (next > 10) setTimeout(done, 350);
      } else {
        sfx('error');
        wrap.classList.remove('shake'); void wrap.offsetWidth; wrap.classList.add('shake');
        next = 1;
        btns.forEach(x => x.classList.remove('on'));
      }
    });
    wrap.appendChild(b);
    return b;
  });
  return () => {};
}

// ------------------------------------------------------------------ abastecer
// segura o botão até encher; soltar no meio não perde o progresso
function fuel(root, { done, sfx }) {
  const wrap = document.createElement('div');
  wrap.className = 'fuel';
  wrap.innerHTML = `<div class="fuel-tank"><div class="fuel-liquid"></div><div class="fuel-marks"><i></i><i></i><i></i><i></i></div></div>
    <button class="hold-btn" type="button">Segurar pra encher</button>`;
  root.appendChild(wrap);
  const liq = wrap.querySelector('.fuel-liquid'), btn = wrap.querySelector('.hold-btn');
  let v = 0, holding = false, raf, last = performance.now(), finished = false, tick = 0;
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (holding && !finished) {
      v = Math.min(1, v + dt / 2.6);
      tick += dt; if (tick > 0.12) { tick = 0; sfx('bubble'); }
      if (v >= 1) { finished = true; btn.textContent = 'Cheio!'; btn.disabled = true; setTimeout(done, 450); }
    }
    liq.style.height = (v * 100) + '%';
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const on = e => { e.preventDefault(); holding = true; btn.classList.add('on'); };
  const off = () => { holding = false; btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', on);
  window.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  const key = e => { if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') holding = true; else holding = false; } };
  window.addEventListener('keydown', key, true);
  window.addEventListener('keyup', key, true);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('pointerup', off); window.removeEventListener('keydown', key, true); window.removeEventListener('keyup', key, true); };
}

// ------------------------------------------------------------------ escanear
function scan(root, { done, sfx }) {
  const wrap = document.createElement('div');
  wrap.className = 'scan';
  wrap.innerHTML = `<div class="scan-pad"><div class="scan-beam"></div><div class="scan-ring"></div></div>
    <div class="scan-info"><b>Escaneando…</b><span class="scan-pct">0%</span></div><div class="scan-bar"><i></i></div>
    <div class="scan-data"></div>`;
  root.appendChild(wrap);
  const bar = wrap.querySelector('.scan-bar i'), pct = wrap.querySelector('.scan-pct'), data = wrap.querySelector('.scan-data');
  const facts = ['Altura: 1,6 m', 'Peso: 62 kg', 'Tipo sanguíneo: O+', 'Batimento: 88 bpm', 'Humor: desconfiado'];
  let t0 = performance.now(), raf, shown = 0;
  const loop = now => {
    const k = Math.min(1, (now - t0) / 6000);
    bar.style.width = (k * 100) + '%';
    pct.textContent = Math.floor(k * 100) + '%';
    const n = Math.floor(k * facts.length);
    while (shown < n) { const d = document.createElement('div'); d.textContent = facts[shown++]; data.appendChild(d); sfx('click'); }
    if (k >= 1) { wrap.querySelector('b').textContent = 'Escaneamento completo'; setTimeout(done, 500); return; }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}

// ------------------------------------------------------------------ sintonizar
// arrasta o controle até a onda ficar igual à de referência
function align(root, { done, sfx }) {
  const W = 340, H = 170;
  const wrap = document.createElement('div');
  wrap.className = 'align';
  wrap.innerHTML = `<canvas class="align-cv"></canvas><input class="align-range" type="range" min="0" max="100" value="${Math.random() < 0.5 ? 8 : 92}" aria-label="Frequência"><div class="align-hint">Arraste até as ondas se encaixarem</div>`;
  root.appendChild(wrap);
  const cv = wrap.querySelector('canvas'), rg = wrap.querySelector('input');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const target = 25 + Math.random() * 50;
  let raf, hold = 0, last = performance.now(), finished = false;
  const loop = now => {
    const dt = (now - last) / 1000; last = now;
    const v = +rg.value, diff = Math.abs(v - target), ok = diff < 4;
    g.fillStyle = '#0b1128'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1;
    for (let x = 0; x < W; x += 20) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    const wave = (f, col, lw) => {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
      for (let x = 0; x <= W; x += 3) { const y = H / 2 + Math.sin(x * (0.02 + f / 1400) + now / 300) * (30 + f / 4); x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    };
    wave(target, 'rgba(71,224,138,0.5)', 6);
    wave(v, ok ? '#47e08a' : '#ffd23f', 2.5);
    if (ok && !finished) { hold += dt; if (hold > 0.8) { finished = true; sfx('click'); setTimeout(done, 300); } } else if (!ok) hold = 0;
    wrap.classList.toggle('ok', ok);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}

// ------------------------------------------------------------------ luzes (sabotagem)
function lights(root, { done, sfx }) {
  const wrap = document.createElement('div');
  wrap.className = 'switches';
  root.appendChild(wrap);
  const st = Array.from({ length: 5 }, () => Math.random() < 0.5);
  if (st.every(Boolean)) st[2] = false;
  const els = st.map((on, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'switch' + (on ? ' on' : '');
    b.innerHTML = '<i></i><span></span>';
    b.addEventListener('click', () => {
      st[i] = !st[i]; b.classList.toggle('on', st[i]); sfx('click');
      if (st.every(Boolean)) setTimeout(done, 250);
    });
    wrap.appendChild(b);
    return b;
  });
  return () => {};
}

TASKS.fuel = fuel;
TASKS.scan = scan;
TASKS.align = align;
TASKS.lights = lights;
