// Testes do Conquista: Impérios (rode com: node imperios-teste.js)
// 1) uma rodada completa entre 2 jogadores (fases 1 a 5) com o log impresso
// 2) combate: atacante vence, defensor vence e empate
// 3) táticas de dados: Emboscada, Maldição e Disciplina
// 4) cartas exclusivas de civilizações diferentes: Disciplina (Roma), Terror (Mongólia), Construir Muralha (China)
process.env.TIME_SCALE = process.env.TIME_SCALE || '1000'; // relógios bem lentos: o teste comanda tudo
const { WarTable } = require('./war');
const { CARDS } = require('./imperios-cards');

let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✅' : '❌'} ${msg}`); if (!cond) fails++; };

function mesa(civs = ['roma', 'mongolia'], mode = 'objetivos') {
  const evs = [];
  const hooks = { update: () => {}, log: () => {}, photo: () => null, stat: () => {}, emit: () => {} };
  const t = new WarTable({ id: 't', name: 't', turnTime: 60, maxSeats: 2, mode, versao: 'imperios' }, hooks);
  t.sit({ token: 'A', pid: 'a', name: 'Ana' }, 0);
  t.sit({ token: 'B', pid: 'b', name: 'Beto' }, 1);
  t.civPick = { 0: civs[0], 1: civs[1] };
  const push = t.push.bind(t);
  t.push = e => { evs.push(e); return push(e); };
  t.started = true;
  t.startGame();
  return { t, evs };
}
const tok = s => (s === 0 ? 'A' : 'B');
const give = (t, s, ids) => { const I = t.ps[s].imp; I.hand = ids.map(id => t.impNewCard(id)); };
const uid = (t, s, id) => t.ps[s].imp.hand.find(h => h.id === id).u;
// dados de mentira: a próxima rolagem sai na ordem pedida
function dados(vals, fn) {
  const real = Math.random;
  let k = 0;
  Math.random = () => (k < vals.length ? (vals[k++] - 1) / 6 + 0.01 : real());
  try { return fn(); } finally { Math.random = real; }
}
// põe dois territórios vizinhos frente a frente
function frente(t, a, d, armA, armD) {
  const from = t.M.IDX.franca, to = t.M.IDX.italia;
  t.own[from] = a; t.arm[from] = armA; t.own[to] = d; t.arm[to] = armD;
  t.stage = 'attack';
  return { from, to };
}
function batalha(t, a, d, cfg) {
  const { from, to } = frente(t, a, d, cfg.armA || 4, cfg.armD || 3);
  let e = t.act(tok(a), 'attack', { from, to });
  if (e) throw new Error(e);
  e = t.act(tok(a), 'bpick', { cards: cfg.ca.map(id => uid(t, a, id)), loot: !!cfg.loot }); if (e) throw new Error('A pick: ' + e);
  e = t.act(tok(d), 'bpick', { cards: cfg.cd.map(id => uid(t, d, id)) }); if (e) throw new Error('D pick: ' + e);
  e = t.act(tok(a), 'breact', { tacs: (cfg.ta || []).map(id => uid(t, a, id)) }); if (e) throw new Error('A react: ' + e);
  e = t.act(tok(d), 'breact', { tacs: (cfg.td || []).map(id => uid(t, d, id)) }); if (e) throw new Error('D react: ' + e);
  if (t.bt && t.bt.step === 'adjust') {
    const side = t.bt.adjust[0], s = side === 'a' ? a : d;
    e = t.act(tok(s), 'badjust', { cards: t.bt.cards[side].map(h => h.u) }); if (e) throw new Error('adjust: ' + e);
  }
  dados(cfg.da, () => t.act(tok(a), 'rollAtk', {}));
  dados(cfg.dd, () => t.act(tok(d), 'rollDef', {}));
  return { from, to };
}
const lastRoll = evs => [...evs].reverse().find(e => e.type === 'roll' && e.duel);

