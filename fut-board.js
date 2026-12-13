// Diretoria (estilo FM): verba de contratações, teto da folha salarial, pedidos à diretoria e staff (auxiliar, preparador físico, olheiro chefe, médico).
// Só vale para clubes de cria (c.mgr). Clubes do computador não têm c.bud nem c.staff e o motor usa nota 10 (neutra).
'use strict';

const STAFF = {
  aux: { n: 'Auxiliar técnico', ic: '🧠', fx: 'Lê o adversário (relatório mais completo) e dá até +1,5% de força no jogo' },
  fis: { n: 'Preparador físico', ic: '💪', fx: 'Jogadores recuperam o físico mais rápido e cansam menos' },
  olh: { n: 'Olheiro chefe', ic: '🔭', fx: 'Olheiros mais baratos e viagens que acham joias melhores' },
  med: { n: 'Médico', ic: '🩺', fx: 'Lesões mais curtas e recuperação mais rápida' }
};
const KEYS = Object.keys(STAFF);
const FIRST = ['Carlos', 'Paulo', 'Marcelo', 'Ricardo', 'Fábio', 'André', 'Luis', 'Javier', 'Diego', 'Marco', 'Stefano', 'Thomas', 'Jürgen', 'Pierre', 'John', 'Steve', 'Rui', 'Nuno', 'Sérgio', 'Gustavo', 'Martín', 'Pablo', 'Hugo', 'Jorge', 'Mário', 'Felipe', 'Bruno', 'Daniel'];
const LAST = ['Souza', 'Oliveira', 'Lima', 'Pereira', 'Almeida', 'Ferreira', 'García', 'Martínez', 'López', 'Rossi', 'Bianchi', 'Müller', 'Schmidt', 'Dubois', 'Martin', 'Smith', 'Walker', 'Costa', 'Ribeiro', 'Teixeira', 'Fernández', 'Romero', 'Moreau', 'Silva', 'Carvalho', 'Rocha', 'Barros'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const round = (v, s) => Math.round(v / s) * s;

// salário por rodada de um membro do staff com nota r (1-20)
const staffWage = r => round(2500 * Math.pow(1.2, r - 6), 500);
const newStaff = r => ({ n: FIRST[rnd(0, FIRST.length - 1)] + ' ' + LAST[rnd(0, LAST.length - 1)], r, age: rnd(34, 66), wage: staffWage(r) });

// nota do staff (10 = neutro, também para o computador)
const stf = (c, k) => (c && c.staff && c.staff[k] ? c.staff[k].r : 10);

function wageBill(W, c) {
  let s = c.squad.reduce((t, id) => t + (W.players[id] ? W.players[id].wage : 0), 0) + c.youth.length * 1500;
  if (c.staff) for (const k of KEYS) if (c.staff[k]) s += c.staff[k].wage;
  return s;
}

// orçamento da temporada: a diretoria define no começo (e quando o clube ainda não tinha)
function ensure(W, c) {
  if (!c || !c.mgr) return;
  if (!c.staff) {
    const base = clamp(Math.round(c.rep / 7), 6, 15);
    c.staff = {}; for (const k of KEYS) c.staff[k] = newStaff(clamp(base + rnd(-2, 2), 4, 17));
  }
  if (!c.bud || c.bud.s !== W.season) {
    const bill = wageBill(W, c), mood = (c.board || 60) / 100;
    const tr = Math.max(0, round(Math.max(0, c.cash) * (0.4 + mood * 0.25), 100000));
    const wg = round(bill * (1.04 + mood * 0.08), 1000);
    c.bud = { s: W.season, tr, wg, tr0: tr, spent: 0, sold: 0, pct: 50, ask: (c.bud && c.bud.ask) || {} };
  }
  if (!c.stc || c.stc.s !== W.season + ':' + Math.floor((W.round || 0) / 8)) refreshCands(W, c);
}
function refreshCands(W, c) {
  const base = clamp(Math.round(c.rep / 7), 6, 15);
  c.stc = { s: W.season + ':' + Math.floor((W.round || 0) / 8), list: {} };
  for (const k of KEYS) c.stc.list[k] = [newStaff(clamp(base + rnd(-3, 0), 3, 19)), newStaff(clamp(base + rnd(0, 3), 3, 19)), newStaff(clamp(base + rnd(2, 6), 3, 20))].sort((a, b) => a.r - b.r);
}

// contratação: a verba tem que cobrir a taxa e a folha tem que caber o salário novo
function checkBuy(W, c, fee, wageIn, wageOut = 0) {
  if (!c.bud) return null;
  const money = v => '€' + (v >= 1e6 ? (v / 1e6).toFixed(1).replace('.0', '') + ' mi' : Math.round(v / 1000) + ' mil');
  if (fee > c.bud.tr) return `A verba de contratações é de ${money(c.bud.tr)}. Peça mais à diretoria (aba Diretoria) ou passe dinheiro dos salários para a verba.`;
  const bill = wageBill(W, c) - wageOut + wageIn;
  if (wageIn > wageOut && bill > c.bud.wg) return `O salário dele estoura a folha: ficaria ${money(bill)}/rodada e o teto é ${money(c.bud.wg)}. Ajuste o orçamento na aba Diretoria.`;
  return null;
}
function checkWage(W, c, delta) {
  if (!c.bud || delta <= 0) return null;
  const bill = wageBill(W, c) + delta;
  if (bill > c.bud.wg) return `A folha passaria do teto da diretoria (${Math.round(bill / 1000)} mil de ${Math.round(c.bud.wg / 1000)} mil por rodada). Ajuste o orçamento na aba Diretoria.`;
  return null;
}
// chamado pelo motor em toda transferência
function onTransfer(seller, buyer, fee) {
  if (buyer && buyer.bud) { buyer.bud.tr = Math.max(0, buyer.bud.tr - fee); buyer.bud.spent += fee; }
  if (seller && seller.bud) { const back = round(fee * (seller.bud.pct || 50) / 100, 10000); seller.bud.tr += back; seller.bud.sold += fee; }
}

// passar dinheiro entre verba e folha (1 de salário por rodada = 25 de verba)
const RATE = 25;
function move(W, c, dir, amt) {
  ensure(W, c); const b = c.bud;
  if (dir === 'tw') { amt = Math.min(amt, b.tr); if (amt <= 0) return 'Sem verba para passar.'; b.tr -= amt; b.wg += round(amt / RATE, 500); return null; }
  const room = b.wg - wageBill(W, c); amt = Math.min(amt, room);
  if (amt <= 0) return 'A folha já está no teto: não sobra salário para virar verba.';
  b.wg -= amt; b.tr += round(amt * RATE, 10000); return null;
}

// pedidos à diretoria (um de cada tipo a cada 8 rodadas)
const ASKS = {
  money: '💰 Mais verba para contratações', wage: '💼 Teto de salários maior', train: '🏋️ Melhorar o CT (a diretoria paga)', acad: '🌱 Melhorar a base (a diretoria paga)', pct: '🔁 Mais dinheiro das vendas volta para a verba'
};
const UPC = [0, 0, 6e6, 12e6, 22e6, 40e6];
function ask(W, c, k) {
  ensure(W, c); const b = c.bud;
  if (!ASKS[k]) return { msg: 'Pedido inválido.' };
  const now = W.season * 100 + (W.round || 0), last = b.ask[k];
  if (last != null && now - last < 8) return { msg: `A diretoria já respondeu esse pedido há pouco. Tente de novo em ${8 - (now - last)} rodada(s).` };
  b.ask[k] = now;
  const mood = c.board || 50, rich = c.cash > 0;
  let ch = clamp((mood - 35) / 55, 0.05, 0.9) * (rich ? 1 : 0.4);
  let ok = false, txt = '';
  if (k === 'money') { ch *= b.tr < b.tr0 * 0.5 ? 1.15 : 0.8; ok = Math.random() < ch; const add = round(Math.max(3e6, Math.max(0, c.cash) * 0.15), 500000); if (ok) { b.tr += add; txt = `A diretoria liberou mais €${(add / 1e6).toFixed(1).replace('.0', '')} mi para contratações.`; } }
  else if (k === 'wage') { ok = Math.random() < ch; const add = round(b.wg * 0.08, 1000); if (ok) { b.wg += add; txt = `O teto da folha subiu €${Math.round(add / 1000)} mil por rodada.`; } }
  else if (k === 'train' || k === 'acad') {
    if (c[k] >= 5) return { msg: 'Já está no nível máximo.' };
    const cost = UPC[c[k] + 1] || 40e6; ch *= c.cash > cost * 2 ? 1 : 0.35; ok = Math.random() < ch;
    if (ok) { c.cash -= cost; c[k]++; txt = `A diretoria investiu €${cost / 1e6} mi: ${k === 'train' ? 'CT' : 'base'} agora é nível ${c[k]}.`; }
  } else if (k === 'pct') { if (b.pct >= 80) return { msg: 'A diretoria já devolve 80% das vendas: é o máximo.' }; ok = Math.random() < ch * 0.9; if (ok) { b.pct += 10; txt = `Agora ${b.pct}% do dinheiro das vendas volta para a verba.`; } }
  if (!ok) { c.board = clamp(mood - 1, 0, 100); txt = mood < 45 ? 'A diretoria negou: "Primeiro mostre resultado em campo."' : !rich ? 'A diretoria negou: "O caixa não permite agora."' : 'A diretoria negou desta vez. Ganhe jogos e peça de novo daqui a 8 rodadas.'; }
  return { ok, msg: txt };
}

// trocar alguém do staff: paga 4 rodadas de salário de rescisão do anterior
function hire(W, c, k, i) {
  ensure(W, c);
  const cand = c.stc.list[k] && c.stc.list[k][i]; if (!cand) return 'Candidato não encontrado.';
  const old = c.staff[k], fine = old ? old.wage * 4 : 0;
  if (c.cash < fine) return `A rescisão de ${old.n} custa €${Math.round(fine / 1000)} mil.`;
  const e = checkWage(W, c, cand.wage - (old ? old.wage : 0)); if (e) return e;
  c.cash -= fine; c.staff[k] = cand; c.stc.list[k].splice(i, 1);
  return null;
}

function view(W, c) {
  ensure(W, c); const b = c.bud;
  return { tr: b.tr, tr0: b.tr0, wg: b.wg, bill: wageBill(W, c), spent: b.spent, sold: b.sold, pct: b.pct, rate: RATE,
    asks: Object.entries(ASKS).map(([k, n]) => { const last = b.ask[k], now = W.season * 100 + (W.round || 0); return { k, n, wait: last != null && now - last < 8 ? 8 - (now - last) : 0 }; }),
    staff: KEYS.map(k => ({ k, ...STAFF[k], cur: c.staff[k], cands: c.stc.list[k] || [] })) };
}

module.exports = { STAFF, KEYS, stf, ensure, wageBill, checkBuy, checkWage, onTransfer, move, ask, hire, view, ASKS };
