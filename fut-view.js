// Modo Treinador: painel de técnico (escritório), jogos ao vivo em texto (todos) e em 2D (só o seu).
// As regras ficam no servidor (futebol.js / fut-engine.js); aqui só desenhamos e mandamos as decisões.
import { play, vibrate } from './sound.js';
import { esc } from './stage.js';

const $ = s => document.querySelector(s);
const eur = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e6 ? `${s}€${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace('.0', '')} mi` : `${s}€${Math.round(a / 1000)} mil`; };
const LG = { pl: { name: 'Premier League', flag: '🏴', short: 'PL' }, sa: { name: 'Serie A', flag: '🇮🇹', short: 'SA' }, ucl: { name: 'Champions League', flag: '⭐', short: 'UCL' }, uel: { name: 'Europa League', flag: '🟠', short: 'UEL' }, eu: { name: 'Convidados europeus', flag: '🌍', short: 'EU' }, lc: { name: 'Copa da Liga Inglesa', flag: '🏆', short: 'CLI' }, ci: { name: 'Coppa Italia', flag: '🏆', short: 'CI' } };
const isLeague = k => k === 'pl' || k === 'sa';
const FORMS = { '4-4-2': [4, 4, 2], '4-3-3': [4, 3, 3], '4-2-3-1': [4, 5, 1], '4-1-4-1': [4, 5, 1], '3-5-2': [3, 5, 2], '3-4-3': [3, 4, 3], '5-3-2': [5, 3, 2], '5-4-1': [5, 4, 1] };
const STYLES = [['defensivo', '🛡️ Defensivo'], ['equilibrado', '⚖️ Equilibrado'], ['ofensivo', '⚔️ Ofensivo'], ['contra', '⚡ Contra-ataque'], ['posse', '🎯 Toque de bola']];
const POSN = { GOL: 'GOL', DEF: 'DEF', MEI: 'MEI', ATA: 'ATA' };
const TABS = [['live', '📺 Ao vivo'], ['club', '🏠 Clube'], ['squad', '👕 Elenco'], ['tactic', '📋 Tática'], ['market', '🛒 Mercado'], ['youth', '🌱 Base'], ['stadium', '🏟️ Estádio'], ['table', '📊 Tabela'], ['cups', '🏆 Copas'], ['cal', '📅 Jogos'], ['news', '📰 Notícias']];
const FEM = new Set(['juv', 'rom', 'laz', 'fio', 'ata', 'udi', 'int']);
const DO = id => (FEM.has(id) ? 'da' : 'do'), OA = id => (FEM.has(id) ? 'a' : 'o');
const ovrCls = o => (o >= 85 ? 'o5' : o >= 78 ? 'o4' : o >= 70 ? 'o3' : o >= 62 ? 'o2' : 'o1');
const slotsOf = f => { const x = FORMS[f] || FORMS['4-3-3']; return ['GOL', ...Array(x[0]).fill('DEF'), ...Array(x[1]).fill('MEI'), ...Array(x[2]).fill('ATA')]; };
// atributos: Ataque, Defesa, Passe, Físico, Goleiro
const ATN = [['ATQ', 'Ataque'], ['DEF', 'Defesa'], ['PAS', 'Passe'], ['FÍS', 'Físico'], ['GOL', 'Goleiro']];
const atCol = v => (v >= 85 ? '#ffd76a' : v >= 78 ? '#4fd18b' : v >= 70 ? '#8fe08a' : v >= 60 ? '#d7d98b' : '#e08a7a');
const atCell = (v, gk) => (gk === false ? '<td class="fat">–</td>' : `<td class="fat"><i style="--v:${v};--c:${atCol(v)}">${v}</i></td>`);
// uniformes de verdade: [camisa, detalhe, desenho (s liso, v listras, h metade, l mangas), calção]
const KIT = {
  ars: ['#db0007', '#ffffff', 'l', '#ffffff'], avl: ['#670e36', '#95bfe5', 'l', '#ffffff'], bou: ['#da291c', '#111111', 'v', '#111111'], bre: ['#e30613', '#ffffff', 'v', '#111111'],
  bha: ['#0057b8', '#ffffff', 'v', '#0057b8'], che: ['#034694', '#ffffff', 's', '#034694'], cov: ['#6cace4', '#ffffff', 's', '#6cace4'], cry: ['#1b458f', '#c4122e', 'v', '#1b458f'],
  eve: ['#003399', '#ffffff', 's', '#ffffff'], ful: ['#ffffff', '#111111', 's', '#111111'], hul: ['#f5a12d', '#111111', 'v', '#111111'], ips: ['#0044a9', '#ffffff', 's', '#ffffff'],
  lee: ['#ffffff', '#1d428a', 's', '#ffffff'], liv: ['#c8102e', '#f6eb61', 's', '#c8102e'], mci: ['#6cabdd', '#ffffff', 's', '#ffffff'], mun: ['#da291c', '#111111', 's', '#ffffff'],
  new: ['#241f20', '#ffffff', 'v', '#241f20'], nfo: ['#dd0000', '#ffffff', 's', '#ffffff'], sun: ['#eb172b', '#ffffff', 'v', '#111111'], tot: ['#ffffff', '#132257', 's', '#132257'],
  ata: ['#1e71b8', '#111111', 'v', '#111111'], bol: ['#a21c26', '#1a2f48', 'v', '#ffffff'], cag: ['#a01d34', '#002350', 'h', '#002350'], com: ['#003da5', '#ffffff', 's', '#003da5'],
  fio: ['#482e92', '#ffffff', 's', '#482e92'], fro: ['#ffd200', '#0047ab', 's', '#0047ab'], gen: ['#a30d2d', '#002c54', 'h', '#002c54'], int: ['#0068a8', '#111111', 'v', '#111111'],
  juv: ['#ffffff', '#111111', 'v', '#ffffff'], laz: ['#87d8f7', '#ffffff', 's', '#ffffff'], lec: ['#ffde00', '#e2001a', 'v', '#1b2a5c'], mil: ['#fb090b', '#111111', 'v', '#ffffff'],
  mon: ['#e2001a', '#ffffff', 'h', '#ffffff'], nap: ['#12a0d7', '#ffffff', 's', '#ffffff'], par: ['#ffffff', '#ffd200', 'l', '#ffffff'], rom: ['#8e1f2f', '#f0bc42', 's', '#ffffff'],
  rma: ['#ffffff', '#febe10', 's', '#ffffff'], bar: ['#a50044', '#004d98', 'v', '#004d98'], bay: ['#dc052d', '#ffffff', 's', '#dc052d'], psg: ['#004170', '#da291c', 'c', '#004170'],
  bvb: ['#fde100', '#111111', 's', '#111111'], atm: ['#cb3524', '#ffffff', 'v', '#1c2c5b'], b04: ['#e32221', '#111111', 's', '#111111'], ben: ['#e30613', '#ffffff', 's', '#ffffff'],
  por: ['#003893', '#ffffff', 'v', '#003893'], scp: ['#008057', '#ffffff', 'z', '#111111'], aja: ['#ffffff', '#d2122e', 'c', '#ffffff'], psv: ['#ed1c24', '#ffffff', 'v', '#111111'],
  bru: ['#0074c7', '#111111', 'v', '#111111'], and: ['#4c2a85', '#ffffff', 's', '#4c2a85'], cel: ['#018749', '#ffffff', 'z', '#ffffff'], gal: ['#a90432', '#fdb912', 'h', '#a90432'],
  fen: ['#163962', '#ffed00', 'v', '#ffffff'], om: ['#ffffff', '#2faee0', 's', '#ffffff'], sge: ['#111111', '#e1000f', 's', '#111111'], vil: ['#ffe667', '#005187', 's', '#ffe667'],
  sas: ['#00a752', '#111111', 'v', '#111111'], tor: ['#8a1e03', '#ffffff', 's', '#ffffff'], udi: ['#111111', '#ffffff', 'v', '#111111'], ven: ['#111111', '#f37021', 'l', '#111111']
};
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const cdist = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const ALT = [['#ffffff', '#222222', 's', '#ffffff'], ['#1a1a1a', '#f0c040', 's', '#1a1a1a'], ['#f2d21b', '#1a1a1a', 's', '#1a1a1a'], ['#1d3c8f', '#ffffff', 's', '#1d3c8f']];
const kitOf = id => KIT[id] || ['#888888', '#ffffff', 's', '#888888'];
// visitante troca de uniforme quando a cor bate com a do mandante
function kitsFor(h, a) {
  const H = kitOf(h); let A = kitOf(a);
  if (cdist(H[0], A[0]) < 120 || (A[2] !== 's' && cdist(H[0], A[1]) < 90)) A = ALT.slice().sort((x, y) => cdist(H[0], y[0]) - cdist(H[0], x[0]))[0];
  return [H, A];
}
// ---------- escudos originais ----------
const SHAPES = {
  escudo: 'M20 2 L37 7 V22 C37 34 30 42 20 46 C10 42 3 34 3 22 V7 Z',
  redondo: 'M20 4 A20 20 0 1 1 19.99 4 Z',
  hexa: 'M20 2 L37 11 V35 L20 46 L3 35 V11 Z',
  coroa: 'M3 8 L11 3 L20 8 L29 3 L37 8 V24 C37 35 29 42 20 46 C11 42 3 35 3 24 Z',
  gota: 'M4 4 H36 V24 C36 36 28 42 20 46 C12 42 4 36 4 24 Z'
};
const SYMS = {
  estrela: '<path d="M20 10 l2.6 5.4 5.9.8-4.3 4.1 1 5.8L20 23.4l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8Z"/>',
  bola: '<circle cx="20" cy="18" r="7.2"/><path d="M20 13.2 l3.4 2.5-1.3 4h-4.2l-1.3-4Z" fill="VAR2"/>',
  raio: '<path d="M22 9 L14 20 H19.5 L17 28 L26 16 H20.5 Z"/>',
  sol: '<circle cx="20" cy="18" r="4.6"/><path d="M20 9v3M20 24v3M11 18h3M26 18h3M13.6 11.6l2.1 2.1M24.3 22.3l2.1 2.1M13.6 24.4l2.1-2.1M24.3 13.7l2.1-2.1" stroke="VAR" stroke-width="1.8" stroke-linecap="round"/>',
  onda: '<path d="M10 17 q2.5-3 5 0 t5 0 t5 0 t5 0 M10 22 q2.5-3 5 0 t5 0 t5 0 t5 0" stroke="VAR" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  diamante: '<path d="M20 9 L27 18 L20 27 L13 18 Z"/>',
  monte: '<path d="M9 26 L16 14 L20 20 L24 12 L31 26 Z"/>',
  chama: '<path d="M20 8 C25 14 27 18 24 24 C23 26 21 27 20 27 C17 27 14 25 14 21 C14 18 16 16 17 13 C18 16 19 17 20 17 C21 14 21 11 20 8 Z"/>',
  tres: '<path d="M13 15 l1.3 2.7 3 .4-2.2 2 .5 3-2.6-1.4-2.6 1.4.5-3-2.2-2 3-.4Z M20 10 l1.3 2.7 3 .4-2.2 2 .5 3-2.6-1.4-2.6 1.4.5-3-2.2-2 3-.4Z M27 15 l1.3 2.7 3 .4-2.2 2 .5 3-2.6-1.4-2.6 1.4.5-3-2.2-2 3-.4Z"/>',
  divisa: '<path d="M10 14 L20 21 L30 14 V19 L20 26 L10 19 Z"/>'
};
// cada clube com forma e símbolo próprios (escolhidos à mão para não repetir dentro da mesma liga)
const CREST = {
  ars: ['escudo', 'raio'], avl: ['coroa', 'estrela'], bou: ['redondo', 'chama'], bre: ['hexa', 'divisa'], bha: ['redondo', 'onda'], che: ['redondo', 'tres'], cov: ['escudo', 'diamante'],
  cry: ['gota', 'sol'], eve: ['escudo', 'monte'], ful: ['gota', 'divisa'], hul: ['hexa', 'sol'], ips: ['coroa', 'onda'], lee: ['redondo', 'estrela'], liv: ['escudo', 'chama'],
  mci: ['redondo', 'sol'], mun: ['escudo', 'diamante'], new: ['hexa', 'estrela'], nfo: ['redondo', 'monte'], sun: ['gota', 'raio'], tot: ['coroa', 'bola'],
  ata: ['escudo', 'onda'], bol: ['hexa', 'tres'], cag: ['gota', 'onda'], com: ['redondo', 'monte'], fio: ['coroa', 'diamante'], fro: ['hexa', 'sol'], gen: ['gota', 'divisa'],
  int: ['redondo', 'estrela'], juv: ['hexa', 'raio'], laz: ['redondo', 'chama'], lec: ['escudo', 'sol'], mil: ['escudo', 'tres'], mon: ['coroa', 'chama'], nap: ['redondo', 'onda'],
  rma: ['coroa', 'estrela'], bar: ['escudo', 'tres'], bay: ['redondo', 'diamante'], psg: ['redondo', 'raio'], bvb: ['redondo', 'sol'], atm: ['escudo', 'monte'], b04: ['hexa', 'raio'],
  ben: ['redondo', 'chama'], por: ['escudo', 'onda'], scp: ['coroa', 'divisa'], aja: ['hexa', 'estrela'], psv: ['escudo', 'bola'], bru: ['gota', 'onda'], and: ['coroa', 'diamante'],
  cel: ['redondo', 'tres'], gal: ['escudo', 'sol'], fen: ['gota', 'estrela'], om: ['hexa', 'onda'], sge: ['escudo', 'chama'], vil: ['redondo', 'bola'],
  par: ['escudo', 'divisa'], rom: ['coroa', 'sol'], sas: ['hexa', 'bola'], tor: ['gota', 'monte'], udi: ['escudo', 'estrela'], ven: ['gota', 'diamante']
};
const lum = h => { const [r, g, b] = hex(h); return 0.299 * r + 0.587 * g + 0.114 * b; };
function crestSVG(id, short, big) {
  const k = kitOf(id), [shape, sym] = CREST[id] || ['escudo', 'bola'], path = SHAPES[shape], cid = 'fcc-' + id;
  const c1 = k[0], c2 = k[1], ink = lum(c1) > 150 ? '#141414' : '#ffffff';
  let fill = '';
  if (k[2] === 'v') for (let x = 6; x < 40; x += 8) fill += `<rect x="${x}" y="0" width="4" height="48" fill="${c2}"/>`;
  else if (k[2] === 'h') fill = `<rect x="20" y="0" width="20" height="48" fill="${c2}"/>`;
  else if (k[2] === 'c') fill = `<rect x="14" y="0" width="12" height="48" fill="${c2}"/>`;
  else if (k[2] === 'z') for (let y = 4; y < 48; y += 9) fill += `<rect x="0" y="${y}" width="40" height="4.5" fill="${c2}"/>`;
  else if (k[2] === 'l') fill = `<rect x="0" y="0" width="9" height="48" fill="${c2}"/><rect x="31" y="0" width="9" height="48" fill="${c2}"/>`;
  else fill = `<path d="M0 30 L40 24 V48 H0 Z" fill="${c2}" opacity=".9"/>`;
  // medalhão no alto para o símbolo aparecer em cima das listras
  const medal = `<circle cx="20" cy="18" r="${big ? 10.5 : 11.5}" fill="${c1}" stroke="${c2}" stroke-width="1.6"/>`;
  const symc = lum(c1) > 150 ? (lum(c2) < 150 ? c2 : '#141414') : (lum(c2) > 150 ? c2 : '#ffffff');
  const s = SYMS[sym].replace(/VAR2/g, c1).replace(/VAR/g, symc);
  const band = big ? `<rect x="5" y="31" width="30" height="8.5" rx="2" fill="${c1}" stroke="${c2}" stroke-width=".8"/><text x="20" y="37.6" text-anchor="middle" font-family="Outfit,Arial,sans-serif" font-weight="800" font-size="6.6" fill="${ink}" letter-spacing=".3">${esc(short)}</text>` : '';
  return `<svg viewBox="0 0 40 48" aria-hidden="true"><defs><clipPath id="${cid}"><path d="${path}"/></clipPath></defs>
    <g clip-path="url(#${cid})"><rect width="40" height="48" fill="${c1}"/>${fill}</g>${medal}<g fill="${symc}">${s}</g>${band}
    <path d="${path}" fill="none" stroke="rgba(0,0,0,.55)" stroke-width="1.6"/><path d="${path}" fill="none" stroke="${lum(c1) > 200 && lum(c2) > 200 ? '#999' : 'rgba(255,255,255,.35)'}" stroke-width=".7"/></svg>`;
}
// camisa de frente (SVG): cor, detalhe, desenho do uniforme e número
function shirtSVG(k, num, gk) {
  const [c1, c2, pat] = gk ? (gk === 'h' ? ['#f2c200', '#111111', 's'] : ['#21c26b', '#111111', 's']) : k;
  const body = 'M12 4 L16 3 Q20 7 24 3 L28 4 L37 10 L33 17 L29 15 L29 37 L11 37 L11 15 L7 17 L3 10 Z', id = 'fsh' + (c1 + c2 + pat).replace(/#/g, '');
  let f = '';
  if (pat === 'v') for (let x = 12; x < 30; x += 5) f += `<rect x="${x}" y="0" width="2.5" height="40" fill="${c2}"/>`;
  else if (pat === 'h') f = `<rect x="20" y="0" width="20" height="40" fill="${c2}"/>`;
  else if (pat === 'c') f = `<rect x="16.5" y="0" width="7" height="40" fill="${c2}"/>`;
  else if (pat === 'z') for (let y = 9; y < 40; y += 7) f += `<rect x="0" y="${y}" width="40" height="3.5" fill="${c2}"/>`;
  else if (pat === 'l') f = '<path d="M28 4 L37 10 L33 17 L29 15 Z M12 4 L3 10 L7 17 L11 15 Z" fill="' + c2 + '"/>';
  const ink = lum(c1) > 150 ? '#141414' : '#ffffff';
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs><g clip-path="url(#${id})"><rect width="40" height="40" fill="${c1}"/>${f}</g>
    <path d="M16 3 Q20 7 24 3" fill="none" stroke="${pat === 's' ? c2 : '#fff'}" stroke-width="1.6"/><path d="${body}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1"/>
    ${num ? `<text x="20" y="27" text-anchor="middle" font-family="Outfit,Arial,sans-serif" font-weight="800" font-size="11" fill="${ink}" stroke="${pat !== 's' ? (ink === '#ffffff' ? '#000' : '#fff') : 'none'}" stroke-width="${pat !== 's' ? .6 : 0}" paint-order="stroke">${num}</text>` : ''}</svg>`;
}
const HAIR = ['#1b120c', '#2b1d14', '#5a3a1e', '#0d0d0d', '#7a4a24', '#c9a227', '#3b2a1a', '#111111'];
const TUT = [
  ['.fut-tabs [data-tab=club]', '🏠 Clube', 'Aqui fica o resumo: próximo jogo, posição, dinheiro, a meta da diretoria e a satisfação da torcida. Os avisos importantes aparecem no topo, com um botão para resolver.'],
  ['.fut-tabs [data-tab=tactic]', '📋 Tática', 'Escolha formação e estilo. Para escalar, arraste um jogador em cima de outro (ou toque em um e depois no outro) para trocar.'],
  ['.fut-tabs [data-tab=market]', '🛒 Mercado', 'Busque jogadores das duas ligas. Antes da proposta você compara o reforço com o seu titular. O mercado só abre na janela (rodadas 1–4 e 19–22).'],
  ['.fut-tabs [data-tab=squad]', '👕 Elenco', 'Atributos de cada um (Ataque, Defesa, Passe, Físico, Goleiro), contrato e moral. Toque no jogador para renovar, emprestar ou vender.'],
  ['[data-a=ready]', '✅ Pronto', 'Quando terminar, aperte Pronto. A rodada começa quando todos apertarem, quando o tempo acabar ou se ninguém mexer em nada por 3 minutos.']
];

export class FutView {
  constructor(stage, app) {
    this.S = stage; this.app = app; this.st = null;
    this.tab = 'club'; this.lg = null; this.view2d = true; this.sel = null; this.subOut = null;
    this.mkt = { pos: '', lg: '', q: '', max: 0, list: false, res: null, busy: false };
    this.tsub = 'tab'; this.extra = {}; this.calR = null; this.raf = 0; this.pit = null;
  }

  send(type, data = {}) {
    if (this.app.settings().vibrate) vibrate(10);
    return this.app.emit('table:action', { type, ...data }).then(r => { if (r.error) this.app.toast(r.error, true); else play('click'); return r; });
  }

  q(kind, data = {}) { return this.app.emit('fut:query', { kind, ...data }); }

  club(id) { const c = this.st.clubs.find(x => x[0] === id); return c ? { id: c[0], lg: c[1], name: c[2], short: c[3], c1: c[4], c2: c[5], rep: c[6], mgr: c[7], std: c[8], cap: c[9] } : { id, name: id, short: id, c1: '#555', c2: '#999' }; }

  // escudos originais nas cores e no desenho do uniforme de cada clube (não são os escudos oficiais)

  crest(id, big) { const v = this.st && this.st.logos && this.st.logos[id]; return `<i class="fcrest2 ${big ? 'big' : ''} ${v ? 'img' : ''}" title="${esc(this.club(id).name)}">${v ? `<img src="/futlogo/${id}?v=${v}" alt="" loading="lazy">` : crestSVG(id, this.club(id).short, big)}</i>`; }

  cn(id) { return esc(this.club(id).name); }

  mount() {
    document.getElementById('game-layer').innerHTML = `<div class="fut" id="fut">
      <div class="fut-top" id="fut-top"></div>
      <nav class="fut-tabs" id="fut-tabs"></nav>
      <div class="fut-body" id="fut-body"></div>
      <div class="fut-modal" id="fut-modal"></div><div class="fut-tut" id="fut-tut"></div></div>`;
    document.getElementById('hud').innerHTML = '';
    document.getElementById('hand').innerHTML = '';
    const root = $('#fut');
    root.addEventListener('click', e => this.onClick(e));
    root.addEventListener('change', e => this.onChange(e));
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'fm-q') { this.mkt.q = e.target.value; this.search(); } });
    root.addEventListener('pointerdown', e => this.dragStart(e));
    clearInterval(this.clock);
    this.clock = setInterval(() => { this.renderTop(); this.tickHalf(); }, 1000);
    if (!this._keys) { this._keys = e => this.keys(e); window.addEventListener('keydown', this._keys); }
  }

  update(st) {
    const prev = this.st;
    this.st = st; this.at = performance.now();
    if (!prev || !document.getElementById('fut') || prev.id !== st.id) { this.mount(); this.lg = st.club ? st.club.lg : 'pl'; }
    if (!this.lg) this.lg = st.club ? st.club.lg : 'pl';
    const live = st.phase === 'match' || st.phase === 'half';
    const was = prev && (prev.phase === 'match' || prev.phase === 'half');
    if (live && !was) { this.tab = 'live'; play('whistle', 1); this.pit = null; }
    if (st.phase === 'half' && prev && prev.phase !== 'half') { play('whistle', 2); this.halfOpen = true; }
    if (st.phase === 'match' && prev && prev.phase === 'half') { play('whistle', 1); this.halfOpen = false; }
    if (st.phase === 'post' && prev && prev.phase !== 'post') { this.tab = 'live'; play('whistle', 3); }
    if (st.phase === 'office' && prev && prev.phase === 'post') { this.tab = 'club'; this.mkt.res = null; this.extra = {}; }
    // gol: festa, torcida e apito
    if (st.mine) {
      const g = st.mine.side === 'h' ? st.mine.gh : st.mine.ga, o = st.mine.side === 'h' ? st.mine.ga : st.mine.gh;
      const key = st.mine.h + st.mine.a;
      if (this.goalKey === key) {
        if (g > this.myG) { play('crowd', 'gol'); play('fanfare'); this.flash('GOOOL!', true); }
        else if (o > this.opG) { play('crowd', 'vaia'); this.flash('Gol deles…', false); }
        else { const e = st.mine.ev[st.mine.ev.length - 1]; if (e && e.m === st.mine.min && (e.t === 'trave' || e.t === 'defesa') && this.view2d && this.tab === 'live') play('crowd', 'oh'); }
      }
      this.goalKey = key; this.myG = g; this.opG = o;
    }
    this.render();
    // resumo da rodada abre sozinho no fim de cada rodada (uma vez)
    const c = st.club;
    if (st.phase === 'post' && c && c.sum && this.sumShown !== st.season + ':' + c.sum.r && c.sum.r === st.round) { this.sumShown = st.season + ':' + c.sum.r; setTimeout(() => this.summaryModal(), 900); }
    // tutorial na primeira vez no escritório
    if (st.phase === 'office' && c && !this.tutOn) { let seen = false; try { seen = localStorage.getItem('mdc_fut_tut') === '1'; } catch { /* */ } if (!seen) setTimeout(() => this.tutorial(0), 700); this.tutOn = true; }
  }

  flash(t, good) { const el = document.createElement('div'); el.className = 'fut-flash ' + (good ? 'good' : 'bad'); el.textContent = t; $('#fut').appendChild(el); setTimeout(() => el.remove(), 1900); }

  // ---------------------------------------------------------------- topo + abas

  renderTop() {
    const s = this.st; if (!s || !$('#fut-top')) return;
    const c = s.club;
    const left = s.phase === 'office' ? Math.max(0, s.officeLeft - (performance.now() - this.at)) : s.phase === 'half' ? Math.max(0, s.halfLeft - (performance.now() - this.at)) : 0;
    const mm = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
    const me = s.seats[s.you];
    const ready = c && me && s.ready.includes(me.pid), hready = me && s.halfReady.includes(me.pid);
    const ph = !s.started ? '<span class="ft-ph">Esperando começar</span>'
      : s.phase === 'office' && s.kind !== 'league' ? `<span class="ft-ph eu ${s.kind}">${s.kind === 'dom' ? '🏆 Noite de copa' : '🌍 Noite europeia'} · <b>${mm}</b></span>${c && s.myNext && !isLeague(s.myNext.comp) ? `<button class="btn btn-sm ${ready ? 'btn-ghost' : 'btn-primary'}" data-a="ready">${ready ? '✓ Pronto (desfazer)' : '✅ Pronto'}</button>` : '<small class="ft-rdy">seu time não joga hoje</small>'}`
      : s.phase === 'office' ? `<span class="ft-ph off" title="${s.idleSoon ? 'Se ninguém mexer em nada, a rodada começa sozinha' : 'Tempo do escritório'}">${s.idleSoon ? '💤' : '🗂️'} ${s.idleSoon ? 'Começa em' : 'Escritório'} · <b>${mm}</b></span>${c ? `<button class="btn btn-sm ${ready ? 'btn-ghost' : 'btn-primary'}" data-a="ready">${ready ? '✓ Pronto (desfazer)' : '✅ Pronto'}</button>` : ''}${s.isHost ? '<button class="btn btn-ghost btn-sm" data-a="skip" title="Começar a rodada já">⏩</button>' : ''}`
      : s.phase === 'match' ? `<span class="ft-ph live">● AO VIVO · ${s.mine ? s.mine.min : (s.live && s.live.pl[0] ? s.live.pl[0].min : 0)}'</span>`
      : s.phase === 'half' ? `<span class="ft-ph live">⏸ Intervalo · ${mm}</span>${c ? `<button class="btn btn-sm ${hready ? 'btn-ghost' : 'btn-primary'}" data-a="ready">${hready ? '✓ Esperando os outros' : '▶ Voltar pro jogo'}</button>` : ''}`
      : s.phase === 'post' ? '<span class="ft-ph">🏁 Fim da rodada</span>' : '';
    const readyN = s.mgrs.filter(m => s.seats.some(p => p && p.pid === m.pid && p.connected)).length;
    const w = s.win, win = !s.started ? '' : w.last ? '<span class="ft-win last">🔥 Último dia da janela</span>' : w.open ? `<span class="ft-win open">🟢 Janela aberta · ${w.left + 1} rod.</span>` : `<span class="ft-win shut">🔴 Janela fechada · abre ${w.next >= 38 ? 'na próx. temporada' : 'na rodada 19'}</span>`;
    const h = `${c ? this.crest(c.id, true) : '<i class="fcrest big" style="--c1:#1d5b3a;--c2:#e9d58a">⚽</i>'}
      <div class="ft-info"><b>${c ? esc(c.name) : esc(s.name)}</b><small>${c ? `${LG[c.lg].flag} ${LG[c.lg].name} · ` : ''}Temporada ${s.season}/${String(s.season + 1).slice(2)} · Rodada ${Math.min(s.round + 1, s.rounds)}/${s.rounds}</small></div>
      ${c ? `<div class="ft-moods" data-tab="club" title="Satisfação da diretoria e da torcida">${this.moodPill('🏛️', c.board)}${this.moodPill('📣', c.fans)}</div>` : ''}
      ${c ? `<div class="ft-cash ${c.cash < 0 ? 'neg' : ''}"><small>Caixa</small><b>${eur(c.cash)}</b></div>` : ''}
      <div class="ft-phase">${win}${ph}${s.phase === 'office' && readyN > 1 ? `<small class="ft-rdy">${s.ready.length}/${readyN} prontos</small>` : ''}</div>`;
    if (this._top !== h) { this._top = h; $('#fut-top').innerHTML = h; }
  }

  renderTabs() {
    const s = this.st, n = s.offers.filter(o => !o.mine).length;
    const tabs = s.club ? TABS.filter(([k]) => k !== 'live' || s.live || s.lastRes) : [];
    const h = tabs.map(([k, t]) => `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}">${t}${k === 'news' && n ? `<em>${n}</em>` : ''}${k === 'live' && s.live ? '<i class="ft-dot"></i>' : ''}</button>`).join('');
    if (this._tabs !== h) { this._tabs = h; $('#fut-tabs').innerHTML = h; }
  }

  render() {
    const s = this.st;
    this.renderTop(); this.renderTabs();
    const body = $('#fut-body');
    if (!s.club) { this.setBody(this.pickHTML()); return; }
    if (!s.started) { this.setBody(this.pickHTML()); return; }
    if (this.tab === 'live' && !s.live && !s.lastRes) this.tab = 'club';
    if (this.tab === 'live') { this.renderLive(); return; }
    this.stop2d();
    const fn = { cups: 'cupsHTML', club: 'clubHTML', squad: 'squadHTML', tactic: 'tacticHTML', market: 'marketHTML', youth: 'youthHTML', stadium: 'stadiumHTML', table: 'tableHTML', cal: 'calHTML', news: 'newsHTML' }[this.tab] || 'clubHTML';
    this.setBody(this[fn]());
    void body;
  }

  setBody(h) { const b = $('#fut-body'); if (b._h !== h) { const y = b.scrollTop; b._h = h; b.innerHTML = h; b.scrollTop = y; b._live = false; } }

  // ---------------------------------------------------------------- escolher clube / esperar

  pickHTML() {
    const s = this.st, me = s.you >= 0 ? s.seats[s.you] : null;
    const mine = s.club;
    let head;
    if (!me) head = `<div class="fp-head"><h2>⚽ ${esc(s.name)}</h2><p>Carreira contínua: o mundo fica salvo e nunca acaba. Entre como técnico e escolha um clube.</p><button class="btn btn-primary" data-a="sit">🧑‍💼 Entrar como técnico</button></div>`;
    else if (!mine) {
      const free = s.clubs.filter(c => !c[7]).length;
      const when = !s.started ? 'Quando o anfitrião apertar ▶ Começar, rola a primeira rodada.'
        : s.phase === 'office' ? 'A carreira já está rolando: escolha agora e você já pega o escritório desta rodada.'
        : s.phase === 'match' || s.phase === 'half' ? 'Tem rodada em andamento: escolha agora e você assume o clube na hora (dá até para substituir no jogo que está rolando).'
        : 'A rodada acabou de terminar: escolha agora e você já entra no próximo escritório.';
      head = `<div class="fp-head"><h2>👋 Bem-vindo à ${esc(s.name)}!</h2><p>Temporada ${s.season}/${String(s.season + 1).slice(2)} · rodada ${Math.min(s.round + 1, s.rounds)} · ${free} clubes livres. Toque num clube sem técnico para assumir.</p>
        <p class="muted">${when}${s.mgrs.length ? ` Já treinando: ${s.mgrs.map(m => `<b>${esc(m.name)}</b> (${esc(this.club(m.club).short)})`).join(', ')}.` : ''}</p>
        <div class="fp-filter">${[['all', 'Todos'], ['big', '★★★★+ Grandes'], ['mid', '★★★ Médios'], ['small', '★★ Desafio']].map(([k, n]) => `<button class="fchip ${(this.pf || 'all') === k ? 'sel' : ''}" data-pf="${k}">${n}</button>`).join('')}</div></div>`;
    }
    else head = `<div class="fp-head"><h2>${this.crest(mine.id, true)} Você é o técnico ${DO(mine.id)} ${esc(mine.name)}</h2>
      <p>${s.mgrs.length} técnico${s.mgrs.length > 1 ? 's' : ''} nesta carreira: ${s.mgrs.map(m => `<b>${esc(m.name)}</b> (${esc(this.club(m.club).short)})`).join(', ')}.</p>
      ${s.isHost ? `<div class="fp-opts"><span>Escritório</span>${[3, 5, 8, 12].map(m => `<button class="fchip ${s.office === m ? 'sel' : ''}" data-a="office" data-v="${m}">${m} min</button>`).join('')}
        <span>Jogos</span>${[['lento', '🐢 Lento'], ['normal', '⚽ Normal'], ['rapido', '⚡ Rápido']].map(([k, n]) => `<button class="fchip ${s.speed === k ? 'sel' : ''}" data-a="speedv" data-v="${k}">${n}</button>`).join('')}</div>
        <button class="btn btn-primary btn-big" data-a="start">▶ Começar ${s.round || s.season > 2026 ? 'de onde paramos' : 'a temporada'}</button>` : `<p class="muted">Esperando ${esc(s.host ? s.host.name : 'o anfitrião')} começar.</p>`}</div>`;
    const card = row => {
      const [id, lg, name, short, c1, c2, rep, mgr, std, cap] = row;
      const stars = rep >= 90 ? 5 : rep >= 82 ? 4 : rep >= 74 ? 3 : rep >= 66 ? 2 : 1;
      return `<button class="fp-club ${mgr ? 'taken' : ''} ${mine && mine.id === id ? 'me' : ''}" data-pick="${id}" ${mgr || !me || mine ? 'disabled' : ''} style="--c1:${c1};--c2:${c2}">
        ${this.crest(id)}<span><b>${esc(name)}</b><small>${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} · ${esc(std)} (${Math.round(cap / 1000)} mil)</small>${mgr ? `<em>🧑‍💼 ${esc(mgr)}</em>` : ''}</span></button>`;
    };
    return `<div class="fut-pick">${head}${['pl', 'sa'].map(lg => `<h3 class="fp-lg">${LG[lg].flag} ${LG[lg].name}</h3><div class="fp-grid">${s.clubs.filter(c => c[1] === lg && this.pfOk(c[6])).sort((a, b) => b[6] - a[6]).map(card).join('')}</div>`).join('')}</div>`;
  }

  pfOk(rep) { const f = this.pf || 'all'; return f === 'all' || (f === 'big' ? rep >= 82 : f === 'mid' ? rep >= 70 && rep < 82 : rep < 70); }

  // ---------------------------------------------------------------- clube (visão geral)

  clubHTML() {
    const s = this.st, c = s.club, tab = s.tables[c.lg], pos = tab.findIndex(r => r[0] === c.id) + 1, me = tab[pos - 1];
    const nextR = s.round < s.rounds ? c.cal[s.round] : null;
    const last5 = c.cal.slice(0, s.round).slice(-5).reverse();
    const xi = c.xi.map(id => c.squad.find(p => p.id === id)).filter(Boolean);
    const avg = xi.length ? Math.round(xi.reduce((a, p) => a + p.ovr, 0) / xi.length) : 0;
    const inj = c.squad.filter(p => p.inj || p.sus);
    const offers = s.offers.filter(o => !o.mine);
    const best = c.squad.slice().sort((a, b) => b.g - a.g)[0];
    const al = this.alerts();
    const gm = c.goal ? (me[1] ? (pos <= c.goal.pos ? `✅ hoje você cumpre (${pos}º)` : `⚠️ hoje você está ${pos - c.goal.pos} posição${pos - c.goal.pos > 1 ? 'ões' : ''} abaixo`) : 'temporada começando') : '';
    const sum = c.sum && c.sum.r === s.round ? c.sum : null;
    const pr = c.press && !c.press.done ? c.press : null;
    const press = pr ? `<section class="fcard fpress"><h4>🎤 Coletiva antes do ${esc(pr.why)} contra ${OA(pr.opp)} ${this.cn(pr.opp)} <button class="btn btn-ghost btn-sm fh-x" data-a="pressskip">Não ir (a diretoria não gosta)</button></h4>
      ${pr.qs.map((q, i) => `<div class="fpq"><p>🎙️ <b>${esc(q.t)}</b></p><div class="fpo">${q.opts.map((o, j) => `<button class="fpo-b ${pr.ans[i] === j ? 'sel' : ''}" ${pr.ans[i] != null ? 'disabled' : ''} data-press="${i}:${j}">${esc(o)}</button>`).join('')}</div></div>`).join('')}
      <small class="muted">As respostas mexem na moral do grupo, na torcida e na diretoria, e dão (ou tiram) um empurrão no jogo. Falar grosso e perder custa caro.</small></section>` : '';
    return `${press}${al.length ? `<section class="fcard falerts"><h4>⚠️ Precisa da sua atenção</h4>${al.map(([i, t, a, b]) => `<div class="fal"><span class="fal-i">${i}</span><span class="fal-t">${t}</span><button class="btn btn-primary btn-sm" data-alert="${a}">${b}</button></div>`).join('')}</section>` : ''}
      <div class="fc-grid">
      ${sum ? `<section class="fcard fc-sumc" data-a="summary"><h4>📋 Resumo da rodada ${sum.r}</h4><p class="fsr ${sum.gf > sum.ga ? 'v' : sum.gf < sum.ga ? 'd' : 'e'}">${sum.gf > sum.ga ? 'Vitória' : sum.gf < sum.ga ? 'Derrota' : 'Empate'} ${sum.gf} x ${sum.ga} ${sum.home ? 'contra' : 'fora contra'} ${OA(sum.opp)} ${this.cn(sum.opp)}</p><p>${this.posMove(sum.prev, sum.pos)} · ${sum.net >= 0 ? '+' : ''}${eur(sum.net)}</p><small class="muted">toque para ver tudo</small></section>` : ''}
      <section class="fcard fc-next ${s.myNext && !isLeague(s.myNext.comp) ? 'eu ' + s.myNext.comp : ''}">${s.myNext ? (() => { const n = s.myNext, cupc = !isLeague(n.comp); return `<h4>Próximo jogo · ${LG[n.comp].flag} ${cupc ? `${LG[n.comp].name} · ${esc(n.stage)}` : esc(n.stage)}</h4>
        <div class="fc-vs">${this.crest(n.home || n.neutral ? c.id : n.opp, true)}<b>×</b>${this.crest(n.home || n.neutral ? n.opp : c.id, true)}</div>
        <p>${n.neutral ? '🏟️ Campo neutro' : n.home ? `🏠 Em casa, no ${esc(c.std)}` : `✈️ Fora, contra ${OA(n.opp)} ${this.cn(n.opp)}`}${cupc ? '' : ` · adversário em ${s.tables[c.lg].findIndex(r => r[0] === n.opp) + 1}º`}</p>`; })() : s.kind !== 'league' && s.phase === 'office' ? `<h4>${s.kind === 'dom' ? '🏆 Noite de copa' : '🌍 Noite europeia'}</h4><p class="muted">Seu time não joga hoje: dá para assistir aos jogos das copas e mexer no time.</p>` : '<h4>Temporada encerrada</h4>'}
        <div class="fc-btns"><button class="btn btn-ghost btn-sm" data-tab="tactic">📋 Escalação</button><button class="btn btn-ghost btn-sm" data-tab="market">🛒 Mercado</button></div></section>
      <section class="fcard"><h4>🏛️ Diretoria e 📣 torcida</h4>
        <p class="fgoal">🎯 Meta: <b>${esc(c.goal ? c.goal.t : '')}</b><br><small class="muted">${gm}</small></p>
        ${this.moodBar('🏛️ Diretoria', c.board, c.board >= 70 ? 'confiante' : c.board >= 45 ? 'tranquila' : c.board >= 25 ? 'impaciente' : 'quer te demitir')}
        ${this.moodBar('📣 Torcida', c.fans, c.fans >= 70 ? 'cantando seu nome' : c.fans >= 45 ? 'apoiando' : c.fans >= 25 ? 'desconfiada' : 'protestando')}
        <small class="muted">Cumprir a meta dá bônus. Ficar muito abaixo dela (ou a diretoria zerar) é demissão.</small></section>
      <section class="fcard"><h4>Na tabela</h4><div class="fc-big">${me[1] ? pos + 'º' : '–'} <small>${me[7]} pts · ${me[1]} jogos</small></div>
        <div class="fc-form">${last5.map(([w, o, gf, ga]) => `<span class="fr ${gf > ga ? 'v' : gf < ga ? 'd' : 'e'}" title="${esc(this.club(o).name)}">${gf}-${ga}</span>`).join('') || '<small class="muted">Nenhum jogo ainda</small>'}</div>
        <button class="btn btn-ghost btn-sm" data-tab="table">Ver tabela</button></section>
      <section class="fcard"><h4>Elenco</h4><div class="fc-big">${avg} <small>média dos titulares · ${c.squad.length} jogadores</small></div>
        <p>${inj.length ? inj.map(p => `${p.inj ? '🩹' : '🟥'} ${esc(p.n)}${p.inj ? ` (${p.inj} rod.)` : ''}`).join(' · ') : '✅ Ninguém machucado ou suspenso'}</p>
        ${best && best.g ? `<p>⚽ Artilheiro: <b>${esc(best.n)}</b> (${best.g} gols)</p>` : ''}</section>
      <section class="fcard"><h4>Dinheiro</h4><div class="fc-big ${c.cash < 0 ? 'neg' : ''}">${eur(c.cash)}</div>
        ${c.fin.last ? `<p>Última rodada: <b class="${c.fin.last.net < 0 ? 'neg' : 'pos'}">${c.fin.last.net >= 0 ? '+' : ''}${eur(c.fin.last.net)}</b>${c.fin.last.pub ? ` · 🎟️ ${c.fin.last.pub.toLocaleString('pt-BR')} torcedores` : ''}</p>` : ''}
        <p>Salários: ${eur(c.squad.reduce((a, p) => a + p.wage, 0))} por rodada</p><button class="btn btn-ghost btn-sm" data-tab="stadium">Estádio e finanças</button></section>
      ${offers.length ? `<section class="fcard fc-wide"><h4>📨 Propostas recebidas</h4>${offers.map(o => this.offerRow(o)).join('')}</section>` : ''}
      <section class="fcard fc-wide"><h4>📰 Jornal dos Crias</h4>${this.newsList(s.news.slice(0, 8))}</section>
      <section class="fcard fc-wide fc-help"><h4>Como funciona</h4><p>Cada rodada tem até <b>${s.office} min de escritório</b>. Quando todos apertam <b>✅ Pronto</b>, o tempo acaba ou ninguém mexe em nada por <b>3 min</b>, rolam os 20 jogos ao mesmo tempo: o seu dá para ver em <b>2D</b> ou em <b>texto</b>. No intervalo você tem 35 s para mexer no time. O mercado abre nas rodadas 1–4 e 19–22. Top 4 de cada liga jogam a <b>Champions</b> e 5º e 6º a <b>Europa League</b> na temporada seguinte (com 20 gigantes da Europa), em noites europeias entre as rodadas. A carreira nunca acaba.</p>
        <p class="muted">No computador: teclas <b>1</b> a <b>0</b> trocam de aba, <b>P</b> aperta Pronto e <b>Esc</b> fecha janelas.</p>
        <div class="fc-btns"><button class="btn btn-ghost btn-sm" data-a="logos">🖼️ Escudos dos clubes</button><button class="btn btn-ghost btn-sm" data-a="tut">🎓 Ver o tutorial de novo</button><button class="btn btn-ghost btn-sm" data-a="quit">👋 Largar o clube</button></div></section>
    </div>`;
  }

  offerRow(o) {
    const terms = `<b>${eur(o.fee)}</b>${o.sn ? ` + <b>${esc(o.sn)}</b>` : ''}${o.sellOn ? ` <small>(${o.sellOn}% de revenda para você)</small>` : ''}`;
    if (o.cnt) return `<div class="fo-row"><span>${this.crest(o.from)} Você pediu <b>${eur(o.cnt.fee)}</b> por <b>${esc(o.pn)}</b>: esperando ${this.cn(o.from)}</span></div>`;
    return `<div class="fo-row"><span>${this.crest(o.from)} <b>${this.cn(o.from)}</b> quer <b>${esc(o.pn)}</b> (${o.povr}): ${terms}</span>
      <span><button class="btn btn-primary btn-sm" data-offer="${o.id}" data-acc="1">Aceitar</button><button class="btn btn-ghost btn-sm" data-cnt="${o.id}" data-fee="${o.fee}">↩️ Pedir mais</button><button class="btn btn-ghost btn-sm" data-offer="${o.id}" data-acc="0">Recusar</button></span></div>`;
  }
  myOfferRow(o) {
    if (o.cnt) return `<div class="fo-row cnt"><span>↩️ ${this.crest(o.to)} <b>${this.cn(o.to)}</b> pediu <b>${eur(o.cnt.fee)}</b>${o.sn ? ` + ${esc(o.sn)}` : ''} por <b>${esc(o.pn)}</b></span><span><button class="btn btn-primary btn-sm" data-cntr="${o.id}" data-acc="1">Pagar</button><button class="btn btn-ghost btn-sm" data-cntr="${o.id}" data-acc="0">Desistir</button></span></div>`;
    return `<div class="fo-row"><span>${esc(o.pn)} (${this.cn(o.to)}) · ${eur(o.fee)}${o.sn ? ` + ${esc(o.sn)}` : ''}${o.sellOn ? ` · ${o.sellOn}% revenda` : ''} · esperando resposta</span><button class="btn btn-ghost btn-sm" data-cancel="${o.id}">Cancelar</button></div>`;
  }

  // ---------------------------------------------------------------- elenco

  pRow(p, extra = '') {
    const c = this.st.club;
    const st = c && c.xi.includes(p.id) ? '<i class="fx-t">T</i>' : c && c.bench.includes(p.id) ? '<i class="fx-r">R</i>' : '';
    const gk = p.pos === 'GOL';
    return `<tr data-p="${p.id}"><td class="fsq">${shirtSVG(kitOf(c.id), p.num, gk ? 'h' : null)}</td><td><span class="fpos ${p.pos}">${POSN[p.pos]}</span></td><td class="fpn">${st}<b>${esc(p.n)}</b>${p.inj ? ` <em class="tag inj">🩹${p.inj}</em>` : ''}${p.sus ? ' <em class="tag sus">🟥</em>' : ''}${p.list ? ' <em class="tag sale">À venda</em>' : ''}${p.wo ? ' <em class="tag wo">😤 quer sair</em>' : ''}</td>
      <td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td>${p.at.map((v, k) => atCell(v, k === 4 ? gk : k === 0 && gk ? false : undefined)).join('')}
      <td><span class="fbar"><i style="width:${p.fit}%;background:${p.fit > 80 ? '#3ddc84' : p.fit > 60 ? '#f6c453' : '#ff6b5b'}"></i></span></td>
      <td>${p.apps}</td><td>${p.g}</td><td>${p.rt ? p.rt.toFixed(1) : '–'}</td><td class="${p.ct <= 1 ? 'neg' : ''}">${this.st.season + p.ct}</td><td>${eur(p.val)}</td>${extra}</tr>`;
  }

  squadHTML() {
    const c = this.st.club;
    return `<div class="fcard"><h4>👕 Elenco profissional · ${c.squad.length} jogadores <small class="muted">(toque num jogador para renovar, emprestar ou vender)</small></h4>
      <div class="ftw"><table class="ftab"><thead><tr><th></th><th>Pos</th><th>Nome</th><th>Id</th><th>Geral</th>${ATN.map(([a, n]) => `<th title="${n}">${a}</th>`).join('')}<th>Físico</th><th>J</th><th>G</th><th>Nota</th><th title="Contrato até">Contr.</th><th>Valor</th></tr></thead>
      <tbody>${c.squad.map(p => this.pRow(p)).join('')}</tbody></table></div></div>`;
  }

  playerModal(id) {
    const s = this.st, c = s.club, p = c.squad.find(x => x.id === id) || c.youth.find(x => x.id === id);
    if (!p) return;
    const yth = c.youth.some(x => x.id === id);
    const sell = Math.round(p.val * 0.75 / 50000) * 50000;
    this.modal(`<h3><span class="fpos ${p.pos}">${p.pos}</span> ${esc(p.n)}${p.wo ? ' <em class="tag wo">😤 quer sair</em>' : ''}</h3>
      <div class="fpm"><div><span class="fovr big ${ovrCls(p.ovr)}">${p.ovr}</span><small>geral</small></div><div><b>${p.pot}</b><small>potencial</small></div><div><b>${p.age}</b><small>anos</small></div><div><b>${p.fit}%</b><small>físico</small></div><div><b>${p.mor}</b><small>moral</small></div></div>
      ${this.atBars(p)}
      ${p.age <= 24 && p.pot > p.ovr ? `<p class="muted">📈 Evoluindo: ${p.prog}% até o próximo ponto. Jogar e um CT melhor aceleram.</p>` : ''}
      <p>${p.apps} jogos · ${p.g} gols · ${p.a} assistências · nota ${p.rt ? p.rt.toFixed(1) : '–'} · ${p.yc} amarelos${p.idle >= 3 ? ` · <b class="neg">${p.idle} rodadas sem jogar</b>` : ''}</p>
      <p>Valor <b>${eur(p.val)}</b> · salário <b>${eur(p.wage)}</b>/rodada · contrato até <b class="${p.ct <= 1 ? 'neg' : ''}">${s.season + p.ct}</b></p>
      <div class="fm-btns">${yth ? `<button class="btn btn-primary" data-a="promote" data-p="${p.id}">⬆️ Subir para o profissional</button>${p.age >= 17 ? `<button class="btn btn-ghost" data-a="loan" data-p="${p.id}">🔄 Emprestar</button>` : ''}<button class="btn btn-ghost" data-a="release" data-p="${p.id}">Dispensar</button>`
        : `${p.ct < 4 ? `<button class="btn btn-primary" data-a="renew" data-p="${p.id}">✍️ Renovar contrato</button>` : ''}
           <button class="btn btn-ghost" data-a="list" data-p="${p.id}">${p.list ? '❌ Tirar da lista de venda' : '🏷️ Colocar à venda'}</button>
           <button class="btn btn-ghost" data-a="sell" data-p="${p.id}" data-fee="${sell}">💰 Venda rápida (${eur(sell)})</button>
           ${p.age <= 21 ? `<button class="btn btn-ghost" data-a="loan" data-p="${p.id}">🔄 Emprestar até o fim da temporada</button>` : ''}
           ${p.age <= 19 ? `<button class="btn btn-ghost" data-a="demote" data-p="${p.id}">⬇️ Voltar para a base</button>` : ''}`}
        <button class="btn btn-ghost" data-close>Fechar</button></div>`);
  }

  // escalação num campo grande, com a camisa do clube, número e nome; arrastar um em cima do outro troca
  tacticHTML() {
    const c = this.st.club, P = id => c.squad.find(p => p.id === id), kit = kitOf(c.id);
    const slots = slotsOf(c.tactic.form);
    const VIS = { '4-4-2': [4, 4, 2], '4-3-3': [4, 3, 3], '4-2-3-1': [4, 2, 3, 1], '4-1-4-1': [4, 1, 4, 1], '3-5-2': [3, 5, 2], '3-4-3': [3, 4, 3], '5-3-2': [5, 3, 2], '5-4-1': [5, 4, 1] }[c.tactic.form] || [4, 3, 3];
    const pos = [[50, 91]]; const top = 15, bot = 72;
    VIS.forEach((n, ri) => { const y = bot - (bot - top) * (VIS.length === 1 ? 0 : ri / (VIS.length - 1)); for (let j = 0; j < n; j++) { const x = n === 1 ? 50 : 12 + 76 * j / (n - 1); pos.push([x, y + (n >= 4 && (j === 0 || j === n - 1) ? -3 : 0)]); } });
    const tok = k => {
      const p = P(c.xi[k]), [x, y] = pos[k] || [50, 50];
      if (!p) return `<button class="ftk empty" style="left:${x}%;top:${y}%">?</button>`;
      const wrong = p.pos !== slots[k];
      return `<button class="ftk ${this.sel === p.id ? 'sel' : ''} ${wrong ? 'wrong' : ''}" data-sw="${p.id}" style="left:${x}%;top:${y}%">
        <span class="ftk-s">${shirtSVG(kit, p.num, p.pos === 'GOL' ? 'h' : null)}</span><b>${esc(p.n.split(' ').slice(-1)[0])}</b>
        <small><i class="fovr ${ovrCls(p.ovr)}">${p.ovr}</i>${slots[k]}${wrong ? ` · ${p.pos}` : ''}</small><span class="ftk-f"><i style="width:${p.fit}%;background:${p.fit > 80 ? '#3ddc84' : p.fit > 60 ? '#f6c453' : '#ff6b5b'}"></i></span></button>`;
    };
    const bench = c.bench.map(P).filter(Boolean), rest = c.squad.filter(p => !c.xi.includes(p.id) && !c.bench.includes(p.id));
    const line = arr => arr.map(p => `<button class="fbn ${this.sel === p.id ? 'sel' : ''} ${p.inj || p.sus ? 'out' : ''}" data-sw="${p.id}"><span class="fbn-s">${shirtSVG(kit, p.num, p.pos === 'GOL' ? 'h' : null)}</span><span class="fpos ${p.pos}">${p.pos}</span><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span><span class="fbn-n">${esc(p.n)}</span>${p.inj ? ' 🩹' : p.sus ? ' 🟥' : ''}<small>${p.fit}%</small></button>`).join('');
    const str = (ps) => { const xs = c.xi.map(P).filter(p => p && ps.includes(p.pos)); return xs.length ? Math.round(xs.reduce((a, p) => a + p.ovr, 0) / xs.length) : 0; };
    return `<div class="ft2">
      <section class="fcard ft2-o"><h4>Formação</h4><div class="fchips">${Object.keys(FORMS).map(k => `<button class="fchip ${c.tactic.form === k ? 'sel' : ''}" data-form="${k}">${k}</button>`).join('')}</div>
        <h4>Estilo</h4><div class="fchips">${STYLES.map(([k, n]) => `<button class="fchip ${c.tactic.style === k ? 'sel' : ''}" data-style="${k}">${n}</button>`).join('')}</div>
        <div class="fchips"><button class="fchip ${c.tactic.press ? 'sel' : ''}" data-a="press">🔥 Pressão alta ${c.tactic.press ? 'ligada' : 'desligada'}</button><button class="fchip ${c.autoSub ? 'sel' : ''}" data-a="autosub">🔄 Trocas automáticas ${c.autoSub ? 'sim' : 'não'}</button></div>
        <div class="fstr"><span>🧤 Goleiro <b>${str(['GOL'])}</b></span><span>🛡️ Defesa <b>${str(['DEF'])}</b></span><span>🎯 Meio <b>${str(['MEI'])}</b></span><span>⚔️ Ataque <b>${str(['ATA'])}</b></span></div>
        <button class="btn btn-primary btn-sm" data-a="auto">🪄 Escalar o melhor time</button>
        <p class="muted">Arraste um jogador em cima de outro (no campo ou no banco) para trocar. Laranja = fora da posição dele.</p></section>
      <section class="fcard ft2-p"><div class="fpitch2"><div class="fp2-lines"></div>${slots.map((_, k) => tok(k)).join('')}</div></section>
      <section class="fcard ft2-b"><h4>Banco (${bench.length}/9)</h4><div class="fbench">${line(bench) || '<small class="muted">vazio</small>'}</div>
        <h4>Fora da lista</h4><div class="fbench">${line(rest) || '<small class="muted">ninguém</small>'}</div></section></div>`;
  }

  marketHTML() {
    const m = this.mkt, c = this.st.club;
    const res = m.res ? (m.res.length ? `<div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Clube</th><th>Id</th><th>Geral</th><th>Pot</th><th>J</th><th>G</th><th>Valor</th><th>Pedem</th><th></th></tr></thead><tbody>
      ${m.res.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn"><b>${esc(p.n)}</b>${p.list ? ' <em class="tag sale">À venda</em>' : ''}${p.inj ? ' 🩹' : ''}</td><td><button class="flink" data-club="${p.cl}">${this.crest(p.cl)} ${esc(this.club(p.cl).short)}</button></td>
        <td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td class="${p.scout ? 'gold' : 'muted'}" title="${p.scout ? esc(p.scout) : 'estimativa: mande um olheiro'}">${p.scout ? '🔭 ' : ''}${p.pot}</td><td>${p.apps}</td><td>${p.g}</td><td>${eur(p.val)}</td><td>${p.ask ? eur(p.ask) : '<small class="muted">técnico</small>'}</td>
        <td><button class="btn btn-primary btn-sm" data-bid="${p.id}" data-ask="${p.ask || p.val}" data-n="${esc(p.n)}">Proposta</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Ninguém encontrado com esses filtros.</p>') : '<p class="muted">Escolha os filtros e toque em 🔎 Buscar. Dica: toque no escudo de um clube na tabela para ver o elenco inteiro dele.</p>';
    return `<div class="fcard"><h4>🛒 Mercado de transferências <small class="muted">· seu caixa: ${eur(c.cash)} · elenco ${c.squad.length}/34</small></h4>
      <div class="fm-f"><input class="input" id="fm-q" placeholder="Nome do jogador ou clube" value="${esc(m.q)}">
        <div class="fchips">${[['', 'Todos'], ['GOL', 'Goleiros'], ['DEF', 'Defensores'], ['MEI', 'Meias'], ['ATA', 'Atacantes']].map(([k, n]) => `<button class="fchip ${m.pos === k ? 'sel' : ''}" data-mpos="${k}">${n}</button>`).join('')}</div>
        <div class="fchips">${[['', 'Todos'], ['pl', '🏴 Premier'], ['sa', '🇮🇹 Serie A'], ['eu', '🌍 Resto da Europa']].map(([k, n]) => `<button class="fchip ${m.lg === k ? 'sel' : ''}" data-mlg="${k}">${n}</button>`).join('')}
          <select id="fm-max" class="input sm">${[[0, 'Qualquer preço'], [5e6, 'até €5 mi'], [15e6, 'até €15 mi'], [30e6, 'até €30 mi'], [60e6, 'até €60 mi'], [c.cash, 'até o meu caixa']].map(([v, n]) => `<option value="${v}" ${m.max === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <select id="fm-age" class="input sm">${[[99, 'Qualquer idade'], [21, 'até 21 anos'], [24, 'até 24'], [28, 'até 28']].map(([v, n]) => `<option value="${v}" ${(m.age || 99) === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <button class="fchip ${m.list ? 'sel' : ''}" data-a="mlist">🏷️ Só à venda</button>
          <button class="btn btn-primary btn-sm" data-a="search">${m.busy ? '…' : '🔎 Buscar'}</button></div></div>
      ${res}</div>
      <div class="fcard fscouts"><h4>🔭 Olheiros</h4><p class="muted">Mande um olheiro observar um jogador (€150 mil, até 4 por vez) e descubra o potencial de verdade na próxima rodada. Ou mande a equipe viajar (€600 mil) atrás das 6 maiores joias até 21 anos de uma região.</p>
        <div class="fchips">${[['pl', '🏴 Inglaterra'], ['sa', '🇮🇹 Itália'], ['eu', '🌍 Resto da Europa']].map(([k, n]) => `<button class="fchip" data-a="trip" data-v="${k}" ${c.scout && c.scout.trip ? 'disabled' : ''}>✈️ ${n}</button>`).join('')}</div>
        ${c.scout ? `${c.scout.trip ? `<p>✈️ Equipe viajando ${{ pl: 'pela Inglaterra', sa: 'pela Itália', eu: 'pelo resto da Europa' }[c.scout.trip.reg]}: volta na próxima rodada.</p>` : ''}
          ${c.scout.pend.length ? `<p>👀 Observando: ${c.scout.pend.map(x => esc(x.n)).join(', ')}.</p>` : ''}
          ${c.scout.found.length ? `<h4>💎 Joias encontradas</h4><div class="ftw"><table class="ftab"><tbody>${c.scout.found.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn"><b>${esc(p.n)}</b><br><small class="muted">${esc(p.note)}</small></td><td>${this.crest(p.cl)} ${esc(this.club(p.cl).short)}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td>pot <b class="${p.pot >= 85 ? 'gold' : ''}">${p.pot}</b></td><td>${eur(p.val)}</td><td><button class="btn btn-ghost btn-sm" data-club="${p.cl}">Ver clube</button></td></tr>`).join('')}</tbody></table></div>` : ''}
          <small class="muted">${c.scout.nrep} relatório${c.scout.nrep === 1 ? '' : 's'} pronto${c.scout.nrep === 1 ? '' : 's'}: o potencial exato aparece no mercado com 🔭.</small>` : ''}</div>
      ${this.st.offers.some(o => o.mine) ? `<div class="fcard"><h4>Suas propostas para os outros técnicos</h4>${this.st.offers.filter(o => o.mine).map(o => this.myOfferRow(o)).join('')}</div>` : ''}`;
  }

  async search() {
    const m = this.mkt; m.busy = true; this.render();
    const r = await this.q('market', { pos: m.pos, lg: m.lg, q: m.q, max: m.max, age: m.age, list: m.list });
    m.busy = false; m.res = r.list || []; if (r.error) this.app.toast(r.error, true);
    this.render();
  }

  // antes da proposta: compara o reforço com o seu titular da posição

  bid(pid, ask) {
    const p = (this.mkt.res || []).find(x => x.id === pid) || (this.clubSquad || []).find(x => x.id === pid);
    if (!p) return;
    const c = this.st.club, mine = c.squad.filter(x => x.pos === p.pos).sort((a, b) => (c.xi.includes(b.id) - c.xi.includes(a.id)) || b.ovr - a.ovr)[0];
    this.bidFee = Math.round(ask / 1e5) * 1e5; this.bidP = p; this.bidAsk = ask; this.bidSwap = ''; this.bidSell = 0;
    const col = (x, lab) => `<div class="fcmp-c"><small>${lab}</small><b>${esc(x.n)}</b><span>${x.age} anos · ${this.crest(x.cl || c.id)} · ${eur(x.val)}</span><div class="fcmp-o"><span class="fovr big ${ovrCls(x.ovr)}">${x.ovr}</span>${x.pot != null ? `<small>pot. ${x.pot}</small>` : ''}</div></div>`;
    this.modal(`<h3>🛒 Proposta por ${esc(p.n)}</h3>
      <div class="fcmp">${col(p, 'Reforço')}${mine ? col(mine, c.xi.includes(mine.id) ? 'Seu titular' : 'Seu melhor ' + p.pos) : '<div class="fcmp-c"><small>Você não tem ninguém nessa posição</small></div>'}</div>
      ${this.atBars(p, mine)}
      ${mine ? `<p class="muted fcmp-tip">${p.ovr > mine.ovr ? `⬆️ Ele é ${p.ovr - mine.ovr} pontos melhor que ${esc(mine.n)}.` : p.ovr < mine.ovr ? `⬇️ ${esc(mine.n)} é melhor hoje.` : 'Mesmo nível do seu titular.'}${p.pot && typeof p.pot === 'string' ? ` Potencial do olheiro: ${p.pot}.` : ''}</p>` : ''}
      ${p.scout ? `<p class="fscout">🔭 Relatório: <b>${esc(p.scout)}</b> (potencial ${p.pot})</p>` : `<p class="muted">Potencial pelo olho: ${esc(String(p.pot))}. <button class="btn btn-ghost btn-sm" data-scout="${p.id}">🔭 Mandar olheiro (€150 mil)</button></p>`}
      <div class="fbid"><small>Pedem ${p.ask ? eur(p.ask) : '(outro técnico decide)'} · seu caixa ${eur(c.cash)}</small>
        <div class="fstep"><button class="btn btn-ghost btn-sm" data-bf="-1000000">−1 mi</button><button class="btn btn-ghost btn-sm" data-bf="-100000">−100 mil</button><b id="fbid-v">${eur(this.bidFee)}</b><button class="btn btn-ghost btn-sm" data-bf="100000">+100 mil</button><button class="btn btn-ghost btn-sm" data-bf="1000000">+1 mi</button></div>
        <div class="fbid-x"><label>🔁 Jogador na troca <select id="fbid-swap" class="input sm"><option value="">ninguém</option>${c.squad.filter(x => x.pos === p.pos || x.ovr >= p.ovr - 10).sort((a, b) => b.ovr - a.ovr).map(x => `<option value="${x.id}" ${this.bidSwap === x.id ? 'selected' : ''}>${esc(x.n)} · ${x.pos} ${x.ovr} · ${eur(x.val)}</option>`).join('')}</select></label>
          <label>📈 Revenda <span class="fchips inl">${[0, 10, 20].map(v => `<button class="fchip sm ${(this.bidSell || 0) === v ? 'sel' : ''}" data-sell="${v}">${v ? v + '%' : 'sem'}</button>`).join('')}</span></label>
          <small class="muted">Oferecer % da próxima venda deixa o preço mais baixo. Na troca, o clube vendedor só aceita alguém do nível do time dele.</small></div>
        <div id="fbid-msg"></div></div>
      <div class="fm-btns"><button class="btn btn-primary" data-a="bidgo">✍️ Enviar proposta</button><button class="btn btn-ghost" data-close>Cancelar</button></div>`, true);
  }

  async clubModal(id) {
    const r = await this.q('club', { id }); if (r.error) return this.app.toast(r.error, true);
    this.clubSquad = r.squad.map(p => ({ ...p, cl: id })); const c = r.club, mine = this.st.club && this.st.club.id === id;
    this.modal(`<h3>${this.crest(id, true)} ${esc(c.name)}</h3><p class="muted">${LG[c.lg].name} · ${c.pos}º · ${esc(c.std)} (${c.cap.toLocaleString('pt-BR')}) · ${c.form}${c.mgrName ? ` · 🧑‍💼 ${esc(c.mgrName)}` : ''}${c.cash != null ? ` · caixa ${eur(c.cash)}` : ''}</p>
      <div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Id</th><th>Geral</th><th>Pot</th><th>J</th><th>G</th><th>Valor</th><th></th></tr></thead><tbody>
      ${r.squad.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn">${p.xi ? '<i class="fx-t">T</i>' : ''}<b>${esc(p.n)}</b>${p.inj ? ' 🩹' : ''}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td class="muted">${p.pot}</td><td>${p.apps}</td><td>${p.g}</td><td>${eur(p.val)}</td>
        <td>${mine ? '' : `<button class="btn btn-primary btn-sm" data-bid="${p.id}" data-ask="${p.ask || p.val}" data-n="${esc(p.n)}">Proposta</button>`}</td></tr>`).join('')}</tbody></table></div>
      <div class="fm-btns"><button class="btn btn-ghost" data-logo="${id}">🖼️ Escudo deste clube</button><button class="btn btn-ghost" data-close>Fechar</button></div><input type="file" id="flg-file" accept="image/png,image/jpeg,image/webp" hidden>`, true);
  }

  // ---------------------------------------------------------------- base

  youthHTML() {
    const c = this.st.club;
    const cost = [0, 0, 6e6, 12e6, 22e6, 40e6][c.acad + 1];
    return `<div class="fcard"><h4>🌱 Categoria de base · nível ${c.acad}/5</h4>
      <p class="muted">Todo começo de temporada chegam garotos novos (mais e melhores com a base em nível alto). A partir dos 16 anos dá para subir para o profissional; a partir dos 17, emprestar para um clube menor até o fim da temporada (joga mais e volta melhor).</p>
      ${c.acad < 5 ? `<button class="btn btn-ghost btn-sm" data-a="upgrade" data-v="acad">⬆️ Melhorar a base para o nível ${c.acad + 1} (${eur(cost)})</button>` : '<p>✅ Base no nível máximo.</p>'}
      ${c.youth.length ? `<div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Idade</th><th>Geral</th><th>Potencial</th><th></th></tr></thead><tbody>
        ${c.youth.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn"><b>${esc(p.n)}</b>${p.pot >= 85 ? ' <em class="tag gem">💎 Joia</em>' : ''}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td><b class="${p.pot >= 85 ? 'gold' : ''}">${p.pot}</b></td>
          <td><button class="btn btn-primary btn-sm" data-a="promote" data-p="${p.id}" ${p.age < 16 ? 'disabled title="Só com 16 anos"' : ''}>⬆️ Subir</button>${p.age >= 17 ? `<button class="btn btn-ghost btn-sm" data-a="loan" data-p="${p.id}">🔄 Emprestar</button>` : ''}<button class="btn btn-ghost btn-sm" data-a="release" data-p="${p.id}">Dispensar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum garoto na base agora. Os próximos chegam na virada da temporada.</p>'}</div>
      ${c.loans.length ? `<div class="fcard"><h4>🔄 Emprestados (voltam no fim da temporada)</h4><div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Onde</th><th>Id</th><th>Geral</th><th>Pot</th><th>J</th><th>G</th><th>Nota</th></tr></thead><tbody>
        ${c.loans.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn"><b>${esc(p.n)}</b></td><td>${this.crest(p.on)} ${esc(this.club(p.on).short)}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td>${p.pot}</td><td>${p.apps}</td><td>${p.g}</td><td>${p.rt ? p.rt.toFixed(1) : '–'}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  }

  stadiumHTML() {
    const c = this.st.club, L = c.fin.last, S = c.fin.season;
    const tcost = [0, 0, 6e6, 12e6, 22e6, 40e6][c.train + 1];
    return `<div class="fc-grid">
      <section class="fcard"><h4>🏟️ ${esc(c.std)}</h4><div class="fc-big">${c.cap.toLocaleString('pt-BR')} <small>lugares</small></div>
        ${c.build ? `<p>🏗️ Obra em andamento: +${c.build.seats.toLocaleString('pt-BR')} lugares, faltam ${c.build.left} rodadas.</p>` : `<div class="fm-btns">${[[2000, 5e6, 4], [5000, 14e6, 8], [10000, 32e6, 14]].map(([n, v, r]) => `<button class="btn btn-ghost btn-sm" data-a="build" data-v="${n}">+${n.toLocaleString('pt-BR')} · ${eur(v)} · ${r} rod.</button>`).join('')}</div>`}
        <h4>🎟️ Preço do ingresso</h4><div class="fstep"><button class="btn btn-ghost btn-sm" data-tk="-5">−5</button><b>€${c.ticket}</b><button class="btn btn-ghost btn-sm" data-tk="5">+5</button></div>
        <p class="muted">Ingresso caro enche menos o estádio. Vitórias e reputação trazem mais torcida.${L && L.pub ? ` Último jogo em casa: ${L.pub.toLocaleString('pt-BR')} (${Math.round(L.pub / c.cap * 100)}%).` : ''}</p></section>
      <section class="fcard"><h4>🏋️ Centro de treinamento · nível ${c.train}/5</h4><p class="muted">Recupera o físico mais rápido e faz os jovens evoluírem mais.</p>
        ${c.train < 5 ? `<button class="btn btn-ghost btn-sm" data-a="upgrade" data-v="train">⬆️ Nível ${c.train + 1} (${eur(tcost)})</button>` : '<p>✅ Nível máximo.</p>'}
        <h4>🌱 Base · nível ${c.acad}/5</h4><button class="btn btn-ghost btn-sm" data-tab="youth">Ver a base</button></section>
      <section class="fcard"><h4>💶 Última rodada</h4>${L ? `<table class="ffin"><tr><td>🎟️ Bilheteria</td><td>${eur(L.bil)}</td></tr><tr><td>📺 TV</td><td>${eur(L.tv)}</td></tr><tr><td>🤝 Patrocínio</td><td>${eur(L.pat)}</td></tr><tr><td>👕 Salários</td><td class="neg">−${eur(L.sal)}</td></tr><tr><td>🔧 Manutenção e staff</td><td class="neg">−${eur(L.man)}</td></tr><tr class="tot"><td>Saldo</td><td class="${L.net < 0 ? 'neg' : 'pos'}">${eur(L.net)}</td></tr></table>` : '<p class="muted">Depois da primeira rodada aparece aqui.</p>'}
        <h4>Na temporada</h4><p>Entrou ${eur(S.in)} · saiu ${eur(S.out)}</p><p class="muted">No fim da temporada tem prêmio pela posição na tabela.</p></section></div>`;
  }

  // ---------------------------------------------------------------- tabela, artilharia, histórico

  tableHTML() {
    const s = this.st, lg = this.lg, my = s.club && s.club.id;
    const mg = new Map(s.mgrs.map(m => [m.club, m.name]));
    const sub = `<div class="fchips">${['pl', 'sa'].map(k => `<button class="fchip ${lg === k ? 'sel' : ''}" data-lg="${k}">${LG[k].flag} ${LG[k].name}</button>`).join('')}<span class="sp"></span>
      ${[['tab', 'Classificação'], ['art', '⚽ Artilharia'], ['hist', '🏆 Campeões'], ['gal', '🎖️ Galeria']].map(([k, n]) => `<button class="fchip ${this.tsub === k ? 'sel' : ''}" data-tsub="${k}">${n}</button>`).join('')}</div>`;
    if (this.tsub === 'art') {
      const d = this.extra['art' + lg];
      if (!d) { this.q('scorers', { lg }).then(r => { this.extra['art' + lg] = r; this.render(); }); return `<div class="fcard">${sub}<p class="muted">carregando…</p></div>`; }
      const L = (arr, f, lab) => `<div class="fcard"><h4>${lab}</h4><table class="ftab sm"><tbody>${arr.map((p, k) => `<tr><td>${k + 1}</td><td>${this.crest(p.cl)}</td><td class="fpn"><b>${esc(p.n)}</b></td><td><b>${f(p)}</b></td></tr>`).join('') || '<tr><td class="muted">Ainda ninguém.</td></tr>'}</tbody></table></div>`;
      return `<div class="fcard">${sub}<button class="btn btn-ghost btn-sm" data-a="reload">↻ Atualizar</button></div><div class="fc-grid">${L(d.goals, p => p.g + ' gols', '⚽ Gols')}${L(d.assists, p => p.a + ' assist.', '🅰️ Assistências')}${L(d.rating, p => p.rt.toFixed(2), '⭐ Melhores notas')}</div>`;
    }
    if (this.tsub === 'hist') {
      const d = this.extra.hist;
      if (!d) { this.q('hist').then(r => { this.extra.hist = r; this.render(); }); return `<div class="fcard">${sub}<p class="muted">carregando…</p></div>`; }
      return `<div class="fcard">${sub}${d.hist.length ? d.hist.map(h => `<div class="fh-row"><b>${h.season}/${String(h.season + 1).slice(2)}</b>${['pl', 'sa'].map(k => `<span>${LG[k].flag} 🏆 <b>${esc(h.lgs[k].champ)}</b>${h.lgs[k].aw ? `<small>⭐ craque ${esc(h.lgs[k].aw.craque ? h.lgs[k].aw.craque.n + ' (' + h.lgs[k].aw.craque.cl + ')' : '–')} · ⚽ artilheiro ${esc(h.lgs[k].aw.art ? h.lgs[k].aw.art.n + ' (' + h.lgs[k].aw.art.v + ')' : '–')} · 🌱 revelação ${esc(h.lgs[k].aw.rev ? h.lgs[k].aw.rev.n + ' (' + h.lgs[k].aw.rev.cl + ')' : '–')}</small>` : h.lgs[k].top ? ` · artilheiro ${esc(h.lgs[k].top.n)} (${h.lgs[k].top.g})` : ''}</span>`).join('')}</div>`).join('') : '<p class="muted">A primeira temporada ainda não terminou.</p>'}</div>`;
    }
    if (this.tsub === 'gal') {
      return `<div class="fcard">${sub}${s.gal.length ? s.gal.map(m => `<div class="fgal"><b>🧑‍💼 ${esc(m.name)}</b><small>${m.club ? `Hoje no ${esc(this.club(m.club).name)}` : 'Sem clube'} · ${m.hist.filter(h => !h.fired).length} temporada(s)</small>
        <div class="pf-fut-t">${m.titles.filter(t => !t.minor).map(t => `<span class="big">${esc(t.t)} ${t.s}/${String(t.s + 1).slice(2)}<i>${esc(this.club(t.cl).short)}</i></span>`).join('')}${m.titles.filter(t => t.minor).map(t => `<span>${esc(t.t)} · ${t.s}</span>`).join('')}${m.titles.length ? '' : '<small class="muted">Nenhum troféu ainda.</small>'}</div>
        ${m.hist.length ? `<small class="muted">${m.hist.map(h => `${h.s}: ${esc(this.club(h.cl).short)} ${h.fired ? '🚪 demitido' : `${h.pos}º ${h.met ? '🎯' : ''}`}`).join(' · ')}</small>` : ''}</div>`).join('') : '<p class="muted">A galeria enche no fim de cada temporada: títulos, prêmios dos seus jogadores e metas cumpridas. Aparece também no seu perfil do site.</p>'}</div>`;
    }
    const rows = s.tables[lg];
    const zone = k => lg === 'pl' ? (k < 4 ? 'ucl' : k < 6 ? 'uel' : k >= 17 ? 'rel' : '') : (k < 4 ? 'ucl' : k < 6 ? 'uel' : k >= 17 ? 'rel' : '');
    return `<div class="fcard">${sub}<div class="ftw"><table class="ftab fstand"><thead><tr><th>#</th><th></th><th>Clube</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th><th>Pts</th><th>Últimos</th></tr></thead><tbody>
      ${rows.map(([id, P, W, D, L, GF, GA, Pts, form], k) => `<tr class="${id === my ? 'me' : ''} ${mg.has(id) ? 'hum' : ''} ${s.club && s.club.goal && s.club.lg === lg && k + 1 === s.club.goal.pos ? 'goalline' : ''}"><td><i class="zn ${zone(k)}">${k + 1}</i></td><td>${this.crest(id)}</td><td class="fpn"><button class="flink" data-club="${id}"><b>${this.cn(id)}</b></button>${mg.has(id) ? ` <em class="tag mgr">🧑‍💼 ${esc(mg.get(id))}</em>` : ''}</td>
        <td>${P}</td><td>${W}</td><td>${D}</td><td>${L}</td><td>${GF}</td><td>${GA}</td><td>${GF - GA}</td><td><b>${Pts}</b></td><td class="frm">${[...form].map(x => `<i class="${x === 'V' ? 'v' : x === 'D' ? 'd' : 'e'}"></i>`).join('')}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted fleg"><i class="zn ucl"></i> Top 4 · <i class="zn uel"></i> 5º e 6º · <i class="zn rel"></i> zona da degola (só para orgulho: não tem rebaixamento)${s.club && s.club.lg === lg ? ` · <b class="gold">— meta da sua diretoria: ${esc(s.club.goal.t.toLowerCase())}</b>` : ''}</p></div>`;
  }

  // ---------------------------------------------------------------- calendário

  // ---------------------------------------------------------------- copas europeias

  cupsHTML() {
    const s = this.st, C = s.cups, my = s.club && s.club.id;
    if (!C) return '<div class="fcard"><h4>🏆 Copas europeias</h4><p class="muted">As copas começam na próxima temporada (esta carreira já tinha passado da 4ª rodada quando elas chegaram). Top 4 de cada liga vão à Champions, 5º e 6º à Europa League, junto com 20 gigantes convidados da Europa.</p></div>';
    const D = s.dom, myLc = s.club && s.club.lg === 'pl' ? 'lc' : 'ci';
    const k = this.cupK || (C.ucl.mine ? 'ucl' : C.uel.mine ? 'uel' : myLc);
    const chips = `${['ucl', 'uel'].map(x => `<button class="fchip ${k === x ? 'sel' : ''}" data-cupk="${x}">${C[x].ico} ${C[x].name}${C[x].mine ? ' · você' : ''}</button>`).join('')}${D ? ['lc', 'ci'].map(x => `<button class="fchip ${k === x ? 'sel' : ''}" data-cupk="${x}">🏆 ${D[x].name}${D[x].mine ? ' · você' : ''}</button>`).join('') : ''}`;
    if (k === 'lc' || k === 'ci') return this.domHTML(k, chips);
    const cup = C[k], sub = this.cupSub || 'grupos';
    const head = `<div class="fchips">${chips}<span class="sp"></span>
      ${[['grupos', 'Grupos'], ['mata', 'Mata-mata'], ['art', '⚽ Artilharia'], ['hist', '🏆 Campeões']].map(([x, n]) => `<button class="fchip ${sub === x ? 'sel' : ''}" data-cupsub="${x}">${n}</button>`).join('')}</div>
      <p class="muted fcup-st">${C.day < 11 ? `Próximo: <b>${esc(C.stages[C.day])}</b> depois da rodada ${C.days[C.day]} da liga.` : `Temporada europeia encerrada.${cup.champ ? ` Campeão: <b>${this.cn(cup.champ)}</b>` : ''}`} · Top 4 de cada liga vão à Champions, 5º e 6º à Europa League.</p>`;
    const row = (id, t, k2) => `<tr class="${id === my ? 'me' : ''} ${k2 < 2 ? 'q' : ''}"><td>${k2 + 1}</td><td class="fpn"><button class="flink" data-club="${id}">${this.crest(id)} <b>${this.cn(id)}</b></button></td><td>${t[0]}</td><td>${t[1]}</td><td>${t[2]}</td><td>${t[3]}</td><td>${t[4] - t[5]}</td><td><b>${t[6]}</b></td></tr>`;
    let body = '';
    if (sub === 'grupos') {
      body = `<div class="fcup-g">${cup.groups.map((g, gi) => `<div class="fcard fcup-gr ${k}"><h4>Grupo ${'ABCD'[gi]}</h4><table class="ftab sm"><thead><tr><th>#</th><th>Clube</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th><th>Pts</th></tr></thead><tbody>${g.map((r, k2) => row(r[0], r.slice(1), k2)).join('')}</tbody></table>
        <div class="fcup-res">${cup.gfix.map((day, d) => { const games = day.filter(x => x[2] === gi), res = cup.res[d] || []; return `<small>${d + 1}ª</small>${games.map(([h, a]) => { const x = res.find(y => y[0] === h && y[1] === a); return `<span class="${h === my || a === my ? 'me' : ''}">${esc(this.club(h).short)} ${x ? `<b>${x[2]}-${x[3]}</b>` : '×'} ${esc(this.club(a).short)}</span>`; }).join('')}`; }).join('<br>')}</div></div>`).join('')}</div>`;
    } else if (sub === 'mata') {
      const tie = (t, lab) => { if (!t) return `<div class="fko-t empty"><small>${lab}</small><span>a definir</span></div>`;
        const leg = t.legs.map(l => `${l[0]}-${l[1]}`).join(' · '), win = t.win;
        return `<div class="fko-t ${t.a === my || t.b === my ? 'me' : ''}"><small>${lab}</small>${[t.a, t.b].map((id, i) => `<div class="fko-r ${win === id ? 'w' : win ? 'l' : ''}">${this.crest(id)}<span>${esc(this.club(id).name)}</span><b>${t.agg ? t.agg[i] : t.legs.reduce((s2, l) => s2 + l[i], 0)}${t.pen ? `<small> (${t.pen[i]})</small>` : ''}</b></div>`).join('')}${leg ? `<em>${t.legs.length > 1 ? 'ida e volta: ' : ''}${leg}${t.pen ? ' · pênaltis' : ''}</em>` : ''}</div>`; };
      body = `<div class="fko"><div><h5>Quartas</h5>${[0, 1, 2, 3].map(i => tie(cup.qf[i], `Q${i + 1}`)).join('')}</div><div><h5>Semifinal</h5>${[0, 1].map(i => tie(cup.sf[i], `S${i + 1}`)).join('')}</div>
        <div><h5>Final</h5>${tie(cup.f, 'jogo único, campo neutro')}${cup.champ ? `<div class="fko-champ">${C[k].ico} <b>${this.cn(cup.champ)}</b><small>campeão</small></div>` : ''}</div></div>`;
    } else if (sub === 'art') {
      const d = this.extra['cupart' + k];
      if (!d) { this.q('cupscorers', { cup: k }).then(r => { this.extra['cupart' + k] = r; this.render(); }); body = '<p class="muted">carregando…</p>'; }
      else body = `<table class="ftab sm"><tbody>${d.goals.map((p, i) => `<tr><td>${i + 1}</td><td>${this.crest(p.cl)}</td><td class="fpn"><b>${esc(p.n)}</b></td><td><b>${p.g} gols</b></td><td class="muted">${p.a} assist.</td></tr>`).join('') || '<tr><td class="muted">Ninguém marcou ainda.</td></tr>'}</tbody></table>`;
    } else {
      const d = this.extra.cuphist;
      if (!d) { this.q('cuphist').then(r => { this.extra.cuphist = r; this.render(); }); body = '<p class="muted">carregando…</p>'; }
      else body = d.hist.length ? d.hist.map(h => `<div class="fh-row"><b>${h.season}/${String(h.season + 1).slice(2)}</b>${['ucl', 'uel'].map(x => `<span>${C[x].ico} ${C[x].name}: <b>${h[x] ? this.cn(h[x]) : '–'}</b>${h[x + 'F'] && h[x + 'F'].agg ? ` · final ${h[x + 'F'].agg.join(' x ')}${h[x + 'F'].pen ? ' (pên.)' : ''}` : ''}${h[x + 'Top'] ? ` · artilheiro ${esc(h[x + 'Top'].n)} (${h[x + 'Top'].g})` : ''}</span>`).join('')}</div>`).join('') : '<p class="muted">As primeiras finais ainda não aconteceram.</p>';
    }
    return `<div class="fcard fcup ${k}">${head}</div>${body}`;
  }
  // copa nacional: mata-mata de 20 clubes (os 8 últimos jogam a 1ª fase), semi em ida e volta e final em campo neutro

  domHTML(k, chips) {
    const s = this.st, D = s.dom, cup = D[k], my = s.club && s.club.id, sub = this.domSub || 'chave';
    const tie = (t, lab) => { if (!t) return `<div class="fko-t empty"><small>${lab}</small><span>a definir</span></div>`;
      const win = t.win, leg = t.legs.map(l => `${l[0]}-${l[1]}`).join(' · ');
      return `<div class="fko-t ${t.a === my || t.b === my ? 'me' : ''}"><small>${lab}</small>${[t.a, t.b].map((id, i) => `<div class="fko-r ${win === id ? 'w' : win ? 'l' : ''}">${this.crest(id)}<span>${esc(this.club(id).name)}</span><b>${t.legs.length ? (t.agg ? t.agg[i] : t.legs.reduce((s2, l) => s2 + l[i], 0)) : ''}${t.pen ? `<small> (${t.pen[i]})</small>` : ''}</b></div>`).join('')}${t.legs.length > 1 || t.pen ? `<em>${t.legs.length > 1 ? 'ida e volta: ' + leg : ''}${t.pen ? ' pênaltis' : ''}</em>` : ''}</div>`; };
    const col = (ri, title, n) => `<div><h5>${title}</h5>${Array.from({ length: n }, (_, i) => tie(cup.rounds[ri] && cup.rounds[ri][i], `${title} ${i + 1}`)).join('')}</div>`;
    let body;
    if (sub === 'art') {
      const d = this.extra['domart' + k];
      if (!d) { this.q('domscorers', { lg: cup.lg }).then(r => { this.extra['domart' + k] = r; this.render(); }); body = '<p class="muted">carregando…</p>'; }
      else body = `<table class="ftab sm"><tbody>${d.goals.map((p, i) => `<tr><td>${i + 1}</td><td>${this.crest(p.cl)}</td><td class="fpn"><b>${esc(p.n)}</b></td><td><b>${p.g} gols</b></td></tr>`).join('') || '<tr><td class="muted">Ninguém marcou ainda.</td></tr>'}</tbody></table>`;
    } else if (sub === 'hist') {
      const d = this.extra.cuphist;
      if (!d) { this.q('cuphist').then(r => { this.extra.cuphist = r; this.render(); }); body = '<p class="muted">carregando…</p>'; }
      else body = (d.dom || []).length ? d.dom.map(h => `<div class="fh-row"><b>${h.season}/${String(h.season + 1).slice(2)}</b><span>🏆 ${D.lc.name}: <b>${h.pl ? this.cn(h.pl) : '–'}</b></span><span>🏆 ${D.ci.name}: <b>${h.sa ? this.cn(h.sa) : '–'}</b></span></div>`).join('') : '<p class="muted">As primeiras finais ainda não aconteceram.</p>';
    } else body = `<div class="fko dom">${col(0, '1ª fase', 4)}${col(1, 'Oitavas', 8)}${col(2, 'Quartas', 4)}${col(3, 'Semi', 2)}<div><h5>Final ${esc(cup.venue)}</h5>${tie(cup.rounds[4] && cup.rounds[4][0], 'jogo único')}${cup.champ ? `<div class="fko-champ">🏆 <b>${this.cn(cup.champ)}</b><small>campeão</small></div>` : ''}</div></div>
      <p class="muted">Entram direto nas oitavas: ${cup.seeded.map(id => esc(this.club(id).short)).join(', ')}.</p>`;
    return `<div class="fcard fcup ${k}"><div class="fchips">${chips}<span class="sp"></span>${[['chave', 'Chaveamento'], ['art', '⚽ Artilharia'], ['hist', '🏆 Campeões']].map(([x, n]) => `<button class="fchip ${sub === x ? 'sel' : ''}" data-domsub="${x}">${n}</button>`).join('')}</div>
      <p class="muted fcup-st">${D.day < 6 ? `Próximo: <b>${esc(D.stages[D.day])}</b> depois da rodada ${D.days[D.day]} da liga.` : 'Copas nacionais encerradas.'} O campeão ganha vaga na Europa League.</p></div>${body}`;
  }

  calHTML() {
    const s = this.st, c = s.club;
    const r = this.calR == null ? Math.max(0, Math.min(s.rounds - 1, s.round - 1)) : this.calR, lg = this.lg;
    const key = `fx${lg}${r}${s.round}`, d = this.extra[key];
    if (!d) this.q('fixtures', { lg, r }).then(x => { this.extra[key] = x; this.render(); });
    return `<div class="fc-grid"><section class="fcard"><h4>📅 Jogos ${DO(c.id)} ${esc(c.name)}</h4><div class="fcal">${c.cal.map(([w, o, gf, ga], k) => `<div class="fcal-r ${k === s.round ? 'now' : ''}"><small>${k + 1}</small><span>${w === 'c' ? '🏠' : '✈️'}</span>${this.crest(o)}<b>${this.cn(o)}</b>${gf == null ? '' : `<em class="fr ${gf > ga ? 'v' : gf < ga ? 'd' : 'e'}">${gf}-${ga}</em>`}</div>`).join('')}</div></section>
      <section class="fcard"><h4>Rodada ${r + 1} <span class="fchips inl">${['pl', 'sa'].map(k => `<button class="fchip ${lg === k ? 'sel' : ''}" data-lg="${k}">${LG[k].short}</button>`).join('')}</span></h4>
        <div class="fstep"><button class="btn btn-ghost btn-sm" data-calr="${r - 1}" ${r <= 0 ? 'disabled' : ''}>‹</button><b>${r + 1}/${s.rounds}</b><button class="btn btn-ghost btn-sm" data-calr="${r + 1}" ${r >= s.rounds - 1 ? 'disabled' : ''}>›</button></div>
        ${d ? d.games.map(g => `<div class="fres"><span class="fr-h">${this.cn(g.h)} ${this.crest(g.h)}</span><b>${g.gh == null ? '×' : `${g.gh} - ${g.ga}`}</b><span class="fr-a">${this.crest(g.a)} ${this.cn(g.a)}</span>${g.goals.length ? `<small>${g.goals.map(([m, sd, n]) => `${sd === 'h' ? '⚽' : '⚽'} ${esc(n)} ${m}'`).join(' · ')}</small>` : ''}</div>`).join('') : '<p class="muted">carregando…</p>'}</section></div>`;
  }

  // ---------------------------------------------------------------- notícias e propostas

  newsHTML() {
    const s = this.st, offers = s.offers.filter(o => !o.mine), mine = s.offers.filter(o => o.mine);
    return `<div class="fc-grid">${offers.length ? `<section class="fcard fc-wide"><h4>📨 Propostas pelos seus jogadores</h4>${offers.map(o => this.offerRow(o)).join('')}<p class="muted">Propostas vencem em 2 rodadas (ou quando a janela fecha).</p></section>` : ''}
      ${mine.length ? `<section class="fcard fc-wide"><h4>📤 Suas propostas</h4>${mine.map(o => this.myOfferRow(o)).join('')}</section>` : ''}
      <section class="fcard fc-wide"><h4>📰 Jornal dos Crias</h4>${this.newsList(s.news)}</section></div>`;
  }

  renderLive() {
    const s = this.st, b = $('#fut-body');
    if (!b._live) { b._h = null; b._live = true; b.innerHTML = `<div class="fl-wrap"><div class="fl-main"><div id="fl-score"></div><div id="fl-half"></div><div class="fl-tog" id="fl-tog"></div><div id="fl-subs"></div><div class="fl-pitch" id="fl-pitch"><canvas id="fl-cv"></canvas><div class="fl-ev" id="fl-ev"></div></div><div class="fl-feed" id="fl-feed"></div></div><div class="fl-side" id="fl-side"></div></div>`; }
    const M = s.mine;
    const set = (id, h) => { const el = document.getElementById(id); if (el && el._h !== h) { el._h = h; el.innerHTML = h; } };
    if (M) {
      const H = this.club(M.h), A = this.club(M.a);
      set('fl-score', `${M.cup ? `<div class="fl-comp ${M.lg}">${LG[M.lg].flag} ${LG[M.lg].name} · ${esc(M.stage || '')}</div>` : ''}<div class="fl-sb"><span class="fl-t">${this.crest(M.h, true)}<b>${esc(H.name)}</b></span><span class="fl-g">${M.gh}<i>${M.done ? 'FIM' : s.phase === 'half' ? 'INT' : M.min + "'"}</i>${M.ga}</span><span class="fl-t r"><b>${esc(A.name)}</b>${this.crest(M.a, true)}</span></div>
        <div class="fl-stats"><span>Posse <b>${Math.round(M.st.ps[0] / Math.max(1, M.st.ps[0] + M.st.ps[1]) * 100)}%</b> × <b>${Math.round(M.st.ps[1] / Math.max(1, M.st.ps[0] + M.st.ps[1]) * 100)}%</b></span><span>Finalizações <b>${M.st.sh[0]}</b> × <b>${M.st.sh[1]}</b></span><span>No gol <b>${M.st.on[0]}</b> × <b>${M.st.on[1]}</b></span></div>`);
      set('fl-half', s.phase === 'half' && this.halfOpen !== false ? this.halfHTML(M) : '');
      set('fl-tog', `<button class="fchip ${this.view2d ? 'sel' : ''}" data-v2d="1">📺 2D</button><button class="fchip ${!this.view2d ? 'sel' : ''}" data-v2d="0">📝 Texto ao vivo</button>${!M.done ? `<button class="fchip" data-a="subs">🔄 Substituir (${M.subs[M.side]}/5)</button>` : ''}${s.phase === 'half' && this.halfOpen === false ? '<button class="fchip" data-a="halfopen">⏸ Painel do intervalo</button>' : ''}<span class="sp"></span>${STYLES.map(([k, n]) => `<button class="fchip sm ${s.club.tactic.style === k ? 'sel' : ''}" data-style="${k}" title="${n}">${n.split(' ')[0]}</button>`).join('')}`);
      $('#fl-pitch').hidden = !this.view2d;
      set('fl-feed', this.feedHTML(M, !this.view2d));
      set('fl-subs', this.subOpen && !M.done && s.phase !== 'half' ? this.subsHTML(M) : '');
      if (this.view2d) this.start2d(); else this.stop2d();
    } else {
      set('fl-score', s.live ? '<div class="fl-sb"><b>🌍 Seu time não joga hoje: acompanhe as copas</b></div>' : s.lastRes ? '<div class="fl-sb"><b>Rodada encerrada</b></div>' : ''); set('fl-tog', ''); set('fl-feed', ''); set('fl-subs', ''); set('fl-half', ''); $('#fl-pitch').hidden = true; this.stop2d();
    }
    const live = s.live, last = s.lastRes;
    const keys = live ? Object.keys(live) : last ? Object.keys(last.res) : [];
    const side = keys.map(lg => {
      const games = live ? live[lg] : last ? last.res[lg].map(([h, a, gh, ga]) => ({ h, a, gh, ga, done: true, ev: [] })) : [];
      return `<div class="fl-lg ${lg}"><h4>${LG[lg].flag} ${LG[lg].name}${s.cups && (lg === 'ucl' || lg === 'uel') ? ` · ${esc((live ? s.cups.stages[s.cups.day] : s.cups.stages[last.cup]) || '')}` : s.dom && (lg === 'lc' || lg === 'ci') ? ` · ${esc((live ? s.dom.stages[s.dom.day] : s.dom.stages[last.dom]) || '')}` : ''}</h4>${games.map(g => `<div class="fl-g1 ${s.club && (g.h === s.club.id || g.a === s.club.id) ? 'me' : ''}"><span class="h">${esc(this.club(g.h).short)} ${this.crest(g.h)}</span><b>${g.gh} - ${g.ga}</b><span>${this.crest(g.a)} ${esc(this.club(g.a).short)}</span>${g.ev.length ? `<small>${g.ev.slice(-4).map(e => `${e.t === 'gol' ? '⚽' : '🟥'} ${esc(e.n.split(' ').slice(-1)[0])} ${e.m}'`).join(' · ')}</small>` : ''}</div>`).join('')}</div>`;
    }).join('');
    set('fl-side', side);
  }

  feedHTML(M, full) {
    const H = this.club(M.h), A = this.club(M.a), tn = sd => esc(sd === 'h' ? H.short : A.short);
    const line = e => {
      if (e.t === 'lance') return e.k === 'pen' ? `<p class="pen"><b>${e.m}'</b> 🎯 <b>PÊNALTI para ${esc((e.s === 'h' ? H : A).name)}!</b>${e.f ? ` ${esc(e.f)} derruba na área.` : ''} ${esc(e.n)} vai para a cobrança…</p>`
        : e.k === 'falta' ? `<p><b>${e.m}'</b> ⚠️ Falta perigosa para ${tn(e.s)} na entrada da área. ${esc(e.n)} ajeita a bola…</p>`
        : `<p><b>${e.m}'</b> 🚩 Escanteio para ${tn(e.s)}. ${esc(e.n)} vai cobrar…</p>`;
      const how = e.k === 'pen' ? 'de pênalti' : e.k === 'falta' ? 'de falta' : e.k === 'esc' ? 'de cabeça, no escanteio' : '';
      if (e.t === 'gol') return `<p class="g ${e.s === M.side ? 'my' : ''}"><b>${e.m}'</b> ⚽ <b>GOOOL ${DO(e.s === 'h' ? M.h : M.a)} ${esc((e.s === 'h' ? H : A).name)}!</b> ${esc(e.n)}${how ? ' ' + how : ''}${e.as ? ` (${e.k === 'esc' ? 'cobrança' : 'passe'} de ${esc(e.as)})` : ''}</p>`;
      if (e.t === 'defesa') return e.k === 'pen' ? `<p class="pen"><b>${e.m}'</b> 🧤 <b>DEFENDEU O PÊNALTI!</b> O goleiro pega a cobrança de ${esc(e.n)}.</p>` : `<p><b>${e.m}'</b> 🧤 ${esc(e.n)} ${e.k === 'falta' ? 'bate a falta' : e.k === 'esc' ? 'cabeceia' : 'chuta'} e o goleiro defende.</p>`;
      if (e.t === 'fora') return `<p><b>${e.m}'</b> 💨 ${esc(e.n)} (${tn(e.s)}) ${e.k === 'pen' ? 'isola o pênalti!' : e.k === 'falta' ? 'bate a falta por cima.' : e.k === 'esc' ? 'cabeceia para fora.' : 'manda para fora.'}</p>`;
      if (e.t === 'trave') return `<p><b>${e.m}'</b> 🥅 NA TRAVE! ${esc(e.n)} (${tn(e.s)}) ${e.k === 'pen' ? 'acerta a trave no pênalti!' : e.k === 'falta' ? 'carimba a trave na cobrança de falta!' : 'quase marca.'}</p>`;
      if (e.t === 'amar') return `<p><b>${e.m}'</b> 🟨 Amarelo para ${esc(e.n)} (${tn(e.s)}).</p>`;
      if (e.t === 'verm') return `<p class="r"><b>${e.m}'</b> 🟥 ${e.two ? 'Segundo amarelo: ' : ''}${esc(e.n)} (${tn(e.s)}) expulso!</p>`;
      if (e.t === 'lesao') return `<p><b>${e.m}'</b> 🩹 ${esc(e.n)} (${tn(e.s)}) se machuca (${e.r} rodada${e.r > 1 ? 's' : ''} fora).</p>`;
      if (e.t === 'sub') return `<p class="s"><b>${e.m}'</b> 🔄 ${tn(e.s)}: entra ${esc(e.n)}, sai ${esc(e.o)}.</p>`;
      return '';
    };
    const ev = M.ev.slice().reverse().filter(e => full || ['gol', 'verm', 'sub', 'lesao'].includes(e.t) || (e.t === 'lance' && e.k === 'pen') || (e.k === 'pen' && e.t === 'defesa'));
    const team = (xi, sd) => `<div class="fl-xi"><h5>${this.crest(sd === 'h' ? M.h : M.a)} ${tn(sd)}</h5>${xi.filter(Boolean).map(p => `<span class="${p.off ? 'off' : ''}"><i class="fpos ${p.pos}">${p.pos[0]}</i>${esc(p.n.split(' ').slice(-1)[0])}${p.g ? ' ⚽'.repeat(p.g) : ''}${p.y ? ' 🟨' : ''}${p.off ? ' 🟥' : ''}<em>${p.rt.toFixed(1)}</em></span>`).join('')}</div>`;
    return `<div class="fl-lines">${ev.map(line).join('') || `<p class="muted">${M.min ? 'Jogo truncado no meio de campo…' : 'Bola rolando!'}</p>`}${M.min ? '' : ''}</div>${full ? `<div class="fl-xis">${team(M.hx, 'h')}${team(M.ax, 'a')}</div>` : ''}`;
  }

  subsHTML(M) {
    const xi = M.side === 'h' ? M.hx : M.ax, bench = M.side === 'h' ? M.hb : M.ab;
    return `<div class="fcard fl-subp"><h4>🔄 Substituição · ${M.subs[M.side]}/5 ${this.subOut ? '· agora escolha quem entra' : '· escolha quem sai'}</h4>
      <div class="fbench">${xi.filter(p => p && !p.off).map(p => `<button class="fbn ${this.subOut === p.id ? 'sel' : ''}" data-sout="${p.id}"><span class="fpos ${p.pos}">${p.pos}</span>${esc(p.n)}<small>${p.fit}% · ${p.rt.toFixed(1)}</small></button>`).join('')}</div>
      ${this.subOut ? `<h4>Entra:</h4><div class="fbench">${bench.filter(p => p && !M.used.includes(p.id)).map(p => `<button class="fbn" data-sin="${p.id}"><span class="fpos ${p.pos}">${p.pos}</span><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span>${esc(p.n)}</button>`).join('') || '<small class="muted">Ninguém disponível no banco.</small>'}</div>` : ''}
      <button class="btn btn-ghost btn-sm" data-a="subs">Fechar</button></div>`;
  }

  // campinho 2D: só o jogo do próprio cria

  start2d() { if (this.raf) return; const loop = () => { this.raf = requestAnimationFrame(loop); this.draw2d(); }; this.raf = requestAnimationFrame(loop); }

  stop2d() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }


  // ---------- campinho 2D ----------
  // A bola nunca anda sozinha: ou está no pé de alguém (conduzindo), ou viajando num passe/chute entre dois pontos certos.
  // O servidor manda, a cada minuto, quem tem a posse, até onde o ataque chegou e se teve finalização; aqui isso vira lances.

  draw2d() {
    const cv = document.getElementById('fl-cv'), M = this.st && this.st.mine; if (!cv || !M) { this.stop2d(); return; }
    const box = cv.parentElement, W = box.clientWidth, Hh = Math.round(W * (W < 520 ? 0.72 : 0.62)), dpr = Math.min(2, devicePixelRatio || 1);
    if (!W) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); cv.style.height = Hh + 'px'; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const now = performance.now(), key = M.h + M.a;
    if (!this.pit || this.pit.key !== key) this.pit = { key, ps: {}, ball: { x: 0.5, y: 0.5, z: 0 }, car: null, step: null, queue: [], lastMin: -1, minDt: 950, minAt: now, cele: null, crowd: [], last: now, flash: 0, side: 0 };
    const S = this.pit, dt = Math.min(0.05, (now - S.last) / 1000); S.last = now;
    window.__futPit = S;
    const [KH, KA] = kitsFor(M.h, M.a);
    const still = this.st.phase === 'half' || M.done;
    this.layout(M, now);
    if (M.min !== S.lastMin) {
      if (S.lastMin >= 0) S.minDt = Math.max(320, Math.min(2200, S.minDt * 0.6 + (now - S.minAt) * 0.4));
      S.minAt = now; S.lastMin = M.min;
      if (!still) this.planMinute(M, now);
    }
    if (still && !S.cele) { S.queue = []; if (!S.step || S.step.k !== 'rest') S.step = { k: 'rest', t0: now, t1: Infinity }; }
    else if (S.step && S.step.k === 'rest') { S.step = null; S.car = null; S.ball.x = 0.5; S.ball.y = 0.5; S.queue = [{ k: 'ko', side: 'a', dur: 400 }]; }
    this.simStep(M, now, dt);
    // ---- estádio, torcida e gramado
    const m = Math.round(W * 0.045), top = Math.round(Hh * 0.08), fw = W - 2 * m, fh = Hh - 2 * top, X = x => m + x * fw, Y = y => top + y * fh;
    g.fillStyle = '#16251c'; g.fillRect(0, 0, W, Hh);
    if (!S.crowd.length) for (let i = 0; i < 280; i++) { const t = i < 140; S.crowd.push([Math.random(), Math.random(), t, Math.random() < 0.72, Math.random() * 6]); }
    const party = S.cele && now < S.cele.until;
    for (const [cx, cy, t, home, ph] of S.crowd) {
      const k = home ? KH : KA, yy = t ? 3 + cy * (top - 8) : Hh - top + 4 + cy * (top - 8);
      const hop = party && (S.cele.side === 'h') === home ? Math.abs(Math.sin(now / 120 + ph)) * 3 : Math.sin(now / 900 + ph) * 0.4;
      g.fillStyle = ph > 3 ? k[0] : k[1]; g.globalAlpha = 0.8; g.fillRect(cx * W, yy - hop, 2.6, 2.6);
    }
    g.globalAlpha = 1;
    // placas de publicidade (da casa) entre a torcida e o campo
    const ads = ['MESA DOS CRIAS', 'DC DOS CRIAS', 'KART DOS CRIAS', 'MAGNATA', 'TRAÍRA', 'CORRE DA VIDA'];
    g.font = `800 ${Math.max(7, Math.round(top * 0.34))}px Outfit, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const yy of [top - Math.round(top * 0.42), Hh - top + 2]) for (let i = 0; i < 6; i++) {
      const bw = fw / 6, bx = m + i * bw, on = Math.floor(now / 4000 + i) % 2;
      g.fillStyle = on ? KH[0] : '#10141a'; g.fillRect(bx + 1, yy, bw - 2, Math.round(top * 0.4)); g.fillStyle = on ? (lum(KH[0]) > 150 ? '#111' : '#fff') : '#ffd76a';
      g.fillText(ads[(i + Math.floor(now / 8000)) % ads.length], bx + bw / 2, yy + Math.round(top * 0.2));
    }
    g.textBaseline = 'alphabetic';
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#2f8f46' : '#2a8340'; g.fillRect(X(i / 14), top, fw / 14 + 1, fh); }
    g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let j = 0; j < 6; j++) if (j % 2) g.fillRect(X(0), Y(j / 6), fw, fh / 6); g.globalAlpha = 1;
    const lgt = g.createRadialGradient(X(0.5), Y(0.4), fh * 0.1, X(0.5), Y(0.5), fw * 0.7); lgt.addColorStop(0, 'rgba(255,255,230,.08)'); lgt.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = lgt; g.fillRect(X(0), Y(0), fw, fh);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2;
    g.strokeRect(X(0), Y(0), fw, fh); g.beginPath(); g.moveTo(X(0.5), Y(0)); g.lineTo(X(0.5), Y(1)); g.stroke();
    g.beginPath(); g.arc(X(0.5), Y(0.5), fh * 0.15, 0, 7); g.stroke();
    for (const [cx, cy, a0] of [[0, 0, 0], [1, 0, Math.PI / 2], [1, 1, Math.PI], [0, 1, -Math.PI / 2]]) { g.beginPath(); g.arc(X(cx), Y(cy), 6, a0, a0 + Math.PI / 2); g.stroke(); }
    for (const s2 of [0, 1]) { g.beginPath(); g.arc(s2 ? X(0.89) : X(0.11), Y(0.5), fh * 0.15, s2 ? Math.PI * 0.62 : -Math.PI * 0.38, s2 ? Math.PI * 1.38 : Math.PI * 0.38); g.stroke(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(0.5), Y(0.5), 2, 0, 7); g.fill();
    for (const s2 of [0, 1]) {
      const bx = s2 ? X(1) - fw * 0.15 : X(0); g.strokeRect(bx, Y(0.2), fw * 0.15, fh * 0.6); g.strokeRect(s2 ? X(1) - fw * 0.055 : X(0), Y(0.36), fw * 0.055, fh * 0.28);
      g.beginPath(); g.arc(s2 ? X(0.89) : X(0.11), Y(0.5), 1.8, 0, 7); g.fill();
      const gx = s2 ? X(1) : X(0) - fw * 0.025; g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(gx, Y(0.44), fw * 0.025, fh * 0.12);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.6; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(gx, Y(0.44 + k * 0.03)); g.lineTo(gx + fw * 0.025, Y(0.44 + k * 0.03)); g.stroke(); }
      g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.strokeRect(gx, Y(0.44), fw * 0.025, fh * 0.12); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.8)'; g.fillStyle = '#fff';
    }
    const R = Math.max(5, W / 78), B = S.ball;
    // sombras e jogadores
    const list = Object.values(S.meta).sort((a, b) => S.ps[a.id].y - S.ps[b.id].y);
    for (const o of list) {
      const P = S.ps[o.id], k = o.sd === 'h' ? KH : KA, x = X(P.x), y = Y(P.y);
      const hop = party && S.cele.side === o.sd && o.li > 0 ? Math.abs(Math.sin(now / 140 + P.ph)) * 5 : Math.abs(Math.sin(P.ph)) * Math.min(1.6, Math.hypot(P.vx, P.vy) * 9);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x + 2, y + R * 0.8, R * 0.9, R * 0.35, 0, 0, 7); g.fill();
      if (o.off) g.globalAlpha = 0.3;
      this.shirt(g, x, y - hop, R, o.pos === 'GOL' ? (o.sd === 'h' ? ['#f2c200', '#111111', 's'] : ['#21c26b', '#111111', 's']) : k, { num: o.num, hair: o.hair });
      if (S.car === o.id) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y - hop, R + 3, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    }
    // bola com sombra e altura
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(X(B.x) + 2, Y(B.y) + 3, R * 0.5, R * 0.22, 0, 0, 7); g.fill();
    const br = R * 0.5 * (1 + B.z * 0.8), by = Y(B.y) - B.z * fh * 0.1;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(B.x), by, br, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#222'; g.beginPath(); g.arc(X(B.x), by, br * 0.35, 0, 7); g.fill();
    // nome de quem está com a bola
    const own = S.car && S.meta[S.car];
    if (own && !still) { const P = S.ps[own.id]; g.font = '600 12px Outfit, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillText(own.n.split(' ').slice(-1)[0], X(P.x), Y(P.y) - R - 6); g.shadowBlur = 0; }
    if (S.flash > now) { g.fillStyle = `rgba(255,240,180,${(S.flash - now) / 900 * 0.35})`; g.fillRect(0, 0, W, Hh); }
    const lastEv = M.ev[M.ev.length - 1], ev = document.getElementById('fl-ev');
    const spT = S.setp && now < S.setp.until && !(S.step && S.step.shot) ? { pen: '🎯 PÊNALTI!', falta: '⚠️ Falta perigosa', esc: '🚩 Escanteio' }[S.setp.type] : '';
    const txt = spT || (lastEv && M.min - lastEv.m <= 1 && lastEv.t !== 'lance' ? ({ gol: '⚽ GOOOL! ' + lastEv.n, defesa: '🧤 Que defesa!', trave: '🥅 Na trave!', fora: '💨 Pra fora', amar: '🟨 ' + lastEv.n, verm: '🟥 ' + lastEv.n, lesao: '🩹 ' + lastEv.n, sub: '🔄 ' + lastEv.n }[lastEv.t] || '') : this.st.phase === 'half' ? '⏸ Intervalo' : M.done ? 'Fim de jogo' : '');
    if (ev && ev.textContent !== txt) { ev.textContent = txt; ev.classList.toggle('show', !!txt); ev.classList.toggle('goal', !!lastEv && lastEv.t === 'gol' && !!txt); }
  }

  modal(h, wide) { const m = $('#fut-modal'); m.innerHTML = `<div class="fmb ${wide ? 'wide' : ''}">${h}</div>`; m.classList.add('show'); }

  closeModal() { const m = $('#fut-modal'); if (m) { m.classList.remove('show'); m.innerHTML = ''; } }

  // ---------------------------------------------------------------- cliques

  async onClick(e) {
    const s = this.st, t = e.target, d = sel => t.closest(sel);
    if (t.id === 'fut-modal' || d('[data-close]')) { this.closeModal(); return; }
    if (this.dragged && performance.now() - this.dragged < 300) return;
    let el;
    if ((el = d('[data-tut]'))) { const v = el.dataset.tut; this.tutorial(v === 'skip' ? 99 : Number(v)); return; }
    if ((el = d('[data-alert]'))) { const a = el.dataset.alert; if (a === 'auto') this.send('auto'); else if (a.startsWith('tab:')) { this.tab = a.slice(4); this.render(); } else if (a.startsWith('p:')) this.playerModal(a.slice(2)); return; }
    if ((el = d('[data-hs]'))) { const r = await this.send('sub', { out: el.dataset.hs, in: el.dataset.hi }); if (!r.error) play('pop'); return; }
    if ((el = d('[data-bf]'))) { this.bidFee = Math.max(100000, (this.bidFee || 0) + Number(el.dataset.bf)); const v = document.getElementById('fbid-v'); if (v) v.textContent = eur(this.bidFee); play('click'); return; }
    if ((el = d('[data-tab]'))) { this.tab = el.dataset.tab; this.sel = null; this.closeModal(); play('click'); this.render(); $('#fut-body').scrollTop = 0; return; }
    if ((el = d('[data-pick]'))) { const r = await this.send('pick', { club: el.dataset.pick }); if (!r.error) { play('fanfare'); this.tab = 'club'; this.flash('Novo técnico!', true); } return; }
    if ((el = d('[data-bid]'))) { this.bid(el.dataset.bid, Number(el.dataset.ask)); return; }
    if ((el = d('[data-club]'))) { this.clubModal(el.dataset.club); return; }
    if ((el = d('[data-offer]'))) { const acc = el.dataset.acc === '1'; if (acc && !confirm('Vender o jogador por esse valor?')) return; this.send('offer', { id: el.dataset.offer, accept: acc }); return; }
    if ((el = d('[data-cancel]'))) { this.send('cancel', { id: el.dataset.cancel }); return; }
    if ((el = d('[data-form]'))) { this.send('tactic', { form: el.dataset.form }); return; }
    if ((el = d('[data-style]'))) { this.send('tactic', { style: el.dataset.style }); return; }
    if ((el = d('[data-cupk]'))) { this.cupK = el.dataset.cupk; this.render(); return; }
    if ((el = d('[data-logo]'))) { this.logoClub = el.dataset.logo; const f = document.getElementById('flg-file'); if (f) { f.value = ''; f.click(); } return; }
    if ((el = d('[data-logodel]'))) { const r = await this.app.emit('fut:logo', { club: el.dataset.logodel, del: true }); if (r.error) this.app.toast(r.error, true); else setTimeout(() => this.logosModal(), 300); return; }
    if ((el = d('[data-sell]'))) { this.bidSell = Number(el.dataset.sell); el.parentElement.querySelectorAll('.fchip').forEach(b => b.classList.toggle('sel', b === el)); return; }
    if ((el = d('[data-scout]'))) { const r = await this.send('scout', { pid: el.dataset.scout }); if (!r.error) { this.app.toast('Olheiro a caminho: relatório na próxima rodada.'); el.disabled = true; } return; }
    if ((el = d('[data-press]'))) { const [q, a] = el.dataset.press.split(':').map(Number); const r = await this.send('press', { q, ans: a }); if (!r.error) play('pop'); return; }
    if ((el = d('[data-cnt]'))) { const v = prompt('Quanto você quer por ele? (em milhões de euros)', ((Number(el.dataset.fee) * 1.2) / 1e6).toFixed(1)); if (v == null) return; const fee = Math.round(parseFloat(String(v).replace(',', '.')) * 1e6); if (!(fee > 0)) return; const r = await this.app.emit('table:action', { type: 'counter', id: el.dataset.cnt, counter: fee }); if (r.error) this.app.toast(r.error, true); else this.app.toast(r.msg || 'Contraproposta enviada.'); return; }
    if ((el = d('[data-cntr]'))) { const r = await this.send('cntreply', { id: el.dataset.cntr, accept: el.dataset.acc === '1' }); if (!r.error && el.dataset.acc === '1') play('win'); return; }
    if ((el = d('[data-domsub]'))) { this.domSub = el.dataset.domsub; this.render(); return; }
    if ((el = d('[data-cupsub]'))) { this.cupSub = el.dataset.cupsub; this.render(); return; }
    if ((el = d('[data-pf]'))) { this.pf = el.dataset.pf; this.render(); return; }
    if ((el = d('[data-lg]'))) { this.lg = el.dataset.lg; this.render(); return; }
    if ((el = d('[data-tsub]'))) { this.tsub = el.dataset.tsub; this.render(); return; }
    if ((el = d('[data-calr]'))) { this.calR = Number(el.dataset.calr); this.render(); return; }
    if ((el = d('[data-tk]'))) { this.send('ticket', { v: s.club.ticket + Number(el.dataset.tk) }); return; }
    if ((el = d('[data-mpos]'))) { this.mkt.pos = el.dataset.mpos; this.search(); return; }
    if ((el = d('[data-mlg]'))) { this.mkt.lg = el.dataset.mlg; this.search(); return; }
    if ((el = d('[data-v2d]'))) { this.view2d = el.dataset.v2d === '1'; this.render(); return; }
    if ((el = d('[data-sout]'))) { this.subOut = el.dataset.sout; this.render(); return; }
    if ((el = d('[data-sin]'))) { const r = await this.send('sub', { out: this.subOut, in: el.dataset.sin }); if (!r.error) { this.subOut = null; this.subOpen = false; } this.render(); return; }
    if ((el = d('[data-sw]'))) {
      const id = el.dataset.sw;
      if (!this.sel) { this.sel = id; this.render(); return; }
      if (this.sel === id) { this.sel = null; this.render(); return; }
      const a = this.sel; this.sel = null; this.send('swap', { a, b: id }); this.render(); return;
    }
    if ((el = d('tr[data-p]'))) { this.playerModal(el.dataset.p); return; }
    if ((el = d('[data-a]'))) {
      const a = el.dataset.a, v = el.dataset.v, pid = el.dataset.p;
      if (a === 'sit') { const r = await this.app.emit('table:sit', {}); if (r.error) this.app.toast(r.error, true); return; }
      if (a === 'start') { const r = await this.app.emit('table:start'); if (r.error) this.app.toast(r.error, true); else play('win'); return; }
      if (a === 'ready') { const me = s.seats[s.you]; this.send('ready', { on: s.phase === 'half' ? true : !s.ready.includes(me.pid) }); return; }
      if (a === 'bidgo') {
        const sw = document.getElementById('fbid-swap'); this.bidSwap = sw ? sw.value : '';
        const r = await this.send('bid', { pid: this.bidP.id, fee: this.bidFee, swap: this.bidSwap || null, sellOn: this.bidSell || 0 });
        const box = document.getElementById('fbid-msg');
        if (r.counter) { this.bidFee = r.counter; const v = document.getElementById('fbid-v'); if (v) v.textContent = eur(r.counter); if (box) box.innerHTML = `<div class="fcnt">↩️ ${esc(r.msg)} <small>(${r.left} tentativa${r.left === 1 ? '' : 's'} nesta janela)</small><br>O valor já foi ajustado: aperte <b>Enviar proposta</b> para aceitar ou mude e tente de novo.</div>`; play('pop'); return; }
        if (r.error) { if (box) box.innerHTML = `<div class="fcnt bad">${esc(r.error)}</div>`; return; }
        { this.app.toast(`Proposta enviada: ${eur(this.bidFee)}`); play('chip'); if (this.mkt.res) this.mkt.res = this.mkt.res.filter(p => p.id !== this.bidP.id || this.club(p.cl).mgr); this.closeModal(); this.render(); } return; }
      if (a === 'renew') { this.renewModal(pid); return; }
      if (a === 'renewgo') { const r = await this.send('renew', { pid, years: Number(v) }); if (!r.error) { play('win'); this.closeModal(); } return; }
      if (a === 'loan') { if (confirm('Emprestar até o fim da temporada para um clube menor? Ele joga mais e volta melhor.')) { const r = await this.send('loan', { pid }); if (!r.error) this.closeModal(); } return; }
      if (a === 'summary') { this.summaryModal(); return; }
      if (a === 'trip') { const r = await this.send('trip', { reg: v }); if (!r.error) play('chip'); return; }
      if (a === 'pressskip') { this.send('pressSkip'); return; }
      if (a === 'logos') { this.logosModal(); return; }
      if (a === 'cropgo') { if (!this.cropOut) return; const r = await this.app.emit('fut:logo', { club: this.logoClub, url: this.cropOut }); if (r.error) this.app.toast(r.error, true); else { play('win'); this.app.toast('Escudo salvo para todos!'); setTimeout(() => this.logosModal(), 400); } return; }
      if (a === 'tut') { this.tutorial(0); return; }
      if (a === 'halfclose') { this.halfOpen = false; this.render(); return; }
      if (a === 'halfopen') { this.halfOpen = true; this.render(); return; }
      if (a === 'subs2') { this.halfOpen = false; this.subOpen = true; this.subOut = null; this.render(); return; }
      if (a === 'skip') { if (confirm('Começar a rodada agora, sem esperar o tempo do escritório?')) this.send('skip'); return; }
      if (a === 'office') { this.send('speed', { office: Number(v) }); return; }
      if (a === 'speedv') { this.send('speed', { v }); return; }
      if (a === 'press') { this.send('tactic', { press: !s.club.tactic.press }); return; }
      if (a === 'autosub') { this.send('tactic', { autoSub: !s.club.autoSub }); return; }
      if (a === 'auto') { this.send('auto'); return; }
      if (a === 'search') { const qi = $('#fm-q'); if (qi) this.mkt.q = qi.value; this.search(); return; }
      if (a === 'mlist') { this.mkt.list = !this.mkt.list; this.search(); return; }
      if (a === 'reload') { this.extra = {}; this.render(); return; }
      if (a === 'subs') { this.subOpen = !this.subOpen; this.subOut = null; this.render(); return; }
      if (a === 'promote') { const r = await this.send('promote', { pid }); if (!r.error) { play('win'); this.closeModal(); } return; }
      if (a === 'release') { if (confirm('Dispensar esse garoto da base?')) { await this.send('release', { pid }); this.closeModal(); } return; }
      if (a === 'demote') { await this.send('demote', { pid }); this.closeModal(); return; }
      if (a === 'list') { await this.send('list', { pid }); this.closeModal(); return; }
      if (a === 'sell') { if (confirm(`Vender agora por ${eur(Number(el.dataset.fee))} para um clube do computador?`)) { const r = await this.send('sell', { pid }); if (!r.error) { play('chip'); this.closeModal(); } } return; }
      if (a === 'build') { if (confirm(`Ampliar o estádio em ${Number(v).toLocaleString('pt-BR')} lugares?`)) this.send('build', { seats: Number(v) }); return; }
      if (a === 'upgrade') { this.send('upgrade', { what: v }); return; }
      if (a === 'quit') { if (confirm(`Largar ${OA(s.club.id)} ${s.club.name}? O clube volta para o computador e você pode escolher outro.`)) this.send('quit'); return; }
    }
  }

  onChange(e) {
    if (e.target.id === 'flg-file' && e.target.files && e.target.files[0]) {
      const f = e.target.files[0], rd = new FileReader();
      rd.onload = () => { const img = new Image(); img.onload = () => this.cropper(img); img.onerror = () => this.app.toast('Não consegui abrir essa imagem.', true); img.src = rd.result; };
      rd.readAsDataURL(f); return;
    }
    if (e.target.id === 'fm-max') { this.mkt.max = Number(e.target.value); this.search(); }
    if (e.target.id === 'fm-age') { this.mkt.age = Number(e.target.value); this.search(); }
  }

  deactivate() { if (this._keys) { window.removeEventListener('keydown', this._keys); this._keys = null; } this.stop2d(); clearInterval(this.clock); this.clock = null; this.closeModal(); }

  moodPill(ico, v) { const c = v >= 70 ? '#3ddc84' : v >= 45 ? '#f6c453' : v >= 25 ? '#ff9b5b' : '#ff5b5b'; return `<span class="fmood" style="--c:${c}"><i>${ico}</i><b>${v}%</b></span>`; }

  moodBar(lab, v, txt) { const c = v >= 70 ? '#3ddc84' : v >= 45 ? '#f6c453' : v >= 25 ? '#ff9b5b' : '#ff5b5b'; return `<div class="fmb2"><span>${lab}</span><div class="fmb2-b"><i style="width:${v}%;background:${c}"></i></div><b style="color:${c}">${v}%</b><small>${txt}</small></div>`; }

  // avisos do escritório: o que precisa de atenção, com um botão para resolver

  alerts() {
    const s = this.st, c = s.club, out = [], P = id => c.squad.find(p => p.id === id);
    if (!c || s.phase !== 'office') return out;
    const xi = c.xi.map(P).filter(Boolean);
    const bad = xi.filter(p => p.inj || p.sus);
    if (bad.length) out.push(['🚑', `${bad.map(p => `<b>${esc(p.n)}</b> ${p.inj ? 'machucado' : 'suspenso'}`).join(', ')} no time titular`, 'auto', 'Escalar o melhor time']);
    const tired = xi.filter(p => p.fit < 75 && !p.inj);
    if (tired.length >= 2) out.push(['🥵', `${tired.length} titulares cansados (${tired.slice(0, 3).map(p => esc(p.n.split(' ').slice(-1)[0]) + ' ' + p.fit + '%').join(', ')})`, 'auto', 'Escalar descansados']);
    else if (tired.length === 1) out.push(['🥵', `<b>${esc(tired[0].n)}</b> está cansado (${tired[0].fit}%)`, 'tab:tactic', 'Ver tática']);
    const offers = s.offers.filter(o => !o.mine);
    if (offers.length) out.push(['📨', `${offers.length} proposta${offers.length > 1 ? 's' : ''} esperando a sua resposta`, 'tab:news', 'Responder']);
    for (const p of c.squad.filter(x => x.wo)) out.push(['😤', `<b>${esc(p.n)}</b> quer sair (moral ${p.mor})`, 'p:' + p.id, 'Conversar']);
    const ending = c.squad.filter(p => p.ct <= 1);
    if (ending.length && s.round >= 18) out.push(['📝', `${ending.length} contrato${ending.length > 1 ? 's' : ''} acaba${ending.length > 1 ? 'm' : ''} no fim da temporada: ${ending.slice(0, 3).map(p => esc(p.n)).join(', ')}${ending.length > 3 ? '…' : ''}`, 'p:' + ending.sort((a, b) => b.ovr - a.ovr)[0].id, 'Renovar']);
    const gem = c.youth.filter(p => p.age >= 16 && p.pot >= 82);
    if (gem.length) out.push(['💎', `${gem.length === 1 ? `<b>${esc(gem[0].n)}</b> (potencial ${gem[0].pot}) pode subir` : `${gem.length} joias na base podem subir`}`, 'tab:youth', 'Ver a base']);
    if (c.cash < 0) out.push(['💸', `Caixa no vermelho (${eur(c.cash)}): a diretoria não gosta`, 'tab:squad', 'Vender alguém']);
    if (c.press && !c.press.done) out.push(['🎤', `Coletiva antes do ${esc(c.press.why)}: os jornalistas esperam você`, 'tab:club', 'Responder']);
    if (s.win.last) out.push(['🔥', 'Último dia da janela: depois desta rodada o mercado fecha', 'tab:market', 'Mercado']);
    if (c.board < 30) out.push(['🏛️', `A diretoria está insatisfeita (${c.board}%). Meta: ${esc(c.goal.t.toLowerCase())}`, 'tab:table', 'Ver tabela']);
    return out;
  }

  posMove(a, b) { if (this.st && this.st.club && this.st.club.sum && this.st.club.sum.r === 1) return `começou a temporada em ${b}º`; return a === b ? `➖ continua em ${b}º` : b < a ? `<b class="pos">▲ subiu para ${b}º</b> (era ${a}º)` : `<b class="neg">▼ caiu para ${b}º</b> (era ${a}º)`; }

  newsList(arr) {
    return arr.map(n => n.h ? `<div class="fhead"><small>JORNAL DOS CRIAS · T${String(n.s || this.st.season).slice(2)} R${n.r}</small><b>${esc(n.t.replace(/^📰\s*/, ''))}</b></div>` : `<p class="fn"><small>R${n.r}</small> ${esc(n.t)}</p>`).join('') || '<p class="muted">Nada por enquanto.</p>';
  }

  summaryModal() {
    const s = this.st, c = s.club; if (!c || !c.sum) return;
    const m = c.sum, nx = s.round < s.rounds ? c.cal[s.round] : null, tab = s.tables[c.lg];
    const npos = nx ? tab.findIndex(r => r[0] === nx[1]) + 1 : 0, nrow = nx ? tab.find(r => r[0] === nx[1]) : null;
    const heads = s.news.filter(n => n.h && n.r === m.r + 0 || (n.h && n.r === m.r)).slice(0, 4);
    this.modal(`<h3>📋 Resumo da rodada ${m.r}</h3>
      <div class="fsum-res ${m.gf > m.ga ? 'v' : m.gf < m.ga ? 'd' : 'e'}">${this.crest(m.home ? c.id : m.opp, true)}<b>${m.home ? m.gf : m.ga} x ${m.home ? m.ga : m.gf}</b>${this.crest(m.home ? m.opp : c.id, true)}<span>${m.gf > m.ga ? 'VITÓRIA' : m.gf < m.ga ? 'DERROTA' : 'EMPATE'}</span></div>
      <div class="fsum-g"><div><small>Tabela</small><p>${this.posMove(m.prev, m.pos)}</p></div><div><small>Dinheiro da rodada</small><p class="${m.net < 0 ? 'neg' : 'pos'}">${m.net >= 0 ? '+' : ''}${eur(m.net)}${m.pub ? `<br><small class="muted">🎟️ ${m.pub.toLocaleString('pt-BR')} no estádio</small>` : ''}</p></div>
        <div><small>Quem jogou bem</small><p>${m.best.map(([n, r], k) => `${['🥇', '🥈', '🥉'][k]} ${esc(n)} <b>${r.toFixed(1)}</b>`).join('<br>')}</p></div>
        <div><small>Satisfação</small><p>🏛️ ${m.board}% · 📣 ${m.fans}%</p></div></div>
      ${nx ? `<div class="fsum-next"><small>Próximo adversário</small><p>${nx[0] === 'c' ? '🏠' : '✈️'} ${this.crest(nx[1])} <b>${this.cn(nx[1])}</b> · ${npos}º com ${nrow ? nrow[7] : 0} pts · ${nrow ? [...nrow[8]].map(x => `<i class="fq ${x === 'V' ? 'v' : x === 'D' ? 'd' : 'e'}">${x}</i>`).join('') : ''}</p></div>` : ''}
      ${heads.length ? `<div class="fsum-h">${this.newsList(heads)}</div>` : ''}
      <div class="fm-btns"><button class="btn btn-primary" data-close>Bora pro escritório</button></div>`);
  }

  atBars(p, cmp) {
    return `<div class="fatb">${ATN.map(([a, n], k) => { if (k === 4 && p.pos !== 'GOL' && (!cmp || cmp.pos !== 'GOL')) return ''; const v = p.at[k], w = cmp ? cmp.at[k] : null;
      return `<div class="fatr"><span>${n}</span><div class="fatb-b"><i style="width:${v}%;background:${atCol(v)}"></i>${w != null ? `<em style="left:${w}%"></em>` : ''}</div><b>${v}</b>${w != null ? `<small class="${v > w ? 'pos' : v < w ? 'neg' : ''}">${v > w ? '+' : ''}${v - w}</small>` : ''}</div>`; }).join('')}</div>`;
  }

  async renewModal(id) {
    const c = this.st.club, p = c.squad.find(x => x.id === id); if (!p) return;
    const r = await this.q('renew', { pid: id }); if (r.error) return this.app.toast(r.error, true);
    this.modal(`<h3>✍️ Renovar com ${esc(p.n)}</h3><p class="muted">Hoje ganha ${eur(r.wage)} por rodada, contrato até ${this.st.season + r.ct}, moral ${r.mor}.${p.wo ? ' Ele quer sair: vai pedir bem mais.' : ''}</p>
      <div class="frn">${r.asks.map((w, k) => `<button class="frn-o" data-a="renewgo" data-p="${id}" data-v="${k + 1}" ${p.age >= 33 && k > 1 ? 'disabled' : ''}><b>${k + 1} ${k ? 'temporadas' : 'temporada'}</b><small>até ${this.st.season + k + 1}</small><span>${eur(w)}/rod.</span><em class="${w > r.wage ? 'neg' : ''}">${w > r.wage ? '+' : ''}${eur(w - r.wage)}</em></button>`).join('')}</div>
      <div class="fm-btns"><button class="btn btn-ghost" data-close>Agora não</button></div>`);
  }

  // arrastar e soltar na escalação (o toque em dois continua valendo)

  dragStart(e) {
    const src = e.target.closest('[data-sw]'); if (!src || e.button > 0) return;
    const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null;
    const move = ev => {
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      if (!ghost) { ghost = src.cloneNode(true); ghost.className += ' fghost'; document.body.appendChild(ghost); src.classList.add('fdrag'); }
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
      ghost.style.display = 'none'; const t = document.elementFromPoint(ev.clientX, ev.clientY); ghost.style.display = '';
      const o = t && t.closest('[data-sw]'); if (over && over !== o) over.classList.remove('fover'); over = o && o !== src ? o : null; if (over) over.classList.add('fover');
      ev.preventDefault();
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!ghost) return;
      ghost.remove(); src.classList.remove('fdrag'); if (over) over.classList.remove('fover');
      this.dragged = performance.now();
      if (over) { this.sel = null; play('pop'); this.send('swap', { a: src.dataset.sw, b: over.dataset.sw }); }
    };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  // intervalo: notas do primeiro tempo e sugestões de troca (35 s)

  halfHTML(M) {
    const xi = (M.side === 'h' ? M.hx : M.ax).filter(p => p && !p.off), bench = (M.side === 'h' ? M.hb : M.ab).filter(p => p && !M.used.includes(p.id));
    const gf = M.side === 'h' ? M.gh : M.ga, ga = M.side === 'h' ? M.ga : M.gh;
    const why = p => (p.inj ? '🩹 machucado' : p.y ? '🟨 pendurado' : p.fit < 70 ? `🥵 ${p.fit}% de físico` : p.rt < 6 ? `📉 nota ${p.rt.toFixed(1)}` : '');
    const used = new Set(), sug = [];
    xi.filter(p => p.pos !== 'GOL' && why(p)).sort((a, b) => a.rt - b.rt).forEach(p => {
      const inn = bench.filter(x => !used.has(x.id) && x.pos === p.pos).sort((a, b) => b.ovr - a.ovr)[0] || bench.filter(x => !used.has(x.id) && x.pos !== 'GOL').sort((a, b) => b.ovr - a.ovr)[0];
      if (inn && sug.length < 3 && M.subs[M.side] + sug.length < 5) { used.add(inn.id); sug.push([p, inn]); }
    });
    const tip = gf < ga ? '⚔️ Perdendo: que tal o estilo Ofensivo e mais um atacante?' : gf > ga ? '🛡️ Ganhando: o Contra-ataque ou o Defensivo seguram o placar.' : '⚖️ Empate: um meia descansado pode desequilibrar.';
    return `<div class="fcard fhalf"><h4>⏸ Intervalo · <span id="fh-left">${Math.ceil(Math.max(0, this.st.halfLeft - (performance.now() - this.at)) / 1000)}</span> s <small class="muted">${tip}</small><button class="btn btn-ghost btn-sm fh-x" data-a="halfclose">Fechar</button></h4>
      <div class="fh-g"><div><small>Notas do 1º tempo</small>${xi.slice().sort((a, b) => b.rt - a.rt).map(p => `<span class="fh-p"><i class="fpos ${p.pos}">${p.pos[0]}</i>${esc(p.n.split(' ').slice(-1)[0])}<em class="${p.rt >= 7 ? 'pos' : p.rt < 6 ? 'neg' : ''}">${p.rt.toFixed(1)}</em><small>${p.fit}%${p.y ? ' 🟨' : ''}</small></span>`).join('')}</div>
      <div><small>Sugestões de troca</small>${sug.length ? sug.map(([o, i]) => `<div class="fh-s"><span>⬇️ ${esc(o.n)} <small>${why(o)}</small></span><span>⬆️ ${esc(i.n)} <small>geral ${i.ovr}</small></span><button class="btn btn-primary btn-sm" data-hs="${o.id}" data-hi="${i.id}">Trocar</button></div>`).join('') : '<p class="muted">Tudo certo: ninguém cansado ou mal no jogo.</p>'}
        <div class="fchips" style="margin-top:8px">${STYLES.map(([k, n]) => `<button class="fchip sm ${this.st.club.tactic.style === k ? 'sel' : ''}" data-style="${k}">${n}</button>`).join('')}</div>
        <button class="btn btn-ghost btn-sm" data-a="subs2">🔄 Outra troca</button></div></div></div>`;
  }

  tickHalf() { const el = document.getElementById('fh-left'); if (el && this.st && this.st.phase === 'half') el.textContent = Math.ceil(Math.max(0, this.st.halfLeft - (performance.now() - this.at)) / 1000); }

  // jogador visto de cima: ombros com a camisa do clube, cabeça e número nas costas
  shirt(g, x, y, r, k, o = {}) {
    const w = r * 1.15, h = r * 0.78;
    g.save(); g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.closePath(); g.fillStyle = k[0]; g.fill(); g.clip();
    g.fillStyle = k[1];
    if (k[2] === 'v') for (let i = -3; i <= 3; i += 2) g.fillRect(x + i * w * 0.28 - w * 0.12, y - h, w * 0.24, h * 2);
    else if (k[2] === 'h') g.fillRect(x, y - h, w, h * 2);
    else if (k[2] === 'c') g.fillRect(x - w * 0.22, y - h, w * 0.44, h * 2);
    else if (k[2] === 'z') for (let i = -1; i <= 1; i++) g.fillRect(x - w, y + i * h * 0.6 - h * 0.15, w * 2, h * 0.3);
    else if (k[2] === 'l') { g.fillRect(x - w, y - h, w * 0.38, h * 2); g.fillRect(x + w * 0.62, y - h, w * 0.38, h * 2); }
    g.restore();
    g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke();
    // cabeça
    g.beginPath(); g.arc(x, y - h * 0.05, r * 0.42, 0, 7); g.fillStyle = o.hair || '#2b1d14'; g.fill(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(0,0,0,.4)'; g.stroke();
    if (o.num && r >= 7) { g.font = `800 ${Math.round(r * 0.62)}px Outfit, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = lum(k[0]) > 150 ? '#111' : '#fff'; g.fillText(o.num, x, y + h * 0.95); g.textBaseline = 'alphabetic'; }
  }

  tutorial(k) {
    const box = $('#fut-tut'); if (!box) return;
    if (k >= TUT.length || !this.st || !this.st.club) { box.classList.remove('show'); box.innerHTML = ''; try { localStorage.setItem('mdc_fut_tut', '1'); } catch { /* */ } return; }
    const [sel, title, txt] = TUT[k], el = document.querySelector('#fut ' + sel);
    if (!el) { this.tutorial(k + 1); return; }
    el.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = el.getBoundingClientRect(), root = $('#fut').getBoundingClientRect();
    const x = r.left - root.left, y = r.top - root.top, below = y < root.height * 0.55;
    box.innerHTML = `<div class="ftu-hole" style="left:${x - 6}px;top:${y - 6}px;width:${r.width + 12}px;height:${r.height + 12}px"></div>
      <div class="ftu-bub ${below ? 'b' : 't'}" style="left:${Math.max(10, Math.min(root.width - 300, x + r.width / 2 - 145))}px;${below ? `top:${y + r.height + 16}px` : `bottom:${root.height - y + 16}px`}">
        <i class="ftu-arr" style="left:${Math.max(16, Math.min(274, x + r.width / 2 - Math.max(10, Math.min(root.width - 300, x + r.width / 2 - 145))))}px"></i>
        <b>${title}</b><p>${txt}</p><div><small>${k + 1}/${TUT.length}</small><button class="btn btn-ghost btn-sm" data-tut="skip">Pular</button><button class="btn btn-primary btn-sm" data-tut="${k + 1}">${k + 1 < TUT.length ? 'Próximo' : 'Bora jogar!'}</button></div></div>`;
    box.classList.add('show');
  }

  // posição "de livro" de cada um: formação, bloco sobe/desce e encosta no lado da bola

  layout(M, now) {
    const S = this.pit; S.meta = {};
    const B = S.ball, attSide = S.car && S.meta0 && S.meta0[S.car] ? S.meta0[S.car].sd : S.side === 0 ? 'h' : 'a';
    for (const [sd, xi, form] of [['h', M.hx, M.hf], ['a', M.ax, M.af]]) {
      const f = FORMS[form] || FORMS['4-3-3'], lines = [1, f[0], f[1], f[2]], home = sd === 'h', att = attSide === sd;
      const bx = home ? B.x : 1 - B.x; // bola do ponto de vista de quem ataca para a direita
      let k = 0;
      lines.forEach((n, li) => { for (let j = 0; j < n; j++) {
        const p = xi[k++]; if (!p) continue;
        let x, y = (j + 1) / (n + 1);
        if (li === 0) { x = 0.03 + Math.max(0, (0.25 - bx)) * 0.1; y = 0.5 + (B.y - 0.5) * 0.25; }
        else {
          const depth = [0, 0.2, 0.4, 0.58][li];
          // bloco: atacando, a linha de defesa sobe até o meio; defendendo, recua e fecha o meio
          const shift = att ? (bx - 0.3) * 0.6 : (bx - 0.35) * 0.55 + 0.02;
          x = Math.min(li === 1 ? 0.6 : 0.92, Math.max(0.1, depth * (att ? 1 : 0.85) + shift));
          y = y + (B.y - 0.5) * (att ? 0.25 : 0.38); y = 0.5 + (y - 0.5) * (att ? 1.08 : 0.82);
        }
        const id = p.id;
        S.meta[id] = { id, n: p.n, num: p.num, hair: HAIR[parseInt(String(id).replace(/\D/g, '') || '0', 10) % HAIR.length], pos: p.pos, sd, li, home, off: p.off, bx: home ? x : 1 - x, by: Math.max(0.04, Math.min(0.96, y)) };
        if (!S.ps[id]) S.ps[id] = { x: S.meta[id].bx, y: S.meta[id].by, vx: 0, vy: 0, ph: Math.random() * 6 };
      } });
    }
    S.meta0 = S.meta;
  }

  // escolhe para quem passar: companheiro livre mais à frente (sem ser o goleiro)

  pickMate(fromId, goalX, prefer) {
    const S = this.pit, me = S.meta[fromId]; if (!me) return null;
    const P = S.ps[fromId], dir = me.home ? 1 : -1;
    const opp = Object.values(S.meta).filter(o => o.sd !== me.sd && !o.off);
    let best = null, bs = -1e9;
    for (const o of Object.values(S.meta)) {
      if (o.sd !== me.sd || o.id === fromId || o.off || o.pos === 'GOL') continue;
      const Q = S.ps[o.id], d = Math.hypot(Q.x - P.x, Q.y - P.y);
      if (d < 0.07 || d > 0.42) continue;
      const adv = (Q.x - P.x) * dir, toward = -Math.abs(Q.x - goalX) * 0.6;
      const mark = Math.min(...opp.map(x => Math.hypot(S.ps[x.id].x - Q.x, S.ps[x.id].y - Q.y)));
      const sc = adv * 1.4 + toward + Math.min(mark, 0.12) * 3 - d * 0.6 + (prefer && o.pos === prefer ? 0.25 : 0) + Math.random() * 0.12;
      if (sc > bs) { bs = sc; best = o.id; }
    }
    return best;
  }

  // transforma o minuto do servidor em lances: desarme (se a posse mudou), passes, condução e, se teve, o chute

  planMinute(M, now) {
    const S = this.pit, T = M.ball || { x: 0.5, y: 0.5, side: 0 }, side = T.side === 0 ? 'h' : 'a';
    const ev = M.ev.filter(e => e.m === M.min && ['gol', 'defesa', 'fora', 'trave'].includes(e.t)).pop();
    const budget = S.minDt * 0.92;
    // atrasado (minuto chegou antes de terminar o anterior): descarta conduções e passes que sobraram, mas nunca um chute
    if (S.queue.length > 2) S.queue = S.queue.filter(s => ['sh', 'wait', 'ko', 'gk', 'set', 'cross'].includes(s.k));
    const steps = [];
    const carSide = S.car && S.meta[S.car] ? S.meta[S.car].sd : null;
    const atkSide = ev ? ev.s : side;
    if (!S.car && !S.cele && !S.queue.length && (!S.step || S.step.k !== 'fly')) steps.push({ k: 'ko', side: atkSide });
    else if (carSide && carSide !== atkSide) steps.push({ k: 'st', side: atkSide });
    const home = atkSide === 'h', goalX = home ? 1 : 0;
    if (ev && ev.k) {
      // bola parada: o time se posiciona, a bola vai para a marca/bandeira/lugar da falta e só então sai o chute
      const xi = atkSide === 'h' ? M.hx : M.ax, byName = n => (xi.find(p => p && p.n === n && !p.off) || {}).id;
      const lance = M.ev.filter(e => e.m === M.min && e.t === 'lance' && e.k === ev.k).pop();
      const sh = byName(ev.n), tk = ev.k === 'esc' ? byName(lance ? lance.n : ev.as) || sh : sh;
      steps.push({ k: 'set', type: ev.k, side: atkSide, taker: tk, shooter: sh });
      if (ev.k === 'esc') steps.push({ k: 'cross', toId: sh, side: atkSide });
      steps.push({ k: 'sh', out: ev.t, side: atkSide, setp: ev.k });
    } else if (ev) {
      const xi = atkSide === 'h' ? M.hx : M.ax, sh = xi.find(p => p && p.n === ev.n && !p.off);
      steps.push({ k: 'pa', toId: sh ? sh.id : null, prefer: 'ATA' });
      steps.push({ k: 'dr', fwd: 1, shoot: 1 });
      steps.push({ k: 'sh', out: ev.t, side: atkSide });
    } else {
      const zone = home ? T.x : T.x; // até onde o ataque chega neste minuto
      const n = 1 + (Math.random() < 0.55 ? 1 : 0);
      for (let i = 0; i < n; i++) { steps.push({ k: 'pa', goalX: zone }); if (Math.random() < 0.6) steps.push({ k: 'dr', goalX: zone }); }
    }
    const weight = { pa: 1, dr: 0.8, sh: 1, st: 0.8, ko: 0.6, set: 1.8, cross: 1 };
    const tot = steps.reduce((a, s) => a + (weight[s.k] || 1), 0);
    for (const s of steps) { s.dur = Math.max(170, Math.min(900, budget * (weight[s.k] || 1) / tot)); S.queue.push(s); }
  }

  simStep(M, now, dt) {
    const S = this.pit, B = S.ball;
    // ---- executa a fila de lances
    if (S.step && now >= S.step.t1) { const s = S.step; S.step = null; this.endStep(s, now); }
    if (!S.step && S.queue.length && !(S.cele && now < S.cele.until - 400)) this.beginStep(S.queue.shift(), now);
    const st = S.step;
    // ---- alvo de cada jogador
    const tgt = {};
    for (const o of Object.values(S.meta)) tgt[o.id] = [o.bx, o.by];
    const car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
    const party = S.cele && now < S.cele.until;
    if (party) {
      let k = 0;
      for (const o of Object.values(S.meta)) { if (o.li === 0) continue; k++; tgt[o.id] = o.sd === S.cele.side ? [S.cele.x + Math.sin(k * 2.1) * 0.04, S.cele.y + Math.cos(k * 1.7) * 0.05] : [o.home ? o.bx - 0.08 : o.bx + 0.08, o.by]; }
    } else if (st && st.k === 'rest') {
      // nada
    } else {
      const ball = car ? S.ps[car.id] : st && st.k === 'fly' ? { x: st.x1, y: st.y1 } : B;
      // marcação: os 2 adversários mais perto apertam quem tem (ou vai receber) a bola
      const atk = car ? car.sd : st && st.toId && S.meta[st.toId] ? S.meta[st.toId].sd : null;
      if (atk) {
        const def = Object.values(S.meta).filter(o => o.sd !== atk && !o.off && o.li > 0).sort((a, b) => Math.hypot(S.ps[a.id].x - ball.x, S.ps[a.id].y - ball.y) - Math.hypot(S.ps[b.id].x - ball.x, S.ps[b.id].y - ball.y));
        if (def[0]) tgt[def[0].id] = [ball.x + (S.meta[def[0].id].home ? -0.025 : 0.025), ball.y];
        if (def[1]) tgt[def[1].id] = [(ball.x + S.meta[def[1].id].bx) / 2, (ball.y + S.meta[def[1].id].by) / 2];
      }
      if (st && st.k === 'st' && st.tk) tgt[st.tk] = [S.ps[st.vic].x, S.ps[st.vic].y];
      if (st && st.k === 'fly' && st.toId) tgt[st.toId] = [st.x1, st.y1];
      if (car && st && st.k === 'dr') tgt[car.id] = [st.tx, st.ty];
      else if (car && S.setp && now < S.setp.until) tgt[car.id] = [S.ps[car.id].x, S.ps[car.id].y];
      else if (car && car.pos !== 'GOL') tgt[car.id] = [S.ps[car.id].x + (car.home ? 0.03 : -0.03), S.ps[car.id].y + Math.sin(now / 700) * 0.01];
      else if (car) tgt[car.id] = [S.ps[car.id].x, S.ps[car.id].y];
      // bola parada: barreira, área cheia para o escanteio, todo mundo fora da área no pênalti
      if (S.setp && now < S.setp.until) {
        const sp = S.setp, home = sp.side === 'h', gx = home ? 1 : 0, dir = home ? 1 : -1;
        let i = 0;
        for (const o of Object.values(S.meta)) {
          if (o.off || o.pos === 'GOL' || o.id === sp.taker || (st && st.k === 'fly' && st.toId === o.id)) continue;
          i++;
          const att = o.sd === sp.side, w = sp.wall.indexOf(o.id);
          if (sp.type === 'pen') tgt[o.id] = [gx - dir * (0.17 + (i % 3) * 0.02), 0.22 + ((i * 0.37) % 0.56)];
          else if (sp.type === 'falta' && w >= 0) tgt[o.id] = [sp.wx, sp.wy + (w - 1.5) * 0.028];
          else if (sp.type === 'falta' || sp.type === 'esc') tgt[o.id] = [gx - dir * (0.04 + ((i * 0.13) % 0.11) + (att ? 0 : 0.01)), 0.32 + ((i * 0.29) % 0.36)];
        }
      }
      // goleiro sai na bola só quando ela está na área dele
      for (const o of Object.values(S.meta)) if (o.pos === 'GOL' && S.car !== o.id) { const gx = o.home ? 0.03 : 0.97; tgt[o.id] = [gx + (o.home ? 1 : -1) * Math.max(0, 0.06 - Math.abs(B.x - gx)) * 0.4, 0.5 + (B.y - 0.5) * 0.22]; }
    }
    // ---- movimento com aceleração (correm, freiam, ninguém teleporta)
    for (const o of Object.values(S.meta)) {
      const P = S.ps[o.id], [tx, ty] = o.off ? [o.home ? -0.04 : 1.04, P.y] : tgt[o.id];
      const fast = (st && ((st.k === 'st' && st.tk === o.id) || (st.k === 'fly' && st.toId === o.id))) || S.car === o.id;
      const mx = (fast ? 0.3 : 0.2) * (party ? 1.3 : 1) * (S.setp && now < S.setp.until ? 1.8 : 1);
      const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy);
      const want = d < 0.004 ? 0 : Math.min(mx, d * 3.2);
      const ux = d ? dx / d : 0, uy = d ? dy / d : 0;
      P.vx += (ux * want - P.vx) * Math.min(1, dt * 5); P.vy += (uy * want - P.vy) * Math.min(1, dt * 5);
      P.x += P.vx * dt; P.y += P.vy * dt; P.ph += Math.hypot(P.vx, P.vy) * dt * 70;
      if (!o.off) { P.x = Math.max(-0.01, Math.min(1.01, P.x)); P.y = Math.max(0.01, Math.min(0.99, P.y)); }
    }
    // ---- bola: no pé de quem conduz ou voando num passe/chute
    if (st && st.k === 'fly') {
      const u = Math.min(1, (now - st.t0) / (st.t1 - st.t0)), e = st.shot ? u : 1 - (1 - u) * (1 - u);
      const cx = (st.x0 + st.x1) / 2 + st.cx, cy = (st.y0 + st.y1) / 2 + st.cy;
      B.x = (1 - e) * (1 - e) * st.x0 + 2 * (1 - e) * e * cx + e * e * st.x1; B.y = (1 - e) * (1 - e) * st.y0 + 2 * (1 - e) * e * cy + e * e * st.y1;
      B.z = Math.sin(Math.PI * u) * st.h;
    } else if (car) {
      const P = S.ps[car.id], sp = Math.hypot(P.vx, P.vy), dir = car.home ? 1 : -1;
      const fx = sp > 0.01 ? P.vx / sp : dir, fy = sp > 0.01 ? P.vy / sp : 0;
      const lead = 0.011 + Math.min(0.01, sp * 0.05) * (0.6 + 0.4 * Math.abs(Math.sin(P.ph * 0.5)));
      B.x += (P.x + fx * lead - B.x) * Math.min(1, dt * 18); B.y += (P.y + fy * lead * 1.6 - B.y) * Math.min(1, dt * 18); B.z = 0;
    }
  }

  beginStep(s, now) {
    const S = this.pit, B = S.ball, car = S.car && S.meta[S.car] ? S.meta[S.car] : null;
    const fly = (x1, y1, dur, o = {}) => { S.step = { k: 'fly', x0: B.x, y0: B.y, x1, y1, t0: now, t1: now + dur, cx: o.cx || 0, cy: o.cy || 0, h: o.h != null ? o.h : 0, shot: o.shot, toId: o.toId || null, then: o.then || null, out: o.out }; S.car = null; };
    if (s.k === 'ko') {
      // saída de bola no meio-campo
      const mates = Object.values(S.meta).filter(o => o.sd === s.side && !o.off && (o.pos === 'ATA' || o.pos === 'MEI'));
      const a = mates.sort((x, y) => Math.abs(x.by - 0.5) - Math.abs(y.by - 0.5))[0];
      if (!a) return;
      B.x = 0.5; B.y = 0.5; B.z = 0; S.ps[a.id].x = 0.5 + (s.side === 'h' ? -0.012 : 0.012); S.ps[a.id].y = 0.5; S.car = a.id;
      S.step = { k: 'wait', t0: now, t1: now + Math.min(400, s.dur) }; return;
    }
    if (s.k === 'gk') { // tiro de meta / bola com o goleiro
      const gk = Object.values(S.meta).find(o => o.sd === s.side && o.pos === 'GOL' && !o.off); if (!gk) return;
      B.x = s.side === 'h' ? 0.06 : 0.94; B.y = 0.5; S.ps[gk.id].x = B.x + (s.side === 'h' ? -0.01 : 0.01); S.ps[gk.id].y = 0.5; S.car = gk.id;
      S.step = { k: 'wait', t0: now, t1: now + 350 }; return;
    }
    if (s.k === 'wait') { S.step = { k: 'wait', t0: now, t1: now + s.dur }; return; }
    if (s.k === 'set') {
      const home = s.side === 'h', dir = home ? 1 : -1, tk = s.taker && S.meta[s.taker] ? s.taker : null;
      let bx, by;
      if (s.type === 'pen') { bx = home ? 0.89 : 0.11; by = 0.5; }
      else if (s.type === 'esc') { bx = home ? 0.995 : 0.005; by = Math.random() < 0.5 ? 0.012 : 0.988; }
      else { bx = home ? 0.72 + Math.random() * 0.05 : 0.28 - Math.random() * 0.05; by = 0.3 + Math.random() * 0.4; }
      B.x = bx; B.y = by; B.z = 0; S.car = tk;
      if (tk) { const P = S.ps[tk]; P.x = bx - dir * 0.018; P.y = by + (s.type === 'esc' ? (by < 0.5 ? -0.005 : 0.005) : 0); P.vx = P.vy = 0; }
      const defs = Object.values(S.meta).filter(o => o.sd !== s.side && !o.off && o.pos !== 'GOL');
      const wall = s.type === 'falta' ? defs.sort((a, b) => Math.hypot(S.ps[a.id].x - bx, S.ps[a.id].y - by) - Math.hypot(S.ps[b.id].x - bx, S.ps[b.id].y - by)).slice(0, 4).map(o => o.id) : [];
      const gy = 0.5, wd = Math.hypot((home ? 1 : 0) - bx, gy - by) || 1;
      S.setp = { type: s.type, side: s.side, taker: tk, shooter: s.shooter, wall, bx, by, wx: bx + ((home ? 1 : 0) - bx) * 0.1 / wd, wy: by + (gy - by) * 0.1 / wd, until: now + s.dur + 2500 };
      S.step = { k: 'wait', t0: now, t1: now + Math.max(500, s.dur) }; return;
    }
    if (s.k === 'cross') { // cruzamento na área e o cabeceio
      const home = s.side === 'h', x1 = home ? 0.9 + Math.random() * 0.04 : 0.1 - Math.random() * 0.04, y1 = 0.42 + Math.random() * 0.16;
      if (s.toId && S.ps[s.toId]) { S.ps[s.toId].x += (x1 - S.ps[s.toId].x) * 0.5; S.ps[s.toId].y += (y1 - S.ps[s.toId].y) * 0.5; }
      fly(x1, y1, Math.max(380, s.dur), { toId: s.toId, h: 0.9, cy: (B.y < 0.5 ? 1 : -1) * 0.05 }); return;
    }
    if (!car) { // ninguém com a bola: quem estiver mais perto e for do time que ataca vai buscar
      const nb = Object.values(S.meta).filter(o => !o.off && (!s.side || o.sd === s.side)).sort((a, b) => Math.hypot(S.ps[a.id].x - B.x, S.ps[a.id].y - B.y) - Math.hypot(S.ps[b.id].x - B.x, S.ps[b.id].y - B.y))[0];
      if (nb) { const P = S.ps[nb.id]; fly(P.x, P.y, 220, { toId: nb.id }); }
      if (s.k !== 'st') S.queue.unshift(s);
      return;
    }
    if (s.k === 'st') { // desarme: o marcador mais perto vai no portador e toma a bola
      const tk = Object.values(S.meta).filter(o => o.sd === s.side && !o.off && o.pos !== 'GOL').sort((a, b) => Math.hypot(S.ps[a.id].x - S.ps[car.id].x, S.ps[a.id].y - S.ps[car.id].y) - Math.hypot(S.ps[b.id].x - S.ps[car.id].x, S.ps[b.id].y - S.ps[car.id].y))[0];
      if (!tk) return;
      S.step = { k: 'st', tk: tk.id, vic: car.id, t0: now, t1: now + s.dur }; return;
    }
    if (s.k === 'pa') {
      const goalX = s.goalX != null ? s.goalX : (car.home ? 1 : 0);
      let to = s.toId && S.meta[s.toId] && S.meta[s.toId].sd === car.sd ? s.toId : this.pickMate(car.id, goalX, s.prefer);
      if (to === car.id || !to) { S.step = { k: 'dr', tx: S.ps[car.id].x + (car.home ? 0.06 : -0.06), ty: S.ps[car.id].y, t0: now, t1: now + s.dur * 0.8 }; return; }
      const Q = S.ps[to], lead = (s.dur / 1000) * 0.6, x1 = Q.x + Q.vx * lead + (car.home ? 0.02 : -0.02), y1 = Q.y + Q.vy * lead;
      const len = Math.hypot(x1 - B.x, y1 - B.y);
      fly(x1, y1, s.dur * (0.7 + len), { toId: to, h: len > 0.28 ? 0.7 : len > 0.18 ? 0.15 : 0, cy: (Math.random() - 0.5) * len * 0.12 });
      return;
    }
    if (s.k === 'dr') { // conduz para frente (e, se vai chutar, para a entrada da área)
      const P = S.ps[car.id], dir = car.home ? 1 : -1;
      const tx = s.shoot ? (car.home ? 0.8 + Math.random() * 0.06 : 0.2 - Math.random() * 0.06) : Math.max(0.05, Math.min(0.95, P.x + dir * (0.05 + Math.random() * 0.07)));
      const ty = s.shoot ? 0.5 + (P.y - 0.5) * 0.5 : Math.max(0.08, Math.min(0.92, P.y + (Math.random() - 0.5) * 0.12));
      S.step = { k: 'dr', tx, ty, t0: now, t1: now + s.dur }; return;
    }
    if (s.k === 'sh') {
      const home = car.home, gx = home ? 1 : 0, dir = home ? 1 : -1, curve = (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.06);
      const fast = s.setp === 'pen' ? 320 : Math.max(260, s.dur * 0.7);
      if (s.out === 'gol') fly(gx + dir * 0.018, 0.455 + Math.random() * 0.09, fast, { cy: curve, h: 0.35, shot: 1, out: 'gol' });
      else if (s.out === 'defesa') { const gk = Object.values(S.meta).find(o => o.sd !== car.sd && o.pos === 'GOL' && !o.off); const G = gk ? S.ps[gk.id] : { x: gx, y: 0.5 }; fly(G.x, G.y + (Math.random() - 0.5) * 0.03, fast, { cy: curve, h: 0.25, shot: 1, toId: gk ? gk.id : null, out: 'defesa' }); }
      else if (s.out === 'trave') fly(gx - dir * 0.002, Math.random() < 0.5 ? 0.44 : 0.56, fast, { cy: curve, h: 0.3, shot: 1, out: 'trave' });
      else fly(gx + dir * 0.03, Math.random() < 0.5 ? 0.38 - Math.random() * 0.06 : 0.62 + Math.random() * 0.06, fast, { cy: curve * 1.4, h: 0.6, shot: 1, out: 'fora' });
      S.step.side = s.side;
    }
  }

  endStep(s, now) {
    const S = this.pit, B = S.ball;
    if (s.shot) S.setp = null;
    if (s.k === 'st') { S.step = null; const P = S.ps[s.tk]; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: P.x, y1: P.y, t0: now, t1: now + 140, cx: 0, cy: 0, h: 0, toId: s.tk }; S.car = null; return; }
    if (s.k !== 'fly') return;
    B.x = s.x1; B.y = s.y1; B.z = 0;
    if (s.out === 'gol') {
      S.car = null; S.flash = now + 900;
      S.cele = { side: s.side, until: now + 3000, x: s.side === 'h' ? 0.95 : 0.05, y: Math.random() < 0.5 ? 0.06 : 0.94 };
      S.queue = [{ k: 'wait', dur: 600 }, { k: 'ko', side: s.side === 'h' ? 'a' : 'h', dur: 400 }];
      return;
    }
    if (s.out === 'fora') { S.car = null; S.queue.unshift({ k: 'wait', dur: 350 }, { k: 'gk', side: s.side === 'h' ? 'a' : 'h' }); return; }
    if (s.out === 'trave') { // rebote: sobra para quem estiver mais perto
      const nb = Object.values(S.meta).filter(o => !o.off && o.pos !== 'GOL').sort((a, b) => Math.hypot(S.ps[a.id].x - B.x, S.ps[a.id].y - B.y) - Math.hypot(S.ps[b.id].x - B.x, S.ps[b.id].y - B.y))[0];
      if (nb) { const P = S.ps[nb.id]; S.step = { k: 'fly', x0: B.x, y0: B.y, x1: P.x, y1: P.y, t0: now, t1: now + 320, cx: 0, cy: 0, h: 0.1, toId: nb.id }; }
      return;
    }
    if (s.toId && S.meta[s.toId]) { S.car = s.toId; return; }
    S.car = null;
  }

  // escudos: cada cria pode subir a imagem que quiser para cada clube (vale para todas as carreiras)
  logosModal() {
    const s = this.st, groups = [['pl', 'Premier League'], ['sa', 'Serie A'], ['eu', 'Convidados europeus']];
    this.modal(`<h3>🖼️ Escudos dos clubes</h3><p class="muted">Escolha uma imagem do seu celular ou computador para cada clube; dá para recortar só o pedaço que interessa (ex.: um escudo de uma imagem com vários). Sem imagem, fica o escudo desenhado pelo jogo.</p>
      ${groups.map(([lg, n]) => `<h4>${n}</h4><div class="flg">${s.clubs.filter(c => c[1] === lg).map(c => `<div class="flg-c">${this.crest(c[0], true)}<small>${esc(c[3])}</small><button class="btn btn-ghost btn-sm" data-logo="${c[0]}">${s.logos[c[0]] ? 'Trocar' : 'Enviar'}</button>${s.logos[c[0]] ? `<button class="btn btn-ghost btn-sm" data-logodel="${c[0]}">✕</button>` : ''}</div>`).join('')}</div>`).join('')}
      <input type="file" id="flg-file" accept="image/png,image/jpeg,image/webp" hidden>
      <div class="fm-btns"><button class="btn btn-ghost" data-close>Fechar</button></div>`, true);
  }

  cropper(img) {
    const id = this.logoClub;
    this.modal(`<h3>✂️ Recorte para ${esc(this.club(id).name)}</h3><p class="muted">Arraste por cima da imagem para marcar só o escudo. Sem marcar nada, usa a imagem inteira.</p>
      <div class="fcrop"><canvas id="fcrop-cv"></canvas></div><div class="fcrop-pv"><canvas id="fcrop-pv" width="96" height="96"></canvas><span>prévia</span></div>
      <div class="fm-btns"><button class="btn btn-primary" data-a="cropgo">✅ Usar este escudo</button><button class="btn btn-ghost" data-a="logos">Voltar</button></div>`, true);
    const cv = $('#fcrop-cv'), box = cv.parentElement, maxW = Math.min(box.clientWidth || 600, 720), sc = Math.min(1, maxW / img.width, 460 / img.height);
    cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
    const g = cv.getContext('2d'); let sel = null, start = null;
    const draw = () => { g.clearRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
      if (sel) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, sel.x / sc, sel.y / sc, sel.w / sc, sel.h / sc, sel.x, sel.y, sel.w, sel.h); g.strokeStyle = '#ffd76a'; g.lineWidth = 2; g.strokeRect(sel.x, sel.y, sel.w, sel.h); }
      this.cropOut = this.makeLogo(img, sel ? { x: sel.x / sc, y: sel.y / sc, w: sel.w / sc, h: sel.h / sc } : { x: 0, y: 0, w: img.width, h: img.height }); };
    const pt = e => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(cv.width, (e.clientX - r.left) * cv.width / r.width)), Math.max(0, Math.min(cv.height, (e.clientY - r.top) * cv.height / r.height))]; };
    cv.addEventListener('pointerdown', e => { start = pt(e); cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!start) return; const [x, y] = pt(e); sel = { x: Math.min(start[0], x), y: Math.min(start[1], y), w: Math.abs(x - start[0]), h: Math.abs(y - start[1]) }; if (sel.w < 6 || sel.h < 6) sel = null; draw(); });
    cv.addEventListener('pointerup', () => { start = null; });
    draw();
  }

  makeLogo(img, r) {
    const size = 128, k = Math.min(size / r.w, size / r.h), w = Math.max(1, Math.round(r.w * k)), h = Math.max(1, Math.round(r.h * k));
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    out.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, w, h);
    const pv = document.getElementById('fcrop-pv');
    if (pv) { const g = pv.getContext('2d'); g.clearRect(0, 0, 96, 96); const q = Math.min(96 / w, 96 / h); g.drawImage(out, (96 - w * q) / 2, (96 - h * q) / 2, w * q, h * q); }
    let url = out.toDataURL('image/png');
    if (url.length > 150000) url = out.toDataURL('image/webp', 0.85);
    return url;
  }

  // atalhos no computador: 1–9/0 trocam de aba, P = Pronto, Esc fecha janelas
  keys(e) {
    if (!document.getElementById('fut') || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.key === 'Escape') { this.closeModal(); return; }
    if ((e.key === 'p' || e.key === 'P') && this.st && this.st.club) { const b = document.querySelector('#fut-top [data-a=ready]'); if (b) b.click(); return; }
    const i = '1234567890'.indexOf(e.key);
    if (i >= 0) { const tabs = [...document.querySelectorAll('#fut-tabs [data-tab]')]; if (tabs[i]) { tabs[i].click(); e.preventDefault(); } }
  }
}
