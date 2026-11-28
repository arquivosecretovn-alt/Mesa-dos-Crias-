// Thread separada onde o bot de xadrez pensa, para não travar o servidor.
const { parentPort } = require('worker_threads');
const { chessBest } = require('./bots');
parentPort.on('message', ({ id, fen, ms, maxDepth, noise }) => {
  let move = null;
  try { const m = chessBest(fen, ms, maxDepth || 4, noise == null ? 8 : noise); if (m) move = { from: m.from, to: m.to, promotion: m.promotion || null }; } catch (e) { /* sem lance */ }
  parentPort.postMessage({ id, move });
});
