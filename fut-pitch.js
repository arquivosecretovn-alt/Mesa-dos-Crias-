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

export function newPit(key, now) {
  return { key, ps: {}, meta: {}, ball: { x: 0.5, y: 0.5, z: 0 }, car: null, step: null, queue: [], lastMin: -1, cele: null, crowd: [], last: now, flash: 0, runs: {}, pend: [], poss: 'h', setp: null,
    wob: {}, now, ref: { x: 0.45, y: 0.62, vx: 0, vy: 0, ph: 0, face: 1 } };
}

// ---------- forma do time: onde cada um deveria estar agora ----------
export function layout(S, M) {
  const B = S.ball, car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
  const poss = car ? car.sd : S.step && S.step.k === 'fly' && S.step.toId && S.meta[S.step.toId] ? S.meta[S.step.toId].sd : S.poss;
  const meta = {};
  // linha do último defensor de cada time (no quadro do próprio time), para ninguém ficar impedido
  const lastLine = {};
  for (const [sd, xi, form, cxy, csl] of [['h', M.hx, M.hf, M.hp, M.hsl], ['a', M.ax, M.af, M.ap, M.asl]]) {
    // desenho do técnico (posições livres) quando vier do servidor; senão o da formação
    const home = sd === 'h', P = cxy && cxy.length === 11 ? cxy : XY[form] || XY['4-3-3'], att = poss === sd;
    const [bx, by] = tf(home, B.x, B.y);
    const ko = S.ko && (S.now || 0) < S.ko.until ? S.ko : null;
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
        x = 0.035 + Math.max(0, 0.3 - bx) * 0.05; y = 0.5 + (by - 0.5) * 0.25;
      } else if (att) {
        // com a bola: o time sobe junto com ela, abre o campo e puxa um pouco para o lado da bola; laterais passam do meio quando a bola está lá na frente
        x += (bx - 0.38) * 0.62; y = 0.5 + (y - 0.5) * 1.12 + (by - 0.5) * 0.14;
        if ((pp === 'LD' || pp === 'LE') && bx > 0.5) x += 0.1;
        if (FWD.has(pp)) x = Math.max(x, Math.min(0.86, bx + 0.08));
        if (BACK.has(pp) && !WIDE.has(pp)) x = Math.min(x, 0.55);
      } else {
        // sem a bola: bloco compacto (as linhas ficam ~30% mais juntas), encolhe para o lado da bola e recua
        x = 0.19 + (x - 0.19) * 0.7 + (bx - 0.5) * 0.48 - 0.03; y = 0.5 + (y - 0.5) * 0.74 + (by - 0.5) * 0.3;
        if (BACK.has(pp)) x = Math.max(0.08, Math.min(x, bx - 0.02));
        x = Math.max(0.06, x);
      }
      // ninguém fica em fila perfeita: cada jogador tem um jeito próprio de se posicionar que muda devagar
      const id = p.id, w = S.wob[id] || (S.wob[id] = [Math.random() * 6.3, Math.random() * 6.3, rand(0.6, 1.4)]), t = (S.now || 0) / 1000;
      if (k > 0 && !ko) { x += Math.sin(t * 0.31 * w[2] + w[0]) * 0.018; y += Math.sin(t * 0.23 * w[2] + w[1]) * 0.03; }
      const [fx, fy] = tf(home, clamp(x, 0.02, 0.94), clamp(y, 0.05, 0.95));
      meta[id] = { id, n: p.n, num: p.num, pp, pos: p.pos, sd, home, off: p.off, li: k === 0 ? 0 : BACK.has(pp) ? 1 : FWD.has(pp) ? 3 : 2, hair: S.hairOf(id), bx: fx, by: fy };
      if (!S.ps[id]) S.ps[id] = { x: fx, y: fy, vx: 0, vy: 0, ph: Math.random() * 6 };
    });
    // última linha (o defensor mais recuado, sem o goleiro), no quadro deste time
    const xs = xi.filter((p, k) => p && k > 0 && !p.off && S.ps[p.id]).map(p => tf(home, S.ps[p.id].x, S.ps[p.id].y)[0]);
    lastLine[sd] = xs.length ? Math.min(...xs) : 0.2;
  }
  // impedimento: quem ataca não passa da linha do último defensor (a não ser que a bola já esteja além dela)
  for (const o of Object.values(meta)) {
    if (o.sd !== poss || o.pos === 'GOL' || (S.ko && (S.now || 0) < S.ko.until)) continue;
    const [x, y] = tf(o.home, o.bx, o.by), [bx] = tf(o.home, B.x, B.y);
    const line = Math.max(1 - lastLine[o.sd === 'h' ? 'a' : 'h'], bx) + 0.01;
    if (x > line) { const [fx] = tf(o.home, line, y); o.bx = fx; }
  }
  S.meta = meta;
  return poss;
}

// ---------- escolhe para quem passar ----------
// companheiro livre, de preferência mais à frente e perto da zona que o ataque precisa alcançar
function pickMate(S, fromId, wantX, opts = {}) {
  const me = S.meta[fromId]; if (!me) return null;
  const P = S.ps[fromId], [px] = tf(me.home, P.x, P.y);
  const opp = Object.values(S.meta).filter(o => o.sd !== me.sd && !o.off);
  let best = null, bs = -1e9;
  for (const o of Object.values(S.meta)) {
    if (o.sd !== me.sd || o.id === fromId || o.off || o.pos === 'GOL') continue;
    const Q = S.ps[o.id], d = Math.hypot(Q.x - P.x, Q.y - P.y);
    if (d < 0.06 || d > (opts.long ? 0.66 : 0.38)) continue;
    const [qx] = tf(me.home, Q.x, Q.y), adv = qx - px;
    if (adv < (opts.minAdv != null ? opts.minAdv : -0.12)) continue; // passe para trás só curto (perto do gol: nada para trás)
    const mark = Math.min(...opp.map(x => Math.hypot(S.ps[x.id].x - Q.x, S.ps[x.id].y - Q.y)));
    const sc = -Math.abs(qx - wantX) * 2.2 + adv * 0.8 + Math.min(mark, 0.1) * 4 - d * 0.5 + (opts.fwd && FWD.has(o.pp) ? 0.2 : 0) + Math.random() * 0.15;
    if (sc > bs) { bs = sc; best = o.id; }
  }
  return best;
}
const other = sd => (sd === 'h' ? 'a' : 'h');
// bola saiu: lateral para quem não tocou por último; pela linha de fundo, tiro de meta ou escanteio
function outRestart(S, now) {
  const B = S.ball, T = S.touch || S.poss || 'h';
  S.step = null; S.car = null; S.dive = null; S.runs = {};
  S.queue = S.queue.filter(q => ['atk', 'sh', 'set', 'cross', 'run', 'reset', 'ko', 'xout'].includes(q.k));
  let rs;
  if (B.x >= -0.002 && B.x <= 1.002) rs = { k: 'rs', type: 'lat', side: other(T), x: clamp(B.x, 0.03, 0.97), y: B.y < 0.5 ? 0.004 : 0.996 };
  else { const def = B.x > 1 ? 'a' : 'h'; rs = T === def ? { k: 'rs', type: 'esc', side: other(def), x: B.x > 1 ? 0.995 : 0.005, y: B.y < 0.5 ? 0.012 : 0.988 } : { k: 'rs', type: 'tm', side: def }; }
  S.queue.unshift(rs);
}
const nearest = (S, side, pt, skip) => Object.values(S.meta).filter(o => o.sd === side && !o.off && o.pos !== 'GOL' && o.id !== skip)
  .sort((a, b) => dist(S.ps[a.id], pt) - dist(S.ps[b.id], pt))[0];

