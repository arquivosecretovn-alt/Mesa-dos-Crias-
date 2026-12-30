// Modo Treinador: o jogo 2D (só o do próprio cria).
// O servidor manda, a cada minuto, quem teve a bola, até onde o ataque chegou e o que aconteceu (chute, gol, bola parada).
// Aqui isso vira futebol: o time com a bola troca passes para frente, os outros fecham o espaço, e só se chuta
// do campo de ataque, sempre na direção do gol adversário. A bola nunca anda sozinha: ou está no pé de alguém, ou num passe/chute.
//
// Coordenadas do campo: x 0..1 no comprimento (o mandante ataca para x = 1), y 0..1 na largura.
// "Quadro do time": cada time vê o campo como se atacasse para a direita (o visitante é espelhado em x e em y).

// posição de cada vaga (na ordem do XI do servidor), no quadro do time, com o time "no meio" (bola no centro)
const XY = {
  '4-3-3': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.43, .7], [.35, .5], [.43, .3], [.64, .84], [.70, .5], [.64, .16]],
  '4-4-2': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.45, .85], [.41, .6], [.41, .4], [.45, .15], [.65, .58], [.69, .42]],
  '4-2-3-1': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.35, .62], [.35, .38], [.58, .82], [.56, .5], [.58, .18], [.71, .5]],
  '4-1-4-1': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.34, .5], [.48, .85], [.46, .62], [.46, .38], [.48, .15], [.69, .5]],
  '3-5-2': [[.04, .5], [.19, .7], [.17, .5], [.19, .3], [.46, .88], [.35, .5], [.53, .62], [.43, .36], [.46, .12], [.65, .58], [.69, .42]],
  '3-4-3': [[.04, .5], [.19, .7], [.17, .5], [.19, .3], [.46, .86], [.42, .6], [.42, .4], [.46, .14], [.64, .82], [.70, .5], [.64, .18]],
  '5-3-2': [[.04, .5], [.30, .88], [.18, .68], [.16, .5], [.18, .32], [.30, .12], [.43, .68], [.36, .5], [.47, .32], [.63, .58], [.67, .42]],
  '5-4-1': [[.04, .5], [.30, .88], [.18, .68], [.16, .5], [.18, .32], [.30, .12], [.46, .84], [.43, .6], [.37, .4], [.46, .16], [.66, .5]]
};
const WIDE = new Set(['LD', 'LE', 'MD', 'ME', 'PD', 'PE']), FWD = new Set(['PD', 'PE', 'SA', 'CA']), BACK = new Set(['ZAG', 'LD', 'LE']);
const SHOTS = ['gol', 'defesa', 'fora', 'trave', 'anul'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// quadro do time <-> campo (a mesma conta nos dois sentidos)
const tf = (home, x, y) => (home ? [x, y] : [1 - x, 1 - y]);
const rand = (a, b) => a + Math.random() * (b - a);
/* ---------- v239: física da bola (altura: 1 = 7 m) ----------
   O lugar de chegada e o tempo de cada passe/chute continuam os mesmos; muda o caminho até lá: a bola perde força no ar e na grama,
   cai pela gravidade de verdade, quica e chega no pé ainda rolando (antes ela parava sozinha em cima de quem recebia). */
const GZ = 1.4; // 9,8 m/s²
const flyE = (st, u) => { // quanto do caminho já andou
  if (st.shot || st.pk) { const a = st.dg || 0; return a > 0.01 ? Math.log(1 + a * u) / Math.log(1 + a) : u; }
  const b = st.pb == null ? 1 : st.pb; return (1 + b) * u - b * u * u; };
const flyZ = (st, u) => { // altura
  const z0 = st.zs || 0, h = st.h || 0, arc = v => { const w = h > 0.4 ? Math.pow(v, 0.86) : v; return 4 * w * (1 - w); };
  if (st.bounce) { if (u < 0.74) { const v = u / 0.74; return z0 * (1 - v) + arc(v) * h; } const v = (u - 0.74) / 0.444; return 4 * v * (1 - v) * Math.min(h * 0.33, 0.17); } // cai na grama e sobe de novo, mais baixo
  if (st.ub) { if (u < st.ub) { const v = u / st.ub; return z0 * (1 - v) + 4 * v * (1 - v) * h; } const v = Math.min(1, (u - st.ub) / (st.ub * 0.6)); return 4 * v * (1 - v) * Math.max(0.014, h * 0.36); } // chute que quica antes do gol
  return Math.max(0, z0 * (1 - u) + arc(u) * h + u * (st.hEnd || 0)); };
const fallZ = (S, B, dt, e = 0.55) => { // bola solta: cai e quica cada vez menos
  if (!(B.z > 0) && !(S.bvz > 0)) { B.z = 0; S.bvz = 0; return; }
  S.bvz = (S.bvz || 0) - GZ * dt; B.z = (B.z || 0) + S.bvz * dt; if (B.z <= 0) { B.z = 0; S.bvz = S.bvz < -0.28 ? -S.bvz * e : 0; } };
function physFly(S, st) { // primeira imagem de cada voo, já com o tempo certo
  const T = Math.max(0.1, (st.t1 - st.t0) / 1000), dm = Math.hypot((st.x1 - st.x0) * 105, (st.y1 - st.y0) * 68);
  if (st.zs == null) st.zs = Math.min(0.35, S.ball.z || 0); // sai da altura em que a bola está
  if (st.shot || st.pk) {
    st.dg = Math.min(0.6, Math.exp(0.016 * dm) - 1);
    if (st.ub) { st.h = GZ / 8 * (T * st.ub) ** 2; st.hEnd = flyZ(st, 1); } else if (!st.kh) st.h = GZ / 8 * T * T;
    if ((st.out === 'fora' || st.pk === 'fora') && (st.hEnd || 0) > 0.35 && Math.abs(st.x1 - st.x0) > 0.01) { const eL = clamp(((st.x1 > st.x0 ? 1 : 0) - st.x0) / (st.x1 - st.x0), 0.2, 1); let u = 1; for (let q = 0.2; q < 1; q += 0.02) if (flyE(st, q) >= eL) { u = q; break; } const zL = flyZ(st, u); if (zL < 0.37) st.hEnd += (0.37 - zL) / u; }
    { const dv = S.dive; if (dv && dv.pl) { dv.pl = 0; if (!dv.no) { const d = st.t0 + T * 1000 * (dv.uC || 1) - dv.tc; dv.tc += d; dv.until += d; } } }
    syncDive(S, st);
  } else st.pb = st.rs ? 1 : (st.h || 0) > 0.3 ? 0.35 : st.toId ? 0.6 : 0.5;
}
/* v239: o goleiro. O motor já decidiu o que acontece; aqui se decide COMO: lê o chute, reage, dá o impulso e chega com as mãos na bola no
   instante em que ela passa por ele. bx/by/bz = ponto do encontro, x/y = onde o corpo vai parar (as mãos chegam antes do corpo), tc = hora do encontro. */
function syncDive(S, st) {
  const dv = S.dive, it = dv && dv.it, P = it && S.ps[dv.id]; if (!P) return; dv.it = null;
  const T = st.t1 - st.t0, mx = (st.x0 + st.x1) / 2 + (st.cx || 0), dir = st.x1 > st.x0 ? 1 : -1, saved = st.out === 'defesa' || st.out === 'reb' || st.pk === 'defesa';
  const at = u => { const e = flyE(st, u), i = 1 - e, y1 = st.y1, yc = (st.y0 + y1) / 2 + (st.cy || 0); return [i * i * st.x0 + 2 * i * e * mx + e * e * st.x1, i * i * st.y0 + 2 * i * e * yc + e * e * y1]; };
  let uC = 1; if (!saved) for (let u = 0.2; u < 1; u += 0.02) if ((at(u)[0] - P.x) * dir >= 0) { uC = u; break; }
  let tc = st.t0 + T * uC; const go = (S.meta[dv.id] || {}).go || 65, lead = it.pre != null ? -it.pre : it.ant ? 50 : clamp(250 - (go - 60) * 2.2, 165, 270) + (it.late || 0);
  const solve = () => { let [bx, by] = at(uC), dm = (by - P.y) * 68; if (it.wrong) dm = (dm < 0 ? 1 : -1) * rand(2.4, 3);
    const am = Math.abs(dm), full = am > 1.25 || !!it.wrong || (it.kd === 'chega' && am > 0.9), hand = full ? 0.8 : am > 0.55 ? 0.42 : 0;
    const mxB = clamp((tc - st.t0 - lead) / 1000 * 5.5, 0.25, 2.8) * (saved ? 1.2 : 1), body = Math.min(mxB, Math.max(0, am - (it.wrong ? 0 : hand) - (it.kd === 'chega' ? it.miss : 0)));
    return { bx, by, dm, am, full, hand, body }; };
  if (it.kd === 'chega') it.miss = rand(0.3, 0.7); let r = solve();
  if (saved && r.am > r.body + r.hand + 0.35) { st.y1 = P.y + Math.sign(r.dm) * (r.body + r.hand + 0.2) / 68; r = solve(); } // à queima-roupa a defesa é no reflexo, perto do corpo
  if (st.out === 'gol' && it.kd === 'chega' && !st.kh) { const sg = Math.sign(st.y1 - P.y) || 1, e = flyE(st, uC), f = 2 * e * (1 - e), nd = 0.95 - r.dm * sg; if (nd > 0 && f > 0.02) { st.cy = (st.cy || 0) + sg * Math.min(0.045, nd / 68 / f); r = solve(); } } // o gol passa ao lado do goleiro, não por dentro dele
  const tj = r.full ? 380 + r.body * 80 : r.am > 0.55 ? 320 : 260, late = (S.lag || 0) > 1.5; let t0 = Math.max(st.t0 + lead, tc - tj); const mn = saved ? 170 : 110; if (tc - t0 < mn) t0 = tc - mn; t0 = Math.max(t0, st.t0 + Math.min(0, lead)); if (it.wrong && it.pre != null) { t0 = st.t0 + lead; tc = t0 + tj; }
  Object.assign(dv, { x: P.x, y: clamp(P.y + (r.dm < 0 ? -1 : 1) * r.body / 68, 0.44, 0.56), z: flyZ(st, uC) > 0.17 ? 0.85 : 0.18, bx: r.bx, by: r.by, bz: flyZ(st, uC), fx: st.x0, fy: st.y0, s: r.dm < 0 ? -1 : 1, full: r.full ? 1 : 0, no: it.wrong ? 1 : 0, uC, t0, tc, until: tc + (r.full ? (late ? 850 : 1250) : it.kd === 'encaixa' ? 520 : late ? 600 : 850), sx: null });
  if (S.chance && S.chance.t0 > st.t0) { S.chance.t0 = tc; S.chance.until = tc + 1300; }
}
/* ---------- v239: corpo dos jogadores ----------
   Só desenho: para onde cada um vira o corpo (abrir para receber, proteger a bola, virar antes de passar, girar na freada), quem está
   encostado em quem, trancos e tropeços. Quem fica com a bola continua vindo dos lances. Ângulos e vetores em metros (x do campo, y do campo). */
const wrA = a => Math.atan2(Math.sin(a), Math.cos(a));
const toM = (P, x, y) => { const dx = (x - P.x) * 105, dy = (y - P.y) * 68, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l, l]; };
const spM = P => Math.hypot((P.vx || 0) * 105, (P.vy || 0) * 68);
const okTo = (S, id, o) => { const m = id && S.meta[id]; return m && !m.off && m.sd === o.sd && id !== o.id && S.ps[id] ? id : null; };
const nextTo = (S, o) => { const q = S.queue[0]; if (!q) return null; if (q.k === 'sh') return tf(o.home, 1, 0.5); const id = okTo(S, q.k === 'pa' ? q.to || q._to || q._hint : q.k === 'cross' ? q.toId : null, o); return id ? [S.ps[id].x, S.ps[id].y] : null; }; // para onde ele joga a seguir
const face = (P, x, y) => { const l = Math.hypot(x, y) || 1; P.bW = 1; P.bX = x / l; P.bY = y / l; };
const hitP = (Q, x, y, now) => { Q.hX = x; Q.hY = y; Q.hT = now; }; // tranco: o tronco balança para esse lado
const faceLim = v => (v < 2.6 ? 9 : clamp(2.6 - (v - 2.6) * 0.8, 0.3, 9)); // correndo, o corpo não vira muito para fora do caminho
function bodyPlan(S, now, car, st, party) {
  const B = S.ball, near = []; for (const o of Object.values(S.meta)) { const P = S.ps[o.id]; if (!P) continue; P.bW = 0; P.cI = null; if (!o.off && o.pos !== 'GOL' && Math.hypot((P.x - B.x) * 105, (P.y - B.y) * 68) < 9) near.push(o); }
  if (S.setp && now < S.setp.until && S.setp.taker && S.ps[S.setp.taker] && S.setp.type !== 'pen' && spM(S.ps[S.setp.taker]) < 1.5) { const T0 = S.ps[S.setp.taker], h = S.setp.side === 'h', g = tf(h, S.setp.type === 'falta' ? 1 : 0.9, 0.5), [x, y] = toM(T0, g[0], g[1]); face(T0, x, y); } // cobrador de frente para a área
  const box = S.setp && now < S.setp.until && S.setp.type === 'esc'; if (party || S.pkm || (st && st.k === 'rest') || (S.setp && now < S.setp.until && !box) || (S.restart && now < S.restart.until) || (S.ko && now < S.ko.until)) return;
  if (!box) {
    const rm = st && st.k === 'fly' && st.toId && !st.shot && !st.pk && !st.rs && st.t1 - now < 950 ? S.meta[st.toId] : null;
    if (rm && !rm.off && rm.pos !== 'GOL') { // abre o corpo: meio de frente para a bola, meio de frente para onde vai jogar
      const R = S.ps[rm.id], [ix, iy] = toM(R, st.x0, st.y0), g = nextTo(S, rm) || tf(rm.home, 1, 0.5), [nx, ny] = toM(R, g[0], g[1]), a = Math.atan2(ix, iy), b = a + clamp(wrA(Math.atan2(nx, ny) - a) * 0.5, -1.05, 1.05); face(R, Math.sin(b), Math.cos(b)); }
    if (car && !car.off && car.pos !== 'GOL' && !(st && st.k === 'fly')) {
      const P = S.ps[car.id], v = spM(P), nt = nextTo(S, car), left = st && isFinite(st.t1) ? st.t1 - now : 999, g = tf(car.home, 1, 0.5), [gx, gy] = toM(P, g[0], g[1]);
      let op = null, od = 99; for (const o of near) if (o.sd !== car.sd) { const d = toM(P, S.ps[o.id].x, S.ps[o.id].y)[2]; if (d < od) { od = d; op = o; } }
      if (S.trn && S.trn.id === car.id && now < S.trn.until && S.ps[S.trn.to]) { const [x, y] = toM(P, S.ps[S.trn.to].x, S.ps[S.trn.to].y); face(P, x, y); } // vira para o companheiro antes de tocar
      else if (nt && left < 700 /* v241: era 520; começa a virar antes porque vira mais devagar */) { const [x, y] = toM(P, nt[0], nt[1]); face(P, x, y); }
      else if (op && od < 2.3 && v < 3.4) { const [ox, oy] = toM(P, S.ps[op.id].x, S.ps[op.id].y); face(P, -ox + gx * 0.35, -oy + gy * 0.35); if (od < 1.9) { P.cI = op.id; S.ps[op.id].cI = car.id; } } // protege: o corpo fica entre o marcador e a bola
      else if (v < 1.2) { const [x, y] = nt ? toM(P, nt[0], nt[1]) : [gx, gy]; face(P, x, y); }
    }
  }
  // ombro a ombro: adversários colados correndo para o mesmo lado (ou disputando lugar no escanteio)
  const C = S.ctP || (S.ctP = {});
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) { const a = near[i], b = near[j]; if (a.sd === b.sd) continue;
    const A = S.ps[a.id], Q = S.ps[b.id], [dx, dy, d] = toM(A, Q.x, Q.y); if (d > 1.35) continue;
    const va = spM(A), vb = spM(Q), par = va > 2 && vb > 2 && (A.vx * Q.vx * 11025 + A.vy * Q.vy * 4624) / (va * vb) > 0.6, pro = A.cI === b.id || Q.cI === a.id; if (!par && !pro && !box) continue;
    A.cI = b.id; Q.cI = a.id; const k = a.id + '|' + b.id, c = C[k] || (C[k] = { t: 0 }); if (now < c.t) continue; c.t = now + rand(420, 760);
    const fa = (a.fo || 65) * rand(0.8, 1.2), fb = (b.fo || 65) * rand(0.8, 1.2), r = clamp(Math.max(fa, fb) / Math.min(fa, fb), 1, 1.6), sg = fa >= fb ? 1 : -1, l = sg > 0 ? b : a, Lp = S.ps[l.id], Wp = S.ps[(sg > 0 ? a : b).id], m = (par ? 1 : 0.55) * (0.6 + (r - 1) * 1.3);
    hitP(Lp, dx * sg * m, dy * sg * m, now); hitP(Wp, -dx * sg * m * 0.35, -dy * sg * m * 0.35, now);
    if (l.id !== S.car && !box && !exactMv(S, l, st)) { Lp.vx += dx * sg * m * 0.5 / 105; Lp.vy += dy * sg * m * 0.5 / 68; if (par && Math.random() < 0.06 * r * r) Lp.tT = now; } } // o mais fraco sai do prumo e às vezes tropeça
}
function headA(P, B, dt) { // para onde o corpo está virado (a bola no pé e o passe usam isto)
  const v = spM(P), mv = Math.atan2(P.vx * 105, P.vy * 68); let w = P.bW ? Math.atan2(P.bX, P.bY) : v > 0.7 ? mv : Math.atan2((B.x - P.x) * 105, (B.y - P.y) * 68); if (P.bW) { const q = faceLim(v); w = mv + clamp(wrA(w - mv), -q, q); }
  if (P.hA == null) P.hA = w; const lm = P.car ? 5.2 : 8; /* v241: com a bola vira mais devagar */ P.hA = wrA(P.hA + clamp(wrA(w - P.hA) * Math.min(1, dt * 9), -lm * dt, lm * dt)); }
/* ---------- v239: pênalti ----------
   O resultado (gol, defesa, trave, fora) já vem pronto do servidor. Quando a bola vai para a marca sai o plano da cobrança: o tipo (forte, no canto, paradinha,
   cavadinha), o lugar exato, a velocidade, e o que o goleiro faz (escolhe um canto antes do chute, ou espera e reage). Goleiro melhor espera mais vezes. */
const footOf = id => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 1000; return h < 780 ? 'R' : 'L'; }; // o mesmo pé que o 3D usa
function penPlan(tk, gk, out, tp, pk, mi) { // mi = 2º tempo: a tela mostra o campo refletido
  if (!['gol', 'defesa', 'trave', 'fora'].includes(out)) return null;
  const R = Math.random, go = (gk && gk.go) || 65, nat = (footOf(tk.id) === 'R' ? -1 : 1) * (mi ? -1 : 1), sg = R() < 0.6 ? nat : -nat; // destro bate mais cruzado
  const st = /^(paradinha|forte|canto)$/.test(tp || '') || (tp === 'panenka' && out === 'gol') ? tp : (u => out === 'gol' && u < ((tk.cm || 62) > 74 ? 0.07 : 0.03) ? 'panenka' : u < 0.18 ? 'paradinha' : u < 0.54 ? 'forte' : 'canto')(R());
  const v = st === 'forte' ? rand(28, 32) : st === 'canto' ? rand(21, 24) : st === 'paradinha' ? rand(18.5, 21.5) : 12.4, T0 = 12.3 / v * 1000, react = clamp(235 - (go - 60) * 1.6, 165, 235);
  const wait = st === 'panenka' ? false : st === 'paradinha' && out === 'gol' ? R() < 0.25 : R() < clamp(0.28 + (go - 65) / 70, 0.12, 0.6), pre = wait ? -react : st === 'paradinha' ? rand(330, 430) : rand(70, 190); // ms antes do chute em que ele se joga (negativo = depois)
  let dy, zm, x, kd = 'chega', wrong = 0, sv = null;
  if (out === 'gol') { x = 1.012; dy = st === 'panenka' ? rand(0, 0.35) : st === 'canto' ? rand(2.5, 3.25) : st === 'forte' ? rand(1.7, 3) : rand(1.8, 3); zm = st === 'panenka' ? 1.25 : st === 'canto' ? (R() < 0.62 ? rand(0.15, 0.55) : rand(1.45, 2.05)) : st === 'forte' ? rand(0.25, 2.1) : rand(0.15, 0.6);
    wrong = st === 'panenka' || (!wait && R() < (st === 'paradinha' ? 0.85 : 0.58)) ? 1 : 0; }
  else if (out === 'defesa') { x = 0.9945; dy = Math.min(Math.min(2.8, (T0 + pre) / 1000 * 6.4) + 0.65, st === 'canto' ? rand(1.6, 2.8) : st === 'forte' ? rand(0.7, 2.3) : rand(0.5, 1.9)); zm = rand(0.2, 1.7); sv = R() < (st === 'forte' ? 0.28 : 0.5) ? 'hold' : R() < 0.25 ? 'two' : 'parry'; kd = sv === 'hold' ? 'segura' : 'palma'; }
  else if (out === 'trave') { x = 0.998; const bar = R() < 0.3; dy = bar ? rand(0.3, 2.6) : 3.66; zm = bar ? 2.52 : rand(0.2, 1.9); wrong = !wait && R() < 0.5 ? 1 : 0; }
  else { x = 1.03; const over = R() < (st === 'forte' ? 0.65 : 0.3); dy = (over ? rand(0.2, 3) : rand(4, 4.8)) / 0.79; zm = over ? rand(3.1, 4.1) : rand(0.2, 1.6); wrong = !wait && R() < 0.5 ? 1 : 0; } // 0,79: a bola ainda anda 3 m depois da linha
  return { id: tk.id, gk: gk ? gk.id : null, pk: pk ? 1 : 0, home: tk.home, st, sg, cross: sg === nat ? 1 : 0, x, y: 0.5 + sg * dy / 68, z: Math.max(0, (zm - 0.15) / 7), T: Math.hypot(12.07, dy) / v * 1000, h: st === 'panenka' ? 0.3 : 0.1, kh: st === 'panenka' ? 1 : 0, cy: st === 'canto' ? -sg * rand(0, 0.012) : 0, kd: wrong ? 'errado' : kd, wrong, pre, sv, fy1: null };
}
const penF = (PL, x, y) => PL.pk ? [x, y] : tf(PL.home, x, y); // na disputa todos batem no mesmo gol
function penSet(S, tk, gk, out, tp, pk) { // na hora em que a bola vai para a marca
  const mi = (S.lastMin || 0) > 45, PL = S.penPl = tk ? penPlan(tk, gk, out, tp, pk, mi) : null, PR = S.penRun; if (!PL || !PR) return;
  Object.assign(PR, { st: PL.st, cross: PL.cross, ft: footOf(tk.id), sd: (footOf(tk.id) === 'R' ? -1 : 1) * (mi ? -1 : 1), run: PL.st === 'paradinha' ? 1900 : 1500 }); // destro vem da esquerda da bola
  const u = Math.random(); if (gk) S.gkPv = { id: gk.id, k: u < 0.28 ? 'grande' : u < 0.56 ? 'danca' : u < 0.7 ? 'aponta' : u < 0.86 ? 'palmas' : 'parado', sd: Math.random() < 0.5 ? -1 : 1, adv: Math.random() < 0.3 ? 1 : 0 };
}
function penPath(PR, tl) { // corrida: metros atrás da bola e para o lado, conforme o tempo que falta
  let dr; if (tl < 0) dr = -0.5 * (1 - Math.exp(tl / 180)); // passa da bola e freia
  else if (PR.st === 'paradinha') dr = tl > 750 ? 4 - 3 * clamp((1900 - tl) / 1150, 0, 1) : tl > 330 ? 1 - 0.18 * (750 - tl) / 420 : 0.82 * tl / 330; // corre, quase para em cima da bola, e bate
  else dr = PR.st === 'canto' ? 3.6 * (1 - clamp((1500 - tl) / 1500, 0, 1)) : 4.6 * (1 - Math.pow(clamp((1500 - tl) / 1500, 0, 1), 1.25));
  return [dr + 0.12, (PR.sd || 1) * (0.18 + 0.3 * Math.max(0, dr))]; }
function penGkT(S, now) { // goleiro na linha: provoca enquanto espera, para e arma o pulo quando o cobrador parte
  const V = S.gkPv, tl = S.penRun ? S.penRun.at - now : 9999, k = V ? V.k : 'parado', env = clamp((tl - 1150) / 350, 0, 1);
  return [0.003 + (V && V.adv && tl < 380 ? 0.0045 * clamp((380 - tl) / 380, 0, 1) : 0), 0.5 + Math.sin(now / (k === 'danca' ? 430 : 640)) * (k === 'danca' ? 0.0105 : 0.0035) * env]; }
function penDive(S, PL, now) { const G = S.ps[PL.gk]; if (G) S.dive = { id: PL.gk, x: G.x, y: G.y, z: 0.3, kd: PL.kd, t0: now + 1e6, until: now + 4000, it: { kd: PL.kd, wrong: PL.wrong, pre: PL.pre } }; }
function penTick(S, now) { // quem escolheu o canto se joga antes do chute
  const PL = S.penPl, PR = S.penRun; if (!PR || PR.id !== PL.id || now > PR.at + 1500 || !((S.setp && S.setp.type === 'pen') || (S.pkm && S.pkm.tk === PL.id))) { S.penPl = null; return; }
  if (PL.dv || !PL.gk || PL.pre <= 0 || now < PR.at - PL.pre) return;
  PL.dv = 1; penDive(S, PL, now); if (!S.dive) return; const [x0, y0] = penF(PL, 0.885, 0.5), [x1, y1] = penF(PL, PL.x, PL.y), v = { k: 'fly', x0, y0, x1, y1, t0: PR.at, t1: PR.at + PL.T, cx: 0, cy: PL.cy * (PL.pk || PL.home ? 1 : -1), h: PL.h, kh: PL.kh, hEnd: PL.z, zs: 0, shot: 1, out: PL.sv ? 'defesa' : 'x' };
  physFly(S, v); S.dive.pl = 1; PL.fy1 = v.y1;
}
// goleiro com a bola nas mãos: só quando ela veio do adversário e ele está na área (bola recuada e tiro de meta são com o pé)
const gkOut = (S, car, m) => ((S.lag || 0) > 3 || Math.random() < 0.35 ? { k: 'pa', side: car.sd, amb: 1, maxX: 0.36, fb: 0.4, nomiss: 1, dur: NAT.pa, m } : { k: 'pa', side: car.sd, want: 0.44 + Math.random() * 0.14, minAdv: 0.18, long: 1, nomiss: 1, dur: 800, m }); /* v239: reposição do goleiro */
function gkHolds(S, car, now) {
  if (S.gkA !== car.id) { S.gkA = car.id; const P = S.ps[car.id], [px, py] = tf(car.home, P.x, P.y);
    S.gkHold = S.touch && S.touch !== car.sd && (S.pkm || (px < 0.155 && Math.abs(py - 0.5) < 0.29)) && !(S.restart && now < S.restart.until) ? { id: car.id, t0: now } : null; }
  return !!(S.gkHold && S.gkHold.id === car.id);
}

export function newPit(key, now) {
  return { key, ps: {}, meta: {}, ball: { x: 0.5, y: 0.5, z: 0 }, car: null, step: null, queue: [], lastMin: -1, cele: null, crowd: [], last: now, flash: 0, runs: {}, pend: [], poss: 'h', setp: null,
    wob: {}, now, ref: { x: 0.45, y: 0.62, vx: 0, vy: 0, ph: 0, face: 1 } };
}

// ---------- forma do time: onde cada um deveria estar agora ----------
const keepXi = (S, sd, xi) => { /* v235 */
  const L = S.xiL || (S.xiL = {}), old = L[sd]; if (!old || !xi || old.length !== xi.length || !xi.some((p, k) => p && old[k] && old[k].id !== p.id)) { L[sd] = xi ? xi.slice() : null; return xi; }
  const nm = new Set(), ids = new Set(); for (const x of S.musts || []) for (const n of [x.n, x.as, x.pa, x.by, x.lanceN]) if (n) nm.add(n);
  for (const q of S.queue) for (const id of [q.shooter, q.to, q.as, q.taker, q.toId, q.ogD, q.reb]) if (id) ids.add(id); if (S.step) for (const id of [S.step.toId, S.step.reb]) if (id) ids.add(id); if (S.car) ids.add(S.car); if (S.kick && S.kick !== S._kl) { S._kp = S._kl; S._kl = S.kick; } if (S._kp && (S.now || 0) - S._kp.t0 < 9000) ids.add(S._kp.id); if (S.setp && S.setp.taker && (S.now || 0) < S.setp.until) ids.add(S.setp.taker); /* v239 */ if (S.kick && (S.now || 0) - S.kick.t0 < 6000) ids.add(S.kick.id); if (S.cele && S.cele.by) nm.add(S.cele.by);
  return (L[sd] = xi.map((p, k) => { const o = old[k]; return p && o && o.id !== p.id && !o.off && S.meta[o.id] && (nm.has(o.n) || ids.has(o.id)) && !xi.some(q => q && q.id === o.id) && !old.some(q => q && q.id === p.id) ? o : p; })); };
export function layout(S, M) {
  const B = S.ball, car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
  const poss0 = car ? car.sd : S.step && S.step.k === 'fly' && S.step.toId && S.meta[S.step.toId] ? S.meta[S.step.toId].sd : S.poss, tnow = S.now || 0;
  if (!S.pv) S.pv = { sd: poss0, cand: null, t: 0 };
  if (poss0 === S.pv.sd) S.pv.cand = null; else if (S.pv.cand !== poss0) { S.pv.cand = poss0; S.pv.t = tnow; } else if (tnow - S.pv.t > 600 || (S.ko && tnow < S.ko.until)) /* v150: quem perdeu a bola reage meio segundo depois */ { S.pv.sd = poss0; S.pv.cand = null; S.calm = { sd: poss0, until: tnow + 1500 }; } /* v180: depois da troca de posse, 1,5 s de transição */
  const poss = S.pv.sd || poss0;
  /* v208: o bloco anda junto — todos os times se guiam por uma "bola de referência" que desliza suave (~0,5 s), não pela bola exata que pula a cada passe */
  { const tR = S.now || 0, rf = S.bref; if (!rf || (S.ko && tR < S.ko.until) || tR - rf.t > 1500) S.bref = { x: B.x, y: B.y, t: tR }; else { const k = 1 - Math.exp(-Math.max(0, tR - rf.t) / 480); rf.x += (B.x - rf.x) * k; rf.y += (B.y - rf.y) * k; rf.t = tR; } }
  const BR = S.bref;
  const meta = {};
  // linha do último defensor de cada time (no quadro do próprio time), para ninguém ficar impedido
  const lastLine = {};
  for (const [sd, xi, form, cxy, csl] of [['h', keepXi(S, 'h', M.hx), M.hf, M.hp, M.hsl], ['a', keepXi(S, 'a', M.ax), M.af, M.ap, M.asl]]) {
    // desenho do técnico (posições livres) quando vier do servidor; senão o da formação
    const home = sd === 'h', P = cxy && cxy.length === 11 ? cxy : XY[form] || XY['4-3-3'], att = poss === sd;
    const [bx, by] = tf(home, BR.x, BR.y); /* v208 */
    const ko = S.ko && (S.now || 0) < S.ko.until ? S.ko : null;
    const fx = P.slice(1).map(q => q[0]), minX = Math.min(...fx), spanX = Math.max(0.2, Math.max(...fx) - minX);
    const ty = (sd === 'h' ? M.hty : M.aty) || {}, gs = gameState(S, M, sd);
    const lineAdj = (ty.l === 'alta' ? 0.09 : ty.l === 'baixa' ? -0.09 : 0) + (ty.s === 'contra' ? -0.05 : ty.s === 'defensivo' ? -0.04 : ty.s === 'ofensivo' ? 0.03 : ty.s === 'posse' ? 0.02 : 0) + 0.075 * gs.psh - 0.085 * gs.ret /* v239 */ + (M.spell && M.spell.k === 'p' ? (M.spell.s === sd ? 0.06 : -0.05) : 0); // v141: 5 minutos de pressão
    const wid = ty.w === 'aberto' ? 1.36 : ty.w === 'fechado' ? 0.94 : 1.15; // largura da instrução bem visível
    xi.forEach((p, k) => {
      if (!p) return;
      const pp = (csl && csl[k]) || p.pp || ({ GOL: 'GOL', DEF: 'ZAG', MEI: 'MC', ATA: 'CA' })[p.pos] || 'MC';
      let [x, y] = P[k] || [0.4, 0.5];
      if (ko) {
        // saída de bola: cada time no seu campo, quem não sai fica fora do círculo central
        if (pp === 'GOL' || k === 0) { x = 0.035; y = 0.5; }
        else {
          x = Math.min(0.455, 0.04 + x * 0.64);
          if (sd !== ko.side && x > 0.37 && Math.abs(y - 0.5) < 0.2) x = 0.37;
        }
      } else if (pp === 'GOL' || k === 0) {
        x = 0.035 + Math.max(0, 0.3 - bx) * 0.05 + clamp((bx - 0.4) * 0.2, 0, 0.1) * (0.6 + ((p.go || p.sw || 60) - 40) / 100); y = 0.5 + (by - 0.5) * 0.25; /* v182: com a bola no campo de ataque o goleiro sai da linha e joga de líbero (até ~11 m; mais quem sai bem do gol) */
        if (p.rl === 'lib' && bx > 0.45) x += Math.min(0.1, (bx - 0.45) * 0.25);
      } else if (att) {
        // com a bola: o time sobe junto com ela, abre o campo e puxa um pouco para o lado da bola; laterais passam do meio quando a bola está lá na frente
        // com a bola: o time se estica (~48 m do último zagueiro ao centroavante) e sobe junto com a bola
        const x0 = x, La = clamp(bx - 0.32 + 0.07 * gs.psh - 0.05 * gs.ret + (ty.s === 'contra' ? -0.03 : 0), 0.14, 0.55); x = La + (x0 - minX) / spanX * (0.46 - 0.03 * gs.ret); y = 0.5 + (y - 0.5) * wid + (by - 0.5) * 0.12;
        x = Math.max(x, 0.12 + (x0 - 0.1) * 0.55); // com a bola lá atrás (goleiro, tiro de meta) o time abre o campo: ninguém fica em cima da linha do gol
        if (bx < 0.2 && WIDE.has(pp)) y = 0.5 + (y - 0.5) * 1.15;
        /* v227: sobe o lateral do lado da bola; o do outro lado fecha por dentro e fica na sobra com os zagueiros (antes subiam os dois e o contra-ataque pegava só a zaga) */
        if ((pp === 'LD' || pp === 'LE') && bx > 0.42) { const nr = clamp(0.5 + Math.sign(y - 0.5) * (by - 0.5) * 3.2, 0, 1), up = clamp((bx - 0.42) / 0.14, 0, 1), hold = (1 - nr) * up * (p.rl === 'lof' ? 0.45 : gs.chase ? 0.6 : 1); x += 0.1 * up * nr * (1 - 0.8 * gs.ret) - 0.1 * hold; y = 0.5 + (y - 0.5) * (1 - 0.32 * hold); }
        // saída de bola: os zagueiros abrem e o volante recua entre eles para receber
        if (bx < 0.32) { if (pp === 'ZAG') y = 0.5 + Math.sign(y - 0.5 || (k % 2 ? 1 : -1)) * Math.max(Math.abs(y - 0.5), 0.2); if (pp === 'VOL') x = Math.min(x, bx + 0.15); }
        // lado oposto: o ponta (ou meia aberto) fica bem aberto esperando a virada; do lado da bola o time se aproxima
        if (Math.abs(by - 0.5) > 0.1) { if (WIDE.has(pp) && (y - 0.5) * (by - 0.5) < 0 && pp !== 'LD' && pp !== 'LE') y = 0.5 + Math.sign(y - 0.5) * 0.43; else if (!WIDE.has(pp)) y += (by - 0.5) * 0.12; }
        if (FWD.has(pp)) x = Math.max(x, Math.min(0.86, bx + 0.08));
        if (BACK.has(pp) && !WIDE.has(pp)) x = Math.min(x, 0.55);
        // função do jogador (estilo FM): cada um ocupa o campo do seu jeito com a bola
        const rl = p.rl, sy = Math.sign(y - 0.5) || 1;
        if (rl === 'lof') { const nr = clamp(0.5 + sy * (by - 0.5) * 3.2, 0, 1); if (bx > 0.38) x += 0.09 * (0.35 + 0.65 * nr) /* v227 */; y = 0.5 + sy * Math.max(Math.abs(y - 0.5), 0.3 + 0.12 * nr); }
        else if (rl === 'ldf') x -= 0.07;
        else if (rl === 'lin') { y = 0.5 + (y - 0.5) * 0.45; x += 0.03; }
        else if (rl === 'reg') { if (bx < 0.5) x = Math.min(x, Math.max(0.12, bx - 0.04)); }
        else if (rl === 'des') x -= 0.03;
        else if (rl === 'box') { if (bx > 0.58) x = Math.max(x, Math.min(0.82, bx + 0.05)); }
        else if (rl === 'arm') x -= 0.04;
        else if (rl === 'som') { if (bx > 0.52) x = Math.max(x, Math.min(0.84, bx + 0.1)); }
        else if (rl === 'minv' || rl === 'pinv') { y = 0.5 + (y - 0.5) * 0.62; x += 0.02; }
        else if (rl === 'pt' || rl === 'ala') y = 0.5 + sy * Math.max(Math.abs(y - 0.5), 0.44);
        else if (rl === 'apl') { x += 0.04; y = 0.5 + (y - 0.5) * 0.78; }
        else if (rl === 'f9') x = Math.min(x, bx + 0.02);
        else if (rl === 'area') { x = Math.max(x, Math.min(0.87, bx + 0.13)); y = 0.5 + (y - 0.5) * 0.5; }
        else if (rl === 'piv') x = Math.max(x, Math.min(0.85, bx + 0.11));
        else if (rl === 'zsai') { if (bx < 0.45) x += 0.03; }
        else if (rl === 'xer') x -= 0.02;
        if (['area', 'piv', 'som', 'box', 'apl', 'lof'].includes(rl)) x = Math.min(x, ((S.offLine && S.offLine[sd]) || 0.9) - 0.008); // sem ficar impedido
      } else {
        // sem a bola: bloco compacto (as linhas ficam ~30% mais juntas), encolhe para o lado da bola e recua
        const late = M.min >= 70 ? Math.min(1, (M.min - 70) / 22) : 0; // cansaço: depois dos 70 o bloco fica mais espaçado
        // sem a bola: bloco de ~33 m que sobe e desce junto; a linha da defesa vai pela bola (e pela linha escolhida na tática)
        const L = clamp(bx - 0.24 + lineAdj, 0.1, 0.46); x = L + (x - minX) / spanX * (0.31 + late * 0.05 - 0.05 * gs.ret);
        // basculação: o time inteiro desliza para o lado da bola; quem está do lado de longe fecha por dentro (ninguém fica lá aberto à toa)
        const far = (y - 0.5) * (by - 0.5) < 0, sh = (by - 0.5) * (0.4 - late * 0.06);
        y = 0.5 + (y - 0.5) * (far ? 0.6 : 0.78) * (1 + late * 0.1) + sh;
        // lateral do lado da bola sai para encostar no ponta quando a bola está aberta na frente dele
        if ((pp === 'LD' || pp === 'LE') && !far && Math.abs(by - 0.5) > 0.28 && bx > 0.3) x = Math.max(x, Math.min(bx - 0.05, x + 0.07));
        if (BACK.has(pp)) x = Math.max(0.08, Math.min(x, bx - 0.02));
        // sem a bola: o destruidor encosta na bola, o homem de área e o pivô ficam lá na frente esperando o contra-ataque, o ponta não volta tanto
        const rl = p.rl;
        if (rl === 'des') { x += (bx - x) * 0.18; y += (by - y) * 0.15; }
        else if (rl === 'area' || rl === 'piv') x += 0.05;
        else if (rl === 'pt' || rl === 'apl') x += 0.03;
        else if (rl === 'lof') x += 0.02;
        else if (rl === 'ldf') x -= 0.02;
        x = Math.max(0.06, x);
      }
      // ninguém fica em fila perfeita: cada jogador tem um jeito próprio de se posicionar que muda devagar
      const id = p.id, w = S.wob[id] || (S.wob[id] = [Math.random() * 6.3, Math.random() * 6.3, rand(0.6, 1.4)]), t = (S.now || 0) / 1000;
      const pq = k > 0 ? clamp(1 + (62 - (p.po || 62)) / 25, 0.6, 1.9) : 1; // v172: Posicionamento — quem se posiciona mal sai mais do lugar
      if (k > 0 && !ko) { x += Math.sin(t * 0.31 * w[2] + w[0]) * 0.018 * pq; y += Math.sin(t * 0.23 * w[2] + w[1]) * 0.03 * pq; }
      const [fx, fy] = tf(home, clamp(x, 0.02, 0.94), clamp(y, 0.05, 0.95));
      meta[id] = { id, n: p.n, num: p.num, pp, rl: p.rl || null, tr: p.tr || [], pos: p.pos, sd, home, off: p.off, fit: p.fit, sp: p.sp || 65, ac: p.ac || p.sp || 65, dr: p.dr || 60, sk: p.sk || 3, wf: p.wf || 3, dc: p.dc || 62, po: p.po || 62, cb: p.cb || 60, ds: p.ds || 60, fo: p.fo || 65, vi: p.vi || 60, pc: p.pc || 62, pl: p.pl || 60, re: p.re || 65, ag: p.ag || 62, cm: p.cm || 62, go: p.go || 60, atk: p.at || 65, dfn: p.de || 65, fresh: M.used && M.used.includes(id) && !((sd === 'h' ? M.hb : M.ab) || []).some(b => b && b.id === id), li: k === 0 ? 0 : BACK.has(pp) ? 1 : FWD.has(pp) ? 3 : 2, hair: S.hairOf(id), bx: fx, by: fy };
      if (!S.ps[id]) S.ps[id] = { x: fx, y: fy, vx: 0, vy: 0, ph: Math.random() * 6 };
    });
    // última linha (o defensor mais recuado, sem o goleiro), no quadro deste time
    const xs = xi.filter((p, k) => p && k > 0 && !p.off && S.ps[p.id]).map(p => tf(home, S.ps[p.id].x, S.ps[p.id].y)[0]);
    lastLine[sd] = xs.length ? Math.min(...xs) : 0.2;
  }
  // quem defende: a linha de 4 recua junto (mesma altura) e cada zagueiro encosta no atacante que entra na zona dele
  if (!(S.ko && (S.now || 0) < S.ko.until)) for (const sd of ['h', 'a']) {
    if (sd === poss) continue;
    const back = Object.values(meta).filter(o => o.sd === sd && !o.off && o.li === 1);
    if (back.length < 2) continue;
    const xs = back.map(o => tf(o.home, o.bx, o.by)[0]), line = xs.reduce((a, b) => a + b, 0) / xs.length;
    const atk = Object.values(meta).filter(o => o.sd !== sd && !o.off && (o.li === 3 || o.pp === 'MEI'));
    // cada zagueiro pega o atacante da zona dele; a linha inteira recua junto até a altura do atacante mais fundo (não só um zagueiro)
    const used = new Set(), plan = [];
    let lineX = line;
    for (const o of back) {
      let [x, y] = tf(o.home, o.bx, o.by); x = line + (x - line) * 0.25;
      let mkY = null;
      if (o.pp === 'ZAG') {
        // marcação por zona com entrega: segue o atacante enquanto ele está na zona dele; quando sai, entrega para o vizinho
        S.zm = S.zm || {};
        let mk = null; const prev = S.zm[o.id], pa = prev && atk.find(a => a.id === prev && !used.has(a.id) && S.ps[a.id]);
        if (pa) { const q = tf(o.home, S.ps[pa.id].x, S.ps[pa.id].y); if (Math.abs(q[1] - y) < 0.23 && q[0] < x + 0.2) mk = [pa, q]; }
        if (!mk) mk = atk.filter(a => !used.has(a.id) && S.ps[a.id]).map(a => [a, tf(o.home, S.ps[a.id].x, S.ps[a.id].y)]).filter(([, q]) => Math.abs(q[1] - y) < 0.17 && q[0] < x + 0.16).sort((a, b) => Math.abs(a[1][1] - y) - Math.abs(b[1][1] - y))[0];
        S.zm[o.id] = mk ? mk[0].id : null;
        if (mk) { if (mk[1][0] < 0.38) o.mk = mk[1][0] < 0.27 ? 2 : 1; used.add(mk[0].id); lineX = Math.min(lineX, mk[1][0] - 0.02); { const q2 = S.ps[mk[0].id]; mkY = tf(o.home, q2.x, q2.y + q2.vy * 0.5)[1]; o.mkx = o.mk === 2 ? tf(o.home, q2.x + q2.vx * 0.4, q2.y)[0] : null; } } // lado do gol do atacante
      }
      plan.push([o, x - line, y, mkY]);
    }
    { /* v239: com a bola longe, atacante parado lá na frente não segura a linha: ela sobe junta e ele que volte para não ficar impedido; quando a bola recua, sobe mais ainda */
      const dh = sd === 'h', [bD] = tf(dh, BR.x, BR.y), away = (B.x - BR.x) * 105 / 0.48 * (dh ? 1 : -1), up = clamp(away / 7, 0, 1); S.lnUp = S.lnUp || {}; S.lnUp[sd] = up;
      if (bD - line > 0.16) lineX = Math.max(lineX, line - 0.045 + 0.04 * up); }
    if (S.stepUp && S.stepUp.side === sd && (S.now || 0) < S.stepUp.until) lineX = Math.min(lineX + 0.05, 0.5); // a bola voltou: a linha sobe junta
    const lagId = S.stepUp && S.stepUp.side === sd && (S.now || 0) < S.stepUp.until ? S.stepUp.lag : null;
    for (const [o, dxl, y0, mkY] of plan) {
      const pe = (o.po || 62) < 60 && S.wob && S.wob[o.id] && Math.sin((S.now || 0) / 1000 * 0.15 + S.wob[o.id][0] * 3) > 1 - (60 - (o.po || 62)) / 60 ? 0.03 : 0; /* v182: zagueiro com Posicionamento baixo às vezes fica 3 m atrás da linha (dá condição ao atacante) */
      const x = (o.id === lagId ? lineX - 0.05 : lineX) + dxl - pe, y = mkY != null ? y0 + (mkY - y0) * (o.mk === 2 ? 0.9 : 0.6) : y0; // v143: quem não subiu fica para trás
      const xs = o.mkx != null && !pe ? x + clamp(o.mkx - 0.018 - x, 0, 0.05) * 0.85 : x; /* v227: perto da área o zagueiro sai até ~4 m da linha para encostar em quem recebe na frente dele */
      const [fx, fy] = tf(o.home, clamp(xs, 0.05, 0.9), clamp(y, 0.05, 0.95)); o.bx = fx; o.by = fy;
    }
  }
  S.offLine = { h: 1 - lastLine.a, a: 1 - lastLine.h };
  /* v226: perto da própria área todo atacante tem dono — laterais e meias livres pegam quem está solto e ficam entre ele e o gol (o dono só troca quando o atacante sai de perto) */
  if (!(S.ko && tnow < S.ko.until) && !(S.setp && tnow < S.setp.until)) {
    const dsd = poss === 'h' ? 'a' : 'h', dh = dsd === 'h', [bdx, bdy] = tf(dh, BR.x, BR.y), mm = S.mm && S.mm.sd === dsd ? S.mm : (S.mm = { sd: dsd, of: {} });
    if (bdx < 0.58) {
      /* v227: o perigo primeiro — quem está mais perto do gol e mais no meio é marcado antes; o marcador acompanha para onde o atacante está indo; volante e zagueiro sobrando também pegam */
      const fr = o => { const q = S.ps[o.id], [x, y] = tf(dh, q.x + q.vx * 0.55, q.y + q.vy * 0.55); return [x, y]; }, gd = q => Math.hypot(q[0] * 105, (q[1] - 0.5) * 68), zmO = {};
      for (const [z, a] of Object.entries(S.zm || {})) if (a && meta[z] && meta[z].sd === dsd && S.ps[a] && Math.hypot((meta[z].bx - S.ps[a].x) * 105, (meta[z].by - S.ps[a].y) * 68) < 5) zmO[a] = z;
      const at = Object.values(meta).filter(o => o.sd === poss && !o.off && o.pos !== 'GOL' && S.ps[o.id] && !(car && o.id === car.id) && !zmO[o.id]).map(o => [o, fr(o)]).filter(([, q]) => q[0] < 0.42).sort((a, b) => gd(a[1]) - gd(b[1]));
      const busy = new Set(Object.values(zmO)), free = Object.values(meta).filter(o => o.sd === dsd && !o.off && S.ps[o.id] && !busy.has(o.id) && (o.li === 2 || o.li === 1)), nx = {};
      for (const [a, q] of at) {
        const hot = gd(q) < 30 && Math.abs(q[1] - 0.5) < 0.3, lim = hot ? 21 : 13;
        const cs = free.filter(o => !nx[o.id] && !(o.pp === 'ZAG' && !hot)).map(o => { const [x, y] = tf(dh, o.bx, o.by), p = tf(dh, S.ps[o.id].x, S.ps[o.id].y); return [o, (Math.hypot((x - q[0]) * 105, (y - q[1]) * 68) + Math.hypot((p[0] - q[0]) * 105, (p[1] - q[1]) * 68)) / 2 - (mm.of[o.id] === a.id ? 5 : 0) + (o.li === 1 && q[0] > x + 0.09 ? 6 : 0), x, y]; }).filter(c => c[1] < lim).sort((u, v) => u[1] - v[1])[0];
        if (!cs) continue; const [o, , x, y] = cs; nx[o.id] = a.id;
        const gx = 0 - q[0], gy = (0.5 - q[1]), gl = Math.hypot(gx * 105, gy * 68) || 1, mx = q[0] + gx / gl * 1.7, my = q[1] + gy / gl * 1.7, k = (hot ? 0.95 : o.li === 1 ? 0.6 : clamp(1.02 - q[0] * 1.0, 0.6, 0.92)) * (!hot && Math.abs(q[1] - bdy) > 0.4 && q[0] > 0.13 ? 0.45 : 1) /* v239 */; o.mk = hot ? 2 : 1;
        const [fx, fy] = tf(dh, clamp(o.li === 1 ? x + (Math.max(x, Math.min(mx, x + 0.05)) - x) * (hot ? 0.8 : 0) : x + (mx - x) * k, 0.04, 0.9), clamp(y + (my - y) * k, 0.05, 0.95)); o.bx = fx; o.by = fy; // quem é da linha marca de lado, sem afundar e dar condição
      }
      mm.of = nx;
    } else mm.of = {};
  }
  // v160: quem ataca sem a bola se desmarca (sai de perto do marcador) e não fica colado no companheiro: abre linha de passe
  if (!(S.ko && (S.now || 0) < S.ko.until) && car) {
    const mine = Object.values(meta).filter(o => o.sd === poss && !o.off && o.pos !== 'GOL' && o.id !== car.id && !S.runs[o.id]), opp = Object.values(meta).filter(o => o.sd !== poss && !o.off && S.ps[o.id]);
    for (const o of mine) {
      let mx = 0, my = 0; const Px = o.bx, Py = o.by;
      for (const q of opp) { const R = S.ps[q.id], dx = (Px - R.x) * 105, dy = (Py - R.y) * 68, dd = Math.hypot(dx, dy); if (dd < 7 && dd > 0.01) { const f = (7 - dd) / 7; mx += dx / dd * f; my += dy / dd * f; } }
      for (const q of mine) { if (q === o) continue; const dx = (Px - q.bx) * 105, dy = (Py - q.by) * 68, dd = Math.hypot(dx, dy); if (dd < 8 && dd > 0.01) { const f = (8 - dd) / 8 * 0.8; mx += dx / dd * f; my += dy / dd * f; } }
      const ml = Math.hypot(mx, my); if (ml < 0.05) continue; const k2 = Math.min(4.5, ml * 3.2) / ml; // até ~4,5 m
      o.bx = clamp(Px + mx * k2 / 105 * 0.6, 0.02, 0.98); o.by = clamp(Py + my * k2 / 68, 0.04, 0.96); // mais para o lado do que para trás/frente
    }
  }
  // impedimento: quem ataca não passa da linha do último defensor (a não ser que a bola já esteja além dela)
  for (const o of Object.values(meta)) {
    if (o.sd !== poss || o.pos === 'GOL' || (S.ko && (S.now || 0) < S.ko.until)) continue;
    const [x, y] = tf(o.home, o.bx, o.by), [bx] = tf(o.home, B.x, B.y);
    const line = Math.max(1 - lastLine[o.sd === 'h' ? 'a' : 'h'], bx) + 0.01;
    if (x > line) { const [fx] = tf(o.home, line, y); o.bx = fx; }
  }
  S.meta = meta;
  return poss0; // a posse de verdade (o atraso de reação é só no desenho do bloco)
}

// ---------- escolhe para quem passar ----------
// companheiro livre, de preferência mais à frente e perto da zona que o ataque precisa alcançar
function pickMate(S, fromId, wantX, opts = {}) {
  const me = S.meta[fromId]; if (!me) return null;
  const P = S.ps[fromId], [px] = tf(me.home, P.x, P.y);
  const opp = Object.values(S.meta).filter(o => o.sd !== me.sd && !o.off);
  const pressed = Math.min(1, ...opp.map(o => Math.hypot(S.ps[o.id].x - P.x, S.ps[o.id].y - P.y))) < 0.04;
  const fwdB = opts.fb != null ? opts.fb : S.fwdNext === me.sd ? 1.8 : opts.amb ? 1.1 : 0.8;
  let best = null, bs = -1e9;
  for (const o of Object.values(S.meta)) {
    if (o.sd !== me.sd || o.id === fromId || o.off || (o.pos === 'GOL' && !opts.gk)) continue;
    const Q = S.ps[o.id], d = Math.hypot(Q.x - P.x, Q.y - P.y), dm = Math.hypot((Q.x - P.x) * 105, (Q.y - P.y) * 68);
    if (dm < 5 || d > (opts.maxLen || (opts.long || opts.far ? 0.62 : opts.amb ? 0.36 : 0.4))) continue;
    const [qx] = tf(me.home, Q.x, Q.y), adv = qx - px;
    if (adv < (opts.minAdv != null ? opts.minAdv : pressed || !opts.amb ? -0.18 : -0.11)) continue; // v160: sem pressão, nada de recuar 12 m+ à toa
    if (opts.maxX != null && qx > opts.maxX) continue; // jogo corrido: ninguém recebe dentro da área sem chute marcado
    if (qx > 0.5 && qx > px && S.offLine && qx > S.offLine[me.sd] + 0.004) continue; // impedido
    // quão livre ele está e se a linha do passe está limpa (ninguém no meio do caminho) — v160: em metros, com a linha suja pesando bem mais
    const mark = Math.min(1, ...opp.map(x => Math.hypot(S.ps[x.id].x - Q.x, S.ps[x.id].y - Q.y)));
    let lane = 1, laneM = 99; for (const x of opp) { const R0 = S.ps[x.id]; for (let t = 0.15; t <= 0.85; t += 0.1) { const ex = P.x + (Q.x - P.x) * t - R0.x, ey = P.y + (Q.y - P.y) * t - R0.y; lane = Math.min(lane, Math.hypot(ex, ey)); laneM = Math.min(laneM, Math.hypot(ex * 105, ey * 68)); } }
    const markM = Math.min(...opp.map(x => Math.hypot((S.ps[x.id].x - Q.x) * 105, (S.ps[x.id].y - Q.y) * 68)));
    // espaço para girar: adversário na frente dele (no sentido do ataque) e perto
    let front = 99; for (const x of opp) { const [ox, oy] = tf(me.home, S.ps[x.id].x, S.ps[x.id].y); if (ox > qx - 0.01) front = Math.min(front, Math.hypot((ox - qx) * 105, (oy - tf(me.home, Q.x, Q.y)[1]) * 68)); }
    // linhas quebradas: adversários (sem o goleiro) entre quem passa e quem recebe, no comprimento
    let brk = 0; if (adv > 0.04 && laneM > 2.5) for (const x of opp) { if (x.pos === 'GOL') continue; const [ox] = tf(me.home, S.ps[x.id].x, S.ps[x.id].y); if (ox > px + 0.015 && ox < qx - 0.015) brk++; }
    let sc = Math.min(markM, 9) * 0.07 + Math.min(laneM, 5) * 0.16 - (laneM < 1.8 ? 2.2 : laneM < 3 ? 0.8 : 0) - (markM < 2.5 ? 1 : 0) + (front > 7 ? 0.25 : front < 3 ? -0.3 : 0) - (opts.long || opts.far ? Math.abs(d - 0.18) * 1.4 : Math.abs(dm - 13) / 36) /* v226: em metros e preferindo o passe de ~14 m (antes a média passava de 25 m) */ - (o.id === S.pFrom && !opts.far ? (pressed ? 0.6 : 1.2) * (S.rap ? 1.6 : 1) : 0) /* v226: sem pingue-pongue entre os mesmos dois */
      + Math.max(-0.12, Math.min(adv, 0.25)) * 2.2 * fwdB - (adv < -0.04 && !pressed ? 0.45 + Math.min(0.2, -adv) * 2.5 : 0) + Math.min(brk, 3) * 0.17 * Math.min(fwdB, 1.6);
    void mark; void lane;
    if (wantX != null) sc -= Math.abs(qx - wantX) * 1.6;
    if (opts.fwd && FWD.has(o.pp)) sc += 0.2;
    if (opts.far) sc += Math.abs(Q.y - P.y) * 3;
    sc += Math.random() * 0.2 * clamp(1.6 - ((S.meta[fromId] && S.meta[fromId].dc) || 62) / 80, 0.55, 1.4); // v172: Decisão do passador
    if (sc > bs) { bs = sc; best = o.id; }
  }
  return best;
}
const other = sd => (sd === 'h' ? 'a' : 'h');
// placar que o desenho já mostrou (sem os gols que ainda vão ser encenados)
const visScore = (S, M) => { const pend = S.pend || []; return [M.gh - pend.filter(p => p.s === 'h').length, M.ga - pend.filter(p => p.s === 'a').length]; };
// como o placar e o relógio mexem no time: perdendo no fim sobe e se lança; ganhando por 1 no fim recua, segura a bola e faz cera
function gameState(S, M, sd) { const [h, a] = visScore(S, M), diff = sd === 'h' ? h - a : a - h; const mn = Math.min(M.min, (S.ck != null ? S.ck : M.min) + 1);
  return { chase: diff < 0 && M.min >= 70, hold: diff === 1 && M.min >= 78, diff, /* v239: aos poucos — ret: ganhando, o time vai recuando a partir dos 64'; psh: perdendo, vai se lançando a partir dos 60' */
    ret: diff > 0 ? clamp((mn - 64) / 20, 0, 1) * (diff === 1 ? 1 : 0.65) : 0, psh: diff < 0 ? clamp((mn - 60) / 20, 0, 1) * (diff > -4 ? 1 : 0.35) : 0 }; }
// troca de posse: quem perdeu recompõe (os 2 mais perto pressionam), quem ganhou solta os mais rápidos lá na frente
function turnover(S, loser, now) {
  if (!loser) return; const win = other(loser);
  { const B = S.ball, zg = Object.values(S.meta).filter(o => o.sd === loser && !o.off && o.pp === 'ZAG').sort((a, b) => dist(S.ps[a.id], B) - dist(S.ps[b.id], B))[0];
    if (zg) gest(S, zg.id, 'side', S.ps[zg.id].y > B.y ? -1 : 1, now, 900); } // v142: o zagueiro aponta a marcação
  S.turn = { side: loser, until: now + 3600 }; /* v182: recomposição mais longa */
  const off = (S.offLine && S.offLine[win]) || 0.85;
  { /* v178: transição de verdade — os 2 companheiros mais perto de quem roubou se oferecem logo ao lado (um de cada lado) e a bola não precisa atravessar o campo */
    const B = S.ball, hy = B.y, sup = Object.values(S.meta).filter(o => o.sd === win && !o.off && o.pos !== 'GOL' && o.id !== S.car).sort((a, b) => dist(S.ps[a.id], B) - dist(S.ps[b.id], B)).slice(0, 2);
    sup.forEach((o, i) => { if (dist(S.ps[o.id], B) > 0.3) return; const dr = win === 'h' ? 1 : -1; S.runs[o.id] = { x: clamp(B.x + dr * 0.05, 0.04, 0.96), y: clamp(hy + (i ? 0.1 : -0.1) * (hy < 0.5 ? 1 : -1) * (i ? -1 : 1), 0.06, 0.94), until: now + 1500 }; }); }
  Object.values(S.meta).filter(o => o.sd === win && !o.off && (FWD.has(o.pp) || o.pp === 'MEI') && o.id !== S.car).sort((a, b) => (b.sp || 65) - (a.sp || 65)).slice(0, 2).forEach(o => {
    const P = S.ps[o.id], [x, y] = tf(o.home, P.x, P.y); if (x < 0.3) return;
    const [rx, ry] = tf(o.home, Math.min(x + 0.17, off - 0.01, 0.8), clamp(y + (0.5 - y) * 0.25, 0.08, 0.92)); S.runs[o.id] = { x: rx, y: ry, until: now + 1700 };
  });
}
// bola saiu: lateral para quem não tocou por último; pela linha de fundo, tiro de meta ou escanteio
// v167: escanteio só quando a bola bate em quem defende — a bola vai até o zagueiro (ou o goleiro) mais perto do caminho
// e dele sai pela linha de fundo. side = quem ataca (vai cobrar). nors: a cobrança já está na fila (não cria outra).
function ckDefl(S, now, side, lab, nors, m) {
  const B = S.ball, home = side === 'h', def = other(side), [bx, by] = tf(home, B.x, B.y);
  if (bx < 0.45) return false; // do próprio campo, nunca
  { const c0 = S.car && S.meta[S.car]; if (!c0 || c0.sd !== side || bx < 0.6) return false; } /* v197: só com o atacante dominando a bola no campo de ataque (antes a bola solta voava sozinha até um zagueiro e saía pela linha de fundo) */
  const [px, py] = tf(home, Math.max(bx + 0.08, 0.88), clamp(0.5 + (by - 0.5) * 0.5, 0.3, 0.7));
  const mid = { x: B.x + (px - B.x) * 0.6, y: B.y + (py - B.y) * 0.6 };
  const cands = Object.values(S.meta).filter(o => o.sd === def && !o.off && tf(home, S.ps[o.id].x, S.ps[o.id].y)[0] > Math.max(0.6, bx - 0.05));
  const near = cands.filter(o => Math.hypot((S.ps[o.id].x - B.x) * 105, (S.ps[o.id].y - B.y) * 68) < 16); /* v197: o desvio é de quem está perto do lance (até 16 m) */
  const dz = near.sort((a, b) => dist(S.ps[a.id], mid) - dist(S.ps[b.id], mid))[0]; if (!dz) return false;
  const Q = S.ps[dz.id], car = S.car && S.meta[S.car], d = Math.hypot((Q.x - B.x) * 105, (Q.y - B.y) * 68);
  const fQ = Math.min(0.15, 0.7 / Math.max(1, d)), x1 = Q.x + (B.x - Q.x) * fQ, y1 = Q.y + (B.y - Q.y) * fQ, /* a bola chega no corpo do zagueiro (até ~0,7 m) */ hi = lab === 'cort' || d > 22;
  if (car) S.kick = { id: car.id, t0: now, shot: false, h: hi ? 0.4 : 0.05, long: d > 22 };
  if (dz.pos !== 'GOL' && !hi) S.slide = { id: dz.id, until: now + 800 };
  S.step = { k: 'fly', x0: B.x, y0: B.y, x1, y1, t0: now, t1: now + clamp(d * 26, 240, 900), cx: 0, cy: 0, h: hi ? clamp(d / 60, 0.3, 0.8) : 0.06, toId: null, blkd: { id: dz.id, ck: 1, side, lab: lab || (dz.pos === 'GOL' ? 'esp' : 'bloq'), nors: nors ? 1 : 0, head: hi && dz.pos !== 'GOL' }, m };
  S.runs[dz.id] = { x: x1, y: y1, until: S.step.t1 + 250 }; /* v197: o zagueiro vai até onde a bola bate nele (antes a bola desviava longe dele) */
  if (car) S.touch = car.sd; S.car = null; S.ckDf = now; if (!nors) ckGo(S, side, now); return true;
}
const ckGo = (S, side, now) => { if (!S.M) return; const h = side === 'h', nxS = S.queue.find(q => q.k === 'set' && q.type === 'esc' && q.side === side), nxC = (S.musts || []).slice(0, 2).find(x => x.sk === 'esc' && x.side === side), cy = S.ball.y < 0.5 ? 0.03 : 0.97, cxA = h ? 0.975 : 0.025;
  const id0 = (nxS && nxS.taker) || (nxC && byName(S, side, nxC.lanceN)) || ((h ? S.M.hty : S.M.aty) || {}).ckT, ok = id0 && S.meta[id0] && !S.meta[id0].off && S.ps[id0] ? id0 : (Object.values(S.meta).filter(o => o.sd === side && !o.off && o.pos !== 'GOL' && o.id !== S.car).sort((a, b) => dist(S.ps[a.id], { x: cxA, y: cy }) - dist(S.ps[b.id], { x: cxA, y: cy }))[0] || {}).id;
  if (ok) S.runs[ok] = { x: cxA, y: cy, until: now + 3800 }; }; /* v235 */
function outRestart(S, now) {
  const B = S.ball, T = S.touch || S.poss || 'h', F = S.step && S.step.k === 'fly' ? S.step : null;
  S.step = null; S.car = null; S.dive = null; S.runs = {};
  S.queue = S.queue.filter(q => ['atk', 'sh', 'set', 'cross', 'run', 'reset', 'ko', 'xout'].includes(q.k));
  let rs;
  if (B.x >= -0.002 && B.x <= 1.002) rs = { k: 'rs', type: 'lat', side: other(T), x: clamp(B.x, 0.03, 0.97), y: B.y < 0.5 ? 0.004 : 0.996 };
  else { const def = B.x > 1 ? 'a' : 'h', far = F && Math.abs(F.x0 - (B.x > 1 ? 1 : 0)) > 0.45; /* bola que veio de antes do meio-campo: nunca vira escanteio */ rs = T === def && !far && F && F.ob === 'esc' ? { k: 'rs', type: 'esc', why: 'out', side: other(def), x: B.x > 1 ? 0.995 : 0.005, y: B.y < 0.5 ? 0.012 : 0.988 } : { k: 'rs', type: 'tm', side: def }; }
  S.queue.unshift(rs);
}
// quem precisa chegar exato (não faz curva aberta): quem vai receber, quem dá o bote, o goleiro
const exactMv = (S, o, st) => o.pos === 'GOL' || (st && ((st.k === 'fly' && st.toId === o.id) || (st.k === 'tk' && st.tk === o.id))) || (S.ko && S.ko.snap);
const hashS = id => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 1023; return h & 1; }; // cada um gira sempre para o seu lado preferido
const nearest = (S, side, pt, skip) => Object.values(S.meta).filter(o => o.sd === side && !o.off && o.pos !== 'GOL' && o.id !== skip)
  .sort((a, b) => dist(S.ps[a.id], pt) - dist(S.ps[b.id], pt))[0];

/* ---------- v239: velocidade Rápido ----------
   O relógio corre a ~1,3 s por minuto e um lance inteiro leva ~8 s, então não cabe tudo. Antes o campo tentava mostrar quase tudo, encurtava as
   jogadas e ficava uns 8 minutos atrás. Agora ele escolhe: gol, pênalti e expulsão sempre; do resto, só o melhor lance que ainda dá para começar
   sem se atrasar. O que é escolhido aparece inteiro; o que não é fica no texto, na hora certa. Quem decide os lances continua sendo o motor. */
const rapVal = (S, x) => x.key || x.sk === 'pen' || (x.k === 'card' && x.card === 'r') ? 99 : x.k === 'ckx' ? (S.pendCk && S.pendCk.side === x.side ? 8 : 1)
  : x.k === 'shot' ? (x.t === 'anul' ? 9 : x.t === 'trave' ? 8 : x.t === 'defesa' ? (x.z === 'longe' && !x.sk ? 5 : 7) : x.sk ? 5.5 : x.z === 'longe' ? 2.5 : x.z === 'contra' ? 5 : 4)
  : x.k === 'inj' ? 4 : x.k === 'card' ? (x.tat ? 3 : 2) : 1;
const rapMs = x => (x.k === 'shot' ? (x.sk === 'pen' ? 17000 : x.sk ? 11000 : x.z === 'longe' ? 7000 : 8500) : x.k === 'card' ? 5500 : x.k === 'inj' ? 6000 : 4500);
function pickRap(S, now) {
  const W = S.musts; if (!W || !W.length) return;
  const busy = S._mk ? Math.max(500, (S._mkN || 7000) - (now - S._mk.t)) : 0, big = W.filter(x => rapVal(S, x) >= 99); let best = null, bv = 0;
  if (!big.length) for (const x of W) { const v = rapVal(S, x), late = now - (x.at != null ? x.at : now) + busy; if (v > bv && late <= (v >= 5 ? 8200 : v >= 4 ? 2600 : 1500)) { bv = v; best = x; } }
  S.dropN = (S.dropN || 0) + W.length - big.length - (best ? 1 : 0); S.musts = W.filter(x => x === best || big.includes(x));
}

// ---------- o minuto vira compromissos ----------
// O motor decide o que acontece em cada minuto (chute, gol, escanteio, cartão). O desenho não tenta mais encenar
// o minuto inteiro em 1 segundo: ele joga sem parar, no ritmo de futebol, e cada compromisso do motor entra na fila
// e é encenado assim que dá (o placar, o texto e as estatísticas esperam o desenho).
export function planMinute(S, M, budget) {
  if (!S.musts) S.musts = [];
  S.tick = budget || 920; S.M = M;
  S.nom = S.nom ? S.nom + (clamp(S.tick / 0.92, S.nom * 0.6, S.nom * 1.6) - S.nom) * 0.06 : Math.max(900, S.tick / 0.92); /* v227: duração média do minuto (o relógio agora é elástico) */
  if (M.play && M.play.m === M.min && M.play.seq && M.play.seq.length) { (S.plays || (S.plays = {}))[M.min] = M.play; for (const k in S.plays) if (+k < M.min - 10) delete S.plays[k]; } // v165 (4b): a jogada que o motor montou
  { const mt = S.mAt || (S.mAt = {}); mt[M.min] = S.now || 0; for (const k in mt) if (+k < M.min - 16) delete mt[k]; }
  let shot = M.ev.filter(e => e.m === M.min && SHOTS.includes(e.t)).pop();
  // o 2D só encena lance claro (dentro da área, contra-ataque, bola parada); chute de longe que não entrou fica só no texto
  if (shot && !shot.k && shot.z === 'longe' && shot.t !== 'gol' && (M.min < 2 || S.musts.length || (S.lag || 0) > (shot.t === 'fora' ? 0.8 : 1.6))) shot = null; /* v235: com o campo livre, o chute de longe também aparece */
  const side = shot ? shot.s : null;
  const ckEv = M.ev.filter(e => e.m === M.min && e.t === 'ck').pop();
  const cardEv = M.ev.filter(e => e.m === M.min && (e.t === 'amar' || e.t === 'verm')).pop();
  const add = x => { x.m = M.min; x.at = S.now || 0; S.musts.push(x); };
  for (const e of M.ev) if (e.m === M.min && e.t === 'lesao') add({ k: 'inj', side: e.s, n: e.n }); // v168: a lesão aparece no campo (dividida e jogador no chão)
  // escanteio do minuto anterior: se o motor não fez dele um cabeceio agora, a bola é cruzada e a zaga afasta (ou o goleiro sai)
  if (S.ckOpen && S.ckOpen.m < M.min) { const sd = S.ckOpen.side; S.ckOpen = null; if (!(shot && shot.k === 'esc' && shot.s === sd)) add({ k: 'ckx', side: sd }); }
  if (cardEv && !(shot && shot.s === cardEv.s)) add({ k: 'card', side: cardEv.s, n: cardEv.n, card: cardEv.t === 'verm' ? 'r' : 'y', tat: cardEv.tat ? 1 : 0 });
  // a torcida empurra: mandante empatando ou perdendo na reta final (uma vez por jogo)
  if (!M.neutral && M.min >= 78 && M.gh <= M.ga && !S.crowd && !(S.label && S.label.until > Date.now())) { S.crowd = 1; S.label = { t: 'crowd', n: '', until: Date.now() + 1800 }; }
  if (shot) {
    const lance = M.ev.filter(e => e.m === M.min && e.t === 'lance' && e.k === shot.k).pop();
    add({ k: 'shot', tp: shot.tp || null, side, t: shot.t, sk: shot.k || null, z: shot.z || 'area', n: shot.n, as: shot.as || null, lanceN: lance ? lance.n : null, rt: (lance && lance.rt) || null, vr: lance && lance.var ? 1 : 0, b: shot.b ? 1 : 0, og: shot.og || null, sd: shot.sd || null, pa: shot.pa || null, hd: shot.hd || 0, ogl: shot.ogl ? 1 : 0, by: shot.by || null, key: shot.t === 'gol' ? goalKey(shot) : null, ck: ckEv && ckEv.s === side && shot.k !== 'pen' ? 1 : 0 });
  }
  if (ckEv && (!shot || ckEv.s !== side || !['defesa', 'fora'].includes(shot.t))) add({ k: 'xout', side: ckEv.s });
  if (ckEv) S.ckOpen = { side: ckEv.s, m: M.min };
  if (S.rap) pickRap(S, S.now || 0); /* v239 */
  { const f = S.musts[0]; if (f && S.queue.length && S.queue.every(q => q.am)) { const own = S.meta[S.car] ? S.meta[S.car].sd : S.poss, tk = S.queue.find(q => q.k === 'tk'), want = f.k === 'card' || f.k === 'inj' ? other(f.side) : f.side; S.queue = tk && own !== want ? [tk] : []; } } /* v227: a troca de passes cede a vez */
  // segurança (aba em segundo plano, celular travado): o que ficou muito para trás e não é gol vira só texto
  const n0 = S.musts.length;
  S.musts = S.musts.filter(x => x.key || x.sk === 'pen' || ageOf(S, x) <= AGE_MAX); /* v235: era 6 */
  S.dropN = (S.dropN || 0) + n0 - S.musts.length;
}
// v227: há quantos minutos (de duração média) o lance está esperando
const AGE_MAX = 10;
export const END_WAIT = { half: [3000, 17000, 20000, 26000], fim: [3000, 13000, 19000, 26000] }; /* v235: quanto o campo espera (ms) no intervalo e no fim: nada importante / lance / gol / pênalti */
const ageOf = (S, x) => (x.at == null || !S.nom ? 0 : Math.floor(Math.max(0, (S.now || 0) - x.at) / S.nom));
// fim do 1º tempo / volta do intervalo: zera o que estava pendente do tempo anterior
// v227: depois do replay a transmissão já volta com os times prontos para a saída (a caminhada de volta acontece "atrás" do replay)
export function afterReplay(S) {
  const now = S.now || 0, q = (S.queue || []).find(x => x.k === 'ko'), rs = (S.queue || []).find(x => x.k === 'reset');
  if (!q || !(S.koW || rs) || S.car) return false;
  S.queue = S.queue.filter(x => x !== rs); S.runs = {}; S.setp = null; S.dive = null; S.pendCk = null; S.ckOpen = null; S.restart = null; S.koW = true;
  for (const o of Object.values(S.meta)) { const P = S.ps[o.id]; if (P) { P.x = o.bx; P.y = o.by; P.vx = P.vy = 0; } }
  const [a, mate] = koPair(S, q.side), dir = q.side === 'h' ? 1 : -1; if (a) { S.ps[a.id].x = 0.5 - dir * 0.008; S.ps[a.id].y = 0.5; } if (mate) { S.ps[mate.id].x = 0.5 - dir * 0.01; S.ps[mate.id].y = 0.535; }
  const B = S.ball; B.x = 0.5; B.y = 0.5; B.z = 0; S.ko = { side: q.side, until: now + 1500 }; S.step = { k: 'wait', t0: now, t1: now + 500 }; return true;
}
// v227: quem dá a saída e quem encosta para receber
function koPair(S, side) {
  const l = Object.values(S.meta).filter(o => o.sd === side && !o.off && o.pos !== 'GOL'), a = l.slice().sort((x, y) => (FWD.has(y.pp) - FWD.has(x.pp)) || Math.abs(x.by - 0.5) - Math.abs(y.by - 0.5))[0];
  return [a, l.filter(o => a && o.id !== a.id).sort((x, y) => dist(S.ps[x.id], { x: 0.5, y: 0.5 }) - dist(S.ps[y.id], { x: 0.5, y: 0.5 }))[0]];
}
export function endPending(S) { // v227: 2 = gol esperando, 1 = lance importante, 0 = nada que valha a espera
  const all = [S.step, ...(S.queue || []), ...(S.musts || [])].filter(Boolean); if (all.some(x => x.sk === 'pen' || x.setp === 'pen' || x.type === 'pen' || x.pre === 'pen') || (S.setp && S.setp.type === 'pen' && (S.now || 0) < S.setp.until)) return 3; /* v235: pênalti é mais longo */ if (all.some(x => x.key)) return 2;
  S.musts = (S.musts || []).filter(x => x.key || (x.k === 'shot' && !(x.t === 'fora' && !x.sk)) || x.k === 'card');
  return S.musts.length || all.some(x => x.k === 'sh' || x.k === 'atk' || x.k === 'foul') || (S.step && S.step.shot) ? 1 : 0; }
// v238: já dá para apitar? Espera os lances importantes (cada um com o seu limite) e depois deixa o cronômetro chegar ao minuto do apito
export function endReady(S, M, now) {
  if (S.endAt == null || S.endAt === now) S.endQ = null; if (S.endAt == null) S.endAt = now;
  const p = endPending(S); if (p) { if (now - S.endAt <= END_WAIT[M.done ? 'fim' : 'half'][p]) { S.endQ = null; return false; } S.musts = []; S.queue = []; } // passou do limite: o que falta fica no texto
  if (now - S.endAt > 32000) return true;
  if (S.endQ == null) S.endQ = now;
  if (M.min - (S.ck || 0) > 1 && now - S.endQ < 7000) return false;
  return (!S.step && !S.queue.length) || now - S.endQ > 3000;
}
export function halfReset(S) { S.ck = Math.max(S.ck || 0, 45); /* v237 */ S.musts = (S.musts || []).filter(x => x.m > 45 && S.lastMin <= 47 && x.m >= S.lastMin && !['ckx'].includes(x.k)); /* v227: os lances do minuto 46 chegam antes da volta do intervalo e eram apagados sempre */ S.ckOpen = null; S.pendCk = null; }

// ---------- o diretor: quando não há nada na fila, decide o próximo lance ----------
const NAT = { pick: 380, tk: 650, pa: 760, dr: 820 /* v234: condução mais curta (era 1050) */, sh: 700, set: 1500, cross: 800, clr: 520, foul: 800, xout: 800, atk: 2600, off: 700, drl: 800, wait: 300, run: 0 };
const byName = (S, sd, n) => (n ? (Object.values(S.meta).find(o => o.sd === sd && o.n === n && !o.off) || {}).id : null) || null;
const pressOn = (S, o) => { const P = S.ps[o.id]; let d = 1; for (const q of Object.values(S.meta)) if (q.sd !== o.sd && !q.off && S.ps[q.id]) d = Math.min(d, Math.hypot(S.ps[q.id].x - P.x, S.ps[q.id].y - P.y)); return d; };
function openAhead(S, o) {
  const P = S.ps[o.id], [px, py] = tf(o.home, P.x, P.y);
  for (const q of Object.values(S.meta)) { if (q.sd === o.sd || q.off) continue; const [qx, qy] = tf(o.home, S.ps[q.id].x, S.ps[q.id].y); if (qx > px - 0.01 && qx < px + 0.11 && Math.abs(qy - py) < 0.07) return false; }
  return true;
}
const ckRt = (S, sd, rt0) => { const rt = rt0 === 'curto' && (S.lag || 0) > 1.2 ? 'area' : rt0 /* v227 */; const r = rt || ((sd === 'h' ? S.M && S.M.hty : S.M && S.M.aty) || {}).ck; return r && r !== 'misto' && !(r === 'curto' && (S.lag || 0) > 1.2) ? r : ['1pau', '2pau', 'area', 'area', (S.lag || 0) > 1.2 ? '2pau' : 'curto'][Math.floor(Math.random() * 5)]; };
// v165 (4b): a jogada do motor (fut-play.js) vira passos do desenho: cada passe vai para o jogador certo, condução, e a perda de bola onde o motor disse
function playSteps(S, pl, maxN, forShot) {
  let seq = pl.seq.filter(e => S.meta[e.p] && !S.meta[e.p].off);
  if (forShot) { let cut = seq.length - 1; while (cut > 0 && seq[cut].k !== 'sh') cut--; seq = seq.slice(0, Math.max(0, cut - 1)); } // o último passe e o chute ficam com o lance final (atk)
  if (seq.length > maxN && !S.rap) seq = seq.slice(seq.length - maxN);
  /* v227: A toca em B e B devolve sem sair do lugar não leva a nada: fica direto com quem segue a jogada (tabela de verdade é desenhada no ataque) */
  for (let i = 0; i + 1 < seq.length; i++) { const e = seq[i], e2 = seq[i + 1]; if ((e.k === 'pa' || e.k === 'cr') && e2.k === 'pa' && e2.to === e.p && e.ok !== 0 && e2.ok !== 0 && (i + 2 < seq.length || (S.rap && i > 0)) /* v239 */) { seq = seq.slice(0, i).concat(seq.slice(i + 2)); i = Math.max(-1, i - 2); } }
  if (seq.length > maxN) seq = seq.slice(seq.length - maxN);
  const sd = pl.s, op = other(sd), st = [];
  if (seq.length && seq[0].k !== 'tk' && seq[0].k !== 'in' && S.car !== seq[0].p) st.push({ k: 'pa', side: sd, to: seq[0].p, nomiss: 1, pl: 1 }); // v168: na continuidade quem começa já está com a bola // a bola chega em quem começa a jogada
  for (let i = 0; i < seq.length; i++) {
    const e = seq[i];
    if (e.k === 'pa' || e.k === 'cr') { if (!S.meta[e.to]) continue; st.push({ k: 'pa', side: sd, to: e.to, nomiss: 1, pl: 1, long: e.lg ? 1 : 0 }); if (e.ok === 0) { st.push({ k: 'tk', side: op, pl: 1 }); break; } if (Math.random() < (forShot ? 0.12 : 0.3)) st.push({ k: 'wait', dur: 200 + Math.random() * 260 }); /* v234 */ }
    else if (e.k === 'dr') { st.push({ k: 'dr', side: sd, amb: 1 }); if (e.ok === 0) { st.push({ k: 'tk', side: op, pl: 1 }); break; } }
    else if (e.k === 'tk' || e.k === 'in') { st.push({ k: 'tk', side: op, pl: 1 }); break; }
  }
  for (const q of st) { q.m = pl.m; if (q.dur == null) q.dur = NAT[q.k] != null ? NAT[q.k] : 500; }
  return st;
}
/* v235: tempo (s) que o jogador leva até um ponto e que a bola leva no ar/no chão — é com isso que o último passe encontra quem finaliza */
const PV = 1.25; /* v237: jogadores mais rápidos (a v236 era 1,15) */
const vTopOf = (S, o) => Math.min(13.2, 9.1 * PV * clamp(0.88 + ((o.sp || 65) - 65) * 0.006, 0.8, 1.12) * clamp((S.tempo || 0.645) / 0.645, 0.8, 1.6));
const tRun = (S, o, x, y) => { const P = S.ps[o.id], dx = (x - P.x) * 105, dy = (y - P.y) * 68, d = Math.hypot(dx, dy); if (d < 0.5) return 0; const v = vTopOf(S, o) * 0.84, v0 = Math.max(0, (P.vx * 105 * dx + P.vy * 68 * dy) / d); return d / v + 0.5 * Math.max(0, 1 - v0 / v); };
const tBall = (S, m, hi) => 2 * m / (hi ? 38 : 30) / clamp((S.tempo || 1) * (1 + clamp(((S.lag || 0) - 1.5) / 3, 0, 0.6)), 1, 2);
const inArea = (x, y) => x > 0.846 && Math.abs(y - 0.5) < 0.29;
function mustSteps(S, x) {
  const sd = x.side, st = [];
  if (x.k === 'card' && x.tat) st.push({ k: 'dr', side: other(sd), amb: 1, dur: 520, tat: 1 }, { k: 'foul', side: sd, n: x.n, card: x.card, tat: 1 }); // contra-ataque saindo e o puxão
  else if (x.k === 'card') st.push({ k: 'foul', side: sd, n: x.n, card: x.card });
  else if (x.k === 'xout') st.push({ k: 'xout', side: sd });
  else if (x.k === 'inj') { const id = byName(S, sd, x.n); if (id && S.meta[id] && !S.meta[id].off) st.push({ k: 'pa', side: sd, to: id, nomiss: 1 }, { k: 'foul', side: other(sd), n: '', card: null, inj: id }); }
  else if (x.k === 'ckx') {
    if (!S.pendCk && !((S.ckN || 0) > (S.ckUsed || 0))) return st; // v167: o escanteio não apareceu no campo (ficou só no texto): sem cobrança do nada na bandeirinha
    S.ckUsed = S.ckN || 0;
    const tg = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== S.car).sort((a, b) => ((b.cb || 60) / 25 + Math.random()) - ((a.cb || 60) / 25 + Math.random()))[0]; // v172: o escanteio procura quem cabeceia bem
    const gko = Object.values(S.meta).find(o => o.sd !== sd && o.pos === 'GOL' && !o.off);
    const rt = ckRt(S, sd);
    if (rt === 'curto' && tg) st.push({ k: 'cks', side: sd });
    if (tg && gko && rt !== 'curto' && Math.random() < 0.3) { st.push({ k: 'cross', toId: gko.id, gkc: 1, side: sd, ck: 1 }); if (Math.random() < 0.4) st.push({ k: 'punch', side: other(sd) }); }
    else if (tg) st.push({ k: 'cross', toId: tg.id, side: sd, ck: 1, hclr: 1, rt });
  } else if (x.k === 'shot') {
    const sh = byName(S, sd, x.ogl ? x.by : x.n), as = byName(S, sd, x.as), ogD = x.ogl ? byName(S, other(sd), x.n) : null; /* v235: no gol contra quem chuta é do time que marcou e quem desvia é o zagueiro do texto */
    if (x.sk) {
      // bola parada: falta perigosa e pênalti começam com a falta de verdade (no lugar certo); escanteio com o cruzamento
      if (x.sk === 'pen') st.push({ k: 'dr', side: sd, box: 1 }, { k: 'foul', side: other(sd), n: x.lanceN, card: null, pre: 'pen', vr: x.vr });
      else if (x.sk === 'falta') st.push({ k: 'dr', side: sd, to: 0.72, fk: 1 }, { k: 'foul', side: other(sd), n: x.lanceN, card: null, pre: 'falta', rt: x.rt });
      const tk = x.sk === 'esc' || (x.sk === 'falta' && x.rt && x.rt !== 'direta') ? byName(S, sd, x.lanceN) || sh : sh;
      if (x.sk === 'esc' && tk && S.meta[tk] && !S.pendCk && S.car !== tk) { const [px] = tf(sd === 'h', S.ps[tk].x, S.ps[tk].y); if (px < 0.86) { const [rx, ry] = tf(sd === 'h', 0.87, 0.5), up = S.ball.y < 0.5; void ry; S.runs[tk] = { x: rx, y: up ? 0.12 : 0.88, until: (S.now || 0) + 2600 }; } } /* v227 */
      if (x.sk === 'esc') { if (!S.pendCk && !((S.ckN || 0) > (S.ckUsed || 0))) st.push({ k: 'dfl', side: sd }); S.ckUsed = S.ckN || 0; } // v167: escanteio do cabeceio também nasce de um desvio na defesa
      st.push({ k: 'set', type: x.sk, side: sd, taker: tk, shooter: sh, rt: x.sk === 'falta' ? x.rt : null });
      if (x.sk === 'falta' && (!x.rt || x.rt === 'direta') && S.meta[sh] && S.meta[sh].tr.includes('fk')) st.push({ k: 'lab', t: 'fkesp', n: S.meta[sh].n });
      const olim = x.sk === 'esc' && x.tp === 'olimpico', rt = x.sk === 'esc' && !olim ? ckRt(S, sd, x.rt) : null; /* v235: gol olímpico sai direto da bandeirinha */
      if (x.sk === 'esc' && !olim) { if (rt === 'curto') st.push({ k: 'cks', side: sd }); st.push({ k: 'cross', toId: sh, side: sd, rt }); }
      if (x.sk === 'falta' && x.rt === 'cruzada') { st.push({ k: 'cross', toId: sh, side: sd, rt: 'area', fk: 1 }); S.label = { t: 'fk_cruz', n: '', until: 0 }; }
      if (x.sk === 'falta' && x.rt === 'ensaiada') st.push({ k: 'pa', side: sd, to: sh, nomiss: 1, dur: 520, ens: 1 });
      st.push({ k: 'sh', tp: x.tp, out: x.t, side: sd, setp: olim ? 'olimp' : x.sk === 'falta' && x.rt === 'cruzada' ? 'esc' : x.sk === 'falta' && x.rt === 'ensaiada' ? null : x.sk, z: x.sk === 'falta' && x.rt === 'ensaiada' ? 'longe' : undefined, shooter: sh, key: x.key, ck: x.ck, blk: x.b });
    } else {
      const pl = S.plays && S.plays[x.m], ps = !x.quick && pl && pl.s === sd && pl.seq.length && pl.seq[pl.seq.length - 1].k === 'sh' ? playSteps(S, pl, S.rap ? (x.key ? 3 : 2) /* v239 */ : (S.lag || 0) > 0.6 || (x.t === 'fora' && !x.key) ? 1 : (S.lag || 0) > 0.3 ? 2 : 3, true) /* v200: jogada de 1–3 passes antes do chute (antes até 5: cada chute levava ~15 s e 58% dos lances viravam só texto) */ : null; if (pl) pl.done = 1; if (ps && ps.length) S.fromPlaySh = (S.fromPlaySh || 0) + 1;
      if (ps && ps.length) st.push(...ps); /* v165: os passes que o motor montou */ else if (!x.quick && (S.rap || ((S.lag || 0) <= 0.8 && (x.key || x.t !== 'fora')))) st.push({ k: 'build', side: sd, n: 0, ctr: x.z === 'contra' ? 1 : 0 }); /* v150: quase todo chute de bola rolando tem a jogada desenhada antes */ // com tempo: a jogada é construída (tabela, virada, ultrapassagem) antes do lance final
      if (sh && !x.quick) st.unshift({ k: 'run', id: sh, side: sd, z: x.z }); /* v235: quem vai finalizar já vai chegando durante a jogada */
      st.push({ k: 'atk', q: x.quick ? 1 : 0, tp: x.tp, side: sd, shooter: sh, as: as || byName(S, sd, x.pa), z: x.z, out: x.t, blk: x.b, key: x.key, ck: x.ck, og: x.og, sd: x.sd, hd: x.hd, ogD });
    }
  }
  for (const q of st) { q.m = x.m; if (q.dur == null) q.dur = NAT[q.k] != null ? NAT[q.k] : 500; }
  return st;
}
// jogo corrido entre os compromissos: fases (saída de bola, meio, último terço), paciência e aceleração, tipos de passe
// e corridas sem bola; sem chute marcado ninguém entra na área à toa
const runTo = (S, o, x, y, now, ms) => { const [rx, ry] = tf(o.home, x, y); S.runs[o.id] = { x: rx, y: clamp(ry, 0.04, 0.96), until: now + ms };
  if ((FWD.has(o.pp) || o.pp === 'MEI') && o.id !== S.car && Math.random() < 0.45) gest(S, o.id, 'up', o.home ? 1 : -1, now, 750); }; // v142: atacante pede a bola com o braço
// v142: gestos (braço levantado pedindo a bola, zagueiro apontando quem marcar); a câmera de TV desenha
function gest(S, id, k, d, now, ms) { (S.gest || (S.gest = {}))[id] = { k, d, until: now + ms }; }
function offRuns(S, car, cx, cy, phase, now) {
  const sd = car.sd, mates = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== car.id && !S.runs[o.id]);
  const off = (S.offLine && S.offLine[sd]) || 0.85, at = o => tf(o.home, S.ps[o.id].x, S.ps[o.id].y);
  // diagonal nas costas da zaga (centroavante ou ponta do lado oposto), saindo da linha do impedimento
  if (phase !== 'saida' && now - (S.carSince || 0) > 650 && Math.random() < 0.35) { /* v188: só arranca nas costas depois que o passador dominou e levantou a cabeça */
    const r = mates.filter(o => FWD.has(o.pp) || o.rl === 'som' || o.rl === 'box').sort((a, b) => (['som', 'apl', 'area'].includes(b.rl) ? 1 : 0) - (['som', 'apl', 'area'].includes(a.rl) ? 1 : 0) + Math.random() - 0.5)[0];
    if (r) { const [rx, ry] = at(r); if (rx > cx - 0.05) { runTo(S, r, Math.min(Math.max(rx + 0.06, off - 0.004), 0.8), ry + (0.5 - ry) * 0.5 + (cy - 0.5) * 0.2, now, 1600); S.runner = { id: r.id, until: now + 1600 }; } }
  }
  // ultrapassagem: o lateral do mesmo lado passa por fora do ponta que está com a bola
  const fbSide = mates.find(o => (o.pp === 'LD' || o.pp === 'LE') && o.rl !== 'ldf' && o.rl !== 'lin' && (at(o)[1] - 0.5) * (cy - 0.5) > 0);
  if (WIDE.has(car.pp) && !BACK.has(car.pp) && Math.abs(cy - 0.5) > 0.22 && cx > 0.42 && cx < 0.7 && Math.random() < (fbSide && fbSide.rl === 'lof' ? 0.7 : 0.4)) {
    const fb = fbSide;
    if (fb) { runTo(S, fb, Math.min(cx + 0.11, off - 0.004, 0.78), cy < 0.5 ? 0.06 : 0.94, now, 1700); S.label = { t: 'ultra', n: fb.n, until: now + 900 }; S.overlap = { id: fb.id, until: now + 1700 }; }
  }
  /* v208: meia/ponta-de-lança aparece entre as linhas deles (atrás dos volantes, na frente da zaga) num espaço livre */
  if (phase !== 'saida' && Math.random() < 0.3) {
    const mi = mates.filter(o => !S.runs[o.id] && (['MEI', 'MC', 'ME', 'MD'].includes(o.pp) || ['dez', 'apl', 'arm', 'minv', 'box'].includes(o.rl))).sort(() => Math.random() - 0.5)[0];
    if (mi) { const oppX = Object.values(S.meta).filter(o => o.sd !== sd && !o.off && o.pos !== 'GOL').map(o => tf(car.home, S.ps[o.id].x, S.ps[o.id].y)[0]).sort((a, b) => a - b);
      const dl = oppX[0] != null ? 1 - (1 - oppX[0]) : 0.7, gx = clamp(Math.min(off - 0.03, (oppX.length > 4 ? oppX[Math.floor(oppX.length / 2)] : cx + 0.12)) , cx + 0.04, 0.74); void dl;
      let bestY = null, bv = -1; for (const yy of [0.3, 0.38, 0.46, 0.54, 0.62, 0.7]) { let m = 9; for (const o of Object.values(S.meta)) { if (o.sd === sd || o.off) continue; const [ox, oy] = tf(car.home, S.ps[o.id].x, S.ps[o.id].y); m = Math.min(m, Math.hypot((ox - gx) * 105, (oy - yy) * 68)); } const v = m - Math.abs(yy - cy) * 4; if (v > bv) { bv = v; bestY = yy; } }
      if (bestY != null && bv > 3) runTo(S, mi, gx, bestY, now, 1500); } }
  /* v208: o centroavante dá o passo para trás (vem buscar) e depois gira nas costas do zagueiro */
  if (phase !== 'saida' && now - (S.carSince || 0) > 300 && Math.random() < 0.18) {
    const ca = mates.find(o => !S.runs[o.id] && (o.pp === 'CA' || o.rl === 'area' || o.rl === 'som'));
    if (ca) { const [ax, ay] = at(ca); if (ax > cx + 0.1) { runTo(S, ca, ax - 0.06, ay + (cy - ay) * 0.15, now, 700); S.runs[ca.id].next = (() => { const [nx, ny] = tf(ca.home, Math.min(Math.max(ax + 0.05, off - 0.004), 0.82), ay + (ay < 0.5 ? 0.04 : -0.04)); return { x: nx, y: ny, ms: 1300 }; })(); S.runner = { id: ca.id, until: now + 2000 }; } } }
  // o centroavante vem buscar (pivô)
  if (phase === 'meio' && Math.random() < (mates.some(o => o.rl === 'f9' || o.rl === 'piv') ? 0.36 : 0.22)) {
    const ca = mates.find(o => o.rl === 'f9' || o.rl === 'piv') || mates.find(o => o.pp === 'CA' && o.rl !== 'area'); if (ca) { const [ax] = at(ca); if (ax > cx + 0.12) { runTo(S, ca, cx + 0.13, 0.5 + (cy - 0.5) * 0.5, now, 1300); S.pivot = { id: ca.id, until: now + 1300 }; } }
  }
}
/* v239: ultrapassagem do lateral em qualquer jogada (antes só com a fila de lances vazia, e quase nunca estava) */
const isFB = (o, psh) => (o.pp === 'LD' || o.pp === 'LE' || o.rl === 'ala') && (o.rl !== 'ldf' || psh > 0.5 /* o lateral defensivo só se solta quando o time perde no fim */) && o.rl !== 'lin';
const quiet = (S, now) => !(S.label && now < S.label.until);
function offTick(S, M, car, cx, cy, off, now, early) {
  const T = S.oT || (S.oT = {}), sg = cy < 0.5 ? -1 : 1, nq = S.queue.find(q => q.k !== 'wait'); if (nq ? !(nq.k === 'atk' || nq.k === 'build' || (nq.k === 'pa' && nq.side === car.sd && !nq.fin && !nq.one && !nq.thr && !nq.cross)) : S.musts && S.musts.length) return; if (now < (T.ul || 0) || (S.overlap && now < S.overlap.until)) return;
  if (Math.abs(cy - 0.5) < 0.1 || cx < 0.33 || cx > 0.8 || isFB(car)) return; T.ul = now + (early ? 300 : 700);
  const gs = gameState(S, M, car.sd), fb = Object.values(S.meta).find(o => o.sd === car.sd && !o.off && o.id !== car.id && isFB(o, gs.psh) && !S.runs[o.id] && (tf(o.home, S.ps[o.id].x, S.ps[o.id].y)[1] - 0.5) * sg > 0.02); if (!fb) return;
  const [fx] = tf(fb.home, S.ps[fb.id].x, 0); if (fx > cx + 0.08 || fx < cx - 0.3) return;
  if (Math.random() > (fb.rl === 'lof' || fb.rl === 'lat' || fb.rl === 'ala' ? 0.95 : 0.8) * (1 - 0.8 * gs.ret) + 0.2 * gs.psh) return;
  runTo(S, fb, Math.min(cx + 0.13, Math.max(off - 0.006, cx), 0.87), sg < 0 ? 0.065 : 0.935, now, 4400); S.overlap = { id: fb.id, until: now + 4400 }; T.ul = now + 8500; if (quiet(S, now)) S.label = { t: 'ultra', n: fb.n, until: now + 900 };
}
/* v239: antes de tocar para quem estava combinado, quem tem a bola olha se o lateral passou por fora ou se tem alguém sozinho do outro lado */
function betterPass(S, s, car, cx, cy, now) {
  const P = S.ps[car.id], T = S.oT || (S.oT = {}), sg = cy < 0.5 ? -1 : 1, sd = car.sd, am = !(S.musts && S.musts.length) && S.queue.every(q => q.am || q.amb), op = Object.values(S.meta).filter(o => o.sd !== sd && !o.off), off = (S.offLine && S.offLine[sd]) || 0.85;
  const mD = (o, q) => Math.hypot((S.ps[o.id].x - q.x) * 105, (S.ps[o.id].y - q.y) * 68), room = q => Math.min(99, ...op.map(o => mD(o, q)));
  const ov = S.overlap && now < S.overlap.until ? S.meta[S.overlap.id] : null;
  if (ov && ov.sd === sd && !ov.off && ov.id !== car.id && !S.overlap.used) {
    const Q = S.ps[ov.id], [qx] = tf(ov.home, Q.x, Q.y), d = mD(ov, P);
    if (qx < cx - 0.015 && qx > cx - 0.2 && (s.ow || 0) < 8) { s.ow = (s.ow || 0) + 1; S.queue.unshift({ k: 'wait', keep: 1, dur: 150, am: s.am }, s); return 1; } // segura um instante até ele passar
    let ln = 9; for (const o of op) for (let t = 0.2; t <= 0.85; t += 0.13) ln = Math.min(ln, Math.hypot((P.x + (Q.x - P.x) * t - S.ps[o.id].x) * 105, (P.y + (Q.y - P.y) * t - S.ps[o.id].y) * 68));
    if (qx >= cx - 0.015 && qx <= off + 0.004 && d > 4 && d < 27 && ln > 1.2) { S.overlap.used = 1;
      if (am && Math.max(qx, cx) > 0.5 && Math.random() < 0.7) { const tg = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== ov.id && o.id !== car.id && (FWD.has(o.pp) || o.pp === 'MEI')).sort((a, b) => tf(b.home, S.ps[b.id].x, 0)[0] - tf(a.home, S.ps[a.id].x, 0)[0])[0];
        if (tg) S.queue = [{ k: 'dr', side: sd, fin: 1, wing: sg, dur: 700, am: 1 }, { k: 'cross', toId: tg.id, side: sd, hclr: 1, dur: 700, am: 1 }, { k: 'clr', side: other(sd), dur: 500, am: 1 }]; } // recebe na frente, vai ao fundo e cruza; sem chute marcado a zaga corta
      if (s.to && !s.pl && !s.amb) S.queue.unshift(Object.assign(s, { ovN: 1 })); // passe combinado do lance: o lateral recebe e devolve para quem vai decidir
      return { k: 'pa', side: sd, m: s.m, am: s.am, dur: s.dur, to: ov.id, amb: 1, nomiss: 1, mid: 1, sub: 1, ovl: 1 }; } }
  if (Math.abs(cy - 0.5) > 0.14 && cx > 0.26 && cx < 0.8 && now > (T.vr || 0) && !s.one && (s.pl || s.amb) && (am || (S.lag || 0) < 1.2)) {
    const near = op.filter(o => o.pos !== 'GOL' && mD(o, P) < 16).length;
    if (near >= 2) { const c = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== car.id).map(o => { const Q = S.ps[o.id], [qx, qy] = tf(o.home, Q.x, Q.y); return [o, qx - cx, Math.abs(qy - cy) * 68, room(Q), qx]; }).filter(([, a, l, r, x]) => l > 24 && l < 54 && a > -0.12 && a < 0.2 && r > 5.5 && x < 0.86 && (x < 0.5 || x <= off + 0.002)).sort((a, b) => b[3] - a[3])[0];
      if (c) { T.vr = now + 1500; if (Math.random() < (am ? 0.7 : 0.4)) { T.vr = now + 8000; if (am) S.queue = [{ k: 'dr', side: sd, amb: 1, dur: NAT.dr, am: 1 }, { k: 'pa', side: sd, amb: 1, maxX: 0.79, fb: 1, dur: NAT.pa, am: 1 }]; S.label = { t: 'virada', n: car.n, until: now + 1000 };
        return { k: 'pa', side: sd, m: s.m, am: s.am, dur: 800, to: c[0].id, amb: 1, nomiss: 1, mid: 1, sub: 1, vrd: 1, long: 1 }; } } } }
  return 0;
}
function ambient(S, M, now) {
  const car = S.car && S.meta[S.car] ? S.meta[S.car] : null, q = S.queue;
  if (!car) { q.push({ k: 'pick', side: S.poss || 'h', dur: NAT.pick }); return; }
  const P = S.ps[car.id], [cx, cy] = tf(car.home, P.x, P.y), sd = car.sd, op = other(sd);
  /* v180: transição — quem acabou de recuperar a bola protege/conduz curto enquanto os dois times se arrumam */
  if (S.calm && S.calm.sd === sd && now < S.calm.until && !(S.musts && S.musts.length > 1) && !(S.counter && now < (S.counter.until || 0))) { q.push({ k: 'dr', side: sd, amb: 1, slow: 1, dur: Math.min(900, S.calm.until - now + 200) }); S.calm.until = 0; return; }
  const ty = (sd === 'h' ? M.hty : M.aty) || {}, gs = gameState(S, M, sd), posse = ty.s === 'posse' || ty.p === 'curto' || gs.hold, direto = ty.p === 'direto' || ty.s === 'contra' || gs.chase, ofens = ty.s === 'ofensivo' || gs.chase;
  const pr = pressOn(S, car);
  if (!S.pos || S.pos.sd !== sd) { S.pos = { sd, n: 0, burst: 0, pat: Math.round(rand(4, 8) /* v208: mais toques antes de acelerar */ + (posse ? 2 : 0) - (direto ? 2 : 0) + (ty.t === 'lento' ? 2 : ty.t === 'rapido' ? -2 : 0) + (gs.hold ? 3 : 0)) };
    if ((ty.s === 'contra' || (S.turnBurst && S.turnBurst.side === sd && now < S.turnBurst.until)) && S.turn && now - (S.turn.until - 2600) < 600) { S.pos.burst = 2; S.fwdNext = sd; } } // contra-ataque: recuperou e já sai rápido
  const PO = S.pos;
  if (car.pos === 'GOL') { // goleiro: segura, olha e repõe (curto para o zagueiro aberto se ninguém aperta; chutão se aperta)
    if (!gs.hold && Math.random() < (ty.s === 'contra' ? 0.5 : 0.22) && pickMate(S, car.id, null, { amb: 1, maxX: 0.45, maxLen: 0.4, fb: 1.2 })) { q.push({ k: 'wait', dur: rand(250, 450) }, { k: 'pa', side: sd, amb: 1, thr: 1, maxX: 0.45, maxLen: 0.4, fb: 1.2, nomiss: 1, dur: NAT.pa }); S.label = { t: 'gk_mao', n: car.n, until: now + 1000 }; return; } // reposição rápida com a mão
    if (gs.hold) S.label = { t: 'cera', n: car.n, until: now + 1200 }; // ganhando no fim: o goleiro demora
    q.push({ k: 'wait', dur: gs.hold ? rand(1400, 2000) : S.gkHold ? rand(300, 600) : rand(600, 1000) }, Math.random() < (ty.gk === 'curta' ? 0.92 : ty.gk === 'longa' ? 0.12 : direto ? 0.35 : 0.72) ? { k: 'pa', side: sd, amb: 1, maxX: 0.36, fb: 0.4, dur: NAT.pa } : { k: 'pa', side: sd, want: rand(0.5, 0.62), minAdv: 0.2, long: 1, dur: 800 }); return;
  }
  // acabou de receber: domina e levanta a cabeça (na aceleração é de primeira)
  if (S.lastPass && now - S.lastPass < 150 && S._held !== S.lastPass) { S._held = S.lastPass; const vd = ((car.vi || 60) + (car.dc || 60)) / 2, holdP = clamp(0.9 - (vd - 60) / 100 * 0.7, 0.4, 0.95); if (PO.burst <= 0 && Math.random() < holdP) { q.push({ k: 'wait', dur: rand(posse ? 400 : 420, posse ? 850 : 950) * (vd > 75 ? 0.7 : 1) }); return; } if (vd >= 72 && PO.burst <= 0) { S.label = { t: 'pt_primeira', n: car.n, until: now + 900 }; } /* v188: quem enxerga o jogo toca de primeira /* v147: domina, levanta a cabeça e só depois decide */ }
  const ps = M.st && M.st.ps, share = ps && ps[0] + ps[1] > 6 ? ps[sd === 'h' ? 0 : 1] / (ps[0] + ps[1]) : 0.5;
  // perda de bola por desarme (o passe errado já faz a sua parte): quem tem mais posse no motor perde menos
  const nbT = nearest(S, op, S.ps[car.id]), duelF = nbT ? clamp(1 + ((nbT.ds || 60) - ((car.dr || 60) * 0.7 + (car.fo || 65) * 0.3)) / 110, 0.65, 1.4) : 1; // v139: drible e força × desarme
  const tov = (0.13 * (1 - share) + Math.max(0, cx - 0.55) * 1.2 + (pr < 0.035 ? 0.07 : 0)) * duelF;
  if (Math.random() < tov) { q.push({ k: 'tk', side: op, pl: 1, dur: NAT.tk }); return; }
  if (cx > 0.76 || (cx > 0.66 && Math.random() < 0.35)) { // sem chute marcado ninguém finaliza: cruza e a zaga corta, recicla para trás, ou perde a bola
    const r = Math.random(), wideP = Math.abs(cy - 0.5) > 0.24;
    if (wideP && r < 0.4) { const tg = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== car.id && tf(o.home, S.ps[o.id].x, S.ps[o.id].y)[0] > 0.7).sort(() => Math.random() - 0.5)[0];
      if (tg) { q.push({ k: 'cross', toId: tg.id, side: sd, hclr: 1, dur: 700 }, { k: 'clr', side: op, dur: 500 }); S.label = { t: 'fundo', n: car.n, until: now + 900 }; return; } }
    /* v209: na cara do gol ninguém toca para trás à toa — tenta o drible ou a enfiada e a defesa (ou o goleiro) chega antes; o chute de verdade é o motor que marca */
    const cen = Math.abs(cy - 0.5) < 0.22, fw = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== car.id && tf(o.home, S.ps[o.id].x, S.ps[o.id].y)[0] > cx - 0.06).sort(() => Math.random() - 0.5)[0];
    const pBack = cx > 0.76 ? (cen ? 0.06 : 0.15) : 0.35, r2 = Math.random();
    if (r2 < pBack) q.push({ k: 'pa', side: sd, amb: 1, maxX: cx - 0.04, fb: 0.4, dur: NAT.pa });
    else if (r2 < pBack + 0.32) { q.push({ k: 'dr', side: sd, amb: 1, dur: NAT.dr }, { k: 'tk', side: op, pl: 1, dur: NAT.tk }); S.label = { t: 'tenta', n: car.n, until: now + 900 }; }
    else if (fw && r2 < pBack + 0.62) { q.push({ k: 'pa', side: sd, to: fw.id, thrLost: 1, through: 1, dur: NAT.pa }); S.label = { t: 'enf', n: car.n, until: now + 900 }; }
    else if (r2 < pBack + 0.82) q.push({ k: 'tk', side: op, pl: 1, dur: NAT.tk });
    else q.push({ k: 'clr', side: op, dur: NAT.clr });
    return;
  }
  const phase = cx < 0.33 ? 'saida' : cx < 0.58 ? 'meio' : 'ultimo';
  offRuns(S, car, cx, cy, phase, now);
  const r = Math.random();
  if (r < 0.018 && cx > 0.3) { q.push({ k: 'foul', side: op, card: null, dur: NAT.foul }); return; }
  if (r < 0.03 && cx > 0.5) { q.push({ k: 'off', side: sd, dur: NAT.off }); return; }
  PO.n++;
  if (phase === 'saida') {
    const gk = Object.values(S.meta).find(o => o.sd === sd && o.pos === 'GOL' && !o.off);
    if (pr < 0.045 && gk && cx < 0.28 && Math.random() < 0.35) { q.push({ k: 'pa', side: sd, to: gk.id, amb: 1, dur: NAT.pa }); S.label = { t: 'recuo', n: car.n, until: now + 900 }; return; } // apertado: recua para o goleiro
    if (car.rl === 'zsai' && openAhead(S, car) && Math.random() < 0.45) { q.push({ k: 'dr', side: sd, amb: 1, dur: NAT.dr }); S.label = { t: 'zsai', n: car.n, until: now + 900 }; return; } // zagueiro construtor conduz
    const piv = Object.values(S.meta).find(o => o.sd === sd && !o.off && (o.rl === 'piv' || o.tr.includes('piv')));
    if (car.pos === 'DEF' && piv && pr > 0.08 && Math.random() < (direto ? 0.35 : 0.15)) { // lançamento no pivô, que segura de costas e escora
      q.push({ k: 'pa', side: sd, to: piv.id, long: 1, amb: 1, dur: 800 });
      if (piv.tr.includes('piv')) q.push({ k: 'lab', t: 'piv_seg', n: piv.n }, { k: 'wait', keep: 1, dur: 420 }, { k: 'pa', side: sd, amb: 1, maxX: 0.6, fb: 0.2, one: 1, dur: NAT.pa });
      S.label = { t: 'lanc', n: car.n, until: now + 900 }; return; }
    if ((car.pos === 'DEF' || (car.pos === 'MEI' && ty.p === 'direto')) && pr > 0.1 && Math.random() < (ty.p === 'curto' ? 0.02 : direto ? (car.pos === 'MEI' ? 0.22 : 0.55) : 0.1)) { /* passe curto quase nunca lança; bola longa lança muito (zagueiro e meia) */ q.push({ k: 'pa', side: sd, want: rand(0.6, 0.68), minAdv: 0.25, long: 1, amb: 1, maxX: 0.68, fb: 2, dur: 800 }); S.label = { t: 'lanc', n: car.n, until: now + 900 }; return; } // lançamento do zagueiro
    if (openAhead(S, car) && Math.random() < 0.3) { q.push({ k: 'dr', side: sd, amb: 1, dur: NAT.dr }); return; } // v147: conduz mais (com espaço à frente)
    q.push({ k: 'pa', side: sd, amb: 1, maxX: 0.5, maxLen: 0.28, fb: 0.7, dur: NAT.pa }); return;
  }
  // aceleração: depois de trocar passes esperando espaço, 2 ou 3 toques verticais rápidos
  if (PO.burst <= 0 && PO.n >= PO.pat) { PO.burst = Math.random() < 0.6 ? 1 : 2; /* v208: aceleração mais curta */ PO.n = 0; PO.pat = Math.round(rand(4, 8) + (posse ? 2 : 0) - (direto ? 2 : 0)); }
  if (phase === 'ultimo') {
    // bola nas costas para quem está correndo: o goleiro sai ou o zagueiro chega antes (o motor não marcou chute)
    if (S.runner && now < S.runner.until && S.meta[S.runner.id] && Math.random() < 0.35) { q.push({ k: 'pa', side: sd, to: S.runner.id, thrLost: 1, through: 1, dur: NAT.pa }); S.label = { t: 'lanc', n: car.n, until: now + 900 }; return; }
    if (S.overlap && now < S.overlap.until && S.meta[S.overlap.id] && Math.random() < 0.6) { q.push({ k: 'pa', side: sd, to: S.overlap.id, amb: 1, one: PO.burst > 0 ? 1 : 0, dur: NAT.pa }); S.overlap = null; return; }
  }
  if (PO.burst > 0) { PO.burst--; q.push({ k: 'pa', side: sd, amb: 1, maxX: 0.8, fb: 2.4, one: Math.random() < 0.4 ? 1 : 0 /* v208: menos passe de primeira */, dur: NAT.pa }); return; }
  const rr = Math.random();
  // pivô: o centroavante veio buscar, recebe de costas e devolve de primeira
  if (S.pivot && now < S.pivot.until && S.meta[S.pivot.id] && rr < 0.5) { const pv = S.pivot.id; S.pivot = null; q.push({ k: 'pa', side: sd, to: pv, amb: 1, dur: NAT.pa }, { k: 'pa', side: sd, amb: 1, maxX: 0.6, fb: 0.2, one: 1, dur: NAT.pa }); S.label = { t: 'pivo', n: S.meta[pv].n, until: now + 1000 }; return; }
  // virada de jogo: o lado da bola está cheio de adversários e o ponta do outro lado está sozinho
  const crowd = Object.values(S.meta).filter(o => o.sd === op && !o.off && dist(S.ps[o.id], P) < 0.18).length;
  if (crowd >= (posse ? 2 : 3) && Math.abs(cy - 0.5) > 0.12 && rr < 0.35) /* v208: time de posse vira o jogo mais cedo */ { q.push({ k: 'pa', side: sd, amb: 1, far: 1, long: 1, maxX: 0.76, fb: 0.9, dur: 800 }); S.label = { t: 'virada', n: car.n, until: now + 1000 }; return; }
  // tabela: toca no do lado e corre para receber de volta
  if (rr < 0.5 && cx > 0.34 && Math.random() < 0.34) {
    const m = pickMate(S, car.id, null, { amb: 1, maxX: 0.76, maxLen: 0.2, fb: 0.8 });
    if (m) { q.push({ k: 'pa', side: sd, to: m, amb: 1, tab: car.id, dur: NAT.pa }, { k: 'pa', side: sd, to: car.id, amb: 1, one: 1, through: 1, dur: NAT.pa }); S.label = { t: 'tabela', n: car.n, until: now + 1000 }; return; }
  }
  // função de quem tem a bola: ponta e ala vão à linha de fundo, camisa 10 / armador / regista procuram a enfiada, invertido corta para dentro
  if ((car.rl === 'pt' || car.rl === 'lof' || car.rl === 'ala') && Math.abs(cy - 0.5) > 0.25 && cx > 0.45 && cx < 0.66 && Math.random() < 0.35) { q.push({ k: 'drl', side: sd, dur: NAT.drl }); S.label = { t: 'fundo', n: car.n, until: now + 1000 }; return; }
  if (['dez', 'arm', 'reg'].includes(car.rl) && S.runner && now < S.runner.until && S.meta[S.runner.id] && Math.random() < 0.3) { q.push({ k: 'pa', side: sd, to: S.runner.id, thrLost: 1, through: 1, dur: NAT.pa }); S.label = { t: 'enf', n: car.n, until: now + 1000 }; return; }
  /* v208: ninguém livre na frente e marcação chegando: recicla de lado ou para trás e recomeça (como no futebol de verdade) */
  if (!openAhead(S, car) && pr < 0.06 && cx < 0.62 /* v209: só no meio, nunca perto da área */ && (S.lag || 0) < 1.5 && Math.random() < (posse ? 0.5 : 0.35)) { q.push({ k: 'pa', side: sd, amb: 1, maxX: cx - 0.01, minAdv: -0.2, fb: 0.15, dur: NAT.pa }); if (Math.random() < 0.3) S.label = { t: 'recicla', n: car.n, until: now + 900 }; return; }
  const drP = -0.14 /* v234: solta mais a bola */ /* v208: conduz um pouco menos */ + (pr < 0.04 ? -0.08 : 0) + (openAhead(S, car) ? 0.4 : 0.1) + (ofens ? 0.12 : 0) - (posse ? 0.12 : 0) + (['pinv', 'minv', 'apl'].includes(car.rl) ? 0.15 : 0) - (['reg', 'arm', 'des', 'xer'].includes(car.rl) ? 0.12 : 0);
  if (Math.random() < drP) { q.push({ k: 'dr', side: sd, amb: 1, dur: NAT.dr }); return; }
  if (direto && cx < 0.55 && Math.random() < 0.3) { q.push({ k: 'pa', side: sd, want: rand(0.62, 0.74), minAdv: 0.15, long: 1, amb: 1, maxX: 0.78, fb: 2, dur: 800 }); return; }
  // paciência: no meio, toca de lado procurando espaço
  q.push({ k: 'pa', side: sd, amb: 1, maxX: 0.79, fb: phase === 'meio' ? 0.6 : 1.0 /* v208: mais paciência (antes 0,9/1,1) */, dur: NAT.pa }); // v160: dá para chegar ao último terço (antes ninguém recebia depois de 69 m)
}
function direct(S, M, now) {
  if (M.done && S.musts && S.musts.length && S.musts.some(x => x.key)) S.musts = S.musts.filter(x => x.key); /* v220: apito final: o que falta desenhar vai direto aos gols */
  if (S.restart && now < S.restart.until) return; // cobrança se arrumando
  if (S.musts && S.musts.length) {
    // último recurso: muito atrasado e com gol esperando, o que vem antes do gol (e não é cartão) fica só no texto
    // v161: cadência — em vez de acelerar o desenho para alcançar o motor, o que é menos importante e já ficou para trás vira só texto
    // (gol nunca; chute e cartão só com bastante atraso)
    if (S.rap) { pickRap(S, now); if (!S.musts.length) return direct(S, M, now); } /* v239 */
    else if (S.lag > 1.4 && M.min) { /* v227: o que é menos importante espera menos; o relógio elástico do servidor dá tempo para o resto */
      const lim = x => x.key || (x.k === 'card' && x.card === 'r') ? Infinity : x.k === 'card' || x.sk === 'pen' || x.t === 'anul' ? 11 : x.k === 'xout' ? 4 : x.k === 'ckx' ? 5 : x.k === 'shot' && !x.sk && x.t === 'fora' ? 4 : x.k === 'shot' && (x.t === 'defesa' || x.t === 'trave') ? 10 : 7, n0 = S.musts.length;
      for (const x of S.musts) if (x.k === 'shot' && !x.key && !x.sk) x.quick = 1; /* v219: atrasado, o chute sem gol sai em versão curta (sem a jogada antes) em vez de sumir */
      S.musts = S.musts.filter(x => x.m == null || ageOf(S, x) <= lim(x));
      S.dropN = (S.dropN || 0) + n0 - S.musts.length; if (!S.musts.length) return direct(S, M, now); }
    // v168: atraso abaixo de ~3 min — chute que não foi gol e já ficou para trás vira só texto mais cedo (defesa difícil e trave ficam um pouco mais)
    if (!S.rap && S.lag > 0.8 && M.min) for (const x of S.musts) if (x.k === 'shot' && !x.key && !x.sk) x.quick = 1;
    if (!S.rap && S.lag > 4) { const gi = S.musts.findIndex(x => x.key); if (gi > 0) { const keep = S.lag > 6 ? [] : S.musts.slice(0, gi).filter(x => x.k === 'card' || x.sk === 'pen' || x.t === 'anul'); if (S.lag > 6) keep.push(...S.musts.slice(0, gi).filter(x => x.card === 'r' || x.sk === 'pen')); S.dropN = (S.dropN || 0) + gi - keep.length; S.musts = keep.concat(S.musts.slice(gi)); } }
    if (!S.musts.length) return;
    const mx = S.musts.shift(); if (S._mk) { const ms = S.mstat || (S.mstat = {}); const e = ms[S._mk.k] || (ms[S._mk.k] = [0, 0]); e[0]++; e[1] += now - S._mk.t; } S._mk = { k: mx.k + (mx.sk ? ':' + mx.sk : ''), t: now }; S._mkN = rapMs(mx); /* v239 */
    S.queue.push(...mustSteps(S, mx)); return;
  }
  if (S._mk) { const ms = S.mstat || (S.mstat = {}); const e = ms[S._mk.k] || (ms[S._mk.k] = [0, 0]); e[0]++; e[1] += now - S._mk.t; S._mk = null; }
  if (S.still && M.min - (S.ck || 0) <= 1.3) return; /* v238: no fim do tempo a bola segue rolando até o cronômetro chegar ao apito (antes parava e cortava perto dos 83') */
  if (S.plays && !(S.setp && now < S.setp.until)) { const ks = Object.keys(S.plays).map(Number).filter(k => !S.plays[k].done && k >= (M.min || 0) - 1).sort((a, b) => b - a);
    for (const k of Object.keys(S.plays).map(Number)) if (k < (M.min || 0) - 1) S.plays[k].done = 1;
    const pl = ks.length ? S.plays[ks[0]] : null;
    if (pl) { pl.done = 1; if (!pl.seq.some(e => e.k === 'sh')) { const st = playSteps(S, pl, 6, false); if (st.length) { for (const z of st) z.am = 1; /* v227 */ S.queue.push(...st); S.fromPlay = (S.fromPlay || 0) + 1; return; } } } }
  const car = S.car && S.meta[S.car];
  if (S.pendCk) { // bola na bandeirinha esperando o próximo minuto do motor (cabeceio ou cruzamento)
    if (car && Math.min(...[[0, 0], [0, 1], [1, 0], [1, 1]].map(([qx, qy]) => Math.hypot(S.ball.x - qx, S.ball.y - qy))) > 0.04) { S.pendCk = null; return; }
    if (now - S.pendCk.at > ((S.lag || 0) > 0.8 ? 450 : 1100) /* v215 */ && car) { const sd = car.sd, tg = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== car.id).sort((a, b) => ((b.cb || 60) / 25 + Math.random()) - ((a.cb || 60) / 25 + Math.random()))[0]; S.pendCk = null; S.ckOpen = null; S.ckUsed = S.ckN || 0; /* v227: já foi cobrado: não sai de novo no minuto seguinte */ if (tg) S.queue.push({ k: 'cross', toId: tg.id, side: sd, dur: 700 }, { k: 'clr', side: other(sd), dur: 500 }); }
    return;
  }
  ambient(S, M, now);
}
// último minuto que o 2D já terminou de encenar (texto, estatísticas e gráfico andam junto)
export function doneMinute(S, M) {
  let lo = Infinity;
  for (const x of [S.step, ...S.queue, ...(S.musts || [])]) if (x && x.m != null && x.m < lo) lo = x.m;
  if (lo === Infinity) return M.min;
  return Math.max(M.min - 12, Math.min(M.min, lo - 1)); /* v227: com o relógio elástico, 9 minutos vazios passam em ~14 s */
}
export const goalKey = e => `${e.m}|${e.s}|${e.n}`;

// ---------- executa os lances e move todo mundo ----------
export function simStep(S, M, now, dt) {
  const B = S.ball; S.now = now; if (!S.wob) S.wob = {}; if (!S.ref) S.ref = { x: 0.45, y: 0.62, vx: 0, vy: 0, ph: 0, face: 1 };
  if (S.step && now >= S.step.t1) { const s = S.step; S.step = null; endStep(S, s, now); }
  // ritmo do desenho: ~3x o tempo real; quando os compromissos do motor atrasam, acelera aos poucos (sem cortar lance)
  { let lo = Infinity; for (const x of [S.step, ...S.queue, ...(S.musts || [])]) if (x && x.m != null && x.m < lo) lo = x.m;
    if (lo !== S._lo) { S._lo = lo; const mt = S.mAt || (S.mAt = {}); S._loAt = mt[lo] != null ? mt[lo] : now; }
    const lag = lo === Infinity ? 0 : Math.floor((now - S._loAt) / (S.rap ? 4600 /* v239: no Rápido o atraso conta em tempo de campo, senão toda jogada era encurtada */ : S.nom || 2500)) /* v227: atraso em tempo (um minuto vazio passa mais rápido e não conta igual) */, base = 0.671 /* v237: partida 4% mais rápida, junto com o relógio do servidor (era 0,645) */ /* v226: 7% mais rápido, junto com o relógio do servidor (era 0,6) */ * /* v199: ritmo fixo do desenho (não desacelera junto com o relógio do servidor; o relógio mais lento sobra para encenar) */ /* v198: 0.8 → 0.72, partida mais cadenciada */ (M.spell && M.spell.k === 'p' ? 1.08 : M.spell && M.spell.k === 't' ? 0.9 : 1) * (1 - clamp((M.min - 65) / 25, 0, 1) * 0.09); /* v188: fase de pressão acelera o desenho, jogo travado esfria, e depois dos 65' o ritmo cai até −9% */ /* v177: tudo 20% mais calmo (bola e jogadores) para dar tempo das animações e das transições */ // v147: com o relógio mais lento o desenho também fica mais calmo
    { /* v237: cronômetro da transmissão corre sem parar: calcula quanto falta para o próximo lance aparecer e distribui os minutos até lá (antes congelava em :59 esperando o lance e depois pulava vários minutos em menos de 1 s) */
      const hi = lo === Infinity ? M.min : Math.min(M.min, lo); if (S.ck == null || S.ck > M.min || M.min - S.ck > 30) { S.ck = Math.max(0, hi - 1); S.ckv = 0; }
      if (lo !== S._ckLo) { S._ckLo = lo; S._ckAt = now; const x = lo === Infinity ? null : (S.musts || []).find(q => q.m === lo) || S.queue.find(q => q.m === lo); S._ckE = !x ? 5000 : x.k === 'shot' ? (x.sk === 'pen' ? 19000 : x.sk === 'esc' ? 14000 : x.sk ? 13000 : x.quick ? 6500 : x.z === 'area' ? 9500 : 8000) : x.k === 'card' || x.k === 'inj' ? 7000 : x.k === 'xout' ? 4000 : 5500; }
      const gap = hi - S.ck, shot = S.step && S.step.shot && S.step.m === lo, qi = S.queue.findIndex(q => q.m === lo && (q.k === 'sh' || q.k === 'atk')), STP = { pa: 1300, dr: 1500, build: 2600, atk: 2600, sh: 500, cross: 1200, set: 4200, foul: 1800, fly: 1000 }; let rem;
      if (lo === Infinity) rem = S.still ? 1200 : Math.max(1500, S.mAt && S.mAt[M.min] != null ? S.mAt[M.min] + (S.tick || 2200) / 0.92 - now : 0); else if (shot) rem = 400;
      else if (qi >= 0) { rem = S.step && isFinite(S.step.t1) ? clamp(S.step.t1 - now, 0, 6000) : 0; for (let i = 0; i <= qi; i++) { const q = S.queue[i]; rem += STP[q.k] || q.dur || 600; } if (S.setp && now < S.setp.until) rem = Math.max(rem, S.setp.until - now); if (S.penRun && S.penRun.at > now) rem = Math.max(rem, S.penRun.at - now); rem = Math.max(500, rem); }
      else rem = Math.max((S.musts || []).some(q => q.m === lo && q.k === 'shot') ? 3500 : 900, S._ckAt + S._ckE - now);
      const v = clamp(Math.max(0, gap - (lo === Infinity ? 0.05 : shot ? 0.8 : 0.4)) / rem, 1 / 42000, shot ? 1 / 150 : S.still ? 1 / 340 : 1 / 450); S.ckv = (S.ckv || 0) + (v - (S.ckv || 0)) * Math.min(1, dt * (shot ? 12 : 3)); // minutos por ms
      if (dt > 0) S.ck = Math.max(S.ck, Math.min(hi - 1 / 60, S.ck + S.ckv * dt * 1000)); S.shM = Math.min(M.min, Math.floor(S.ck + 1e-9) + 1); }
    const goalW = (S.musts || []).some(x => x.key) || S.queue.some(x => x.key);
    const want = base * (1 + clamp((lag - 0.8) * 0.16, 0, 0.32) /* v182: começa a alcançar um pouco antes */ + clamp((lag - 2.5) * 0.12, 0, 0.2)) /* v168: passou de ~3 min de atraso, acelera mais um pouco (no máximo +50%) */ * (goalW && lag > 1 ? 1.1 : 1) * (S.rap ? 1.2 : 1) /* v239 */; /* v161: cadência — acelera no máximo 30% (antes até 95%, e o jogo vivia acelerado) */ S.tempo = (S.tempo || base) + (want - (S.tempo || base)) * Math.min(1, dt * 0.9); S.lag = lag; }
  if (S.penRun && S.penRun.fk && S.penRun.at > now + 5000 && !(S.setp && S.setp.type === 'falta' && now < S.setp.until + 3000)) S.penRun = null;
  if (S.penPl) penTick(S, now); /* v239 */
  { const wt = ((S.setp && S.setp.type === 'pen' && now < S.setp.until) || (S.pkm && S.penRun && now < S.penRun.at)) && !(S.step && (S.step.shot || S.step.pk)) ? 1 : 0; S.susp = (S.susp || 0) + (wt - (S.susp || 0)) * Math.min(1, dt * (wt ? 0.9 : 5)); } /* v235 */
  const T = S.tempo;
  if (S.car !== S._pc) { S._pc = S.car; S.carSince = now; } /* v188: desde quando o portador está com a bola (levanta a cabeça) */
  if (S.cardLater && now > S.cardLater.at && !(S.step && S.step.shot)) { S.label = { t: S.cardLater.t, n: S.cardLater.n, until: now + 2000 }; S.cardLater = null; } // cartão da jogada da vantagem
  if (S.chase && !S.car && !S.step && S.setp && S.setp.type === 'esc' && now < S.setp.until) S.setp.until = now; /* v215: bola solta depois do escanteio: acabou a jogada ensaiada, todo mundo pode ir na bola */
  if (S.chase && !S.car && now > S.chase.until + 500) { const id = S.chase.id; S.chase = null; if (S.meta[id]) { S.car = id; S.poss = S.meta[id].sd; } } /* v215: trava rara — bola solta depois de escanteio e ninguém pegava por 3+ s */
  const chasing = S.chase && !S.car && now < S.chase.until;
  if (!chasing && !S.step && !S.queue.length && !(S.cele && now < S.cele.until - 300) && !(S.ko && now < S.ko.until)) direct(S, M, now);
  if (!S.step && S.queue.length && !(S.cele && now < S.cele.until - 300) && !(chasing && !['reset', 'ko', 'rs', 'gk', 'set', 'pk', 'wait'].includes(S.queue[0].k))) { const q = S.queue.shift(); if (!q._t && q.dur) { q.dur = q.dur / (q.keep ? Math.sqrt(T) * 1.12 /* v226: as pausas também ficaram mais curtas */ : T); q._t = 1; } beginStep(S, q, now); if (S.step && S.step.m == null && q.m != null) S.step.m = q.m; }
  const st = S.step, poss = layout(S, M), list0 = () => Object.values(S.meta);
  const tgt = {};
  for (const o of Object.values(S.meta)) tgt[o.id] = [o.bx, o.by];
  // começo de jogo / volta do intervalo: todo mundo já aparece no lugar da saída de bola
  if (S.ko && S.ko.snap) { for (const o of Object.values(S.meta)) { const P = S.ps[o.id]; if (P) { P.x = o.bx; P.y = o.by; P.vx = P.vy = 0; } } S.ko.snap = false; }
  const car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
  const party = S.cele && now < S.cele.until;
  const fast = new Set();
  if (party) {
    let k = 0;
    for (const o of Object.values(S.meta)) {
      if (o.pos === 'GOL') continue; k++;
      tgt[o.id] = o.sd === S.cele.side ? (o.n === S.cele.by ? [S.cele.x, S.cele.y] : [S.cele.x + (S.cele.x > 0.5 ? -1 : 1) * Math.abs(Math.sin(k * 2.1)) * 0.02, S.cele.y + Math.cos(k * 1.7) * 0.028]) /* v182: todos colam em quem fez o gol */ : tf(o.home, 0.3 + (k % 4) * 0.04, 0.2 + (k % 7) * 0.09);
    }
  } else if (S.pkm) {
    // disputa de pênaltis: os dois times abraçados no meio-campo, o cobrador na marca, o goleiro na linha (gol da direita)
    let ih = 0, ia = 0;
    for (const o of Object.values(S.meta)) {
      if (o.off) continue;
      if (o.id === S.pkm.gk) { const dv = S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until; tgt[o.id] = dv ? [S.dive.x, S.dive.y] : S.penRun && now < S.penRun.at + 400 ? (([ux, uy]) => [1 - ux, uy])(penGkT(S, now)) : [0.997, 0.5]; /* v239: em cima da linha (ficava 1 m à frente) */ if (dv || Math.abs(S.ps[o.id].y - 0.5) * 68 > 4) fast.add(o.id); continue; }
      if (o.id === S.pkm.tk) { const pr = S.penRun && S.penRun.id === o.id && now < S.penRun.at + 200 ? S.penRun.at - now : null; tgt[o.id] = pr != null && S.penRun.st ? (([d2, l2]) => [0.885 - d2 / 105, 0.5 + l2 / 68])(penPath(S.penRun, pr)) /* v239 */ : pr != null ? (pr > 1200 ? [0.885 - 3.0 / 105, 0.5 + 1.2 / 68] : [0.885 - 0.35 / 105, 0.5 + 0.25 / 68]) : S.car === o.id ? [S.ps[o.id].x, S.ps[o.id].y] : [0.868, 0.5]; if (pr != null && pr <= 1200) fast.add(o.id); continue; } /* v214: corrida da cobrança */
      const j = o.sd === 'h' ? ih++ : ia++;
      tgt[o.id] = o.pos === 'GOL' ? [0.985, 0.5 + (o.sd === 'h' ? -1 : 1) * 12 / 68] : [o.sd === 'h' ? 0.488 : 0.512, 0.3 + j * 0.04];
    }
  } else if (st && st.k === 'rest') {
    // intervalo / fim de jogo: ninguém congela no meio do lance — no intervalo os times caminham para o túnel,
    // no fim eles se cumprimentam no meio-campo; a bola rola até o árbitro
    let k = 0;
    for (const o of Object.values(S.meta)) {
      k++;
      if (o.off) continue;
      const lane = o.sd === 'h' ? -1 : 1, j = (k * 37) % 11;
      tgt[o.id] = S.restKind === 'fim' ? [0.5 + lane * (0.03 + (j % 2) * 0.012), 0.26 + j * 0.047] : [0.5 + lane * (0.012 + (j % 3) * 0.012), 0.03 + (j % 4) * 0.018];
    }
  } else {
    // transição: quem perdeu a bola (e não está pressionando) volta correndo para o lugar dele no bloco — uma linha fixa,
    // nunca "12 m atrás de onde estou" (era isso que levava o time inteiro até a linha do gol)
    const lost = S.counter && now < S.counter.until ? S.counter.side && other(S.counter.side) : S.turn && now < S.turn.until ? S.turn.side : null;
    if (lost) for (const o of Object.values(S.meta)) {
      if (o.sd !== lost || o.off || o.pos === 'GOL') continue;
      const [x] = tf(o.home, S.ps[o.id].x, S.ps[o.id].y), [hx] = tf(o.home, o.bx, o.by);
      if (x > hx + (((lost === 'h' ? M.hty : M.aty) || {}).pe === 'recompor' ? 0 : 0.03)) fast.add(o.id); // está à frente do lugar dele: corre de volta (o alvo já é o lugar no bloco)
      { const [bxl] = tf(o.home, B.x, B.y); if (x > bxl + 0.02 && !(S.cpress && now < S.cpress.until && S.mkr && S.mkr.ids.slice(0, 2).includes(o.id))) { const [tx0, ty0] = tf(o.home, o.bx, o.by); tgt[o.id] = tf(o.home, Math.min(tx0, bxl - 0.04), ty0 + (0.5 - ty0) * 0.12); fast.add(o.id); } } /* v182: perdeu a bola — quem ficou à frente dela volta correndo para trás da linha da bola (o time inteiro recompõe, ninguém fica lá na frente) */
    }
    // apoio a quem está com a bola: um do lado, um na diagonal à frente e um atrás (triângulos), sem passar da linha do impedimento
    if (car && car.pos !== 'GOL' && !(S.setp && now < S.setp.until) && !(S.restart && now < S.restart.until) && !(S.ko && now < S.ko.until) && !party) {
      const P0 = S.ps[car.id], [cx, cy] = tf(car.home, P0.x, P0.y), off = (S.offLine && S.offLine[car.sd]) || 0.9;
      offTick(S, M, car, cx, cy, off, now); /* v239 */
      if (!S.sup || S.sup.car !== car.id || now > S.sup.until) S.sup = { car: car.id, ids: [], until: now + 1300, inS: S.sup && S.sup.car === car.id ? S.sup.inS : (cy < 0.5 ? 1 : -1) };
      if (Math.abs(cy - 0.5) > 0.07) S.sup.inS = cy < 0.5 ? 1 : -1; const inS = S.sup.inS;
      const slots = [[cx - 0.01, cy + inS * 0.14], [Math.min(cx + 0.11, off - 0.01, 0.84), cy + inS * 0.08]];
      if (cx > 0.25) slots.push([cx - 0.1, cy + inS * 0.05]);
      const used = new Set([car.id]);
      for (let si = 0; si < slots.length; si++) {
        let [sx, sy] = slots[si];
        { // v160: a vaga de apoio procura o espaço livre por perto (longe do marcador e com a linha do passe limpa)
          const opq = Object.values(S.meta).filter(o => o.sd !== car.sd && !o.off).map(o => tf(car.home, S.ps[o.id].x, S.ps[o.id].y));
          const val = (x, y) => { let mk = 9, ln = 9; for (const [ox, oy] of opq) { mk = Math.min(mk, Math.hypot((ox - x) * 105, (oy - y) * 68)); for (let t = 0.25; t <= 0.8; t += 0.18) ln = Math.min(ln, Math.hypot((cx + (x - cx) * t - ox) * 105, (cy + (y - cy) * t - oy) * 68)); } return Math.min(mk, 8) * 0.6 + Math.min(ln, 5) - Math.hypot((x - sx) * 105, (y - sy) * 68) * 0.12; };
          let bv = val(sx, sy), bx2 = sx, by2 = sy;
          for (let a2 = 0; a2 < 6.28; a2 += 1.047) for (const r2 of [0.035, 0.065]) { const x2 = clamp(sx + Math.cos(a2) * r2 * 0.75, 0.06, si === 1 ? Math.min(0.84, off - 0.01) : 0.9), y2 = clamp(sy + Math.sin(a2) * r2, 0.05, 0.95), v2 = val(x2, y2); if (v2 > bv) { bv = v2; bx2 = x2; by2 = y2; } }
          const pv = S.sup.pt && S.sup.pt[si]; if (pv && Math.hypot((pv[0] - bx2) * 105, (pv[1] - by2) * 68) < 3) { bx2 = pv[0]; by2 = pv[1]; } // não fica trocando de ponto toda hora
          (S.sup.pt || (S.sup.pt = []))[si] = [bx2, by2]; sx = bx2; sy = by2;
        }
        const [fx, fy] = tf(car.home, clamp(sx, 0.06, 0.9), clamp(sy, 0.05, 0.95));
        let best = null, bd = 0.34;
        const keep = S.sup.ids[si] && S.meta[S.sup.ids[si]]; // quem já estava nessa vaga continua nela
        if (keep && !keep.off && !used.has(keep.id) && !S.runs[keep.id] && Math.hypot(keep.bx - fx, keep.by - fy) < 0.42) best = keep;
        else for (const o of Object.values(S.meta)) { if (o.sd !== car.sd || o.off || o.pos === 'GOL' || used.has(o.id) || S.runs[o.id]) continue; const d = Math.hypot(o.bx - fx, o.by - fy); if (d < bd) { bd = d; best = o; } }
        S.sup.ids[si] = best ? best.id : null;
        if (best) { used.add(best.id); tgt[best.id] = [fx * 0.85 + best.bx * 0.15, fy * 0.85 + best.by * 0.15]; if (Math.hypot(S.ps[best.id].x - tgt[best.id][0], S.ps[best.id].y - tgt[best.id][1]) > 0.09) fast.add(best.id); } // longe do apoio: corre para se oferecer
      }
    }
    if (!car && !party && st && st.k === 'fly' && st.src === 'pa' && st.toId && !st.shot && !st.pk && !st.rs && S.meta[st.toId] && S.meta[st.toId].pos !== 'GOL' && !(S.setp && now < S.setp.until)) { const rc = S.meta[st.toId], [rx, ry] = tf(rc.home, st.x1, st.y1); offTick(S, M, rc, rx, ry, (S.offLine && S.offLine[rc.sd]) || 0.9, now, 1); } /* v239: o lateral já sai enquanto a bola viaja */
    if (car && !party && S.overlap && now < S.overlap.until && S.meta[S.overlap.id] && S.meta[S.overlap.id].sd === car.sd && !(S.setp && now < S.setp.until)) { /* v239: o volante cobre o lateral que subiu */
      const f = S.meta[S.overlap.id], vo = Object.values(S.meta).find(o => o.sd === car.sd && !o.off && o.pp === 'VOL' && o.id !== car.id && !S.runs[o.id]); if (vo) { const [vx0, vy0] = tf(vo.home, vo.bx, vo.by), [, fy0] = tf(f.home, f.bx, f.by); tgt[vo.id] = tf(vo.home, Math.min(vx0, tf(car.home, B.x, 0)[0] - 0.1), vy0 + (fy0 - vy0) * 0.6); } }
    /* v226: quem vai receber o próximo passe se apresenta antes de a bola sair (chega mais perto se está longe e sai de trás do marcador) */
    if (car && !party && !(S.setp && now < S.setp.until) && !(S.restart && now < S.restart.until) && !(S.ko && now < S.ko.until) && !S.pendCk) {
      const nq = S.queue.slice(0, 3).find(q => q.k === 'pa' || q.k === 'cross' || q.k === 'tk'), rc = nq && nq.k === 'pa' && !nq.through && !nq.thrLost && !nq.cut && !nq.cross && nq.to && nq.side === car.sd ? S.meta[nq.to] : null;
      if (rc && !rc.off && rc.id !== car.id && rc.pos !== 'GOL' && !S.runs[rc.id]) {
        const Pc = S.ps[car.id], Q = S.ps[rc.id];
        if (!S.prs || S.prs.id !== rc.id || now > S.prs.until) {
          const dx = (Q.x - Pc.x) * 105, dy = (Q.y - Pc.y) * 68, dm = Math.hypot(dx, dy) || 1, go = dm > 16 ? Math.max(13, dm - 11) : dm < 7 ? 9 : dm, bx0 = dx / dm * go, by0 = dy / dm * go, op = list0().filter(o => o.sd !== car.sd && !o.off).map(o => [(S.ps[o.id].x - Pc.x) * 105, (S.ps[o.id].y - Pc.y) * 68]);
          const val = (x, y) => { let ln = 9, mk = 9; for (const [ox, oy] of op) { mk = Math.min(mk, Math.hypot(ox - x, oy - y)); for (let t = 0.2; t <= 0.85; t += 0.13) ln = Math.min(ln, Math.hypot(x * t - ox, y * t - oy)); } return Math.min(ln, 4) * 1.2 + Math.min(mk, 7) * 0.6 - Math.hypot(x - dx, y - dy) * 0.08 - Math.hypot(x - bx0, y - by0) * 0.12; };
          let b = [bx0, by0], bv = val(bx0, by0); for (let a2 = 0; a2 < 6.2; a2 += 0.785) for (const r2 of [3, 6]) { const x = bx0 + Math.cos(a2) * r2, y = by0 + Math.sin(a2) * r2, v = val(x, y); if (v > bv + 0.15) { bv = v; b = [x, y]; } }
          let ex = clamp(Pc.x + b[0] / 105, 0.03, 0.97); const ey = clamp(Pc.y + b[1] / 68, 0.04, 0.96), ofl = (S.offLine && S.offLine[car.sd]) || 0.9, [ux0] = tf(car.home, ex, ey), [cu] = tf(car.home, Pc.x, Pc.y); if (ux0 > 0.5 && ux0 > cu && ux0 > ofl - 0.006) ex = tf(car.home, Math.max(cu, ofl - 0.008), 0)[0];
          S.prs = { id: rc.id, x: ex, y: ey, until: now + 900 };
        }
        tgt[rc.id] = [S.prs.x, S.prs.y]; if (Math.hypot((Q.x - S.prs.x) * 105, (Q.y - S.prs.y) * 68) > 4) fast.add(rc.id);
      }
    }
    if (car && !party && !(S.setp && now < S.setp.until)) { const fq = S.queue.slice(0, 3).find(q => q.k === 'foul'); if (fq && car.sd !== fq.side) { const fo = (fq.n && list0().find(o => o.sd === fq.side && !o.off && o.n === fq.n && o.pos !== 'GOL')) || nearest(S, fq.side, S.ps[car.id]); if (fo) { tgt[fo.id] = [S.ps[car.id].x, S.ps[car.id].y]; fast.add(fo.id); S.foulBy = { id: fo.id, until: now + 100 }; } } } /* v226: quem vai fazer a falta já chega perseguindo o portador (antes a jogada parava até ele chegar) */
    // corridas combinadas (o finalizador entra na área)
    for (const [id, r] of Object.entries(S.runs)) { if (now > r.until && r.next && S.meta[id]) { S.runs[id] = { x: r.next.x, y: r.next.y, until: now + r.next.ms }; continue; } if (now > r.until || !S.meta[id]) { delete S.runs[id]; continue; } if (S.car !== id) { tgt[id] = [r.x, r.y]; fast.add(id); } }
    const ball = car ? S.ps[car.id] : st && st.k === 'fly' ? { x: st.x1, y: st.y1 } : B;
    // marcação: com gatilho (recebeu de costas, foi para a lateral, dominou mal, zagueiro/goleiro pressionado lá atrás) o time aperta:
    // o primeiro dá o bote, o segundo fecha a linha de passe e o terceiro cobre. Sem gatilho, o primeiro só acompanha (contém)
    // e o vizinho faz a cobertura atrás dele.
    const att = car ? car.sd : st && st.k === 'fly' && st.toId && S.meta[st.toId] ? S.meta[st.toId].sd : null;
    if (att) {
      const dsd = other(att), dty0 = (dsd === 'h' ? M.hty : M.aty) || {}, gsD = gameState(S, M, dsd), dty = gsD.psh > 0.6 && !dty0.pr ? Object.assign({}, dty0, { pr: 1 }) : dty0; /* v239: perdendo no fim, aperta a saída deles */
      // quem dá o bote: o mais perto, mas zagueiro/lateral só sai da linha se a bola está na zona dele (senão vai o meio-campista)
      const bxD = tf(dsd === 'h', ball.x, ball.y)[0], pen = o => (o.li === 1 && bxD > tf(o.home, o.bx, o.by)[0] + 0.12 ? 0.05 : 0);
      let def = Object.values(S.meta).filter(o => o.sd === dsd && !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], ball) + pen(a) - dist(S.ps[b.id], ball) - pen(b));
      if (S.mkr && S.mkr.sd === dsd && now < S.mkr.until) { // papéis fixos por um instante: evita dois marcadores trocando de função a cada quadro
        const old = S.mkr.ids.map(id => S.meta[id]).filter(o => o && !o.off && o.sd === dsd);
        if (old.length && !(def[0] && old[0] && def[0] !== old[0] && dist(S.ps[def[0].id], ball) < dist(S.ps[old[0].id], ball) - 0.035)) def = old.concat(def.filter(o => !old.includes(o)));
        else S.mkr = { sd: dsd, ids: def.slice(0, 3).map(o => o.id), until: now + 700 };
      } else S.mkr = { sd: dsd, ids: def.slice(0, 3).map(o => o.id), until: now + 700 };
      if (car) {
        const P0 = S.ps[car.id], [cx, cy] = tf(car.home, P0.x, P0.y), back = (car.home ? -P0.vx : P0.vx) > 0.03;
        const trig = back || Math.abs(cy - 0.5) > 0.36 || (S.lastPass && now - S.lastPass < 350 && def[0] && dist(S.ps[def[0].id], P0) < 0.08) || (cx < (dty.pr ? 0.5 : 0.28) && def[0] && dist(S.ps[def[0].id], P0) < (dty.pr ? 0.16 : 0.12)); /* pressão alta: aperta a saída deles lá no alto */
        if (trig && !(S.pressT && S.pressT.side === dsd && now < S.pressT.until)) S.pressT = { side: dsd, until: now + (dty.pr ? 2200 : 1200) };
      }
      const pressing = S.pressT && S.pressT.side === dsd && now < S.pressT.until;
      const own = tf(dsd === 'h', 0, 0.5), gx = own[0] - ball.x, gy = own[1] - ball.y, gd = Math.hypot(gx, gy) || 1, ux = gx / gd, uy = gy / gd;
      const delay = !pressing && S.counter && now < S.counter.until && S.counter.side === att && car; // contra-ataque: o último segura, recua de frente e espera ajuda
      if (def[0]) { const r0 = pressing ? 0.019 : delay ? 0.07 : 0.045 + 0.02 * gsD.ret /* v239: ganhando, contém em vez de dar o bote */; tgt[def[0].id] = [ball.x + ux * r0, ball.y + uy * r0]; if (pressing || delay) fast.add(def[0].id); if (delay && (!S.dly || now > S.dly) && Math.random() < 0.02) { S.dly = now + 4000; S.label = { t: 'segura', n: def[0].n, until: now + 1000 }; } }
      if (def[1]) {
        if (pressing && car) { // fecha a linha de passe para o companheiro mais perto
          const m = Object.values(S.meta).filter(o => o.sd === att && !o.off && o.id !== car.id && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], ball) - dist(S.ps[b.id], ball))[0];
          if (m) { const Q = S.ps[m.id]; tgt[def[1].id] = [ball.x + (Q.x - ball.x) * 0.45, ball.y + (Q.y - ball.y) * 0.45]; fast.add(def[1].id); }
        } else { // cobertura: atrás e por dentro de quem foi na bola, mas sem afundar além da linha da defesa
          const b0 = tgt[def[0] ? def[0].id : def[1].id], d1 = def[1]; let cx1 = b0[0] + ux * 0.05, cy1 = b0[1] + uy * 0.05 + (0.5 - b0[1]) * 0.18;
          if (d1.li === 1) { const [lx] = tf(d1.home, d1.bx, d1.by), [qx, qy] = tf(d1.home, cx1, cy1); [cx1, cy1] = tf(d1.home, Math.max(qx, lx - 0.03), qy); }
          tgt[d1.id] = [cx1, cy1];
        }
      }
      if (def[2] && pressing && def[0]) { const b0 = tgt[def[0].id]; tgt[def[2].id] = [b0[0] + ux * 0.07, b0[1] + uy * 0.07 + (0.5 - b0[1]) * 0.12]; }
      if (def[0] && def[0].li === 1 && car) { /* v182: cobertura — o zagueiro/lateral que saiu no bote deixa um buraco: o vizinho da linha fecha o espaço e o volante encosta na linha */
        const d0 = def[0], [lx0, ly0] = tf(d0.home, d0.bx, d0.by), [qx0] = tf(d0.home, S.ps[d0.id].x, S.ps[d0.id].y);
        if (qx0 > lx0 + 0.04) {
          const nbs = Object.values(S.meta).filter(o => o.sd === dsd && !o.off && o.li === 1 && o.id !== d0.id && !(def[1] && o.id === def[1].id)).map(o => [o, tf(o.home, o.bx, o.by)]).sort((a, b) => Math.abs(a[1][1] - ly0) - Math.abs(b[1][1] - ly0));
          if (nbs[0]) { const [o, [nx, ny]] = nbs[0]; tgt[o.id] = tf(o.home, nx - 0.012, ny + (ly0 - ny) * 0.45); }
          const vo = Object.values(S.meta).filter(o => o.sd === dsd && !o.off && (o.pp === 'VOL' || o.rl === 'des') && !(def[1] && o.id === def[1].id) && !(def[2] && o.id === def[2].id))[0];
          if (vo) { const [vx0, vy0] = tf(vo.home, vo.bx, vo.by); tgt[vo.id] = tf(vo.home, Math.min(vx0, lx0 + 0.035), vy0 + (ly0 - vy0) * 0.5); fast.add(vo.id); }
          if (nbs[0] && (!S.cobT || now > S.cobT) && Math.random() < 0.01) { S.cobT = now + 9000; gest(S, nbs[0][0].id, 'side', ly0 > 0.5 ? 1 : -1, now, 800); }
        }
      }
      // armadilha na lateral: com a bola encostada na linha, um aperta, outro fecha por dentro e o terceiro tranca a linha para frente
      if (pressing && car && def[1] && def[2]) {
        const P0 = S.ps[car.id], [cx, cy] = tf(car.home, P0.x, P0.y);
        if (Math.abs(cy - 0.5) > 0.32 && cx > 0.2 && cx < 0.8) {
          const fwd = car.home ? 1 : -1;
          tgt[def[1].id] = [P0.x - fwd * 0.01, P0.y + (0.5 - P0.y) * 0.22]; fast.add(def[1].id); // fecha por dentro
          tgt[def[2].id] = [P0.x + fwd * 0.07, P0.y + (0.5 - P0.y) * 0.08]; fast.add(def[2].id); // tranca a linha para frente
          if (!S.trap || now > S.trap.until) { S.trap = { until: now + 2500 }; if (Math.random() < 0.5) S.label = { t: 'trap', n: def[0].n, until: now + 1000 }; }
        }
      }
    }
    for (const dsd of ['h', 'a']) { // marcação individual: um volante/zagueiro gruda no craque deles, pelo lado do gol
      const dty = (dsd === 'h' ? M.hty : M.aty) || {}, oty = (dsd === 'h' ? M.aty : M.hty) || {}, star = oty.star && S.meta[oty.star] && !S.meta[oty.star].off ? oty.star : null;
      if (!dty.mk || !star || S.car === star || (S.setp && now < S.setp.until) || (S.ko && now < S.ko.until)) continue;
      S.mkm = S.mkm || {};
      let mk = S.mkm[dsd] && S.meta[S.mkm[dsd]] && !S.meta[S.mkm[dsd]].off ? S.mkm[dsd] : null;
      if (!mk) { const c = Object.values(S.meta).filter(o => o.sd === dsd && !o.off && (o.pp === 'VOL' || o.pp === 'ZAG' || o.pp === 'MC')).sort((a, b) => dist(S.ps[a.id], S.ps[star]) - dist(S.ps[b.id], S.ps[star]))[0]; mk = c ? c.id : null; S.mkm[dsd] = mk; }
      if (!mk || (S.mkr && S.mkr.sd === dsd && S.mkr.ids[0] === mk)) continue;
      const Q = S.ps[star], g0 = tf(dsd === 'h', 0, 0.5), gd = Math.hypot(g0[0] - Q.x, g0[1] - Q.y) || 1;
      if (tf(dsd === 'h', Q.x, Q.y)[0] < 0.62) { tgt[mk] = [Q.x + (g0[0] - Q.x) / gd * 0.022, Q.y + (g0[1] - Q.y) / gd * 0.022]; if (dist(S.ps[mk], Q) > 0.05) fast.add(mk); }
    }
    if (st && st.k === 'tk' && st.tk) { // disputa de ombro: corre colado ao lado do portador antes de tirar a bola
      const V = S.ps[st.vic], T0 = S.ps[st.tk], sp0 = Math.hypot(V.vx, V.vy) || 1;
      if (st.shd && now < st.t0 + (st.t1 - st.t0) * 0.7) { const nx = -V.vy / sp0, ny = V.vx / sp0, sg = (T0.x - V.x) * nx + (T0.y - V.y) * ny > 0 ? 1 : -1; tgt[st.tk] = [V.x + nx * sg * 0.012 + V.vx * 0.08, V.y + ny * sg * 0.012 + V.vy * 0.08]; }
      else { const [kx, ky] = toM(V, T0.x, T0.y); tgt[st.tk] = [V.x + kx * 0.5 / 105, V.y + ky * 0.5 / 68]; } /* v239: chega encostando (antes entrava dentro do corpo dele) */ fast.add(st.tk); }
    if (S.cpress && !S.cpress.adj) { S.cpress.adj = 1; const pe = ((S.cpress.side === 'h' ? M.hty : M.aty) || {}).pe; if (pe === 'recompor') S.cpress.until = 0; else if (pe === 'contra') { S.cpress.until += 900; S.cpress.n = 3; } } // instrução "ao perder a bola"
    if (S.cpress && now < S.cpress.until && S.car && S.meta[S.car] && S.meta[S.car].sd !== S.cpress.side) {
      const C = S.ps[S.car]; Object.values(S.meta).filter(o => o.sd === S.cpress.side && !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], C) - dist(S.ps[b.id], C)).slice(0, S.cpress.n || 2).forEach((o, i) => { tgt[o.id] = i ? [C.x + (S.ps[o.id].x - C.x) * 0.5, C.y + (S.ps[o.id].y - C.y) * 0.5] : [C.x, C.y]; fast.add(o.id); });
    }
    if (S.duel && now < S.duel.until && S.meta[S.duel.def]) { tgt[S.duel.def] = [S.duel.x, S.duel.y]; fast.add(S.duel.def); }
    if (st && st.k === 'foul' && S.ps[st.vic]) { { const Vf = S.ps[st.vic], Ff = S.ps[st.fo], [kx, ky] = Ff ? toM(Vf, Ff.x, Ff.y) : [0, 0]; tgt[st.fo] = [Vf.x + kx * 0.45 / 105, Vf.y + ky * 0.45 / 68]; } fast.add(st.fo); }
    if (S.down && now < S.down.until && S.ps[S.down.id]) tgt[S.down.id] = [S.ps[S.down.id].x, S.ps[S.down.id].y]; // quem sofreu fica no chão um instante
    if (S.down2 && now < S.down2.until && S.ps[S.down2.id] && S.down2.id !== S.car) tgt[S.down2.id] = [S.ps[S.down2.id].x, S.ps[S.down2.id].y];
    if (st && st.k === 'fly' && st.toId && S.meta[st.toId]) { tgt[st.toId] = [st.x1, st.y1]; fast.add(st.toId); }
    if (S.chase && !S.car && S.meta[S.chase.id]) { const cP = S.ps[S.chase.id]; tgt[S.chase.id] = [B.x, B.y]; fast.add(S.chase.id); if (Math.hypot(cP.x - B.x, cP.y - B.y) < 0.014 || now > S.chase.until) { S.car = S.chase.id; S.poss = S.meta[S.chase.id].sd; S.chase = null; } }
    else if (S.chase && (S.car || !S.meta[S.chase.id])) S.chase = null;
    if (car) {
      if (st && st.k === 'dr') { tgt[car.id] = [st.tx, st.ty]; fast.add(car.id); if (st.fin && Math.hypot((S.ps[car.id].x - st.tx) * 105, (S.ps[car.id].y - st.ty) * 68) < 1) st.t1 = now; /* v235: chegou, segue o lance */ }
      else if (S.penRun && S.penRun.id === car.id && now < S.penRun.at + 200 && (!S.penRun.fk || (S.setp && S.setp.type === 'falta' && now < S.setp.until))) { /* v214: corrida do pênalti — espera 3 m atrás da bola, um pouco de lado, e corre para a bola no último 1,2 s */
        const tl = S.penRun.at - now, [bx0, by0] = tf(car.home, 0.885, 0.5), sgn = S.penRun.sd || 1;
        const u = clamp((1400 - tl) / 1080, 0, 1), dr = 3.4 - 3.4 * u, lt = 1.3 - 1.2 * u; void bx0; void by0; if (S.penRun.fk) { const [ux, uy] = tf(car.home, S.penRun.bx, S.penRun.by), gx = (1 - ux) * 105, gy = (0.5 - uy) * 68, gl = Math.hypot(gx, gy) || 1, ex = gx / gl, ey = gy / gl, d1 = dr * 0.9, l1 = sgn * lt; tgt[car.id] = tf(car.home, ux + (-ex * d1 - ey * l1) / 105, uy + (-ey * d1 + ex * l1) / 68); } else if (S.penRun.st) { const [d2, l2] = penPath(S.penRun, tl); tgt[car.id] = tf(car.home, 0.885 - d2 / 105, 0.5 + l2 / 68); } else tgt[car.id] = tf(car.home, 0.885 - dr / 105, 0.5 + sgn * lt / 68); if (tl <= 1400) fast.add(car.id); } /* v235: corrida mais longa e cadenciada, acompanhando a animação */
      else if (S.setp && now < S.setp.until && S.setp.taker === car.id && (S.setp.type === 'esc' || S.setp.type === 'falta') && ((st && st.tkw && st.t1 - now < 620) || (S.setp.up && now < S.setp.up))) { S.setp.up = now + 1500; const Q = S.ps[car.id], ddx = (Q.x - B.x) * 105, ddy = (Q.y - B.y) * 68, dl = Math.hypot(ddx, ddy) || 1; tgt[car.id] = dl < 0.6 ? [Q.x, Q.y] : [B.x + ddx / dl * 0.45 / 105, B.y + ddy / dl * 0.45 / 68]; fast.add(car.id); }
      else if ((S.setp && now < S.setp.until) || S.pendCk || (S.restart && now < S.restart.until)) tgt[car.id] = [S.ps[car.id].x, S.ps[car.id].y];
      else if (S.trn && S.trn.id === car.id && now < S.trn.until) tgt[car.id] = [S.ps[car.id].x, S.ps[car.id].y]; /* v239: freia para girar e tocar */
      else if (car.pos !== 'GOL') { const P = S.ps[car.id], [cx] = tf(car.home, P.x, P.y); tgt[car.id] = cx < 0.7 ? [P.x + (car.home ? 0.012 : -0.012), P.y] : [P.x, P.y + (0.5 - P.y) * 0.01]; } // perto da área ele segura e protege, não entra sozinho
      else tgt[car.id] = [S.ps[car.id].x, S.ps[car.id].y];
    }
    // bola parada: barreira, área cheia no escanteio, todo mundo fora da área no pênalti
    if (S.setp && car && car.sd !== S.setp.side) { S.setp = null; S.pendCk = null; } // a bola já é do outro time: acabou a bola parada
    if (S.setp && now < S.setp.until && S.setp.type !== 'rs') {
      const sp = S.setp, sh = sp.side === 'h';
      // como no futebol: quem ataca deixa 2 zagueiros atrás, quem defende deixa um atacante lá na frente
      /* v227: sobe o zagueiro bom de cabeça; os laterais e o outro zagueiro seguram atrás (antes era o contrário: laterais na área e zagueiros parados) e um meia fica na entrada da área para o rebote */
      if (!sp.bk) {
        const tq = S.queue.find(q => q.k === 'cross' && q.toId), me = Object.values(S.meta).filter(o => o.sd === sp.side && !o.off && o.pos !== 'GOL' && o.id !== sp.taker && !(tq && o.id === tq.toId) && !S.queue.some(q => q.k === 'sh' && q.shooter === o.id));
        const zg = me.filter(o => o.li === 1 && o.pp !== 'LD' && o.pp !== 'LE').sort((a, b) => (a.cb || 60) - (b.cb || 60)), lt = me.filter(o => o.pp === 'LD' || o.pp === 'LE'), vl = me.filter(o => o.li === 2).sort((a, b) => (b.pp === 'VOL' ? 1 : 0) - (a.pp === 'VOL' ? 1 : 0) || (a.cb || 60) - (b.cb || 60));
        const bk = lt.concat(zg.slice(0, Math.max(1, zg.length - 1)), vl).slice(0, 3); sp.bk = bk.map(o => o.id); const rb = vl.filter(o => !sp.bk.includes(o.id)).sort((a, b) => (b.fo || 60) - (a.fo || 60))[0]; sp.rb = rb ? rb.id : null;
      }
      const attBack = new Set(sp.bk);
      const defUp = Object.values(S.meta).filter(o => o.sd !== sp.side && !o.off && o.li === 3).sort((a, b) => tf(b.home, b.bx, b.by)[0] - tf(a.home, a.bx, a.by)[0])[0];
      let i = 0, ab = 0;
      // v143: falta perto da área com dois na bola (o cobrador e um companheiro ao lado, para confundir a barreira)
      if (sp.type === 'falta' && sp.second === undefined) { const bb = S.ball; sp.second = (Object.values(S.meta).filter(o => o.sd === sp.side && !o.off && o.pos !== 'GOL' && o.id !== sp.taker && o.li >= 2).sort((a, b) => dist(S.ps[a.id], bb) - dist(S.ps[b.id], bb))[0] || {}).id || null; }
      for (const o of Object.values(S.meta)) {
        if (o.off || o.pos === 'GOL' || o.id === sp.taker || (st && st.k === 'fly' && st.toId === o.id) || (S.chase && S.chase.id === o.id)) continue;
        i++;
        const w = sp.wall.indexOf(o.id), att2 = o.sd === sp.side;
        let p;
        if (sp.type === 'pen') { p = [0.78 - (i % 3) * 0.025, 0.24 + ((i * 0.37) % 0.52)]; if (st && st.k === 'fly' && st.pn && now > st.t0 + 90 && Math.abs(p[1] - 0.5) < 0.2) { p = [0.885 + (i % 3) * 0.012, 0.5 + (p[1] - 0.5) * 0.8]; fast.add(o.id); } } /* v239 */
        else if (sp.type === 'falta' && w >= 0) { tgt[o.id] = [sp.wx, sp.wy + (w - 1.5) * 0.026]; continue; }
        else if (sp.type === 'falta' && sp.second === o.id) { const bb = S.ball; tgt[o.id] = [bb.x + (sh ? -0.012 : 0.012), bb.y + (bb.y < 0.5 ? 0.018 : -0.018)]; continue; }
        else if (sp.type !== 'pen' && attBack.has(o.id)) { const n = sp.bk.indexOf(o.id); ab++; p = [n === 1 ? 0.56 : 0.52, 0.3 + n * 0.2]; } else if (sp.type !== 'pen' && sp.rb === o.id) p = [0.795, 0.5 + (S.ball.y < 0.5 === sh ? 0.05 : -0.05)];
        else if (sp.type !== 'pen' && defUp && o.id === defUp.id) p = [0.5, 0.55];
        else p = [0.86 + ((i * 0.13) % 0.09) - (att2 ? 0 : 0.012), 0.33 + ((i * 0.29) % 0.34)];
        tgt[o.id] = tf(sh, ...p);
      }
      if (sp.type === 'esc' || sp.type === 'falta') { // quem defende: zona nos postes (escanteio) e marcação individual nos atacantes da área
        const attIn = Object.values(S.meta).filter(o => o.sd === sp.side && !o.off && o.pos !== 'GOL' && o.id !== sp.taker && !attBack.has(o.id) && tgt[o.id] && tf(sh, ...tgt[o.id])[0] > 0.8);
        const defs = Object.values(S.meta).filter(o => o.sd !== sp.side && !o.off && o.pos !== 'GOL' && !(defUp && o.id === defUp.id) && sp.wall.indexOf(o.id) < 0);
        const free = new Set(defs.map(o => o.id));
        if (sp.type === 'esc') for (const yP of [0.455, 0.545]) { const z = defs.filter(o => free.has(o.id)).sort((a, b) => dist(S.ps[a.id], { x: tf(sh, 0.985, yP)[0], y: tf(sh, 0.985, yP)[1] }) - dist(S.ps[b.id], { x: tf(sh, 0.985, yP)[0], y: tf(sh, 0.985, yP)[1] }))[0]; if (z) { free.delete(z.id); tgt[z.id] = tf(sh, 0.982, yP); } }
        for (const a of attIn) { const m = defs.filter(o => free.has(o.id)).sort((x, y) => dist(S.ps[x.id], S.ps[a.id]) - dist(S.ps[y.id], S.ps[a.id]))[0]; if (!m) break; free.delete(m.id); const [ax, ay] = tf(sh, ...tgt[a.id]); tgt[m.id] = tf(sh, Math.min(ax + 0.014, 0.97), ay + (0.5 - ay) * 0.15); }
      }
    }
    // goleiro: na linha do gol, acompanha a bola e sai um pouco quando ela chega perto
    for (const o of Object.values(S.meta)) if (o.pos === 'GOL' && S.car !== o.id) {
      const dv = S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until;
      if (dv) { tgt[o.id] = [S.dive.x, S.dive.y]; fast.add(o.id); continue; } // mergulho
      if (st && st.k === 'fly' && st.toId === o.id) continue;
      if (S.runs[o.id] && now < S.runs[o.id].until) continue; // indo buscar a bola (tiro de meta)
      if (S.chase && S.chase.id === o.id && !S.car) continue; // goleiro indo na bola solta (recuo)
      const [bx, by] = tf(o.home, B.x, B.y);
      const vx = Math.max(0.02, bx), vy = by - 0.5, vd = Math.hypot(vx, vy) || 1, rr = clamp(0.012 + Math.min(vd, 0.6) * 0.045, 0.012, 0.035); /* v205: goleiro mais perto do gol (antes até 0,06) */
      let gx = 0.008 + vx / vd * rr, gy = clamp(0.5 + vy / vd * rr * 1.4, 0.458, 0.542); // fecha o ângulo: na linha entre a bola e o meio do gol
      if (bx > 0.45) { gx = 0.035 + Math.min(1, (bx - 0.45) / 0.45) * 0.12; gy = 0.5 + (by - 0.5) * 0.12; } // time dele no ataque: adianta e vira líbero
      // cara a cara: atacante com a bola na área, o goleiro sai para fechar o ângulo
      if (car && car.sd !== o.sd && bx < 0.18 && Math.abs(by - 0.5) < 0.24) { gx = Math.min(0.05, 0.015 + bx * 0.25); gy = clamp(0.5 + (by - 0.5) * 0.6, 0.43, 0.57); /* v205: sai menos no cara a cara (antes até 0,085) */ fast.add(o.id); }
      if (S.setp && now < S.setp.until && S.setp.side !== o.sd && S.setp.type === 'pen') { { const [ux, uy] = penGkT(S, now); tgt[o.id] = tf(o.home, ux, uy); } /* v239: provoca na linha e arma o pulo */ /* v214: balanço mais lento e curto (antes tremia) */ /* v201: em cima da linha (antes 1 m à frente) */ fast.add(o.id); continue; } /* v200: goleiro se mexe na linha (±0,6 m) esperando o pênalti */
      if (S.setp && now < S.setp.until && S.setp.side !== o.sd && S.setp.type === 'falta') { gx = 0.022; gy = 0.5 + (by < 0.5 ? -0.018 : 0.018); }
      // escanteio (ou bola na bandeirinha) contra ele: em cima da linha, um passo para o primeiro pau
      if ((bx < 0.06 && Math.abs(by - 0.5) > 0.3) || (S.setp && S.setp.type === 'esc' && S.setp.side !== o.sd) || (S.pendCk && S.pendCk.side !== o.sd)) { gx = 0.022; gy = 0.5 + (by < 0.5 ? -0.028 : 0.028); }
      tgt[o.id] = tf(o.home, gx, gy);
    }
  }
  if (!S.tgs) S.tgs = {};
  for (const o of Object.values(S.meta)) {
    const t = tgt[o.id]; if (!t) continue; const g = S.tgs[o.id];
    const exact = o.id === S.car || (st && st.k === 'fly' && st.toId === o.id) || (S.dive && S.dive.id === o.id) || (S.ko && S.ko.snap) || S.pkm || (st && st.k === 'tk' && st.tk === o.id);
    if (!g || exact || Math.hypot(t[0] - g[0], t[1] - g[1]) > 0.3) { S.tgs[o.id] = [t[0], t[1]]; continue; }
    const k = Math.min(1, dt * (fast.has(o.id) ? 9 : (2.4 + ((o.dc || 62) - 40) * 0.035) * (S.wob && S.wob[o.id] ? 0.7 + S.wob[o.id][2] * 0.3 : 1))) /* v226 */; g[0] += (t[0] - g[0]) * k; g[1] += (t[1] - g[1]) * k; tgt[o.id] = [g[0], g[1]];
  }
  /* v234: a linha de trás anda junta — quem não saiu no bote nem está colado num atacante perigoso usa a altura média da linha, e quem se atrasou acelera para alcançar */
  const lnE = {};
  if (!party && !S.pkm && !(st && st.k === 'rest') && !(S.setp && now < S.setp.until) && !(S.ko && now < S.ko.until)) for (const sd of ['h', 'a']) {
    if (sd === poss) continue; const out = S.mkr && S.mkr.sd === sd ? S.mkr.ids.slice(0, S.pressT && S.pressT.side === sd && now < S.pressT.until ? 2 : 1) : [];
    const ln = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.li === 1 && !out.includes(o.id) && !S.runs[o.id] && !exactMv(S, o, st) && tgt[o.id]); if (ln.length < 2) continue;
    const mt = ln.reduce((a, o) => a + tgt[o.id][0], 0) / ln.length, mp = ln.reduce((a, o) => a + S.ps[o.id].x, 0) / ln.length;
    for (const o of ln) { const w = o.mk === 2 ? 0.1 : o.mk ? (S.lnUp && S.lnUp[sd] > 0.25 ? 0.8 : 0.45) /* v239: bola recuando, o marcador leve larga e sobe com a linha */ : 0.88; tgt[o.id] = [tgt[o.id][0] + (mt - tgt[o.id][0]) * w, tgt[o.id][1]]; lnE[o.id] = Math.abs(S.ps[o.id].x - mp) * 105;
      { /* v239: ninguém sobe sozinho — quem está à frente espera a linha, quem ficou para trás acelera */
        const dr = o.home ? 105 : -105, sh = (mt - mp) * dr, a = (S.ps[o.id].x - mp) * dr; if (o.mk !== 2) { if (sh > 1.5 && a > 1.2) tgt[o.id] = [S.ps[o.id].x + Math.max(0, sh - a * 1.7) / dr, tgt[o.id][1]]; else if ((sh > 2.5 && a < 0.8) || (sh < -2.5 && a > -0.8) || a > 7) fast.add(o.id); } } }
  }
  S._tgt = tgt; bodyPlan(S, now, car, st, party); /* v239 */
  // ---- movimento com aceleração (correm, freiam, ninguém teleporta); companheiros não se sobrepõem
  const list = Object.values(S.meta);
  for (const o of list) {
    const P = S.ps[o.id];
    let [tx, ty] = o.off ? [o.home ? -0.04 : 1.04, P.y] : tgt[o.id];
    let rx = 0, ry = 0; const TK = clamp(T / 0.645, 0.8, 1.6); /* v226: quanto o desenho está acelerado (1 = ritmo normal) */
    if (!o.off && !party) for (const q of list) {
      if (q === o || q.off) continue; const Q = S.ps[q.id], dx = P.x - Q.x, dy = P.y - Q.y, d = Math.hypot(dx, dy);
      const enc = o.sd !== q.sd && (P.cI === q.id || Q.cI === o.id); /* v239 */
      if (d > 0 && d < 0.022 && !enc) { tx += dx / d * (0.022 - d) * 1.5; ty += dy / d * (0.022 - d) * 1.5; }
      const contact = st && ((st.k === 'tk' && (st.tk === o.id || st.vic === o.id) && (st.tk === q.id || st.vic === q.id)) || (st.k === 'foul' && (st.fo === o.id || st.vic === o.id)));
      const dmx = dx * 105, dmy = dy * 68, dm = Math.hypot(dmx, dmy), R0 = o.sd === q.sd ? 2.6 : enc || contact ? 0.6 : 1.1; if (dm > 0 && dm < R0) { const f = (R0 - dm) * (enc || contact ? 4 : 1.5) + Math.max(0, 0.62 - dm) * 9; rx += dmx / dm * f; ry += dmy / dm * f; } /* v226: afastamento em m/s, suave (antes era um tranco de até 19 m/s) */
      if (dm > 0.5 && dm < 3.2 && !contact && !enc && o.id !== S.car && !exactMv(S, o, st)) { const wx = (P.vx - Q.vx) * 105, wy = (P.vy - Q.vy) * 68, w2 = wx * wx + wy * wy, tm = w2 > 2 ? -(dmx * wx + dmy * wy) / w2 : -1; if (tm > 0 && tm < 0.7) { const ms = Math.hypot(dmx + wx * tm, dmy + wy * tm); if (ms < 0.75) { const sg = dmx * wy - dmy * wx >= 0 ? 1 : -1, wl = Math.sqrt(w2), f = 2.4 * (1 - tm / 0.7) * (1 - ms / 1.5); rx += sg * wy / wl * f; ry -= sg * wx / wl * f; } } } /* v239: vai cruzar com alguém: desvia antes (antes um passava por dentro do outro) */
    }
    const sprint = fast.has(o.id) || S.car === o.id, diving = S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until;
    const tired = !party && M.min >= 70 && !(o.fresh) ? 1 - Math.min(0.2, (M.min - 70) * 0.008 * (o.fit != null ? 1.5 - o.fit / 100 : 1) * clamp(1.3 - (o.re || 65) / 150, 0.7, 1.1)) : 1; // v141: cansado corre bem mais devagar (Resistência ajuda)
    // cada um corre do seu jeito: o ponta rápido arranca e chega antes, o zagueiro pesado demora a embalar e a virar
    const spd = clamp(0.88 + (o.sp - 65) * 0.006, 0.8, 1.12), acc = clamp(4.6 + ((o.ac || o.sp) - 65) * 0.09, 3, 8) /* v139: arranque vem da Aceleração */ * (o.pos === 'GOL' ? 1.2 : 1) * Math.sqrt(T);
    const mx = diving ? 0.75 : (sprint ? 0.27 : 0.15) * (+(globalThis.MDC_VK || 0.68)) /* v205: +10% */ /* v202: velocidade humana na tela (sprint ~10 m/s; antes ~17) */ * T * (party ? 1 : spd) * tired * (party ? 1.2 : 1) * (S.setp && now < S.setp.until ? 1.3 : 1) * (S.ko && now < S.ko.until ? 1.3 : 1); const mxC = diving ? mx : Math.min(mx, 0.132); /* v205: +10% */ /* v202: teto ~12,5 m/s na tela (antes 0,55 = 58 m/s); arrumação e saída de bola 1,3x (eram 1,7x/1,8x) */ // ninguém corre mais que isso, nem com o desenho acelerado
    const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy);
    const exact = exactMv(S, o, st), urgent = sprint || diving || party || exact || S.runs[o.id] || (S.setp && now < S.setp.until) || (S.ko && now < S.ko.until);
    const db = Math.hypot((B.x - P.x) * 105, (B.y - P.y) * 68), withB = o.id === S.car && (!S.step || S.step.k !== 'fly'); /* v199: com a bola no pé corre um pouco menos e faz a curva mais aberta */
    const prT = S.penRun && S.penRun.st && !S.penRun.fk && S.penRun.id === o.id && ((S.setp && S.setp.type === 'pen') || (S.pkm && S.pkm.tk === o.id)) ? S.penRun.at - now : null;
    if (prT != null && prT < S.penRun.run && prT > -450) { /* v239: a corrida segue o ritmo de cada tipo de cobrança e chega na bola na hora do chute */
      const [d2, l2] = penPath(S.penRun, prT), [gx, gy] = S.pkm ? [0.885 - d2 / 105, 0.5 + l2 / 68] : tf(o.home, 0.885 - d2 / 105, 0.5 + l2 / 68), ex = (gx - P.x) * 105, ey = (gy - P.y) * 68, el = Math.hypot(ex, ey) || 1, sp = Math.min(el / Math.max(dt, 0.001), 8);
      P.vx = ex / el * sp / 105; P.vy = ey / el * sp / 68;
    } else if (diving && S.dive.tc) { /* v239: agacha, empurra o chão e voa em velocidade constante; chega com a bola e ainda escorrega um pouco */
      const Dv = S.dive; if (Dv.sx == null) { Dv.sx = P.x; Dv.sy = P.y; } const q = clamp((now - Dv.t0) / Math.max(1, Dv.tc - Dv.t0), 0, 1), e = (q < 0.3 ? 1.3 * q * q : 0.117 + (q - 0.3) * 1.2614) + (Dv.full && now > Dv.tc ? 0.12 * (1 - Math.exp(-(now - Dv.tc) / 160)) : 0);
      P.vx = (Dv.sx + (Dv.x - Dv.sx) * e - P.x) / Math.max(dt, 0.001); P.vy = (Dv.sy + (Dv.y - Dv.sy) * e - P.y) / Math.max(dt, 0.001);
    } else if (diving) { // mergulho: como antes
      const ux = d ? dx / d : 0, uy = d ? dy / d : 0, want = d < 0.004 ? 0 : Math.min(mxC, d * 3.4), k = Math.min(1, dt * acc); P.vx += (ux * want + rx / 105 - P.vx) * k; P.vy += (uy * want + ry / 68 - P.vy) * k;
    } else {
      /* v226: locomoção de gente, toda em metros — anda, trota, corre ou dá pique conforme a distância e a pressa; arranca aos poucos,
         freia antes de chegar e, em velocidade, faz a curva em vez de dobrar no lugar (antes: 15 a 29 m/s² de aceleração e 57% do tempo correndo) */
      const mx1 = dx * 105, my1 = dy * 68, dm = Math.hypot(mx1, my1), ux = dm ? mx1 / dm : 0, uy = dm ? my1 / dm : 0, V = [P.vx * 105, P.vy * 68], v0 = Math.hypot(V[0], V[1]);
      const vMax = Math.min(13.2, 9.1 * PV * spd * tired * TK * (S.setp && now < S.setp.until ? 1.12 : 1) * (S.ko && now < S.ko.until ? 1.15 : 1)), vTop = vMax / PV; /* v236: vMax = pique de verdade; as contas abaixo usam o ritmo antigo e tudo sobe junto no fim */ // pique (~8 a 10 m/s conforme a Velocidade)
      // chegou no lugar: para, e só sai de novo quando o lugar muda de verdade (quem está longe do lance se incomoda menos)
      const idle = S.idle || (S.idle = {}), li0 = o.pos === 'DEF' ? 0.7 : 1; if (urgent) idle[o.id] = 0; else if (dm < 0.7) idle[o.id] = 1; else if (dm > (1.3 + Math.min(1.5, db / 30)) * li0 * 1.25 /* v236: mais rápido, só sai do lugar quando vale a pena */) idle[o.id] = 0;
      let want;
      if (dm < 0.12 || idle[o.id]) want = 0;
      else if (party) want = o.sd === S.cele.side ? Math.min(8, vTop, 3.4 + dm * 0.5) : Math.min(2.2, 0.6 + dm * 0.4); // gol: os companheiros correm para o abraço, o outro time volta andando
      else if (st && st.k === 'fly' && st.toId === o.id && !st.shot) want = clamp(dm / Math.max(0.12, (st.t1 - now) / 1000), 0.8, vMax) / PV; // quem vai receber chega junto com a bola, em movimento
      else if (exact || (st && st.k === 'tk' && st.vic === o.id) || (S.chase && S.chase.id === o.id && !S.car) || (S.foulBy && S.foulBy.id === o.id && now < S.foulBy.until)) want = vTop;
      else if (withB) want = Math.min(vTop * (S.turnBurst && now < S.turnBurst.until ? 0.9 : 0.8), st && st.k === 'dr' ? 3.2 + dm * 0.9 : 1.6 + dm * 0.8);
      else if (sprint || urgent) want = Math.min(vTop, 3.4 + dm * 0.55); // corre; pique de verdade só com campo pela frente
      else if (o.mk) want = o.mk === 2 ? Math.min(vTop * 0.97, dm * 2.3 + 1.1) : Math.min(7, vTop * 0.8, dm * 1.05 + 0.9); // marcando: acompanha de perto (v227: na zona de perigo, sem deixar escapar)
      else if (o.li === 1) want = Math.min(6.8, vTop * 0.8, (dm / (Math.abs(mx1) > 1.5 ? 0.85 : 1.25) + 0.5) * Math.min(TK, 1.25) * (1 + Math.min(0.6, Math.max(0, (lnE[o.id] || 0) - 1.2) * 0.2))); // a linha de trás anda junta (v227: e se acerta mais rápido quando alguém sai dela)
      else want = Math.min(Math.min(6.6, vTop * 0.72), (dm / 1.75 + 0.5) * Math.min(TK, 1.25) * clamp(1.18 - db * 0.008, 0.72, 1.1)); // sem pressa: 2 m andando, 6 m trotando, 10 m+ correndo
      const hot = exact || withB || (st && st.k === 'tk' && st.tk === o.id), aK = (hot ? TK * 1.3 : Math.min(TK, 1.2)) * PV; want *= PV;
      want = Math.min(want, Math.sqrt(2 * (hot ? 5 : 3.4) * aK * Math.max(0, dm - 0.05)) + (st && st.k === 'fly' && st.toId === o.id ? 2.2 : 0)); P.wS = want; /* v243: o 3D vira o corpo já no começo da arrancada */ // começa a frear a tempo de parar no lugar
      if (P.tT && now - P.tT < 520 && !exact && !withB) want *= 0.55; /* v239: tropeçou */ else if (S.kick && S.kick.id === o.id && !S.kick.head && now - S.kick.t0 < 280 && !withB && !exact) want *= 0.6; /* v239: apoia o pé para tocar */
      if (!P.bW && o.pos !== 'GOL' && v0 > 1.6 && want > 1.2 && dm > 1.2 && (V[0] * ux + V[1] * uy) / v0 < 0.1) face(P, ux, uy); /* v239: freando para voltar, o corpo já gira para o lado novo */
      const gx = ux * want + rx, gy = uy * want + ry; const kV = hot ? 6 * aK : sprint || urgent || o.mk === 2 ? 4 : 2.8; let ax = (gx - V[0]) * kV, ay = (gy - V[1]) * kV;
      const aF = clamp(6 + ((o.ac || o.sp) - 65) * 0.06, 4.6, 7.8) * aK * (1 - 0.62 * Math.min(1, v0 / Math.max(1, vMax))), aB = 6 * aK, aL = withB ? Math.min(5.4 * aK * 0.85, 5 * Math.max(1.2, v0)) : 5.4 * aK; if (withB) P.wA = dm > 0.6 ? Math.atan2(ux, uy) : null; /* v241: devagar com a bola, faz a curva em vez de dobrar no lugar */
      if (v0 > 0.9) { const hx = V[0] / v0, hy = V[1] / v0; let al = ax * hx + ay * hy, la = -ax * hy + ay * hx; if (al < 0 && Math.abs(la) < 1 && want > 1) la += (hashS(o.id) ? 1 : -1) * 1.5; al = clamp(al, -aB, aF); la = clamp(la, -aL, aL); ax = al * hx - la * hy; ay = al * hy + la * hx; }
      else { const am = Math.hypot(ax, ay), lm = aF * 1.05; if (am > lm) { ax *= lm / am; ay *= lm / am; } }
      P.vx = (V[0] + ax * dt) / 105; P.vy = (V[1] + ay * dt) / 68;
    }
    P.x += P.vx * dt; P.y += P.vy * dt; P.car = o.id === S.car ? 1 : 0; if (o.pos !== 'GOL') headA(P, B, dt); /* v239 */ { const sv = Math.hypot(P.vx, P.vy) / T; P.ph += sv > 0.006 ? dt * T * (6 + Math.min(sv, 0.3) * 48) : 0; } // passada: frequência sobe pouco com a velocidade (passos mais longos no sprint)
    if (!o.off) { P.x = clamp(P.x, -0.01, 1.01); P.y = clamp(P.y, 0.01, 0.99); }
    // para onde o corpo está virado: para onde corre; parado, olha para a bola
    // correndo forte olha para onde vai; trotando, parado ou marcando, fica de frente para a bola (recua de costas para o próprio gol)
    const vv = Math.hypot(P.vx, P.vy), fxv = vv > 0.12 && Math.abs(P.vx) > 0.04 ? Math.sign(P.vx) : Math.abs(B.x - P.x) > 0.01 ? Math.sign(B.x - P.x) : (P.face || (o.home ? 1 : -1));
    // o corpo só vira quando a vontade de virar dura um instante (sem piscar de um lado para o outro)
    if (fxv !== P.face) { if (!P.fT) P.fT = now; if (now - P.fT > (o.id === S.car || vv > 0.2 ? 90 : 240) || !P.face) { P.face = fxv; P.fT = 0; } } else P.fT = 0;
  }
  // árbitro: acompanha o lance na diagonal, sem entrar no caminho da bola
  {
    const R = S.ref, dir = poss === 'h' ? 1 : -1;
    const rest = st && st.k === 'rest', tx = S.pkm ? 0.83 : rest ? 0.5 : clamp(B.x - dir * 0.09, 0.08, 0.92), ty = S.pkm ? 0.3 : rest ? (S.restKind === 'fim' ? 0.2 : 0.09) : clamp(B.y + (B.y < 0.5 ? 0.17 : -0.17), 0.1, 0.9);
    const dx = tx - R.x, dy = ty - R.y, d = Math.hypot(dx, dy), want = d < 0.01 ? 0 : Math.min(0.075, d * 1.2); /* v205: juiz mais calmo (antes até 0,22 ≈ 23 m/s) */
    R.vx += ((d ? dx / d : 0) * want - R.vx) * Math.min(1, dt * 4); R.vy += ((d ? dy / d : 0) * want - R.vy) * Math.min(1, dt * 4);
    R.x += R.vx * dt; R.y += R.vy * dt; R.ph += Math.hypot(R.vx, R.vy) * dt * 70;
    R.face = Math.abs(R.vx) > 0.02 ? Math.sign(R.vx) : Math.sign(B.x - R.x) || 1;
    // a bola nunca encosta no árbitro: sai do caminho da bola (e da linha do passe/chute)
    { const ax = B.x, ay = B.y, bx = st && st.k === 'fly' ? st.x1 : B.x, by = st && st.k === 'fly' ? st.y1 : B.y, lx = bx - ax, ly = by - ay, L2 = lx * lx + ly * ly;
      const tt = L2 ? clamp(((R.x - ax) * lx + (R.y - ay) * ly) / L2, 0, 1) : 0, qx = ax + lx * tt, qy = ay + ly * tt, dd = Math.hypot(R.x - qx, R.y - qy);
      if (dd < 0.045) { const ux = dd ? (R.x - qx) / dd : 0, uy = dd ? (R.y - qy) / dd : 1; R.x += ux * (0.045 - dd) * Math.min(1, dt * 10); R.y += uy * (0.045 - dd) * Math.min(1, dt * 10); R.x = clamp(R.x, 0.02, 0.98); R.y = clamp(R.y, 0.02, 0.98); } }
  }
  // ---- bola: no pé de quem conduz ou voando num passe/chute
  if (S.gkA && S.car !== S.gkA) { S.gkA = null; S.gkHold = null; } /* v239 */
  if (st && st.k === 'fly') {
    if (!st._vc) { st._vc = 1; /* v199: velocidade máxima realista da bola (antes passe/chutão/chute chegavam a 80+ m/s na tela) — chute ~34 m/s, passe ~23 m/s de pico, bola alta ~27 */
      const dm = Math.hypot((st.x1 - st.x0) * 105, (st.y1 - st.y0) * 68) + Math.hypot((st.cx || 0) * 105, (st.cy || 0) * 68) * 0.6, T0 = st.t1 - st.t0;
      const Tmin = dm > 1.5 ? (st.shot || st.pk ? dm / (st.vm || 36) /* v239: cada tipo de chute tem a sua velocidade */ : 2 * dm / ((st.h || 0) > 0.3 ? 38 : 30)) * 1000 : 0; /* v200: passe de 30 m em ~2 s, chutão de 60 m em ~3 s (v199 era lento demais) */
      const Tm2 = Tmin / clamp((S.tempo || 1) * (1 + clamp(((S.lag || 0) - 1.5) / 3, 0, 0.6)), 1, 2); if (T0 < Tm2) { st.t1 = st.t0 + Tm2; if (st.toId && S.runs[st.toId]) S.runs[st.toId].until = Math.max(S.runs[st.toId].until || 0, st.t1); }
      physFly(S, st); /* v239 */ }
    S.bvz = 0; S.zr = null;
    const u = Math.min(1, (now - st.t0) / (st.t1 - st.t0)), e = flyE(st, u); /* v239 */
    const cx = (st.x0 + st.x1) / 2 + st.cx, cy = (st.y0 + st.y1) / 2 + st.cy;
    B.x = (1 - e) * (1 - e) * st.x0 + 2 * (1 - e) * e * cx + e * e * st.x1; B.y = (1 - e) * (1 - e) * st.y0 + 2 * (1 - e) * e * cy + e * e * st.y1;
    B.z = flyZ(st, u); /* v239: gravidade, quique e altura contínua */
  } else if (car && S.setp && now < S.setp.until && S.setp.taker === car.id && (S.setp.type === 'pen' || S.setp.type === 'falta') && !(st && st.k === 'fly')) { /* v201: a bola fica parada em qualquer passo antes do chute (antes só no 'wait': o cobrador levava a bola 1,7 m na corrida) */
    S.roll = null; B.z = 0; if (S.setp.type === 'pen') { const [sx, sy] = tf(S.setp.side === 'h', 0.885, 0.5); B.x = sx; B.y = sy; } /* pênalti: bola em cima da marca */ // bola parada no lugar da cobrança (não anda com o cobrador)
  } else if (car && car.pos === 'GOL' && gkHolds(S, car, now)) { /* v239: a bola fica nas mãos (antes ia para o pé dele logo depois da defesa) */
    const P = S.ps[car.id], dir = P.x > 0.5 ? -1 : 1, dn = S.dive && S.dive.id === car.id && now < S.dive.until - 320, dp = S.gkAct && S.gkAct.id === car.id && S.gkAct.k === 'drop' && now > S.gkAct.at - 260 && now < S.gkAct.at + 200;
    const k = Math.min(1, dt * (dp ? 9 : 12)), hx = P.x + dir * (dp ? 0.8 : dn ? 0.4 : 0.34) / 105, hy = P.y + (dn ? (S.dive.s || 0) * 0.3 / 68 : 0), hz = dp ? 0.03 : dn ? 0.03 : 0.135;
    B.x += (hx - B.x) * k; B.y += (hy - B.y) * k; B.z = (B.z || 0) + (hz - (B.z || 0)) * k; S.roll = null; S.bvz = 0; S.zr = null; S.touch = car.sd;
  } else if (car) {
    S.roll = null;
    const P = S.ps[car.id], sp = Math.hypot(P.vx, P.vy), dir = car.home ? 1 : -1;
    const ot = S.ot && S.ot.id === car.id && now < S.ot.until ? S.ot : null;
    // v169: condução de verdade — a bola anda sozinha entre os toques (rola e perde força), o jogador alcança e dá outro toque;
    // em espaço aberto e correndo o toque é mais longo, com marcador perto é curto; parado, a bola fica na sola (com amortecimento)
    const vmx = P.vx * 105, vmy = P.vy * 68, spm = Math.hypot(vmx, vmy);
    let D = S.drb; if (!D || D.id !== car.id) D = S.drb = { id: car.id, vx: 0, vy: 0, t: now - 1000 };
    const hB = P.hA != null && car.pos !== 'GOL' && (P.bW || spm <= 0.8) && spm < 3.6; /* v239 */ let fx = ot ? ot.fx : hB ? Math.sin(P.hA) : spm > 0.8 ? vmx / spm : dir, fy = ot ? ot.fy * 1.54 : hB ? Math.cos(P.hA) : spm > 0.8 ? vmy / spm : 0; { const l = Math.hypot(fx, fy) || 1; fx /= l; fy /= l; } /* v178: a direção do toque acompanha o corpo suavemente (a bola não muda de rumo sozinha quando ele vira) */
    const rx = (B.x - P.x) * 105, ry = (B.y - P.y) * 68;
    let opD = 99, opQx = 0, opQy = 0; for (const o of Object.values(S.meta)) { if (o.sd === car.sd || o.off) continue; const Q = S.ps[o.id]; const q = Math.hypot((Q.x - P.x) * 105, (Q.y - P.y) * 68); if (q < opD) { opD = q; opQx = (Q.x - P.x) * 105; opQy = (Q.y - P.y) * 68; } }
    /* v241: quem manda na bola é a passada. A cada um, dois ou três passos o pé chega na bola e dá o toque: ela sai um pouco mais rápida que o jogador, perde força no
       gramado e ele a alcança bem na hora do toque seguinte. O 3D diz em que ponto da passada o jogador está (S.gait); sem ele (2D), a passada é estimada pela velocidade.
       O que sobra de um lance anterior (domínio, mudança de direção) some aos poucos em rx/ry, sem tranco. */
    if (!D.rel || D.ox == null) { D.ox = clamp(rx, -3.8, 3.8); D.oy = clamp(ry, -3.8, 3.8); D.lm = Math.hypot(D.ox, D.oy); if (!D.rel) { D.vx = 0; D.vy = 0; } D.rel = 1; D.sh = 0; D.qn = null; D.h = null; }
    const GT = S.gait && S.gait.id === car.id && now >= S.gait.t && now - S.gait.t < 150 ? S.gait : null, mz = GT ? (S.gM = GT.m) : S.gM || 1; /* parado o 3D não manda a passada: guarda o lado do campo, senão no 2º tempo a bola trocava de pé num pulo */
    { const w = GT ? GT.a : P.hA != null && car.pos !== 'GOL' ? P.hA : Math.atan2(fx, fy), k = GT ? 20 : 10, l = GT ? 9 : 6; D.h = D.h == null ? w : wrA(D.h + clamp(wrA(w - D.h) * Math.min(1, dt * k), -l * dt, l * dt)); } // a bola fica à frente do corpo, que vira aos poucos
    const hc = D.h;
    const cad = GT ? GT.r : clamp(spm / clamp(1.3 + spm * 0.42, 1.5, 5), 0.8, 2), q = GT ? 2 * (GT.p - GT.c + GT.r * (now - GT.t) / 1000) : (D.q || 0) + dt * 2 * cad; // q inteiro = pé na bola (par: esquerdo; ímpar: direito)
    const tight = opD < 4.2, otN = !!(ot && D.ot !== ot.until), was = D.st, jump = D.qn == null || Math.abs(q - (D.q + dt * 2 * cad)) > 0.35;
    D.st = !ot && spm < (was ? 1.2 : 0.9) && now - D.t > 250 ? 1 : 0; D.q = q; D.cad = cad; D.xc = (D.xc || 0.56) + ((GT ? GT.x : 0.56) - (D.xc || 0.56)) * Math.min(1, dt * 5);
    const sideOf = k => (Math.abs(Math.round(k)) % 2 ? -0.09 : 0.09) * mz;
    if (!D.st && (jump || was || otN || q >= D.qn)) {
      const hit = !(jump || was || otN); let nS = tight || spm < 3.4 ? 1 : opD > 9 && spm > 6 ? 3 : 2;
      if (nS > 1) { const nq = S.queue[0], lf = st && isFinite(st.t1) ? (st.t1 - now) / 1000 : 9; if (nq && (nq.k === 'pa' || nq.k === 'sh' || nq.k === 'cross') && lf < nS / (2 * cad) + 0.12) nS = 1; } // vai tocar ou chutar: toque curto, a bola fica perto
      D.qa = hit ? Math.max(D.qn, Math.floor(q)) : q; D.qn = hit ? D.qa + nS : Math.ceil(q + (otN ? 1.2 : 0.4));
      const T = (D.qn - D.qa) / Math.max(1, 2 * cad), u = tight ? clamp(0.7 + spm * 0.12, 0.7, 1.5) : clamp(0.9 + spm * 0.3, 1.1, 3.2), w = ot ? Math.atan2(fx, fy) : P.wA != null && spm > 0.8 ? P.wA : hc;
      D.pk = otN ? 0.32 : hit ? clamp(u * T / 4, 0.03, tight ? 0.2 : 0.8) : 0.04; D.a0 = hc; D.th = hc + clamp(wrA(w - hc) * 0.6, -0.7, 0.7); // o toque já leva a bola para onde ele quer ir
      D.l0 = hit ? D.l1 : sideOf(D.qn); D.l1 = sideOf(D.qn); D.real = hit || otN ? 1 : 0;
      if (hit || otN) { D.t = now; S.dTouch = { id: car.id, t: now }; } if (otN) D.ot = ot.until;
      if (!hit) D.re = 1;
    } else if (D.st && !was) { D.re = 1; D.qn = null; }
    { const shT = tight ? (-fy * opQx + fx * opQy > 0 ? -1 : 1) * 0.1 * (1 - opD / 5) : 0; D.sh += (shT - D.sh) * Math.min(1, dt * 4); } /* protege a bola do lado de longe do marcador, trocando de lado devagar */
    let tx, ty; const at = (h, f, l) => [Math.sin(h) * f + Math.cos(h) * l, Math.cos(h) * f - Math.sin(h) * l]; // f = à frente, l = para a esquerda
    if (D.st) { [tx, ty] = at(hc, 0.34, -0.12 * mz); } // parado: bola na frente do pé
    else { const z = clamp((q - D.qa) / Math.max(0.05, D.qn - D.qa), 0, 1), e = z * z * (3 - 2 * z), up = 4 * D.pk * z * (1 - z), [ax, ay] = at(D.a0 + wrA(hc - D.a0) * e, D.xc, D.l0 + (D.l1 - D.l0) * e - D.sh); tx = ax + Math.sin(D.th) * up; ty = ay + Math.cos(D.th) * up; }
    if (D.re) { D.re = 0; D.rx = D.ox - tx; D.ry = D.oy - ty; }
    { const K = 81, C = 18; D.vx += (-D.rx * K - D.vx * C) * dt; D.vy += (-D.ry * K - D.vy * C) * dt; const vm = Math.hypot(D.vx, D.vy), vL = D.lm > 1.9 ? 8 : 4; if (vm > vL) { D.vx *= vL / vm; D.vy *= vL / vm; } D.rx += D.vx * dt; D.ry += D.vy * dt; }
    D.ox = tx + D.rx; D.oy = ty + D.ry; { const ol = Math.hypot(D.ox, D.oy), lm = D.lm = Math.max(1.9, D.lm - 8 * dt); if (ol > lm) { D.ox *= lm / ol; D.oy *= lm / ol; D.rx = D.ox - tx; D.ry = D.oy - ty; } }
    if (!D.st) { const [ax, ay] = at(hc, D.xc, D.l1 - D.sh); D.cx = ax + D.rx * 0.5; D.cy = ay + D.ry * 0.5; } // onde o pé vai encontrar a bola (o 3D leva a perna até lá)
    B.x = P.x + D.ox / 105; B.y = P.y + D.oy / 68;
    B.z = S.zr ? Math.max(0, S.zr.z - GZ / 2 * ((now - S.zr.t) / 1000) ** 2) : 0; if (!B.z) S.zr = null; S.bvz = 0; /* v239: bola dominada no alto desce até o pé (antes aparecia no chão) */
    B.x = clamp(B.x, 0.003, 0.997); B.y = clamp(B.y, 0.003, 0.997); S.touch = car.sd;
    if (Math.abs(B.y - 0.5) < 0.075) B.x = clamp(B.x, 0.014, 0.986); // dentro da boca do gol só com chute
    if (Math.abs(P.y - 0.5) < 0.075) P.x = clamp(P.x, car.pos === 'GOL' ? 0.006 : 0.02, car.pos === 'GOL' ? 0.994 : 0.98);
  } else if (st && st.k === 'rest') { const tx = S.ref.x + 0.012, ty = S.ref.y; B.x += (tx - B.x) * Math.min(1, dt * 1.2); B.y += (ty - B.y) * Math.min(1, dt * 1.2); fallZ(S, B, dt); }
  else if (S.roll && !(st && st.k === 'rest')) { // bola solta rolando: atrito do gramado
    B.x = clamp(B.x + S.roll.vx * dt, 0.012, 0.988); B.y = clamp(B.y + S.roll.vy * dt, 0.012, 0.988); const f = Math.max(0, 1 - (S.wx && S.wx.kind === 'chuva' ? 1.9 : S.wx && S.wx.kind === 'neve' ? 3.2 : 2.6) * dt); S.roll.vx *= f; S.roll.vy *= f; if (Math.hypot(S.roll.vx, S.roll.vy) < 0.01) S.roll = null; fallZ(S, B, dt); /* v239 */ /* grama molhada: a bola rola mais (v161: o atrito estava dentro do comentário e a bola solta não freava) */
  }
  else fallZ(S, B, dt, 0.4); // bola que estufou a rede cai no chão (v239: com o peso dela)
  S.poss = poss;
  // a bola passou da linha sem ser chute a gol: o árbitro marca lateral, tiro de meta ou escanteio
  const st2 = S.step;
  if ((!S.still || M.min - (S.ck || 0) > 1.3) && !party && !(st2 && (st2.k === 'rest' || (st2.k === 'fly' && (st2.shot || st2.ob || st2.rs)))) && !(S.netHit && now - S.netHit.t < 4500) && !(S.ko && now < S.ko.until)
    && !(S.restart && now < S.restart.until) && !S.queue.some(q => q.k === 'rs' || q.k === 'gk' || q.k === 'reset') && (B.x < -0.002 || B.x > 1.002 || B.y < -0.002 || B.y > 1.002)) outRestart(S, now);
}

function beginStep(S, s, now) {
  const B = S.ball, car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
  if (car && (s.k === 'pa' || s.k === 'sh' || s.k === 'cross') && !(S.setp && now < S.setp.until)) { const dw = S.down && S.down.id === car.id ? S.down : S.down2 && S.down2.id === car.id ? S.down2 : null; if (dw && now < dw.until) { S.queue.unshift(s); S.step = { k: 'wait', t0: now, t1: dw.until }; return; } } /* v234: quem caiu com a bola levanta antes de tocar */
  if (s.k === 'pa' && car && car.pos === 'GOL' && S.gkHold && S.gkHold.id === car.id && s._ga !== 2 && !(S.gkAct && S.gkAct.id === car.id && now >= S.gkAct.at && now - S.gkAct.at < 300)) { /* v239: o goleiro levanta, prepara o arremesso (ou o chutão) e a bola sai no fim do gesto */
    if (!s._ga && S.dive && S.dive.id === car.id && now < S.dive.until) { s._ga = 1; S.queue.unshift(s); S.step = { k: 'wait', t0: now, t1: S.dive.until }; return; }
    s._ga = 2; const drop = !!s.long, ld = (S.lag || 0) > 2 ? 260 : drop ? 520 : 420; S.gkAct = { id: car.id, k: drop ? 'drop' : 'thr', at: now + ld }; S.queue.unshift(s); S.step = { k: 'wait', t0: now, t1: now + ld }; return; }
  /* v208: quem acabou de receber domina e levanta a cabeça antes de passar (o passe de primeira fica para quando faz sentido) */
  if (s.k === 'pa' && car && car.pos !== 'GOL' && !s.one && !s.thr && !s.pre && !s.cross && !s._dom && S.lastPass && now - S.lastPass >= 0 && now - S.lastPass < 260 && !(S.setp && now < S.setp.until) && !(S.restart && now < S.restart.until) && (S.lag || 0) < 2.6 && Math.random() < 0.8) { /* v213: domínio também com atraso (mais curto) */
    const vd = ((car.vi || 60) + (car.dc || 60)) / 2; s._dom = 1; if (!s.to && s.amb) s._hint = pickMate(S, car.id, s.want != null ? s.want : null, { amb: 1, maxX: s.maxX, long: s.long, minAdv: s.minAdv, fb: s.fb, maxLen: s.maxLen, far: s.far }) || null; /* v239 */ S.queue.unshift(s); S.step = { k: 'wait', t0: now, t1: now + rand(300, 600) * (vd > 75 ? 0.75 : 1) * ((S.lag || 0) > 1.2 ? 0.5 : 1) * (Math.hypot(S.ps[car.id].vx * 105, S.ps[car.id].vy * 68) > 2 && pressOn(S, car) > 0.05 ? 0.65 : 1) /* v226: chegou em movimento e livre, solta mais rápido */ / Math.max(1, S.tempo || 1) }; return; }
  const fly = (x1, y1, dur, o = {}) => { if (S.setp && S.car && S.car === S.setp.taker && now < S.setp.until + 3000) S.noRe = { id: S.car, t: now }; /* quem cobrou não toca de novo antes de outro */ if (o.toId && !o.shot) S.lastPass = now + dur; if (s.k === 'pa' && !o.shot) o.pass = 1; if (s.k === 'pa' && o.toId && !o.shot && !o.hEnd && (o.h || 0) >= 0.3 && !s.fin && !s.cross && S.meta[o.toId] && S.meta[o.toId].pos !== 'GOL' && !(S.queue[0] && (S.queue[0].one || S.queue[0].k === 'sh'))) { const u = Math.random(); o.hEnd = u < 0.42 ? rand(0.148, 0.172) : u < 0.68 ? rand(0.078, 0.098) : 0; } /* v239: domínio no peito, na coxa ou no pé */ if (o.shot) S.shk = { t0: now, amp: o.out === 'gol' ? 1 : 0.55 };
    if (car) S.kick = { id: car.id, t0: now, ft: S.pfoot && S.pfoot.id === car.id && !o.shot ? S.pfoot.ft : null, wk: S.pfoot && S.pfoot.id === car.id && S.pfoot.wk ? 1 : 0, pt: !o.shot && S.label && now < S.label.until && /^pt_/.test(S.label.t) ? S.label.t : null, tp: o.shot ? S.shTp : null, shot: !!o.shot, head: !!o.head, h: o.h || 0, long: Math.hypot(x1 - B.x, y1 - B.y) > 0.22, hnd: S.gkHold && S.gkHold.id === car.id ? 1 : 0 /* v239: saiu da mão do goleiro */ }; S.step = { k: 'fly', src: s.k, x0: B.x, y0: B.y, x1, y1, t0: now, t1: now + dur, cx: o.cx || 0, cy: o.cy || 0, h: o.h || 0, hEnd: o.hEnd || 0, shot: o.shot, toId: o.toId || null, out: o.out, side: o.side, key: o.key, by: o.shot && car ? car.n : null, z0: B.z || 0, ob: o.ob || null, ck: o.ck || 0, rs: o.rs || 0, pn: o.pn || 0, zs: o.zs || Math.min(0.35, B.z || 0) /* v239 */, kh: o.kh || 0, ub: o.ub || 0, sv: o.sv || null, vm: o.shot ? o.vm || S._vS || 36 : 0, head: o.head || 0, bounce: o.bounce || 0, pass: o.pass || 0, sn: o.sn || 0, m: s.m }; if (car) S.touch = car.sd; S.car = null; };
  const give = (id, dur = 180) => { const P = S.ps[id]; /* v197: ninguém perto da bola: ela fica parada e quem vai receber corre até ela (antes voava sozinha até ele) */
    let nd = 99; for (const k in S.ps) nd = Math.min(nd, Math.hypot((S.ps[k].x - B.x) * 105, (S.ps[k].y - B.y) * 68));
    if (nd > 2.5 && B.x > 0 && B.x < 1 && B.y > 0 && B.y < 1) { const T = clamp(Math.hypot((P.x - B.x) * 105, (P.y - B.y) * 68) / 0.2 * 10, 250, 1600); S.runs[id] = { x: B.x, y: B.y, until: now + T + 200 }; S.car = null; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: B.x, y1: B.y, t0: now, t1: now + T, cx: 0, cy: 0, h: 0, toId: id }; return; }
    fly(P.x, P.y, dur, { toId: id }); };
  /* v196: bola na bandeirinha do escanteio: o cobrador nunca sai conduzindo — cruza primeiro (o passo que veio volta para a fila) */
  if (car && ['dr', 'drl', 'pa', 'build', 'atk', 'off', 'xout', 'run', 'tk', 'pick', 'give', 'lab'].includes(s.k) && Math.min(Math.hypot(B.x, B.y), Math.hypot(B.x, 1 - B.y), Math.hypot(1 - B.x, B.y), Math.hypot(1 - B.x, 1 - B.y)) < 0.03) {
    const sd = car.sd, tg = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== car.id).sort((a, b) => Math.hypot(S.ps[a.id].x - (B.x < 0.5 ? 0.08 : 0.92), S.ps[a.id].y - 0.5) - Math.hypot(S.ps[b.id].x - (B.x < 0.5 ? 0.08 : 0.92), S.ps[b.id].y - 0.5))[0];
    S.pendCk = null; S.ckOpen = null; if (tg) { S.queue.unshift({ k: 'cross', toId: tg.id, side: sd, dur: 700 }, { k: 'clr', side: other(sd), dur: 500 }, s); S.step = { k: 'wait', t0: now, t1: now + 150 }; return; }
  }
  if (s.k === 'run') { // o finalizador ataca a área enquanto a jogada se arma
    const o = S.meta[s.id]; if (!o) return;
    const [, y0] = tf(o.home, S.ps[o.id].x, S.ps[o.id].y), ln = (S.offLine && S.offLine[o.sd]) || 0.85;
    const [x, yy] = tf(o.home, s.z === 'longe' ? 0.72 : Math.min(0.84, ln - 0.008), 0.5 + clamp((y0 - 0.5) * 0.7, -0.24, 0.24)); /* v235: na linha do último zagueiro, sem ficar impedido */
    S.runs[s.id] = { x, y: yy, until: now + 6000 }; return;
  }
  if (s.k === 'reset') { // todo mundo volta para o seu campo e a bola volta para o meio (começo, intervalo e depois de cada gol)
    const d = Math.max(600, s.dur || 1400);
    S.ko = { side: s.side, until: now + d + 2500, snap: !!s.snap }; S.koW = !s.snap || s.snap === 2; S.car = null; S.runs = {}; S.setp = null; S.dive = null; S.pendCk = null; S.ckOpen = null; S.restart = null;
    if (s.snap) { B.x = 0.5; B.y = 0.5; B.z = 0; S.step = { k: 'wait', t0: now, t1: now + d }; }
    else fly(0.5, 0.5, d, { h: 0.7 });
    return;
  }
  if (s.k === 'ko') { // saída de bola no meio-campo: dois no círculo, apito e toque para trás
    const [a, mate] = koPair(S, s.side);
    if (!a) return;
    const dir = s.side === 'h' ? 1 : -1;
    { const pa = { x: 0.5 - dir * 0.008, y: 0.5 }, pm = { x: 0.5 - dir * 0.01, y: 0.535 }, far = dist(S.ps[a.id], pa) > 0.012 || (mate && dist(S.ps[mate.id], pm) > 0.012);
      if (far && (s.tries || 0) < 14) { s.tries = (s.tries || 0) + 1; S.runs[a.id] = { x: pa.x, y: pa.y, until: now + 600 }; if (mate) S.runs[mate.id] = { x: pm.x, y: pm.y, until: now + 600 }; S.ko = { side: s.side, until: now + 900 }; S.queue.unshift({ k: 'wait', keep: 1, dur: 120 }, s); return; }
      delete S.runs[a.id]; if (mate) delete S.runs[mate.id]; }
    B.x = 0.5; B.y = 0.5; B.z = 0; S.ps[a.id].x = 0.5 - dir * 0.008; S.ps[a.id].y = 0.5; S.ps[a.id].vx = S.ps[a.id].vy = 0; S.car = a.id; S.poss = s.side;
    if (mate) { S.ps[mate.id].x = 0.5 - dir * 0.01; S.ps[mate.id].y = 0.535; S.ps[mate.id].vx = S.ps[mate.id].vy = 0; }
    S.ko = { side: s.side, until: now + 900 }; if (S.koW) { S.kickoff = now; S.koW = false; } // depois de gol o 2D toca o apito
    S.queue.unshift({ k: 'pa', side: s.side, want: 0.3, minAdv: -0.4, dur: 450 });
    S.step = { k: 'wait', t0: now, t1: now + Math.max(350, Math.min(600, s.dur || 450)) }; return;
  }
  if (s.k === 'gk') { // tiro de meta / goleiro com a bola (a bola volta rolando, não aparece do nada)
    const gk = Object.values(S.meta).find(o => o.sd === s.side && o.pos === 'GOL' && !o.off); if (!gk) return;
    const [x, y] = tf(gk.home, 0.05, 0.5); S.poss = s.side;
    if (dist(S.ps[gk.id], { x, y }) > 0.012 && (s.tries || 0) < ((S.lag || 0) > 1.2 ? 12 : 30) /* v213: atrasado, o goleiro não fica 3,6 s andando até a bola */) { s.tries = (s.tries || 0) + 1; S.runs[gk.id] = { x, y, until: now + 600 }; if (Math.hypot(B.x - x, B.y - y) > 0.03 && !s.rolled) { s.rolled = 1; fly(x, y, 600, { h: 0.12, rs: 1 }); S.car = null; S.queue.unshift(s); return; } S.queue.unshift({ k: 'wait', keep: 1, dur: 120 }, s); return; }
    delete S.runs[gk.id]; S.ps[gk.id].vx = S.ps[gk.id].vy = 0;
    if (Math.hypot(B.x - x, B.y - y) > 0.03) { fly(x, y, 380, { toId: gk.id, h: 0.15, rs: 1 }); S.queue.unshift({ k: 'wait', dur: 250 }, s.tm ? { k: 'gk', side: s.side, tm: 1 } : { k: 'wait', dur: 1 }); return; }
    B.x = x; B.y = y; B.z = 0; S.car = gk.id; S.touch = s.side;
    if (s.tm) { const ty = (s.side === 'h' ? S.M.hty : S.M.aty) || {}, short = ty.gk === 'curta' ? Math.random() < 0.85 : ty.gk === 'longa' ? false : Math.random() < 0.3;
      if (short) { S.label = { t: 'tm_curto', n: '', until: now + 1300 }; S.queue.unshift({ k: 'pa', side: s.side, amb: 1, maxX: 0.3, maxLen: 0.3, fb: 0.2, nomiss: 1, dur: 600 }); }
      else { S.label = { t: 'tm', n: '', until: now + 1300 }; S.queue.unshift({ k: 'pa', side: s.side, want: rand(0.45, 0.62), minAdv: 0.18, long: 1, dur: 800 }); } }
    { const g2 = gameState(S, S.M, s.side); S.step = { k: 'wait', t0: now, t1: now + (s.tm ? 520 : 380) + (g2.hold ? ((S.lag || 0) > 1.5 ? 600 : 1500) : g2.diff > 0 && S.M.min >= 60 ? ((S.lag || 0) > 1.5 ? 250 : 600) : g2.chase ? -120 : 0) }; /* v213: cera menor quando o desenho está atrasado */ return; } /* v188: tiro de meta lento de quem ganha, rápido de quem corre atrás */
  }
  if (s.k === 'wait') { S.step = { k: 'wait', t0: now, t1: now + (s.dur || 300) }; return; }
  if (s.k === 'punch') { // goleiro soca para longe da área (bola sem dono, os dois vão buscar)
    const gk = Object.values(S.meta).find(o => o.sd === s.side && o.pos === 'GOL' && !o.off); if (!gk || dist(S.ps[gk.id], B) > 0.05) return;
    const [px, py] = tf(gk.home, rand(0.22, 0.32), rand(0.25, 0.75)); S.car = null; S.label = { t: 'soco', n: gk.n, until: now + 1300 };
    fly(px, py, 620, { h: 0.4, hEnd: 0 }); return;
  }
  if (s.k === 'lab') { S.label = { t: s.t, n: s.n || '', until: now + 1300 }; return; }
  if (s.k === 'give') { if (S.meta[s.id]) give(s.id, s.dur || 160); return; }
  if (s.k === 'pick') { // bola sem dono: o mais perto do time que vai atacar busca
    const nb = nearest(S, s.side, B, S.noRe && now - S.noRe.t < 3500 ? S.noRe.id : null); S.noRe = null; if (nb) { if (dist(S.ps[nb.id], B) < 0.02) give(nb.id, 160); else { S.car = null; S.chase = { id: nb.id, until: now + 1800 }; } } S.poss = s.side; return; // vai até a bola (não é a bola que vem até ele)
  }
  if (s.k === 'tk') {
    if (!car) { S.queue.unshift({ k: 'pick', side: s.side, dur: 250 }); return; }
    if (car.pos === 'GOL' && car.sd !== s.side && (s.gkr || 0) < 2) { s.gkr = (s.gkr || 0) + 1; S.queue.unshift(gkOut(S, car, s.m), s); return; } /* v239 */
    const nb = nearest(S, s.side, S.ps[car.id]);
    if (!nb) return;
    const real = S.trans === 'realista';
    if (dist(S.ps[nb.id], S.ps[car.id]) < 0.13 && !(s.pl && Math.random() < clamp(0.22 * Math.pow((car.dr || 60) / (nb.ds || 60), 1.6) * Math.pow((car.fo || 60) / (nb.fo || 60), 0.7) /* v188: Força segura o marcador */ * (S.M && S.M.min >= 70 && !nb.fresh ? /* v156: era M.min (M não existe aqui: quebrava o lance de vez em quando) */ 1 + Math.max(0, 85 - (nb.fit || 100)) / 50 : 1), 0.08, 0.5))) { /* v139: bom driblador escapa mais do bote */ const Pc = S.ps[car.id], shd = Math.hypot(Pc.vx, Pc.vy) > 0.1 && Math.random() < clamp(0.35 * (nb.fo || 65) / (car.fo || 65), 0.15, 0.6); /* v139: o mais forte vai no ombro */ if (shd) S.label = { t: 'ombro', n: nb.n, until: now + 1000 }; S.step = { k: 'tk', shd, tk: nb.id, vic: car.id, t0: now, t1: now + Math.max(real && tf(car.home, S.ps[car.id].x, S.ps[car.id].y)[0] < 0.7 ? 1100 : 420, s.dur), pl: s.pl, esc: s.esc }; return; }
    // longe: o portador tenta o passe e o adversário corta no meio do caminho
    const mate = pickMate(S, car.id, 0.6) || car.id, Q = S.ps[mate];
    const ix = B.x + (Q.x - B.x) * 0.55, iy = B.y + (Q.y - B.y) * 0.55, cut = nearest(S, s.side, { x: ix, y: iy });
    if (cut) { fly(ix, iy, Math.max(300, s.dur || 300), { toId: cut.id }); S.poss = s.side; turnover(S, car.sd, now); S.cpress = { side: car.sd, until: now + (S.trans === 'realista' ? 3000 : 1600) }; S.fwdNext = s.side; if (tf(car.home, B.x, B.y)[0] < 0.7) S.turnBurst = { side: cut.sd, until: now + 3500 }; /* v188: erro de passe no meio vira contra-ataque vertical */ S.label = { t: 'inter', n: cut.n, until: now + 900 }; }
    return;
  }
  if (s.k === 'set') {
    const home = s.side === 'h';
    let x, y;
    /* v195: escanteio nunca nasce do nada — a bola precisa estar no ataque e desviar em alguém antes de sair pela linha de fundo */
    if (s.type === 'esc' && !s.defl && !s.ran && (s.pre || 0) < 9) {
      const ux = tf(home, B.x, B.y)[0];
      if (ux < 0.62) { s.pre = (s.pre || 0) + 1; S.queue.unshift(ux < 0.5 && s.pre < 6 && car && car.sd === s.side ? { k: 'pa', side: s.side, want: Math.min(0.74, ux + 0.28), minAdv: 0.1, nomiss: 1, dur: 520 } : { k: 'dr', side: s.side, to: 0.78, dur: 700 }, s); return; }
      s.defl = 1; S.queue.unshift(s); if (ckDefl(S, now, s.side, null, 0, null)) return; S.queue.shift(); s.defl = 0;
      s.pre = (s.pre || 0) + 1; { const cr = S.car && S.meta[S.car], yy = cr ? tf(cr.home, S.ps[cr.id].x, S.ps[cr.id].y)[1] : 0.5; S.queue.unshift(s.pre > 1 && cr && cr.sd === s.side ? { k: 'dr', side: s.side, fin: 1, px: 0.88, py: yy < 0.5 ? 0.22 : 0.78, dur: 700 } : { k: 'dr', side: s.side, to: 0.8, dur: 700 }, s); } /* v235 */ return; /* v197: ninguém para desviar: o ataque avança e tenta de novo */
    }
    if (s.type === 'esc' && !s.defl && !s.ran) { const q = S.queue.find(q => q.k === 'sh'); if (q) q.noCk = 1; return; } /* v197: não conseguiu desviar em ninguém: o escanteio fica só no texto (antes a bola aparecia na bandeirinha) */
    if (s.type === 'esc' && S.pendCk && S.pendCk.side === s.side && S.car && S.car === s.taker && !s.ran) s.rdy = 1; /* v227: a bola já está arrumada na bandeirinha */
    if (s.sx != null) { x = s.sx; y = s.sy; } // o lugar da cobrança é sorteado uma vez só
    else if (s.type === 'pen') { x = 0.885; y = 0.5; }
    else if (s.type === 'esc') { const [ux, uy] = tf(home, B.x, B.y); x = 0.995; y = ux > 0.95 && (uy < 0.08 || uy > 0.92) ? (uy < 0.5 ? 0.012 : 0.988) : Math.random() < 0.5 ? 0.012 : 0.988; }
    else { // falta: cobrada de onde aconteceu (fora da área)
      const [ux, uy] = tf(home, B.x, B.y); y = clamp(uy, 0.04, 0.96); x = clamp(ux, 0.05, Math.abs(y - 0.5) < 0.31 ? 0.825 : 0.96); if (s.rt !== 'cruzada') { x = clamp(x, 0.715, 0.825); y = clamp(y, 0.24, 0.76); } /* v235 */
      // de longe (mais de ~33 m do gol) não tem chute direto: outro bate e levanta na área para o cabeceio
      if ((x < 0.68 || Math.abs(y - 0.5) > 0.28) && s.rt !== 'cruzada' && !s.farDone) { // muito aberta (perto da linha de fundo/lateral) também não dá chute direto
        s.farDone = 1; s.far = 1; s.rt = 'longe'; const shId = s.shooter && S.meta[s.shooter] ? s.shooter : s.taker;
        const nt = Object.values(S.meta).filter(o => o.sd === s.side && !o.off && o.pos !== 'GOL' && o.id !== shId).sort((a, b) => dist(S.ps[a.id], B) - dist(S.ps[b.id], B))[0];
        if (nt && shId) {
          s.taker = nt.id;
          S.queue = S.queue.filter(q => !(q.k === 'lab' && q.t === 'fkesp') && !(q.k === 'pa' && q.ens));
          const i = S.queue.findIndex(q => q.k === 'sh');
          if (i >= 0) { const q = S.queue[i]; q.setp = 'esc'; q.z = undefined; q.shooter = shId; S.queue.splice(i, 0, { k: 'cross', toId: shId, side: s.side, rt: 'area', fk: 1, far: x < 0.68 ? 1 : 0, dur: 800 }); }
        }
      }
    }
    s.sx = x; s.sy = y;
    const tk = s.taker && S.meta[s.taker] ? s.taker : null;
    const [bx, by] = tf(home, x, y);
    const far = Math.hypot(B.x - bx, B.y - by) > 0.04, bx0 = B.x, by0 = B.y;
    const [tpx, tpy] = tf(home, x - 0.018, y + (s.type === 'esc' ? (y < 0.5 ? -0.006 : 0.006) : 0));
    if (tk && !s.ran && Math.hypot(S.ps[tk].x - tpx, S.ps[tk].y - tpy) > 0.06) { // o cobrador vai até a bola, os outros já se arrumam
      const d = Math.hypot(S.ps[tk].x - tpx, S.ps[tk].y - tpy); s.ran = 1; S.pendCk = null;
      S.runs[tk] = { x: tpx, y: tpy, until: now + 3000 };
      const defs0 = Object.values(S.meta).filter(o => o.sd !== s.side && !o.off && o.pos !== 'GOL'), gl0 = tf(home, 1, 0.5), wd0 = Math.hypot(gl0[0] - bx, gl0[1] - by) || 1;
      S.setp = { type: s.type, side: s.side, taker: tk, rt: s.rt || null, wall: s.type === 'falta' ? defs0.sort((a, b) => dist(S.ps[a.id], { x: bx, y: by }) - dist(S.ps[b.id], { x: bx, y: by })).slice(0, 4).map(o => o.id) : [], wx: bx + (gl0[0] - bx) * 0.1 / wd0, wy: by + (gl0[1] - by) * 0.1 / wd0, until: now + 6000 };
      S.car = null; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: bx, y1: by, t0: now, t1: now + 420, cx: 0, cy: 0, h: far ? 0.2 : 0, toId: null, rs: 1 };
      S.queue.unshift({ k: 'wait', keep: 1, dur: clamp(d / 0.34 * 1000 - 420, 150, 1100) }, s); return;
    }
    if (tk && S.car !== tk && Math.hypot(S.ps[tk].x - tpx, S.ps[tk].y - tpy) > 0.014 && (s.tries || 0) < 25) { s.tries = (s.tries || 0) + 1; S.runs[tk] = { x: tpx, y: tpy, until: now + 600 }; if (S.setp) S.setp.until = Math.max(S.setp.until, now + 3000); S.queue.unshift({ k: 'wait', keep: 1, dur: 120 }, s); return; }
    B.x = bx; B.y = by; B.z = 0; S.car = tk; S.poss = s.side; S.pendCk = null;
    if (tk) { const P = S.ps[tk]; P.vx = P.vy = 0; delete S.runs[tk]; }
    const defs = Object.values(S.meta).filter(o => o.sd !== s.side && !o.off && o.pos !== 'GOL');
    const wall = s.type === 'falta' ? defs.sort((a, b) => dist(S.ps[a.id], B) - dist(S.ps[b.id], B)).slice(0, 4).map(o => o.id) : [];
    const gl = tf(home, 1, 0.5), wd = Math.hypot(gl[0] - bx, gl[1] - by) || 1;
    S.setp = { type: s.type, side: s.side, taker: tk, rt: s.rt || null, wall, wx: bx + (gl[0] - bx) * 0.1 / wd, wy: by + (gl[1] - by) * 0.1 / wd, until: now + Math.max(700, s.dur || 700) + 2600 + (s.type === 'pen' ? 6400 : 0) }; /* v211, v235 */
    if (far && tk && !s.ran) { // a bola rola até a marca / bandeirinha / lugar da falta antes da cobrança
      B.x = bx0; B.y = by0; S.car = null; fly(bx, by, 420, { toId: tk, h: 0.2 }); S.queue.unshift({ k: 'wait', dur: Math.max(350, s.dur - 420) }); return;
    }
    { const stg = s.type === 'pen' ? 3900 /* v235: mais tempo de apreensão (era 2600) */ /* v211: pênalti com calma — ajeita a bola, respira, o goleiro se mexe e o juiz apita */ : s.rdy ? 0 : s.type === 'falta' || s.type === 'esc' ? ((S.lag || 0) > 1.2 ? 550 : 900) /* v227 */ : 0; // v150: cobrança encenada — ajeita a bola, a barreira se arruma, o juiz apita
      if (tk && stg) { S.adj = { id: tk, t0: now, until: now + (s.type === 'pen' ? 1900 : 1000) }; S.label = { t: 'ajeita', n: S.meta[tk].n, until: now + 1300 }; }
      const wd2 = s.rdy ? 450 : Math.max(700, s.type !== 'pen' && (S.lag || 0) > 1.2 ? 700 : s.dur || 700) + stg; /* v227: com lance esperando, a cobrança não demora 3 s depois de tudo pronto */ if (stg) S.whistleAt = now + wd2 - (s.type === 'pen' ? 0 : 260); if (s.type === 'pen' && tk) S.penRun = { id: tk, at: now + wd2 + 2700 /* v235: apito, respira fundo e só então parte para a bola */, sd: 1 }; if (s.type === 'pen' && tk) { const q = S.queue.find(q => q.k === 'sh' && q.setp === 'pen'); penSet(S, S.meta[tk], Object.values(S.meta).find(o => o.sd !== s.side && o.pos === 'GOL' && !o.off), q ? q.out : null, q ? q.tp : null, 0); } /* v239 */ /* v214: o 3D sabe quando o pé encosta e mostra a corrida inteira */
      const dirF = s.type === 'falta' && tk && s.rt !== 'cruzada' && s.rt !== 'ensaiada' && !s.far; if (dirF) S.penRun = { id: tk, at: now + 60000, fk: 1, bx, by, sd: /L/.test(String(S.meta[tk].ft || '')) ? -1 : 1 };
      S.step = { k: 'wait', t0: now, t1: now + wd2, tkw: dirF || s.type === 'pen' ? 0 : 1 }; return; }
  }
  /* v201: escanteio sempre do time que ataca aquela bandeirinha (antes o cruzamento podia sair com o lado do outro time e ir para a área do campo de defesa, até o goleiro) */
  if ((s.k === 'cross' || s.k === 'cks') && Math.min(Math.hypot(B.x, B.y), Math.hypot(B.x, 1 - B.y), Math.hypot(1 - B.x, B.y), Math.hypot(1 - B.x, 1 - B.y)) < 0.035) {
    const atk = B.x > 0.5 ? 'h' : 'a';
    if (s.side !== atk) { s.side = atk; const box = Object.values(S.meta).filter(o => o.sd === atk && !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], { x: atk === 'h' ? 0.9 : 0.1, y: 0.5 }) - dist(S.ps[b.id], { x: atk === 'h' ? 0.9 : 0.1, y: 0.5 }))[0]; s.toId = box ? box.id : null; if (s.k === 'cks') { s.k = 'cross'; s.rt = s.rt || 'area'; } }
  }
  if (s.k === 'cks') { // escanteio curto: um companheiro encosta perto da bandeirinha, recebe e cruza de lá
    if (!car || car.sd !== s.side) return;
    const [cx0, cy0] = tf(car.home, B.x, B.y), low = cy0 < 0.5;
    const [mx, my] = tf(car.home, 0.93, low ? 0.13 : 0.87);
    const m = s.mate && S.meta[s.mate] ? S.meta[s.mate] : Object.values(S.meta).filter(o => o.sd === car.sd && !o.off && o.pos !== 'GOL' && o.id !== car.id && !(S.setp && S.setp.taker === o.id)).sort((a, b) => dist(S.ps[a.id], { x: mx, y: my }) - dist(S.ps[b.id], { x: mx, y: my }))[0];
    if (!m) return; s.mate = m.id;
    if (dist(S.ps[m.id], { x: mx, y: my }) > 0.02 && (s.tries || 0) < 12) { s.tries = (s.tries || 0) + 1; S.runs[m.id] = { x: mx, y: my, until: now + 700 }; S.queue.unshift({ k: 'wait', keep: 1, dur: 140 }, s); return; }
    if (dist(S.ps[m.id], { x: mx, y: my }) > 0.05) { const tg = Object.values(S.meta).filter(o => o.sd === car.sd && !o.off && o.pos !== 'GOL' && o.id !== car.id).sort((a, b) => dist(S.ps[a.id], { x: car.home ? 0.9 : 0.1, y: 0.5 }) - dist(S.ps[b.id], { x: car.home ? 0.9 : 0.1, y: 0.5 }))[0]; S.queue.unshift({ k: 'cross', toId: tg && tg.id, side: s.side, rt: 'area' }); return; } /* v201: ninguém chegou perto: cruza na área (antes tocava para alguém a 30 m) */
    S.label = { t: 'ck_curto', n: '', until: now + 1100 };
    fly(mx, my, 420, { toId: m.id, h: 0 }); return;
  }
  if (s.k === 'cross') { // cruzamento na área e o cabeceio
    if ((s.ck || (S.setp && S.setp.type === 'esc')) && (s.tries || 0) < 9 && Object.values(S.meta).filter(o => o.sd === s.side && !o.off && o.pos !== 'GOL' && tf(o.home, S.ps[o.id].x, S.ps[o.id].y)[0] > 0.8).length < 3) { s.tries = (s.tries || 0) + 1; S.queue.unshift({ k: 'wait', keep: 1, dur: 150 }, s); return; } // espera o pessoal chegar na área
    const fromLow = tf(s.side === 'h', B.x, B.y)[1] < 0.5, near = fromLow ? -1 : 1; // lado da bola: 1º pau é o do lado da cobrança
    const [x1, y1] = s.gkc ? tf(s.side === 'h', rand(0.93, 0.955), rand(0.44, 0.56)) : s.rt === '1pau' ? tf(s.side === 'h', rand(0.935, 0.955), 0.5 + near * rand(0.03, 0.05)) : s.rt === '2pau' ? tf(s.side === 'h', rand(0.9, 0.93), 0.5 - near * rand(0.05, 0.08)) : s.rt === 'area' ? tf(s.side === 'h', rand(0.89, 0.91), rand(0.47, 0.53)) : tf(s.side === 'h', rand(0.9, 0.93), rand(0.44, 0.56)); /* v235: mais perto do gol */
    if (s.rt && !s.gkc && !s.lab) { s.lab = 1; S.label = { t: s.far ? 'fk_longe' : s.fk ? 'fk_cruz' : 'ck_' + s.rt, n: '', until: now + 1200 }; }
    if (s.gkc) S.label = { t: 'gkc', n: '', until: now + 1600 };
    let x1b = x1, y1b = y1; if (s.fx) [x1b, y1b] = [s.fx[2], s.fx[3]];
    if (s.rt && s.toId && S.ps[s.toId] && !s.gkc) S.runs[s.toId] = { x: x1, y: y1, until: now + 1400 }; // o alvo ataca a bola no ponto combinado
    else if (s.fx) S.runs[s.toId] = { x: x1b, y: y1b, until: now + 1400 };
    else if (s.toId && S.ps[s.toId] && !s.gkc) { const P = S.ps[s.toId], [qx, qy] = tf(s.side === 'h', P.x, P.y); [x1b, y1b] = tf(s.side === 'h', clamp(qx + 0.01, 0.86, 0.95), clamp(qy, 0.36, 0.64)); }
    if (s.toId && S.meta[s.toId] && !s.gkc && !s.hclr && (s.tw || 0) < 9) { const o = S.meta[s.toId], tR = tRun(S, o, x1b, y1b), dB = Math.max(0.45, (s.dur || 700) / 1000, tBall(S, Math.hypot((x1b - B.x) * 105, (y1b - B.y) * 68), true)); if (tR > dB + 0.1) { s.tw = (s.tw || 0) + 1; s.fx = [x1, y1, x1b, y1b]; S.runs[s.toId] = { x: x1b, y: y1b, until: now + 500 }; if (S.setp) S.setp.until = Math.max(S.setp.until, now + 900); S.queue.unshift({ k: 'wait', keep: 1, dur: 110 }, s); return; } }
    if (s.toId && S.meta[s.toId] && !s.gkc && !s.hclr) { const o = S.meta[s.toId], Q = S.ps[s.toId], tR = tRun(S, o, x1b, y1b), dB = Math.max(0.45, (s.dur || 700) / 1000, tBall(S, Math.hypot((x1b - B.x) * 105, (y1b - B.y) * 68), true)); if (tR > dB + 0.1) { const f = dB / tR, [mx] = tf(o.home, Q.x + (x1b - Q.x) * f, 0); if (mx > 0.855) { x1b = Q.x + (x1b - Q.x) * f; y1b = Q.y + (y1b - Q.y) * f; } } } /* v235: só cruza quando o alvo consegue chegar na bola */
    if (S.car && S.meta[S.car]) S.touch = S.meta[S.car].sd;
    S.car = null; S.pendCk = null;
    const dd = Object.values(S.meta).filter(o => o.sd !== s.side && !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], { x: x1, y: y1 }) - dist(S.ps[b.id], { x: x1, y: y1 }))[0];
    const dur = Math.max(450, s.dur || 700); /* v201: sem dur dava NaN e o voo nunca terminava */
    S.duel = dd ? { def: dd.id, x: x1b + (s.side === 'h' ? 0.012 : -0.012), y: y1b + (Math.random() - 0.5) * 0.02, until: now + dur + 500 } : null;
    if (s.hclr && dd) S.hclr = { def: dd.id, att: s.toId }; // o zagueiro chega antes e afasta de cabeça
    if (S.setp) S.setp.until = Math.min(S.setp.until, now + dur + 500); // depois do cruzamento cada um volta ao jogo
    fly(x1b, y1b, dur, { toId: s.toId, h: 0.9, hEnd: 0.3, cy: (B.y < 0.5 ? 1 : -1) * 0.05 }); return;
  }
  if (s.k === 'rs') return restart(S, s, now);
  if (s.k === 'pk') return penKick(S, s, now);
  if (s.k === 'foul') { // quem leva o cartão chega atrasado no portador do outro time
    const vs = other(s.side);
    if (!car || car.sd !== vs) { if (!s.retry) { s.retry = 1; S.queue.unshift(car ? { k: 'tk', side: vs, dur: 300 } : { k: 'pick', side: vs, dur: 250 }, s); } return; }
    if (car.pos === 'GOL' && !s.pre && !s.gkr) { s.gkr = 1; S.queue.unshift(gkOut(S, car, s.m), s); return; } /* v239 */
    if (s.pre === 'pen') { const [vx, vy] = tf(car.home, S.ps[car.id].x, S.ps[car.id].y); if (!inArea(vx - 0.006, vy) && (s.inB || 0) < 9) { s.inB = (s.inB || 0) + 1; S.queue.unshift({ k: 'dr', side: vs, fin: 1, dur: 450 }, s); return; } } // pênalti: a falta é sempre dentro da área
    if (s.pre === 'falta') { /* v235: a falta acontece onde a cobrança vai ser — direta e ensaiada de frente para o gol, fora da área; cruzada mais aberta */
      const [vx, vy] = tf(car.home, S.ps[car.id].x, S.ps[car.id].y), cz = s.rt === 'cruzada', bad = cz ? vx < 0.68 || inArea(vx, vy) : vx < 0.725 || inArea(vx + 0.02, vy) || Math.abs(vy - 0.5) > 0.25;
      if (bad && (s.inB || 0) < 5) { s.inB = (s.inB || 0) + 1; const px = clamp(vx, cz ? 0.72 : 0.74, 0.805); S.queue.unshift({ k: 'dr', side: vs, fin: 1, px, py: cz ? clamp(vy, 0.12, 0.88) : 0.5 + clamp((vy - 0.5) * 0.7, -0.2, 0.2), dur: 450 }, s); return; } }
    { const [vx] = tf(car.home, S.ps[car.id].x, S.ps[car.id].y); if (vx > 0.72 && !s.pre) { if (s.card) S.label = { t: s.card === 'r' ? 'card_r' : 'card_y', n: s.n || '', until: now + 2000 }; return; } } // na área seria pênalti: fica só o cartão
    const fo = Object.values(S.meta).find(m => m.sd === s.side && !m.off && m.n === s.n) || nearest(S, s.side, S.ps[car.id]);
    if (!fo) return;
    { /* v196: ninguém sofre falta sozinho — quem comete corre até o portador antes do apito */
      const Pf = S.ps[fo.id], Pv = S.ps[car.id], dm = Math.hypot((Pf.x - Pv.x) * 105, (Pf.y - Pv.y) * 68);
      if (dm > 12 && !s.pz && !s.pre) { s.pz = 1; /* v227 */
        const pd = o => Math.hypot((S.ps[o.id].x - Pf.x) * 105, (S.ps[o.id].y - Pf.y) * 68), cd = o => Math.hypot((S.ps[o.id].x - Pv.x) * 105, (S.ps[o.id].y - Pv.y) * 68);
        const mt = Object.values(S.meta).filter(o => o.sd === vs && !o.off && o.pos !== 'GOL' && o.id !== car.id && cd(o) > 6 && cd(o) < 32 && tf(o.home, S.ps[o.id].x, S.ps[o.id].y)[0] < 0.7).sort((a, b) => pd(a) - pd(b))[0];
        if (mt && pd(mt) < dm * 0.6) { S.runs[fo.id] = { x: S.ps[mt.id].x, y: S.ps[mt.id].y, until: now + 1500 }; S.queue.unshift({ k: 'pa', side: vs, to: mt.id, nomiss: 1, dur: NAT.pa, m: s.m }, s); return; } }
      if (dm > 2.2 && (s.chase || 0) < 12) { /* v210: mais tempo para chegar (antes 7) */ s.chase = (s.chase || 0) + 1; S.runs[fo.id] = { x: Pv.x, y: Pv.y, until: now + 700 }; S.queue.unshift({ k: 'wait', keep: 1, dur: 280 }, s); return; }
      /* v210: sem teletransporte — se ainda não chegou, a falta é dada de onde ele está (antes ele pulava até o portador) */
    }
    const vxA = tf(car.home, S.ps[car.id].x, S.ps[car.id].y)[0];
    if (s.tat) S.runs[fo.id] = { x: S.ps[car.id].x, y: S.ps[car.id].y, until: now + 650 }; // corre atrás e puxa
    S.step = { k: 'foul', fo: fo.id, vic: car.id, t0: now, t1: now + 650, card: s.card, tat: s.tat, n: s.n || fo.n, pre: s.pre, vr: s.vr, inj: s.inj && s.inj === car.id ? s.inj : null, adv: !!(s.card && !s.pre && vxA > 0.5 && vxA < 0.78 && Math.random() < 0.4) }; return;
  }
  if (s.k === 'clr') { // zagueiro chega no portador, toma a bola e manda longe para um companheiro
    if (!car || car.sd === s.side) return;
    const nb = nearest(S, s.side, S.ps[car.id]);
    if (!nb) return;
    S.step = { k: 'tk', tk: nb.id, vic: car.id, t0: now, t1: now + Math.max(300, Math.min(500, s.dur || 400)), clr: 1 }; return;
  }
  // daqui para baixo precisa de alguém com a bola, do time certo
  if (!car || car.sd !== s.side) {
    if (s.k === 'build' && (s.retry || 0) > 2) return; // v150: recupera a bola e ainda monta a jogada (só desiste depois de 3 tentativas)
    if (s.k === 'sh' || s.k === 'pa' || s.k === 'dr' || s.k === 'atk' || s.k === 'xout' || s.k === 'dfl' || s.k === 'off' || s.k === 'drl' || s.k === 'build') {
      // a posse ainda não chegou ao time que ataca: resolve primeiro (desarme ou bola sem dono) e tenta de novo
      if (s.k === 'off' && s.retry) return;
    if (s.retry > 1 && (s.k === 'xout' || s.k === 'dfl')) { if (!(car && car.sd !== s.side && tf(s.side === 'h', B.x, B.y)[0] < 0.8)) ckDefl(S, now, s.side, null, s.k === 'dfl', s.m); return; } /* v167: sem a bola, só vira escanteio se a defesa desviar perto da área (nada de bola aparecendo na bandeirinha) */
      if (s.retry > 1) { if ((s.k === 'sh' || s.k === 'atk') && s.shooter && S.meta[s.shooter]) { if (s.retry < 4 && car) { s.retry++; S.queue.unshift({ k: 'tk', side: s.side, dur: 450 }, s); } else { give(s.shooter, 320); S.queue.unshift(s); } } return; } // desarme de verdade (sem drible) antes de entregar a bola
      s.retry = (s.retry || 0) + 1;
      S.queue.unshift(car ? { k: 'tk', side: s.side, dur: 350 } : { k: 'pick', side: s.side, dur: 250 }, s);
    }
    return;
  }
  const P = S.ps[car.id], [cx, cy] = tf(car.home, P.x, P.y);
  // goleiro nunca sai conduzindo: solta a bola para um companheiro e a jogada segue com quem recebeu
  if (car.pos === 'GOL' && ['dr', 'drl', 'build', 'xout', 'atk', 'off'].includes(s.k) && (s.gkp || 0) < 3) {
    const pass = { k: 'pa', side: car.sd, amb: 1, maxX: 0.55, nomiss: 1, dur: NAT.pa || 500, m: s.m };
    if (s.k === 'dr' || s.k === 'drl') S.queue.unshift(pass); else S.queue.unshift(pass, Object.assign({}, s, { gkp: (s.gkp || 0) + 1 }));
    return;
  }
  if (s.k === 'build') { // constrói até a intermediária com as mesmas jogadas do jogo corrido, mas sempre procurando a frente
    const minN = s.ctr ? 1 : 2; // contra-ataque: 1 passe vertical já basta; jogada normal: pelo menos 2 toques antes do lance final
    if ((cx > 0.56 && s.n >= minN) || s.n >= (S.rap ? 3 : 5) || (S.lag || 0) > 3.2) return;
    if (cx > 0.56) { const nx2 = Object.assign({}, s, { n: s.n + 1, _t: 0 }); offRuns(S, car, cx, cy, 'meio', now); S.queue.unshift({ k: 'pa', side: car.sd, amb: 1, maxX: Math.min(0.74, cx + 0.05), fb: 0.5, nomiss: 1, dur: NAT.pa, m: s.m }, nx2); return; } // v150: perto da área ainda troca um passe (abre na ponta / tabela) antes da finalização
    const nx = Object.assign({}, s, { n: s.n + 1, _t: 0 }), phase = cx < 0.33 ? 'saida' : 'meio', op = other(car.sd);
    offRuns(S, car, cx, cy, phase, now);
    const crowd = Object.values(S.meta).filter(o => o.sd === op && !o.off && dist(S.ps[o.id], P) < 0.18).length, r = Math.random();
    let act;
    if (S.overlap && now < S.overlap.until && S.meta[S.overlap.id]) { act = [{ k: 'pa', side: car.sd, to: S.overlap.id, amb: 1 }]; S.overlap = null; }
    else if (crowd >= 3 && Math.abs(cy - 0.5) > 0.12 && r < 0.4) { act = [{ k: 'pa', side: car.sd, amb: 1, far: 1, long: 1, maxX: 0.6, fb: 0.8 }]; S.label = { t: 'virada', n: car.n, until: now + 1000 }; }
    else if (r < 0.25 && cx > 0.33) { const m = pickMate(S, car.id, null, { amb: 1, maxX: 0.6, maxLen: 0.2, fb: 1 }); act = m ? [{ k: 'pa', side: car.sd, to: m, amb: 1, tab: car.id }, { k: 'pa', side: car.sd, to: car.id, amb: 1, one: 1, through: 1 }] : null; if (m) S.label = { t: 'tabela', n: car.n, until: now + 1000 }; }
    else if (openAhead(S, car) && r < 0.6) act = [{ k: 'dr', side: car.sd, amb: 1 }];
    if (!act) act = [{ k: 'pa', side: car.sd, amb: 1, maxX: 0.6, fb: 2, nomiss: 1 }];
    for (const a of act) { a.m = s.m; a.dur = NAT[a.k] || 500; if (a.k === 'pa') a.nomiss = 1; }
    S.queue.unshift(...act, nx); return;
  }
  if (s.k === 'atk') { // monta a jogada do chute a partir de onde a bola está (nunca volta do ataque para o meio-campo)
    /* v235: reescrito — quem dá o último passe é quem o texto diz, e esse passe procura o lugar do chute que o texto conta: dentro da área, de cabeça
       na pequena área, ou de fora (antes quem ia marcar recebia longe e chutava de onde estava: metade dos gols "de dentro da área" saía de fora) */
    const T = Math.max(900, s.dur || 1500), ok = id => id && S.meta[id] && !S.meta[id].off && S.meta[id].sd === car.sd && S.ps[id], sh = ok(s.shooter) ? s.shooter : car.id;
    const as = ok(s.as) && s.as !== sh ? s.as : null, seq = [], q = !!s.q || (S.lag || 0) > 1.6, longe = s.z === 'longe', ln = (S.offLine && S.offLine[car.sd]) || 0.85, sO = S.meta[sh];
    let h = car.id; const PA = (to, o) => { if (!to || to === h) return; seq.push(Object.assign({ k: 'pa', side: s.side, to, dur: T * 0.17 }, o)); h = to; };
    const FP = (ft, o) => { if (h === sh) seq.push({ k: 'dr', side: s.side, fin: 1, fora: longe ? 1 : 0, dur: T * 0.2 }); else PA(sh, Object.assign({ fin: 1, ft, f1: s.hd || ['primeira', 'voleio', 'bicicleta', 'empurra'].includes(s.tp) ? 1 : 0, anul: s.out === 'anul' ? 1 : 0 }, o)); };
    if (sh !== car.id) { const [, hy] = tf(sO.home, S.ps[sh].x, S.ps[sh].y), [rx, ry] = tf(sO.home, longe ? 0.74 : Math.min(ln - 0.006, 0.86), 0.5 + clamp((hy - 0.5) * 0.6, -0.22, 0.22)); S.runs[sh] = { x: rx, y: ry, until: now + 4200 }; S.runner = { id: sh, until: now + 2800 }; } // já vai se colocando na linha do último zagueiro
    if (s.ogD && S.meta[s.ogD]) { const D = S.meta[s.ogD], [dx, dy] = tf(car.home, 0.935, 0.5 + rand(-0.05, 0.05)); S.runs[D.id] = { x: dx, y: dy, until: now + 5000 }; }
    const mates = Object.values(S.meta).filter(o => o.sd === car.sd && !o.off && o.pos !== 'GOL' && o.id !== sh), at = o => tf(o.home, S.ps[o.id].x, S.ps[o.id].y);
    const side = id => { const y = at(S.meta[id])[1]; return Math.abs(y - 0.5) > 0.12 ? (y < 0.5 ? -1 : 1) : s.sd === 'e' ? -1 : s.sd === 'd' ? 1 : y < 0.5 ? -1 : 1; };
    if (cx < 0.42 && s.z !== 'contra' && !(q && as)) seq.push({ k: 'pa', side: s.side, want: Math.min(0.62, cx + 0.22), minAdv: 0.06, dur: T * 0.18 }), h = null; // de trás: primeiro a bola chega ao meio
    const og = s.setp ? 'n' : s.og || (s.out === 'anul' ? 'enf' : 'n'); // gol anulado = impedimento: bola nas costas da zaga
    if (longe) { // de fora da área: recebe de frente, na meia-lua ou perto dela, e bate
      if (as) PA(as); if (og === 'ind') S.label = { t: 'ind', n: sO.n, until: now + 1500 }; if (s.tp === 'drible') { if (h !== sh) PA(sh, { fin: 1, ft: 'frente' }); seq.push({ k: 'dr', side: s.side, fin: 1, fora: 1, px: 0.8, dur: T * 0.2, skill: 1 }); } else FP('fora');
    } else if (s.z === 'contra') {
      S.counter = { side: s.side, until: now + Math.min(T + 1800, 3600) };
      for (const o of mates.filter(o => o.id !== car.id && o.id !== as && (FWD.has(o.pp) || o.pp === 'MEI')).slice(0, 2)) { const [rx, ry] = tf(o.home, Math.min(ln - 0.01, rand(0.74, 0.82)), clamp(at(o)[1], 0.2, 0.8)); S.runs[o.id] = { x: rx, y: ry, until: now + T + 1200 }; }
      const ahead = sd0 => Object.values(S.meta).filter(o => o.sd === sd0 && !o.off && o.pos !== 'GOL' && tf(car.home, S.ps[o.id].x, S.ps[o.id].y)[0] > cx - 0.02).length, nA = ahead(car.sd), nD = ahead(other(car.sd));
      if (nA >= nD) S.label = { t: 'c3v2', n: Math.min(nA, 4) + ' contra ' + Math.max(1, Math.min(nD, 4)), until: now + 1300 };
      if (as) PA(as); if (cx < 0.6 && h === car.id && !q) seq.push({ k: 'dr', side: s.side, to: Math.min(0.72, cx + 0.16), dur: T * 0.25 }); // conduz, atrai o zagueiro e solta
      FP('enf');
    } else if (og === 'cruz') { // cruzamento: de quem o texto diz, sempre pelo lado do campo; no alto quando o gol é de cabeça
      const cr = as || (mates.filter(o => WIDE.has(o.pp) || ['lof', 'pt', 'ala'].includes(o.rl)).sort((a, b) => (Math.abs(at(b)[1] - 0.5) - Math.abs(at(a)[1] - 0.5)) + (['pt', 'lof', 'ala'].includes(b.rl) ? 0.1 : 0) - (['pt', 'lof', 'ala'].includes(a.rl) ? 0.1 : 0))[0] || mates[0] || {}).id;
      if (cr && cr !== h) { const sg = side(cr); PA(cr, { fin: 1, ft: 'ponta', sg }); seq.push({ k: 'dr', side: s.side, fin: 1, wing: sg, dur: T * 0.16 }); } else if (cr) seq.push({ k: 'dr', side: s.side, fin: 1, wing: side(cr), dur: T * 0.16 });
      if (cr && S.meta[cr].tr.includes('xr')) seq.push({ k: 'lab', t: 'xr', n: S.meta[cr].n });
      const cz = ((car.sd === 'h' ? S.M.hty : S.M.aty) || {}).cz; FP(s.hd || s.tp === 'bicicleta' ? 'alto' : s.tp === 'voleio' ? 'meia' : Math.random() < (cz === 'rasteiro' ? 0.9 : 0.7) ? (Math.random() < 0.5 ? 'rast' : 'tras') : 'meia');
    } else if (og === 'tab') { // tabela: o finalizador toca e recebe de volta já entrando na área
      const mate = as || (mates.filter(o => o.id !== car.id).sort((a, b) => dist(S.ps[a.id], P) - dist(S.ps[b.id], P))[0] || {}).id;
      if (!q) PA(sh); if (h === sh && mate) S.label = { t: 'tabela', n: sO.n, until: now + 1100 }; PA(mate, h === sh ? { tab: sh } : null); FP('enf', { one: h === mate && Math.random() < 0.6 ? 1 : 0 });
    } else if (og === 'enf') { if (as) PA(as); FP('enf');
    } else if (og === 'ind' || og === 'erro' || og === 'roub') { // jogada individual / bola tomada lá na frente: recebe antes da área e entra com ela dominada
      if (og === 'ind') S.label = { t: 'ind', n: sO.n, until: now + 1500 }; else { S.label = { t: og, n: sO.n, until: now + 1300 }; S.counter = { side: s.side, until: now + 2600 }; }
      if (as) PA(as); if (h !== sh) PA(sh, { fin: 1, ft: 'frente' });
      if (og === 'ind' && (s.tp === 'drible' || !q)) seq.push({ k: 'dr', side: s.side, solo: 1, dur: T * 0.2, skill: 1 });
      seq.push({ k: 'dr', side: s.side, fin: 1, dur: T * 0.2 });
    } else if (og === 'reb') { // rebote: um companheiro chuta (quem deu o passe, se houver), o goleiro espalma e quem marca pega a sobra
      const first = as || (mates.filter(o => FWD.has(o.pp) || o.pp === 'MEI').sort((a, b) => dist(S.ps[a.id], P) - dist(S.ps[b.id], P))[0] || mates[0] || {}).id;
      if (first) { PA(first, { fin: 1, ft: Math.random() < 0.5 ? 'fora' : 'toque' }); seq.push({ k: 'sh', out: 'reb', side: s.side, shooter: first, reb: sh, dur: T * 0.2 }); } else FP('toque');
    } else { if (as) PA(as); FP('toque'); }
    seq.push({ k: 'sh', tp: s.tp, out: s.out, side: s.side, shooter: sh, key: s.key, z: s.z, ck: s.ck, blk: s.blk, as, cz1: og === 'cruz' ? 1 : 0, hd: s.hd ? 1 : 0, reb1: og === 'reb' ? 1 : 0, ogD: s.ogD || null, dur: T * 0.25 });
    for (const w of seq) w.m = s.m;
    S.queue.unshift(...seq); return;
  }
  if (s.k === 'dfl') { ckDefl(S, now, s.side, null, true, s.m); return; } // v167: desvio na defesa antes do escanteio do cabeceio
  if (s.k === 'xout') { // cruzamento que a zaga desvia pela linha de fundo: escanteio
    if (cx < 0.62 && (s.adv || 0) < ((S.lag || 0) > 1 ? 1 : 2)) { // bola ainda longe da área: primeiro avança pela ponta (nunca escanteio de chutão do próprio campo)
      S.queue.unshift(Object.assign({}, s, { adv: (s.adv || 0) + 1 }));
      const [fx, fy] = tf(car.home, Math.min(0.86, cx + 0.3), cy < 0.5 ? rand(0.1, 0.22) : rand(0.78, 0.9));
      S.step = { k: 'dr', tx: fx, ty: fy, t0: now, t1: now + 1100 }; return;
    }
    ckDefl(S, now, s.side, cx >= 0.62 ? 'cort' : null, false, s.m); return; // v167: cruzamento/lançamento que bate no zagueiro e sai (antes a bola ia direto para a linha sem ninguém tocar)
  }
  if (s.k === 'drl') { // ponta conduz até a linha de fundo
    const [fx, fy] = tf(car.home, rand(0.93, 0.96), cy < 0.5 ? rand(0.1, 0.2) : rand(0.8, 0.9));
    S.step = { k: 'dr', tx: fx, ty: fy, t0: now, t1: now + Math.max(450, s.dur || 450) }; return;
  }
  if (s.k === 'off') { // lançamento para quem está adiantado: bandeira sobe, apito, tiro livre indireto para quem defende
    const fw = Object.values(S.meta).filter(o => o.sd === car.sd && !o.off && o.id !== car.id && FWD.has(o.pp)).sort((a, b) => tf(b.home, S.ps[b.id].x, 0)[0] - tf(a.home, S.ps[a.id].x, 0)[0])[0];
    if (!fw) return;
    const Q = S.ps[fw.id], [qx, qy] = tf(fw.home, Q.x, Q.y), [tx, ty] = tf(fw.home, Math.min(0.9, qx + 0.07), qy);
    S.runs[fw.id] = { x: tx, y: ty, until: now + 1500 };
    fly(tx, ty, 650, { h: 0.5, ob: 'imp', side: s.side, offId: fw.id }); S.step.offId = fw.id; return;
  }
  if (s.k === 'pa' && s.ob === 'lat' && cx < 0.8) { // passe espirrado / dividida: sai pela lateral
    const [x1, y1] = tf(car.home, clamp(cx + rand(0.04, 0.16), 0.05, 0.92), cy < 0.5 ? -0.035 : 1.035);
    fly(x1, y1, 520, { h: 0.25, ob: 'lat', side: s.side }); return;
  }
  if (s.k === 'pa' && s.fin && s.to && s.to !== car.id && S.meta[s.to] && S.meta[s.to].sd === car.sd && !S.meta[s.to].off) {
    const o = S.meta[s.to], Q = S.ps[o.id], [qx, qy] = tf(o.home, Q.x, Q.y), ln = (S.offLine && S.offLine[car.sd]) || 0.85, ft = s.ft, hi = ft === 'alto' || ft === 'meia', yq = m => 0.5 + clamp((qy - 0.5) * 0.6, -m, m);
    if (s.px == null && ['alto', 'meia', 'rast', 'tras'].includes(ft) && (cx < 0.8 || Math.abs(cy - 0.5) < 0.2) && (s.wd || 0) < 2) { s.wd = (s.wd || 0) + 1; S.queue.unshift({ k: 'dr', side: s.side, fin: 1, wing: s.wg || (s.wg = cy < 0.5 ? -1 : 1), dur: 400, m: s.m }, s); return; } // ainda não chegou no lado do campo: completa a corrida antes de cruzar
    if (s.px == null && !s.ad1 && ft !== 'ponta' && cx > 0.3 && cx < 0.655 && (qx - cx) * 105 > 15 && (S.lag || 0) < 3 && (s.wd || 0) < 1) { s.ad1 = 1; S.queue.unshift({ k: 'dr', side: s.side, fin: 1, px: Math.min(cx + 0.115, 0.7), py: cy + (0.5 - cy) * 0.15, dur: 700, m: s.m }, s); return; } /* v239 */
    if (s.px == null) { // onde a finalização acontece
      if (ft === 'ponta') { s.px = clamp(Math.max(cx + 0.03, qx + 0.02), 0.83, 0.91); s.py = 0.5 + (s.sg || 1) * rand(0.31, 0.37); }
      else if (ft === 'frente') { s.px = clamp(qx + 0.03, 0.75, 0.81); s.py = yq(0.2); }
      else if (ft === 'fora') { s.px = rand(0.755, 0.8); s.py = yq(0.15); }
      else if (ft === 'alto') { s.px = rand(0.915, 0.935); s.py = clamp(0.5 + (qy - 0.5) * 0.35, 0.435, 0.565); }
      else if (ft === 'meia') { s.px = rand(0.895, 0.915); s.py = clamp(0.5 + (qy - 0.5) * 0.4, 0.42, 0.58); }
      else if (ft === 'rast') { s.px = rand(0.895, 0.92); s.py = clamp(0.5 + (qy - 0.5) * 0.4, 0.43, 0.57); }
      else if (ft === 'tras') { s.px = rand(0.866, 0.882); s.py = yq(0.13); }
      else { s.px = rand(0.866, 0.888); s.py = yq(0.17); }
    }
    let [tx, ty] = tf(o.home, s.px, s.py); const len = Math.hypot((tx - B.x) * 105, (ty - B.y) * 68), tB = Math.max(0.3, tBall(S, len, hi)), tR = tRun(S, o, tx, ty), free = s.px < 0.5 || cx >= s.px - 0.01, lim = s.anul ? ln + 0.026 : ln - 0.003;
    const sx = free ? s.px : Math.min(s.px, lim), k0 = s.px - qx > 0.001 ? clamp((sx - qx) / (s.px - qx), 0, 1) : 1, sy = qy + (s.py - qy) * k0, [ax, ay] = tf(o.home, sx, sy), dS = Math.hypot((Q.x - ax) * 105, (Q.y - ay) * 68);
    const legal = s.anul ? qx > ln + 0.014 : free || qx <= ln + 0.005; // o gol anulado sai de posição irregular de verdade; os outros, na linha
    if (!(legal && (tR <= tB + 0.12 || dS < 1.3)) && (s.wt || 0) < ((S.lag || 0) > 1.2 ? 9 : 14) + (s.f1 ? 8 : 0)) { s.wt = (s.wt || 0) + 1; const wing = ft !== 'ponta' && Math.abs(cy - 0.5) > 0.22 && cx < 0.925 && cx > 0.6 && ['alto', 'meia', 'rast', 'tras'].includes(ft); if (wing) s.wt += 3; S.runs[o.id] = { x: ax, y: ay, until: now + (wing ? 700 : 420) }; S.queue.unshift(wing ? { k: 'dr', side: s.side, fin: 1, px: cx + 0.028, py: 0.5 + Math.sign(cy - 0.5) * Math.min(0.4, Math.abs(cy - 0.5) + 0.01), dur: 300, m: s.m } : { k: 'wait', keep: 1, dur: 95 }, s); return; }
    const mxT = hi ? 1.7 : 1.45; if (tR > mxT) { const f = mxT / tR; tx = Q.x + (tx - Q.x) * f; ty = Q.y + (ty - Q.y) * f; } // longe demais: encontra no meio do caminho e ele entra na área com a bola
    const dur = clamp(Math.max(tB, Math.min(tR, mxT) * 0.98), 0.3, 1.8) * 1000; S.runs[o.id] = { x: tx, y: ty, until: now + dur + 250 }; S.finB = { id: o.id, at: now + dur, ft, ln, h: car.home };
    if (ft === 'alto' || ft === 'meia') { const dd = Object.values(S.meta).filter(z => z.sd !== car.sd && !z.off && z.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], { x: tx, y: ty }) - dist(S.ps[b.id], { x: tx, y: ty }))[0]; if (dd) S.duel = { def: dd.id, x: tx + (car.home ? 0.012 : -0.012), y: ty + (Math.random() - 0.5) * 0.02, until: now + dur + 400 }; }
    if (ft === 'enf') S.label = { t: 'enf', n: car.n, until: now + 1000 }; else if (['alto', 'meia', 'rast', 'tras'].includes(ft)) { S.xType = ft; S.label = { t: 'x_' + ft, n: car.n, until: now + 1000 }; }
    const blk = !hi && len > 9 && Object.values(S.meta).some(z => { if (z.sd === car.sd || z.off || z.pos === 'GOL') return false; const Z = S.ps[z.id]; for (let u = 0.2; u < 0.85; u += 0.15) if (Math.hypot((B.x + (tx - B.x) * u - Z.x) * 105, (B.y + (ty - B.y) * u - Z.y) * 68) < 1.2) return true; return false; }); // tem gente no caminho: por cima (cavada curta)
    fly(tx, ty, dur, { toId: o.id, h: ft === 'alto' ? 0.8 : ft === 'meia' ? 0.38 : ft === 'ponta' ? (len > 26 ? 0.6 : blk ? 0.3 : 0.03) : blk ? 0.24 : 0.02, hEnd: ft === 'alto' ? 0.27 : ft === 'meia' ? 0.14 : 0, cy: (cy < 0.5 ? 1 : -1) * (ft === 'alto' ? 0.045 : ft === 'meia' ? 0.03 : 0.012) * (car.home ? 1 : 1) });
    S.step.finP = 1; return;
  }
  if (s.k === 'pa') {
    let to = s.to && S.meta[s.to] && S.meta[s.to].sd === car.sd && !S.meta[s.to].off ? s.to : null;
    if (to === car.id) return; // já está com ele
    if ((s.pl || s.amb || (s.to && !s.mid && (S.lag || 0) < 1.5)) && !s._tn && !s.ovN && !s.ovl && !s.vrd && !s.fin && !s.thr && !s.cross && !s.cut && !s.tab && !s.through && !s.thrLost && !s.ens && !s.gk && car.pos !== 'GOL' && !(S.setp && now < S.setp.until) && !(S.restart && now < S.restart.until) && !(S.ko && now < S.ko.until)) { const r = betterPass(S, s, car, cx, cy, now); if (r === 1) return; if (r) { s = r; to = r.to; } } /* v239 */
    if (to && S.meta[to].pos === 'GOL' && car.pos !== 'GOL') { const dG = Math.hypot((S.ps[to].x - S.ps[car.id].x) * 105, (S.ps[to].y - S.ps[car.id].y) * 68); if (dG > 22 || tf(car.home, S.ps[car.id].x, S.ps[car.id].y)[0] > 0.3) to = null; } /* v201: recuo para o goleiro só de quem está perto dele (antes o passe ficava na fila e um atacante tocava 50–60 m para trás); senão toca para o companheiro mais perto e livre */
    if ((s.through || s.thrLost) && to && !s.one && !s.antic && S.ps[to] && (S.lag || 0) < 2) {
      // corrida antecipada: o atacante olha, dá um passo na direção da bola (ameaça) e arranca para as costas da zaga; o passe sai no tempo da corrida
      s.antic = 1; const o = S.meta[to], [rx, ry] = tf(o.home, S.ps[to].x, S.ps[to].y), off = (S.offLine && S.offLine[o.sd]) || 0.85;
      const [ax, ay] = tf(o.home, rx - 0.025, ry + (cy - ry) * 0.15), [gx, gy] = tf(o.home, Math.min(Math.max(rx + 0.07, off - 0.006), 0.84), ry + (0.5 - ry) * 0.2);
      S.runs[to] = { x: ax, y: ay, until: now + 170, next: { x: gx, y: gy, ms: 1600 } };
      S.queue.unshift({ k: 'wait', keep: 1, dur: 330 }, s); return;
    }
    // terceiro homem: a bola vai para o meia e o atacante já começa a correr esperando o próximo passe
    if (to && ['MEI', 'MC'].includes(S.meta[to].pp) && cx > 0.35 && cx < 0.62 && !S.runner && Math.random() < 0.35) {
      const r = Object.values(S.meta).find(o => o.sd === car.sd && !o.off && o.id !== to && o.id !== car.id && (FWD.has(o.pp) || o.rl === 'som') && !S.runs[o.id]);
      if (r) { const [rx, ry] = tf(r.home, S.ps[r.id].x, S.ps[r.id].y), off = (S.offLine && S.offLine[r.sd]) || 0.85; runTo(S, r, Math.min(Math.max(rx + 0.05, off - 0.008), 0.8), ry + (0.5 - ry) * 0.3, now, 1500); S.runner = { id: r.id, until: now + 1500 }; }
    }
    let want = s.want || 0.6, minAdv = s.minAdv;
    if (s.free) {
      // na cara do gol e o minuto não teve chute: a defesa chega junto e afasta (nada de tocar para trás)
      if (cx > 0.74) { S.queue.unshift({ k: 'clr', side: car.sd === 'h' ? 'a' : 'h', dur: s.dur }); return; }
      if (!(s.minAdv != null && s.minAdv < -0.2)) { want = Math.max(want, cx - 0.05); minAdv = cx > 0.6 ? -0.03 : -0.1; }
      if (S.fwdNext === car.sd) { want = Math.max(want, cx + 0.11); minAdv = 0.03; /* v178: 1º passe depois de roubar é para frente, mas curto (não atravessa o campo) */ S.fwdNext = null; } // acabou de roubar: passe para frente // o recuo do toque de bola continua sendo recuo
    }
    if (s._tn && s._to) to = okTo(S, s._to, car) || to; /* v239: já girou para este companheiro */
    if (!to) to = s.amb ? pickMate(S, car.id, s.want != null ? s.want : null, { amb: 1, maxX: s.maxX, long: s.long, minAdv: s.minAdv, fb: s.fb, maxLen: s.maxLen, far: s.far }) : pickMate(S, car.id, want, { fwd: want > 0.7, minAdv, long: s.long, far: s.far });
    if (!to && s.amb) { S.queue.unshift({ k: 'dr', side: car.sd, amb: 1, dur: 500 }); return; }
    if (!s._tn && s.to && to && !s.pl && !s.amb && !s.through && !s.thrLost && !s.cross && !s.cut && !s.one && !s.thr && !s.long && !s.ens && !s.tab && !s.mid && (S.lag || 0) < 3 && S.ps[to] && car.pos !== 'GOL') { /* v226: quem vai finalizar está longe — a bola passa por alguém no caminho */
      const Qm = S.ps[to], dq = Math.hypot((Qm.x - P.x) * 105, (Qm.y - P.y) * 68);
      if (dq > 21) { const mx = (P.x + Qm.x) / 2, my = (P.y + Qm.y) / 2, opm = Object.values(S.meta).filter(o => o.sd !== car.sd && !o.off), near = Object.values(S.meta).filter(o => o.sd === car.sd && !o.off && o.id !== car.id && o.id !== to && o.pos !== 'GOL').map(o => { const R0 = S.ps[o.id]; let ln = 9; for (const z of opm) for (let t = 0.2; t <= 0.9; t += 0.14) ln = Math.min(ln, Math.hypot((P.x + (R0.x - P.x) * t - S.ps[z.id].x) * 105, (P.y + (R0.y - P.y) * t - S.ps[z.id].y) * 68)); return [o.id, Math.hypot((R0.x - mx) * 105, (R0.y - my) * 68), ln, Math.hypot((R0.x - P.x) * 105, (R0.y - P.y) * 68)]; }).filter(c => c[1] < dq * 0.38 && c[2] > 1.7 && c[3] > 6).sort((a, b) => a[1] - b[1])[0];
        if (near) { s.mid = 1; S.queue.unshift(s); to = near[0]; s = Object.assign({}, s, { to: null, sub: 1 }); } }
    }
    S._pamb = s.amb ? 1 : s.to ? 2 : 0;
    if (s.pl && to && !s._tn && !s.long && !s.sub && S.ps[to]) { /* v226: jogada do motor passa pelo companheiro perto e livre quando o escolhido está longe (22 m+) ou atrás de um marcador */
      const Qs = S.ps[to], ds = Math.hypot((Qs.x - P.x) * 105, (Qs.y - P.y) * 68); let ls = 9; for (const o of Object.values(S.meta)) if (o.sd !== car.sd && !o.off) for (let t = 0.2; t <= 0.85; t += 0.13) ls = Math.min(ls, Math.hypot((P.x + (Qs.x - P.x) * t - S.ps[o.id].x) * 105, (P.y + (Qs.y - P.y) * t - S.ps[o.id].y) * 68));
      if (ds > 17 || ls < 1.6 || to === S.pFrom) { const adv = tf(car.home, Qs.x, Qs.y)[0] - cx, alt = pickMate(S, car.id, null, { amb: 1, maxX: 0.8, maxLen: to === S.pFrom ? 0.28 : 0.2 /* v239: em vez de devolver para quem acabou de tocar, procura um terceiro um pouco mais longe */, fb: adv > 0.02 ? 1.7 : 0.7, minAdv: adv > 0 ? (to === S.pFrom ? -0.12 : -0.05) : null }); if (alt && alt !== to) { const Qa = S.ps[alt], da = Math.hypot((Qa.x - P.x) * 105, (Qa.y - P.y) * 68); if (da < ds * 0.8 || (alt !== S.pFrom && (ls < 1.6 || to === S.pFrom) && da < (to === S.pFrom ? 30 : 24))) { to = alt; s.sub = 1; } } }
    }
    if (to && S.ps[to]) { const [qx0] = tf(car.home, S.ps[to].x, S.ps[to].y); if (qx0 < cx - 0.08 && cx > 0.35) { S.stepUp = { side: other(car.sd), until: now + 1700 /* v239 */ }; const lag = Math.random() < 0.15 ? Object.values(S.meta).filter(o => o.sd === other(car.sd) && !o.off && o.pp === 'ZAG')[Math.random() < 0.5 ? 0 : 1] : null; S.stepUp.lag = lag ? lag.id : null; if (lag) S.label = { t: 'trap_err', n: lag.n, until: now + 1100 }; } } // v143: às vezes um zagueiro não sobe junto // passe para trás: a defesa adversária sobe
    { const opp0 = Object.values(S.meta).filter(o => o.sd !== car.sd && !o.off), Q0 = S.ps[to];
      // bola nas costas da zaga sem chute marcado: o goleiro sai (ou o zagueiro chega antes) e fica com ela
      if (s.thrLost && Q0) {
        const [qx, qy] = tf(car.home, Q0.x, Q0.y), [tx, ty] = tf(car.home, Math.min(qx + 0.07, 0.9), qy + (0.5 - qy) * 0.2);
        const inBox = Math.min(qx + 0.07, 0.9) > 0.83 && Math.abs(qy - 0.5) < 0.22, gk = opp0.find(o => o.pos === 'GOL');
        const sweep = !inBox && gk && Math.min(qx + 0.07, 0.9) > 0.75 && (gk.go || 60) >= 60 && Math.random() < 0.55; /* v182: goleiro líbero sai da área e corta a bola nas costas da zaga */
        const w = (inBox || sweep) && gk ? gk : opp0.filter(o => o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], { x: tx, y: ty }) - dist(S.ps[b.id], { x: tx, y: ty }))[0];
        if (w) { S.runs[to] = { x: tx, y: ty, until: now + 900 }; const len = Math.hypot(tx - B.x, ty - B.y); fly(tx, ty, clamp(len / ((0.5 + len * 0.8) * (S.tempo || 1)) * 1000, 450, 1200), { toId: w.id, h: 0.35 }); if ((inBox || sweep) && gk) S.dive = null; S.label = { t: sweep ? 'gkout' : inBox && gk ? 'gk_thr' : 'cort', n: w.n, until: now + 1100 }; S.poss = w.sd; turnover(S, car.sd, now); return; }
      }
      // passe errado (só no jogo corrido): sob pressão, longo ou de quem tem menos técnica erra mais — e o erro tem consequência
      if (s.amb && !s.to && !s.nomiss && Q0 && !s._tn) {
        const len0 = Math.hypot(Q0.x - B.x, Q0.y - B.y), pr0 = Math.min(1, ...opp0.map(o => dist(S.ps[o.id], P)));
        const tech = len0 > 0.3 ? (car.pl || 60) * 0.75 + (car.vi || 60) * 0.25 : (car.pc || 62) * 0.8 + (car.cm || 62) * 0.2; // v141: passe curto/longo, visão e compostura
        const pm = clamp(0.045 + (pr0 < 0.045 ? 0.06 * (1.3 - (car.cm || 62) / 200) : 0) + (len0 > 0.3 ? 0.05 : 0) - (tech - 64) * 0.0022, 0.015, 0.18);
        if (Math.random() < pm) {
          const mx = B.x + (Q0.x - B.x) * 0.55, my = B.y + (Q0.y - B.y) * 0.55, cut = opp0.filter(o => o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], { x: mx, y: my }) - dist(S.ps[b.id], { x: mx, y: my }))[0];
          const nearLine = Q0.y < 0.08 || Q0.y > 0.92;
          if (nearLine && Math.random() < 0.6) { const ox = clamp(Q0.x + (Q0.x - B.x) * 0.2, 0.03, 0.97); fly(ox, Q0.y < 0.5 ? -0.03 : 1.03, clamp(len0 / (0.5 * (S.tempo || 1)) * 1000, 350, 1100), { h: 0.1, ob: 'lat', side: car.sd }); S.label = { t: 'erra', n: car.n, until: now + 1000 }; return; } // forte demais: lateral
          if (cut) { const C = S.ps[cut.id], short = dist(C, { x: mx, y: my }) > 0.06, px = short ? B.x + (Q0.x - B.x) * 0.6 : C.x, py = short ? B.y + (Q0.y - B.y) * 0.6 : C.y;
            fly(px, py, clamp(Math.hypot(px - B.x, py - B.y) / ((0.36 + len0) * (S.tempo || 1)) * 1000, 250, 1000), { toId: cut.id, h: 0.05 }); S.label = { t: short ? 'erra' : 'inter', n: short ? car.n : cut.n, until: now + 1000 }; S.poss = cut.sd; turnover(S, car.sd, now); S.cpress = { side: car.sd, until: now + 1600 }; return; }
        }
      }
      if (s.tab) { const [px0, py0] = tf(car.home, P.x, P.y), off = (S.offLine && S.offLine[car.sd]) || 0.85; runTo(S, car, Math.min(px0 + 0.11, off - 0.004, 0.66), py0 + (0.5 - py0) * 0.3, now, 1400); } // toca e corre
    }
    if (s.to && to && !s.thrLost && S.offLine && (s.otry || 0) < 4) { const [qx] = tf(car.home, S.ps[to].x, S.ps[to].y), off = S.offLine[car.sd]; if (qx > 0.5 && qx > cx && qx > off + 0.004) { s.otry = (s.otry || 0) + 1; const [, qy] = tf(car.home, S.ps[to].x, S.ps[to].y); runTo(S, S.meta[to], off - 0.012, qy, now, 500); S.queue.unshift({ k: 'wait', keep: 1, dur: 140 }, s); return; } } // espera o companheiro sair do impedimento
    if (s.one && S.lastPass && now - S.lastPass < 400) S.label = { t: 'pa_one', n: car.n, until: now + 900 };
    if (!to) { s.k = 'dr'; return beginStep(S, s, now); }
    if (!s.pre && !s.cross && !s.cut && !s.thr && !s.one && to && S.ps[to] && S.meta[to] && S.meta[to].pos !== 'GOL' && !((S.lag || 0) > 1.5)) { /* v182: lançamento — quem vai receber já sai correndo antes do passe (o passador levanta a cabeça e espera o tempo da corrida) */
      const Qp = S.ps[to], [qx, qy] = tf(car.home, Qp.x, Qp.y), l0 = Math.hypot((Qp.x - B.x) * 105, (Qp.y - B.y) * 68), off = (S.offLine && S.offLine[car.sd]) || 0.9;
      if (l0 > 27 && qx > cx + 0.06 && qx < 0.84) { s.pre = 1; let rx = Math.min(qx + 0.06, 0.86), ry = qy + (0.5 - qy) * 0.12; if (rx > off - 0.004 && !s.through) { rx = Math.max(qx, off - 0.006); ry = qy + (qy < 0.5 ? -0.05 : 0.05); } /* na linha do impedimento a corrida é em diagonal, sem passar dela antes da hora */
        const [ax, ay] = tf(car.home, rx, clamp(ry, 0.05, 0.95)); S.runs[to] = { x: ax, y: ay, until: now + 1300 }; if (Math.random() < 0.5) gest(S, to, 'up', 1, now, 700);
        if (!(car.pos === 'GOL' && S.gkAct && S.gkAct.id === car.id && now - S.gkAct.at < 300)) { S.step = { k: 'dr', tx: P.x + (car.home ? 0.004 : -0.004), ty: P.y, t0: now, t1: now + 320 }; S.queue.unshift(s); return; } } /* v239: no chutão do goleiro a bola sai junto com o gesto */
    }
    if (!s._tn && !s.one && !s.thr && !s.cross && !s.cut && car.pos !== 'GOL' && P.hA != null && (S.lag || 0) < 4 && !(S.setp && now < S.setp.until) && !(S.restart && now < S.restart.until) && !(S.ko && now < S.ko.until)) { // v239: ninguém passa de costas — freia, gira o corpo com a bola e toca (mais rápido quando o campo está atrasado)
      const [ax, ay] = toM(P, S.ps[to].x, S.ps[to].y), a = Math.abs(wrA(Math.atan2(ax, ay) - P.hA)), lg = S.lag || 0; if (a > 1.45) { const T = clamp((a - 0.9) / 5 * 1000 + Math.max(0, spM(P) - 3) * 35, 90, 480) /* v241 */ * (lg > 1.4 ? 0.5 : lg > 0.7 ? 0.7 : 1); s._tn = 1; s._to = to; S.trn = { id: car.id, to, until: now + T + 120 }; S.step = { k: 'wait', t0: now, t1: now + T }; S.queue.unshift(s); return; } }
    const Q = S.ps[to], dQ0 = Math.hypot((Q.x - B.x) * 105, (Q.y - B.y) * 68), lead = s.through ? 0.55 : clamp(dQ0 / 15 * 0.5, 0.25, 0.85); /* v226: a bola vai na frente de quem está correndo (metade do tempo do voo) */
    /* v189: pé forte de cada um (78% destros). Passe para o lado do pé fraco: bom de pé fraco usa; os outros abrem o corpo (passe mais lento) ou arriscam e erram mais */
    let wkF = 1, ftK = null;
    if (!s.cross && !s.thr && !s.cut) {
      let hh0 = 0; for (let i = 0; i < car.id.length; i++) hh0 = (hh0 * 31 + car.id.charCodeAt(i)) % 1000;
      const strong = hh0 < 780 ? 'R' : 'L', fd = tf(car.home, Q.x, Q.y), f0 = tf(car.home, P.x, P.y), hv = Math.hypot(P.vx, P.vy) > 0.004 ? tf(car.home, P.x + P.vx, P.y + P.vy) : [f0[0] + 0.1, f0[1]];
      const hx = hv[0] - f0[0], hy = hv[1] - f0[1], dx = fd[0] - f0[0], dy = fd[1] - f0[1], side = hx * dy - hy * dx > 0 ? 'R' : 'L', wf0 = car.wf || 3;
      if (Math.abs(hx * dy - hy * dx) < 0.0006 * Math.hypot(hx, hy) / 0.1) ftK = strong; else if (side === strong) ftK = strong;
      else if (Math.random() < 0.2 + wf0 * 0.12) { ftK = side; wkF = 1 + (5 - wf0) * 0.3; if (wf0 <= 2 && Math.random() < 0.4 && !(S.label && now < S.label.until)) S.label = { t: 'pt_pefraco', n: car.n, until: now + 1000 }; }
      else { ftK = strong; S.tempoPass = 1; }
    }
    S.pfoot = ftK ? { id: car.id, ft: ftK, wk: wkF > 1 ? 1 : 0 } : null;
    const opp = Object.values(S.meta).filter(o => o.sd !== car.sd && !o.off), press = Math.min(1, ...opp.map(o => dist(S.ps[o.id], P)));
    const len0 = Math.hypot(Q.x - B.x, Q.y - B.y), gs = (len0 * 0.045 + (press < 0.045 ? 0.018 : press < 0.08 ? 0.008 : 0)) * wkF; // erro: longe e pressionado erra mais
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
    let x1 = clamp(Q.x + Q.vx * lead + gauss() * gs, 0.012, 0.988), y1 = clamp(Q.y + Q.vy * lead + gauss() * gs, 0.015, 0.985);
    if (!s.through && !s.cut && !s.cross && !s.thr && S.meta[to].pos !== 'GOL' && dQ0 > 8 && Math.hypot(Q.vx * 105, Q.vy * 68) < 2.4) { /* v226: ninguém espera a bola parado — marcado, dá dois passos na direção dela; livre, ataca o espaço à frente */
      const mk = opp.map(o => [o, Math.hypot((S.ps[o.id].x - Q.x) * 105, (S.ps[o.id].y - Q.y) * 68)]).sort((a, b) => a[1] - b[1])[0], tight = mk && mk[1] < 5;
      if (tight) { const f = Math.min(2.6, dQ0 * 0.16) / dQ0; x1 += (B.x - Q.x) * f; y1 += (B.y - Q.y) * f; }
      else { const [ux] = tf(car.home, Q.x, Q.y), ofl = (S.offLine && S.offLine[car.sd]) || 0.9, st1 = Math.min(3, Math.max(0, (Math.max(ofl, ux) - ux) * 105 + 1.5)); if (ux < 0.8) { x1 = clamp(x1 + (car.home ? 1 : -1) * st1 / 105, 0.012, 0.988); y1 = clamp(y1 + (B.y - Q.y) * 0.05, 0.015, 0.985); } }
    }
    S.pFrom = car.id;
    // passe da jogada (recebedor certo): se tem alguém no meio do caminho, o recebedor se desloca para um lugar com a linha limpa
    if (s.to) {
      const laneOf = (tx, ty) => { let m = 1; for (const o of opp) { const R0 = S.ps[o.id]; for (let t = 0.2; t <= 0.8; t += 0.15) m = Math.min(m, Math.hypot(B.x + (tx - B.x) * t - R0.x, B.y + (ty - B.y) * t - R0.y)); } return m; };
      let bl = laneOf(x1, y1);
      if (bl < 0.025) for (let a2 = 0; a2 < 6.28; a2 += 0.785) for (const r2 of [0.03, 0.055]) { const tx = clamp(x1 + Math.cos(a2) * r2, 0.012, 0.988), ty = clamp(y1 + Math.sin(a2) * r2, 0.015, 0.985), l2 = laneOf(tx, ty) - r2 * 0.15; if (l2 > bl) { bl = l2; x1 = tx; y1 = ty; } }
    }
    const len = Math.hypot(x1 - B.x, y1 - B.y);
    // contorna o adversário que está no meio do caminho (a bola não atravessa ninguém)
    const mx0 = (B.x + x1) / 2, my0 = (B.y + y1) / 2, blk = opp.map(o => S.ps[o.id]).filter(q => q && Math.hypot(q.x - mx0, q.y - my0) < Math.max(0.05, len * 0.35)).sort((a, b) => Math.hypot(a.x - mx0, a.y - my0) - Math.hypot(b.x - mx0, b.y - my0))[0];
    let bend = 0; if (blk && len > 0.08) { const nx = -(y1 - B.y) / len, ny = (x1 - B.x) / len, sd2 = (blk.x - mx0) * nx + (blk.y - my0) * ny; bend = (sd2 > 0 ? -1 : 1) * Math.min(0.06, len * 0.18); }
    if (s.through) { const [rx, ry] = tf(car.home, rand(0.8, 0.85), 0.5 + (tf(car.home, Q.x, Q.y)[1] - 0.5) * 0.6); S.runs[to] = { x: rx, y: ry, until: now + 2500 }; }
    const spd = (0.2 + len * 0.6 + (s.through ? 0.08 : 0) + (s.cut ? 0.12 : 0)) * (S.tempo || 1) * (len > 0.3 ? 0.9 : 1); /* v161: passe um pouco mais lento */ // v147: passe com velocidade de futebol (antes parecia pingue-pongue) // passe curto mais lento, lançamento mais rápido (e no alto, um pouco mais lento)
    let hh = s.cut ? 0.04 : s.thr ? 0.45 : s.cross ? 0.9 : s.through ? (blk && len > 0.1 ? 0.3 : 0.03) : Math.pow(clamp((len - 0.13) / 0.3, 0, 1), 1.15) * 0.95; // altura cresce com a distância (curto rasteiro, médio de meia altura, longo no alto); enfiada rasteira, por cima só se tem marcador no caminho
    if (hh < 0.07) hh = s.through || s.cut ? hh : 0;
    if (!s.cut && !s.cross && !s.thr && !(S.label && now < S.label.until)) { if ((car.sk || 3) >= 4 && len > 0.28 && Math.random() < 0.16) S.label = { t: 'pt_trivela', n: car.n, until: now + 1000 }; else if ((car.sk || 3) >= 5 && len < 0.14 && Math.random() < 0.015) S.label = { t: 'pt_letra', n: car.n, until: now + 1000 }; } /* v188: passe de trivela (longo) e de letra (curto) para quem tem 4-5 estrelas de drible */
    if (s.cut && S.ps[to]) { const [px2, py2] = tf(car.home, rand(0.83, 0.87), rand(0.45, 0.55)); S.runs[to] = { x: px2, y: py2, until: now + 1500 }; }
    if (s.cross && S.ps[to] && !s.xt) { // tipo de cruzamento: o finalizador já corre para onde a bola vai cair
      const near = cy < 0.5 ? -1 : 1, r = Math.random(), hdr = Math.max(0, ...Object.values(S.meta).filter(o => o.sd === car.sd && !o.off && o.pos !== 'GOL' && o.id !== car.id).map(o => (o.cb || 50) + ((o.pp === 'CA' || o.pp === 'SA') ? 6 : 0))), cr = (car.cr || 60), wAlto = clamp(0.1 + (hdr - 60) / 40 * 0.4, 0.06, 0.5), wRast = clamp(0.3 - (hdr - 60) / 40 * 0.12 + (cr - 60) / 100 * 0.1, 0.14, 0.42), wTras = 0.2, wMeia = 1 - wAlto - wRast - wTras, xt = s.xf || (r < wAlto ? 'alto' : r < wAlto + wMeia ? 'meia' : r < wAlto + wMeia + wRast ? 'rast' : 'tras'); /* v188: o tipo de cruzamento combina com quem está na área (cabeceador forte = bola alta) e com quem cruza */
      let [tx, ty] = tf(car.home, xt === 'tras' ? rand(0.78, 0.81) : xt === 'rast' ? rand(0.86, 0.89) : rand(0.88, 0.92), xt === 'alto' ? 0.5 - near * rand(0.06, 0.09) : xt === 'meia' ? 0.5 + near * rand(0.03, 0.06) : 0.5 + near * rand(-0.02, 0.03));
      const Qp = S.ps[to], reach = 0.27 * (S.tempo || 1) * 1.0, dq = Math.hypot(tx - Qp.x, ty - Qp.y);
      if (dq > reach) { tx = Qp.x + (tx - Qp.x) * reach / dq; ty = Qp.y + (ty - Qp.y) * reach / dq; }
      S.runs[to] = { x: tx, y: ty, until: now + 1500 };
      S.xType = xt; S.label = { t: 'x_' + xt, n: car.n, until: now + 1000 };
      const lenX = Math.hypot(tx - B.x, ty - B.y);
      fly(tx, ty, clamp(Math.max(lenX / ((xt === 'rast' || xt === 'tras' ? 0.9 : 0.7) * (S.tempo || 1)), dq / (0.27 * (S.tempo || 1))) * 1000, 350, 1050), { toId: to, h: xt === 'alto' ? 0.95 : xt === 'meia' ? 0.38 : 0.03, hEnd: xt === 'alto' ? 0.25 : xt === 'meia' ? 0.15 : 0, cy: (cy < 0.5 ? 1 : -1) * (xt === 'alto' ? 0.05 : 0.025) });
      return;
    }
    fly(x1, y1, clamp(Math.max(len / spd * 1000, hh > 0.12 ? 300 + 620 * Math.sqrt(hh) : 0), 220, 1300), { toId: to, h: hh, bounce: hh >= 0.5 && !s.cross ? 1 : 0, bend, cy: s.cross ? (cy < 0.5 ? 1 : -1) * 0.04 : hh === 0 ? bend : bend + (Math.random() - 0.5) * len * 0.06 });
    return;
  }
  if (s.k === 'dr' && s.fin) { /* v235 */
    if (s.wing && Math.abs(cy - 0.5) > 0.24 && (cy - 0.5) * s.wing > 0 && cx > 0.83) return; // já está aberto e perto da linha de fundo
    const x = s.px != null ? s.px : s.wing ? clamp(cx + 0.04, 0.855, 0.92) : s.fora ? clamp(cx, 0.755, 0.8) : clamp(cx, 0.868, 0.905); let y = s.py != null ? s.py : s.wing ? 0.5 + s.wing * 0.33 : 0.5 + clamp((cy - 0.5) * 0.65, -0.2, 0.2);
    if (!s.wing && s.py == null) { const op = Object.values(S.meta).filter(o => o.sd !== car.sd && !o.off && o.pos !== 'GOL').map(o => tf(car.home, S.ps[o.id].x, S.ps[o.id].y)), free = yy => { let m = 9; for (const [ox, oy] of op) for (let u = 0.3; u <= 1; u += 0.2) m = Math.min(m, Math.hypot((cx + (x - cx) * u - ox) * 105, (cy + (yy - cy) * u - oy) * 68)); return m; }; let b = free(y); for (const dy of [0.05, -0.05, 0.09, -0.09]) { const yy = clamp(y + dy, 0.27, 0.73), v = free(yy) - Math.abs(dy) * 6; if (v > b + 0.4) { b = v; y = yy; } } } // entra pelo lado livre
    const [fx, fy] = tf(car.home, x, y), d = Math.hypot((fx - P.x) * 105, (fy - P.y) * 68); if (d < 0.8) return;
    S.step = { k: 'dr', fin: 1, tx: fx, ty: fy, t0: now, t1: now + clamp(d / (vTopOf(S, car) * 0.68) * 1000 + 160, 260, s.wing ? 2100 : 2300) }; return;
  }
  if (s.k === 'dr' && (s.free || s.amb) && cx > 0.72) { S.queue.unshift({ k: 'clr', side: car.sd === 'h' ? 'a' : 'h', dur: s.dur }); return; }
  if (s.k === 'dr') { // conduz para frente (na área: para o meio, de frente para o gol)
    if (s.fk && cx < s.to - 0.18 && (s.adv || 0) < 2) { s.adv = (s.adv || 0) + 1; S.queue.unshift({ k: 'pa', side: s.side, want: Math.min(s.to - 0.03, cx + 0.3), minAdv: 0.08, dur: 650 }, s); return; } // falta perigosa: primeiro a bola chega lá
    if (s.amb && !s.slow && !s.box && !s.solo && (s.f1 || ((car.dr || 60) >= 58 && cx > 0.3 && cx < 0.74 && !(S.f1cd && now < S.f1cd) && !((S.lag || 0) > 2.5) && !S.queue.some(q => q.k === 'sh' || q.k === 'atk' || q.key) && Math.random() < 0.45 + ((car.sk || 3) - 3) * 0.08))) { /* v182: drible 1 contra 1 — encara o marcador, faz a finta e passa (ou perde) */
      const opp = Object.values(S.meta).filter(o => o.sd !== car.sd && !o.off && o.pos !== 'GOL').map(o => [o, Math.hypot((S.ps[o.id].x - P.x) * 105, (S.ps[o.id].y - P.y) * 68)]).sort((a, b) => a[1] - b[1]);
      const m1 = s.f1 ? S.meta[s.f1m] : opp[0] && opp[0][0], d1 = m1 ? Math.hypot((S.ps[m1.id].x - P.x) * 105, (S.ps[m1.id].y - P.y) * 68) : 99, d2 = opp[1] ? opp[1][1] : 99;
      const ahead = m1 && tf(car.home, S.ps[m1.id].x, S.ps[m1.id].y)[0] > cx + 0.005;
      if (!s.f1 && m1 && ahead && d1 > 3 && d1 < 12 && d2 > 7) { // encara: vai devagar até ~2 m do marcador, que espera de frente (contém)
        s.f1 = 1; s.f1m = m1.id; S.f1cd = now + 7000; const M1 = S.ps[m1.id], k = (d1 - 2.2) / d1;
        S.runs[m1.id] = { x: M1.x + (P.x - M1.x) * 0.12, y: M1.y + (P.y - M1.y) * 0.12, until: now + 1400 };
        S.label = { t: 'encara', n: car.n, until: now + 1300 }; S.step = { k: 'dr', tx: P.x + (M1.x - P.x) * k, ty: P.y + (M1.y - P.y) * k, t0: now, t1: now + 750 }; S.queue.unshift(s); return;
      }
      if (s.f1 === 1 && m1) { // finta: o corpo vai para um lado
        s.f1 = 2; s.sg = Math.random() < 0.5 ? 1 : -1; const [fx0, fy0] = tf(car.home, cx, clamp(cy + s.sg * 0.018, 0.05, 0.95));
        { const M1f = S.ps[m1.id]; if (M1f) S.runs[m1.id] = { x: M1f.x, y: clamp(M1f.y + (fy0 - P.y) * 1.6, 0.03, 0.97), until: now + 380 }; } /* v191: o marcador compra a finta e vai para o lado do corpo */
        S.step = { k: 'dr', tx: fx0, ty: fy0, t0: now, t1: now + 320 }; S.queue.unshift(s); return;
      }
      if (s.f1 === 2 && m1) { // sai para o outro lado: passa ou o marcador tira
        s.f1 = 3; const pW = clamp(0.42 + ((car.dr || 60) - (m1.ds || 60)) / 70 + ((car.sk || 3) - 3) * 0.05 + ((car.ac || 65) - (m1.ac || 65)) / 200, 0.15, 0.78);
        if (Math.random() < pW) {
          const [ex, ey] = tf(car.home, Math.min(0.8, cx + 0.06), clamp(cy - s.sg * 0.035, 0.05, 0.95)), M1 = S.ps[m1.id];
          S.runs[m1.id] = { x: M1.x + (P.x - M1.x) * 0.2 + (car.home ? 0 : 0), y: M1.y + (tf(car.home, cx, clamp(cy + s.sg * 0.04, 0.05, 0.95))[1] - M1.y) * 0.8, until: now + 700 };
          if (Math.random() < 0.3 + Math.max(0, (car.sk || 3) - 3) * 0.12) S.down = { id: m1.id, until: now + 700 };
          { const skW = (car.sk || 3) >= 5 ? ['skill_elastico', 'skill_caneta', 'skill_pedalada', 'skill_chapeu', 'skill_corte'] : (car.sk || 3) >= 4 ? ['skill_caneta', 'skill_pedalada', 'skill_corte'] : (car.sk || 3) >= 3 ? ['skill_corte', 'drible'] : ['drible']; S.label = { t: skW[Math.floor(Math.random() * skW.length)], n: car.n, until: now + 1100 }; } /* v191: o drible da saída sai pelo nível de estrelas */
          S.step = { k: 'dr', tx: ex, ty: ey, t0: now, t1: now + 430 }; /* saída em arranque (mais rápida que a finta) */
          if ((car.sk || 3) >= 4 && (s.ch || 0) < 2 && cx < 0.7 && Math.random() < (car.sk >= 5 ? 0.5 : 0.3)) { S.f1cd = 0; S.queue.unshift(Object.assign({}, s, { f1: 0, f1m: null, sg: 0, sk2: 0, ch: (s.ch || 0) + 1 })); } /* v188: driblador 4-5★ encara o segundo marcador (até 3 dribles seguidos) */
          return;
        }
        S.queue.unshift({ k: 'tk', side: m1.sd, dur: 450 }); S.step = { k: 'dr', tx: P.x, ty: P.y, t0: now, t1: now + 120 }; return;
      }
    }
    if (s.skill && !s.sk2) { // driblador: firula no marcador (o zagueiro passa direto) e só depois arranca
      s.sk2 = 1; const mk = nearest(S, other(car.sd), P);
      const skO = (car.sk || 3) >= 5 ? ['elastico', 'caneta', 'pedalada', 'chapeu', 'corte'] : (car.sk || 3) >= 4 ? ['caneta', 'pedalada', 'corte'] : (car.sk || 3) >= 3 ? ['corte'] : []; // v168: firula pelas estrelas de drible
      if (mk && skO.length && dist(S.ps[mk.id], P) < 0.12) {
        const v = skO[Math.floor(Math.random() * skO.length)], sgn = cy < 0.5 ? 1 : -1;
        const M2 = S.ps[mk.id], ox = P.x + (P.x - M2.x) * 0.6, oy = P.y + (P.y - M2.y) * 0.6;
        S.runs[mk.id] = { x: ox, y: oy, until: now + 700 }; if (v === 'corte' || v === 'elastico') S.slide = { id: mk.id, until: now + 700 };
        const [qx, qy] = tf(car.home, Math.min(0.88, cx + 0.02), clamp(cy + sgn * 0.035, 0.06, 0.94));
        S.label = { t: 'skill_' + v, n: car.n, until: now + 1300 };
        if (v === 'chapeu') B.z = 0.12;
        S.step = { k: 'dr', tx: qx, ty: qy, t0: now, t1: now + 420 }; S.queue.unshift(s); return;
      }
    }
    { // marcador colado na frente: protege a bola de costas, gira o corpo e sai para o lado (o zagueiro encosta)
      const mk = (s.free || s.amb) && !s.box && cx < 0.7 && nearest(S, car.sd === 'h' ? 'a' : 'h', P);
      if (mk && dist(S.ps[mk.id], P) < 0.04 && Math.random() < 0.4) {
        const [qx, qy] = tf(car.home, Math.max(0.05, cx - 0.012), clamp(cy + (cy < 0.5 ? 0.03 : -0.03), 0.05, 0.95));
        S.runs[mk.id] = { x: P.x, y: P.y, until: now + 600 }; S.label = { t: 'protege', n: car.n, until: now + 1000 };
        S.step = { k: 'dr', tx: qx, ty: qy, t0: now, t1: now + Math.max(500, s.dur || 500) }; return;
      }
    }
    // na área: para o meio, de frente para o gol, sem nunca levar a bola até a linha; jogo corrido: até a intermediária
    const tx = s.box ? (cx > 0.87 ? cx : Math.min(0.88, Math.max(cx + 0.03, rand(0.8, 0.86)))) : s.to != null ? (cx < s.to ? Math.min(s.to, cx + 0.2) : cx > s.to + 0.06 ? Math.max(s.to, cx - 0.09) : cx + 0.01) : s.amb ? Math.max(cx + 0.02, Math.min(0.78, cx + rand(0.05, 0.11))) : Math.min(s.free ? 0.7 : 0.86, cx + rand(0.04, 0.08));
    let ty = s.box ? 0.5 + (cy - 0.5) * 0.55 : clamp(cy + rand(-0.06, 0.06), 0.06, 0.94);
    { // não conduz para cima do marcador: procura o lado livre
      const opp2 = Object.values(S.meta).filter(o => o.sd !== car.sd && !o.off).map(o => tf(car.home, S.ps[o.id].x, S.ps[o.id].y));
      const blockedBy = (x2, y2) => { let m = 1; for (const [qx, qy] of opp2) { const vx = x2 - cx, vy = y2 - cy, L2 = vx * vx + vy * vy || 1, t = ((qx - cx) * vx + (qy - cy) * vy) / L2; if (t > 0.05 && t < 1.05) m = Math.min(m, Math.hypot(cx + vx * t - qx, cy + vy * t - qy)); } return m; };
      if (blockedBy(tx, ty) < 0.035) { let best = ty, bm = blockedBy(tx, ty); for (const dy of [0.05, -0.05, 0.09, -0.09, 0.13, -0.13]) { const y2 = clamp(ty + dy, 0.05, 0.95), m2 = blockedBy(tx, y2); if (m2 > bm + 0.004) { bm = m2; best = y2; } } ty = best; } // v160: desvia antes (3 m em vez de 2)
    }
    const [fx, fy] = tf(car.home, tx, ty), dd = Math.hypot(fx - P.x, fy - P.y);
    S.step = { k: 'dr', tx: fx, ty: fy, t0: now, t1: now + clamp(dd / (0.25 * (S.tempo || 1)) * 1000, 300, 1600) }; return;
  }
  if (s.k === 'sh' && s.setp === 'falta' && S.setp && (s.ftries || 0) < 20) {
    const wl = S.setp.wall.filter(id => S.meta[id] && !S.meta[id].off), ok = wl.every((id, w) => Math.hypot(S.ps[id].x - S.setp.wx, S.ps[id].y - (S.setp.wy + (w - 1.5) * 0.026)) < 0.02);
    if (ok || (s.ftries || 0) >= 19) { s.ftries = 99; if (S.penRun && S.penRun.fk && S.penRun.id === S.car) { const lead = 1450; S.penRun.at = now + lead; S.setp.until = Math.max(S.setp.until, now + lead + 700); S.queue.unshift({ k: 'wait', keep: 1, dur: lead, _t: 1 }, s); return; } }
    else { s.ftries = (s.ftries || 0) + 1; S.setp.until = Math.max(S.setp.until, now + 1500); S.queue.unshift({ k: 'wait', keep: 1, dur: 120 }, s); return; } // espera a barreira se formar
  }
  if (s.k === 'sh' && s.setp === 'pen' && (s.ptries || 0) < 90) {
    const gk = Object.values(S.meta).find(o => o.sd !== s.side && o.pos === 'GOL' && !o.off), home = s.side === 'h';
    const gkOk = !gk || (Math.abs(tf(gk.home, S.ps[gk.id].x, 0)[0] - 0.01) < 0.008 && Math.abs(S.ps[gk.id].y - 0.5) < 0.015);
    const inBox = Object.values(S.meta).some(o => !o.off && o.pos !== 'GOL' && o.id !== S.car && (() => { const [x, y] = tf(home, S.ps[o.id].x, S.ps[o.id].y); return x > 0.83 && Math.abs(y - 0.5) < 0.21; })());
    if (gk && !gkOk && (s.ptries || 0) > 40) { const P = S.ps[gk.id], [gx, gy] = tf(gk.home, 0.01, 0.5); P.x += (gx - P.x) * 0.35; P.y += (gy - P.y) * 0.35; P.vx = P.vy = 0; } // goleiro atrasado: termina de chegar na linha
    if (!gkOk || inBox) { s.ptries = (s.ptries || 0) + 1; if (S.setp) S.setp.until = Math.max(S.setp.until, now + 1500); S.queue.unshift({ k: 'wait', keep: 1, dur: 120 }, s); return; } // espera o goleiro na linha e a área vazia
    s.ptries = 99; { const lead = S.penRun && S.penRun.id === S.car && S.penRun.at - now >= 1900 ? S.penRun.at - now : 2700; if (S.penRun && S.penRun.id === S.car) S.penRun.at = now + lead; else if (S.car) S.penRun = { id: S.car, at: now + lead, sd: 1 }; if (S.setp) S.setp.until = Math.max(S.setp.until, now + lead + 900); S.queue.unshift({ k: 'wait', keep: 1, dur: lead, _t: 1 }, s); } S.whistle = now; return; // apito, e o cobrador vai (v214: o chute sai exatamente quando a corrida termina)
  }
  if (s.k === 'sh') {
    // nunca se chuta do próprio campo: se ainda está longe, avança antes (de longe: até a entrada da área; senão: para dentro dela)
    if (!s.setp) { /* v235 */
      const sOk = s.shooter && S.meta[s.shooter] && !S.meta[s.shooter].off && S.meta[s.shooter].sd === car.sd, fora = s.z === 'longe' || (s.out === 'reb' && cx < 0.82), again = st0 => { S.queue.unshift(Object.assign({ side: s.side, m: s.m, dur: 500 }, st0), s); };
      if (sOk && car.id !== s.shooter && (s.pT || 0) < (s.key ? 4 : 2)) { s.pT = (s.pT || 0) + 1; again({ k: 'pa', to: s.shooter, fin: 1, ft: s.hd ? 'alto' : fora ? 'fora' : 'toque', anul: s.out === 'anul' ? 1 : 0 }); return; } // a bola está com outro: chega primeiro em quem vai finalizar
      if (s.hd && !(S.finB && S.finB.id === car.id && now - S.finB.at < 260) && !s.hT && s.out !== 'reb') { // o cruzamento não chegou na cabeça: a bola volta para o lado e vem outro
        s.hT = 1; const w = Object.values(S.meta).filter(o => o.sd === car.sd && !o.off && o.pos !== 'GOL' && o.id !== car.id).map(o => [o, tf(o.home, S.ps[o.id].x, S.ps[o.id].y)]).filter(([, q]) => q[0] > 0.6).sort((a, b) => (Math.abs(b[1][1] - 0.5) - Math.hypot((b[1][0] - cx) * 1.5, b[1][1] - cy) * 0.6) - (Math.abs(a[1][1] - 0.5) - Math.hypot((a[1][0] - cx) * 1.5, a[1][1] - cy) * 0.6))[0];
        const wA = s.as && S.meta[s.as] && !S.meta[s.as].off && s.as !== car.id ? [S.meta[s.as], tf(car.home, S.ps[s.as].x, S.ps[s.as].y)] : w;
        if (wA) { const sg = wA[1][1] < 0.5 ? -1 : 1; S.queue.unshift({ k: 'pa', side: s.side, to: wA[0].id, fin: 1, ft: 'ponta', sg, dur: 400, m: s.m }, { k: 'dr', side: s.side, fin: 1, wing: sg, dur: 400, m: s.m }, { k: 'pa', side: s.side, to: car.id, fin: 1, ft: 'alto', dur: 500, m: s.m }, s); return; } }
      if (!(S.finB && S.finB.id === car.id && now - S.finB.at < 300 && ['alto', 'meia'].includes(S.finB.ft)) && Math.hypot((P.x - B.x) * 105, (P.y - B.y) * 68) > 1.5 && (s.gT || 0) < 7) { s.gT = (s.gT || 0) + 1; S.queue.unshift({ k: 'wait', keep: 1, dur: 60, _t: 1 }, s); return; }
      if (fora ? cx < 0.74 || inArea(cx + 0.012, cy) : !inArea(cx, cy)) { if ((s.drT || 0) < 4) { s.drT = (s.drT || 0) + 1; again({ k: 'dr', fin: 1, fora: fora ? 1 : 0 }); return; } }
    }
    if (s.out === 'reb' && s.reb && S.meta[s.reb] && S.ps[s.reb] && (s.rT || 0) < 9) { const R = S.meta[s.reb], [qx, qy] = tf(R.home, S.ps[s.reb].x, S.ps[s.reb].y), ln = (S.offLine && S.offLine[car.sd]) || 0.85, gx = Math.min(0.885, Math.max(ln - 0.004, cx)), [rx, ry] = tf(R.home, gx, 0.5 + clamp((qy - 0.5) * 0.5, -0.13, 0.13)); S.runs[s.reb] = { x: rx, y: ry, until: now + 1600 }; if (qx < gx - 0.035) { s.rT = (s.rT || 0) + 1; S.queue.unshift({ k: 'wait', keep: 1, dur: 100 }, s); return; } }
    const wallIds = s.setp === 'falta' && S.setp && S.setp.wall ? S.setp.wall.filter(id => S.meta[id] && !S.meta[id].off) : null;
    const home = car.home, curve = (Math.random() < 0.5 ? -1 : 1) * rand(0.015, 0.045);
    if (s.out === 'anul' && !s.offS) { s.offS = 1; const F = S.finB && S.finB.id === car.id ? S.finB : null; if (F) S.varLine = { x: F.ln, home: car.home, until: now + 5200 }; } /* v235: já recebeu adiantado: a linha mostra onde estava a zaga na hora do passe (antes o jogador era empurrado para a frente na hora do chute) */
    const inBox = cx > 0.835 && cy > 0.2 && cy < 0.8, head = (s.setp === 'esc' || (!!s.hd && !!S.finB && S.finB.id === car.id && now - S.finB.at < 400)) && inBox, to = (x, y) => tf(home, x, y); // de fora da área é sempre com o pé
    const airB = !!S.finB && S.finB.id === car.id && now - S.finB.at < 400 && ['alto', 'meia'].includes(S.finB.ft);
    if (s.out !== 'reb') { const hdT = s.setp === 'esc' || !!s.hd, ft1 = ['primeira', 'voleio', 'bicicleta', 'empurra'].includes(s.tp), okS = !s.shooter || (S.meta[s.shooter] && car.id === s.shooter);
      (S.odd || (S.odd = {}))[s.m + '|' + s.side + '|' + s.out] = { x: hdT !== head || !okS || s.noCk || (s.z === 'area' && !inArea(cx, cy)) || (s.z === 'longe' && inArea(cx, cy)) || (ft1 && !head && (s.drT || 0) > 0) || ((s.tp === 'voleio' || s.tp === 'bicicleta') && !airB) ? 1 : 0, b: 0 }; }
    if (s.setp === 'pen' && S.penPl && S.penPl.id === car.id) { /* v239: pênalti com plano */
      const PL = S.penPl, [x1, yq] = penF(PL, PL.x, PL.y), y1 = PL.fy1 != null ? PL.fy1 : yq, gkP = PL.gk && S.meta[PL.gk] && !S.meta[PL.gk].off ? PL.gk : null; S.penPl = null;
      S.penFt = { tk: car.id, gk: gkP, side: s.side }; S.shTp = s.tp || null; if (!PL.dv && gkP) penDive(S, PL, now);
      if (s.out === 'defesa' || s.out === 'trave') S.chance = { t0: now + PL.T, until: now + PL.T + 1300, kind: s.out };
      fly(x1, y1, PL.T, { cy: PL.cy * (home ? 1 : -1), h: PL.h, kh: PL.kh, hEnd: PL.z, vm: 99, pn: 1, sv: s.ck ? 'esp' : PL.sv, shot: 1, toId: s.out === 'defesa' ? gkP : null, out: s.out, side: s.side, key: s.out === 'gol' ? s.key : null, ck: s.ck });
      S.lastShot = { side: s.side, out: s.out, z: s.z || null, x0: B.x, cx, t: now }; return;
    }
    // tipo de finalização (só a aparência: o resultado já veio do motor)
    const gk0 = Object.values(S.meta).find(o => o.sd !== car.sd && o.pos === 'GOL' && !o.off), gkx = gk0 ? tf(gk0.home, S.ps[gk0.id].x, S.ps[gk0.id].y)[0] : 1;
    const TPM = { bomba: 'bomba', forte: 'bomba', bico: 'bomba', angulo: 'colocado', colocado: 'colocado', trivela: 'colocado', drible: 'colocado', cruzado: 'chapa', empurra: 'chapa', barreira_cima: 'colocado', barreira_baixo: 'chapa', cavadinha: 'cavadinha', primeira: 'primeira', voleio: 'primeira', bicicleta: 'primeira' }; S.shTp = (s.tp === 'voleio' || s.tp === 'bicicleta') && !airB ? 'forte' : s.tp || null; // v176: o tipo do chute vem do motor
    const st = s.setp || head ? null : s.tp && TPM[s.tp] && !(TPM[s.tp] === 'cavadinha' && !(cx > 0.8)) ? TPM[s.tp] : s.z === 'longe' ? (Math.random() < 0.55 ? 'bomba' : 'colocado') : s.out === 'gol' && cx > 0.82 && gkx < 0.95 && Math.random() < 0.25 ? 'cavadinha' : S.lastPass && now - S.lastPass < 500 && Math.random() < 0.45 ? 'primeira' : Math.random() < 0.4 ? 'chapa' : Math.random() < 0.5 ? 'colocado' : 'bomba';
    const fz = clamp(0.92 + ((car.atk || 70) - 70) / 220, 0.85, 1.08); /* v191: chute de quem finaliza melhor sai mais forte */
    const speed = fz * (s.setp === 'pen' ? 1.9 : head ? 1.25 : st === 'bomba' ? 2.15 : st === 'cavadinha' ? 0.95 : st === 'colocado' ? 1.45 : st === 'chapa' ? 1.5 : s.z === 'longe' ? 1.8 : 1.6);
    const len = Math.hypot(1 - cx, 0.5 - cy), pnk = s.setp === 'pen' && s.tp === 'panenka' && s.out === 'gol', dur = s.setp === 'pen' ? (pnk ? 980 : 560) /* v235: dá para ver a bola viajar (era 240 ms) */ : s.tp === 'barreira_cima' ? 880 : clamp(len / speed * 1000, 240, st === 'cavadinha' ? 900 : 720), hz = head ? { zs: 0.3, head: 1 } : st === 'cavadinha' ? { h: 0.34, hEnd: 0.2, cy: 0, kh: 1 } : s.tp === 'barreira_cima' ? { h: 0.27, kh: 1 } /* v239: passa mesmo por cima da barreira */ : st === 'colocado' ? { cy: curve * 1.8 } : st === 'bomba' ? { cy: curve * 0.4 } : {}; if (!head && !s.setp && airB && s.tp === 'voleio') hz.zs = 0.14; if (!head && !s.setp && airB && s.tp === 'bicicleta') hz.zs = 0.3; /* v235: a bola ainda está no alto */
    if (st && st !== 'chapa') S.label = { t: 'ch_' + st, n: car.n, until: now + 1100 };
    if (head) S.jump = { ids: [car.id, S.duel && S.duel.def].filter(Boolean), t0: now - 60, until: now + 440 }; // os dois sobem no cabeceio
    const gk = Object.values(S.meta).find(o => o.sd !== car.sd && o.pos === 'GOL' && !o.off);
    const gky = gk ? tf(car.home, S.ps[gk.id].x, S.ps[gk.id].y)[1] : 0.5;
    const corner = open => { const far = open && Math.abs(gky - 0.5) > 0.004 && Math.random() < 0.8 ? (gky < 0.5 ? 1 : -1) : Math.random() < 0.5 ? -1 : 1; return far < 0 ? rand(0.455, 0.474) : rand(0.526, 0.545); }; // no gol, o canto aberto (longe do goleiro)
    /* v184: goleiro reage ao tipo de chute — pula atrasado no colocado, cedo demais na cavadinha, tarde na bomba (só o desenho; o resultado vem do motor) */
    const gkLate = st === 'colocado' ? 50 : st === 'bomba' ? 30 : st === 'cavadinha' ? -80 : 0;
    const dive = it => { if (!gk) return; const G = S.ps[gk.id]; if (it.late == null) it.late = gkLate; if (s.setp === 'pen') it.ant = 1; S.dive = { id: gk.id, x: G.x, y: G.y, z: 0.3, kd: it.kd || null, t0: now + 1e6, until: now + 4000, it }; }; /* v239: a hora e o lugar saem em syncDive, com o voo de verdade da bola */
    S._vS = s.setp === 'pen' || s.setp === 'olimp' || st === 'cavadinha' ? 36 : fz * (s.setp === 'falta' ? 26 : head ? 16 : st === 'bomba' ? 31 : st === 'colocado' ? 23 : st === 'chapa' ? 23 : s.z === 'longe' ? 28 : 25); // m/s (antes todos a até 36: de dentro da área chegava em 0,24 s)
    const xD = clamp(Math.max(gk ? tf(home, S.ps[gk.id].x, S.ps[gk.id].y)[0] : 0.99, cx + 0.025), 0.965, 0.993), ubR = () => !head && !s.setp && s.z === 'longe' && Math.random() < 0.35 ? rand(0.64, 0.8) : 0; // onde a bola encontra o goleiro; chute de longe que quica antes dele
    /* v184: falta direta — a barreira pula quando o cobrador chuta (por cima ou por baixo dela) */
    if (s.tp && s.tp.indexOf('barreira') === 0 && wallIds && wallIds.length) S.jump = { ids: wallIds.slice(), t0: now + Math.min(120, dur * 0.2), until: now + Math.min(120, dur * 0.2) + 520 };
    if (s.setp === 'olimp') { /* v235: direto da bandeirinha, com curva, para o segundo pau */
      const far = cy < 0.5 ? 1 : -1, y1 = s.out === 'gol' ? 0.5 + far * rand(0.012, 0.035) : s.out === 'trave' ? 0.5 + far * 0.053 : s.out === 'defesa' ? 0.5 + far * rand(-0.01, 0.02) : 0.5 + far * rand(0.09, 0.13), [x, y] = to(s.out === 'gol' ? 1.012 : s.out === 'fora' ? 1.03 : 0.994, y1), dO = 1350;
      dive({ kd: s.out === 'defesa' ? 'palma' : 'chega' });
      fly(x, y, dO, { cx: (home ? -1 : 1) * 0.085, h: 0.5, kh: 1, sv: 'parry', hEnd: 0.2, shot: 1, toId: s.out === 'defesa' && gk ? gk.id : null, out: s.out, side: s.side, key: s.out === 'gol' ? s.key : null, ck: s.ck }); S.lastShot = { side: s.side, out: s.out, z: null, x0: B.x, cx, t: now }; return;
    }
    if (s.ogD && s.out === 'gol' && S.meta[s.ogD]) { /* v235: gol contra de verdade — a bola bate no zagueiro e entra */
      const D = S.ps[s.ogD], [ux, uy] = tf(home, D.x, D.y); if (!(ux > cx + 0.01 && ux > 0.87 && Math.abs(uy - 0.5) < 0.2) && (s.oT || 0) < 14) { s.oT = (s.oT || 0) + 1; const [rx, ry] = to(Math.max(0.935, cx + 0.03), 0.5 + (cy - 0.5) * 0.4); S.runs[s.ogD] = { x: rx, y: ry, until: now + 500 }; S.queue.unshift({ k: 'wait', keep: 1, dur: 100 }, s); return; }
      const dm = Math.hypot((D.x - B.x) * 105, (D.y - B.y) * 68); fly(D.x, D.y, clamp(dm / 22 * 1000, 180, 700), { h: 0.05, shot: 1, out: 'og2', side: s.side }); S.step.og2 = { id: s.ogD, key: s.key, by: car.n }; S.step.toId = null; S.lastShot = { side: s.side, out: s.out, z: s.z || null, x0: B.x, cx, t: now }; return;
    }
    if (s.out === 'gol' || s.out === 'anul') {
      // no cantinho, rasteiro ou no alto; o goleiro pula, mas não chega
      const nut = !head && (st === 'chapa' || st === 'colocado' || st === 'primeira') && s.z === 'area' && Math.random() < 0.07; // por baixo do goleiro (entre as pernas)
      const ty = pnk ? rand(0.492, 0.508) : nut ? clamp(gky, 0.47, 0.53) : corner(1), wrongS = s.setp === 'pen' && (pnk || Math.random() < 0.45), /* v235: às vezes o goleiro escolhe o canto errado */ hi = !nut && s.tp !== 'barreira_baixo' && (s.tp === 'barreira_cima' || s.tp === 'angulo' || s.tp === 'bicicleta' || (s.tp !== 'cruzado' && s.tp !== 'empurra' && Math.random() < 0.4)), [x, y] = to(1.012, ty);
      if (nut) { dive({ kd: 'nut', late: 60 }); S.label = { t: 'ch_nut', n: car.n, until: now + 1100 }; }
      else dive(wrongS ? { kd: 'errado', wrong: 1 } : { kd: 'chega' });
      const ub = !hi && !nut && !pnk ? ubR() : 0; /* v239 */
      // chute com efeito de fora da área: a bola sai para fora e volta fechando no canto
      const curl = st === 'colocado' && s.z === 'longe' ? (ty < 0.5 ? 1 : -1) * (car.home ? 1 : -1) * rand(0.05, 0.08) : null;
      if (curl != null) S.label = { t: 'ch_efeito', n: car.n, until: now + 1200 };
      fly(x, y, dur, { cy: head ? curve * 0.3 : curve, h: head ? 0.02 : hi ? 0.18 : nut ? 0.01 : 0.1, hEnd: head ? rand(0, 0.2) : hi ? rand(0.2, 0.3) : nut ? 0 : rand(0, 0.05), shot: 1, out: s.out, side: s.side, key: s.out === 'gol' ? s.key : null, ...hz, ...(curl != null ? { cy: curl } : {}), ...(nut ? { h: 0.01, hEnd: 0, kh: 1 } : {}), ...(ub && !hz.kh ? { ub } : {}), ...(pnk ? { h: 0.3, hEnd: 0.16, cy: 0, kh: 1 } : {}) });
    } else if (s.out === 'reb') {
      // finalização que o goleiro espalma: a sobra fica para quem vai marcar
      const ty = rand(0.465, 0.535), [x, y] = to(xD, ty);
      dive({ kd: 'palma' });
      fly(x, y, dur, { cy: curve, h: 0.12, hEnd: rand(0.05, 0.2), shot: 1, out: 'reb', side: s.side, reb: s.reb });
      S.step.reb = s.reb;
    } else if (s.out === 'defesa') {
      // o goleiro voa e pega (ou espalma)
      if (gk && !head && !s.setp && !s.ck && cx > 0.83 && s.z !== 'longe' && Math.random() < 0.35) { // cara a cara: o goleiro sai nos pés e abafa
        const [gx, gy] = to(clamp(cx + (0.985 - cx) * 0.55, 0.9, 0.96), 0.5 + (cy - 0.5) * 0.45);
        S.label = { t: 'abafa', n: gk.n, until: now + 1300 }; { const tA = now + Math.max(480, dur); S.dive = { id: gk.id, x: gx + (home ? 0.004 : -0.004), y: gy, bx: gx, by: gy, bz: 0, fx: B.x, fy: B.y, s: gy < S.ps[gk.id].y ? -1 : 1, kd: 'abafa', t0: now + 130, tc: tA, until: tA + 850, sx: null }; } /* v239 */
        S.chance = { t0: now + Math.max(480, dur), until: now + Math.max(480, dur) + 1300, kind: 'abafa' }; fly(gx, gy, Math.max(480, dur), { h: 0.02, hEnd: 0, vm: 60, shot: 1, toId: gk.id, out: 'defesa', side: s.side }); S.lastShot = { side: s.side, out: s.out, z: s.z || null, x0: B.x, cx, t: now }; return;
      }
      const soft = !head && (st === 'chapa' || st === 'colocado' || st === 'primeira') && Math.random() < 0.45; // chute fraco no meio: o goleiro encaixa sem pular
      const ty = soft ? clamp(gky + rand(-0.006, 0.006), 0.46, 0.54) : Math.random() < 0.55 ? corner() : rand(0.47, 0.53), [x, y] = to(xD, ty), gap = Math.abs(ty - gky) * 68;
      const hiD = !soft && Math.random() < (head ? 0.5 : 0.4), zD = soft ? rand(0.02, 0.17) : hiD ? rand(0.2, 0.28) : rand(0, 0.11);
      /* v239: segurar, dois tempos ou espalmar é decidido na hora do chute (bola longe do corpo ou forte quase sempre é espalmada) e o gesto combina com o que acontece depois */
      const sv = s.ck ? 'esp' : soft ? 'hold' : Math.random() < clamp((gap < 0.6 ? 0.85 : gap < 1.4 ? 0.6 : 0.34) - (st === 'bomba' ? 0.15 : 0) - (hiD ? 0.08 : 0) + (head ? 0.15 : 0), 0.15, 0.95) ? 'hold' : Math.random() < 0.4 ? 'two' : 'parry';
      const footD = sv === 'parry' && zD < 0.05 && gap > 0.35 && gap < 1.3 && Math.random() < 0.6;
      dive({ kd: soft ? 'encaixa' : sv === 'hold' ? 'segura' : footD ? 'pe' : 'palma' });
      if (soft) S.label = { t: 'encaixa', n: gk ? gk.n : '', until: now + 1300 }; else if (hiD && sv !== 'hold' && gk) S.label = { t: 'palma', n: gk.n, until: now + 1300 };
      if (!soft && gk) S.chance = { t0: now + dur, until: now + dur + 1300, kind: 'defesa' };
      fly(x, y, dur, { cy: head ? curve * 0.3 : curve, h: head ? 0.03 : 0.14, hEnd: zD, sv, ub: hiD || hz.kh ? 0 : ubR(), shot: 1, toId: gk ? gk.id : null, out: 'defesa', side: s.side, ck: s.ck, ...hz });
    } else if (s.out === 'trave') {
      const [x, y] = to(0.998, Math.random() < 0.5 ? 0.447 : 0.553);
      dive({ kd: 'chega' }); /* v239: pula para o lado da trave certa (antes pulava no meio) */
      S.chance = { t0: now + dur, until: now + dur + 1300, kind: 'trave' };
      fly(x, y, dur, { cy: curve, h: 0.15, hEnd: rand(0.05, 0.3), shot: 1, out: 'trave', side: s.side, ...(head ? { head: 1, zs: 0.3 } : {}) });
    } else {
      // chute que o motor marcou como bloqueado: um zagueiro se joga na frente e a bola desvia (escanteio ou sobra para a defesa)
      if ((s.blk && !head && !s.setp) || (s.ck && s.out === 'fora')) { // v167: chute para fora que vira escanteio sempre desvia em alguém
        const [gx0, gy0] = to(1, 0.5); let dz = null, bx = 0, by = 0, bd = s.ck && s.out === 'fora' ? 0.1 : 0.04;
        for (const o of Object.values(S.meta)) { if (o.sd === car.sd || o.off || o.pos === 'GOL') continue; const Q = S.ps[o.id], vx = gx0 - B.x, vy = gy0 - B.y, L2 = vx * vx + vy * vy || 1, t = ((Q.x - B.x) * vx + (Q.y - B.y) * vy) / L2;
          if (t < 0.04 || t > 0.7) continue; const px2 = B.x + vx * t, py2 = B.y + vy * t, d2 = Math.hypot(Q.x - px2, Q.y - py2); if (d2 < bd) { bd = d2; dz = o; bx = px2; by = py2; } }
        if (dz && bd > 0.04) { const Q = S.ps[dz.id]; bx = Q.x + (bx - Q.x) * 0.25; by = Q.y + (by - Q.y) * 0.25; } /* o zagueiro se estica até a bola */
        if (dz) {
          S.down = { id: dz.id, until: now + 900 }; S.kick = { id: car.id, t0: now, tp: S.shTp, shot: true, head: !!head, h: 0.05, long: false }; S.touch = car.sd; /* v235: faltava o gesto do chute quando a zaga bloqueia */
          S.step = { k: 'fly', x0: B.x, y0: B.y, x1: bx, y1: by, t0: now, t1: now + 170, cx: 0, cy: 0, h: 0.05, toId: null, blkd: { id: dz.id, ck: s.ck, side: s.side }, m: s.m, ...(head ? { head: 1, z0: 0.3 } : {}) }; if (S.odd) (S.odd[s.m + '|' + s.side + '|' + s.out] || (S.odd[s.m + '|' + s.side + '|' + s.out] = {})).b = 1;
          S.car = null; S.lastShot = { side: s.side, out: s.out, z: s.z || null, x0: B.x, cx, t: now }; return;
        }
      }
      // para fora: ao lado da trave ou por cima do travessão
      const over = Math.random() < 0.45, sn = !over && !s.ck && Math.random() < 0.3, sgn = Math.random() < 0.5, [x, y] = sn ? to(1.012, sgn ? 0.442 : 0.558) : to(1.03, over ? rand(0.46, 0.54) : sgn ? rand(0.39, 0.435) : rand(0.565, 0.61)); // v170: 30% das bolas para fora pegam a rede pelo lado de fora
      if (!s.ck && Math.random() < (over ? 0.35 : 0.7)) dive({ kd: 'chega' }); /* v239: bola que passa perto também faz o goleiro voar */
      let fx = x, fy = y; const fcy = hz.cy != null ? hz.cy : curve * 1.3;
      if (!over) { /* v196: a bola para fora cruza a linha do gol POR FORA da trave (antes, com a curva, entrava pela boca do gol e atravessava a rede lateral) */
        for (let it = 0; it < 6; it++) { let ty = null; const mx = (B.x + fx) / 2, my = (B.y + fy) / 2 + fcy;
          for (let k = 1; k <= 60; k++) { const e = k / 60, wx = (1 - e) * (1 - e) * B.x + 2 * (1 - e) * e * mx + e * e * fx, wy = (1 - e) * (1 - e) * B.y + 2 * (1 - e) * e * my + e * e * fy, [ux, uy] = tf(home, wx, wy); if (ux >= 1) { ty = uy; break; } }
          if (ty == null || Math.abs(ty - 0.5) > 0.066) break;
          const [ex, ey] = tf(home, fx, fy), sg2 = ey < 0.5 ? -1 : 1; [fx, fy] = tf(home, ex, ey + sg2 * (0.07 - Math.abs(ty - 0.5)) * 1.4); }
      }
      fly(fx, fy, dur, { cy: curve * 1.3, h: over ? 0.3 : 0.15, hEnd: over ? rand(0.42, 0.6) : rand(0, 0.15), shot: 1, out: 'fora', side: s.side, ck: s.ck, sn, ...hz });
    }
    S.lastShot = { side: s.side, out: s.out, z: s.z || null, x0: B.x, cx, t: now };
  }
}

// uma cobrança da disputa de pênaltis (o resultado vem do servidor): arruma, apito, corrida e chute
function penKick(S, s, now) {
  const B = S.ball, M = Object.values(S.meta), sd = s.side, o = other(sd);
  const tk = M.find(m => m.sd === sd && !m.off && m.n === s.n) || M.find(m => m.sd === sd && !m.off && m.pos !== 'GOL');
  const gk = M.find(m => m.sd === o && m.pos === 'GOL' && !m.off) || M.find(m => m.sd === o && !m.off);
  if (!tk) { if (!M.length) S.queue.unshift(s); return; } // o desenho ainda não montou os jogadores: tenta no próximo quadro
  S.pkm = { tk: tk.id, gk: gk ? gk.id : null, side: sd }; S.setp = null; S.runs = {};
  if (!s.ph) { // a bola vai para a marca e o cobrador caminha até ela
    S.car = null; { const P0 = S.ps[tk.id], G0 = gk && S.ps[gk.id]; if (P0 && Math.hypot((P0.x - 0.885) * 105, (P0.y - 0.5) * 68) > 12) { P0.x = 0.885 - 10.5 / 105; P0.y = 0.5 + 3 / 68; P0.vx = P0.vy = 0; } if (G0 && Math.hypot((G0.x - 0.99) * 105, (G0.y - 0.5) * 68) > 18) { G0.x = 0.985; G0.y = 0.5 + (o === 'h' ? -1 : 1) * 12 / 68; G0.vx = G0.vy = 0; } }
    const d0 = clamp(Math.hypot((B.x - 0.885) * 105, (B.y - 0.5) * 68) * 60, 420, 1500);
    S.step = { k: 'fly', x0: B.x, y0: B.y, x1: 0.885, y1: 0.5, t0: now, t1: now + d0, cx: 0, cy: 0, h: 0.15, toId: null, rs: 1, _vc: 1 };
    { const dw = s.first ? 4600 : 3500; /* v235 (era 2800/2000) */ S.queue.unshift({ k: 'wait', keep: 1, dur: dw /* v211: mais tempo antes de cada cobrança */, _t: 1 }, Object.assign({}, s, { ph: 1 })); if (S.pkm && S.pkm.tk) { S.penRun = { id: S.pkm.tk, at: now + d0 + dw, sd: 1 }; penSet(S, tk, gk, s.r, null, 1); /* v239 */ S.whistleAt = now + d0 + dw - 2000; } } return; /* v214: corrida da disputa de pênaltis */
  }
  const P = S.ps[tk.id]; if (Math.hypot((P.x - 0.882) * 105, (P.y - 0.5) * 68) > 1.2) { P.x = 0.872; P.y = 0.5; } P.vx = P.vy = 0; /* v214: depois da corrida ele já está na bola: não teletransporta */ B.x = 0.885; B.y = 0.5; B.z = 0; S.touch = sd;
  /* v239: cada cobrança segue o plano feito quando a bola foi para a marca */
  const PL = S.penPl && S.penPl.id === tk.id ? S.penPl : penPlan(tk, gk, s.r, null, 1, (S.lastMin || 0) > 45); S.penPl = null; S.penFt = { tk: tk.id, gk: gk ? gk.id : null, side: sd }; if (gk && !PL.dv) penDive(S, PL, now);
  S.step = { k: 'fly', x0: B.x, y0: B.y, x1: PL.x, y1: PL.fy1 != null ? PL.fy1 : PL.y, t0: now, t1: now + PL.T, cx: 0, cy: PL.cy, h: PL.h, kh: PL.kh, hEnd: PL.z, zs: 0, vm: 99, shot: 0, toId: s.r === 'defesa' && gk ? gk.id : null, pk: s.r, sv: PL.sv, side: sd, by: tk.n, z0: 0 };
  S.car = null; S.lastShot = { side: sd, out: s.r, t: now };
}

// lateral / tiro de meta / escanteio: a bola volta para o lugar, o cobrador vai até ela e só então o jogo segue
function restart(S, s, now) {
  const B = S.ball, home = s.side === 'h';
  if (!s.ph) {
    let tk, px, py, bx, by;
    if (s.type === 'tm') { const gk = Object.values(S.meta).find(o => o.sd === s.side && o.pos === 'GOL' && !o.off); if (!gk) return; [bx, by] = tf(home, 0.055, 0.5 + rand(-0.07, 0.07)); tk = gk.id; px = bx + (home ? -0.012 : 0.012); py = by; }
    else if (s.type === 'esc') { if (S._onCk) S._onCk(s); S.ckN = (S.ckN || 0) + 1; bx = s.x; by = s.y; const nxS = S.queue.find(q => q.k === 'set' && q.type === 'esc' && q.side === s.side), nxC = (S.musts || []).slice(0, 2).find(x => x.sk === 'esc' && x.side === s.side), cT = (nxS && nxS.taker) || (nxC && byName(S, s.side, nxC.lanceN)) /* v227: o cobrador do lance que vem a seguir */ || ((home ? S.M.hty : S.M.aty) || {}).ckT, own = cT && S.meta[cT] && !S.meta[cT].off ? S.meta[cT] : null; /* cobrador de escanteio escolhido pelo técnico */ const nb = own || Object.values(S.meta).filter(o => o.sd === s.side && !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], { x: bx, y: by }) - (WIDE.has(a.pp) ? 0.15 : 0) - dist(S.ps[b.id], { x: bx, y: by }) + (WIDE.has(b.pp) ? 0.15 : 0))[0]; tk = nb && nb.id; px = bx + (bx > 0.5 ? -0.01 : 0.01); py = by + (by < 0.5 ? -0.005 : 0.005); }
    else if (s.type === 'imp') { bx = clamp(s.x, 0.04, 0.96); by = clamp(s.y, 0.05, 0.95); const nb = nearest(S, s.side, { x: bx, y: by }); tk = nb && nb.id; px = bx + (home ? -0.01 : 0.01); py = by; }
    else { bx = s.x; by = s.y; const nb = nearest(S, s.side, { x: bx, y: by }); tk = nb && nb.id; px = bx; py = by < 0.5 ? 0.01 : 0.99; }
    if (!tk) return;
    const d = Math.hypot(S.ps[tk].x - px, S.ps[tk].y - py), wait = (clamp(d / 0.32 * 1000, 550, 1700) * (() => { const g3 = gameState(S, S.M, s.side); const fz = g3.hold ? 1.6 : g3.diff > 0 && S.M.min >= 60 ? 1.25 : g3.chase ? 0.75 : 1; return (S.lag || 0) > 1.2 ? Math.min(1, fz) : fz; })()) * ((S.lag || 0) > 1.2 ? 0.75 : 1) /* v215: atrasado, a cobrança sai mais rápido */ / Math.sqrt(S.tempo || 1); /* v188: lateral/escanteio com tempo: quem ganha demora, quem perde corre */
    S.runs[tk] = { x: px, y: py, until: now + wait + 800 };
    S.setp = s.type === 'esc' ? { type: 'esc', side: s.side, taker: tk, wall: [], until: now + wait + 9000 } : { type: 'rs', side: s.side, taker: tk, wall: [], until: now + wait + 600 };
    S.restart = { type: s.type, side: s.side, until: now + wait + 900 };
    if (s.type !== 'esc' && s.type !== 'imp') S.label = { t: s.type, n: '', until: now + wait + 700 };
    S.car = null; S.dive = null;
    if (B.x < -0.002 || B.x > 1.002 || B.y < -0.002 || B.y > 1.002 || Math.hypot((B.x - bx) * 105, (B.y - by) * 68) > 9) { B.x = bx; B.y = by; B.z = 0; S.step = { k: 'wait', t0: now, t1: now + 120 }; S.bHide = now + 550; } /* v210: a bola nova aparece no lugar depois de um instante (antes era vista pulando até a bandeirinha) */ /* v197: bola que saiu do campo: a cobrança usa outra bola já no lugar (antes ela voava sozinha pela linha até a bandeirinha) */
    else S.step = { k: 'fly', x0: B.x, y0: B.y, x1: bx, y1: by, t0: now, t1: now + Math.min(wait, 650), cx: 0, cy: 0, h: 0.22, toId: null, rs: 1 };
    S.queue.unshift({ k: 'wait', keep: 1, dur: Math.max(60, wait - 650) }, Object.assign({}, s, { ph: 1, tk, px, py, bx, by }));
    return;
  }
  if (!S.ps[s.tk] || !S.meta[s.tk] || S.meta[s.tk].off) return;
  const away = id => Math.hypot(S.ps[id].x - s.px, S.ps[id].y - s.py), lim = (S.lag || 0) > 1.2 ? 12 : 25; /* v215 */
  if ((s.tries || 0) === ((S.lag || 0) > 1.2 ? 4 : lim) && s.type !== 'tm' && away(s.tk) > 0.014) { // v219: o cobrador não chegou: quem estiver mais perto cobra (antes a bola pulava até ele)
    const n = Object.values(S.meta).filter(o => o.sd === s.side && !o.off && o.pos !== 'GOL').sort((a, b) => away(a.id) - away(b.id))[0];
    if (n && n.id !== s.tk && away(n.id) < away(s.tk)) { delete S.runs[s.tk]; s.tk = n.id; if (S.setp) S.setp.taker = n.id; }
  }
  if (away(s.tk) > 0.014 && (s.tries || 0) < 60) { s.tries = (s.tries || 0) + 1; S.runs[s.tk] = { x: s.px, y: s.py, until: now + 600 }; if (S.restart) S.restart.until = Math.max(S.restart.until, now + 400); if (S.setp) S.setp.until = Math.max(S.setp.until, now + 400); S.queue.unshift({ k: 'wait', keep: 1, dur: 120 }, s); return; }
  const P = S.ps[s.tk];
  P.vx = P.vy = 0; B.x = s.bx; B.y = s.by; B.z = 0; S.car = s.tk; S.poss = s.side; S.touch = s.side; delete S.runs[s.tk];
  if (s.type === 'esc') { S.pendCk = { side: s.side, at: now }; S.step = { k: 'wait', t0: now, t1: now + 500 }; return; }
  S.setp = null;
  if (s.type === 'tm' || s.type === 'imp') S.queue.unshift({ k: 'pa', side: s.side, want: rand(0.45, 0.62), minAdv: s.type === 'imp' ? 0.05 : 0.18, long: 1, dur: 800 });
  else S.queue.unshift({ k: 'pa', side: s.side, want: tf(home, s.bx, s.by)[0] + 0.02, minAdv: -0.25, thr: 1, dur: 520 });
  S.step = { k: 'wait', t0: now, t1: now + 380 };
}

function endStep(S, s, now) {
  const B = S.ball;
  if (s.k === 'foul' && s.adv) { // vantagem: o árbitro deixa seguir (quem sofreu continua com a bola) e mostra o cartão depois
    S.slide = { id: s.fo, until: now + 800 }; S.car = s.vic; S.label = { t: 'vant', n: '', until: now + 1400 };
    S.cardLater = { at: now + 2300, t: s.card === 'r' ? 'card_r' : 'card_y', n: s.n || '' }; return;
  }
  if (s.k === 'foul') { // apito, cartão e cobrança rápida de quem sofreu a falta
    S.whistle = now; S.down = { id: s.vic, until: now + (s.inj ? 6500 : 1300) }; if (s.inj) { const vm = S.meta[s.vic]; S.label = { t: 'lesao', n: vm ? vm.n : '', until: now + 2600 }; S.queue.unshift({ k: 'wait', keep: 1, dur: 1600 }); } if (s.fo && Math.random() < (s.card ? 0.8 : 0.4)) S.slide = { id: s.fo, until: now + 800 }; S.car = s.vic; S.poss = S.meta[s.vic] ? S.meta[s.vic].sd : S.poss;
    if (!s.inj) S.label = { t: s.tat ? 'tat' : s.card === 'r' ? 'card_r' : s.card === 'y' ? 'card_y' : 'falta', n: s.n || '', until: now + (s.card ? 2000 : 1300) };
    { const Pv = S.ps[s.vic]; if (Pv) { Pv.vx = Pv.vy = 0; } S.runs = {}; S.drb = null; } /* v195: apitou, parou: quem sofreu a falta não segue correndo com a bola */
    if (s.pre) { const pn = s.pre === 'pen'; S.label = { t: pn ? (s.vr ? 'var_pen' : 'pen_m') : 'falta', n: s.n || '', until: now + (pn ? 2300 : 1500) }; S.restart = { type: pn ? 'pen' : 'falta', side: S.poss, until: now + (pn ? (s.vr ? 4600 : 2700) : 1100) };
      S.queue.unshift({ k: 'wait', keep: 1, dur: pn ? 1800 : 700 }, ...(pn && s.vr ? [{ k: 'lab', t: 'pen_m', n: s.n || '' }, { k: 'wait', keep: 1, dur: 1300 }] : [])); return; } /* v235: pênalti — todo mundo para, o juiz aponta a marca (ou confere no VAR) antes de alguém pegar a bola */
    S.restart = { type: 'falta', side: S.poss, until: now + 1700 };
    const vm = S.meta[s.vic], vx = vm ? tf(vm.home, S.ps[s.vic].x, S.ps[s.vic].y)[0] : 0.5, wt = vx > 0.74 ? 600 : 1000; S.restart.until = now + wt + 200;
    S.queue.unshift({ k: 'wait', keep: 1, dur: wt }, { k: 'pa', side: S.poss, want: 0.5, minAdv: -0.2, keep: 1, dur: 500 }); return;
  }
  if (s.blkd) { // a bola bateu no zagueiro
    const d = s.blkd, dm = S.meta[d.id]; B.x = s.x1; B.y = s.y1; B.z = d.head ? 0.25 : 0; S.setp = null; S.label = { t: d.lab || 'bloq', n: dm ? dm.n : '', until: now + 1500 }; if (dm) S.touch = dm.sd; /* v167: quem tocou por último foi a defesa */ if (d.head && dm) S.jump = { ids: [dm.id], t0: now - 80, until: now + 380 };
    if (d.ck) { const [x1, y1] = tf(d.side === 'h', 1.025, B.y < 0.5 === (d.side === 'h') ? rand(0.1, 0.3) : rand(0.7, 0.9)); S.step = { k: 'fly', x0: B.x, y0: B.y, x1, y1, t0: now, t1: now + 520, cx: 0, cy: 0, h: 0.3, toId: null, ob: 'esc', src: 'blk', side: d.side, nors: d.nors || 0 }; ckGo(S, d.side, now); return; }
    const mate = dm && (nearest(S, dm.sd, { x: B.x + (dm.home ? -0.12 : 0.12), y: B.y }, d.id) || dm);
    if (mate) { const Q = S.ps[mate.id]; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: Q.x, y1: Q.y, t0: now, t1: now + 480, cx: 0, cy: 0, h: 0.25, toId: mate.id }; S.poss = dm.sd; S.touch = dm.sd; }
    return;
  }
  if (S.hclr && s.k === 'fly' && s.toId === S.hclr.att) { // cruzamento afastado de cabeça pelo zagueiro
    const hc = S.hclr, dm = S.meta[hc.def]; S.hclr = null; B.x = s.x1; B.y = s.y1; B.z = 0.25; S.setp = null; S.pendCk = null; S.duel = null;
    S.jump = { ids: [hc.def, hc.att], t0: now - 80, until: now + 380 };
    if (dm) { const mate = Object.values(S.meta).filter(q => q.sd === dm.sd && !q.off && q.pos !== 'GOL' && q.id !== dm.id).map(q => [q, tf(dm.home, S.ps[q.id].x, S.ps[q.id].y)[0]]).filter(([, x]) => x > 0.3).sort((a, b) => Math.abs(a[1] - 0.45) - Math.abs(b[1] - 0.45))[0];
      S.label = { t: 'afast', n: dm.n, until: now + 1300 };
      if (mate) { const Q = S.ps[mate[0].id]; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: Q.x, y1: Q.y, t0: now, t1: now + 750, cx: 0, cy: (Math.random() - 0.5) * 0.06, h: 0.9, hEnd: 0, z0: 0.25, toId: mate[0].id }; S.car = null; S.poss = dm.sd; S.touch = dm.sd; return; } }
    S.car = null; return;
  }
  if (s.og2) { // o zagueiro tenta cortar e manda para o próprio gol
    const D = S.meta[s.og2.id], hm = s.side === 'h', [x1, y1] = tf(hm, 1.012, clamp(tf(hm, B.x, s.y1)[1], 0.462, 0.538)), dO = clamp(Math.hypot((x1 - s.x1) * 105, (y1 - s.y1) * 68) / 15 * 1000, 300, 900); B.x = s.x1; B.y = s.y1; B.z = 0;
    if (D) { S.kick = { id: D.id, t0: now, shot: false, head: false, h: 0.05, long: false }; S.touch = D.sd; } S.setp = null; S.duel = null; S.car = null;
    S.step = { k: 'fly', src: 'sh', x0: B.x, y0: B.y, x1, y1, t0: now, t1: now + dO, cx: 0, cy: 0, h: 0.06, hEnd: 0.03, shot: 1, toId: null, out: 'gol', side: s.side, key: s.og2.key, by: s.og2.by, own: D ? D.n : '', z0: 0, m: s.m }; return;
  }
  if (s.shot) { S.setp = null; S.duel = null; S.label = { key: s.key || null, own: s.own || null, t: s.out, n: (s.by || '') + (s.head && s.out === 'gol' ? ' de cabeça' : ''), head: s.head, until: now + (s.out === 'gol' ? 2800 : s.out === 'anul' ? 3200 : 1800) }; }
  if (s.k === 'tk') {
    if (s.clr && S.meta[s.tk]) { // v219: só afasta quem chegou na bola (antes ela se teleportava até o zagueiro)
      const gap = id => Math.hypot((S.ps[id].x - B.x) * 105, (S.ps[id].y - B.y) * 68), sd = S.meta[s.tk].sd;
      if (gap(s.tk) > 2.5) {
        const n = Object.values(S.meta).filter(q => q.sd === sd && !q.off && q.pos !== 'GOL').sort((a, b) => gap(a.id) - gap(b.id))[0]; if (n) s.tk = n.id;
        if (gap(s.tk) > 2.5 && (s.go || 0) < 15) { s.go = (s.go || 0) + 1; S.runs[s.tk] = { x: B.x, y: B.y, until: now + 500 }; S.queue.unshift({ k: 'wait', keep: 1, dur: 120 }, s); return; }
      }
    }
    const P = S.ps[s.tk], o = S.meta[s.tk];
    if (s.clr && o && (S.setp || S.pendCk) && Math.random() < 0.3) { // v143: segunda bola — depois da bola parada, quem atacava fica com a sobra na entrada da área e recomeça a jogada
      const ats = Object.values(S.meta).filter(q => q.sd !== o.sd && !q.off && q.pos !== 'GOL' && ['MEI', 'MC', 'VOL', 'SA'].includes(q.pp)).map(q => [q, tf(q.home, S.ps[q.id].x, S.ps[q.id].y)[0]]).filter(([, x]) => x > 0.55 && x < 0.8).sort((a, b) => b[1] - a[1])[0];
      if (ats) { const Q = S.ps[ats[0].id]; S.setp = null; S.pendCk = null; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: Q.x, y1: Q.y, t0: now, t1: now + 600, cx: 0, cy: 0, h: 0.8, toId: ats[0].id }; S.car = null; S.poss = ats[0].sd; S.touch = o.sd; S.label = { t: 'seg', n: ats[0].n, until: now + 1200 }; return; }
    }
    if (s.clr && o) { // afasta: chutão para um companheiro lá na frente
      const mate = Object.values(S.meta).filter(q => q.sd === o.sd && !q.off && q.pos !== 'GOL' && q.id !== o.id).map(q => [q, tf(o.home, S.ps[q.id].x, S.ps[q.id].y)[0]]).filter(([, x]) => x > 0.38).sort((a, b) => Math.abs(a[1] - 0.55) - Math.abs(b[1] - 0.55))[0];
      S.setp = null; S.pendCk = null;
      if (mate) { const Q = S.ps[mate[0].id]; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: Q.x, y1: Q.y, t0: now, t1: now + 650, cx: 0, cy: (Math.random() - 0.5) * 0.06, h: 1.1, toId: mate[0].id }; S.car = null; S.poss = o.sd; S.touch = o.sd; S.label = { t: 'afast', n: '', until: now + 900 }; return; }
    }
    const vm = S.meta[s.vic], V = S.ps[s.vic], real = S.trans === 'realista';
    // o atacante às vezes passa pelo marcador (quanto melhor o ataque contra a defesa, mais vezes) e o segundo homem é quem rouba
    if (s.pl && !s.esc && vm && o && tf(vm.home, V.x, V.y)[0] < 0.7 && Math.random() < clamp(0.2 + ((vm.atk || 65) - (o.dfn || 65)) * 0.01, 0.07, 0.42)) {
      const [vx, vy] = tf(vm.home, V.x, V.y), [ex, ey] = tf(vm.home, Math.min(0.8, vx + 0.05), clamp(vy + (vy < 0.5 ? 0.04 : -0.04), 0.06, 0.94));
      S.runs[s.vic] = { x: ex, y: ey, until: now + 700 }; if (Math.random() < 0.4) S.down = { id: s.tk, until: now + 600 }; else { P.tT = now; const [kx, ky] = toM(V, P.x, P.y); hitP(P, kx * 0.8, ky * 0.8, now); } /* v239 */ S.label = { t: 'drible', n: vm.n, until: now + 900 };
      S.queue.unshift({ k: 'wait', keep: 1, dur: real ? 700 : 380 }, { k: 'tk', side: o.sd, pl: 1, esc: 1, dur: real ? 900 : 400, keep: 1 }); return;
    }
    S.cpress = { side: vm ? vm.sd : null, until: now + (real ? 3000 : 1600) }; if (vm) turnover(S, vm.sd, now); S.fwdNext = o ? o.sd : null; // quem perdeu pressiona; quem ganhou procura a frente
    if (o && V && Math.random() < 0.22) { // carrinho: a bola espirra e sobra para um companheiro de quem desarmou (ou sai pela lateral)
      const [px, py] = tf(o.home, P.x, P.y), [sx, sy] = tf(o.home, clamp(px + rand(-0.06, 0.04), 0.04, 0.96), py + (Math.random() < 0.5 ? -1 : 1) * rand(0.05, 0.1));
      S.label = { t: 'carrinho', n: o.n, until: now + 900 }; S.down = { id: s.tk, until: now + 800 };
      if (sy < 0.01 || sy > 0.99) { S.step = { k: 'fly', x0: B.x, y0: B.y, x1: sx, y1: sy < 0.5 ? -0.03 : 1.03, t0: now, t1: now + 420, cx: 0, cy: 0, h: 0.1, ob: 'lat', side: o.sd, m: s.m }; S.touch = o.sd; S.car = null; return; }
      const mate = nearest(S, o.sd, { x: sx, y: sy }, s.tk) || o;
      S.step = { k: 'fly', x0: B.x, y0: B.y, x1: sx, y1: sy, t0: now, t1: now + (real ? 700 : 420), cx: 0, cy: 0, h: 0.12, toId: mate.id, m: s.m }; S.car = null; S.poss = o.sd; return;
    }
    if (o && V && vm && Math.random() < 0.16) {
      const [vx2, vy2] = tf(vm.home, V.x, V.y), [lx, ly] = tf(vm.home, clamp(vx2 + rand(0.03, 0.05), 0.04, 0.96), clamp(vy2 + rand(-0.03, 0.03), 0.04, 0.96));
      S.runs[s.vic] = { x: lx, y: ly, until: now + 700 }; S.label = { t: 'solta', n: vm.n, until: now + 1000 };
      S.step = { k: 'fly', x0: B.x, y0: B.y, x1: lx, y1: ly, t0: now, t1: now + (real ? 850 : 520), cx: 0, cy: 0, h: 0.04, toId: s.tk, m: s.m }; S.car = null; S.poss = o.sd; return;
    }
    if (V && o && vm && Math.hypot(V.x - P.x, V.y - P.y) < 0.06 && s.pl && !S.queue.some(q => q.k === 'sh' || q.k === 'atk' || q.key)) { /* v182: disputa de corpo — o mais forte ganha no corpo; às vezes os dois vão ao chão */
      const fr = (o.fo || 65) / (vm.fo || 65), r = Math.random();
      if (r < 0.08) { S.down = { id: s.vic, until: now + 1000 }; S.down2 = { id: s.tk, until: now + 1150 }; S.label = { t: 'choque', n: '', until: now + 1100 };
        const mx = (P.x + V.x) / 2, my = (P.y + V.y) / 2, third = Object.values(S.meta).filter(q => !q.off && q.pos !== 'GOL' && q.id !== s.vic && q.id !== s.tk).sort((a, b) => Math.hypot(S.ps[a.id].x - mx, S.ps[a.id].y - my) - Math.hypot(S.ps[b.id].x - mx, S.ps[b.id].y - my))[0];
        if (third) { const tx = mx + (S.ps[third.id].x - mx) * 0.4, ty = my + (S.ps[third.id].y - my) * 0.4; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: tx, y1: ty, t0: now, t1: now + 650, cx: 0, cy: 0, h: 0.12, toId: third.id, m: s.m }; S.car = null; S.poss = third.sd; if (third.sd === vm.sd) turnover(S, o.sd, now); return; } }
      else if (r < 0.08 + clamp(0.1 * fr * fr, 0.03, 0.26)) { S.down = { id: s.vic, until: now + 800 }; S.label = { t: 'corpo', n: o.n, until: now + 1000 }; }
    }
    if (V && !(S.down && S.down.id === s.vic && now < S.down.until)) { const [kx, ky] = toM(P, V.x, V.y); hitP(V, kx * 1.1, ky * 1.1, now); if (Math.random() < 0.6) V.tT = now; } /* v239: perdeu a bola no corpo e sai desequilibrado */
    const div = V && Math.hypot(V.x - P.x, V.y - P.y) < 0.05;
    if (div) { S.step = { k: 'fly', x0: B.x, y0: B.y, x1: (P.x + V.x) / 2 + (Math.random() - 0.5) * 0.02, y1: (P.y + V.y) / 2 + (Math.random() - 0.5) * 0.02, t0: now, t1: now + (real ? 900 : 280), cx: 0, cy: 0, h: 0.16, toId: null, rs: 1, m: s.m }; S.queue.unshift({ k: 'give', id: s.tk, dur: real ? 400 : 160, keep: 1 }); S.car = null; S.poss = o ? o.sd : S.poss; return; } // dividida
    S.step = { k: 'fly', x0: B.x, y0: B.y, x1: P.x, y1: P.y, t0: now, t1: now + 140, cx: 0, cy: 0, h: 0, toId: s.tk }; S.car = null; S.poss = o ? o.sd : S.poss; return;
  }
  if (s.k !== 'fly') return;
  if (s.pk) { // cobrança feita: rede balança no gol, goleiro com a bola na defesa, a bola fica lá até a próxima
    B.x = s.x1; B.y = s.y1; B.z = flyZ(s, 1); S.bvz = 0; S.car = s.pk === 'defesa' && s.toId && s.sv !== 'parry' ? s.toId : null; S.penFx = { ...(S.penFt || {}), r: s.pk, sv: s.sv, t0: now }; /* v239 */
    if (s.pk === 'defesa' && s.sv === 'parry') S.step = { k: 'fly', x0: B.x, y0: B.y, x1: B.x - rand(0.03, 0.06), y1: clamp(B.y + (B.y < 0.5 ? -1 : 1) * rand(0.05, 0.12), 0.2, 0.8), t0: now, t1: now + 620, cx: 0, cy: 0, h: 0.08, toId: null, rs: 1 }; // espalmou para o lado
    if (s.pk === 'gol') { S.netHit = { side: 'h', y: s.y1, z: s.hEnd || 0, t: now }; S.flash = now + 500; }
    if (s.pk === 'trave') S.step = { k: 'fly', x0: B.x, y0: B.y, x1: 0.93, y1: s.y1 < 0.5 ? 0.3 : 0.7, t0: now, t1: now + 380, cx: 0, cy: 0, h: 0.2, toId: null, rs: 1 };
    S.pkDone = (S.pkDone || 0) + 1;
    S.label = { t: 'pk_' + s.pk, n: s.by || '', until: now + 1700 }; S.queue.unshift({ k: 'wait', keep: 1, dur: 500 }); return;
  }
  B.x = s.x1; B.y = s.y1; { const zE = flyZ(s, 1); B.z = zE; S.bvz = s.out === 'gol' || s.out === 'anul' ? 0 : (zE - flyZ(s, 0.97)) / (0.03 * Math.max(0.1, (s.t1 - s.t0) / 1000)); S.zr = zE > 0.01 ? { z: zE, t: now } : null; } /* v239: a bola continua na altura em que chegou */
  if (s.pn) { S.penFx = { ...(S.penFt || {}), r: s.out, sv: s.sv, t0: now }; if (S.setp && S.setp.type === 'pen') S.setp.until = now; } // reação de quem bateu e do goleiro, e o jogo segue no rebote
  if (s.ob === 'imp') { // impedimento marcado
    S.whistle = now; S.label = { t: 'imp', n: '', until: now + 1700 }; S.flagUp = { li: B.x > 0.5 ? 0 : 1, until: now + 1800 };
    S.car = null; S.restart = { type: 'imp', side: other(s.side), until: now + 1500 };
    S.queue.unshift({ k: 'wait', keep: 1, dur: 900 }, { k: 'rs', type: 'imp', side: other(s.side), x: B.x, y: B.y }); return;
  }
  if (s.ob) { S.car = null; if (s.ob === 'esc' && s.nors) return; if (s.ob === 'esc') S.queue.unshift({ k: 'rs', type: 'esc', why: 'fly:' + (s.src || (s.blkd ? 'blk' : '?')), side: s.side, x: s.side === 'h' ? 0.995 : 0.005, y: B.y < 0.5 ? 0.012 : 0.988 }); else outRestart(S, now); return; }
  if (s.out === 'gol') {
    S.car = null; S.flash = now + 900; S.runs = {};
    if (s.key) { S.pend = S.pend.filter(p => p.key !== s.key); (S.doneKeys || (S.doneKeys = new Set())).add(s.key); (S.staged || (S.staged = new Set())).add(s.key); }
    S.cele = { m: s.m, own: s.own || null, side: s.side, until: now + ((S.lag || 0) > 1.2 ? 1680 : 2420) /* v226: 7% mais rápido */ /* v196c: comemoração mais curta (o replay vem logo depois; parado demais parecia travamento) */ /* v182: mais tempo para o abraço em grupo (menos com o desenho atrasado) */, x: s.side === 'h' ? 0.95 : 0.05, y: Math.random() < 0.5 ? 0.07 : 0.93, by: s.by, kind: Math.random() < 0.35 ? 'aviao' : 'pulo', t0: now }; { const cs = Object.values(S.meta).find(o => o.n === s.by && o.sd === s.side && !o.off), cp = cs && S.ps[cs.id]; if (cp) { const ex = (S.cele.x - cp.x) * 105, ey = (S.cele.y - cp.y) * 68, ed = Math.hypot(ex, ey), rn = (S.lag || 0) > 1.2 ? 3.5 : 6; if (ed > rn) { S.cele.x = cp.x + ex / ed * rn / 105; S.cele.y = cp.y + ey / ed * rn / 68; } } } /* v234: corre alguns metros na direção da bandeirinha, para e comemora (antes a festa acabava com ele ainda correndo) */
    S.netHit = { side: s.side, y: s.y1, z: s.hEnd || 0, t: now };
    // depois do gol: comemoração, todo mundo volta para o seu campo e quem sofreu dá a saída no meio-campo
    const back = s.side === 'h' ? 'a' : 'h';
    S.queue = [{ k: 'reset', side: back, dur: 1500 }, { k: 'ko', side: back, dur: 450 }].concat(S.queue.filter(q => q.k === 'atk' || q.k === 'sh' || q.k === 'set' || q.k === 'cross' || q.k === 'run'));
    return;
  }
  if (s.out) S.runs = {};
  // bola na rede, mas o VAR anula: a rede balança, todo mundo para, e o goleiro recomeça o jogo
  if (s.out === 'anul') { S.netHit = { side: s.side, y: s.y1, z: s.hEnd || 0, t: now }; S.car = null; B.z = s.hEnd || 0; S.queue.unshift({ k: 'wait', dur: 1800 }, { k: 'gk', side: s.side === 'h' ? 'a' : 'h' }); return; }
  if (s.out === 'reb') { // a sobra vai para quem vai marcar (ele chega correndo)
    const P = s.reb && S.ps[s.reb]; let [rx, ry] = tf(s.side === 'h', rand(0.905, 0.94), rand(0.45, 0.55)); /* v235: a sobra cai na cara do gol */
    if (P) { const dq = Math.hypot(rx - P.x, ry - P.y), reach = 0.09; if (dq > reach) { rx = P.x + (rx - P.x) * reach / dq; ry = P.y + (ry - P.y) * reach / dq; } S.step = { k: 'fly', x0: B.x, y0: B.y, x1: rx, y1: ry, t0: now, t1: now + clamp(tRun(S, S.meta[s.reb], rx, ry) * 900, 380, 850), cx: 0, cy: 0, h: 0.1, toId: s.reb, m: s.m }; S.runs[s.reb] = { x: rx, y: ry, until: now + 900 }; }
    S.car = null; return;
  }
  if (s.out === 'defesa' && !s.ck && s.toId && S.meta[s.toId] && (s.sv ? s.sv !== 'hold' : !s.head && Math.random() < 0.58)) {
    const g = S.meta[s.toId], sgP = Math.abs(B.y - 0.5) > 0.008 ? Math.sign(B.y - 0.5) : Math.random() < 0.5 ? -1 : 1, [ox, oy] = [B.x + (g.home ? 1 : -1) * rand(0.028, 0.06), B.y + sgP * rand(0.05, 0.13)]; /* v239: espalma para o lado, longe do gol */
    if (s.sv ? s.sv === 'two' : Math.random() < 0.55) { S.step = { k: 'fly', x0: B.x, y0: B.y, x1: B.x + (g.home ? 0.012 : -0.012), y1: B.y + (Math.random() - 0.5) * 0.02, t0: now, t1: now + 380, cx: 0, cy: 0, h: 0.06, toId: s.toId, m: s.m }; S.label = { t: 'dois', n: '', until: now + 1400 }; S.car = null; return; } // dois tempos
    // espalmou: a bola sobra na área e o zagueiro mais perto chega antes e afasta
    const dz = nearest(S, g.sd, { x: ox, y: oy }), at = nearest(S, other(g.sd), { x: ox, y: oy }); /* v182: rebote — a bola espirra na área, atacante e zagueiro correm nela; o zagueiro chega antes e afasta */
    if (at && S.ps[at.id]) S.runs[at.id] = { x: ox + (S.ps[at.id].x - ox) * 0.15, y: oy + (S.ps[at.id].y - oy) * 0.15, until: now + 900 };
    /* v188: rebote — quem chega primeiro leva (distância / velocidade + aceleração) */
    const arr = (o, q) => o && S.ps[o.id] ? Math.hypot((S.ps[o.id].x - q[0]) * 105, (S.ps[o.id].y - q[1]) * 68) / (4 + ((o.sp || 65) + (o.ac || 65)) / 40) : 99, tD = arr(dz, [ox, oy]), tA = arr(at, [ox, oy]) * 1.1 + 0.1 + Math.random() * 0.25, attWins = at && tA < tD;
    S.step = { k: 'fly', x0: B.x, y0: B.y, x1: ox, y1: oy, t0: now, t1: now + 560, cx: 0, cy: 0, h: 0.15, toId: attWins ? at.id : dz ? dz.id : s.toId, m: s.m };
    S.label = { t: attWins ? 'rebote_at' : Math.random() < 0.5 ? 'rebote' : 'espalma', n: attWins ? at.n : '', until: now + 1400 }; S.car = null;
    if (dz && !attWins) S.queue.unshift({ k: 'clr', side: g.sd, dur: 380, m: s.m });
    return;
  }
  if (s.out === 'fora' && s.ck) { S.car = null; S.queue.unshift({ k: 'wait', dur: 300 }, { k: 'gk', side: s.side === 'h' ? 'a' : 'h', tm: 1 }); return; } // v167: ninguém desviou = tiro de meta (regra)
  if (s.out === 'fora' && s.sn) { S.netHit = { side: s.side, y: s.y1, z: s.hEnd || 0, t: now, out: 1 }; S.label = { t: 'rede_lat', n: '', until: now + 1500 }; } // v170: bateu na rede pelo lado de fora (a lateral afunda)
  if (s.out === 'fora') { S.car = null; S.queue.unshift({ k: 'wait', dur: 300 }, { k: 'gk', side: s.side === 'h' ? 'a' : 'h', tm: 1 }); return; }
  if (s.out === 'defesa' && s.ck && s.toId && S.meta[s.toId]) { // o goleiro espalma pela linha de fundo
    const [x1, y1] = tf(s.side === 'h', 1.025, B.y < 0.5 === (s.side === 'h') ? rand(0.12, 0.3) : rand(0.7, 0.88));
    S.car = null; S.label = { t: 'esp', n: '', until: now + 1500 };
    S.step = { k: 'fly', x0: B.x, y0: B.y, x1, y1, t0: now, t1: now + 420, cx: 0, cy: 0, h: 0.35, toId: null, ob: 'esc', src: 'gk', side: s.side }; return;
  }
  if (s.out === 'trave') { // rebote: sobra para quem estiver mais perto (quase sempre quem defende)
    const hm = s.side === 'h', dX = Math.abs(s.x1 - s.x0) * 105, dY = (s.y1 - s.y0) * 68, dL = Math.hypot(dX, dY) || 1, rL = rand(6, 13), an = Math.atan2(dY / dL + (s.y1 < 0.5 ? 1 : -1) * rand(-0.75, 0.35), dX / dL * 0.8 + 0.2); /* v239: a bola volta no ângulo em que bateu na trave, e quem estiver mais perto corre nela (antes ia direto para um jogador) */
    const tb = { x: clamp(B.x + (hm ? -1 : 1) * Math.cos(an) * rL / 105, 0.02, 0.98), y: clamp(B.y + Math.sin(an) * rL / 68, 0.06, 0.94) };
    const nb = Object.values(S.meta).filter(o => !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], tb) - dist(S.ps[b.id], tb))[0];
    if (nb) { const at = nearest(S, s.side, tb, nb.id), go2 = o => { S.runs[o.id] = { x: tb.x, y: tb.y, until: now + 1100 }; }; go2(nb); if (at && at.sd !== nb.sd && S.ps[at.id]) go2(at);
      S.step = { k: 'fly', x0: B.x, y0: B.y, x1: tb.x, y1: tb.y, t0: now, t1: now + rL / 15 * 1000, cx: 0, cy: 0, h: 0.08, toId: nb.id }; }
    return;
  }
  if (s.src === 'cross' && !s.gkc && s.toId && S.meta[s.toId] && S.meta[s.toId].pos !== 'GOL' && dist(S.ps[s.toId], B) > 0.045) { /* v178: cruzamento que o alvo não alcançou: bola viva na área — o mais perto (de qualquer time) disputa, ninguém recebe a bola do nada */
    const nb = Object.values(S.meta).filter(o => !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], B) - dist(S.ps[b.id], B))[0];
    S.car = null; if (nb) { S.chase = { id: nb.id, until: now + 1600 }; S.poss = nb.sd; } const dtX = Math.max(0.12, (s.t1 - s.t0) / 1000); S.roll = { vx: (s.x1 - s.x0) / dtX * 0.18, vy: (s.y1 - s.y0) / dtX * 0.18 }; S.label = { t: 'sobra', n: '', until: now + 1200 }; return; }
  if (s.toId && S.meta[s.toId] && (((s.pass || s.ft) && dist(S.ps[s.toId], B) > (s.ft ? 0.03 : s.finP ? 0.028 : 0.042)) || (!s.shot && !s.pass && !s.ft && S.meta[s.toId].pos !== 'GOL' && dist(S.ps[s.toId], B) > 0.05))) { /* v210: bola que espirra (carrinho, rebote, disputa) também não gruda em quem está longe: ele corre até ela */ /* v167: passe que chega perto já é dominado */
    S.car = null; S.chase = { id: s.toId, until: now + 1600 }; S.poss = S.meta[s.toId].sd; const dtF = Math.max(0.12, (s.t1 - s.t0) / 1000); S.roll = { vx: (s.x1 - s.x0) / dtF * 0.3, vy: (s.y1 - s.y0) / dtF * 0.3 }; return;
  }
  if (s.toId && S.meta[s.toId]) {
    const rm = S.meta[s.toId], nx = S.queue[0];
    if (s.pass && !s.ft && rm.pos !== 'GOL' && !(nx && (nx.one || nx.k === 'sh'))) {
      const opp = Object.values(S.meta).filter(o => o.sd !== rm.sd && !o.off), pr = Math.min(1, ...opp.map(o => dist(S.ps[o.id], B)));
      const tq = (rm.pc || 62) * 0.5 + (rm.ag || 62) * 0.3 + (rm.cm || 62) * 0.2; // v141: domínio ruim — a bola escapa do pé (é um toque dele, não a bola andando sozinha)
      if (Math.random() < clamp((s.h >= 0.5 ? 0.04 : 0) + (pr < 0.025 ? 0.04 : 0) - (tq - 62) * 0.002, 0, 0.06)) { /* v167: domínio ruim bem mais raro (só bola alta ou marcador colado) */
        const [rx, ry] = tf(rm.home, B.x, B.y), [tx, ty] = tf(rm.home, clamp(rx + rand(0.01, 0.02), 0.02, 0.97), clamp(ry + rand(-0.015, 0.015), 0.02, 0.98));
        S.step = { k: 'fly', x0: B.x, y0: B.y, x1: tx, y1: ty, t0: now, t1: now + 330, cx: 0, cy: 0, h: 0.06, toId: s.toId, ft: 1, m: s.m }; S.car = null; return;
      }
    }
    { const dtF = Math.max(0.15, (s.t1 - s.t0) / 1000), Pr = S.ps[s.toId], ivx = (s.x1 - s.x0) / dtF * 105, ivy = (s.y1 - s.y0) / dtF * 68, cu = s.h >= 0.5 ? 0.18 : 0.3; S.drb = { id: s.toId, vx: ivx * cu - (Pr ? Pr.vx * 105 : 0), vy: ivy * cu - (Pr ? Pr.vy * 68 : 0), t: now - 1000, rel: 1 }; } // v169: domínio amortecido — a bola chega com força e o pé/peito segura (não gruda na hora)
    S.car = s.toId; S.poss = rm.sd; S.trap = { id: s.toId, t0: now, h: s.h || 0, hEnd: s.hEnd || 0, fast: Math.hypot(s.x1 - s.x0, s.y1 - s.y0) / Math.max(0.15, (s.t1 - s.t0) / 1000), head: !!s.head };
    // domínio orientado: o primeiro toque já leva a bola para o espaço (para frente e longe de quem marca)
    if (s.pass && rm.pos !== 'GOL' && !(nx && (nx.one || nx.k === 'sh')) && S.trapOr !== 0 && (() => { const Pq = S.ps[s.toId]; return Object.values(S.meta).some(o => o.sd !== rm.sd && !o.off && dist(S.ps[o.id], Pq) < (0.07 + ((rm.dc || 60) >= 72 ? 0.07 : 0))); })()) { /* v191: com marcador colado sempre; quem decide bem (Decisão 72+) também orienta o 1º toque com marcador a até ~10 m */
      const P = S.ps[s.toId], [px, py] = tf(rm.home, P.x, P.y);
      if (px > 0.25 && px < 0.8) {
        const op = Object.values(S.meta).filter(o => o.sd !== rm.sd && !o.off).sort((a, b) => dist(S.ps[a.id], P) - dist(S.ps[b.id], P))[0];
        let ax = rm.home ? 1 : -1, ay = 0; if (op) { const Q = S.ps[op.id], d = dist(Q, P) || 1; if (d < 0.15) { ax += (P.x - Q.x) / d * 0.9; ay += (P.y - Q.y) / d * 0.9; } }
        const L = Math.hypot(ax, ay) || 1; ax /= L; ay /= L;
        const tx = clamp(P.x + ax * 0.035, 0.03, 0.97), ty = clamp(P.y + ay * 0.035, 0.04, 0.96);
        S.ot = { id: s.toId, until: now + 420, fx: ax, fy: ay }; S.runs[s.toId] = { x: tx, y: ty, until: now + 420 };
        if (op && dist(S.ps[op.id], P) < 0.06 && Math.random() < 0.3) S.label = { t: 'dom_or', n: rm.n, until: now + 900 };
      }
    }
    return;
  }
  S.car = null;
}

// placar que o 2D mostra: o gol só conta depois que a bola entra no desenho
export function shownScore(S, M) {
  if (!S || S.key !== M.h + M.a) return [M.gh, M.ga];
  const now = S.now != null ? S.now : performance.now(); /* v237: BUG — usava o relógio de verdade, mas o gol é marcado no relógio do campo, que para nos replays; depois de uns 10 replays todo gol "vencia" na hora e entrava no placar antes de sair no campo */
  if (!S.doneKeys) S.doneKeys = new Set(M.ev.filter(e => e.t === 'gol').map(goalKey)); // gols que já estavam lá quando o 2D abriu
  holdGoals(S, M, now);
  const all = [S.step, ...(S.queue || []), ...(S.musts || [])], live = k => all.some(x => x && (x.key === k || (x.og2 && x.og2.key === k)));
  if (M.done && S.doneAt == null) S.doneAt = now;
  const over = M.done && (now - S.doneAt > 26000 || (S.step && S.step.k === 'rest')); // jogo encerrado: mostra o resultado de verdade assim que o campo para
  /* v237: enquanto o gol está na fila do campo o placar espera (antes desistia em 45 s e o gol aparecia desenhado depois); se saiu da fila sem ser desenhado, entra em 4 s */
  S.pend = S.pend.filter(p => { if (live(p.key)) p.off = null; else if (p.off == null) p.off = now; if (!over && now - p.at < 120000 && (p.off == null || now - p.off < 4000)) return true;
    S.doneKeys.add(p.key); S.musts = (S.musts || []).filter(x => x.key !== p.key); S.queue = (S.queue || []).filter(x => x.key !== p.key); return false; }); // quem já entrou no placar não é desenhado de novo
  return [M.gh - S.pend.filter(p => p.s === 'h').length, M.ga - S.pend.filter(p => p.s === 'a').length];
}
// v237: tempo do quadro. Aparelho lento: o campo anda o tempo inteiro que passou (antes no máximo 0,05 s por quadro, e abaixo de 20 FPS os jogadores ficavam lentos). Travada maior: o campo espera em vez de pular
export function frameTime(S, now) { const el = Math.max(0, now - S.last), lost = el > 400 ? el - 400 : 0; S.last = now - lost; return { dt: (el - lost) / 1000, lost }; }
export function simRun(S, M, now, dt) { const n = Math.max(1, Math.ceil(dt / 0.034 - 0.01)), h = dt / n; for (let i = 1; i <= n; i++) simStep(S, M, now - (n - i) * h * 1000, h); }
// v237: voltou depois de um tempo fora (outra aba, tela apagada): vai direto para o ao vivo; o que passou entra no placar e não é encenado atrasado. Devolve os gols que passaram
export function skipAway(S, M, now) {
  const late = M.ev.filter(e => e.t === 'gol' && (e.m < M.min || M.done) && !(S.doneKeys && S.doneKeys.has(goalKey(e)))); if (!S.doneKeys) S.doneKeys = new Set(); for (const e of late) S.doneKeys.add(goalKey(e));
  S.pend = (S.pend || []).filter(p => !S.doneKeys.has(p.key)); S.musts = []; S.queue = []; S.step = null; S.cele = null; S.setp = null; S.penRun = null; S.pkm = null; S.restart = null; S.dive = null; S.ko = null; S.chase = null; S.pendCk = null; S.ckOpen = null; S.foulBy = null; S.label = null; S.runs = {};
  const B = S.ball; B.x = clamp(B.x, 0.04, 0.96); B.y = clamp(B.y, 0.06, 0.94); B.z = 0; if (!S.car || !S.meta[S.car] || S.meta[S.car].off) { let b = null, bd = 1e9; for (const o of Object.values(S.meta)) { const q = S.ps[o.id]; if (o.off || !q) continue; const d = Math.hypot((q.x - B.x) * 105, (q.y - B.y) * 68); if (d < bd) { bd = d; b = o; } } if (b) { S.car = b.id; S.poss = b.sd; B.x = S.ps[b.id].x; B.y = S.ps[b.id].y; } }
  S.ck = Math.max(0, M.min - 1); S.ckv = 0; S.shM = M.min; S._ckLo = null; return late;
}
// registra os gols do minuto que acabou de chegar (antes de o desenho mostrar)
export function holdGoals(S, M, now) {
  if (!S.doneKeys) S.doneKeys = new Set();
  for (const e of M.ev) { const k = goalKey(e); if (e.t === 'gol' && !S.doneKeys.has(k) && !S.pend.some(p => p.key === k)) S.pend.push({ key: k, s: e.s, at: now }); }
}
