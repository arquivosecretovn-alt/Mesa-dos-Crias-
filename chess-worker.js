// Thread separada onde o bot de xadrez pensa, para não travar o servidor.
const { parentPort } = require('worker_threads');
const { chessBest } = require('./bots');
const { Chess } = require('./chesslib');
// análise da partida: nota de cada posição (do ponto de vista das brancas) e o melhor lance
function analyze(fens, ms, depth) {
  return fens.map(fen => {
    const ch = new Chess(fen);
    const sgn = ch.turn() === 'w' ? 1 : -1;
    if (ch.isCheckmate()) return { e: -sgn * 100000, best: null };
    if (ch.isGameOver()) return { e: 0, best: null };
    try {
      const r = chessBest(fen, ms, depth, 0, true);
      return { e: sgn * r.score, best: r.move ? { from: r.move.from, to: r.move.to, san: r.move.san } : null };
    } catch (e) { return { e: 0, best: null }; }
  });
}
parentPort.on('message', msg => {
  if (msg.kind === 'analyze') { parentPort.postMessage({ id: msg.id, evals: analyze(msg.fens, msg.ms, msg.depth || 3) }); return; }
  const { id, fen, ms, maxDepth, noise } = msg;
  let move = null;
  try { const m = chessBest(fen, ms, maxDepth || 4, noise == null ? 8 : noise); if (m) move = { from: m.from, to: m.to, promotion: m.promotion || null }; } catch (e) { /* sem lance */ }
  parentPort.postMessage({ id, move });
});
