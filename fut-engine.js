// Modo Treinador: regras do mundo (criação, valores, escalação, simulação de partida, evolução, virada de temporada).
// Tudo puro (sem rede): o futebol.js usa estas funções e guarda o mundo no banco.
const { LEAGUES, CLUBS, STARS, EU_CLUBS, EU_STARS } = require('./fut-data');
const { GROUP, posFor, POS_OF } = require('./fut-pos');
const FB = require('./fut-board'); // diretoria e staff (só clubes de cria)
const { BR_CLUBS, BR_CUP, BR_2027 } = require('./fut-br');
const { AM_CLUBS } = require('./fut-am');
const { BB_CLUBS, BB_NEW, BB_OUT_2027 } = require('./fut-bb');
// carreiras novas: Série A e Série B de 2027 (quem caiu/subiu no fim de 2026); as salvas seguem com o que tinham
const BRA_NEW = [...BR_CLUBS, ...BB_CLUBS.filter(c => !BB_OUT_2027.includes(c[0])), ...BB_NEW].map(c => [c[0], BR_2027.includes(c[0]) ? 'br' : 'bb', ...c.slice(2)]);
const { DE_CLUBS, DE_CUP, DE_FROM_EU } = require('./fut-de');
const { ES_CLUBS, ES_CUP, ES_FROM_EU } = require('./fut-es');
const { FR_CLUBS, FR_CUP, FR_FROM_EU } = require('./fut-fr');
// v155: Liga Portugal, Eredivisie e Süper Lig (com Taça de Portugal, Copa da Holanda e Copa da Turquia)
const { PT_CLUBS, PT_CUP, PT_FROM_EU } = require('./fut-pt');
const { NL_CLUBS, NL_CUP, NL_FROM_EU } = require('./fut-nl');
const { TR_CLUBS, TR_CUP, TR_FROM_EU } = require('./fut-tr');
const XL = [['pt', PT_CLUBS, PT_FROM_EU], ['nl', NL_CLUBS, NL_FROM_EU], ['tr', TR_CLUBS, TR_FROM_EU]];
const XL_IDS = new Set([...PT_CLUBS, ...NL_CLUBS, ...TR_CLUBS].map(c => c[0]));
const { natOf } = require('./fut-nat');
const FA = require('./fut-attr');
// v139: 16 atributos (calculados; cache por jogador, sem gravar nada no mundo)
const _a16c = new WeakMap();
let _ep = 0, _epN = 0; // minuto em andamento (0 = fora do cálculo do minuto: sempre confere)
function sameV(a, b) { if (!a || !b) return !a && !b; let n = 0; for (const k in b) { if (a[k] !== b[k]) return false; n++; } for (const k in a) n--; return n === 0; }
function A16(p) {
  if (!p) return null;
  // v238: compara os valores direto (montar um texto a cada consulta gastava 37% do processador do servidor)
  const c = _a16c.get(p); if (c && _ep && c.ep === _ep) return c.v;
  const o = Math.round(p.ovr * 10), pp = p.pp || p.pos; if (c && c.o === o && c.pp === pp && c.age === p.age && sameV(c.at, p.at) && sameV(c.ax, p.ax)) { c.ep = _ep; return c.v; }
  const v = FA.a16({ id: p.id, n: p.n, pos: p.pos, pp: p.pp || p.pos, age: p.age, ovr: p.ovr, at: p.at ? p.at.map((_, k) => attr(p, k)) : null, ax: p.ax });
  _a16c.set(p, { ep: _ep, o, pp, age: p.age, at: p.at ? p.at.slice() : null, ax: p.ax ? { ...p.ax } : null, v }); return v;
}
// v168: estrelas estilo EA FC — sk (dribles/fintas) e wf (perna ruim), de 1 a 5 (cache junto do A16)
const _stc = new WeakMap();
function STR5(p) {
  if (!p) return { sk: 2, wf: 3 };
  const a = A16(p), c = _stc.get(p); if (c && c.a === a) return c.v;
  const v = FA.stars({ id: p.id, n: p.n, pos: p.pos, pp: p.pp || p.pos }, a); _stc.set(p, { a, v }); return v;
}
const { AR_CLUBS, AR_FROM_AM } = require('./fut-ar');
const { computeAwards } = require('./fut-awards');
const { CH_CLUBS, CH_MOVED, FA_CUP } = require('./fut-ch');
const { WD_CLUBS, WD_MOVED, WD_CONF, WD_CONT } = require('./fut-wd');
const { EU2_CLUBS } = require('./fut-eu2');
const { AM2_CLUBS } = require('./fut-am2');
// River, Boca, Racing, Estudiantes, Rosario Central e Lanús: agora jogam o Campeonato Argentino
const AM_ALL = AM_CLUBS.map(c => (AR_FROM_AM.includes(c[0]) ? [c[0], 'ar', ...c.slice(2)] : c)).concat(AM2_CLUBS);
// Bayern, Dortmund, Leverkusen e Eintracht eram convidados: agora jogam a Bundesliga (mesmos elencos)
const EU_IDS = new Set(EU_CLUBS.map(c => c[0]));
// Real Madrid, Barcelona, Atlético e Villarreal: agora jogam LaLiga
const xlOf = id => (XL.find(([, , from]) => from.includes(id)) || [])[0];
const EU_ALL = EU_CLUBS.map(c => (DE_FROM_EU.includes(c[0]) ? [c[0], 'de', ...c.slice(2)] : ES_FROM_EU.includes(c[0]) ? [c[0], 'es', ...c.slice(2)] : FR_FROM_EU.includes(c[0]) ? [c[0], 'fr', ...c.slice(2)] : xlOf(c[0]) ? [c[0], xlOf(c[0]), ...c.slice(2)] : c)).concat(EU2_CLUBS.filter(c => !XL_IDS.has(c[0])));
// ligas europeias (vagas na Champions/Europa League pela posição)
const EUL = ['pl', 'sa', 'de', 'es', 'fr', 'pt', 'nl', 'tr'];
// convidados: só jogam as copas continentais (eu: Champions/Europa League; am: Libertadores/Sul-Americana)
const GUEST = { eu: 1, am: 1, wd: 1 }; // wd: Ásia, África, CONCACAF e Oceania (só os Mundiais)

// ---------- sorte "com semente" (o mesmo nome sempre gera o mesmo jogador) ----------
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = Math.random;
let PLAY = null; try { PLAY = require('./fut-play.js'); } catch (e) { PLAY = null; }
// v166 (4c): peso da jogada na chance de chute (ver stepMatch); calibrado para manter gols, chutes, mandante e favorito
let PLAY_Q = Number(process.env.PLAY_Q) || 0.585, PLAY_EXP = process.env.PLAY_EXP != null ? Number(process.env.PLAY_EXP) : 1, PLAY_LOST = Number(process.env.PLAY_LOST) || 0, PLAY_END = Number(process.env.PLAY_END) || 1.25, PLAY_AS = process.env.PLAY_AS != null ? Number(process.env.PLAY_AS) : 0.25, CHP_EXP = Number(process.env.CHP_EXP) || 1.5, PLAY_PPM = 2.8, CONT_L = Number(process.env.CONT_L || 0.45), CONT_K = Number(process.env.CONT_K || 0.25), XG_Q = Number(process.env.XG_Q || 1.1), XG_EXP = Number(process.env.XG_EXP || 0.9), WF_N = Number(process.env.WF_N || 0.96); /* 2,2 antes da 4c: a jogada já favorece quem passa melhor */
const rnd = (a, b, r = R) => a + (b - a) * r();
const irnd = (a, b, r = R) => Math.floor(rnd(a, b + 1, r));
const pick = (arr, r = R) => arr[Math.floor(r() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const POS = { G: 'GOL', D: 'DEF', M: 'MEI', F: 'ATA' };
const FORMS = { '4-4-2': [4, 4, 2], '4-3-3': [4, 3, 3], '4-2-3-1': [4, 5, 1], '4-1-4-1': [4, 5, 1], '3-5-2': [3, 5, 2], '3-4-3': [3, 4, 3], '5-3-2': [5, 3, 2], '5-4-1': [5, 4, 1],
  '4-1-2-1-2': [4, 4, 2], '4-4-1-1': [4, 4, 2], '4-3-2-1': [4, 5, 1], '4-5-1': [4, 5, 1], '4-2-2-2': [4, 4, 2], '3-4-1-2': [3, 5, 2], '3-4-2-1': [3, 6, 1], '5-2-3': [5, 2, 3] };
// posição de cada vaga da formação (na ordem do XI: goleiro, defesa, meio, ataque; em cada linha da direita para a esquerda)
const SLOTS = {
  '4-4-2': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'MD', 'MC', 'MC', 'ME', 'SA', 'CA'],
  '4-3-3': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'MC', 'VOL', 'MC', 'PD', 'CA', 'PE'],
  '4-2-3-1': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'VOL', 'VOL', 'PD', 'MEI', 'PE', 'CA'],
  '4-1-4-1': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'VOL', 'MD', 'MC', 'MC', 'ME', 'CA'],
  '3-5-2': ['GOL', 'ZAG', 'ZAG', 'ZAG', 'MD', 'VOL', 'MEI', 'MC', 'ME', 'SA', 'CA'],
  '3-4-3': ['GOL', 'ZAG', 'ZAG', 'ZAG', 'MD', 'MC', 'MC', 'ME', 'PD', 'CA', 'PE'],
  '5-3-2': ['GOL', 'LD', 'ZAG', 'ZAG', 'ZAG', 'LE', 'MC', 'VOL', 'MEI', 'SA', 'CA'],
  '5-4-1': ['GOL', 'LD', 'ZAG', 'ZAG', 'ZAG', 'LE', 'MD', 'MC', 'VOL', 'ME', 'CA'],
  '4-1-2-1-2': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'VOL', 'MC', 'MC', 'MEI', 'SA', 'CA'],
  '4-4-1-1': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'MD', 'MC', 'MC', 'ME', 'SA', 'CA'],
  '4-3-2-1': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'MC', 'VOL', 'MC', 'MEI', 'MEI', 'CA'],
  '4-5-1': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'MD', 'MC', 'VOL', 'MC', 'ME', 'CA'],
  '4-2-2-2': ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'VOL', 'VOL', 'MEI', 'MEI', 'CA', 'CA'],
  '3-4-1-2': ['GOL', 'ZAG', 'ZAG', 'ZAG', 'MD', 'MC', 'MC', 'ME', 'MEI', 'SA', 'CA'],
  '3-4-2-1': ['GOL', 'ZAG', 'ZAG', 'ZAG', 'MD', 'MC', 'MC', 'ME', 'MEI', 'MEI', 'CA'],
  '5-2-3': ['GOL', 'LD', 'ZAG', 'ZAG', 'ZAG', 'LE', 'MC', 'MC', 'PD', 'CA', 'PE']
};
// desenho de cada formação (quadro do time: x = profundidade, 0 = o próprio gol; y = largura, 1 = lado direito)
const FORM_XY = {
  '4-3-3': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.43, .7], [.35, .5], [.43, .3], [.64, .84], [.70, .5], [.64, .16]],
  '4-4-2': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.45, .85], [.41, .6], [.41, .4], [.45, .15], [.65, .58], [.69, .42]],
  '4-2-3-1': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.35, .62], [.35, .38], [.58, .82], [.56, .5], [.58, .18], [.71, .5]],
  '4-1-4-1': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.34, .5], [.48, .85], [.46, .62], [.46, .38], [.48, .15], [.69, .5]],
  '3-5-2': [[.04, .5], [.19, .7], [.17, .5], [.19, .3], [.46, .88], [.35, .5], [.53, .62], [.43, .36], [.46, .12], [.65, .58], [.69, .42]],
  '3-4-3': [[.04, .5], [.19, .7], [.17, .5], [.19, .3], [.46, .86], [.42, .6], [.42, .4], [.46, .14], [.64, .82], [.70, .5], [.64, .18]],
  '5-3-2': [[.04, .5], [.30, .88], [.18, .68], [.16, .5], [.18, .32], [.30, .12], [.43, .68], [.36, .5], [.47, .32], [.63, .58], [.67, .42]],
  '5-4-1': [[.04, .5], [.30, .88], [.18, .68], [.16, .5], [.18, .32], [.30, .12], [.46, .84], [.43, .6], [.37, .4], [.46, .16], [.66, .5]],
  '4-1-2-1-2': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.33, .5], [.44, .7], [.44, .3], [.55, .5], [.67, .6], [.69, .4]],
  '4-4-1-1': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.45, .85], [.41, .6], [.41, .4], [.45, .15], [.58, .5], [.70, .5]],
  '4-3-2-1': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.42, .72], [.35, .5], [.42, .28], [.58, .64], [.58, .36], [.70, .5]],
  '4-5-1': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.47, .86], [.44, .64], [.35, .5], [.44, .36], [.47, .14], [.68, .5]],
  '4-2-2-2': [[.04, .5], [.25, .85], [.19, .62], [.19, .38], [.25, .15], [.35, .62], [.35, .38], [.55, .78], [.55, .22], [.69, .6], [.69, .4]],
  '3-4-1-2': [[.04, .5], [.19, .7], [.17, .5], [.19, .3], [.45, .87], [.40, .6], [.40, .4], [.45, .13], [.56, .5], [.68, .6], [.69, .4]],
  '3-4-2-1': [[.04, .5], [.19, .7], [.17, .5], [.19, .3], [.45, .87], [.40, .6], [.40, .4], [.45, .13], [.58, .66], [.58, .34], [.70, .5]],
  '5-2-3': [[.04, .5], [.30, .88], [.18, .68], [.16, .5], [.18, .32], [.30, .12], [.41, .62], [.41, .38], [.64, .82], [.70, .5], [.64, .18]]
};
// posição livre: o técnico arrasta o jogador para qualquer ponto do campo e a função da vaga sai de onde ele ficou
function roleAt(x, y) {
  if (x < 0.29) return y > 0.72 ? 'LD' : y < 0.28 ? 'LE' : 'ZAG';
  if (x < 0.39) return y > 0.75 ? 'LD' : y < 0.25 ? 'LE' : 'VOL';
  if (x < 0.53) return y > 0.72 ? 'MD' : y < 0.28 ? 'ME' : 'MC';
  if (x < 0.62) return y > 0.72 ? 'MD' : y < 0.28 ? 'ME' : 'MEI';
  return y > 0.68 ? 'PD' : y < 0.32 ? 'PE' : x < 0.67 ? 'SA' : 'CA';
}
// vagas e desenho do clube (o desenho livre do técnico, se ele mexeu; senão o da formação)
const clubSlots = c => (c.tactic.slots && c.tactic.slots.length === 11 ? c.tactic.slots : SLOTS[c.tactic.form] || SLOTS['4-3-3']);
const clubXY = c => (c.tactic.pos && c.tactic.pos.length === 11 ? c.tactic.pos : FORM_XY[c.tactic.form] || FORM_XY['4-3-3']);
// instruções de time (cada escolha ganha de um lado e perde do outro)
const INSTR = {
  line: { baixa: 'Linha baixa', media: 'Linha média', alta: 'Linha alta' },
  tempo: { lento: 'Cadenciado', normal: 'Ritmo normal', rapido: 'Acelerado' },
  width: { fechado: 'Fechado', normal: 'Largura normal', aberto: 'Aberto pelas pontas' },
  pass: { curto: 'Passe curto', misto: 'Passe misto', direto: 'Bola longa' },
  // bola parada ensaiada
  ckR: { misto: 'Escanteio variado', '1pau': 'No 1º pau', '2pau': 'No 2º pau', area: 'Na marca do pênalti', curto: 'Curto' },
  fkR: { misto: 'Falta variada', direta: 'Chute direto', cruzada: 'Cruzada na área', ensaiada: 'Jogada ensaiada' },
  tf: { normal: 'Falta tática às vezes', sim: 'Parar o contra-ataque na falta', nao: 'Sem falta tática' },
  // instruções da v95
  cruz: { misto: 'Cruzamento variado', alto: 'Cruzamento alto', rasteiro: 'Cruzamento rasteiro' },
  mk: { nao: 'Marcação por zona', sim: 'Marcação individual no craque deles' },
  gkd: { misto: 'Reposição variada', curta: 'Saída curta com os zagueiros', longa: 'Goleiro joga longo' },
  perda: { normal: 'Ao perder: normal', contra: 'Ao perder: contrapressão', recompor: 'Ao perder: recompor' }
};
// o craque de cada time (quem mais ameaça): alvo da marcação individual
function starOf(W, xi) { let b = null, bv = 0; for (const id of xi) { const p = W.players[id]; if (!p || p.pos === 'GOL' || p.pos === 'DEF') continue; const v = attr(p, 0) + p.ovr * 0.3; if (v > bv) { bv = v; b = id; } } return b; }
// técnico do computador lê o adversário antes do jogo (só instruções de leitura de jogo; o resto da tática é dele)
function aiTactic(W, cl, op) {
  if (!cl || cl.mgr) return; const T = cl.tactic, OT = op.tactic;
  if (T.passBase === undefined) T.passBase = T.pass || 'misto';
  const st = starOf(W, op.xi), sp = st && W.players[st] ? attr(W.players[st], 0) : 0;
  T.mk = sp >= 85 ? 'sim' : 'nao';
  const fwd = cl.xi.map(id => W.players[id]).filter(p => p && p.pos === 'ATA'), fast = fwd.length && fwd.reduce((a, p) => a + attr(p, 3), 0) / fwd.length >= 74;
  T.pass = OT.line === 'alta' && fast ? 'direto' : T.passBase; // linha alta do rival + atacantes rápidos: bola nas costas
  const dr = (op.rep || 70) - (cl.rep || 70);
  T.perda = dr >= 8 ? 'recompor' : dr <= -8 ? 'contra' : 'normal';
  T.tf = dr >= 8 ? 'sim' : 'normal';
  const heads = cl.xi.map(id => W.players[id]).filter(p => p && p.pos === 'ATA' && attr(p, 3) >= 78).length;
  T.cruz = heads ? 'alto' : 'misto';
}
// quanto o jogador rende fora da posição dele (1 = na posição)
// posições parecidas quase não perdem nada (meia-esquerda joga de ponta-esquerda, lateral vira ala, etc.)
const NEAR = { LD: { MD: 0.95, PD: 0.88, LE: 0.9, ZAG: 0.88 }, LE: { ME: 0.95, PE: 0.88, LD: 0.9, ZAG: 0.88 }, ZAG: { VOL: 0.9, LD: 0.86, LE: 0.86 },
  VOL: { MC: 0.97, ZAG: 0.88 }, MC: { VOL: 0.96, MEI: 0.95, MD: 0.9, ME: 0.9 }, MEI: { MC: 0.95, SA: 0.95, MD: 0.92, ME: 0.92, PD: 0.9, PE: 0.9 }, MD: { PD: 0.97, LD: 0.9, ME: 0.93, MEI: 0.92, MC: 0.9 },
  ME: { PE: 0.97, LE: 0.9, MD: 0.93, MEI: 0.92, MC: 0.9 }, PD: { MD: 0.96, PE: 0.94, SA: 0.9, CA: 0.86 }, PE: { ME: 0.96, PD: 0.94, SA: 0.9, CA: 0.86 }, SA: { CA: 0.96, MEI: 0.95, PD: 0.9, PE: 0.9 }, CA: { SA: 0.96, PD: 0.86, PE: 0.86 } };
function fitPos(pp, slot) {
  if (pp === slot) return 1;
  if (pp === 'GOL' || slot === 'GOL') return 0.55;
  const n = NEAR[pp] && NEAR[pp][slot]; if (n) return n;
  if (GROUP[pp] === GROUP[slot]) return 0.84;
  return 0.76;
}
const slotsOf = f => SLOTS[f] || SLOTS['4-3-3'];
const ppOf = p => p.pp || ({ GOL: 'GOL', DEF: 'ZAG', MEI: 'MC', ATA: 'CA' })[p.pos] || 'MC';
// posição para quem não está na lista (base, gerados): sorteio com cara de elenco de verdade
const PP_DRAW = { GOL: ['GOL'], DEF: ['ZAG', 'ZAG', 'LD', 'LE'], MEI: ['VOL', 'MC', 'MC', 'MEI', 'MD', 'ME'], ATA: ['CA', 'CA', 'PD', 'PE', 'SA'] };
const STYLES = { defensivo: 'Defensivo', equilibrado: 'Equilibrado', ofensivo: 'Ofensivo', contra: 'Contra-ataque', posse: 'Toque de bola' };

// valor de mercado (€) e salário por rodada (€)
function valueOf(p) {
  const o = p.ovr, a = p.age;
  const af = a <= 19 ? 1.5 : a <= 22 ? 1.35 : a <= 25 ? 1.15 : a <= 28 ? 1.0 : a <= 30 ? 0.75 : a <= 32 ? 0.45 : 0.25;
  const pf = p.pot > o + 4 && a <= 23 ? 1 + (p.pot - o) * 0.03 : 1;
  const st = p.id ? STR5(p) : null, sf = st ? (st.sk === 5 ? 1.12 : 1) * (st.wf === 5 ? 1.07 : 1) : 1; // v168: 5 estrelas de drible ou de perna ruim deixam o jogador mais caro
  return Math.max(100000, Math.round(0.5e6 * Math.pow(1.21, o - 60) * af * pf * sf / 50000) * 50000);
}
const wageOf = p => Math.max(8000, Math.round(valueOf(p) * 0.0045 / 1000) * 1000);

