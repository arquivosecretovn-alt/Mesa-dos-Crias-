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
function shape(xy, ballX, att, tw) { // tw (v167, 4d): { w: largura, l: altura da linha }
  const fx = xy.slice(1).map(q => q[0]), minX = Math.min(...fx), span = Math.max(0.2, Math.max(...fx) - minX);
  return xy.map((q, k) => {
    if (k === 0) return [0.04, 0.5];
    if (att) { const base = clamp(ballX - 0.32, 0.12, 0.55); let x = clamp(base + (q[0] - minX) / span * 0.46, 0.05, 0.9); if (q[0] > 0.55) x = Math.max(x, Math.min(0.88, ballX + 0.1)); else if (q[0] > 0.38) x = Math.max(x, Math.min(0.8, ballX - 0.02)); return [x, 0.5 + (q[1] - 0.5) * 1.12 * (tw ? tw.w : 1)]; } // atacantes sempre à frente da bola, meias perto dela
    const base = clamp(ballX - 0.24 + (tw ? tw.l : 0), 0.08, 0.5); return [clamp(base + (q[0] - minX) / span * 0.31, 0.04, 0.8), 0.5 + (q[1] - 0.5) * 0.75 * (tw ? tw.w : 1)];
  });
}

/**
 * Monta a jogada do minuto que acabou de ser jogado.
 * W: mundo; M: partida (já com o minuto jogado); E: funções do motor (A16, clubXY, ppOf).
 */
function buildPlay(W, M, E, team, run) {
  if (run === undefined) run = runPlay(W, M, E, team, null);
  if (!run) return null;
  return finishPlay(W, M, E, team, run);
}

/**
 * v166 (4c): a parte de bola rolando da jogada, ANTES de o motor decidir o chute. Vai até a zona do minuto
 * (onde o motor disse que a bola chega) ou é perdida no caminho. Devolve o que o motor precisa: se perdeu,
 * quem terminou com a bola (end), quem deu o último passe (prev) e a qualidade da chegada (q: espaço, ângulo,
 * quem está com a bola). O motor usa q para a chance de chute e end/prev para quem chuta e dá a assistência.
 */
