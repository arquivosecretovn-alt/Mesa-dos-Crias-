// Modo Treinador: o 2D com "câmera de TV" — campo em perspectiva, câmera que acompanha a bola como numa transmissão,
// jogadores de corpo inteiro (pernas e braços correndo), árbitro e bandeirinhas, arquibancada, placas, gol com rede,
// radar do campo inteiro e placar no canto. Só desenha: a simulação continua no fut-pitch.js (mesmas coordenadas).
//
// Campo: x 0..1 no comprimento (105 m), y 0..1 na largura (68 m); y = 0 é a lateral do fundo (longe da câmera).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LX = 1 / 105, LY = 1 / 68; // 1 metro em unidades do campo
const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#ffdbac', '#a8693f'];
const ADS = ['MESA DOS CRIAS', 'DC DOS CRIAS', 'KART DOS CRIAS', 'MAGNATA', 'TRAÍRA', 'CORRE DA VIDA', 'SUECA', 'IMPÉRIOS'];
const hashN = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

export function drawTV(g, S, M, E) {
  const { W, H, now, dt, KH, KA, lum } = E, lite = !!E.lite;
  const B = S.ball, car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
  const narrow = W < 520;
  // ---- câmera: acompanha a bola (um pouco à frente de quem ataca), sem passar muito do fim do campo
  // zoom: fecha um pouco a câmera nos lances de gol (chute, cara a cara, comemoração)
  const hot = (S.step && S.step.shot) || (S.cele && now < S.cele.until) || (car && Math.abs((car.home ? 1 : 0) - S.ps[car.id].x) < 0.2);
  // pênalti, falta perigosa e disputa de pênaltis: a câmera fecha mais
  const big = (S.setp && (S.setp.type === 'pen' || S.setp.type === 'falta') && now < S.setp.until) || S.pkm;
  S.camZ = (S.camZ || 1) + ((big ? 0.66 : hot ? 0.8 : 1) - (S.camZ || 1)) * Math.min(1, dt * 1.6);
  const VIS = (narrow ? 0.44 : 0.56) * S.camZ, half = VIS / 2;
  let want = B.x + (car ? (car.home ? 0.07 : -0.07) : 0);
  want = clamp(want, half - 0.07, 1 - half + 0.07);
  if (S.camX == null) S.camX = want;
  S.camX += (want - S.camX) * Math.min(1, dt * 2.1);
  const cam = S.camX;
  // ---- projeção (o gramado é um plano visto de cima e de lado): linha de perto embaixo, linha do fundo em cima
  const ZF = 1.75, yTop = H * 0.27, yBot = H * 0.95, F = (yBot - yTop) / (1 - 1 / ZF), Yh = yBot - F;
  const KX = W / VIS, PM = KX * LX * (narrow ? 1.45 : 1.25); // pixels por metro na linha de perto (jogador um pouco maior para ler)
  const z = y => 1 + (1 - y) * (ZF - 1);
  const P = (x, y, h = 0) => { const zz = z(y); return [W / 2 + (x - cam) * KX / zz, Yh + F / zz - h * PM / zz, 1 / zz]; };
  const poly = (pts, fill, stroke) => { g.beginPath(); pts.forEach(([x, y, h], i) => { const [a, b] = P(x, y, h); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.stroke(); } };
  const line = (x0, y0, x1, y1) => { const [a, b] = P(x0, y0), [c, d] = P(x1, y1); g.moveTo(a, b); g.lineTo(c, d); };
  const ell = (cx, cy, rx, ry, a0, a1) => { const n = 40; for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n, [a, b] = P(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry); if (i) g.lineTo(a, b); else g.moveTo(a, b); } };
  const party = S.cele && now < S.cele.until;

  // ---- céu e luzes do estádio
  const sky = g.createLinearGradient(0, 0, 0, yTop); sky.addColorStop(0, '#070b14'); sky.addColorStop(1, '#16202c');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // ---- arquibancada do fundo (degraus subindo) com a torcida
  const ROWS = 10, RD = 0.028, RH = 1.6;
  poly([[-0.4, -0.07, 0], [1.4, -0.07, 0], [1.4, -0.08 - ROWS * RD, ROWS * RH + 3], [-0.4, -0.08 - ROWS * RD, ROWS * RH + 3]], '#1a212b');
  for (let r = 0; r < ROWS; r++) { const y0 = -0.08 - r * RD; poly([[-0.4, y0, r * RH], [1.4, y0, r * RH], [1.4, y0 - RD, (r + 1) * RH], [-0.4, y0 - RD, (r + 1) * RH]], r % 2 ? '#212a35' : '#252f3b'); }
  if (!S.tvCrowd) { S.tvCrowd = []; for (let i = 0; i < (narrow ? 900 : 1700); i++) { const r = Math.floor(Math.random() * ROWS); S.tvCrowd.push([-0.35 + Math.random() * 1.7, r, Math.random() < 0.7, Math.random() * 6.3, Math.random()]); } }
  for (let ci = 0; ci < S.tvCrowd.length; ci++) {
    if (lite && ci % 3) continue; // modo leve: um terço da torcida
    const [cx, r, homeFan, ph, c2] = S.tvCrowd[ci];
    const k = homeFan ? KH : KA, hop = party && (S.cele.side === 'h') === homeFan ? Math.abs(Math.sin(now / 130 + ph)) * 0.45 : Math.sin(now / 900 + ph) * 0.04;
    const [x, y, s] = P(cx, -0.09 - r * RD, r * RH + 0.4 + hop); if (x < -4 || x > W + 4) continue;
    const sz = Math.max(1, 0.4 * PM * s);
    g.fillStyle = c2 < 0.55 ? k[0] : c2 < 0.8 ? k[1] : '#d9c3a0'; g.fillRect(x - sz / 2, y - sz * 0.6, sz, sz * 1.2);
    g.fillStyle = '#c9a27c'; g.fillRect(x - sz * 0.3, y - sz * 1.15, sz * 0.6, sz * 0.55);
  }
  // refletores no alto
  if (!lite) for (const lx of [-0.15, 0.3, 0.7, 1.15]) { const [x, y] = P(lx, -0.36, 22); const gl = g.createRadialGradient(x, y, 0, x, y, W * 0.09); gl.addColorStop(0, 'rgba(255,250,220,.55)'); gl.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = gl; g.fillRect(x - W * 0.1, y - W * 0.1, W * 0.2, W * 0.2); }

  // ---- gramado com faixas de corte
  poly([[-0.3, -0.06], [1.3, -0.06], [1.3, 1.08], [-0.3, 1.08]], '#2a7a3c');
  const N = 18;
  for (let i = 0; i < N; i++) { if (i % 2) continue; const x0 = i / N, x1 = (i + 1) / N; poly([[x0, -0.02], [x1, -0.02], [x1, 1.03], [x0, 1.03]], 'rgba(255,255,255,.055)'); }
  // luz: mais clara no meio, mais escura nos cantos
  const vg = g.createRadialGradient(W / 2, (yTop + yBot) / 2, H * 0.1, W / 2, (yTop + yBot) / 2, W * 0.75); vg.addColorStop(0, 'rgba(255,255,220,.06)'); vg.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = vg; g.fillRect(0, yTop - 10, W, H - yTop + 10);
  // ---- placas de publicidade atrás da lateral do fundo e atrás dos gols
  const bh = 0.9;
  // atrás dos gols
  for (const gx of [-0.06, 1.06]) for (let j = 0; j < 6; j++) { const y0 = -0.035 + j * (1.07 / 6), y1 = y0 + 1.07 / 6 - 0.004, on = Math.floor(now / 4000 + j) % 2; poly([[gx, y0, 0], [gx, y1, 0], [gx, y1, bh], [gx, y0, bh]], on ? KH[0] : '#0f141b'); }
  for (let i = 0; i < 24; i++) {
    const x0 = -0.3 + i * (1.6 / 24), x1 = x0 + 1.6 / 24 - 0.003, on = Math.floor(now / 4000 + i) % 2, k = i % 2 ? KH : KA;
    poly([[x0, -0.035, 0], [x1, -0.035, 0], [x1, -0.035, bh], [x0, -0.035, bh]], on ? k[0] : '#0f141b');
    const [tx, ty, ts] = P((x0 + x1) / 2, -0.035, bh / 2); if (tx < -60 || tx > W + 60) continue;
    const txt = ADS[(i + Math.floor(now / 8000)) % ADS.length], [ax] = P(x0, -0.035), [bx2] = P(x1, -0.035), fs = Math.min(0.55 * PM * ts, (bx2 - ax) * 0.92 / (txt.length * 0.62));
    if (fs < 4.5 || lite) continue;
    g.font = `800 ${fs.toFixed(1)}px Outfit, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = on ? (lum(k[0]) > 150 ? '#111' : '#fff') : '#ffd76a'; g.fillText(txt, tx, ty);
  }
  g.textBaseline = 'alphabetic';

  // ---- linhas do campo (medidas oficiais)
  const lw = s => Math.max(1, 0.12 * PM * s);
  g.strokeStyle = 'rgba(255,255,255,.88)';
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
    if (nh && nh.side === gs && now - nh.t < 1400) {
      const u = (now - nh.t) / 1400, [rx, ry, rs] = P(x0 + dep * 0.95, nh.y, Math.min(2.2, nh.z * 7 + 0.3));
      for (let i = 0; i < 3; i++) { const rr = (0.4 + u * 1.6 + i * 0.35) * PM * rs; g.strokeStyle = `rgba(255,255,255,${(1 - u) * (0.7 - i * 0.2)})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(rx, ry, rr * 0.45, rr, 0, 0, 7); g.stroke(); }
    }
    // traves e travessão
    const [a, b, s] = P(x0, gy[0]), [c, d] = P(x0, gy[0], h), [e, f, s2] = P(x0, gy[1]), [k2, l] = P(x0, gy[1], h);
    g.strokeStyle = '#fafafa'; g.lineWidth = Math.max(1.5, 0.14 * PM * (s + s2) / 2); g.lineCap = 'round';
    g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(k2, l); g.lineTo(e, f); g.stroke(); g.lineCap = 'butt';
  };
  goal(0, -1); goal(1, 1);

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
  ents.push({ y: B.y + 0.0001, ball: 1 });
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) {
    if (e.ball) { drawBall(); continue; }
    if (e.ref) { // o árbitro levanta o cartão e aponta a marca do pênalti
      const lb = S.label && now < S.label.until ? S.label.t : null, card = e.ref === 1 && (lb === 'card_y' ? '#ffd400' : lb === 'card_r' ? '#e8202a' : null);
      const point = e.ref === 1 && S.setp && S.setp.type === 'pen' && now < S.setp.until;
      person(e.p, ['#1b1b1b', '#1b1b1b', 's', '#111111'], { skin: '#c68642', hair: '#1b120c', ref: e.ref, card, point }); continue;
    }
    const o = e.o, gk = o.pos === 'GOL', k = gk ? (o.sd === 'h' ? ['#f2c200', '#111111', 's', '#111111'] : ['#21c26b', '#111111', 's', '#111111']) : o.sd === 'h' ? KH : KA;
    const cel = party && S.cele.side === o.sd, sad = party && S.cele.side !== o.sd, wing = cel && S.cele.kind === 'aviao';
    const jmp = S.jump && now >= S.jump.t0 && now < S.jump.until && S.jump.ids.includes(o.id) ? Math.sin(Math.PI * (now - S.jump.t0) / (S.jump.until - S.jump.t0)) * 0.55 : 0; // pulo no cabeceio
    const hop = cel && o.li > 0 && !wing ? Math.abs(Math.sin(now / 150 + e.p.ph)) * 0.45 : jmp;
    const dv = gk && S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until ? (S.dive.y < e.p.y - 0.004 ? -1 : S.dive.y > e.p.y + 0.004 ? 1 : (o.home ? 1 : -1)) * Math.min(1, (now - S.dive.t0) / 180) : 0;
    // caído depois do drible, do carrinho ou da falta, e levantando devagar
    const lie = (d, dir) => !d || d.id !== o.id ? 0 : now < d.until ? dir * Math.min(1, (now - (d.until - 900)) / 200 + 0.3) : now < d.until + 450 ? dir * (1 - (now - d.until) / 450) : 0;
    const dn = lie(S.slide, o.home ? 1.1 : -1.1) || lie(S.down, o.home ? -1.1 : 1.1);
    person(e.p, k, { skin: SKIN[hashN(o.id) % SKIN.length], hair: o.hair, num: o.num, gk, hop, dive: dv || dn, arms: cel && !wing, wing: wing && o.li > 0, sad: sad && !gk, gripe: sad && gk, me: S.car === o.id, name: S.car === o.id && !E.still ? o.n : party && S.cele.by === o.n ? o.n : null });
  }

  function person(p, k, o) {
    const [x, y, s] = P(p.x, p.y, o.hop || 0), [, yg] = P(p.x, p.y);
    if (x < -40 || x > W + 40) return;
    const hgt = 1.85 * PM * s, sp = Math.min(1, Math.hypot(p.vx || 0, p.vy || 0) * 6), sw = Math.sin(p.ph || 0) * (0.15 + sp * 0.55), face = p.face || 1;
    // sombra no chão (luz dos refletores vem de cima e de trás)
    g.fillStyle = 'rgba(0,0,0,.32)'; g.beginPath(); g.ellipse(x + hgt * 0.12, yg + 1, hgt * 0.24, hgt * 0.07, 0, 0, 7); g.fill();
    if (o.me) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, yg + 1, hgt * 0.3, hgt * 0.09, 0, 0, 7); g.stroke(); }
    // mergulho do goleiro: o corpo deita no ar para o lado da bola
    if (o.dive) { g.save(); const cx0 = x, cy0 = y - hgt * 0.35; g.translate(cx0, cy0 - Math.abs(o.dive) * hgt * 0.15); g.rotate(o.dive * 1.35); g.translate(-cx0, -cy0); }
    const hip = y - hgt * 0.47, sh = y - hgt * 0.8, tw = hgt * 0.32, lean = face * sp * hgt * 0.05;
    const shorts = k[3] || '#111111', sock = k[2] === 'z' || k[2] === 'v' ? k[1] : k[0];
    // pernas (coxa de pele, meião, chuteira)
    const leg = (a, front) => {
      const kx = x + Math.sin(a) * hgt * 0.2 * face, ky = hip + hgt * 0.24, fx = x + Math.sin(a * 1.3) * hgt * 0.27 * face, fy = y - Math.max(0, -Math.cos(a * 1.3 + 0.4)) * hgt * 0.05;
      g.lineCap = 'round'; g.lineWidth = Math.max(1.4, hgt * 0.1);
      g.strokeStyle = o.skin; g.beginPath(); g.moveTo(x + (front ? 0.03 : -0.03) * hgt, hip); g.lineTo(kx, ky); g.stroke();
      g.strokeStyle = o.ref ? '#111' : sock; g.beginPath(); g.moveTo(kx, ky); g.lineTo(fx, fy); g.stroke();
      g.strokeStyle = '#0b0b0b'; g.lineWidth = Math.max(1.4, hgt * 0.085); g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + face * hgt * 0.06, fy); g.stroke();
    };
    leg(-sw, false); leg(sw, true);
    // calção
    g.fillStyle = shorts; g.fillRect(x - tw * 0.5 + lean * 0.3, hip - hgt * 0.05, tw, hgt * 0.13);
    // braços (balançam ao contrário das pernas); o bandeirinha segura a bandeira
    const arm = (a, side) => {
      // braços para cima na comemoração e no mergulho do goleiro
      const up = o.arms || o.dive || (o.gripe && Math.sin(now / 110 + side * 1.6) > 0) || (side === 1 && (o.card || o.point));
      if (o.wing && !o.dive) { // aviãozinho: braços abertos
        const ex2 = x + side * tw * 0.95 + lean, ey2 = sh + hgt * 0.03, hx2 = ex2 + side * hgt * 0.15, hy2 = ey2 - hgt * 0.02;
        g.lineCap = 'round'; g.lineWidth = Math.max(1.2, hgt * 0.085); g.strokeStyle = k[2] === 'l' ? k[1] : k[0]; g.beginPath(); g.moveTo(x + side * tw * 0.45 + lean, sh + hgt * 0.03); g.lineTo(ex2, ey2); g.stroke();
        g.strokeStyle = o.skin; g.beginPath(); g.moveTo(ex2, ey2); g.lineTo(hx2, hy2); g.stroke(); return [hx2, hy2];
      }
      if (o.sad) a *= 0.25;
      const ex = up ? x + side * tw * 0.75 + lean : x + side * tw * 0.55 + Math.sin(a) * hgt * 0.13 * face + lean, ey = up ? sh - hgt * 0.1 : sh + hgt * 0.17;
      const hx = up ? ex + side * hgt * 0.04 : ex + Math.sin(a) * hgt * 0.08 * face, hy = up ? ey - hgt * 0.13 : ey + hgt * 0.13;
      g.lineCap = 'round'; g.lineWidth = Math.max(1.2, hgt * 0.085);
      g.strokeStyle = k[2] === 'l' ? k[1] : k[0]; g.beginPath(); g.moveTo(x + side * tw * 0.45 + lean, sh + hgt * 0.03); g.lineTo(ex, ey); g.stroke();
      g.strokeStyle = o.gk ? '#f5f5f5' : o.skin; g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx, hy); g.stroke();
      return [hx, hy];
    };
    arm(sw, -1); const hand = arm(-sw, 1);
    if (o.card) { g.fillStyle = o.card; g.fillRect(hand[0] - hgt * 0.035, hand[1] - hgt * 0.12, hgt * 0.075, hgt * 0.11); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.6; g.strokeRect(hand[0] - hgt * 0.035, hand[1] - hgt * 0.12, hgt * 0.075, hgt * 0.11); }
    if (o.ref === 2 && S.flagUp && now < S.flagUp.until && p === S.lin[S.flagUp.li]) { // impedimento: bandeira para cima
      g.strokeStyle = '#ddd'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(hand[0], hand[1]); g.lineTo(hand[0], hand[1] - hgt * 0.62); g.stroke(); g.fillStyle = Math.floor(now / 160) % 2 ? '#ffcf3a' : '#e8402c'; g.fillRect(hand[0], hand[1] - hgt * 0.62, face * hgt * 0.2, hgt * 0.14);
    } else if (o.ref === 2) { g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath(); g.moveTo(hand[0], hand[1]); g.lineTo(hand[0] + face * hgt * 0.05, hand[1] - hgt * 0.35); g.stroke(); g.fillStyle = Math.floor(now / 500) % 2 ? '#ffcf3a' : '#e8402c'; g.fillRect(hand[0] + face * hgt * 0.05, hand[1] - hgt * 0.35, face * hgt * 0.16, hgt * 0.11); }
    // tronco com o desenho da camisa
    const tx0 = x - tw / 2 + lean, ty0 = sh, th = hip - sh + hgt * 0.02;
    g.save(); g.beginPath(); g.moveTo(tx0 + tw * 0.08, ty0); g.lineTo(tx0 + tw * 0.92, ty0); g.lineTo(tx0 + tw * 0.95, ty0 + th); g.lineTo(tx0 + tw * 0.05, ty0 + th); g.closePath();
    g.fillStyle = k[0]; g.fill(); g.clip(); g.fillStyle = k[1];
    const pat = o.ref ? 's' : k[2];
    if (pat === 'v') for (let i = 0; i < 5; i++) { if (i % 2) g.fillRect(tx0 + tw * i / 5, ty0, tw / 5, th); }
    else if (pat === 'h') g.fillRect(tx0 + tw / 2, ty0, tw / 2, th);
    else if (pat === 'c') g.fillRect(tx0 + tw * 0.36, ty0, tw * 0.28, th);
    else if (pat === 'z') for (let i = 0; i < 4; i++) { if (i % 2) g.fillRect(tx0, ty0 + th * i / 4, tw, th / 4); }
    else if (pat === 'd') { g.beginPath(); g.moveTo(tx0, ty0 + th * 0.8); g.lineTo(tx0 + tw * 0.75, ty0); g.lineTo(tx0 + tw, ty0); g.lineTo(tx0 + tw, ty0 + th * 0.2); g.lineTo(tx0 + tw * 0.25, ty0 + th); g.lineTo(tx0, ty0 + th); g.closePath(); g.fill(); }
    else if (pat === 'b') g.fillRect(tx0, ty0 + th * 0.3, tw, th * 0.3);
    if (o.ref) { g.fillStyle = '#ffcf3a'; g.fillRect(tx0, ty0, tw, th * 0.12); }
    g.restore();
    if (o.num && hgt > 24) { g.font = `800 ${Math.round(hgt * 0.17)}px Outfit, sans-serif`; g.textAlign = 'center'; g.fillStyle = lum(k[0]) > 150 ? '#111' : '#fff'; g.fillText(o.num, x + lean, sh + th * 0.62); }
    // cabeça e cabelo
    const hr = hgt * 0.085, hx = x + lean * 1.4 + (o.sad ? face * hr * 0.35 : 0), hy = sh - hgt * 0.085 + (o.sad ? hr * 0.55 : 0); // cabeça baixa de quem sofreu o gol
    g.fillStyle = o.skin; g.beginPath(); g.arc(hx, hy, hr, 0, 7); g.fill();
    g.fillStyle = o.hair || '#1b120c'; g.beginPath(); g.arc(hx - face * hr * 0.15, hy - hr * 0.25, hr * 0.95, Math.PI * 1.05, Math.PI * 1.95); g.fill();
    if (o.dive) g.restore();
    if (o.name) { g.font = `700 ${narrow ? 10 : 12}px Outfit, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillText(o.name.split(' ').slice(-1)[0], x, hy - hr - 5); g.shadowBlur = 0; }
  }
  function drawBall() {
    const hm = B.z * 7, [gx, gy, s] = P(B.x, B.y), [x, y] = P(B.x, B.y, hm + 0.11), r = Math.max(2.6, 0.11 * PM * s * 2.3);
    g.fillStyle = `rgba(0,0,0,${0.4 - Math.min(0.25, B.z * 0.3)})`; g.beginPath(); g.ellipse(gx + hm * PM * s * 0.12, gy + 1, r * (1 + B.z * 0.4), r * 0.45, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.8; g.stroke();
    const rot = (B.x + B.y) * 60; g.fillStyle = '#222'; g.beginPath(); g.arc(x + Math.cos(rot) * r * 0.35, y + Math.sin(rot) * r * 0.35, r * 0.32, 0, 7); g.fill();
  }

  // ---- placar no canto (como na TV) e radar do campo inteiro
  const sc = E.score, side = n => n === 'h' ? KH : KA, mn = M.done ? (E.pk ? 'PÊN' : 'FIM') : E.half ? 'INT' : `${M.min}'`;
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
  g.textBaseline = 'alphabetic';
  // radar
  const rw = narrow ? Math.min(96, W * 0.26) : Math.min(150, W * 0.16), rh = rw * 68 / 105, rx = W / 2 - rw / 2, ry = H - rh - 5;
  g.fillStyle = 'rgba(10,30,18,.38)'; g.fillRect(rx, ry, rw, rh); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.strokeRect(rx, ry, rw, rh);
  g.beginPath(); g.moveTo(rx + rw / 2, ry); g.lineTo(rx + rw / 2, ry + rh); g.stroke();
  g.strokeRect(rx, ry + rh * by0, rw * bx, rh * (by1 - by0)); g.strokeRect(rx + rw * (1 - bx), ry + rh * by0, rw * bx, rh * (by1 - by0));
  g.strokeStyle = 'rgba(255,224,138,.7)'; g.strokeRect(rx + rw * clamp(cam - half, 0, 1), ry + 1, rw * (Math.min(1, cam + half) - Math.max(0, cam - half)), rh - 2);
  for (const o of Object.values(S.meta)) { if (o.off) continue; const p = S.ps[o.id]; if (!p) continue; const k = side(o.sd); g.fillStyle = k[0]; g.beginPath(); g.arc(rx + rw * clamp(p.x, 0, 1), ry + rh * clamp(p.y, 0, 1), narrow ? 1.7 : 2.3, 0, 7); g.fill(); g.strokeStyle = lum(k[0]) > 150 ? '#333' : '#fff'; g.lineWidth = 0.7; g.stroke(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(rx + rw * clamp(B.x, 0, 1), ry + rh * clamp(B.y, 0, 1), narrow ? 1.8 : 2.2, 0, 7); g.fill(); g.strokeStyle = '#000'; g.stroke();
}