// ---------- nomes para a base (jovens gerados) ----------
const FIRST = {
  pl: ['Jack', 'Harry', 'Oliver', 'Charlie', 'George', 'Alfie', 'Leo', 'Archie', 'Theo', 'Freddie', 'Kian', 'Tyler', 'Mason', 'Reggie', 'Jayden', 'Callum', 'Ethan', 'Noah', 'Rio', 'Kobe', 'Jude', 'Zack'],
  sa: ['Luca', 'Matteo', 'Lorenzo', 'Alessandro', 'Leonardo', 'Francesco', 'Andrea', 'Gabriele', 'Riccardo', 'Tommaso', 'Edoardo', 'Federico', 'Samuele', 'Davide', 'Pietro', 'Nicolò', 'Christian', 'Filippo', 'Simone', 'Kevin', 'Emanuele', 'Giorgio']
};
const LAST = {
  pl: ['Smith', 'Walker', 'Hughes', 'Clarke', 'Bennett', 'Harrison', 'Wright', 'Mitchell', 'Turner', 'Barnes', 'Fletcher', 'Okafor', 'Mensah', 'Doyle', 'Kelly', 'Morgan', 'Price', 'Reid', 'Shaw', 'Cole', 'Adeyemi', 'Knight', 'Palmer', 'Webb'],
  sa: ['Rossi', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Caruso', 'Ferrara', 'Galli']
};

const NAMES = {
  es: [['Pablo', 'Hugo', 'Álvaro', 'Mario', 'Iker', 'Javier', 'Unai', 'Marcos', 'Adrián', 'Raúl', 'Sergio', 'Nico'], ['García', 'López', 'Martín', 'Sánchez', 'Romero', 'Navarro', 'Torres', 'Ruiz', 'Gil', 'Molina', 'Ortega', 'Serrano']],
  de: [['Lukas', 'Jonas', 'Felix', 'Paul', 'Leon', 'Finn', 'Niklas', 'Tim', 'Moritz', 'Jannik', 'Elias', 'Ben'], ['Müller', 'Schmidt', 'Weber', 'Wagner', 'Becker', 'Hoffmann', 'Koch', 'Richter', 'Wolf', 'Neumann', 'Schulz', 'Krüger']],
  fr: [['Lucas', 'Hugo', 'Théo', 'Enzo', 'Nathan', 'Mathis', 'Rayan', 'Yanis', 'Jules', 'Noah', 'Adam', 'Kylian'], ['Martin', 'Bernard', 'Dubois', 'Moreau', 'Laurent', 'Lefebvre', 'Mercier', 'Fournier', 'Diallo', 'Traoré', 'Camara', 'Girard']],
  pt: [['João', 'Tiago', 'Diogo', 'Rafael', 'Gonçalo', 'Rodrigo', 'Martim', 'Tomás', 'Afonso', 'Duarte', 'Gustavo', 'Simão'], ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Costa', 'Oliveira', 'Rodrigues', 'Martins', 'Sousa', 'Fernandes', 'Gomes', 'Lopes']],
  nl: [['Daan', 'Sem', 'Lucas', 'Milan', 'Levi', 'Bram', 'Thijs', 'Jesse', 'Ruben', 'Stijn', 'Joep', 'Niek'], ['de Jong', 'Jansen', 'de Vries', 'van Dijk', 'Bakker', 'Visser', 'Smit', 'Meijer', 'Mulder', 'de Boer', 'Bos', 'Vos']],
  be: [['Arthur', 'Louis', 'Jules', 'Victor', 'Lars', 'Mathis', 'Senne', 'Wout', 'Noah', 'Rune', 'Jarne', 'Milan'], ['Peeters', 'Janssens', 'Maes', 'Jacobs', 'Mertens', 'Willems', 'Claes', 'Goossens', 'Wouters', 'De Smet', 'Lambert', 'Dupont']],
  sc: [['Callum', 'Lewis', 'Ryan', 'Kyle', 'Ross', 'Euan', 'Jamie', 'Fraser', 'Cameron', 'Liam', 'Rory', 'Scott'], ['Campbell', 'Stewart', 'MacDonald', 'Robertson', 'Thomson', 'Reid', 'Murray', 'Paterson', 'Ross', 'Fraser', 'Kerr', 'Hughes']],
  br: [['Gabriel', 'Lucas', 'Pedro', 'Matheus', 'Guilherme', 'Rafael', 'Vitor', 'Kauã', 'Enzo', 'Davi', 'Arthur', 'Ryan', 'Breno', 'Thiago', 'João', 'Caio'], ['Silva', 'Santos', 'Oliveira', 'Souza', 'Lima', 'Pereira', 'Ferreira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Carvalho', 'Araújo', 'Ribeiro', 'Gomes', 'Barbosa']],
  sam: [['Santiago', 'Mateo', 'Thiago', 'Benjamín', 'Joaquín', 'Facundo', 'Agustín', 'Nicolás', 'Tomás', 'Valentín', 'Juan Cruz', 'Bautista', 'Franco', 'Lautaro', 'Matías', 'Kevin'], ['González', 'Rodríguez', 'Fernández', 'López', 'Martínez', 'Gómez', 'Pérez', 'Díaz', 'Sosa', 'Álvarez', 'Romero', 'Benítez', 'Acosta', 'Medina', 'Herrera', 'Suárez']],
  tr: [['Emir', 'Yusuf', 'Kerem', 'Arda', 'Berat', 'Efe', 'Eren', 'Mert', 'Ömer', 'Burak', 'Can', 'Alp'], ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan']]
};
FIRST.ch = FIRST.pl; LAST.ch = LAST.pl;
NAMES.ksa = [['Abdullah', 'Mohammed', 'Fahad', 'Saud', 'Nawaf', 'Faisal', 'Turki', 'Sultan', 'Hamad', 'Khalid', 'Salem', 'Rayan'], ['Al-Harbi', 'Al-Ghamdi', 'Al-Otaibi', 'Al-Shehri', 'Al-Qahtani', 'Al-Dawsari', 'Al-Mutairi', 'Al-Zahrani', 'Al-Anazi', 'Hawsawi', 'Al-Malki', 'Al-Shammari']];
NAMES.egy = [['Mohamed', 'Ahmed', 'Mahmoud', 'Omar', 'Youssef', 'Karim', 'Mostafa', 'Hossam', 'Ziad', 'Amr', 'Hamza', 'Marwan'], ['Hassan', 'Ibrahim', 'El Sayed', 'Abdelaziz', 'Salah', 'Fathy', 'Gamal', 'Mansour', 'Adel', 'Hany', 'Ashraf', 'Kamal']];
NAMES.tun = [['Mohamed', 'Ahmed', 'Youssef', 'Aziz', 'Hamza', 'Ali', 'Seifeddine', 'Ghaith', 'Rayen', 'Wajdi', 'Elyes', 'Oussama'], ['Ben Ali', 'Trabelsi', 'Jaziri', 'Mathlouthi', 'Ben Salah', 'Gharbi', 'Hammami', 'Jebali', 'Sassi', 'Chaabani', 'Dridi', 'Ayari']];
NAMES.jpn = [['Haruto', 'Sota', 'Yuto', 'Riku', 'Kaito', 'Ren', 'Hayato', 'Takumi', 'Daiki', 'Kenta', 'Shun', 'Ryota'], ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Matsumoto']];
NAMES.kor = [['Min-jun', 'Seo-jun', 'Do-yun', 'Ji-ho', 'Ha-jun', 'Joon-woo', 'Hyun-woo', 'Ji-hoon', 'Seung-min', 'Tae-yang', 'Jae-won', 'Dong-hyun'], ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim', 'Han', 'Oh']];
NAMES.mex = [['Santiago', 'Diego', 'Luis', 'Carlos', 'José', 'Jesús', 'Alejandro', 'Emiliano', 'Iker', 'Héctor', 'Érick', 'Ángel'], ['Hernández', 'García', 'Martínez', 'López', 'González', 'Rodríguez', 'Pérez', 'Sánchez', 'Ramírez', 'Flores', 'Cruz', 'Torres']];
NAMES.rsa = [['Thabo', 'Sipho', 'Themba', 'Lebo', 'Teboho', 'Kagiso', 'Siyabonga', 'Bongani', 'Mandla', 'Tshepo', 'Kyle', 'Ethan'], ['Mokoena', 'Nkosi', 'Dlamini', 'Khumalo', 'Ndlovu', 'Mahlangu', 'Zulu', 'Molefe', 'Van Wyk', 'Williams', 'Ngcobo', 'Mabena']];
NAMES.sla = [['Marek', 'Jakub', 'Luka', 'Marko', 'Jan', 'Filip', 'Dominik', 'Nikola', 'Piotr', 'Dario', 'Matej', 'Stefan'], ['Novák', 'Horvat', 'Kovač', 'Nowak', 'Petrović', 'Kowalski', 'Svoboda', 'Marković', 'Wiśniewski', 'Šimek', 'Jovanović', 'Bondarenko']];
NAMES.nor = [['Erik', 'Magnus', 'Oskar', 'Emil', 'Mikkel', 'Jonas', 'Andreas', 'Henrik', 'Viktor', 'Sander', 'Kasper', 'Joakim'], ['Hansen', 'Johansen', 'Andersen', 'Larsen', 'Nilsen', 'Pedersen', 'Lindqvist', 'Eriksson', 'Berg', 'Nielsen', 'Haugen', 'Karlsson']];
NAMES.gre = [['Giorgos', 'Nikos', 'Dimitris', 'Kostas', 'Panagiotis', 'Christos', 'Yannis', 'Thanasis', 'Lazaros', 'Stelios', 'Petros', 'Manolis'], ['Papadopoulos', 'Karagounis', 'Georgiou', 'Nikolaidis', 'Katsouranis', 'Vlachos', 'Mitroglou', 'Samaras', 'Fortounis', 'Siopis', 'Bakasetas', 'Tzolis']];
NAMES.hun = [['Bence', 'Dávid', 'Máté', 'Ádám', 'Gábor', 'Andrei', 'Florin', 'Mihai', 'Ilie', 'Rauf', 'Aslan', 'Tomas'], ['Nagy', 'Kovács', 'Szabó', 'Tóth', 'Popescu', 'Ionescu', 'Dumitru', 'Mammadov', 'Aliyev', 'Petrauskas', 'Kazlauskas', 'Stoica']];
NAMES.il = [['Eli', 'Yossi', 'Omer', 'Itay', 'Noam', 'Tal', 'Dor', 'Ido', 'Guy', 'Eyal', 'Amit', 'Lior'], ['Cohen', 'Levi', 'Mizrahi', 'Peretz', 'Biton', 'Avraham', 'Dahan', 'Friedman', 'Azulay', 'Katz', 'Malka', 'Ben David']];
const PAD_NAMES = { at: 'de', ch: 'de', cz: 'sla', sk: 'sla', hr: 'sla', rs: 'sla', pl: 'sla', ua: 'sla', bg: 'sla', dk: 'nor', no: 'nor', se: 'nor', fi: 'nor', gr: 'gre', hu: 'hun', ro: 'hun', az: 'hun', kz: 'hun', cy: 'gre', lt: 'hun', il: 'il', ie: 'sc', uy: 'sam', co: 'sam', cl: 'sam', py: 'sam', ec: 'sam', pe: 'sam', bo: 'sam', ve: 'sam' };
const padNames = cc => NAMES[cc] || NAMES[PAD_NAMES[cc]] || NAMES.sam;
const nameFor = c => { const n = NAMES[c.cc] || (PAD_NAMES[c.cc] ? NAMES[PAD_NAMES[c.cc]] : null) || (c.lg === 'am' || c.lg === 'ar' ? NAMES.sam : null); return n ? pick(n[0]) + ' ' + pick(n[1]) : pick(FIRST[c.lg] || FIRST.pl) + ' ' + pick(LAST[c.lg] || LAST.pl); };

// ---------- mundo novo ----------
const ALL_CLUBS = () => [...CLUBS, ...CH_CLUBS, ...DE_CLUBS, ...ES_CLUBS, ...FR_CLUBS, ...PT_CLUBS, ...NL_CLUBS, ...TR_CLUBS, ...BRA_NEW, ...AR_CLUBS, ...EU_ALL, ...AM_ALL, ...WD_CLUBS];
function newWorld(id, name) { const W = world0(id, name); for (const c of ALL_CLUBS()) addClub(W, c); return world1(W); }
// v238: a mesma criação, em pedaços — o servidor continua respondendo quem já está jogando (antes todo mundo caía)
async function newWorldA(id, name) { const W = world0(id, name); let n = 0; for (const c of ALL_CLUBS()) { addClub(W, c); if (++n % 6 === 0) await new Promise(ok => setImmediate(ok)); } return world1(W); }
function world0(id, name) {
  return { v: 4, id, name, created: Date.now(), season: 2026, round: 0, clubs: {}, players: {}, nid: 1, fixtures: {}, results: {}, news: [], hist: [], managers: {}, offers: [], scorers: {} };
}
function world1(W) {
  applyMoved(W, [...CH_MOVED, ...WD_MOVED]);
  // quem subiu para a Série A 2027 chega reforçado (os elencos da Série B vêm com notas calculadas, mais baixas)
  for (const [id, up] of Object.entries({ nov: 5, jdu: 4, vno: 4, for: 3 })) if (W.clubs[id]) for (const pid of W.clubs[id].squad) { const p = W.players[pid]; p.ovr = Math.min(80, p.ovr + up); p.pot = Math.max(p.pot, p.ovr); p.wage = wageOf(p); }
  for (const c of Object.values(W.clubs)) autoLineup(W, c);
  for (const c of Object.values(W.clubs)) { c.board = 60; c.fans = 60; }
  setGoals(W);
  newSeasonFixtures(W);
  makeCups(W, null);
  makeDom(W, null);
  makeFa(W); makeIc(W);
  W.domHist = []; W.wcHist = [];
  for (const c of Object.values(W.clubs)) ensureNums(W, c);
  W.v = 17;
  return W;
}
// caixa "normal" de um clube pela reputação (o mesmo da criação do mundo)
// fator de caixa da liga (sauditas têm muito dinheiro; os outros convidados do Mundial, pouco)
const cashF = (lg, cc) => (lg === 'eu' ? 1.4 : lg === 'wd' ? (cc === 'ksa' ? 2.2 : cc === 'usa' ? 0.9 : 0.4) : lg === 'am' || lg === 'ar' ? 0.4 : lg === 'br' ? 0.45 : lg === 'bb' ? 0.25 : lg === 'ch' ? 0.35 : lg === 'pt' || lg === 'nl' ? 0.55 : lg === 'tr' ? 0.65 : 1);
const cashTarget = c => Math.round((5 + Math.pow(c.rep / 10, 3) * 0.15) * cashF(c.lg, c.cc) * 1e6 / 1e5) * 1e5;
// clube (das ligas ou convidado: europeu lg 'eu', sul-americano lg 'am') com elenco
function addClub(W, c) {
  {
    const [cid, lg, nm, short, c1, c2, std, cap, rep, squad, cc, conf] = c;
    const eu = lg === 'eu', am = lg === 'am', slash = lg === 'br' || lg === 'bb' || lg === 'de' || lg === 'es' || lg === 'fr' || lg === 'pt' || lg === 'nl' || lg === 'tr' || lg === 'ar' || lg === 'ch' || lg === 'wd' || am;
    const club = { id: cid, lg, cc: cc || lg, name: nm, short, c1, c2, std, cap, rep, cash: Math.round((5 + Math.pow(rep / 10, 3) * 0.15) * cashF(lg, cc) * 1e6 / 1e5) * 1e5, ticket: (eu ? 50 : am ? 22 : lg === 'wd' ? 30 : LEAGUES[lg].ticket) + Math.round((rep - 70) * 0.6),
      train: rep >= 85 ? 4 : rep >= 72 ? 3 : 2, acad: rep >= 85 ? 4 : rep >= 70 ? 3 : 2, tactic: { form: '4-3-3', style: 'equilibrado', press: false }, xi: [], bench: [], squad: [], youth: [],
      st: { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] }, build: null, fin: { last: null, season: { in: 0, out: 0 } } };
    if (conf) club.conf = conf;
    W.clubs[cid] = club;
    const groups = squad.split('|').map(s => s.trim());
    for (const g of groups) {
      const key = g[0], names = g.slice(2).split(';').map(x => x.trim()).filter(Boolean);
      names.forEach((raw, k) => {
        // Brasileirão: "Nome/posição/geral/idade"
        const [n, ppIn, oIn, aIn, natIn] = raw.split('/').map(x => x.trim());
        const r = seeded(hash(n + cid)), star = oIn ? [Number(oIn), Number(aIn) || irnd(20, 31, r)] : slash && !EU_IDS.has(cid) ? null : (EU_IDS.has(cid) && EU_STARS[n]) || STARS[n];
        const base = 47 + rep * 0.3 - k * (key === 'G' ? 4 : 0.7);
        const ovr = star ? star[0] : clamp(Math.round(base + rnd(-4, 3, r)), 52, 83);
        const age = star ? star[1] : clamp(Math.round(rnd(19, 31, r) + (ovr > 74 ? 2 : 0)), 17, 36);
        const pot = age <= 23 ? clamp(ovr + irnd(2, 14 - Math.max(0, age - 19) * 2, r), ovr, 94) : ovr;
        const pp = ppIn && GROUP[ppIn] ? ppIn : posFor(n, key, cid);
        addPlayer(W, { n, pos: GROUP[pp], pp, age, ovr, pot, cl: cid, nat: natIn || '' });
      });
    }
    // elenco curto (algumas listas públicas vêm incompletas): completa com jogadores gerados pela força do clube
    if (lg === 'ar' || c[12] === 'pad') {
      const NM = lg === 'ar' ? NAMES.sam : padNames(cc), r = seeded(hash('pad' + cid)), need = { GOL: 3, DEF: 7, MEI: 6, ATA: 4 }, PPS = { GOL: ['GOL'], DEF: ['ZAG', 'LD', 'ZAG', 'LE'], MEI: ['VOL', 'MC', 'MEI'], ATA: ['CA', 'PD', 'PE'] };
      for (const g of Object.keys(need)) {
        let have = club.squad.filter(id => W.players[id].pos === g).length, k = 0;
        while (have < need[g] || (g === 'MEI' && club.squad.length < 22)) {
          const pp = PPS[g][k++ % PPS[g].length], ovr = clamp(Math.round(47 + rep * 0.3 - 4 + rnd(-4, 2, r)), 52, 78), age = irnd(19, 30, r);
          addPlayer(W, { n: pick(NM[0], r) + ' ' + pick(NM[1], r), pos: g, pp, age, ovr, pot: age <= 23 ? ovr + irnd(2, 8, r) : ovr, cl: cid });
          have++;
        }
      }
    }
    // base: 5 garotos de cada clube
    for (let i = 0; i < 5; i++) youthPlayer(W, club);
    autoLineup(W, club);
    club.board = 60; club.fans = 60;
  }
}
// atributos (Ataque, Defesa, Passe, Físico, Goleiro): desvio fixo em relação ao geral; o geral evolui e eles acompanham
const AT = ['atk', 'def', 'pas', 'fis', 'gol'];
function makeAt(p, r) {
  r = r || seeded(hash(p.n + p.pos + p.id));
  const n = (a, b) => Math.round(rnd(a, b, r));
  if (p.pos === 'GOL') return [n(-45, -30), n(-18, -8), n(-22, -8), n(-10, 2), n(0, 4)];
  if (p.pos === 'DEF') return [n(-20, -6), n(1, 6), n(-10, 2), n(-4, 5), -55];
  if (p.pos === 'MEI') return [n(-8, 3), n(-14, -1), n(1, 6), n(-5, 3), -55];
  return [n(1, 7), n(-32, -14), n(-12, 1), n(-4, 5), -55];
}
const attr = (p, k) => clamp(Math.round(p.ovr + (p.at ? p.at[k] : 0)), 15, 99);
const attrs = p => p.at.map((_, k) => attr(p, k));
// janela de transferências: rodadas 1–6 (verão) e 19–24 (inverno); a última rodada de cada uma é o "último dia"
const windowOpen = r => r <= 5 || (r >= 18 && r <= 23); // janela: 6 rodadas no começo e 6 no meio (era 4 e 4)
const lastDay = r => r === 5 || r === 23;
const nextWindow = r => (r < 18 ? 18 : 38);
// metas da diretoria pela força do elenco (reputação) dentro da liga
const GOALS = [[1, 'Ser campeão'], [4, 'Ficar no top 4'], [6, 'Ficar no top 6'], [10, 'Terminar na metade de cima'], [14, 'Terminar entre os 14 primeiros'], [17, 'Não ficar entre os 3 últimos']];
function setGoals(W) {
  for (const lg of Object.keys(LEAGUES)) {
    const cs = Object.values(W.clubs).filter(c => c.lg === lg);
    cs.sort((a, b) => b.rep - a.rep).forEach((c, i) => {
      const k = cs.length > 20 ? Math.ceil((i + 1) * 20 / cs.length) : i + 1, pos = k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17;
      c.goal = goalFor(lg, pos, cs.length);
    });
  }
}
// metas: na Série A o perigo agora é cair (Z-4); na Série B o sonho é subir (G-4)
function goalFor(lg, pos, n = 20) {
  // liga de 30: metade de cima = 15º, 'entre os 14' vira 'entre os 20', 3 últimos = 27º
  if (n > 20 && pos === 10) return { pos: Math.round(n / 2), t: 'Terminar na metade de cima' };
  if (n > 20 && pos === 14) return { pos: n - 10, t: `Terminar entre os ${n - 10} primeiros` };
  if (n > 20 && pos === 17) return { pos: n - 3, t: 'Não ficar entre os 3 últimos' };
  if (lg === 'ar' && pos === 6) return { pos: 9, t: 'Ir à Sul-Americana (top 9)' };
  if (lg === 'ar' && pos === 4) return { pos: 5, t: 'Ir à Libertadores (top 5)' };
  if (pos === 17 && n < 20) return { pos: n - 3, t: 'Não ficar entre os 3 últimos' };
  if (lg === 'br' && pos === 17) return { pos: 16, t: 'Não cair para a Série B' };
  if (lg === 'ch' && pos === 1) return { pos: 1, t: 'Ser campeão da Championship' };
  if (lg === 'ch' && pos === 2) return { pos: 2, t: 'Subir direto para a Premier League (top 2)' };
  if (lg === 'ch' && pos <= 6) return { pos: 6, t: 'Ir para o play-off de acesso (top 6)' };
  if (lg === 'pl' && pos === 17) return { pos: 17, t: 'Não cair para a Championship' };
  if (lg === 'bb' && pos === 1) return { pos: 1, t: 'Ser campeão da Série B' };
  if (lg === 'bb' && pos === 4) return { pos: 4, t: 'Subir para a Série A (G-4)' };
  return { pos, t: GOALS.find(g => g[0] === pos)[1] };
}
// carreiras salvas antes destas novidades ganham os campos novos
function migrate(W) {
  if ((W.v || 1) >= 17) return W;
  if ((W.v || 1) === 1) {
    for (const p of Object.values(W.players)) { if (!p.at) p.at = makeAt(p); if (p.ct == null) p.ct = irnd(1, 4); if (p.idle == null) p.idle = 0; }
    for (const c of Object.values(W.clubs)) { if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; }
    setGoals(W);
    W.v = 2;
  }
  if (W.v === 2) migrate3(W);
  if (W.v === 3) migrate4(W);
  if (W.v === 4) migrate5(W);
  if (W.v === 5) migrate6(W);
  if (W.v === 6) migrate7(W);
  if (W.v === 7) migrate8(W);
  if (W.v === 8) migrate9(W);
  if (W.v === 9) migrate10(W);
  if (W.v === 10) migrate11(W);
  if (W.v === 11) migrate12(W);
  if (W.v === 12) migrate13(W);
  if (W.v === 13) migrate14(W);
  if (W.v === 14) migrate15(W);
  if (W.v === 15) migrate16(W);
  if (W.v === 16) migrate17(W);
  return W;
}
// v17: Liga Portugal, Eredivisie e Süper Lig + copas nacionais. Os grandes que eram convidados (Benfica, Porto, Sporting, Ajax, PSV,
// Galatasaray, Fenerbahçe, Braga, Vitória, Feyenoord, AZ, Twente, Utrecht, Beşiktaş, Trabzonspor e Başakşehir) passam para a liga com o elenco que já tinham;
// os outros entram com os elencos novos; rodadas que já passaram são jogadas na hora; a copa nacional entra se as copas nacionais ainda não começaram.
function migrate17(W) {
  for (const [lg, list, from] of XL) {
    for (const id of from) if (W.clubs[id]) W.clubs[id].lg = lg;
    for (const c of list) { if (W.clubs[c[0]]) { W.clubs[c[0]].lg = lg; W.clubs[c[0]].cc = lg; } else addClub(W, c); }
    const ids = Object.values(W.clubs).filter(c => c.lg === lg).map(c => c.id);
    for (const id of ids) { const c = W.clubs[id]; if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; c.st = c.st && c.st.P ? c.st : { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] }; if (!c.xi || !c.xi.length) autoLineup(W, c); ensureNums(W, c); }
    const cs = Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.rep - a.rep);
    cs.forEach((c, i) => { if (c.goal && c.mgr) return; const k = i + 1; c.goal = goalFor(lg, k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17, cs.length); });
    if (!W.fixtures[lg]) {
      W.fixtures[lg] = leagueFixtures(ids.slice().sort(() => R() - 0.5));
      W.results[lg] = W.fixtures[lg].map(r => r.map(() => null));
      for (let r = 0; r < Math.min(W.round, ROUNDS); r++) {
        const ms = W.fixtures[lg][r].map(([h, a]) => newMatch(W, lg, h, a));
        for (const M of ms) { let k = 0; while (!M.done && k++ < 140) stepMatch(W, M); }
        W.results[lg][r] = ms.map(M => [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]);
      }
    }
    if (W.dom && !W.dom[lg] && W.dom.season === W.season && W.dom.day === 0) {
      const order = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep), nSeed = 32 - order.length;
      W.dom[lg] = { seeded: order.slice(0, nSeed), rounds: [pairs(order.slice(nSeed).sort(() => R() - 0.5))], champ: null, out: {} };
    }
  }
  W.v = 17;
}
// v16: copas no formato real (36 clubes na fase de liga das europeias, 32 em 8 grupos nas sul-americanas) + convidados novos.
// Se as copas desta temporada ainda não começaram, já viram o formato novo; se já começaram, terminam no formato antigo.
function migrate16(W) {
  for (const c of [...EU2_CLUBS, ...AM2_CLUBS]) if (!W.clubs[c[0]]) addClub(W, c);
  for (const c of Object.values(W.clubs)) { if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; }
  for (const c of [...EU2_CLUBS, ...AM2_CLUBS]) ensureNums(W, W.clubs[c[0]]);
  const C = W.cups;
  if (C && C.season === W.season && C.day === 0 && W.round <= CUP_DAYS2[0] && !C.fmt) {
    makeCups(W, null);
  }
  /* v217: save antigo com a Conference começando no 3º dia: se ela ainda não começou, refaz com 8 rodadas desde já (mesmos times) */
  if (C && C.fmt === 2 && C.uecl && C.uecl.fmt === 'lp' && C.uecl.first === 2 && C.day === 0 && !(C.uecl.res || []).length) C.uecl = newLP(W, C.uecl.teams.slice(0, 36), 8, 0);
  W.v = 16;
}
// v15: Conference League (entra já se as copas europeias ainda não começaram; senão na próxima temporada)
function migrate15(W) {
  const C = W.cups;
  if (C && C.season === W.season && C.day === 0 && !C.uecl && C.ucl && C.uel) {
    const taken = new Set([...C.ucl.teams, ...C.uel.teams]), lgs = EUL.filter(lg => Object.values(W.clubs).some(c => c.lg === lg));
    const ids = [];
    for (const lg of lgs) ids.push(...Object.values(W.clubs).filter(c => c.lg === lg && !taken.has(c.id)).sort((a, b) => b.rep - a.rep).slice(0, 2).map(c => c.id));
    ids.push(...Object.values(W.clubs).filter(c => c.lg === 'eu' && !taken.has(c.id) && !ids.includes(c.id)).sort((a, b) => b.rep - a.rep).map(c => c.id).slice(0, Math.max(0, 16 - ids.length)));
    ids.push(...Object.values(W.clubs).filter(c => lgs.includes(c.lg) && !taken.has(c.id) && !ids.includes(c.id)).sort((a, b) => b.rep - a.rep).map(c => c.id).slice(0, Math.max(0, 16 - ids.length)));
    if (ids.length >= 16) { C.uecl = newCup(W, ids.slice(0, 16)); for (const id of C.uecl.teams) W.clubs[id].cash += CUPS.uecl.prize.join; }
  }
  W.v = 15;
}
// v14: Championship (24 clubes), FA Cup, convidados dos Mundiais, Copa Intercontinental e Mundial de Clubes
function migrate14(W) {
  for (const c of [...CH_CLUBS, ...WD_CLUBS]) if (!W.clubs[c[0]]) addClub(W, c);
  applyMoved(W, [...CH_MOVED, ...WD_MOVED]);
  const ids = Object.values(W.clubs).filter(c => c.lg === 'ch').map(c => c.id);
  for (const id of ids) { const c = W.clubs[id]; if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; }
  const cs = Object.values(W.clubs).filter(c => c.lg === 'ch').sort((a, b) => b.rep - a.rep);
  cs.forEach((c, i) => { if (c.goal && c.mgr) return; const k = Math.ceil((i + 1) * 20 / cs.length); c.goal = goalFor('ch', k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17, cs.length); });
  if (!W.mid) {
    chFixtures(W, ids.slice().sort(() => R() - 0.5));
    // o que já passou da temporada é jogado na hora (sábados e meio de semana, na ordem)
    const sim = (pairsList) => pairsList.map(([h, a]) => { const M = newMatch(W, 'ch', h, a); let k = 0; while (!M.done && k++ < 140) stepMatch(W, M); return [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]; });
    const upto = Math.min(W.round, ROUNDS);
    // entre um jogo e outro o elenco se recupera (são rodadas que já passaram)
    const rest = () => { for (const id of ids) { const c = W.clubs[id]; for (const pid of c.squad) { const p = W.players[pid]; p.inj = 0; p.sus = 0; p.fit = 100; p.load = 0; p.yc = 0; } autoLineup(W, c); } };
    for (let r = 0; r < upto; r++) {
      const k = CH_MID.indexOf(r); if (k >= 0) { rest(); W.mid.res[k] = sim(W.mid.fix[k]); }
      rest(); W.results.ch[r] = sim(W.fixtures.ch[r]);
    }
    rest();
    W.mid.day = W.round >= PO_DAYS[0] ? MID_DAYS.length : CH_MID.filter(x => x < W.round).length;
  }
  if (!W.fa && W.round <= FA_DAYS[0]) makeFa(W);
  if (!W.ic) makeIc(W);
  W.wcHist = W.wcHist || [];
  for (const c of Object.values(W.clubs)) ensureNums(W, c);
  W.v = 14;
}
// v13: Ligue 1 (PSG e Olympique de Marseille deixam de ser convidados) e Copa da França; rodadas que já passaram são jogadas na hora
function migrate13(W) {
  for (const id of FR_FROM_EU) if (W.clubs[id]) W.clubs[id].lg = 'fr';
  for (const c of FR_CLUBS) if (!W.clubs[c[0]]) addClub(W, c);
  const ids = Object.values(W.clubs).filter(c => c.lg === 'fr').map(c => c.id);
  for (const id of ids) { const c = W.clubs[id]; if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; c.st = c.st && c.st.P ? c.st : { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] }; }
  const cs = Object.values(W.clubs).filter(c => c.lg === 'fr').sort((a, b) => b.rep - a.rep);
  cs.forEach((c, i) => { if (c.goal && c.mgr) return; const k = i + 1; c.goal = goalFor('fr', k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17, cs.length); });
  if (!W.fixtures.fr) {
    W.fixtures.fr = leagueFixtures(ids.slice().sort(() => R() - 0.5));
    W.results.fr = W.fixtures.fr.map(r => r.map(() => null));
    for (let r = 0; r < Math.min(W.round, ROUNDS); r++) {
      const ms = W.fixtures.fr[r].map(([h, a]) => newMatch(W, 'fr', h, a));
      for (const M of ms) { let k = 0; while (!M.done && k++ < 140) stepMatch(W, M); }
      W.results.fr[r] = ms.map(M => [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]);
    }
  }
  // Copa da França entra já se as copas nacionais desta temporada ainda não começaram
  if (W.dom && !W.dom.fr && W.dom.season === W.season && W.dom.day === 0) {
    const order = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep), nSeed = 32 - order.length;
    W.dom.fr = { seeded: order.slice(0, nSeed), rounds: [pairs(order.slice(nSeed).sort(() => R() - 0.5))], champ: null, out: {} };
  }
  W.v = 13;
}
// v12: jogadores emprestados que tinham ficado de fora dos elencos brasileiros (Robert Renan, Cuiabano, Cuesta e Rojas no Vasco, Gabigol no Santos…)
const LOANS_2026 = {"vas": [["M", "Johan Rojas/MEI/75/24"], ["D", "Robert Renan/ZAG/74/22"], ["D", "Carlos Cuesta/ZAG/75/27"], ["D", "Cuiabano/LE/74/23"]], "cru": [["D", "Matías Viña/LE/75/29"], ["F", "Bruno Rodrigues/SA/73/29"], ["F", "Wesley Gassova/CA/69/21"], ["F", "Luciano Rodríguez/CA/77/23"], ["F", "João Costa/PD/66/21"]], "bah": [["F", "Everaldo/CA/71/35"], ["F", "Kike Olivera/PD/72/24"], ["M", "Lautaro López/MC/70/24"]], "san": [["F", "Gabriel Barbosa/CA/77/30"], ["M", "Gabriel Menino/MC/74/26"]], "cam": [["M", "Kevin Castaño/MC/75/26"], ["F", "Thiago Borbas/CA/70/24"], ["M", "Tomás Pérez/MC/73/21"]], "cor": [["M", "Allan/VOL/73/35"], ["F", "Kaio César/PD/74/22"], ["M", "Matheus Pereira/MEI/68/22"]], "cfc": [["M", "Nicolás Fonseca/VOL/72/27"], ["F", "Joaquín Lavega/PE/72/22"], ["G", "Keiller/GOL/70/28"], ["F", "Keno/PD/72/37"], ["D", "JP Chermont/LD/70/20"], ["F", "Renato Marques/CA/69/23"]], "vit": [["F", "Alex Bruno/CA/68/27"], ["D", "Ramon/LE/69/25"], ["F", "Lucas Silva/PE/68/27"], ["D", "Fabiano/LD/68/26"], ["D", "Jamerson/LE/70/28"], ["D", "Darlan/ZAG/64/24"], ["D", "Luan Cândido/LE/72/25"], ["D", "Nathan Mendes/LD/68/24"], ["F", "Ignacio Laquintana/PE/71/27"], ["M", "Zé Vitor/VOL/66/24"]], "rem": [["D", "Matheus Alexandre/LD/68/26"], ["M", "Patrick/MC/70/33"], ["F", "Gabriel Poveda/CA/68/25"], ["D", "João Lucas/LD/66/22"], ["F", "Andrés González/CA/64/22"]], "sao": [["D", "Pedro Lima/ZAG/70/20"]], "sci": [["F", "Niclas Eliasson/PD/74/31"]], "for": [["M", "Ryan/MC"]], "cha": [["M", "Robert Santos/VOL/66/22"], ["M", "Camilo/MC/70/28"], ["F", "Franco Rossi/CA/66/22"], ["G", "Matheus Aurélio/GOL/62/24"], ["F", "Kevin Ramírez/PE/66/27"], ["F", "Ênio/PD/68/24"], ["M", "Miguel Carvalho/MC/62/20"]], "jdu": [["F", "Juan Christian/PE"], ["D", "Gabriel Pinheiro/ZAG"]], "vno": [["D", "Breno Bora/LD"]], "nov": [["M", "Matheus Bianqui/VOL"], ["D", "Maykon Jesus/LE"]]};
function migrate12(W) {
  for (const [cid, list] of Object.entries(LOANS_2026)) {
    const c = W.clubs[cid]; if (!c) continue;
    for (const [key, raw] of list) {
      const [n, pp, o, a] = raw.split('/');
      if (c.squad.some(id => W.players[id] && W.players[id].n === n) || c.squad.length >= 36) continue;
      const r = seeded(hash(n + cid)), ovr = o ? Number(o) : clamp(Math.round(47 + c.rep * 0.3 - 3 + rnd(-4, 3, r)), 52, 80), age = a ? Number(a) : irnd(20, 30, r);
      const p = addPlayer(W, { n, pos: GROUP[pp] || POS[key], pp: GROUP[pp] ? pp : null, age, ovr, pot: age <= 23 ? ovr + irnd(2, 8, r) : ovr, cl: cid });
      p.ct = 1; // emprestado até o fim da temporada
    }
    ensureNums(W, c);
    if (!c.mgr) autoLineup(W, c);
  }
  W.v = 12;
}
// v11: Campeonato Argentino (River, Boca, Racing, Estudiantes, Rosario Central e Lanús deixam de ser convidados)
function migrate11(W) {
  for (const id of AR_FROM_AM) if (W.clubs[id]) W.clubs[id].lg = 'ar';
  for (const c of AR_CLUBS) if (!W.clubs[c[0]]) addClub(W, c);
  const ids = Object.values(W.clubs).filter(c => c.lg === 'ar').map(c => c.id);
  for (const id of ids) { const c = W.clubs[id]; if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; c.st = c.st && c.st.P ? c.st : { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] }; }
  const cs = Object.values(W.clubs).filter(c => c.lg === 'ar').sort((a, b) => b.rep - a.rep);
  cs.forEach((c, i) => { const k = Math.ceil((i + 1) * 20 / cs.length); c.goal = goalFor('ar', k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17, cs.length); });
  if (!W.fixtures.ar) {
    W.fixtures.ar = leagueFixtures(ids.slice().sort(() => R() - 0.5));
    W.results.ar = W.fixtures.ar.map(r => r.map(() => null));
    for (let r = 0; r < Math.min(W.round, ROUNDS); r++) {
      const ms = W.fixtures.ar[r].map(([h, a]) => newMatch(W, 'ar', h, a));
      for (const M of ms) { let k = 0; while (!M.done && k++ < 140) stepMatch(W, M); }
      W.results.ar[r] = ms.map(M => [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]);
    }
  }
  W.v = 11;
}
// v10: LaLiga (Real Madrid, Barcelona, Atlético e Villarreal deixam de ser convidados) e Copa do Rei
function migrate10(W) {
  for (const id of ES_FROM_EU) if (W.clubs[id]) W.clubs[id].lg = 'es';
  for (const c of ES_CLUBS) if (!W.clubs[c[0]]) addClub(W, c);
  const ids = Object.values(W.clubs).filter(c => c.lg === 'es').map(c => c.id);
  for (const id of ids) { const c = W.clubs[id]; if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; c.st = c.st && c.st.P ? c.st : { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] }; }
  const cs = Object.values(W.clubs).filter(c => c.lg === 'es').sort((a, b) => b.rep - a.rep);
  cs.forEach((c, i) => { const k = i + 1; c.goal = goalFor('es', k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17, cs.length); });
  if (!W.fixtures.es) {
    W.fixtures.es = leagueFixtures(ids.slice().sort(() => R() - 0.5));
    W.results.es = W.fixtures.es.map(r => r.map(() => null));
    for (let r = 0; r < Math.min(W.round, ROUNDS); r++) {
      const ms = W.fixtures.es[r].map(([h, a]) => newMatch(W, 'es', h, a));
      for (const M of ms) { let k = 0; while (!M.done && k++ < 140) stepMatch(W, M); }
      W.results.es[r] = ms.map(M => [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]);
    }
  }
  // Copa do Rei entra já se as copas nacionais desta temporada ainda não começaram
  if (W.dom && !W.dom.es && W.dom.season === W.season && W.dom.day === 0) {
    const order = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep), nSeed = 32 - order.length;
    W.dom.es = { seeded: order.slice(0, nSeed), rounds: [pairs(order.slice(nSeed).sort(() => R() - 0.5))], champ: null, out: {} };
  }
  W.v = 10;
}
// v9: Bundesliga (Bayern, Dortmund, Leverkusen e Eintracht deixam de ser convidados) e Copa da Alemanha
function migrate9(W) {
  for (const id of DE_FROM_EU) if (W.clubs[id]) W.clubs[id].lg = 'de';
  for (const c of DE_CLUBS) if (!W.clubs[c[0]]) addClub(W, c);
  const ids = Object.values(W.clubs).filter(c => c.lg === 'de').map(c => c.id);
  for (const id of ids) { const c = W.clubs[id]; if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; c.st = c.st && c.st.P ? c.st : { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] }; }
  const cs = Object.values(W.clubs).filter(c => c.lg === 'de').sort((a, b) => b.rep - a.rep);
  cs.forEach((c, i) => { const k = i + 1; c.goal = goalFor('de', k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17, cs.length); });
  if (!W.fixtures.de) {
    W.fixtures.de = leagueFixtures(ids.slice().sort(() => R() - 0.5));
    W.results.de = W.fixtures.de.map(r => r.map(() => null));
    for (let r = 0; r < Math.min(W.round, ROUNDS); r++) {
      const ms = W.fixtures.de[r].map(([h, a]) => newMatch(W, 'de', h, a));
      for (const M of ms) { let k = 0; while (!M.done && k++ < 140) stepMatch(W, M); }
      W.results.de[r] = ms.map(M => [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]);
    }
  }
  // Copa da Alemanha entra já se as copas nacionais desta temporada ainda não começaram
  if (W.dom && !W.dom.de && W.dom.season === W.season && W.dom.day === 0) {
    const order = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep), nSeed = 32 - order.length;
    W.dom.de = { seeded: order.slice(0, nSeed), rounds: [pairs(order.slice(nSeed).sort(() => R() - 0.5))], champ: null, out: {} };
  }
  W.v = 9;
}
// v8: Série B (20 clubes) entra já nesta temporada (rodadas que passaram são jogadas na hora); rebaixamento no fim da temporada
function migrate8(W) {
  for (const c of BB_CLUBS) if (!W.clubs[c[0]]) addClub(W, c);
  const ids = BB_CLUBS.map(c => c[0]).filter(id => W.clubs[id] && W.clubs[id].lg === 'bb');
  for (const id of ids) { const c = W.clubs[id]; if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; }
  Object.values(W.clubs).filter(c => c.lg === 'bb').sort((a, b) => b.rep - a.rep).forEach((c, i) => { const k = i + 1; c.goal = goalFor('bb', k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17); });
  for (const c of Object.values(W.clubs)) if (c.lg === 'br' && c.goal && c.goal.pos === 17) c.goal = goalFor('br', 17);
  if (!W.fixtures.bb) {
    W.fixtures.bb = roundRobin(ids.slice().sort(() => R() - 0.5));
    W.results.bb = W.fixtures.bb.map(r => r.map(() => null));
    for (let r = 0; r < Math.min(W.round, ROUNDS); r++) {
      const ms = W.fixtures.bb[r].map(([h, a]) => newMatch(W, 'bb', h, a));
      for (const M of ms) { let k = 0; while (!M.done && k++ < 140) stepMatch(W, M); }
      W.results.bb[r] = ms.map(M => [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]);
    }
  }
  W.v = 8;
}
// v7: convidados sul-americanos + Libertadores e Sul-Americana (se as copas desta temporada já começaram, entram na próxima)
function migrate7(W) {
  for (const c of AM_CLUBS) if (!W.clubs[c[0]]) addClub(W, c);
  if (W.cups && W.cups.season === W.season && W.cups.day === 0 && !W.cups.lib) makeAmCupsOld(W, null);
  W.v = 7;
}
// v3: convidados europeus + Champions e Europa League (se a temporada já passou do 1º dia de copa, começa na próxima)
function migrate3(W) {
  for (const c of EU_CLUBS) if (!W.clubs[c[0]]) addClub(W, c);
  for (const c of Object.values(W.clubs)) if (!c.cc) c.cc = c.lg;
  if (!W.cupHist) W.cupHist = [];
  if (W.round <= CUP_DAYS[0]) makeCups(W, null); else W.cups = null;
  W.v = 3;
}
// v4: copas nacionais e números de camisa
function migrate4(W) {
  if (W.round <= DOM_DAYS[0]) makeDom(W, null); else W.dom = null;
  if (!W.domHist) W.domHist = [];
  for (const c of Object.values(W.clubs)) ensureNums(W, c);
  W.v = 4;
}
// posição de cada jogador dos elencos originais (para carreiras salvas antes das posições detalhadas)
const DATA_PP = {};
for (const c of [...CLUBS, ...EU_CLUBS]) for (const g of c[9].split('|').map(x => x.trim())) for (const n of g.slice(2).split(';').map(x => x.trim()).filter(Boolean)) { const pp = posFor(n, g[0], c[0]); DATA_PP[n + '@' + c[0]] = pp; if (!DATA_PP[n]) DATA_PP[n] = pp; }
// v5: posições detalhadas (LD, LE, VOL, MEI, PD, PE, SA...): quem é da lista ganha a dele, o resto sorteia dentro do setor
function migrate5(W) {
  for (const p of Object.values(W.players)) {
    if (p.pp) continue;
    p.pp = DATA_PP[p.n + '@' + p.cl] || DATA_PP[p.n] || pick(PP_DRAW[p.pos] || ['MC'], seeded(hash(p.id + p.n)));
    p.pos = GROUP[p.pp];
  }
  for (const c of Object.values(W.clubs)) { if (!c.mgr) { c.formSet = 0; autoLineup(W, c); } else reorderXI(W, c); }
  W.v = 5;
}
// v6: Brasileirão. Os 20 clubes entram já nesta temporada: as rodadas que já passaram são jogadas na hora
function migrate6(W) {
  for (const c of BR_CLUBS) if (!W.clubs[c[0]]) addClub(W, c);
  const ids = BR_CLUBS.map(c => c[0]);
  for (const id of ids) { const c = W.clubs[id]; if (c.board == null) c.board = 60; if (c.fans == null) c.fans = 60; }
  Object.values(W.clubs).filter(c => c.lg === 'br').sort((a, b) => b.rep - a.rep).forEach((c, i) => { const k = i + 1, pos = k === 1 ? 1 : k <= 3 ? 4 : k <= 6 ? 6 : k <= 10 ? 10 : k <= 14 ? 14 : 17; c.goal = { pos, t: GOALS.find(g => g[0] === pos)[1] }; });
  if (!W.fixtures.br) {
    W.fixtures.br = roundRobin(ids.slice().sort(() => R() - 0.5));
    W.results.br = W.fixtures.br.map(r => r.map(() => null));
    for (let r = 0; r < Math.min(W.round, ROUNDS); r++) {
      const ms = W.fixtures.br[r].map(([h, a]) => newMatch(W, 'br', h, a));
      for (const M of ms) { let k = 0; while (!M.done && k++ < 140) stepMatch(W, M); }
      W.results.br[r] = ms.map(M => [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]);
    }
  }
  // Copa do Brasil: entra junto se as copas nacionais desta temporada ainda não começaram
  if (W.dom && !W.dom.br && W.dom.season === W.season && W.dom.day === 0) {
    const order = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep);
    W.dom.br = { seeded: order.slice(0, 12), rounds: [pairs(order.slice(12).sort(() => R() - 0.5))], champ: null, out: {} };
  }
  W.v = 6;
}
// mesmos 11, cada um na vaga em que rende mais
function reorderXI(W, club) {
  if (club.xi.length !== 11) return;
  const pool = club.xi.map(id => W.players[id]).filter(Boolean); if (pool.length !== 11) return;
  const r = assignXI(pool, clubSlots(club));
  if (r.xi.every(Boolean)) club.xi = r.xi.map(p => p.id);
}
// números de camisa: goleiro 1, zagueiros 2–6, meias 8/10, atacantes 9/7/11; o resto pega o primeiro livre
const NUMS = { GOL: [1, 13, 12, 31, 25, 30], DEF: [4, 5, 2, 3, 6, 15, 16, 22, 24, 26, 28], MEI: [8, 10, 6, 14, 18, 17, 20, 21, 23, 16, 27], ATA: [9, 7, 11, 19, 29, 33, 17, 21, 99],
  LD: [2, 22, 12, 24], LE: [3, 6, 26, 15], ZAG: [4, 5, 15, 16, 28, 33], VOL: [5, 6, 8, 18], MC: [8, 16, 14, 20], MEI: [10, 8, 20, 23], MD: [7, 17, 14], ME: [11, 18, 14],
  PD: [7, 17, 19, 77], PE: [11, 21, 19, 27], SA: [10, 19, 21, 29], CA: [9, 19, 29, 99] };
