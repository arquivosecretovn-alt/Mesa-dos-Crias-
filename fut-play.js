// Modo Treinador · v163 (etapa 4a do "motor passe a passo"): monta a jogada de cada minuto, toque a toque.
// Por enquanto roda EM PARALELO: usa um sorteio próprio (não mexe no Math.random do motor), não muda placar,
// chutes nem notas. Só guarda a sequência em M.play (o último minuto) e números em M.pst para medir.
// Na etapa 4b o 2D/3D passa a encenar exatamente esta sequência; na 4c o motor passa a decidir por ela.
//
// Coordenadas no "quadro do time": x 0..1 do próprio gol até o gol do adversário, y 0..1 na largura.
'use strict';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SHOTS = new Set(['gol', 'defesa', 'fora', 'trave', 'anul']);

// sorteio próprio por partida e minuto (xorshift): a jogada é sempre a mesma para o mesmo minuto
function rng(seed) { let s = (seed >>> 0) || 0x9e3779b9; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hashStr = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// onde cada um está agora: a forma do time (desenho da tática) sobe/desce com a bola; quem defende fica compacto
function shape(xy, ballX, att) {
  const fx = xy.slice(1).map(q => q[0]), minX = Math.min(...fx), span = Math.max(0.2, Math.max(...fx) - minX);
  return xy.map((q, k) => {
    if (k === 0) return [0.04, 0.5];
    if (att) { const base = clamp(ballX - 0.32, 0.12, 0.55); let x = clamp(base + (q[0] - minX) / span * 0.46, 0.05, 0.9); if (q[0] > 0.55) x = Math.max(x, Math.min(0.88, ballX + 0.1)); else if (q[0] > 0.38) x = Math.max(x, Math.min(0.8, ballX - 0.02)); return [x, 0.5 + (q[1] - 0.5) * 1.12]; } // atacantes sempre à frente da bola, meias perto dela
    const base = clamp(ballX - 0.24, 0.08, 0.45); return [clamp(base + (q[0] - minX) / span * 0.31, 0.04, 0.8), 0.5 + (q[1] - 0.5) * 0.75];
  });
}

/**
 * Monta a jogada do minuto que acabou de ser jogado.
 * W: mundo; M: partida (já com o minuto jogado); E: funções do motor (A16, clubXY, ppOf).
 */
function buildPlay(W, M, E, team) {
  const R = rng(hashStr(M.h + M.a + (W.season || 0)) ^ Math.imul(M.min + 1, 2654435761));
  const home = team === 'h', club = W.clubs[home ? M.h : M.a], oclub = W.clubs[home ? M.a : M.h];
  const off = new Set(M.off || []);
  const XI = (home ? M.hx : M.ax), OXI = (home ? M.ax : M.hx);
  const mine = XI.map((id, k) => ({ id, k })).filter(o => !off.has(o.id));
  const opp = OXI.map((id, k) => ({ id, k })).filter(o => !off.has(o.id));
  if (mine.length < 7 || opp.length < 7) return null;
  const xyM = E.clubXY(club), xyO = E.clubXY(oclub), T = club.tactic || {};
  const A = id => E.A16(W.players[id]);
  // o que o motor decidiu neste minuto para este time: chute (quem, de quem veio, que tipo) e até onde a bola chegou
  const evs = (M.ev || []).filter(e => e.m === M.min && e.s === team);
  const shot = evs.find(e => SHOTS.has(e.t) && !e.k) || null; // bola parada (pênalti/falta/escanteio) fica para a cena de bola parada
  const zone = clamp(home ? (M.ball ? M.ball.x : 0.6) : 1 - (M.ball ? M.ball.x : 0.4), 0.3, 0.95);
  // estilo: posse troca mais passes curtos, direto lança mais, contra-ataque é vertical
  const sty = T.style || 'equilibrado', pas = T.pass || 'misto';
  const patience = sty === 'posse' || pas === 'curto' ? 1.35 : sty === 'contra' || pas === 'direto' ? 0.6 : 1;
  const seq = [];
  // começa com quem recupera/recebe lá atrás (zagueiro, lateral ou volante)
  const backs = mine.filter(o => ['ZAG', 'LD', 'LE', 'VOL', 'MC'].includes(E.ppOf(W.players[o.id])));
  let holder = (backs.length ? backs : mine)[Math.floor(R() * (backs.length || mine.length))];
  let bx = clamp(0.22 + R() * 0.18, 0.15, zone - 0.05), by = 0.25 + R() * 0.5, lost = false, passes = 0, prev = null, drN = 0;
  const touched = new Map(); // quem já tocou nesta jogada (a bola não fica indo e voltando entre os mesmos dois)
  const goalTarget = shot ? Math.max(zone, 0.8) : zone;
  for (let step = 0; step < 16; step++) {
    const pos = shape(xyM, bx, true), opos = shape(xyO, 1 - bx, false).map(q => [1 - q[0], 1 - q[1]]);
    const near = (x, y) => Math.min(...opp.map(o => Math.hypot((opos[o.k][0] - x) * 105, (opos[o.k][1] - y) * 68)));
    // chegou onde o motor disse: finaliza (com quem o motor escolheu) ou a jogada morre ali
    if (bx >= goalTarget - 0.04 || (step >= 3 && !shot && bx >= zone - 0.03)) break;
    const hA = A(holder.id), press = near(bx, by);
    // escolhe: passe para o melhor companheiro (avança, está livre, linha limpa) ou conduz
    let best = null, bs = -1e9;
    for (const o of mine) {
      if (o.id === holder.id || W.players[o.id].pos === 'GOL') continue;
      const [qx, qy] = pos[o.k], d = Math.hypot((qx - bx) * 105, (qy - by) * 68); if (d < 5 || d > 40) continue;
      const adv = qx - bx, mk = near(qx, qy);
      let lane = 99; for (const q of opp) { const [ox, oy] = opos[q.k]; for (let t = 0.25; t <= 0.8; t += 0.18) lane = Math.min(lane, Math.hypot((bx + (qx - bx) * t - ox) * 105, (by + (qy - by) * t - oy) * 68)); }
      const back = prev && o.id === prev.id ? (press < 3 && step > 0 ? 0.6 : 2.2) : 0, rep = Math.max(0, (touched.get(o.id) || 0) - 1) * 0.5, backP = adv < -0.06 && press > 4 ? 0.5 + (-adv) * 2 : 0;
      const sc = -back - rep - backP + clamp(adv, -0.12, 0.25) * (3.2 / (shot ? patience * 0.7 : patience)) + Math.min(mk, 8) * 0.08 + Math.min(lane, 5) * 0.12 - (lane < 2 ? 1.2 : 0) - Math.abs(d - 18) * 0.02 + (hA.vis - 60) * 0.004 * Math.max(0, adv) * 10 + R() * 0.25;
      if (sc > bs) { bs = sc; best = { o, qx, qy, d, lane, mk }; }
    }
    const drib = (hA.dri - 60) / 140 + (press > 8 ? 0.1 : -0.12) + (sty === 'contra' ? 0.05 : 0) - drN * 0.15;
    if (!best || R() < clamp(drib, 0.02, 0.3)) { drN++;
      // conduz: avança uns metros; quem marca pode tirar (drible × desarme)
      const mk = opp.reduce((a, o) => { const d = Math.hypot((opos[o.k][0] - bx) * 105, (opos[o.k][1] - by) * 68); return !a || d < a.d ? { o, d } : a; }, null);
      const pLose = mk && mk.d < 4 ? clamp(0.18 + (A(mk.o.id).des - hA.dri) / 250, 0.05, 0.35) : 0.03;
      const nx = clamp(bx + 0.04 + R() * 0.06, 0, 0.95), ny = clamp(by + (R() - 0.5) * 0.12, 0.05, 0.95);
      const fail = R() < pLose && !shot;
      seq.push({ k: 'dr', p: holder.id, x: +nx.toFixed(3), y: +ny.toFixed(3), ok: fail ? 0 : 1 });
      if (fail && !shot) { seq.push({ k: 'tk', p: mk.o.id, x: +nx.toFixed(3), y: +ny.toFixed(3) }); lost = true; break; }
      bx = nx; by = ny; continue;
    }
    drN = 0;
    // passe: chance de dar certo pela técnica (curto/longo), visão, pressão em cima de quem passa e linha do passe
    const longP = best.d > 30, tech = longP ? hA.psl * 0.75 + hA.vis * 0.25 : hA.psc * 0.8 + hA.cmp * 0.2;
    const pOk = clamp(0.9 + (tech - 65) * 0.0045 - (press < 3 ? 0.08 : press < 6 ? 0.03 : 0) - best.d * 0.0025 - (best.lane < 2 ? 0.12 : 0) - (best.mk < 2.5 ? 0.06 : 0), 0.45, 0.98);
    const ok = R() < pOk || !!shot; // minuto com chute: a jogada chega lá (o motor já decidiu)
    passes++;
    seq.push({ k: 'pa', p: holder.id, to: best.o.id, x: +best.qx.toFixed(3), y: +best.qy.toFixed(3), ok: ok ? 1 : 0, lg: longP ? 1 : 0 });
    if (!ok && !shot) { // passe interceptado: quem estava mais perto do caminho fica com a bola
      const cut = opp.reduce((a, o) => { const d = Math.hypot((opos[o.k][0] - (bx + best.qx) / 2) * 105, (opos[o.k][1] - (by + best.qy) / 2) * 68); return !a || d < a.d ? { o, d } : a; }, null);
      seq.push({ k: 'in', p: cut.o.id, x: +((bx + best.qx) / 2).toFixed(3), y: +((by + best.qy) / 2).toFixed(3) }); lost = true; break;
    }
    touched.set(holder.id, (touched.get(holder.id) || 0) + 1); prev = holder; holder = best.o; bx = best.qx; by = best.qy;
  }
  if (shot && !lost) {
    // fecha a jogada como o motor decidiu: o último passe sai de quem deu a assistência (ou de quem estava com a bola) para quem finaliza
    const sc = mine.find(o => o.id === shot.p) || holder, asId = shot.as && mine.find(o => o.id === shot.as) ? shot.as : null;
    const fz = shot.z === 'longe' ? 0.74 : shot.z === 'contra' ? 0.84 : 0.88, fy = 0.5 + (R() - 0.5) * (shot.z === 'longe' ? 0.3 : 0.22);
    if (asId && asId !== holder.id) { seq.push({ k: 'pa', p: holder.id, to: asId, x: +clamp(bx + 0.05, 0, 0.85).toFixed(3), y: +clamp(by, 0.1, 0.9).toFixed(3), ok: 1 }); passes++; holder = mine.find(o => o.id === asId); }
    if (sc.id !== holder.id) { seq.push({ k: shot.cr ? 'cr' : 'pa', p: holder.id, to: sc.id, x: fz, y: +fy.toFixed(3), ok: 1, last: 1 }); passes++; }
    seq.push({ k: 'sh', p: sc.id, x: fz, y: +fy.toFixed(3), out: shot.t });
  }
  // números para medir (só leitura; nada disso mexe no jogo ainda)
  const S = M.pst || (M.pst = { pa: [0, 0], ok: [0, 0], dr: [0, 0], lost: [0, 0], seq: [0, 0], toq: [0, 0], fin3: [0, 0], shot: [0, 0], shotOk: [0, 0] }), t = home ? 0 : 1;
  for (const e of seq) { if (e.k === 'pa' || e.k === 'cr') { S.pa[t]++; if (e.ok) S.ok[t]++; } else if (e.k === 'dr') S.dr[t]++; }
  S.seq[t]++; S.toq[t] += seq.filter(e => e.k !== 'tk' && e.k !== 'in').length; if (lost) S.lost[t]++;
  if (seq.some(e => (e.k === 'pa' || e.k === 'dr') && e.ok && e.x >= 0.67)) S.fin3[t]++;
  if (shot) { S.shot[t]++; if (seq.length && seq[seq.length - 1].k === 'sh' && seq[seq.length - 1].p === shot.p) S.shotOk[t]++; }
  return { m: M.min, s: team, seq };
}

module.exports = { buildPlay };
