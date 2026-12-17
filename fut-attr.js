// Mesa dos Crias · Modo Treinador: 16 atributos estilo FM (v138)
// Calculados a partir dos 5 atributos de sempre (Ataque, Defesa, Passe, Físico, Goleiro), da posição, da idade
// e de uma variação própria de cada jogador (sempre a mesma para ele). Nada novo é gravado no mundo, a não ser
// o que o treino acrescenta (p.ax). Assim as carreiras salvas não perdem nada e a nota geral não muda.
// O mesmo arquivo roda no servidor (require) e no navegador (o servidor embrulha como módulo).

const A16 = [
  ['fin', 'Finalização', 'tec'], ['dri', 'Drible', 'tec'], ['psc', 'Passe curto', 'tec'], ['psl', 'Passe longo', 'tec'],
  ['cru', 'Cruzamento', 'tec'], ['cab', 'Cabeceio', 'tec'], ['des', 'Desarme', 'tec'], ['bpa', 'Bola parada', 'tec'],
  ['ace', 'Aceleração', 'fis'], ['vel', 'Velocidade', 'fis'], ['for', 'Força', 'fis'], ['res', 'Resistência', 'fis'], ['agi', 'Agilidade', 'fis'],
  ['vis', 'Visão', 'men'], ['pos', 'Posicionamento', 'men'], ['dec', 'Decisão', 'men'], ['cmp', 'Compostura', 'men'],
  ['ref', 'Reflexo', 'gol'], ['sai', 'Saída do gol', 'gol'], ['pes', 'Jogo com os pés', 'gol']
];
const A16_GRP = [['tec', 'Técnico'], ['fis', 'Físico'], ['men', 'Mental'], ['gol', 'Goleiro']];
const A16_TIP = {
  fin: 'Chute certeiro na cara do gol e de fora', dri: 'Passar pelo marcador no 1 contra 1', psc: 'Toque curto sem errar', psl: 'Lançamento e virada de jogo',
  cru: 'Bola na área pelas pontas', cab: 'Gols e cortes de cabeça (escanteio, cruzamento)', des: 'Bote certo em vez de falta', bpa: 'Faltas, escanteios e pênaltis cobrados',
  ace: 'Arranque: chegar primeiro na bola', vel: 'Velocidade máxima na corrida', for: 'Dividida e disputa de ombro', res: 'Quanto cansa durante o jogo', agi: 'Mudar de direção e se equilibrar',
  vis: 'Enxergar o passe que quebra linhas', pos: 'Estar no lugar certo (sem e com a bola)', dec: 'Escolher a jogada certa', cmp: 'Sangue frio na cara do gol e nos pênaltis',
  ref: 'Defesas difíceis', sai: 'Sair do gol no cruzamento e no cara a cara', pes: 'Reposição e passe com os pés'
};

// viés de cada posição (o lateral cruza mais, o zagueiro cabeceia e tem força, o ponta dribla e arranca...)
const BIAS = {
  GOL: { ref: 3, sai: 1, pes: 0, cmp: 2, for: 1 },
  ZAG: { cab: 6, for: 6, des: 3, pos: 4, vel: -3, agi: -4, dri: -6, cru: -6, fin: -4, psl: 2 },
  LD: { cru: 6, ace: 4, vel: 4, res: 4, cab: -3, fin: -4 }, LE: { cru: 6, ace: 4, vel: 4, res: 4, cab: -3, fin: -4 },
  VOL: { des: 5, res: 4, pos: 4, for: 3, psc: 2, dri: -4, fin: -4 },
  MC: { psc: 4, res: 3, vis: 2, dec: 2, psl: 2 },
  MEI: { vis: 6, dri: 3, bpa: 4, psc: 3, dec: 2, for: -4, des: -4, cab: -4 },
  MD: { cru: 5, res: 3, ace: 2, dri: 1 }, ME: { cru: 5, res: 3, ace: 2, dri: 1 },
  PD: { dri: 6, ace: 6, vel: 5, agi: 4, cru: 2, for: -4, cab: -5, des: -6 }, PE: { dri: 6, ace: 6, vel: 5, agi: 4, cru: 2, for: -4, cab: -5, des: -6 },
  SA: { dri: 4, fin: 3, vis: 3, agi: 3, cmp: 2, for: -2 },
  CA: { fin: 4, cab: 4, for: 3, cmp: 3, pos: 3, psl: -4, des: -6, cru: -4 }
};

function h32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const cl = v => Math.max(1, Math.min(99, Math.round(v)));