// ---------------------------------------------------------------- 1) rodada completa
console.log('\n=== 1) Rodada completa (2 jogadores, fases 1 a 5) ===');
{
  const { t, evs } = mesa(['roma', 'china']);
  ok(t.ps[0].imp.deck.length + t.ps[0].imp.hand.length === 20 && t.ps[1].imp.deck.length + t.ps[1].imp.hand.length === 20, 'baralho inicial de 20 cartas para cada um (12 básicas + 6 exclusivas + 2 recursos)');
  ok(t.impSt.market.every(id => CARDS[id].civ === 'basico'), 'mercado comum só com cartas básicas (exclusivas não são vendidas)');
  ok(t.impSt.market.length === Object.values(CARDS).filter(c => c.civ === 'basico').reduce((a, c) => a + c.quantidade, 0), 'mercado montado com as quantidades do cartas.json');
  // a 1ª rodada do Conquista é só de distribuir: o teste começa na 2ª
  t.round = 2; t.cur = 0; t.beginTurn();
  for (let turn = 0; turn < 2; turn++) {
    const s = t.seat, I = t.ps[s].imp;
    give(t, s, ['basico_colheita', 'basico_recruta', 'basico_infantaria', 'basico_golpe_de_sorte']);
    const g0 = I.gold;
    ok(!t.act(tok(s), 'card', { u: uid(t, s, 'basico_colheita') }) && I.gold === Math.min(12, g0 + 2), `fase 2: ${t.seats[s].name} jogou Colheita (+2🪙, não gasta ação)`);
    const mine = t.terrOf(s);
    ok(!t.act(tok(s), 'card', { u: uid(t, s, 'basico_recruta'), t: mine[0] }) && I.actions === 1, 'fase 3: recrutou (1 ação)');
    // distribui os reforços
    while (t.stage === 'reinforce') { const p = t.pools.find(x => x.n > 0); const c = p.cont ? mine.filter(i => t.M.CONT_OF[i] === p.cont) : mine; t.act(tok(s), 'place', { t: c[0], n: p.n }); }
    t.act(tok(s), 'endAttack', {});
    const pair = mine.find(i => t.M.ADJ[i].some(j => t.own[j] === s) && t.arm[i] > 1);
    if (pair != null) { const to = t.M.ADJ[pair].find(j => t.own[j] === s); const g1 = I.gold; const e = t.act(tok(s), 'move', { from: pair, to, n: 1 }); ok(!e && (I.gold === g1 - 1 || I.civ === 'persia') && I.actions === 2, 'fase 3: remanejou (custa 1🪙 e 1 ação)'); }
    I.actions = Math.max(I.actions, 2);
    ok(!!t.act(tok(s), 'card', { u: uid(t, s, 'basico_infantaria'), t: mine[0] }), 'limite: não deixa uma 3ª ação');
    const shop = t.impMarket();
    const k = shop.findIndex(id => t.impBuyCost(id) <= I.gold);
    if (k >= 0) { ok(!t.act(tok(s), 'buy', { k }) && I.bought, 'fase 5: comprou 1 carta do mercado'); ok(!!t.act(tok(s), 'buy', { k: 0 }), 'fase 5: só 1 compra por vez'); }
    const n0 = I.hand.length;
    ok(!t.act(tok(s), 'toss', { u: I.hand[0].u }) && I.hand.length === n0 - 1, 'fase 5: descarte voluntário');
    t.act(tok(s), 'endTurn', {});
  }
  ok(t.round === 3 && t.impSt.log.includes('Rodada 3 iniciada'), 'fase 1: rodada nova iniciada (log)');
  const S = t.impEstado();
  ok(S && S.jogadores.length === 2 && S.territorios.length === t.M.terr.length && Array.isArray(S.baralhoBasico) && S.turnoAtual && S.rodada === 3, 'estado no formato da especificação (jogadores, territorios, baralhoBasico, turnoAtual, rodada, log)');
  console.log('--- log da rodada ---\n' + t.impSt.log.map(l => '  ' + l).join('\n'));
  t.destroy();
}