// ---------- o minuto vira lances ----------
export function planMinute(S, M, budget) {
  const T = M.ball || { x: 0.5, y: 0.5, side: 0 };
  let shot = M.ev.filter(e => e.m === M.min && SHOTS.includes(e.t)).pop();
  // o 2D só encena lance claro (dentro da área, contra-ataque, bola parada); chute de longe que não entrou fica só no texto
  if (shot && !shot.k && shot.z === 'longe' && shot.t !== 'gol') shot = null;
  const side = shot ? shot.s : T.side === 0 ? 'h' : 'a', home = side === 'h';
  // sobrou lance do minuto anterior: acelera (nunca descarta chute nem gol)
  // fila atrasada (lances que demoram mais que o minuto): joga fora o jogo corrido velho e os chutes velhos que não foram gol,
  // para o próximo gol aparecer na hora certa (gol nunca é descartado)
  {
    const goalM = new Set(S.queue.filter(q => q.key).map(q => q.m));
    S.queue = S.queue.filter(q => (q.keep || q.ob || q.thr || q.long || !['pa', 'dr', 'pick', 'tk', 'clr'].includes(q.k)) && !(q.m != null && q.m < M.min - 1 && !goalM.has(q.m) && q.k !== 'rs' && q.k !== 'pk'));
  }
  for (const s of S.queue) if (!s.keep) s.dur = Math.min(s.dur, s.k === 'reset' ? Math.max(1100, s.dur) : s.k === 'ko' ? 500 : s.k === 'atk' ? 1000 : s.k === 'sh' || s.k === 'set' ? 700 : 220);
  const steps = [];
  const ckEv = M.ev.filter(e => e.m === M.min && e.t === 'ck').pop();
  const cardEv = M.ev.filter(e => e.m === M.min && (e.t === 'amar' || e.t === 'verm')).pop();
  // escanteio aberto no minuto anterior: se o motor não fez dele um cabeceio, a bola é cruzada e a zaga afasta
  let cornerPre = false;
  if (S.ckOpen && S.ckOpen.m < M.min) {
    const sd = S.ckOpen.side; S.ckOpen = null;
    if (!(shot && shot.k === 'esc' && shot.s === sd)) {
      const tg = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== S.car).sort((a, b) => (FWD.has(b.pp) + (b.pos === 'DEF') * 0.6 + Math.random()) - (FWD.has(a.pp) + (a.pos === 'DEF') * 0.6 + Math.random()))[0];
      if (tg) { steps.push({ k: 'cross', toId: tg.id, side: sd, ck: 1 }, { k: 'clr', side: other(sd) }); cornerPre = true; }
    }
  }
  const carSd = S.car && S.meta[S.car] ? S.meta[S.car].sd : null, flying = S.step && S.step.k === 'fly';
  const busy = S.queue.some(s => s.k === 'ko' || s.k === 'gk' || s.k === 'reset');
  if (!busy && !cornerPre) {
    if (!S.car && !flying) steps.push({ k: 'pick', side });
    else if (carSd && carSd !== side) steps.push({ k: 'tk', side });
  }
  const xi = home ? M.hx : M.ax, byName = n => (xi.find(p => p && p.n === n && !p.off) || {}).id;
  const zone = T.side === (home ? 0 : 1) ? clamp(home ? T.x : 1 - T.x, 0.3, 0.86) : rand(0.4, 0.6);
  if (shot && shot.k) {
    // bola parada: o time se arruma, a bola vai para a marca/bandeira/lugar da falta e só então sai o chute
    const lance = M.ev.filter(e => e.m === M.min && e.t === 'lance' && e.k === shot.k).pop();
    const sh = byName(shot.n), tk = shot.k === 'esc' ? byName(lance ? lance.n : shot.as) || sh : sh;
    steps.push({ k: 'set', type: shot.k, side, taker: tk, shooter: sh });
    if (shot.k === 'esc') steps.push({ k: 'cross', toId: sh, side });
    steps.push({ k: 'sh', out: shot.t, side, setp: shot.k, shooter: sh, key: shot.t === 'gol' ? goalKey(shot) : null, ck: ckEv && ckEv.s === side && shot.k !== 'pen' ? 1 : 0 });
  } else if (shot) {
    // jogada que termina em chute: montada na hora, a partir de onde a bola estiver (ver 'atk' no beginStep)
    const sh = byName(shot.n), as = shot.as ? byName(shot.as) : null, z = shot.z || 'area';
    if (sh && z !== 'longe') steps.push({ k: 'run', id: sh, side });
    steps.push({ k: 'atk', side, shooter: sh, as, z, out: shot.t, key: shot.t === 'gol' ? goalKey(shot) : null, ck: ckEv && ckEv.s === side ? 1 : 0 });
  } else {
    const n = zone > 0.62 ? 2 + (Math.random() < 0.5 ? 1 : 0) : 1 + (Math.random() < 0.6 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const want = clamp(zone - (n - 1 - i) * 0.12 + rand(-0.04, 0.04), 0.2, 0.85);
      steps.push({ k: 'pa', side, want, free: 1 });
      if (Math.random() < 0.55) steps.push({ k: 'dr', side, free: 1 });
    }
    // cruzamento cortado para fora (o motor marcou escanteio) ou, de vez em quando, a bola sai pela lateral
    if (ckEv) steps.push({ k: 'xout', side: ckEv.s });
    else if (Math.random() < 0.2) steps.push({ k: 'pa', side, free: 1, ob: 'lat' });
  }
  if (ckEv && shot && (ckEv.s !== side || !['defesa', 'fora'].includes(shot.t))) steps.push({ k: 'xout', side: ckEv.s });
  if (ckEv) S.ckOpen = { side: ckEv.s, m: M.min };
  if (cardEv && !(shot && shot.s === cardEv.s)) { const i = steps.findIndex(x => x.k === 'atk' || x.k === 'set' || x.k === 'xout'); steps.splice(i < 0 ? steps.length : i, 0, { k: 'foul', side: cardEv.s, n: cardEv.n, card: cardEv.t === 'verm' ? 'r' : 'y' }); }
  const W = { pick: 0.5, tk: 0.8, pa: 1, dr: 0.7, run: 0, sh: 1.1, set: 2.2, cross: 1, ko: 0.6, gk: 0.6, atk: 4.2, xout: 0.8, clr: 0.6, foul: 1.4 };
  const tot = steps.reduce((a, s) => a + (W[s.k] || 1), 0) || 1;
  for (const s of steps) { s.m = M.min; s.dur = s.k === 'run' ? 0 : Math.max(200, Math.min(1400, budget * (W[s.k] || 1) / tot)); S.queue.push(s); }
}
export const goalKey = e => `${e.m}|${e.s}|${e.n}`;