function runPlay(W, M, E, team, zoneIn, cont) {
  const R = rng(hashStr(M.h + M.a + (W.season || 0)) ^ Math.imul(M.min + 1, 2654435761));
  const home = team === 'h', club = W.clubs[home ? M.h : M.a], oclub = W.clubs[home ? M.a : M.h];
  const off = new Set(M.off || []);
  const XI = (home ? M.hx : M.ax), OXI = (home ? M.ax : M.hx);
  const mine = XI.map((id, k) => ({ id, k })).filter(o => !off.has(o.id));
  const opp = OXI.map((id, k) => ({ id, k })).filter(o => !off.has(o.id));
  if (mine.length < 7 || opp.length < 7) return null;
  const xyM = E.clubXY(club), xyO = E.clubXY(oclub), T = club.tactic || {};
  const _a = new Map(), A = id => { let v = _a.get(id); if (!v) { v = E.A16(W.players[id]); _a.set(id, v); } return v; }; // v238: na mesma jogada os atributos não mudam
  // o que o motor decidiu neste minuto para este time: chute (quem, de quem veio, que tipo) e até onde a bola chegou
  const evs = zoneIn == null ? (M.ev || []).filter(e => e.m === M.min && e.s === team) : [];
  const shot = evs.find(e => SHOTS.has(e.t) && !e.k) || null; // (modo antigo, 4a/4b) bola parada fica para a cena de bola parada
  const zone = zoneIn != null ? clamp(zoneIn, 0.3, 0.95) : clamp(home ? (M.ball ? M.ball.x : 0.6) : 1 - (M.ball ? M.ball.x : 0.4), 0.3, 0.95);
  // estilo: posse troca mais passes curtos, direto lança mais, contra-ataque é vertical
  const sty = T.style || 'equilibrado', pas = T.pass || 'misto';
  const patience = (sty === 'posse' || pas === 'curto' ? 1.35 : sty === 'contra' || pas === 'direto' ? 0.6 : 1) * (T.tempo === 'lento' ? 1.2 : T.tempo === 'rapido' ? 0.82 : 1);
  // v167 (4d): a tática muda a jogada — largura do time, altura/pressão do rival, tamanho do passe, instruções individuais e marcação no craque
  const OT = oclub.tactic || {}, PI = T.pi || {};
  const twM = { w: T.width === 'aberto' ? 1.18 : T.width === 'fechado' ? 0.86 : 1, l: 0 };
  const twO = { w: OT.width === 'aberto' ? 1.05 : OT.width === 'fechado' ? 0.95 : 1, l: OT.line === 'alta' ? 0.06 : OT.line === 'baixa' ? -0.06 : 0 };
  const oPress = OT.press ? 0.16 : 0.06; // pressão alta: o rival encurta na bola
  const maxD = pas === 'direto' ? 52 : pas === 'curto' ? 34 : 42;
  const starM = OT.mk === 'sim' && M.star ? M.star[team] : null; // o rival gruda no nosso craque
  const seq = [], oPb = opp.map(o => (A(o.id).pos - 60) * 0.035);
  // começa com quem recupera/recebe lá atrás (zagueiro, lateral ou volante)
  const backs = mine.filter(o => ['ZAG', 'LD', 'LE', 'VOL', 'MC'].includes(E.ppOf(W.players[o.id])));
  let holder = (backs.length ? backs : mine)[Math.floor(R() * (backs.length || mine.length))];
  // v172: decisões pelas habilidades — inteligência coletiva (Decisão + Posicionamento), confiança no jogo, pressão do fim
  const avgOf = (L, k) => L.reduce((a, o) => a + A(o.id)[k], 0) / Math.max(1, L.length);
  const iqO = (avgOf(opp, 'dec') + avgOf(opp, 'pos')) / 2, CONF = M.conf || {}, cf = id => clamp(CONF[id] || 0, -2, 3);
  const late = M.min >= 80 && Math.abs((M.gh || 0) - (M.ga || 0)) <= 1; // fim de jogo apertado: compostura pesa mais
  const gkM = mine.find(o => W.players[o.id].pos === 'GOL'), gkO = opp.find(o => W.players[o.id].pos === 'GOL');
  let bx = clamp(0.22 + R() * 0.18, 0.15, zone - 0.05), by = 0.25 + R() * 0.5, lost = false, passes = 0, prev = null, drN = 0;
  // v168: continuidade — começa de onde a bola ficou no minuto passado (roubada = contra-ataque com o rival desarrumado)
  let ctr = false, zoneT = zone;
  if (cont) { const who = cont.p && mine.find(o => o.id === cont.p);
    if (cont.lost) { ctr = true; bx = clamp(1 - cont.x, 0.08, 0.85); by = clamp(1 - cont.y, 0.05, 0.95); if (who) holder = who; zoneT = Math.min(0.92, Math.max(zone, bx + 0.14)); }
    else { bx = clamp(cont.x - 0.08, 0.15, 0.8); by = clamp(cont.y, 0.08, 0.92); if (who) holder = who; zoneT = Math.min(0.92, Math.max(zone, bx + 0.08)); } }
  // goleiro começa a jogada (~20% sem continuidade): Jogo com os pés bom sai curto com o zagueiro; ruim dá chutão para frente
  let gkStart = null; if (!cont && !shot && gkM && R() < 0.2) { const ga = A(gkM.id); gkStart = { id: gkM.id, long: ga.pes < 58 || (T.gkd === 'longa') ? 1 : T.gkd === 'curta' ? 0 : ga.pes < 66 && R() < 0.5 ? 1 : 0, pes: ga.pes }; }
  const STR = id => (E.STR5 ? E.STR5(W.players[id]) : { sk: 3, wf: 3 }), FIT = id => (W.players[id].fit != null ? W.players[id].fit : 100);
  const touched = new Map(); // quem já tocou nesta jogada (a bola não fica indo e voltando entre os mesmos dois)
  const goalTarget = shot ? Math.max(zone, 0.8) : zoneT;
  if (gkStart) { // v172: saída do goleiro
    const fw = mine.filter(o => ['CA', 'SA', 'PD', 'PE'].includes(E.ppOf(W.players[o.id]))), zg = mine.filter(o => ['ZAG', 'LD', 'LE', 'VOL'].includes(E.ppOf(W.players[o.id])));
    const to = (gkStart.long ? fw : zg)[Math.floor(R() * Math.max(1, (gkStart.long ? fw : zg).length))];
    if (to) { const okL = R() < clamp(0.42 + (gkStart.pes - 60) * 0.006 + (A(to.id).cab - 60) * 0.003, 0.25, 0.7), ok = !gkStart.long || okL, tx = gkStart.long ? 0.58 : 0.18, ty = gkStart.long ? 0.3 + R() * 0.4 : (R() < 0.5 ? 0.25 : 0.75);
      seq.push({ k: 'pa', p: gkStart.id, to: to.id, x: tx, y: +ty.toFixed(3), ok: ok ? 1 : 0, lg: gkStart.long, gk: 1 }); passes++;
      if (!ok) { const cut = opp.reduce((a2, o) => (!a2 || A(o.id).cab > A(a2.id).cab) && W.players[o.id].pos === 'DEF' ? o : a2, null) || opp[0]; seq.push({ k: 'in', p: cut.id, x: tx, y: +ty.toFixed(3) }); lost = true; }
      else { holder = to; bx = tx; by = ty; } } }
  for (let step = 0; step < 16 && !lost; step++) {
    const pos = shape(xyM, bx, true, twM), opos = shape(xyO, 1 - bx, ctr && step < 3, twO).map(q => [1 - q[0] + (bx - (1 - q[0])) * oPress, 1 - q[1] + (by - (1 - q[1])) * oPress]); // no contra-ataque o rival ainda está lá na frente
    const near = (x, y) => Math.min(...opp.map(o => Math.hypot((opos[o.k][0] - x) * 105, (opos[o.k][1] - y) * 68)));
    // chegou onde o motor disse: finaliza (com quem o motor escolheu) ou a jogada morre ali
    if (bx >= goalTarget - 0.04 || (step >= (ctr ? 1 : 3) && !shot && bx >= zoneT - 0.03)) break;
    const hA = A(holder.id), press = near(bx, by);
    // v168: da ponta, no último terço, cruza na área (instrução de cruzamento e largura pesam); a zaga pode cortar
    if (!shot && bx > 0.68 && Math.abs(by - 0.5) > 0.26 && R() < 0.3 * (T.width === 'aberto' ? 1.3 : T.width === 'fechado' ? 0.7 : 1) * (T.cruz && T.cruz !== 'misto' ? 1.2 : 1) * clamp(hA.cru / 65, 0.7, 1.3)) {
      const box = mine.filter(o => o.id !== holder.id && W.players[o.id].pos !== 'GOL' && pos[o.k][0] > 0.72).sort((a, b) => A(b.id).cab - A(a.id).cab);
      if (box.length) { const tg = box[0], low = T.cruz === 'rasteiro' || (T.cruz !== 'alto' && R() < 0.35), cy = 0.5 + (R() - 0.5) * 0.18;
        const okP = clamp(0.42 + (hA.cru - 62) * 0.006 + (low ? 0.04 : (A(tg.id).cab - 62) * 0.004) - (!low && gkO ? (A(gkO.id).sai - 60) * 0.004 : 0), 0.2, 0.75), ok = R() < okP; // v172: goleiro com boa Saída do gol pega o cruzamento alto
        seq.push({ k: 'cr', p: holder.id, to: tg.id, x: 0.9, y: +cy.toFixed(3), ok: ok ? 1 : 0, low: low ? 1 : 0 }); passes++;
        if (!ok) { const cut = opp.reduce((a, o) => { const d = Math.hypot((opos[o.k][0] - 0.88) * 105, (opos[o.k][1] - cy) * 68); return !a || d < a.d ? { o, d } : a; }, null); seq.push({ k: 'in', p: cut.o.id, x: 0.88, y: +cy.toFixed(3) }); lost = true; }
        else { prev = holder; holder = tg; bx = 0.9; by = cy; }
        break; } }
    // escolhe: passe para o melhor companheiro (avança, está livre, linha limpa) ou conduz
    let best = null, bs = -1e9;
    for (const o of mine) {
      if (o.id === holder.id || W.players[o.id].pos === 'GOL') continue;
      const [qx, qy] = pos[o.k], d = Math.hypot((qx - bx) * 105, (qy - by) * 68); if (d < 5 || d > maxD * clamp(0.62 + (hA.vis - 50) / 80, 0.7, 1.15)) continue; // v172: Visão — quem vê pouco só enxerga o passe perto
      const adv = qx - bx, mk = Math.min(near(qx, qy), o.id === starM ? 1.8 : 99);
      let lane = 99; for (let qi = 0; qi < opp.length; qi++) { const [ox, oy] = opos[opp[qi].k], pb = oPb[qi]; for (let t = 0.25; t <= 0.8; t += 0.18) lane = Math.min(lane, Math.hypot((bx + (qx - bx) * t - ox) * 105, (by + (qy - by) * t - oy) * 68) - pb); } // v172: Posicionamento — o bem posicionado fecha a linha de passe
      const back = prev && o.id === prev.id ? (press < 3 && step > 0 ? 0.6 : 2.2) : 0, rep = Math.max(0, (touched.get(o.id) || 0) - 1) * 0.5, backP = adv < -0.06 && press > 4 ? 0.5 + (-adv) * 2 : 0;
      const sc = -back - rep - backP + clamp(adv, -0.12, 0.25) * (3.2 / (shot ? patience * 0.7 : ctr ? patience * 0.55 : patience)) + Math.min(mk, 8) * 0.08 + Math.min(lane, 5) * 0.12 - (lane < 2 ? 1.2 : 0) - Math.abs(d - 18) * 0.02 + (hA.vis - 60) * 0.004 * Math.max(0, adv) * 10 + R() * 0.25 * clamp(1.6 - hA.dec / 80, 0.55, 1.4) // v172: Decisão — escolhe com menos 'chute' quem decide bem
        - (hA.dec < 60 ? Math.max(0, 3 - mk) * 0.12 : 0) // Decisão baixa: às vezes toca no marcado
        - (hA.vis < 60 && adv > 0.15 && lane < 4 ? 0.35 : 0) + (hA.vis >= 75 && adv > 0.12 && lane >= 2 && lane < 6 ? 0.3 : 0) // Visão: a enfiada entre zagueiros é de quem enxerga
        + (cf(holder.id) > 0 ? clamp(adv, 0, 0.2) * cf(holder.id) * 0.6 : cf(holder.id) < 0 ? -Math.max(0, adv) * 1.2 + Math.min(mk, 8) * 0.03 : 0) // confiança: arrisca mais / esconde-se
        + (['LD', 'LE'].includes(E.ppOf(W.players[o.id])) && Math.abs(qy - 0.5) > 0.3 && adv > 0.05 ? (A(o.id).res + A(o.id).cru - 120) * 0.008 : 0) // lateral que apoia é procurado na ponta
        + (pas === 'direto' && d > 28 && adv > 0.1 ? 0.55 : 0) - (pas === 'curto' && d > 24 ? (d - 24) * 0.06 : 0) // tamanho do passe
        + (T.width === 'aberto' && Math.abs(qy - 0.5) > 0.3 ? 0.26 : T.width === 'fechado' && Math.abs(qy - 0.5) < 0.2 ? 0.2 : 0) // jogar pelas pontas ou por dentro
        + (PI[o.id] === 'prof' && adv > 0.08 ? 0.45 : 0) + (PI[o.id] === 'recuado' && adv < 0 ? 0.25 : 0) + (PI[holder.id] === 'pass' ? clamp(adv, 0, 0.2) * 2 : 0); // instruções individuais
      if (sc > bs) { bs = sc; best = { o, qx, qy, d, lane, mk, adv }; }
    }
    const hS = STR(holder.id), hF = FIT(holder.id), drib = (hS.sk - 3) * 0.035 + (hA.dri - 60) / 140 + (press > 8 ? 0.1 : -0.12) + (sty === 'contra' ? 0.05 : 0) - drN * 0.15 + (PI[holder.id] === 'pass' ? -0.08 : 0) + (T.tempo === 'lento' ? -0.03 : 0)
      + (['MEI', 'MC'].includes(E.ppOf(W.players[holder.id])) && hA.vis > 70 ? -(hA.vis - 70) * 0.004 : 0) + cf(holder.id) * 0.03 + (hA.dec < 55 ? 0.05 : 0); // v172: armador toca, driblador encara, confiante arrisca, quem decide mal prende
    if (!best || R() < clamp(drib, 0.02, 0.3)) { drN++;
      // conduz: avança uns metros; quem marca pode tirar (drible × desarme)
      const mk = opp.reduce((a, o) => { const d = Math.hypot((opos[o.k][0] - bx) * 105, (opos[o.k][1] - by) * 68); return !a || d < a.d ? { o, d } : a; }, null);
      const pLose = mk && mk.d < 4 ? clamp(0.18 + (A(mk.o.id).des - hA.dri) / 250 - (hS.sk - 3) * 0.03 + Math.max(0, 75 - hF) * 0.004 - Math.max(0, 75 - FIT(mk.o.id)) * 0.004, 0.04, 0.4) : 0.03; // v168: estrelas de drible e cansaço dos dois
      const nx = clamp(bx + 0.04 + R() * 0.06, 0, 0.95), ny = clamp(by + (R() - 0.5) * 0.12, 0.05, 0.95);
      const fail = R() < pLose && !shot;
      seq.push({ k: 'dr', p: holder.id, x: +nx.toFixed(3), y: +ny.toFixed(3), ok: fail ? 0 : 1 });
      if (fail && !shot) { seq.push({ k: 'tk', p: mk.o.id, x: +nx.toFixed(3), y: +ny.toFixed(3) }); lost = true; break; }
      bx = nx; by = ny; continue;
    }
    drN = 0;
    // passe: chance de dar certo pela técnica (curto/longo), visão, pressão em cima de quem passa e linha do passe
    const longP = best.d > 30, tech = longP ? hA.psl * 0.75 + hA.vis * 0.25 : hA.psc * 0.8 + hA.cmp * 0.2;
    const pOk = clamp(0.9 + (tech - 65) * 0.0045 - (press < 3 ? 0.08 : press < 6 ? 0.03 : 0) - best.d * 0.0025 - (best.lane < 2 ? 0.12 : 0) - (best.mk < 2.5 ? 0.06 : 0) + (pas === 'curto' || sty === 'posse' ? 0.035 : 0) - (R() < 0.22 ? (3 - hS.wf) * 0.025 : 0) - Math.max(0, 75 - hF) * 0.003
      - (press < 3 ? Math.max(0, 66 - hA.cmp) * 0.003 : 0) - (late ? Math.max(0, 68 - hA.cmp) * 0.002 : 0) // v172: Compostura sob pressão e no fim apertado
      + (best.adv > 0.15 && best.d > 22 ? clamp((A(best.o.id).vel - (() => { let v = 60, dm = 99; for (const q of opp) { const [ox, oy] = opos[q.k], dd2 = Math.hypot((ox - best.qx) * 105, (oy - best.qy) * 68); if (dd2 < dm) { dm = dd2; v = A(q.id).vel; } } return v; })()) * 0.004, -0.1, 0.1) : 0) // bola nas costas: velocidade do atacante × do zagueiro
      - (iqO - 62) * 0.0012, 0.45, 0.98); // time rival inteligente lê melhor o passe // posse: passe mais seguro; v168: perna ruim e cansaço
    const ok = R() < pOk || !!shot; // minuto com chute: a jogada chega lá (o motor já decidiu)
    passes++;
    seq.push({ k: 'pa', p: holder.id, to: best.o.id, x: +best.qx.toFixed(3), y: +best.qy.toFixed(3), ok: ok ? 1 : 0, lg: longP ? 1 : 0 });
    if (!ok && !shot) { // passe interceptado: quem estava mais perto do caminho fica com a bola
      const cut = opp.reduce((a, o) => { const d = Math.hypot((opos[o.k][0] - (bx + best.qx) / 2) * 105, (opos[o.k][1] - (by + best.qy) / 2) * 68); return !a || d < a.d ? { o, d } : a; }, null);
      seq.push({ k: 'in', p: cut.o.id, x: +((bx + best.qx) / 2).toFixed(3), y: +((by + best.qy) / 2).toFixed(3) }); lost = true; break;
    }
    touched.set(holder.id, (touched.get(holder.id) || 0) + 1); prev = holder; holder = best.o; bx = best.qx; by = best.qy;
  }
  // qualidade da chegada: espaço de quem terminou com a bola, quanto a jogada avançou e o perfil de quem está com ela
  let q = 0;
  if (!lost) {
    const opos = shape(xyO, 1 - bx, false, twO).map(z => [1 - z[0], 1 - z[1]]);
    const sp = Math.min(...opp.map(o => Math.hypot((opos[o.k][0] - bx) * 105, (opos[o.k][1] - by) * 68)));
    const hA = A(holder.id), brk = seq.filter(e => e.k === 'pa' && e.ok).length;
    q = clamp(0.62 + Math.min(sp, 9) * 0.045 + (bx - 0.6) * 0.8 - Math.abs(by - 0.5) * 0.25 + ((hA.vis + hA.dri) / 2 - 62) * 0.004 + Math.min(brk, 6) * 0.015, 0.35, 1.6);
  }
  const prevId = [...seq].reverse().find(e => (e.k === 'pa' || e.k === 'cr') && e.to === holder.id && e.ok);
  return { ctr, seq, lost, end: lost ? null : holder.id, prev: prevId ? prevId.p : null, q, bx, by, holder, passes, shot, mine, R };
}

