// Conquista: Impérios — estado no formato da especificação (seção 8: jogadores, territorios,
// baralhoBasico, turnoAtual, rodada, log). Serve para conferir, testar e depurar.
// ⚠️ O jogo guarda tudo na memória do servidor: se o servidor reiniciar, as partidas em andamento se perdem.
const { CIVS } = require('./imperios-cards');

function estado(t) {
  const S = t.impSt;
  if (!S) return null;
  const ids = list => list.map(i => t.M.terr[i].id);
  return {
    jogadores: t.order.map(s => {
      const P = t.ps[s], I = P.imp;
      const mine = list => list.filter(i => t.own[i] === s);
      return {
        id: 'p' + s, nome: t.seats[s] ? t.seats[s].name : null, civilizacao: CIVS[I.civ].name, recursos: I.gold,
        mao: I.hand.map(h => h.id), deck: I.deck.slice(), descarte: I.disc.slice(), territorios: ids(t.terrOf(s)),
        habilidadesUsadas: { acoes: I.actions, compra: I.bought, sacrificio: I.sacUsed, ...I.flags },
        maravilhas: mine(S.wonders).length, muralhas: ids(mine(S.walls)), estradas: ids(mine(S.roads)), gloria: I.glory, vivo: P.alive
      };
    }),
    territorios: t.M.terr.map((x, i) => ({ id: x.id, dono: t.own[i] >= 0 ? 'p' + t.own[i] : null, exercitos: t.arm[i], muralha: S.walls.includes(i), maravilha: S.wonders.includes(i), estrada: S.roads.includes(i) })),
    baralhoBasico: S.market.slice(),
    turnoAtual: t.phase === 'playing' ? 'p' + t.seat : null,
    rodada: t.round,
    log: S.log.slice()
  };
}
module.exports = { estado };