// ---------- executa os lances e move todo mundo ----------
export function simStep(S, M, now, dt) {
  const B = S.ball; S.now = now; if (!S.wob) S.wob = {}; if (!S.ref) S.ref = { x: 0.45, y: 0.62, vx: 0, vy: 0, ph: 0, face: 1 };
  if (S.step && now >= S.step.t1) { const s = S.step; S.step = null; endStep(S, s, now); }
  if (!S.step && S.queue.length && !(S.cele && now < S.cele.until - 300)) beginStep(S, S.queue.shift(), now);
  // vigia: jogo rolando, sem lance na fila e a bola parada há mais de 1,8 s (ou o goleiro segurando há 2,5 s) — alguém pega a bola e o jogo segue
  if (!S.still && !S.step && !S.queue.length && !(S.cele && now < S.cele.until) && !(S.ko && now < S.ko.until)) {
    const holder = S.car && S.meta[S.car];
    if (S.idle0 == null) S.idle0 = now;
    const hx = holder ? tf(holder.home, S.ps[holder.id].x, S.ps[holder.id].y)[0] : 0;
    const lim = S.pendCk ? 5000 : holder && holder.pos === 'GOL' ? 2200 : holder && hx > 0.74 ? 700 : 1600;
    if (now - S.idle0 > lim) {
      S.idle0 = null;
      if (S.pendCk && holder) { const sd = holder.sd, tg = Object.values(S.meta).filter(o => o.sd === sd && !o.off && o.pos !== 'GOL' && o.id !== holder.id).sort(() => Math.random() - 0.5)[0]; S.pendCk = null; S.ckOpen = null; if (tg) S.queue.push({ k: 'cross', toId: tg.id, side: sd, dur: 600 }, { k: 'clr', side: other(sd), dur: 450 }); }
      else if (holder && holder.pos !== 'GOL' && hx > 0.74) S.queue.push({ k: 'clr', side: other(holder.sd), dur: 420 }); // na cara do gol sem chute marcado: a zaga chega junto
      else if (holder) S.queue.push({ k: 'pa', side: holder.sd, want: holder.pos === 'GOL' ? 0.5 : 0.45, minAdv: holder.pos === 'GOL' ? 0.15 : -0.2, long: holder.pos === 'GOL' ? 1 : 0, dur: 600 });
      else S.queue.push({ k: 'pick', side: S.poss || 'h', dur: 300 });
    }
  } else S.idle0 = null;
  const st = S.step, poss = layout(S, M);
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
      tgt[o.id] = o.sd === S.cele.side ? [S.cele.x + Math.sin(k * 2.1) * 0.035, S.cele.y + Math.cos(k * 1.7) * 0.045] : tf(o.home, 0.3 + (k % 4) * 0.04, 0.2 + (k % 7) * 0.09);
    }
  } else if (S.pkm) {
    // disputa de pênaltis: os dois times abraçados no meio-campo, o cobrador na marca, o goleiro na linha (gol da direita)
    let ih = 0, ia = 0;
    for (const o of Object.values(S.meta)) {
      if (o.off) continue;
      if (o.id === S.pkm.gk) { const dv = S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until; tgt[o.id] = dv ? [S.dive.x, S.dive.y] : [0.99, 0.5]; if (dv) fast.add(o.id); continue; }
      if (o.id === S.pkm.tk) { tgt[o.id] = S.car === o.id ? [S.ps[o.id].x, S.ps[o.id].y] : [0.868, 0.5]; continue; }
      const j = o.sd === 'h' ? ih++ : ia++;
      tgt[o.id] = o.pos === 'GOL' ? [0.6, o.sd === 'h' ? 0.36 : 0.64] : [o.sd === 'h' ? 0.488 : 0.512, 0.3 + j * 0.04];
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
    // corridas combinadas (o finalizador entra na área)
    for (const [id, r] of Object.entries(S.runs)) { if (now > r.until || !S.meta[id]) { delete S.runs[id]; continue; } if (S.car !== id) { tgt[id] = [r.x, r.y]; fast.add(id); } }
    const ball = car ? S.ps[car.id] : st && st.k === 'fly' ? { x: st.x1, y: st.y1 } : B;
    // marcação: o adversário mais perto encosta (sem atropelar), o segundo fecha a linha de passe
    const att = car ? car.sd : st && st.k === 'fly' && st.toId && S.meta[st.toId] ? S.meta[st.toId].sd : null;
    if (att) {
      const def = Object.values(S.meta).filter(o => o.sd !== att && !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], ball) - dist(S.ps[b.id], ball));
      if (def[0]) { const own = tf(def[0].home, 0, 0.5); const dx = own[0] - ball.x, dy = own[1] - ball.y, d = Math.hypot(dx, dy) || 1; tgt[def[0].id] = [ball.x + dx / d * 0.028, ball.y + dy / d * 0.028]; }
      if (def[1]) tgt[def[1].id] = [(ball.x * 0.55 + S.meta[def[1].id].bx * 0.45), (ball.y * 0.55 + S.meta[def[1].id].by * 0.45)];
    }
    if (st && st.k === 'tk' && st.tk) { tgt[st.tk] = [S.ps[st.vic].x, S.ps[st.vic].y]; fast.add(st.tk); }
    if (st && st.k === 'foul' && S.ps[st.vic]) { tgt[st.fo] = [S.ps[st.vic].x, S.ps[st.vic].y]; fast.add(st.fo); }
    if (S.down && now < S.down.until && S.ps[S.down.id]) tgt[S.down.id] = [S.ps[S.down.id].x, S.ps[S.down.id].y]; // quem sofreu fica no chão um instante
    if (st && st.k === 'fly' && st.toId && S.meta[st.toId]) { tgt[st.toId] = [st.x1, st.y1]; fast.add(st.toId); }
    if (car) {
      if (st && st.k === 'dr') { tgt[car.id] = [st.tx, st.ty]; fast.add(car.id); }
      else if ((S.setp && now < S.setp.until) || S.pendCk || (S.restart && now < S.restart.until)) tgt[car.id] = [S.ps[car.id].x, S.ps[car.id].y];
      else if (car.pos !== 'GOL') { const P = S.ps[car.id], [cx] = tf(car.home, P.x, P.y); tgt[car.id] = cx < 0.7 ? [P.x + (car.home ? 0.012 : -0.012), P.y] : [P.x, P.y + (0.5 - P.y) * 0.01]; } // perto da área ele segura e protege, não entra sozinho
      else tgt[car.id] = [S.ps[car.id].x, S.ps[car.id].y];
    }
    // bola parada: barreira, área cheia no escanteio, todo mundo fora da área no pênalti
    if (S.setp && car && car.sd !== S.setp.side) { S.setp = null; S.pendCk = null; } // a bola já é do outro time: acabou a bola parada
    if (S.setp && now < S.setp.until && S.setp.type !== 'rs') {
      const sp = S.setp, sh = sp.side === 'h';
      let i = 0;
      for (const o of Object.values(S.meta)) {
        if (o.off || o.pos === 'GOL' || o.id === sp.taker || (st && st.k === 'fly' && st.toId === o.id)) continue;
        i++;
        const w = sp.wall.indexOf(o.id), att2 = o.sd === sp.side;
        let p;
        if (sp.type === 'pen') p = [0.78 - (i % 3) * 0.025, 0.24 + ((i * 0.37) % 0.52)];
        else if (sp.type === 'falta' && w >= 0) { tgt[o.id] = [sp.wx, sp.wy + (w - 1.5) * 0.026]; continue; }
        else p = [0.86 + ((i * 0.13) % 0.09) - (att2 ? 0 : 0.012), 0.33 + ((i * 0.29) % 0.34)];
        tgt[o.id] = tf(sh, ...p);
      }
    }
    // goleiro: na linha do gol, acompanha a bola e sai um pouco quando ela chega perto
    for (const o of Object.values(S.meta)) if (o.pos === 'GOL' && S.car !== o.id) {
      const dv = S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until;
      if (dv) { tgt[o.id] = [S.dive.x, S.dive.y]; fast.add(o.id); continue; } // mergulho
      if (st && st.k === 'fly' && st.toId === o.id) continue;
      const [bx, by] = tf(o.home, B.x, B.y);
      let gx = 0.025 + Math.max(0, 0.22 - bx) * 0.18, gy = clamp(0.5 + (by - 0.5) * 0.3, 0.462, 0.538);
      // cara a cara: atacante com a bola na área, o goleiro sai para fechar o ângulo
      if (car && car.sd !== o.sd && bx < 0.18 && Math.abs(by - 0.5) < 0.24) { gx = Math.min(0.085, 0.02 + bx * 0.4); gy = clamp(0.5 + (by - 0.5) * 0.6, 0.43, 0.57); fast.add(o.id); }
      // escanteio (ou bola na bandeirinha) contra ele: em cima da linha, um passo para o primeiro pau
      if ((bx < 0.06 && Math.abs(by - 0.5) > 0.3) || (S.setp && S.setp.type === 'esc' && S.setp.side !== o.sd) || (S.pendCk && S.pendCk.side !== o.sd)) { gx = 0.022; gy = 0.5 + (by < 0.5 ? -0.028 : 0.028); }
      tgt[o.id] = tf(o.home, gx, gy);
    }
  }
  // ---- movimento com aceleração (correm, freiam, ninguém teleporta); companheiros não se sobrepõem
  const list = Object.values(S.meta);
  for (const o of list) {
    const P = S.ps[o.id];
    let [tx, ty] = o.off ? [o.home ? -0.04 : 1.04, P.y] : tgt[o.id];
    if (!o.off && !party) for (const q of list) {
      if (q === o || q.off) continue; const Q = S.ps[q.id], dx = P.x - Q.x, dy = P.y - Q.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < 0.022) { tx += dx / d * (0.022 - d) * 1.5; ty += dy / d * (0.022 - d) * 1.5; }
    }
    const sprint = fast.has(o.id) || S.car === o.id, diving = S.dive && S.dive.id === o.id && now >= S.dive.t0 && now < S.dive.until;
    const mx = diving ? 0.75 : (sprint ? 0.34 : 0.2) * (party ? 1.2 : 1) * (S.setp && now < S.setp.until ? 1.7 : 1) * (S.ko && now < S.ko.until ? 1.8 : 1);
    const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy);
    const want = d < 0.004 ? 0 : Math.min(mx, d * 3.4);
    const ux = d ? dx / d : 0, uy = d ? dy / d : 0;
    P.vx += (ux * want - P.vx) * Math.min(1, dt * 6); P.vy += (uy * want - P.vy) * Math.min(1, dt * 6);
    P.x += P.vx * dt; P.y += P.vy * dt; P.ph += Math.hypot(P.vx, P.vy) * dt * 70;
    if (!o.off) { P.x = clamp(P.x, -0.01, 1.01); P.y = clamp(P.y, 0.01, 0.99); }
    // para onde o corpo está virado: para onde corre; parado, olha para a bola
    const fxv = Math.abs(P.vx) > 0.02 ? Math.sign(P.vx) : Math.sign(B.x - P.x) || (o.home ? 1 : -1);
    P.face = fxv;
  }
  // árbitro: acompanha o lance na diagonal, sem entrar no caminho da bola
  {
    const R = S.ref, dir = poss === 'h' ? 1 : -1;
    const rest = st && st.k === 'rest', tx = S.pkm ? 0.83 : rest ? 0.5 : clamp(B.x - dir * 0.09, 0.08, 0.92), ty = S.pkm ? 0.3 : rest ? (S.restKind === 'fim' ? 0.2 : 0.09) : clamp(B.y + (B.y < 0.5 ? 0.17 : -0.17), 0.1, 0.9);
    const dx = tx - R.x, dy = ty - R.y, d = Math.hypot(dx, dy), want = d < 0.01 ? 0 : Math.min(0.22, d * 2.2);
    R.vx += ((d ? dx / d : 0) * want - R.vx) * Math.min(1, dt * 4); R.vy += ((d ? dy / d : 0) * want - R.vy) * Math.min(1, dt * 4);
    R.x += R.vx * dt; R.y += R.vy * dt; R.ph += Math.hypot(R.vx, R.vy) * dt * 70;
    R.face = Math.abs(R.vx) > 0.02 ? Math.sign(R.vx) : Math.sign(B.x - R.x) || 1;
  }
  // ---- bola: no pé de quem conduz ou voando num passe/chute
  if (st && st.k === 'fly') {
    const u = Math.min(1, (now - st.t0) / (st.t1 - st.t0)), e = st.shot ? u : 1 - (1 - u) * (1 - u);
    const cx = (st.x0 + st.x1) / 2 + st.cx, cy = (st.y0 + st.y1) / 2 + st.cy;
    B.x = (1 - e) * (1 - e) * st.x0 + 2 * (1 - e) * e * cx + e * e * st.x1; B.y = (1 - e) * (1 - e) * st.y0 + 2 * (1 - e) * e * cy + e * e * st.y1;
    B.z = Math.sin(Math.PI * u) * st.h + u * (st.hEnd || 0);
  } else if (car) {
    const P = S.ps[car.id], sp = Math.hypot(P.vx, P.vy), dir = car.home ? 1 : -1;
    const fx = sp > 0.02 ? P.vx / sp : dir, fy = sp > 0.02 ? P.vy / sp : 0;
    const lead = 0.011 + Math.min(0.008, sp * 0.03);
    B.x += (P.x + fx * lead - B.x) * Math.min(1, dt * 16); B.y += (P.y + fy * lead * 1.4 - B.y) * Math.min(1, dt * 16); B.z = 0;
    B.x = clamp(B.x, 0.003, 0.997); B.y = clamp(B.y, 0.003, 0.997); S.touch = car.sd;
  } else if (st && st.k === 'rest') { const tx = S.ref.x + 0.012, ty = S.ref.y; B.x += (tx - B.x) * Math.min(1, dt * 1.2); B.y += (ty - B.y) * Math.min(1, dt * 1.2); B.z = Math.max(0, (B.z || 0) - dt * 1.6); }
  else if (B.z > 0) B.z = Math.max(0, B.z - dt * 1.6); // bola que estufou a rede cai no chão
  S.poss = poss;
  // a bola passou da linha sem ser chute a gol: o árbitro marca lateral, tiro de meta ou escanteio
  const st2 = S.step;
  if (!S.still && !party && !(st2 && (st2.k === 'rest' || (st2.k === 'fly' && (st2.shot || st2.ob || st2.rs)))) && !(S.netHit && now - S.netHit.t < 4500) && !(S.ko && now < S.ko.until)
    && !(S.restart && now < S.restart.until) && !S.queue.some(q => q.k === 'rs' || q.k === 'gk' || q.k === 'reset') && (B.x < -0.002 || B.x > 1.002 || B.y < -0.002 || B.y > 1.002)) outRestart(S, now);
}

