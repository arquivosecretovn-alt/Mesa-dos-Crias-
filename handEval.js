// Avaliador de mãos de Texas Hold'em.
// Carta = string "As", "Td", "9h" (rank + naipe). Ranks: 2..9,T,J,Q,K,A. Naipes: s h d c.

const RANKS = '23456789TJQKA';
const HAND_NAMES = [
  'Carta Alta', 'Par', 'Dois Pares', 'Trinca', 'Sequência',
  'Flush', 'Full House', 'Quadra', 'Straight Flush', 'Royal Flush'
];

// nome completo da mão: "Par de Ases", "Trinca de 7", "Sequência até o Rei"
const ONE = { 14: 'Ás', 13: 'Rei', 12: 'Dama', 11: 'Valete', 10: '10' };
const MANY = { 14: 'Ases', 13: 'Reis', 12: 'Damas', 11: 'Valetes' };
const one = v => ONE[v] || String(v), many = v => MANY[v] || String(v);
function describe(sc) {
  const [c, a, b] = sc;
  switch (c) {
    case 0: return 'Carta alta: ' + one(a);
    case 1: return 'Par de ' + many(a);
    case 2: return 'Dois pares: ' + many(a) + ' e ' + many(b);
    case 3: return 'Trinca de ' + many(a);
    case 4: return 'Sequência até o ' + one(a);
    case 5: return 'Flush (5 do mesmo naipe), até o ' + one(a);
    case 6: return 'Full House: ' + many(a) + ' com ' + many(b);
    case 7: return 'Quadra de ' + many(a);
    case 8: return 'Straight Flush até o ' + one(a);
    default: return 'Royal Flush!';
  }
}
function rankValue(card) { return RANKS.indexOf(card[0]) + 2; }

// Pontua exatamente 5 cartas. Retorna array comparável [categoria, desempates...]
function score5(cards) {
  const vals = cards.map(rankValue).sort((a, b) => b - a);
  const suits = cards.map(c => c[1]);
  const isFlush = suits.every(s => s === suits[0]);

  const uniq = [...new Set(vals)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0];
    else if (vals[0] === 14 && vals[1] === 5) straightHigh = 5; // roda A-2-3-4-5
  }

  const counts = {};
  vals.forEach(v => { counts[v] = (counts[v] || 0) + 1; });
  const groups = Object.entries(counts)
    .map(([v, c]) => [c, Number(v)])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const byGroup = groups.map(g => g[1]);

  if (straightHigh && isFlush) return [straightHigh === 14 ? 9 : 8, straightHigh];
  if (groups[0][0] === 4) return [7, ...byGroup];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...byGroup];
  if (isFlush) return [5, ...vals];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][0] === 3) return [3, ...byGroup];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...byGroup];
  if (groups[0][0] === 2) return [1, ...byGroup];
  return [0, ...vals];
}

function compare(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

// Melhor mão de 5 entre 5..7 cartas
function bestHand(cards) {
  let best = null, bestCards = null;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++)
    for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++)
      for (let e = d + 1; e < n; e++) {
        const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
        const s = score5(five);
        if (!best || compare(s, best) > 0) { best = s; bestCards = five; }
      }
  return { score: best, cards: bestCards, name: HAND_NAMES[best[0]], desc: describe(best) };
}

module.exports = { bestHand, compare, HAND_NAMES };
