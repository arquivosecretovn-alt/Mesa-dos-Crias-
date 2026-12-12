// Modo Treinador: prêmios individuais.
// Por torneio (cada liga, copa nacional e copa continental): craque (melhor jogador), artilheiro, garçom (assistências),
// revelação (ligas, até 21 anos) e seleção do campeonato (4-3-3). Do ano (todas as competições somadas): melhor jogador
// do ano (pódio), artilheiro do ano, garçom do ano e seleção do ano.
// Puro: recebe o mundo e devolve os prêmios; serve tanto para a corrida ao vivo quanto para o fim da temporada.

// vagas da seleção (4-3-3) e quem pode ocupar cada uma, em ordem de preferência
const XI = [
  ['GOL', ['GOL']],
  ['LD', ['LD', 'MD'], 'DEF'], ['ZAG', ['ZAG'], 'DEF'], ['ZAG', ['ZAG'], 'DEF'], ['LE', ['LE', 'ME'], 'DEF'],
  ['VOL', ['VOL', 'MC'], 'MEI'], ['MC', ['MC', 'MEI', 'VOL'], 'MEI'], ['MEI', ['MEI', 'MC', 'SA'], 'MEI'],
  ['PD', ['PD', 'MD', 'SA'], 'ATA'], ['CA', ['CA', 'SA'], 'ATA'], ['PE', ['PE', 'ME', 'SA'], 'ATA']
];
// títulos ajudam no prêmio do ano (como na vida real)
const TITLE_BONUS = { league: 0.12, ucl: 0.16, lib: 0.14, uel: 0.07, sul: 0.06, dom: 0.05, cwc: 0.14, ic: 0.05, uecl: 0.04 };

const avg = s => (s[0] ? s[3] / s[0] : 0);
// nota do torneio: média + um pouco por gol/assistência por jogo
const score = s => avg(s) + ((s[1] + 0.5 * s[2]) / Math.max(1, s[0])) * 0.3;

function pickXI(cands, sc) {
  const used = new Set(), out = [];
  for (const [slot, pps, grp] of XI) {
    let p = cands.filter(c => !used.has(c.p.id) && pps.includes(c.p.pp)).sort((a, b) => sc(b) - sc(a))[0];
    if (!p) p = cands.filter(c => !used.has(c.p.id) && (grp ? c.p.pos === grp : c.p.pos === 'GOL')).sort((a, b) => sc(b) - sc(a))[0];
    if (!p) continue;
    used.add(p.p.id); out.push({ slot, ...ref(p.p, Math.round(sc(p) * 100) / 100) });
  }
  return out;
}
const ref = (p, v) => ({ id: p.id, n: p.n, cl: p.cl, pp: p.pp, v });

// prêmios de um torneio a partir de [jogador, [jogos, gols, assist., soma das notas]]
function compAwards(list, opts = {}) {
  const played = list.filter(c => c.s[0] > 0);
  if (!played.length) return null;
  const maxA = Math.max(...played.map(c => c.s[0]));
  const minA = Math.max(opts.min || 1, Math.ceil(maxA * (opts.frac || 0.5)));
  const elig = played.filter(c => c.s[0] >= minA);
  const sc = c => score(c.s) + (opts.champ && c.p.cl === opts.champ ? 0.08 : 0);
  const best = elig.slice().sort((a, b) => sc(b) - sc(a))[0];
  const top = played.slice().sort((a, b) => b.s[1] - a.s[1] || b.s[2] - a.s[2] || a.s[0] - b.s[0])[0];
  const ast = played.slice().sort((a, b) => b.s[2] - a.s[2] || b.s[1] - a.s[1] || a.s[0] - b.s[0])[0];
  const young = elig.filter(c => c.p.age <= 21).sort((a, b) => sc(b) - sc(a))[0];
  return {
    best: best ? ref(best.p, Math.round(avg(best.s) * 100) / 100) : null,
    top: top && top.s[1] ? { ...ref(top.p, top.s[1]), a: top.s[2], j: top.s[0] } : null,
    ast: ast && ast.s[2] ? { ...ref(ast.p, ast.s[2]), g: ast.s[1], j: ast.s[0] } : null,
    rev: opts.rev && young ? ref(young.p, Math.round(avg(young.s) * 100) / 100) : null,
    xi: pickXI(elig, sc),
    j: maxA
  };
}

// h: { leagues: {lg: nome}, cups: {key: nome}, domOf: {lg: key}, champs: {key: clubId}, leagueChamp: {lg: clubId} }
function computeAwards(W, h) {
  const ps = Object.values(W.players).filter(p => p.cl && W.clubs[p.cl]);
  const comps = {};
  // ligas: jogos e números da liga
  for (const lg of Object.keys(h.leagues)) {
    const list = ps.filter(p => W.clubs[p.cl].lg === lg).map(p => ({ p, s: [p.apps || 0, p.g || 0, p.a || 0, p.rt || 0] }));
    const a = compAwards(list, { min: 5, frac: 0.45, champ: h.leagueChamp[lg], rev: true });
    if (a) comps[lg] = { kind: 'league', ...a };
  }
  // copas (nacionais e continentais): números por competição (p.ss)
  for (const k of Object.keys(h.cups)) {
    const list = ps.filter(p => p.ss && p.ss[k]).map(p => ({ p, s: p.ss[k] }));
    const a = compAwards(list, { min: 1, frac: 0.5, champ: h.champs[k] });
    if (a) comps[k] = { kind: 'cup', ...a };
  }
  // do ano: tudo somado
  const won = {};
  for (const [lg, id] of Object.entries(h.leagueChamp)) if (id) (won[id] = won[id] || []).push('league');
  for (const [k, id] of Object.entries(h.champs)) if (id) (won[id] = won[id] || []).push(h.domKeys.includes(k) ? 'dom' : k);
  const all = ps.map(p => {
    const s = [p.apps || 0, p.g || 0, p.a || 0, p.rt || 0];
    for (const v of Object.values(p.ss || {})) for (let i = 0; i < 4; i++) s[i] += v[i];
    return { p, s };
  }).filter(c => c.s[0] > 0 && !h.guest[W.clubs[c.p.cl].lg]);
  let year = null;
  if (all.length) {
    const maxA = Math.max(...all.map(c => c.s[0])), minA = Math.max(8, Math.ceil(maxA * 0.5));
    const elig = all.filter(c => c.s[0] >= minA);
    const ys = c => score(c.s) + (won[c.p.cl] || []).reduce((t, x) => t + (TITLE_BONUS[x] || 0), 0) + (c.p.ovr - 75) * 0.012 + (h.weight[W.clubs[c.p.cl].lg] || 0);
    const podium = elig.slice().sort((a, b) => ys(b) - ys(a)).slice(0, 3).map(c => ({ ...ref(c.p, Math.round(avg(c.s) * 100) / 100), g: c.s[1], a: c.s[2], j: c.s[0] }));
    const top = all.slice().sort((a, b) => b.s[1] - a.s[1] || b.s[2] - a.s[2])[0];
    const ast = all.slice().sort((a, b) => b.s[2] - a.s[2] || b.s[1] - a.s[1])[0];
    year = { podium, top: top && top.s[1] ? { ...ref(top.p, top.s[1]), j: top.s[0] } : null, ast: ast && ast.s[2] ? { ...ref(ast.p, ast.s[2]), j: ast.s[0] } : null, xi: pickXI(elig, ys) };
  }
  return { comps, year };
}

module.exports = { computeAwards, XI };