function ensureNums(W, c) {
  const ps = c.squad.map(id => W.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
  const used = new Set();
  for (const p of ps) { if (p.num && !used.has(p.num)) used.add(p.num); else p.num = 0; }
  for (const p of ps) if (!p.num) { p.num = (NUMS[p.pp] || []).concat(NUMS[p.pos] || []).find(n => !used.has(n)) || [...Array(98).keys()].map(i => i + 2).find(n => !used.has(n)); used.add(p.num); }
}
// ---------- copas nacionais: Copa da Liga Inglesa e Coppa Italia (mata-mata em jogo único; semi em ida e volta; final em campo neutro) ----------
const DOMS = {
  pl: { key: 'lc', name: 'Copa da Liga Inglesa', ico: '🏆', venue: 'em Wembley', prize: { win: 0.6e6, sf: 2e6, f: 3e6, champ: 6e6 } },
  sa: { key: 'ci', name: 'Coppa Italia', ico: '🏆', venue: 'no Stadio Olimpico', prize: { win: 0.5e6, sf: 1.5e6, f: 2.5e6, champ: 5e6 } },
  de: DE_CUP,
  es: ES_CUP,
  fr: FR_CUP,
  pt: PT_CUP,
  nl: NL_CUP,
  tr: TR_CUP,
  br: BR_CUP
};
const DOM_DAYS = [2, 6, 12, 18, 22, 27];
const DSTAGE = ['1ª fase', 'Oitavas de final', 'Quartas de final', 'Semifinal · ida', 'Semifinal · volta', 'Final'];
const DROUND = [0, 1, 2, 3, 3, 4];
const domDue = W => !!(W.dom && W.dom.season === W.season && W.dom.day < DOM_DAYS.length && W.round === DOM_DAYS[W.dom.day]);
const pairs = ids => { const out = []; for (let i = 0; i + 1 < ids.length; i += 2) out.push(R() < 0.5 ? { a: ids[i], b: ids[i + 1], legs: [] } : { a: ids[i + 1], b: ids[i], legs: [] }); return out; };
function makeDom(W, order) {
  W.dom = { season: W.season, day: 0 };
  for (const lg of Object.keys(DOMS)) {
    const ids = (order && order[lg]) || Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.rep - a.rep).map(c => c.id);
    // os melhores entram direto nas oitavas; os últimos jogam a 1ª fase (20 clubes: 12 + 8; 18 clubes: 14 + 4)
    const nSeed = Math.max(0, 32 - ids.length);
    W.dom[lg] = { seeded: ids.slice(0, nSeed), rounds: [pairs(ids.slice(nSeed).sort(() => R() - 0.5))], champ: null, out: {} };
  }
}
function domGames(W) {
  const d = W.dom.day, ri = DROUND[d], out = [];
  for (const lg of Object.keys(DOMS)) {
    if (!W.dom[lg]) continue;
    const ties = W.dom[lg].rounds[ri] || [];
    ties.forEach((t, i) => out.push({ dom: lg, cup: DOMS[lg].key, h: d === 3 ? t.b : t.a, a: d === 3 ? t.a : t.b, tie: [ri, i], neutral: d === 5 }));
  }
  return out;
}
function domResult(W, g, M) {
  const cup = W.dom[g.dom], P = DOMS[g.dom].prize, d = W.dom.day, [ri, i] = g.tie, t = cup.rounds[ri][i];
  if (M.gh > M.ga) W.clubs[M.h].cash += P.win; else if (M.ga > M.gh) W.clubs[M.a].cash += P.win;
  t.legs.push(M.h === t.a ? [M.gh, M.ga] : [M.ga, M.gh]);
  if (d === 3) return null;
  const agg = t.legs.reduce((s2, l) => [s2[0] + l[0], s2[1] + l[1]], [0, 0]);
  t.agg = agg;
  if (agg[0] === agg[1]) { t.pen = M.pk ? (M.h === t.a ? M.pk.sc.slice() : [M.pk.sc[1], M.pk.sc[0]]) : pens(W, t.a, t.b); t.win = t.pen[0] > t.pen[1] ? t.a : t.b; } else t.win = agg[0] > agg[1] ? t.a : t.b;
  const lose = t.win === t.a ? t.b : t.a;
  cup.out[lose] = ri;
  if (ri === 2) W.clubs[t.win].cash += P.sf; else if (ri === 3) W.clubs[t.win].cash += P.f; else if (ri === 4) { W.clubs[t.win].cash += P.champ; cup.champ = t.win; }
  return { st: ri, win: t.win, lose, agg, pen: t.pen || null, two: d === 4 };
}
function domAdvance(W) {
  const d = W.dom.day;
  for (const lg of Object.keys(DOMS)) {
    const cup = W.dom[lg]; if (!cup) continue;
    const wins = ri => (cup.rounds[ri] || []).map(t => t.win).filter(Boolean);
    if (d === 0) cup.rounds[1] = pairs([...cup.seeded, ...wins(0)].sort(() => R() - 0.5));
    if (d === 1) cup.rounds[2] = pairs(wins(1).sort(() => R() - 0.5));
    if (d === 2) cup.rounds[3] = pairs(wins(2).sort(() => R() - 0.5));
    if (d === 4) { const w = wins(3); cup.rounds[4] = [{ a: w[0], b: w[1], legs: [] }]; }
  }
  W.dom.day++;
}

// ---------- Champions League e Europa League: grupos de 4 (ida e volta), quartas e semi em ida e volta, final em jogo único ----------
const CUPS = {
  ucl: { name: 'Champions League', short: 'UCL', ico: '⭐', prize: { join: 15e6, win: 2.8e6, draw: 0.9e6, qf: 10e6, sf: 13e6, f: 16e6, champ: 22e6 } },
  uel: { name: 'Europa League', short: 'UEL', ico: '🟠', prize: { join: 4e6, win: 0.9e6, draw: 0.3e6, qf: 3e6, sf: 4e6, f: 6e6, champ: 9e6 } },
  uecl: { name: 'Conference League', short: 'UECL', ico: '🟩', prize: { join: 2e6, win: 0.5e6, draw: 0.17e6, qf: 1.5e6, sf: 2e6, f: 3e6, champ: 5e6 } },
  lib: { name: 'Libertadores', short: 'LIB', ico: '🏆', am: true, prize: { join: 3.5e6, win: 0.7e6, draw: 0.25e6, qf: 2e6, sf: 3e6, f: 4.5e6, champ: 9e6 } },
  sul: { name: 'Sul-Americana', short: 'SUL', ico: '🟢', am: true, prize: { join: 1.2e6, win: 0.3e6, draw: 0.1e6, qf: 0.8e6, sf: 1.2e6, f: 2e6, champ: 3.5e6 } }
};
// copas que existem neste mundo (carreiras antigas podem não ter a Libertadores e a Sul-Americana até a próxima temporada)
const cupKeys = W => Object.keys(CUPS).filter(k => W.cups && W.cups[k]);
// dia de copa k acontece quando a liga já jogou CUP_DAYS[k] rodadas (0–5 grupos, 6–7 quartas, 8–9 semi, 10 final)
const CUP_DAYS = [4, 7, 10, 13, 16, 19, 23, 25, 29, 31, 35];
const STAGE = ['Grupos · 1ª rodada', 'Grupos · 2ª rodada', 'Grupos · 3ª rodada', 'Grupos · 4ª rodada', 'Grupos · 5ª rodada', 'Grupos · 6ª rodada', 'Quartas · ida', 'Quartas · volta', 'Semifinal · ida', 'Semifinal · volta', 'Final'];
// v97: formato real (fmt 2): 17 noites; Champions/Europa League com fase de liga de 36 clubes (8 jogos), Conference com 6 jogos,
// play-off do 9º ao 24º, oitavas, quartas, semi e final; Libertadores/Sul-Americana com 32 clubes em 8 grupos de 4.
// Carreiras salvas com copas já começadas no formato antigo (sem C.fmt) terminam a temporada nele.
const CUP_DAYS2 = [3, 5, 7, 9, 11, 13, 15, 17, 20, 22, 24, 26, 28, 30, 32, 33, 35];
const STAGE2 = ['Fase de liga · 1ª rodada', 'Fase de liga · 2ª rodada', 'Fase de liga · 3ª rodada', 'Fase de liga · 4ª rodada', 'Fase de liga · 5ª rodada', 'Fase de liga · 6ª rodada', 'Fase de liga · 7ª rodada', 'Fase de liga · 8ª rodada', 'Play-off · ida', 'Play-off · volta', 'Oitavas · ida', 'Oitavas · volta', 'Quartas · ida', 'Quartas · volta', 'Semifinal · ida', 'Semifinal · volta', 'Final'];
const cupFmt2 = W => !!(W.cups && W.cups.fmt === 2);
const cupDays = W => (cupFmt2(W) ? CUP_DAYS2 : CUP_DAYS);
const cupStages = W => (cupFmt2(W) ? STAGE2 : STAGE);
// nome da fase do dia d para a copa k (nas copas de grupos e na Conference, a fase inicial começa na 3ª noite)
function cupStage(W, k, d) {
  if (!cupFmt2(W)) return STAGE[d];
  const cup = k && W.cups[k], ph = cup && cupPhase(cup, d);
  if (ph && ph.t === 'lp') return `${cup.grp ? 'Fase de grupos' : 'Fase de liga'} · ${ph.md + 1}ª rodada`;
  return STAGE2[d];
}
const CUP_DUE0 = W => !!(W.cups && W.cups.season === W.season && W.cups.day < cupDays(W).length && W.round === cupDays(W)[W.cups.day]);
function cupDue(W) {
  if (!CUP_DUE0(W)) return false;
  if (cupFmt2(W) && !cupGames(W).length) { cupAdvance(W); return cupDue(W); } // noite sem jogos (ninguém joga): passa
  return true;
}
function makeCupsOld(W, order) {
  const lgOrder = lg => (order && order[lg]) || Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.rep - a.rep).map(c => c.id);
  const byRep = (a, b) => W.clubs[b].rep - W.clubs[a].rep, dc = lg => (order && order.dom && order.dom[lg]) || null;
  const eu = Object.values(W.clubs).filter(c => c.lg === 'eu').sort((a, b) => b.rep - a.rep).map(c => c.id);
  // Champions: 3 primeiros de cada liga europeia; Europa League: 4º e 5º (o campeão da copa nacional entra no lugar do 5º); o resto, convidados
  const ucl = [], uel = [], leagues = EUL.filter(lg => LEAGUES[lg] && Object.values(W.clubs).some(c => c.lg === lg));
  for (const lg of leagues) {
    const o = lgOrder(lg), e = o.slice(3, 5), ch = dc(lg);
    if (ch && W.clubs[ch] && !o.slice(0, 5).includes(ch)) e[1] = ch;
    ucl.push(...o.slice(0, 3)); uel.push(...e);
  }
  // campeão da Europa League vai à Champions e o da Conference à Europa League (se já não tiver vaga)
  const inEU = id => id && W.clubs[id] && [...EUL, 'eu'].includes(W.clubs[id].lg);
  const prevUel = order && order.prev ? order.prev.uel : null, prevUecl = order && order.prev ? order.prev.uecl : null;
  if (inEU(prevUel) && !ucl.includes(prevUel)) { const i = uel.indexOf(prevUel); if (i >= 0) uel.splice(i, 1); ucl.push(prevUel); }
  if (inEU(prevUecl) && !ucl.includes(prevUecl) && !uel.includes(prevUecl)) uel.push(prevUecl);
  const nU = Math.max(0, 16 - ucl.length); ucl.push(...eu.slice(0, nU));
  const nE = Math.max(0, 16 - uel.length); uel.push(...eu.slice(nU, nU + nE));
  // faltou convidado: entram os próximos das ligas (pela reputação)
  const curEU = id => W.clubs[id] && EUL.includes(W.clubs[id].lg);
  const extra = leagues.flatMap(lg => lgOrder(lg).slice(5)).filter(id => curEU(id) && !ucl.includes(id) && !uel.includes(id)).sort(byRep);
  while (uel.length < 16 && extra.length) uel.push(extra.shift());
  // Conference League: 6º e 7º de cada liga (na Inglaterra o campeão da Copa da Liga entra no lugar do 7º) + os convidados que sobraram
  const uecl = [], used = id => ucl.includes(id) || uel.includes(id) || uecl.includes(id);
  for (const lg of leagues) {
    const o = lgOrder(lg).filter(id => curEU(id) && !ucl.includes(id) && !uel.includes(id)), e = o.slice(0, 2);
    const lcC = lg === 'pl' && order && order.dom ? order.dom.lcC : null;
    if (lcC && W.clubs[lcC] && W.clubs[lcC].lg === 'pl' && !used(lcC) && !e.includes(lcC)) e[1] = lcC;
    uecl.push(...e.filter(Boolean));
  }
  uecl.push(...eu.filter(id => !used(id)).slice(0, Math.max(0, 16 - uecl.length)));
  const extra2 = leagues.flatMap(lg => lgOrder(lg)).filter(id => curEU(id) && !used(id)).sort(byRep);
  while (uecl.length < 16 && extra2.length) uecl.push(extra2.shift());
  W.cups = { season: W.season, day: 0, ucl: newCup(W, ucl.slice(0, 16)), uel: newCup(W, uel.slice(0, 16)) };
  if (uecl.length >= 16) W.cups.uecl = newCup(W, uecl.slice(0, 16));
  for (const k of ['ucl', 'uel', 'uecl']) if (W.cups[k]) for (const id of W.cups[k].teams) { W.clubs[id].cash += CUPS[k].prize.join; }
  makeAmCupsOld(W, order);
}
// Libertadores: 6 primeiros do Brasileirão (o campeão da Copa do Brasil entra no lugar do 6º) + 10 convidados mais fortes;
// Sul-Americana: os 6 brasileiros seguintes + os outros 10 convidados
function makeAmCupsOld(W, order) {
  const lgOrd = lg => (order && order[lg]) || Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.rep - a.rep).map(c => c.id);
  const br = lgOrd('br'), ar = lgOrd('ar');
  const am = Object.values(W.clubs).filter(c => c.lg === 'am').sort((a, b) => b.rep - a.rep).map(c => c.id);
  if (br.length < 12) return;
  const lib = br.slice(0, 6), ch = order && order.dom && order.dom.br;
  if (ch && W.clubs[ch] && !lib.includes(ch)) lib[5] = ch;
  const sul = br.filter(id => !lib.includes(id)).slice(0, 6);
  // Argentina: 1º ao 5º na Libertadores, 6º ao 9º na Sul-Americana; os convidados completam (16 em cada)
  if (ar.length >= 9) { lib.push(...ar.slice(0, 5)); sul.push(...ar.slice(5, 9)); }
  const nL = 16 - lib.length;
  lib.push(...am.slice(0, nL)); sul.push(...am.slice(nL, nL + 16 - sul.length));
  if (lib.length < 16 || sul.length < 16) return;
  W.cups.lib = newCup(W, lib);
  W.cups.sul = newCup(W, sul);
  for (const k of ['lib', 'sul']) for (const id of W.cups[k].teams) { W.clubs[id].cash += CUPS[k].prize.join; }
}
function newCup(W, ids) {
  ids = ids.filter(id => W.clubs[id]);
  const byRep = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep);
  const pots = [0, 1, 2, 3].map(k => byRep.slice(k * 4, k * 4 + 4));
  // sorteio: um de cada pote por grupo, tentando não repetir país no mesmo grupo
  let best = null, bs = 1e9;
  for (let t = 0; t < 60; t++) {
    const sh = pots.map(p => p.slice().sort(() => R() - 0.5));
    const groups = [0, 1, 2, 3].map(g => sh.map(p => p[g]).filter(Boolean));
    const clash = groups.reduce((s, g) => s + g.length - new Set(g.map(id => W.clubs[id].cc)).size, 0);
    if (clash < bs) { bs = clash; best = groups; if (!clash) break; }
  }
  const gfix = Array.from({ length: 6 }, () => []);
  best.forEach((g, gi) => roundRobin(g.slice().sort(() => R() - 0.5)).forEach((games, md) => games.forEach(([h, a]) => gfix[md].push([h, a, gi]))));
  const tab = {}; ids.forEach(id => { tab[id] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 }; });
  return { teams: ids, groups: best, gfix, tab, res: [], qf: [], sf: [], f: null, champ: null, out: {} };
}
function groupTable(cup, gi) {
  return cup.groups[gi].slice().sort((a, b) => { const A = cup.tab[a], B = cup.tab[b]; return B.Pts - A.Pts || (B.GF - B.GA) - (A.GF - A.GA) || B.GF - A.GF || a.localeCompare(b); });
}
// jogos do dia de copa (os dois torneios juntos)
function cupGames1(W) {
  const C = W.cups, d = C.day, out = [];
  for (const k of cupKeys(W)) {
    const cup = C[k];
    if (d < 6) cup.gfix[d].forEach(([h, a, g]) => out.push({ cup: k, h, a, g }));
    else if (d < 8) cup.qf.forEach((t, i) => out.push({ cup: k, h: d === 6 ? t.b : t.a, a: d === 6 ? t.a : t.b, tie: ['qf', i] }));
    else if (d < 10) cup.sf.forEach((t, i) => out.push({ cup: k, h: d === 8 ? t.b : t.a, a: d === 8 ? t.a : t.b, tie: ['sf', i] }));
    else if (cup.f) out.push({ cup: k, h: cup.f.a, a: cup.f.b, tie: ['f', 0], neutral: true });
  }
  return out;
}