function beginStep(S, s, now) {
  const B = S.ball, car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
  const fly = (x1, y1, dur, o = {}) => { S.step = { k: 'fly', x0: B.x, y0: B.y, x1, y1, t0: now, t1: now + dur, cx: o.cx || 0, cy: o.cy || 0, h: o.h || 0, hEnd: o.hEnd || 0, shot: o.shot, toId: o.toId || null, out: o.out, side: o.side, key: o.key, by: o.shot && car ? car.n : null, z0: B.z || 0, ob: o.ob || null, ck: o.ck || 0, rs: o.rs || 0 }; if (car) S.touch = car.sd; S.car = null; };
  const give = (id, dur = 180) => { const P = S.ps[id]; fly(P.x, P.y, dur, { toId: id }); };
  if (s.k === 'run') { // o finalizador ataca a área enquanto a jogada se arma
    const o = S.meta[s.id]; if (!o) return;
    const y = WIDE.has(o.pp) ? (o.pp === 'PD' || o.pp === 'MD' || o.pp === 'LD' ? rand(0.56, 0.68) : rand(0.32, 0.44)) : rand(0.4, 0.6);
    const [x, yy] = tf(o.home, rand(0.8, 0.86), y);
    S.runs[s.id] = { x, y: yy, until: now + 6000 }; return;
  }
  if (s.k === 'reset') { // todo mundo volta para o seu campo e a bola volta para o meio (começo, intervalo e depois de cada gol)
    const d = Math.max(600, s.dur || 1400);
    S.ko = { side: s.side, until: now + d + 2500, snap: !!s.snap }; S.koW = !s.snap; S.car = null; S.runs = {}; S.setp = null; S.dive = null; S.pendCk = null; S.ckOpen = null; S.restart = null;
    if (s.snap) { B.x = 0.5; B.y = 0.5; B.z = 0; S.step = { k: 'wait', t0: now, t1: now + d }; }
    else fly(0.5, 0.5, d, { h: 0.7 });
    return;
  }
  if (s.k === 'ko') { // saída de bola no meio-campo: dois no círculo, apito e toque para trás
    const a = Object.values(S.meta).filter(o => o.sd === s.side && !o.off && o.pos !== 'GOL').sort((x, y) => (FWD.has(y.pp) - FWD.has(x.pp)) || Math.abs(x.by - 0.5) - Math.abs(y.by - 0.5))[0];
    if (!a) return;
    const dir = s.side === 'h' ? 1 : -1, mate = Object.values(S.meta).filter(o => o.sd === s.side && !o.off && o.pos !== 'GOL' && o.id !== a.id).sort((x, y) => dist(S.ps[x.id], { x: 0.5, y: 0.5 }) - dist(S.ps[y.id], { x: 0.5, y: 0.5 }))[0];
    B.x = 0.5; B.y = 0.5; B.z = 0; S.ps[a.id].x = 0.5 - dir * 0.008; S.ps[a.id].y = 0.5; S.ps[a.id].vx = S.ps[a.id].vy = 0; S.car = a.id; S.poss = s.side;
    if (mate) { S.ps[mate.id].x = 0.5 - dir * 0.01; S.ps[mate.id].y = 0.535; S.ps[mate.id].vx = S.ps[mate.id].vy = 0; }
    S.ko = { side: s.side, until: now + 900 }; if (S.koW) { S.kickoff = now; S.koW = false; } // depois de gol o 2D toca o apito
    S.queue.unshift({ k: 'pa', side: s.side, want: 0.3, minAdv: -0.4, dur: 450 });
    S.step = { k: 'wait', t0: now, t1: now + Math.max(350, Math.min(600, s.dur || 450)) }; return;
  }
  if (s.k === 'gk') { // tiro de meta / goleiro com a bola (a bola volta rolando, não aparece do nada)
    const gk = Object.values(S.meta).find(o => o.sd === s.side && o.pos === 'GOL' && !o.off); if (!gk) return;
    const [x, y] = tf(gk.home, 0.05, 0.5); S.ps[gk.id].x = x; S.ps[gk.id].y = y; S.poss = s.side;
    if (Math.hypot(B.x - x, B.y - y) > 0.03) { fly(x, y, 380, { toId: gk.id, h: 0.15, rs: 1 }); S.queue.unshift({ k: 'wait', dur: 250 }, s.tm ? { k: 'gk', side: s.side, tm: 1 } : { k: 'wait', dur: 1 }); return; }
    B.x = x; B.y = y; B.z = 0; S.car = gk.id; S.touch = s.side;
    if (s.tm) { S.label = { t: 'tm', n: '', until: now + 1300 }; S.queue.unshift({ k: 'pa', side: s.side, want: rand(0.45, 0.62), minAdv: 0.18, long: 1, dur: 800 }); }
    S.step = { k: 'wait', t0: now, t1: now + (s.tm ? 700 : 450) }; return;
  }
  if (s.k === 'wait') { S.step = { k: 'wait', t0: now, t1: now + (s.dur || 300) }; return; }
  if (s.k === 'pick') { // bola sem dono: o mais perto do time que vai atacar busca
    const nb = nearest(S, s.side, B); if (nb) give(nb.id, 260); S.poss = s.side; return;
  }
  if (s.k === 'tk') {
    if (!car) { S.queue.unshift({ k: 'pick', side: s.side, dur: 250 }); return; }
    const nb = nearest(S, s.side, S.ps[car.id]);
    if (!nb) return;
    if (dist(S.ps[nb.id], S.ps[car.id]) < 0.13) { S.step = { k: 'tk', tk: nb.id, vic: car.id, t0: now, t1: now + Math.max(350, s.dur) }; return; }
    // longe: o portador tenta o passe e o adversário corta no meio do caminho
    const mate = pickMate(S, car.id, 0.6) || car.id, Q = S.ps[mate];
    const ix = B.x + (Q.x - B.x) * 0.55, iy = B.y + (Q.y - B.y) * 0.55, cut = nearest(S, s.side, { x: ix, y: iy });
    if (cut) { fly(ix, iy, Math.max(300, s.dur), { toId: cut.id }); S.poss = s.side; }
    return;
  }
  if (s.k === 'set') {
    const home = s.side === 'h', tk = s.taker && S.meta[s.taker] ? s.taker : null;
    let x, y;
    if (s.type === 'pen') { x = 0.885; y = 0.5; }
    else if (s.type === 'esc') { const [ux, uy] = tf(home, B.x, B.y); x = 0.995; y = ux > 0.95 && (uy < 0.08 || uy > 0.92) ? (uy < 0.5 ? 0.012 : 0.988) : Math.random() < 0.5 ? 0.012 : 0.988; }
    else { x = rand(0.7, 0.77); y = rand(0.28, 0.72); }
    const [bx, by] = tf(home, x, y);
    const far = Math.hypot(B.x - bx, B.y - by) > 0.04, bx0 = B.x, by0 = B.y;
    const [tpx, tpy] = tf(home, x - 0.018, y + (s.type === 'esc' ? (y < 0.5 ? -0.006 : 0.006) : 0));
    if (tk && !s.ran && Math.hypot(S.ps[tk].x - tpx, S.ps[tk].y - tpy) > 0.06) { // o cobrador vai até a bola, os outros já se arrumam
      const d = Math.hypot(S.ps[tk].x - tpx, S.ps[tk].y - tpy); s.ran = 1; S.pendCk = null;
      S.runs[tk] = { x: tpx, y: tpy, until: now + 3000 };
      const defs0 = Object.values(S.meta).filter(o => o.sd !== s.side && !o.off && o.pos !== 'GOL'), gl0 = tf(home, 1, 0.5), wd0 = Math.hypot(gl0[0] - bx, gl0[1] - by) || 1;
      S.setp = { type: s.type, side: s.side, taker: tk, wall: s.type === 'falta' ? defs0.sort((a, b) => dist(S.ps[a.id], { x: bx, y: by }) - dist(S.ps[b.id], { x: bx, y: by })).slice(0, 4).map(o => o.id) : [], wx: bx + (gl0[0] - bx) * 0.1 / wd0, wy: by + (gl0[1] - by) * 0.1 / wd0, until: now + 6000 };
      S.car = null; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: bx, y1: by, t0: now, t1: now + 420, cx: 0, cy: 0, h: far ? 0.2 : 0, toId: null, rs: 1 };
      S.queue.unshift({ k: 'wait', keep: 1, dur: clamp(d / 0.34 * 1000 - 420, 150, 1100) }, s); return;
    }
    B.x = bx; B.y = by; B.z = 0; S.car = tk; S.poss = s.side; S.pendCk = null;
    if (tk) { const P = S.ps[tk]; P.x = tpx; P.y = tpy; P.vx = P.vy = 0; delete S.runs[tk]; }
    const defs = Object.values(S.meta).filter(o => o.sd !== s.side && !o.off && o.pos !== 'GOL');
    const wall = s.type === 'falta' ? defs.sort((a, b) => dist(S.ps[a.id], B) - dist(S.ps[b.id], B)).slice(0, 4).map(o => o.id) : [];
    const gl = tf(home, 1, 0.5), wd = Math.hypot(gl[0] - bx, gl[1] - by) || 1;
    S.setp = { type: s.type, side: s.side, taker: tk, wall, wx: bx + (gl[0] - bx) * 0.1 / wd, wy: by + (gl[1] - by) * 0.1 / wd, until: now + s.dur + 2600 };
    if (far && tk && !s.ran) { // a bola rola até a marca / bandeirinha / lugar da falta antes da cobrança
      B.x = bx0; B.y = by0; S.car = null; fly(bx, by, 420, { toId: tk, h: 0.2 }); S.queue.unshift({ k: 'wait', dur: Math.max(350, s.dur - 420) }); return;
    }
    S.step = { k: 'wait', t0: now, t1: now + Math.max(700, s.dur) }; return;
  }
  if (s.k === 'cross') { // cruzamento na área e o cabeceio
    const [x1, y1] = tf(s.side === 'h', rand(0.88, 0.92), rand(0.42, 0.58));
    if (s.toId && S.ps[s.toId]) { const P = S.ps[s.toId]; P.x += (x1 - P.x) * 0.6; P.y += (y1 - P.y) * 0.6; }
    if (S.car && S.meta[S.car]) S.touch = S.meta[S.car].sd;
    S.car = null; S.pendCk = null;
    fly(x1, y1, Math.max(450, s.dur), { toId: s.toId, h: 0.9, cy: (B.y < 0.5 ? 1 : -1) * 0.05 }); return;
  }
  if (s.k === 'rs') return restart(S, s, now);
  if (s.k === 'pk') return penKick(S, s, now);
  if (s.k === 'foul') { // quem leva o cartão chega atrasado no portador do outro time
    const vs = other(s.side);
    if (!car || car.sd !== vs) { if (!s.retry) { s.retry = 1; S.queue.unshift(car ? { k: 'tk', side: vs, dur: 300 } : { k: 'pick', side: vs, dur: 250 }, s); } return; }
    const fo = Object.values(S.meta).find(m => m.sd === s.side && !m.off && m.n === s.n) || nearest(S, s.side, S.ps[car.id]);
    if (!fo) return;
    S.step = { k: 'foul', fo: fo.id, vic: car.id, t0: now, t1: now + 650, card: s.card, n: s.n || fo.n }; return;
  }
  if (s.k === 'clr') { // zagueiro chega no portador, toma a bola e manda longe para um companheiro
    if (!car || car.sd === s.side) return;
    const nb = nearest(S, s.side, S.ps[car.id]);
    if (!nb) return;
    S.step = { k: 'tk', tk: nb.id, vic: car.id, t0: now, t1: now + Math.max(300, Math.min(500, s.dur || 400)), clr: 1 }; return;
  }
  // daqui para baixo precisa de alguém com a bola, do time certo
  if (!car || car.sd !== s.side) {
    if (s.k === 'sh' || s.k === 'pa' || s.k === 'dr' || s.k === 'atk' || s.k === 'xout') {
      // a posse ainda não chegou ao time que ataca: resolve primeiro (desarme ou bola sem dono) e tenta de novo
      if (s.retry > 1 && s.k === 'xout') { S.queue.unshift({ k: 'rs', type: 'esc', side: s.side, x: s.side === 'h' ? 0.995 : 0.005, y: Math.random() < 0.5 ? 0.012 : 0.988 }); return; }
      if (s.retry > 1) { if ((s.k === 'sh' || s.k === 'atk') && s.shooter && S.meta[s.shooter]) { give(s.shooter, 200); S.queue.unshift(s); } return; }
      s.retry = (s.retry || 0) + 1;
      S.queue.unshift(car ? { k: 'tk', side: s.side, dur: 350 } : { k: 'pick', side: s.side, dur: 250 }, s);
    }
    return;
  }
  const P = S.ps[car.id], [cx, cy] = tf(car.home, P.x, P.y);
  if (s.k === 'atk') { // monta a jogada do chute a partir de onde a bola está (nunca volta do ataque para o meio-campo)
    const T = Math.max(900, s.dur || 1500), sh = s.shooter && S.meta[s.shooter] && !S.meta[s.shooter].off && S.meta[s.shooter].sd === car.sd ? s.shooter : car.id;
    const as = s.as && s.as !== sh && S.meta[s.as] && !S.meta[s.as].off ? s.as : null, wide = Math.abs(cy - 0.5) > 0.24, seq = [];
    if (s.z === 'contra') {
      if (car.id !== sh) seq.push({ k: 'pa', side: s.side, to: sh, through: 1, dur: T * 0.3 });
      seq.push({ k: 'dr', side: s.side, box: 1, dur: T * 0.35 });
    } else if (s.z === 'longe') {
      if (cx < 0.48) seq.push({ k: 'pa', side: s.side, want: 0.6, minAdv: 0.04, dur: T * 0.3 });
      if (car.id !== sh) seq.push({ k: 'pa', side: s.side, to: sh, dur: T * 0.3 });
    } else {
      if (cx < 0.45) { seq.push({ k: 'pa', side: s.side, want: Math.min(0.64, cx + 0.22), minAdv: 0.06, dur: T * 0.2 }); if (Math.random() < 0.5) seq.push({ k: 'dr', side: s.side, dur: T * 0.12 }); }
      if (as && car.id !== as) seq.push({ k: 'pa', side: s.side, to: as, dur: T * 0.2 });
      if (car.id !== sh || as) seq.push({ k: 'pa', side: s.side, to: sh, cross: wide && cx > 0.7 ? 1 : 0, dur: T * 0.22 });
      seq.push({ k: 'dr', side: s.side, box: 1, dur: T * 0.15 });
    }
    seq.push({ k: 'sh', out: s.out, side: s.side, shooter: sh, key: s.key, z: s.z, ck: s.ck, dur: T * 0.25 });
    for (const q of seq) q.m = s.m;
    S.queue.unshift(...seq); return;
  }
  if (s.k === 'xout') { // cruzamento que a zaga desvia pela linha de fundo: escanteio
    const [x1, y1] = tf(car.home, 1.025, cy < 0.5 ? rand(0.06, 0.3) : rand(0.7, 0.94));
    fly(x1, y1, 560, { h: 0.45, ob: 'esc', side: s.side }); S.label = { t: 'cort', n: '', until: now + 1300 }; return;
  }
  if (s.k === 'pa' && s.ob === 'lat' && cx < 0.8) { // passe espirrado / dividida: sai pela lateral
    const [x1, y1] = tf(car.home, clamp(cx + rand(0.04, 0.16), 0.05, 0.92), cy < 0.5 ? -0.035 : 1.035);
    fly(x1, y1, 520, { h: 0.25, ob: 'lat', side: s.side }); return;
  }
  if (s.k === 'pa') {
    let to = s.to && S.meta[s.to] && S.meta[s.to].sd === car.sd && !S.meta[s.to].off ? s.to : null;
    if (to === car.id) return; // já está com ele
    let want = s.want || 0.6, minAdv = s.minAdv;
    if (s.free) {
      // na cara do gol e o minuto não teve chute: a defesa chega junto e afasta (nada de tocar para trás)
      if (cx > 0.74) { S.queue.unshift({ k: 'clr', side: car.sd === 'h' ? 'a' : 'h', dur: s.dur }); return; }
      want = Math.max(want, cx - 0.05); minAdv = cx > 0.6 ? -0.03 : -0.1;
    }
    if (!to) to = pickMate(S, car.id, want, { fwd: want > 0.7, minAdv, long: s.long });
    if (!to) { s.k = 'dr'; return beginStep(S, s, now); }
    const Q = S.ps[to], lead = s.through ? 0.55 : 0.25, x1 = clamp(Q.x + Q.vx * lead, 0.012, 0.988), y1 = clamp(Q.y + Q.vy * lead, 0.015, 0.985);
    const len = Math.hypot(x1 - B.x, y1 - B.y);
    if (s.through) { const [rx, ry] = tf(car.home, rand(0.8, 0.85), 0.5 + (tf(car.home, Q.x, Q.y)[1] - 0.5) * 0.6); S.runs[to] = { x: rx, y: ry, until: now + 2500 }; }
    fly(x1, y1, clamp(len / (s.long ? 1.1 : 0.9) * 1000, 200, Math.max(s.long ? 700 : 220, s.dur)), { toId: to, h: s.thr ? 0.45 : s.cross ? 0.9 : len > 0.3 ? 0.8 : len > 0.2 ? 0.2 : 0, cy: s.cross ? (cy < 0.5 ? 1 : -1) * 0.04 : (Math.random() - 0.5) * len * 0.1 });
    return;
  }
  if (s.k === 'dr' && s.free && cx > 0.72) { S.queue.unshift({ k: 'clr', side: car.sd === 'h' ? 'a' : 'h', dur: s.dur }); return; }
  if (s.k === 'dr') { // conduz para frente (na área: para o meio, de frente para o gol)
    const tx = s.box ? Math.max(cx + 0.03, rand(0.8, 0.86)) : Math.min(s.free ? 0.76 : 0.9, cx + rand(0.04, 0.08)), ty = s.box ? 0.5 + (cy - 0.5) * 0.55 : clamp(cy + rand(-0.06, 0.06), 0.06, 0.94);
    const [fx, fy] = tf(car.home, tx, ty);
    S.step = { k: 'dr', tx: fx, ty: fy, t0: now, t1: now + Math.max(250, s.dur) }; return;
  }
  if (s.k === 'sh') {
    // nunca se chuta do próprio campo: se ainda está longe, avança antes (de longe: até a entrada da área; senão: para dentro dela)
    const minX = s.z === 'longe' ? 0.6 : 0.66;
    if (cx < minX && !s.setp) { S.queue.unshift({ k: 'dr', side: s.side, box: s.z === 'longe' ? 0 : 1, dur: 500 }, s); return; }
    const home = car.home, curve = (Math.random() < 0.5 ? -1 : 1) * rand(0.015, 0.045);
    const speed = s.setp === 'pen' ? 1.9 : s.z === 'longe' ? 1.8 : 1.6, to = (x, y) => tf(home, x, y);
    const len = Math.hypot(1 - cx, 0.5 - cy), dur = clamp(len / speed * 1000, 240, 720);
    const gk = Object.values(S.meta).find(o => o.sd !== car.sd && o.pos === 'GOL' && !o.off);
    const corner = () => (Math.random() < 0.5 ? rand(0.455, 0.474) : rand(0.526, 0.545));
    const dive = (ty, late, miss) => { if (!gk) return; const [dx, dy] = to(0.992, clamp(ty + miss, 0.44, 0.56)); S.dive = { id: gk.id, x: dx, y: dy, t0: now + dur * late, until: now + dur + 700 }; };
    if (s.out === 'gol' || s.out === 'anul') {
      // no cantinho, rasteiro ou no alto; o goleiro pula, mas não chega
      const ty = corner(), hi = Math.random() < 0.4, [x, y] = to(1.012, ty);
      dive(ty, 0.45, (ty < 0.5 ? 1 : -1) * rand(0.012, 0.025));
      fly(x, y, dur, { cy: curve, h: hi ? 0.18 : 0.1, hEnd: hi ? rand(0.2, 0.3) : rand(0, 0.05), shot: 1, out: s.out, side: s.side, key: s.out === 'gol' ? s.key : null });
    } else if (s.out === 'defesa') {
      // o goleiro voa e pega (ou espalma)
      const ty = Math.random() < 0.55 ? corner() : rand(0.47, 0.53), [x, y] = to(0.992, ty);
      if (gk) dive(ty, 0.15, 0);
      fly(x, y, dur, { cy: curve, h: 0.14, hEnd: rand(0.02, 0.22), shot: 1, toId: gk ? gk.id : null, out: 'defesa', side: s.side, ck: s.ck });
    } else if (s.out === 'trave') {
      const [x, y] = to(0.998, Math.random() < 0.5 ? 0.447 : 0.553);
      dive(0.5, 0.4, 0);
      fly(x, y, dur, { cy: curve, h: 0.15, hEnd: rand(0.05, 0.3), shot: 1, out: 'trave', side: s.side });
    } else {
      // para fora: ao lado da trave ou por cima do travessão
      const over = Math.random() < 0.45, [x, y] = to(1.03, over ? rand(0.46, 0.54) : Math.random() < 0.5 ? rand(0.39, 0.435) : rand(0.565, 0.61));
      fly(x, y, dur, { cy: curve * 1.3, h: over ? 0.3 : 0.15, hEnd: over ? rand(0.42, 0.6) : rand(0, 0.15), shot: 1, out: 'fora', side: s.side, ck: s.ck });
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
    S.car = null; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: 0.885, y1: 0.5, t0: now, t1: now + 420, cx: 0, cy: 0, h: 0.15, toId: null, rs: 1 };
    S.queue.unshift({ k: 'wait', keep: 1, dur: s.first ? 1900 : 1000 }, Object.assign({}, s, { ph: 1 })); return;
  }
  const P = S.ps[tk.id]; P.x = 0.872; P.y = 0.5; P.vx = P.vy = 0; B.x = 0.885; B.y = 0.5; B.z = 0; S.touch = sd;
  const corner = () => (Math.random() < 0.5 ? rand(0.455, 0.474) : rand(0.526, 0.545));
  const dur = 380, dive = (y, late) => { if (gk) S.dive = { id: gk.id, x: 0.99, y: clamp(y, 0.44, 0.56), t0: now + dur * late, until: now + dur + 800 }; };
  let x, y, h = 0.1, hEnd = 0, toId = null;
  if (s.r === 'gol') { y = corner(); x = 1.012; dive(Math.random() < 0.65 ? (y < 0.5 ? 0.54 : 0.46) : y + (y < 0.5 ? 0.02 : -0.02), 0.3); hEnd = Math.random() < 0.35 ? rand(0.2, 0.3) : rand(0, 0.06); }
  else if (s.r === 'defesa') { y = Math.random() < 0.7 ? corner() : rand(0.48, 0.52); x = 0.99; dive(y, 0.1); toId = gk ? gk.id : null; hEnd = rand(0.02, 0.2); }
  else if (s.r === 'trave') { y = Math.random() < 0.5 ? 0.447 : 0.553; x = 0.998; dive(0.5, 0.4); hEnd = rand(0.05, 0.3); }
  else { const over = Math.random() < 0.5; y = over ? rand(0.46, 0.54) : Math.random() < 0.5 ? rand(0.4, 0.435) : rand(0.565, 0.6); x = 1.03; h = over ? 0.3 : 0.12; hEnd = over ? rand(0.45, 0.6) : rand(0, 0.1); dive(0.5 + (Math.random() - 0.5) * 0.1, 0.35); }
  S.step = { k: 'fly', x0: B.x, y0: B.y, x1: x, y1: y, t0: now, t1: now + dur, cx: 0, cy: (Math.random() - 0.5) * 0.02, h, hEnd, shot: 0, toId, pk: s.r, side: sd, by: tk.n, z0: 0 };
  S.car = null; S.lastShot = { side: sd, out: s.r, t: now };
}