function finishPlay(W, M, E, team, run) {
  const home = team === 'h', seq = run.seq, lost = run.lost, R = run.R, mine = run.mine;
  let { holder, bx, by, passes } = run;
  // chute de bola rolando decidido pelo motor neste minuto (na 4c ele já sabe que a jogada chegou)
  const shot = run.shot || (M.ev || []).find(e => e.m === M.min && e.s === team && SHOTS.has(e.t) && !e.k) || null;
  const n0 = seq.length;
  if (shot && !lost) {
    // fecha a jogada como o motor decidiu: o último passe sai de quem deu a assistência (ou de quem estava com a bola) para quem finaliza
    const sc = mine.find(o => o.id === shot.p) || holder, asRaw = shot.as || shot.pa, asId = asRaw && mine.find(o => o.id === asRaw) ? asRaw : null, wing = shot.og === 'cruz'; // v168: o passe vem de quem o motor diz (cruzamento sai da ponta)
    const fz = shot.z === 'longe' ? 0.74 : shot.z === 'contra' ? 0.84 : 0.88, fy = 0.5 + (R() - 0.5) * (shot.z === 'longe' ? 0.3 : 0.22);
    const wy = shot.sd === 'e' ? 0.12 : shot.sd === 'd' ? 0.88 : by;
    if (asId && asId !== holder.id) { seq.push({ k: 'pa', p: holder.id, to: asId, x: wing ? 0.8 : +clamp(bx + 0.05, 0, 0.85).toFixed(3), y: wing ? wy : +clamp(by, 0.1, 0.9).toFixed(3), ok: 1 }); passes++; holder = mine.find(o => o.id === asId); }
    if (sc.id !== holder.id) { seq.push({ k: shot.cr || wing ? 'cr' : 'pa', p: holder.id, to: sc.id, x: fz, y: +fy.toFixed(3), ok: 1, last: 1 }); passes++; }
    seq.push({ k: 'sh', p: sc.id, x: fz, y: +fy.toFixed(3), out: shot.t });
    { const lp = [...seq].reverse().find(e => (e.k === 'pa' || e.k === 'cr') && e.to === sc.id && e.ok); const ST = M.st; if (lp && ST) { const pp = ST.pp || (ST.pp = {}), q = pp[lp.p] || (pp[lp.p] = [0, 0, 0]); q[4] = (q[4] || 0) + 1; } } // v167 (4e): passe decisivo
    { const X = M.st && M.st.x, t = home ? 0 : 1, pp = M.st && (M.st.pp || (M.st.pp = {})); if (X && run.mine === mine) for (const e of seq.slice(n0)) if (e.k === 'pa' || e.k === 'cr') { X.pa[t]++; X.pc[t]++; const q = pp[e.p] || (pp[e.p] = [0, 0, 0]); q[0]++; q[1]++; } } // os passes que fecham a jogada também contam
  }
  // números para medir (só leitura; nada disso mexe no jogo ainda)
  const S = M.pst || (M.pst = { pa: [0, 0], ok: [0, 0], dr: [0, 0], lost: [0, 0], seq: [0, 0], toq: [0, 0], fin3: [0, 0], shot: [0, 0], shotOk: [0, 0] }), t = home ? 0 : 1;
  for (const e of seq) { if (e.k === 'pa' || e.k === 'cr') { S.pa[t]++; if (e.ok) S.ok[t]++; } else if (e.k === 'dr') S.dr[t]++; }
  S.seq[t]++; S.toq[t] += seq.filter(e => e.k !== 'tk' && e.k !== 'in').length; if (lost) S.lost[t]++;
  if (seq.some(e => (e.k === 'pa' || e.k === 'dr') && e.ok && e.x >= 0.67)) S.fin3[t]++;
  if (shot) { S.shot[t]++; if (seq.length && seq[seq.length - 1].k === 'sh' && seq[seq.length - 1].p === shot.p) S.shotOk[t]++; }
  return { m: M.min, s: team, seq };
}