// ================= v97: copas no formato real =================
const ORDN = ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª', '7ª', '8ª'];
// o que a copa joga na noite d: fase de liga/grupos (md), play-off, oitavas, quartas, semi ou final (leg 0/1)
function cupPhase(cup, d) {
  if (d >= cup.first && d < cup.first + cup.nmd) return { t: 'lp', md: d - cup.first };
  if (d === 8 || d === 9) return cup.po ? { t: 'po', leg: d - 8 } : null;
  if (d === 10 || d === 11) return { t: 'r16', leg: d - 10 };
  if (d === 12 || d === 13) return { t: 'qf', leg: d - 12 };
  if (d === 14 || d === 15) return { t: 'sf', leg: d - 14 };
  if (d === 16) return { t: 'f', leg: 0 };
  return null;
}
const lpSort = (cup, ids) => ids.slice().sort((a, b) => { const A = cup.tab[a], B = cup.tab[b]; return B.Pts - A.Pts || (B.GF - B.GA) - (A.GF - A.GA) || B.GF - A.GF || B.W - A.W || a.localeCompare(b); });
// tabela única da fase de liga (Champions, Europa League e Conference)
const lpTable = cup => lpSort(cup, cup.teams.slice(0, cup.n0 || cup.teams.length));
function emptyTab(ids) { const tab = {}; ids.forEach(id => { tab[id] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 }; }); return tab; }
// fase de liga: cada clube joga nmd jogos (metade em casa) contra adversários diferentes; um jogo por clube em cada rodada.
// Anel de clubes: o clube i recebe i+k e visita i-k para k = 1, 2, 3, 5 (4 casas e 4 fora; k = 1, 2, 3 na Conference).
function leagueFixLP(W, ids, nmd) {
  const byRep = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep), n = byRep.length;
  const stride = pick([5, 7, 11, 13, 17]), off = irnd(0, n - 1), ring = new Array(n);
  byRep.forEach((id, i) => { ring[(i * stride + off) % n] = id; });
  const ks = nmd === 8 ? [1, 2, 3, 5] : [1, 2, 3], days = [];
  for (const par of [0, 1]) for (const k of ks) {
    const games = [], seen = new Set();
    for (let s0 = 0; s0 < n; s0++) {
      if (seen.has(s0)) continue;
      const cyc = []; let j = s0; while (!seen.has(j)) { seen.add(j); cyc.push(j); j = (j + k) % n; }
      for (let e = 0; e < cyc.length; e++) if (e % 2 === par) games.push([ring[cyc[e]], ring[cyc[(e + 1) % cyc.length]]]);
    }
    days.push(games);
  }
  const ord = days.map((_, i) => i).sort(() => R() - 0.5);
  return ord.map(i => days[i]);
}
function newLP(W, ids, nmd, first) {
  ids = ids.filter(id => W.clubs[id]);
  const lpfix = leagueFixLP(W, ids, nmd);
  return { fmt: 'lp', first, nmd, teams: ids, n0: ids.length, lpfix, tab: emptyTab(ids), res: [], po: [], r16: [], qf: [], sf: [], f: null, champ: null, out: {} };
}
// copa de grupos (Libertadores / Sul-Americana): 8 grupos de 4, potes pela reputação, sem repetir país quando dá
function newGrp(W, ids, first) {
  ids = ids.filter(id => W.clubs[id]);
  const byRep = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep), ng = ids.length / 4;
  const pots = [0, 1, 2, 3].map(k => byRep.slice(k * ng, k * ng + ng));
  let best = null, bs = 1e9;
  for (let t = 0; t < 120; t++) {
    const sh = pots.map(p => p.slice().sort(() => R() - 0.5));
    const groups = Array.from({ length: ng }, (_, g) => sh.map(p => p[g]).filter(Boolean));
    const clash = groups.reduce((x, g) => x + g.length - new Set(g.map(id => W.clubs[id].cc)).size, 0);
    if (clash < bs) { bs = clash; best = groups; if (!clash) break; }
  }
  const gfix = Array.from({ length: 6 }, () => []);
  best.forEach((g, gi) => roundRobin(g.slice().sort(() => R() - 0.5)).forEach((games, md) => games.forEach(([h, a]) => gfix[md].push([h, a, gi]))));
  return { fmt: 'grp', grp: true, first, nmd: 6, teams: ids, n0: ids.length, groups: best, gfix, tab: emptyTab(ids), res: [], po: null, r16: [], qf: [], sf: [], f: null, champ: null, out: {} };
}
// quem pode jogar a copa europeia: clubes das 5 ligas + convidados europeus
function makeCups(W, order) {
  const eu = Object.values(W.clubs).filter(c => c.lg === 'eu'), leagues = EUL.filter(lg => LEAGUES[lg] && Object.values(W.clubs).some(c => c.lg === lg));
  const amAll = Object.values(W.clubs).filter(c => c.lg === 'am' || c.lg === 'ar' || c.lg === 'br');
  const euNeed = 36 * 3 - leagues.reduce((x, lg) => x + (EU_SLOTS[lg] ? EU_SLOTS[lg][0] + EU_SLOTS[lg][1] + EU_SLOTS[lg][2] : 0), 0);
  const amG = Object.values(W.clubs).filter(c => c.lg === 'am').length;
  if (leagues.length < EUL.length || eu.length < Math.min(euNeed, 40) || amG < 36 || !Object.values(W.clubs).some(c => c.lg === 'br')) return makeCupsOld(W, order);
  const lgOrder = lg => (order && order[lg]) || Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.rep - a.rep).map(c => c.id);
  const byRep = (a, b) => W.clubs[b].rep - W.clubs[a].rep, dc = lg => (order && order.dom && order.dom[lg]) || null;
  const ucl = [], uel = [], uecl = [], used = id => ucl.includes(id) || uel.includes(id) || uecl.includes(id);
  const inEU = id => id && W.clubs[id] && [...EUL, 'eu'].includes(W.clubs[id].lg);
  for (const lg of leagues) {
    const [nc, ne, nk] = EU_SLOTS[lg], o = lgOrder(lg);
    ucl.push(...o.slice(0, nc));
    const e = o.slice(nc, nc + ne), ch = dc(lg);
    if (ch && W.clubs[ch] && !o.slice(0, nc + ne).includes(ch) && ne) e[ne - 1] = ch; // o campeão da copa nacional leva a última vaga da Europa League
    uel.push(...e);
  }
  const prevUel = order && order.prev ? order.prev.uel : null, prevUecl = order && order.prev ? order.prev.uecl : null;
  if (inEU(prevUel) && !ucl.includes(prevUel)) { const i = uel.indexOf(prevUel); if (i >= 0) uel.splice(i, 1); ucl.push(prevUel); }
  if (inEU(prevUecl) && !ucl.includes(prevUecl) && !uel.includes(prevUecl)) uel.push(prevUecl);
  for (const lg of leagues) {
    const [, , nk] = EU_SLOTS[lg], o = lgOrder(lg).filter(id => !used(id)), e = o.slice(0, nk);
    const lcC = lg === 'pl' && order && order.dom ? order.dom.lcC : null;
    if (lcC && W.clubs[lcC] && W.clubs[lcC].lg === 'pl' && !used(lcC) && !e.includes(lcC) && nk) e[nk - 1] = lcC;
    uecl.push(...e.filter(Boolean));
  }
  const guests = eu.map(c => c.id).sort(byRep);
  const fill = (list, n) => { for (const id of guests) { if (list.length >= n) break; if (!used(id)) list.push(id); } };
  fill(ucl, 36); fill(uel, 36); fill(uecl, 36);
  // faltou convidado: entram os próximos das ligas, pela reputação
  const extra = leagues.flatMap(lg => lgOrder(lg)).filter(id => !used(id)).sort(byRep);
  for (const list of [uel, uecl, ucl]) while (list.length < 36 && extra.length) list.push(extra.shift());
  W.cups = { season: W.season, day: 0, fmt: 2, ucl: newLP(W, ucl.slice(0, 36), 8, 0), uel: newLP(W, uel.slice(0, 36), 8, 0), uecl: newLP(W, uecl.slice(0, 36), 8, 0) }; /* v217: Conference com 8 rodadas desde o 1º dia, junto com Champions e Europa League (antes 6 a partir do 3º dia: quem estava na Europa League jogava sozinho nas 2 primeiras noites e o outro esperava) */
  for (const k of ['ucl', 'uel', 'uecl']) for (const id of W.cups[k].teams) W.clubs[id].cash += CUPS[k].prize.join;
  makeAmCups(W, order);
}
const EU_SLOTS = { pl: [5, 2, 1], es: [4, 2, 1], sa: [4, 2, 1], de: [4, 2, 1], fr: [3, 2, 1], pt: [2, 2, 1], nl: [2, 2, 1], tr: [2, 1, 1] }; // Champions, Europa League, Conference
function makeAmCups(W, order) {
  const lgOrd = lg => (order && order[lg]) || Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.rep - a.rep).map(c => c.id);
  const br = lgOrd('br'), ar = lgOrd('ar'), byRep = (a, b) => W.clubs[b].rep - W.clubs[a].rep;
  const am = Object.values(W.clubs).filter(c => c.lg === 'am').sort((a, b) => byRep(a.id, b.id)).map(c => c.id);
  const lib = br.slice(0, 6), ch = order && order.dom && order.dom.br;
  if (ch && W.clubs[ch] && !lib.includes(ch)) lib.push(ch); // campeão da Copa do Brasil: 7ª vaga
  lib.push(...ar.slice(0, 6));
  const sul = br.filter(id => !lib.includes(id)).slice(0, 7); sul.push(...ar.slice(6, 13));
  const used = id => lib.includes(id) || sul.includes(id);
  for (const [list] of [[lib], [sul]]) for (const id of am) { if (list.length >= 32) break; if (!used(id)) list.push(id); }
  // faltou convidado: entram os próximos do Brasil e da Argentina
  const rest = [...br, ...ar].filter(id => !used(id)).sort(byRep);
  for (const list of [lib, sul]) while (list.length < 32 && rest.length) list.push(rest.shift());
  W.cups.lib = newGrp(W, lib.slice(0, 32), 2);
  W.cups.sul = newGrp(W, sul.slice(0, 32), 2); W.cups.sul.po = [];
  for (const k of ['lib', 'sul']) for (const id of W.cups[k].teams) { W.clubs[id].cash += CUPS[k].prize.join; }
}
function cupGames(W) {
  if (!cupFmt2(W)) return cupGames1(W);
  const C = W.cups, d = C.day, out = [];
  for (const k of cupKeys(W)) {
    const cup = C[k], ph = cupPhase(cup, d); if (!ph) continue;
    if (ph.t === 'lp') { if (cup.grp) cup.gfix[ph.md].forEach(([h, a, g]) => out.push({ cup: k, h, a, g })); else cup.lpfix[ph.md].forEach(([h, a]) => out.push({ cup: k, h, a, g: 0 })); continue; }
    if (ph.t === 'f') { if (cup.f) out.push({ cup: k, h: cup.f.a, a: cup.f.b, tie: ['f', 0], neutral: true }); continue; }
    (cup[ph.t] || []).forEach((t, i) => { if (t.a && t.b) out.push({ cup: k, h: ph.leg ? t.a : t.b, a: ph.leg ? t.b : t.a, tie: [ph.t, i] }); });
  }
  return out;
}
function cupResult(W, g, M) {
  if (!cupFmt2(W)) return cupResult1(W, g, M);
  const C = W.cups, cup = C[g.cup], P = CUPS[g.cup].prize, d = C.day, ph = cupPhase(cup, d);
  (cup.res[d] = cup.res[d] || []).push([M.h, M.a, M.gh, M.ga]);
  const pay = (id, v) => { W.clubs[id].cash += v; };
  if (M.gh > M.ga) pay(M.h, P.win); else if (M.gh < M.ga) pay(M.a, P.win); else { pay(M.h, P.draw); pay(M.a, P.draw); }
  if (ph.t === 'lp') {
    for (const [id, gf, ga] of [[M.h, M.gh, M.ga], [M.a, M.ga, M.gh]]) { const t = cup.tab[id]; t.P++; t.GF += gf; t.GA += ga; if (gf > ga) { t.W++; t.Pts += 3; } else if (gf === ga) { t.D++; t.Pts++; } else t.L++; }
    return null;
  }
  const [st, i] = g.tie, tie = st === 'f' ? cup.f : cup[st][i];
  tie.legs.push(M.h === tie.a ? [M.gh, M.ga] : [M.ga, M.gh]);
  if (st !== 'f' && tie.legs.length < 2) return null;
  const agg = tie.legs.reduce((x, l) => [x[0] + l[0], x[1] + l[1]], [0, 0]);
  tie.agg = agg;
  if (agg[0] === agg[1]) { tie.pen = M.pk ? (M.h === tie.a ? M.pk.sc.slice() : [M.pk.sc[1], M.pk.sc[0]]) : pens(W, tie.a, tie.b); tie.win = tie.pen[0] > tie.pen[1] ? tie.a : tie.b; } else tie.win = agg[0] > agg[1] ? tie.a : tie.b;
  const lose = tie.win === tie.a ? tie.b : tie.a;
  cup.out[lose] = st;
  const PR = { po: P.r16 || P.qf * 0.6, r16: P.qf, qf: P.sf, sf: P.f };
  if (st === 'f') { pay(tie.win, P.champ); cup.champ = tie.win; } else pay(tie.win, PR[st]);
  return { st, win: tie.win, lose, agg, pen: tie.pen || null };
}
// depois da noite: monta a próxima fase
function cupAdvance(W) {
  if (!cupFmt2(W)) return cupAdvance1(W);
  const C = W.cups, d = C.day, keys = cupKeys(W), tie = (a, b) => ({ a, b, legs: [] });
  const r16pay = (cup, k) => { for (const t of cup.r16) { W.clubs[t.a].cash += CUPS[k].prize.r16 || CUPS[k].prize.qf * 0.6; W.clubs[t.b].cash += CUPS[k].prize.r16 || CUPS[k].prize.qf * 0.6; } };
  if (d === 7) {
    for (const k of keys) {
      const cup = C[k];
      if (!cup.grp) {
        const t = lpTable(cup); cup.rank = t.slice();
        t.slice(24).forEach(id => { cup.out[id] = 'liga'; });
        // 9º a 16º (cabeças de chave do play-off, jogam a volta em casa) x 24º a 17º
        cup.po = []; for (let i = 0; i < 8; i++) cup.po.push(tie(t[8 + i], t[23 - i]));
        cup.top8 = t.slice(0, 8);
      } else {
        cup.gt = cup.groups.map((_, gi) => groupTable(cup, gi));
        cup.gt.forEach(g => g.slice(3).forEach(id => { cup.out[id] = 'grupos'; }));
      }
    }
    const lib = C.lib, sul = C.sul;
    if (lib && sul && lib.gt && sul.gt) {
      // Libertadores: 1º x 2º de outro grupo; 3º colocados caem na Sul-Americana (play-off com os 2ºs)
      lib.r16 = [0, 1, 2, 3, 4, 5, 6, 7].map(g => tie(lib.gt[g][0], lib.gt[g ^ 1][1]));
      r16pay(lib, 'lib');
      const thirds = lib.gt.map(g => g[2]).sort(() => R() - 0.5);
      thirds.forEach(id => { lib.out[id] = 'grupos'; });
      const seconds = sul.gt.map(g => g[1]).sort(() => R() - 0.5);
      sul.gw = sul.gt.map(g => g[0]);
      sul.po = seconds.map((id, i) => tie(id, thirds[i])); // o 2º da Sul-Americana joga a volta em casa
      sul.po.forEach(t => { sul.teams.push(t.b); sul.tab[t.b] = sul.tab[t.b] || emptyTab([t.b])[t.b]; });
      sul.gt.forEach(g => { sul.out[g[2]] = 'grupos'; });
    }
  }
  if (d === 9) for (const k of keys) {
    const cup = C[k];
    if (cup.grp) { if (k === 'sul' && cup.gw) { cup.r16 = cup.po.map((t, i) => tie(cup.gw[i], t.win)); r16pay(cup, k); } }
    else { cup.r16 = cup.top8.map((id, r) => tie(id, cup.po[7 - r].win)); r16pay(cup, k); }
  }
  if (d === 11) for (const k of keys) { const cup = C[k]; cup.qf = [0, 1, 2, 3].map(i => tie(cup.r16[i * 2].win, cup.r16[i * 2 + 1].win)); cup.qf.forEach(q => { W.clubs[q.a].cash += CUPS[k].prize.qf; W.clubs[q.b].cash += CUPS[k].prize.qf; }); }
  if (d === 13) for (const k of keys) { const cup = C[k]; cup.sf = [0, 1].map(i => tie(cup.qf[i * 2].win, cup.qf[i * 2 + 1].win)); }
  if (d === 15) for (const k of keys) { const cup = C[k]; cup.f = tie(cup.sf[0].win, cup.sf[1].win); }
  C.day++;
}
// tabela de um grupo (Libertadores / Sul-Americana); a tabela única da fase de liga é lpTable
// pênaltis: 5 cobranças e alternadas; goleiro melhor pega um pouco mais
function pens(W, a, b) {
  const gk = id => { const c = W.clubs[id], g = c.squad.map(x => W.players[x]).filter(p => p.pos === 'GOL').sort((x, y) => y.ovr - x.ovr)[0]; return g ? g.ovr : 70; };
  const pa = 0.76 - (gk(b) - 75) * 0.004, pb = 0.76 - (gk(a) - 75) * 0.004;
  let x = 0, y = 0;
  for (let i = 0; i < 5; i++) { if (R() < pa) x++; if (R() < pb) y++; if (x > y + (4 - i) || y > x + (4 - i)) break; }
  while (x === y) { const u = R() < pa, v = R() < pb; x += u; y += v; }
  return [x, y];
}
// o jogo que acabou decide o mata-mata empatado? (mesma regra de cupResult/domResult, sem mexer em nada)
function needPens(W, M) {
  const g = M.g; if (!g || !M.cup) return false;
  const add = (legs, t) => legs.concat([M.h === t.a ? [M.gh, M.ga] : [M.ga, M.gh]]).reduce((s2, l) => [s2[0] + l[0], s2[1] + l[1]], [0, 0]);
  if (g.x) { // noites extras: só o jogo que decide (jogo único ou volta)
    if (g.ko !== 2 || !g.tie) return false;
    const t = g.x === 'mid' ? (g.tie[0] === 'f' ? W.mid.po.f : W.mid.po.sf[g.tie[1]]) : g.x === 'fa' ? W.fa.rounds[g.tie[0]][g.tie[1]] : g.x === 'ic' ? W.ic.ties[g.tie[0]] : W.cwc.ko[g.tie[0]][g.tie[1]];
    if (!t) return false; const a = add(t.legs, t); return a[0] === a[1];
  }
  if (g.dom) {
    const cup = W.dom && W.dom[g.dom]; if (!cup || !g.tie || W.dom.day === 3) return false;
    const t = cup.rounds[g.tie[0]] && cup.rounds[g.tie[0]][g.tie[1]]; if (!t) return false;
    const a = add(t.legs, t); return a[0] === a[1];
  }
  const C = W.cups, cup = C && C[g.cup]; if (!cup || !g.tie || (!cupFmt2(W) && C.day < 6)) return false;
  const [st, i] = g.tie, t = st === 'f' ? cup.f : cup[st] && cup[st][i]; if (!t) return false;
  if (st !== 'f' && t.legs.length < 1) return false;
  const a = add(t.legs, t); return a[0] === a[1];
}
// disputa de pênaltis de verdade: batedores em campo (o do pênalti primeiro), 5 alternadas e depois as alternadas até alguém errar
function shootout(W, M) {
  const live = sd => (sd === 'h' ? M.hx : M.ax).filter(id => id && !M.off.includes(id) && W.players[id]);
  const order = sd => {
    const c = W.clubs[sd === 'h' ? M.h : M.a], ids = live(sd), out = ids.filter(id => W.players[id].pos !== 'GOL').sort((a, b) => (attr(W.players[b], 0) + attr(W.players[b], 2) * 0.5 + W.players[b].mor * 0.05) - (attr(W.players[a], 0) + attr(W.players[a], 2) * 0.5 + W.players[a].mor * 0.05));
    const pk = c.tactic && c.tactic.pk; if (pk && out.includes(pk)) { out.splice(out.indexOf(pk), 1); out.unshift(pk); }
    const gk = ids.find(id => W.players[id].pos === 'GOL'); if (gk) out.push(gk); // o goleiro é o último da fila
    return out.length ? out : ids;
  };
  const gkOvr = sd => { const id = live(sd).find(x => W.players[x].pos === 'GOL'); return id ? W.players[id].ovr : 62; };
  const L = { h: order('h'), a: order('a') }, n = { h: 0, a: 0 }, sc = { h: 0, a: 0 }, kicks = [];
  const kick = sd => {
    const o = sd === 'h' ? 'a' : 'h', id = L[sd][n[sd]++ % L[sd].length], p = W.players[id];
    const pr = clamp(0.76 + (attr(p, 0) - 74) * 0.0035 - (gkOvr(o) - 75) * 0.004 + (p.pos === 'GOL' ? -0.12 : 0), 0.5, 0.9);
    const ok = R() < pr, r = ok ? 'gol' : R() < 0.62 ? 'defesa' : R() < 0.75 ? 'fora' : 'trave';
    if (ok) { sc[sd]++; rate(M, id, 0.05); } else { rate(M, id, -0.25); const g = live(o).find(x => W.players[x].pos === 'GOL'); if (g && r === 'defesa') rate(M, g, 0.35); }
    kicks.push({ s: sd, p: id, r, sc: [sc.h, sc.a] });
  };
  for (let i = 0; i < 5; i++) {
    kick('h'); if (sc.h > sc.a + (5 - i) || sc.a > sc.h + (4 - i)) break; // o visitante já não alcança
    kick('a'); if (sc.h > sc.a + (4 - i) || sc.a > sc.h + (4 - i)) break;
  }
  while (sc.h === sc.a && kicks.length < 60) { kick('h'); kick('a'); }
  return { k: kicks, sc: [sc.h, sc.a] };
}
// registra um jogo de copa; devolve um texto curto do que aconteceu (para notícias)
function cupResult1(W, g, M) {
  const C = W.cups, cup = C[g.cup], P = CUPS[g.cup].prize, d = C.day;
  (cup.res[d] = cup.res[d] || []).push([M.h, M.a, M.gh, M.ga]);
  const pay = (id, v) => { W.clubs[id].cash += v; };
  if (M.gh > M.ga) pay(M.h, P.win); else if (M.gh < M.ga) pay(M.a, P.win); else { pay(M.h, P.draw); pay(M.a, P.draw); }
  if (d < 6) {
    for (const [id, gf, ga] of [[M.h, M.gh, M.ga], [M.a, M.ga, M.gh]]) { const t = cup.tab[id]; t.P++; t.GF += gf; t.GA += ga; if (gf > ga) { t.W++; t.Pts += 3; } else if (gf === ga) { t.D++; t.Pts++; } else t.L++; }
    return null;
  }
  const [st, i] = g.tie, tie = st === 'f' ? cup.f : cup[st][i];
  const forA = M.h === tie.a ? [M.gh, M.ga] : [M.ga, M.gh];
  tie.legs.push(forA);
  if (st !== 'f' && tie.legs.length < 2) return null;
  const agg = tie.legs.reduce((s, l) => [s[0] + l[0], s[1] + l[1]], [0, 0]);
  tie.agg = agg;
  if (agg[0] === agg[1]) { tie.pen = M.pk ? (M.h === tie.a ? M.pk.sc.slice() : [M.pk.sc[1], M.pk.sc[0]]) : pens(W, tie.a, tie.b); tie.win = tie.pen[0] > tie.pen[1] ? tie.a : tie.b; } else tie.win = agg[0] > agg[1] ? tie.a : tie.b;
  const lose = tie.win === tie.a ? tie.b : tie.a;
  cup.out[lose] = st;
  if (st === 'qf') pay(tie.win, P.sf); else if (st === 'sf') pay(tie.win, P.f); else { pay(tie.win, P.champ); cup.champ = tie.win; }
  return { st, win: tie.win, lose, agg, pen: tie.pen || null };
}
// depois do dia de copa: monta a próxima fase
function cupAdvance1(W) {
  const C = W.cups, d = C.day;
  for (const k of cupKeys(W)) {
    const cup = C[k], P = CUPS[k].prize;
    if (d === 5) {
      const t = [0, 1, 2, 3].map(gi => groupTable(cup, gi));
      t.forEach(g => g.slice(2).forEach(id => { cup.out[id] = 'grupos'; }));
      cup.qf = [[0, 1], [1, 0], [2, 3], [3, 2]].map(([x, y]) => ({ a: t[x][0], b: t[y][1], legs: [] }));
      cup.qf.forEach(q => { W.clubs[q.a].cash += P.qf; W.clubs[q.b].cash += P.qf; });
    }
    if (d === 7) cup.sf = [[0, 1], [2, 3]].map(([x, y]) => ({ a: cup.qf[x].win, b: cup.qf[y].win, legs: [] }));
    if (d === 9) cup.f = { a: cup.sf[0].win, b: cup.sf[1].win, legs: [] };
  }
  C.day++;
}
function afterCup(W) {
  for (const p of Object.values(W.players)) { if (!p.cl) continue; const c = W.clubs[p.cl]; p.fit = Math.min(100, p.fit + 10 + (c.train || 2) * 1.5 + (FB.stf(c, 'fis') - 10) * 0.25 - 4 * Math.max(0, (p.load || 0) - 1)); if (!p.lp) p.load = Math.max(0, (p.load || 0) - 1.5); p.lp = 0; /* quem descansou a rodada tira a fadiga acumulada */ if (p.inj > 0 && R() < 0.5 + (FB.stf(c, 'med') - 10) * 0.03) p.inj--; }
}
function cupMoney(W, club) {
  const att = Math.round(club.cap * clamp(0.82 + club.rep / 500, 0.5, 1));
  const v = Math.round(att * club.ticket * 1.4);
  club.cash += v; club.fin.season.in += v;
  return { pub: att, bil: v };
}
function addPlayer(W, o) {
  const id = 'p' + (W.nid++);
  const pp = o.pp || pick(PP_DRAW[o.pos] || ['MC']);
  const p = { id, n: o.n, pos: GROUP[pp], pp, age: o.age, ovr: o.ovr, pot: o.pot, cl: o.cl, fit: 100, mor: 70, inj: 0, sus: 0, yc: 0, g: 0, a: 0, apps: 0, rt: 0, yth: !!o.yth, nat: o.nat || '' };
  p.wage = wageOf(p);
  p.at = makeAt(p, seeded(hash(p.n + p.pos)));
  p.ct = o.ct || (o.yth ? 3 : irnd(1, 5)); p.idle = 0;
  W.players[id] = p;
  if (o.cl) { const c = W.clubs[o.cl]; (o.yth ? c.youth : c.squad).push(id); }
  return p;
}
// garoto da base: qualidade e potencial dependem do nível da academia
function youthPlayer(W, club, age) {
  const lg = club.lg, a = age || irnd(15, 18);
  const lvl = club.acad || 2;
  const pp = pick(['GOL', 'ZAG', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'MD', 'ME', 'PD', 'PE', 'SA', 'CA', 'CA']), pos = GROUP[pp];
  const ovr = Math.round(rnd(40, 52) + lvl * 1.6 + (a - 15) * 2);
  // joia de verdade é rara: ~2 garotos com potencial 90+ por temporada no mundo todo
  const star = R() < (0.012 + lvl * 0.004 + (club.mgr ? 0.02 : 0)) * 0.85; // clube de cria: mesmo com a base fraca dá para sair um craque
  const pot = clamp(Math.round(ovr + rnd(8, 19) + lvl * 1.3 + (star ? rnd(5, 10) : 0)), ovr + 5, star ? 92 : 85); /* v213: base mais realista (antes até 89, craque 94) */
  // v136: ~25% dos garotos vêm de outro país (filhos de imigrantes, olheiros, parcerias)
  const w = R() < 0.25 ? pick(YT_WORLD) : null;
  const n = w ? (NAMES[w[0]] ? pick(NAMES[w[0]][0]) + ' ' + pick(NAMES[w[0]][1]) : pick(FIRST[w[0]] || FIRST.pl) + ' ' + pick(LAST[w[0]] || LAST.pl)) : nameFor(club);
  return addPlayer(W, { n, pos, pp, age: a, ovr, pot, cl: club.id, yth: true, nat: w ? w[1] : '' });
}

// ---------- base: treino individual, mentor, nova posição e peneira ----------
const YT_FOCUS = { eq: 'Equilibrado', atq: 'Finalização', def: 'Marcação', pas: 'Passe e visão', fis: 'Físico', gol: 'Goleiro', at: 'Atributo específico', pos: 'Nova posição' };
const AX_MAX = 15; // v140: até +15 em cada atributo pelo treino
const YT_AT = { atq: 0, def: 1, pas: 2, fis: 3, gol: 4 };
const YT_INT = [null, { n: 'Leve', g: 0.85, inj: 0 }, { n: 'Normal', g: 1, inj: 0.004 }, { n: 'Forte', g: 1.4, inj: 0.03 }];
// garotos de outros países na peneira internacional (nome e bandeira)
const YT_WORLD = [['br', 'BR'], ['sam', 'AR'], ['fr', 'FR'], ['es', 'ES'], ['de', 'DE'], ['pt', 'PT'], ['nl', 'NL'], ['be', 'BE'], ['sa', 'IT'], ['pl', 'ENG'], ['jpn', 'JP'], ['kor', 'KR'], ['mex', 'MX'], ['egy', 'EG'], ['tr', 'TR']];
const TRYOUT = { local: { n: 'Peneira na cidade', cost: 150e3, k: 3, bonus: 0, star: 0 }, nac: { n: 'Peneira no país', cost: 600e3, k: 4, bonus: 2, star: 0.02 }, mundo: { n: 'Olheiros pelo mundo', cost: 2e6, k: 4, bonus: 4, star: 0.06 } };
const YOUTH_MAX = 20; // base de clube de cria: até 20 garotos (v136; quem já tinha mais fica, mas não entra ninguém)
const ytPlan = p => p.tp || (p.tp = { f: 'eq', i: 2 });
// pode aprender a nova posição? (perto da dele; goleiro não vira linha e vice-versa)
const posOk = (from, to) => from !== to && from !== 'GOL' && to !== 'GOL' && PPS_ALL.includes(to) && fitPos(from, to) >= 0.8;
const PPS_ALL = ['ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'MD', 'ME', 'PD', 'PE', 'SA', 'CA'];
// um treino por rodada (chamado em afterRound)
function youthTrain(W, c, p) {
  const t = ytPlan(p), I = YT_INT[t.i] || YT_INT[2];
  if (p.inj > 0) return 1;
  // mentor: veterano da mesma posição no elenco puxa o garoto (+25%)
  const m = t.m && W.players[t.m];
  const mentor = m && m.cl === c.id && !m.yth && m.age >= 27 && m.pos === p.pos ? 1.25 : 1;
  if (t.m && mentor === 1) t.m = null;
  if (R() < I.inj) { p.inj = irnd(1, 3); t.hurt = (t.hurt || 0) + 1; }
  if (t.f === 'at' && t.a && FA.A16.some(x => x[0] === t.a)) { p.ax = p.ax || {}; p.ax[t.a] = Math.min(AX_MAX, Math.round(((p.ax[t.a] || 0) + 0.3 * I.g * mentor) * 100) / 100); } // v140: um atributo dos 16
  const k = YT_AT[t.f];
  if (k != null && !(k === 4 && p.pos !== 'GOL')) { p.at[k] = Math.min(14, p.at[k] + 0.28 * I.g); p.at.forEach((v, j) => { if (j !== k && j !== 4) p.at[j] = Math.max(-60, v - 0.05); }); }
  if (t.f === 'pos' && t.to && posOk(p.pp, t.to)) {
    t.pr = (t.pr || 0) + (5 + (c.acad || 2)) * I.g;
    if (t.pr >= 100) { const g0 = p.pos; p.pp = t.to; p.pos = GROUP[t.to]; if (p.pos !== g0) p.at = makeAt(p); t.done = t.to; t.f = 'eq'; t.to = null; t.pr = 0; }
  }
  return (t.f === 'eq' ? 1.08 : 1) * I.g * mentor;
}
function makeTryout(W, c, lvl) {
  const T = TRYOUT[lvl], a = c.acad || 2, out = [];
  for (let i = 0; i < T.k; i++) {
    const age = irnd(14, 17), pp = pick(['GOL', 'ZAG', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'MD', 'ME', 'PD', 'PE', 'SA', 'CA', 'CA']);
    const ovr = Math.round(rnd(40, 50) + a * 1.4 + (age - 14) * 2 + T.bonus);
    const star = R() < (0.02 + a * 0.006 + T.star) * 0.85;
    const pot = clamp(Math.round(ovr + rnd(8, 19) + a * 1.2 + T.bonus + (star ? rnd(6, 11) : 0)), ovr + 5, star ? 92 : 85); /* v213 */
    const w = lvl === 'mundo' ? pick(YT_WORLD) : null;
    const n = w ? (NAMES[w[0]] ? pick(NAMES[w[0]][0]) + ' ' + pick(NAMES[w[0]][1]) : pick(FIRST[w[0]] || FIRST.pl) + ' ' + pick(LAST[w[0]] || LAST.pl)) : nameFor(c);
    // o olho erra: quanto melhor a base, mais perto do potencial de verdade
    const err = Math.max(1, 7 - a), lo = clamp(Math.round(pot - rnd(0, err * 1.6)), ovr + 3, 95), hi = clamp(lo + err * 2, lo, 97);
    out.push({ n, pp, pos: GROUP[pp], age, ovr, pot, lo, hi, nat: w ? w[1] : '', fee: Math.round((star ? 3 : 1) * (lvl === 'mundo' ? 400e3 : lvl === 'nac' ? 150e3 : 40e3) * (0.7 + R() * 0.6) / 1e4) * 1e4 });
  }
  return out;
}
function signTryout(W, c, k) {
  const t = c.tryout; if (!t || !t.list[k] || t.list[k].signed) return null;
  const x = t.list[k], p = addPlayer(W, { n: x.n, pos: x.pos, pp: x.pp, age: x.age, ovr: x.ovr, pot: x.pot, cl: c.id, yth: true, nat: x.nat });
  x.signed = 1; c.cash -= x.fee; return p;
}

// ---------- escalação automática (melhor time disponível para a formação) ----------
const avail = p => p && !p.inj && !p.sus && !p.cv;
function eff(p) { return p.ovr * (0.72 + 0.28 * p.fit / 100); }
// encaixa os jogadores nas vagas: pega os melhores pares (jogador, vaga) e depois testa trocas até não melhorar mais
function assignXI(pool, slots) {
  // v238: o rendimento de cada um em cada vaga é calculado uma vez só (mesmo resultado de antes, bem mais leve)
  const K = slots.length, N = pool.length, V = pool.map(p => { const e = eff(p), pp = ppOf(p); return slots.map(sl => e * fitPos(pp, sl)); });
  const X = Array(K).fill(-1), use = Array(N).fill(false), val = (i, k) => (i >= 0 ? V[i][k] : 0);
  for (let n = Math.min(K, N); n > 0; n--) { // sempre o melhor par (jogador, vaga) entre os que sobraram
    let bi = -1, bk = -1, bv = -Infinity;
    for (let i = 0; i < N; i++) { if (use[i]) continue; const r = V[i]; for (let k = 0; k < K; k++) if (X[k] < 0 && r[k] > bv) { bv = r[k]; bi = i; bk = k; } }
    if (bi < 0) break; X[bk] = bi; use[bi] = true;
  }
  for (let pass = 0; pass < 6; pass++) {
    let better = false;
    for (let i = 0; i < K; i++) for (let j = i + 1; j < K; j++) {
      if (val(X[j], i) + val(X[i], j) > val(X[i], i) + val(X[j], j) + 0.01) { const t = X[i]; X[i] = X[j]; X[j] = t; better = true; }
    }
    for (let i = 0; i < K; i++) for (let q = 0; q < N; q++) {
      if (use[q]) continue;
      if (val(q, i) > val(X[i], i) + 0.01) { if (X[i] >= 0) use[X[i]] = false; X[i] = q; use[q] = true; better = true; }
    }
    if (!better) break;
  }
  return { xi: X.map(i => (i >= 0 ? pool[i] : null)), used: new Set(pool.filter((p, i) => use[i]).map(p => p.id)), tot: X.reduce((a, i, k) => a + val(i, k), 0) };
}
function bestXI(W, club, form, pool) {
  if (!pool) pool = club.squad.map(id => W.players[id]).filter(avail);
  const r = assignXI(pool, form === club.tactic.form ? clubSlots(club) : slotsOf(form));
  return { xi: r.xi.filter(Boolean).map(p => p.id), tot: r.tot, used: r.used };
}
function autoLineup(W, club, pickForm) {
  ensureNums(W, club);
  // o computador escolhe a formação que melhor encaixa no elenco que tem
  if (pickForm || (!club.mgr && !club.formSet)) {
    let bf = club.tactic.form, bt = -1; const pool = club.squad.map(id => W.players[id]).filter(avail);
    for (const f of Object.keys(SLOTS)) { const r = bestXI(W, club, f, pool); if (r.tot > bt * 1.004) { bt = r.tot; bf = f; } }
    if (bf !== club.tactic.form) { club.tactic.pos = null; club.tactic.slots = null; }
    club.tactic.form = bf; club.formSet = 1;
  }
  const r = bestXI(W, club, club.tactic.form), used = r.used;
  const rest = club.squad.map(id => W.players[id]).filter(p => avail(p) && !used.has(p.id)).sort((a, b) => eff(b) - eff(a));
  const gk2 = rest.find(p => p.pos === 'GOL');
  const bench = [];
  if (gk2) bench.push(gk2.id);
  // banco com gente de cada setor
  for (const g of ['DEF', 'MEI', 'ATA']) { const p = rest.find(x => x.pos === g && !bench.includes(x.id)); if (p) bench.push(p.id); }
  for (const p of rest) { if (bench.length >= 10) break; if (!bench.includes(p.id) && p.pos !== 'GOL') bench.push(p.id); }
  club.xi = r.xi; club.bench = bench;
  if (!club.mgr || !club.tactic.rolesSet) autoRoles(W, club); // técnico que escolheu as funções mantém as dele
}
// confere a escalação salva (alguém se machucou, foi vendido...) e conserta
function fixLineup(W, club) {
  if (club.squad.some(id => W.players[id] && !W.players[id].num)) ensureNums(W, club);
  const ok = id => club.squad.includes(id) && avail(W.players[id]);
  if (club.xi.length !== 11 || !club.xi.every(ok) || !club.xi.some(id => W.players[id].pos === 'GOL')) {
    const keep = club.xi.filter(ok);
    if (club.xi.length === 11 && keep.length >= 8) {
      // troca só quem saiu, vaga por vaga, pelo disponível que mais rende naquela posição
      const slots = clubSlots(club), used = new Set(keep);
      const xi = club.xi.map((id, k) => {
        if (ok(id)) return id;
        const cand = club.squad.map(x => W.players[x]).filter(p => avail(p) && !used.has(p.id) && (slots[k] === 'GOL') === (p.pos === 'GOL'));
        const best = cand.sort((a, b) => eff(b) * fitPos(ppOf(b), slots[k]) - eff(a) * fitPos(ppOf(a), slots[k]))[0];
        if (best) used.add(best.id);
        return best ? best.id : null;
      });
      if (xi.every(Boolean) && xi.some(id => W.players[id].pos === 'GOL')) {
        club.xi = xi;
        club.bench = club.bench.filter(id => ok(id) && !xi.includes(id));
        for (const p of club.squad.map(x => W.players[x]).filter(p => avail(p) && !xi.includes(p.id) && !club.bench.includes(p.id)).sort((a, b) => b.ovr - a.ovr)) { if (club.bench.length >= 10) break; club.bench.push(p.id); }
        return;
      }
    }
    autoLineup(W, club);
  } else club.bench = club.bench.filter(id => ok(id) && !club.xi.includes(id));
  // banco sempre com 10: completa com os melhores disponíveis (goleiro reserva primeiro)
  if (club.bench.length < 10) {
    const free = club.squad.map(x => W.players[x]).filter(p => p && avail(p) && !club.xi.includes(p.id) && !club.bench.includes(p.id)).sort((a, b) => b.ovr - a.ovr);
    if (!club.bench.some(id => W.players[id] && W.players[id].pos === 'GOL')) { const g = free.find(p => p.pos === 'GOL'); if (g) club.bench.unshift(g.id); }
    for (const p of free) { if (club.bench.length >= 10) break; if (!club.bench.includes(p.id)) club.bench.push(p.id); }
  }
}

// ---------- calendário: turno e returno (método do círculo) ----------
function roundRobin(ids) {
  const t = ids.slice(); const n = t.length, rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const games = [];
    for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; games.push(r % 2 ? [b, a] : [a, b]); }
    rounds.push(games);
    t.splice(1, 0, t.pop());
  }
  return rounds.concat(rounds.map(g => g.map(([a, b]) => [b, a])));
}
// tabela de jogos de uma liga no calendário de 38 rodadas: liga menor (18 clubes = 34 rodadas) ganha rodadas de folga espalhadas
function leagueFixtures(ids) {
  // liga grande (30 clubes): turno único (29 rodadas); as outras: turno e returno
  const rr = 2 * (ids.length - 1) > ROUNDS ? roundRobin(ids).slice(0, ids.length - 1) : roundRobin(ids), rest = ROUNDS - rr.length;
  if (rest <= 0) return rr.slice(0, ROUNDS);
  const at = new Set(); for (let i = 1; i <= rest; i++) at.add(Math.min(ROUNDS - 1, Math.round(i * ROUNDS / (rest + 1))));
  const out = []; let k = 0;
  for (let r = 0; r < ROUNDS; r++) out.push(at.has(r) || k >= rr.length ? [] : rr[k++]);
  while (k < rr.length) { const e = out.findIndex(x => !x.length); out[e] = rr[k++]; }
  return out;
}
function newSeasonFixtures(W) {
  for (const lg of Object.keys(LEAGUES)) {
    const ids = Object.values(W.clubs).filter(c => c.lg === lg).map(c => c.id).sort(() => R() - 0.5);
    if (lg === 'ch') { if (ids.length >= 2) chFixtures(W, ids); else { W.fixtures.ch = Array.from({ length: ROUNDS }, () => []); W.results.ch = W.fixtures.ch.map(() => []); } continue; }
    W.fixtures[lg] = leagueFixtures(ids);
    W.results[lg] = W.fixtures[lg].map(r => r.map(() => null));
  }
}
const ROUNDS = 38;