// lateral / tiro de meta / escanteio: a bola volta para o lugar, o cobrador vai até ela e só então o jogo segue
function restart(S, s, now) {
  const B = S.ball, home = s.side === 'h';
  if (!s.ph) {
    let tk, px, py, bx, by;
    if (s.type === 'tm') { const gk = Object.values(S.meta).find(o => o.sd === s.side && o.pos === 'GOL' && !o.off); if (!gk) return; [bx, by] = tf(home, 0.055, 0.5 + rand(-0.07, 0.07)); tk = gk.id; px = bx + (home ? -0.012 : 0.012); py = by; }
    else if (s.type === 'esc') { bx = s.x; by = s.y; const nb = Object.values(S.meta).filter(o => o.sd === s.side && !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], { x: bx, y: by }) - (WIDE.has(a.pp) ? 0.15 : 0) - dist(S.ps[b.id], { x: bx, y: by }) + (WIDE.has(b.pp) ? 0.15 : 0))[0]; tk = nb && nb.id; px = bx + (bx > 0.5 ? -0.01 : 0.01); py = by + (by < 0.5 ? -0.005 : 0.005); }
    else { bx = s.x; by = s.y; const nb = nearest(S, s.side, { x: bx, y: by }); tk = nb && nb.id; px = bx; py = by < 0.5 ? 0.01 : 0.99; }
    if (!tk) return;
    const d = Math.hypot(S.ps[tk].x - px, S.ps[tk].y - py), wait = clamp(d / 0.32 * 1000, 550, 1700);
    S.runs[tk] = { x: px, y: py, until: now + wait + 800 };
    S.setp = s.type === 'esc' ? { type: 'esc', side: s.side, taker: tk, wall: [], until: now + wait + 9000 } : { type: 'rs', side: s.side, taker: tk, wall: [], until: now + wait + 600 };
    S.restart = { type: s.type, side: s.side, until: now + wait + 900 };
    if (s.type !== 'esc') S.label = { t: s.type, n: '', until: now + wait + 700 };
    S.car = null; S.dive = null;
    S.step = { k: 'fly', x0: B.x, y0: B.y, x1: bx, y1: by, t0: now, t1: now + Math.min(wait, 650), cx: 0, cy: 0, h: 0.22, toId: null, rs: 1 };
    S.queue.unshift({ k: 'wait', keep: 1, dur: Math.max(60, wait - 650) }, Object.assign({}, s, { ph: 1, tk, px, py, bx, by }));
    return;
  }
  const P = S.ps[s.tk]; if (!P || !S.meta[s.tk] || S.meta[s.tk].off) return;
  P.x = s.px; P.y = s.py; P.vx = P.vy = 0; B.x = s.bx; B.y = s.by; B.z = 0; S.car = s.tk; S.poss = s.side; S.touch = s.side; delete S.runs[s.tk];
  if (s.type === 'esc') { S.pendCk = { side: s.side, at: now }; S.step = { k: 'wait', t0: now, t1: now + 500 }; return; }
  S.setp = null;
  if (s.type === 'tm') S.queue.unshift({ k: 'pa', side: s.side, want: rand(0.45, 0.62), minAdv: 0.18, long: 1, dur: 800 });
  else S.queue.unshift({ k: 'pa', side: s.side, want: tf(home, s.bx, s.by)[0] + 0.02, minAdv: -0.25, thr: 1, dur: 520 });
  S.step = { k: 'wait', t0: now, t1: now + 380 };
}

