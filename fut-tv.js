// Modo Treinador: o 2D com "câmera de TV" — campo em perspectiva, câmera que acompanha a bola como numa transmissão,
// jogadores de corpo inteiro (pernas e braços correndo), árbitro e bandeirinhas, arquibancada, placas, gol com rede,
// radar do campo inteiro e placar no canto. Só desenha: a simulação continua no fut-pitch.js (mesmas coordenadas).
//
// Campo: x 0..1 no comprimento (105 m), y 0..1 na largura (68 m); y = 0 é a lateral do fundo (longe da câmera).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LX = 1 / 105, LY = 1 / 68; // 1 metro em unidades do campo
const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#ffdbac', '#a8693f'];
const BOOTS = ['#111111', '#f4f4f4', '#ff3b6b', '#2ee6a6', '#ffb020', '#3aa0ff', '#111111', '#e8e8e8'];
const _shd = new Map();
function shade(hex, f) { if (f === 1) return hex; const key = hex + f; let v = _shd.get(key); if (v) return v; const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16); v = `rgb(${Math.min(255, Math.round((n >> 16 & 255) * f))},${Math.min(255, Math.round((n >> 8 & 255) * f))},${Math.min(255, Math.round((n & 255) * f))})`; _shd.set(key, v); return v; }
const ADS = ['MESA DOS CRIAS', 'DC DOS CRIAS', 'KART DOS CRIAS', 'MAGNATA', 'TRAÍRA', 'CORRE DA VIDA', 'SUECA', 'IMPÉRIOS'];
const hashN = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// bola com 12 gomos escuros que giram de verdade conforme ela anda (vértices do icosaedro = centros dos gomos de um dodecaedro)
const PHI = (1 + Math.sqrt(5)) / 2, PNRM = Math.hypot(1, PHI), PATCH = [];
for (const a of [-1, 1]) for (const b of [-1, 1]) PATCH.push([0, a / PNRM, b * PHI / PNRM], [a / PNRM, b * PHI / PNRM, 0], [b * PHI / PNRM, 0, a / PNRM]);
function rotM(m, ax, ay, az, ang) { // m = R(eixo, ang) * m   (m: 9 números, linha a linha)
  const l = Math.hypot(ax, ay, az); if (!l || !ang) return m; ax /= l; ay /= l; az /= l;
  const c = Math.cos(ang), s2 = Math.sin(ang), t = 1 - c;
  const R = [t * ax * ax + c, t * ax * ay - s2 * az, t * ax * az + s2 * ay, t * ax * ay + s2 * az, t * ay * ay + c, t * ay * az - s2 * ax, t * ax * az - s2 * ay, t * ay * az + s2 * ax, t * az * az + c], o = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = R[i * 3] * m[j] + R[i * 3 + 1] * m[3 + j] + R[i * 3 + 2] * m[6 + j];
  return o;
}
// clima e horário do jogo: o mesmo jogo (mandante, visitante, temporada, rodada) tem sempre o mesmo tempo, em qualquer tela
function weatherOf(M, E) {
  let h = 2166136261; for (const c of `${M.h}|${M.a}|${M.lg}|${E.seed || 0}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const r = n => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return (h % 1000) / 1000 * n; };
  const winter = E.mon != null && (E.mon >= 10 || E.mon <= 2);
  const t = r(1), tod = t < 0.3 ? 'tarde' : t < 0.55 ? 'entardecer' : 'noite', w = r(1);
  // v144: alguns estádios têm mais neblina (os de clubes de cidades frias/serra e da Inglaterra/Escócia/Alemanha): sai do id do mandante
  let fh = 0; for (const c of String(M.h)) fh = (fh * 31 + c.charCodeAt(0)) >>> 0;
  const foggy = fh % 5 === 0 || ['pl', 'ch', 'de'].includes(M.lg) && fh % 3 === 0, fogX = foggy ? 0.1 : 0;
  const snowOk = winter && !['br', 'bb', 'ar', 'am', 'wd'].includes(M.lg), kind = w < (winter ? 0.16 : 0.12) ? 'chuva' : snowOk && w < 0.23 ? 'neve' : w < (winter ? 0.29 : 0.16) + fogX ? 'neblina' : 'limpo';
  const hour = tod === 'tarde' ? 15 + Math.floor(r(2)) : tod === 'entardecer' ? 17 + Math.floor(r(2)) * 1 : 20 + Math.floor(r(2));
  return { tod, kind, hour, ph: r(1000) };
}

// no modo 3D o mundo é desenhado pelo fut-3d.js: aqui o contexto vira um 'nada' enquanto a câmera/estado são calculados, e só o placar/HUD é pintado de verdade
const NG = (() => { const grad = { addColorStop() {} }, o = { canvas: { width: 1, height: 1 }, measureText: () => ({ width: 10 }) }, fn = () => o; for (const k of ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'translate', 'rotate', 'scale', 'transform', 'setTransform', 'resetTransform', 'setLineDash', 'putImageData']) o[k] = fn; for (const k of ['createLinearGradient', 'createRadialGradient', 'createPattern', 'createConicGradient']) o[k] = () => grad; return o; })();
export function drawTV(g, S, M, E) {
  const gReal = g; if (E.hud3d) g = NG;
  const { W, H, now, dt, KH, KA, lum } = E, lite = !!E.lite;
  const B = S.ball, car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
  const narrow = W < 520, MN = E.min != null ? E.min : M.min; /* v235: minuto que o campo está mostrando */
  if (!S.wx || S.wxKey !== `${M.h}${M.a}${E.seed || 0}`) { S.wx = weatherOf(M, E); S.wxKey = `${M.h}${M.a}${E.seed || 0}`; }
  const wx = S.wx, DAY = wx.tod === 'tarde', DUSK = wx.tod === 'entardecer', NIGHT = !DAY && !DUSK;
  // ---- câmera: acompanha a bola (um pouco à frente de quem ataca), sem passar muito do fim do campo
  // zoom: fecha um pouco a câmera nos lances de gol (chute, cara a cara, comemoração)
  const hot = (S.step && S.step.shot) || (S.cele && now < S.cele.until) || (car && Math.abs((car.home ? 1 : 0) - S.ps[car.id].x) < 0.2);
  // pênalti, falta perigosa e disputa de pênaltis: a câmera fecha mais
  const big = (S.setp && (S.setp.type === 'pen' || S.setp.type === 'falta') && now < S.setp.until) || S.pkm;
  const stF = S.step && S.step.k === 'fly' && !S.step.shot ? S.step : null, longP = stF && Math.hypot(stF.x1 - stF.x0, stF.y1 - stF.y0) > 0.3;
  const bxZ = Math.abs(B.x - 0.5), zBase = bxZ < 0.2 ? 1.12 : bxZ > 0.3 ? 0.92 : 1.12 - (bxZ - 0.2) * 2; /* v208: câmera de TV — mais aberta no meio-campo, fecha um pouco perto da área */
  const pz = (S.susp || 0) > 0.02 && S.penRun ? 0.48 + 0.22 * clamp((S.penRun.at - now) / 8500, 0, 1) : 0; /* v235 */
  S.camZ = (S.camZ || 1) + ((pz ? pz : big ? 0.66 : hot ? 0.8 : longP ? Math.max(1.12, zBase) : zBase) - (S.camZ || 1)) * Math.min(1, dt * (big || hot ? 1.6 : 0.9));
  const VIS = (narrow ? 0.44 : 0.56) * S.camZ, half = VIS / 2;
  if (S._cbx == null) S._cbx = B.x; const bvx = dt > 0 ? (B.x - S._cbx) / dt : 0; S._cbx = B.x; S._cbv = (S._cbv || 0) + (bvx - (S._cbv || 0)) * Math.min(1, dt * 3);
  let want = B.x + (car ? (car.home ? 0.07 : -0.07) : 0) + clamp(S._cbv * 0.45, -0.12, 0.12);
  want = clamp(want, half - 0.07, 1 - half + 0.07);
  if (S.camX == null) S.camX = want;
  { const dz = want - S.camX, dead = 0.025; /* v208: zona morta + mola suave: a câmera não treme com cada toque, anda como um cinegrafista */
    const tv = Math.abs(dz) < dead ? 0 : (dz - Math.sign(dz) * dead) * 1.9; S._cvx = (S._cvx || 0) + (tv - (S._cvx || 0)) * Math.min(1, dt * 3.2); S._cvx = clamp(S._cvx, -0.45, 0.45); S.camX += S._cvx * dt; }
  const cam = S.camX;
  // ---- projeção (o gramado é um plano visto de cima e de lado): linha de perto embaixo, linha do fundo em cima
  const ZF = 1.75, yTop = H * 0.27, yBot = H * 0.95, F = (yBot - yTop) / (1 - 1 / ZF), Yh = yBot - F;
  const KX = W / VIS, PM = KX * LX * (narrow ? 1.45 : 1.25); // pixels por metro na linha de perto (jogador um pouco maior para ler)
  const z = y => 1 + (1 - y) * (ZF - 1);
  const sk = S.shk && now >= S.shk.t0 && now - S.shk.t0 < 380 ? S.shk : null, skE = sk ? Math.exp(-(now - sk.t0) / 130) * sk.amp : 0, SHX = sk && !lite ? Math.sin((now - sk.t0) * 0.11) * 3.2 * skE : 0, SHY = sk && !lite ? Math.cos((now - sk.t0) * 0.14) * 2.2 * skE : 0; // tremida curta no chute forte / gol
  const P = (x, y, h = 0) => { const zz = z(y); return [W / 2 + (x - cam) * KX / zz + SHX, Yh + F / zz - h * PM / zz + SHY, 1 / zz]; };
  const poly = (pts, fill, stroke) => { g.beginPath(); pts.forEach(([x, y, h], i) => { const [a, b] = P(x, y, h); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.stroke(); } };
  const line = (x0, y0, x1, y1) => { const [a, b] = P(x0, y0), [c, d] = P(x1, y1); g.moveTo(a, b); g.lineTo(c, d); };
  const ell = (cx, cy, rx, ry, a0, a1) => { const n = 40; for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n, [a, b] = P(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry); if (i) g.lineTo(a, b); else g.moveTo(a, b); } };
  const party = S.cele && now < S.cele.until;

  // ---- céu e luzes do estádio
  const sky = g.createLinearGradient(0, 0, 0, yTop); if (DAY) { sky.addColorStop(0, '#4f93e0'); sky.addColorStop(1, '#bcdcf5'); } else if (DUSK) { sky.addColorStop(0, '#26325f'); sky.addColorStop(0.55, '#a8566a'); sky.addColorStop(1, '#ffae6b'); } else { sky.addColorStop(0, '#04070d'); sky.addColorStop(1, '#141d2a'); }
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const ROWS = 10, RD = 0.028, RH = 1.6, topY = -0.08 - ROWS * RD, topH = ROWS * RH + 3;
  // anel superior (mais longe, mais escuro) e a cobertura com a fileira de refletores
  poly([[-0.4, topY, topH], [1.4, topY, topH], [1.4, topY - 0.06, topH + 9], [-0.4, topY - 0.06, topH + 9]], '#121923');
  if (!lite) {
    if (!S.tvUp) { S.tvUp = []; for (let i = 0; i < (narrow ? 500 : 900); i++) S.tvUp.push([-0.35 + Math.random() * 1.7, Math.random(), Math.random()]); }
    for (const [cx, t, c] of S.tvUp) { const [x, y, s] = P(cx, topY - 0.06 * t, topH + 9 * t + 0.3); if (x < -3 || x > W + 3) continue; const sz = Math.max(0.8, 0.32 * PM * s); g.fillStyle = c < 0.45 ? KH[0] : c < 0.6 ? KA[0] : c < 0.8 ? '#6c7a8c' : '#b9a58a'; g.globalAlpha = 0.55; g.fillRect(x - sz / 2, y - sz, sz, sz * 1.3); }
    g.globalAlpha = 1;
  }
  { const [, ry] = P(0.5, topY - 0.06, topH + 9), rb = Math.max(0, ry); g.fillStyle = '#080b11'; g.fillRect(0, 0, W, rb); // cobertura
    g.fillStyle = 'rgba(210,220,235,.22)'; g.fillRect(0, rb - 2, W, 2);
    for (let i = 0; i < 9; i++) { const lx = -0.25 + i * 0.19, [x] = P(lx, topY - 0.06, topH + 9); if (x < -20 || x > W + 20) continue; g.fillStyle = 'rgba(255,250,225,.95)'; g.fillRect(x - 7, rb - 7, 14, 4);
      if (!lite) { const gl = g.createRadialGradient(x, rb - 5, 0, x, rb - 5, W * 0.07); gl.addColorStop(0, 'rgba(255,250,220,.45)'); gl.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = gl; g.fillRect(x - W * 0.07, rb - 5 - W * 0.07, W * 0.14, W * 0.14); } } }
  // anel de baixo: degraus que escurecem para o fundo
  poly([[-0.4, -0.07, 0], [1.4, -0.07, 0], [1.4, topY, topH], [-0.4, topY, topH]], '#1a212b');
  for (let r = 0; r < ROWS; r++) { const y0 = -0.08 - r * RD, sh0 = 1 - r / ROWS * 0.45; poly([[-0.4, y0, r * RH], [1.4, y0, r * RH], [1.4, y0 - RD, (r + 1) * RH], [-0.4, y0 - RD, (r + 1) * RH]], `rgb(${Math.round((r % 2 ? 33 : 38) * sh0)},${Math.round((r % 2 ? 42 : 47) * sh0)},${Math.round((r % 2 ? 53 : 59) * sh0)})`); }
  // torcida: camisa do time da casa (ou do visitante), roupa comum e vários tons de pele; o fundo um pouco mais escuro
  const NEUT = ['#d9c3a0', '#3b4a63', '#7a2f2f', '#e6e6e6', '#2f2f2f', '#5a6b3a', '#8a6d9e'];
  if (!S.tvCrowd || S.tvCrowd[0].length < 7) { S.tvCrowd = []; for (let i = 0; i < (narrow ? 900 : 1700); i++) { const r = Math.floor(Math.random() * ROWS); S.tvCrowd.push([-0.35 + Math.random() * 1.7, r, Math.random() < 0.7, Math.random() * 6.3, Math.random(), Math.floor(Math.random() * 7), Math.floor(Math.random() * 7)]); } }
  const hotH = !!(S.car && S.meta[S.car] && S.meta[S.car].sd === 'h' && S.ps[S.car] && S.ps[S.car].x > 0.7);
  for (let ci = 0; ci < S.tvCrowd.length; ci++) {
    if (lite && ci % 2) continue; // modo leve: metade da torcida
    const [cx, r, homeFan, ph, c2, nc, sk] = S.tvCrowd[ci];
    const k = homeFan ? KH : KA, up = party && (S.cele.side === 'h') === homeFan, hop = up ? Math.abs(Math.sin(now / 130 + ph)) * 0.45 : (homeFan && hotH ? Math.abs(Math.sin(now / 260 + ph)) * 0.12 : Math.sin(now / 900 + ph) * 0.04);
    const [x, y, s] = P(cx, -0.09 - r * RD, r * RH + 0.4 + hop); if (x < -4 || x > W + 4) continue;
    const sz = Math.max(1, 0.42 * PM * s), dk = r / ROWS;
    g.fillStyle = c2 < 0.5 ? k[0] : c2 < 0.68 ? k[1] : NEUT[nc]; g.fillRect(x - sz / 2, y - sz * 0.6, sz, sz * 1.2);
    g.fillStyle = SKIN[sk % SKIN.length]; g.fillRect(x - sz * 0.3, y - sz * 1.15, sz * 0.6, sz * 0.55);
    if (up && !lite && c2 < 0.3) { g.fillStyle = k[0]; g.fillRect(x - sz * 0.9, y - sz * 1.9, sz * 0.35, sz * 0.9); g.fillRect(x + sz * 0.55, y - sz * 1.9, sz * 0.35, sz * 0.9); } // braços para cima no gol
    if (dk > 0.4 && !lite) { g.fillStyle = `rgba(10,14,20,${((dk - 0.4) * 0.5).toFixed(2)})`; g.fillRect(x - sz / 2, y - sz * 1.15, sz, sz * 1.75); }
  }
  { // faixas penduradas na arquibancada (cor do time da casa e do visitante), balançando de leve
    const bn = [[0.02, 3, 'h'], [0.2, 6, 'a'], [0.38, 2, 'h'], [0.62, 4, 'a'], [0.8, 7, 'h'], [0.97, 3, 'a'], [1.14, 5, 'h'], [-0.16, 5, 'a']];
    for (const [bxp, br, bs] of bn) { const kk2 = bs === 'h' ? KH : KA, [x, y, s2] = P(bxp, -0.09 - br * RD, br * RH + 2.6), bw2 = 4.2 * PM * s2, bh4 = 1.7 * PM * s2; if (x < -bw2 || x > W + bw2 || bw2 < 6) continue;
      const sw = Math.sin(now / 700 + bxp * 9) * bh4 * 0.06;
      g.fillStyle = kk2[0]; g.beginPath(); g.moveTo(x - bw2 / 2, y - bh4); g.lineTo(x + bw2 / 2, y - bh4); g.lineTo(x + bw2 / 2, y + sw); g.lineTo(x - bw2 / 2, y); g.closePath(); g.fill();
      g.fillStyle = kk2[1]; g.fillRect(x - bw2 / 2, y - bh4 * 0.62, bw2, bh4 * 0.14);
      if (!lite && bw2 > 26) { g.font = `800 ${Math.max(6, bh4 * 0.34).toFixed(1)}px Outfit, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = lum(kk2[0]) > 150 ? '#111' : '#fff'; g.fillText(String(E.short[bs] || '').toUpperCase(), x, y - bh4 * 0.28); g.textBaseline = 'alphabetic'; } }
  }
  if (!lite && party) { // bandeiras e fumaça colorida da torcida que comemora
    const kc = S.cele.side === 'h' ? KH : KA;
    for (let i = 0; i < 6; i++) { const fx = -0.1 + i * 0.25 + Math.sin(i * 7.1) * 0.05, [x, y, s] = P(fx, -0.12 - (i % 3) * RD * 2, (i % 3) * RH * 2 + 2.2); if (x < -30 || x > W + 30) continue; const fw = 1.6 * PM * s, wv = Math.sin(now / 160 + i) * fw * 0.15;
      g.strokeStyle = '#ccc'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + fw * 0.8); g.lineTo(x, y - fw * 0.2); g.stroke();
      g.fillStyle = kc[0]; g.beginPath(); g.moveTo(x, y - fw * 0.2); g.quadraticCurveTo(x + fw * 0.6, y - fw * 0.2 + wv, x + fw * 1.2, y - fw * 0.1); g.lineTo(x + fw * 1.2, y + fw * 0.4); g.quadraticCurveTo(x + fw * 0.6, y + fw * 0.35 + wv, x, y + fw * 0.3); g.fill();
      g.fillStyle = kc[1]; g.fillRect(x + fw * 0.15, y, fw * 0.9, fw * 0.08); }
  }

  // ---- gramado com faixas de corte
  poly([[-0.3, -0.06], [1.3, -0.06], [1.3, 1.08], [-0.3, 1.08]], '#256f36'); // entorno
  poly([[-0.025, -0.02], [1.025, -0.02], [1.025, 1.03], [-0.025, 1.03]], '#2f8a43'); // v144: verde mais vivo
  const N = 18;
  for (let i = 0; i < N; i++) { if (i % 2) continue; const x0 = i / N, x1 = (i + 1) / N; poly([[x0, -0.02], [x1, -0.02], [x1, 1.03], [x0, 1.03]], 'rgba(130,225,125,.11)'); }
  if (!lite) for (let j = 0; j < 6; j++) { if (j % 2) continue; const y0 = j / 6, y1 = (j + 1) / 6; poly([[-0.025, y0], [1.025, y0], [1.025, y1], [-0.025, y1]], 'rgba(0,30,0,.05)'); } // xadrez sutil
  if (!lite) {
    // desgaste do gramado: pequena área e círculo central mais gastos
    g.fillStyle = `rgba(196,178,112,${(0.06 + Math.min(1, (M.min || 0) / 90) * 0.09).toFixed(3)})`; // v144: o desgaste aparece aos poucos durante o jogo
    for (const [wx, wy, rx2, ry2] of [[0.03, 0.5, 0.032, 0.08], [0.97, 0.5, 0.032, 0.08], [0.5, 0.5, 0.04, 0.06], [0.105, 0.5, 0.02, 0.03], [0.895, 0.5, 0.02, 0.03]]) { g.beginPath(); ell(wx, wy, rx2, ry2, 0, Math.PI * 2); g.fill(); }
    // v144: marcas de carrinho no gramado (ficam até o fim do jogo)
    if (S.slide && now < S.slide.until && S._lastSl !== S.slide.until && S.ps[S.slide.id]) { S._lastSl = S.slide.until; const sp1 = S.ps[S.slide.id], so = S.meta[S.slide.id]; (S.marks || (S.marks = [])).push([sp1.x, sp1.y, so && so.home ? 1 : -1]); if (S.marks.length > 30) S.marks.shift(); }
    if (S.marks) for (const [mx, my, md] of S.marks) { const [a, b, s2] = P(mx - md * 0.012, my), [c, d] = P(mx + md * 0.012, my); if (Math.max(a, c) < -5 || Math.min(a, c) > W + 5) continue; g.strokeStyle = wx.kind === 'chuva' ? 'rgba(70,52,30,.28)' : 'rgba(150,120,70,.22)'; g.lineCap = 'round'; g.lineWidth = Math.max(1.5, 0.45 * PM * s2); g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.lineWidth = Math.max(1, 0.18 * PM * s2); g.strokeStyle = 'rgba(80,60,35,.22)'; g.beginPath(); g.moveTo(a, b + 1); g.lineTo(c, d + 1); g.stroke(); }
    // tufos de grama presos ao campo (andam junto com a câmera)
    if (!S.tufts) { S.tufts = []; for (let i = 0; i < 420; i++) S.tufts.push([Math.random() * 1.04 - 0.02, Math.random() * 1.04 - 0.02, Math.random() < 0.5]); }
    g.lineWidth = 1;
    for (const [tx2, ty2, lt] of S.tufts) { const [a, b, s2] = P(tx2, ty2); if (a < -2 || a > W + 2) continue; const hh = Math.max(1, 0.16 * PM * s2); g.strokeStyle = lt ? 'rgba(170,235,150,.16)' : 'rgba(0,40,0,.16)'; g.beginPath(); g.moveTo(a, b); g.lineTo(a + 0.6, b - hh); g.stroke(); }
  }
  // luz: mais clara no meio, mais escura nos cantos
  const vg = g.createRadialGradient(W / 2, (yTop + yBot) / 2, H * 0.1, W / 2, (yTop + yBot) / 2, W * 0.75); vg.addColorStop(0, 'rgba(255,255,220,.06)'); vg.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = vg; g.fillRect(0, yTop - 10, W, H - yTop + 10);
  if (!lite) { const [, s0y] = P(0.5, -0.04), [, s1y] = P(0.5, 0.2), sg = g.createLinearGradient(0, s0y, 0, s1y); sg.addColorStop(0, 'rgba(0,10,20,.26)'); sg.addColorStop(1, 'rgba(0,10,20,0)'); g.fillStyle = sg; g.fillRect(0, s0y, W, s1y - s0y); } // sombra da arquibancada
  // ---- placas de publicidade atrás da lateral do fundo e atrás dos gols
  const bh = 0.9;
  // atrás dos gols
  for (const gx of [-0.06, 1.06]) for (let j = 0; j < 6; j++) { const y0 = -0.035 + j * (1.07 / 6), y1 = y0 + 1.07 / 6 - 0.004, on = Math.floor(now / 4000 + j) % 2; poly([[gx, y0, 0], [gx, y1, 0], [gx, y1, bh], [gx, y0, bh]], on ? KH[0] : '#0f141b'); }
  for (let i = 0; i < 24; i++) {
    const x0 = -0.3 + i * (1.6 / 24), x1 = x0 + 1.6 / 24 - 0.003, on = Math.floor(now / 4000 + i) % 2, k = i % 2 ? KH : KA;
    if ((x1 > 0.35 && x0 < 0.455) || (x1 > 0.55 && x0 < 0.655)) continue; // onde ficam os bancos de reservas
    poly([[x0, -0.035, 0], [x1, -0.035, 0], [x1, -0.035, bh], [x0, -0.035, bh]], on ? k[0] : '#0f141b');
    const [tx, ty, ts] = P((x0 + x1) / 2, -0.035, bh / 2); if (tx < -60 || tx > W + 60) continue;
    const txt = ADS[(i + Math.floor(now / 8000)) % ADS.length], [ax] = P(x0, -0.035), [bx2] = P(x1, -0.035), fs = Math.min(0.55 * PM * ts, (bx2 - ax) * 0.92 / (txt.length * 0.62));
    if (fs < 4.5 || lite) continue;
    g.font = `800 ${fs.toFixed(1)}px Outfit, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = on ? (lum(k[0]) > 150 ? '#111' : '#fff') : '#ffd76a'; g.fillText(txt, tx, ty);
  }
  g.textBaseline = 'alphabetic';
  // ---- área técnica: banco de reservas coberto de cada time (com os reservas sentados) e a marcação no gramado
  for (const [bx0, sdB] of [[0.36, 'h'], [0.56, 'a']]) {
    const kB = sdB === 'h' ? KH : KA, bw = 0.085, yb = -0.028, yb2 = -0.046;
    poly([[bx0, yb2, 0], [bx0 + bw, yb2, 0], [bx0 + bw, yb2, 2.1], [bx0, yb2, 2.1]], 'rgba(12,16,22,.92)');
    poly([[bx0, yb, 2.1], [bx0 + bw, yb, 2.1], [bx0 + bw, yb2, 2.1], [bx0, yb2, 2.1]], 'rgba(170,200,230,.35)');
    for (const xx of [bx0, bx0 + bw]) { const [a, b] = P(xx, yb, 0), [c, d] = P(xx, yb, 2.1); g.strokeStyle = 'rgba(200,210,220,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
    if (!lite) for (let i = 0; i < 6; i++) { const [x, y, s] = P(bx0 + 0.008 + i * (bw - 0.016) / 5, yb2 + 0.006, 1.05), r0 = Math.max(1, 0.2 * PM * s); g.fillStyle = kB[0]; g.fillRect(x - r0, y - r0 * 0.2, r0 * 2, r0 * 2.2); g.fillStyle = SKIN[(i * 3 + (sdB === 'h' ? 1 : 4)) % SKIN.length]; g.beginPath(); g.arc(x, y - r0 * 0.7, r0 * 0.7, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); line(bx0 - 0.01, -0.002, bx0 + bw + 0.01, -0.002); g.stroke(); g.setLineDash([]);
  }

  // ---- linhas do campo (medidas oficiais)
  const lw = s => Math.max(1, 0.12 * PM * s);
  g.strokeStyle = 'rgba(255,255,255,.9)'; if (!lite) { g.shadowColor = 'rgba(255,255,255,.45)'; g.shadowBlur = 3; }
  g.lineWidth = lw(0.75); g.beginPath();
  line(0, 0, 1, 0); line(1, 0, 1, 1); line(1, 1, 0, 1); line(0, 1, 0, 0); line(0.5, 0, 0.5, 1);
  const bx = 16.5 * LX, by0 = 0.5 - 20.16 * LY, by1 = 0.5 + 20.16 * LY, gx = 5.5 * LX, gy0 = 0.5 - 9.16 * LY, gy1 = 0.5 + 9.16 * LY;
  for (const [s0, sg] of [[0, 1], [1, -1]]) {
    line(s0, by0, s0 + sg * bx, by0); line(s0 + sg * bx, by0, s0 + sg * bx, by1); line(s0 + sg * bx, by1, s0, by1);
    line(s0, gy0, s0 + sg * gx, gy0); line(s0 + sg * gx, gy0, s0 + sg * gx, gy1); line(s0 + sg * gx, gy1, s0, gy1);
  }
  g.stroke();
  g.beginPath(); ell(0.5, 0.5, 9.15 * LX, 9.15 * LY, 0, Math.PI * 2); g.stroke();
  // meia-lua da área (só a parte de fora)
  const ca = Math.acos((16.5 - 11) / 9.15);
  g.beginPath(); ell(11 * LX, 0.5, 9.15 * LX, 9.15 * LY, -ca, ca); g.stroke();
  g.beginPath(); ell(1 - 11 * LX, 0.5, 9.15 * LX, 9.15 * LY, Math.PI - ca, Math.PI + ca); g.stroke();
  for (const [cx, cy, a0] of [[0, 0, 0], [1, 0, Math.PI / 2], [1, 1, Math.PI], [0, 1, -Math.PI / 2]]) { g.beginPath(); ell(cx, cy, LX, LY, a0, a0 + Math.PI / 2); g.stroke(); }
  g.shadowBlur = 0;
  // VAR: linha do impedimento desenhada no gramado enquanto o gol é revisado
  if (S.varLine && S.now < S.varLine.until) { const vx = S.varLine.home ? S.varLine.x : 1 - S.varLine.x, [a1, b1] = P(vx, 0), [a2, b2] = P(vx, 1); g.save(); g.strokeStyle = 'rgba(255,60,60,.9)'; g.lineWidth = 3; g.setLineDash([10, 6]); g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke(); g.restore(); }
  g.fillStyle = '#fff';
  for (const [x, y] of [[0.5, 0.5], [11 * LX, 0.5], [1 - 11 * LX, 0.5]]) { const [a, b, s] = P(x, y); g.beginPath(); g.ellipse(a, b, Math.max(1.4, 0.22 * PM * s), Math.max(1, 0.12 * PM * s), 0, 0, 7); g.fill(); }
  // bandeirinhas de escanteio
  for (const [x, y] of [[0, 0], [1, 0]]) { const [a, b] = P(x, y), [c, d] = P(x, y, 1.5); g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.fillStyle = '#ffcf3a'; g.fillRect(c, d, 5, 3.5); }

  // ---- gols com rede (atrás da linha)
  const goal = (x0, sg) => {
    const gy = [0.5 - 3.66 * LY, 0.5 + 3.66 * LY], dep = 2 * LX * sg, h = 2.44;
    // rede: fundo, teto e laterais
    g.fillStyle = 'rgba(255,255,255,.13)';
    poly([[x0 + dep, gy[0], 0], [x0 + dep, gy[1], 0], [x0 + dep, gy[1], h * 0.85], [x0 + dep, gy[0], h * 0.85]], 'rgba(255,255,255,.1)');
    poly([[x0, gy[0], h], [x0, gy[1], h], [x0 + dep, gy[1], h * 0.85], [x0 + dep, gy[0], h * 0.85]], 'rgba(255,255,255,.12)');
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 0.6; g.beginPath();
    for (let i = 1; i < 10; i++) { const yy = gy[0] + (gy[1] - gy[0]) * i / 10, [a, b] = P(x0 + dep, yy, 0), [c, d] = P(x0 + dep, yy, h * 0.85), [e, f] = P(x0, yy, h); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(e, f); }
    for (let j = 1; j < 5; j++) { const hh = h * 0.85 * j / 5, [a, b] = P(x0 + dep, gy[0], hh), [c, d] = P(x0 + dep, gy[1], hh); g.moveTo(a, b); g.lineTo(c, d); }
    for (const yy of gy) { const [a, b] = P(x0, yy, h), [c, d] = P(x0 + dep, yy, h * 0.85), [e, f] = P(x0 + dep, yy, 0); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(e, f); }
    g.stroke();
    // a rede estufa no gol
    const nh = S.netHit, gs = x0 === 1 ? 'h' : 'a';
    if (nh && !nh.out && nh.side === gs && now - nh.t < 1400) {
      const u = (now - nh.t) / 1400, [rx, ry, rs] = P(x0 + dep * 0.95, nh.y, Math.min(2.2, nh.z * 7 + 0.3));
      for (let i = 0; i < 3; i++) { const rr = (0.4 + u * 1.6 + i * 0.35) * PM * rs; g.strokeStyle = `rgba(255,255,255,${(1 - u) * (0.7 - i * 0.2)})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(rx, ry, rr * 0.45, rr, 0, 0, 7); g.stroke(); }
    }
    if (nh && nh.side === gs && now - nh.t < 1100) { // a rede inteira estufa onde a bola bateu e vibra
      const u = (now - nh.t) / 1100, A = Math.exp(-u * 3.2) * Math.cos(u * 17) * 1.5 * LX * sg, hz = Math.min(2.2, nh.z * 7 + 0.3), hh0 = h * 0.85;
      const bump = (yy, hh) => A * Math.exp(-(((yy - nh.y) / (0.045)) ** 2) - ((hh - hz) / 1.1) ** 2);
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 0.8; g.beginPath();
      for (let i = 0; i <= 10; i++) { const yy = gy[0] + (gy[1] - gy[0]) * i / 10; for (let j = 0; j <= 5; j++) { const hh = hh0 * j / 5, [a, b] = P(x0 + dep + bump(yy, hh), yy, hh); if (j) g.lineTo(a, b); else g.moveTo(a, b); } }
      for (let j = 0; j <= 5; j++) { const hh = hh0 * j / 5; for (let i = 0; i <= 10; i++) { const yy = gy[0] + (gy[1] - gy[0]) * i / 10, [a, b] = P(x0 + dep + bump(yy, hh), yy, hh); if (i) g.lineTo(a, b); else g.moveTo(a, b); } }
      g.stroke();
    }
    // traves e travessão
    const [a, b, s] = P(x0, gy[0]), [c, d] = P(x0, gy[0], h), [e, f, s2] = P(x0, gy[1]), [k2, l] = P(x0, gy[1], h);
    g.strokeStyle = '#fafafa'; g.lineWidth = Math.max(1.5, 0.14 * PM * (s + s2) / 2); g.lineCap = 'round';
    g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(k2, l); g.lineTo(e, f); g.stroke(); g.lineCap = 'butt';
  };
  goal(0, -1); goal(1, 1);

  if (wx.kind === 'chuva' && !lite) { // poças fixas no gramado (sorteadas pelo jogo) com reflexo
    let q = Math.floor(wx.ph * 7919) + 13; const rq = () => { q = (Math.imul(q, 1103515245) + 12345) >>> 0; return (q % 10000) / 10000; };
    for (let i = 0; i < 8; i++) { const px = 0.08 + rq() * 0.84, py = 0.12 + rq() * 0.78, sz = 0.6 + rq() * 0.9, [a, b, s2] = P(px, py); if (a < -60 || a > W + 60) continue;
      const rx = PM * s2 * 2.6 * sz, ry = rx * 0.26; g.fillStyle = 'rgba(130,165,200,.38)'; g.beginPath(); g.ellipse(a, b, rx, ry, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(225,238,250,.30)'; g.lineWidth = 1; g.beginPath(); g.ellipse(a, b - ry * 0.25, rx * 0.8, ry * 0.5, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  }
  // ---- gente no campo (do fundo para a frente) e a bola na ordem certa
  const ents = [];
  for (const o of Object.values(S.meta)) { if (o.off) continue; const p = S.ps[o.id]; if (p) ents.push({ y: p.y, o, p }); }
  const R = S.ref;
  if (R) ents.push({ y: R.y, ref: 1, p: R });
  // bandeirinhas: um em cada lateral, na linha do penúltimo defensor de cada lado
  const line2 = sd => { const xs = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL').map(o => S.ps[o.id] && S.ps[o.id].x).filter(v => v != null).sort((a, b) => sd === 'h' ? a - b : b - a); return xs.length ? xs[0] : sd === 'h' ? 0.2 : 0.8; };
  const ax1 = clamp(Math.max(0.5, line2('a')), 0.5, 1), ax2 = clamp(Math.min(0.5, line2('h')), 0, 0.5);
  S.lin = S.lin || [{ x: 0.75, y: -0.025, vx: 0, vy: 0, ph: 0, face: 1 }, { x: 0.25, y: 1.025, vx: 0, vy: 0, ph: 0, face: 1 }];
  for (const [L, tx] of [[S.lin[0], ax1], [S.lin[1], ax2]]) { const v = clamp((tx - L.x) * 2.5, -0.25, 0.25); L.vx = v; L.x += v * dt; L.ph += Math.abs(v) * dt * 70; L.face = Math.abs(v) > 0.01 ? Math.sign(v) : L.face; ents.push({ y: L.y, ref: 2, p: L }); }
  S.coach = S.coach || { h: { x: 0.4, y: -0.012, vx: 0, vy: 0, ph: 0, face: 1 }, a: { x: 0.6, y: -0.012, vx: 0, vy: 0, ph: 0, face: -1 } };
  for (const sdC of ['h', 'a']) { const Cc = S.coach[sdC], base = sdC === 'h' ? 0.4 : 0.6, tx = clamp(base + (B.x - base) * 0.08, base - 0.03, base + 0.03), v = clamp((tx - Cc.x) * 2, -0.05, 0.05); Cc.vx = v; Cc.x += v * dt; Cc.ph += Math.abs(v) * dt * 70; Cc.face = Math.sign(B.x - Cc.x) || 1; ents.push({ y: Cc.y, coach: sdC, p: Cc }); }
  ents.push({ y: -0.03, ref: 3, p: S.fourth || (S.fourth = { x: 0.5, y: -0.03, vx: 0, vy: 0, ph: 0, face: 1 }) }); // quarto árbitro entre os bancos
  ents.push({ y: B.y + 0.0001, ball: 1 });
  ents.sort((a, b) => a.y - b.y);
  // uniforme da arbitragem numa cor que não confunde com nenhum dos dois times
  if (!S.refK || S.refK.key !== KH[0] + KA[0] + KH[1] + KA[1]) {
    const rgb = h => { const n = parseInt(String(h).replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, dd = (a2, b2) => { const A2 = rgb(a2), B2 = rgb(b2); return Math.hypot(A2[0] - B2[0], A2[1] - B2[1], A2[2] - B2[2]); };
    const best = ['#f5e400', '#ff4f8b', '#27c4ff', '#ff7a1a', '#111111', '#7d4dff'].map(c => [c, Math.min(dd(c, KH[0]), dd(c, KA[0]), dd(c, KH[1]) * 1.4, dd(c, KA[1]) * 1.4)]).sort((a2, b2) => b2[1] - a2[1])[0][0];
    S.refK = { key: KH[0] + KA[0] + KH[1] + KA[1], k: [best, '#111111', 's', '#111111'] };
  }
  const atkD = sd => (sd === 'h' ? 1 : -1), rsN = S.restart && now < S.restart.until ? S.restart : null;
  // placa do quarto árbitro: troca feita há pouco (número de quem entra em verde, de quem sai em vermelho)
  const subE = (M.ev || []).filter(e => e.t === 'sub' && e.m >= M.min - 1).pop();
  for (const e of ents) {
    if (e.ball) { drawBall(); continue; }
    if (e.coach) { const cl = party && S.cele.side === e.coach; person(e.p, ['#1f2733', '#1f2733', 's', '#1f2733'], { skin: SKIN[e.coach === 'h' ? 2 : 0], hair: e.coach === 'h' ? '#2b2b2b' : '#8a8a8a', hairStyle: e.coach === 'h' ? 0 : 1, tie: (e.coach === 'h' ? KH : KA)[0], arms: cl, gripe: party && !cl, coach: 1 }); continue; }
    if (e.ref === 3) { // quarto árbitro com a placa de substituição
      person(e.p, S.refK.k, { skin: '#a8693f', hair: '#1b120c', ref: 3, arms: !!subE, hs: 7 });
      if (subE) { const [x, y, s] = P(e.p.x, e.p.y, 2.55), bw = 1.1 * PM * s * 1.6, bh = 0.6 * PM * s * 1.6, num = n => { const m = Object.values(S.meta).find(o => o.n === n); return m && m.num ? String(m.num) : '--'; };
        g.fillStyle = '#111'; g.fillRect(x - bw / 2, y - bh, bw, bh); g.strokeStyle = '#555'; g.lineWidth = 1; g.strokeRect(x - bw / 2, y - bh, bw, bh);
        g.font = `800 ${Math.max(7, bh * 0.62)}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff3b30'; g.fillText(num(subE.o), x - bw / 4, y - bh / 2); g.fillStyle = '#34e36b'; g.fillText(num(subE.n), x + bw / 4, y - bh / 2); g.textBaseline = 'alphabetic'; }
      continue;
    }
    if (e.ref) { // o árbitro levanta o cartão e aponta a marca do pênalti
      const lb = S.label && now < S.label.until ? S.label.t : null, card = e.ref === 1 && (lb === 'card_y' ? '#ffd400' : lb === 'card_r' ? '#e8202a' : null);
      const point = e.ref === 1 && S.setp && S.setp.type === 'pen' && now < S.setp.until;
      let sig = null;
      if (e.ref === 1 && !card && !point) { // gestos: vantagem (dois braços à frente), escanteio, falta, tiro de meta, tiro indireto
        const cm = S.car && S.meta[S.car];
        if (lb === 'vant' && cm) sig = { k: 'both', d: atkD(cm.sd) };
        else if (rsN && rsN.type === 'falta') sig = { k: 'fwd', d: atkD(rsN.side) };
        else if (rsN && (rsN.type === 'esc' || rsN.type === 'imp')) sig = { k: 'up', d: atkD(rsN.side) };
        else if (rsN && rsN.type === 'tm') sig = { k: 'down', d: -atkD(rsN.side) };
      } else if (e.ref === 2 && rsN) { // bandeirinha do lado/da metade do lance
        const mine = e.p === S.lin[0] ? (rsN.type === 'lat' ? B.y < 0.5 : B.x > 0.5) : (rsN.type === 'lat' ? B.y >= 0.5 : B.x <= 0.5);
        if (mine) sig = rsN.type === 'lat' ? { k: 'fwd', d: atkD(rsN.side) } : rsN.type === 'esc' ? { k: 'down', d: atkD(rsN.side) } : rsN.type === 'tm' ? { k: 'fwd', d: -atkD(rsN.side) } : null;
      }
      person(e.p, S.refK.k, { skin: e.ref === 1 ? '#c68642' : '#e0ac69', hair: '#1b120c', ref: e.ref, card, point, sig, hs: e.ref === 1 ? 9 : 17 }); continue;
    }
    const o = e.o, gk = o.pos === 'GOL', k = gk ? (o.sd === 'h' ? ['#f2c200', '#111111', 's', '#111111'] : ['#21c26b', '#111111', 's', '#111111']) : o.sd === 'h' ? KH : KA;
    const cel = party && S.cele.side === o.sd, sad = party && S.cele.side !== o.sd, wing = cel && S.cele.kind === 'aviao';
    const jmp = S.jump && now >= S.jump.t0 && now < S.jump.until && S.jump.ids.includes(o.id) ? Math.sin(Math.PI * (now - S.jump.t0) / (S.jump.until - S.jump.t0)) * 0.55 : 0; // pulo no cabeceio
    const hop = cel && o.li > 0 && !wing ? Math.abs(Math.sin(now / 150 + e.p.ph)) * 0.45 : jmp;
    const dv = gk && S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until + 380 ? (S.dive.s ? S.dive.s : S.dive.y < e.p.y - 0.004 ? -1 : S.dive.y > e.p.y + 0.004 ? 1 : (o.home ? 1 : -1)) * Math.min(1, (now - S.dive.t0) / 170) * (now > S.dive.until ? 1 - (now - S.dive.until) / 380 : 1) : 0; // cai, fica no chão e levanta
    // caído depois do drible, do carrinho ou da falta, e levantando devagar
    const lie = (d, dir) => !d || d.id !== o.id ? 0 : now < d.until ? dir * Math.min(1, (now - (d.until - 900)) / 200 + 0.3) : now < d.until + 450 ? dir * (1 - (now - d.until) / 450) : 0;
    const dn = lie(S.slide, o.home ? 1.1 : -1.1) || lie(S.down, o.home ? -1.1 : 1.1) || lie(S.down2, o.home ? 1.1 : -1.1);
    const mn = S.M ? S.M.min : 0, tiredV = !party && !gk && mn >= 72 && !o.fresh && (o.fit || 100) < 92 && hashN(o.id) % 3 === 0 && Math.hypot(e.p.vx || 0, e.p.vy || 0) < 0.03; // cansado: parado, de cabeça baixa
    const kk = S.kick && S.kick.id === o.id && now >= S.kick.t0 && now - S.kick.t0 < 340 ? { ...S.kick, u: (now - S.kick.t0) / 340 } : null;
    const tp = !kk && S.trap && S.trap.id === o.id && S.car === o.id && now >= S.trap.t0 && now - S.trap.t0 < 380 ? { ...S.trap, u: (now - S.trap.t0) / 380, chest: Math.min(1, S.trap.h + S.trap.hEnd * 0.5) >= 0.72 } : null; // v141: bola alta = domínio no peito; meia altura = coxa
    const lean0 = kk ? (kk.head ? 0.07 * Math.sin(Math.PI * Math.min(1, kk.u * 1.3)) : -0.03 * Math.sin(Math.PI * kk.u)) * (o.home ? 1 : 1) : tp ? (tp.chest ? -0.12 : -0.05) * Math.sin(Math.PI * tp.u) * Math.min(1, tp.h + tp.hEnd * 0.5) : 0;
    const hs0 = hashN(o.id), hjump = kk && kk.head ? Math.sin(Math.PI * Math.min(1, kk.u * 1.25)) * 0.55 : 0; // cabeceio: sobe de verdade
    person(e.p, k, { sc: (o.pos === 'GOL' ? 1.04 : 1) * (0.94 + (hs0 % 13) / 100), bw: 0.92 + ((hs0 >> 4) % 17) / 100, kick: kk && !kk.head ? kk : null, trap: tp && !tp.head ? tp : null, lean: lean0, slide: S.slide && S.slide.id === o.id && now < S.slide.until, skin: SKIN[hashN(o.id) % SKIN.length], hair: o.hair, hs: hashN(o.id) >> 3, num: o.num, gk, hop: hop + hjump, dive: dv || dn, arms: (cel && !wing) || !!(gk && (dv || dn) && Math.abs(dv || dn) > 0.3), /* v142: goleiro estica as duas mãos na ponte */ wing: (wing && o.li > 0) || !!(tp && tp.chest && tp.u < 0.85), sig: !gk && S.gest && S.gest[o.id] && now < S.gest[o.id].until ? S.gest[o.id] : null, look: !!(S.step && S.step.k === 'fly' && S.step.pass && S.step.toId === o.id && ['MEI', 'MC', 'VOL', 'MD', 'ME'].includes(o.pp) && now - S.step.t0 < 280 && hashN(o.id) % 2 === 0), sad: (sad && !gk) || tiredV, gripe: sad && gk, me: S.car === o.id, name: S.car === o.id && !E.still ? o.n : party && S.cele.by === o.n ? o.n : null });
  }

  function person(p, k, o) {
    const [x, y0, s] = P(p.x, p.y, o.hop || 0), [, yg] = P(p.x, p.y);
    if (x < -40 || x > W + 40) return;
    const hgt0 = 2.0 * PM * s * (o.sc || 1), sp0 = Math.min(1, Math.hypot(p.vx || 0, p.vy || 0) * 6), y = y0 - (o.dive ? 0 : Math.abs(Math.cos(p.ph || 0)) * sp0 * hgt0 * 0.035); // corpo sobe e desce a cada passada
    const hgt = hgt0, sp = sp0, sw = Math.sin(p.ph || 0) * (0.15 + sp * 0.55), face = p.face || 1, hs = o.hs || 0;
    const OUT = !lite && hgt > 13 && !o.coach; // v144: contorno escuro fino nos jogadores (leitura mais clara, como na TV)
    // sombra no chão (luz dos refletores vem de cima e de trás)
    { const sdx = NIGHT ? 0.12 : DAY ? 0.3 : 0.75, sdw = NIGHT ? 0.24 : DAY ? 0.3 : 0.55; g.fillStyle = `rgba(0,0,0,${NIGHT ? 0.32 : 0.28})`; g.beginPath(); g.ellipse(x + hgt * sdx, yg + 1, hgt * sdw, hgt * 0.07, 0, 0, 7); g.fill(); }
    if (!lite && NIGHT) { g.fillStyle = 'rgba(0,0,0,.09)'; for (const sx of [-0.42, 0.5, -0.22, 0.3]) { g.beginPath(); g.ellipse(x + hgt * sx, yg + (Math.abs(sx) < 0.35 ? -1 : 0), hgt * (Math.abs(sx) < 0.35 ? 0.3 : 0.38), hgt * 0.045, sx * 0.25, 0, 7); g.fill(); } } // v144: sombras dos quatro refletores
    if (o.slide && !lite) for (let i = 0; i < 6; i++) { const t = ((now / 200 + i * 0.31) % 1), rr = hgt * (0.05 + 0.13 * t); g.fillStyle = `rgba(${wx.kind === 'chuva' ? '150,170,190' : '196,176,132'},${(0.34 * (1 - t)).toFixed(3)})`; g.beginPath(); g.arc(x - face * hgt * (0.05 + 0.6 * t) + (i - 2.5) * hgt * 0.025, yg - hgt * 0.02 - t * hgt * 0.14, rr, 0, 7); g.fill(); }
    if (o.me) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, yg + 1, hgt * 0.3, hgt * 0.09, 0, 0, 7); g.stroke(); }
    // mergulho do goleiro / jogador caído: o corpo deita
    if (OUT) { g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = Math.max(1.2, hgt * 0.045); }
    if (o.dive) { g.save(); const cx0 = x, cy0 = y - hgt * 0.35; g.translate(cx0, cy0 - Math.abs(o.dive) * hgt * 0.15); g.rotate(o.dive * 1.35); g.scale(1, 1 + Math.abs(o.dive) * 0.1); g.translate(-cx0, -cy0); } // corpo esticado no mergulho
    const hip = y - hgt * 0.47, sh = y - hgt * 0.79, tw = hgt * 0.3 * (o.bw || 1), lean = face * sp * hgt * 0.05 + (o.lean || 0) * hgt * face, lw = Math.max(1.3, hgt * 0.095);
    const shirt = !o.ref && !o.coach ? shade(k[0], (wx.kind === 'chuva' ? 0.86 : 1) * (M.min > 55 && !o.gk ? 1 - Math.min(0.09, (M.min - 55) / 420) : 1)) : k[0], trim = k[1], shorts = k[3] || '#111111';
    const sockC = o.ref || o.coach ? '#151515' : (k[2] === 'z' || k[2] === 'v' ? k[1] : k[0]), sockS = o.ref ? shirt : o.coach ? '#151515' : (sockC === k[0] ? k[1] : k[0]);
    const boot = o.ref || o.coach ? '#111111' : BOOTS[hs % BOOTS.length], sleeve = k[2] === 'l' ? k[1] : shirt;
    const ln = (a, b, c, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
    // pernas: a de trás um pouco mais escura (profundidade), coxa de pele, meião com faixa e chuteira colorida
    const leg = (a, front) => {
      const dk = front ? 1 : 0.76, hx0 = x + (front ? 0.035 : -0.035) * hgt + lean * 0.3;
      let kx = x + Math.sin(a) * hgt * 0.2 * face, ky = hip + hgt * 0.24, fx = x + Math.sin(a * 1.3) * hgt * 0.27 * face, fy = y - Math.max(0, -Math.cos(a * 1.3 + 0.4)) * hgt * (0.05 + sp * 0.11); // calcanhar sobe mais na corrida
      if (front && !o.dive && (o.kick || (o.trap && !o.trap.chest))) { // a perna da frente bate na bola (balanço para trás, golpe, finalização) ou amortece o domínio
        if (o.kick) { const u = o.kick.u, hi = Math.min(1, o.kick.h + (o.kick.shot ? 0.3 : 0)), ang = u < 0.3 ? -0.95 * (u / 0.3) : u < 0.62 ? -0.95 + 2.7 * ((u - 0.3) / 0.32) : 1.75 - 0.5 * ((u - 0.62) / 0.38);
          kx = x + Math.sin(ang * 0.55) * hgt * 0.17 * face; ky = hip + hgt * 0.23 - Math.max(0, ang) * hgt * 0.02;
          fx = x + Math.sin(ang) * hgt * 0.33 * face; fy = y - (1 - Math.cos(ang)) * hgt * (0.1 + hi * 0.14) - (ang < 0 ? -ang * hgt * 0.06 : 0); }
        else { const u = o.trap.u, c = Math.sin(Math.PI * Math.min(1, u)), hi = Math.min(1, o.trap.h + o.trap.hEnd * 0.5);
          kx = x + face * hgt * (0.1 + 0.07 * c); ky = hip + hgt * (0.2 - 0.04 * c * hi); fx = x + face * hgt * (0.22 - 0.1 * u); fy = y - hgt * (0.05 + 0.2 * c * (0.4 + hi)); }
      }
      g.lineCap = 'round';
      g.lineWidth = lw * 1.1; g.strokeStyle = o.coach ? shade('#1f2733', dk) : shade(o.skin, dk); ln(hx0, hip, kx, ky);
      g.lineWidth = lw * 0.92; g.strokeStyle = shade(o.coach ? '#1f2733' : sockC, dk); ln(kx + (fx - kx) * 0.1, ky + (fy - ky) * 0.1, fx, fy);
      if (hgt > 16 && !o.coach) { g.strokeStyle = shade(sockS, dk); g.lineWidth = lw * 0.96; ln(kx + (fx - kx) * 0.14, ky + (fy - ky) * 0.14, kx + (fx - kx) * 0.27, ky + (fy - ky) * 0.27); }
      g.strokeStyle = shade(boot, dk); g.lineWidth = lw * 0.9; ln(fx - face * hgt * 0.012, fy, fx + face * hgt * 0.075, fy + hgt * 0.004);
    };
    // braços: manga na cor da camisa (goleiro de manga longa e luva), antebraço de pele; gestos do árbitro e do bandeirinha
    const arm = (a, side) => {
      const sx = x + side * tw * 0.47 + lean, sy = sh + hgt * 0.035, dk = side === -face ? 0.8 : 1;
      let ex, ey, hx, hy;
      const sig = o.sig && (o.sig.k === 'both' || side === 1) ? o.sig : null;
      if (sig) { const d = sig.d, tgx = sig.k === 'up' ? [d * 1.15, -0.24] : sig.k === 'down' ? [d * 1.2, 0.3] : [d * 1.55, 0.04]; ex = sx + (tgx[0] * tw) * 0.5; ey = sy + tgx[1] * hgt * 0.5; hx = sx + tgx[0] * tw; hy = sy + tgx[1] * hgt; }
      else if (o.wing && !o.dive) { ex = x + side * tw * 0.95 + lean; ey = sh + hgt * 0.03; hx = ex + side * hgt * 0.15; hy = ey - hgt * 0.02; }
      else {
        if (o.sad) a *= 0.25;
        const up = o.arms || o.dive || (o.gripe && Math.sin(now / 110 + side * 1.6) > 0) || (side === 1 && (o.card || o.point));
        ex = up ? x + side * tw * 0.75 + lean : x + side * tw * 0.55 + Math.sin(a) * hgt * 0.13 * face + lean; ey = up ? sh - hgt * 0.1 : sh + hgt * 0.17;
        hx = up ? ex + side * hgt * 0.04 : ex + Math.sin(a) * hgt * 0.08 * face; hy = up ? ey - hgt * 0.13 : ey + hgt * 0.13;
      }
      g.lineCap = 'round'; g.lineWidth = lw * 0.88;
      const mx = sx + (ex - sx) * 0.55, my = sy + (ey - sy) * 0.55;
      g.strokeStyle = shade(o.coach ? '#1f2733' : sleeve, dk); ln(sx, sy, o.gk || o.coach ? ex : mx, o.gk || o.coach ? ey : my); // manga
      g.strokeStyle = shade(o.gk || o.coach ? (o.coach ? '#1f2733' : sleeve) : o.skin, dk); if (!o.gk && !o.coach) ln(mx, my, ex, ey);
      g.strokeStyle = shade(o.gk ? '#f0f0f0' : o.skin, dk); ln(ex, ey, hx, hy);
      if (o.gk) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(hx, hy, lw * 0.62, 0, 7); g.fill(); } // luva
      return [hx, hy];
    };
    arm(sw, -1); leg(-sw, false); leg(sw, true);
    // calção com friso
    { const top = hip - hgt * 0.05, bot = hip + hgt * 0.085, l0 = x - tw * 0.5 + lean * 0.3, r0 = x + tw * 0.5 + lean * 0.3;
      g.fillStyle = o.coach ? '#1f2733' : shorts; g.beginPath(); g.moveTo(l0, top); g.lineTo(r0, top); g.lineTo(r0 + tw * 0.04, bot); g.lineTo(x + lean * 0.3 + tw * 0.06, bot); g.lineTo(x + lean * 0.3, bot - hgt * 0.03); g.lineTo(x + lean * 0.3 - tw * 0.06, bot); g.lineTo(l0 - tw * 0.04, bot); g.closePath(); g.fill();
      if (hgt > 18 && !o.coach) { g.strokeStyle = o.ref ? shirt : trim; g.lineWidth = Math.max(0.6, hgt * 0.014); ln(r0 + tw * 0.005, top + 1, r0 + tw * 0.035, bot - 1); ln(l0 - tw * 0.005, top + 1, l0 - tw * 0.035, bot - 1); } }
    // tronco: ombros, cintura, desenho da camisa, luz e contorno
    const tx0 = x - tw / 2 + lean, ty0 = sh, th = hip - sh + hgt * 0.02;
    const body = () => { g.beginPath(); g.moveTo(x + lean - tw * 0.17, ty0 - hgt * 0.012); g.lineTo(x + lean - tw * 0.56, ty0 + hgt * 0.03); g.lineTo(x + lean - tw * 0.5, ty0 + hgt * 0.13); g.lineTo(x + lean * 0.6 - tw * 0.44, ty0 + th); g.lineTo(x + lean * 0.6 + tw * 0.44, ty0 + th); g.lineTo(x + lean + tw * 0.5, ty0 + hgt * 0.13); g.lineTo(x + lean + tw * 0.56, ty0 + hgt * 0.03); g.lineTo(x + lean + tw * 0.17, ty0 - hgt * 0.012); g.closePath(); };
    g.save(); body(); g.fillStyle = shirt; g.fill(); g.clip(); g.fillStyle = trim;
    const pat = o.ref || o.coach ? 's' : k[2];
    if (pat === 'v') for (let i = 0; i < 5; i++) { if (i % 2) g.fillRect(tx0 + tw * i / 5, ty0, tw / 5, th); }
    else if (pat === 'h') g.fillRect(tx0 + tw / 2, ty0, tw / 2, th);
    else if (pat === 'c') g.fillRect(tx0 + tw * 0.36, ty0, tw * 0.28, th);
    else if (pat === 'z') for (let i = 0; i < 4; i++) { if (i % 2) g.fillRect(tx0 - tw * 0.1, ty0 + th * i / 4, tw * 1.2, th / 4); }
    else if (pat === 'd') { g.beginPath(); g.moveTo(tx0, ty0 + th * 0.8); g.lineTo(tx0 + tw * 0.75, ty0); g.lineTo(tx0 + tw, ty0); g.lineTo(tx0 + tw, ty0 + th * 0.2); g.lineTo(tx0 + tw * 0.25, ty0 + th); g.lineTo(tx0, ty0 + th); g.closePath(); g.fill(); }
    else if (pat === 'b') g.fillRect(tx0 - tw * 0.1, ty0 + th * 0.3, tw * 1.2, th * 0.3);
    if (o.ref) { g.fillStyle = '#111111'; g.fillRect(tx0 - tw * 0.2, ty0 - hgt * 0.02, tw * 0.22, th); g.fillRect(tx0 + tw * 0.98, ty0 - hgt * 0.02, tw * 0.22, th); g.fillStyle = '#ffffff'; g.fillRect(x + lean - face * tw * 0.22, ty0 + th * 0.22, tw * 0.12, tw * 0.12); } // árbitro: laterais pretas e escudo
    if (o.coach) { g.fillStyle = '#ececec'; g.beginPath(); g.moveTo(x + lean - tw * 0.14, ty0); g.lineTo(x + lean + tw * 0.14, ty0); g.lineTo(x + lean, ty0 + th * 0.55); g.closePath(); g.fill(); g.fillStyle = o.tie || '#a01c1c'; g.fillRect(x + lean - tw * 0.04, ty0 + th * 0.04, tw * 0.08, th * 0.42); }
    if (!lite && hgt > 14) { const lg = g.createLinearGradient(tx0, ty0, tx0 + tw, ty0); lg.addColorStop(0, 'rgba(255,255,255,.17)'); lg.addColorStop(0.55, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,0,.24)'); g.fillStyle = lg; g.fillRect(tx0 - tw * 0.2, ty0 - hgt * 0.02, tw * 1.4, th + hgt * 0.03); }
    g.restore();
    if (hgt > 12) { g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = Math.max(0.6, hgt * 0.017); body(); g.stroke(); }
    if (hgt > 16 && !o.coach) { g.strokeStyle = o.ref ? '#111111' : trim; g.lineWidth = Math.max(0.8, hgt * 0.02); g.beginPath(); g.arc(x + lean, ty0 - hgt * 0.005, tw * 0.17, 0.15, Math.PI - 0.15); g.stroke(); } // gola
    if (o.num && hgt > 20) { g.font = `900 ${Math.round(hgt * (hgt > 40 ? 0.2 : 0.17))}px Outfit, sans-serif`; g.textAlign = 'center'; const dkS = lum(shirt) > 150; g.lineWidth = Math.max(1, hgt * 0.018); g.strokeStyle = dkS ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.55)'; g.strokeText(o.num, x + lean, sh + th * 0.64); g.fillStyle = dkS ? '#111' : '#fff'; g.fillText(o.num, x + lean, sh + th * 0.64); } // v144: número maior e com contorno na câmera de perto
    const hand = arm(-sw, 1);
    if (o.card) { g.fillStyle = o.card; g.fillRect(hand[0] - hgt * 0.035, hand[1] - hgt * 0.12, hgt * 0.075, hgt * 0.11); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.6; g.strokeRect(hand[0] - hgt * 0.035, hand[1] - hgt * 0.12, hgt * 0.075, hgt * 0.11); }
    if (o.ref === 2 && o.sig) { // bandeirinha sinalizando lateral (bandeira para o lado de quem cobra) ou escanteio (para baixo)
      const d = o.sig.d, fx2 = hand[0] + d * hgt * (o.sig.k === 'down' ? 0.25 : 0.42), fy2 = hand[1] + (o.sig.k === 'down' ? hgt * 0.3 : -hgt * 0.04);
      g.strokeStyle = '#ddd'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(hand[0], hand[1]); g.lineTo(fx2, fy2); g.stroke(); g.fillStyle = Math.floor(now / 300) % 2 ? '#ffcf3a' : '#e8402c'; g.fillRect(Math.min(fx2, fx2 - d * hgt * 0.14), fy2 - hgt * 0.06, hgt * 0.14, hgt * 0.11);
    } else if (o.ref === 2 && S.flagUp && now < S.flagUp.until && p === S.lin[S.flagUp.li]) { // impedimento: bandeira para cima
      g.strokeStyle = '#ddd'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(hand[0], hand[1]); g.lineTo(hand[0], hand[1] - hgt * 0.62); g.stroke(); g.fillStyle = Math.floor(now / 160) % 2 ? '#ffcf3a' : '#e8402c'; g.fillRect(hand[0], hand[1] - hgt * 0.62, face * hgt * 0.2, hgt * 0.14);
    } else if (o.ref === 2) { g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath(); g.moveTo(hand[0], hand[1]); g.lineTo(hand[0] + face * hgt * 0.05, hand[1] - hgt * 0.35); g.stroke(); g.fillStyle = Math.floor(now / 500) % 2 ? '#ffcf3a' : '#e8402c'; g.fillRect(hand[0] + face * hgt * 0.05, hand[1] - hgt * 0.35, face * hgt * 0.16, hgt * 0.11); }
    // pescoço, cabeça, orelha, olho e cabelo (6 cortes) e barba
    const fh = o.look ? -face : face; // v142: o meia olha para trás antes de receber (cabeça vira)
    const hr = hgt * 0.088, hx = x + lean * 1.4 + (o.sad ? fh * hr * 0.35 : 0), hy = sh - hgt * 0.085 + (o.sad ? hr * 0.55 : 0); // cabeça baixa de quem sofreu o gol
    g.fillStyle = shade(o.skin, 0.88); g.fillRect(hx - hr * 0.38, hy + hr * 0.5, hr * 0.76, hr * 0.7);
    g.fillStyle = o.skin; g.beginPath(); g.ellipse(hx, hy, hr * 0.92, hr, 0, 0, 7); g.fill();
    if (hgt > 22) { g.fillStyle = shade(o.skin, 0.85); g.beginPath(); g.arc(hx - fh * hr * 0.55, hy + hr * 0.1, hr * 0.22, 0, 7); g.fill(); g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(hx + fh * hr * 0.42, hy - hr * 0.05, Math.max(0.6, hr * 0.12), 0, 7); g.fill(); }
    const hc = o.hair || '#1b120c', st = o.coach ? (o.hairStyle || 0) : o.ref ? 1 : hs % 10; // v144: 10 cortes
    g.fillStyle = hc;
    if (st === 0) { g.beginPath(); g.arc(hx - fh * hr * 0.12, hy - hr * 0.2, hr * 0.98, Math.PI * 1.02, Math.PI * 1.98); g.fill(); }
    else if (st === 1) { g.globalAlpha = 0.75; g.beginPath(); g.arc(hx, hy - hr * 0.05, hr * 0.97, Math.PI * 1.08, Math.PI * 1.92); g.fill(); g.globalAlpha = 1; }
    else if (st === 2) { g.beginPath(); g.arc(hx - fh * hr * 0.1, hy - hr * 0.38, hr * 1.18, Math.PI * 0.92, Math.PI * 2.08); g.fill(); }
    else if (st === 3) { g.beginPath(); g.arc(hx - fh * hr * 0.12, hy - hr * 0.2, hr * 1.02, Math.PI * 1.0, Math.PI * 2.0); g.fill(); g.fillRect(hx - fh * hr * 0.95 - (fh > 0 ? 0 : hr * 0.5), hy - hr * 0.3, hr * 0.5, hr * 1.25); }
    else if (st === 5) { g.beginPath(); g.arc(hx - fh * hr * 0.12, hy - hr * 0.2, hr * 0.96, Math.PI * 1.05, Math.PI * 1.95); g.fill(); g.beginPath(); g.arc(hx - fh * hr * 0.3, hy - hr * 1.05, hr * 0.36, 0, 7); g.fill(); }
    if (st === 6) { g.fillRect(hx - hr * 0.2, hy - hr * 1.28, hr * 0.4, hr * 0.85); g.globalAlpha = 0.35; g.beginPath(); g.arc(hx, hy - hr * 0.05, hr * 0.95, Math.PI * 1.1, Math.PI * 1.9); g.fill(); g.globalAlpha = 1; } // moicano
    else if (st === 7) { g.beginPath(); g.arc(hx - fh * hr * 0.1, hy - hr * 0.4, hr * 1.38, Math.PI * 0.85, Math.PI * 2.15); g.fill(); } // black power
    else if (st === 8) { g.beginPath(); g.arc(hx - fh * hr * 0.1, hy - hr * 0.2, hr * 0.98, Math.PI * 1.02, Math.PI * 1.98); g.fill(); g.beginPath(); g.arc(hx - fh * hr * 0.95, hy - hr * 0.6, hr * 0.38, 0, 7); g.fill(); } // coque
    else if (st === 9) { g.globalAlpha = 0.4; g.beginPath(); g.arc(hx, hy - hr * 0.05, hr * 0.96, Math.PI * 1.05, Math.PI * 1.95); g.fill(); g.globalAlpha = 1; } // raspado
    if (!o.ref && !o.coach && (hs >> 3) % 5 === 1 && hgt > 18) { g.globalAlpha = 0.6; g.beginPath(); g.arc(hx + fh * hr * 0.15, hy + hr * 0.62, hr * 0.28, 0, 7); g.fill(); g.globalAlpha = 1; } // cavanhaque
    if (!o.ref && !o.coach && (hs >> 3) % 4 === 0 && hgt > 18) { g.globalAlpha = 0.55; g.beginPath(); g.arc(hx + fh * hr * 0.1, hy + hr * 0.15, hr * 0.85, Math.PI * 0.1, Math.PI * 0.9); g.fill(); g.globalAlpha = 1; } // barba
    if (o.dive) g.restore();
    if (OUT) g.restore();
    if (o.name) { const nm = (o.num ? o.num + '  ' : '') + o.name.split(' ').slice(-1)[0]; g.font = `700 ${narrow ? 10 : 12}px Outfit, sans-serif`; g.textAlign = 'center'; const tw2 = g.measureText(nm).width + 10, bh3 = narrow ? 14 : 17, by3 = hy - hr - 6 - bh3;
      g.fillStyle = 'rgba(6,10,16,.62)'; if (g.roundRect) { g.beginPath(); g.roundRect(x - tw2 / 2, by3, tw2, bh3, bh3 / 2); g.fill(); } else g.fillRect(x - tw2 / 2, by3, tw2, bh3);
      g.fillStyle = lum(k[0]) > 200 ? '#ffe08a' : k[0]; g.fillRect(x - tw2 / 2 + 3, by3 + bh3 - 3, tw2 - 6, 2); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(nm, x, by3 + bh3 / 2 - 0.5); g.textBaseline = 'alphabetic';
      if (false && o.me) { const ty = by3 - 3 - Math.abs(Math.sin(now / 260)) * 2.5, tw3 = narrow ? 5 : 6; g.fillStyle = k[0]; g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - tw3, ty - tw3 * 1.1); g.lineTo(x + tw3, ty - tw3 * 1.1); g.lineTo(x, ty); g.closePath(); g.fill(); g.stroke(); } } // seta sobre quem está com a bola
  }
  function drawBall() {
    // velocidade da bola em campos/s (no replay o relógio volta: dt <= 0 não gira nem deixa rastro novo)
    const px0 = S._bpx == null ? B.x : S._bpx, py0 = S._bpy == null ? B.y : S._bpy, mvx = (B.x - px0) * 105, mvz = (B.y - py0) * 68, dm = Math.hypot(mvx, mvz);
    S._bpx = B.x; S._bpy = B.y;
    if (!S._bm) S._bm = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    if (dt > 0 && dm > 0.0005 && dm < 40) S._bm = rotM(S._bm, mvz, 0, -mvx, Math.min(0.42, dm / 0.11)); // gira rolando (eixo = chão x sentido do movimento)
    const spd = dt > 0 ? dm / dt / 105 : 0; // em comprimentos de campo por segundo
    const fl = S.step && S.step.k === 'fly' ? S.step : null, trailOn = !lite && fl && (fl.shot || spd > 0.55);
    S._trail = (S._trail || []).filter(t0 => t0.t <= now && now - t0.t < 300); // (no replay o relógio volta: pontos do 'futuro' saem)
    if (trailOn && dt > 0 && (!S._trail.length || S._trail[S._trail.length - 1].t < now)) S._trail.push({ x: B.x, y: B.y, z: B.z || 0, t: now, v: Math.min(1, spd / 1.4) });
    if (S._trail.length > 2) { g.lineCap = 'round'; for (let i = 1; i < S._trail.length; i++) { const a0 = S._trail[i - 1], a1 = S._trail[i], [x0, y0, s0] = P(a0.x, a0.y, a0.z * 7 + 0.11), [x1, y1] = P(a1.x, a1.y, a1.z * 7 + 0.11), al = Math.max(0, 1 - (now - a1.t) / 300);
      g.strokeStyle = `rgba(255,255,255,${(al * al * (0.2 + 0.4 * a1.v)).toFixed(3)})`; g.lineWidth = Math.max(1.2, 0.11 * PM * s0 * 2.3 * (0.35 + 0.65 * al)); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } }
    const hm = B.z * 7, [gx, gy, s] = P(B.x, B.y), [x, y] = P(B.x, B.y, hm + 0.11), r = Math.max(2.6, 0.11 * PM * s * 2.3);
    // sombra: mais larga e mais fraca quanto mais alta a bola; deslocada para o lado da luz do horário
    { const sdx = NIGHT ? 0.12 : DAY ? 0.3 : 0.7, k2 = 1 + B.z * 0.7, a2 = Math.max(0.1, 0.42 - Math.min(0.28, B.z * 0.32)), sx = gx + hm * PM * s * sdx;
      if (lite) { g.fillStyle = `rgba(0,0,0,${a2.toFixed(3)})`; g.beginPath(); g.ellipse(sx, gy + 1, r * k2, r * 0.45 * k2, 0, 0, 7); g.fill(); }
      else { const gr = g.createRadialGradient(sx, gy + 1, 0, sx, gy + 1, r * 1.5 * k2); gr.addColorStop(0, `rgba(0,0,0,${a2.toFixed(3)})`); gr.addColorStop(0.6, `rgba(0,0,0,${(a2 * 0.55).toFixed(3)})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.save(); g.translate(sx, gy + 1); g.scale(1, 0.38); g.translate(-sx, -(gy + 1)); g.fillStyle = gr; g.beginPath(); g.arc(sx, gy + 1, r * 1.5 * k2, 0, 7); g.fill(); g.restore(); } }
    if (wx.kind === 'chuva' && !lite && spd > 0.35 && B.z < 0.08) { g.fillStyle = 'rgba(210,225,240,.5)'; for (let i = 0; i < 4; i++) { const t = ((now / 140 + i * 0.27) % 1); g.beginPath(); g.arc(gx - Math.sign(mvx || 1) * r * (0.6 + t * 2.2) + (i - 1.5) * r * 0.3, gy - r * (0.2 + 0.9 * Math.sin(Math.PI * t)), Math.max(0.7, r * 0.12), 0, 7); g.fill(); } } // respingo na grama molhada
    { const zp = S._bz == null ? 0 : S._bz; if (dt > 0 && zp > 0.05 && (B.z || 0) < 0.05 && zp > (B.z || 0)) S._sq = now; S._bz = B.z || 0; }
    const sqT = S._sq && now >= S._sq && now - S._sq < 140 ? 1 - (now - S._sq) / 140 : 0;
    g.save(); if (sqT) { g.translate(x, y + r * 0.7); g.scale(1 + 0.22 * sqT, 1 - 0.22 * sqT); g.translate(-x, -(y + r * 0.7)); } // amassa no chão
    g.fillStyle = wx.kind === 'neve' ? '#ff8a1f' : '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    const m = S._bm; // gomos escuros girando (só os que estão virados para nós)
    g.fillStyle = '#1c1c22';
    for (const [vx, vy, vz] of PATCH) {
      const X = m[0] * vx + m[1] * vy + m[2] * vz, Y = m[3] * vx + m[4] * vy + m[5] * vz, Z = m[6] * vx + m[7] * vy + m[8] * vz;
      if (Z < 0.05) continue;
      const rr = r * 0.34, c = 0.25 + 0.75 * Z; g.beginPath(); g.ellipse(x + X * r * 0.86, y - Y * r * 0.86, rr * c, rr, Math.atan2(-Y, X), 0, 7); g.fill();
    }
    if (!lite) { const sh = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05); sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(0.55, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = sh; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    else { g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.38, r * 0.24, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    g.restore();
    if (E.dbg) E.dbg.ball = [x, y, r]; // só para os testes de imagem
  }

  // ---- clima e horário: luz do dia / pôr do sol, grama molhada, chuva e neblina (só visual; a simulação não muda)
  { const yF = P(0.5, 0)[1] - 2;
    if (DAY) { g.fillStyle = 'rgba(170,200,235,.30)'; g.fillRect(0, 0, W, yF); g.fillStyle = 'rgba(255,246,214,.09)'; g.fillRect(0, yF, W, H - yF); }
    else if (DUSK) { g.fillStyle = 'rgba(255,140,80,.20)'; g.fillRect(0, 0, W, yF); const gd = g.createLinearGradient(0, yF, 0, H); gd.addColorStop(0, 'rgba(255,128,60,.20)'); gd.addColorStop(1, 'rgba(255,128,60,.05)'); g.fillStyle = gd; g.fillRect(0, yF, W, H - yF); }
    if (wx.kind === 'chuva') {
      g.fillStyle = DAY ? 'rgba(40,52,70,.18)' : 'rgba(8,14,24,.22)'; g.fillRect(0, 0, W, H);
      if (!lite) { const wg = g.createLinearGradient(0, yF, 0, H); wg.addColorStop(0, 'rgba(190,210,235,.10)'); wg.addColorStop(0.5, 'rgba(190,210,235,.02)'); wg.addColorStop(1, 'rgba(190,210,235,.08)'); g.fillStyle = wg; g.fillRect(0, yF, W, H - yF); } // brilho da grama molhada
      const N = lite ? 50 : narrow ? 110 : 190; if (!S._rain || S._rain.length !== N) { S._rain = []; for (let i = 0; i < N; i++) S._rain.push([Math.random() * W, Math.random() * H, 0.7 + Math.random() * 0.6]); }
      const dtc = Math.min(0.05, Math.max(0, dt || 0)); g.strokeStyle = 'rgba(205,220,240,.38)'; g.lineWidth = 1; g.beginPath();
      for (const d of S._rain) { d[1] += 760 * d[2] * dtc; d[0] -= 120 * d[2] * dtc; if (d[1] > H) { d[1] = -14; d[0] = Math.random() * (W + 80); } if (d[0] < -10) d[0] += W + 20; const L = 9 + d[2] * 8; g.moveTo(d[0], d[1]); g.lineTo(d[0] - L * 0.16, d[1] + L); }
      g.stroke();
    } else if (wx.kind === 'neve') {
      g.fillStyle = 'rgba(225,235,248,.24)'; g.fillRect(0, yF, W, H - yF); g.fillStyle = 'rgba(200,215,235,.22)'; g.fillRect(0, 0, W, yF);
      const N = lite ? 60 : narrow ? 120 : 220; if (!S._snow || S._snow.length !== N) { S._snow = []; for (let i = 0; i < N; i++) S._snow.push([Math.random() * W, Math.random() * H, 0.5 + Math.random(), Math.random() * 6]); }
      const dtc = Math.min(0.05, Math.max(0, dt || 0)); g.fillStyle = 'rgba(255,255,255,.85)';
      for (const d of S._snow) { d[1] += 55 * d[2] * dtc; d[0] += Math.sin(now / 900 + d[3]) * 18 * dtc - 8 * dtc; if (d[1] > H) { d[1] = -4; d[0] = Math.random() * W; } if (d[0] < -4) d[0] += W + 8; g.beginPath(); g.arc(d[0], d[1], 0.8 + d[2] * 1.1, 0, 7); g.fill(); }
    } else if (wx.kind === 'neblina') {
      const fg = g.createLinearGradient(0, 0, 0, H); fg.addColorStop(0, DAY ? 'rgba(225,232,236,.62)' : 'rgba(150,165,178,.58)'); fg.addColorStop(0.45, DAY ? 'rgba(225,232,236,.24)' : 'rgba(150,165,178,.20)'); fg.addColorStop(1, DAY ? 'rgba(225,232,236,.08)' : 'rgba(150,165,178,.07)'); g.fillStyle = fg; g.fillRect(0, 0, W, H);
      if (!lite) for (let i = 0; i < 3; i++) { const bx = ((now / (9000 + i * 2600) + wx.ph / 1000 + i * 0.37) % 1.4 - 0.2) * W, by = yF + (H - yF) * (0.25 + i * 0.28), rg = g.createRadialGradient(bx, by, 0, bx, by, W * 0.35); rg.addColorStop(0, 'rgba(225,232,236,.16)'); rg.addColorStop(1, 'rgba(225,232,236,0)'); g.fillStyle = rg; g.fillRect(0, yF, W, H - yF); }
    }
    if (NIGHT && !lite) { const vg = g.createRadialGradient(W / 2, H * 0.62, H * 0.35, W / 2, H * 0.62, W * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,12,.30)'); g.fillStyle = vg; g.fillRect(0, 0, W, H); } // cantos do estádio menos iluminados
    // selo discreto com horário e tempo, logo abaixo do placar
    g.font = `700 ${narrow ? 10 : 12}px Outfit, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
    const wl = `${wx.kind === 'chuva' ? '🌧️ Chuva' : wx.kind === 'neve' ? '❄️ Neve' : wx.kind === 'neblina' ? '🌫️ Neblina' : DAY ? '☀️ Sol' : DUSK ? '🌇 Pôr do sol' : '🌙 Noite'} · ${wx.hour}h`, ww = g.measureText(wl).width + 10, wh = narrow ? 15 : 18;
    g.fillStyle = 'rgba(8,12,18,.7)'; g.fillRect(8, 8 + (narrow ? 20 : 24) + (narrow ? 9 : 23), ww, wh); g.fillStyle = '#dfe9f2'; g.fillText(wl, 13, 8 + (narrow ? 20 : 24) + (narrow ? 9 : 23) + wh / 2 + 0.5); g.textBaseline = 'alphabetic';
  }

  g = gReal;
  // ---- faixa de evento no estilo da transmissão (gol, cartão, substituição)
  if (!E.still) {
    const mBy = n => Object.values(S.meta).find(o => o.n === n), mId = id => S.meta[id];
    if (party && S.cele !== S._banC) { S._banC = S.cele; S._ban = { t0: now, dur: 6000, k: 'gol', sd: S.cele.side, nm: S.cele.own ? S.cele.own + ' (contra)' : S.cele.by || '', head: S.cele.own ? 'GOL CONTRA!' : 'GOOOL!', sub: `${S.cele.m || MN}'` }; }
    if (S.label && now < S.label.until && S.label !== S._banL && (S.label.t === 'card_y' || S.label.t === 'card_r')) { S._banL = S.label; const mo = mBy(S.label.n); S._ban = { t0: now, dur: 4200, k: S.label.t, sd: mo ? mo.sd : 'h', nm: S.label.n, head: S.label.t === 'card_y' ? 'CARTÃO AMARELO' : 'CARTÃO VERMELHO', sub: `${MN}'` }; }
    if (subE) { const key = `${subE.m}|${subE.p}|${subE.o}`; if (S._banS !== key) { S._banS = key; const a = mId(subE.p), b = mId(subE.o); S._ban = { t0: now, dur: 4800, k: 'sub', sd: subE.s, nm: a ? a.n : '', head: 'SUBSTITUIÇÃO', sub: `entra ${a ? a.n : ''} · sai ${b ? b.n : ''}` }; } }
    const B2 = S._ban, u2 = B2 ? now - B2.t0 : -1;
    if (B2 && u2 >= 0 && u2 < B2.dur) {
      const bw = narrow ? 230 : 330, bh = narrow ? 40 : 52, sl = Math.max(0, Math.min(1, u2 / 280, (B2.dur - u2) / 280)), bx = 8 - (1 - sl) * (bw + 20), by = H - bh - (narrow ? 44 : 14), kc = (B2.sd === 'h' ? KH : KA)[0], isC = B2.k === 'card_y' || B2.k === 'card_r';
      g.fillStyle = 'rgba(8,12,18,.9)'; g.fillRect(bx, by, bw, bh);
      g.fillStyle = B2.k === 'card_y' ? '#ffd400' : B2.k === 'card_r' ? '#e8202a' : kc; g.fillRect(bx, by, 6, bh);
      if (isC) { g.fillStyle = B2.k === 'card_y' ? '#ffd400' : '#e8202a'; g.fillRect(bx + 16, by + bh * 0.2, bh * 0.4, bh * 0.6); }
      const tx = bx + (isC ? 16 + bh * 0.4 + 10 : 18);
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `900 ${narrow ? 14 : 18}px Outfit, sans-serif`; g.fillStyle = B2.k === 'gol' ? '#ffe08a' : '#fff'; g.fillText(B2.k === 'gol' ? `${B2.head}  ${B2.sub}` : B2.head, tx, by + bh * 0.33);
      g.font = `700 ${narrow ? 11 : 14}px Outfit, sans-serif`; g.fillStyle = '#dfe9f2'; g.fillText(B2.k === 'sub' ? B2.sub : B2.nm, tx, by + bh * 0.72, bw - (tx - bx) - 8);
      g.textBaseline = 'alphabetic';
    }
  }

  // ---- placar no canto (como na TV) e radar do campo inteiro
  if (S._mm !== MN) { S._mm = MN; S._mt = now; }
  const ssec = S.ck != null && Math.floor(S.ck + 1e-9) + 1 === MN ? Math.min(59, Math.floor((S.ck + 1e-9) % 1 * 60)) /* v237: cronômetro contínuo */ : Math.max(0, Math.min(59, Math.floor((now - (S._mt || now)) / (S.tick || 920) * 60))), clk = MN > 90 ? `90+${MN - 90}` : `${String(Math.max(0, MN - 1)).padStart(2, '0')}:${String(ssec).padStart(2, '0')}`; // v144: cronômetro com segundos
  const sc = E.score, side = n => n === 'h' ? KH : KA, mn = M.done && (E.fim === undefined || E.fim) ? (E.pk ? 'PÊN' : 'FIM') : E.half && S.restKind === 'half' ? 'INT' : clk; /* v235: FIM/INT só quando o campo termina o lance */
  const fz = narrow ? 10 : 12, bh2 = narrow ? 20 : 24, x0 = 8, y0 = 8;
  g.font = `800 ${fz}px Outfit, sans-serif`; g.textBaseline = 'middle';
  const nmW = Math.max(g.measureText(E.short.h).width, g.measureText(E.short.a).width) + 12, scT = E.pk ? `${sc[0]} (${E.pk[0]}) - (${E.pk[1]}) ${sc[1]}` : `${sc[0]} - ${sc[1]}`, scW = g.measureText(E.pk ? scT : '00 - 00').width + 12, tmW = g.measureText("90+5'").width + 10;
  let cx = x0; const cy = y0 + bh2 / 2 + 1;
  g.fillStyle = 'rgba(8,12,18,.88)'; g.fillRect(x0, y0, nmW * 2 + scW + tmW + 8, bh2);
  for (const [i, sd] of [[0, 'h'], [1, 'a']]) {
    if (i) { g.fillStyle = '#ffe08a'; g.textAlign = 'center'; g.fillText(scT, cx + scW / 2, cy); cx += scW; }
    g.fillStyle = side(sd)[0]; g.fillRect(cx, y0, 4, bh2);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(E.short[sd], cx + 4 + (nmW - 4) / 2, cy); cx += nmW + 4;
  }
  g.fillStyle = '#e8f0ea'; g.fillRect(cx, y0, tmW, bh2); g.fillStyle = '#0d1a12'; g.textAlign = 'center'; g.fillText(mn, cx + tmW / 2, cy);
  { const ac = !M.done && MN >= 89 && MN <= 91 ? (M.ev || []).find(e => e.t === 'acres') : null; // v144: placa de acréscimos (como a do quarto árbitro)
    if (ac && ac.r) { const bw = tmW + 14, bx = x0 + nmW * 2 + scW + tmW + 14, by = y0, bH = bh2 + 12, blink = Math.sin(now / 160) > -0.6; g.fillStyle = 'rgba(8,12,18,.92)'; g.fillRect(bx, by, bw, bH); g.strokeStyle = '#2ee66b'; g.lineWidth = 1.5; g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bH - 1);
      g.textBaseline = 'middle'; g.fillStyle = blink ? '#2ee66b' : '#1a7a3d'; g.font = `900 ${fz + 4}px Outfit, sans-serif`; g.fillText('+' + ac.r, bx + bw / 2, by + bH * 0.42); g.font = `700 ${Math.max(7, fz - 4)}px Outfit, sans-serif`; g.fillStyle = '#9fe8b8'; g.fillText('ACRÉSCIMOS', bx + bw / 2, by + bH * 0.82); } }
  g.textBaseline = 'alphabetic';
  { // posse de bola e chutes, como na transmissão
    const tot = nmW * 2 + scW + tmW + 8, stE = E.st || M.st, ps2 = (stE && ((stE.x && stE.x.pt) || stE.ps)) || [0, 0] /* v168: posse pelo tempo */, pt = (ps2[0] + ps2[1]) || 1, ph = ps2[0] / pt, sh2 = (stE && stE.sh) || [0, 0], on2 = (stE && stE.on) || [0, 0];
    g.fillStyle = 'rgba(8,12,18,.88)'; g.fillRect(x0, y0 + bh2, tot, 4); g.fillStyle = side('h')[0]; g.fillRect(x0, y0 + bh2, tot * ph, 3); g.fillStyle = side('a')[0]; g.fillRect(x0 + tot * ph, y0 + bh2, tot * (1 - ph), 3);
    if (!narrow) { g.font = '700 10px Outfit, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(8,12,18,.7)'; g.fillRect(x0, y0 + bh2 + 4, tot, 14); g.fillStyle = '#dfe9f2'; g.textAlign = 'left'; g.fillText(`${Math.round(ph * 100)}%`, x0 + 4, y0 + bh2 + 11); g.textAlign = 'center'; g.fillText(`CHUTES ${sh2[0]} - ${sh2[1]}`, x0 + tot / 2, y0 + bh2 + 11); g.textAlign = 'right'; g.fillText(`${Math.round((1 - ph) * 100)}%`, x0 + tot - 4, y0 + bh2 + 11); g.textBaseline = 'alphabetic'; }
  }
  // radar
  const rw = narrow ? Math.min(74, W * 0.2) : Math.min(150, W * 0.16), rh = rw * 68 / 105, rx = narrow ? 6 : W / 2 - rw / 2, ry = H - rh - 5; /* v221: no celular o mapinha é menor e fica no canto (antes tapava o meio do campo) */
  g.fillStyle = 'rgba(6,18,10,.42)'; g.fillRect(rx, ry, rw, rh); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.strokeRect(rx, ry, rw, rh);
  g.beginPath(); g.moveTo(rx + rw / 2, ry); g.lineTo(rx + rw / 2, ry + rh); g.stroke();
  g.strokeRect(rx, ry + rh * by0, rw * bx, rh * (by1 - by0)); g.strokeRect(rx + rw * (1 - bx), ry + rh * by0, rw * bx, rh * (by1 - by0));
  g.strokeStyle = 'rgba(255,224,138,.7)'; g.strokeRect(rx + rw * clamp(cam - half, 0, 1), ry + 1, rw * (Math.min(1, cam + half) - Math.max(0, cam - half)), rh - 2);
  for (const o of Object.values(S.meta)) { if (o.off) continue; const p = S.ps[o.id]; if (!p) continue; const k = side(o.sd); g.fillStyle = k[0]; g.beginPath(); g.arc(rx + rw * clamp(p.x, 0, 1), ry + rh * clamp(p.y, 0, 1), narrow ? 1.7 : 2.3, 0, 7); g.fill(); g.strokeStyle = lum(k[0]) > 150 ? '#333' : '#fff'; g.lineWidth = 0.7; g.stroke(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(rx + rw * clamp(B.x, 0, 1), ry + rh * clamp(B.y, 0, 1), narrow ? 1.8 : 2.2, 0, 7); g.fill(); g.strokeStyle = '#000'; g.stroke();
}