// ---------------------------------------------------------------- 2) combate
console.log('\n=== 2) Combate (3 dados, cartas somam no dado) ===');
{
  const { t, evs } = mesa(['roma', 'mongolia']);
  t.round = 2; t.cur = t.order.indexOf(0);
  // atacante vence: Cavaleiro (3) no maior dado
  give(t, 0, ['basico_cavaleiro', 'basico_recruta']); give(t, 1, ['basico_recruta']);
  const goldD = t.ps[1].imp.gold;
  batalha(t, 0, 1, { armA: 4, armD: 2, ca: ['basico_cavaleiro'], cd: ['basico_recruta'], da: [4, 3, 2], dd: [4, 2] });
  let r = lastRoll(evs);
  ok(r.imp && r.imp.atkWin && r.rolls[0].ta[0] === 7, `atacante vence: 4+3=${r.rolls[0].ta[0]} contra ${r.rolls[0].td[0]} · ataque perdeu ${r.rolls[0].la}, defesa ${r.rolls[0].ld}`);
  ok(t.ps[0].imp.hand.some(h => h.id === 'basico_cavaleiro') && t.ps[1].imp.disc.includes('basico_recruta'), 'quem venceu fica com a carta, quem perdeu descarta');
  // defensor vence
  t.stage = 'attack'; t.bt = null;
  give(t, 0, ['basico_recruta']); give(t, 1, ['basico_infantaria']);
  const g1 = t.ps[1].imp.gold;
  batalha(t, 0, 1, { armA: 3, armD: 2, ca: ['basico_recruta'], cd: ['basico_infantaria'], da: [3, 2], dd: [5, 4] });
  r = lastRoll(evs);
  ok(r.imp && r.imp.defWin && t.ps[1].imp.gold === Math.min(12, g1 + 1), 'defensor vence: fica com as cartas e ganha 1🪙');
  ok(t.ps[0].imp.disc.includes('basico_recruta'), 'o atacante perde as cartas');
  // empate (perdas iguais): os dois descartam
  t.stage = 'attack'; t.bt = null;
  give(t, 0, ['basico_infantaria']); give(t, 1, ['basico_infantaria']);
  batalha(t, 0, 1, { armA: 3, armD: 2, ca: ['basico_infantaria'], cd: ['basico_infantaria'], da: [6, 3], dd: [5, 4] });
  r = lastRoll(evs);
  ok(r.imp && !r.imp.atkWin && !r.imp.defWin && r.rolls[0].la === r.rolls[0].ld, `empate: cada lado perdeu ${r.rolls[0].la} e os dois descartam`);
  // saque: atacante vence e escolheu saquear 1🪙
  t.stage = 'attack'; t.bt = null;
  give(t, 0, ['basico_cavaleiro']); give(t, 1, ['basico_recruta']); t.ps[1].imp.gold = 3;
  const gA = t.ps[0].imp.gold;
  batalha(t, 0, 1, { armA: 4, armD: 1, ca: ['basico_cavaleiro'], cd: ['basico_recruta'], loot: true, da: [5, 4, 3], dd: [2] });
  ok(t.ps[0].imp.gold === Math.min(12, gA + 1) && t.ps[0].imp.disc.includes('basico_cavaleiro'), 'saque: atacante escolheu saquear 1🪙 (a carta vai para o descarte)');
  // Muralha +2 e Guarnição +1 com Muralha
  t.stage = 'attack'; t.bt = null;
  give(t, 0, ['basico_infantaria']); give(t, 1, ['basico_guarnicao']);
  t.impSt.walls.push(t.M.IDX.italia);
  batalha(t, 0, 1, { armA: 3, armD: 1, ca: ['basico_infantaria'], cd: ['basico_guarnicao'], da: [5, 5], dd: [3] });
  r = lastRoll(evs);
  ok(r.rolls[0].td[0] === 3 + 1 + 2, `Muralha +2 e Guarnição +1 (com Muralha): defesa ${r.rolls[0].td[0]} = dado 3 + 1 + 2`);
  t.impSt.walls = [];
  t.destroy();
}

// ---------------------------------------------------------------- 3) táticas de dados
console.log('\n=== 3) Táticas de dados ===');
{
  const { t, evs } = mesa(['roma', 'mongolia']);
  t.round = 2; t.cur = t.order.indexOf(0);
  // Disciplina (+1 nos dados, máx. 6)
  give(t, 0, ['basico_recruta', 'roma_disciplina']); give(t, 1, ['basico_recruta']);
  t.ps[0].imp.gold = 10;
  batalha(t, 0, 1, { armA: 3, armD: 1, ca: ['basico_recruta'], cd: ['basico_recruta'], ta: ['roma_disciplina'], da: [3, 6], dd: [4] });
  let r = lastRoll(evs);
  ok(r.rolls[0].a[0] === 6 && r.rolls[0].a[1] === 4, `Disciplina: dados 3 e 6 viraram ${r.rolls[0].a.join(' e ')} (+1, máx. 6)`);
  // Maldição: o oponente relança o maior dado
  t.stage = 'attack'; t.bt = null;
  give(t, 0, ['basico_recruta']); give(t, 1, ['basico_recruta', 'basico_maldicao']);
  t.ps[1].imp.gold = 10;
  batalha(t, 0, 1, { armA: 2, armD: 1, ca: ['basico_recruta'], cd: ['basico_recruta'], td: ['basico_maldicao'], da: [6, 1], dd: [2] });
  r = lastRoll(evs);
  ok(r.rolls[0].a[0] === 1, `Maldição: o 6 do atacante foi relançado e saiu ${r.rolls[0].a[0]}`);
  // Emboscada: vê as cartas do outro, ajusta e relança 1 dado
  t.stage = 'attack'; t.bt = null;
  give(t, 0, ['basico_recruta', 'basico_cavaleiro', 'basico_emboscada']); give(t, 1, ['basico_infantaria']);
  t.ps[0].imp.gold = 10;
  const { from, to } = frente(t, 0, 1, 3, 1);
  t.act('A', 'attack', { from, to });
  t.act('A', 'bpick', { cards: [uid(t, 0, 'basico_recruta')] });
  t.act('B', 'bpick', { cards: [uid(t, 1, 'basico_infantaria')] });
  t.act('A', 'breact', { tacs: [uid(t, 0, 'basico_emboscada')] });
  t.act('B', 'breact', { tacs: [] });
  const snapA = t.snapshot('A');
  ok(t.bt.step === 'adjust' && snapA.imp.bt.oppCards && snapA.imp.bt.oppCards[0] === 'basico_infantaria', 'Emboscada: quem usou vê as cartas do oponente antes da revelação');
  const e = t.act('A', 'badjust', { cards: [uid(t, 0, 'basico_cavaleiro')] });
  ok(!e && t.bt.cards.a[0].id === 'basico_cavaleiro', 'Emboscada: trocou Recruta por Cavaleiro');
  dados([1, 5], () => t.act('A', 'rollAtk', {}));
  dados([3], () => t.act('B', 'rollDef', {}));
  r = lastRoll(evs);
  ok(r.rolls[0].a.includes(5), `Emboscada: relançou o menor dado (${r.rolls[0].a.join(', ')})`);
  t.destroy();
}