// v168: bola parada também vira jogada (escanteio, falta cruzada, falta ensaiada, direta, pênalti) — conta o passe e o passe decisivo
function setPlay(W, M, team) {
  const ev = M.ev || [], lc = [...ev].reverse().find(e => e.m === M.min && e.s === team && e.t === 'lance');
  const sh = [...ev].reverse().find(e => e.m === M.min && e.s === team && SHOTS.has(e.t) && e.k);
  if (!lc || !sh) return null;
  const seq = [], k = sh.k, rt = lc.rt, tk = lc.p;
  if (k === 'esc') seq.push({ k: 'ck', p: tk, to: sh.p, x: 0.99, y: 0.02, ok: 1, low: rt === 'curto' ? 1 : 0 });
  else if (k === 'falta' && rt === 'cruzada') seq.push({ k: 'fk', p: tk, to: sh.p, x: 0.75, y: 0.3, ok: 1 });
  else if (k === 'falta' && rt === 'ensaiada') seq.push({ k: 'fk', p: tk, to: sh.p, x: 0.75, y: 0.5, ok: 1, low: 1 });
  if (seq.length && tk !== sh.p) { const ST = M.st, X = ST && ST.x, t = team === 'h' ? 0 : 1; if (X) { X.pa[t]++; X.pc[t]++; const pp = ST.pp || (ST.pp = {}), q = pp[tk] || (pp[tk] = [0, 0, 0]); q[0]++; q[1]++; q[4] = (q[4] || 0) + 1; } }
  seq.push({ k: 'sh', p: sh.p, x: k === 'pen' ? 0.885 : 0.9, y: 0.5, out: sh.t, sp: k, hd: k === 'esc' || rt === 'cruzada' ? 1 : 0 });
  return { m: M.min, s: team, sp: k, seq };
}

module.exports = { buildPlay, runPlay, finishPlay, setPlay };
