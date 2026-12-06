// Fundos pintados na hora (sem baixar imagem): paisagens para Poker, Sueca e Xadrez.
// Cada fundo é desenhado uma vez num canvas e vira imagem (cache na memória).
export const SCENES = [
  { id: '', name: 'Padrão (desenho do jogo)', c: '#2a1a1a' },
  { id: 'biblioteca', name: 'Biblioteca', c: '#3a2414' },
  { id: 'parque', name: 'Parque', c: '#3f7a3a' },
  { id: 'praia', name: 'Pôr do sol na praia', c: '#e0794a' },
  { id: 'teresopolis', name: 'Serra à noite', c: '#14203a' },
  { id: 'lisboa', name: 'Azulejos de Lisboa', c: '#1d4f9a' },
  { id: 'castelo', name: 'Castelo', c: '#4a4440' },
  { id: 'espaco', name: 'Espaço', c: '#140a2e' },
  { id: 'vegas', name: 'Luzes de Vegas', c: '#3b0d3a' },
  { id: 'jamaica', name: 'Jamaica', c: '#1f6a2a' },
  { id: 'neve', name: 'Chalé na neve', c: '#7f9cc0' }
];

const W = 1600, H = 900;
const cache = {};
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const R = (a, b) => a + rnd() * (b - a);
const pick = a => a[Math.floor(rnd() * a.length)];

function grad(g, y0, y1, stops) { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function glow(g, x, y, r, c) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
function stars(g, n, yMax, a = 0.9) { for (let k = 0; k < n; k++) { g.fillStyle = `rgba(255,255,255,${R(0.2, a)})`; const s = R(0.6, 2.2); g.fillRect(R(0, W), R(0, yMax), s, s); } }
function ridgeLine(g, base, amp, col, jag = 1, peaks = []) {
  g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) {
    let y = base - Math.sin(x / 210 * jag) * amp * 0.4 - Math.sin(x / 77 * jag + 1.3) * amp * 0.18 - Math.abs(Math.sin(x / 390)) * amp * 0.5;
    peaks.forEach(p => { const d = Math.abs(x - p.x); if (d < p.w) y -= (1 - d / p.w) ** 1.6 * p.h; });
    g.lineTo(x, y);
  }
  g.lineTo(W, H); g.closePath(); g.fill();
}
function tree(g, x, y, s, col, trunk = '#3b2716') {
  g.fillStyle = trunk; g.fillRect(x - 4 * s, y - 30 * s, 8 * s, 30 * s);
  g.fillStyle = col; [[0, -60, 34], [-20, -44, 26], [20, -44, 26], [0, -86, 24]].forEach(([dx, dy, r]) => { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, 7); g.fill(); });
}
function palm(g, x, y, s, col) {
  g.strokeStyle = col; g.lineWidth = 9 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 30 * s, y - 120 * s, x + 10 * s, y - 230 * s); g.stroke();
  const tx = x + 10 * s, ty = y - 230 * s; g.fillStyle = col;
  for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.55; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * 80 * s, ty + Math.sin(a) * 80 * s - 20 * s, tx + Math.cos(a) * 140 * s, ty + Math.sin(a) * 140 * s + 50 * s); g.quadraticCurveTo(tx + Math.cos(a) * 70 * s, ty + Math.sin(a) * 70 * s + 10 * s, tx, ty); g.fill(); }
}