// ---------- Championship: 46 rodadas (36 aos sábados + 10 no meio de semana) e play-off de acesso ----------
// rodada de meio de semana k acontece quando a liga já jogou CH_MID[k] rodadas (antes do sábado daquela rodada)
const CH_MID = [3, 5, 8, 11, 14, 17, 21, 25, 28, 32];
// play-off: semifinal ida (3º x 6º, 4º x 5º; o pior colocado manda), semifinal volta e final em Wembley
const PO_DAYS = [36, 37, 37];
const MID_DAYS = CH_MID.concat(PO_DAYS);
const PO_STAGE = ['Play-off · semifinal (ida)', 'Play-off · semifinal (volta)', 'Play-off · final em Wembley'];
const midStage = d => (d < CH_MID.length ? `Rodada ${CH_MID[d] + d + 1} (meio de semana)` : PO_STAGE[d - CH_MID.length] || '');
// número da rodada da Championship num sábado (conta as do meio de semana que vieram antes)
const chRound = r => r + CH_MID.filter(x => x <= r).length + 1;
function chFixtures(W, ids) {
  const rr = roundRobin(ids), wk = [], mid = []; let k = 0;
  for (let r = 0; r < ROUNDS - 2; r++) { if (CH_MID.includes(r)) mid.push(rr[k++] || []); wk.push(rr[k++] || []); }
  wk.push([], []);
  W.fixtures.ch = wk; W.results.ch = wk.map(x => x.map(() => null));
  W.mid = { season: W.season, day: 0, fix: mid, res: mid.map(x => x.map(() => null)), po: null };
}
const midDue = W => !!(W.mid && W.mid.season === W.season && W.mid.day < MID_DAYS.length && W.round === MID_DAYS[W.mid.day] && Object.values(W.clubs).some(c => c.lg === 'ch'));
function midGames(W) {
  const M = W.mid, d = M.day, n = CH_MID.length;
  if (d < n) return (M.fix[d] || []).map(([h, a], i) => ({ x: 'mid', lg: 'ch', h, a, i, stage: midStage(d) }));
  if (!M.po) { const t = standings(W, 'ch'); if (t.length < 6) return []; M.po = { sf: [{ a: t[2].id, b: t[5].id, legs: [] }, { a: t[3].id, b: t[4].id, legs: [] }], f: null, win: null, out: {} }; }
  const P = M.po;
  if (d === n) return P.sf.map((t, i) => ({ x: 'mid', lg: 'ch', cupk: 'po', h: t.b, a: t.a, tie: ['sf', i], ko: 1, stage: midStage(d) }));
  if (d === n + 1) return P.sf.map((t, i) => ({ x: 'mid', lg: 'ch', cupk: 'po', h: t.a, a: t.b, tie: ['sf', i], ko: 2, stage: midStage(d) }));
  if (d === n + 2 && P.f) return [{ x: 'mid', lg: 'ch', cupk: 'po', h: P.f.a, a: P.f.b, tie: ['f', 0], ko: 2, neutral: true, stage: midStage(d) }];
  return [];
}
// mata-mata de jogo único ou segundo jogo: empate (no agregado) vai para os pênaltis
function koTie(W, t, M) {
  t.legs.push(M.h === t.a ? [M.gh, M.ga] : [M.ga, M.gh]);
  const agg = t.legs.reduce((s2, l) => [s2[0] + l[0], s2[1] + l[1]], [0, 0]); t.agg = agg;
  if (agg[0] === agg[1]) { t.pen = M.pk ? (M.h === t.a ? M.pk.sc.slice() : [M.pk.sc[1], M.pk.sc[0]]) : pens(W, t.a, t.b); t.win = t.pen[0] > t.pen[1] ? t.a : t.b; } else t.win = agg[0] > agg[1] ? t.a : t.b;
  return { win: t.win, lose: t.win === t.a ? t.b : t.a, agg, pen: t.pen || null };
}
function midResult(W, g, M) {
  const MD = W.mid;
  if (!g.tie) { if (MD.res[MD.day]) MD.res[MD.day][g.i] = [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]; return null; }
  const [st, i] = g.tie, t = st === 'f' ? MD.po.f : MD.po.sf[i];
  if (st === 'sf' && g.ko === 1) { t.legs.push(M.h === t.a ? [M.gh, M.ga] : [M.ga, M.gh]); return null; }
  const out = koTie(W, t, M); MD.po.out[out.lose] = st;
  if (st === 'f') { MD.po.win = out.win; W.clubs[out.win].cash += 8e6; }
  return { st, ...out, two: st === 'sf' };
}
function midAdvance(W) {
  const MD = W.mid; MD.day++;
  if (MD.day === CH_MID.length + 2 && MD.po && MD.po.sf.every(t => t.win)) MD.po.f = { a: MD.po.sf[0].win, b: MD.po.sf[1].win, legs: [] };
}

// ---------- FA Cup: Premier League + Championship, tudo em jogo único; semifinal e final em Wembley ----------
const FA_DAYS = [20, 24, 26, 30, 33, 37];
const FA_STAGE = ['3ª fase', '4ª fase', 'Oitavas de final', 'Quartas de final', 'Semifinal em Wembley', 'Final em Wembley'];
function makeFa(W) {
  const ids = Object.values(W.clubs).filter(c => FA_CUP.lgs.includes(c.lg)).sort((a, b) => b.rep - a.rep).map(c => c.id);
  if (ids.length < 34) { W.fa = null; return; }
  // os mais fortes esperam na 4ª fase; os outros jogam a 3ª fase até sobrarem 32
  const nSeed = 64 - ids.length;
  W.fa = { season: W.season, day: 0, seeded: ids.slice(0, nSeed), rounds: [pairs(ids.slice(nSeed).sort(() => R() - 0.5))], champ: null, out: {} };
}
const faDue = W => !!(W.fa && W.fa.season === W.season && W.fa.day < FA_DAYS.length && W.round === FA_DAYS[W.fa.day]);
function faGames(W) {
  const d = W.fa.day; return (W.fa.rounds[d] || []).map((t, i) => ({ x: 'fa', lg: 'fa', cupk: 'fa', h: t.a, a: t.b, tie: [d, i], ko: 2, neutral: d >= 4, stage: FA_STAGE[d] }));
}
function faResult(W, g, M) {
  const F = W.fa, P = FA_CUP.prize, [ri, i] = g.tie, t = F.rounds[ri][i];
  const out = koTie(W, t, M); F.out[out.lose] = ri;
  W.clubs[out.win].cash += P.win;
  if (ri === 3) W.clubs[out.win].cash += P.sf; else if (ri === 4) W.clubs[out.win].cash += P.f; else if (ri === 5) { W.clubs[out.win].cash += P.champ; F.champ = out.win; }
  return { st: ri, ...out };
}
function faAdvance(W) {
  const F = W.fa, d = F.day, wins = ri => (F.rounds[ri] || []).map(t => t.win).filter(Boolean);
  if (d === 0) F.rounds[1] = pairs([...F.seeded, ...wins(0)].sort(() => R() - 0.5));
  else if (d < 4) F.rounds[d + 1] = pairs(wins(d).sort(() => R() - 0.5));
  else if (d === 4) { const w = wins(4); F.rounds[5] = [{ a: w[0], b: w[1], legs: [] }]; }
  F.day++;
}

// ---------- Mundiais: Copa Intercontinental (todo fim de temporada) e Mundial de Clubes (de 4 em 4 anos, 32 clubes) ----------
const WCUPS = {
  ic: { name: 'Copa Intercontinental', short: 'INT', ico: '🌍', prize: { win: 1.5e6, step: 4e6, f: 6e6, champ: 12e6 } },
  cwc: { name: 'Mundial de Clubes', short: 'MUN', ico: '🌐', prize: { join: 12e6, win: 2e6, draw: 0.7e6, r16: 7e6, qf: 12e6, sf: 18e6, f: 25e6, champ: 40e6 } }
};
const IC_DAYS = [36, 37, 37];
const IC_STAGE = ['Dérbi das Américas', 'Copa Challenger', 'Final'];
const CWC_STAGE = ['Grupos · 1ª rodada', 'Grupos · 2ª rodada', 'Grupos · 3ª rodada', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'];
// ano do Mundial de Clubes: pré-temporada depois das temporadas 2028/29, 2032/33… (o de 2025 foi depois da 2024/25)
const cwcAfter = s => s % 4 === 0;
// campeão de cada continente sem liga no jogo: sorteado pela força (o mais forte ganha mais vezes)
function pickConf(W, conf, n = 1) {
  const cs = Object.values(W.clubs).filter(c => c.lg === 'wd' && c.conf === conf);
  const out = [];
  while (out.length < n && out.length < cs.length) {
    const rest = cs.filter(c => !out.includes(c.id)), w = rest.map(c => Math.exp((c.rep - 60) / 6)); let u = R() * w.reduce((a, b) => a + b, 0);
    for (let k = 0; k < rest.length; k++) { u -= w[k]; if (u <= 0 || k === rest.length - 1) { out.push(rest[k].id); break; } }
  }
  return out;
}
// jogo rápido entre convidados (ninguém assiste): resultado na hora, pênaltis se empatar
function quickGame(W, key, h, a, stage) {
  const M = newMatch(W, key, h, a, { cup: true, neutral: true, stage }); let k = 0;
  while (!M.done && k++ < 140) stepMatch(W, M);
  const pen = M.gh === M.ga ? pens(W, h, a) : null;
  return { h, a, gh: M.gh, ga: M.ga, pen, win: pen ? (pen[0] > pen[1] ? h : a) : M.gh > M.ga ? h : a };
}
function makeIc(W) {
  W.ic = { season: W.season, day: 0, conf: { afc: pickConf(W, 'afc')[0], caf: pickConf(W, 'caf')[0], ccf: pickConf(W, 'ccf')[0], ofc: pickConf(W, 'ofc')[0] }, pre: null, ties: [], champ: null, out: {} };
}
const icDue = W => !!(W.ic && W.ic.season === W.season && W.ic.day < IC_DAYS.length && W.round === IC_DAYS[W.ic.day] && W.cups && W.cups.season === W.season && W.cups.day >= cupDays(W).length);
// campeões da Champions e da Libertadores (se não houve, o mais forte de cada lado)
function icChamp(W, k) {
  const ch = W.cups && W.cups[k] && W.cups[k].champ; if (ch) return ch;
  const pool = Object.values(W.clubs).filter(c => (k === 'ucl' ? [...EUL, 'eu'] : ['br', 'ar', 'am']).includes(c.lg)).sort((a, b) => b.rep - a.rep);
  return pool[0] ? pool[0].id : null;
}
function icGames(W) {
  const I = W.ic, d = I.day;
  if (d === 0) {
    if (!I.pre) {
      // 1ª fase (Oceania x Ásia) e Copa Afro-Ásia-Pacífico (vencedor x África): só convidados, na hora
      const c = I.conf, g1 = c.ofc && c.afc ? quickGame(W, 'ic', c.afc, c.ofc, '1ª fase') : null;
      const g2 = c.caf && (g1 ? g1.win : c.afc) ? quickGame(W, 'ic', c.caf, g1 ? g1.win : c.afc, 'Copa Afro-Ásia-Pacífico') : null;
      I.pre = [g1, g2].filter(Boolean); I.aap = g2 ? g2.win : g1 ? g1.win : c.afc || null;
      for (const g of I.pre) I.out[g.win === g.h ? g.a : g.h] = 'pre';
      I.lib = icChamp(W, 'lib'); I.ucl = icChamp(W, 'ucl');
      I.ties[0] = { a: I.lib, b: I.conf.ccf, legs: [] };
    }
    const t = I.ties[0]; return t.a && t.b ? [{ x: 'ic', lg: 'ic', cupk: 'ic', h: t.a, a: t.b, tie: [0], ko: 2, neutral: true, stage: IC_STAGE[0] }] : [];
  }
  const t = I.ties[d]; return t && t.a && t.b ? [{ x: 'ic', lg: 'ic', cupk: 'ic', h: t.a, a: t.b, tie: [d], ko: 2, neutral: true, stage: IC_STAGE[d] }] : [];
}
function icResult(W, g, M) {
  const I = W.ic, P = WCUPS.ic.prize, d = g.tie[0], t = I.ties[d];
  const out = koTie(W, t, M); I.out[out.lose] = d;
  W.clubs[out.win].cash += d === 2 ? P.champ : d === 1 ? P.f : P.step;
  if (d === 2) I.champ = out.win;
  return { st: d, ...out, final: d === 2 };
}
function icAdvance(W) {
  const I = W.ic, d = I.day;
  if (d === 0) I.ties[1] = { a: I.ties[0].win || I.ties[0].a, b: I.aap, legs: [] };
  if (d === 1) I.ties[2] = { a: I.ucl, b: I.ties[1].win || I.ties[1].a, legs: [] };
  I.day++;
}
// Mundial de Clubes: 12 da Europa, 6 da América do Sul, 4 da Ásia, 4 da África, 5 da CONCACAF, 1 da Oceania
function makeCwc(W) {
  const H = W.cupHist || [], last4 = k => [...new Set(H.slice(0, 4).map(h => h[k]).filter(id => id && W.clubs[id]))];
  const nat = c => (c.lg === 'eu' || c.lg === 'am' || c.lg === 'wd' ? c.cc : c.lg === 'bb' ? 'br' : c.lg === 'ch' ? 'pl' : c.lg);
  const fill = (ids, pool, n) => {
    const out = ids.slice(0, n), cnt = {}; out.forEach(id => { const k = nat(W.clubs[id]); cnt[k] = (cnt[k] || 0) + 1; });
    for (const c of pool.slice().sort((a, b) => b.rep - a.rep)) { if (out.length >= n) break; if (out.includes(c.id)) continue; const k = nat(c); if ((cnt[k] || 0) >= 2) continue; out.push(c.id); cnt[k] = (cnt[k] || 0) + 1; }
    return out;
  };
  const all = Object.values(W.clubs);
  const eu = fill(last4('ucl'), all.filter(c => [...EUL, 'eu'].includes(c.lg)), 12);
  const sa = fill(last4('lib'), all.filter(c => ['br', 'ar', 'am'].includes(c.lg)), 6);
  const conf = { afc: 4, caf: 4, ccf: 5, ofc: 1 }, guests = [];
  for (const [k, n] of Object.entries(conf)) { const champ = W.ic && W.ic.conf ? W.ic.conf[k] : null, l = all.filter(c => c.lg === 'wd' && c.conf === k).sort((a, b) => b.rep - a.rep).map(c => c.id); guests.push(...[champ, ...l].filter((x, i, A) => x && A.indexOf(x) === i).slice(0, n)); }
  const ids = [...eu, ...sa, ...guests].filter(id => W.clubs[id]).slice(0, 32);
  if (ids.length < 32) { W.cwc = null; return; }
  const cf = id => { const c = W.clubs[id]; return c.lg === 'wd' ? c.conf : ['br', 'ar', 'am'].includes(c.lg) ? 'sa' : 'eu'; };
  const byRep = ids.slice().sort((a, b) => W.clubs[b].rep - W.clubs[a].rep), pots = [0, 1, 2, 3].map(k => byRep.slice(k * 8, k * 8 + 8));
  // sorteio: um de cada pote; no máximo 2 europeus por grupo e ninguém do mesmo continente (fora a Europa)
  let best = null, bs = 1e9;
  for (let t = 0; t < 200; t++) {
    const sh = pots.map(p => p.slice().sort(() => R() - 0.5)), groups = [0, 1, 2, 3, 4, 5, 6, 7].map(gi => sh.map(p => p[gi]));
    const clash = groups.reduce((s2, g) => { const c = {}; g.forEach(id => { const k = cf(id); c[k] = (c[k] || 0) + 1; }); return s2 + Object.entries(c).reduce((x, [k, v]) => x + Math.max(0, v - (k === 'eu' ? 2 : 1)), 0); }, 0);
    if (clash < bs) { bs = clash; best = groups; if (!clash) break; }
  }
  const gfix = [[], [], []];
  best.forEach((g, gi) => roundRobin(g.slice().sort(() => R() - 0.5)).slice(0, 3).forEach((games, md) => games.forEach(([h, a]) => gfix[md].push([h, a, gi]))));
  const tab = {}; ids.forEach(id => { tab[id] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 }; W.clubs[id].cash += WCUPS.cwc.prize.join; });
  W.cwc = { season: W.season, day: 0, teams: ids, groups: best, gfix, tab, res: [], ko: [], champ: null, out: {} };
}
const cwcDue = W => !!(W.cwc && W.cwc.season === W.season && W.cwc.day < CWC_STAGE.length && W.round === 0);
function cwcGames(W) {
  const C = W.cwc, d = C.day;
  if (d < 3) return C.gfix[d].map(([h, a, gi]) => ({ x: 'cwc', lg: 'cwc', cupk: 'cwc', h, a, g: gi, neutral: true, stage: CWC_STAGE[d] }));
  return (C.ko[d] || []).map((t, i) => ({ x: 'cwc', lg: 'cwc', cupk: 'cwc', h: t.a, a: t.b, tie: [d, i], ko: 2, neutral: true, stage: CWC_STAGE[d] }));
}
function cwcResult(W, g, M) {
  const C = W.cwc, P = WCUPS.cwc.prize, d = C.day;
  (C.res[d] = C.res[d] || []).push([M.h, M.a, M.gh, M.ga]);
  if (d < 3) {
    if (M.gh > M.ga) W.clubs[M.h].cash += P.win; else if (M.ga > M.gh) W.clubs[M.a].cash += P.win; else { W.clubs[M.h].cash += P.draw; W.clubs[M.a].cash += P.draw; }
    for (const [id, gf, ga] of [[M.h, M.gh, M.ga], [M.a, M.ga, M.gh]]) { const t = C.tab[id]; t.P++; t.GF += gf; t.GA += ga; if (gf > ga) { t.W++; t.Pts += 3; } else if (gf === ga) { t.D++; t.Pts++; } else t.L++; }
    return null;
  }
  const t = C.ko[d][g.tie[1]], out = koTie(W, t, M); C.out[out.lose] = d;
  W.clubs[out.win].cash += [0, 0, 0, P.qf, P.sf, P.f, P.champ][d];
  if (d === 6) C.champ = out.win;
  return { st: d, ...out, final: d === 6 };
}
const cwcGroup = (C, gi) => C.groups[gi].slice().sort((a, b) => { const A = C.tab[a], B = C.tab[b]; return B.Pts - A.Pts || (B.GF - B.GA) - (A.GF - A.GA) || B.GF - A.GF || a.localeCompare(b); });
function cwcAdvance(W) {
  const C = W.cwc, d = C.day, wins = dd => (C.ko[dd] || []).map(t => t.win);
  if (d === 2) {
    const t = C.groups.map((_, gi) => cwcGroup(C, gi));
    t.forEach(g => g.slice(2).forEach(id => { C.out[id] = 'grupos'; }));
    C.ko[3] = [[0, 1], [2, 3], [4, 5], [6, 7], [1, 0], [3, 2], [5, 4], [7, 6]].map(([x, y]) => ({ a: t[x][0], b: t[y][1], legs: [] }));
    C.ko[3].forEach(q => { W.clubs[q.a].cash += WCUPS.cwc.prize.r16; W.clubs[q.b].cash += WCUPS.cwc.prize.r16; });
  } else if (d >= 3 && d < 6) { const w = wins(d); C.ko[d + 1] = []; for (let i = 0; i + 1 < w.length; i += 2) C.ko[d + 1].push({ a: w[i], b: w[i + 1], legs: [] }); }
  C.day++;
}