// ---------------------------------------------------------------- 4) exclusivas
console.log('\n=== 4) Cartas exclusivas de civilizações diferentes ===');
{
  const { t, evs } = mesa(['mongolia', 'china']);
  t.round = 2; t.cur = t.order.indexOf(0); t.stage = 'reinforce';
  // China: Construir Muralha
  t.cur = t.order.indexOf(1);
  give(t, 1, ['china_construir_muralha']); t.ps[1].imp.gold = 10;
  const myT = t.terrOf(1)[0];
  ok(!t.act('B', 'card', { u: uid(t, 1, 'china_construir_muralha'), t: myT }) && t.impSt.walls.includes(myT), 'China · Construir Muralha: Muralha no território');
  // Mongólia: Terror (o oponente perde a carta mais fraca e rola 1 dado a menos)
  t.cur = t.order.indexOf(0);
  give(t, 0, ['basico_infantaria', 'mongolia_terror']); give(t, 1, ['basico_recruta', 'basico_infantaria']);
  t.ps[0].imp.gold = 10;
  batalha(t, 0, 1, { armA: 4, armD: 3, ca: ['basico_infantaria'], cd: ['basico_recruta', 'basico_infantaria'], ta: ['mongolia_terror'], da: [5, 5, 5], dd: [4, 4] });
  const rev = [...evs].reverse().find(e => e.type === 'impReveal');
  ok(rev.cards.d.length === 1 && rev.cards.d[0] === 'basico_infantaria' && rev.dd === 2, `Mongólia · Terror: Recruta fugiu e a defesa rola ${rev.dd} dados em vez de 3`);
  t.destroy();
}

// ---------------------------------------------------------------- 5) posturas de guerra
console.log('\n=== 5) Posturas de guerra ===');
{
  const { t, evs } = mesa(['grecia', 'egito']);
  t.round = 2; t.cur = t.order.indexOf(0); t.stage = 'reinforce';
  ok(!t.act('A', 'stance', { v: 'def' }), 'escolheu postura defensiva');
  give(t, 0, ['basico_infantaria']); t.ps[0].imp.gold = 10;
  const my = t.terrOf(0)[0], a0 = t.arm[my];
  t.act('A', 'card', { u: uid(t, 0, 'basico_infantaria'), t: my });
  ok(t.arm[my] === a0 + 3, 'defensiva: recrutar rende +1 exército');
  const { from, to } = frente(t, 0, 1, 4, 2);
  ok(/defensiva/.test(t.act('A', 'attack', { from, to }) || ''), 'defensiva: não ataca nesta vez');
  const v = dados([3], () => t.diceFor('d', 1, 0, from));
  ok(v[0] === 4, 'defensiva: +1 no maior dado de defesa até a próxima vez');
  t.ps[0].imp.stance = 'atk';
  ok(dados([3], () => t.diceFor('a', 1, 0, from))[0] === 4 && dados([3], () => t.diceFor('d', 1, 0, from))[0] === 2, 'ofensiva: +1 no maior dado atacando e −1 defendendo');
  t.destroy();
}

console.log(fails ? `\n❌ ${fails} falha(s)` : '\n✅ Tudo certo');
process.exit(fails ? 1 : 0);