// p: { id, n, pos, pp, age, ovr, at: [ataque, defesa, passe, físico, goleiro] (valores de 15 a 99), ax: { chave: +treino } }
function a16(p) {
  const [A, D, S, F, G] = p.at || [50, 50, 50, 50, 20], O = p.ovr || (A + D + S + F) / 4, age = p.age || 25, pp = p.pp || p.pos || 'MC', gk = p.pos === 'GOL' || pp === 'GOL';
  const r = rng(h32(String(p.id || '') + '|' + (p.n || ''))), nz = () => (r() + r() - 1) * 4.5; // variação própria (−4,5 a +4,5, mais perto de 0)
  const young = Math.max(0, 24 - age), old = Math.max(0, age - 28);
  const v = {
    fin: A, dri: A * 0.6 + S * 0.4, psc: S + 2, psl: S - 2, cru: S * 0.7 + A * 0.3 - 3, cab: A * 0.45 + D * 0.25 + F * 0.3 - 2, des: D, bpa: S * 0.75 + A * 0.25 - 5,
    ace: F + young * 0.6 - old * 1.6, vel: F + young * 0.4 - old * 1.4, for: F - 2 + Math.min(4, Math.max(0, age - 22) * 0.5) - old * 0.3, res: F + 1 - old * 0.8, agi: (gk ? F : F * 0.6 + A * 0.4) - 2 - old * 1.0,
    vis: S, pos: p.pos === 'DEF' ? D + 2 : p.pos === 'ATA' ? A - 1 : gk ? O : (D + S) / 2 + 1,
    dec: O * 0.55 + (p.pos === 'DEF' ? D : p.pos === 'ATA' ? A : S) * 0.45 + Math.min(5, Math.max(0, age - 23) * 0.6) - young * 0.8,
    cmp: O - 3 + Math.min(6, Math.max(0, age - 23) * 0.7) - young * 1.0,
    ref: gk ? G : 12, sai: gk ? G - 3 : 10, pes: gk ? G * 0.5 + S * 0.5 - 6 : 14
  };
  if (gk) { v.fin = Math.min(v.fin, 30); v.dri = Math.min(v.dri, 35); v.cru = Math.min(v.cru, 35); v.cab = Math.min(v.cab, 40); v.bpa = Math.min(v.bpa, 40); v.des = Math.min(v.des, 40); }
  const b = BIAS[pp] || {}, ax = p.ax || {}, out = {};
  for (const [k] of A16) {
    const goalie = k === 'ref' || k === 'sai' || k === 'pes';
    const raw = (goalie && !gk) || (gk && A16.find(x => x[0] === k)[2] === 'tec' && k !== 'psc' && k !== 'psl') ? v[k] : O + (v[k] - O) * 1.5; // espalha em volta da nota geral (pontos fortes e fracos mais claros, como no FM)
    out[k] = cl(raw + (b[k] || 0) + (goalie && !gk ? nz() * 0.6 : nz()) + (ax[k] || 0));
  }
  return out;
}

// v168: estrelas estilo EA FC (1 a 5), fixas por jogador — sk: dribles/fintas (técnica, agilidade e posição; zagueiro no máximo 4,
// goleiro 1); wf: perna ruim (técnica de passe e finalização + jeito próprio). a = resultado do a16 (opcional, para não recalcular)
const SK_POS = { GOL: -9, ZAG: -0.35, LD: 0.15, LE: 0.15, VOL: -0.1, MC: 0.15, MEI: 0.6, MD: 0.45, ME: 0.45, PD: 0.75, PE: 0.75, SA: 0.55, CA: 0.25 };
function stars(p, a) {
  a = a || a16(p); const pp = p.pp || p.pos || 'MC', gk = p.pos === 'GOL' || pp === 'GOL';
  const r = rng(h32(String(p.id || '') + '|' + (p.n || '') + '|stars')), j = () => (r() + r() - 1);
  if (gk) return { sk: 1, wf: Math.max(1, Math.min(4, Math.round(2.6 + (a.pes - 55) / 25 + j() * 1.2))) };
  let sk = Math.round((a.dri * 0.6 + a.agi * 0.4 - 39) / 11 + (SK_POS[pp] || 0) + j() * 0.8);
  sk = Math.max(2, Math.min(pp === 'ZAG' ? 4 : 5, sk));
  const tech = (a.psc + a.psl + a.fin) / 3;
  const wf = Math.max(1, Math.min(5, Math.round(3.15 + (tech - 66) / 18 + j() * 1.4)));
  return { sk, wf };
}

// quais atributos cada posição mais usa (para o radar e para a tela de funções)
const KEY_BY_POS = {
  GOL: ['ref', 'sai', 'pes', 'pos', 'cmp', 'dec'], ZAG: ['des', 'cab', 'for', 'pos', 'dec', 'vel'], LD: ['cru', 'ace', 'res', 'des', 'vel', 'pos'], LE: ['cru', 'ace', 'res', 'des', 'vel', 'pos'],
  VOL: ['des', 'pos', 'psc', 'res', 'for', 'dec'], MC: ['psc', 'psl', 'vis', 'res', 'dec', 'des'], MEI: ['vis', 'psc', 'dri', 'bpa', 'dec', 'fin'],
  MD: ['cru', 'res', 'psc', 'ace', 'dri', 'vel'], ME: ['cru', 'res', 'psc', 'ace', 'dri', 'vel'], PD: ['dri', 'ace', 'vel', 'fin', 'cru', 'agi'], PE: ['dri', 'ace', 'vel', 'fin', 'cru', 'agi'],
  SA: ['fin', 'dri', 'vis', 'cmp', 'agi', 'dec'], CA: ['fin', 'cab', 'cmp', 'pos', 'for', 'ace']
};

module.exports = { A16, A16_GRP, A16_TIP, KEY_BY_POS, a16, stars };