// ---------- noites extras (meio de semana da Championship, FA Cup, Mundiais): o servidor trata todas do mesmo jeito ----------
const XN = {
  cwc: { due: cwcDue, games: cwcGames, result: cwcResult, advance: cwcAdvance, name: () => WCUPS.cwc.name, ico: '🌐', stage: W => CWC_STAGE[W.cwc.day] },
  mid: { due: midDue, games: midGames, result: midResult, advance: midAdvance, name: W => (W.mid.day < CH_MID.length ? 'Championship' : 'Play-off da Championship'), ico: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', stage: W => midStage(W.mid.day) },
  fa: { due: faDue, games: faGames, result: faResult, advance: faAdvance, name: () => FA_CUP.name, ico: '🏆', stage: W => FA_STAGE[W.fa.day] },
  ic: { due: icDue, games: icGames, result: icResult, advance: icAdvance, name: () => WCUPS.ic.name, ico: '🌍', stage: W => IC_STAGE[W.ic.day] }
};
// qual noite extra é agora (o Mundial de Clubes vem antes de tudo na pré-temporada)
function xDue(W) { for (const k of Object.keys(XN)) { if (!XN[k].due(W)) continue; if (XN[k].games(W).length) return k; XN[k].advance(W); return xDue(W); } return null; }
const xGames = (W, k) => XN[k].games(W), xResult = (W, k, g, M) => XN[k].result(W, g, M), xAdvance = (W, k) => XN[k].advance(W);
const XN_ICO = { mid: '🏴', fa: '🏆', ic: '🌍', cwc: '🌐' };
const xName = (W, k) => XN[k].name(W), xStage = (W, k) => XN[k].stage(W);
// jogadores que mudaram de clube de verdade: tira do clube antigo do jogo (o novo clube já tem o jogador)
function applyMoved(W, list) {
  for (const [n, from] of list) {
    const c = W.clubs[from]; if (!c) continue;
    const id = c.squad.find(x => W.players[x] && W.players[x].n === n); if (!id) continue;
    c.squad = c.squad.filter(x => x !== id); c.xi = c.xi.filter(x => x !== id); c.bench = c.bench.filter(x => x !== id);
    W.players[id].cl = null; W.players[id].ret = W.season;
    if (!c.mgr) { aiFill(W, c); autoLineup(W, c); }
  }
}

// ---------- funções dos jogadores (estilo FM): cada vaga do time tem uma função ----------
// [chave, nome, descrição curta]; a primeira de cada posição é a padrão
const ROLES = {
  GOL: [['gol', 'Goleiro', 'fica no gol'], ['lib', 'Goleiro-líbero', 'sai da área para cobrir a linha alta e joga com os pés']],
  ZAG: [['zag', 'Zagueiro', 'marca e sai jogando simples'], ['zsai', 'Zagueiro construtor', 'conduz e lança da defesa'], ['xer', 'Zagueiro xerife', 'só defende, sem riscos']],
  LD: [['lat', 'Lateral', 'apoia na hora certa'], ['lof', 'Lateral ofensivo (ala)', 'vive no ataque e cruza'], ['ldf', 'Lateral defensivo', 'segura atrás'], ['lin', 'Lateral invertido', 'entra no meio para armar']],
  VOL: [['vol', 'Volante', 'protege a zaga'], ['des', 'Volante destruidor', 'caça a bola e desarma'], ['reg', 'Regista', 'recua entre os zagueiros e arma o jogo']],
  MC: [['mc', 'Meia central', 'equilibrado'], ['box', 'Box-to-box', 'defende e chega na área'], ['arm', 'Armador recuado', 'organiza de trás']],
  MEI: [['mei', 'Meia ofensivo', 'cria entre as linhas'], ['dez', 'Camisa 10', 'dá o último passe'], ['som', 'Atacante sombra', 'infiltra na área para finalizar']],
  MD: [['ala', 'Meia aberto', 'joga pelo lado e cruza'], ['minv', 'Meia invertido', 'corta para dentro']],
  PD: [['pt', 'Ponta', 'vai à linha de fundo e cruza'], ['pinv', 'Ponta invertido', 'corta para dentro e chuta'], ['apl', 'Atacante pelo lado', 'ataca a área pelas costas do lateral']],
  SA: [['sa', 'Segundo atacante', 'joga perto do centroavante'], ['f9', 'Falso 9', 'recua para criar e abre espaço']],
  CA: [['ca', 'Centroavante', 'completo'], ['area', 'Homem de área', 'fica na área e finaliza'], ['piv', 'Pivô', 'segura de costas, ganha pelo alto e escora'], ['f9', 'Falso 9', 'recua para criar e abre espaço']]
};
ROLES.LE = ROLES.LD; ROLES.ME = ROLES.MD; ROLES.PE = ROLES.PD;
const ROLE_N = Object.fromEntries(Object.values(ROLES).flat().map(r => [r[0], r[1]]));
// efeito pequeno na força de cada setor (troca: o que ganha de um lado perde do outro), no chute, na assistência, no cabeceio e no cansaço
// k: [atributos que a função pede] (0 ATQ, 1 DEF, 2 PAS, 3 FÍS, 4 GOL)
const ROLE_FX = {
  gol: {}, lib: { def: 0.004, mid: -0.004, k: [4, 2] },
  zag: {}, zsai: { mid: 0.007, def: -0.007, k: [2] }, xer: { def: 0.007, mid: -0.007, k: [1, 3] },
  lat: {}, lof: { atk: 0.01, def: -0.01, shot: 1.1, ast: 1.3, dr: 1.08, k: [0, 3] }, ldf: { def: 0.008, atk: -0.008, shot: 0.6, ast: 0.7, k: [1] }, lin: { mid: 0.008, def: -0.008, ast: 1.1, k: [2] },
  vol: {}, des: { def: 0.008, mid: -0.008, shot: 0.6, dr: 1.06, k: [1, 3] }, reg: { mid: 0.008, def: -0.008, shot: 0.8, ast: 1.2, k: [2] },
  mc: {}, box: { atk: 0.006, def: -0.006, shot: 1.15, dr: 1.12, k: [3, 0] }, arm: { mid: 0.008, atk: -0.008, ast: 1.3, k: [2] },
  mei: {}, dez: { atk: 0.006, def: -0.006, ast: 1.5, k: [2, 0] }, som: { atk: 0.008, mid: -0.008, shot: 1.25, ast: 0.85, k: [0] },
  ala: {}, minv: { mid: 0.005, def: -0.005, shot: 1.15, k: [0, 2] },
  pt: { atk: 0.004, mid: -0.004, ast: 1.35, shot: 0.9, dr: 1.05, k: [3, 2] }, pinv: { atk: 0.006, def: -0.006, shot: 1.2, ast: 0.9, k: [0] }, apl: { atk: 0.008, mid: -0.008, shot: 1.15, k: [0, 3] },
  sa: {}, f9: { mid: 0.008, atk: -0.008, shot: 0.75, ast: 1.3, dr: 0.95, k: [2, 0] },
  ca: {}, area: { atk: 0.006, mid: -0.006, shot: 1.35, ast: 0.7, head: 1.2, dr: 0.92, k: [0] }, piv: { mid: 0.006, atk: -0.006, shot: 0.9, ast: 1.25, head: 1.4, k: [3] }
};
const roleOk = (pp, r) => !!(ROLES[pp] && ROLES[pp].some(x => x[0] === r));
const roleDef = pp => (ROLES[pp] ? ROLES[pp][0][0] : 'mc');
// função da vaga k do time (se a escolhida não serve para a posição da vaga, vale a padrão)
function fnAt(club, k) {
  const pp = k === 0 ? 'GOL' : clubSlots(club)[k] || 'MC', r = club.tactic.roles && club.tactic.roles[k];
  return roleOk(pp, r) ? r : roleDef(pp);
}
// quanto o jogador combina com a função (0,98 a 1,02): os atributos que ela pede acima do geral dele
function roleFit(p, r) {
  const fx = ROLE_FX[r]; if (!fx || !fx.k) return 1;
  const sc = fx.k.reduce((s, k) => s + attr(p, k), 0) / fx.k.length;
  return 0.98 + 0.04 * clamp((sc - p.ovr + 4) / 10, 0, 1);
}
// computador (e quem nunca mexeu): cada vaga com a função que mais combina com quem está nela
function autoRoles(W, club) {
  const T = club.tactic; T.roles = [];
  club.xi.forEach((id, k) => { const p = W.players[id], pp = k === 0 ? 'GOL' : clubSlots(club)[k] || ppOf(p); if (!p || !ROLES[pp]) return; let best = ROLES[pp][0][0], bv = 1.0; for (const [r] of ROLES[pp]) { const f = roleFit(p, r); if (f > bv + 0.004) { bv = f; best = r; } } T.roles[k] = best; });
}
// função de quem está em campo agora (pela vaga que ocupa)
function mRole(W, M, id) { const h = M.hx.indexOf(id); if (h >= 0) return fnAt(W.clubs[M.h], h); const a = M.ax.indexOf(id); return a >= 0 ? fnAt(W.clubs[M.a], a) : 'mc'; }

// ---------- contexto do lance (lado do campo, origem da jogada, quem passou) ----------
// Sorteado DEPOIS do resultado, com o sorteio separado (R2): não mexe em chance nenhuma, só conta como foi
const ORIG_N = { cruz: 'cruzamento', tab: 'tabela', enf: 'enfiada', ind: 'jogada individual', fora: 'chute de fora', contra: 'contra-ataque', roub: 'roubada na pressão', erro: 'erro na saída', reb: 'rebote' };
const sideOfPP = pp => (['LE', 'ME', 'PE'].includes(pp) ? 'e' : ['LD', 'MD', 'PD'].includes(pp) ? 'd' : null);
function pickR2(list) { const t = list.reduce((s, x) => s + Math.max(0, x[1]), 0); let u = R2() * t; for (const [k, w] of list) { u -= Math.max(0, w); if (u <= 0) return k; } return list[0][0]; }
function shotCtx(W, M, club, oclub, team, sc, as, z, k, hit) {
  if (k) return null;
  const T = club.tactic, xi = team === 'h' ? M.hx : M.ax, off = new Set(M.off), slots = clubSlots(club);
  const live = xi.filter(id => !off.has(id) && id !== sc && W.players[id].pos !== 'GOL');
  const rl = id => mRole(W, M, id), ps = W.players[sc], rs = rl(sc), ppS = slots[xi.indexOf(sc)] || ppOf(ps);
  const has = r => live.some(id => rl(id) === r);
  let o;
  if (z === 'longe') o = pickR2([['fora', 0.72], ['ind', 0.28 * (attr(ps, 0) > ps.ovr ? 1.3 : 1)]]);
  else if (z === 'contra') o = pickR2([['contra', 0.7], ['roub', 0.3 * (T.press ? 1.8 : 0.6)]]);
  else {
    const head = ['CA', 'ZAG', 'SA'].includes(ppS) ? 1.3 : 0.85;
    let w = [
      ['cruz', 0.34 * (T.width === 'aberto' ? 1.4 : T.width === 'fechado' ? 0.7 : 1) * head * (has('pt') || has('lof') || has('ala') ? 1.3 : 1) * (rs === 'piv' || rs === 'area' ? 1.25 : 1) * (live.some(id => hasT(W, id, 'xr')) ? 1.2 : 1)],
      ['tab', 0.2 * (T.style === 'posse' ? 1.4 : 1) * (T.pass === 'curto' ? 1.2 : 1) * (has('dez') || has('f9') || has('mei') ? 1.25 : 1) * (live.some(id => hasT(W, id, 'piv')) ? 1.2 : 1)],
      ['enf', 0.2 * (T.pass === 'direto' ? 1.3 : 1) * (T.style === 'contra' ? 1.3 : 1) * (has('dez') || has('arm') || has('reg') ? 1.25 : 1) * (rs === 'som' || rs === 'apl' ? 1.3 : 1)],
      ['ind', 0.1 * (rs === 'pinv' || rs === 'minv' || rs === 'f9' ? 1.6 : 1) * (attr(ps, 0) > ps.ovr + 2 ? 1.3 : 1) * (hasT(W, sc, 'drib') ? 1.8 : 1)],
      ['erro', 0.05 * (T.press ? 1.6 : 1) * (oclub.tactic.roles && oclub.tactic.roles.includes('zsai') ? 1.3 : 1)],
      ['reb', 0.07]
    ];
    // quem deu o passe diz muito da jogada
    if (as) { const pa = slots[xi.indexOf(as)] || ppOf(W.players[as]), ra = rl(as); w = w.map(([kk, v]) => [kk, v * (kk === 'cruz' && (sideOfPP(pa) || ['pt', 'lof', 'ala'].includes(ra)) ? 2.2 : kk === 'enf' && ['MEI', 'MC', 'VOL'].includes(pa) ? 1.8 : kk === 'tab' && ['CA', 'SA', 'MEI'].includes(pa) ? 1.8 : 1)]); }
    // gol sem assistência: a jogada é dele (ou do erro do rival, ou do rebote)
    if (hit && !as) w = w.filter(([kk]) => ['ind', 'erro', 'reb'].includes(kk));
    o = pickR2(w);
  }
  // quem deu o passe (nos chutes que não foram gol; no gol vale a assistência do motor)
  let pa = as || null;
  if (!hit && ['cruz', 'tab', 'enf'].includes(o) && live.length) {
    const pw = id => { const p = W.players[id], pp = slots[xi.indexOf(id)] || ppOf(p), r = rl(id), fx = ROLE_FX[r] || {}; return (o === 'cruz' ? (sideOfPP(pp) ? 3 : 0.3) : o === 'enf' ? (['MEI', 'MC', 'VOL'].includes(pp) ? 3 : 1) : (['CA', 'SA', 'MEI', 'MC'].includes(pp) ? 3 : 1)) * (fx.ast || 1) * Math.pow(attr(p, 2) / 70, 2); };
    pa = pickR2(live.map(id => [id, pw(id)]));
  }
  // lado: pelo passe, pelo finalizador ou por onde o rival é mais fraco
  const ppA = pa ? slots[xi.indexOf(pa)] || ppOf(W.players[pa]) : null;
  let sd = (ppA && sideOfPP(ppA)) || sideOfPP(ppS);
  if (!sd) {
    const ox = team === 'h' ? M.ax : M.hx, os = clubSlots(oclub), wk = s => { const id = ox.find((x, i) => !off.has(x) && (os[i] === (s === 'e' ? 'LD' : 'LE'))); return id ? attr(W.players[id], 1) : 60; }; // o lateral deles do lado
    const we = 100 - wk('e'), wd = 100 - wk('d');
    sd = o === 'cruz' ? pickR2([['e', we], ['d', wd]]) : pickR2([['e', we * 0.6], ['d', wd * 0.6], ['m', 45]]);
  }
  const ctx = { og: o, sd };
  if (pa) ctx.pa = pa;
  if (o === 'cruz') { const cm = T.cruz === 'alto' ? 1.35 : T.cruz === 'rasteiro' ? 0.35 : 1; ctx.hd = ['CA', 'ZAG', 'SA'].includes(ppS) || rs === 'piv' || rs === 'area' ? (R2() < 0.6 * cm ? 1 : 0) : (R2() < 0.25 * cm ? 1 : 0); }
  return ctx;
}

// instruções individuais (técnico escolhe o papel de cada um no jogo): pequenos ajustes no setor e no peso na hora do chute
const PIFX = { prof: { atk: 0.004, mid: -0.002, shot: 1.12 }, chutar: { atk: 0.001, shot: 1.35 }, pass: { mid: 0.003, shot: 0.75 }, recuado: { def: 0.004, atk: -0.003, shot: 0.6 } };
const PI_N = { prof: 'Mais fundo no ataque', chutar: 'Chutar mais', pass: 'Passar mais', recuado: 'Ficar mais atrás' };
// entrosamento tático: jogos seguidos no mesmo desenho (0 a 1)
function famLevel(club) { if (!club.mgr) return 0.6; const f = (club.fam || {})[club.tactic.form] || 0; return Math.min(1, f / 10); }
// ---------- força de cada setor ----------
function sideStr(W, club, xi, sentOff, home) {
  const lines = { GOL: [], DEF: [], MEI: [], ATA: [] };
  // cada um conta na linha da vaga em que foi escalado (vale também para o desenho livre do técnico)
  const dsl = clubSlots(club), slots = dsl.map((pp, k) => (k === 0 ? 'GOL' : GROUP[pp] || 'MEI'));
  const f = [slots.filter(x => x === 'DEF').length, slots.filter(x => x === 'MEI').length, slots.filter(x => x === 'ATA').length];
  const rfx = { atk: 0, mid: 0, def: 0 }, PI = club.tactic.pi || {};
  xi.forEach((id, k) => {
    if (sentOff.has(id)) return;
    const p = W.players[id], slot = slots[k] || p.pos, ds = dsl[k];
    let v = p.ovr * (0.7 + 0.3 * p.fit / 100) * (0.96 + 0.08 * p.mor / 100);
    v *= ds ? fitPos(ppOf(p), ds) : p.pos !== slot ? 0.88 : 1;
    const r = fnAt(club, k), fx = ROLE_FX[r] || {};
    if (slot !== 'GOL') v *= roleFit(p, r); rfx.atk += fx.atk || 0; rfx.mid += fx.mid || 0; rfx.def += fx.def || 0;
    { const q = PIFX[PI[id]]; if (q) { rfx.atk += q.atk || 0; rfx.mid += q.mid || 0; rfx.def += q.def || 0; } } // instrução individual
    if (r === 'lib' && club.tactic.line === 'alta') rfx.def += 0.008; // goleiro-líbero combina com linha alta
    lines[slot].push(v);
  });
  const avg = (a, n) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 40) * Math.min(1, a.length / Math.max(1, n)) ** 0.6;
  let gk = avg(lines.GOL, 1), def = avg(lines.DEF, f[0]) * 0.75 + avg(lines.MEI, f[1]) * 0.25, mid = avg(lines.MEI, f[1]), atk = avg(lines.ATA, f[2]) * 0.65 + avg(lines.MEI, f[1]) * 0.35;
  def *= 1 + rfx.def; mid *= 1 + rfx.mid; atk *= 1 + rfx.atk;
  const st = club.tactic.style;
  if (st === 'defensivo') { def *= 1.06; atk *= 0.93; }
  if (st === 'ofensivo') { atk *= 1.06; def *= 0.95; }
  if (st === 'posse') { mid *= 1.05; atk *= 0.98; }
  if (st === 'contra') { def *= 1.02; mid *= 0.96; }
  if (club.tactic.press) mid *= 1.04;
  const T = club.tactic;
  if (T.line === 'baixa') { def *= 1.03; atk *= 0.97; } else if (T.line === 'alta') { mid *= 1.03; def *= 0.97; }
  if (T.tempo === 'lento') { mid *= 1.02; atk *= 0.98; } else if (T.tempo === 'rapido') { atk *= 1.03; mid *= 0.98; }
  if (T.width === 'fechado') { def *= 1.02; atk *= 0.985; } else if (T.width === 'aberto') { atk *= 1.02; def *= 0.985; }
  if (T.pass === 'curto') { mid *= 1.03; atk *= 0.985; } else if (T.pass === 'direto') { atk *= 1.02; mid *= 0.97; }
  // capitão em campo: o time se organiza melhor
  if (T.cap && xi.includes(T.cap) && !sentOff.has(T.cap)) { def *= 1.01; mid *= 1.01; }
  const men = xi.filter(id => !sentOff.has(id)).length;
  if (men < 11) { const k = 1 - (11 - men) * 0.06; mid *= k; atk *= k; def *= k; }
  // entrosamento: quanto mais jogos naquele desenho, melhor o time se entende (clube da máquina tem um nível médio)
  { const fm = famLevel(club); def *= 1 + 0.015 * fm; mid *= 1 + 0.015 * fm; atk *= 1 + 0.015 * fm; }
  if (home) { const fk = 0.85 + 0.3 * clamp((club.fans == null ? 60 : club.fans) / 100, 0, 1); gk += 1 * fk; def += 2.5 * fk; mid += 2.5 * fk; atk += 2.5 * fk; /* v168: 2 → 2,2 (continuidade); v172: 2,5 (as decisões por habilidade tiravam ~1,5 ponto do mandante) */ } // torcida grande empurra um pouco mais
  return { gk, def, mid, atk };
}