function endStep(S, s, now) {
  const B = S.ball;
  if (s.k === 'foul') { // apito, cartão e cobrança rápida de quem sofreu a falta
    S.whistle = now; S.down = { id: s.vic, until: now + 1300 }; S.car = s.vic; S.poss = S.meta[s.vic] ? S.meta[s.vic].sd : S.poss;
    S.label = { t: s.card === 'r' ? 'card_r' : 'card_y', n: s.n || '', until: now + 2000 };
    S.restart = { type: 'falta', side: S.poss, until: now + 1700 };
    S.queue.unshift({ k: 'wait', keep: 1, dur: 1500 }, { k: 'pa', side: S.poss, want: 0.5, minAdv: -0.2, keep: 1, dur: 500 }); return;
  }
  if (s.shot) { S.setp = null; S.label = { t: s.out, n: s.by || '', until: now + (s.out === 'gol' ? 2800 : s.out === 'anul' ? 3200 : 1800) }; }
  if (s.k === 'tk') {
    const P = S.ps[s.tk], o = S.meta[s.tk];
    if (s.clr && o) { // afasta: chutão para um companheiro lá na frente
      const mate = Object.values(S.meta).filter(q => q.sd === o.sd && !q.off && q.pos !== 'GOL' && q.id !== o.id).map(q => [q, tf(o.home, S.ps[q.id].x, S.ps[q.id].y)[0]]).filter(([, x]) => x > 0.38).sort((a, b) => Math.abs(a[1] - 0.55) - Math.abs(b[1] - 0.55))[0];
      S.setp = null; S.pendCk = null;
      if (mate) { const Q = S.ps[mate[0].id]; S.step = { k: 'fly', x0: P.x, y0: P.y, x1: Q.x, y1: Q.y, t0: now, t1: now + 650, cx: 0, cy: (Math.random() - 0.5) * 0.06, h: 1.1, toId: mate[0].id }; B.x = P.x; B.y = P.y; S.car = null; S.poss = o.sd; S.touch = o.sd; S.label = { t: 'afast', n: '', until: now + 900 }; return; }
    }
    S.step = { k: 'fly', x0: B.x, y0: B.y, x1: P.x, y1: P.y, t0: now, t1: now + 140, cx: 0, cy: 0, h: 0, toId: s.tk }; S.car = null; S.poss = o ? o.sd : S.poss; return;
  }
  if (s.k !== 'fly') return;
  if (s.pk) { // cobrança feita: rede balança no gol, goleiro com a bola na defesa, a bola fica lá até a próxima
    B.x = s.x1; B.y = s.y1; B.z = s.pk === 'gol' ? s.hEnd || 0 : 0; S.car = s.pk === 'defesa' && s.toId ? s.toId : null;
    if (s.pk === 'gol') { S.netHit = { side: 'h', y: s.y1, z: s.hEnd || 0, t: now }; S.flash = now + 500; }
    if (s.pk === 'trave') S.step = { k: 'fly', x0: B.x, y0: B.y, x1: 0.93, y1: s.y1 < 0.5 ? 0.3 : 0.7, t0: now, t1: now + 380, cx: 0, cy: 0, h: 0.2, toId: null, rs: 1 };
    S.pkDone = (S.pkDone || 0) + 1;
    S.label = { t: 'pk_' + s.pk, n: s.by || '', until: now + 1700 }; S.queue.unshift({ k: 'wait', keep: 1, dur: 500 }); return;
  }
  B.x = s.x1; B.y = s.y1; B.z = s.out === 'gol' ? (s.hEnd || 0) : 0;
  if (s.ob) { S.car = null; if (s.ob === 'esc') S.queue.unshift({ k: 'rs', type: 'esc', side: s.side, x: s.side === 'h' ? 0.995 : 0.005, y: B.y < 0.5 ? 0.012 : 0.988 }); else outRestart(S, now); return; }
  if (s.out === 'gol') {
    S.car = null; S.flash = now + 900; S.runs = {};
    if (s.key) { S.pend = S.pend.filter(p => p.key !== s.key); (S.doneKeys || (S.doneKeys = new Set())).add(s.key); (S.staged || (S.staged = new Set())).add(s.key); }
    S.cele = { side: s.side, until: now + 2800, x: s.side === 'h' ? 0.95 : 0.05, y: Math.random() < 0.5 ? 0.07 : 0.93, by: s.by };
    S.netHit = { side: s.side, y: s.y1, z: s.hEnd || 0, t: now };
    // depois do gol: comemoração, todo mundo volta para o seu campo e quem sofreu dá a saída no meio-campo
    const back = s.side === 'h' ? 'a' : 'h';
    S.queue = [{ k: 'reset', side: back, dur: 1500 }, { k: 'ko', side: back, dur: 450 }].concat(S.queue.filter(q => q.k === 'atk' || q.k === 'sh' || q.k === 'set' || q.k === 'cross' || q.k === 'run'));
    return;
  }
  if (s.out) S.runs = {};
  // bola na rede, mas o VAR anula: a rede balança, todo mundo para, e o goleiro recomeça o jogo
  if (s.out === 'anul') { S.netHit = { side: s.side, y: s.y1, z: s.hEnd || 0, t: now }; S.car = null; B.z = s.hEnd || 0; S.queue.unshift({ k: 'wait', dur: 1800 }, { k: 'gk', side: s.side === 'h' ? 'a' : 'h' }); return; }
  if (s.out === 'fora' && s.ck) { S.car = null; S.label = { t: 'desv', n: '', until: now + 1500 }; S.queue.unshift({ k: 'wait', dur: 250 }, { k: 'rs', type: 'esc', side: s.side, x: s.side === 'h' ? 0.995 : 0.005, y: B.y < 0.5 ? 0.012 : 0.988 }); return; }
  if (s.out === 'fora') { S.car = null; S.queue.unshift({ k: 'wait', dur: 300 }, { k: 'gk', side: s.side === 'h' ? 'a' : 'h', tm: 1 }); return; }
  if (s.out === 'defesa' && s.ck && s.toId && S.meta[s.toId]) { // o goleiro espalma pela linha de fundo
    const [x1, y1] = tf(s.side === 'h', 1.025, B.y < 0.5 === (s.side === 'h') ? rand(0.12, 0.3) : rand(0.7, 0.88));
    S.car = null; S.label = { t: 'esp', n: '', until: now + 1500 };
    S.step = { k: 'fly', x0: B.x, y0: B.y, x1, y1, t0: now, t1: now + 420, cx: 0, cy: 0, h: 0.35, toId: null, ob: 'esc', side: s.side }; return;
  }
  if (s.out === 'trave') { // rebote: sobra para quem estiver mais perto (quase sempre quem defende)
    const nb = Object.values(S.meta).filter(o => !o.off && o.pos !== 'GOL').sort((a, b) => dist(S.ps[a.id], B) - dist(S.ps[b.id], B))[0];
    if (nb) { const P = S.ps[nb.id]; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: P.x, y1: P.y, t0: now, t1: now + 320, cx: 0, cy: 0, h: 0.1, toId: nb.id }; }
    return;
  }
  if (s.toId && S.meta[s.toId]) { S.car = s.toId; S.poss = S.meta[s.toId].sd; return; }
  S.car = null;
}

// placar que o 2D mostra: o gol só conta depois que a bola entra no desenho
export function shownScore(S, M) {
  if (!S || S.key !== M.h + M.a) return [M.gh, M.ga];
  const now = performance.now();
  if (!S.doneKeys) S.doneKeys = new Set(M.ev.filter(e => e.t === 'gol').map(goalKey)); // gols que já estavam lá quando o 2D abriu
  if (!M.done) holdGoals(S, M, now);
  for (const p of S.pend) if (now - p.at >= 9000) S.doneKeys.add(p.key);
  S.pend = S.pend.filter(p => now - p.at < 9000);
  return [M.gh - S.pend.filter(p => p.s === 'h').length, M.ga - S.pend.filter(p => p.s === 'a').length];
}
// registra os gols do minuto que acabou de chegar (antes de o desenho mostrar)
export function holdGoals(S, M, now) {
  if (!S.doneKeys) S.doneKeys = new Set();
  for (const e of M.ev) { const k = goalKey(e); if (e.t === 'gol' && !S.doneKeys.has(k) && !S.pend.some(p => p.key === k)) S.pend.push({ key: k, s: e.s, at: now }); }
}