const PAINT = {
  biblioteca(g) {
    g.fillStyle = '#2a170b'; g.fillRect(0, 0, W, H);
    const cols = ['#7a1f1f', '#1f3f6e', '#2f5a2a', '#8a6a1f', '#5a2a5a', '#a0502a', '#2a4a4a', '#c9b48a', '#3a2a1a'];
    for (let row = 0; row < 6; row++) {
      const y = 40 + row * 150;
      g.fillStyle = '#4a2c14'; g.fillRect(0, y + 118, W, 20); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y + 136, W, 8);
      let x = 0;
      while (x < W) { const w = R(16, 34), h = R(80, 116); g.fillStyle = pick(cols); g.fillRect(x, y + 118 - h, w - 2, h); g.fillStyle = 'rgba(255,220,140,.35)'; g.fillRect(x + 3, y + 118 - h + 12, w - 8, 3); g.fillRect(x + 3, y + 118 - 16, w - 8, 3); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + w - 6, y + 118 - h, 4, h); x += w + (rnd() < 0.08 ? R(20, 60) : 0); }
    }
    for (let k = 0; k < 5; k++) { g.fillStyle = '#3a210f'; g.fillRect(k * 400 - 16, 0, 32, H); }
    glow(g, 260, 140, 420, 'rgba(255,190,90,.35)'); glow(g, 1340, 140, 420, 'rgba(255,190,90,.3)');
  },
  parque(g) {
    g.fillStyle = grad(g, 0, H * 0.6, [[0, '#7fc0f0'], [1, '#d8eefc']]); g.fillRect(0, 0, W, H);
    for (let k = 0; k < 7; k++) { g.fillStyle = 'rgba(255,255,255,.85)'; const x = R(0, W), y = R(40, 260); [0, 40, 80, 40].forEach((dx, i) => { g.beginPath(); g.arc(x + dx, y - (i % 2) * 20, R(30, 50), 0, 7); g.fill(); }); }
    ridgeLine(g, 520, 120, '#7fa7b8', 0.7); ridgeLine(g, 580, 70, '#5e8d5a', 1.2);
    g.fillStyle = grad(g, 560, H, [[0, '#5fa04a'], [1, '#3c7a2e']]); g.fillRect(0, 560, W, H);
    g.fillStyle = '#d8c39a'; g.beginPath(); g.moveTo(W * 0.42, H); g.quadraticCurveTo(W * 0.52, 700, W * 0.5, 580); g.lineTo(W * 0.53, 580); g.quadraticCurveTo(W * 0.6, 700, W * 0.62, H); g.fill();
    for (let k = 0; k < 22; k++) { const x = R(0, W), y = R(600, 720); tree(g, x, y, R(0.8, 1.6), pick(['#2f6a2a', '#3d7f34', '#285a24', '#4b8a3a'])); }
    for (let k = 0; k < 400; k++) { g.fillStyle = pick(['#ff7a9a', '#ffd23f', '#ffffff', '#c58cff']); g.fillRect(R(0, W), R(720, H), 3, 3); }
  },
  praia(g) {
    g.fillStyle = grad(g, 0, H * 0.62, [[0, '#2b1d5a'], [0.45, '#d0567a'], [0.8, '#ff9a4a'], [1, '#ffd27a']]); g.fillRect(0, 0, W, H);
    glow(g, W * 0.5, H * 0.58, 380, 'rgba(255,220,120,.6)');
    g.fillStyle = '#ffe6a0'; g.beginPath(); g.arc(W * 0.5, H * 0.6, 90, Math.PI, 0); g.fill();
    g.fillStyle = grad(g, H * 0.6, H * 0.82, [[0, '#ff8a5a'], [1, '#3a2a6a']]); g.fillRect(0, H * 0.6, W, H * 0.22);
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(255,220,150,${R(0.2, 0.6)})`; const y = R(H * 0.6, H * 0.78); g.fillRect(W * 0.5 + R(-200, 200) * (1 + (y - H * 0.6) / 100), y, R(20, 70), 2); }
    g.fillStyle = grad(g, H * 0.8, H, [[0, '#c9925a'], [1, '#8a5a32']]); g.beginPath(); g.moveTo(0, H * 0.82); g.quadraticCurveTo(W * 0.5, H * 0.78, W, H * 0.84); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    palm(g, 160, H, 1.5, '#1a0f1a'); palm(g, 300, H, 1.1, '#1a0f1a'); palm(g, W - 200, H, 1.6, '#1a0f1a');
  },
  teresopolis(g) {
    g.fillStyle = grad(g, 0, H, [[0, '#060a1c'], [0.6, '#1b2a55'], [1, '#2a3a66']]); g.fillRect(0, 0, W, H);
    stars(g, 700, H * 0.6);
    g.fillStyle = '#fdf6d8'; g.beginPath(); g.arc(W * 0.8, 150, 52, 0, 7); g.fill(); glow(g, W * 0.8, 150, 220, 'rgba(255,245,200,.25)');
    ridgeLine(g, 560, 160, '#1d2848', 0.6, [{ x: 520, w: 70, h: 330 }, { x: 610, w: 60, h: 210 }, { x: 980, w: 140, h: 150 }]); // o "dedo" apontando para o céu
    ridgeLine(g, 680, 90, '#131b33', 1.1);
    for (let k = 0; k < 900; k++) { const x = R(0, W), y = R(690, H); g.fillStyle = pick(['rgba(255,214,120,.9)', 'rgba(255,240,200,.8)', 'rgba(255,170,90,.8)']); g.fillRect(x, y, R(1.5, 3.5), R(1.5, 3)); }
    glow(g, W * 0.5, H, 700, 'rgba(255,180,90,.15)');
  },
  lisboa(g) {
    const s = 100;
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      g.fillStyle = '#f4f1e8'; g.fillRect(x, y, s, s);
      g.strokeStyle = '#1d4f9a'; g.fillStyle = '#1d4f9a'; g.lineWidth = 5;
      g.beginPath(); g.arc(x + s / 2, y + s / 2, 22, 0, 7); g.stroke();
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.ellipse(x + s / 2 + Math.cos(a) * 34, y + s / 2 + Math.sin(a) * 34, 14, 6, a, 0, 7); g.fill(); }
      [[0, 0], [s, 0], [0, s], [s, s]].forEach(([cx, cy]) => { g.beginPath(); g.arc(x + cx, y + cy, 16, 0, 7); g.fill(); });
      g.beginPath(); g.arc(x + s / 2, y + s / 2, 7, 0, 7); g.fillStyle = '#e8b33a'; g.fill();
      g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 2; g.strokeRect(x, y, s, s);
    }
    g.fillStyle = 'rgba(10,20,40,.18)'; g.fillRect(0, 0, W, H);
  },
  castelo(g) {
    g.fillStyle = '#3a3532'; g.fillRect(0, 0, W, H);
    for (let y = 0, r = 0; y < H; y += 54, r++) for (let x = -(r % 2) * 60; x < W; x += 120) {
      const v = R(-14, 14); g.fillStyle = `rgb(${92 + v},${86 + v},${80 + v})`; g.fillRect(x + 3, y + 3, 114, 48);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 3, y + 3, 114, 6); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 3, y + 45, 114, 6);
    }
    [300, 1300].forEach(x => {
      glow(g, x, 330, 360, 'rgba(255,150,40,.45)');
      g.fillStyle = '#2a1a0e'; g.fillRect(x - 8, 340, 16, 90); g.fillStyle = '#5a3a1a'; g.fillRect(x - 20, 330, 40, 14);
      g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(x - 16, 330); g.quadraticCurveTo(x, 260, x + 16, 330); g.fill(); g.fillStyle = '#fff1a0'; g.beginPath(); g.moveTo(x - 7, 330); g.quadraticCurveTo(x, 290, x + 7, 330); g.fill();
    });
    g.fillStyle = '#7a1a1a'; g.fillRect(W / 2 - 150, 80, 300, 520); g.fillStyle = '#d8b25a'; g.fillRect(W / 2 - 150, 80, 300, 16);
    g.fillStyle = '#d8b25a'; g.font = '220px Georgia, serif'; g.textAlign = 'center'; g.fillText('♜', W / 2, 440);
    g.fillStyle = '#7a1a1a'; g.beginPath(); g.moveTo(W / 2 - 150, 600); g.lineTo(W / 2, 680); g.lineTo(W / 2 + 150, 600); g.fill();
  },
  espaco(g) {
    g.fillStyle = '#05030f'; g.fillRect(0, 0, W, H);
    [['rgba(140,60,220,.35)', 400, 300, 520], ['rgba(40,120,255,.3)', 1150, 520, 600], ['rgba(255,80,160,.22)', 800, 200, 380]].forEach(([c, x, y, r]) => glow(g, x, y, r, c));
    stars(g, 1400, H, 1);
    for (let k = 0; k < 30; k++) glow(g, R(0, W), R(0, H), R(6, 14), 'rgba(255,255,255,.8)');
    const px = 1280, py = 230; g.fillStyle = grad(g, py - 110, py + 110, [[0, '#f0b070'], [0.5, '#c06a3a'], [1, '#6a2a1a']]); g.beginPath(); g.arc(px, py, 110, 0, 7); g.fill();
    g.strokeStyle = 'rgba(240,210,170,.7)'; g.lineWidth = 10; g.beginPath(); g.ellipse(px, py, 200, 40, -0.3, 0, 7); g.stroke();
    g.fillStyle = '#c9c9d4'; g.beginPath(); g.arc(260, 720, 70, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.18)'; [[240, 700, 14], [290, 740, 10], [250, 750, 8]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  },
  vegas(g) {
    g.fillStyle = grad(g, 0, H, [[0, '#14041e'], [1, '#3a0a3a']]); g.fillRect(0, 0, W, H);
    for (let k = 0; k < 90; k++) glow(g, R(0, W), R(0, H), R(30, 110), pick(['rgba(255,60,160,.35)', 'rgba(60,200,255,.3)', 'rgba(255,210,60,.3)', 'rgba(160,80,255,.3)']));
    for (let k = 0; k < 26; k++) { const x = k * 64 + R(-10, 10), h = R(160, 420); g.fillStyle = '#0d0614'; g.fillRect(x, H - h, 56, h); for (let j = 0; j < h / 22; j++) for (let i = 0; i < 3; i++) if (rnd() < 0.6) { g.fillStyle = pick(['#ffd23f', '#ff5fa2', '#5fe3ff', '#fff3c0']); g.fillRect(x + 8 + i * 16, H - h + 10 + j * 22, 8, 10); } }
    g.font = '900 120px Impact, sans-serif'; g.textAlign = 'center'; g.shadowColor = '#ff3da8'; g.shadowBlur = 40; g.fillStyle = '#ffd6f0'; g.fillText('MESA DOS CRIAS', W / 2, 200); g.shadowBlur = 0;
  },
  jamaica(g) {
    g.fillStyle = grad(g, 0, H * 0.6, [[0, '#59c1e8'], [1, '#b8e6f2']]); g.fillRect(0, 0, W, H);
    ridgeLine(g, 470, 180, '#3b6a94', 0.8); ridgeLine(g, 560, 110, '#2f7a3a', 1.1);
    g.fillStyle = '#1aa0b8'; g.fillRect(0, 600, W, 120);
    g.fillStyle = '#e8d29a'; g.fillRect(0, 700, W, H - 700);
    ['#1f9a3e', '#ffd23f', '#e63946'].forEach((c, k) => { g.fillStyle = c; g.fillRect(0, 820 + k * 27, W, 27); });
    palm(g, 140, 820, 1.4, '#2a4a1a'); palm(g, 1450, 820, 1.5, '#2a4a1a'); palm(g, 1280, 820, 1.0, '#2a4a1a');
    g.fillStyle = '#ffe25a'; g.beginPath(); g.arc(1200, 130, 60, 0, 7); g.fill(); glow(g, 1200, 130, 260, 'rgba(255,240,150,.4)');
  },
  neve(g) {
    g.fillStyle = grad(g, 0, H, [[0, '#4a6a9a'], [0.6, '#a9c2e0'], [1, '#e8f0fa']]); g.fillRect(0, 0, W, H);
    ridgeLine(g, 500, 200, '#8aa4c8', 0.7); ridgeLine(g, 560, 110, '#c9d8ec', 1.1);
    for (let k = 0; k < 30; k++) { const x = R(0, W), y = R(600, 760), s = R(0.7, 1.4); g.fillStyle = '#1f3a2a'; g.beginPath(); g.moveTo(x, y - 120 * s); g.lineTo(x - 40 * s, y); g.lineTo(x + 40 * s, y); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, y - 120 * s); g.lineTo(x - 14 * s, y - 80 * s); g.lineTo(x + 14 * s, y - 80 * s); g.fill(); }
    g.fillStyle = '#f4f8ff'; g.fillRect(0, 760, W, H);
    // chalé com janela acesa
    const cx = 1150, cy = 760; g.fillStyle = '#6a3a1e'; g.fillRect(cx - 120, cy - 130, 240, 130); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx - 150, cy - 125); g.lineTo(cx, cy - 230); g.lineTo(cx + 150, cy - 125); g.fill();
    g.fillStyle = '#ffd27a'; g.fillRect(cx - 80, cy - 100, 50, 44); g.fillRect(cx + 30, cy - 100, 50, 44); glow(g, cx, cy - 80, 200, 'rgba(255,200,100,.35)');
    for (let k = 0; k < 500; k++) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(R(0, W), R(0, H), R(1, 3.2), 0, 7); g.fill(); }
  }
};

export function sceneURL(id) {
  if (!id || !PAINT[id]) return null;
  if (cache[id]) return cache[id];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  seed = [...id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 2147483646 + 1;
  PAINT[id](g);
  // vinheta: as bordas escurecem para a mesa ficar em destaque
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  cache[id] = c.toDataURL('image/jpeg', 0.86);
  return cache[id];
}

// liga o fundo escolhido só nos jogos que têm essa opção
export function applyScene(game, id) {
  const ok = ['poker', 'sueca', 'chess'].includes(game) && id && PAINT[id];
  document.body.dataset.scene = ok ? id : '';
  if (ok) document.body.style.setProperty('--scene-url', `url(${sceneURL(id)})`);
}