// ---------- partida (um minuto por vez) ----------
function newMatch(W, lg, h, a, o = {}) {
  const H = W.clubs[h], A = W.clubs[a];
  fixLineup(W, H); fixLineup(W, A);
  aiTactic(W, H, A); aiTactic(W, A, H);
  return { star: { h: starOf(W, H.xi), a: starOf(W, A.xi) }, lg, cup: !!o.cup, dom: !!o.dom, neutral: !!o.neutral, stage: o.stage || null, h, a, min: 0, gh: 0, ga: 0, ev: [], hx: H.xi.slice(), ax: A.xi.slice(), hb: H.bench.slice(), ab: A.bench.slice(), subs: { h: 0, a: 0 }, off: [], yel: {}, st: { sh: [0, 0], ps: [0, 0], on: [0, 0], xg: [0, 0], mo: [] }, rt: {}, ball: { x: 0.5, y: 0.5, side: 0 }, done: false, att: 0, sub: [] };
}
function pickWeighted(W, ids, w) { const arr = ids.map(id => [id, Math.max(0.01, w(W.players[id]))]); let t = arr.reduce((s, x) => s + x[1], 0) * R(); for (const [id, v] of arr) { t -= v; if (t <= 0) return id; } return arr[0][0]; }
// estatísticas extras (passes, desarmes, interceptações, impedimentos): só contagem para a tela.
// Usam um sorteio próprio, separado do Math.random do jogo, para não mexer em nada do resultado
let _s2 = (Date.now() ^ 0x9e3779b9) >>> 0;
const R2 = () => { _s2 ^= _s2 << 13; _s2 >>>= 0; _s2 ^= _s2 >>> 17; _s2 ^= _s2 << 5; _s2 >>>= 0; return _s2 / 4294967296; };
const POIS = l => { let k = 0, p = Math.exp(-l), c = p, u = R2(); while (u > c && k < 30) { k++; p *= l / k; c += p; } return k; };
const PASS_W = { GOL: 0.5, DEF: 1, MEI: 1.6, ATA: 0.7 }, TK_W = { GOL: 0.05, DEF: 1.5, MEI: 1, ATA: 0.35 };
function pickW(ids, W, tab) { let t = 0; const w = ids.map(id => { const v = tab[W.players[id].pos] || 1; t += v; return v; }); let u = R2() * t; for (let i = 0; i < ids.length; i++) { u -= w[i]; if (u <= 0) return ids[i]; } return ids[ids.length - 1]; }
function extraStats(W, M, t, AS, DS, XI, OXI, club, oclub, off, RUN) {
  const X = M.st.x || (M.st.x = { pa: [0, 0], pc: [0, 0], ds: [0, 0], it: [0, 0], im: [0, 0] }), pp = M.st.pp || (M.st.pp = {});
  const T = club.tactic || {}, OT = oclub.tactic || {}, o = 1 - t;
  const mine = XI.filter(id => !off.has(id)), oth = OXI.filter(id => !off.has(id));
  if (!mine.length || !oth.length) return;
  const base = ({ curto: 10, misto: 8.5, direto: 6 }[T.pass] || 8.5) + (T.style === 'posse' ? 1.5 : T.style === 'contra' ? -1.5 : 0);
  // v167 (4e): os toques da jogada (quem passou, para quem, se chegou; quem desarmou ou interceptou) entram nos números;
  // o resto do minuto (bola trocada atrás e no meio, que a jogada não desenha) continua por sorteio
  let pN = 0, tkN = 0, inN = 0;
  if (RUN && RUN.seq) for (const e of RUN.seq) {
    if (e.k === 'pa' || e.k === 'cr') { pN++; const q = pp[e.p] || (pp[e.p] = [0, 0, 0]); X.pa[t]++; q[0]++; if (e.ok) { X.pc[t]++; q[1]++; } }
    else if (e.k === 'tk') { tkN++; X.ds[o]++; (pp[e.p] || (pp[e.p] = [0, 0, 0]))[2]++; }
    else if (e.k === 'in') { inN++; X.it[o]++; const q = pp[e.p] || (pp[e.p] = [0, 0, 0]); q[3] = (q[3] || 0) + 1; }
  }
  const n = POIS(Math.max(0.5, base + (T.tempo === 'rapido' ? 1 : T.tempo === 'lento' ? -1 : 0) - (RUN ? PLAY_PPM : 0))), rat = AS.mid / (AS.mid + DS.mid);
  const acc = clamp(0.8 + (rat - 0.5) * 0.5 + (T.pass === 'curto' || T.style === 'posse' ? 0.05 : T.pass === 'direto' ? -0.08 : 0), 0.62, 0.94);
  for (let i = 0; i < n; i++) { const id = pickW(mine, W, PASS_W), ok = R2() < acc, q = pp[id] || (pp[id] = [0, 0, 0]); X.pa[t]++; q[0]++; if (ok) { X.pc[t]++; q[1]++; } }
  const dsN = POIS(0.32 * clamp(DS.def / AS.atk, 0.7, 1.4) * (OT.press ? 1.2 : 1) * (OT.line === 'alta' ? 1.1 : 1)), itN = RUN ? 0 : POIS(0.28 * clamp(DS.mid / AS.mid, 0.7, 1.4)); // com a jogada, interceptação só a de verdade
  for (let i = 0; i < dsN; i++) { const id = pickW(oth, W, TK_W); X.ds[o]++; (pp[id] || (pp[id] = [0, 0, 0]))[2]++; }
  X.it[o] += itN;
  // v168: posse de verdade — segundos com a bola no minuto (toques da jogada + troca de passes); o resto do minuto é do rival
  { const pt = X.pt || (X.pt = [0, 0]), toq = (RUN && RUN.seq ? RUN.seq.filter(e => e.k === 'pa' || e.k === 'dr' || e.k === 'cr').length : 2.8) + n, sec = clamp(16 + toq * 3.3, 16, 52); pt[t] += sec; pt[o] += 60 - sec; }
  const iq = L => L.reduce((a, id) => { const q = A16(W.players[id]); return a + (q.dec + q.pos) / 2; }, 0) / Math.max(1, L.length);
  if (R2() < 0.042 * (OT.line === 'alta' ? 1.6 : OT.line === 'baixa' ? 0.6 : 1) * (T.pass === 'direto' ? 1.25 : 1) * clamp(1 + (62 - iq(mine)) / 40, 0.7, 1.4) * clamp(1 + (iq(oth) - 62) / 50, 0.8, 1.25)) X.im[t]++; // v172: atacante esperto cai menos na linha; defesa esperta arma melhor
}
const rate = (M, id, d) => { M.rt[id] = (M.rt[id] == null ? 6.2 : M.rt[id]) + d; };
// quem chuta, quem dá o passe e quem cabeceia no escanteio, pela posição
// quem finaliza: posição (centroavante na frente) x ataque. Antes era ataque^4 e o craque ficava com metade dos chutes do time
// (artilheiros com 45-60 gols no ano, 6,8 hat-tricks a cada 100 jogos). Agora ataque^2,75 e a marcação dentro do jogo:
// artilheiros de liga com 20-30 gols, ~25% dos gols do time, ~3 hat-tricks a cada 100 jogos (como nas ligas de verdade)
const SHOT_W = { CA: 5, SA: 4, PD: 3.6, PE: 3.6, MEI: 3, MD: 2, ME: 2, MC: 1.5, VOL: 0.7, LD: 0.6, LE: 0.6, ZAG: 0.5 };
const SHOT_EXP = 2.75, MARK = 0.75;
let G_K = 0.105; // v139: recalibrado depois dos atributos novos (ajuste fino da conversão)
const VAR_P = Number(process.env.FUT_VAR_P || 0.04); // chance de o VAR anular um gol (a variável é só para testes)
const AST_W = { MEI: 4, PD: 3.4, PE: 3.4, MD: 3, ME: 3, SA: 2.6, MC: 2.2, CA: 1.8, LD: 1.9, LE: 1.9, VOL: 1, ZAG: 0.4 };
const HEAD_W = { ZAG: 3.4, CA: 3.6, SA: 1.4, VOL: 1.3, MC: 1, MEI: 0.7, LD: 0.6, LE: 0.6, MD: 0.6, ME: 0.6, PD: 0.7, PE: 0.7 };
// de onde saiu o chute de bola rolando: 'area' (dentro da área), 'contra' (contra-ataque) ou 'longe' (de fora da área).
// É sorteado DEPOIS do resultado, só para rotular (a chance de gol não muda): de longe sai mais chute para fora e pouco gol, como no futebol de verdade
const LONGE = { gol: 0.17, defesa: 0.42, trave: 0.35, fora: 0.52 };
function shotZone(out, turned) {
  if (turned && R() < 0.25) return 'contra';
  return R() < LONGE[out] ? 'longe' : 'area';
}
// chutes e gols por origem da jogada (painel 📊 da partida)
function ctxStat(M, t, cx, hit) { if (!cx) return; const X = M.st.x || (M.st.x = {}); const o = X.or || (X.or = {}); const q = o[cx.og] || (o[cx.og] = [0, 0, 0, 0]); q[t]++; if (hit) q[2 + t]++; if (cx.sd) { const sd = X.sd || (X.sd = { e: [0, 0], m: [0, 0], d: [0, 0] }); sd[cx.sd][t]++; } }
// marcas dos craques (saem dos atributos): driblador, pivô, especialista em falta, cruzador
const TRAIT_N = { drib: '🪄 Driblador', piv: '🧱 Pivô', fk: '🎯 Bola parada', xr: '📐 Cruzador' };
function traits(p) {
  if (!p || p.pos === 'GOL') return [];
  const pp = ppOf(p), a0 = attr(p, 0), a2 = attr(p, 2), a3 = attr(p, 3), o = [];
  if (['PE', 'PD', 'ME', 'MD', 'MEI', 'SA'].includes(pp) && a0 >= 83) o.push('drib');
  if (pp === 'CA' && a3 >= 82) o.push('piv');
  if (a2 >= 84 && a0 >= 78) o.push('fk');
  if (['LD', 'LE', 'MD', 'ME'].includes(pp) && a2 >= 80) o.push('xr');
  return o;
}
const hasT = (W, id, t) => traits(W.players[id]).includes(t);
// quem entrou do banco nos últimos `w` minutos (super-reserva)
function subFresh(M, w = 20) { const o = {}; for (const e of M.ev) if (e.t === 'sub' && M.min - e.m <= w) o[e.p] = 1; return o; }
// v176: tipo do chute/gol pelo perfil de quem chuta e pela jogada (só rótulo: não muda a chance de gol)
function shotTp(W, sc, k, cx, rt) {
  const a = A16(W.players[sc]), st = STR5(W.players[sc]), u = R2(), og = cx && cx.og, hd = (cx && cx.hd) || k === 'esc' || rt === 'cruzada';
  if (k === 'pen') return u < 0.06 ? 'panenka' : u < 0.16 ? 'paradinha' : u < 0.55 ? 'forte' : 'canto';
  if (k === 'falta' && !hd && rt !== 'ensaiada') return u < 0.12 ? 'barreira_baixo' : u < 0.7 ? 'barreira_cima' : 'colocado';
  if (hd) return u < 0.42 ? 'cabeca_baixo' : u < 0.66 ? 'contrape' : u < 0.82 && a.agi > 66 ? 'peixinho' : 'desvio';
  if (og === 'cruz') return u < 0.03 && a.agi > 74 && a.fin > 74 ? 'bicicleta' : u < 0.35 ? 'voleio' : 'primeira';
  if (og === 'reb') return u < 0.7 ? 'primeira' : 'empurra';
  if (og === 'fora' || (cx && cx.z === 'longe')) return u < 0.45 ? 'bomba' : u < 0.85 || st.sk < 4 ? 'angulo' : 'trivela';
  if (og === 'ind') return st.sk >= 4 && u < 0.5 ? 'drible' : u < 0.8 ? 'colocado' : 'cruzado';
  if (og === 'contra' || og === 'enf') return u < 0.15 && a.cmp > 74 ? 'cavadinha' : u < 0.6 ? 'colocado' : 'cruzado';
  return u < 0.35 ? 'cruzado' : u < 0.65 ? 'colocado' : u < 0.9 ? 'forte' : st.sk >= 4 ? 'trivela' : 'bico';
}
function stepMatch(W, M) { _ep = ++_epN; try { return stepMinute(W, M); } finally { _ep = 0; } }
function stepMinute(W, M) {
  if (M.done) return;
  M.min++;
  const off = new Set(M.off);
  const H = W.clubs[M.h], A = W.clubs[M.a];
  const sh = sideStr(W, H, M.hx, off, !M.neutral), sa = sideStr(W, A, M.ax, off, false);
  if (M.boost) for (const [S2, b] of [[sh, M.boost.h], [sa, M.boost.a]]) if (b) { S2.atk *= b; S2.mid *= b; S2.def *= b; }
  /* v213: jogo ~15% mais difícil para quem é treinado por gente: o time do jogador rende um pouco menos e o do computador se empenha mais contra ele */
  if (!!H.mgr !== !!A.mgr) for (const [S2, hum] of [[sh, !!H.mgr], [sa, !!A.mgr]]) { const f = hum ? 0.985 : 1.015; /* v220: dificuldade +5% (v213 era +15%: 0,95/1,045) */ S2.atk *= f; S2.mid *= f; S2.def *= f; }
  /* v213: goleada: quem perde por 3+ fecha a casinha (time do computador) e quem ganha por 3+ relaxa depois dos 60' (inclusive o do jogador) — acaba com os placares gigantes */
  for (const [S2, cl, dg] of [[sh, H, M.gh - M.ga], [sa, A, M.ga - M.gh]]) { if (dg <= -3 && !cl.mgr) { S2.def *= 1.12; S2.mid *= 1.03; S2.atk *= 0.9; } else if (dg >= 3 && M.min >= 60 && cl.mgr) { S2.atk *= 0.9; S2.mid *= 0.97; } }
  // o placar mexe no jogo (só nos times do computador): quem perde se lança ao ataque no 2º tempo e abre espaço atrás;
  // quem ganha por 1 no fim recua e segura; quem ganha folgado tira o pé
  const push = { h: 0, a: 0 };
  for (const [S2, cl, tm, diff] of [[sh, H, 'h', M.gh - M.ga], [sa, A, 'a', M.ga - M.gh]]) {
    if (cl.mgr && !cl.autoSub) continue;
    const late = clamp((M.min - 55) / 35, 0, 1);
    if (diff < 0 && diff > -3 && late > 0) { const f = late * (diff === -1 ? 1 : 0.7); S2.atk *= 1 + 0.12 * f; S2.mid *= 1 + 0.04 * f; S2.def *= 1 - 0.07 * f; push[tm] = f; }
    else if (diff === 1 && M.min >= 70) { const f = clamp((M.min - 70) / 20, 0, 1); S2.def *= 1 + 0.07 * f; S2.atk *= 1 - 0.08 * f; }
    else if (diff >= 3 && M.min >= 60) { S2.atk *= 0.94; S2.mid *= 0.97; }
  }
  // momento do jogo (vale para todos): quem acabou de sofrer o gol vai para cima por uns 8 minutos;
  // no fim, com o mandante empatando ou perdendo, a torcida empurra
  if (M.lgo && M.min - M.lgo.m <= 6) { const S2 = M.lgo.s === 'h' ? sa : sh; S2.atk *= 1.03; }
  if (!M.neutral && M.min >= 75 && M.gh <= M.ga) sh.atk *= 1.02;
  // v141: ritmo do jogo — às vezes um time sufoca por uns 5 minutos (o mais forte no meio aparece mais) e às vezes o jogo trava no meio
  if (M.spell && M.min > M.spell.until) M.spell = null;
  if (!M.spell && M.min >= 6 && M.min <= 86 && R2() < 0.055) {
    const pm = Math.pow(sh.mid, 3) / (Math.pow(sh.mid, 3) + Math.pow(sa.mid, 3)), d = 4 + Math.floor(R2() * 3);
    if (R2() < 0.75) { const s = R2() < 0.5 + (pm - 0.5) * 0.6 ? 'h' : 'a'; M.spell = { k: 'p', s, until: M.min + d }; M.ev.push({ m: M.min, t: 'pres', s }); }
    else { M.spell = { k: 't', until: M.min + d }; M.ev.push({ m: M.min, t: 'trav', s: 'h' }); }
  }
  if (M.spell && M.spell.k === 'p') { const [S2, O2] = M.spell.s === 'h' ? [sh, sa] : [sa, sh]; S2.mid *= 1.07; S2.atk *= 1.04; O2.atk *= 0.97; }
  if (H.tactic.mk === 'sim') sh.mid *= 0.993; if (A.tactic.mk === 'sim') sa.mid *= 0.993; // um sai da zona para colar no craque
  const pH = Math.pow(sh.mid, 3) / (Math.pow(sh.mid, 3) + Math.pow(sa.mid, 3));
  // v168: continuidade — quem roubou a bola no fim do minuto passado começa este com ela (contra-ataque); quem terminou com ela tende a continuar
  let pHc = pH; const CT = M.cont;
  if (CT && PLAY && !process.env.NO_PLAY) { const toH = CT.lost ? CT.by !== 'h' : CT.by === 'h', c = CT.lost ? CONT_L : CONT_K; pHc = pH + ((toH ? 1 : 0) - pH) * c; }
  M.cont = null;
  const home = R() < pHc; const t = home ? 0 : 1;
  M.st.ps[t]++;
  { const q = Math.min(5, Math.floor((M.min - 1) / 15)); if (!M.st.p15) M.st.p15 = []; if (!M.st.p15[q]) M.st.p15[q] = [0, 0]; M.st.p15[q][t]++; } // posse por intervalo de 15 min
  const [AS, DS, XI, OXI, club, oclub] = home ? [sh, sa, M.hx, M.ax, H, A] : [sa, sh, M.ax, M.hx, A, H];
  const team = home ? 'h' : 'a';
  // bola no campinho 2D: avança para o gol de quem defende
  const dir = home ? 1 : -1;
  M.ball = { x: clamp(0.5 + dir * rnd(0.05, 0.32), 0.05, 0.95), y: rnd(0.15, 0.85), side: t };
  // chute por minuto (~0,25 de bola rolando): mesma fórmula de força de antes, escalada para ~25 chutes por jogo
  let chP = 0.238 * Math.pow(AS.atk / DS.def, CHP_EXP); // (0,23 → 0,2335 na v93: compensa o encaixe das funções; 0,238 na v95: compensa contrapressão/recompor)
  if (club.tactic.style === 'contra' && !home === (pH > 0.5)) chP *= 1.12;
  const oppPush = push[home ? 'a' : 'h']; if (oppPush) chP *= 1 + 0.18 * oppPush; // o rival se lançou: sobra espaço no contra-ataque
  { const T = club.tactic, OT = oclub.tactic, tr = M.lp != null && M.lp !== t;
    if (T.tempo === 'rapido') chP *= 1.06; else if (T.tempo === 'lento') chP *= 0.94;
    if (tr && T.pass === 'direto') chP *= 1.1; // bola longa no contra-ataque
    if (tr && OT.line === 'alta') chP *= 1.12; else if (OT.line === 'baixa') chP *= 0.96; // linha alta deixa espaço nas costas
    if (tr && OT.perda === 'contra') chP *= 0.95; else if (tr && OT.perda === 'recompor') chP *= 0.93;
    if (T.perda === 'recompor') chP *= 0.975;
    chP = clamp(chP, 0.1, 0.5); }
  chP = clamp(chP, 0.1, 0.48);
  if (M.spell && M.spell.k === 't') chP *= 0.78; // jogo travado no meio: menos chances para os dois
  const onField = ids => ids.filter(id => !off.has(id));
  // notas mexem um pouco a cada lance (quem tem a bola cresce, quem é envolvido cai)
  { const mine = onField(XI), oth = onField(OXI); if (mine.length) rate(M, pick(mine), 0.05); if (oth.length && R() < 0.6) rate(M, pick(oth), -0.035); }
  if (!M.st.ck) { M.st.ck = [0, 0]; M.st.fl = [0, 0]; } // escanteios e faltas de cada time (vão para a tela)
  const zone = home ? M.ball.x : 1 - M.ball.x; // até onde o ataque chegou: 0,55 (meio) a 0,82 (perto da área)
  // faltas (~22 por jogo): quem defende comete ~0,2 por minuto, quem ataca ~0,045; cartão sai das faltas
  let setp = null;
  for (const [tm, ti, pf] of [[home ? 'a' : 'h', 1 - t, 0.2], [team, t, 0.045]]) {
    const cl = tm === 'h' ? H : A;
    const live = onField(tm === 'h' ? M.hx : M.ax).filter(x => W.players[x].pos !== 'GOL'); if (!live.length) continue;
    const desM = live.reduce((a, x) => a + A16(W.players[x]).des, 0) / live.length; // v139: time que desarma bem faz menos falta
    if (R() >= pf * (cl.tactic.press ? 1.25 : 1) * clamp(1 + (63 - desM) / 110, 0.82, 1.18)) continue;
    M.st.fl[ti]++;
    const id = pickWeighted(W, live, q => Math.max(10, 112 - A16(q).des)); // quem desarma mal comete mais falta
    // texto ao vivo: só a falta perigosa (de quem defende, perto da área) vira linha; antes do cartão, para o cartão ser o último lance
    const fp = tm !== team && zone > 0.7 ? M.ev.push({ m: M.min, t: 'falta', s: tm, p: id }) - 1 : -1;
    if (R() < (M.yel[id] ? 0.06 : 0.165)) { // quem já tem amarelo se segura mais
      if (M.yel[id]) { M.off.push(id); off.add(id); W.players[id].sus = 1; W.players[id].susK = 'r'; W.players[id].justSus = 1; rate(M, id, -1.2); M.ev.push({ m: M.min, t: 'verm', s: tm, p: id, two: 1 }); }
      else { M.yel[id] = 1; W.players[id].yc++; rate(M, id, -0.2); M.ev.push({ m: M.min, t: 'amar', s: tm, p: id }); if (W.players[id].yc % 3 === 0) { W.players[id].sus = Math.max(W.players[id].sus, 1); W.players[id].susK = 'y'; W.players[id].justSus = 1; } }
    } else if (R() < 0.0025) { M.off.push(id); off.add(id); W.players[id].sus = 2; W.players[id].susK = 'r'; W.players[id].justSus = 1; rate(M, id, -1.5); M.ev.push({ m: M.min, t: 'verm', s: tm, p: id }); }
    // falta de quem defende perto da área: pênalti (raro) ou falta perigosa (às vezes vira chute direto)
    if (tm !== team && !setp) { if (zone > 0.8 && R() < 0.22) setp = { k: 'pen', f: id }; else if (zone > 0.7 && R() < 0.19) setp = { k: 'falta' }; }
    if (fp >= 0 && setp && setp.k === 'pen' && setp.f === id) M.ev.splice(fp, 1); // virou pênalti: a linha do pênalti já conta a falta
  }
  // escanteio do minuto anterior (chute desviado/defendido) para quem segue atacando: ~30% viram cabeceio
  if (!setp && M.pendCk === team && R() < 0.3) setp = { k: 'esc' };
  M.pendCk = null;
  // tipo do lance (só rótulo, não mexe em chance nenhuma): a posse acabou de mudar de lado = pode ser contra-ataque
  const turned = M.lp != null && M.lp !== t; M.lp = t;
  // momento do jogo (gráfico de pressão): + para o mandante, − para o visitante; chute e bola parada pesam mais
  let mo = Math.max(0, zone - 0.5) * 120 + 8;
  // v166 (4c): a jogada de bola rolando acontece antes e decide a chance — perdida no caminho = sem chute;
  // chegou com espaço/bom ângulo = chance maior (PLAY_Q normaliza para manter ~27 chutes por jogo)
  let RUN = null;
  if (PLAY && PLAY.runPlay && !process.env.NO_PLAY) { try { RUN = PLAY.runPlay(W, M, { A16, clubXY, ppOf, STR5 }, team, zone, CT && ((CT.lost && CT.by !== team) || (!CT.lost && CT.by === team)) ? CT : null); } catch (e) { RUN = null; } }
  const playF = RUN ? (RUN.lost ? PLAY_LOST : Math.pow(RUN.q, PLAY_EXP) / PLAY_Q) : 1;
  extraStats(W, M, t, AS, DS, XI, OXI, club, oclub, off, RUN); // v167 (4e): passes, desarmes e interceptações da jogada contam de verdade
  let shotNow = !!setp || R() < chP * playF;
  // falta tática: no contra-ataque, alguém de quem defende derruba o portador e leva amarelo (a chance morre ali)
  if (shotNow && !setp && turned && R2() < 0.3) {
    const ot = oclub.tactic.tf, tfP = ot === 'sim' ? 0.45 : ot === 'nao' ? 0 : 0.12;
    const cands = onField(OXI).filter(id => W.players[id].pos !== 'GOL' && !M.yel[id]);
    if (cands.length && R2() < tfP) {
      const tw = id => (['VOL', 'MC'].includes(ppOf(W.players[id])) ? 3 : W.players[id].pos === 'DEF' ? 1.5 : 1) * (mRole(W, M, id) === 'des' ? 1.5 : 1);
      let u = R2() * cands.reduce((a, id) => a + tw(id), 0), id = cands[0]; for (const c of cands) { u -= tw(c); if (u <= 0) { id = c; break; } }
      const tm = home ? 'a' : 'h'; shotNow = false; M.st.fl[1 - t]++;
      M.yel[id] = 1; W.players[id].yc++; rate(M, id, -0.1);
      if (W.players[id].yc % 3 === 0) { W.players[id].sus = Math.max(W.players[id].sus, 1); W.players[id].susK = 'y'; W.players[id].justSus = 1; }
      M.ev.push({ m: M.min, t: 'amar', s: tm, p: id, tat: 1 });
      const X = M.st.x || (M.st.x = {}); X.tat = X.tat || [0, 0]; X.tat[1 - t]++;
      mo += 22;
    }
  }
  if (shotNow) {
    const shooters = onField(XI).filter(id => W.players[id].pos !== 'GOL');
    // bola parada vem das faltas e dos escanteios; o resto é jogada de bola rolando
    const k = setp ? setp.k : null;
    const best = (ids, f) => ids.slice().sort((a, b) => f(W.players[b]) - f(W.players[a]))[0];
    let sc, tk = null;
    // cobradores escolhidos pelo técnico (se estiverem em campo); senão o melhor para a cobrança
    const tac = club.tactic, mine = id => id && shooters.includes(id);
    if (k === 'pen') sc = mine(tac.pk) ? tac.pk : best(shooters, p => A16(p).cmp + A16(p).bpa * 0.6 + A16(p).fin * 0.4);
    // alvo da bola parada (escolhido pelo técnico): a bola procura ele 3x mais
    const headW = p => (HEAD_W[ppOf(p)] || 1) * ((ROLE_FX[mRole(W, M, p.id)] || {}).head || 1) * Math.pow(A16(p).cab / 70, 3) * (tac.spT === p.id ? 3 : 1); // v139: cabeceio
    let rt = null;
    if (k === 'falta') {
      const fkT = mine(tac.fk) ? tac.fk : best(shooters, p => A16(p).bpa + A16(p).fin * 0.3);
      rt = ['direta', 'cruzada', 'ensaiada'].includes(tac.fkR) ? tac.fkR : (() => { const u = R2(); return u < 0.28 ? 'cruzada' : u < 0.4 ? 'ensaiada' : 'direta'; })();
      if (rt === 'cruzada') { tk = fkT; sc = pickWeighted(W, shooters.filter(id => id !== tk), headW) || fkT; }
      else if (rt === 'ensaiada') { tk = fkT; sc = best(shooters.filter(id => id !== tk), p => attr(p, 0)) || fkT; }
      else sc = fkT;
    }
    else if (k === 'esc') { rt = tac.ckR && tac.ckR !== 'misto' ? tac.ckR : null; tk = mine(tac.ck) ? tac.ck : best(shooters, p => A16(p).bpa + A16(p).cru * 0.5); sc = pickWeighted(W, shooters.filter(id => id !== tk), headW) || tk; }
    // quem já finalizou muito no jogo passa a ser mais marcado: a bola procura os outros (gols menos concentrados num só)
    else { M.shc = M.shc || {}; const fresh = subFresh(M), stM = oclub.tactic.mk === 'sim' && M.star ? M.star[team] : null; sc = pickWeighted(W, shooters, p => (RUN && RUN.end === p.id ? PLAY_END * clamp(A16(p).fin / 70, 0.8, 1.3) : 1) * (1 + 0.07 * clamp(((M.conf || {})[p.id]) || 0, -2, 3)) * /* v172: finalizador e confiança */ (SHOT_W[ppOf(p)] || 1) * ((ROLE_FX[mRole(W, M, p.id)] || {}).shot || 1) * ((PIFX[(tac.pi || {})[p.id]] || {}).shot || 1) * Math.pow(attr(p, 0) / 70, SHOT_EXP) * Math.pow((A16(p).fin * 0.6 + A16(p).dri * 0.25 + A16(p).ace * 0.15) / 70, 1.2) * Math.pow(MARK, M.shc[p.id] || 0) * (fresh[p.id] ? 1.3 : 1) * (p.id === stM ? 0.55 : 1)); M.shc[sc] = (M.shc[sc] || 0) + 1; }
    const q = AS.atk / (AS.atk + DS.def);
    // conversão ~10%: multiplicador 0,1 (com acréscimo maior, mais trocas e o placar mexendo no jogo, a média segue ~2,7 gols)
    const aS = A16(W.players[sc]), gkA = (() => { const g = onField(OXI).find(id => W.players[id].pos === 'GOL'); return g ? A16(W.players[g]) : null; })();
    // v139: finalização e compostura de quem chuta; reflexo do goleiro (perto do nível dele não muda nada)
    let olim = 0; if (k === 'esc' && tk && R2() < 0.006) { sc = tk; olim = 1; } // v176: gol olímpico (direto do escanteio), raríssimo
    let gP = G_K * Math.pow(q / 0.5, 1.6) * (1 - (DS.gk - 70) / 110) * (0.8 + (aS.fin * 0.65 + aS.cmp * 0.35) / 400) * (gkA ? clamp(1 - (gkA.ref - DS.gk) / 160, 0.88, 1.12) : 1);
    // v168: xG pela jogada — chegou com espaço e bom ângulo, chance maior; e às vezes sai na perna ruim (estrelas de perna ruim)
    let wk = 0;
    if (k !== 'pen') { if (RUN && !k && !RUN.lost) gP *= Math.pow(RUN.q / XG_Q, XG_EXP); if (R2() < 0.27) { wk = 1; gP *= (0.62 + 0.076 * STR5(W.players[sc]).wf); } gP /= WF_N; }
    { const cfS = clamp(((M.conf || {})[sc]) || 0, -2, 3); gP *= 1 + 0.03 * cfS; } // v172: confiança de quem chuta
    gP = clamp(gP, 0.035, 0.22);
    if (k === 'pen') {
      gP = clamp(0.77 * (1 - (DS.gk - 75) / 260) * (0.88 + (aS.cmp * 0.6 + aS.bpa * 0.4) / 800) * (gkA ? clamp(1 - (gkA.ref - DS.gk) / 300, 0.94, 1.06) : 1), 0.6, 0.9); // v139: compostura e bola parada no pênalti
      M.ev.push({ m: M.min, t: 'lance', k, s: team, p: sc, f: setp.f || null, var: R() < 0.25 ? 1 : 0 });
    } else if (k === 'falta') { gP = clamp(gP * (rt === 'direta' ? clamp(aS.bpa / 72, 0.7, 1.3) : rt === 'cruzada' ? clamp(aS.cab / 72, 0.75, 1.3) : 1) * (rt === 'ensaiada' ? 0.75 : 0.7) * (rt === 'direta' && hasT(W, sc, 'fk') ? 1.15 : rt === 'cruzada' && hasT(W, tk, 'xr') ? 1.1 : 1), 0.03, 0.12); M.ev.push({ m: M.min, t: 'lance', k, s: team, p: tk || sc, rt }); }
    else if (k === 'esc') { gP = clamp(gP * 0.85 * clamp(aS.cab / 72, 0.75, 1.3) * (hasT(W, tk, 'fk') || hasT(W, tk, 'xr') ? 1.08 : 1), 0.03, 0.15); M.ev.push({ m: M.min, t: 'lance', k, s: team, p: tk, rt }); }
    M.st.sh[t]++;
    if (!M.st.xg) M.st.xg = [0, 0];
    M.st.xg[t] = Math.round((M.st.xg[t] + gP) * 100) / 100; // gols esperados (xG): a chance real de cada finalização
    mo += 35 + gP * 120;
    M.ball = { x: home ? 0.92 : 0.08, y: rnd(0.35, 0.65), side: t, shot: 1 };
    const gkId = onField(OXI).find(id => W.players[id].pos === 'GOL');
    // VAR: ~4% dos gols de bola rolando/bola parada são anulados na revisão (impedimento, falta, mão)
    const hit = R() < gP;
    if (hit && k !== 'pen' && R() < VAR_P) {
      M.st.on[t]++;
      M.ev.push({ m: M.min, t: 'anul', s: team, p: sc, why: 'impedimento' }); // VAR só anula o que dá para ver: impedimento (o 2D deixa o atacante à frente da zaga)
      mo += 20;
    } else if (hit) {
      M.st.on[t]++;
      const assistants = shooters.filter(id => id !== sc);
      const pAs = RUN && !k ? (RUN.end && RUN.end !== sc ? RUN.end : RUN.prev !== sc ? RUN.prev : null) : null; // v166: quem tocou para ele na jogada
      const as = k === 'esc' ? (tk !== sc ? tk : null) : k === 'pen' || k === 'falta' ? null : R() < 0.72 && assistants.length ? (pAs && assistants.includes(pAs) && R2() < PLAY_AS ? pAs : pickWeighted(W, assistants, p => (AST_W[ppOf(p)] || 1) * ((ROLE_FX[mRole(W, M, p.id)] || {}).ast || 1) * Math.pow(p.ovr / 70, 3))) : null;
      const ownC = !k && R2() < 0.035 ? onField(OXI).filter(id => W.players[id].pos === 'DEF') : null, own = ownC && ownC.length ? ownC[Math.floor(R2() * ownC.length)] : null; // v176: gol contra (zagueiro desvia)
      if (home) M.gh++; else M.ga++;
      const ps = W.players[sc]; if (own) { rate(M, own, -0.6); } else if (M.dom) { ps.dg = (ps.dg || 0) + 1; } else if (M.cup) { ps.cg = (ps.cg || 0) + 1; if (as) W.players[as].ca = (W.players[as].ca || 0) + 1; } else { ps.g++; if (as) W.players[as].a++; }
      if (M.cup && !own) { compStat(ps, M.lg)[1]++; if (as) compStat(W.players[as], M.lg)[2]++; }
      if (!own) rate(M, sc, 1.0); if (as) rate(M, as, 0.6); if (gkId) rate(M, gkId, -0.35); // gol: +1,0 (era 1,1, com ~8% menos gols)
      onField(OXI).filter(id => W.players[id].pos === 'DEF').forEach(id => rate(M, id, -0.11));
      const zg = k ? null : shotZone('gol', turned), cx = shotCtx(W, M, club, oclub, team, sc, as, zg, k, true);
      M.ev.push({ m: M.min, t: 'gol', s: team, p: own || sc, as: own ? null : as, k, z: zg, tp: own ? 'contra' : olim ? 'olimpico' : shotTp(W, sc, k, cx, rt), ...(own ? { ogl: 1, by: sc } : {}), ...(wk ? { wk: 1 } : {}), txt: pick(['GOOOL', 'GOL', 'GOLAÇO']), ...(cx || {}), ...(subFresh(M, 99)[sc] ? { ss: 1 } : {}) }); ctxStat(M, t, cx, true);
      M.lgo = { s: team, m: M.min };
      M.ball = { x: home ? 0.99 : 0.01, y: 0.5, side: t, goal: 1 };
    } else {
      // perdidos: ~27% no goleiro, ~70% para fora/travados, ~3% na trave (com 3x mais chutes, "no gol" fica em ~9)
      const r = R(), out = k === 'pen' ? (r < 0.65 ? 'defesa' : r < 0.9 ? 'fora' : 'trave') : r < 0.27 ? 'defesa' : r < 0.965 ? 'fora' : 'trave';
      if (out === 'defesa') { M.st.on[t]++; if (gkId) rate(M, gkId, k === 'pen' ? 0.9 : 0.09); } // defesa comum: +0,09 (era 0,15 com metade das defesas)
      if (k === 'pen') rate(M, sc, -0.6);
      const zo = k ? null : shotZone(out, turned), cx = shotCtx(W, M, club, oclub, team, sc, null, zo, k, false);
      M.ev.push({ m: M.min, t: out, s: team, p: sc, k, z: zo, tp: shotTp(W, sc, k, cx, rt), ...(cx || {}) }); ctxStat(M, t, cx, false);
      // chute para fora de bola rolando: ~38% bate num zagueiro antes (só rótulo, com o sorteio separado; nada muda no resultado)
      if (out === 'fora' && !k && R2() < 0.38) { M.ev[M.ev.length - 1].b = 1; const X = M.st.x; if (X) { X.bl = X.bl || [0, 0]; X.bl[t]++; } }
      // desvio ou defesa para o lado: escanteio
      if (k !== 'pen' && R() < (out === 'defesa' ? 0.3 : out === 'fora' ? 0.33 : 0.2)) { M.st.ck[t]++; M.pendCk = team; M.ev.push({ m: M.min, t: 'ck', s: team }); }
    }
  } else if (zone > 0.68 && R() < 0.098 * (club.tactic.width === 'aberto' ? 1.2 : club.tactic.width === 'fechado' ? 0.85 : 1)) { M.st.ck[t]++; M.pendCk = team; M.ev.push({ m: M.min, t: 'ck', s: team }); } // cruzamento cortado para fora
  if (!M.st.mo) M.st.mo = [];
  M.st.mo.push(Math.round(clamp(mo, 0, 100)) * (home ? 1 : -1));
  if (PLAY && !process.env.NO_PLAY) { try { M.play = RUN ? PLAY.finishPlay(W, M, { A16, clubXY, ppOf }, team, RUN) : PLAY.buildPlay(W, M, { A16, clubXY, ppOf }, team); } catch (e) { M.play = null; } }
  // v172: confiança no jogo — gol e assistência sobem; passe errado, drible perdido e chute perdido descem (volta ao normal devagar)
  { const C = M.conf || (M.conf = {}), add = (id, v) => { if (id) C[id] = clamp((C[id] || 0) + v, -2, 3); };
    if (RUN && RUN.seq) for (const e of RUN.seq) { if ((e.k === 'pa' || e.k === 'cr') && e.ok === 0) add(e.p, -0.35); else if (e.k === 'dr') add(e.p, e.ok ? 0.12 : -0.3); }
    for (const e of M.ev) if (e.m === M.min && e.s === team) { if (e.t === 'gol') { add(e.p, 1.5); add(e.as, 1); } else if (e.t === 'fora' && !e.k) add(e.p, -0.25); }
    if (M.min % 5 === 0) for (const k in C) C[k] *= 0.9; }
  if (setp && shotNow && PLAY && PLAY.setPlay && !process.env.NO_PLAY) { try { const sp = PLAY.setPlay(W, M, team); if (sp) M.play = sp; } catch (e) { /* segue sem a jogada da bola parada */ } }
  if (RUN && !shotNow && !setp && !M.pendCk) { const L = RUN.seq[RUN.seq.length - 1]; M.cont = RUN.lost ? { lost: 1, by: team, x: L ? L.x : RUN.bx, y: L ? L.y : RUN.by, p: L ? L.p : null } : { lost: 0, by: team, x: RUN.bx, y: RUN.by, p: RUN.end }; } // v168: onde a bola ficou // v163 (4a): a jogada do minuto, toque a toque (em paralelo: não mexe no resultado)
  // lesões (para cada time); os cartões agora saem das faltas, lá em cima
  for (const [ids, tm] of [[M.hx, 'h'], [M.ax, 'a']]) {
    const live = onField(ids), cl = tm === 'h' ? H : A;
    if (R() < 0.0022) {
      const inv = new Set(RUN ? RUN.seq.flatMap(e => [e.p, e.to]).filter(Boolean) : []); // v168: a lesão nasce de uma disputa da jogada (quem estava no lance) ou do cansaço
      const id = pickWeighted(W, live, q => (inv.has(q.id) ? 3 : 1) * (q.fit < 70 ? 1.6 : 1)) || pick(live); const p = W.players[id]; p.inj = Math.max(1, Math.round(irnd(1, 6) * (1.2 - FB.stf(cl, 'med') * 0.02))); M.ev.push({ m: M.min, t: 'lesao', s: tm, p: id, r: p.inj });
      autoSub(W, M, tm, id, true);
    }
    // cansaço
    const drain = (cl.tactic.press ? 0.15 : 0.115) * (cl.tactic.tempo === 'rapido' ? 1.1 : cl.tactic.tempo === 'lento' ? 0.92 : 1) * (cl.tactic.perda === 'contra' ? 1.06 : 1);
    live.forEach(id => { const p = W.players[id]; p.fit = Math.max(30, p.fit - drain * clamp(1.22 - A16(p).res / 220, 0.78, 1.15) /* v139: resistência */ * (p.age > 31 ? 1.15 : 1) * ((ROLE_FX[mRole(W, M, id)] || {}).dr || 1)); });
  }
  // substituições do computador (e de quem deixou no automático)
  for (const tm of ['h', 'a']) {
    const cl = W.clubs[tm === 'h' ? M.h : M.a];
    if (cl.mgr && !cl.autoSub) continue;
    const ids = tm === 'h' ? M.hx : M.ax, diff = tm === 'h' ? M.gh - M.ga : M.ga - M.gh;
    // troca tática: perdendo, entra um atacante no lugar de um defensor/volante; ganhando por 1 no fim, entra um zagueiro/volante
    if (!cl.mgr && (M.min === 58 || M.min === 72) && diff < 0 && M.subs[tm] < 5) tacticalSub(W, M, tm, 'ATA');
    if (!cl.mgr && M.min === 82 && diff === 1 && M.subs[tm] < 5) tacticalSub(W, M, tm, 'DEF');
    if ([60, 66, 74, 80, 86].includes(M.min) && M.subs[tm] < 5) {
      const tired = onField(ids).filter(id => W.players[id].pos !== 'GOL').sort((a, b) => W.players[a].fit - W.players[b].fit)[0];
      // cansado troca; e os times usam de 3 a 5 trocas por jogo (perto do que se vê na TV)
      if (tired && (W.players[tired].fit < 72 || (M.min >= 74 && M.subs[tm] < 3) || (M.min === 86 && M.subs[tm] < 4 && R() < 0.5))) autoSub(W, M, tm, tired, false);
    }
  }
  // acréscimo: sorteia no minuto 90 ANTES de testar o fim (antes o jogo acabava sempre no 90)
  // acréscimo pelo que aconteceu no 2º tempo (gols, trocas, cartões, lesões, VAR), como na vida real
  if (M.min === 90 && !M.extra) {
    const e2 = M.ev.filter(e => e.m > 45), n = t2 => e2.filter(e => e.t === t2).length;
    M.extra = clamp(Math.round(1 + n('gol') * 0.6 + n('sub') * 0.25 + (n('amar') + n('verm')) * 0.25 + n('lesao') * 0.8 + n('anul') * 1.2 + rnd(0, 1.5)), 2, 10);
    M.ev.push({ m: 90, t: 'acres', r: M.extra });
  }
  if (M.min >= 90 + (M.extra || 0)) finishMatch(W, M);
}
function autoSub(W, M, tm, outId, forced) {
  const xi = tm === 'h' ? M.hx : M.ax, bench = tm === 'h' ? M.hb : M.ab;
  if (M.subs[tm] >= 5) return false;
  const po = W.players[outId].pos, cl = W.clubs[tm === 'h' ? M.h : M.a], slot = clubSlots(cl)[xi.indexOf(outId)] || ppOf(W.players[outId]);
  const cand = bench.filter(id => avail(W.players[id]) && !M.sub.includes(id) && (po === 'GOL') === (W.players[id].pos === 'GOL'));
  const val = id => W.players[id].ovr * fitPos(ppOf(W.players[id]), slot) * (0.7 + 0.3 * W.players[id].fit / 100);
  const inId = cand.sort((a, b) => val(b) - val(a))[0];
  if (!inId) return false;
  return doSub(W, M, tm, outId, inId, forced);
}
function tacticalSub(W, M, tm, want) {
  const xi = tm === 'h' ? M.hx : M.ax, bench = tm === 'h' ? M.hb : M.ab, off = new Set(M.off);
  const inn = bench.filter(id => avail(W.players[id]) && !M.sub.includes(id) && W.players[id].pos === want).sort((a, b) => W.players[b].ovr - W.players[a].ovr)[0];
  if (!inn) return false;
  const outPos = want === 'ATA' ? ['DEF', 'MEI'] : ['ATA', 'MEI'];
  const out = xi.filter(id => !off.has(id) && outPos.includes(W.players[id].pos)).sort((a, b) => (M.rt[a] ?? 6.2) + W.players[a].fit / 100 - ((M.rt[b] ?? 6.2) + W.players[b].fit / 100))[0];
  if (!out) return false;
  return doSub(W, M, tm, out, inn);
}
function doSub(W, M, tm, outId, inId) {
  const xi = tm === 'h' ? M.hx : M.ax, bench = tm === 'h' ? M.hb : M.ab;
  const k = xi.indexOf(outId); if (k < 0 || M.off.includes(outId)) return false;
  if (!bench.includes(inId) || M.sub.includes(inId) || M.subs[tm] >= 5) return false;
  xi[k] = inId; bench.splice(bench.indexOf(inId), 1); bench.push(outId); M.sub.push(inId, outId); M.subs[tm]++;
  M.ev.push({ m: M.min, t: 'sub', s: tm, p: inId, o: outId });
  return true;
}
function finishMatch(W, M) {
  M.done = true;
  // craque do jogo: maior nota (quem ganhou leva um empurrão)
  { const res0 = M.gh > M.ga ? 'h' : M.gh < M.ga ? 'a' : null; let best = null, bv = -9;
    for (const [ids, sd] of [[[...M.hx, ...M.sub.filter(id => M.hb.includes(id))], 'h'], [[...M.ax, ...M.sub.filter(id => M.ab.includes(id))], 'a']])
      for (const id of new Set(ids)) { const v = (M.rt[id] ?? 6.2) + (sd === res0 ? 0.3 : 0); if (v > bv) { bv = v; best = [id, sd]; } }
    if (best) { M.motm = best[0]; M.ev.push({ m: M.min, t: 'motm', s: best[1], p: best[0] }); } }
  // mata-mata empatado no agregado: disputa de pênaltis cobrança a cobrança (o 2D e o texto mostram)
  if (M.cup && M.g && !M.pk && needPens(W, M)) M.pk = shootout(W, M);
  const H = W.clubs[M.h], A = W.clubs[M.a];
  const res = M.gh > M.ga ? 'h' : M.gh < M.ga ? 'a' : 'd';
  for (const [c, gf, ga, me] of [[H, M.gh, M.ga, 'h'], [A, M.ga, M.gh, 'a']]) {
    const r = res === 'd' ? 'E' : res === me ? 'V' : 'D';
    if (!M.cup) {
      c.st.P++; c.st.GF += gf; c.st.GA += ga;
      if (r === 'V') { c.st.W++; c.st.Pts += 3; } else if (r === 'E') { c.st.D++; c.st.Pts += 1; } else c.st.L++;
      c.st.form.push(r); if (c.st.form.length > 5) c.st.form.shift();
    }
    const played = [...(me === 'h' ? M.hx : M.ax), ...M.sub.filter(id => W.players[id].cl === c.id)];
    new Set(played).forEach(id => {
      const p = W.players[id]; if (!p) return;
      if (M.cup) p.capps = (p.capps || 0) + 1; else { p.apps++; p.lastR = W.round; }
      p.load = Math.min(5, (p.load || 0) + 1); p.lp = 1; // jogos seguidos: o corpo recupera menos (fadiga acumulada)
      const rt = clamp((M.rt[id] == null ? 6.2 : M.rt[id]) + (r === 'V' ? 0.4 : r === 'D' ? -0.3 : 0) + (p.pos === 'DEF' || p.pos === 'GOL' ? (ga === 0 ? 0.5 : -0.13 * ga) : 0), 3, 10);
      if (M.cup) { p.crt = (p.crt || 0) + rt; const cs = compStat(p, M.lg); cs[0]++; cs[3] = Math.round((cs[3] + rt) * 100) / 100; } else p.rt += rt;
      p.last = Math.round(rt * 10) / 10;
      /* v218: o geral reflete o jogo — boa atuação sobe um pouco, ruim desce (mais nos jovens), no máximo ±3 por temporada */
      { const dR = rt - 6.6, aF = p.age <= 23 ? 1.25 : p.age <= 29 ? 1 : p.age <= 32 ? 0.7 : 0.5, step = dR > 0 ? dR * 0.05 * aF : dR * 0.04, f0 = p.fm || 0, f1 = clamp(f0 + step, -3, 3), dd = f1 - f0;
        if (dd) { p.fm = f1; p.ovr = clamp(p.ovr + dd, 40, 97); if (p.pot < p.ovr) p.pot = p.ovr; } }
      p.mor = clamp(p.mor + (r === 'V' ? 6 : r === 'D' ? -5 : 1), 10, 100);
    });
  }
}

// ---------- entre as rodadas: recuperação, lesões, evolução ----------
// convocações: nas janelas FIFA os melhores de cada país somem por uma rodada
const CALL_R = [10, 29]; /* v216: só 2 janelas de seleção por temporada (antes 4) */
// só em rodada de liga pura: nunca na semana de noite de copa (nacional, continental, FA Cup, Championship no meio de semana, Intercontinental)
const nightBusy = (W, r) => cupDays(W).includes(r) || DOM_DAYS.includes(r) || FA_DAYS.includes(r) || CH_MID.includes(r) || r >= 36;
function callUps(W) {
  for (const p of Object.values(W.players)) if (p.cv) p.cv = 0;
  if (!CALL_R.includes(W.round + 1) || nightBusy(W, W.round + 1)) return [];
  const by = {};
  for (const p of Object.values(W.players)) { if (!p.cl || p.age < 18 || p.ovr < 79 || p.pos === 'GOL') continue; /* v216: só os muito bons (antes 75) */ const n = natOf(p, W); if (n) (by[n] = by[n] || []).push(p); }
  const out = [];
  for (const n in by) for (const p of by[n].sort((a, b) => b.ovr - a.ovr).slice(0, 6) /* v216: 6 por país (antes 10) */) { if (p.inj) continue; out.push(p); }
  /* v216: cada clube perde no máximo 4 jogadores por janela (os melhores vão) */
  const perC = {}, fin = []; for (const p of out.sort((a, b) => b.ovr - a.ovr)) { if ((perC[p.cl] = (perC[p.cl] || 0) + 1) > 4) continue; p.cv = 1; fin.push(p.id); } return fin;
  return out;
}
function afterRound(W) {
  /* v223: números dos jogadores com 2 casas decimais — o save da carreira crescia ~2 MB por temporada só de casas decimais */
  for (const p of Object.values(W.players)) for (const k in p) { const v = p[k]; if (typeof v === 'number' && v % 1 && k !== 'at') p[k] = Math.round(v * 100) / 100; }
  for (const p of Object.values(W.players)) {
    if (!p.cl) continue;
    const c = W.clubs[p.cl];
    p.fit = Math.min(100, p.fit + 16 + (c.train || 2) * 2 + (FB.stf(c, 'fis') - 10) * 0.3 - 4 * Math.max(0, (p.load || 0) - 1));
    p.load = Math.max(0, (p.load || 0) - 1.5); // uma semana sem jogo no meio de semana zera a carga
    if (p.inj > 0) { p.inj--; if (p.inj > 0 && FB.stf(c, 'med') >= 15 && R() < (FB.stf(c, 'med') - 14) * 0.08) p.inj--; } // médico bom encurta a lesão
    else if (p.sus > 0) { if (p.justSus) p.justSus = 0; else p.sus--; }
    // evolução: jovem com potencial cresce (mais se joga e se o CT é bom); veterano cai devagar
    const tf = (0.7 + (c.train || 2) * 0.15) * (p.loan ? 1.35 : 1);
    p.idle = p.lastR === W.round ? 0 : (p.idle || 0) + 1;
    if (p.wo) p.mor = Math.max(10, p.mor - 1);
    const yt = p.yth && c.mgr ? youthTrain(W, c, p) * (0.85 + (c.acad || 2) * 0.06) : 1, ov0 = p.ovr;
    // v136: quem subiu da base para o profissional evolui 10% mais devagar (p.exY); de 25 a 27 anos ainda cresce um pouco (clubes do computador também)
    if (p.age <= 24 && p.pot > p.ovr) p.ovr = Math.min(p.pot, p.ovr + (p.pot - p.ovr) * 0.011 * tf * (p.yth ? 0.55 * Math.min(yt, 1.5) : 1) /* base evolui mais devagar (v213: 0,66→0,55 e o treino da base multiplica no máximo 1,5×) */ * (p.apps > 0 ? 1.3 : 1) * (p.exY && !p.yth ? 0.9 : 1));
    else if (p.age <= 28 && p.lastR === W.round && p.ovr < 90) { p.ovr += 0.012 * R() * tf * (p.exY ? 0.9 : 1); if (p.pot < p.ovr) p.pot = p.ovr; } // titular de 25 a 28 anos ainda ganha um pouco jogando
    if (p.yth) p.ys = (p.ys || 0) + (p.ovr - ov0);
    else if (p.age >= 31) p.ovr = Math.max(40, p.ovr - 0.012 * (p.age - 29) * R());
    p.mor = clamp(p.mor + (p.mor < 65 ? 1 : p.mor > 75 ? -1 : 0), 10, 100);
  }
}

// ---------- dinheiro da rodada ----------
function roundMoney(W, club, homeGame) {
  const L = LEAGUES[club.lg], m = { bil: 0, tv: 0, pat: 0, sal: 0, man: 0 };
  if (homeGame) {
    const formB = club.st.form.filter(x => x === 'V').length * 0.025;
    const priceK = (club.ticket - L.ticket) / L.ticket;
    const demand = clamp(0.6 + club.rep / 260 + formB - priceK * 0.65, 0.2, 1);
    const att = Math.round(club.cap * demand);
    m.pub = att; m.bil = att * club.ticket;
  }
  m.tv = Math.round(L.tv * Math.pow(club.rep / 85, 2) * 1e6);
  m.pat = Math.round(1.2e6 * Math.pow(club.rep / 80, 3));
  m.sal = club.squad.reduce((s, id) => s + (W.players[id] ? W.players[id].wage : 0), 0) + club.youth.length * 1500;
  if (club.staff) for (const k of FB.KEYS) if (club.staff[k]) m.sal += club.staff[k].wage; // staff (só clubes de cria)
  // manutenção, staff e despesas do clube (crescem com a receita: antes sobrava dinheiro demais e o caixa explodia)
  m.man = Math.round(club.cap * 3 + 0.8e6 * Math.pow(club.rep / 80, 2) * (L.cost || 1) + 0.3 * (m.tv + m.pat));
  const net = m.bil + m.tv + m.pat - m.sal - m.man;
  club.cash += net; club.fin.last = { ...m, net };
  club.fin.season.in += m.bil + m.tv + m.pat; club.fin.season.out += m.sal + m.man;
  // obra no estádio
  if (club.build) { club.build.left--; if (club.build.left <= 0) { club.cap += club.build.seats; W.news.unshift({ r: W.round, t: `🏟️ ${club.name} inaugurou ${club.build.seats.toLocaleString('pt-BR')} lugares novos (agora ${club.cap.toLocaleString('pt-BR')}).` }); club.build = null; } }
}

// ---------- satisfação da diretoria e da torcida (0 a 100) ----------
function moodRound(W, c, gf, ga, pos) {
  const r = gf > ga ? 1 : gf < ga ? -1 : 0;
  c.fans = clamp(c.fans + (r > 0 ? 4 : r < 0 ? -4 : 0) + (gf >= 3 ? 1.5 : 0) - (ga - gf >= 3 ? 4 : 0) + (55 - c.fans) * 0.03 - (c.ticket > LEAGUES[c.lg].ticket * 1.6 ? 1 : 0), 0, 100);
  let b = (r > 0 ? 1 : r < 0 ? -1.2 : 0) + (55 - c.board) * 0.02 + (c.fans - 50) * 0.02;
  if (W.round >= 5 && c.goal) b += clamp((c.goal.pos - pos) * 0.35, -2.5, 2);
  if (c.cash < 0) b -= 2;
  c.board = clamp(c.board + b, 0, 100);
}

// ---------- tabela ----------
function standings(W, lg) {
  return Object.values(W.clubs).filter(c => c.lg === lg).sort((a, b) => b.st.Pts - a.st.Pts || (b.st.GF - b.st.GA) - (a.st.GF - a.st.GA) || b.st.GF - a.st.GF || a.name.localeCompare(b.name));
}

// números de cada jogador por copa na temporada (para os prêmios): { copa: [jogos, gols, assist., soma das notas] }
function compStat(p, k) { p.ss = p.ss || {}; return (p.ss[k] = p.ss[k] || [0, 0, 0, 0]); }
// prêmios individuais (corrida ao vivo ou fim de temporada)
function awardsNow(W) {
  const leagues = Object.fromEntries(Object.keys(LEAGUES).map(lg => [lg, LEAGUES[lg].name]));
  const cups = {}, champs = {}, domKeys = [];
  for (const lg of Object.keys(DOMS)) { cups[DOMS[lg].key] = DOMS[lg].name; domKeys.push(DOMS[lg].key); if (W.dom && W.dom[lg]) champs[DOMS[lg].key] = W.dom[lg].champ; }
  for (const k of Object.keys(CUPS)) { cups[k] = CUPS[k].name; if (W.cups && W.cups[k]) champs[k] = W.cups[k].champ; }
  if (W.fa && W.fa.season === W.season) { cups.fa = FA_CUP.name; domKeys.push('fa'); champs.fa = W.fa.champ; }
  if (W.cwc && W.cwc.season === W.season) { cups.cwc = WCUPS.cwc.name; champs.cwc = W.cwc.champ; }
  const leagueChamp = {};
  if (W.round >= ROUNDS) for (const lg of Object.keys(LEAGUES)) { const t = standings(W, lg); if (t.length) leagueChamp[lg] = t[0].id; }
  return computeAwards(W, { leagues, cups, champs, domKeys, leagueChamp, guest: GUEST, weight: { pl: 0.1, sa: 0.06, de: 0.06, es: 0.08, fr: 0.04, pt: -0.02, nl: -0.04, tr: -0.03, br: 0, ar: -0.04, bb: -0.35, ch: -0.3, wd: -0.2 } });
}

// ---------- virada de temporada ----------
const PRIZE = [60, 50, 42, 36, 30, 26, 22, 19, 16, 14, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2];
function newSeason(W) {
  const summary = { season: W.season, lgs: {} };
  summary.aw = awardsNow(W);
  // troféus individuais no currículo do jogador (os 12 mais recentes)
  {
    const give = (r, t) => { const p = r && W.players[r.id]; if (p) p.tro = [[summary.season, t], ...(p.tro || [])].slice(0, 12); };
    const nm = k => (LEAGUES[k] ? LEAGUES[k].name : CUPS[k] ? CUPS[k].name : (Object.values(DOMS).find(d => d.key === k) || {}).name || k);
    for (const [k, a] of Object.entries(summary.aw.comps)) {
      give(a.best, '⭐ Craque · ' + nm(k)); give(a.top, '⚽ Artilheiro · ' + nm(k)); give(a.ast, '🅰️ Garçom · ' + nm(k)); if (a.rev) give(a.rev, '🌱 Revelação · ' + nm(k));
      for (const x of a.xi) give(x, '📋 Seleção · ' + nm(k));
    }
    const y = summary.aw.year;
    if (y) { y.podium.forEach((r, i) => give(r, ['🏅 Melhor do ano', '🥈 2º melhor do ano', '🥉 3º melhor do ano'][i])); give(y.top, '⚽ Artilheiro do ano'); give(y.ast, '🅰️ Garçom do ano'); for (const x of y.xi) give(x, '📋 Seleção do ano'); }
  }
  for (const lg of Object.keys(LEAGUES)) {
    const tab = standings(W, lg);
    const top = Object.values(W.players).filter(p => p.cl && W.clubs[p.cl].lg === lg).sort((a, b) => b.g - a.g)[0];
    const ps = Object.values(W.players).filter(p => p.cl && W.clubs[p.cl].lg === lg && p.apps);
    const best = (f, min) => ps.filter(f).filter(p => p.apps >= min).sort((a, b) => b.rt / b.apps - a.rt / a.apps)[0] || ps.filter(f).sort((a, b) => b.rt / b.apps - a.rt / a.apps)[0];
    const cr = best(() => true, 15), rv = best(p => p.age <= 21, 8);
    const aw = p => (p ? { n: p.n, cl: p.cl, v: Math.round(p.rt / p.apps * 100) / 100, id: p.id } : null);
    summary.lgs[lg] = { champ: tab[0].id, champName: tab[0].name, table: tab.map(c => [c.id, c.st.Pts]), top: top ? { n: top.n, g: top.g, cl: top.cl } : null,
      awards: { craque: aw(cr), art: top ? { n: top.n, cl: top.cl, v: top.g, id: top.id } : null, rev: aw(rv) } };
    summary.goals = summary.goals || {};
    tab.forEach((c, k) => {
      const pos = k + 1, met = !!c.goal && pos <= c.goal.pos;
      summary.goals[c.id] = { pos, goal: c.goal ? c.goal.t : '', gpos: c.goal ? c.goal.pos : 20, met, bonus: met ? Math.round((lg === 'pl' ? 12 : lg === 'br' ? 5 : lg === 'ar' ? 2.5 : lg === 'bb' ? 1.5 : lg === 'ch' ? 2 : 8) * (c.goal.pos <= 4 ? 1.5 : 1) * 1e6) : 0 };
      if (met) c.cash += summary.goals[c.id].bonus;
      c.board = clamp(c.board + (met ? 18 : pos - (c.goal ? c.goal.pos : 20) >= 5 ? -35 : -22), 0, 100);
      c.fans = clamp(c.fans + (met ? 10 : -8) + (pos === 1 ? 15 : 0), 0, 100);
    });
    // reputação: sobe/desce pela posição, mas puxa de volta para a média da liga (antes ia a 40 ou 99 em poucas temporadas)
    const mean = tab.reduce((t, c) => t + c.rep, 0) / tab.length;
    tab.forEach((c, k) => { const pr = PRIZE[Math.min(19, Math.floor(k * 20 / tab.length))] * (lg === 'pl' ? 1.3 : lg === 'br' ? 0.55 : lg === 'ar' ? 0.25 : lg === 'bb' ? 0.12 : lg === 'ch' ? 0.15 : 1) * 1e6; c.cash += pr; c.rep = clamp(c.rep + (10 - k) * 0.25 + (mean - c.rep) * 0.08, 40, 99); });
  }
  // sobe e desce: os 4 últimos da Série A caem, os 4 primeiros da Série B sobem
  if (summary.lgs.br && summary.lgs.bb) {
    const down = summary.lgs.br.table.slice(-4).map(x => x[0]), up = summary.lgs.bb.table.slice(0, 4).map(x => x[0]);
    for (const id of down) { const c = W.clubs[id]; c.lg = 'bb'; c.rep = clamp(c.rep - 3, 40, 99); }
    for (const id of up) { const c = W.clubs[id]; c.lg = 'br'; c.rep = clamp(c.rep + 3, 40, 99); }
    summary.down = down; summary.up = up;
  }
  // Inglaterra: os 3 últimos da Premier caem; sobem os 2 primeiros da Championship e o campeão do play-off
  if (summary.lgs.pl && summary.lgs.ch && summary.lgs.ch.table.length >= 6) {
    const ct = summary.lgs.ch.table.map(x => x[0]), po = W.mid && W.mid.season === W.season && W.mid.po ? W.mid.po.win : null;
    const down = summary.lgs.pl.table.slice(-3).map(x => x[0]), up = [ct[0], ct[1], po && !ct.slice(0, 2).includes(po) ? po : ct[2]];
    for (const id of down) { const c = W.clubs[id]; c.lg = 'ch'; c.rep = clamp(c.rep - 3, 40, 99); c.cash += 25e6; } // "paraquedas" de quem cai
    for (const id of up) { const c = W.clubs[id]; c.lg = 'pl'; c.rep = clamp(c.rep + 3, 40, 99); c.cash += 15e6; }
    summary.downE = down; summary.upE = up; summary.poWin = po || ct[2];
  }
  W.hist.unshift(summary);
  // emprestados voltam para casa
  summary.back = [];
  for (const p of Object.values(W.players)) {
    if (!p.loan || !p.cl) continue;
    const from = W.clubs[p.loan.from], cur = W.clubs[p.cl];
    cur.squad = cur.squad.filter(x => x !== p.id); cur.xi = cur.xi.filter(x => x !== p.id); cur.bench = cur.bench.filter(x => x !== p.id);
    if (from) { from.squad.push(p.id); from.youth = from.youth.filter(x => x !== p.id); p.yth = false; p.exY = 1; p.cl = from.id; summary.back.push([p.id, from.id]); } // volta direto para o time principal
    delete p.loan;
  }
  // contratos: menos uma temporada; quem chega a zero sai (no computador, a maioria renova)
  summary.free = [];
  for (const p of Object.values(W.players)) {
    if (!p.cl || p.yth) continue;
    p.ct = (p.ct || 1) - 1;
    if (p.ct > 0) continue;
    const c = W.clubs[p.cl];
    if (!c.mgr && R() < 0.75) { p.ct = irnd(1, 4); continue; }
    const dest = Object.values(W.clubs).filter(b => !b.mgr && b.id !== c.id && b.squad.length < 30 && Math.abs(b.rep - p.ovr) < 12).sort(() => R() - 0.5)[0];
    if (!dest) { p.ct = 1; continue; }
    c.squad = c.squad.filter(x => x !== p.id); c.xi = c.xi.filter(x => x !== p.id); c.bench = c.bench.filter(x => x !== p.id);
    dest.squad.push(p.id); p.cl = dest.id; p.ct = irnd(2, 4); p.wo = false; p.mor = 70;
    if (c.mgr) summary.free.push([p.id, c.id, dest.id]);
  }
  const retired = [];
  for (const p of Object.values(W.players)) {
    if (!p.cl) continue;
    // v168: histórico por temporada (clube, jogos, gols, assistências e nota; liga + copas) — elencos dos crias e jogadores de 76+, até 10 temporadas
    { const ap = (p.apps || 0) + (p.capps || 0); if (ap > 0 && ((W.clubs[p.cl] && W.clubs[p.cl].mgr) || p.ovr >= 76 || p.hist)) { const h = p.hist || (p.hist = []); h.push([W.season, p.cl, ap, (p.g || 0) + (p.cg || 0) + (p.dg || 0), (p.a || 0) + (p.ca || 0), p.apps ? Math.round(p.rt / p.apps * 10) / 10 : 0]); if (h.length > 10) h.shift(); } }
    p.age++; p.g = 0; p.a = 0; p.apps = 0; p.rt = 0; p.yc = 0; p.sus = 0; p.fm = 0; /* v218: zera a forma da temporada */
    p.pot = Math.max(p.ovr, p.age > 24 ? Math.round(p.ovr) : p.pot);
    p.wage = Math.max(p.wage, Math.round(wageOf(p) * 0.8));
    if ((p.age >= 35 && R() < 0.5) || (p.age >= 33 && p.ovr < 64 && R() < 0.5) || p.age >= 39) retired.push(p);
  }
  for (const p of retired) { const c = W.clubs[p.cl]; c.squad = c.squad.filter(id => id !== p.id); c.youth = c.youth.filter(id => id !== p.id); p.cl = null; p.ret = W.season; }
  if (retired.length) W.news.unshift({ r: 0, t: `👋 ${retired.length} jogadores se aposentaram, entre eles ${retired.sort((a, b) => b.ovr - a.ovr).slice(0, 3).map(p => p.n).join(', ')}.` });
  for (const c of Object.values(W.clubs)) {
    c.st = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] };
    c.fin.season = { in: 0, out: 0 };
    // base nova: 3 + nível da academia
    for (let i = 0, nY = c.mgr ? Math.min(3 + c.acad, YOUTH_MAX - c.youth.length) : 2 + Math.ceil(c.acad / 2); i < nY; i++) youthPlayer(W, c, 15);
    for (const id of c.youth) { const p = W.players[id]; p.ys = 0; }
    c.tryouts = 0;
    // garotos com 19 sobem sozinhos no clube do computador; no humano ficam esperando a decisão
    c.youth.slice().forEach(id => { const p = W.players[id]; if (p.age >= 19 && !c.mgr) promote(W, c, id); });
    // clube do computador completa o elenco
    if (!c.mgr) {
      aiFill(W, c); c.formSet = 0;
      // elenco do computador inchava (até 39) com a base subindo: dispensa os piores que não são titulares até ficar com 30
      const need = { GOL: 3, DEF: 8, MEI: 8, ATA: 5 }, cnt = pos => c.squad.filter(id => W.players[id].pos === pos).length;
      while (c.squad.length > 30) {
        const out = c.squad.map(id => W.players[id]).filter(p => !c.xi.includes(p.id) && !p.loan && cnt(p.pos) > need[p.pos]).sort((a, b) => valueOf(a) - valueOf(b))[0];
        if (!out) break;
        c.squad = c.squad.filter(x => x !== out.id); c.bench = c.bench.filter(x => x !== out.id); out.cl = null; out.ret = W.season;
      }
      // caixa do computador volta para perto do normal do clube (antes só crescia e virava bilhões)
      const tg = cashTarget(c);
      if (c.cash > tg * 1.5) c.cash = Math.round(tg * 1.5 + (c.cash - tg * 1.5) * 0.3);
      else if (c.cash < tg * 0.4) c.cash = Math.round(tg * 0.4);
    }
    autoLineup(W, c);
  }
  if (W.cups) {
    W.cupHist = W.cupHist || [];
    const top = k => { const ps = Object.values(W.players).filter(p => p.cl && p.cg).sort((a, b) => b.cg - a.cg); const t = ps.find(p => W.cups[k].teams.includes(p.cl)); return t ? { n: t.n, g: t.cg, cl: t.cl } : null; };
    const h = { season: W.season };
    for (const k of cupKeys(W)) { h[k] = W.cups[k].champ; h[k + 'F'] = W.cups[k].f; h[k + 'Top'] = top(k); }
    W.cupHist.unshift(h);
    for (const k of cupKeys(W)) { const ch = W.cups[k].champ; if (ch && W.clubs[ch]) W.clubs[ch].rep = clamp(W.clubs[ch].rep + (k === 'ucl' || k === 'lib' ? 2 : 1), 40, 99); }
  }
  // Mundiais da temporada que acabou (história, reputação)
  {
    const h = { season: W.season };
    if (W.ic && W.ic.season === W.season) { h.ic = W.ic.champ; h.icF = W.ic.ties[2] || null; h.icConf = W.ic.conf; }
    if (W.cwc && W.cwc.season === W.season) { h.cwc = W.cwc.champ; h.cwcF = W.cwc.ko[6] ? W.cwc.ko[6][0] : null; }
    for (const k of ['ic', 'cwc']) if (h[k] && W.clubs[h[k]]) W.clubs[h[k]].rep = clamp(W.clubs[h[k]].rep + (k === 'cwc' ? 3 : 1), 40, 99);
    if (h.ic || h.cwc) { W.wcHist = W.wcHist || []; W.wcHist.unshift(h); }
  }
  for (const p of Object.values(W.players)) { if (p.cl && W.clubs[p.cl] && W.clubs[p.cl].mgr) { (p.oh = p.oh || []).push([W.season, Math.round(p.ovr), valueOf(p)]); if (p.oh.length > 12) p.oh.shift(); } } // histórico de evolução (só elencos dos crias)
  for (const p of Object.values(W.players)) { p.cg = 0; p.ca = 0; p.capps = 0; p.crt = 0; p.dg = 0; delete p.ss; }
  W.season++; W.round = 0;
  setGoals(W);
  newSeasonFixtures(W);
  const domCh = W.dom ? Object.fromEntries(Object.keys(DOMS).map(lg => [lg, W.dom[lg] ? W.dom[lg].champ : null])) : null;
  // na Inglaterra a vaga da Europa League é do campeão da FA Cup; o da Copa da Liga vai à Conference League
  if (domCh && W.fa && W.fa.champ) { domCh.lcC = domCh.pl; domCh.pl = W.fa.champ; }
  if (W.dom) { W.domHist = W.domHist || []; const h = { season: summary.season }; for (const lg of Object.keys(DOMS)) if (W.dom[lg]) { h[lg] = W.dom[lg].champ; h[lg + 'F'] = W.dom[lg].rounds[4] ? W.dom[lg].rounds[4][0] : null; } if (W.fa) { h.fa = W.fa.champ; h.faF = W.fa.rounds[5] ? W.fa.rounds[5][0] : null; } W.domHist.unshift(h); }
  const ord = Object.fromEntries(Object.keys(summary.lgs).map(lg => [lg, summary.lgs[lg].table.map(x => x[0])]));
  makeCups(W, { ...ord, dom: domCh, prev: W.cups && W.cups.season === W.season - 1 ? { uel: W.cups.uel ? W.cups.uel.champ : null, uecl: W.cups.uecl ? W.cups.uecl.champ : null } : null });
  // Copa do Brasil já com a Série A nova (quem subiu entra, quem caiu sai)
  const domOrd = { ...ord };
  if (summary.down && ord.br) domOrd.br = ord.br.filter(id => !summary.down.includes(id)).concat(summary.up);
  if (summary.downE && ord.pl) domOrd.pl = ord.pl.filter(id => !summary.downE.includes(id)).concat(summary.upE);
  makeDom(W, domOrd);
  makeFa(W); makeIc(W);
  if (cwcAfter(summary.season)) makeCwc(W); else W.cwc = null;
  W.news.unshift({ r: 0, t: `🏆 Temporada ${summary.season}/${String(summary.season + 1).slice(2)}: ${summary.lgs.pl.champName} campeão da Premier League, ${summary.lgs.sa.champName} campeão da Serie A${summary.lgs.br ? ` e ${summary.lgs.br.champName} campeão do Brasileirão` : ''}!` });
  // limpa aposentados antigos da memória
  for (const [id, p] of Object.entries(W.players)) if (!p.cl && p.ret && p.ret < W.season - 2) delete W.players[id];
  return summary;
}
function promote(W, c, id) {
  const p = W.players[id]; if (!p || !c.youth.includes(id)) return false;
  c.youth = c.youth.filter(x => x !== id); c.squad.push(id); p.yth = false; p.exY = 1; p.wage = wageOf(p); p.ct = Math.max(p.ct || 0, 3);
  return true;
}
// clube do computador repõe posições com gente livre (gerada) quando o elenco fica curto
function aiFill(W, c) {
  const need = { GOL: 3, DEF: 7, MEI: 7, ATA: 4 };
  for (const pos of Object.keys(need)) {
    let have = c.squad.filter(id => W.players[id].pos === pos).length;
    while (have < need[pos]) {
      const yp = c.youth.map(id => W.players[id]).filter(p => p.pos === pos && p.age >= 17).sort((a, b) => b.ovr - a.ovr)[0];
      if (yp) promote(W, c, yp.id);
      else {
        // a posição que mais falta dentro do setor
        const opts = PP_DRAW[pos], cnt = pp => c.squad.filter(id => ppOf(W.players[id]) === pp).length;
        const pp = opts.slice().sort((a, b) => cnt(a) - cnt(b))[0];
        addPlayer(W, { n: nameFor(c), pos, pp, age: irnd(22, 31), ovr: Math.round(45 + c.rep * 0.28 + rnd(-3, 2)), pot: 0, cl: c.id, nat: '' }).pot = 0;
      }
      have++;
    }
  }
  c.squad.forEach(id => { const p = W.players[id]; if (p.pot < p.ovr) p.pot = p.ovr; });
}

// ---------- mercado ----------
function askPrice(W, p) {
  const c = W.clubs[p.cl]; if (!c) return valueOf(p);
  const key = c.xi.includes(p.id) ? 0.35 : 0.1;
  return Math.round(valueOf(p) * (1.12 + key + (c.rep > 85 ? 0.1 : 0)) / 50000) * 50000;
}
function canSell(W, c, p) {
  const left = c.squad.filter(id => id !== p.id);
  if (left.length < 16) return 'O clube vendedor ficaria com menos de 16 jogadores.';
  if (p.pos === 'GOL' && left.filter(id => W.players[id].pos === 'GOL').length < 2) return 'Eles não vendem: ficariam sem goleiro reserva.';
  return null;
}
function transfer(W, p, to, fee) {
  const from = W.clubs[p.cl], dest = W.clubs[to];
  if (p.sellOn && fee > 0 && p.sellOn.cl !== to && W.clubs[p.sellOn.cl]) { const share = Math.round(fee * p.sellOn.pct / 100); from.cash -= share; W.clubs[p.sellOn.cl].cash += share; W.sellOnLog = (W.sellOnLog || []).concat([[p.n, p.sellOn.cl, share]]).slice(-20); delete p.sellOn; }
  from.squad = from.squad.filter(id => id !== p.id); from.xi = from.xi.filter(id => id !== p.id); from.bench = from.bench.filter(id => id !== p.id);
  from.cash += fee; dest.cash -= fee; FB.onTransfer(from, dest, fee);
  if (from.lg !== dest.lg) { p.g = 0; p.a = 0; p.apps = 0; p.rt = 0; p.yc = 0; } // campeonato novo: gols, assistências e jogos zeram (os números das copas ficam)
  p.cl = to; dest.squad.push(p.id); ensureNums(W, dest); p.wage = Math.max(wageOf(p), Math.round(p.wage * 1.1)); p.mor = 75;
  if (!from.mgr) { aiFill(W, from); autoLineup(W, from); }
}

const CLUB_IDS = new Set([...CLUBS, ...DE_CLUBS, ...ES_CLUBS, ...FR_CLUBS, ...PT_CLUBS, ...NL_CLUBS, ...TR_CLUBS, ...BR_CLUBS, ...BB_CLUBS, ...BB_NEW, ...AR_CLUBS, ...EU_ALL, ...AM_ALL, ...CH_CLUBS, ...WD_CLUBS].map(c => c[0]));
module.exports = { newWorldA, AX_MAX, A16, STR5, setGK: v => { G_K = v; }, PIFX, PI_N, famLevel, CALL_R, callUps, traits, TRAIT_N, ROLES, ROLE_N, ROLE_FX, ORIG_N, fnAt, roleOk, roleFit, autoRoles, EUL, YT_FOCUS, YT_INT, TRYOUT, YOUTH_MAX, posOk, makeTryout, signTryout, XN_ICO, WCUPS, FA_CUP, FA_DAYS, FA_STAGE, CH_MID, MID_DAYS, PO_STAGE, IC_DAYS, IC_STAGE, CWC_STAGE, WD_CONF, WD_CONT, chRound, midStage, xDue, xGames, xResult, xAdvance, xName, xStage, cwcGroup, makeCwc, makeIc, makeFa, cwcAfter,  attr, natOf, needPens, shootout, clubSlots, clubXY, roleAt, FORM_XY, INSTR, awardsNow, GUEST, cupKeys, SLOTS, fitPos, ppOf, reorderXI, CLUB_IDS, DOMS, DOM_DAYS, DSTAGE, domDue, makeDom, domGames, domResult, domAdvance, ensureNums, CUPS, CUP_DAYS, STAGE, CUP_DAYS2, STAGE2, cupDays, cupStages, cupStage, cupPhase, cupFmt2, lpTable, EU_SLOTS, cupDue, makeCups, cupGames, cupResult, cupAdvance, afterCup, cupMoney, groupTable, AT, attr, attrs, makeAt, migrate, setGoals, moodRound, windowOpen, lastDay, nextWindow, LEAGUES, FORMS, STYLES, ROUNDS, valueOf, wageOf, newWorld, autoLineup, fixLineup, newMatch, stepMatch, doSub, autoSub, afterRound, roundMoney, standings, newSeason, promote, youthPlayer, askPrice, canSell, transfer, aiFill, clamp };
