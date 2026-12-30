// Modo Treinador: painel de técnico (escritório), jogos ao vivo em texto (todos) e em 2D (só o seu).
// As regras ficam no servidor (futebol.js / fut-engine.js); aqui só desenhamos e mandamos as decisões.
import { play, vibrate } from './sound.js';
import { esc } from './stage.js';

const $ = s => document.querySelector(s);
const eur = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e6 ? `${s}€${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace('.0', '')} mi` : `${s}€${Math.round(a / 1000)} mil`; };
// v176: nome do tipo de gol (narração, faixa do gol)
const TPN = { colocado: 'colocado', cruzado: 'cruzado, no canto', forte: 'uma pancada', bico: 'de bico', trivela: 'de trivela', primeira: 'de primeira', voleio: 'de voleio', bicicleta: 'DE BICICLETA!', empurra: 'empurrando para a rede', bomba: 'uma bomba de fora da área', angulo: 'no ângulo, de fora da área', drible: 'depois de driblar a marcação', cavadinha: 'de cavadinha', cabeca_baixo: 'de cabeça, para baixo', contrape: 'de cabeça, no contrapé', peixinho: 'de peixinho', desvio: 'de cabeça, desviando', panenka: 'de cavadinha (Panenka)', paradinha: 'com paradinha', forte: 'uma pancada', canto: 'no canto', barreira_cima: 'por cima da barreira', barreira_baixo: 'por baixo da barreira', olimpico: 'OLÍMPICO, direto do escanteio!', contra: 'contra' };
const LG = { pl: { name: 'Premier League', flag: '🏴', short: 'PL' }, sa: { name: 'Serie A', flag: '🇮🇹', short: 'SA' }, de: { name: 'Bundesliga', flag: '🇩🇪', short: 'BL' }, dfb: { name: 'Copa da Alemanha', flag: '🏆', short: 'DFB' }, es: { name: 'LaLiga', flag: '🇪🇸', short: 'LL' }, fr: { name: 'Ligue 1', flag: '🇫🇷', short: 'L1' }, cdf: { name: 'Copa da França', flag: '🏆', short: 'CDF' }, pt: { name: 'Liga Portugal', flag: '🇵🇹', short: 'LP' }, tdp: { name: 'Taça de Portugal', flag: '🏆', short: 'TDP' }, nl: { name: 'Eredivisie', flag: '🇳🇱', short: 'ERE' }, knvb: { name: 'Copa da Holanda', flag: '🏆', short: 'KNVB' }, tr: { name: 'Süper Lig', flag: '🇹🇷', short: 'SL' }, tkp: { name: 'Copa da Turquia', flag: '🏆', short: 'TK' }, ar: { name: 'Liga Argentina', flag: '🇦🇷', short: 'ARG' }, cdr: { name: 'Copa do Rei', flag: '🏆', short: 'CDR' }, br: { name: 'Brasileirão', flag: '🇧🇷', short: 'BR' }, cb: { name: 'Copa do Brasil', flag: '🏆', short: 'CB' }, ucl: { name: 'Champions League', flag: '⭐', short: 'UCL' }, uel: { name: 'Europa League', flag: '🟠', short: 'UEL' }, uecl: { name: 'Conference League', flag: '🟩', short: 'UECL' }, bb: { name: 'Série B', flag: '🇧🇷', short: 'Série B' }, eu: { name: 'Convidados europeus', flag: '🌍', short: 'EU' }, lib: { name: 'Libertadores', flag: '🏆', short: 'LIB' }, sul: { name: 'Sul-Americana', flag: '🟢', short: 'SUL' }, am: { name: 'Convidados sul-americanos', flag: '🌎', short: 'AM' }, lc: { name: 'Copa da Liga Inglesa', flag: '🏆', short: 'CLI' }, ci: { name: 'Coppa Italia', flag: '🏆', short: 'CI' }, ch: { name: 'Championship', flag: '🏴', short: 'EFL' }, fa: { name: 'FA Cup', flag: '🏆', short: 'FA' }, po: { name: 'Play-off da Championship', flag: '⬆️', short: 'PO' }, ic: { name: 'Copa Intercontinental', flag: '🌍', short: 'INT' }, cwc: { name: 'Mundial de Clubes', flag: '🌐', short: 'MUN' }, wd: { name: 'Convidados do Mundial', flag: '🌏', short: 'MUN' } };
// v156: câmera inicial. Salva: usa a salva (3D só se a última vez não travou). Sem escolha: 3D no PC com WebGL, TV no celular.
try { addEventListener('pagehide', () => { try { if (+localStorage.getItem('mdc_fut_3dtry')) localStorage.setItem('mdc_fut_3dtry', '0'); } catch { /* */ } }); } catch { /* */ } // v169: fechar/recarregar a página normalmente não conta como 3D travado
function camStart() {
  try {
    const c = localStorage.getItem('mdc_fut_cam'), tried = +localStorage.getItem('mdc_fut_3dtry') || 0;
    const gl = () => { try { const cv = document.createElement('canvas'); return !!(cv.getContext('webgl2') || cv.getContext('webgl')); } catch { return false; } };
    const want = c === 'top' || c === 'tv' || c === '3d' ? c : (innerWidth >= 1000 && !matchMedia('(pointer: coarse)').matches ? '3d' : 'tv');
    void want; /* v196: pedido do dono — a partida sempre começa no 3D (quando o aparelho tem WebGL) */
    /* v177: o 3D salvo abre sempre (a marca de travamento fazia voltar para a TV em quase toda partida) */
    return gl() ? '3d' : 'tv';
  } catch { return 'tv'; }
}
const LGS = ['pl', 'ch', 'sa', 'de', 'es', 'fr', 'pt', 'nl', 'tr', 'br', 'bb', 'ar'], DOMK = { pl: 'lc', ch: 'fa', sa: 'ci', de: 'dfb', es: 'cdr', fr: 'cdf', pt: 'tdp', nl: 'knvb', tr: 'tkp', br: 'cb', bb: 'cb' }, DOMKS = ['lc', 'ci', 'dfb', 'cdr', 'cdf', 'tdp', 'knvb', 'tkp', 'cb'];
const EUR_L = ['pl', 'ch', 'sa', 'de', 'es', 'fr', 'pt', 'nl', 'tr']; // v155: ligas europeias nos seletores
const isLeague = k => LGS.includes(k);
// nome da noite extra (meio de semana da Championship, play-off, FA Cup, Mundiais)
const xNight = s => (s.xk === 'mid' ? (/Play-off/.test(s.xstage || '') ? '⬆️ Play-off da Championship' : '🏴 Championship no meio de semana') : s.xk === 'fa' ? '🏆 Emirates FA Cup' : s.xk === 'ic' ? '🌍 Copa Intercontinental' : s.xk === 'cwc' ? '🌐 Mundial de Clubes' : '🏆 Noite de copa');
const FORMS = { '4-4-2': [4, 4, 2], '4-3-3': [4, 3, 3], '4-2-3-1': [4, 5, 1], '4-1-4-1': [4, 5, 1], '3-5-2': [3, 5, 2], '3-4-3': [3, 4, 3], '5-3-2': [5, 3, 2], '5-4-1': [5, 4, 1],
  '4-1-2-1-2': [4, 4, 2], '4-4-1-1': [4, 4, 2], '4-3-2-1': [4, 5, 1], '4-5-1': [4, 5, 1], '4-2-2-2': [4, 4, 2], '3-4-1-2': [3, 5, 2], '3-4-2-1': [3, 6, 1], '5-2-3': [5, 2, 3] };
// instruções de time (iguais às do servidor)
const INSTR = [['line', '📏 Linha defensiva', [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']]], ['tempo', '⏱️ Ritmo', [['lento', 'Cadenciado'], ['normal', 'Normal'], ['rapido', 'Acelerado']]],
  ['width', '↔️ Largura', [['fechado', 'Fechado'], ['normal', 'Normal'], ['aberto', 'Pelas pontas']]], ['pass', '🎯 Passe', [['curto', 'Curto'], ['misto', 'Misto'], ['direto', 'Bola longa']]], ['ckR', '🚩 Escanteio', [['misto', 'Variado'], ['1pau', '1º pau'], ['2pau', '2º pau'], ['area', 'Marca do pênalti'], ['curto', 'Curto']]], ['fkR', '🦶 Falta perto da área', [['misto', 'Variada'], ['direta', 'Chute direto'], ['cruzada', 'Cruzada'], ['ensaiada', 'Ensaiada']]], ['tf', '🟨 Falta tática', [['nao', 'Nunca'], ['normal', 'Às vezes'], ['sim', 'Parar o contra-ataque']]], ['cruz', '📐 Cruzamento', [['misto', 'Variado'], ['alto', 'Alto (cabeça)'], ['rasteiro', 'Rasteiro']]], ['mk', '🧲 Craque deles', [['nao', 'Zona'], ['sim', 'Marcação individual']]], ['perda', '🔄 Ao perder a bola', [['normal', 'Normal'], ['contra', 'Contrapressão'], ['recompor', 'Recompor']]], ['gkd', '🧤 Reposição do goleiro', [['misto', 'Variada'], ['curta', 'Curta'], ['longa', 'Longa']]]];
// instruções agrupadas na tela (recolhíveis)
const INS_GRP = [['ball', '⚽ Com a bola', ['tempo', 'width', 'pass', 'cruz', 'gkd']], ['def', '🛡️ Sem a bola', ['line', 'perda', 'mk', 'tf']], ['sp', '🚩 Bola parada', ['ckR', 'fkR']]];
const INSTR_TIP = { cruz: 'Alto: mais gols de cabeça (bom com centroavante forte no alto). Rasteiro: bola no chão para quem chega de frente.', mk: 'Um volante ou zagueiro gruda no melhor atacante deles: ele finaliza bem menos, mas o seu meio fica com um a menos.', perda: 'Contrapressão: 3 apertam logo quem roubou (corta contra-ataques, cansa mais). Recompor: todo mundo volta para o lugar (seguro, mas o time chega com menos gente no ataque).', gkd: 'Curta: tiro de meta e reposição com os zagueiros. Longa: chutão para o meio-campo.', tf: 'No contra-ataque do rival, alguém derruba o portador e leva amarelo. Corta muitas chances, mas enche o time de cartões (e o 2º amarelo expulsa).', ckR: 'Para onde vai o escanteio. Curto: toca para um companheiro perto da bandeirinha e ele cruza. Junto com o alvo da bola parada escolhido abaixo.', fkR: 'Falta perto da área: chute direto do cobrador, cruzada para o alvo cabecear, ou jogada ensaiada (rola para um companheiro bater).', line: 'Baixa: defende melhor e sofre menos contra-ataque, mas ataca menos. Alta: ganha o meio, mas deixa espaço nas costas.', tempo: 'Acelerado: mais finalizações e cansa mais. Cadenciado: segura a bola e cansa menos.', width: 'Pelas pontas: mais cruzamentos e escanteios. Fechado: protege o meio.', pass: 'Bola longa: forte no contra-ataque. Curto: domina o meio-campo.' };
// campo da tática: quadro do time (x = profundidade, y = largura) <-> % da tela (o próprio gol embaixo)
const xyToPct = ([x, y]) => [6 + y * 88, 95 - x * 115];
const pctToXY = (l, t) => [(95 - t) / 115, (l - 6) / 88];
const STYLES = [['defensivo', '🛡️ Defensivo'], ['equilibrado', '⚖️ Equilibrado'], ['ofensivo', '⚔️ Ofensivo'], ['contra', '⚡ Contra-ataque'], ['posse', '🎯 Toque de bola']];
const POSN = { GOL: 'GOL', DEF: 'DEF', MEI: 'MEI', ATA: 'ATA' };
// posições detalhadas por setor e o nome de cada uma
const PPG = { GOL: ['GOL'], DEF: ['ZAG', 'LD', 'LE'], MEI: ['VOL', 'MC', 'MEI', 'MD', 'ME'], ATA: ['PD', 'PE', 'SA', 'CA'] };
const PPN = { GOL: 'Goleiro', ZAG: 'Zagueiro', LD: 'Lateral-direito', LE: 'Lateral-esquerdo', VOL: 'Volante', MC: 'Meio-campo', MEI: 'Meia', MD: 'Meia-direita', ME: 'Meia-esquerda', PD: 'Ponta-direita', PE: 'Ponta-esquerda', SA: 'Segundo atacante', CA: 'Centroavante' };
// ordenar o mercado (o servidor ordena antes de cortar em 80)
// sigla da função no cartão do campo (a padrão não mostra)
const FN_S = { lib: 'Líbero', zsai: 'Constr.', xer: 'Xerife', lof: 'Ala', ldf: 'Def.', lin: 'Invert.', des: 'Destr.', reg: 'Regista', box: 'B2B', arm: 'Armador', dez: '10', som: 'Sombra', minv: 'Invert.', pinv: 'Invert.', apl: 'Atac.', f9: 'Falso 9', area: 'Área', piv: 'Pivô', pt: 'Ponta' };
const YTF = { eq: 'Equilibrado', atq: 'Finalização', def: 'Marcação', pas: 'Passe e visão', fis: 'Físico', gol: 'Goleiro', at: '🎯 Atributo', pos: 'Nova posição' }, YMAX = 20;
// v140: atributos que cada função mais usa (mostrados na janela de funções com o valor do jogador)
const ROLE_AT = { gol: ['ref', 'sai', 'pos', 'cmp'], lib: ['sai', 'pes', 'vel', 'dec'], zag: ['des', 'cab', 'pos', 'for'], zsai: ['psc', 'psl', 'cmp', 'des'], xer: ['for', 'cab', 'des', 'agi'],
  lat: ['des', 'cru', 'res', 'vel'], lof: ['cru', 'ace', 'res', 'dri'], ldf: ['des', 'pos', 'for', 'cab'], lin: ['psc', 'vis', 'dec', 'des'],
  vol: ['des', 'pos', 'psc', 'res'], des: ['des', 'for', 'res', 'agi'], reg: ['psl', 'vis', 'psc', 'cmp'], mc: ['psc', 'res', 'dec', 'des'], box: ['res', 'fin', 'des', 'ace'], arm: ['psl', 'vis', 'psc', 'dec'],
  mei: ['vis', 'psc', 'dri', 'fin'], dez: ['vis', 'dri', 'bpa', 'cmp'], som: ['fin', 'pos', 'ace', 'cmp'], ala: ['cru', 'res', 'ace', 'psc'], minv: ['dri', 'vis', 'fin', 'psc'],
  pt: ['dri', 'ace', 'cru', 'vel'], pinv: ['dri', 'fin', 'agi', 'ace'], apl: ['fin', 'ace', 'pos', 'dri'], sa: ['fin', 'dri', 'vis', 'cmp'], f9: ['vis', 'psc', 'dri', 'dec'],
  ca: ['fin', 'cab', 'pos', 'cmp'], area: ['fin', 'cab', 'pos', 'for'], piv: ['for', 'cab', 'psc', 'cmp'] };
const A16N = Object.fromEntries(A16.map(([k, n]) => [k, n]));
const MSORT = [['ovr', '⭐ Maior nota'], ['val', '💶 Mais barato'], ['val_d', '💰 Mais caro'], ['age', '🧒 Mais novo'], ['age_d', '🧓 Mais velho'], ['pot', '💎 Maior potencial']];
const TABS = [['live', '📺 Ao vivo'], ['club', '🏠 Clube'], ['squad', '👕 Elenco'], ['tactic', '📋 Tática'], ['market', '🛒 Mercado'], ['youth', '🌱 Base'], ['stadium', '🏟️ Estádio'], ['board', '🏛️ Diretoria'], ['table', '📊 Tabela'], ['cups', '🏆 Copas'], ['cal', '📅 Calendário'], ['career', '🎖️ Carreira'], ['news', '📰 Notícias']];
// confirmação que não trava: se o navegador bloqueou as caixas de diálogo ("não permitir mais diálogos"), confirm() devolve falso na hora sem mostrar nada — aí vale o toque
const sure = msg => { const t0 = performance.now(); let r = false; try { r = window.confirm(msg); } catch { return true; } return r || performance.now() - t0 < 60; };
// situação do jogador ao lado do nome: machucado, suspenso (vermelho ou 3 amarelos), pendurado (2 amarelos) e fadiga acumulada
const stIco = p => p.cv && !p.inj ? '<i class="fst" title="Convocado para a seleção (volta na rodada seguinte)">🌍</i>' : p.inj ? `<i class="fst inj" title="Machucado (${p.inj} rodada${p.inj > 1 ? 's' : ''})">✚</i>` : p.sus ? (p.susK === 'y' ? '<i class="fst y3" title="Suspenso: 3 amarelos"><b></b><b></b><b></b></i>' : '<i class="fst red" title="Suspenso: cartão vermelho"><b></b></i>')
  : `${(p.yc || 0) % 3 === 2 ? '<i class="fst y2" title="Pendurado: mais um amarelo e está suspenso"><b></b><b></b></i>' : ''}${(p.ld || 0) >= 4 ? '<i class="fst tired" title="Fadiga acumulada: precisa descansar uma rodada">🪫</i>' : ''}`;
// mini gráfico de linha (SVG) para evolução de nota, geral e valor
const spark = (vals, lab, col, fmt) => {
  const v = vals.filter(x => x != null && isFinite(x)); if (v.length < 2) return `<div class="fspk"><small class="muted">${lab}: ainda sem histórico</small></div>`;
  const W = 150, H = 38, mn = Math.min(...v), mx = Math.max(...v), rg = mx - mn || 1, st = W / (v.length - 1);
  const pts = v.map((x, k) => `${(k * st).toFixed(1)},${(H - 4 - (x - mn) / rg * (H - 8)).toFixed(1)}`).join(' ');
  const last = v[v.length - 1], d = last - v[0];
  return `<div class="fspk"><small class="muted">${lab}</small><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><polyline fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" points="${pts}"/><circle cx="${W}" cy="${pts.split(' ').pop().split(',')[1]}" r="2.6" fill="${col}"/></svg><b>${fmt(last)}</b> <small class="${d > 0 ? 'pos' : d < 0 ? 'neg' : 'muted'}">${d > 0 ? '▲' : d < 0 ? '▼' : '='} ${fmt(Math.abs(d))}</small></div>`;
};
const LOGO_GROUPS = [['pl', 'Premier League'], ['ch', 'Championship'], ['sa', 'Serie A'], ['de', 'Bundesliga'], ['es', 'LaLiga'], ['fr', 'Ligue 1'], ['pt', 'Liga Portugal'], ['nl', 'Eredivisie'], ['tr', 'Süper Lig'], ['br', 'Brasileirão'], ['bb', 'Série B'], ['ar', 'Liga Argentina'], ['eu', 'Convidados europeus'], ['am', 'Convidados sul-americanos'], ['wd', 'Convidados do Mundial']];
// zonas da tabela: [cor, de, até (negativo = os N últimos), o que vale] — vagas do formato novo das copas
const ZONES = {
  pl: [['ucl', 1, 5, 'Champions League'], ['uel', 6, 7, 'Europa League'], ['uecl', 8, 8, 'Conference League'], ['rel', 18, -3, 'caem para a Championship']],
  es: [['ucl', 1, 4, 'Champions League'], ['uel', 5, 6, 'Europa League'], ['uecl', 7, 7, 'Conference League']],
  sa: [['ucl', 1, 4, 'Champions League'], ['uel', 5, 6, 'Europa League'], ['uecl', 7, 7, 'Conference League']],
  de: [['ucl', 1, 4, 'Champions League'], ['uel', 5, 6, 'Europa League'], ['uecl', 7, 7, 'Conference League']],
  fr: [['ucl', 1, 3, 'Champions League'], ['uel', 4, 5, 'Europa League'], ['uecl', 6, 6, 'Conference League']],
  pt: [['ucl', 1, 2, 'Champions League'], ['uel', 3, 4, 'Europa League'], ['uecl', 5, 5, 'Conference League']],
  nl: [['ucl', 1, 2, 'Champions League'], ['uel', 3, 4, 'Europa League'], ['uecl', 5, 5, 'Conference League']],
  tr: [['ucl', 1, 2, 'Champions League'], ['uel', 3, 3, 'Europa League'], ['uecl', 4, 4, 'Conference League']],
  br: [['lib', 1, 6, 'Libertadores'], ['sul', 7, 13, 'Sul-Americana'], ['rel', 17, -4, 'caem para a Série B']],
  ar: [['lib', 1, 6, 'Libertadores'], ['sul', 7, 13, 'Sul-Americana']],
  ch: [['up', 1, 2, 'sobem para a Premier League'], ['po', 3, 6, 'play-off de acesso']],
  bb: [['up', 1, 4, 'sobem para a Série A']]
};
const ZNOTE = { pl: 'Campeão da FA Cup vai à Europa League e o da Copa da Liga à Conference', es: 'Campeão da Copa do Rei leva a última vaga da Europa League', sa: 'Campeão da Coppa Italia leva a última vaga da Europa League', de: 'Campeão da Copa da Alemanha leva a última vaga da Europa League', fr: 'Campeão da Copa da França leva a última vaga da Europa League', pt: 'Campeão da Taça de Portugal leva a última vaga da Europa League · sem rebaixamento', nl: 'Campeão da Copa da Holanda leva a última vaga da Europa League · sem rebaixamento', tr: 'Campeão da Copa da Turquia leva a vaga da Europa League · sem rebaixamento', br: 'Campeão da Copa do Brasil também vai à Libertadores', ar: 'Turno único, sem rebaixamento', ch: '46 rodadas · ninguém cai da Championship', bb: 'Ninguém cai da Série B' };
const PSTL = new Set(['pl', 'es', 'sa', 'de', 'ch', 'br', 'bb']); /* v206: Brasileirão A e B */ // v179: ligas com tabela no estilo das artes de TV
const FEM = new Set(['cha', 'juv', 'rom', 'laz', 'fio', 'ata', 'udi', 'int', 'ldu']);
const CUPK = ['ucl', 'uel', 'uecl', 'lib', 'sul'];
// datas da temporada (só para o calendário): 1ª rodada no sábado 8/8 (de 2026), uma por semana, pausa de 2 semanas depois da 19ª;
// Brasil e Argentina jogam no domingo; noite de copa na quarta antes da rodada
const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
const DSEM = ['DOMINGO', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO'];
const SUNLG = new Set(['br', 'bb', 'ar']);
function seasonStart(y) { const d = new Date(y, 7, 8, 12); while (d.getDay() !== 6) d.setDate(d.getDate() + 1); return d; }
function roundDate(y, r, lg, cup) { const d = seasonStart(y); d.setDate(d.getDate() + r * 7 + (r >= 19 ? 14 : 0) + (cup ? -3 : SUNLG.has(lg) ? 1 : 0)); return d; }
const dkey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
// bandeira do país do jogador (códigos de 2 letras; Inglaterra, Escócia e País de Gales com a bandeira própria)
const NATSP = { ENG: '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}', SCO: '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}', WAL: '\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}', NIR: '\u{1F1EC}\u{1F1E7}', XK: '\u{1F1FD}\u{1F1F0}' };
// fase da copa continental no dia d (nas copas de grupos e na Conference, a fase inicial começa mais tarde)
function cupStageTxt(C, k, d) {
  const c = C && C[k];
  if (c && c.first != null && d >= c.first && d < c.first + c.nmd) return `${c.grp ? 'Fase de grupos' : 'Fase de liga'} · ${d - c.first + 1}ª rodada`;
  return C && C.stages ? C.stages[d] : '';
}
const flagOf = c => !c ? '' : NATSP[c] || (c.length === 2 ? String.fromCodePoint(...[...c.toUpperCase()].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) : '');
// a bandeira é uma imagem (o Windows mostra só as letras quando a bandeira vem como emoji)
const natF = p => (p && p.nat ? `<i class="fnat f-${p.nat.toLowerCase()}" title="${p.nat}"></i>` : '');
const DO = id => (FEM.has(id) ? 'da' : 'do'), OA = id => (FEM.has(id) ? 'a' : 'o');
const ovrCls = o => (o >= 85 ? 'o5' : o >= 78 ? 'o4' : o >= 70 ? 'o3' : o >= 62 ? 'o2' : 'o1');
const slotsOf = f => { const x = FORMS[f] || FORMS['4-3-3']; return ['GOL', ...Array(x[0]).fill('DEF'), ...Array(x[1]).fill('MEI'), ...Array(x[2]).fill('ATA')]; };
// atributos: Ataque, Defesa, Passe, Físico, Goleiro
const ATN = [['ATQ', 'Ataque'], ['DEF', 'Defesa'], ['PAS', 'Passe'], ['FÍS', 'Físico'], ['GOL', 'Goleiro']];
const atCol = v => (v >= 85 ? '#ffd76a' : v >= 78 ? '#4fd18b' : v >= 70 ? '#8fe08a' : v >= 60 ? '#d7d98b' : '#e08a7a');
const atCell = (v, gk) => (gk === false ? '<td class="fat">–</td>' : `<td class="fat"><i style="--v:${v};--c:${atCol(v)}">${v}</i></td>`);
// uniformes de verdade: [camisa, detalhe, desenho (s liso, v listras, h metade, l mangas), calção]
const KIT = {
  // v155: Liga Portugal
  bra: ['#e2001a', '#ffffff', 'l', '#ffffff'], vsc: ['#ffffff', '#111111', 's', '#111111'], fam: ['#1f4fa3', '#ffffff', 's', '#1f4fa3'], scl: ['#e2001a', '#ffffff', 's', '#ffffff'],
  aro: ['#fdd835', '#0b2a5b', 's', '#0b2a5b'], gvi: ['#e2001a', '#0b2a5b', 's', '#0b2a5b'], mor: ['#00843d', '#ffffff', 's', '#00843d'], rav: ['#00843d', '#ffffff', 'v', '#ffffff'],
  etl: ['#ffd200', '#1d3f8f', 'v', '#1d3f8f'], cpi: ['#111111', '#ffffff', 's', '#111111'], eam: ['#e2001a', '#00843d', 'v', '#ffffff'], cdn: ['#111111', '#ffffff', 'v', '#111111'],
  alv: ['#e2001a', '#ffffff', 's', '#111111'], mrt: ['#e2001a', '#00843d', 'v', '#ffffff'], adv: ['#111111', '#ffffff', 's', '#111111'],
  // Eredivisie
  fey: ['#e2001a', '#ffffff', 'h', '#111111'], azk: ['#e30613', '#ffffff', 's', '#ffffff'], twe: ['#e2001a', '#ffffff', 's', '#ffffff'], utr: ['#d71920', '#ffffff', 's', '#ffffff'],
  nec: ['#c8102e', '#00843d', 'h', '#111111'], gae: ['#e2001a', '#fdd835', 'b', '#e2001a'], hee: ['#1d4ed8', '#ffffff', 'v', '#ffffff'], gro: ['#00843d', '#ffffff', 's', '#ffffff'],
  spa: ['#e2001a', '#ffffff', 'v', '#111111'], fsi: ['#ffd200', '#00843d', 's', '#00843d'], pec: ['#1d4ed8', '#ffffff', 's', '#ffffff'], exc: ['#e2001a', '#111111', 'v', '#111111'],
  tel: ['#ffffff', '#1d4ed8', 's', '#1d4ed8'], ado: ['#ffd200', '#00843d', 'h', '#00843d'], cmb: ['#ffd200', '#1d4ed8', 's', '#1d4ed8'], wil: ['#e2001a', '#1d3f8f', 'z', '#1d3f8f'],
  // Süper Lig
  bjk: ['#111111', '#ffffff', 'v', '#111111'], trb: ['#8b1538', '#00a0e3', 'v', '#8b1538'], bsk: ['#ff6a13', '#1d3f8f', 's', '#1d3f8f'], sms: ['#e2001a', '#ffffff', 's', '#e2001a'],
  goz: ['#fdd835', '#e2001a', 'v', '#e2001a'], kas: ['#1d3f8f', '#ffffff', 's', '#1d3f8f'], kny: ['#00843d', '#ffffff', 's', '#00843d'], aln: ['#ff8200', '#00843d', 's', '#00843d'],
  riz: ['#00843d', '#1d4ed8', 'v', '#00843d'], gzt: ['#e2001a', '#111111', 'v', '#111111'], eyp: ['#7b2c8f', '#fdd835', 's', '#7b2c8f'], amd: ['#e2001a', '#00843d', 'v', '#ffffff'],
  crm: ['#e2001a', '#111111', 'v', '#111111'], koc: ['#00843d', '#111111', 'v', '#111111'], gnc: ['#e2001a', '#111111', 'h', '#111111'], erz: ['#1d4ed8', '#ffffff', 's', '#ffffff'],
  // Championship
  whu: ['#7a263a', '#1bb1e7', 'l', '#ffffff'], wol: ['#fdb913', '#231f20', 's', '#231f20'], bur: ['#6c1d45', '#99d6ea', 'l', '#ffffff'], sou: ['#d71920', '#ffffff', 'v', '#111111'],
  mbr: ['#e11b22', '#ffffff', 's', '#e11b22'], nor: ['#fff200', '#00a650', 's', '#00a650'], shu: ['#ee2737', '#ffffff', 'v', '#111111'], wba: ['#122f67', '#ffffff', 'v', '#ffffff'],
  bir: ['#1d3fa4', '#ffffff', 's', '#ffffff'], wat: ['#fbee23', '#ed2127', 's', '#111111'], der: ['#ffffff', '#111111', 's', '#111111'], car: ['#0070b5', '#ffffff', 's', '#0070b5'],
  brc: ['#e21b1b', '#ffffff', 's', '#ffffff'], stk: ['#e03a3e', '#ffffff', 'v', '#ffffff'], bla: ['#009ee0', '#ffffff', 'h', '#ffffff'], swa: ['#ffffff', '#111111', 's', '#ffffff'],
  wre: ['#d71920', '#ffffff', 's', '#ffffff'], mlw: ['#001d5e', '#ffffff', 's', '#ffffff'], qpr: ['#1d5ba4', '#ffffff', 'z', '#ffffff'], pne: ['#ffffff', '#1b2a4a', 's', '#1b2a4a'],
  cht: ['#d4021d', '#ffffff', 's', '#ffffff'], pom: ['#001489', '#ffffff', 's', '#ffffff'], bwfc: ['#ffffff', '#1b2a5c', 's', '#1b2a5c'], lin: ['#d71920', '#ffffff', 'v', '#111111'],
  // convidados dos Mundiais
  hil: ['#0047ab', '#ffffff', 's', '#ffffff'], nas: ['#ffd700', '#0033a0', 's', '#0033a0'], ahl: ['#00843d', '#ffffff', 's', '#ffffff'], ura: ['#e60012', '#111111', 's', '#ffffff'],
  uls: ['#0b3d91', '#ffcc00', 's', '#0b3d91'], ahy: ['#c8102e', '#ffffff', 's', '#ffffff'], pyr: ['#1a2f6b', '#7bb0e0', 's', '#1a2f6b'], ept: ['#e30613', '#ffd200', 'v', '#e30613'],
  sdw: ['#ffd700', '#00843d', 's', '#00843d'], mty: ['#002d72', '#ffffff', 'v', '#002d72'], caz: ['#0047bb', '#ffffff', 'b', '#0047bb'], pac: ['#003f7d', '#ffffff', 'h', '#003f7d'],
  mia: ['#f7b5cd', '#231f20', 's', '#f7b5cd'], sea: ['#5d9741', '#236192', 's', '#236192'], auc: ['#002d62', '#ffffff', 's', '#002d62'],
  // Ligue 1
  asm: ['#e2001a', '#ffffff', 'd', '#ffffff'], lil: ['#e01e13', '#1f2d5c', 's', '#1f2d5c'], ol: ['#ffffff', '#1d3f8f', 's', '#ffffff'], rcl: ['#ffd200', '#e3071c', 's', '#111111'],
  ogn: ['#e30613', '#111111', 'v', '#111111'], ren: ['#e13327', '#111111', 's', '#111111'], str: ['#0063b1', '#ffffff', 's', '#0063b1'], tfc: ['#5b2d8e', '#ffffff', 's', '#5b2d8e'],
  sb29: ['#e30613', '#ffffff', 's', '#e30613'], pfc: ['#16264d', '#7fbde9', 's', '#16264d'], lor: ['#f37021', '#111111', 's', '#111111'], aux: ['#ffffff', '#1f66b4', 's', '#ffffff'],
  sco: ['#111111', '#ffffff', 'v', '#111111'], hac: ['#00a1e0', '#0d2d5c', 'h', '#0d2d5c'], tro: ['#0072bc', '#ffffff', 's', '#0072bc'], lms: ['#e30613', '#f9d300', 's', '#e30613'],
  fla: ['#c8102e', '#111111', 'z', '#ffffff'], pal: ['#006437', '#ffffff', 's', '#ffffff'], bot: ['#111111', '#ffffff', 'v', '#111111'], cru: ['#0033a0', '#ffffff', 's', '#ffffff'],
  cam: ['#111111', '#ffffff', 'v', '#111111'], flu: ['#7a0026', '#00613c', 'v', '#ffffff'], sao: ['#ffffff', '#d50000', 'z', '#ffffff'], cor: ['#ffffff', '#111111', 's', '#111111'],
  sci: ['#e30613', '#ffffff', 's', '#ffffff'], gre: ['#0d80bf', '#111111', 'v', '#111111'], bah: ['#ffffff', '#0047ab', 'l', '#0047ab'], san: ['#ffffff', '#111111', 's', '#ffffff'],
  vas: ['#111111', '#ffffff', 'c', '#111111'], rbb: ['#ffffff', '#d6001c', 'l', '#ffffff'], cap: ['#c8102e', '#111111', 'v', '#111111'], cfc: ['#ffffff', '#00543c', 'z', '#111111'],
  vit: ['#d50000', '#111111', 'z', '#ffffff'], mir: ['#ffd200', '#00843d', 'l', '#00843d'], rem: ['#0b1e4f', '#ffffff', 's', '#ffffff'], cha: ['#00843d', '#ffffff', 's', '#ffffff'],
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
  sas: ['#00a752', '#111111', 'v', '#111111'], tor: ['#8a1e03', '#ffffff', 's', '#ffffff'], udi: ['#111111', '#ffffff', 'v', '#111111'], ven: ['#111111', '#f37021', 'l', '#111111'],
  // convidados sul-americanos (d: faixa diagonal, b: faixa horizontal no peito)
  riv: ['#ffffff', '#e30613', 'd', '#111111'], boc: ['#0033a0', '#ffd100', 'b', '#0033a0'], rac: ['#75aadb', '#ffffff', 'v', '#111111'], est: ['#e30613', '#ffffff', 'v', '#111111'],
  rcn: ['#0033a0', '#ffd100', 'v', '#0033a0'], lan: ['#7a1f2b', '#ffffff', 's', '#7a1f2b'], pen: ['#ffd100', '#111111', 'v', '#111111'], nac: ['#ffffff', '#0033a0', 's', '#0033a0'],
  atn: ['#009a44', '#ffffff', 'v', '#ffffff'], dim: ['#e30613', '#0033a0', 's', '#0033a0'], jun: ['#e30613', '#ffffff', 'v', '#ffffff'], coc: ['#ffffff', '#111111', 's', '#111111'],
  uch: ['#0033a0', '#e30613', 's', '#ffffff'], cer: ['#0033a0', '#c8102e', 'v', '#ffffff'], oli: ['#ffffff', '#111111', 'b', '#ffffff'], ldu: ['#ffffff', '#003da5', 's', '#ffffff'],
  idv: ['#111111', '#0047ab', 'v', '#111111'], bsc: ['#ffd100', '#111111', 's', '#111111'], uni: ['#f3e5c0', '#7a0026', 's', '#f3e5c0'], blv: ['#75aadb', '#ffffff', 's', '#ffffff'],
  // Série B
  for: ['#c8102e', '#0033a0', 'z', '#0033a0'], cea: ['#111111', '#ffffff', 'v', '#111111'], spo: ['#c8102e', '#111111', 'z', '#111111'], jdu: ['#00843d', '#ffffff', 'v', '#ffffff'],
  cui: ['#ffd200', '#00843d', 's', '#00843d'], nov: ['#ffd200', '#111111', 's', '#111111'], goi: ['#00843d', '#ffffff', 's', '#ffffff'], cri: ['#ffd200', '#111111', 'v', '#111111'],
  acg: ['#c8102e', '#111111', 'v', '#111111'], vno: ['#c8102e', '#ffffff', 's', '#ffffff'], ame: ['#00843d', '#111111', 's', '#ffffff'], ava: ['#1e5aa8', '#ffffff', 'v', '#1e5aa8'],
  crb: ['#c8102e', '#ffffff', 'v', '#ffffff'], ope: ['#111111', '#ffffff', 'v', '#111111'], nau: ['#c8102e', '#ffffff', 'v', '#ffffff'], bsp: ['#c8102e', '#ffffff', 'v', '#111111'],
  lon: ['#4fa3d9', '#ffffff', 's', '#ffffff'], pon: ['#ffffff', '#111111', 's', '#111111'], ath: ['#111111', '#ffffff', 'v', '#111111'], sbe: ['#ffd200', '#111111', 'v', '#111111'],
  // Bundesliga
  rbl: ['#ffffff', '#dd0741', 's', '#ffffff'], vfb: ['#ffffff', '#e32219', 'b', '#ffffff'], scf: ['#e2001a', '#111111', 's', '#111111'], tsg: ['#1961b5', '#ffffff', 's', '#1961b5'],
  bmg: ['#ffffff', '#00a650', 's', '#ffffff'], svw: ['#1d9053', '#ffffff', 's', '#1d9053'], m05: ['#c3141e', '#ffffff', 's', '#c3141e'], fcu: ['#d4011d', '#ffffff', 's', '#ffffff'],
  fca: ['#ffffff', '#ba3733', 'v', '#ffffff'], koe: ['#ffffff', '#ed1c24', 's', '#ffffff'], hsv: ['#ffffff', '#0a3f86', 's', '#e2001a'], s04: ['#004d9d', '#ffffff', 's', '#ffffff'],
  sve: ['#111111', '#ffffff', 's', '#111111'], pad: ['#0057a8', '#111111', 's', '#0057a8'],
  // LaLiga
  bil: ['#ee2523', '#ffffff', 'v', '#111111'], bet: ['#00954c', '#ffffff', 'v', '#ffffff'], rso: ['#0067b1', '#ffffff', 'v', '#ffffff'], val: ['#ffffff', '#111111', 's', '#111111'],
  sev: ['#ffffff', '#d6001c', 's', '#ffffff'], clt: ['#8ac3ee', '#ffffff', 's', '#ffffff'], osa: ['#d91a21', '#0a346f', 's', '#0a346f'], ray: ['#ffffff', '#e30613', 'b', '#ffffff'],
  esp: ['#0072ce', '#ffffff', 'v', '#0072ce'], get: ['#005999', '#ffffff', 's', '#005999'], ala: ['#0060a9', '#ffffff', 'v', '#ffffff'], elc: ['#ffffff', '#00843d', 'b', '#ffffff'],
  dep: ['#0055a5', '#ffffff', 'v', '#0055a5'], lev: ['#0b3d91', '#a50044', 'v', '#0b3d91'], mal: ['#3a7fc1', '#ffffff', 'v', '#0b3d91'], rcs: ['#ffffff', '#00833e', 's', '#111111'],
  // Liga Argentina
  vel: ['#ffffff', '#0033a0', 'b', '#ffffff'], ind: ['#e30613', '#ffffff', 's', '#0033a0'], slo: ['#0033a0', '#e30613', 'v', '#0033a0'], tal: ['#0b2a5b', '#ffffff', 'v', '#0b2a5b'],
  arg: ['#e30613', '#ffffff', 'd', '#ffffff'], bel: ['#75c6ef', '#ffffff', 's', '#111111'], hur: ['#ffffff', '#e30613', 's', '#ffffff'], nob: ['#e30613', '#111111', 'h', '#111111'],
  pla: ['#ffffff', '#5b3a1e', 'b', '#5b3a1e'], usf: ['#e30613', '#ffffff', 'v', '#111111'], ira: ['#0b2a5b', '#ffffff', 's', '#0b2a5b'], tig: ['#0033a0', '#e30613', 'b', '#0033a0'],
  gim: ['#ffffff', '#0b2a5b', 'b', '#0b2a5b'], dyj: ['#ffd200', '#00843d', 'v', '#00843d'], ins: ['#e30613', '#ffffff', 'v', '#ffffff'], ban: ['#00843d', '#ffffff', 'v', '#ffffff'],
  atu: ['#75c6ef', '#ffffff', 'v', '#111111'], ccs: ['#111111', '#ffffff', 'v', '#111111'], bcc: ['#e30613', '#ffffff', 'v', '#e30613'], rie: ['#111111', '#ffffff', 's', '#111111'],
  sar: ['#00843d', '#ffffff', 's', '#ffffff'], ald: ['#00843d', '#ffd200', 'v', '#00843d'], gme: ['#111111', '#ffffff', 'v', '#ffffff'], erc: ['#ffffff', '#0033a0', 's', '#0033a0'],
  // Série B 2027 (subiram da Série C)
  mar: ['#00843d', '#ffffff', 'h', '#111111'], fer: ['#7a1f2b', '#ffffff', 's', '#ffffff'], stc: ['#111111', '#c8102e', 'v', '#111111'], ilm: ['#111111', '#ffffff', 'v', '#111111']
};
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const cdist = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const ALT = [['#ffffff', '#222222', 's', '#ffffff'], ['#1a1a1a', '#f0c040', 's', '#1a1a1a'], ['#f2d21b', '#1a1a1a', 's', '#1a1a1a'], ['#1d3c8f', '#ffffff', 's', '#1d3c8f']];
const kitOf = id => KIT[id] || ['#888888', '#ffffff', 's', '#888888'];
// visitante troca de uniforme quando a cor bate com a do mandante
// camisa listrada/dividida aparece com as duas cores; lisa (ou com faixa) aparece com a principal
const kitLook = K => (['v', 'z', 'h', 'l'].includes(K[2]) ? [K[0], K[1]] : [K[0]]);
const kitSep = (A, H) => Math.min(...kitLook(A).flatMap(x => kitLook(H).map(y => cdist(x, y))));
const ALT2 = ALT.concat([['#c8102e', '#ffffff', 's', '#c8102e'], ['#ff7a00', '#111111', 's', '#111111'], ['#5b2a86', '#ffffff', 's', '#5b2a86'], ['#0b2545', '#ffffff', 's', '#0b2545'], ['#00a6d6', '#ffffff', 's', '#ffffff']]);
function kitsFor(h, a) {
  const H = kitOf(h); let A = kitOf(a);
  // o visitante troca de uniforme se qualquer cor que aparece na camisa dele se confunde com a do mandante
  if (kitSep(A, H) < 120) A = ALT2.slice().sort((x, y) => kitSep(y, H) - kitSep(x, H))[0];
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
  bra: ['coroa', 'estrela'], vsc: ['escudo', 'monte'], fam: ['gota', 'onda'], scl: ['hexa', 'sol'], aro: ['gota', 'monte'], gvi: ['escudo', 'tres'], mor: ['hexa', 'chama'], rav: ['redondo', 'onda'],
  etl: ['coroa', 'sol'], cpi: ['redondo', 'estrela'], eam: ['gota', 'estrela'], cdn: ['hexa', 'divisa'], alv: ['escudo', 'raio'], mrt: ['coroa', 'onda'], adv: ['redondo', 'diamante'],
  fey: ['redondo', 'raio'], azk: ['coroa', 'chama'], twe: ['gota', 'onda'], utr: ['escudo', 'divisa'], nec: ['hexa', 'tres'], gae: ['coroa', 'estrela'], hee: ['gota', 'diamante'], gro: ['redondo', 'monte'],
  spa: ['escudo', 'sol'], fsi: ['hexa', 'sol'], pec: ['redondo', 'onda'], exc: ['gota', 'raio'], tel: ['coroa', 'bola'], ado: ['escudo', 'chama'], cmb: ['hexa', 'raio'], wil: ['coroa', 'tres'],
  bjk: ['redondo', 'estrela'], trb: ['hexa', 'onda'], bsk: ['coroa', 'sol'], sms: ['escudo', 'raio'], goz: ['gota', 'chama'], kas: ['coroa', 'onda'], kny: ['redondo', 'monte'], aln: ['hexa', 'sol'],
  riz: ['gota', 'monte'], gzt: ['escudo', 'diamante'], eyp: ['coroa', 'diamante'], amd: ['hexa', 'chama'], crm: ['redondo', 'raio'], koc: ['gota', 'divisa'], gnc: ['escudo', 'tres'], erz: ['hexa', 'estrela'],
  asm: ['escudo', 'diamante'], lil: ['redondo', 'monte'], ol: ['escudo', 'sol'], rcl: ['gota', 'chama'], ogn: ['coroa', 'onda'], ren: ['hexa', 'divisa'], str: ['escudo', 'estrela'], tfc: ['coroa', 'tres'],
  sb29: ['gota', 'onda'], pfc: ['redondo', 'estrela'], lor: ['hexa', 'sol'], aux: ['escudo', 'raio'], sco: ['gota', 'divisa'], hac: ['redondo', 'onda'], tro: ['hexa', 'diamante'], lms: ['coroa', 'raio'],
  fla: ['escudo', 'raio'], pal: ['redondo', 'estrela'], bot: ['escudo', 'estrela'], cru: ['redondo', 'tres'], cam: ['escudo', 'monte'], flu: ['hexa', 'diamante'], sao: ['escudo', 'divisa'],
  cor: ['redondo', 'onda'], sci: ['coroa', 'sol'], gre: ['hexa', 'tres'], bah: ['gota', 'estrela'], san: ['escudo', 'bola'], vas: ['gota', 'divisa'], rbb: ['redondo', 'chama'],
  cap: ['coroa', 'raio'], cfc: ['hexa', 'sol'], vit: ['coroa', 'chama'], mir: ['gota', 'sol'], rem: ['redondo', 'monte'], cha: ['hexa', 'estrela'],
  ars: ['escudo', 'raio'], avl: ['coroa', 'estrela'], bou: ['redondo', 'chama'], bre: ['hexa', 'divisa'], bha: ['redondo', 'onda'], che: ['redondo', 'tres'], cov: ['escudo', 'diamante'],
  cry: ['gota', 'sol'], eve: ['escudo', 'monte'], ful: ['gota', 'divisa'], hul: ['hexa', 'sol'], ips: ['coroa', 'onda'], lee: ['redondo', 'estrela'], liv: ['escudo', 'chama'],
  mci: ['redondo', 'sol'], mun: ['escudo', 'diamante'], new: ['hexa', 'estrela'], nfo: ['redondo', 'monte'], sun: ['gota', 'raio'], tot: ['coroa', 'bola'],
  ata: ['escudo', 'onda'], bol: ['hexa', 'tres'], cag: ['gota', 'onda'], com: ['redondo', 'monte'], fio: ['coroa', 'diamante'], fro: ['hexa', 'sol'], gen: ['gota', 'divisa'],
  int: ['redondo', 'estrela'], juv: ['hexa', 'raio'], laz: ['redondo', 'chama'], lec: ['escudo', 'sol'], mil: ['escudo', 'tres'], mon: ['coroa', 'chama'], nap: ['redondo', 'onda'],
  rma: ['coroa', 'estrela'], bar: ['escudo', 'tres'], bay: ['redondo', 'diamante'], psg: ['redondo', 'raio'], bvb: ['redondo', 'sol'], atm: ['escudo', 'monte'], b04: ['hexa', 'raio'],
  ben: ['redondo', 'chama'], por: ['escudo', 'onda'], scp: ['coroa', 'divisa'], aja: ['hexa', 'estrela'], psv: ['escudo', 'bola'], bru: ['gota', 'onda'], and: ['coroa', 'diamante'],
  cel: ['redondo', 'tres'], gal: ['escudo', 'sol'], fen: ['gota', 'estrela'], om: ['hexa', 'onda'], sge: ['escudo', 'chama'], vil: ['redondo', 'bola'],
  par: ['escudo', 'divisa'], rom: ['coroa', 'sol'], sas: ['hexa', 'bola'], tor: ['gota', 'monte'], udi: ['escudo', 'estrela'], ven: ['gota', 'diamante'],
  riv: ['escudo', 'raio'], boc: ['redondo', 'estrela'], rac: ['hexa', 'sol'], est: ['escudo', 'tres'], rcn: ['coroa', 'divisa'], lan: ['gota', 'monte'], pen: ['redondo', 'tres'],
  nac: ['escudo', 'bola'], atn: ['hexa', 'estrela'], dim: ['coroa', 'chama'], jun: ['gota', 'raio'], coc: ['redondo', 'monte'], uch: ['coroa', 'estrela'], cer: ['gota', 'divisa'],
  oli: ['hexa', 'diamante'], ldu: ['escudo', 'onda'], idv: ['hexa', 'raio'], bsc: ['redondo', 'sol'], uni: ['coroa', 'diamante'], blv: ['gota', 'sol'],
  for: ['escudo', 'estrela'], cea: ['redondo', 'monte'], spo: ['escudo', 'chama'], jdu: ['hexa', 'estrela'], cui: ['gota', 'sol'], nov: ['coroa', 'raio'], goi: ['escudo', 'onda'],
  cri: ['hexa', 'tres'], acg: ['redondo', 'raio'], vno: ['coroa', 'chama'], ame: ['gota', 'diamante'], ava: ['escudo', 'divisa'], crb: ['redondo', 'estrela'], ope: ['gota', 'monte'],
  nau: ['hexa', 'onda'], bsp: ['coroa', 'diamante'], lon: ['redondo', 'sol'], pon: ['escudo', 'bola'], ath: ['hexa', 'divisa'], sbe: ['gota', 'tres'],
  rbl: ['redondo', 'raio'], vfb: ['escudo', 'onda'], scf: ['hexa', 'monte'], tsg: ['coroa', 'estrela'], bmg: ['redondo', 'diamante'], svw: ['escudo', 'divisa'], m05: ['gota', 'raio'],
  fcu: ['hexa', 'chama'], fca: ['coroa', 'divisa'], koe: ['escudo', 'monte'], hsv: ['hexa', 'diamante'], s04: ['redondo', 'tres'], sve: ['gota', 'estrela'], pad: ['coroa', 'sol'],
  bil: ['escudo', 'divisa'], bet: ['redondo', 'estrela'], rso: ['coroa', 'onda'], val: ['gota', 'sol'], sev: ['escudo', 'chama'], clt: ['hexa', 'onda'], osa: ['coroa', 'chama'], ray: ['gota', 'raio'],
  esp: ['hexa', 'estrela'], get: ['redondo', 'diamante'], ala: ['gota', 'divisa'], elc: ['hexa', 'monte'], dep: ['redondo', 'tres'], lev: ['coroa', 'diamante'], mal: ['escudo', 'sol'], rcs: ['hexa', 'bola'],
  vel: ['escudo', 'divisa'], ind: ['redondo', 'chama'], slo: ['escudo', 'tres'], tal: ['coroa', 'monte'], arg: ['gota', 'bola'], bel: ['hexa', 'sol'], hur: ['redondo', 'onda'], nob: ['escudo', 'raio'],
  pla: ['gota', 'onda'], usf: ['coroa', 'tres'], ira: ['hexa', 'diamante'], tig: ['redondo', 'raio'], gim: ['coroa', 'onda'], dyj: ['gota', 'estrela'], ins: ['escudo', 'diamante'], ban: ['hexa', 'tres'],
  atu: ['redondo', 'monte'], ccs: ['gota', 'divisa'], bcc: ['hexa', 'chama'], rie: ['redondo', 'divisa'], sar: ['coroa', 'sol'], ald: ['gota', 'monte'], gme: ['escudo', 'onda'], erc: ['hexa', 'estrela'],
  mar: ['gota', 'estrela'], fer: ['escudo', 'tres'], stc: ['coroa', 'chama'], ilm: ['hexa', 'raio']
};
// fundo da tela: cor escurecida para o texto continuar legível
const shade = (h, k) => { const [r, g, b] = hex(h); const f = v => Math.round(v * k).toString(16).padStart(2, '0'); return '#' + f(r) + f(g) + f(b); };
const satOf = h => { const [r, g, b] = hex(h); return Math.max(r, g, b) - Math.min(r, g, b); };
const BG_PAT = [['liso', '▫️ Liso'], ['listras', '┃ Listras'], ['faixa', '╱ Faixa'], ['xadrez', '▦ Quadriculado'], ['gramado', '🌱 Gramado']];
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
  else if (k[2] === 'd') fill = `<path d="M-4 40 L36 0 H48 L4 48 H-4 Z" fill="${c2}"/>`;
  else if (k[2] === 'b') fill = `<rect x="0" y="20" width="40" height="10" fill="${c2}"/>`;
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
  else if (pat === 'd') f = `<path d="M9 40 L31 4 H38 L16 40 Z" fill="${c2}"/>`;
  else if (pat === 'b') f = `<rect x="0" y="15" width="40" height="7" fill="${c2}"/>`;
  const ink = lum(c1) > 150 ? '#141414' : '#ffffff';
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs><g clip-path="url(#${id})"><rect width="40" height="40" fill="${c1}"/>${f}</g>
    <path d="M16 3 Q20 7 24 3" fill="none" stroke="${pat === 's' ? c2 : '#fff'}" stroke-width="1.6"/><path d="${body}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1"/>
    ${num ? `<text x="20" y="27" text-anchor="middle" font-family="Outfit,Arial,sans-serif" font-weight="800" font-size="11" fill="${ink}" stroke="${pat !== 's' ? (ink === '#ffffff' ? '#000' : '#fff') : 'none'}" stroke-width="${pat !== 's' ? .6 : 0}" paint-order="stroke">${num}</text>` : ''}</svg>`;
}
const HAIR = ['#1b120c', '#2b1d14', '#5a3a1e', '#0d0d0d', '#7a4a24', '#c9a227', '#3b2a1a', '#111111'];
const TUT = [
  ['.fut-tabs [data-tab=club]', '🏠 Clube', 'Aqui fica o resumo: próximo jogo, posição, dinheiro, a meta da diretoria e a satisfação da torcida. Os avisos importantes aparecem no topo, com um botão para resolver.'],
  ['.fut-tabs [data-tab=tactic]', '📋 Tática', 'Escolha formação e estilo. Para escalar, arraste um jogador em cima de outro (ou toque em um e depois no outro) para trocar.'],
  ['.fut-tabs [data-tab=market]', '🛒 Mercado', 'Busque jogadores das duas ligas. Antes da proposta você compara o reforço com o seu titular. O mercado só abre na janela (rodadas 1–6 e 19–24).'],
  ['.fut-tabs [data-tab=squad]', '👕 Elenco', 'Atributos de cada um (Ataque, Defesa, Passe, Físico, Goleiro), contrato e moral. Toque no jogador para renovar, emprestar ou vender.'],
  ['[data-a=ready]', '✅ Pronto', 'Quando terminar, aperte Pronto. Sem relógio (padrão), a rodada só começa quando todos os técnicos apertarem: até lá dá para mexer no clube à vontade (mercado, base, tabela, negociações). Com relógio, começa também quando o tempo acaba.']
];

// nomes de arquivo que o importador de escudos reconhece (o primeiro é o sugerido na lista)
const LOGO_ALIAS = {
  asm: 'monaco asmonaco', lil: 'lille losc lilleosc', ol: 'lyon olympiquelyonnais olympique-lyonnais', rcl: 'lens rclens racingclubdelens', ogn: 'nice ogcnice', ren: 'rennes staderennais',
  str: 'strasbourg rcstrasbourg racingstrasbourg rcsa', tfc: 'toulouse toulousefc', sb29: 'brest stadebrestois stadebrestois29', pfc: 'parisfc paris-fc', lor: 'lorient fclorient',
  aux: 'auxerre ajauxerre', sco: 'angers angerssco', hac: 'lehavre le-havre havre hac', tro: 'troyes estac estroyes', lms: 'lemans le-mans lemansfc',
  fla: 'flamengo crflamengo mengao', pal: 'palmeiras sepalmeiras verdao', bot: 'botafogo fogao', cru: 'cruzeiro raposa', cam: 'atletico-mineiro atleticomineiro atleticomg galo',
  flu: 'fluminense', sao: 'sao-paulo saopaulo spfc', cor: 'corinthians timao sccp', sci: 'internacional internacionalrs scinternacional colorado', gre: 'gremio',
  bah: 'bahia ecbahia', san: 'santos santosfc', vas: 'vasco vascodagama crvascodagama', rbb: 'bragantino redbullbragantino rbbragantino', cap: 'athletico athleticoparanaense athleticopr furacao',
  cfc: 'coritiba coxa', vit: 'vitoria ecvitoria', mir: 'mirassol', rem: 'remo clubedoremo', cha: 'chapecoense chape',
  ars: 'arsenal', avl: 'aston-villa astonvillafc', bou: 'bournemouth afcbournemouth', bre: 'brentford', bha: 'brighton brightonhovealbion brightonandhovealbion',
  che: 'chelsea', cov: 'coventry coventrycity', cry: 'crystal-palace crystalpalace', eve: 'everton', ful: 'fulham', hul: 'hull hullcity', ips: 'ipswich ipswichtown',
  lee: 'leeds leedsunited', liv: 'liverpool', mci: 'manchester-city mancity manchestercity', mun: 'manchester-united manutd manunited manchesterunited',
  new: 'newcastle newcastleunited', nfo: 'nottingham-forest nottinghamforest nottmforest forest', sun: 'sunderland', tot: 'tottenham spurs tottenhamhotspur',
  ata: 'atalanta', bol: 'bologna', cag: 'cagliari', com: 'como como1907', fio: 'fiorentina acffiorentina', fro: 'frosinone', gen: 'genoa', int: 'inter internazionale intermilan intermilano',
  juv: 'juventus juve', laz: 'lazio sslazio', lec: 'lecce uslecce', mil: 'milan acmilan', mon: 'monza acmonza', nap: 'napoli sscnapoli', par: 'parma parmacalcio', rom: 'roma asroma',
  sas: 'sassuolo', tor: 'torino torinofc', udi: 'udinese', ven: 'venezia veneziafc',
  rma: 'real-madrid realmadrid', bar: 'barcelona barca fcbarcelona', bay: 'bayern bayernmunique bayernmunchen bayernmunich fcbayern', psg: 'psg parissaintgermain paris',
  bvb: 'dortmund borussiadortmund bvb', atm: 'atletico-madrid atleticodemadrid atleticomadrid atletico', b04: 'leverkusen bayerleverkusen bayer04', ben: 'benfica slbenfica',
  por: 'porto fcporto', scp: 'sporting sportingcp sportinglisboa', aja: 'ajax afcajax', psv: 'psv psveindhoven eindhoven', bru: 'club-brugge clubbrugge brugge bruges',
  and: 'anderlecht rscanderlecht', cel: 'celtic celticfc', gal: 'galatasaray', fen: 'fenerbahce', om: 'marseille olympiquedemarseille olympiquemarseille om',
  sge: 'eintracht-frankfurt eintrachtfrankfurt eintracht frankfurt', vil: 'villarreal villarrealcf',
  riv: 'river-plate riverplate river carp', boc: 'boca-juniors bocajuniors boca cabj', rac: 'racing-club racingclub racing racingavellaneda', est: 'estudiantes estudiantesdelaplata estudianteslp pincha',
  rcn: 'rosario-central rosariocentral', lan: 'lanus clublanus', pen: 'penarol carpenarol', nac: 'nacional nacionaluruguay clubnacional nacionaluy',
  atn: 'atletico-nacional atleticonacional nacionalmedellin', dim: 'independiente-medellin independientemedellin medellin dim', jun: 'junior juniorbarranquilla juniorfc atleticojunior',
  coc: 'colo-colo colocolo', uch: 'universidad-de-chile universidaddechile udechile lau', cer: 'cerro-porteno cerroporteno', oli: 'olimpia clubolimpia olimpiaasuncion',
  ldu: 'ldu-quito lduquito ldu ligadequito ligadeportivauniversitaria', idv: 'independiente-del-valle independientedelvalle idv', bsc: 'barcelona-sc barcelonasc barcelonaguayaquil barcelonaecuador',
  uni: 'universitario universitariodedeportes', blv: 'bolivar clubbolivar',
  for: 'fortaleza fortalezaec', cea: 'ceara cearasc', spo: 'sport sportrecife sportclubdorecife', jdu: 'juventude ecjuventude', cui: 'cuiaba cuiabaec', nov: 'novorizontino gremionovorizontino',
  goi: 'goias goiasec', cri: 'criciuma criciumaec', acg: 'atletico-goianiense atleticogoianiense atleticogo dragao', vno: 'vila-nova vilanova vilanovafc', ame: 'america-mineiro americamineiro americamg',
  ava: 'avai avaifc', crb: 'crb clubederegatasbrasil', ope: 'operario operarioferroviario operariopr', nau: 'nautico clubenautico nauticocapibaribe', bsp: 'botafogo-sp botafogosp botafogoribeiraopreto',
  lon: 'londrina londrinaec', pon: 'ponte-preta pontepreta', ath: 'athletic athleticclub athleticmg', sbe: 'sao-bernardo saobernardo saobernardofc',
  rbl: 'rb-leipzig rbleipzig leipzig', vfb: 'stuttgart vfbstuttgart', scf: 'freiburg scfreiburg', tsg: 'hoffenheim tsghoffenheim', bmg: 'monchengladbach borussiamonchengladbach gladbach bmg',
  svw: 'werder-bremen werderbremen werder bremen', m05: 'mainz mainz05 fsvmainz', fcu: 'union-berlin unionberlin union', fca: 'augsburg fcaugsburg', koe: 'koln fckoln colonia koeln', hsv: 'hamburgo hamburgersv hamburg hsv',
  s04: 'schalke schalke04', sve: 'elversberg svelversberg', pad: 'paderborn scpaderborn',
  bil: 'athletic-bilbao athleticbilbao bilbao athleticclubbilbao', bet: 'betis realbetis', rso: 'real-sociedad realsociedad sociedad', val: 'valencia valenciacf', sev: 'sevilla sevillafc',
  clt: 'celta celtadevigo celtavigo rccelta', osa: 'osasuna caosasuna', ray: 'rayo-vallecano rayovallecano rayo', esp: 'espanyol rcdespanyol', get: 'getafe getafecf', ala: 'alaves deportivoalaves',
  elc: 'elche elchecf', dep: 'deportivo deportivolacoruna depor lacoruna coruna', lev: 'levante levanteud', mal: 'malaga malagacf', rcs: 'racing-santander racingsantander racingdesantander santander',
  vel: 'velez velezsarsfield', ind: 'independiente caindependiente clubatleticoindependiente', slo: 'san-lorenzo sanlorenzo sanlorenzodealmagro casla', tal: 'talleres talleresdecordoba',
  arg: 'argentinos-juniors argentinosjuniors argentinos', bel: 'belgrano belgranodecordoba', hur: 'huracan cahuracan', nob: 'newells newellsoldboys nob', pla: 'platense caplatense',
  usf: 'union-santa-fe uniondesantafe unionsantafe', ira: 'independiente-rivadavia independienterivadavia rivadavia', tig: 'tigre catigre', gim: 'gimnasia-la-plata gimnasialaplata gimnasiayesgrimalaplata gelp',
  dyj: 'defensa-y-justicia defensayjusticia defensa', ins: 'instituto institutodecordoba', ban: 'banfield cabanfield', atu: 'atletico-tucuman atleticotucuman tucuman',
  ccs: 'central-cordoba centralcordoba centralcordobasde', bcc: 'barracas-central barracascentral barracas', rie: 'riestra deportivoriestra', sar: 'sarmiento sarmientodejunin',
  ald: 'aldosivi', gme: 'gimnasia-mendoza gimnasiademendoza gimnasiayesgrimamendoza', erc: 'estudiantes-rio-cuarto estudiantesderiocuarto estudiantesrc',
  mar: 'maringa maringafc', fer: 'ferroviaria ferroviariaaraquara afe', stc: 'santa-cruz santacruz santacruzfc', ilm: 'inter-de-limeira interdelimeira internacionaldelimeira',
};
const LOGO_FILE = Object.fromEntries(Object.entries(LOGO_ALIAS).map(([k, v]) => [k, v.split(' ')[0]]));
const lnorm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const LOGO_NOISE = /^(logo|logos|escudo|escudos|crest|badge|emblem|emblema|icon|icone|fc|cf|ac|afc|sc|ssc|club|clube|png|svg|jpg|jpeg|webp|oficial|official|new|novo|\d+|x\d+|\d+x\d+)$/;
// recebe o nome do arquivo e devolve o id do clube (ou null)
// v158: fundos das competições — o nome do arquivo diz de qual competição é (champions_1.avif, europa_league_2.jpg, liberta.png…)
const BG_COMP = [['uecl', /conference|uecl/], ['ucl', /champions|\bucl\b/], ['uel', /europa|\buel\b/], ['lib', /liberta/], ['sul', /sul ?americana|sudamericana|\bsula?\b/], ['cwc', /mundial|club ?world|\bcwc\b/], ['ic', /intercontinental/], ['awd', /sele.{0,4}o do ano|selecao|the best|premio|bola de ouro/]];
const BG_NAME = { ucl: 'Champions League', uel: 'Europa League', uecl: 'Conference League', lib: 'Libertadores', sul: 'Sul-Americana', cwc: 'Mundial de Clubes', ic: 'Intercontinental', awd: 'Prêmios / seleção do ano' };
function bgMatch(file) { const n = lnorm(String(file).replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]+$/i, '')).replace(/[^a-z0-9]+/g, ' ').trim(); const hit = BG_COMP.find(([, re]) => re.test(n)); return hit ? hit[0] : null; }
function logoMatch(file, clubs) {
  const base = lnorm(String(file).replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]+$/i, ''));
  const toks = base.split(/[^a-z0-9]+/).filter(Boolean), full = toks.join(''), core = toks.filter(t => !LOGO_NOISE.test(t)).join('');
  // sem tirar siglas de clube (fc, sc…): "Barcelona SC escudo" é o Barcelona SC, não o Barcelona
  const soft = toks.filter(t => !LOGO_NOISE.test(t) || /^(fc|cf|ac|afc|sc|ssc)$/.test(t)).join('');
  const al = [];
  for (const c of clubs) {
    const id = c[0], set = new Set([id, lnorm(c[2]).replace(/[^a-z0-9]/g, ''), lnorm(c[3]).replace(/[^a-z0-9]/g, '')]);
    (LOGO_ALIAS[id] || '').split(' ').forEach(a => a && set.add(a.replace(/-/g, '')));
    for (const a of set) al.push([a, id]);
  }
  for (const w of [full, soft, core]) { const hit = al.find(([a]) => a === w); if (hit) return hit[1]; }
  for (const t of toks) { const hit = al.find(([a]) => a === t && (a.length >= 4 || !LOGO_NOISE.test(t))); if (hit) return hit[1]; }
  let best = null;
  for (const [a, id] of al) if (a.length >= 5 && core.includes(a) && (!best || a.length > best[0].length)) best = [a, id];
  return best ? best[1] : null;
}
// corta margem transparente ou de fundo branco liso em volta do escudo
function logoTrim(g, w, h) {
  const d = g.getImageData(0, 0, w, h).data, px = (x, y) => (y * w + x) * 4;
  const white = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)].every(i => d[i + 3] > 240 && d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235);
  if (white) {
    // fundo branco (JPG): apaga o branco que encosta na borda, sem furar o branco de dentro do escudo
    const seen = new Uint8Array(w * h), st = [], wh = k => d[k * 4] > 228 && d[k * 4 + 1] > 228 && d[k * 4 + 2] > 228;
    for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
    while (st.length) { const k = st.pop(); if (seen[k] || !wh(k)) continue; seen[k] = 1; d[k * 4 + 3] = 0; const x = k % w; if (x > 0) st.push(k - 1); if (x < w - 1) st.push(k + 1); if (k >= w) st.push(k - w); if (k < w * (h - 1)) st.push(k + w); }
    g.putImageData(new ImageData(d, w, h), 0, 0);
  }
  const empty = i => d[i + 3] < 16;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!empty(px(x, y))) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0 || (x1 - x0) < w * 0.15 || (y1 - y0) < h * 0.15) return { x: 0, y: 0, w, h };
  const m = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

import { newPit, planMinute as plan2d, simRun as sim2d, frameTime, skipAway, shownScore, holdGoals, goalKey, doneMinute, halfReset, afterReplay, endReady } from './fut-pitch.js';
import { drawTV } from './fut-tv.js';
import { A16, A16_GRP, A16_TIP, KEY_BY_POS, a16, stars } from './fut-attr.js';
// momento do jogo (estilo "pressão" das transmissões): barras por minuto, para cima o mandante, para baixo o visitante
function momentumSVG(M, hs, as) {
  const mo = M.st && M.st.mo; if (!mo || mo.length < 3) return '';
  const n = Math.max(95, mo.length), w = 600, h = 56, bw = w / n;
  // média de 3 minutos para a curva não ficar serrilhada
  const sm = mo.map((v, i) => (v + (mo[i - 1] || v) + (mo[i + 1] || v)) / 3);
  const top = Math.max(35, ...sm.map(Math.abs));
  const bars = sm.map((v, i) => { const y = Math.abs(v) / top * (h / 2 - 2); return `<rect x="${(i * bw).toFixed(1)}" y="${v > 0 ? (h / 2 - y).toFixed(1) : h / 2}" width="${Math.max(1, bw - 0.6).toFixed(1)}" height="${y.toFixed(1)}" class="${v > 0 ? 'h' : 'a'}"/>`; }).join('');
  const goals = (M.ev || []).filter(e => e.t === 'gol').map(e => `<text x="${Math.min(w - 8, (e.m - 1) * bw).toFixed(1)}" y="${e.s === 'h' ? 9 : h - 1}" class="gl">⚽</text>`).join('');
  return `<div class="fl-mo" title="Momento do jogo: quem estava pressionando a cada minuto"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><line x1="${(45 * bw).toFixed(1)}" x2="${(45 * bw).toFixed(1)}" y1="0" y2="${h}" class="ht"/><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" class="mid"/>${bars}${goals}</svg><small><span>▲ ${esc(hs || '')}</span><span>momento do jogo</span><span>${esc(as || '')} ▼</span></small></div>`;
}

export class FutView {
  constructor(stage, app) {
    this.S = stage; this.app = app; this.st = null; window.__futView = this; // gancho para testes
    this.tab = 'club'; this.lg = null; this.view2d = true; this.cam = camStart(); if (this.cam === '3d') { const pre = () => { import('./fut-3d.js?v=7').catch(() => 0); for (const f of ['fut-pl.glb', 'fut-pl4.glb', 'fut-gk2.glb', 'fut-anim8.json', 'fut-grass.jpg', 'fut-grassn.jpg']) fetch(f).catch(() => 0); }; setTimeout(() => { try { if (window.requestIdleCallback) window.requestIdleCallback(pre, { timeout: 4000 }); else pre(); } catch (e) { /* nada */ } }, 3000); } /* v196: baixa o 3D no escritório, antes do jogo (abre sem travar esperando os arquivos) */ /* v156: a câmera escolhida fica salva (3D também) e entra sozinha; sem escolha: 3D no PC */ if (window.__fut3dCrash) { window.__fut3dCrash = 0; setTimeout(() => this.app && this.app.toast('🧊 Da última vez o 3D não abriu direito: entrei na câmera de TV. Dá para voltar ao 3D no ⚙️.', true), 1500); } this.sel = null; this.subOut = null;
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

  bgUrl(k) { const s = this.st, B = s && s.bgs; if (!B || !k) return null; const ids = [1, 2, 3].map(n => k + n).filter(id => B[id]); if (!ids.length) return null; const id = ids[((s.season || 0) * 7 + (s.round || 0) + (this._bgr || 0)) % ids.length]; return `/futbg/${id}?v=${B[id]}`; } // v158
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
    this.grpOpen = {}; root.addEventListener('toggle', e => { const g = e.target && e.target.dataset && e.target.dataset.grp; if (g) this.grpOpen[g] = e.target.open; }, true); // lembra o que ficou aberto entre as atualizações
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'fm-q') { this.mkt.q = e.target.value; this.search(); } });
    root.addEventListener('pointerdown', e => this.dragStart(e));
    root.addEventListener('touchmove', e => { if (this._dragArmed) e.preventDefault(); }, { passive: false }); // segurou o jogador: arrastar não rola a tela
    root.addEventListener('contextmenu', e => { if (e.target.closest('[data-sw]')) e.preventDefault(); });
    // mexendo na tela (trocar aba, rolar, ler o mercado) conta como presença: a rodada não começa sozinha com alguém usando
    const alive = () => { const now = Date.now(); if (this.st && this.st.phase === 'office' && now - (this.aliveAt || 0) > 20000) { this.aliveAt = now; this.app.emit('table:action', { type: 'alive' }); } };
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) root.addEventListener(ev, alive, { passive: true });
    clearInterval(this.clock);
    this.clock = setInterval(() => { this.safe(() => this.renderTop()); this.safe(() => this.tickHalf()); }, 1000); clearInterval(this.tvT); this.tvT = setInterval(() => this.safe(() => this.tickTV()), 400);
    if (!this._keys) { this._keys = e => this.keys(e); window.addEventListener('keydown', this._keys); }
  }

  update(st) {
    const prev = this.st;
    this.st = st; this.at = performance.now();
    if (!prev || !document.getElementById('fut') || prev.id !== st.id) { this.mount(); this.lg = st.club ? st.club.lg : 'pl'; }
    if (!this.lg) this.lg = st.club ? st.club.lg : 'pl';
    // pegou clube agora (ou o clube subiu/caiu de divisão): a tabela abre na liga dele
    if (st.club && (!prev || !prev.club || prev.club.lg !== st.club.lg)) this.lg = st.club.lg;
    const live = st.phase === 'match' || st.phase === 'half';
    const was = prev && (prev.phase === 'match' || prev.phase === 'half');
    if (live && !was) { this.tab = 'live'; play('whistle', 1); this.pit = null; }
    if (st.phase === 'half' && prev && prev.phase !== 'half') { if (!this.pit) play('whistle', 2); this.halfOpen = true; } /* v205: com o jogo na tela o apito toca quando o lance acaba */
    if (st.phase === 'match' && prev && prev.phase === 'half') { play('whistle', 1); this.halfOpen = false; }
    if (st.phase === 'post' && prev && prev.phase !== 'post') { this.tab = 'live'; play('whistle', 3); }
    if (st.phase === 'office' && prev && prev.phase === 'post') { this.tab = 'club'; this.mkt.res = null; this.extra = {}; }
    // gol: festa, torcida e apito
    if (st.mine) {
      const g = st.mine.side === 'h' ? st.mine.gh : st.mine.ga, o = st.mine.side === 'h' ? st.mine.ga : st.mine.gh;
      const key = st.mine.h + st.mine.a;
      if (this.goalKey === key && !(this.view2d && this.tab === 'live')) {
        if (g > this.myG) { play('crowd', 'gol'); play('fanfare'); this.flash('GOOOL!', true); }
        else if (o > this.opG) { play('crowd', 'vaia'); this.flash('Gol deles…', false); }
        else { const e = st.mine.ev[st.mine.ev.length - 1]; if (e && e.m === st.mine.min && (e.t === 'trave' || e.t === 'defesa') && !(e.z === 'longe' && !e.k) && this.view2d && this.tab === 'live') play('crowd', 'oh'); }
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
    // sem relógio: a rodada só começa quando todos os técnicos apertam Pronto (mostra quem falta)
    const noClock = s.office === 0, need = s.need || [], missing = need.filter(pid => !s.ready.includes(pid)).map(pid => { if (me && pid === me.pid) return 'você'; const m = s.mgrs.find(x => x.pid === pid); return m ? m.name : '?'; });
    const clock = noClock ? 'sem relógio' : `<b>${mm}</b>`;
    const moreB = !noClock && s.more < 3 ? '<button class="btn btn-ghost btn-sm" data-a="more" title="Mais 2 minutos de escritório para todos">⏳ +2 min</button>' : '';
    const waitT = noClock && need.length ? `<small class="ft-rdy wait" title="A rodada começa quando todos apertarem Pronto">${missing.length ? `⏳ esperando ${esc(missing.join(', '))}` : '✅ todos prontos!'}</small>` : '';
    const skipB = s.canSkip && me ? `<button class="btn btn-sm ft-go btn-primary" data-a="skiprest" title="Nenhum time da mesa está em campo: termina os jogos agora">${s.mine ? '⏭ Encerrar rodada' : '⏭ Pular partida'}</button>` : ''; // v240
    const ph = !s.started ? '<span class="ft-ph">Esperando começar</span>'
      : s.phase === 'office' && s.kind !== 'league' ? `<span class="ft-ph eu ${s.kind}">${s.kind === 'x' ? xNight(s) : s.kind === 'dom' ? '🏆 Noite de copa' : s.cups && s.cups.lib ? '🌎 Noite continental' : '🌍 Noite europeia'} · ${clock}</span>${c && s.myNext && !isLeague(s.myNext.comp) ? `<button class="btn btn-sm ft-go ${ready ? 'btn-ghost' : 'btn-primary'}" data-a="ready" title="Passar a vez: começa a rodada quando todos estiverem prontos">${ready ? '✓ Pronto (desfazer)' : '▶️ Pronto · jogar'}</button>` : '<small class="ft-rdy">seu time não joga hoje</small>'}${moreB}${waitT}${s.isHost && noClock ? '<button class="btn btn-ghost btn-sm" data-a="skip" title="Começar sem esperar todo mundo">⏩</button>' : ''}`
      : s.phase === 'office' ? `<span class="ft-ph off ${!noClock && left < 30000 ? 'warn' : ''}" title="${noClock ? 'Sem relógio: mexa à vontade, a rodada só começa quando todos apertarem Pronto' : s.idleSoon ? 'Se ninguém mexer em nada, a rodada começa sozinha' : 'Tempo do escritório'}">${s.idleSoon ? '💤' : '🗂️'} ${s.idleSoon ? 'Começa em' : 'Escritório'} · ${clock}</span>${c ? `<button class="btn btn-sm ft-go ${ready ? 'btn-ghost' : 'btn-primary'}" data-a="ready" title="Passar a vez: começa a rodada quando todos estiverem prontos">${ready ? '✓ Pronto (desfazer)' : '▶️ Pronto · jogar'}</button>` : ''}${moreB}${waitT}${s.isHost ? `<button class="btn btn-ghost btn-sm" data-a="skip" title="${noClock ? 'Começar sem esperar todo mundo' : 'Começar a rodada já'}">⏩</button>` : ''}`
      : s.skipping ? `<span class="ft-ph live">⏭ Pulando… ${s.skipping[0]}/${s.skipping[1]} jogos</span>` /* v240 */
      : s.phase === 'match' || (s.phase === 'half' && this.running()) /* v238: "Intervalo" só quando a bola para no campo */ ? `<span class="ft-ph live" id="ft-live">● AO VIVO · ${s.mine ? this.scrMin(s.mine) : Math.max(0, ...Object.values(s.live || {}).flat().map(g => g.min || 0)) /* v238: em noite de copa não há jogo da Premier League e a tela travava para quem não jogava */}'</span>${skipB}`
      : s.phase === 'half' ? `<span class="ft-ph live">⏸ Intervalo · ${mm}</span>${s.canSkip ? skipB : c ? `<button class="btn btn-sm ft-go ${hready ? 'btn-ghost' : 'btn-primary'}" data-a="ready">${hready ? '✓ Esperando os outros' : '▶ Voltar pro jogo'}</button>` : ''}`
      : s.phase === 'post' ? '<span class="ft-ph">🏁 Fim da rodada</span>' : '';
    const readyN = s.mgrs.filter(m => s.seats.some(p => p && p.pid === m.pid && p.connected)).length;
    const w = s.win, win = !s.started ? '' : w.last ? '<span class="ft-win last">🔥 Último dia da janela</span>' : w.open ? `<span class="ft-win open">🟢 Janela aberta · ${w.left + 1} rod.</span>` : `<span class="ft-win shut">🔴 Janela fechada · abre ${w.next >= 38 ? 'na próx. temporada' : 'na rodada 19'}</span>`;
    const h = `${c ? this.crest(c.id, true) : '<i class="fcrest big" style="--c1:#1d5b3a;--c2:#e9d58a">⚽</i>'}
      <div class="ft-info"><b>${c ? esc(c.name) : esc(s.name)}</b><small>${c ? `${LG[c.lg].flag} ${LG[c.lg].name} · ` : ''}Temporada ${s.season}/${String(s.season + 1).slice(2)} · Rodada ${Math.min(s.round + 1, s.rounds)}/${s.rounds}</small></div>
      ${c ? `<div class="ft-moods" data-tab="club" title="Satisfação da diretoria e da torcida">${this.moodPill('🏛️', c.board)}${this.moodPill('📣', c.fans)}</div>` : ''}
      ${c ? `<div class="ft-cash ${c.cash < 0 ? 'neg' : ''}"><small>Caixa</small><b>${eur(c.cash)}</b></div>` : ''}
      <button class="ft-bgb" data-a="bgopts" title="Fundo da tela: cores do seu time ou do seu jeito">🎨</button>
      <div class="ft-phase">${win}${ph}${s.phase === 'office' && !noClock && readyN > 1 ? `<small class="ft-rdy">${s.ready.length}/${readyN} prontos</small>` : ''}</div>`;
    if (this._top !== h) { this._top = h; $('#fut-top').innerHTML = h; }
    this.applyBg();
  }

  renderTabs() {
    const s = this.st, n = s.offers.filter(o => !o.mine).length;
    const tabs = s.club ? TABS.filter(([k]) => k !== 'live' || s.live || s.lastRes) : [];
    // ícone grande em cima e o nome embaixo (mais fácil de achar e de tocar no celular)
    const h = tabs.map(([k, t]) => { const sp = t.indexOf(' '), ic = t.slice(0, sp), nm = t.slice(sp + 1); return `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}" title="${nm}"><span class="ti">${ic}</span><span class="tl">${nm}</span>${k === 'board' && n ? `<em>${n}</em>` : ''}${k === 'live' && s.live ? '<i class="ft-dot"></i>' : ''}</button>`; }).join('');
    if (this._tabs !== h) { this._tabs = h; $('#fut-tabs').innerHTML = h; }
  }

  // v238: um pedaço da tela com erro não leva o resto junto (o erro vai para /erros)
  safe(f) { try { return f(); } catch (e) { const k = String(e && e.message); this._bad = this._bad || {}; if (!this._bad[k]) { this._bad[k] = 1; console.error(e); if (window.__errPush) window.__errPush({ msg: 'Treinador: ' + k, src: 'fut-view', line: 0, col: 0, stack: e && e.stack ? String(e.stack).slice(0, 1500) : '' }); } return null; } }
  render() {
    const s = this.st;
    this.safe(() => this.renderTop()); this.safe(() => this.renderTabs());
    const body = $('#fut-body');
    if (!s.club || !s.started) { this.setCbg(null); this.setBody(this.pickHTML()); return; }
    if (this.tab === 'live' && !s.live && !s.lastRes) this.tab = 'club';
    document.getElementById('fut').classList.toggle('on-live', this.tab === 'live');
    if (this.tab === 'live') { this.renderLive(); return; }
    this.stop2d();
    const fn = { cups: 'cupsHTML', club: 'clubHTML', squad: 'squadHTML', tactic: 'tacticHTML', market: 'marketHTML', youth: 'youthHTML', stadium: 'stadiumHTML', board: 'boardHTML', table: 'tableHTML', cal: 'calHTML', career: 'careerHTML', news: 'newsHTML' }[this.tab] || 'clubHTML';
    let html = this.safe(() => this[fn]()); if (html == null) html = '<div class="fcard"><p class="muted">Esta parte da tela deu erro e já foi registrada. As outras abas e a partida continuam normais.</p></div>';
    const bk = this.tab === 'cups' ? this._cbk : this.tab === 'table' && this.tsub === 'aw' ? 'awd' : null;
    void bk; this.setCbg(null);
    this.setBody(html);
    void body;
  }

  // v158: imagem da competição ocupando o fundo da tela inteira (atrás de tudo), com um véu escuro para ler
  setCbg(bu) {
    const root = document.getElementById('fut'); if (!root || root._cbg === bu) return; root._cbg = bu;
    let l = root.querySelector(':scope > .fut-cbgl');
    if (bu) { if (!l) { l = document.createElement('div'); l.className = 'fut-cbgl'; root.prepend(l); } l.style.backgroundImage = `linear-gradient(180deg, rgba(5, 7, 12, .35), rgba(5, 7, 12, .6)), url('${bu}')`; }
    else if (l) l.remove();
    root.classList.toggle('has-cbg', !!bu);
  }

  setBody(h) { const b = $('#fut-body'); if (b._h !== h) { const y = b.scrollTop; b._h = h; b.innerHTML = h; b.scrollTop = y; b._live = false; } }

  // ---------------------------------------------------------------- escolher clube / esperar

  pickHTML() {
    const s = this.st, me = s.you >= 0 ? s.seats[s.you] : null;
    const mine = s.club;
    let head;
    if (!me) head = `<div class="fp-head"><h2>⚽ ${esc(s.name)}</h2><p>Carreira contínua: o mundo fica salvo e nunca acaba. Entre como técnico e escolha um clube.</p><button class="btn btn-primary" data-a="sit">🧑‍💼 Entrar como técnico</button></div>`;
    else if (!mine) {
      const free = s.clubs.filter(c => !c[7] && c[1] !== 'eu' && c[1] !== 'am').length;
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
      ${s.isHost ? `<div class="fp-opts"><span>Escritório</span>${[0, 3, 5, 8, 12].map(m => `<button class="fchip ${s.office === m ? 'sel' : ''}" data-a="office" data-v="${m}">${m ? m + ' min' : 'Sem relógio'}</button>`).join('')}
        <span>Jogos</span>${[['lento', '🐢 Lento'], ['normal', '⚽ Normal'], ['rapido', '⚡ Rápido']].map(([k, n]) => `<button class="fchip ${s.speed === k ? 'sel' : ''}" data-a="speedv" data-v="${k}">${n}</button>`).join('')}</div>
        <button class="btn btn-primary btn-big" data-a="start">▶ Começar ${s.round || s.season > 2026 ? 'de onde paramos' : 'a temporada'}</button>` : `<p class="muted">Esperando ${esc(s.host ? s.host.name : 'o anfitrião')} começar.</p>`}</div>`;
    const card = row => {
      const [id, lg, name, short, c1, c2, rep, mgr, std, cap] = row;
      const stars = rep >= 90 ? 5 : rep >= 82 ? 4 : rep >= 74 ? 3 : rep >= 66 ? 2 : 1;
      return `<button class="fp-club ${mgr ? 'taken' : ''} ${mine && mine.id === id ? 'me' : ''}" data-pick="${id}" ${mgr || !me || mine ? 'disabled' : ''} style="--c1:${c1};--c2:${c2}">
        ${this.crest(id)}<span><b>${esc(name)}</b><small>${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} · ${esc(std)} (${Math.round(cap / 1000)} mil)</small>${mgr ? `<em>🧑‍💼 ${esc(mgr)}</em>` : ''}</span></button>`;
    };
    return `<div class="fut-pick">${head}${LGS.map(lg => `<h3 class="fp-lg">${LG[lg].flag} ${LG[lg].name}</h3><div class="fp-grid">${s.clubs.filter(c => c[1] === lg && this.pfOk(c[6])).sort((a, b) => b[6] - a[6]).map(card).join('')}</div>`).join('')}</div>`;
  }

  pfOk(rep) { const f = this.pf || 'all'; return f === 'all' || (f === 'big' ? rep >= 82 : f === 'mid' ? rep >= 70 && rep < 82 : rep < 70); }

  // ---------------------------------------------------------------- clube (visão geral)

  // tabelinha da tela inicial: sua posição, os vizinhos e o líder
  miniTableHTML(tab, pos) {
    const c = this.st.club; if (!tab || !pos) return '';
    const n = tab.length, lo = Math.max(0, Math.min(pos - 3, n - 5)), idx = [...new Set([0, ...Array.from({ length: Math.min(5, n) }, (_, i) => lo + i)])].sort((a, b) => a - b);
    let prev = -1;
    const rows = idx.map(i => { const r = tab[i], gap = prev >= 0 && i > prev + 1 ? '<div class="fmt-gap">⋯</div>' : ''; prev = i; return `${gap}<div class="fmt-r ${r[0] === c.id ? 'me' : ''}"><span class="p">${i + 1}º</span>${this.crest(r[0])}<b>${esc(this.club(r[0]).short)}</b><span>${r[1]}</span><span class="${r[5] - r[6] > 0 ? 'pos' : r[5] - r[6] < 0 ? 'neg' : ''}">${r[5] - r[6] > 0 ? '+' : ''}${r[5] - r[6]}</span><span class="pt">${r[7]}</span><span class="fmt-f">${(r[8] || '').slice(-3).split('').map(x => `<i class="${x}">${x}</i>`).join('')}</span></div>`; }).join('');
    return `<section class="fcard fmt" data-tab="table"><h4>📊 ${LG[c.lg].flag} ${LG[c.lg].name} · você em <b class="gold">${pos}º</b></h4><div class="fmt-r fmt-hd"><span class="p">#</span><i></i><b>Time</b><span>J</span><span>SG</span><span class="pt">Pts</span><span class="fmt-f">Últ.</span></div>${rows}<small class="muted">Toque para ver a tabela completa</small></section>`;
  }

  clubHTML() {
    const s = this.st, c = s.club, tab = s.tables[c.lg], pos = tab.findIndex(r => r[0] === c.id) + 1, me = tab[pos - 1];
    const nextR = s.round < s.rounds && c.cal[s.round] && c.cal[s.round][0] !== '-' ? c.cal[s.round] : null;
    const last5 = c.cal.slice(0, s.round).filter(x => x[0] !== '-').slice(-5).reverse();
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
        <p>${n.neutral ? '🏟️ Campo neutro' : n.home ? `🏠 Em casa, no ${esc(c.std)}` : `✈️ Fora, contra ${OA(n.opp)} ${this.cn(n.opp)}`}${cupc ? '' : ` · adversário em ${s.tables[c.lg].findIndex(r => r[0] === n.opp) + 1}º`}</p><button class="btn btn-ghost btn-sm" data-a="oppgo">🔎 Relatório do adversário</button>`; })() : s.kind !== 'league' && s.phase === 'office' ? `<h4>${s.kind === 'x' ? xNight(s) : s.kind === 'dom' ? '🏆 Noite de copa' : s.cups && s.cups.lib ? '🌎 Noite continental' : '🌍 Noite europeia'}</h4><p class="muted">Seu time não joga hoje: dá para assistir aos jogos das copas e mexer no time.</p>` : '<h4>Temporada encerrada</h4>'}
        <div class="fc-btns"><button class="btn btn-ghost btn-sm" data-tab="tactic">📋 Escalação</button><button class="btn btn-ghost btn-sm" data-tab="market">🛒 Mercado</button></div></section>
      ${this.miniTableHTML(tab, pos)}
      <section class="fcard"><h4>🏛️ Diretoria e 📣 torcida</h4>
        <p class="fgoal">🎯 Meta: <b>${esc(c.goal ? c.goal.t : '')}</b><br><small class="muted">${gm}</small></p>
        ${this.moodBar('🏛️ Diretoria', c.board, c.board >= 70 ? 'confiante' : c.board >= 45 ? 'tranquila' : c.board >= 25 ? 'impaciente' : 'quer te demitir')}
        ${this.moodBar('📣 Torcida', c.fans, c.fans >= 70 ? 'cantando seu nome' : c.fans >= 45 ? 'apoiando' : c.fans >= 25 ? 'desconfiada' : 'protestando')}
        <small class="muted">Cumprir a meta dá bônus. Ficar muito abaixo dela (ou a diretoria zerar) é demissão.</small></section>
      <section class="fcard fc-wide fc-stats">
        <button class="fcs" data-tab="table"><small>📊 Liga</small><b>${me[1] ? pos + 'º' : '–'}</b><span>${me[7]} pts · ${me[1]} J</span></button>
        <button class="fcs" data-tab="squad"><small>👕 Elenco</small><b>${avg}</b><span>${c.squad.length} jogadores</span></button>
        <button class="fcs ${c.cash < 0 ? 'neg' : ''}" data-tab="stadium"><small>💶 Caixa</small><b>${eur(c.cash)}</b><span>${c.fin.last ? `${c.fin.last.net >= 0 ? '+' : ''}${eur(c.fin.last.net)} na rodada` : `salários ${eur(c.squad.reduce((a, p) => a + p.wage, 0))}`}</span></button>
        <div class="fcs-l">${last5.length ? `<span class="fc-form">${last5.map(([w, o, gf, ga]) => `<span class="fr ${gf > ga ? 'v' : gf < ga ? 'd' : 'e'}" title="${esc(this.club(o).name)}">${gf}-${ga}</span>`).join('')}</span>` : ''}
          <small>${inj.length ? inj.map(p => `${p.inj ? '🩹' : '🟥'} ${esc(p.n)}${p.inj ? ` (${p.inj})` : ''}`).join(' · ') : '✅ Ninguém machucado ou suspenso'}${best && best.g ? ` · ⚽ ${esc(best.n)} (${best.g})` : ''}</small></div></section>
      ${(s.jobs || []).length ? `<section class="fcard fc-wide fc-jobs"><h4>💼 Propostas de emprego <small class="muted">(${s.jobs.length}/5 · cada uma vale 4 rodadas)</small></h4>${s.jobs.map(j => `<div class="fjob">${this.crest(j.cl, true)}<div><b>${esc(j.name)}</b><small>${esc((LG[j.lg] || {}).name || j.lg)} · reputação ${Math.round(j.rep)} · caixa ${eur(j.cash)}${j.goal ? ` · meta: ${esc(j.goal.toLowerCase())}` : ''} · até a rodada ${j.exp}</small></div><button class="btn btn-primary btn-sm" data-a="jobyes" data-v="${j.cl}">Aceitar</button><button class="btn btn-ghost btn-sm" data-a="jobno" data-v="${j.cl}">Recusar</button></div>`).join('')}</section>` : ''}
      ${offers.length ? `<section class="fcard fc-wide"><h4>📨 Propostas recebidas</h4>${offers.map(o => this.offerRow(o)).join('')}</section>` : ''}
      <section class="fcard fc-wide"><h4>📰 Jornal dos Crias <button class="flink fh-more" data-tab="news">ver tudo ›</button></h4>${this.newsList(s.news.slice(0, 4))}</section>
      <details class="fcard fc-wide fc-help" data-grp="c-help" ${this.grpOpen['c-help'] ? 'open' : ''}><summary><h4>⚙️ Ajuda e opções da carreira</h4></summary><p>${s.office ? `Cada rodada tem até <b>${s.office} min de escritório</b>. Quando todos apertam <b>✅ Pronto</b>, o tempo acaba ou ninguém mexe em nada por <b>3 min</b>, rolam` : 'O escritório é <b>sem relógio</b>: mexa no clube à vontade. Quando todos os técnicos apertam <b>✅ Pronto</b>, rolam'} os jogos da rodada ao mesmo tempo: o seu dá para ver em <b>2D</b> ou em <b>texto</b>. No intervalo você tem 35 s para mexer no time. O mercado abre nas rodadas 1–4 e 19–22. Os 3 primeiros de cada liga europeia jogam a <b>Champions</b>, 4º e 5º a <b>Europa League</b> e 6º e 7º a <b>Conference League</b> na temporada seguinte (com convidados da Europa); do Brasileirão, 1º ao 6º vão à <b>Libertadores</b> e 7º ao 12º à <b>Sul-Americana</b>, em noites europeias entre as rodadas. A carreira nunca acaba.</p>
        <p class="muted">No computador: teclas <b>1</b> a <b>0</b> trocam de aba, <b>P</b> aperta Pronto e <b>Esc</b> fecha janelas.</p>
        <div class="fc-btns"><button class="btn btn-ghost btn-sm" data-a="logos">🖼️ Escudos dos clubes</button><button class="btn btn-ghost btn-sm" data-a="tut">🎓 Ver o tutorial de novo</button><button class="btn btn-ghost btn-sm" data-a="bkmenu">💾 Backups da carreira</button><button class="btn btn-ghost btn-sm" data-a="quit">👋 Largar o clube</button>${s.isHost ? '<button class="btn btn-ghost btn-sm fdel" data-a="delcareer">🗑 Excluir carreira</button>' : ''}</div></details>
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
    const isXi = c && c.xi.includes(p.id); // titular: a linha inteira fica verde-clara
    const gk = p.pos === 'GOL';
    return `<tr data-p="${p.id}" class="${isXi ? 'fxi' : ''}"><td class="fsq">${shirtSVG(kitOf(c.id), p.num, gk ? 'h' : null)}</td><td><span class="fpos ${p.pos}">${p.pp || p.pos}</span></td><td class="fpn">${natF(p)}<b>${esc(p.n)}</b>${stIco(p)}${p.inj ? ` <em class="tag inj">🩹${p.inj}</em>` : ''}${p.sus ? ' <em class="tag sus">🟥</em>' : ''}${p.list ? ' <em class="tag sale">À venda</em>' : ''}${p.wo ? ' <em class="tag wo">😤 quer sair</em>' : ''}</td>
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
    this.modal(`<h3><span class="fpos ${p.pos}">${p.pp || p.pos}</span> ${natF(p)}${esc(p.n)}${p.wo ? ' <em class="tag wo">😤 quer sair</em>' : ''}</h3>
      <div class="fpm"><div><span class="fovr big ${ovrCls(p.ovr)}">${p.ovr}</span><small>geral</small></div><div><b>${p.pot}</b><small>potencial</small></div><div><b>${p.age}</b><small>anos</small></div><div><b>${p.fit}%</b><small>físico</small></div><div><b>${p.mor}</b><small>moral</small></div></div>
      ${this.radarSVG(p, this.cmpFor(p))}
      ${this.atBars(p)}
      ${this.a16HTML(p)}
      <div class="fspks">${spark((p.rh || []).slice(-15), 'Nota nos últimos jogos', '#f5c542', x => x.toFixed(1))}${spark([...(p.oh || []).map(h => h[1]), p.ovr], 'Geral por temporada', '#4cd37b', x => Math.round(x))}${spark([...(p.oh || []).map(h => h[2]), p.val], 'Valor de mercado', '#5aa9ff', x => eur(x))}</div>
      ${(p.hist || []).length || p.apps ? `<h5 class="fhist-h">📜 Histórico por temporada</h5><table class="fhist"><tr><th>Temp.</th><th>Clube</th><th>J</th><th>G</th><th>A</th><th>Nota</th></tr>${[...(p.hist || []).slice().reverse().map(h => `<tr><td>${h[0]}/${String((h[0] + 1) % 100).padStart(2, '0')}</td><td>${this.crest(h[1])} ${this.cn(h[1])}</td><td>${h[2]}</td><td>${h[3]}</td><td>${h[4]}</td><td>${h[5] ? h[5].toFixed(1) : '–'}</td></tr>`)].join('')}</table>` : ''}
      ${p.age <= 24 && p.pot > p.ovr ? `<p class="muted">📈 Evoluindo: ${p.prog}% até o próximo ponto. Jogar e um CT melhor aceleram.</p>` : ''}
      <p>${p.apps} jogos · ${p.g} gols · ${p.a} assistências · nota ${p.rt ? p.rt.toFixed(1) : '–'} · ${p.yc} amarelos${p.idle >= 3 ? ` · <b class="neg">${p.idle} rodadas sem jogar</b>` : ''}</p>
      ${p.tro && p.tro.length ? `<div class="ftro">${p.tro.map(([y, t]) => `<span>${esc(t)} <i>${y}/${String(y + 1).slice(2)}</i></span>`).join('')}</div>` : ''}
      ${!yth ? `<div class="fnum-ed">👕 Número da camisa <input id="fnum-v" class="input sm" type="number" min="1" max="99" value="${p.num || ''}"><button class="btn btn-ghost btn-sm" data-a="setnum" data-p="${p.id}">Salvar número</button></div>` : ''}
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
    const slots = c.slots || slotsOf(c.tactic.form);
    // posição de cada vaga vem do servidor (desenho da formação ou o desenho livre do técnico)
    const pos = (c.xy || []).map(xyToPct); const T = c.tactic;
    const role = id => [T.cap === id ? '<i class="ftk-r c" title="Capitão">C</i>' : '', T.pk === id ? '<i class="ftk-r" title="Bate os pênaltis">🎯</i>' : '', T.fk === id ? '<i class="ftk-r" title="Bate as faltas">🦶</i>' : '', T.ck === id ? '<i class="ftk-r" title="Bate os escanteios">🚩</i>' : ''].join('');
    const tok = k => {
      const p = P(c.xi[k]), [x, y] = pos[k] || [50, 50];
      if (!p) return `<button class="ftk empty" style="left:${x}%;top:${y}%">?</button>`;
      const fit = c.xfit ? c.xfit[k] : 100, wrong = fit < 100, bad = fit < 86;
      return `<button class="ftk ${this.sel === p.id ? 'sel' : ''} ${this.sel && this.sel !== p.id ? 'tgt' : ''} ${wrong ? 'wrong' : ''} ${bad ? 'bad' : ''}" title="${wrong ? `${esc(p.n)} é ${p.pp}: rende ${fit}% como ${slots[k]}` : ''}" data-sw="${p.id}" data-k="${k}" style="left:${x}%;top:${y}%"><span class="ftk-rs">${role(p.id)}</span>
        <span class="ftk-s">${shirtSVG(kit, p.num, p.pos === 'GOL' ? 'h' : null)}</span><b>${natF(p)}${esc(p.n.split(' ').slice(-1)[0])}${stIco(p)}</b>
        <small><i class="fovr ${ovrCls(p.ovr)}">${p.ovr}</i>${slots[k]}${wrong ? ` · <em>${p.pp}</em>` : ''}</small>${c.fns && c.fns[k] && c.fns[k].r !== (c.fns[k].opts[0] || [])[0] ? `<i class="ftk-fn">${esc(FN_S[c.fns[k].r] || '')}</i>` : ''}<span class="ftk-f"><i style="width:${p.fit}%;background:${p.fit > 80 ? '#3ddc84' : p.fit > 60 ? '#f6c453' : '#ff6b5b'}"></i></span></button>`;
    };
    // v136: banco e lista de fora sempre na ordem goleiro → zagueiros → laterais → meio → ataque (melhor geral primeiro em cada grupo)
    const PO = { GOL: 0, ZAG: 1, LD: 2, LE: 2, VOL: 3, MC: 3, MEI: 3, MD: 3, ME: 3, PD: 4, PE: 4, SA: 4, CA: 4 }, byPos = (a, b) => ((PO[a.pp || a.pos] ?? 3) - (PO[b.pp || b.pos] ?? 3)) || (b.ovr - a.ovr);
    const bench = c.bench.map(P).filter(Boolean).sort(byPos), rest = c.squad.filter(p => !c.xi.includes(p.id) && !c.bench.includes(p.id)).sort(byPos);
    const selP = this.sel ? P(this.sel) : null, selXi = selP && c.xi.includes(selP.id);
    const line = (arr, slotOf) => arr.map(p => `<button class="fbn ${this.sel === p.id ? 'sel' : ''} ${selP && this.sel !== p.id ? 'tgt' : ''} ${p.inj || p.sus ? 'out' : ''}" data-sw="${p.id}"><span class="fbn-s">${shirtSVG(kit, p.num, p.pos === 'GOL' ? 'h' : null)}</span><span class="fpos ${p.pos}">${p.pp || p.pos}</span><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span><span class="fbn-n">${natF(p)}${esc(p.n)}${stIco(p)}${slotOf ? ` <span class="fbn-v">${slotOf(p)}</span>` : ''}</span><small>${p.fit}%</small><i class="fbn-sw">⇄</i></button>`).join('');
    const xiP = c.xi.map(P).filter(Boolean), slotOf = p => { const v = slots[c.xi.indexOf(p.id)] || ''; return v === (p.pp || p.pos) ? '' : `<i title="Jogando como ${v}">como ${v}</i>`; };
    const selBar = selP ? `<div class="fsw-bar"><span>⇄ <b>${natF(selP)}${esc(selP.n)}</b> <small>${selXi ? 'toque em quem vai entrar no lugar dele' : 'toque no titular que vai sair'}</small></span><button class="btn btn-ghost btn-sm" data-a="swcancel">Cancelar</button></div>` : '';
    const str = (ps) => { const xs = c.xi.map(P).filter(p => p && ps.includes(p.pos)); return xs.length ? Math.round(xs.reduce((a, p) => a + p.ovr, 0) / xs.length) : 0; };
    return `<div class="ft2">${this.oppHTML()}
      <section class="fcard ft2-o">
        <div class="ft-top"><label class="ft-form"><small>Formação</small><select class="input sm" id="ft-form">${Object.keys(FORMS).map(k => `<option value="${k}" ${c.tactic.form === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
          <button class="btn btn-primary btn-sm" data-a="auto">🪄 Escalar o melhor</button></div>
        ${T.pos ? `<p class="ft-free">✏️ Desenho livre <button class="btn btn-ghost btn-sm" data-a="tacreset">↺ Voltar à ${esc(T.form)}</button></p>` : ''}
        <div class="fstr"><span>🧤 <b>${str(['GOL'])}</b></span><span>🛡️ <b>${str(['DEF'])}</b></span><span>🎯 <b>${str(['MEI'])}</b></span><span>⚔️ <b>${str(['ATA'])}</b></span></div>
        <h4>Estilo</h4><div class="fchips">${STYLES.map(([k, n]) => `<button class="fchip ${c.tactic.style === k ? 'sel' : ''}" data-style="${k}">${n}</button>`).join('')}</div>
        ${INS_GRP.map(([g, gn, keys]) => { const its = keys.map(k => INSTR.find(x => x[0] === k)).filter(Boolean);
          const defOf = k => (k === 'mk' ? 'nao' : (INSTR.find(x => x[0] === k)[2].find(([v]) => v === 'media' || v === 'normal' || v === 'misto') || [''])[0]);
          const chg = its.filter(([k]) => T[k] && T[k] !== defOf(k)).map(([k, , ops]) => (ops.find(o => o[0] === T[k]) || [, ''])[1]);
          if (g === 'def' && c.tactic.press) chg.unshift('Pressão alta');
          const extra = g === 'def' ? `<div class="fchips"><button class="fchip ${c.tactic.press ? 'sel' : ''}" data-a="press">🔥 Pressão alta ${c.tactic.press ? 'ligada' : 'desligada'}</button></div>`
            : g === 'sp' ? `<div class="ft-roles">${[['cap', '©️ Capitão'], ['pk', '🎯 Pênaltis'], ['fk', '🦶 Faltas'], ['ck', '🚩 Escanteios'], ['spT', '🎯 Alvo na bola parada']].map(([r, n]) => `<label><small>${n}</small><select class="input sm" data-role="${r}"><option value="">🤖 Automático</option>${c.xi.map(P).filter(Boolean).concat(c.bench.map(P).filter(Boolean)).map(p => `<option value="${p.id}" ${T[r] === p.id ? 'selected' : ''}>${p.num ? p.num + ' · ' : ''}${esc(p.n)} (${p.pp})</option>`).join('')}</select></label>`).join('')}</div>` : '';
          return `<details class="ft-grp" data-grp="t-${g}" ${this.grpOpen['t-' + g] ? 'open' : ''}><summary><b>${gn}</b><small class="${chg.length ? 'gold' : 'muted'}">${chg.length ? chg.slice(0, 3).join(' · ') + (chg.length > 3 ? ` +${chg.length - 3}` : '') : 'padrão'}</small></summary>
            ${its.map(([k, lab, ops]) => `<div class="ft-ins"><small>${lab} <i class="ft-tip" title="${esc(INSTR_TIP[k])}">ⓘ</i></small><div class="fseg">${ops.map(([v, n]) => `<button class="${(T[k] || defOf(k)) === v ? 'sel' : ''}" data-ins="${k}:${v}">${n}</button>`).join('')}</div></div>`).join('')}${extra}</details>`; }).join('')}
        <div class="fchips"><button class="fchip ${c.autoSub ? 'sel' : ''}" data-a="autosub">🔄 Trocas automáticas ${c.autoSub ? 'sim' : 'não'}</button></div>
        <details class="ft-help" data-grp="t-help" ${this.grpOpen['t-help'] ? 'open' : ''}><summary class="muted">❔ Como mexer no time</summary><p class="muted">Arraste um jogador para qualquer lugar do campo e a função da vaga muda com o lugar (meia aberto vira ponta, volante que sobe vira meia…). Solte em cima de outro jogador (no campo ou no banco) para trocar os dois. Em laranja, o jogador está fora da posição dele e rende menos (vermelho = bem menos). O número da camisa você muda no Elenco, tocando no jogador.</p></details></section>
      <section class="fcard ft2-p"><div class="fpitch2"><div class="fp2-lines"></div>${slots.map((_, k) => tok(k)).join('')}</div></section>
      ${this.fnHTML(c, P, slots)}
      <section class="fcard ft2-b"><p class="muted fsw-tip">👆 Toque num jogador do banco e depois em outro para trocar os dois. Tocando num jogador do campo abrem as funções dele. ${matchMedia('(pointer:coarse)').matches ? 'Para arrastar, segure o dedo meio segundo.' : 'Também dá para arrastar um em cima do outro.'}</p>
        <div class="fxi-list"><h4>Titulares (${xiP.length}/11)</h4><div class="fbench">${line(xiP, slotOf)}</div></div>
        <h4>Banco (${bench.length}/10)</h4><div class="fbench">${line(bench)}${Array.from({ length: Math.max(0, 10 - bench.length) }, () => `<button class="fbn fbn-empty ${selP && !selXi ? 'tgt' : ''}" data-sw="+bench">＋ Vaga livre no banco <small>${selP && !selXi ? 'toque para colocar ' + esc(selP.n.split(' ').slice(-1)[0]) : 'toque num jogador de fora e depois aqui'}</small></button>`).join('')}</div>
        <h4>Fora da lista</h4><div class="fbench">${line(rest) || '<small class="muted">ninguém</small>'}</div></section>${selBar}</div>`;
  }

  // funções de cada vaga (estilo FM): muda o jeito de jogar de cada um no campo e no motor
  fnHTML(c, P, slots) {
    if (!c.fns) return '';
    const rows = c.xi.map((id, k) => { const p = P(id), f = c.fns[k]; if (!p || !f) return '';
      const cur = f.opts.find(o => o[0] === f.r) || f.opts[0];
      return `<div class="ffn"><span class="fpos ${p.pos}">${k === 0 ? 'GOL' : slots[k]}</span><b>${esc(p.n.split(' ').slice(-1)[0])}</b>
        <select class="input sm" data-pi="${id}" title="Instrução individual"><option value="nenhuma">Instrução: normal</option>${Object.entries(c.piN || {}).map(([kk, n]) => `<option value="${kk}" ${(c.tactic.pi || {})[id] === kk ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <select class="input sm" data-fn="${k}">${f.opts.map(([key, n, dsc, fit]) => `<option value="${key}" ${key === f.r ? 'selected' : ''}>${esc(n)}${fit >= 1 ? ' ✓' : fit <= -1 ? ' ✗' : ''}</option>`).join('')}</select>
        <small class="muted">${(f.tr || []).map(t => `<span class="ftr">${esc(t)}</span>`).join('')}${esc(cur[2])}${cur[3] >= 1 ? ' · <span class="pos">combina com ele</span>' : cur[3] <= -1 ? ' · <span class="neg">não é o forte dele</span>' : ''}</small></div>`; }).join('');
    const nTr = c.xi.reduce((n, id, k) => n + (c.fns[k] && c.fns[k].tr && c.fns[k].tr.length ? 1 : 0), 0);
    return `<details class="fcard ft2-f" data-grp="t-fn" ${this.grpOpen['t-fn'] ? 'open' : ''}><summary><h4>🎭 Funções <small class="muted">· como cada um joga · entrosamento ${c.fam != null ? c.fam + '%' : '–'}${nTr ? ` · ${nTr} com marca de craque` : ''}</small></h4></summary><div class="ffns">${rows}</div>
      <p class="muted">✓ combina com os atributos dele (rende um pouco mais) · ✗ não é o forte dele. As marcas (🪄 Driblador, 🧱 Pivô, 🎯 Bola parada, 📐 Cruzador) são os lances de craque dele e aparecem no jogo ao vivo. A função muda onde ele se posiciona, que jogadas faz e de onde saem os gols (um ponta faz o time cruzar mais, um camisa 10 dá mais passes para gol, um homem de área finaliza mais).</p>
      <button class="btn btn-ghost btn-sm" data-a="fnauto">🪄 Escolher as funções pelos atributos</button></details>`;
  }
  // 2º tempo: os times trocam de lado (só no desenho: a simulação continua igual, a imagem é espelhada)
  mirrorS(S) {
    if (!this._mS || this._mS.__b !== S) { this._mS = Object.create(S); this._mS.__b = S; this._mS.camX = null; }
    const m = this._mS, fx = p => p && { ...p, x: 1 - p.x, vx: -(p.vx || 0), face: -(p.face || 1), bX: -(p.bX || 0), hX: -(p.hX || 0) /* v239 */ };
    const ps = {}; for (const id in S.ps) ps[id] = fx(S.ps[id]);
    m.ps = ps; m.ball = { ...S.ball, x: 1 - S.ball.x, vx: -(S.ball.vx || 0) }; m.ref = fx(S.ref);
    m.step = S.step && S.step.k === 'fly' ? { ...S.step, x0: 1 - S.step.x0, x1: 1 - S.step.x1 } : S.step;
    m.netHit = S.netHit && { ...S.netHit, side: S.netHit.side === 'h' ? 'a' : 'h' };
    m.varLine = S.varLine && { ...S.varLine, home: !S.varLine.home };
    m.dive = S.dive && { ...S.dive, x: 1 - S.dive.x, bx: S.dive.bx == null ? null : 1 - S.dive.bx, fx: S.dive.fx == null ? null : 1 - S.dive.fx }; /* v239: no 2º tempo o goleiro procurava a bola do outro lado do campo */ m.car = S.car; m.cele = S.cele; m.setp = S.setp; m.label = S.label; m.restart = S.restart; m.jump = S.jump; m.now = S.now;
    return m;
  }
  // jogador de fora da lista vai para uma vaga livre do banco
  toBench(id) {
    const c = this.st.club; if (c.xi.includes(id)) return this.app.toast('Titular não vai para vaga vazia: troque com um reserva.', true);
    if (c.bench.includes(id)) return;
    const p = c.squad.find(x => x.id === id); if (p && (p.inj || p.sus)) return this.app.toast(`${p.n} não pode ficar no banco (${p.inj ? 'machucado' : 'suspenso'}).`, true);
    this.send('lineup', { xi: c.xi, bench: [...c.bench, id].slice(0, 10) }); play('pop');
  }
  // tocar no jogador do campo: função dele na vaga, marcas de craque e atalhos (trocar, ver jogador)
  fnModal(k) {
    const c = this.st.club, id = c.xi[k], p = c.squad.find(x => x.id === id), f = c.fns && c.fns[k]; if (!p) return;
    const slot = k === 0 ? 'GOL' : (c.slots || [])[k] || p.pp, AV = a16(p);
    /* v211: sugestões de quem pode entrar nesta vaga (banco primeiro, depois quem está fora da lista) — tocar troca na hora, sem arrastar */
    const GRP = { GOL: 'G', ZAG: 'D', LD: 'D', LE: 'D', VOL: 'M', MC: 'M', MEI: 'M', MD: 'M', ME: 'M', PD: 'A', PE: 'A', SA: 'A', CA: 'A' };
    const Mlive = this.st.mine && !this.st.mine.done ? this.st.mine : null, cand = c.squad.filter(q => !c.xi.includes(q.id) && (!Mlive || (c.bench.includes(q.id) && !(Mlive.used || []).includes(q.id))) && (k === 0 ? q.pos === 'GOL' : q.pos !== 'GOL')).map(q => [q, (q.pp === slot ? 300 : GRP[q.pp] === GRP[slot] ? 150 : 0) + (c.bench.includes(q.id) ? 40 : 0) - (q.inj || q.sus ? 400 : 0) + q.ovr + (q.fit - 80) * 0.3]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([q]) => q);
    const sugH = cand.length ? `<h4>🔄 Trocar por <small class="muted">sugestões para ${esc(slot)}</small></h4><div class="ffm-sug">${cand.map(q => `<button class="ffm-sq" data-fsug="${q.id}" data-fout="${id}"><span class="fpos ${q.pos}">${q.pp}</span><b>${natF(q)}${esc(q.n)}${stIco(q)}</b><span class="fovr ${ovrCls(q.ovr)}">${q.ovr}</span><small>${c.bench.includes(q.id) ? 'banco' : 'fora da lista'} · ${q.fit}%</small></button>`).join('')}</div>` : '';
    this.modal(`<h3><span class="fpos ${p.pos}">${esc(slot)}</span> ${natF(p)}${esc(p.n)} <small class="muted">${p.pp} · geral ${p.ovr} · ${p.fit}% físico</small></h3>${sugH}
      ${f ? `<h4>🎭 Função nesta vaga</h4>${f.tr && f.tr.length ? `<p>${f.tr.map(t => `<span class="ftr">${esc(t)}</span>`).join(' ')}</p>` : ''}
        <div class="ffm-o">${f.opts.map(([key, n, dsc, fit]) => `<button class="${key === f.r ? 'sel' : ''}" data-fnk="${k}:${key}"><b>${esc(n)}</b>${fit >= 1 ? ' <span class="pos">✓ combina com ele</span>' : fit <= -1 ? ' <span class="neg">✗ não é o forte dele</span>' : ''}<small>${esc(dsc)}</small>${ROLE_AT[key] ? `<span class="ffm-at">${ROLE_AT[key].map(a => { const v = AV[a]; return `<i class="${v >= 80 ? 'hi' : v < 55 ? 'lo' : ''}">${A16N[a]} <b>${v}</b></i>`; }).join('')}</span>` : ''}</button>`).join('')}</div>`
      : '<p class="muted">O goleiro não tem função para escolher.</p>'}
      <div class="fm-btns"><button class="btn btn-primary" data-a="fnswap" data-v="${id}">⇄ Trocar com outro jogador</button><button class="btn btn-ghost" data-pl="${id}">👤 Ver jogador</button><button class="btn btn-ghost" data-close>Fechar</button></div>`);
  }
  marketHTML() {
    const m = this.mkt, c = this.st.club;
    const opt = (v, n, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${n}</option>`;
    const posV = m.pos ? (m.pp ? m.pos + ':' + m.pp : m.pos) : '';
    const posSel = `<select id="fm-pos" class="input sm">${opt('', '🧩 Todas as posições', posV)}${[['GOL', '🧤 Goleiros'], ['DEF', '🛡️ Defensores'], ['MEI', '🎯 Meio-campo'], ['ATA', '⚔️ Ataque']].map(([g, n]) => PPG[g].length > 1 ? `<optgroup label="${n}">${opt(g, 'Todos · ' + n.split(' ').slice(1).join(' ').toLowerCase(), posV)}${PPG[g].map(x => opt(g + ':' + x, PPN[x], posV)).join('')}</optgroup>` : opt(g, n, posV)).join('')}</select>`;
    const lgSel = `<select id="fm-lg" class="input sm">${opt('', '🌐 Todas as ligas', m.lg)}<optgroup label="Europa">${[['pl', '🏴 Premier League'], ['ch', '🏴 Championship'], ['sa', '🇮🇹 Serie A'], ['de', '🇩🇪 Bundesliga'], ['es', '🇪🇸 LaLiga'], ['fr', '🇫🇷 Ligue 1'], ['pt', '🇵🇹 Liga Portugal'], ['nl', '🇳🇱 Eredivisie'], ['tr', '🇹🇷 Süper Lig'], ['eu', '🌍 Outros da Europa']].map(([k, n]) => opt(k, n, m.lg)).join('')}</optgroup><optgroup label="América do Sul">${[['br', '🇧🇷 Brasileirão'], ['bb', '🇧🇷 Série B'], ['ar', '🇦🇷 Argentina'], ['am', '🌎 Outros da América do Sul']].map(([k, n]) => opt(k, n, m.lg)).join('')}</optgroup><optgroup label="Resto do mundo">${opt('wd', '🌏 Ásia, África e CONCACAF', m.lg)}</optgroup></select>`;
    const maxSel = `<select id="fm-max" class="input sm">${[[0, '💶 Qualquer preço'], [5e6, 'até €5 mi'], [15e6, 'até €15 mi'], [30e6, 'até €30 mi'], [60e6, 'até €60 mi'], [c.cash, 'até o meu caixa']].map(([v, n]) => opt(v, n, m.max || 0)).join('')}</select>`;
    const ageSel = `<select id="fm-age" class="input sm">${[[99, '🎂 Qualquer idade'], [21, 'até 21 anos'], [24, 'até 24 anos'], [28, 'até 28 anos']].map(([v, n]) => opt(v, n, m.age || 99)).join('')}</select>`;
    const sortSel = `<select id="fm-sort" class="input sm">${MSORT.map(([k, n]) => opt(k, 'Ordenar: ' + n.replace(/^\S+\s/, ''), m.sort || 'ovr')).join('')}</select>`;
    const nOn = [m.pos, m.lg, m.max, m.age && m.age !== 99, m.list].filter(Boolean).length;
    const res = m.res ? (m.res.length ? `<div class="fmk-list">${m.res.map(p => `<div class="fmk">
        <span class="fpos ${p.pos}">${p.pp || p.pos}</span>
        <div class="fmk-m"><b>${natF(p)}${esc(p.n)}</b>${p.list ? ' <em class="tag sale">À venda</em>' : ''}${p.inj ? ' 🩹' : ''}
          <small><button class="flink" data-club="${p.cl}">${this.crest(p.cl)} ${esc(this.club(p.cl).short)}</button> · ${p.age} anos · <span class="${p.scout ? 'gold' : ''}" title="${p.scout ? esc(p.scout) : 'potencial estimado: mande um olheiro'}">pot ${p.scout ? '🔭' : ''}${p.pot}</span>${p.apps ? ` · ${p.apps}J ${p.g}G` : ''}</small></div>
        <span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span>
        <div class="fmk-r"><b>${p.ask ? eur(p.ask) : eur(p.val)}</b><small class="muted">${p.ask ? 'pedem' : 'valor · técnico'}</small></div>
        <button class="btn btn-primary btn-sm" data-bid="${p.id}" data-ask="${p.ask || p.val}" data-n="${esc(p.n)}">Proposta</button></div>`).join('')}</div>` : '<p class="muted">Ninguém encontrado com esses filtros.</p>') : '<p class="muted fmk-hint">Escolha os filtros (a busca é na hora) ou digite um nome. Dica: toque no escudo de um clube para ver o elenco inteiro dele.</p>';
    return `<div class="fcard"><h4>🛒 Mercado <small class="muted">· caixa ${eur(c.cash)} · elenco ${c.squad.length}/34</small></h4>
      <div class="fmk-f">
        <div class="fmk-q"><input class="input" id="fm-q" placeholder="🔎 Nome do jogador ou clube" value="${esc(m.q)}"><button class="btn btn-primary btn-sm" data-a="search">${m.busy ? '…' : 'Buscar'}</button></div>
        <div class="fmk-sel">${posSel}${lgSel}${maxSel}${ageSel}${sortSel}<button class="fchip ${m.list ? 'sel' : ''}" data-a="mlist">🏷️ Só à venda</button></div>
        ${nOn ? `<button class="flink fmk-clr" data-a="mclear">✕ Limpar filtros (${nOn})</button>` : ''}
      </div>
      ${res}</div>
      <details class="fcard fscouts" data-grp="scouts" ${(this.grpOpen.scouts ?? (c.scout && (c.scout.found.length || c.scout.pend.length || c.scout.trip))) ? 'open' : ''}><summary><h4>🔭 Olheiros${c.scout && c.scout.pend.length ? ` <small class="muted">· ${c.scout.pend.length} observando</small>` : ''}${c.scout && c.scout.found.length ? ` <small class="gold">· ${c.scout.found.length} joias</small>` : ''}</h4></summary><p class="muted">Mande um olheiro observar um jogador (€150 mil, até 4 por vez) e descubra o potencial de verdade na próxima rodada. Ou mande a equipe viajar (€600 mil) atrás das 6 maiores joias até 21 anos de uma região.</p>
        <div class="fchips">${[['pl', '🏴 Inglaterra'], ['sa', '🇮🇹 Itália'], ['de', '🇩🇪 Alemanha'], ['es', '🇪🇸 Espanha'], ['fr', '🇫🇷 França'], ['pt', '🇵🇹 Portugal'], ['nl', '🇳🇱 Holanda'], ['tr', '🇹🇷 Turquia'], ['br', '🇧🇷 Brasil'], ['ar', '🇦🇷 Argentina'], ['eu', '🌍 Resto da Europa'], ['am', '🌎 América do Sul']].map(([k, n]) => `<button class="fchip" data-a="trip" data-v="${k}" ${c.scout && c.scout.trip ? 'disabled' : ''}>✈️ ${n}</button>`).join('')}</div>
        ${c.scout ? `${c.scout.trip ? `<p>✈️ Equipe viajando ${{ pl: 'pela Inglaterra', sa: 'pela Itália', de: 'pela Alemanha', es: 'pela Espanha', fr: 'pela França', pt: 'por Portugal', nl: 'pela Holanda', tr: 'pela Turquia', br: 'pelo Brasil', ar: 'pela Argentina', eu: 'pelo resto da Europa', am: 'pela América do Sul' }[c.scout.trip.reg]}: volta na próxima rodada.</p>` : ''}
          ${c.scout.pend.length ? `<p>👀 Observando: ${c.scout.pend.map(x => esc(x.n)).join(', ')}.</p>` : ''}
          ${c.scout.found.length ? `<h4>💎 Joias encontradas</h4><div class="ftw"><table class="ftab"><tbody>${c.scout.found.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pp || p.pos}</span></td><td class="fpn">${natF(p)}<b>${esc(p.n)}</b><br><small class="muted">${esc(p.note)}</small></td><td>${this.crest(p.cl)} ${esc(this.club(p.cl).short)}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td>pot <b class="${p.pot >= 85 ? 'gold' : ''}">${p.pot}</b></td><td>${eur(p.val)}</td><td><button class="btn btn-ghost btn-sm" data-club="${p.cl}">Ver clube</button></td></tr>`).join('')}</tbody></table></div>` : ''}
          <small class="muted">${c.scout.nrep} relatório${c.scout.nrep === 1 ? '' : 's'} pronto${c.scout.nrep === 1 ? '' : 's'}: o potencial exato aparece no mercado com 🔭.</small>` : ''}</details>
      ${this.st.offers.some(o => o.mine) ? `<div class="fcard"><h4>Suas propostas para os outros técnicos</h4>${this.st.offers.filter(o => o.mine).map(o => this.myOfferRow(o)).join('')}</div>` : ''}`;
  }

  // cabeçalho que ordena: toca uma vez ordena, toca de novo inverte
  mSortTh(k, k2, n) {
    const cur = this.mkt.sort || 'ovr', on = cur === k || cur === k2;
    return `<th class="fm-sh ${on ? 'on' : ''}" data-msort="${cur === k ? k2 : k}" title="Ordenar">${n}${on ? (cur === k ? (k === 'age' || k === 'val' ? ' ▲' : ' ▼') : (k === 'age' || k === 'val' ? ' ▼' : ' ▲')) : ''}</th>`;
  }
  async search() {
    const m = this.mkt; m.busy = true; this.render();
    const r = await this.q('market', { pos: m.pos, pp: m.pp, lg: m.lg, q: m.q, max: m.max, age: m.age, list: m.list, sort: m.sort || 'ovr' });
    m.busy = false; m.res = r.list || []; if (r.error) this.app.toast(r.error, true);
    this.render();
  }

  // antes da proposta: compara o reforço com o seu titular da posição

  /* v196: abre qualquer jogador dos destaques: o seu vai para o cartão; o de outro clube abre a proposta (comparação, radar e valor) */
  anyPlayer(id) {
    const c = this.st.club; if (c && (c.squad.some(x => x.id === id) || c.youth.some(x => x.id === id))) { this.playerModal(id); return; }
    this.q('pone', { id }).then(r => { if (!r || !r.p) { this.app.toast((r && r.error) || 'Jogador não encontrado.', true); return; } this.mkt = this.mkt || {}; this.mkt.res = [r.p, ...((this.mkt.res || []).filter(x => x.id !== id))]; this.bid(id, r.p.ask || r.p.val); });
  }

  bid(pid, ask) {
    const p = (this.mkt.res || []).find(x => x.id === pid) || (this.clubSquad || []).find(x => x.id === pid);
    if (!p) return;
    const c = this.st.club, mine = (c.squad.some(x => x.pp === p.pp) ? c.squad.filter(x => x.pp === p.pp) : c.squad.filter(x => x.pos === p.pos)).sort((a, b) => (c.xi.includes(b.id) - c.xi.includes(a.id)) || b.ovr - a.ovr)[0];
    this.bidFee = Math.round(ask / 1e5) * 1e5; this.bidP = p; this.bidAsk = ask; this.bidSwap = ''; this.bidSell = 0;
    const col = (x, lab) => `<div class="fcmp-c"><small>${lab}</small><b>${esc(x.n)}</b><span>${x.age} anos · ${this.crest(x.cl || c.id)} · ${eur(x.val)}</span><div class="fcmp-o"><span class="fovr big ${ovrCls(x.ovr)}">${x.ovr}</span>${x.pot != null ? `<small>pot. ${x.pot}</small>` : ''}</div></div>`;
    this.modal(`<h3>🛒 Proposta por ${esc(p.n)}</h3>
      <div class="fcmp">${col(p, 'Reforço')}${mine ? col(mine, c.xi.includes(mine.id) ? 'Seu titular' : 'Seu melhor ' + (mine.pp || p.pos)) : '<div class="fcmp-c"><small>Você não tem ninguém nessa posição</small></div>'}</div>
      ${this.radarSVG(p, mine)}
      ${this.atBars(p, mine)}
      ${this.a16HTML(p, mine)}
      ${mine ? `<p class="muted fcmp-tip">${p.ovr > mine.ovr ? `⬆️ Ele é ${p.ovr - mine.ovr} pontos melhor que ${esc(mine.n)}.` : p.ovr < mine.ovr ? `⬇️ ${esc(mine.n)} é melhor hoje.` : 'Mesmo nível do seu titular.'}${p.pot && typeof p.pot === 'string' ? ` Potencial do olheiro: ${p.pot}.` : ''}</p>` : ''}
      ${p.scout ? `<p class="fscout">🔭 Relatório: <b>${esc(p.scout)}</b> (potencial ${p.pot})</p>` : `<p class="muted">Potencial pelo olho: ${esc(String(p.pot))}. <button class="btn btn-ghost btn-sm" data-scout="${p.id}">🔭 Mandar olheiro (€150 mil)</button></p>`}
      <div class="fbid"><small>Pedem ${p.ask ? eur(p.ask) : '(outro técnico decide)'} · seu caixa ${eur(c.cash)}</small>
        <div class="fstep"><button class="btn btn-ghost btn-sm" data-bf="-1000000">−1 mi</button><button class="btn btn-ghost btn-sm" data-bf="-100000">−100 mil</button><b id="fbid-v">${eur(this.bidFee)}</b><button class="btn btn-ghost btn-sm" data-bf="100000">+100 mil</button><button class="btn btn-ghost btn-sm" data-bf="1000000">+1 mi</button></div>
        <div class="fbid-x"><label>🔁 Jogador na troca <select id="fbid-swap" class="input sm"><option value="">ninguém</option>${c.squad.filter(x => x.pos === p.pos || x.ovr >= p.ovr - 10).sort((a, b) => b.ovr - a.ovr).map(x => `<option value="${x.id}" ${this.bidSwap === x.id ? 'selected' : ''}>${esc(x.n)} · ${x.pp || x.pos} ${x.ovr} · ${eur(x.val)}</option>`).join('')}</select></label>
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
      ${r.squad.map(p => `<tr class="${p.xi ? 'fxi' : ''}"><td><span class="fpos ${p.pos}">${p.pp || p.pos}</span></td><td class="fpn">${natF(p)}<b>${esc(p.n)}</b>${p.inj ? ' 🩹' : ''}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td class="muted">${p.pot}</td><td>${p.apps}</td><td>${p.g}</td><td>${eur(p.val)}</td>
        <td>${mine ? '' : `<button class="btn btn-primary btn-sm" data-bid="${p.id}" data-ask="${p.ask || p.val}" data-n="${esc(p.n)}">Proposta</button>`}</td></tr>`).join('')}</tbody></table></div>
      <div class="fm-btns"><button class="btn btn-ghost" data-logo="${id}">🖼️ Escudo deste clube</button><button class="btn btn-ghost" data-close>Fechar</button></div><input type="file" id="flg-file" accept="image/*" hidden>`, true);
  }

  // ---------------------------------------------------------------- base

  youthHTML() {
    const c = this.st.club, T = this.st;
    const cost = [0, 0, 10e6, 15e6, 20e6, 25e6][c.acad + 1];
    const tag = (pot, hi) => ((hi || pot) >= 90 ? ' <em class="tag gem star">🌟 Futuro craque</em>' : (hi || pot) >= 85 ? ' <em class="tag gem">💎 Joia</em>' : '');
    const TRY = [['local', '🏘️ Peneira na cidade', 150e3, '3 garotos'], ['nac', '🗺️ Peneira no país', 600e3, '4 garotos, nível melhor'], ['mundo', '✈️ Olheiros pelo mundo', 2e6, '4 garotos de outros países, mais chance de craque']];
    const tr = c.tryout;
    const cand = tr ? `<div class="fy-grid">${tr.list.map((x, k) => `<div class="fy-card cand ${x.signed ? 'done' : ''}"><div class="fy-h"><span class="fpos ${x.pos}">${x.pp}</span>${natF(x)}<b>${esc(x.n)}</b>${tag(0, x.hi)}</div>
        <div class="fy-n"><span><span class="fovr ${ovrCls(x.ovr)}">${x.ovr}</span><small>geral</small></span><span><b>${x.lo}–${x.hi}</b><small>potencial (olho)</small></span><span><b>${x.age}</b><small>anos</small></span></div>
        ${x.signed ? '<p class="gold">✅ Na base</p>' : `<button class="btn btn-primary btn-sm" data-a="ysign" data-v="${k}">✍️ Contratar · luvas ${eur(x.fee)}</button>`}</div>`).join('')}</div>
        <small class="muted">O potencial é o que os olheiros enxergam: quanto melhor a base, mais certeiro. Os que você não contratar vão embora na próxima peneira.</small>` : '';
    const mentorName = id => { const m = c.squad.find(x => x.id === id); return m ? m.n.split(' ').slice(-1)[0] : null; };
    const card = p => { const t = p.tp || { f: 'eq', i: 2 }, pc = p.pot > p.ovr ? Math.round((p.ovr - 40) / Math.max(1, p.pot - 40) * 100) : 100;
      return `<div class="fy-card ${p.inj ? 'inj' : ''}"><div class="fy-h"><span class="fpos ${p.pos}">${p.pp || p.pos}</span>${natF(p)}<button class="flink" data-pl="${p.id}"><b>${esc(p.n)}</b></button>${p.jo ? ' <em class="tag gem star" title="A joia que o clube guardou para você">💎 Cria do técnico</em>' : tag(p.pot)}${p.inj ? ' 🩹' : ''}</div>
        <div class="fy-n"><span><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span><small>geral</small></span><span><b class="${p.pot >= 85 ? 'gold' : ''}">${p.pot}</b><small>potencial</small></span><span><b>${p.age}</b><small>anos</small></span><span><b class="${p.ys > 0 ? 'pos' : ''}">${p.ys > 0 ? '+' : ''}${p.ys.toFixed(1)}</b><small>na temporada</small></span></div>
        <div class="fy-bar" title="Do geral até o potencial"><i style="width:${pc}%"></i></div>
        <p class="fy-t">🏋️ ${esc(YTF[t.f] || 'Equilibrado')}${t.f === 'pos' && t.to ? ` → <b>${t.to}</b> ${t.pr}%` : ''} · ${['', '🟢 leve', '🟡 normal', '🔴 forte'][t.i || 2]}${t.m && mentorName(t.m) ? ` · 🤝 ${esc(mentorName(t.m))}` : ''}${t.done ? ` · ✅ aprendeu ${t.done}` : ''}</p>
        <div class="fy-b"><button class="btn btn-ghost btn-sm" data-a="ytmodal" data-p="${p.id}">🏋️ Treino</button>${p.inj ? '' : p.sx ? `<small class="fy-cd">⏳ ${p.sx} rod.</small>` : `<button class="btn btn-primary btn-sm fy-go" data-a="ysess" data-p="${p.id}">⚡ Aplicar</button>`}<button class="btn btn-primary btn-sm" data-a="promote" data-p="${p.id}" ${p.age < 16 ? 'disabled title="Só com 16 anos"' : ''}>⬆️ Subir</button>${p.age >= 17 ? `<button class="btn btn-ghost btn-sm" data-a="loan" data-p="${p.id}">🔄 Emprestar</button>` : ''}<button class="btn btn-ghost btn-sm" data-a="release" data-p="${p.id}">Dispensar</button></div></div>`; };
    const ys = c.youth.slice().sort((a, b) => b.pot - a.pot || b.ovr - a.ovr);
    return `<div class="fcard"><h4>🌱 Categoria de base · nível ${c.acad}/5 · ${c.youth.length}/${YMAX} garotos</h4>
      <p class="muted">Todo começo de temporada chegam ${3 + c.acad} garotos novos (mais e melhores com a base em nível alto). Cada um tem treino próprio: escolha o foco, a intensidade e um veterano para ser o mentor. Com 16 anos dá para subir para o profissional; com 17, emprestar para um clube menor (joga mais e volta melhor).</p>
      ${c.acad < 5 ? `<button class="btn btn-ghost btn-sm" data-a="upgrade" data-v="acad">⬆️ Melhorar a base para o nível ${c.acad + 1} (${eur(cost)})</button>` : '<p>✅ Base no nível máximo.</p>'}</div>
      <div class="fcard fy-try"><h4>🔎 Peneira · garotos de fora</h4><div class="fm-btns">${TRY.map(([k, n, v, d]) => `<button class="btn ${c.tryNow ? 'btn-ghost' : 'btn-primary'} btn-sm" data-a="tryout" data-v="${k}" ${c.tryNow ? 'disabled title="Uma peneira por rodada"' : ''}>${n}<small> · ${eur(v)} · ${d}</small></button>`).join('')}</div>
        ${c.tryNow ? '<small class="muted">Peneira desta rodada já feita. Na próxima rodada dá para fazer outra.</small>' : ''}${cand}</div>
      ${ys.length ? `<div class="fy-grid">${ys.map(card).join('')}</div>` : '<div class="fcard"><p class="muted">Base vazia: os garotos chegam no começo da temporada, ou faça uma peneira.</p></div>'}
      ${c.loans.length ? `<div class="fcard"><h4>🔄 Emprestados (voltam no fim da temporada)</h4><div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Onde</th><th>Id</th><th>Geral</th><th>Pot</th><th>J</th><th>G</th><th>Nota</th></tr></thead><tbody>
        ${c.loans.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pp || p.pos}</span></td><td class="fpn">${natF(p)}<b>${esc(p.n)}</b></td><td>${this.crest(p.on)} ${esc(this.club(p.on).short)}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td>${p.pot}</td><td>${p.apps}</td><td>${p.g}</td><td>${p.rt ? p.rt.toFixed(1) : '–'}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  }
  // treino individual do garoto (foco, intensidade, nova posição e mentor)
  ytModal(id) {
    const c = this.st.club, p = c.youth.find(x => x.id === id); if (!p) return this.closeModal();
    const t = p.tp || { f: 'eq', i: 2 }, gk = p.pos === 'GOL';
    const fs = Object.entries(YTF).filter(([k]) => (k === 'gol' ? gk : k === 'pos' ? !gk && p.opts.length : !(gk && k === 'atq')));
    const ms = c.squad.filter(m => m.age >= 27 && m.pos === p.pos).sort((a, b) => b.ovr - a.ovr);
    this.modal(`<h3>🏋️ Treino de ${esc(p.n)} <small class="muted">${p.pp} · ${p.age} anos · ${p.ovr} → ${p.pot}</small></h3>
      <h4>Foco</h4><div class="fchips">${fs.map(([k, n]) => `<button class="fchip ${t.f === k ? 'sel' : ''}" data-ytf="${p.id}:${k}">${n}</button>`).join('')}</div>
      ${t.f === 'at' ? (() => { const AV = a16(p); return `<label class="fy-at"><small>Qual atributo?</small><select class="input sm" data-yta="${p.id}"><option value="">escolha…</option>${A16_GRP.filter(([g]) => g !== 'gol' || gk).map(([g, gn]) => `<optgroup label="${gn}">${A16.filter(a => a[2] === g).map(([k, n]) => `<option value="${k}" ${t.a === k ? 'selected' : ''}>${n} (${AV[k]}${p.ax && p.ax[k] ? `, +${Math.round(p.ax[k])} de treino` : ''})</option>`).join('')}</optgroup>`).join('')}</select></label>`; })() : ''}
      <p class="muted">${t.f === 'at' ? `Treina só um dos 16 atributos (até +15 com o tempo). O treino especial dá um salto maior.${t.a ? '' : ' <b>Escolha o atributo acima.</b>'}` : t.f === 'eq' ? 'Equilibrado: evolui o geral um pouco mais rápido.' : t.f === 'pos' ? 'Aprende uma posição nova perto da dele (umas 12 a 18 rodadas).' : 'Fortalece esse atributo e tira um pouco dos outros.'}</p>
      ${t.f === 'pos' ? `<h4>Nova posição ${t.to ? `· ${t.pr}%` : ''}</h4><div class="fchips">${p.opts.map(x => `<button class="fchip ${t.to === x ? 'sel' : ''}" data-ytto="${p.id}:${x}"><b>${x}</b> ${esc(PPN[x] || '')}</button>`).join('')}</div>` : ''}
      <h4>Intensidade</h4><div class="fseg">${[[1, '🟢 Leve', 'evolui menos, sem lesão'], [2, '🟡 Normal', ''], [3, '🔴 Forte', '+40% de evolução, risco de lesão']].map(([v, n, tip]) => `<button class="${(t.i || 2) === v ? 'sel' : ''}" data-yti="${p.id}:${v}" title="${tip}">${n}</button>`).join('')}</div>
      <h4>🤝 Mentor <small class="muted">(veterano do mesmo setor: +25% de evolução)</small></h4>
      <select class="input sm" data-ytm="${p.id}"><option value="">ninguém</option>${ms.map(m => `<option value="${m.id}" ${t.m === m.id ? 'selected' : ''}>${esc(m.n)} · ${m.pp} · ${m.age} anos · ${m.ovr}</option>`).join('')}</select>
      ${this.atBars(p)}
      <div class="fy-sess"><h4>⚡ Treino especial</h4><p class="muted">Aplica agora uma sessão com o foco, a intensidade e o mentor escolhidos acima: o garoto evolui na hora e às vezes revela um potencial maior (com base forte e mentor, a chance sobe). Depois precisa descansar: ${['', '2', '3', '4'][t.i || 2]} rodadas no ${['', 'leve', 'normal', 'forte'][t.i || 2]}.${(t.i || 2) === 3 ? ' 🔴 No forte há risco de lesão.' : ''}</p>
        ${p.inj ? '<p class="neg">🩹 Machucado: espere ele voltar.</p>' : p.sx ? `<button class="btn btn-ghost" disabled>⏳ Recarregando · pronto em ${p.sx} rodada${p.sx > 1 ? 's' : ''}</button>` : `<button class="btn btn-primary" data-a="ysess" data-p="${p.id}">⚡ Aplicar treino</button>`}
        ${p.ptb ? `<small class="gold">💎 Já ganhou +${p.ptb} de potencial nos treinos especiais (máx. +10)</small>` : ''}</div>
      <div class="fm-btns"><button class="btn btn-ghost" data-close>Fechar</button></div>`);
  }
  ytResult(r) {
    const B = r.before, A = r.after, gk = this.st.club.youth.some(x => x.n === r.n && x.pos === 'GOL');
    const FN = { atq: 'Finalização', def: 'Marcação', pas: 'Passe', fis: 'Físico', gol: 'Goleiro', eq: 'Equilibrado', pos: 'Nova posição', at: r.ak ? A16N[r.ak] : 'Atributo' };
    const rows = ATN.map(([a, n], k) => { if (k === 4 && !gk) return ''; const d = A.at[k] - B.at[k];
      return `<div class="fys-r ${d > 0 ? 'up' : ''}"><span>${n}</span><div class="fys-b"><i class="b" style="width:${B.at[k]}%"></i><i class="a" data-w="${A.at[k]}" style="width:${B.at[k]}%"></i></div><b>${A.at[k]}</b><small>${d > 0 ? '+' + d : d < 0 ? d : ''}</small></div>`; }).join('');
    this.modal(`<div class="fys"><h3>⚡ Treino de ${esc(r.n)}</h3><p class="muted">Foco: ${esc(FN[r.focus] || '')}</p>
      ${r.inj ? `<p class="fys-inj">🩹 Sentiu no treino forte: ${r.inj} rodada${r.inj > 1 ? 's' : ''} fora. Ainda evoluiu um pouco.</p>` : ''}
      <div class="fys-big"><div><small>Geral</small><b>${B.ovr} → <span class="${A.ovr > B.ovr ? 'pos' : ''}">${A.ovr}</span></b><em>+${r.exact.ovr.toFixed(1)}</em></div>
        <div class="${r.boom ? 'boom' : ''}"><small>Potencial</small><b>${B.pot} → <span class="${A.pot > B.pot ? 'gold' : ''}">${A.pot}</span></b>${r.boom ? `<em>💎 +${r.boom}</em>` : '<em>–</em>'}</div></div>
      ${r.ak ? `<div class="fys-big"><div><small>🎯 ${esc(A16N[r.ak] || '')}</small><b>${r.a0} → <span class="${r.a1 > r.a0 ? 'pos' : ''}">${r.a1}</span></b><em>${r.a1 > r.a0 ? '+' + (r.a1 - r.a0) : ''}</em></div></div>` : ''}
      ${r.boom ? `<div class="fys-gem">💎 ${r.boom >= 3 ? 'EXPLOSÃO DE TALENTO!' : r.boom === 2 ? 'Talento escondido apareceu!' : 'Evolução acima do esperado!'} O potencial dele subiu.</div>` : ''}
      <div class="fys-at">${rows}</div>
      <p class="muted">⏳ Próximo treino especial em ${r.next} rodada${r.next > 1 ? 's' : ''}.</p>
      <div class="fm-btns"><button class="btn btn-primary" data-close>Show!</button></div></div>`);
    play(r.boom ? 'fanfare' : 'pop');
    setTimeout(() => document.querySelectorAll('.fys-b i.a').forEach(e => { e.style.width = e.dataset.w + '%'; }), 120);
  }
  async ytSend(id, d) { const r = await this.send('ytrain', { pid: id, ...d }); if (r && r.error) return; setTimeout(() => this.ytModal(id), 250); }

  // relatório do adversário (auxiliar técnico)
  oppHTML() {
    const s = this.st; if (s.phase !== 'office' || !s.myNext) return '';
    const key = s.season + ':' + s.round + ':' + s.kind + ':' + s.myNext.opp;
    if (!this.extra.opp || this.extra.oppK !== key) { if (this.extra.oppL !== key) { this.extra.oppL = key; this.q('opp').then(r => { this.extra.opp = r; this.extra.oppK = key; if (this.tab === 'tactic') this.render(); }); } return ''; }
    const R = this.extra.opp; if (!R || R.none || R.error || !R.sug) return ''; /* v222: relatório do adversário com erro derrubava a tela da Tática */
    const c = s.club, T = c.tactic, SN = { GOL: '🧤', DEF: '🛡️', MEI: '🎯', ATA: '⚔️' };
    const STY = { defensivo: 'Defensivo', equilibrado: 'Equilibrado', ofensivo: 'Ofensivo', contra: 'Contra-ataque', posse: 'Toque de bola' };
    const sugL = Object.entries(R.sug).map(([k, v]) => k === 'style' ? `Estilo ${STY[v] || v}` : k === 'press' ? 'Pressão alta' : (INSTR.find(x => x[0] === k) || [, k, []])[2].reduce((a, [vv, n]) => vv === v ? `${(INSTR.find(x => x[0] === k) || [, ''])[1].replace(/^\S+\s/, '')}: ${n}` : a, ''));
    const same = Object.entries(R.sug).every(([k, v]) => k === 'press' ? !!T.press === v : (T[k] || '') === v);
    const bar = (a, b) => `<span class="fop-b"><i style="width:${Math.max(4, Math.min(100, (a - 50) * 2.2))}%"></i></span>`;
    return `<details class="fcard fop" data-grp="t-opp" ${this.grpOpen['t-opp'] !== false ? 'open' : ''}><summary><b>🔎 Relatório do adversário</b> ${this.crest(R.opp)} <b>${esc(this.club(R.opp).name)}</b> <small class="muted">${esc(R.comp)}${R.stage ? ' · ' + esc(R.stage) : ''} · ${R.neutral ? 'campo neutro' : R.home ? 'em casa' : 'fora'}</small></summary>
      <div class="fop-top"><span>${R.pos && R.form.length ? `<b>${R.pos}º</b> na tabela` : ''}</span><span class="fop-form">${R.form.map(x => `<i class="${x}">${x}</i>`).join('') || '<small class="muted">sem jogos</small>'}</span><span>📐 ${esc(R.tac.form || '?')}${R.tac.style ? ` · ${STY[R.tac.style] || R.tac.style}` : ''}</span></div>
      <div class="fop-sec">${['GOL', 'DEF', 'MEI', 'ATA'].map(g => `<div><small>${SN[g]} ${g}</small><div class="fop-row"><em>${R.sec.me[g]}</em>${bar(R.sec.me[g])}<em class="op">${R.sec.op[g]}</em>${bar(R.sec.op[g])}</div></div>`).join('')}<small class="muted">nós em cima · eles embaixo</small></div>
      <ul class="fop-ins">${R.ins.map(([i, t]) => `<li><span>${i}</span>${esc(t)}</li>`).join('')}</ul>
      <details class="fop-xi" data-grp="t-oppxi" ${this.grpOpen['t-oppxi'] ? 'open' : ''}><summary class="muted">👥 Escalação provável</summary><div class="fop-l">${R.xi.map(p => `<span><i class="fpos ${p.pos}">${esc(p.pp)}</i><i class="fovr ${ovrCls(p.ovr)}">${p.ovr}</i>${natF(p)}${esc(p.n)}${p.fit < 80 ? ' <small class="neg">🥵</small>' : ''}${p.tr.length ? ` <small class="gold">${p.tr.join(' ')}</small>` : ''}</span>`).join('')}</div></details>
      ${sugL.length ? `<div class="fop-sug"><b>💡 Sugestão do auxiliar</b><p>${sugL.map(esc).join(' · ')}</p>${R.why.length ? `<small class="muted">${R.why.map(esc).join(' ')}</small>` : ''}
        <button class="btn ${same ? 'btn-ghost' : 'btn-primary'} btn-sm" data-a="oppapply" ${same ? 'disabled' : ''}>${same ? '✓ Já está assim' : '✅ Aplicar sugestão'}</button></div>` : ''}</details>`;
  }

  // carreira do técnico: sala de troféus, campanha de cada título, temporada atual e retrospecto
  careerHTML() {
    const d = this.extra.car;
    if (!d) { this.q('car').then(r => { this.extra.car = r || { none: true }; if (this.tab === 'career') this.render(); }); return '<div class="fcard"><p class="muted">carregando…</p></div>'; }
    if (d.none) return '<div class="fcard"><p class="muted">Sua carreira começa a contar a partir do primeiro jogo.</p></div>';
    const R = d.rec || { j: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }, ap = R.j ? Math.round((R.w * 3 + R.d) / (R.j * 3) * 100) : 0;
    const big = d.titles.filter(t => !t.minor), small = d.titles.filter(t => t.minor);
    const lvl = big.length >= 12 ? ['👑', 'Lenda'] : big.length >= 6 ? ['🌟', 'Consagrado'] : big.length >= 3 ? ['🏅', 'Vencedor'] : big.length >= 1 ? ['🎖️', 'Campeão'] : R.j >= 60 ? ['📋', 'Experiente'] : ['🌱', 'Promessa'];
    const yr = s => `${s}/${String(s + 1).slice(2)}`;
    const clubs = [...new Set(d.seasons.map(x => x.cl).concat(d.club ? [d.club] : []))];
    const ic = t => (t.t.match(/^\S+/) || ['🏆'])[0], tn = t => t.t.replace(/^\S+\s*/, '');
    const tro = big.map((t, i) => `<button class="fcr-tro ${t.k && /ucl|lib|cwc|ic/.test(t.k) ? 'gold' : ''}" data-crt="${i}"><span class="fcr-ti">${ic(t)}</span><b>${esc(tn(t))}</b><small>${yr(t.s)}</small><span class="fcr-tc">${this.crest(t.cl)}</span></button>`).join('');
    const count = {}; big.forEach(t => { count[tn(t)] = (count[tn(t)] || 0) + 1; });
    const campRow = C => `<div class="fcr-camp"><div class="fcr-ch"><b>${esc(C.name)}</b><small>${C.j} J · ${C.w}V ${C.d}E ${C.l}D · ${C.gf}-${C.ga}</small></div>
      <div class="fcr-res">${C.res.slice(-12).map(([o, gf, ga, st, home, pen]) => `<span class="${gf > ga ? 'w' : gf < ga ? 'l' : 'd'}" title="${esc(st || '')} ${home ? 'em casa' : 'fora'} contra ${esc(this.club(o).name)}">${this.crest(o)}<b>${gf}-${ga}</b>${pen ? `<i>pên. ${pen}</i>` : ''}</span>`).join('')}</div>
      ${C.sc.length ? `<small class="muted">⚽ ${C.sc.map(([n, g]) => `${esc(n)} ${g}`).join(' · ')}</small>` : ''}</div>`;
    return `<div class="fcr">
      <section class="fcard fcr-head"><div class="fcr-lv">${lvl[0]}</div><div><h3>${esc(d.name)}</h3><small class="muted">${lvl[1]} · técnico desde ${yr(d.since)} · ${d.club ? `hoje no ${esc(this.club(d.club).name)}` : 'sem clube'}</small>
        <div class="fcr-cls">${clubs.map(c => this.crest(c)).join('')}</div></div></section>
      <section class="fcard"><h4>📊 Retrospecto</h4><div class="fcr-num"><div><b>${R.j}</b><small>jogos</small></div><div class="pos"><b>${R.w}</b><small>vitórias</small></div><div><b>${R.d}</b><small>empates</small></div><div class="neg"><b>${R.l}</b><small>derrotas</small></div><div><b>${ap}%</b><small>aproveit.</small></div><div><b>${R.gf}-${R.ga}</b><small>gols</small></div></div>
        ${d.gt ? `<p class="muted">⚽ Tipos de gol: ${Object.entries(d.gt).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `<b>${n}</b> ${esc(k === 'contra' ? 'contra (do rival)' : k === 'outro' ? 'outros' : (TPN[k] || k))}`).join(' · ')}</p>` : ''}
        ${d.best ? `<p class="muted">💥 Maior vitória: <b>${d.best.gf} a ${d.best.ga}</b> contra ${esc(this.club(d.best.opp).name)} (${esc(d.best.name)}, ${yr(d.best.s)})</p>` : ''}</section>
      <section class="fcard fcr-room"><h4>🏆 Sala de troféus <small class="muted">${big.length} título${big.length === 1 ? '' : 's'}${big.length ? ' · toque para ver a campanha' : ''}</small></h4>
        ${big.length ? `<div class="fcr-shelf">${tro}</div><p class="fcr-cnt">${Object.entries(count).map(([n, k]) => `<span>${esc(n)} <b>×${k}</b></span>`).join('')}</p>` : '<p class="muted">A estante está vazia. O primeiro título aparece aqui, com a campanha inteira.</p>'}
        ${small.length ? `<details data-grp="cr-small" ${this.grpOpen['cr-small'] ? 'open' : ''}><summary class="muted">🎖️ Prêmios, metas e acessos (${small.length})</summary><div class="fcr-small">${small.map(t => `<span>${esc(t.t)} <i>${yr(t.s)}</i></span>`).join('')}</div></details>` : ''}</section>
      <section class="fcard"><h4>📈 Campanha da temporada ${yr(d.season)}</h4>${d.cur.length ? d.cur.sort((a, b) => b.j - a.j).map(campRow).join('') : '<p class="muted">Nenhum jogo ainda nesta temporada.</p>'}</section>
      <section class="fcard"><h4>🗂️ Temporada a temporada</h4>${d.seasons.length ? `<div class="ftw"><table class="ftab sm"><thead><tr><th>Temp.</th><th></th><th>Liga</th><th>J</th><th>V</th><th>E</th><th>D</th><th>Gols</th><th>Títulos</th></tr></thead><tbody>${d.seasons.map(x => { const h = d.hist.find(y => y.s === x.s && !y.fired), tt = big.filter(t => t.s === x.s); return `<tr><td>${yr(x.s)}</td><td>${this.crest(x.cl)}</td><td>${h ? `${h.pos}º${h.met ? ' 🎯' : ''}` : x.s === d.season ? '<small class="muted">em andamento</small>' : '–'}${d.hist.some(y => y.s === x.s && y.fired) ? ' 🚪' : ''}</td><td>${x.j}</td><td>${x.w}</td><td>${x.d}</td><td>${x.l}</td><td>${x.gf}-${x.ga}</td><td>${tt.map(ic).join('') || '–'}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Aparece depois do primeiro jogo.</p>'}</section></div>`;
  }
  campModal(i) {
    const d = this.extra.car, t = d && d.titles.filter(x => !x.minor)[i]; if (!t) return;
    const C = t.camp, yr = `${t.s}/${String(t.s + 1).slice(2)}`;
    this.modal(`<h3>${esc(t.t)} · ${yr}</h3><p class="muted">${this.crest(t.cl)} ${esc(this.club(t.cl).name)}</p>
      ${C ? `<div class="fcr-num"><div><b>${C.j}</b><small>jogos</small></div><div class="pos"><b>${C.w}</b><small>vitórias</small></div><div><b>${C.d}</b><small>empates</small></div><div class="neg"><b>${C.l}</b><small>derrotas</small></div><div><b>${C.gf}-${C.ga}</b><small>gols</small></div></div>
        ${C.sc.length ? `<h4>⚽ Artilheiros da campanha</h4><p>${C.sc.map(([n, g]) => `<b>${esc(n)}</b> ${g}`).join(' · ')}</p>` : ''}
        <h4>📋 Jogo a jogo</h4><div class="fcr-list">${C.res.map(([o, gf, ga, st, home, pen]) => `<div class="${gf > ga ? 'w' : gf < ga ? 'l' : 'd'}"><small>${esc(st || '')}</small><span>${home ? '🏠' : '✈️'} ${this.crest(o)} ${esc(this.club(o).name)}</span><b>${gf} - ${ga}</b>${pen ? `<i>pên. ${pen}</i>` : ''}</div>`).join('')}</div>`
      : '<p class="muted">Esse título é de antes da aba Carreira existir: a campanha jogo a jogo não foi guardada.</p>'}
      <div class="fm-btns"><button class="btn btn-ghost" data-close>Fechar</button></div>`);
  }

  // diretoria (estilo FM): verba, teto da folha, pedidos e staff
  boardHTML() {
    const s = this.st, c = s.club, D = c.dir, offers = s.offers.filter(o => !o.mine), mine = s.offers.filter(o => o.mine);
    const shutW = s.win && !s.win.open, prop = `${shutW ? '<p class="fcard muted fbd2-of">🔒 Janela fechada: não chegam propostas novas. As que já estão aqui ainda podem ser aceitas até vencer.</p>' : ''}<section class="fcard fbd2-of"><h4>📨 Propostas pelos seus jogadores ${offers.length ? `<em class="tag gem">${offers.length}</em>` : ''}</h4>${offers.length ? offers.map(o => this.offerRow(o)).join('') + '<p class="muted">Propostas vencem em 2 rodadas (ou quando a janela fecha).</p>' : '<p class="muted">Nenhuma proposta agora. Colocar um jogador à venda (no Elenco) atrai ofertas mais rápido.</p>'}</section>
      ${mine.length ? `<section class="fcard fbd2-of"><h4>📤 Suas propostas</h4>${mine.map(o => this.myOfferRow(o)).join('')}</section>` : ''}`;
    if (!D) return `<div class="fbd2">${prop}</div>`;
    const pctW = Math.min(100, Math.round(D.bill / Math.max(1, D.wg) * 100)), room = D.wg - D.bill, mv = Math.min(D.tr, 5e6), mw = Math.max(0, Math.min(room, 100000));
    return `<div class="fbd2">${prop}
      <section class="fcard fbd2-n"><div><small>💰 Verba para contratar</small><b class="${D.tr < 1e6 ? 'neg' : ''}">${eur(D.tr)}</b><em>vendas devolvem ${D.pct}%</em></div>
        <div><small>💼 Salários por rodada</small><b>${eur(D.bill)} <span class="muted">/ ${eur(D.wg)}</span></b><div class="fbd-bar"><i style="width:${pctW}%;background:${pctW > 97 ? '#ff6b5b' : pctW > 85 ? '#f6c453' : '#3ddc84'}"></i></div><em>sobram ${eur(Math.max(0, room))}</em></div>
        <div class="fbd2-mv"><button class="btn btn-ghost btn-sm" data-a="budmove" data-v="tw:${mv}" ${mv <= 0 ? 'disabled' : ''}>💰 → 💼 ${eur(mv)}</button><button class="btn btn-ghost btn-sm" data-a="budmove" data-v="wt:${mw}" ${mw <= 0 ? 'disabled' : ''}>💼 → 💰 ${eur(mw * D.rate)}</button></div></section></div>`;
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
    const myL = this.st.club && this.st.club.lg, lgO = k => `<option value="${k}" ${lg === k ? 'selected' : ''}>${LG[k].flag} ${LG[k].name}${k === myL ? ' · você' : ''}</option>`;
    const sub = `<div class="fcup-top"><select class="input sm fcup-sel" id="t-lg">${myL && LGS.includes(myL) ? lgO(myL) : ''}<optgroup label="Europa">${LGS.filter(k => k !== myL && EUR_L.includes(k)).map(lgO).join('')}</optgroup><optgroup label="América do Sul">${LGS.filter(k => k !== myL && !EUR_L.includes(k)).map(lgO).join('')}</optgroup></select>
      <div class="fseg fcup-sub">${[['tab', 'Tabela'], ['art', '⚽ Gols'], ['aw', '🏅 Prêmios'], ['hist', '🏆 Campeões'], ['gal', '🎖️ Galeria']].map(([k, n]) => `<button class="${this.tsub === k ? 'sel' : ''}" data-tsub="${k}">${n}</button>`).join('')}</div></div>`;
    if (this.tsub === 'art') {
      const d = this.extra['art' + lg];
      if (!d) { this.q('scorers', { lg }).then(r => { this.extra['art' + lg] = r; this.render(); }); return `<div class="fcard">${sub}<p class="muted">carregando…</p></div>`; }
      const L = (arr, f, lab, vf, ico) => this.topList(arr, f, lab, lg, vf, ico);
      return `<div class="fcard">${sub}<button class="btn btn-ghost btn-sm" data-a="reload">↻ Atualizar</button></div><div class="fc-grid tsl-grid">${L(d.goals, p => p.g + ' gols', '⚽ Artilheiros', p => p.g, '⚽')}${L(d.assists, p => p.a + ' assist.', '🅰️ Assistências', p => p.a, '🅰️')}${L(d.rating, p => p.rt.toFixed(2), '⭐ Melhores jogadores', p => Math.max(0.05, p.rt - 5.5), '⭐')}</div>`;
    }
    if (this.tsub === 'aw') return this.awardsHTML(sub);
    if (this.tsub === 'hist') {
      const d = this.extra.hist;
      if (!d) { this.q('hist').then(r => { this.extra.hist = r; this.render(); }); return `<div class="fcard">${sub}<p class="muted">carregando…</p></div>`; }
      return `<div class="fcard">${sub}${d.hist.length ? d.hist.map(h => `<div class="fh-row"><b>${h.season}/${String(h.season + 1).slice(2)}</b>${LGS.filter(k => h.lgs[k]).map(k => `<span>${LG[k].flag} 🏆 <b>${esc(h.lgs[k].champ)}</b>${h.lgs[k].aw ? `<small>⭐ craque ${esc(h.lgs[k].aw.craque ? h.lgs[k].aw.craque.n + ' (' + h.lgs[k].aw.craque.cl + ')' : '–')} · ⚽ artilheiro ${esc(h.lgs[k].aw.art ? h.lgs[k].aw.art.n + ' (' + h.lgs[k].aw.art.v + ')' : '–')} · 🌱 revelação ${esc(h.lgs[k].aw.rev ? h.lgs[k].aw.rev.n + ' (' + h.lgs[k].aw.rev.cl + ')' : '–')}</small>` : h.lgs[k].top ? ` · artilheiro ${esc(h.lgs[k].top.n)} (${h.lgs[k].top.g})` : ''}</span>`).join('')}</div>`).join('') : '<p class="muted">A primeira temporada ainda não terminou.</p>'}</div>`;
    }
    if (this.tsub === 'gal') {
      return `<div class="fcard">${sub}${s.gal.length ? s.gal.map(m => `<div class="fgal"><b>🧑‍💼 ${esc(m.name)}</b><small>${m.club ? `Hoje no ${esc(this.club(m.club).name)}` : 'Sem clube'} · ${m.hist.filter(h => !h.fired).length} temporada(s)</small>
        <div class="pf-fut-t">${m.titles.filter(t => !t.minor).map(t => `<span class="big">${esc(t.t)} ${t.s}/${String(t.s + 1).slice(2)}<i>${esc(this.club(t.cl).short)}</i></span>`).join('')}${m.titles.filter(t => t.minor).map(t => `<span>${esc(t.t)} · ${t.s}</span>`).join('')}${m.titles.length ? '' : '<small class="muted">Nenhum troféu ainda.</small>'}</div>
        ${m.hist.length ? `<small class="muted">${m.hist.map(h => `${h.s}: ${esc(this.club(h.cl).short)} ${h.fired ? '🚪 demitido' : `${h.pos}º ${h.met ? '🎯' : ''}`}`).join(' · ')}</small>` : ''}</div>`).join('') : '<p class="muted">A galeria enche no fim de cada temporada: títulos, prêmios dos seus jogadores e metas cumpridas. Aparece também no seu perfil do site.</p>'}</div>`;
    }
    const rows = s.tables[lg];
    const poHTML = lg === 'ch' ? this.poHTML() : '';
        const nTab = (s.tables[lg] || []).length, ZS = ZONES[lg] || [], zone = k => { for (const [z, a, b] of ZS) { const lo = b < 0 ? nTab + 1 + b : a, hi = b < 0 ? nTab : b; if (k + 1 >= lo && k + 1 <= hi) return z; } return ''; };
    const ld = rows[0], ban = ld ? `<div class="fst-ban ${lg}"><span class="fst-fl">${LG[lg] ? LG[lg].flag : ""}</span><div class="fst-t"><b>${LG[lg] ? LG[lg].name : ""}</b><small>${lg === 'ch' && s.xc && s.xc.po ? `Rodada ${Math.min(46, (rows[0] ? Math.max(...rows.map(r => r[1])) : 0) + 1)} de 46` : `Rodada ${Math.min(s.round + 1, s.rounds)} de ${s.rounds}`} · ${rows.length} clubes</small></div><div class="fst-ld"><small>Líder</small>${this.crest(ld[0], true)}<span><b>${esc(this.club(ld[0]).short)}</b><em>${ld[7]} pts</em></span></div></div>` : "";
    return `<div class="fcard fst-card">${sub}${ban}${PSTL.has(lg) ? this.leaguePoster(lg, rows, zone, my, mg) + '<details class="fdet"><summary>📋 Tabela detalhada (V/E/D, gols, últimos jogos)</summary>' : ''}<div class="ftw"><table class="ftab fstand ${lg}"><thead><tr><th>#</th><th></th><th>Clube</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th><th>Pts</th><th>Últimos</th></tr></thead><tbody>
      ${rows.map(([id, P, W, D, L, GF, GA, Pts, form], k) => `<tr class="${id === my ? 'me' : ''} ${mg.has(id) ? 'hum' : ''} ${s.club && s.club.goal && s.club.lg === lg && k + 1 === s.club.goal.pos ? 'goalline' : ''}"><td><i class="zn ${zone(k)}">${k + 1}</i></td><td>${this.crest(id)}</td><td class="fpn"><button class="flink" data-club="${id}"><b>${this.cn(id)}</b></button>${mg.has(id) ? ` <em class="tag mgr">🧑‍💼 ${esc(mg.get(id))}</em>` : ''}</td>
        <td>${P}</td><td>${W}</td><td>${D}</td><td>${L}</td><td>${GF}</td><td>${GA}</td><td>${GF - GA}</td><td><b>${Pts}</b></td><td class="frm">${[...form].map(x => `<i class="${x === 'V' ? 'v' : x === 'D' ? 'd' : 'e'}"></i>`).join('')}</td></tr>`).join('')}</tbody></table></div>${PSTL.has(lg) ? '</details>' : ''}
      <p class="muted fleg">${ZS.map(([z, a, b, t]) => `<span class="fleg-i"><i class="zn ${z}"></i>${b < 0 ? `os ${-b} últimos` : a === b ? `${a}º` : `${a}º ao ${b}º`}: ${t}</span>`).join('')}${ZNOTE[lg] ? `<span class="fleg-i muted">${ZNOTE[lg]}</span>` : ''}${s.club && s.club.lg === lg ? ` · <b class="gold">— meta da sua diretoria: ${esc(s.club.goal.t.toLowerCase())}</b>` : ''}</p></div>${poHTML}`;
  }
  // v179: tabela da liga no estilo da arte de TV de cada campeonato (sem logos oficiais)
  leaguePoster(lg, rows, zone, my, mg) {
    const mw = rows.length ? Math.max(...rows.map(r => r[1])) : 0, gd = r => { const v = r[5] - r[6]; return (v > 0 ? '+' : '') + v; };
    const nm = id => esc(lg === 'de' ? (this.club(id).name || '').toUpperCase() : this.club(id).name || '');
    const J = r => r[1], V = r => r[2], Dr = r => r[4], GP = r => r[5], GC = r => r[6], PT = r => r[7]; /* v181: vitórias, derrotas, gols marcados e sofridos em todas */
    const COL = { de: [['PTS', PT], ['J', J], ['V', V], ['D', Dr], ['GP', GP], ['GC', GC], ['SG', gd]], es: [['PTS', PT], ['PJ', J], ['G', V], ['P', Dr], ['GF', GP], ['GC', GC], ['DIF', gd]], pl: [['P', J], ['W', V], ['L', Dr], ['GF', GP], ['GA', GC], ['GD', gd], ['PTS', PT]], sa: [['J', J], ['V', V], ['D', Dr], ['GP', GP], ['GC', GC], ['SG', gd], ['PTS', PT]], ch: [['P', J], ['W', V], ['L', Dr], ['GF', GP], ['GA', GC], ['GD', gd], ['PTS', PT]], br: [['P', PT], ['J', J], ['V', V], ['E', r => r[3]], ['D', Dr], ['GP', GP], ['SG', gd]] }[lg] || [['P', PT], ['J', J], ['V', V], ['E', r => r[3]], ['D', Dr], ['GP', GP], ['SG', gd]];
    const row = (r, k) => `<div class="lgp-r ${zone(k)} ${r[0] === my ? 'me' : ''}"><span class="lgp-n ${zone(k)}">${k + 1}</span><button class="flink lgp-cl" data-club="${r[0]}">${this.crest(r[0])}<b>${nm(r[0])}</b></button>${COL.map(([h, f], i) => `<span class="lgp-v c${i} ${h === 'PTS' ? 'pts' : ''}">${f(r)}</span>`).join('')}</div>`;
    const hd = `<div class="lgp-h"><span></span><span></span>${COL.map(([h]) => `<span>${h}</span>`).join('')}</div>`;
    const T = { de: ['TABELA', 'BUNDESLIGA'], es: ['CLASIFICACIÓN', ''], pl: ['THE RUN IN', 'PREMIER LEAGUE'], sa: ['CLASSIFICAÇÃO', 'SERIE A'], ch: ['TABELA', 'CHAMPIONSHIP'], br: ['CLASSIFICAÇÃO', 'BRASILEIRÃO SÉRIE A'], bb: ['CLASSIFICAÇÃO', 'BRASILEIRÃO SÉRIE B'] }[lg];
    const leg = (ZONES[lg] || []).map(([z, , , t]) => `<span><i class="${z}"></i>${t}</span>`).join('');
    let body;
    body = `<div class="lgp-tab">${hd}${rows.map((r, k) => { const z = zone(k), zp = k ? zone(k - 1) : z; return (k && z !== zp ? '<div class="lgp-sep"></div>' : '') + row(r, k); }).join('')}</div>`;
    return `<div class="lgp lgp-${lg}"><div class="lgp-top"><h2>${T[0]}</h2>${T[1] ? `<em>${T[1]}</em>` : ''}<span class="lgp-rd">${lg === 'pl' ? 'MATCHWEEK' : 'RODADA'} ${lg === 'br' || lg === 'bb' ? String(mw).padStart(2, '0') : mw}</span></div>${body}<div class="lgp-leg">${leg}</div></div>`;
  }
  // mata-mata genérico (FA Cup, play-off, Mundiais): placar somado, pênaltis
  koTie(t, lab) {
    const my = this.st.club && this.st.club.id;
    if (!t || !t.a) return `<div class="fko-t empty"><small>${lab}</small><span>a definir</span></div>`;
    const win = t.win, leg = (t.legs || []).map(l => `${l[0]}-${l[1]}`).join(' · ');
    return `<div class="fko-t ${t.a === my || t.b === my ? 'me' : ''}"><small>${lab}</small>${[t.a, t.b].map((id, i) => `<div class="fko-r ${win === id ? 'w' : win ? 'l' : ''}">${this.crest(id)}<span>${esc(this.club(id).name)}</span><b>${t.legs && t.legs.length ? (t.agg ? t.agg[i] : t.legs.reduce((s2, l) => s2 + l[i], 0)) : ''}${t.pen ? `<small> (${t.pen[i]})</small>` : ''}</b></div>`).join('')}${t.legs && t.legs.length > 1 ? `<em>ida e volta: ${leg}</em>` : t.pen ? '<em>nos pênaltis</em>' : ''}</div>`;
  }
  // play-off de acesso da Championship (3º ao 6º)
  poHTML() {
    const P = this.st.xc && this.st.xc.po; if (!P) return '';
    if (!P.po) return `<div class="fcard fpo"><h4>⬆️ Play-off de acesso</h4><p class="muted">Depois da 46ª rodada, o 3º pega o 6º e o 4º pega o 5º (ida e volta, o pior colocado manda o primeiro jogo). A final é em Wembley e vale a última vaga na Premier League.</p></div>`;
    const po = P.po;
    return `<div class="fcard fpo"><h4>⬆️ Play-off de acesso · final em Wembley</h4><div class="fko"><div><h5>Semifinal</h5>${po.sf.map((t, i) => this.koTie(t, `${i ? '4º x 5º' : '3º x 6º'}`)).join('')}</div><div><h5>Final</h5>${this.koTie(po.f, 'jogo único em Wembley')}${po.win ? `<div class="fko-champ">⬆️ <b>${this.cn(po.win)}</b><small>sobe para a Premier</small></div>` : ''}</div></div></div>`;
  }
  // FA Cup: 44 clubes (Premier + Championship), tudo em jogo único; semifinal e final em Wembley
  faHTML(chips) {
    const F = this.st.xc.fa, col = (ri, n) => `<div><h5>${esc(F.stages[ri])}</h5>${Array.from({ length: n }, (_, i) => this.koTie(F.rounds[ri] && F.rounds[ri][i], `${i + 1}`)).join('')}</div>`;
    return `<div class="fcard fcup fa"><div class="fchips">${chips}</div><p class="muted fcup-st">🏆 Emirates FA Cup: o torneio mais antigo do mundo (desde 1871), mata-mata em jogo único entre os clubes da Premier League e da Championship (1ª e 2ª divisões inglesas). ${F.day < 6 ? `Próximo: <b>${esc(F.stages[F.day])}</b> depois da rodada ${F.days[F.day]} da liga.` : 'FA Cup encerrada.'} Os 20 mais fortes entram na 4ª fase; o campeão ganha vaga na Europa League.</p></div>
      ${this.posterHTML('fa', { rs: [F.rounds[1] || [], F.rounds[2] || [], F.rounds[3] || []], sz: [16, 8, 4], lb: ['4ª FASE', 'OITAVAS', 'QUARTAS'], sf: F.rounds[4] || [], f: F.rounds[5] && F.rounds[5][0], champ: F.champ, po: F.rounds[0] || [], pol: '3ª FASE' }, 'mata')}`;
  }
  // Copa Intercontinental: campeões dos continentes até a final contra o campeão da Champions
  icHTML(chips) {
    const I = this.st.xc.ic, CF = { afc: 'Ásia', caf: 'África', ccf: 'CONCACAF', ofc: 'Oceania' };
    const pre = (I.pre || []).map(g => `<div class="fko-t"><small>${g === I.pre[0] && I.pre.length > 1 ? '1ª fase' : 'Copa Afro-Ásia-Pacífico'}</small>${[g.h, g.a].map((id, i) => `<div class="fko-r ${g.win === id ? 'w' : 'l'}">${this.crest(id)}<span>${esc(this.club(id).name)}</span><b>${i ? g.ga : g.gh}${g.pen ? `<small> (${g.pen[i]})</small>` : ''}</b></div>`).join('')}</div>`).join('');
    return `<div class="fcard fcup wc-ic"><div class="fchips">${chips}</div><p class="muted fcup-st">🌍 Todo fim de temporada, em campo neutro. Os campeões da Ásia, África e Oceania se enfrentam; o vencedor pega quem ganhar o Dérbi das Américas (Libertadores x CONCACAF) na Copa Challenger, e quem passar enfrenta o campeão da Champions na final.</p>
      <p class="fic-conf">${Object.entries(I.conf || {}).filter(([, id]) => id).map(([k, id]) => `<span>${CF[k]}: ${this.crest(id)} <b>${esc(this.club(id).short)}</b></span>`).join('')}${I.lib ? `<span>Libertadores: ${this.crest(I.lib)} <b>${esc(this.club(I.lib).short)}</b></span>` : ''}${I.ucl ? `<span>Champions: ${this.crest(I.ucl)} <b>${esc(this.club(I.ucl).short)}</b></span>` : ''}</p></div>
      <div class="pst pst-ic pst-bk"><div class="pst-head"><h2>CHAVEAMENTO</h2><em>‹ COPA INTERCONTINENTAL ${this.st.season || ''} ›</em></div><div class="fko wc-ic"><div><h5>Afro-Ásia-Pacífico</h5>${pre || '<div class="fko-t empty"><span>depois da final da Champions</span></div>'}</div><div><h5>${esc(I.stages[0])}</h5>${this.koTie(I.ties[0], 'campo neutro')}</div><div><h5>${esc(I.stages[1])}</h5>${this.koTie(I.ties[1], 'campo neutro')}</div><div><h5>Final</h5>${this.koTie(I.ties[2], 'campo neutro')}${I.champ ? `<div class="fko-champ">🌍 <b>${this.cn(I.champ)}</b><small>melhor do mundo</small></div>` : ''}</div></div></div>`;
  }
  // Mundial de Clubes (32): 8 grupos de 4, oitavas, quartas, semi e final, tudo em campo neutro
  cwcHTML(chips) {
    const C = this.st.xc.cwc, my = this.st.club && this.st.club.id, L = 'ABCDEFGH';
    const row = (r, k) => `<tr class="${r[0] === my ? 'me' : ''} ${k < 2 ? 'q' : ''}"><td class="n">${k + 1}</td><td class="c"><button class="flink" data-club="${r[0]}">${this.crest(r[0])}<b>${this.cn(r[0])}</b></button></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5] - r[6] > 0 ? '+' : ''}${r[5] - r[6]}</td><td class="p">${r[7]}</td></tr>`;
    const groups0 = `<div class="fcup-g wc-cwc">${C.groups.map((g, gi) => `<div class="fcup-gr wc-cwc"><h4><span class="fcg-l">${L[gi]}</span>Grupo ${L[gi]}</h4><table class="fgt"><colgroup><col class="n"><col><col span="5" class="s"><col class="p"></colgroup><thead><tr><th>#</th><th class="c">Clube</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th><th>Pts</th></tr></thead><tbody>${g.map(row).join('')}</tbody></table></div>`).join('')}</div>`; void groups0;
    const groups = this.posterGroups('cwc', C.groups, ['FIFA', 'MUNDIAL DE CLUBES'], `<span class="pst-logo"><small>FIFA</small><b>MUNDIAL DE CLUBES</b></span>`, this.st.season);
    const col = (d, n) => `<div><h5>${esc(C.stages[d])}</h5>${Array.from({ length: n }, (_, i) => this.koTie(C.ko[d] && C.ko[d][i], `${i + 1}`)).join('')}</div>`;
    return `<div class="fcard fcup wc-cwc"><div class="fchips">${chips}</div><p class="muted fcup-st">🌐 De 4 em 4 anos, na pré-temporada: 12 da Europa, 6 da América do Sul, 4 da Ásia, 4 da África, 5 da CONCACAF e 1 da Oceania. ${C.day < 7 ? `Próximo: <b>${esc(C.stages[C.day])}</b>.` : 'Mundial encerrado.'} Os 2 primeiros de cada grupo vão às oitavas.</p></div>
      ${C.day <= 3 ? groups : ''}<div class="pst pst-cwc pst-bk"><div class="pst-head"><h2>CHAVEAMENTO</h2><em>MUNDIAL DE CLUBES FIFA</em></div><div class="fko dom wc-cwc">${col(3, 8)}${col(4, 4)}${col(5, 2)}<div><h5>Final</h5>${this.koTie(C.ko[6] && C.ko[6][0], 'campo neutro')}${C.champ ? `<div class="fko-champ">🌐 <b>${this.cn(C.champ)}</b><small>campeão do mundo</small></div>` : ''}</div></div></div>${C.day > 3 ? `<details class="fcard"><summary>Fase de grupos</summary>${groups}</details>` : ''}`;
  }

  // ---------------------------------------------------------------- prêmios individuais
  awardsHTML(sub) {
    const key = 'aw' + (this.awS || 'live'), d = this.extra[key];
    if (!d) { this.q('awards', this.awS ? { season: this.awS } : {}).then(r => { this.extra[key] = r; this.render(); }); return `<div class="fcard">${sub}<p class="muted">carregando…</p></div>`; }
    const my = this.st.club && this.st.club.id, yy = y => `${y}/${String(y + 1).slice(2)}`;
    const who = (r, val) => (r ? `<span class="faw-p ${r.cl === my ? 'me' : ''}">${this.crest(r.cl)}<b>${esc(r.n)}</b><small>${esc(r.club)}${val ? ' · ' + val : ''}</small></span>` : '<span class="muted">–</span>');
    const pitch = xi => {
      const by = k => xi.filter(x => x.slot === k);
      const rows = [['PE', 'CA', 'PD'], ['MEI', 'MC', 'VOL'], ['LE', 'ZAG', 'LD'], ['GOL']].map(r => r.flatMap(k => (k === 'ZAG' ? by('ZAG') : by(k).slice(0, 1))));
      return `<div class="faw-xi">${rows.map(r => `<div class="faw-row">${r.map(x => `<div class="faw-pl ${x.cl === my ? 'me' : ''}">${this.crest(x.cl)}<b>${esc(x.n.split(' ').slice(-1)[0])}</b><small>${x.slot} · ${esc(x.club)}</small></div>`).join('')}</div>`).join('')}</div>`;
    };
    const chips = `<div class="fchips">${[[null, `🔴 Corrida ${yy(this.st.season)}`], ...(d.seasons || []).map(y => [y, yy(y)])].map(([y, n]) => `<button class="fchip ${(this.awS || null) === y ? 'sel' : ''}" data-aws="${y || ''}">${n}</button>`).join('')}</div>`;
    const Y = d.year;
    const year = Y ? `<div class="fcard faw-year"><h4>🏅 Melhores do ano ${yy(d.season)}${d.live ? ' <small class="muted">(parcial: a corrida termina no fim da temporada)</small>' : ''}</h4>
      <div class="faw-pod">${Y.podium.map((r, i) => `<div class="faw-pos p${i + 1} ${r.cl === my ? 'me' : ''}"><i>${['🥇', '🥈', '🥉'][i]}</i>${this.crest(r.cl)}<b>${esc(r.n)}</b><small>${esc(r.club)} · nota ${r.v} · ${r.g} gols · ${r.a} assist. · ${r.j} jogos</small></div>`).join('')}</div>
      <div class="faw-lines"><div><small>⚽ Artilheiro do ano</small>${who(Y.top, Y.top ? Y.top.v + ' gols' : '')}</div><div><small>🅰️ Garçom do ano</small>${who(Y.ast, Y.ast ? Y.ast.v + ' assist.' : '')}</div></div>
      <div class="pst pst-awd"><div class="pst-head"><h2>SELEÇÃO DO ANO</h2><em>FUTEBOL MASCULINO · ${yy(d.season)}</em></div>${pitch(Y.xi)}</div></div>` : '';
    const order = [...LGS, 'lc', 'ci', 'dfb', 'cdr', 'cdf', 'tdp', 'knvb', 'tkp', 'cb', 'fa', 'ucl', 'uel', 'uecl', 'lib', 'sul', 'cwc'].filter(k => d.comps[k]);
    const cards = order.map(k => { const a = d.comps[k], L = LG[k] || { flag: '🏆' };
      return `<div class="fcard faw-c"><h4>${L.flag} ${esc(d.names[k] || k)}</h4>
        <div class="faw-lines"><div><small>⭐ Craque</small>${who(a.best, a.best ? 'nota ' + a.best.v : '')}</div><div><small>⚽ Artilheiro</small>${who(a.top, a.top ? a.top.v + ' gols' : '')}</div><div><small>🅰️ Garçom</small>${who(a.ast, a.ast ? a.ast.v + ' assist.' : '')}</div>${a.rev ? `<div><small>🌱 Revelação</small>${who(a.rev, a.rev.age ? a.rev.age + ' anos' : '')}</div>` : ''}</div>
        <details><summary>📋 Seleção ${a.kind === 'league' ? 'do campeonato' : 'da copa'}</summary>${pitch(a.xi)}</details></div>`; }).join('');
    return `<div class="fcard">${sub}${chips}<p class="muted">Prêmios de cada liga e copa (craque, artilheiro, garçom, revelação e seleção 4-3-3) e os do ano, somando todas as competições. ${d.live ? 'Durante a temporada é a corrida ao vivo; no fim, os prêmios são entregues, saem no jornal e entram no currículo do jogador e na galeria do técnico.' : ''}</p></div>${year}<div class="fc-grid faw-grid">${cards || '<p class="muted">Ainda sem jogos.</p>'}</div>`;
  }

  // ---------------------------------------------------------------- calendário

  // ---------------------------------------------------------------- copas europeias

  cupsHTML() {
    const s = this.st, C = s.cups, my = s.club && s.club.id;
    this._cbk = null;
    if (!C && s.xc && (s.xc.fa || s.xc.ic || s.xc.cwc)) { const X = s.xc, xk = ['fa', 'ic', 'cwc'].includes(this.cupK) && X[this.cupK] ? this.cupK : X.cwc ? 'cwc' : X.fa ? 'fa' : 'ic'; this._cbk = xk;
      const ch = [['fa', '🏆 Emirates FA Cup'], ['ic', '🌍 Intercontinental'], ['cwc', '🌐 Mundial de Clubes']].filter(([x]) => X[x]).map(([x, n]) => `<button class="fchip ${xk === x ? 'sel' : ''}" data-cupk="${x}">${n}</button>`).join('');
      return this[xk + 'HTML'](ch); }
    if (!C) return '<div class="fcard"><h4>🏆 Copas continentais</h4><p class="muted">As copas começam na próxima temporada (esta carreira já tinha passado da 3ª rodada quando elas chegaram). Champions, Europa League e Conference League têm 36 clubes cada, numa fase de liga; a Libertadores e a Sul-Americana têm 32 clubes em 8 grupos.</p></div>';
    const D = s.dom, myLc = s.club ? DOMK[s.club.lg] || 'lc' : 'lc', ck = CUPK.filter(x => C[x]);
    let k = this.cupK && (C[this.cupK] || (D && D[this.cupK])) ? this.cupK : (ck.find(x => C[x].mine) || (s.club && s.club.lg === 'br' && C.lib && !(D && D.cb && D.cb.mine) ? 'lib' : myLc));
    if (!C[k] && !(D && D[k]) && !(k === 'fa' && s.xc && s.xc.fa)) k = ck[0]; // v238: copa nacional ainda não sorteada: abre a primeira copa que existe (antes a aba quebrava)
    if (!k) return '<div class="fcard"><h4>🏆 Copas</h4><p class="muted">As copas desta temporada ainda não foram sorteadas.</p></div>';
    const am = k === 'lib' || k === 'sul';
    const X = s.xc || {}, xch = [['fa', '🏆 Emirates FA Cup', X.fa && X.fa.mine], ['ic', '🌍 Intercontinental', X.ic && [X.ic.lib, X.ic.ucl, ...(X.ic.ties || []).flatMap(t => (t ? [t.a, t.b] : []))].includes(my)], ['cwc', '🌐 Mundial de Clubes', X.cwc && X.cwc.mine]].filter(([x]) => X[x]);
    // escolha da copa numa lista só (suas copas primeiro), em vez de 15 botões
    const curK = this.cupK && X[this.cupK] && ['fa', 'ic', 'cwc'].includes(this.cupK) ? this.cupK : k; this._cbk = curK;
    const ents = [...ck.map(x => [x, `${C[x].ico} ${C[x].name}`, C[x].mine, 'cont']), ...(D ? DOMKS.filter(x => D[x]).map(x => [x, `🏆 ${D[x].name}`, D[x].mine, 'nac']) : []), ...xch.map(([x, n, mine]) => [x, n, mine, x === 'fa' ? 'nac' : 'mun'])];
    const og = (lab, arr) => arr.length ? `<optgroup label="${lab}">${arr.map(([x, n, mine]) => `<option value="${x}" ${curK === x ? 'selected' : ''}>${n}${mine ? ' · você' : ''}</option>`).join('')}</optgroup>` : '';
    const chips2 = `<select class="input sm fcup-sel" id="cup-k">${og('⭐ Suas copas', ents.filter(e => e[2]))}${og('Continentais', ents.filter(e => !e[2] && e[3] === 'cont'))}${og('Copas nacionais', ents.filter(e => !e[2] && e[3] === 'nac'))}${og('Mundiais', ents.filter(e => !e[2] && e[3] === 'mun'))}</select>`;
    if (this.cupK && X[this.cupK] && ['fa', 'ic', 'cwc'].includes(this.cupK)) return this[this.cupK + 'HTML'](chips2);
    if (k === 'fa' && X.fa) return this.faHTML(chips2);
    if (DOMKS.includes(k) && D && D[k]) return this.domHTML(k, chips2);
    const cup = C[k], sub = this.cupSub || 'grupos', f2 = C.fmt === 2;
    const head = `<div class="fcup-top">${chips2}<div class="fseg fcup-sub">${[['grupos', 'Grupos'], ['mata', 'Mata-mata'], ['art', '⚽ Gols'], ['hist', '🏆 Campeões']].map(([x, n]) => `<button class="${sub === x ? 'sel' : ''}" data-cupsub="${x}">${n}</button>`).join('')}</div></div>
      <p class="muted fcup-st">${C.day < C.days.length ? `Próximo: <b>${esc(C.stages[C.day])}</b> depois da rodada ${C.days[C.day]} da liga.` : `Copas continentais encerradas.${cup.champ ? ` Campeão: <b>${this.cn(cup.champ)}</b>` : ''}`} · ${f2 ? (am ? (k === 'lib' ? 'Libertadores: 32 clubes em 8 grupos de 4. 1º e 2º vão às oitavas; o 3º cai para o play-off da Sul-Americana. Do Brasileirão vão os 6 primeiros (mais o campeão da Copa do Brasil), da Liga Argentina os 6 primeiros, e o resto são convidados.' : 'Sul-Americana: 32 clubes em 8 grupos de 4. O 1º vai direto às oitavas, o 2º joga o play-off contra um 3º da Libertadores e o 3º e 4º saem.') : k === 'uecl' ? 'Conference League: 36 clubes numa tabela única, 6 jogos cada. Do 1º ao 8º vão às oitavas, do 9º ao 24º jogam o play-off (ida e volta) e do 25º ao 36º saem.' : `${k === 'ucl' ? 'Champions League' : 'Europa League'}: 36 clubes numa tabela única, 8 jogos cada (4 em casa, 4 fora). Do 1º ao 8º vão direto às oitavas, do 9º ao 24º jogam o play-off (ida e volta; os 9º a 16º decidem em casa) e do 25º ao 36º saem.`) : am ? 'Libertadores: 6 do Brasileirão (o campeão da Copa do Brasil entra no lugar do 6º), 5 da Liga Argentina e 5 convidados. Sul-Americana: 7º ao 12º do Brasileirão, 6º ao 9º da Argentina e 6 convidados.' : 'Os 3 primeiros de cada liga europeia vão à Champions, 4º e 5º à Europa League (o campeão da copa nacional também; na Inglaterra, o da FA Cup) e 6º e 7º à Conference League (na Inglaterra o campeão da Copa da Liga entra no lugar do 7º), com convidados da Europa completando. O campeão da Europa League vai à Champions e o da Conference à Europa League na temporada seguinte.'}</p>`;
    const row = (id, t, k2) => `<tr class="${id === my ? 'me' : ''} ${k2 < 2 ? 'q' : ''}"><td class="n">${k2 + 1}</td><td class="c"><button class="flink" data-club="${id}">${this.crest(id)}<b>${this.cn(id)}</b></button></td><td>${t[0]}</td><td>${t[1]}</td><td>${t[2]}</td><td>${t[3]}</td><td>${t[4] - t[5] > 0 ? '+' : ''}${t[4] - t[5]}</td><td class="p">${t[6]}</td></tr>`;
    let body = '';
    if (sub === 'grupos' && f2 && !cup.groups) {
      // fase de liga: uma tabela só de 36 clubes
      const rl = (r, i) => `<tr class="${r[0] === my ? 'me' : ''} ${i < 8 ? 'q' : i < 24 ? 'po' : 'xx'}"><td class="n">${i + 1}</td><td class="c"><button class="flink" data-club="${r[0]}">${this.crest(r[0])}<b>${this.cn(r[0])}</b></button></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5] - r[6] > 0 ? '+' : ''}${r[5] - r[6]}</td><td class="p">${r[7]}</td></tr>`;
      const days = [...new Set((cup.res || []).map((_, d) => d))].filter(d => cup.res[d] && d >= cup.first && d < cup.first + cup.nmd);
      body = `<div class="fcup-gr ${k} fcup-lp"><table class="fgt"><colgroup><col class="n"><col><col span="5" class="s"><col class="p"></colgroup><thead><tr><th>#</th><th class="c">Clube</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th><th>Pts</th></tr></thead><tbody>${cup.lp.map(rl).join('')}</tbody></table></div>
        <p class="muted fcup-leg"><i class="q"></i> 1º ao 8º: oitavas · <i class="po"></i> 9º ao 24º: play-off · demais eliminados</p>
        ${days.length ? `<details class="fcard fcup-days" data-grp="cupdays"><summary>Resultados por rodada</summary>${days.slice().reverse().map(d => `<div class="fcr-d"><small>${d - cup.first + 1}ª</small>${cup.res[d].map(x => `<span class="${x[0] === my || x[1] === my ? 'me' : ''}">${esc(this.club(x[0]).short)} <b>${x[2]}-${x[3]}</b> ${esc(this.club(x[1]).short)}</span>`).join('')}</div>`).join('')}</details>` : ''}`;
    } else if (sub === 'grupos') {
      const GL = 'ABCDEFGH', nq = f2 ? 2 : 2;
      body = `<div class="fcup-g ${k}">${cup.groups.map((g, gi) => `<div class="fcup-gr ${k}"><h4><span class="fcg-l">${GL[gi]}</span>Grupo ${GL[gi]}</h4><table class="fgt"><colgroup><col class="n"><col><col span="5" class="s"><col class="p"></colgroup><thead><tr><th>#</th><th class="c">Clube</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th><th>Pts</th></tr></thead><tbody>${g.map((r, k2) => row(r[0], r.slice(1), k2)).join('')}</tbody></table>
        <div class="fcup-res">${cup.gfix.map((day, d) => { const games = day.filter(x => x[2] === gi), res = cup.res[d + (f2 ? cup.first : 0)] || []; return `<div class="fcr-d"><small>${d + 1}ª</small>${games.map(([h, a]) => { const x = res.find(y => y[0] === h && y[1] === a); return `<span class="${h === my || a === my ? 'me' : ''}">${esc(this.club(h).short)} <b>${x ? `${x[2]}-${x[3]}` : '×'}</b> ${esc(this.club(a).short)}</span>`; }).join('')}</div>`; }).join('')}</div></div>`).join('')}</div>
        <p class="muted fcup-leg"><i class="q"></i> ${f2 ? (k === 'lib' ? 'os 2 primeiros vão às oitavas; o 3º cai para a Sul-Americana' : 'o 1º vai às oitavas; o 2º joga o play-off contra um 3º da Libertadores') : 'os 2 primeiros de cada grupo vão às quartas'}</p>`;
    } else if (sub === 'mata') {
      const tie = (t, lab) => { if (!t) return `<div class="fko-t empty"><small>${lab}</small><span>a definir</span></div>`;
        const leg = t.legs.map(l => `${l[0]}-${l[1]}`).join(' · '), win = t.win;
        return `<div class="fko-t ${t.a === my || t.b === my ? 'me' : ''}"><small>${lab}</small>${[t.a, t.b].map((id, i) => `<div class="fko-r ${win === id ? 'w' : win ? 'l' : ''}">${this.crest(id)}<span>${esc(this.club(id).name)}</span><b>${t.agg ? t.agg[i] : t.legs.reduce((s2, l) => s2 + l[i], 0)}${t.pen ? `<small> (${t.pen[i]})</small>` : ''}</b></div>`).join('')}${leg ? `<em>${t.legs.length > 1 ? 'ida e volta: ' : ''}${leg}${t.pen ? ' · pênaltis' : ''}</em>` : ''}</div>`; };
      const col = (key, title, n) => `<div><h5>${title}</h5>${Array.from({ length: n }, (_, i) => tie(cup[key] && cup[key][i], `${title.slice(0, 1)}${i + 1}`)).join('')}</div>`;
      body = f2 ? `<div class="fko fko5">${cup.po ? col('po', 'Play-off', 8) : ''}${col('r16', 'Oitavas', 8)}${col('qf', 'Quartas', 4)}${col('sf', 'Semifinal', 2)}<div><h5>Final</h5>${tie(cup.f, 'jogo único, campo neutro')}${cup.champ ? `<div class="fko-champ">${C[k].ico} <b>${this.cn(cup.champ)}</b><small>campeão</small></div>` : ''}</div></div>`
        : `<div class="fko"><div><h5>Quartas</h5>${[0, 1, 2, 3].map(i => tie(cup.qf[i], `Q${i + 1}`)).join('')}</div><div><h5>Semifinal</h5>${[0, 1].map(i => tie(cup.sf[i], `S${i + 1}`)).join('')}</div>
        <div><h5>Final</h5>${tie(cup.f, 'jogo único, campo neutro')}${cup.champ ? `<div class="fko-champ">${C[k].ico} <b>${this.cn(cup.champ)}</b><small>campeão</small></div>` : ''}</div></div>`;
    } else if (sub === 'art') {
      const d = this.extra['cupart' + k];
      if (!d) { this.q('cupscorers', { cup: k }).then(r => { this.extra['cupart' + k] = r; this.render(); }); body = '<p class="muted">carregando…</p>'; }
      else body = `<div class="fc-grid tsl-grid">${this.topList(d.goals, p => p.g + ' gols', '⚽ Artilheiros', k, p => p.g, '⚽', p => p.a + ' assist.')}${d.assists ? this.topList(d.assists, p => p.a + ' assist.', '🅰️ Assistências', k, p => p.a, '🅰️') : ''}${d.rating && d.rating.length ? this.topList(d.rating, p => p.rt.toFixed(2), '⭐ Melhores jogadores', k, p => p.rt - 5.5, '⭐', p => p.apps + ' jogos') : ''}</div>`;
    } else {
      const d = this.extra.cuphist;
      if (!d) { this.q('cuphist').then(r => { this.extra.cuphist = r; this.render(); }); body = '<p class="muted">carregando…</p>'; }
      else body = d.hist.length ? d.hist.map(h => `<div class="fh-row"><b>${h.season}/${String(h.season + 1).slice(2)}</b>${CUPK.filter(x => C[x] || h[x]).map(x => `<span>${LG[x].flag} ${LG[x].name}: <b>${h[x] ? this.cn(h[x]) : '–'}</b>${h[x + 'F'] && h[x + 'F'].agg ? ` · final ${h[x + 'F'].agg.join(' x ')}${h[x + 'F'].pen ? ' (pên.)' : ''}` : ''}${h[x + 'Top'] ? ` · artilheiro ${esc(h[x + 'Top'].n)} (${h[x + 'Top'].g})` : ''}</span>`).join('')}</div>`).join('') : '<p class="muted">As primeiras finais ainda não aconteceram.</p>';
    }
    if (f2 && (sub === 'grupos' || sub === 'mata')) body = this.posterHTML(k, cup, sub) + (sub === 'grupos' && !cup.groups ? body.slice(body.indexOf('<details')) .replace(/^[^<]*$/, '') : ''); // v158: no estilo da arte de cada competição
    return `<div class="fcard fcup ${k}">${head}</div><div class="fcup-body ${k}">${body}</div>`;
  }

  // ---------------------------------------------------------------- v158: copas no estilo das artes de TV de cada competição
  posterHTML(k, cup, sub) {
    const s = this.st, my = s.club && s.club.id, C = s.cups, yr = s.season || 2026;
    const NM = { ucl: ['UEFA', 'CHAMPIONS LEAGUE'], uel: ['UEFA', 'EUROPA LEAGUE'], uecl: ['UEFA', 'CONFERENCE LEAGUE'], lib: ['CONMEBOL', 'LIBERTADORES'], sul: ['CONMEBOL', 'SUL-AMERICANA'], cwc: ['FIFA', 'MUNDIAL DE CLUBES'], ci: ['COPA NACIONAL', 'ITÁLIA'], lc: ['EFL', 'CARABAO CUP'], cb: ['CBF', 'COPA DO BRASIL'], fa: ['EMIRATES', 'FA CUP'] }[k] || ['', esc((C[k] && C[k].name) || '')];
    const up = id => esc((this.club(id).name || '').toUpperCase());
    const cl = id => `<button class="flink pst-cl" data-club="${id}">${this.crest(id)}<b>${up(id)}</b></button>`;
    const sg = (a, b) => (a - b > 0 ? '+' : '') + (a - b);
    const md = (cup.res || []).filter((r, d) => r && d >= (cup.first || 0) && d < (cup.first || 0) + (cup.nmd || 99)).length;
    const trophy = `<svg class="pst-tr" viewBox="0 0 64 96" aria-hidden="true"><path d="M14 6h36v18c0 14-8 24-18 26-10-2-18-12-18-26z" fill="currentColor"/><path d="M14 10H4c0 12 6 18 12 19M50 10h10c0 12-6 18-12 19" fill="none" stroke="currentColor" stroke-width="4"/><rect x="28" y="50" width="8" height="18" fill="currentColor"/><path d="M18 68h28l4 12H14z" fill="currentColor"/><rect x="10" y="80" width="44" height="10" rx="2" fill="currentColor"/></svg>`;
    const logo = `<span class="pst-logo">${trophy}<small>${NM[0]}</small><b>${NM[1]}</b></span>`;
    if (sub === 'grupos' && cup.lp) {
      const zone = i => (i < 8 ? 'q' : i < 24 ? 'po' : 'xx');
      const row = (r, i) => `<div class="pst-r ${zone(i)} ${r[0] === my ? 'me' : ''}"><span class="pst-n">${i + 1}</span>${cl(r[0])}<span class="pst-v">${r[1]}</span><span class="pst-v">${r[2]}</span><span class="pst-v">${r[4]}</span><span class="pst-v">${r[5]}</span><span class="pst-v">${r[6]}</span><span class="pst-v">${sg(r[5], r[6])}</span><span class="pst-p">${r[7]}</span></div>`;
      const hd = `<div class="pst-h"><span>POS</span><span>CLUBE</span><span>J</span><span>V</span><span>D</span><span>GP</span><span>GC</span><span>SG</span><span>PTS</span></div>`;
      /* v192: UEL e UECL usam o mesmo molde largo da Champions (lateral + tabela única + legenda), só trocando o tema */
      return `<div class="pst pst-ucl pst-${k}"><div class="pst-side"><b>CLASSIFICAÇÃO</b>${logo}</div><div class="pst-tab">${hd}${cup.lp.map(row).join('')}</div><div class="pst-zl"><span class="q">OITAVAS</span><span class="po">PLAY-OFF</span><span class="xx">ELIMINAÇÃO</span></div></div>`;
    }
    if (sub === 'grupos' && cup.groups) return this.posterGroups(k, cup.groups, NM, logo, yr);
    // mata-mata: chave espelhada (oitavas → final), como nas artes de TV
    const sc = (t, i) => (t && t.legs && t.legs.length ? (t.agg ? t.agg[i] : t.legs.reduce((a, l) => a + l[i], 0)) : '');
    const team = (t, i) => { const id = t && (i ? t.b : t.a); if (!id) return '<div class="bk-tm tbd"><i class="bk-q">?</i><span>a definir</span></div>';
      return `<div class="bk-tm ${t.win === id ? 'w' : t.win ? 'l' : ''} ${id === my ? 'me' : ''}">${this.crest(id)}<span>${esc(this.club(id).short)}</span><b>${sc(t, i)}${t.pen ? `<small>(${t.pen[i]})</small>` : ''}</b></div>`; };
    const tie = t => `<div class="bk-t ${t && (t.a === my || t.b === my) ? 'me' : ''}">${team(t, 0)}${team(t, 1)}</div>`;
    const RS = cup.rs || [cup.r16 || [], cup.qf || []], SZ = cup.sz || [8, 4], LB = cup.lb || ['OITAVAS', 'QUARTAS'], S = cup.sf || [];
    const colP = (arr, from, n, lab, side) => `<div class="bk-c ${side}"><h5>${lab}</h5>${Array.from({ length: n / 2 }, (_, p) => `<div class="bk-pair">${tie(arr[from + p * 2])}${tie(arr[from + p * 2 + 1])}</div>`).join('')}</div>`;
    const col1 = (t, lab, side) => `<div class="bk-c ${side} one"><h5>${lab}</h5><div class="bk-pair one">${tie(t)}</div></div>`;
    const cen = `<div class="bk-mid"><h5>FINAL</h5>${trophy}${tie(cup.f)}${cup.champ ? `<div class="bk-champ">${this.crest(cup.champ, true)}<b>${up(cup.champ)}</b><small>CAMPEÃO</small></div>` : ''}</div>`;
    const TT = { lib: ['A GLÓRIA ETERNA', 'CONMEBOL LIBERTADORES'], sul: ['SUL-AMERICANA', 'OITAVAS DE FINAL'], ucl: ['CHAVEAMENTO', 'UEFA CHAMPIONS LEAGUE'], uel: ['CHAVEAMENTO', 'UEFA EUROPA LEAGUE'], uecl: ['CHAVEAMENTO', 'UEFA CONFERENCE LEAGUE'], ci: ['COPPA ITALIA', 'CHAVEAMENTO'], fa: ['ROAD TO FINAL', 'EMIRATES FA CUP'], lc: ['CARABAO CUP', 'CHAVEAMENTO'], cb: ['GRANDE FINAL', 'COPA DO BRASIL ' + yr] }[k] || ['CHAVEAMENTO', NM[1]];
    const po = cup.po && cup.po.length ? `<div class="pst-po"><h5>${cup.pol || (k === 'ci' || k === 'lc' || k === 'cb' ? '1ª FASE' : 'PLAY-OFF')}</h5><div class="pst-pog">${cup.po.map(tie).join('')}</div></div>` : '';
    return `<div class="pst pst-${k} pst-bk"><div class="pst-head">${logo}<h2>${TT[0]}</h2><em>${TT[1]}</em></div><div class="bk-scroll"><div class="bk ${RS.length > 2 ? 'bk4' : ''}">${RS.map((a, i) => colP(a, 0, SZ[i] / 2, LB[i], 'l')).join('')}${col1(S[0], 'SEMIFINAL', 'l')}${cen}${col1(S[1], 'SEMIFINAL', 'r')}${RS.map((a, i) => colP(a, SZ[i] / 2, SZ[i] / 2, LB[i], 'r')).reverse().join('')}</div></div>${po}</div>`;
  }

  /* v192: lista de destaques (artilheiros, assistências, melhores notas): pódio com os 3 primeiros e barras proporcionais, no tema da competição (th) */
  topList(arr, f, lab, th, vf, ico, xf) {
    const my = this.st.club && this.st.club.id, mx = Math.max(0.0001, ...(arr || []).map(vf)), sh = p => esc((this.club(p.cl).short || this.club(p.cl).name || '')), pod = (arr || []).slice(0, 3);
    if (!arr || !arr.length) return `<div class="tsl tsl-${th}"><h4>${lab}</h4><p class="muted">Ainda ninguém.</p></div>`;
    const pc = (p, i) => `<div class="tsl-p p${i + 1} ${p.cl === my ? 'me' : ''}" ${p.id ? `data-p="${p.id}" title="Ver perfil / fazer proposta"` : ''}><i>${['🥇', '🥈', '🥉'][i]}</i>${this.crest(p.cl, true)}<b>${natF(p)}${esc(p.n)}</b><small>${sh(p)}</small><em>${f(p)}</em>${xf ? `<small class="x">${xf(p)}</small>` : ''}</div>`;
    return `<div class="tsl tsl-${th}"><h4>${lab}</h4><div class="tsl-pod">${[1, 0, 2].filter(i => pod[i]).map(i => pc(pod[i], i)).join('')}</div><div class="tsl-rows">${arr.slice(3).map((p, k) => `<div class="tsl-r ${p.cl === my ? 'me' : ''}" ${p.id ? `data-p="${p.id}" title="Ver perfil / fazer proposta"` : ''}><span class="n">${k + 4}</span>${this.crest(p.cl)}<span class="nm"><b>${natF(p)}${esc(p.n)}</b><small>${sh(p)}${xf ? ' · ' + xf(p) : ''}</small></span><span class="bar"><i style="width:${Math.max(6, vf(p) / mx * 100)}%"></i></span><b class="v">${f(p)}</b></div>`).join('')}</div></div>`;
  }

  /* v190: "CARABAO CUP · ROUND THREE · DRAW" — a fase mais recente em lista (casa V fora), nomes em maiúsculas, com placar quando já jogou */
  drawPoster(k, cup) {
    const D = this.st.dom, my = this.st.club && this.st.club.id; let ri = -1;
    (cup.rounds || []).forEach((r, i) => { if (r && r.length) ri = i; });
    if (ri < 0) return '';
    const ties = cup.rounds[ri], half = Math.ceil(ties.length / 2), up = id => esc((this.club(id).name || '').toUpperCase());
    const sc = (t, i) => (t.legs && t.legs.length ? (t.agg ? t.agg[i] : t.legs.reduce((a, l) => a + l[i], 0)) : '');
    const row = t => { const a = sc(t, 0), b = sc(t, 1), done = a !== ''; return `<div class="dw-r ${t.a === my || t.b === my ? 'me' : ''}"><span class="dw-a ${t.win === t.a ? 'w' : ''}">${up(t.a)}</span><span class="dw-v">${done ? `${a}-${b}` : 'V'}</span><span class="dw-b ${t.win === t.b ? 'w' : ''}">${up(t.b)}</span></div>`; };
    const col = arr => `<div class="dw-c">${arr.map(row).join('')}</div>`;
    return `<div class="pst pst-lc pst-dw"><div class="pst-head"><span class="pst-logo"><small>EFL</small><b>CARABAO CUP</b></span><h2>${esc(D.stages[ri] || 'Sorteio').toUpperCase()}</h2><em>${cup.champ ? 'CAMPEÃO' : 'SORTEIO'}</em></div><div class="dw-g">${col(ties.slice(0, half))}${col(ties.slice(half))}</div><p class="dw-tag">#CopaDaLiga</p></div>`;
  }

  posterGroups(k, groups, NM, logo, yr) {
    const my = this.st.club && this.st.club.id, L = 'ABCDEFGH';
    const up = id => esc((this.club(id).name || '').toUpperCase());
    const g1 = (g, gi) => `<div class="pg-g"><div class="pg-h"><b>GRUPO ${L[gi]}</b><span class="pg-st"><i>J</i><i>V</i><i>D</i><i>GP</i><i>GC</i><i>PTS</i></span></div>${g.map((r, i) => `<div class="pg-r ${i < 2 ? 'q' : ''} ${r[0] === my ? 'me' : ''}"><button class="flink pst-cl" data-club="${r[0]}">${this.crest(r[0])}<b>${up(r[0])}</b></button><span class="pg-st"><i>${r[1]}</i><i>${r[2]}</i><i>${r[4]}</i><i>${r[5]}</i><i>${r[6]}</i><span class="pg-p">${r[7]}</span></span></div>`).join('')}</div>`;
    const T = k === 'sul' ? ['FASE DE GRUPOS', `SUL-AMERICANA ${yr}`] : k === 'cwc' ? ['FASE DE GRUPOS', 'MUNDIAL DE CLUBES'] : ['FASE DE GRUPOS', `${NM[0]} ${NM[1]}`];
    return `<div class="pst pst-${k} pst-g"><div class="pst-head">${logo}<h2>${T[0]}</h2><em>${T[1]}</em></div><div class="pg-grid">${groups.map(g1).join('')}</div></div>`;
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
      if (!d) { this.q('domscorers', { lg: cup.lg, ck: k }).then(r => { this.extra['domart' + k] = r; this.render(); }); body = '<p class="muted">carregando…</p>'; }
      else body = `<div class="fc-grid tsl-grid">${this.topList(d.goals, p => p.g + ' gols', '⚽ Artilheiros', k, p => p.g, '⚽')}${d.assists && d.assists.length ? this.topList(d.assists, p => p.a + ' assist.', '🅰️ Assistências', k, p => p.a, '🅰️') : ''}${d.rating && d.rating.length ? this.topList(d.rating, p => p.rt.toFixed(2), '⭐ Melhores jogadores', k, p => p.rt - 5.5, '⭐', p => p.apps + ' jogos') : ''}</div>`;
    } else if (sub === 'hist') {
      const d = this.extra.cuphist;
      if (!d) { this.q('cuphist').then(r => { this.extra.cuphist = r; this.render(); }); body = '<p class="muted">carregando…</p>'; }
      else body = (d.dom || []).length ? d.dom.map(h => `<div class="fh-row"><b>${h.season}/${String(h.season + 1).slice(2)}</b>${[['lc', 'pl'], ['ci', 'sa'], ['dfb', 'de'], ['cdr', 'es'], ['cdf', 'fr'], ['tdp', 'pt'], ['knvb', 'nl'], ['tkp', 'tr'], ['cb', 'br']].filter(([x, l]) => D[x] || h[l]).map(([x, l]) => `<span>🏆 ${LG[x].name}: <b>${h[l] ? this.cn(h[l]) : '–'}</b></span>`).join('')}</div>`).join('') : '<p class="muted">As primeiras finais ainda não aconteceram.</p>';
    } else if (k === 'ci' || k === 'lc' || k === 'cb') /* v206: Copa do Brasil com a chave de TV */ body = (k === 'lc' ? this.drawPoster(k, cup) : '') + this.posterHTML(k, { r16: cup.rounds[1] || [], qf: cup.rounds[2] || [], sf: cup.rounds[3] || [], f: cup.rounds[4] && cup.rounds[4][0], champ: cup.champ, po: cup.rounds[0] || [] }, 'mata') + `<p class="muted">Entram direto nas oitavas: ${cup.seeded.map(id => esc(this.club(id).short)).join(', ')}.</p>`;
    else body = `<div class="fko dom">${col(0, '1ª fase', (cup.rounds[0] || []).length)}${col(1, 'Oitavas', 8)}${col(2, 'Quartas', 4)}${col(3, 'Semi', 2)}<div><h5>Final ${esc(cup.venue)}</h5>${tie(cup.rounds[4] && cup.rounds[4][0], 'jogo único')}${cup.champ ? `<div class="fko-champ">🏆 <b>${this.cn(cup.champ)}</b><small>campeão</small></div>` : ''}</div></div>
      <p class="muted">Entram direto nas oitavas: ${cup.seeded.map(id => esc(this.club(id).short)).join(', ')}.</p>`;
    return `<div class="fcard fcup ${k}"><div class="fchips">${chips}<span class="sp"></span>${[['chave', 'Chaveamento'], ['art', '⚽ Artilharia'], ['hist', '🏆 Campeões']].map(([x, n]) => `<button class="fchip ${sub === x ? 'sel' : ''}" data-domsub="${x}">${n}</button>`).join('')}</div>
      <p class="muted fcup-st">${D.day < 6 ? `Próximo: <b>${esc(D.stages[D.day])}</b> depois da rodada ${D.days[D.day]} da liga.` : 'Copas nacionais encerradas.'} ${k === 'cb' ? 'O campeão ganha vaga na Libertadores.' : k === 'lc' && s.xc && s.xc.fa ? 'O campeão ganha vaga na Conference League (a da Europa League é do campeão da FA Cup).' : 'O campeão ganha vaga na Europa League.'}</p></div>${body}`;
  }

  // folhinha do mês: dia grande, escudo do adversário nos dias de jogo (liga e copas), mini-meses e a lista do mês
  folhaHTML() {
    const s = this.st, c = s.club, y = s.season, games = new Map();
    c.cal.forEach(([w, o, gf, ga], r) => { if (w === '-') return; const d = roundDate(y, r, c.lg); games.set(dkey(d), { d, r, comp: c.lg, opp: o, home: w === 'c', gf, ga, now: r === s.round && !(s.myNext && s.myNext.comp !== c.lg), stage: `Rodada ${r + 1}` }); });
    for (const x of s.ccal || []) { const d = roundDate(y, x.r, c.lg, true); if (x.dd) d.setDate(d.getDate() + x.dd); games.set(dkey(d), { d, r: x.r, comp: x.comp, mid: x.mid, opp: x.opp, home: x.home, neutral: x.neutral, gf: x.gf, ga: x.ga, pen: x.pen, cup: 1, now: s.myNext && s.myNext.comp === x.comp && x.r === s.round, stage: x.stage }); }
    const nowG = [...games.values()].find(g => g.now) || [...games.values()].filter(g => g.gf == null).sort((a, b) => a.d - b.d)[0];
    const base = nowG ? nowG.d : roundDate(y, Math.min(s.round, 37), c.lg);
    const off = this.calM || 0, m0 = new Date(base.getFullYear(), base.getMonth() + off, 1, 12), Y = m0.getFullYear(), Mo = m0.getMonth();
    const cells = [], first = m0.getDay(), days = new Date(Y, Mo + 1, 0).getDate();
    for (let i = 0; i < first; i++) cells.push('<div class="fk-d fk-x"></div>');
    for (let dd = 1; dd <= days; dd++) {
      const dt = new Date(Y, Mo, dd, 12), g = games.get(dkey(dt)), sun = dt.getDay() === 0;
      if (!g) { cells.push(`<div class="fk-d ${sun ? 'sun' : ''}"><span class="n">${dd}</span></div>`); continue; }
      const res = g.gf != null ? `<em class="fk-r ${g.gf > g.ga || (g.pen && g.pen[0] > g.pen[1]) ? 'v' : g.gf < g.ga || (g.pen && g.pen[0] < g.pen[1]) ? 'd' : 'e'}">${g.gf}-${g.ga}${g.pen ? '<small>p</small>' : ''}</em>` : '';
      const ico = LG[g.comp] ? LG[g.comp].flag : '🏆';
      const cmp = !g.cup || g.mid ? 'cmp-lg' : ['ucl', 'uel', 'uecl', 'lib', 'sul', 'ic', 'cwc'].includes(g.comp) ? 'cmp-int' : 'cmp-cup';
      cells.push(`<div class="fk-d game ${cmp} ${sun ? 'sun' : ''} ${g.cup ? 'cup' : ''} ${g.now ? 'now' : ''} ${g.gf != null ? 'past' : ''}" ${g.cup ? '' : `data-calr="${g.r}"`} title="${esc((LG[g.comp] ? LG[g.comp].name : '') + ' · ' + (g.stage || ''))}${g.opp ? ' · ' + (g.home ? 'em casa contra ' : g.neutral ? 'campo neutro contra ' : 'fora contra ') + esc(this.club(g.opp).name) : ''}"><span class="n">${dd}</span>${g.opp ? `<span class="fk-c">${this.crest(g.opp)}</span>` : '<span class="fk-c fk-q">?</span>'}${g.opp ? `<span class="fk-o">${esc(this.club(g.opp).short)}</span>` : ''}<span class="fk-i">${ico}${g.opp ? (g.home ? '🏠' : g.neutral ? '⚖️' : '✈️') : ''}</span>${res}</div>`);
    }
    while (cells.length % 7) cells.push('<div class="fk-d fk-x"></div>');
    const mini = k => { const m = new Date(Y, Mo + k, 1, 12), my = m.getFullYear(), mm = m.getMonth(), f = m.getDay(), n = new Date(my, mm + 1, 0).getDate(); let h = ''; for (let i = 0; i < f; i++) h += '<i></i>'; for (let dd = 1; dd <= n; dd++) { const dt = new Date(my, mm, dd, 12), g = games.get(dkey(dt)); h += `<i class="${dt.getDay() === 0 ? 'sun' : ''} ${g ? 'g' : ''}">${dd}</i>`; } return `<div class="fk-mini" data-calm="${off + k}"><b>${MESES[mm]} <small>${my}</small></b><div class="fk-mh">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x, i) => `<i class="${i ? '' : 'sun'}">${x}</i>`).join('')}</div><div class="fk-mg">${h}</div></div>`; };
    const list = [...games.values()].filter(g => g.d.getMonth() === Mo && g.d.getFullYear() === Y).sort((a, b) => a.d - b.d);
    const DSH = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], ng = nowG;
    const next = ng && ng.opp ? `<div class="fk-next"><small>📍 Próximo jogo</small><div class="fk-nx">${this.crest(ng.home ? c.id : ng.opp, true)}<b>${esc(this.club(ng.home ? c.id : ng.opp).short)}</b><span class="vs">×</span><b>${esc(this.club(ng.home ? ng.opp : c.id).short)}</b>${this.crest(ng.home ? ng.opp : c.id, true)}</div><span class="fk-nd">${DSH[ng.d.getDay()]} ${String(ng.d.getDate()).padStart(2, '0')}/${String(ng.d.getMonth() + 1).padStart(2, '0')} · ${LG[ng.comp] ? LG[ng.comp].flag + ' ' + esc(LG[ng.comp].name) : ''} · ${esc(ng.stage || '')} · ${ng.home ? '🏠 em casa' : ng.neutral ? '⚖️ campo neutro' : '✈️ fora'}</span></div>` : '';
    return `<section class="fcard fc-wide fk" style="--kc1:${kitOf(c.id)[0]};--kc2:${kitOf(c.id)[1]}">${next}<div class="fk-top"><button class="fk-nav" data-calm="${off - 1}" aria-label="Mês anterior">‹</button><b class="fk-y">${Y}</b><h3>${MESES[Mo]}</h3><b class="fk-y">${Y}</b><button class="fk-nav" data-calm="${off + 1}" aria-label="Próximo mês">›</button></div>
      ${off ? '<div class="fk-hoje"><button class="fchip sm" data-calm="0">📍 Voltar para o próximo jogo</button></div>' : ''}
      <div class="fk-grid">${DSEM.map((x, i) => `<div class="fk-h ${i ? '' : 'sun'}"><span class="l">${x}</span><span class="s">${x.slice(0, 3)}</span></div>`).join('')}${cells.join('')}</div>
      <div class="fk-foot">${mini(-1)}<div class="fk-notes"><b>JOGOS DO MÊS</b>${list.length ? list.map(g => `<div class="fk-nl ${g.now ? 'now' : ''}"><span class="fk-dd">${String(g.d.getDate()).padStart(2, '0')}/${String(g.d.getMonth() + 1).padStart(2, '0')}</span><span>${LG[g.comp] ? LG[g.comp].flag : '🏆'}</span>${g.opp ? `${this.crest(g.opp)}<b>${g.home ? '' : g.neutral ? '' : '@ '}${esc(this.club(g.opp).short)}</b>` : `<b class="muted">${esc(g.stage || 'a definir')}</b>`}${g.gf != null ? `<em class="fk-r ${g.gf > g.ga ? 'v' : g.gf < g.ga ? 'd' : 'e'}">${g.gf}-${g.ga}</em>` : g.now ? '<em class="fk-r nx">próximo</em>' : ''}</div>`).join('') : '<p class="muted">Sem jogos neste mês.</p>'}</div>${mini(1)}</div></section>`;
  }

  calHTML() {
    const s = this.st, c = s.club;
    const r = this.calR == null ? Math.max(0, Math.min(s.rounds - 1, s.round - 1)) : this.calR, lg = this.lg;
    const key = `fx${lg}${r}${s.round}`, d = this.extra[key];
    if (!d) this.q('fixtures', { lg, r }).then(x => { this.extra[key] = x; this.render(); });
    return `<div class="fc-grid">${this.folhaHTML()}<section class="fcard"><h4>📅 Jogos ${DO(c.id)} ${esc(c.name)}</h4><div class="fcal">${c.cal.map(([w, o, gf, ga], k) => w === '-' ? `<div class="fcal-r rest ${k === s.round ? 'now' : ''}"><small>${k + 1}</small><span>😴</span><b class="muted">Folga</b></div>` : `<div class="fcal-r ${k === s.round ? 'now' : ''}"><small>${k + 1}</small><span>${w === 'c' ? '🏠' : '✈️'}</span>${this.crest(o)}<b>${this.cn(o)}</b>${gf == null ? '' : `<em class="fr ${gf > ga ? 'v' : gf < ga ? 'd' : 'e'}">${gf}-${ga}</em>`}</div>`).join('')}</div></section>
      <section class="fcard"><h4>Rodada ${r + 1} <span class="fchips inl">${LGS.map(k => `<button class="fchip ${lg === k ? 'sel' : ''}" data-lg="${k}">${LG[k].short}</button>`).join('')}</span></h4>
        <div class="fstep"><button class="btn btn-ghost btn-sm" data-calr="${r - 1}" ${r <= 0 ? 'disabled' : ''}>‹</button><b>${r + 1}/${s.rounds}</b><button class="btn btn-ghost btn-sm" data-calr="${r + 1}" ${r >= s.rounds - 1 ? 'disabled' : ''}>›</button></div>
        ${d ? d.games.map(g => `<div class="fres"><span class="fr-h">${this.cn(g.h)} ${this.crest(g.h)}</span><b>${g.gh == null ? '×' : `${g.gh} - ${g.ga}`}</b><span class="fr-a">${this.crest(g.a)} ${this.cn(g.a)}</span>${g.goals.length ? `<small>${g.goals.map(([m, sd, n]) => `${sd === 'h' ? '⚽' : '⚽'} ${esc(n)} ${m}'`).join(' · ')}</small>` : ''}</div>`).join('') : '<p class="muted">carregando…</p>'}</section></div>`;
  }

  // ---------------------------------------------------------------- notícias e propostas

  newsHTML() {
    return `<div class="fc-grid"><section class="fcard fc-wide"><h4>📰 Jornal dos Crias</h4>${this.newsList(this.st.news)}</section></div>`;
  }

  renderLive() {
    const s = this.st, b = $('#fut-body');
    if (!b._live) { b._h = null; b._live = true; b.innerHTML = `<div class="fl-wrap"><div class="fl-left" id="fl-left"></div><div class="fl-main"><div id="fl-score"></div><div id="fl-half"></div><div class="fl-tog" id="fl-tog"></div><div id="fl-subs"></div><div class="fl-row"><div class="fl-pitch" id="fl-pitch"><canvas id="fl-cv"></canvas><div class="fl-ev" id="fl-ev"></div><div class="fl-fps" id="fl-fps" hidden></div></div><div class="fl-pin" id="fl-pin"></div></div><div id="fl-info"></div><div class="fl-feed" id="fl-feed"></div></div><div class="fl-col"><div id="fl-ltab"></div><div class="fl-side" id="fl-side"></div></div></div>`; }
    const M = s.mine;
    this.setCbg(null);
    const set = (id, h) => { const el = document.getElementById(id); if (el && el._h !== h) { el._h = h; el.innerHTML = h; } };
    if (M) {
      const H = this.club(M.h), A = this.club(M.a), [GH, GA] = this.view2d && this.pit ? shownScore(this.pit, M) : [M.gh, M.ga], MS = this.synced(M), P0 = this.view2d && this.pit && this.pit.key === M.h + M.a ? this.pit : null; /* v235: relógio e estatísticas do que o campo já mostrou */ this._stS = MS.st; { const lv = document.getElementById('ft-live'), tx = '● AO VIVO · ' + this.scrMin(M) + "'"; if (lv && lv.textContent !== tx) lv.textContent = tx; }
      set('fl-score', `${M.cup ? `<div class="fl-comp ${M.lg}">${LG[M.lg].flag} ${LG[M.lg].name} · ${esc(M.stage || '')}</div>` : ''}<div class="fl-sb"><span class="fl-t">${this.crest(M.h, true)}<b>${esc(H.name)}</b></span><span class="fl-g">${GH}<i>${M.done && GH + GA === M.gh + M.ga && (!P0 || P0.restKind === 'fim' || M.pk) ? 'FIM' : s.phase === 'half' && (!P0 || P0.restKind === 'half') ? 'INT' : (P0 && P0.shM != null ? P0.shM : M.min) + "'"}</i>${GA}</span><span class="fl-t r"><b>${esc(A.name)}</b>${this.crest(M.a, true)}</span></div>${this.scorersHTML(MS)}${this.timelineHTML(M, MS)}${this.pkHTML(M)}`);
      const PSx = (MS.st.x && MS.st.x.pt) || MS.st.ps; set('fl-info', `<div class="fl-stats"><span>Posse <b>${Math.round(PSx[0] / Math.max(1, PSx[0] + PSx[1]) * 100)}%</b> × <b>${Math.round(PSx[1] / Math.max(1, PSx[0] + PSx[1]) * 100)}%</b></span><span>Finalizações <b>${MS.st.sh[0]}</b> × <b>${MS.st.sh[1]}</b></span>${MS.st.xg ? `<span title="Gols esperados: a soma da chance real de cada finalização">xG <b>${MS.st.xg[0].toFixed(2)}</b> × <b>${MS.st.xg[1].toFixed(2)}</b></span>` : ''}<span>No gol <b>${MS.st.on[0]}</b> × <b>${MS.st.on[1]}</b></span>${MS.st.ck ? `<span>Escanteios <b>${MS.st.ck[0]}</b> × <b>${MS.st.ck[1]}</b></span><span>Faltas <b>${MS.st.fl[0]}</b> × <b>${MS.st.fl[1]}</b></span>` : ''}</div>${momentumSVG(MS, H.short, A.short)}${this.lsOpen ? this.liveStatsHTML(MS) : ''}<div class="fl-lsb"><button class="fchip sm" data-a="livestats">${this.lsOpen ? '▴ Fechar estatísticas' : '📊 Mapa de chutes, posse e destaques'}</button></div>`);
      set('fl-half', s.phase === 'half' && this.halfOpen !== false && (!this.pit || (this.pit.step && this.pit.step.k === 'rest')) ? this.halfHTML(M) : ''); /* v205: o painel do intervalo só abre quando a bola para */
      { const optHTML = `<div class="fl-lp"><div class="fseg fl-vw"><button class="${this.view2d ? 'sel' : ''}" data-v2d="1">📺 2D</button><button class="${!this.view2d ? 'sel' : ''}" data-v2d="0">📝 Texto</button></div><small class="fl-lt">Estilo agora</small><select class="input sm fl-sty" id="fl-sty" title="Estilo do time agora">${STYLES.map(([k, n]) => `<option value="${k}" ${s.club.tactic.style === k ? 'selected' : ''}>${n}</option>`).join('')}</select><small class="fl-lt">Câmera</small>${this.view2d ? `<div class="fseg"><button class="${this.cam === 'tv' ? 'sel' : ''}" data-cam="tv" title="Câmera de TV">🎥 TV</button><button class="${this.cam === 'top' ? 'sel' : ''}" data-cam="top" title="Câmera tática">🗺️ Tático</button><button class="${this.cam === '3d' ? 'sel' : ''}" data-cam="3d" title="Transmissão 3D">🧊 3D</button></div>${this.cam === '3d' ? `<small class="fl-lt">Qualidade 3D</small><div class="fseg fl-q3">${[['baixo', 'Baixa'], ['medio', 'Média'], ['alto', 'Alta']].map(([k, n]) => `<button class="${this.q3() === k ? 'sel' : ''}" data-q3="${k}">${n}</button>`).join('')}</div>${this.q3() !== 'baixo' ? `<button class="fchip sm ${this.outOn() ? 'sel' : ''}" data-a="outl" title="Linha fina em volta dos jogadores, para destacar do gramado">🖊️ Contorno ${this.outOn() ? 'on' : 'off'}</button>` : ''}` : ''}<button class="fchip sm" data-a="gfx" title="Qualidade da imagem">🎚️ ${this.gfx() === 'auto' ? 'Auto' : this.gfx() === 'leve' ? 'Leve' : 'Normal'}</button><button class="fchip sm ${this.replayOn() ? 'sel' : ''}" data-a="replay" title="Replay do gol ${this.replayOn() ? 'ligado' : 'desligado'}">⏪ Replay ${this.replayOn() ? 'on' : 'off'}</button><button class="fchip sm" data-a="trans" title="Troca de posse: rápida (~1 s) ou realista (3-5 s)">🔁 ${this.trans() === 'realista' ? 'Realista' : 'Rápida'}</button><button class="fchip sm ${this.fpsOn() ? 'sel' : ''}" data-a="fps" title="Mostra quantos quadros por segundo este aparelho está fazendo">📈 FPS ${this.fpsOn() ? 'on' : 'off'}</button>` : '<small class="muted">As opções de imagem aparecem no modo 2D.</small>'}</div>`;
        /* v186: todas as opções da transmissão numa aba só (⚙️ Opções), pequena, para o campo ocupar o espaço */
        set('fl-left', '');
        set('fl-tog', `${!M.done ? `<button class="fchip" data-a="subs">🔄 Trocas ${M.subs[M.side]}/5</button>` : ''}${s.phase === 'half' && this.halfOpen === false ? '<button class="fchip" data-a="halfopen">⏸ Intervalo</button>' : ''}<span class="fl-optwrap"><button class="fchip sm ${this.optOpen ? 'sel' : ''}" data-a="optog" title="Opções da transmissão">⚙️ Opções</button><div class="fl-opt" ${this.optOpen ? '' : 'hidden'}>${optHTML}</div></span>`); }
      // v177: opções de câmera/imagem na coluna da esquerda; em cima só a linha do tempo, placar e trocas
      $('#fl-pitch').hidden = !this.view2d; b.querySelector('.fl-main').classList.toggle('txt', !this.view2d);
      set('fl-feed', this.feedHTML(MS, !this.view2d));
      { const box = document.getElementById('fl-subs'), ae = document.activeElement; if (!(box && ae && ae.tagName === 'SELECT' && box.contains(ae)) && !document.querySelector('.fsp .fdrag')) set('fl-subs', this.subOpen && !M.done ? this.subsHTML(M) : ''); } // não redesenha com a lista de formação aberta ou no meio do arrasto
      if (this.view2d) this.start2d(); else this.stop2d();
    } else {
      set('fl-score', s.live ? `<div class="fl-sb"><b>${s.kind === 'league' ? (s.club ? '😴 Seu time folga nesta rodada' : '⚽ Rodada em andamento') : '🌍 Seu time não joga hoje: acompanhe as copas'}</b></div>${s.canSkip ? '<p class="fl-nog">Ninguém da mesa está em campo. Para não esperar, aperte <b>⏭ Pular partida</b> lá em cima.</p>' : ''}` : s.lastRes ? '<div class="fl-sb"><b>Rodada encerrada</b></div>' : ''); set('fl-tog', ''); set('fl-info', ''); set('fl-feed', ''); set('fl-subs', ''); set('fl-half', ''); $('#fl-pitch').hidden = true; this.stop2d();
    }
    const live = s.live, last = s.lastRes, SP = this.sidePrefs();
    const myLg = s.club && s.club.lg, ord = lg => { const i = SP.order.indexOf(lg); return i >= 0 ? i : lg === myLg ? -1 : 99; };
    const keys = (live ? Object.keys(live) : last ? Object.keys(last.res) : []).sort((a, b) => ord(a) - ord(b));
    const block = (lg, pinned) => {
      const games = live ? live[lg] || [] : last ? last.res[lg].map(([h, a, gh, ga]) => ({ h, a, gh, ga, done: true, ev: [] })) : [];
      const mineHere = s.club && games.some(g => g.h === s.club.id || g.a === s.club.id);
      const shut = !pinned && (SP.hide.includes(lg) || (!mineHere && lg !== myLg && !SP.open.includes(lg))); // só a sua liga/copa vem aberta; as outras você abre no ▾
      const head = `<span class="fl-drag" data-lgdrag="${lg}" title="Arraste para mudar a ordem ou para o lado da partida">⠿</span>`, btns = `<span class="fl-lgb"><button class="fl-ib ${pinned ? 'on' : ''}" data-lgpin="${lg}" title="${pinned ? 'Tirar do lado da partida' : 'Acompanhar ao lado da partida'}">📌</button>${pinned ? '' : `<button class="fl-ib" data-lghide="${lg}" title="${shut ? 'Mostrar jogos' : 'Esconder jogos'}">${shut ? '▸' : '▾'}</button>`}</span>`;
      if (shut) return { lg, cls: `fl-lg ${lg} shut`, head: `${head}${LG[lg].flag} ${LG[lg].name}${btns}`, body: '' };
      return { lg, cls: `fl-lg ${lg} ${pinned ? 'pinned' : ''}`, head: `${head}${LG[lg].flag} ${LG[lg].name}${s.cups && CUPK.includes(lg) ? ` · ${esc(cupStageTxt(s.cups, lg, live ? s.cups.day : last.cup) || '')}` : s.dom && DOMKS.includes(lg) ? ` · ${esc((live ? s.dom.stages[s.dom.day] : s.dom.stages[last.dom]) || '')}` : ''}${btns}`, body: games.map(g0 => { const g = { ...g0, ...this.otherAt(g0) }, mineG = M && g.h === M.h && g.a === M.a, pend = mineG && this.view2d && this.pit ? this.pit.pend.map(p => p.key) : [], [gh, ga] = mineG && this.view2d && this.pit ? shownScore(this.pit, M) : [g.gh, g.ga], evs = g.ev.filter(e => !pend.includes(goalKey(e)));
        return `<div class="fl-g1 ${s.club && (g.h === s.club.id || g.a === s.club.id) ? 'me' : ''}"><span class="h">${esc(this.club(g.h).short)} ${this.crest(g.h)}</span><b>${gh} - ${ga}${g.pk && (!mineG || !this.view2d) ? `<small class="fl-pk">pên. ${g.pk.sc[0]}-${g.pk.sc[1]}</small>` : ''}</b><span>${this.crest(g.a)} ${esc(this.club(g.a).short)}</span>${evs.length ? `<small>${evs.map(e => `${e.t === 'gol' ? '⚽' : '🟥'} ${esc(e.n.split(' ').slice(-1)[0])} ${e.m}'${e.t === 'gol' ? ` <i>(${esc(this.club(e.s === 'h' ? g.h : g.a).short)})</i>` : ''}`).join(' · ')}</small>` : ''}</div>`; }).join('') };
    };
    // atualiza bloco a bloco: os botões não somem debaixo do dedo quando o placar muda
    const sync = (el, list, pre) => {
      if (!el) return;
      if (el._h != null) { el.innerHTML = ''; el._h = null; }
      let hint = el.querySelector(':scope > .fl-hint');
      if (pre) { if (!hint) { hint = document.createElement('div'); hint.className = 'fl-hint'; el.prepend(hint); } if (hint._t !== pre) { hint._t = pre; hint.innerHTML = pre; } } else if (hint) hint.remove();
      const keep = new Set(list.map(b => b.lg));
      for (const x of [...el.querySelectorAll(':scope > .fl-lg')]) if (!keep.has(x.dataset.flg)) x.remove();
      let prev = hint || null;
      for (const b of list) {
        let x = el.querySelector(`:scope > .fl-lg[data-flg="${b.lg}"]`);
        if (!x) { x = document.createElement('div'); x.dataset.flg = b.lg; x.innerHTML = '<h4></h4><div class="fl-gs"></div>'; }
        if (x.className !== b.cls) x.className = b.cls;
        const h = x.firstChild, g = x.lastChild;
        if (h._h !== b.head) { h._h = b.head; h.innerHTML = b.head; }
        if (g._h !== b.body) { g._h = b.body; g.innerHTML = b.body; }
        const want = prev ? prev.nextSibling : el.firstChild;
        if (want !== x) el.insertBefore(x, want);
        prev = x;
      }
    };
    set('fl-ltab', this.liveTableHTML());
    const pin = SP.pin && keys.includes(SP.pin) ? SP.pin : null;
    if (this.lgDragging) return; // não redesenha o painel no meio do arrasto
    sync(document.getElementById('fl-side'), keys.filter(lg => lg !== pin).map(lg => block(lg, false)), keys.length > 1 || !M ? '⠿ Arraste um campeonato para cima, para baixo ou para o lado da partida · 📌 fixa' : '');
    const pinEl = document.getElementById('fl-pin');
    if (pinEl) {
      sync(pinEl, M && pin ? [block(pin, true)] : [], '');
      let drop = pinEl.querySelector('.fl-pin-drop'); if (M && !pin && keys.length) { if (!drop) { drop = document.createElement('div'); drop.className = 'fl-pin-drop'; drop.textContent = '⠿ Solte aqui o campeonato que você quer acompanhar ao lado da partida'; pinEl.append(drop); } } else if (drop) drop.remove();
      pinEl.classList.toggle('has', !!(M && pin)); pinEl.hidden = !M;
    }
  }

  // classificação ao vivo da liga do técnico: soma os jogos que estão rolando (o seu com o placar que o 2D já mostrou)
  liveTableHTML() {
    const s = this.st, c = s.club; if (!c || !s.live || !s.live[c.lg] || !s.tables[c.lg]) return '';
    const base = s.tables[c.lg], rows = new Map(base.map((r, i) => [r[0], { id: r[0], P: r[1], GF: r[5], GA: r[6], Pts: r[7], was: i + 1, live: null }]))
    const add = (id, gf, ga, sg) => { const r = rows.get(id); if (!r) return; r.P += sg; r.GF += gf * sg; r.GA += ga * sg; r.Pts += (gf > ga ? 3 : gf === ga ? 1 : 0) * sg; };
    const M = s.mine, mineKey = M ? M.h + M.a : null;
    for (const g0 of s.live[c.lg]) {
      const g = { ...g0, ...this.otherAt(g0) };
      let gh = g.gh, ga = g.ga;
      if (g.h + g.a === mineKey && M) { if (M.done) { add(g.h, M.gh, M.ga, -1); add(g.a, M.ga, M.gh, -1); } [gh, ga] = this.view2d && this.pit ? shownScore(this.pit, M) : [M.gh, M.ga]; }
      else if (g.done) { const r = rows.get(g.h); if (r) r.live = r.live || { gf: gh, ga, fin: 1 }; const q = rows.get(g.a); if (q) q.live = q.live || { gf: ga, ga: gh, fin: 1 }; continue; }
      else if (g0.done) { add(g0.h, g0.gh, g0.ga, -1); add(g0.a, g0.ga, g0.gh, -1); } /* v237: o jogo já acabou no motor e está na tabela, mas o cronômetro da tela ainda não chegou lá: contava duas vezes */
      add(g.h, gh, ga, 1); add(g.a, ga, gh, 1);
      const r = rows.get(g.h), q = rows.get(g.a); if (r) r.live = { gf: gh, ga }; if (q) q.live = { gf: ga, ga: gh };
    }
    const first = base.every(r => !r[1]); // 1ª rodada: ninguém tinha posição de verdade, então sem setas
    const list = [...rows.values()].sort((a, b) => b.Pts - a.Pts || (b.GF - b.GA) - (a.GF - a.GA) || b.GF - a.GF);
    const shut = this.ltOpen === false;
    const body = shut ? '' : list.map((r, i) => { const d = first ? 0 : r.was - (i + 1), res = r.live ? (r.live.gf > r.live.ga ? 'v' : r.live.gf < r.live.ga ? 'd' : 'e') : '';
      return `<div class="flt-r ${r.id === c.id ? 'me' : ''}"><span class="p">${i + 1}</span><span class="mv ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '•'}</span>${this.crest(r.id)}<b>${esc(this.club(r.id).short)}</b>${r.live ? `<em class="${res} ${r.live.fin ? '' : 'on'}">${r.live.gf}-${r.live.ga}</em>` : '<em></em>'}<span>${r.P}</span><span>${r.GF - r.GA > 0 ? '+' : ''}${r.GF - r.GA}</span><span class="pt">${r.Pts}</span></div>`; }).join('');
    return `<section class="flt ${shut ? 'shut' : ''}"><h4>📊 ${LG[c.lg].flag} Classificação ao vivo<button class="fl-ib" data-a="ltab" title="${shut ? 'Mostrar' : 'Esconder'}">${shut ? '▸' : '▾'}</button></h4>${shut ? '' : `<div class="flt-r flt-hd"><span class="p">#</span><span class="mv"></span><i></i><b>Time</b><em>Jogo</em><span>J</span><span>SG</span><span class="pt">Pts</span></div><div class="flt-b">${body}</div>`}</section>`;
  }

  // quem fez os gols (e quem foi expulso) embaixo do placar, como na TV
  scorersHTML(M) {
    const side = sd => {
      const by = {}; for (const e of M.ev || []) if (e.t === 'gol' && e.s === sd) (by[e.n] = by[e.n] || []).push(e.k === 'pen' ? e.m + "' (pên.)" : e.m + "'");
      const g = Object.entries(by).map(([n, ms]) => `<span>⚽ ${esc(n)} ${ms.join(', ')}</span>`), r = (M.ev || []).filter(e => e.t === 'verm' && e.s === sd).map(e => `<span class="rc">🟥 ${esc(e.n)} ${e.m}'</span>`);
      return g.concat(r).join('');
    };
    const h = side('h'), a = side('a');
    return h || a ? `<div class="fl-scr"><div>${h}</div><div class="r">${a}</div></div>` : '';
  }

  // linha do tempo de 0 a 90 (+acréscimo): gols, cartões e trocas; mandante em cima, visitante embaixo
  // v235: minuto que o campo está mostrando (fora da aba ao vivo, o do servidor)
  scrMin(M) { const P = this.view2d && this.tab === 'live' && this.pit && this.pit.key === M.h + M.a ? this.pit : null; return P && P.shM != null ? Math.min(P.shM, M.min) : M.min; }
  timelineHTML(M, MS) {
    const now = this.view2d && this.pit && this.pit.key === M.h + M.a ? Math.min(M.min, this.pit.shM != null ? this.pit.shM : doneMinute(this.pit, M)) : M.min; /* v237: a barra anda junto com o cronômetro */
    const end = Math.max(90, M.min, ...(MS.ev || []).map(e => e.m)), pc = m => (Math.min(m, end) / end * 100).toFixed(2);
    const ico = { gol: '⚽', amar: '🟨', verm: '🟥', sub: '🔄', anul: '📺' };
    const marks = (MS.ev || []).filter(e => ico[e.t] && (e.t !== 'sub' || e.m <= now)).map(e => `<i class="tl-m ${e.s} ${e.t}" style="left:${pc(e.m)}%" title="${e.m}' ${e.t === 'gol' ? 'Gol de ' : e.t === 'sub' ? 'Troca: ' : ''}${esc(e.n || '')}${e.t === 'sub' && e.o ? ' ↔ ' + esc(e.o) : ''}">${ico[e.t]}</i>`).join('');
    return `<div class="fl-tl"><div class="tl-bar"><b style="width:${pc(now)}%"></b><u style="left:${pc(45)}%"></u></div>${marks}<span class="tl-l">0'</span><span class="tl-l mid" style="left:${pc(45)}%">45'</span><span class="tl-l end">${end}'</span></div>`;
  }

  // estatísticas ao vivo: mapa de chutes, posse a cada 15 minutos e o duelo dos destaques
  liveStatsHTML(M) {
    const H = this.club(M.h), A = this.club(M.a), hsh = (t) => { let h = 7; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; };
    const shots = (M.ev || []).filter(e => ['gol', 'defesa', 'fora', 'trave', 'anul'].includes(e.t));
    const dots = shots.map(e => {
      const r1 = hsh(e.m + e.n + e.t), r2 = hsh(e.n + e.m), d = e.k === 'pen' ? 0.115 : e.k === 'esc' ? 0.05 + r1 * 0.04 : e.k === 'falta' ? 0.2 + r1 * 0.06 : e.z === 'longe' ? 0.2 + r1 * 0.09 : e.z === 'contra' ? 0.08 + r1 * 0.07 : 0.05 + r1 * 0.09;
      const y = e.k === 'pen' ? 0.5 : 0.5 + (r2 - 0.5) * (e.z === 'longe' || e.k === 'falta' ? 0.5 : 0.32), x = e.s === 'h' ? 1 - d : d;
      const c = e.t === 'gol' ? '#ffd24a' : e.t === 'anul' ? '#b98cff' : e.t === 'defesa' ? '#ffffff' : e.t === 'trave' ? '#ff9a4a' : '#ff6a6a';
      return `<circle cx="${(x * 300).toFixed(1)}" cy="${(y * 190).toFixed(1)}" r="${e.t === 'gol' ? 6 : 4.5}" fill="${c}" stroke="#0b1a12" stroke-width="1.2"><title>${e.m}' ${esc(e.n)} (${e.s === 'h' ? esc(H.short) : esc(A.short)})</title></circle>`;
    }).join('');
    const pitch = `<svg viewBox="0 0 300 190" class="fls-map"><rect width="300" height="190" rx="8" fill="#1d6b3c"/><g fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.4"><rect x="3" y="3" width="294" height="184" rx="4"/><line x1="150" y1="3" x2="150" y2="187"/><circle cx="150" cy="95" r="24"/><rect x="3" y="50" width="45" height="90"/><rect x="252" y="50" width="45" height="90"/><rect x="3" y="75" width="15" height="40"/><rect x="282" y="75" width="15" height="40"/></g><text x="8" y="16" class="fls-t">◀ ${esc(A.short)} chuta</text><text x="292" y="16" text-anchor="end" class="fls-t">${esc(H.short)} chuta ▶</text>${dots}</svg>`;
    const p15 = (M.st && M.st.p15) || [], bars = [0, 1, 2, 3, 4, 5].map(i => { const v = p15[i]; if (!v || !(v[0] + v[1])) return `<div class="fls-b off"><i style="height:0"></i><small>${i * 15}'</small></div>`; const ph = Math.round(v[0] / (v[0] + v[1]) * 100); return `<div class="fls-b" title="${i * 15}'–${i * 15 + 15}': ${ph}% × ${100 - ph}%"><span class="h" style="height:${ph}%"></span><span class="a" style="height:${100 - ph}%"></span><small>${i * 15}'</small></div>`; }).join('');
    const best = xi => (xi || []).filter(Boolean).slice().sort((a, b) => (b.rt || 0) - (a.rt || 0))[0];
    const gl = p => (M.ev || []).filter(e => e.t === 'gol' && e.n === p.n).length;
    const bh = best(M.hx), ba = best(M.ax), card = (p, c) => p ? `<div class="fls-p">${natF(p)}<b>${esc(p.n)}</b><small>${esc(c.short)} · ${p.pp}</small><span class="nt">${(p.rt || 6.2).toFixed(1)}</span>${gl(p) ? `<em>⚽×${gl(p)}</em>` : ''}</div>` : '';
    const heat = this.heatHTML(M, H, A);
    return `<div class="fls">${heat}<div class="fls-c"><h5>🎯 Mapa de chutes</h5>${pitch}<div class="fls-lg"><i style="background:#ffd24a"></i>gol <i style="background:#fff"></i>defesa <i style="background:#ff9a4a"></i>trave <i style="background:#ff6a6a"></i>fora</div></div>
      <div class="fls-c"><h5>⏱️ Posse a cada 15 minutos</h5><div class="fls-bars">${bars}</div><div class="fls-lg"><i class="h"></i>${esc(H.short)} <i class="a"></i>${esc(A.short)}</div>
      <h5>⭐ Duelo dos destaques</h5><div class="fls-duel">${card(bh, H)}<b class="vs">×</b>${card(ba, A)}</div></div>${this.cmpHTML(M, H, A)}</div>`;
  }

  // mapa de calor (precisa do 2D ligado: é ele que anota por onde a bola e os jogadores passam)
  heatHTML(M, H, A) {
    const HT = this.heat; if (!HT || HT.key !== M.h + M.a) return '';
    const map = (arr, col, flip) => { const mx = Math.max(1, ...arr); let r = ''; for (let i = 0; i < 96; i++) { const v = arr[i] / mx; if (v < 0.04) continue; const x = i % 12, y = Math.floor(i / 12); r += `<rect x="${x * 25}" y="${y * 23.75}" width="25" height="23.75" rx="6" fill="${col}" opacity="${(0.22 + v * 0.78).toFixed(2)}"/>`; }
      return `<svg viewBox="0 0 300 190" class="fls-heat"><rect width="300" height="190" rx="8" fill="#1d6b3c"/><g filter="url(#hb)">${r}</g><defs><filter id="hb"><feGaussianBlur stdDeviation="5"/></filter></defs><g fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.3"><rect x="3" y="3" width="294" height="184" rx="4"/><line x1="150" y1="3" x2="150" y2="187"/><circle cx="150" cy="95" r="22"/><rect x="3" y="52" width="40" height="86"/><rect x="257" y="52" width="40" height="86"/></g></svg>`; };
    const tot = a => a.reduce((x, y) => x + y, 0);
    if (tot(HT.h) + tot(HT.a) < 20) return '';
    const mine = (M.side === 'h' ? M.hx : M.ax) || [], best = mine.filter(p => p && HT.pl[p.id] && tot(HT.pl[p.id]) > 15).sort((a, b) => (b.rt || 0) - (a.rt || 0))[0];
    return `<div class="fls-c fls-hc"><h5>🔥 Mapa de calor <small>(onde a bola andou com cada time · ${esc(H.short)} ataca para a direita)</small></h5><div class="fls-hg"><div><small>${esc(H.short)}</small>${map(HT.h, '#ffcf4a')}</div><div><small>${esc(A.short)}</small>${map(HT.a, '#6fb4ff')}</div>${best ? `<div><small>${natF(best)}${esc(best.n)} · seu destaque</small>${map(HT.pl[best.id], '#ff6a6a')}</div>` : ''}</div></div>`;
  }

  // comparação time a time (posse, chutes, passes, desarmes…) e quem mais passou e desarmou
  cmpHTML(M, H, A) {
    const st = M.st || {}, X = st.x || {}, two = (a, i) => (a && a[i]) || 0, ev = M.ev || [];
    const sh = sd => ev.filter(e => e.s === sd && ['gol', 'defesa', 'fora', 'trave', 'anul'].includes(e.t)).length, on = sd => ev.filter(e => e.s === sd && ['gol', 'defesa', 'anul'].includes(e.t)).length;
    const pct = (a, b) => (a + b ? Math.round(a / (a + b) * 100) : 50);
    const acc = i => (two(X.pa, i) ? Math.round(two(X.pc, i) / two(X.pa, i) * 100) + '%' : '–');
    const PS = X.pt && two(X.pt, 0) + two(X.pt, 1) > 0 ? X.pt : st.ps; // v168: posse pelo tempo com a bola
    const rows = [['Posse', pct(two(PS, 0), two(PS, 1)) + '%', pct(two(PS, 1), two(PS, 0)) + '%', two(PS, 0), two(PS, 1)],
      ['Finalizações', sh('h'), sh('a')], ['No alvo', on('h'), on('a')], ['Gols esperados (xG)', two(st.xg, 0).toFixed(2), two(st.xg, 1).toFixed(2), two(st.xg, 0), two(st.xg, 1)],
      ['Passes', two(X.pa, 0), two(X.pa, 1)], ['Precisão de passe', acc(0), acc(1), two(X.pc, 0) / Math.max(1, two(X.pa, 0)), two(X.pc, 1) / Math.max(1, two(X.pa, 1))],
      ['Desarmes', two(X.ds, 0), two(X.ds, 1)], ['Interceptações', two(X.it, 0), two(X.it, 1)], ['Faltas', two(st.fl, 0), two(st.fl, 1)], ['Faltas táticas', two(X.tat, 0), two(X.tat, 1)],
      ['Chutes bloqueados', ev.filter(e => e.s === 'h' && e.b).length, ev.filter(e => e.s === 'a' && e.b).length], ['Escanteios', two(st.ck, 0), two(st.ck, 1)], ['Impedimentos', two(X.im, 0), two(X.im, 1)]];
    const bar = r => { const a = r[3] != null ? r[3] : +r[1], b = r[4] != null ? r[4] : +r[2], w = a + b ? a / (a + b) * 100 : 50; return `<div class="fcm-r"><b>${r[1]}</b><div><small>${r[0]}</small><span class="fcm-bar"><i style="width:${w.toFixed(1)}%"></i></span></div><b>${r[2]}</b></div>`; };
    const pp = st.pp || {}, all = [...(M.hx || []), ...(M.ax || [])].filter(p => p && pp[p.id]);
    const top = (k, f) => { const p = all.slice().sort((x, y) => (pp[y.id][k] || 0) - (pp[x.id][k] || 0))[0]; return p && pp[p.id][k] ? `<div class="fls-p">${natF(p)}<b>${esc(p.n)}</b><small>${esc((M.hx || []).includes(p) ? H.short : A.short)}</small><span class="nt">${f(pp[p.id])}</span></div>` : ''; };
    const tp = top(1, q => q[1] + '/' + q[0]), td = top(2, q => q[2]), ti = top(3, q => q[3]), tk = top(4, q => q[4]); // v167: interceptações e passes decisivos (da jogada)
    // de onde saíram as finalizações (o motor conta a origem de cada lance)
    const OGN = { cruz: '🎯 Cruzamento', tab: '🔁 Tabela', enf: '🗡️ Enfiada', ind: '⚡ Jogada individual', fora: '💥 Chute de fora', contra: '🏃 Contra-ataque', roub: '🔥 Roubada na pressão', erro: '😱 Erro do rival', reb: '↩️ Rebote' };
    const ogs = Object.keys(OGN).map(o => { const f = (sd, g) => ev.filter(e => e.s === sd && e.og === o && (g ? e.t === 'gol' : ['gol', 'defesa', 'fora', 'trave', 'anul'].includes(e.t))).length; return [o, f('h'), f('a'), f('h', 1), f('a', 1)]; }).filter(r => r[1] + r[2] > 0);
    const ogHTML = ogs.length ? `<h5>🧭 De onde saíram as finalizações</h5><div class="fcm-og">${ogs.map(([o, a1, b1, ga, gb]) => `<div><b>${a1}${ga ? ` <i>(${ga}⚽)</i>` : ''}</b><small>${OGN[o]}</small><b>${b1}${gb ? ` <i>(${gb}⚽)</i>` : ''}</b></div>`).join('')}</div>` : '';
    return `<div class="fls-c fcm"><h5>📊 Números da partida</h5><div class="fcm-h"><span>${esc(H.short)}</span><span>${esc(A.short)}</span></div>${rows.map(bar).join('')}${ogHTML}${tp || td || ti || tk ? `<h5>🏅 Destaques</h5><div class="fcm-top">${tp ? `<div><small class="fcm-k">Mais passes certos</small>${tp}</div>` : ''}${tk ? `<div><small class="fcm-k">Mais passes decisivos</small>${tk}</div>` : ''}${td ? `<div><small class="fcm-k">Mais desarmes</small>${td}</div>` : ''}${ti ? `<div><small class="fcm-k">Mais interceptações</small>${ti}</div>` : ''}</div>` : ''}</div>`;
  }

  // v136: os outros jogos da rodada andam no mesmo relógio do seu jogo no 2D (gol de outro campo não aparece antes do minuto que o seu campo mostra)
  otherAt(g) {
    const M = this.st && this.st.mine, S = this.pit;
    if (!M || !this.view2d || !S || S.key !== M.h + M.a || (g.h === M.h && g.a === M.a)) return { gh: g.gh, ga: g.ga, ev: g.ev, done: g.done, pk: g.pk };
    const dm = S.shM != null ? S.shM : doneMinute(S, M); /* v237: os outros jogos seguem o mesmo cronômetro */ if (dm >= M.min) return { gh: g.gh, ga: g.ga, ev: g.ev, done: g.done, pk: g.pk };
    const ev = g.ev.filter(e => e.m <= dm), gl = sd => ev.filter(e => e.t === 'gol' && e.s === sd).length;
    const fin = g.done && dm >= Math.min(90, g.min);
    return { gh: gl('h'), ga: gl('a'), ev, done: fin, pk: fin ? g.pk : null };
  }

  // o que a tela mostra anda junto com o 2D: lances, estatísticas e gráfico só do que o campinho já encenou
  synced(M) {
    const S = this.pit; if (!M || !this.view2d || !S || S.key !== M.h + M.a) return M;
    const pend = new Set((S.pend || []).map(p => p.key)) /* v219: gol que o campo ainda não mostrou fica fora da lista de artilheiros e da linha do tempo */, seen = e => !(e.t === 'gol' && pend.has(goalKey(e)));
    const dm = doneMinute(S, M); if (dm >= M.min) return pend.size ? Object.assign({}, M, { ev: M.ev.filter(seen) }) : M;
    const hist = this.stHist && this.stHist.key === S.key ? this.stHist.by : {};
    let st = null; for (let m = dm; m >= 0 && !st; m--) st = hist[m];
    return Object.assign({}, M, { ev: M.ev.filter(e => (e.m <= dm || e.t === 'sub') && seen(e)), st: st || M.st });
  }

  // disputa de pênaltis até onde o 2D já mostrou (no texto ao vivo, tudo que o servidor mandou)
  pkShown(M) {
    if (!M || !M.pk) return null;
    const n = this.view2d && this.pit && this.pit.key === M.h + M.a ? Math.min(this.pit.pkDone || 0, M.pk.k.length) : M.pk.k.length, k = M.pk.k.slice(0, n);
    return { k, sc: k.length ? k[k.length - 1].sc : [0, 0], end: M.pk.end && n >= M.pk.k.length };
  }

  pkHTML(M) {
    const pk = this.pkShown(M); if (!pk) return '';
    const H = this.club(M.h), A = this.club(M.a), row = sd => { const ks = pk.k.filter(k => k.s === sd); return `<div class="fpk-r"><b>${esc((sd === 'h' ? H : A).short)}</b>${ks.map(k => `<i class="${k.r === 'gol' ? 'ok' : 'x'}" title="${esc(k.n)}">${k.r === 'gol' ? '●' : '✕'}</i>`).join('')}${'<i class="nx">○</i>'.repeat(Math.max(0, 5 - ks.length))}<em>${sd === 'h' ? pk.sc[0] : pk.sc[1]}</em></div>`; };
    const win = pk.end ? (pk.sc[0] > pk.sc[1] ? H : A) : null;
    return `<div class="fpk"><h5>🎯 Disputa de pênaltis${win ? ` · <span class="gold">${esc(win.name)} classificado!</span>` : ''}</h5>${row('h')}${row('a')}</div>`;
  }

  feedHTML(M, full) {
    const H = this.club(M.h), A = this.club(M.a), tn = sd => esc(sd === 'h' ? H.short : A.short);
    const S0 = this.view2d && this.pit && this.pit.key === M.h + M.a ? this.pit : null, drawn = e => ((S0 && S0.odd) || {})[e.m + '|' + e.s + '|' + e.t] || null; /* v235: o que o campo mostrou neste lance */
    const rtOf = e => { const l = M.ev.find(q => q.t === 'lance' && q.m === e.m && q.s === e.s && q.k === e.k); return l ? l.rt : null; };
    const place = (e, o) => { const rt = e.k === 'falta' ? rtOf(e) : null; return e.k === 'pen' ? 'de pênalti' : e.k === 'falta' ? (rt === 'cruzada' ? 'depois da falta cruzada na área' : rt === 'ensaiada' ? 'em falta ensaiada' : 'de falta') : o ? '' : e.k === 'esc' ? (e.tp === 'olimpico' ? '' : 'depois do escanteio') : e.z === 'longe' ? (/fora da área/.test(TPN[e.tp] || '') ? '' : 'de fora da área') : e.z === 'contra' ? 'no contra-ataque' : e.og === 'reb' ? 'no rebote' : ''; };
    const goalHow = e => { const o = (drawn(e) || {}).x, tp = !o && e.tp && TPN[e.tp] ? TPN[e.tp] : '', pl = place(e, o), a = (e.k === 'pen' || (e.k === 'falta' && rtOf(e) !== 'cruzada') ? [pl, tp] : [tp, pl]).filter(Boolean); return a.length ? ` <i>· ${a.join(', ')}</i>` : ''; };
    const verb = e => { const o = (drawn(e) || {}).x, rt = e.k === 'falta' ? rtOf(e) : null, HD = e.hd || ['cabeca_baixo', 'contrape', 'peixinho', 'desvio'].includes(e.tp); // 'Fulano ___ e o goleiro defende'
      if (e.k === 'falta') return rt === 'cruzada' ? (o ? 'finaliza depois da falta cruzada' : 'cabeceia depois da falta cruzada') : rt === 'ensaiada' ? 'chuta na falta ensaiada' : 'bate a falta';
      if (o) return 'finaliza'; if (e.k === 'esc') return 'cabeceia depois do escanteio'; if (HD) return 'cabeceia no cruzamento'; if (e.tp === 'voleio') return 'pega de voleio'; if (e.tp === 'bicicleta') return 'tenta a bicicleta';
      return (e.og === 'reb' ? 'pega o rebote, chuta' : e.og === 'ind' && e.tp === 'drible' ? 'dribla, chuta' : 'chuta') + (e.z === 'longe' ? ' de fora da área' : e.z === 'contra' ? ' no contra-ataque' : ''); };
    const line = e => {
      if (e.t === 'lance') return e.k === 'pen' ? `<p class="pen"><b>${e.m}'</b> 🎯 <b>PÊNALTI para ${esc((e.s === 'h' ? H : A).name)}!</b>${e.var ? ' 📺 Marcado depois da revisão do VAR.' : ''}${e.f ? ` ${esc(e.f)} derruba na área.` : ''} ${esc(e.n)} vai para a cobrança…</p>`
        : e.k === 'falta' ? `<p><b>${e.m}'</b> 🎯 ${esc(e.n)} (${tn(e.s)}) ${e.rt === 'cruzada' ? 'vai levantar a falta na área…' : e.rt === 'ensaiada' ? 'prepara uma falta ensaiada…' : 'ajeita a bola para bater direto…'}</p>`
        : `<p><b>${e.m}'</b> 🚩 ${esc(e.n)} (${tn(e.s)}) cobra o escanteio na área…</p>`;
      if (e.t === 'ck') return `<p><b>${e.m}'</b> 🚩 Escanteio para ${tn(e.s)}.</p>`;
      if (e.t === 'falta') return `<p><b>${e.m}'</b> ⚠️ Falta perigosa: ${esc(e.n)} (${tn(e.s)}) derruba na entrada da área.</p>`;
      if (e.t === 'gol') return `<p class="g ${e.s === M.side ? 'my' : ''}"><b>${e.m}'</b> ⚽ <b>GOOOL ${DO(e.s === 'h' ? M.h : M.a)} ${esc((e.s === 'h' ? H : A).name)}!</b> ${esc(e.n)}${e.ogl ? ` <i>(contra${e.by ? `, chute de ${esc(e.by)}` : ''})</i>` : goalHow(e)}${e.as ? ` (${e.k === 'esc' ? 'cobrança' : 'passe'} de ${esc(e.as)})` : ''}${e.ss ? ' ⚡ saiu do banco e decidiu!' : ''}</p>`;
      if (e.t === 'defesa') return e.k === 'pen' ? `<p class="pen"><b>${e.m}'</b> 🧤 <b>DEFENDEU O PÊNALTI!</b> O goleiro pega a cobrança de ${esc(e.n)}.</p>` : `<p><b>${e.m}'</b> 🧤 ${esc(e.n)} ${verb(e)} e o goleiro defende.</p>`;
      if (e.t === 'fora') return `<p><b>${e.m}'</b> 💨 ${esc(e.n)} (${tn(e.s)}) ${e.k === 'pen' ? 'isola o pênalti!' : (drawn(e) ? drawn(e).b : e.b && !e.k) ? `${verb(e)}, mas a zaga bloqueia.` : e.z === 'longe' ? 'arrisca de longe e manda para fora.' : `${verb(e)} e manda para fora.`}</p>`;
      if (e.t === 'trave') return `<p><b>${e.m}'</b> 🥅 NA TRAVE! ${esc(e.n)} (${tn(e.s)}) ${e.k === 'pen' ? 'acerta a trave no pênalti!' : e.k === 'falta' ? 'carimba a trave na cobrança de falta!' : e.z === 'longe' ? 'solta a bomba de fora da área e acerta a trave!' : `${verb(e)} e quase marca.`}</p>`;
      if (e.t === 'amar') return `<p><b>${e.m}'</b> 🟨 Amarelo para ${esc(e.n)} (${tn(e.s)})${e.tat ? ': falta tática para parar o contra-ataque' : ''}.</p>`;
      if (e.t === 'verm') return `<p class="r"><b>${e.m}'</b> 🟥 ${e.two ? 'Segundo amarelo: ' : ''}${esc(e.n)} (${tn(e.s)}) expulso!</p>`;
      if (e.t === 'anul') return `<p class="var"><b>${e.m}'</b> 📺 <b>GOL ANULADO!</b> ${esc(e.n)} (${tn(e.s)}) chegou a balançar a rede, mas o VAR chama e o árbitro anula: ${esc(e.why || 'impedimento')}.</p>`;
      if (e.t === 'acres') return `<p class="s"><b>90'</b> ⏱️ A placa sobe: mais ${e.r} minutos de acréscimo.</p>`;
      if (e.t === 'motm') return `<p class="motm"><b>FIM</b> ⭐ Craque do jogo: <b>${esc(e.n)}</b> (${tn(e.s)}).</p>`;
      if (e.t === 'lesao') return `<p><b>${e.m}'</b> 🩹 ${esc(e.n)} (${tn(e.s)}) se machuca (${e.r} rodada${e.r > 1 ? 's' : ''} fora).</p>`;
      if (e.t === 'sub') return `<p class="s"><b>${e.m}'</b> 🔄 ${tn(e.s)}: entra ${esc(e.n)}, sai ${esc(e.o)}.</p>`;
      if (e.t === 'pres') return `<p class="s"><b>${e.m}'</b> 🔥 ${tn(e.s)} sufoca: a bola não sai do campo de ataque.</p>`;
      if (e.t === 'trav') return `<p class="s"><b>${e.m}'</b> 🧱 Jogo travado no meio-campo: muita disputa e pouca chance.</p>`;
      return '';
    };
    const pend = this.view2d && this.pit ? this.pit.pend.map(p => p.key) : [];
    const ev = M.ev.slice().reverse().filter(e => !(e.t === 'gol' && pend.includes(goalKey(e)))).filter(e => full || ['gol', 'verm', 'sub', 'lesao', 'anul', 'motm', 'acres', 'pres', 'trav'].includes(e.t) || (e.t === 'lance' && e.k === 'pen') || (e.k === 'pen' && e.t === 'defesa'));
    const team = (xi, sd) => `<div class="fl-xi"><h5>${this.crest(sd === 'h' ? M.h : M.a)} ${tn(sd)}</h5>${xi.filter(Boolean).map(p => `<span class="${p.off ? 'off' : ''}"><i class="fpos ${p.pos}">${p.pp || p.pos}</i>${esc(p.n.split(' ').slice(-1)[0])}${p.g ? ' ⚽'.repeat(p.g) : ''}${p.y ? ' 🟨' : ''}${p.off ? ' 🟥' : ''}<em>${p.rt.toFixed(1)}</em></span>`).join('')}</div>`;
    return `<div class="fl-lines">${ev.map(line).join('') || `<p class="muted">${M.min ? 'Jogo truncado no meio de campo…' : 'Bola rolando!'}</p>`}${M.min ? '' : ''}</div>${full ? `<div class="fl-xis">${team(M.hx, 'h')}${team(M.ax, 'a')}</div>` : ''}`;
  }

  // sugestões de troca: quem está cansado, pendurado, machucado ou mal no jogo, e o melhor do banco para a mesma posição
  subSugs(M, max = 3) {
    const xi = (M.side === 'h' ? M.hx : M.ax).filter(p => p && !p.off), bench = (M.side === 'h' ? M.hb : M.ab).filter(p => p && !M.used.includes(p.id) && !p.inj);
    const why = p => (p.inj ? '🩹 machucado' : p.y && M.min >= 55 ? '🟨 pendurado' : p.fit < 68 ? `🥵 ${p.fit}% de físico` : p.rt < 5.9 ? `📉 nota ${p.rt.toFixed(1)}` : '');
    const used = new Set(), sug = [];
    xi.filter(p => p.pos !== 'GOL' && why(p)).sort((a, b) => (b.inj ? 1 : 0) - (a.inj ? 1 : 0) || a.fit - b.fit).forEach(p => {
      const ok = x => !used.has(x.id) && x.pos !== 'GOL';
      const inn = bench.filter(x => ok(x) && x.pp === p.pp).sort((a, b) => b.ovr - a.ovr)[0] || bench.filter(x => ok(x) && x.pos === p.pos).sort((a, b) => b.ovr - a.ovr)[0] || bench.filter(ok).sort((a, b) => b.ovr - a.ovr)[0];
      if (inn && sug.length < max && M.subs[M.side] + sug.length < 5) { used.add(inn.id); sug.push([p, inn, why(p)]); }
    });
    return sug;
  }

  // v137: substituição igual à Tática — campo com o seu time, reservas ao lado; arrastar (ou tocar um e depois o outro):
  // reserva em cima de quem está em campo = troca; um titular em cima de outro = trocam de posição; formação e instruções na hora
  subsHTML(M) {
    const left = 5 - M.subs[M.side], c = this.st.club, kit = kitOf(c.id), T = c.tactic;
    const xi = M.side === 'h' ? M.hx : M.ax, xy = (M.side === 'h' ? M.hp : M.ap) || [], sl = (M.side === 'h' ? M.hsl : M.asl) || c.slots || [];
    const bench = (M.side === 'h' ? M.hb : M.ab).filter(p => p && !M.used.includes(p.id));
    const sug = left ? this.subSugs(M) : [], ms = this.msel;
    const fcol = f => f > 78 ? '#3ddc84' : f > 62 ? '#f6c453' : '#ff6b5b', sur = p => esc(p.n.split(' ').slice(-1)[0]);
    const tok = (p, k) => {
      if (!p) return '';
      const [x, y] = xyToPct(xy[k] || [0.5, 0.5]), slot = k === 0 ? 'GOL' : (sl[k] || p.pp), wrong = slot !== p.pp;
      const sel = ms && ms.id === p.id, tgt = ms && ms.id !== p.id && !p.off && (ms.bench ? left > 0 : true);
      return `<button class="ftk fsp-t ${sel ? 'sel' : ''} ${tgt ? 'tgt' : ''} ${wrong ? 'wrong' : ''} ${p.off ? 'out' : ''}" ${p.off ? 'disabled' : `data-msw="${p.id}"`} data-k="${k}" style="left:${x}%;top:${y}%" title="${wrong ? `${esc(p.n)} (${p.pp}) jogando como ${slot}` : esc(p.n)}">
        <span class="ftk-s">${shirtSVG(kit, p.num, k === 0 ? 'h' : null)}</span><b>${sur(p)}${p.y ? ' 🟨' : ''}${p.off ? ' 🟥' : ''}${p.inj ? ' 🩹' : ''}${p.g ? ' ⚽'.repeat(Math.min(3, p.g)) : ''}</b>
        <small><i class="fovr ${ovrCls(p.ovr)}">${p.ovr}</i>${slot}</small><i class="fsp-rt ${p.rt >= 7 ? 'pos' : p.rt < 6 ? 'neg' : ''}" title="Nota no jogo">${p.rt.toFixed(1)}</i><span class="ftk-f"><i style="width:${p.fit}%;background:${fcol(p.fit)}"></i></span></button>`;
    };
    const its = INSTR.filter(([k]) => ['line', 'tempo', 'width', 'pass'].includes(k));
    const defOf = k => (INSTR.find(x => x[0] === k) || [0, 0, [[]]])[2][1] ? INSTR.find(x => x[0] === k)[2][1][0] : '';
    return `<div class="fcard fl-subp fsp"><div class="fsb-h"><h4>🔄 Trocas e tática <small>${left ? `${left} troca${left > 1 ? 's' : ''} restante${left > 1 ? 's' : ''}` : 'sem trocas'}</small></h4><button class="btn btn-ghost btn-sm" data-a="subs">✕</button></div>
      <p class="muted fsp-help">${ms ? (ms.bench ? '⬆️ Agora toque em quem sai do campo.' : '⇄ Toque num reserva para trocar, ou em outro titular para trocarem de posição.') : 'Arraste um reserva em cima de quem sai, ou toque num e depois no outro. Titular em cima de titular: trocam de posição. Titular solto num lugar vazio do campo: muda a posição dele.'}${ms ? ' <button class="btn btn-ghost btn-sm" data-a="mcancel">Cancelar</button>' : ''}</p>
      ${ms && !ms.bench && left ? (() => { const k0 = xi.findIndex(q => q && q.id === ms.id), slot = k0 === 0 ? 'GOL' : (sl[k0] || ''), G = { GOL: 'G', ZAG: 'D', LD: 'D', LE: 'D', VOL: 'M', MC: 'M', MEI: 'M', MD: 'M', ME: 'M', PD: 'A', PE: 'A', SA: 'A', CA: 'A' };
        const cs = bench.filter(q => (k0 === 0) === (q.pp === 'GOL')).map(q => [q, (q.pp === slot ? 300 : G[q.pp] === G[slot] ? 150 : 0) + q.ovr + q.fit * 0.3]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([q]) => q);
        return cs.length ? `<div class="fsp-quick"><small>🔄 Quem entra como ${esc(slot)}:</small>${cs.map(q => `<button class="fsb-p fsp-r tgt" data-msw="${q.id}" data-mb="1"><i class="fsb-s">${q.pp}</i><span class="fsb-n">${sur(q)}</span><span class="fovr ${ovrCls(q.ovr)}">${q.ovr}</span><i class="fsb-f"><i style="width:${q.fit}%;background:${fcol(q.fit)}"></i></i></button>`).join('')}</div>` : ''; })() : ''} /* v211: tocou num titular: as sugestões aparecem logo aqui em cima */
      ${sug.length ? `<div class="fsb-sug">${sug.map(([o, i, w]) => `<button class="fsb-q" data-hs="${o.id}" data-hi="${i.id}"><span>⬇️ <b>${sur(o)}</b> <small>${w}</small></span><span>⬆️ <b>${sur(i)}</b> <small>${i.pp} · ${i.ovr}</small></span><em>Trocar</em></button>`).join('')}</div>` : ''}
      <div class="fsp-g">
        <div class="fpitch2 fsp-p"><div class="fp2-lines"></div>${xi.map(tok).join('')}</div>
        <div class="fsp-side">
          <div class="fsp-b"><small>Reservas</small>${left ? (bench.map(p => `<button class="fsb-p fsp-r ${ms && ms.id === p.id ? 'sel' : ''} ${ms && !ms.bench && ms.id !== p.id ? 'tgt' : ''}" data-msw="${p.id}" data-mb="1"><i class="fsb-s">${p.pp}</i><span class="fsb-n">${sur(p)}</span><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span><i class="fsb-f"><i style="width:${p.fit}%;background:${fcol(p.fit)}"></i></i></button>`).join('') || '<p class="muted">Ninguém disponível.</p>') : '<p class="muted">Você já fez as 5 trocas. Ainda dá para mudar posições e a tática.</p>'}</div>
          <div class="fsp-t2"><label><small>Formação</small><select class="input sm" id="fsp-form">${Object.keys(FORMS).map(k => `<option value="${k}" ${T.form === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
            ${its.map(([k, lab, ops]) => `<div class="ft-ins"><small>${lab}</small><div class="fseg">${ops.map(([v, n]) => `<button class="${(T[k] || defOf(k)) === v ? 'sel' : ''}" data-ins="${k}:${v}">${n}</button>`).join('')}</div></div>`).join('')}
            <div class="ft-ins"><small>🔥 Pressão alta</small><div class="fseg"><button class="${T.press ? '' : 'sel'}" data-mpress="0">Não</button><button class="${T.press ? 'sel' : ''}" data-mpress="1">Sim</button></div></div>
          </div>
        </div>
      </div></div>`;
  }

  // toque/arrasto na tela de trocas: decide entre substituição e troca de posição
  async mAct(a, b) {
    const M = this.st.mine; if (!M) return;
    if (a.bench && b.bench) { this.msel = b; this.renderLive(); return; }
    let r;
    if (a.bench || b.bench) { const out = a.bench ? b.id : a.id, inn = a.bench ? a.id : b.id; r = await this.send('sub', { out, in: inn }); if (!r.error) { play('pop'); this.app.toast('Substituição feita.'); } }
    else { r = await this.send('mswap', { a: a.id, b: b.id }); if (!r.error) { play('pop'); this.app.toast('Trocaram de posição.'); } }
    this.msel = null; this.renderLive();
  }

  // campinho 2D: só o jogo do próprio cria

  start2d() { if (this.raf) return; const loop = () => { this.raf = requestAnimationFrame(loop); this.draw2d(); }; this.raf = requestAnimationFrame(loop); }

  stop2d() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; play('bed', 0); }


  // ---------- campinho 2D ----------
  // A bola nunca anda sozinha: ou está no pé de alguém (conduzindo), ou viajando num passe/chute entre dois pontos certos.
  // O servidor manda, a cada minuto, quem tem a posse, até onde o ataque chegou e se teve finalização; aqui isso vira lances.

  // v227: medidor de FPS (⚙️ Opções): conta os quadros de verdade deste aparelho
  fpsOn() { if (this._fps == null) { try { this._fps = localStorage.getItem('mdc_fut_fps') === '1'; } catch { this._fps = false; } } return this._fps; }
  fpsTick(t, d) {
    const el = document.getElementById('fl-fps'); if (!el) return; const on = this.fpsOn(); if (el.hidden === on) el.hidden = !on; if (!on) { this.fp = null; return; }
    const id = this.cam === '3d' ? this.p3 || 0 : this.cam; if (!this.fp || this.fp.id !== id) { this.fp = { id, t, n: 0, h: [], go: t + 3000 }; el.className = 'fl-fps'; el.innerHTML = '<b>… FPS</b><small>medindo</small>'; }
    if (d > 1000 || t < this.fp.go || !id) { this.fp.t = t; this.fp.n = 0; return; } // carregando o 3D ou voltando de outra aba: não conta
    const F = this.fp; F.n++; if (t - F.t < 1000) return;
    const f = Math.round(F.n * 1000 / (t - F.t)); F.t = t; F.n = 0; F.h.push(f); if (F.h.length > 60) F.h.shift();
    const md = Math.round(F.h.reduce((a, b) => a + b, 0) / F.h.length), pior = Math.min(...F.h), q = this.cam === '3d' ? '3D ' + ({ baixo: 'Baixa', medio: 'Média', alto: 'Alta' }[(this.p3 && this.p3.qn) || this.q3()] || '') : this.cam === 'tv' ? 'TV' : 'Tático';
    el.className = 'fl-fps ' + (md >= 50 ? 'ok' : md >= 30 ? 'md' : 'lo'); el.innerHTML = `<b>${f} FPS</b><small>média ${md} · pior ${pior} · ${q}</small>`;
  }

  draw2d() {
    const cv = document.getElementById('fl-cv'), M = this.st && this.st.mine; if (!cv || !M) { this.stop2d(); return; }
    // qualidade: no automático, se o aparelho não aguenta (~40 quadros por segundo), passa para o modo leve sozinho
    { const t = performance.now(), Q = this.fq || (this.fq = { last: t, sum: 0, n: 0, lite: false, told: false }); const d = t - Q.last; Q.last = t;
      this.fpsTick(t, d);
      if (d > 0 && d < 200) { Q.sum += d; Q.n++; } if (Q.n >= 150) { const avg = Q.sum / Q.n; Q.sum = 0; Q.n = 0; if (this.gfx() === 'auto' && avg > 24 && !Q.lite) { Q.lite = true; if (!Q.told) { Q.told = true; this.app.toast('🎚️ Imagem no modo leve para o jogo rodar liso neste aparelho (dá para mudar no botão 🎚️).'); } } } }
    const lite = this.gfx() === 'leve' || (this.gfx() === 'auto' && this.fq.lite);
    const box = cv.parentElement, W = box.clientWidth, Hh = Math.round(W * (W < 520 ? (this.cam === '3d' ? 1.12 /* v221: no celular o 3D fica mais alto (antes 0,86) */ : this.cam === 'tv' ? 0.86 : 0.72) : 0.62)), dpr = lite ? 1 : Math.min(2, devicePixelRatio || 1);
    if (!W) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); cv.style.height = Hh + 'px'; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* v198: durante o replay o jogo ao vivo fica parado (relógio próprio da simulação); depois do replay vem a saída de bola do meio */
    const rnow = performance.now(), rdt = Math.min(0.05, (rnow - (this._lrn || rnow)) / 1000); if (this.rp && this.rp.play) this.simOff = (this.simOff || 0) + (rnow - (this._lrn || rnow)); /* v237: replay para o campo por inteiro */ this._lrn = rnow;
    let now = rnow - (this.simOff || 0); const key = M.h + M.a;
    if (!this.pit || this.pit.key !== key) { this.pit = newPit(key, now); this.pit.trans = this.trans(); this.pit.hairOf = id => HAIR[parseInt(String(id).replace(/\D/g, '') || '0', 10) % HAIR.length]; this.pit.doneKeys = new Set(M.ev.filter(e => e.t === 'gol' && (e.m < M.min || M.done)).map(goalKey)); /* v237: o gol do minuto que acabou de chegar ainda vai ser desenhado */ }
    const S = this.pit, FT = frameTime(S, now), dt = Math.min(0.1, FT.dt), away = FT.lost > 8000; if (FT.lost) { this.simOff = (this.simOff || 0) + FT.lost; now -= FT.lost; } /* v237 */
    window.__futPit = S; window.__futView = this;
    const [KH, KA] = kitsFor(M.h, M.a);
    const still = this.st.phase === 'half' || M.done;
    if (away) { const miss = skipAway(S, M, now); if (this.rp) { this.rp.play = null; this.rp.seen = null; } S.shownSc = null; if (miss.length) this.app.toast('⚽ Enquanto você estava fora: ' + miss.map(e => `${e.n} ${e.m}'`).join(', ')); this.renderLive(); } /* v237 */
    S.rap = this.st.speed === 'rapido' ? 1 : 0; /* v239: no Rápido o campo escolhe os lances que valem a pena e mostra inteiros */
    if (M.min !== S.lastMin) {
      const first = S.lastMin < 0, prevMin = S.lastMin; S.lastMin = M.min;
      if (!this.stHist || this.stHist.key !== S.key) this.stHist = { key: S.key, by: {} };
      this.stHist.by[M.min] = JSON.parse(JSON.stringify(M.st));
      if (!still || (!first && !(M.done && M.pk))) { /* v227: os lances do minuto 45 e do último minuto também vão para o campo (chegavam junto com o apito e nunca eram desenhados) */
        holdGoals(S, M, now); if (first && M.min <= 1) S.queue.push({ k: 'reset', side: 'h', snap: 1, dur: 700 }, { k: 'ko', side: 'h', dur: 450 });
        // a tela pulou minutos (aba em segundo plano, celular travou): os gols desses minutos ainda são encenados
        if (!first && !away && prevMin >= 0 && M.min - prevMin > 1) for (let m = prevMin + 1; m < M.min; m++) if (M.ev.some(e => e.m === m && e.t === 'gol')) plan2d(S, Object.assign({}, M, { min: m }), 700);
        plan2d(S, M, (this.st.tickDur || 1000) * 0.92);
      }
    }
    // disputa de pênaltis: cada cobrança que o servidor mostra vira um lance no gol da direita
    if (M.done && M.pk && !(S.cele && now < S.cele.until) && !S.pend.length) {
      if (S.pkN == null) { S.pkN = 0; S.queue = []; S.step = null; S.car = null; S.setp = null; S.runs = {}; S.dive = null; S.restKind = null; }
      while (S.pkN < M.pk.k.length) { const k = M.pk.k[S.pkN]; S.queue.push({ k: 'pk', side: k.s, n: k.n, r: k.r, first: S.pkN === 0, keep: 1 }); S.pkN++; }
    }
    const pkOn = M.done && M.pk && (!M.pk.end || S.pkN == null || S.pkN < M.pk.k.length || S.queue.length || (S.step && S.step.k !== 'rest') || (S.label && now < S.label.until));
    // intervalo / fim: termina o lance que estava rolando (até ~3,5 s) e só então os times vão para o túnel / se cumprimentam
    S.still = still;
    if (still && !pkOn && !(S.cele && now < S.cele.until) && !S.pend.length) {
      if (!S.step || S.step.k !== 'rest') {
        if (S.endAt == null) S.endAt = now;
        // intervalo / fim: o desenho termina o que o motor já decidiu (gol pendente espera até 15 s) e só então descansa
        if (endReady(S, M, now)) { /* v238 */ S.queue = []; S.step = { k: 'rest', t0: now, t1: Infinity }; S.car = null; S.runs = {}; S.setp = null; S.dive = null; S.pkm = null; S.restKind = M.done ? 'fim' : 'half'; S.endAt = null; S.restAt = rnow; if (!M.done) { play('whistle', 2); this.renderLive(); this.renderTop(); } } /* v205: termina o lance em até 3 s, apita e só então abre o intervalo */
      }
    } else S.endAt = null;
    if (S.step && S.step.k === 'rest' && !still) { S.step = null; S.car = null; S.ball.x = 0.5; S.ball.y = 0.5; halfReset(S); S.queue = [{ k: 'reset', side: 'a', snap: 1, dur: 700 }, { k: 'ko', side: 'a', dur: 450 }]; }
    sim2d(S, M, now, FT.dt);
    // replay: guarda os últimos 5 s do desenho e, quando a comemoração acaba, repete o gol em câmera lenta (só a câmera de TV)
    { if (!this.rp || this.rp.key !== S.key) this.rp = { key: S.key, buf: [], last: 0, seen: null, play: null };
      const RP = this.rp;
      if (!RP.play && now - RP.last >= 33) { RP.last = now; const ps = {}; for (const id in S.ps) { const q = S.ps[id]; ps[id] = { x: q.x, y: q.y, vx: q.vx, vy: q.vy, ph: q.ph, face: q.face, bW: q.bW, bX: q.bX, bY: q.bY, hX: q.hX, hY: q.hY, hT: q.hT, tT: q.tT }; }
        RP.buf.push({ t: now, ps, ball: { x: S.ball.x, y: S.ball.y, z: S.ball.z }, car: S.car, dr: S.car && S.drb && S.drb.id === S.car && S.drb.qn != null && !(S.step && S.step.k === 'fly') ? { ...S.drb } : null, gp: S.gait && S.gait.id === S.car && now - S.gait.t < 150 ? S.gait.p : null /* v241: a passada e o toque, para o pé encontrar a bola também no replay */, dive: S.dive, netHit: S.netHit, step: S.step && S.step.shot ? { k: 'fly', shot: 1 } : null }); while (RP.buf.length && now - RP.buf[0].t > 5500) RP.buf.shift(); }
      if (S.cele && S.cele !== RP.seen && S.cele !== RP.done && S.cele.t0) RP.seen = S.cele; /* v198: cada comemoração vira um replay só (antes repetia em laço) */
      if (false && S.chance && S.chance !== RP.seenC) { /* replay só de gol (pedido do dono) */ RP.seenC = S.chance; if (!RP.seen && now - (RP.lastC || -1e9) > 40000) RP.seenCh = S.chance; } // lance de perigo (trave, defesaça): replay também, no máximo a cada 40 s
      if (RP.seenCh && !RP.seen && !RP.play && now >= RP.seenCh.until && now < RP.seenCh.until + 400 && this.cam === 'tv' && !S.pend.length && this.replayOn()) {
        const c0 = RP.seenCh.t0, fr = RP.buf.filter(f => f.t >= c0 - 1500 && f.t <= c0 + 500);
        if (fr.length > 8) { RP.play = { fr, t0: now, sp: 0.5, R: null }; RP.lastC = now; RP.lastKind = 'chance:' + RP.seenCh.kind; }
        RP.seenCh = null;
      } else if (RP.seenCh && now > RP.seenCh.until + 400) RP.seenCh = null;
            if (RP.seen && !RP.play && now >= RP.seen.until && now < RP.seen.until + 3000 && (this.cam === 'tv' || (this.cam === '3d' && this.p3)) && !S.pend.some(p => now - p.at > 25000) && this.replayOn()) { /* v196: janela de 3 s (antes 0,4 s: uma travadinha no 3D perdia o replay) e não desiste só porque já tem outro gol na fila */ /* v182: replay também no 3D, com 3 ângulos */
        const g0 = RP.seen.t0, fr = RP.buf.filter(f => f.t >= g0 - 2000 && f.t <= g0 + 350);
        if (fr.length >= 4) { /* v196c: aparelho lento grava poucos quadros (o replay interpola); antes exigia 9+ e o replay nunca saía */ RP.play = { fr, t0: rnow, sp: 0.7, R: null, n: 1 }; /* v196c: uma passada (~3,5 s); com 2 ângulos passava de 8 s e o jogo seguia escondido atrás */ /* v195: replay mais curto (2 ângulos no 3D, a 0,6x) — antes passava de 9 s parado depois do gol */ RP.lastKind = 'gol'; }
        RP.done = RP.seen; RP.seen = null;
      } else if (RP.seen && RP.seen.until && now > RP.seen.until + 3000) { RP.done = RP.seen; RP.seen = null; }
      if (RP.play && (rnow - RP.play.t0) * RP.play.sp > (RP.play.fr[RP.play.fr.length - 1].t - RP.play.fr[0].t) * (RP.play.n || 1)) { RP.play = null; if (RP.lastKind === 'gol') afterReplay(S); /* v227: volta do replay já na saída de bola */ } }
    // mapa de calor: onde a bola anda com cada time e por onde andam os seus jogadores (amostra a cada 0,4 s de bola rolando)
    if (!this.heat || this.heat.key !== S.key) this.heat = { key: S.key, t: 0, h: new Array(96).fill(0), a: new Array(96).fill(0), pl: {} };
    if (now - this.heat.t > 400 && S.step && S.step.k !== 'rest' && !(S.cele && now < S.cele.until)) {
      const HT = this.heat, cell = q => Math.min(7, Math.max(0, Math.floor(q.y * 8))) * 12 + Math.min(11, Math.max(0, Math.floor(q.x * 12)));
      HT.t = now; const cm = S.car && S.meta[S.car];
      if (cm) HT[cm.sd][cell(S.ball)]++;
      for (const o of Object.values(S.meta)) if (o.sd === M.side && !o.off && S.ps[o.id]) (HT.pl[o.id] = HT.pl[o.id] || new Array(96).fill(0))[cell(S.ps[o.id])]++;
    }
    const stp = still && !!S.step && S.step.k === 'rest'; // v238: o campo já parou de verdade (e não só o relógio do servidor)
    // o placar de cima só muda quando a bola entra no desenho
    const shown = shownScore(S, M), sc = shown.join('-');
    if (sc !== S.shownSc) {
      if (S.shownSc) { const [h0, a0] = S.shownSc.split('-').map(Number), mine = M.side === 'h' ? shown[0] - h0 : shown[1] - a0, theirs = M.side === 'h' ? shown[1] - a0 : shown[0] - h0;
        if (mine > 0) { play('crowd', 'gol'); play('fanfare'); this.flash('GOOOL!', true); } else if (theirs > 0) { play('crowd', 'vaia'); this.flash('Gol deles…', false); } }
      S.shownSc = sc; this.renderLive();
    }
    { const dm = doneMinute(S, M) + '|' + S.shM + '|' + (S.restKind || ''); if (dm !== S.dmSeen) { S.dmSeen = dm; this.renderLive(); } } /* v235 */
    if ((S.pkDone || 0) !== (S.pkSeen || 0)) { S.pkSeen = S.pkDone; const k = M.pk && M.pk.k[S.pkDone - 1]; if (k) { const meK = k.s === M.side; play('crowd', k.r === 'gol' ? (meK ? 'gol' : 'oh') : meK ? 'oh' : 'gol'); } this.renderLive(); }
    if (S.kickoff && S.kickoff !== S.koSeen) { S.koSeen = S.kickoff; play('whistle', 1); }
    // v169: BUG do apito sem parar — os dois apitos usavam a mesma marca (whSeen): com os dois ligados, um apagava a marca do outro e o apito tocava a cada quadro
    const wh = () => { if (!(S.whLast && now - S.whLast < 400)) play('whistle', 1); S.whLast = now; };
    if (S.whistleAt && now >= S.whistleAt && S.whSeenA !== S.whistleAt) { S.whSeenA = S.whistleAt; wh(); } // v150: apito antes da cobrança de falta/escanteio
    if (S.whistle && S.whistle !== S.whSeen) { S.whSeen = S.whistle; wh(); }
    if (S.label && S.label !== S.labSeen) { S.labSeen = S.label; if (['defesa', 'trave', 'reb', 'rebote', 'dois', 'espalma', 'pk_defesa', 'pk_trave'].includes(S.label.t) || (S.label.t === 'fora' && S.lastShot && S.lastShot.z !== 'longe')) play('crowd', 'oh'); }
    // torcida: canta quando o time da casa ataca, vaia o time da casa perdendo no fim
    { const c0 = S.car && S.meta[S.car], rt = now / 1000;
      if (!still && c0 && c0.sd === 'h' && c0.pos !== 'GOL' && S.ps[c0.id].x > 0.66 && rt - (S.cantoAt || -99) > 28) { S.cantoAt = rt; play('crowd', 'canto'); }
      const [h0, a0] = shownScore(S, M); if (!still && M.min >= 72 && h0 < a0 && rt - (S.vaiaAt || -99) > 40 && c0 && c0.sd === 'a') { S.vaiaAt = rt; play('crowd', 'vaia'); } }
    /* v200: burburinho da torcida — normal, silêncio antes do pênalti (explode depois com o grito de gol/uuuh), sobe nos acréscimos de jogo apertado */
    if ((S.susp || 0) > 0.45 && this.tab === 'live' && this.view2d && !document.hidden && !(this.rp && this.rp.play)) { const pr = S.penRun ? S.penRun.at - now : 0; if (now - (S.hbAt || 0) > (pr > 4200 ? 1050 : pr > 1500 ? 860 : 620)) { S.hbAt = now; play('heart'); } } /* v235 */
    if (rnow - (this._bedT || 0) > 400) { this._bedT = rnow;
      const [h1, a1] = shownScore(S, M), pen = (S.pkm || (S.setp && S.setp.type === 'pen' && now < S.setp.until) || (S.restart && S.restart.type === 'pen' && now < S.restart.until)) && !(S.step && S.step.shot), live = this.tab === 'live' && this.view2d && !document.hidden && this.st.phase === 'match' && !(this.rp && this.rp.play);
      const tense = M.min >= 85 && Math.abs(h1 - a1) <= 1, c1 = S.car && S.meta[S.car], box = c1 && (c1.sd === 'h' ? S.ps[c1.id].x > 0.78 : S.ps[c1.id].x < 0.22);
      const lvl = !live ? 0 : pen ? 0.006 : (tense ? 0.06 + 0.06 * Math.min(1, (M.min - 85) / 8) : 0.032) + (box ? 0.025 : 0);
      this.tense = live && tense && !pen; play('bed', lvl); }
    const is3 = this.cam === '3d';
    if (is3 && !this.p3 && !this.p3bad && !this.p3load) {
      this.p3load = 1; this.p3n = 0; try { localStorage.setItem('mdc_fut_3dtry', String(Date.now())); } catch { /* */ }
      const back = msg => { this.p3bad = 1; this.p3load = 0; if (this.cam === '3d') this.cam = 'tv'; if (this.p3) { try { this.p3.dispose(); } catch { /* */ } this.p3 = null; } this.app.toast(msg, true); this.render(); };
      import('./fut-3d.js?v=7').then(m => {
        if (this.cam !== '3d') { this.p3load = 0; return; }
        try { const p = new m.Pit3D(cv.parentElement, { lite, q: this.q3() }); p.onQuality = q => this.app.toast(`🧊 3D pesado: qualidade ${q === 'medio' ? 'Média' : 'Baixa'} (dá para trocar no ⚙️).`); p.onLost = () => back('🧊 O navegador parou o 3D: voltei para a câmera de TV.'); p.onSlow = () => { back('🧊 O 3D ficou pesado neste aparelho: voltei para a câmera de TV. Use o modo Leve ou a câmera de TV.'); }; this.p3 = p; this.p3load = 0; } catch (e) { back('🧊 O 3D não funciona neste aparelho: voltei para a câmera de TV.'); }
      }).catch(() => back('🧊 Não consegui carregar o 3D: voltei para a câmera de TV.'));
    }
    if (is3 && this.p3 && this.p3.canvas && this.p3.canvas.parentElement !== cv.parentElement) { /* v207: a tela ao vivo foi refeita (troca de aba, intervalo): o 3D ficava preso na caixa antiga e a tela aparecia vazia até trocar 2D/3D */
      const bx = cv.parentElement; bx.insertBefore(this.p3.canvas, bx.firstChild); this.p3.box = bx; this.p3.sz = ''; }
    if (!is3 && this.p3) { this.p3.dispose(); this.p3 = null; try { localStorage.setItem('mdc_fut_3dtry', '0'); } catch { /* */ } } // v169: saiu do 3D por vontade própria: não conta como travamento
    if (is3 && this.p3 && this.p3n >= 0 && (this.p3n || (this.p3n = Date.now())) && Date.now() - this.p3n > 6000) { this.p3n = -1; try { localStorage.setItem('mdc_fut_3dtry', '0'); } catch { /* */ } } // 3D rodou bem: pode abrir sozinho da próxima vez
    cv.style.background = is3 ? 'transparent' : ''; cv.style.position = is3 ? 'relative' : ''; cv.style.zIndex = is3 ? '1' : '';
    if (this.cam === 'tv' || is3) {
      // câmera de TV: perspectiva que segue a bola (fut-tv.js)
      const sd = n => this.club(n === 'h' ? M.h : M.a).short;
      cv.parentElement.classList.add('tv');
      const RP = this.rp && this.rp.key === S.key && this.rp.play && (!is3 || this.p3) ? this.rp.play : null; /* v198: BUG — a expressão devolvia o this.p3 (no 3D) ou true (na TV) e não o replay: erro a cada quadro = tela congelada no gol */
      if (RP) { // replay: o desenho de alguns segundos atrás, na metade da velocidade
        const fr = RP.fr, dur0 = Math.max(1, fr[fr.length - 1].t - fr[0].t), el = (rnow - RP.t0) * RP.sp, pass = Math.min((RP.n || 1) - 1, Math.floor(el / dur0)), rt = fr[0].t + (el - pass * dur0); let i = 0; while (i < fr.length - 2 && fr[i + 1].t <= rt) i++;
        const a = fr[i], b2 = fr[i + 1] || a, u = b2.t > a.t ? Math.min(1, Math.max(0, (rt - a.t) / (b2.t - a.t))) : 0, L = (p0, p1) => p0 + (p1 - p0) * u;
        if (!RP.R) { RP.R = Object.create(S); RP.R.label = null; RP.R.camX = fr[0].ball.x; RP.R.camZ = 0.8; RP.R._trail = []; RP.R._cbx = null; RP.R._cbv = 0; }
        const Rs = RP.R, ps = {}; for (const id in a.ps) { const p0 = a.ps[id], p1 = b2.ps[id] || p0; ps[id] = { x: L(p0.x, p1.x), y: L(p0.y, p1.y), vx: p0.vx, vy: p0.vy, ph: L(p0.ph || 0, p1.ph || 0), face: p0.face, bW: p0.bW, bX: p0.bX, bY: p0.bY, hX: p0.hX, hY: p0.hY, hT: p0.hT, tT: p0.tT }; }
        Object.assign(Rs, { ps, ball: { x: L(a.ball.x, b2.ball.x), y: L(a.ball.y, b2.ball.y), z: L(a.ball.z || 0, b2.ball.z || 0) }, car: a.car, dive: a.dive, netHit: a.netHit, step: a.step, cele: null, label: null, setp: null, pkm: null, flagUp: null, jump: null, down: null, slide: null });
        Rs.kick = null; Rs.trap = null; Rs.gest = null; Rs.calm = null;
        { const f = b2.dr && (!a.dr || u > 0.5) ? b2 : a, d = f.dr, mm = a.car === b2.car && a.gp != null && b2.gp != null && Math.abs(b2.gp - a.gp) < 1; Rs.drb = d ? { ...d, q: Math.min(Math.max(d.qa, d.qn), Math.max(d.qa, d.q + 2 * d.cad * (rt - f.t) / 1000)) } : null; Rs.gait = f.gp != null ? { id: f.car, p: mm ? L(a.gp, b2.gp) : f.gp } : null; Rs.dTouch = null; } /* v241 */
        if (is3) { g.clearRect(0, 0, W, Hh); const R3 = (M.min || 0) > 45 && this.st.phase !== 'half' ? this.mirrorS(Rs) : Rs; this.p3.render(R3, M, { W, H: Hh, dpr, now: rt, dt: rdt * RP.sp, KH, KA, lite, narrow: W < 520, q: this.q3(), ol: this.outOn(), mine: M.side || null, rp: { ang: pass % 3 }, std: Object.assign({}, this.club(M.h), { neutral: /final/i.test(M.stage || '') && !!M.cup }) }); } else
        drawTV(g, Rs, M, { min: S.shM != null ? S.shM : M.min, st: this._stS || M.st, fim: false, W, H: Hh, now: rt, dt, KH, KA, lum, lite, still: true, half: false, score: shown, pk: null, short: { h: sd('h'), a: sd('a') }, seed: this.st.season * 100 + this.st.round, mon: (() => { try { return roundDate(this.st.season, this.st.round, M.lg, M.cup).getMonth(); } catch (e) { return null; } })() });
        g.save(); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(W - 128, 10, 118, 30); g.fillStyle = '#ffd24a'; g.font = '800 15px Outfit, sans-serif'; g.textAlign = 'center'; g.fillText('⏪ REPLAY', W - 69, 31);
        g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '600 11px Outfit, sans-serif'; g.fillText('toque para pular', W - 69, 54); g.restore();
      } else { const SS3 = (M.min || 0) > 45 && this.st.phase !== 'half' ? this.mirrorS(S) : S; if (is3) g.clearRect(0, 0, W, Hh);
      drawTV(g, SS3, M, { min: S.shM != null ? S.shM : M.min, st: this._stS || M.st, fim: S.restKind === 'fim' || !!M.pk, hud3d: is3 && !!this.p3, W, H: Hh, now, dt, KH, KA, lum, lite, still: stp, half: stp && this.st.phase === 'half', score: shown, pk: M.pk ? this.pkShown(M).sc : null, short: { h: sd('h'), a: sd('a') }, seed: this.st.season * 100 + this.st.round, mon: (() => { try { return roundDate(this.st.season, this.st.round, M.lg, M.cup).getMonth(); } catch (e) { return null; } })() });
      if (is3 && this.p3) this.p3.render(SS3, M, { tense: !!this.tense, W, H: Hh, dpr, now, dt, KH, KA, lite, narrow: W < 520, q: this.q3(), ol: this.outOn(), mine: M.side || null, std: Object.assign({}, this.club(M.h), { neutral: /final/i.test(M.stage || '') && !!M.cup }) }); }
    } else {
      cv.parentElement.classList.remove('tv');
      const SM = (M.min || 0) > 45 && this.st.phase !== 'half' ? this.mirrorS(S) : S; // 2º tempo: os times trocam de lado também na câmera tática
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
      const R = Math.max(5, W / 78), B = SM.ball;
      // sombras e jogadores
      const list = Object.values(S.meta).sort((a, b) => SM.ps[a.id].y - SM.ps[b.id].y);
      for (const o of list) {
        const P = SM.ps[o.id], k = o.sd === 'h' ? KH : KA, x = X(P.x), y = Y(P.y);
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
      if (own && !stp) { const P = SM.ps[own.id]; g.font = '600 12px Outfit, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillText(own.n.split(' ').slice(-1)[0], X(P.x), Y(P.y) - R - 6); g.shadowBlur = 0; }
    }
    if (S.flash > now) { g.fillStyle = `rgba(255,240,180,${(S.flash - now) / 900 * 0.35})`; g.fillRect(0, 0, W, Hh); }
    if ((S.susp || 0) > 0.03) { const vg = g.createRadialGradient(W / 2, Hh * 0.52, Math.min(W, Hh) * 0.34, W / 2, Hh * 0.52, Math.max(W, Hh) * 0.66), al = 0.62 * S.susp; vg.addColorStop(0, 'rgba(4,8,14,0)'); vg.addColorStop(1, `rgba(4,8,14,${al.toFixed(3)})`); g.fillStyle = vg; g.fillRect(0, 0, W, Hh); } /* v235 */
    const lastEv = M.ev[M.ev.length - 1], ev = document.getElementById('fl-ev');
    const spT = S.setp && now < S.setp.until && !(S.step && S.step.shot) ? { pen: (() => { const tk = S.setp.taker && S.meta[S.setp.taker], nm = tk ? tk.n : '', pr = S.penRun && S.penRun.id === S.setp.taker ? S.penRun.at - now : 9999; return !nm || pr > 6600 ? '🎯 PÊNALTI!' : pr > 4600 ? '🎯 ' + nm + ' ajeita a bola na marca…' : pr > 1400 ? '🤫 Silêncio no estádio… ' + nm + ' respira fundo' : '🏃 ' + nm + ' parte para a bola…'; })() /* v235 */, falta: '⚠️ Falta perigosa', esc: '🚩 Escanteio' }[S.setp.type] : '';
    const lab = S.label && now < S.label.until ? S.label : null, shotT = ['gol', 'defesa', 'fora', 'trave', 'anul'];
    const restT = S.step && S.step.k === 'rest' ? (S.restKind === 'fim' ? (M.pk ? `🏁 ${M.pk.k[M.pk.k.length - 1].sc[0] > M.pk.k[M.pk.k.length - 1].sc[1] ? this.club(M.h).short : this.club(M.a).short} vence nos pênaltis (${Math.max(...M.pk.k[M.pk.k.length - 1].sc)} x ${Math.min(...M.pk.k[M.pk.k.length - 1].sc)})` : '🏁 Fim de jogo') : '⏸ Intervalo') : '';
    const pkS = this.pkShown(M), pkW = S.pkm && S.meta[S.pkm.tk] && S.penRun && S.penRun.id === S.pkm.tk && now < S.penRun.at ? (S.penRun.at - now > 1400 ? '🤫 ' + S.meta[S.pkm.tk].n + ' vai para a cobrança… ' : '🏃 ' + S.meta[S.pkm.tk].n + ' parte para a bola… ') + `(${pkS ? pkS.sc[0] : 0} x ${pkS ? pkS.sc[1] : 0})` : ''; /* v235 */ const pkT = pkW && M.done && !restT && (!lab || !/^pk_/.test(lab.t)) ? pkW : M.done && pkS && !lab && !restT ? `🎯 Pênaltis · ${this.club(M.h).short} ${pkS.sc[0]} x ${pkS.sc[1]} ${this.club(M.a).short}` : '';
    const txt = restT || spT || pkT || (lab ? { gol: (() => { const lg0 = (lab.key && M.ev.find(e => e.t === 'gol' && goalKey(e) === lab.key)) || M.ev.filter(e => e.t === 'gol').pop() || {}, odd = ((S.odd || {})[lg0.m + '|' + lg0.s + '|gol'] || {}).x, hw = !odd && lg0.tp && TPN[lg0.tp] && lg0.tp !== 'colocado' && lg0.tp !== 'cruzado' ? TPN[lg0.tp] : lab.head ? 'de cabeça' : ''; return lg0.ogl ? '😱 GOL CONTRA! ' + (lg0.n || lab.own || '') + ' desvia para a própria rede' : '⚽ GOOOL! ' + lab.n.replace(/ de cabeça$/, '') + (lg0.k === 'pen' ? ' · de pênalti' : hw ? ' · ' + hw : '') + (lg0.ss ? ' ⚡ saiu do banco!' : ''); })(), defesa: lab.head ? '🧤 Cabeceou e o goleiro pegou!' : '🧤 Que defesa!', trave: '🥅 Na trave!', fora: lab.head ? '💨 Cabeceou para fora' : '💨 Pra fora', anul: '📺 VAR: gol anulado!', lat: '↔️ Lateral', tm: '🥅 Tiro de meta', esc: '🚩 Escanteio', desv: '↪️ Desviou! Escanteio', esp: '🧤 Espalmou para escanteio', cort: '🛡️ Cortou para escanteio', afast: '🛡️ A zaga afasta', reb: '🧤 Defendeu… e a sobra!', drible: '⚡ ' + lab.n + ' passa pelo marcador', carrinho: '🦵 Carrinho de ' + lab.n, choque: '💥 Choque! Os dois vão ao chão', corpo: '💪 ' + lab.n + ' ganha no corpo', encara: '🎯 ' + lab.n + ' encara o marcador', gkout: '🧤 ' + lab.n + ' sai da área e corta', rebote: '🔁 Rebote! Todo mundo na bola', ch_bomba: '💣 Bomba de ' + lab.n, pt_primeira: '⚡ Toque de primeira: ' + lab.n, palma: '🧤 ' + lab.n + ' defende de palma!', pt_pefraco: '🦶 ' + lab.n + ' arrisca com o pé fraco', pt_trivela: '🦶 Passe de trivela: ' + lab.n, pt_letra: '✨ Passe de letra: ' + lab.n, rebote_at: '🔁 ' + lab.n + ' chega primeiro no rebote!', gk_mao: '🧤 ' + lab.n + ' repõe rápido com a mão', cera: '⏳ ' + lab.n + ' demora para repor', vant: '⚖️ Vantagem! Segue o jogo', cartaodepois: (lab.n || ''), ultra: '🏃 ' + lab.n + ' passa por fora', recuo: '↩️ ' + lab.n + ' recua para o goleiro', lanc: '🚀 Lançamento de ' + lab.n, pivo: '🧱 ' + lab.n + ' faz o pivô', virada: '↔️ Virada de jogo de ' + lab.n, recicla: '🔁 ' + lab.n + ' recua e recomeça a jogada', tenta: '⚡ ' + lab.n + ' tenta o drible na área', tabela: '🔁 Tabela de ' + lab.n, ck_1pau: '🚩 Escanteio no 1º pau', ck_2pau: '🚩 Escanteio no 2º pau', ck_area: '🚩 Escanteio na marca do pênalti', ck_curto: '🚩 Escanteio curto', fk_cruz: '🦶 Falta cruzada na área', fk_longe: '🦶 Falta de longe: bola levantada na área', trap: '🪤 Armadilha na lateral!', ajeita: '🦶 ' + lab.n + ' ajeita a bola…', seg: '🔁 Segunda bola: ' + lab.n + ' fica com a sobra', trap_err: '⚠️ ' + lab.n + ' não subiu com a linha!', tat: '🟨 Falta tática: ' + lab.n + ' para o contra-ataque', crowd: '🔊 A torcida empurra o time da casa!', tm_curto: '🧤 Saída curta com os zagueiros', soco: '👊 ' + lab.n + ' soca para longe', c3v2: '⚡ Contra-ataque ' + lab.n + '!', segura: '🛡️ ' + lab.n + ' segura o contra-ataque', dom_or: '🎯 Domínio orientado de ' + lab.n, ombro: '💪 Disputa de ombro: ' + lab.n, skill_elastico: '🪄 Elástico de ' + lab.n + '!', skill_caneta: '🪄 Caneta de ' + lab.n + '!', skill_pedalada: '🪄 Pedalada de ' + lab.n, skill_chapeu: '🪄 Chapéu de ' + lab.n + '!', skill_corte: '🪄 ' + lab.n + ' corta para dentro', xr: '📐 Cruzamento na medida de ' + lab.n, fkesp: '🎯 ' + lab.n + ', especialista na bola parada', piv_seg: '🧱 ' + lab.n + ' segura de costas e escora', ssub: '⚡ ' + lab.n + ' saiu do banco e decidiu!', ind: '⚡ Jogada individual de ' + lab.n, roub: '🔥 Roubou na pressão: ' + lab.n, erro: '😱 Erro na saída! ' + lab.n + ' rouba', zsai: '🧱 ' + lab.n + ' sai jogando', fundo: '🏃 ' + lab.n + ' vai à linha de fundo', enf: '🎯 Enfiada de ' + lab.n, erra: '❌ Passe errado de ' + lab.n, gk_thr: '🧤 ' + lab.n + ' sai e fica com a bola', pen_m: '🎯 PÊNALTI! ' + (lab.n ? lab.n + ' derruba na área' : ''), var_pen: '📺 VAR em ação… foi pênalti?', ch_nut: '😮 ' + lab.n + ' bate por baixo do goleiro', ch_efeito: '🌀 Chute com efeito de ' + lab.n, bloq: '🛡️ Bloqueado por ' + lab.n, encaixa: '🧤 ' + lab.n + ' encaixa', abafa: '🧤 ' + lab.n + ' sai nos pés e abafa', pa_one: '⚡ ' + lab.n + ' toca de primeira', x_alto: '🎯 Cruzamento alto na segunda trave', x_meia: '🎯 Cruzamento à meia altura', x_rast: '🎯 Cruzamento rasteiro', x_tras: '↩️ ' + lab.n + ' cruza para trás', solta: '💨 ' + lab.n + ' erra o domínio', protege: '🛡️ ' + lab.n + ' protege a bola', ch_colocado: '🎯 ' + lab.n + ' bate colocado', ch_cavadinha: '🥄 Cavadinha de ' + lab.n, ch_primeira: '⚡ ' + lab.n + ' bate de primeira', inter: '✂️ ' + lab.n + ' corta o passe', imp: '🚩 Impedimento!', falta: '⚠️ Falta', gkc: '🧤 O goleiro sai e segura', dois: '🧤 Defende em dois tempos', sobra: '🔁 Bola viva na área', espalma: '🧤 Espalmou! A zaga afasta', card_y: '🟨 Falta e amarelo: ' + lab.n, rede_lat: '😮 Na rede, pelo lado de fora!', lesao: '🩹 ' + lab.n + ' fica no chão: lesão', card_r: '🟥 Falta e vermelho: ' + lab.n, pk_gol: '⚽ ' + lab.n + ' converte!', pk_defesa: '🧤 DEFENDEU! ' + lab.n + ' para no goleiro', pk_fora: '💨 ' + lab.n + ' manda para fora!', pk_trave: '🥅 ' + lab.n + ' acerta a trave!' }[lab.t] || '' : '') || (lastEv && M.min - lastEv.m <= 1 && lastEv.t !== 'lance' && !shotT.includes(lastEv.t) ? ({ gol: '⚽ GOOOL! ' + lastEv.n, defesa: '🧤 Que defesa!', trave: '🥅 Na trave!', fora: '💨 Pra fora', amar: '🟨 ' + lastEv.n, verm: '🟥 ' + lastEv.n, lesao: '🩹 ' + lastEv.n, sub: '🔄 ' + lastEv.n }[lastEv.t] || '') : !stp ? '' : this.st.phase === 'half' ? '⏸ Intervalo' : M.done ? 'Fim de jogo' : '');
    if (ev && ev.textContent !== txt) { ev.textContent = txt; ev.classList.toggle('show', !!txt); ev.classList.toggle('goal', !!lab && lab.t === 'gol'); }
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
    if ((el = d('[data-hs]'))) { const r = await this.send('sub', { out: el.dataset.hs, in: el.dataset.hi }); if (!r.error) { play('pop'); this.app.toast('Substituição feita.'); } return; }
    if ((el = d('[data-bf]'))) { this.bidFee = Math.max(100000, (this.bidFee || 0) + Number(el.dataset.bf)); const v = document.getElementById('fbid-v'); if (v) v.textContent = eur(this.bidFee); play('click'); return; }
    if ((el = d('[data-tab]'))) { this.tab = el.dataset.tab; this.sel = null; this.closeModal(); play('click'); this.render(); $('#fut-body').scrollTop = 0; return; }
    if ((el = d('[data-pick]'))) { const r = await this.send('pick', { club: el.dataset.pick }); if (!r.error) { play('fanfare'); const ph = this.st && this.st.phase; this.tab = ph === 'match' || ph === 'half' ? 'live' : 'club'; /* v225: assumiu com a bola rolando: fica no jogo */ this.flash('Novo técnico!', true); } return; }
    if ((el = d('[data-bid]'))) { this.bid(el.dataset.bid, Number(el.dataset.ask)); return; }
    if ((el = d('[data-club]'))) { this.clubModal(el.dataset.club); return; }
    if ((el = d('[data-offer]'))) { const acc = el.dataset.acc === '1'; if (acc && !sure('Vender o jogador por esse valor?')) return; this.send('offer', { id: el.dataset.offer, accept: acc }); return; }
    if ((el = d('[data-cancel]'))) { this.send('cancel', { id: el.dataset.cancel }); return; }
    if ((el = d('[data-form]'))) { this.send('tactic', { form: el.dataset.form }); return; }
    if ((el = d('[data-style]'))) { this.send('tactic', { style: el.dataset.style }); return; }
    if ((el = d('[data-ins]'))) { const [k, v] = el.dataset.ins.split(':'); this.send('tactic', { [k]: v }); return; }
    if ((el = d('[data-cupk]'))) { this.cupK = el.dataset.cupk; this.render(); return; }
    if ((el = d('[data-logo]'))) { this.logoClub = el.dataset.logo; const f = document.getElementById('flg-file'); if (f) { f.value = ''; f.click(); } return; }
    if ((el = d('[data-bgdel]'))) { const r = await this.app.emit('fut:bg', { id: el.dataset.bgdel, del: true }); if (r.error) this.app.toast(r.error, true); else setTimeout(() => this.logosModal(), 300); return; }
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
    if ((el = d('[data-tsub]'))) { this.tsub = el.dataset.tsub; if (el.dataset.tsub === 'aw') { delete this.extra['aw' + (this.awS || 'live')]; } this.render(); return; }
    if ((el = d('[data-aws]'))) { this.awS = el.dataset.aws ? Number(el.dataset.aws) : null; this.render(); return; }
    if ((el = d('[data-calm]'))) { this.calM = Number(el.dataset.calm); play('click'); this.render(); return; }
    if ((el = d('[data-calr]'))) { this.calR = Number(el.dataset.calr); this.render(); return; }
    if ((el = d('[data-tk]'))) { this.send('ticket', { v: s.club.ticket + Number(el.dataset.tk) }); return; }
    if ((el = d('[data-msort]'))) { this.mkt.sort = el.dataset.msort; this.search(); return; }
    if ((el = d('[data-mpos]'))) { this.mkt.pos = el.dataset.mpos; this.mkt.pp = ''; this.search(); return; }
    if ((el = d('[data-mpp]'))) { this.mkt.pp = el.dataset.mpp; this.search(); return; }
    if ((el = d('[data-mlg]'))) { this.mkt.lg = el.dataset.mlg; this.search(); return; }
    if ((el = d('[data-v2d]'))) { this.view2d = el.dataset.v2d === '1'; this.render(); return; }
    if ((el = d('[data-a=optog]'))) { this.optOpen = !this.optOpen; this.render(); return; }
    if (this.optOpen && !(e.target.closest && e.target.closest('.fl-optwrap'))) { this.optOpen = false; this.render(); }
    if ((el = d('[data-a=bgopts]'))) { play('click'); this.bgModal(); return; }
    if ((el = d('[data-bgm]'))) { const P = this.bgPrefs(); P.mode = el.dataset.bgm; if (P.mode === 'custom' && this.st.club) { const k = kitOf(this.st.club.id); if (P.c1 === '#1d5b3a') { P.c1 = k[0]; P.c2 = k[1]; } } this.saveBg(); play('click'); this.bgModal(); return; }
    if ((el = d('[data-bgp]'))) { this.bgPrefs().pat = el.dataset.bgp; this.saveBg(); play('click'); this.bgModal(); return; }
    if (e.target.closest && e.target.closest('#fl-cv') && this.rp && this.rp.play) { this.rp.play = null; return; } // pula o replay
    if ((el = d('[data-a=replay]'))) { this._rpo = !this.replayOn(); try { localStorage.setItem('mdc_fut_replay', this._rpo ? '1' : '0'); } catch { /* */ } play('click'); this.app.toast(this._rpo ? '⏪ Replay dos gols ligado' : 'Replay dos gols desligado'); const t = document.getElementById('fl-tog'); if (t) t._h = null; this.renderLive(); return; }
    if ((el = d('[data-a=outl]'))) { this._olo = !this.outOn(); try { localStorage.setItem('mdc_fut_outl', this._olo ? '1' : '0'); } catch { /* */ } play('click'); this.app.toast(this._olo ? '🖊️ Contorno dos jogadores ligado' : 'Contorno dos jogadores desligado'); const t = document.getElementById('fl-tog'); if (t) t._h = null; this.renderLive(); return; } /* v242 */
    if ((el = d('[data-a=fps]'))) { this._fps = !this.fpsOn(); this.fp = null; try { localStorage.setItem('mdc_fut_fps', this._fps ? '1' : '0'); } catch { /* */ } play('click'); this.app.toast(this._fps ? '📈 Medidor ligado: média de 50 ou mais é liso; abaixo de 30, baixe a Qualidade 3D.' : '📈 Medidor de FPS desligado.'); const t = document.getElementById('fl-tog'); if (t) t._h = null; this.renderLive(); return; }
    if ((el = d('[data-a=gfx]'))) { const o = ['auto', 'normal', 'leve'], v = o[(o.indexOf(this.gfx()) + 1) % 3]; this._gfx = v; if (this.fq) this.fq.lite = false; try { localStorage.setItem('mdc_fut_gfx', v); } catch { /* */ } play('click'); this.app.toast(v === 'auto' ? '🎚️ Qualidade automática (fica leve sozinha se o aparelho pesar)' : v === 'leve' ? '🎚️ Modo leve: menos torcida e menos efeitos, mais liso no celular' : '🎚️ Qualidade normal'); const t = document.getElementById('fl-tog'); if (t) t._h = null; this.renderLive(); return; }
    if ((el = d('[data-a=ltab]'))) { this.ltOpen = this.ltOpen === false; this.renderLive(); return; }
    if ((el = d('[data-a=trans]'))) { this._trans = this.trans() === 'realista' ? 'rapida' : 'realista'; try { localStorage.setItem('mdc_fut_trans', this._trans); } catch { /* */ } if (this.pit) this.pit.trans = this._trans; play('click'); this.app.toast(this._trans === 'realista' ? '⚙️ Transição realista: a troca de posse leva mais tempo (melhor nas velocidades mais lentas).' : '⚙️ Transição rápida.'); const t = document.getElementById('fl-tog'); if (t) t._h = null; this.renderLive(); return; }
    if ((el = d('[data-a=livestats]'))) { this.lsOpen = !this.lsOpen; play('click'); this.renderLive(); return; }
    if ((el = d('[data-lgpin]'))) { const SP = this.sidePrefs(), lg = el.dataset.lgpin; SP.pin = SP.pin === lg ? null : lg; SP.hide = SP.hide.filter(x => x !== lg); play('click'); if (SP.pin) this.app.toast(`📌 ${LG[lg].name} ao lado da partida.`); this.saveSide(); return; }
    if ((el = d('[data-lghide]'))) { const SP = this.sidePrefs(), lg = el.dataset.lghide, isShut = !!el.closest('.shut');
      if (isShut) { SP.hide = SP.hide.filter(x => x !== lg); if (!SP.open.includes(lg)) SP.open.push(lg); } else { SP.open = SP.open.filter(x => x !== lg); if (!SP.hide.includes(lg)) SP.hide.push(lg); }
      play('click'); this.saveSide(); return; }
    if ((el = d('[data-cam]'))) { this.cam = el.dataset.cam; this.p3bad = 0; try { localStorage.setItem('mdc_fut_cam', this.cam); localStorage.setItem('mdc_fut_3dtry', '0'); } catch { /* */ } if (this.pit) this.pit.camX = null; play('click'); this.render(); return; }
    if ((el = d('[data-q3]'))) { this._q3 = el.dataset.q3; try { localStorage.setItem('mdc_fut_3dq', this._q3); } catch { /* */ } if (this.p3) this.p3.autoDown = 0; this.renderLive(); return; }
    if ((el = d('[data-msw]'))) { if (performance.now() - (this.dragged || 0) < 300) return; const me = { id: el.dataset.msw, bench: !!el.dataset.mb }; const a = this.msel; if (!a) { this.msel = me; this.renderLive(); } else if (a.id === me.id) { this.msel = null; this.renderLive(); } else this.mAct(a, me); return; }
    if ((el = d('[data-mpress]'))) { this.send('tactic', { press: el.dataset.mpress === '1' }); return; }
    if ((el = d('[data-sout]'))) { this.subOut = this.subOut === el.dataset.sout ? null : el.dataset.sout; this.renderLive(); return; }
    if ((el = d('[data-sin]'))) { this.subIn = this.subIn === el.dataset.sin ? null : el.dataset.sin; this.renderLive(); return; }
    if ((el = d('[data-sw]'))) {
      const id = el.dataset.sw;
      if (!this.sel && el.classList.contains('ftk') && el.dataset.k != null) { this.fnModal(Number(el.dataset.k)); return; } // jogador do campo: abre as funções dele
      if (id === '+bench') { if (this.sel) { const a = this.sel; this.sel = null; this.toBench(a); } else this.app.toast('Toque primeiro num jogador de fora da lista.'); return; }
      if (!this.sel) { this.sel = id; this.render(); return; }
      if (this.sel === id) { this.sel = null; this.render(); return; }
      const a = this.sel; this.sel = null; this.send('swap', { a, b: id }); this.render(); return;
    }
    if ((el = d('[data-fsug]'))) { const a = el.dataset.fout, b = el.dataset.fsug; this.closeModal ? this.closeModal() : document.querySelector('[data-close]') && document.querySelector('[data-close]').click(); this.sel = null; let r = await this.send('swap', { a, b }); if (r && r.error && this.st.mine && !this.st.mine.done) r = await this.send('sub', { out: a, in: b }); /* durante o jogo vira substituição */ if (r && r.error) this.app.toast(r.error, true); else { play('pop'); if (this.st.mine && !this.st.mine.done) this.app.toast('Substituição feita.'); } this.render(); return; } /* v211 */
    if ((el = d('[data-fnk]'))) { const [k, r] = el.dataset.fnk.split(':'); await this.send('fn', { k: Number(k), r }); setTimeout(() => this.fnModal(Number(k)), 250); return; }
    if ((el = d('[data-crt]'))) { this.campModal(Number(el.dataset.crt)); return; }
    if ((el = d('[data-pl]'))) { this.playerModal(el.dataset.pl); return; }
    if ((el = d('[data-ytf]'))) { const [id, f] = el.dataset.ytf.split(':'); this.ytSend(id, { f }); return; }
    if ((el = d('[data-yti]'))) { const [id, i] = el.dataset.yti.split(':'); this.ytSend(id, { i: Number(i) }); return; }
    if ((el = d('[data-ytto]'))) { const [id, to] = el.dataset.ytto.split(':'); this.ytSend(id, { to }); return; }
    if ((el = d('tr[data-p]'))) { this.playerModal(el.dataset.p); return; }
    if ((el = d('.tsl [data-p]'))) { this.anyPlayer(el.dataset.p); return; } // v196: destaques clicáveis (perfil e proposta)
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
      if (a === 'renewgo') { const r = await this.send('renew', { pid, years: Number(v) }); if (!r.error) { play('win'); this.closeModal(); this.app.toast('✍️ Contrato renovado!'); } else { const box = document.getElementById('frn-msg'); if (box) box.innerHTML = `<div class="fcnt bad">${esc(r.error)}</div>`; } return; }
      if (a === 'loan') { if (sure('Emprestar até o fim da temporada para um clube menor? Ele joga mais e volta melhor.')) { const r = await this.send('loan', { pid }); if (!r.error) this.closeModal(); } return; }
      if (a === 'summary') { this.summaryModal(); return; }
      if (a === 'jobyes') { if (sure('Aceitar e trocar de clube? O seu clube atual fica com o computador.')) { const r = await this.send('job', { club: v }); if (!r.error) { play('win'); this.app.toast('🤝 Novo clube!'); } } return; } // v168
      if (a === 'jobno') { this.send('jobno', { club: v }); return; }
      if (a === 'trip') { const r = await this.send('trip', { reg: v }); if (!r.error) play('chip'); return; }
      if (a === 'skiprest') { this.send('skipRest'); return; } // v240
      if (a === 'pressskip') { this.send('pressSkip'); return; }
      if (a === 'logos') { this.bulk = null; this.logosModal(); return; }
      if (a === 'bulkdir' || a === 'bulkfiles') { this.bulkPick(a === 'bulkdir'); return; }
      if (a === 'bulkkeep') { if (this.bulk) { this.bulk.keep = v === '1'; this.bulkModal(); } return; }
      if (a === 'bulkgo') { this.bulkSave(); return; }
      if (a === 'logonames') { this.logoNames(false); return; }
      if (a === 'logomissdl') { this.logoNames(true); return; }
      if (a === 'logomiss') { this.logoMiss = v === '1'; this.logosModal(); return; }
      if (a === 'cropgo') { if (!this.cropOut) return; const r = await this.app.emit('fut:logo', { club: this.logoClub, url: this.cropOut }); if (r.error) this.app.toast(r.error, true); else { play('win'); this.app.toast('Escudo salvo para todos!'); setTimeout(() => this.logosModal(), 400); } return; }
      if (a === 'bkmenu') { this.backupModal(); return; }
      if (a === 'bkdl') { const r = await this.app.emit('fut:exptok', { id: s.career }); if (r.error) return this.app.toast(r.error, true); const l = document.createElement('a'); l.href = '/futexport/' + r.tok; l.download = ''; document.body.appendChild(l); l.click(); l.remove(); this.app.toast('Baixando o backup…'); return; }
      if (a === 'bkup') { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return; if (!sure('Restaurar a carreira a partir deste arquivo? O progresso atual será substituído e todos voltam para o lobby.')) return;
        const r = await this.app.emit('fut:imptok', { id: s.career }); if (r.error) return this.app.toast(r.error, true);
        const up = await fetch('/futimport/' + r.tok, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: await f.text() }); if (!up.ok) return this.app.toast('Arquivo recusado: ' + (await up.text()), true);
        const ap = await this.app.emit('fut:impapply', { tok: r.tok }); if (ap.error) return this.app.toast(ap.error, true); this.app.toast(`Carreira restaurada: temporada ${ap.season}, rodada ${ap.round + 1}.`); }; inp.click(); return; }
      if (a === 'bkrest') { if (!sure('Restaurar este backup? O progresso atual será substituído e todos voltam para o lobby.')) return; const r = await this.app.emit('fut:restore', { id: s.career, slot: +e.target.closest('[data-slot]').dataset.slot }); if (r.error) this.app.toast(r.error, true); else this.app.toast(`Backup restaurado: temporada ${r.season}, rodada ${r.round + 1}.`); return; }
      if (a === 'tut') { this.tutorial(0); return; }
      if (a === 'halfclose') { this.halfOpen = false; this.render(); return; }
      if (a === 'halfopen') { this.halfOpen = true; this.render(); return; }
      if (a === 'subs2') { this.halfOpen = false; this.subOpen = true; this.subOut = this.subIn = null; this.render(); return; }
      if (a === 'delcareer') {
        if (!sure(`Excluir a carreira "${s.name}" para sempre? Todos voltam para o lobby e o save é apagado (não dá para desfazer).`)) return;
        const r = await this.app.emit('fut:del', { id: s.career }); if (r.error) this.app.toast(r.error, true); else this.app.toast('Carreira excluída 🗑️'); return;
      }
      if (a === 'more') { const r = await this.send('more'); if (!r.error) this.app.toast('+2 minutos de escritório para todo mundo.'); return; }
      if (a === 'skip') { if (sure(s.office === 0 ? 'Começar a rodada agora, sem esperar todo mundo apertar Pronto?' : 'Começar a rodada agora, sem esperar o tempo do escritório?')) this.send('skip'); return; }
      if (a === 'office') { this.send('speed', { office: Number(v) }); return; }
      if (a === 'speedv') { this.send('speed', { v }); return; }
      if (a === 'oppgo') { this.tab = 'tactic'; this.grpOpen['t-opp'] = true; this.render(); setTimeout(() => { const e2 = document.querySelector('.fop'); if (e2) e2.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 400); return; }
      if (a === 'oppapply') { const R = this.extra.opp; if (R && R.sug) { await this.send('tactic', { ...R.sug }); this.app.toast('Sugestão aplicada ✅'); } return; }
      if (a === 'fnswap') { this.closeModal(); this.sel = v; this.render(); return; }
      if (a === 'budmove') { const [dir, amt] = v.split(':'); this.send('budmove', { dir, amt: Number(amt) }); return; }
      if (a === 'swcancel') { this.sel = null; this.render(); return; }
      if (a === 'press') { this.send('tactic', { press: !s.club.tactic.press }); return; }
      if (a === 'tacreset') { this.send('tactic', { reset: 1 }); return; }
      if (a === 'fnauto') { this.send('fnauto', {}); return; }
      if (a === 'setnum') { const v = Number(($('#fnum-v') || {}).value); this.send('num', { pid: el.dataset.p, num: v }); this.closeModal(); return; }
      if (a === 'autosub') { this.send('tactic', { autoSub: !s.club.autoSub }); return; }
      if (a === 'auto') { this.send('auto'); return; }
      if (a === 'search') { const qi = $('#fm-q'); if (qi) this.mkt.q = qi.value; this.search(); return; }
      if (a === 'lvopt') { this.optOpen = !this.optOpen; play('click'); this.renderLive(); return; }
      if (a === 'mlist') { this.mkt.list = !this.mkt.list; this.search(); return; }
      if (a === 'mclear') { Object.assign(this.mkt, { pos: '', pp: '', lg: '', max: 0, age: 99, list: false }); this.search(); return; }
      if (a === 'reload') { this.extra = {}; this.render(); return; }
      if (a === 'subs') { this.subOpen = !this.subOpen; this.subOut = this.subIn = null; this.msel = null; this.render(); return; }
      if (a === 'mcancel') { this.msel = null; this.renderLive(); return; }
      if (a === 'subgo') { if (!this.subOut || !this.subIn) return; const r = await this.send('sub', { out: this.subOut, in: this.subIn }); if (!r.error) { play('pop'); this.app.toast('Substituição feita.'); this.subOut = this.subIn = null; } this.renderLive(); return; }
      if (a === 'ytmodal') { this.ytModal(pid); return; }
      if (a === 'ysess') { const r = await this.send('ysess', { pid }); if (r && r.res) this.ytResult(r.res); return; }
      if (a === 'tryout') { const r = await this.send('tryout', { lvl: v }); if (!r.error) play('chip'); return; }
      if (a === 'ysign') { const r = await this.send('ysign', { k: Number(v) }); if (!r.error) play('win'); return; }
      if (a === 'promote') { const r = await this.send('promote', { pid }); if (!r.error) { play('win'); this.closeModal(); } return; }
      if (a === 'release') { if (sure('Dispensar esse garoto da base?')) { await this.send('release', { pid }); this.closeModal(); } return; }
      if (a === 'demote') { await this.send('demote', { pid }); this.closeModal(); return; }
      if (a === 'list') { await this.send('list', { pid }); this.closeModal(); return; }
      if (a === 'sell') { if (sure(`Vender agora por ${eur(Number(el.dataset.fee))} para um clube do computador?`)) { const r = await this.send('sell', { pid }); if (!r.error) { play('chip'); this.closeModal(); } } return; }
      if (a === 'build') { if (sure(`Ampliar o estádio em ${Number(v).toLocaleString('pt-BR')} lugares?`)) this.send('build', { seats: Number(v) }); return; }
      if (a === 'upgrade') { this.send('upgrade', { what: v }); return; }
      if (a === 'quit') { if (sure(`Largar ${OA(s.club.id)} ${s.club.name}? O clube volta para o computador e você pode escolher outro.`)) this.send('quit'); return; }
    }
  }

  onChange(e) {
    if (e.target.id === 'fbg-c1' || e.target.id === 'fbg-c2' || e.target.id === 'fbg-crest') { const P = this.bgPrefs(); if (e.target.id === 'fbg-crest') P.crest = e.target.checked; else P[e.target.id.slice(4)] = e.target.value; this.saveBg(); return; }
    if (e.target.dataset && e.target.dataset.pi) { this.send('pi', { pid: e.target.dataset.pi, v: e.target.value }); return; }
    if (e.target.dataset && e.target.dataset.fn != null) { this.send('fn', { k: Number(e.target.dataset.fn), r: e.target.value }); return; }
    if (e.target.dataset && e.target.dataset.yta) { if (e.target.value) this.ytSend(e.target.dataset.yta, { a: e.target.value }); return; }
    if (e.target.dataset && e.target.dataset.ytm) { this.ytSend(e.target.dataset.ytm, { m: e.target.value || null }); return; }
    if (e.target.dataset && e.target.dataset.role) { this.send('role', { r: e.target.dataset.role, pid: e.target.value || null }); return; }
    if (e.target.id === 'flg-file' && e.target.files && e.target.files[0]) {
      const f = e.target.files[0], rd = new FileReader();
      rd.onload = () => { const img = new Image(); img.onload = () => { let src = img; if (!img.naturalWidth) { src = document.createElement('canvas'); src.width = src.height = 512; src.getContext('2d').drawImage(img, 0, 0, 512, 512); } this.cropper(src); }; img.onerror = () => this.app.toast('Não consegui abrir essa imagem.', true); img.src = rd.result; };
      rd.readAsDataURL(f); return;
    }
    if ((e.target.id === 'flg-many' || e.target.id === 'flg-dir') && e.target.files && e.target.files.length) { this.bulkLoad([...e.target.files]); return; }
    if (e.target.dataset && e.target.dataset.bulkc != null && this.bulk) { const it = this.bulk.items[Number(e.target.dataset.bulkc)]; if (it) { it.club = e.target.value || null; it.dup = null; } this.bulkModal(); return; }
    if (e.target.id === 'fm-max') { this.mkt.max = Number(e.target.value); this.search(); }
    if (e.target.id === 't-lg') { this.lg = e.target.value; this.render(); return; }
    if (e.target.id === 'fl-sty') { this.send('tactic', { style: e.target.value }); return; }
    if (e.target.id === 'cup-k') { this.cupK = e.target.value; this.render(); return; }
    if (e.target.id === 'ft-form' || e.target.id === 'fsp-form') { this.send('tactic', { form: e.target.value }); return; }
    if (e.target.id === 'fm-pos') { const [g, x] = e.target.value.split(':'); this.mkt.pos = g || ''; this.mkt.pp = x || ''; this.search(); }
    if (e.target.id === 'fm-lg') { this.mkt.lg = e.target.value; this.search(); }
    if (e.target.id === 'fm-sort') { this.mkt.sort = e.target.value; this.search(); }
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
    if (bad.length) out.push(['🚑', `${bad.map(p => `${natF(p)}<b>${esc(p.n)}</b> ${p.inj ? 'machucado' : 'suspenso'}`).join(', ')} no time titular`, 'auto', 'Escalar o melhor time']);
    const tired = xi.filter(p => p.fit < 75 && !p.inj);
    if (tired.length >= 2) out.push(['🥵', `${tired.length} titulares cansados (${tired.slice(0, 3).map(p => esc(p.n.split(' ').slice(-1)[0]) + ' ' + p.fit + '%').join(', ')})`, 'auto', 'Escalar descansados']);
    else if (tired.length === 1) out.push(['🥵', `<b>${esc(tired[0].n)}</b> está cansado (${tired[0].fit}%)`, 'tab:tactic', 'Ver tática']);
    const offers = s.offers.filter(o => !o.mine);
    if (offers.length) out.push(['📨', `${offers.length} proposta${offers.length > 1 ? 's' : ''} esperando a sua resposta`, 'tab:board', 'Responder']);
    for (const p of c.squad.filter(x => x.wo)) out.push(['😤', `${natF(p)}<b>${esc(p.n)}</b> quer sair (moral ${p.mor})`, 'p:' + p.id, 'Conversar']);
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
    const m = c.sum, nx = s.round < s.rounds && c.cal[s.round] && c.cal[s.round][0] !== '-' ? c.cal[s.round] : null, tab = s.tables[c.lg];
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

  // v145: qualidade do 3D (Alta no PC, Média em tela pequena), salva no aparelho
  q3() { if (this._q3) return this._q3; let v = null; try { v = localStorage.getItem('mdc_fut_3dq'); } catch { /* */ } return (this._q3 = ['baixo', 'medio', 'alto'].includes(v) ? v : (window.innerWidth >= 1000 ? 'alto' : 'medio')); }

  // titular do seu time na mesma posição (para o radar do cartão do jogador)
  cmpFor(p) {
    const c = this.st && this.st.club; if (!c || !p) return null;
    const pp = p.pp || p.pos, xi = c.xi.map(id => c.squad.find(x => x.id === id)).filter(Boolean);
    return xi.find(x => x.id !== p.id && (x.pp || x.pos) === pp) || xi.find(x => x.id !== p.id && x.pos === p.pos) || null;
  }

  // v138: 16 atributos em 4 blocos (★ = os que a posição dele mais usa); com cmp mostra a diferença para o seu jogador
  a16HTML(p, cmp) {
    if (!p || !p.at) return '';
    const v = a16(p), w = cmp && cmp.at ? a16(cmp) : null, key = KEY_BY_POS[p.pp || p.pos] || [], gk = p.pos === 'GOL' || (cmp && cmp.pos === 'GOL');
    const col = x => (x >= 85 ? '#ffd76a' : x >= 75 ? '#4fd18b' : x >= 62 ? '#a8dc7a' : x >= 48 ? '#d7d98b' : x >= 35 ? '#e8a96a' : '#e07a6a');
    const ST = stars(p, v), stR = n => `<i class="fstr">${'★'.repeat(n)}<em>${'★'.repeat(5 - n)}</em></i>`; // v168: estrelas estilo EA FC
    return `<div class="fstars"><span title="Dribles e fintas (1 a 5). Zagueiro tem no máximo 4. 5 estrelas deixam o jogador mais caro.">🪄 Drible ${stR(ST.sk)}</span><span title="Perna ruim: chute e passe com o pé mais fraco (1 a 5). 5 estrelas deixam o jogador mais caro.">🦶 Perna ruim ${stR(ST.wf)}</span></div><div class="fa16">${A16_GRP.filter(([g]) => g !== 'gol' || gk).map(([g, gn]) => `<div class="fa16-g"><h5>${gn}</h5>${A16.filter(a => a[2] === g).map(([k, n]) => {
      const x = v[k], y = w ? w[k] : null;
      return `<div class="fa16-r ${key.includes(k) ? 'key' : ''}" title="${esc(A16_TIP[k] || '')}"><span>${key.includes(k) ? '★ ' : ''}${n}</span><i class="fa16-b"><i style="width:${x}%;background:${col(x)}"></i>${y != null ? `<em style="left:${y}%"></em>` : ''}</i><b style="color:${col(x)}">${x}</b>${y != null ? `<small class="${x > y ? 'pos' : x < y ? 'neg' : ''}">${x > y ? '+' : ''}${x - y}</small>` : ''}</div>`;
    }).join('')}</div>`).join('')}</div>`;
  }

  // v140: radar (teia) dos 6 atributos que a posição mais usa; com cmp desenha o seu jogador por cima (tracejado)
  radarSVG(p, cmp) {
    if (!p || !p.at) return '';
    const keys = KEY_BY_POS[p.pp || p.pos] || KEY_BY_POS.MC, v = a16(p), w = cmp && cmp.at ? a16(cmp) : null, R0 = 70, cx = 100, cy = 92, n = keys.length;
    const pt = (i, val) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R0 * Math.max(0, Math.min(99, val)) / 99; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
    const poly = o => keys.map((k, i) => pt(i, o[k]).map(x => x.toFixed(1)).join(',')).join(' ');
    const grid = [25, 50, 75, 99].map(g => `<polygon points="${keys.map((_, i) => pt(i, g).map(x => x.toFixed(1)).join(',')).join(' ')}" class="frd-g"/>`).join('');
    const labels = keys.map((k, i) => { const [x, y] = pt(i, 122); return `<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="${x < cx - 5 ? 'end' : x > cx + 5 ? 'start' : 'middle'}">${A16N[k]} <tspan>${v[k]}</tspan>${w ? `<tspan class="${v[k] >= w[k] ? 'pos' : 'neg'}"> ${v[k] >= w[k] ? '+' : ''}${v[k] - w[k]}</tspan>` : ''}</text>`; }).join('');
    return `<div class="frd"><svg viewBox="-40 0 280 190">${grid}${keys.map((_, i) => { const [x, y] = pt(i, 99); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="frd-g"/>`; }).join('')}
      ${w ? `<polygon points="${poly(w)}" class="frd-b"/>` : ''}<polygon points="${poly(v)}" class="frd-a"/>${labels}</svg>${w ? `<small class="muted"><i class="frd-k a"></i>${esc(p.n.split(' ').slice(-1)[0])} <i class="frd-k b"></i>${esc(cmp.n.split(' ').slice(-1)[0])}</small>` : ''}</div>`;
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
      <div id="frn-msg"></div><div class="fm-btns"><button class="btn btn-ghost" data-close>Agora não</button></div>`);
  }

  // arrastar e soltar na escalação (o toque em dois continua valendo)

  gfx() { if (!this._gfx) { try { this._gfx = localStorage.getItem('mdc_fut_gfx') || 'auto'; } catch { this._gfx = 'auto'; } } return this._gfx; }

  outOn() { if (this._olo == null) { try { this._olo = localStorage.getItem('mdc_fut_outl') !== '0'; } catch { this._olo = true; } } return this._olo; } // v242: contorno dos jogadores no 3D
  replayOn() { if (this._rpo == null) { try { this._rpo = localStorage.getItem('mdc_fut_replay') !== '0'; } catch { this._rpo = true; } } return this._rpo; }

  trans() { if (!this._trans) { try { this._trans = localStorage.getItem('mdc_fut_trans') || 'rapida'; } catch { this._trans = 'rapida'; } } return this._trans; }

  bgPrefs() {
    if (!this._bg) { let v = null; try { v = JSON.parse(localStorage.getItem('mdc_fut_bg') || 'null'); } catch { /* */ } v = v || {}; const okc = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c); this._bg = { mode: ['club', 'classic', 'custom'].includes(v.mode) ? v.mode : 'club', c1: okc(v.c1) ? v.c1 : '#1d5b3a', c2: okc(v.c2) ? v.c2 : '#e9d58a', pat: BG_PAT.some(p => p[0] === v.pat) ? v.pat : 'auto', crest: v.crest !== false }; }
    return this._bg;
  }

  // pinta o fundo do Futebol com as cores do clube que você treina (ou as que você escolheu)
  applyBg() {
    const root = document.getElementById('fut'); if (!root || !this.st) return;
    const P = this.bgPrefs(), c = this.st.club;
    let c1, c2, pat;
    if (P.mode === 'custom') { c1 = P.c1; c2 = P.c2; pat = P.pat === 'auto' ? 'liso' : P.pat; }
    else if (P.mode === 'club' && c) { const k = kitOf(c.id); [c1, c2] = satOf(k[0]) >= satOf(k[1]) || lum(k[1]) > 235 ? [k[0], k[1]] : [k[1], k[0]]; if (lum(c1) > 235) [c1, c2] = [c2, c1]; pat = P.pat === 'auto' ? (k[2] === 'v' ? 'listras' : k[2] === 'b' ? 'faixa' : 'liso') : P.pat; }
    const key = c1 ? [c1, c2, pat, P.crest && P.mode !== 'classic' && c ? c.id : '', this.st.logos && c ? this.st.logos[c.id] : ''].join('|') : 'classic';
    if (root._bg === key) return; root._bg = key;
    root.classList.toggle('bgc', !!c1); root.dataset.pat = c1 ? pat : '';
    if (c1) { const dk = lum(c1) < 40 ? 0.9 : 0.5; root.style.setProperty('--bg1', shade(c1, dk)); root.style.setProperty('--bg0', shade(c1, dk * 0.42)); root.style.setProperty('--bgs', c2); }
    else for (const v of ['--bg1', '--bg0', '--bgs']) root.style.removeProperty(v);
    let wm = root.querySelector('.fut-wm');
    if (c1 && P.crest && c) { if (!wm) { wm = document.createElement('div'); wm.className = 'fut-wm'; root.prepend(wm); } wm.innerHTML = this.crest(c.id, true); }
    else if (wm) wm.remove();
  }

  bgModal() {
    const P = this.bgPrefs(), c = this.st.club;
    this.modal(`<h3>🎨 Fundo da tela</h3>
      <p class="muted">Deixe a tela com a cara do seu clube ou monte do seu jeito. Fica salvo neste aparelho.</p>
      <div class="fchips">${[['club', `🏟️ Cores do ${c ? esc(c.short) : 'meu time'}`], ['custom', '🖌️ Personalizado'], ['classic', '🌿 Clássico']].map(([k, n]) => `<button class="fchip ${P.mode === k ? 'sel' : ''}" data-bgm="${k}">${n}</button>`).join('')}</div>
      ${P.mode === 'custom' ? `<div class="fbg-cols"><label>Cor principal <input type="color" id="fbg-c1" value="${P.c1}"></label><label>Detalhe <input type="color" id="fbg-c2" value="${P.c2}"></label></div>` : ''}
      ${P.mode !== 'classic' ? `<h4>Desenho</h4><div class="fchips">${(P.mode === 'club' ? [['auto', '👕 Igual à camisa']] : []).concat(BG_PAT).map(([k, n]) => `<button class="fchip sm ${P.pat === k || (P.mode === 'custom' && P.pat === 'auto' && k === 'liso') ? 'sel' : ''}" data-bgp="${k}">${n}</button>`).join('')}</div>
      <label class="fbg-chk"><input type="checkbox" id="fbg-crest" ${P.crest ? 'checked' : ''}> Escudo do clube ao fundo</label>` : ''}
      <div class="fbtns"><button class="btn btn-primary" data-close>Pronto</button></div>`);
  }

  saveBg() { try { localStorage.setItem('mdc_fut_bg', JSON.stringify(this._bg)); } catch { /* */ } const r = document.getElementById('fut'); if (r) r._bg = null; this.applyBg(); }

  sidePrefs() {
    if (!this._sp) { let v = null; try { v = JSON.parse(localStorage.getItem('mdc_fut_side') || 'null'); } catch { /* */ } this._sp = { order: Array.isArray(v && v.order) ? v.order : [], pin: v && typeof v.pin === 'string' ? v.pin : null, hide: Array.isArray(v && v.hide) ? v.hide : [], open: Array.isArray(v && v.open) ? v.open : [] }; }
    return this._sp;
  }

  saveSide() { try { localStorage.setItem('mdc_fut_side', JSON.stringify(this._sp)); } catch { /* */ } if (document.getElementById('fl-side')) this.render(); }

  // arrasta um campeonato: muda a ordem da lista ou solta ao lado da partida (fixa)
  lgDrag(e, h) {
    const src = h.closest('.fl-lg'); if (!src) return;
    e.preventDefault();
    const lg = h.dataset.lgdrag, SP = this.sidePrefs();
    let ghost = null, mark = null, target = null;
    const clear = () => { document.querySelectorAll('.fl-lg.dropb,.fl-lg.dropa').forEach(x => x.classList.remove('dropb', 'dropa')); const p = document.getElementById('fl-pin'); if (p) p.classList.remove('fover'); const sd = document.getElementById('fl-side'); if (sd) sd.classList.remove('fover'); };
    let px = 0, py = 0, raf = 0;
    const hit = () => {
      ghost.style.display = 'none'; const t = document.elementFromPoint(px, py); ghost.style.display = '';
      clear(); target = null;
      if (t && (t.closest('#fl-pin') || t.closest('#fl-pitch'))) { target = { pin: 1 }; const p = document.getElementById('fl-pin'); if (p) p.classList.add('fover'); }
      else { const o = t && t.closest('#fl-side .fl-lg'); if (o && o !== src) { const r = o.getBoundingClientRect(), after = py > r.top + r.height / 2; o.classList.add(after ? 'dropa' : 'dropb'); target = { lg: o.dataset.flg, after }; } else if (t && t.closest('#fl-side') && src.classList.contains('pinned')) { target = { unpin: 1 }; document.getElementById('fl-side').classList.add('fover'); } }
    };
    // segurando o dedo perto da borda de cima/baixo, a tela rola sozinha (no celular o campo fica lá em cima)
    const tick = () => {
      raf = 0; if (!ghost) return;
      const sc = document.getElementById('fut-body'); if (!sc) return;
      const r = sc.getBoundingClientRect(), edge = 90, v = py < r.top + edge ? -(r.top + edge - py) : py > r.bottom - edge ? py - (r.bottom - edge) : 0;
      if (v) { const before = sc.scrollTop; sc.scrollTop += Math.sign(v) * Math.min(26, 4 + Math.abs(v) * 0.3); if (sc.scrollTop !== before) hit(); raf = requestAnimationFrame(tick); }
    };
    const move = ev => {
      if (!ghost) { ghost = src.cloneNode(true); ghost.classList.add('fghost', 'fl-ghost'); ghost.style.width = Math.min(320, src.offsetWidth) + 'px'; document.body.appendChild(ghost); src.classList.add('fdrag'); this.lgDragging = true; document.body.classList.add('lg-dragging'); }
      px = ev.clientX; py = ev.clientY; ghost.style.left = px + 'px'; ghost.style.top = py + 'px';
      hit(); if (!raf) raf = requestAnimationFrame(tick);
      ev.preventDefault();
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      this.lgDragging = false; clear(); document.body.classList.remove('lg-dragging'); if (raf) cancelAnimationFrame(raf); raf = 0;
      if (!ghost) return;
      ghost.remove(); src.classList.remove('fdrag'); this.dragged = performance.now();
      const all = [...document.querySelectorAll('#fl-side .fl-lg, #fl-pin .fl-lg')].map(x => x.dataset.flg);
      let order = SP.order.filter(x => !all.includes(x)).concat(all.filter((x, i) => all.indexOf(x) === i));
      if (target && target.pin) { SP.pin = lg; SP.hide = SP.hide.filter(x => x !== lg); play('pop'); this.app.toast(`📌 ${LG[lg].name} ao lado da partida.`); }
      else if (target && target.unpin) { SP.pin = null; play('pop'); }
      else if (target && target.lg) { if (SP.pin === lg) SP.pin = null; order = order.filter(x => x !== lg); const i = order.indexOf(target.lg); order.splice(target.after ? i + 1 : i, 0, lg); play('pop'); }
      SP.order = order; this.saveSide();
    };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  // v137: arrastar na tela de trocas do jogo (reserva → titular = substituição; titular → titular = trocam de posição)
  mDrag(e, src) {
    const x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === 'touch' || e.pointerType === 'pen'; let armed = !touch, ghost = null, over = null, hold = 0;
    if (touch) hold = setTimeout(() => { armed = true; src.classList.add('fhold'); try { navigator.vibrate && navigator.vibrate(25); } catch { /* */ } }, 450);
    const info = el => ({ id: el.dataset.msw, bench: !!el.dataset.mb });
    const move = ev => {
      if (!armed) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) up(); return; }
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      if (!ghost) { ghost = src.cloneNode(true); ghost.className += ' fghost'; document.body.appendChild(ghost); src.classList.add('fdrag'); }
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; this._mpt = [ev.clientX, ev.clientY];
      ghost.style.display = 'none'; const t = document.elementFromPoint(ev.clientX, ev.clientY); ghost.style.display = '';
      const o = t && t.closest('[data-msw]'); if (over && over !== o) over.classList.remove('fover'); over = o && o.dataset.msw !== src.dataset.msw ? o : null; if (over) over.classList.add('fover');
      ev.preventDefault();
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      clearTimeout(hold); src.classList.remove('fhold');
      if (!ghost) { if (armed && touch) this.dragged = performance.now(); return; }
      ghost.remove(); src.classList.remove('fdrag'); this.dragged = performance.now();
      if (over) { over.classList.remove('fover'); this.msel = null; this.mAct(info(src), info(over)); return; }
      /* v211: titular solto num lugar vazio do campo: muda a posição dele no meio do jogo (como na Tática) */
      const k = Number(src.dataset.k), pitch = document.querySelector('.fsp-p'); /* a tela ao vivo se redesenha: pega o campo atual */
      if (pitch && k > 0 && this._mpt) { const r = pitch.getBoundingClientRect(), l = (this._mpt[0] - r.left) / r.width * 100, t = (this._mpt[1] - r.top) / r.height * 100;
        if (l >= 0 && l <= 100 && t >= 0 && t <= 100) { const [x, y] = pctToXY(l, t); src.style.left = l + '%'; src.style.top = t + '%'; play('pop'); this.msel = null; this.send('move', { k, x, y }).then(r2 => { if (r2 && r2.error) this.app.toast(r2.error, true); else this.app.toast('Posição mudada.'); }); } }
    };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  dragStart(e) {
    const lh = e.target.closest('[data-lgdrag]'); if (lh && e.button <= 0) { this.lgDrag(e, lh); return; }
    const msrc = e.target.closest('[data-msw]'); if (msrc && e.button <= 0) { this.mDrag(e, msrc); return; }
    const src = e.target.closest('[data-sw]'); if (!src || e.button > 0) return;
    const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null, lastPt = null;
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen'; let armed = !touch;
    let hold = 0;
    if (touch) hold = setTimeout(() => { armed = true; this._dragArmed = true; src.classList.add('fhold'); try { navigator.vibrate && navigator.vibrate(25); } catch { /* */ } }, 450); // depois de segurar, o dedo arrasta em vez de rolar a tela
    const move = ev => {
      if (!armed) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) up(); return; } // mexeu antes: é rolagem
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      if (!ghost) { ghost = src.cloneNode(true); ghost.className += ' fghost'; document.body.appendChild(ghost); src.classList.add('fdrag'); }
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; lastPt = [ev.clientX, ev.clientY];
      ghost.style.display = 'none'; const t = document.elementFromPoint(ev.clientX, ev.clientY); ghost.style.display = '';
      const o = t && t.closest('[data-sw]'); if (over && over !== o) over.classList.remove('fover'); over = o && o !== src ? o : null; if (over) over.classList.add('fover');
      ev.preventDefault();
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      clearTimeout(hold); this._dragArmed = false; src.classList.remove('fhold');
      if (!ghost) { if (armed && touch) this.dragged = performance.now(); return; }
      ghost.remove(); src.classList.remove('fdrag'); if (over) over.classList.remove('fover');
      this.dragged = performance.now();
      if (over) { this.sel = null; play('pop'); if (over.dataset.sw === '+bench') this.toBench(src.dataset.sw); else if (src.dataset.sw !== '+bench') this.send('swap', { a: src.dataset.sw, b: over.dataset.sw }); return; }
      // solto num lugar vazio do campo: a vaga vai para lá (o goleiro fica no gol)
      const pitch = document.querySelector('.fpitch2'), k = Number(src.dataset.k);
      if (pitch && src.classList.contains('ftk') && k > 0 && lastPt) {
        const r = pitch.getBoundingClientRect(), l = (lastPt[0] - r.left) / r.width * 100, t = (lastPt[1] - r.top) / r.height * 100;
        if (l >= 0 && l <= 100 && t >= 0 && t <= 100) { const [x, y] = pctToXY(l, t); this.sel = null; play('pop'); src.style.left = l + '%'; src.style.top = t + '%'; this.send('move', { k, x, y }); }
      }
    };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  // intervalo: notas do primeiro tempo e sugestões de troca (35 s)

  halfHTML(M) {
    const xi = (M.side === 'h' ? M.hx : M.ax).filter(p => p && !p.off), bench = (M.side === 'h' ? M.hb : M.ab).filter(p => p && !M.used.includes(p.id));
    const gf = M.side === 'h' ? M.gh : M.ga, ga = M.side === 'h' ? M.ga : M.gh;
    const sug = this.subSugs(M);
    const tip = gf < ga ? '⚔️ Perdendo: que tal o estilo Ofensivo e mais um atacante?' : gf > ga ? '🛡️ Ganhando: o Contra-ataque ou o Defensivo seguram o placar.' : '⚖️ Empate: um meia descansado pode desequilibrar.';
    return `<div class="fcard fhalf"><h4>⏸ Intervalo · <span id="fh-left">${Math.ceil(Math.max(0, this.st.halfLeft - (performance.now() - this.at)) / 1000)}</span> s <small class="muted">${tip}</small><button class="btn btn-ghost btn-sm fh-x" data-a="halfclose">Fechar</button></h4>
      <div class="fh-g"><div><small>Notas do 1º tempo</small>${xi.slice().sort((a, b) => b.rt - a.rt).map(p => `<span class="fh-p"><i class="fpos ${p.pos}">${p.pp || p.pos}</i>${esc(p.n.split(' ').slice(-1)[0])}<em class="${p.rt >= 7 ? 'pos' : p.rt < 6 ? 'neg' : ''}">${p.rt.toFixed(1)}</em><small>${p.fit}%${p.y ? ' 🟨' : ''}</small></span>`).join('')}</div>
      <div><small>Sugestões de troca</small>${sug.length ? sug.map(([o, i, w]) => `<div class="fh-s"><span>⬇️ ${esc(o.n)} <small>${w}</small></span><span>⬆️ ${esc(i.n)} <small>${i.pp} · geral ${i.ovr}</small></span><button class="btn btn-primary btn-sm" data-hs="${o.id}" data-hi="${i.id}">Trocar</button></div>`).join('') : '<p class="muted">Tudo certo: ninguém cansado ou mal no jogo.</p>'}
        <div class="fchips" style="margin-top:8px">${STYLES.map(([k, n]) => `<button class="fchip sm ${this.st.club.tactic.style === k ? 'sel' : ''}" data-style="${k}">${n}</button>`).join('')}</div>
        <button class="btn btn-ghost btn-sm" data-a="subs2">🔄 Outra troca</button></div></div></div>`;
  }

  // v238: o servidor só encerra a rodada quando o campo de quem está assistindo terminou (antes a partida sumia da tela perto dos 83')
  running() { const s = this.st, M = s && s.mine, S = this.pit; return !!(M && S && this.view2d && this.tab === 'live' && !document.hidden && this.raf && performance.now() - (this._lrn || 0) < 2000 && S.key === M.h + M.a && S.lastMin >= 0 && !(S.step && S.step.k === 'rest' && !(M.pk && S.pkN != null && S.pkN < M.pk.k.length))); }
  tickTV() {
    const s = this.st; if (!s) return; const S = this.pit, fim = S && S.step && S.step.k === 'rest' && S.restKind === 'fim';
    const on = (s.phase === 'match' || s.phase === 'half') && s.you >= 0 && (this.running() || !!(fim && performance.now() - (S.restAt || 0) < 1300 && !document.hidden)), k = s.id + s.season + '|' + s.round + s.kind;
    if (on === !!this.tvOn && (!on || this.tvK === k)) return; this.tvOn = on; this.tvK = k; if (s.phase === 'match' || s.phase === 'half') this.app.emit('table:action', { type: 'tv', on });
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
    else if (k[2] === 'd') { g.beginPath(); g.moveTo(x - w * 0.9, y + h); g.lineTo(x + w * 0.35, y - h); g.lineTo(x + w * 0.9, y - h); g.lineTo(x - w * 0.35, y + h); g.closePath(); g.fill(); }
    else if (k[2] === 'b') g.fillRect(x - w, y - h * 0.22, w * 2, h * 0.44);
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

  // escudos: cada cria pode subir a imagem que quiser para cada clube (vale para todas as carreiras)
  async backupModal() {
    const r = await this.app.emit('fut:bklist', { id: this.st.career }); if (r.error) return this.app.toast(r.error, true);
    const fmt = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    this.modal(`<h3>💾 Backups da carreira</h3><p class="muted">O jogo guarda sozinho uma cópia a cada 5 rodadas (as 3 mais recentes). Você também pode baixar um arquivo para o seu computador e restaurar depois.</p>
      <div class="fchips"><button class="btn btn-primary btn-sm" data-a="bkdl">⬇️ Baixar backup agora</button>${r.owner ? '<button class="btn btn-ghost btn-sm" data-a="bkup">⬆️ Restaurar de um arquivo</button>' : ''}</div>
      <h4>Cópias automáticas</h4>${r.list.length ? r.list.map(b => `<div class="fl-row" data-slot="${b.slot}"><span>Temporada ${b.season} · rodada ${b.round + 1} <small class="muted">gravado ${fmt(b.at)}</small></span>${r.owner ? '<button class="btn btn-ghost btn-sm" data-a="bkrest">Restaurar</button>' : ''}</div>`).join('') : '<p class="muted">Ainda não há cópias automáticas. A primeira sai quando a carreira chegar a uma rodada múltipla de 5.</p>'}`);
  }
  logosModal() {
    const s = this.st, miss = !!this.logoMiss, groups = LOGO_GROUPS.map(([lg, n]) => [lg, n]), nMiss = s.clubs.filter(c => LOGO_GROUPS.some(([g]) => g === c[1]) && !s.logos[c[0]]).length;
    this.modal(`<h3>🖼️ Escudos dos clubes</h3><p class="muted">Escolha uma imagem do seu celular ou computador para cada clube; dá para recortar só o pedaço que interessa (ex.: um escudo de uma imagem com vários). Sem imagem, fica o escudo desenhado pelo jogo.</p>
      <div class="flg-drop" id="flg-drop"><b>📁 Vários de uma vez</b><span>Junte as imagens numa pasta, com o nome do clube em cada arquivo (ex.: <code>arsenal.png</code>, <code>inter.png</code>), e arraste a pasta para cá. O jogo reconhece cada clube, corta a sobra em volta e mostra tudo antes de salvar.</span>
        <div class="fchips"><button class="btn btn-primary btn-sm" data-a="bulkdir">Escolher pasta</button><button class="btn btn-ghost btn-sm" data-a="bulkfiles">Escolher imagens</button><button class="btn btn-ghost btn-sm" data-a="logonames">📄 Baixar lista de nomes</button><button class="btn btn-ghost btn-sm" data-a="logomissdl">📋 Baixar lista dos que faltam (${nMiss})</button></div></div>
      <h4>🏟️ Fundos das competições <small class="muted">${Object.keys(s.bgs || {}).length}</small></h4><p class="muted">Junte as imagens das competições na mesma pasta ou arraste junto com os escudos: o nome do arquivo diz de qual é (<code>champions</code>, <code>europa_league</code>, <code>conference_league</code>, <code>liberta</code>, <code>sulamericana</code>, <code>mundial_de_clubes</code>, <code>intercontinental</code>, <code>selecao_do_ano</code>; até 3 de cada). Elas aparecem na aba Copas, no jogo ao vivo da competição e nos prêmios.</p>
      <div class="flg">${Object.keys(BG_NAME).flatMap(k => [1, 2, 3].map(n => k + n)).filter(id => s.bgs && s.bgs[id]).map(id => `<div class="flg-c fbg-c"><img src="/futbg/${id}?v=${s.bgs[id]}" alt=""><small>${esc(BG_NAME[id.slice(0, -1)])} ${id.slice(-1)}</small><button class="btn btn-ghost btn-sm" data-bgdel="${id}">🗑</button></div>`).join('') || '<p class="muted">Nenhum fundo ainda.</p>'}</div>
      <div class="fchips"><button class="fchip ${miss ? '' : 'sel'}" data-a="logomiss" data-v="0">Todos</button><button class="fchip ${miss ? 'sel' : ''}" data-a="logomiss" data-v="1">❗ Só os sem escudo (${nMiss})</button></div>
      ${groups.map(([lg, n]) => { const cs = s.clubs.filter(c => c[1] === lg && (!miss || !s.logos[c[0]])); return cs.length ? `<h4>${n} <small class="muted">${cs.length}</small></h4><div class="flg">${cs.map(c => `<div class="flg-c">${this.crest(c[0], true)}<small>${esc(c[3])}</small><button class="btn btn-ghost btn-sm" data-logo="${c[0]}">${s.logos[c[0]] ? 'Trocar' : 'Enviar'}</button>${s.logos[c[0]] ? `<button class="btn btn-ghost btn-sm" data-logodel="${c[0]}">✕</button>` : ''}</div>`).join('')}</div>` : ''; }).join('') || '<p>✅ Todos os clubes já têm escudo!</p>'}
      <input type="file" id="flg-file" accept="image/*" hidden><input type="file" id="flg-many" accept="image/*" multiple hidden><input type="file" id="flg-dir" webkitdirectory multiple hidden>
      <div class="fm-btns"><button class="btn btn-ghost" data-close>Fechar</button></div>`, true);
    this.bulkDrop($('#flg-drop'));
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

  // ---------------------------------------------------------------- escudos em lote
  // a pessoa junta as imagens que tiver numa pasta, com o nome do clube no arquivo, e manda tudo de uma vez

  bulkPick(dir) { const f = document.getElementById(dir ? 'flg-dir' : 'flg-many'); if (f) { f.value = ''; f.click(); } }

  bulkDrop(box) {
    if (!box) return;
    const on = v => e => { e.preventDefault(); box.classList.toggle('over', v); };
    box.addEventListener('dragenter', on(true)); box.addEventListener('dragover', on(true)); box.addEventListener('dragleave', on(false));
    box.addEventListener('drop', async e => {
      e.preventDefault(); box.classList.remove('over');
      const items = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
      if (!items.length) { this.bulkLoad([...(e.dataTransfer.files || [])]); return; }
      const files = [], walk = async en => {
        if (files.length > 300) return;
        if (en.isFile) { files.push(await new Promise(r => en.file(r, () => r(null)))); return; }
        if (!en.isDirectory) return;
        const rd = en.createReader(); let batch;
        do { batch = await new Promise(r => rd.readEntries(r, () => r([]))); for (const x of batch) await walk(x); } while (batch.length);
      };
      for (const en of items) await walk(en);
      this.bulkLoad(files.filter(Boolean));
    });
  }

  async bulkLoad(files) {
    const imgs = files.filter(f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|svg|gif|avif|bmp)$/i.test(f.name)).slice(0, 200);
    if (!imgs.length) { this.app.toast('Não achei imagens aí (PNG, JPG, WEBP ou SVG).', true); return; }
    this.modal(`<h3>📁 Lendo ${imgs.length} imagens…</h3><p class="muted">Só um instante.</p>`, true);
    const ids = new Set(this.st.clubs.map(c => c[0])), out = [], used = new Set();
    for (const f of imgs) {
      const it = { name: f.path || f.webkitRelativePath || f.name, url: null, club: null, err: null };
      const bk = bgMatch(f.name);
      if (bk) { it.bg = bk; try { it.url = await this.bgImage(f); } catch (e) { it.err = 'não abriu'; } out.push(it); continue; } // fundo de competição
      try { it.url = await this.bulkImage(f); } catch (e) { it.err = 'não abriu'; }
      const m = it.url && logoMatch(f.name, this.st.clubs);
      if (m && ids.has(m)) { if (used.has(m)) it.dup = m; else { it.club = m; used.add(m); } }
      out.push(it);
    }
    // fundos: até 3 por competição (vagas 1, 2, 3 na ordem dos arquivos)
    const nBg = {}; for (const it of out.filter(i => i.bg && i.url).sort((a, b) => a.name.localeCompare(b.name))) { nBg[it.bg] = (nBg[it.bg] || 0) + 1; if (nBg[it.bg] <= 3) it.slot = nBg[it.bg]; else it.err = 'mais de 3 para essa competição'; }
    this.bulk = { items: out, keep: true };
    this.bulkModal();
  }

  bgImage(f) {
    return new Promise((ok, bad) => {
      const rd = new FileReader(); rd.onerror = bad;
      rd.onload = () => { const img = new Image(); img.onerror = bad; img.onload = () => {
        const enc = (mx, q) => { let w = img.naturalWidth || 1600, h = img.naturalHeight || 900; const k = Math.min(1, mx / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h); return cv.toDataURL('image/jpeg', q); };
        let u = enc(1600, 0.8); if (u.length > 650000) u = enc(1280, 0.72); if (u.length > 650000) u = enc(1000, 0.66); ok(u); };
        img.src = rd.result; };
      rd.readAsDataURL(f);
    });
  }

  bulkImage(f) {
    return new Promise((ok, bad) => {
      const rd = new FileReader();
      rd.onerror = bad;
      rd.onload = () => {
        const img = new Image();
        img.onerror = bad;
        img.onload = () => {
          // SVG sem tamanho vem com 0: desenha em 512
          let w = img.naturalWidth || 512, h = img.naturalHeight || 512; const k = Math.min(1, 1024 / Math.max(w, h)); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
          ok(this.makeLogo(cv, logoTrim(g, w, h)));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
    });
  }

  bulkModal() {
    const s = this.st, B = this.bulk; if (!B) return;
    const opts = sel => `<option value="">— não usar —</option>` + [['pl', 'Premier League'], ['sa', 'Serie A'], ['de', 'Bundesliga'], ['es', 'LaLiga'], ['fr', 'Ligue 1'], ['pt', 'Liga Portugal'], ['nl', 'Eredivisie'], ['tr', 'Süper Lig'], ['br', 'Brasileirão'], ['bb', 'Série B'], ['ar', 'Argentina'], ['eu', 'Europa'], ['am', 'América do Sul']].map(([lg, n]) => `<optgroup label="${n}">${s.clubs.filter(c => c[1] === lg).map(c => `<option value="${c[0]}" ${c[0] === sel ? 'selected' : ''}>${esc(c[2])}</option>`).join('')}</optgroup>`).join('');
    const bgs = B.items.filter(i => i.bg), bgOk = bgs.filter(i => i.slot && i.url); B.items = B.items.filter(i => !i.bg).concat(bgs);
    const ok = B.items.filter(i => i.club), send = ok.filter(i => !B.keep || !s.logos[i.club]);
    const counts = {}; ok.forEach(i => { counts[i.club] = (counts[i.club] || 0) + 1; });
    const missing = s.clubs.filter(c => !s.logos[c[0]] && !counts[c[0]]);
    const row = (it, n) => {
      const tag = !it.url ? `<em class="bad">${it.err || 'não abriu'}</em>` : !it.club ? (it.dup ? `<em class="warn">repetido (${esc(this.club(it.dup).short || it.dup)})</em>` : '<em class="warn">não reconheci — escolha o clube</em>') : counts[it.club] > 1 ? '<em class="bad">2 imagens para o mesmo clube</em>' : s.logos[it.club] ? (B.keep ? '<em>já tem escudo — fica o atual</em>' : '<em class="warn">vai trocar o atual</em>') : '<em class="good">novo</em>';
      return `<div class="fbk-r ${it.club ? '' : 'off'}">${it.url ? `<img src="${it.url}" alt="">` : '<span class="fbk-x">✕</span>'}<div class="fbk-n"><small title="${esc(it.name)}">${esc(it.name.replace(/^.*[\\/]/, ''))}</small>${tag}</div>${it.url ? `<select data-bulkc="${n}">${opts(it.club)}</select>` : ''}</div>`;
    };
    const dupBad = Object.values(counts).some(v => v > 1);
    this.modal(`<h3>📁 Escudos em lote</h3>
      <p class="muted">Reconheci <b>${ok.length}</b> de ${B.items.length} imagens. Confira as prévias e corrija o clube onde precisar.</p>
      <div class="fchips"><button class="fchip ${B.keep ? 'sel' : ''}" data-a="bulkkeep" data-v="1">Manter os que já têm escudo</button><button class="fchip ${!B.keep ? 'sel' : ''}" data-a="bulkkeep" data-v="0">Trocar todos</button></div>
      ${bgs.length ? `<h4>🏟️ Fundos das competições <small class="muted">${bgOk.length}</small></h4><div class="fbk">${bgs.map(it => `<div class="fbk-r ${it.slot ? '' : 'off'}">${it.url ? `<img src="${it.url}" alt="" style="object-fit:cover">` : '<span class="fbk-x">✕</span>'}<div class="fbk-n"><small>${esc(it.name.replace(/^.*[\\/]/, ''))}</small><b>${it.slot ? `${esc(BG_NAME[it.bg])} · ${it.slot}` : `<em class="bad">${esc(it.err || 'não abriu')}</em>`}</b></div></div>`).join('')}</div>` : ''}
      <div class="fbk">${B.items.filter(i => !i.bg).map(row).join('')}</div>
      ${missing.length ? `<p class="muted">Ainda sem escudo (${missing.length}): ${missing.map(c => esc(c[3])).join(', ')}</p>` : '<p class="muted">✅ Todos os 60 clubes vão ter escudo.</p>'}
      <p id="fbk-prog" class="muted"></p>
      <div class="fm-btns"><button class="btn btn-primary" data-a="bulkgo" ${(send.length || bgOk.length) && !dupBad ? '' : 'disabled'}>✅ Salvar ${send.length ? `${send.length} escudo${send.length === 1 ? '' : 's'}` : ''}${send.length && bgOk.length ? ' e ' : ''}${bgOk.length ? `${bgOk.length} fundo${bgOk.length === 1 ? '' : 's'}` : ''}</button><button class="btn btn-ghost" data-a="logos">Voltar</button></div>`, true);
  }

  async bulkSave() {
    const s = this.st, B = this.bulk; if (!B || B.busy) return;
    const list = B.items.filter(i => i.club && (!B.keep || !s.logos[i.club])), bl = B.items.filter(i => i.bg && i.slot && i.url);
    B.busy = true; let done = 0, fail = 0, bdone = 0;
    for (const it of bl) { const r = await this.app.emit('fut:bg', { id: it.bg + it.slot, url: it.url, batch: true }); if (r && r.error) fail++; else bdone++; const p = document.getElementById('fbk-prog'); if (p) p.textContent = `Enviando fundos… ${bdone}/${bl.length}`; }
    if (bl.length) await this.app.emit('fut:bg', { refresh: true });
    const btn = document.querySelector('[data-a="bulkgo"]'); if (btn) btn.disabled = true;
    for (const it of list) {
      const r = await this.app.emit('fut:logo', { club: it.club, url: it.url, batch: true });
      if (r && r.error) fail++; else done++;
      const p = document.getElementById('fbk-prog'); if (p) p.textContent = `Enviando… ${done + fail}/${list.length}`;
    }
    await this.app.emit('fut:logo', { refresh: true });
    B.busy = false; this.bulk = null;
    play('win'); this.app.toast(fail ? `${done} escudos e ${bdone} fundos salvos, ${fail} falharam (imagem grande demais?)` : `${done ? `${done} escudos` : ''}${done && bdone ? ' e ' : ''}${bdone ? `${bdone} fundos de competição` : ''} salvos para todos!`, !!fail);
    setTimeout(() => this.logosModal(), 400);
  }

  // lista com o nome que cada arquivo deve ter
  // nome de arquivo que o reconhecimento automático entende (apelido conhecido, nome do clube ou, se der confusão, a sigla do jogo)
  logoFile(c) {
    if (LOGO_FILE[c[0]]) return LOGO_FILE[c[0]];
    const slug = lnorm(c[2]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return slug && logoMatch(slug + '.png', this.st.clubs) === c[0] ? slug : c[0];
  }
  logoNames(miss) {
    const t = (miss ? 'ESCUDOS QUE FALTAM NO MODO TREINADOR — nome de cada arquivo\n' : 'ESCUDOS DO MODO TREINADOR — nome de cada arquivo\n') +
      'Dê a cada imagem um destes nomes (PNG, JPG, WEBP ou SVG). Maiúsculas, acentos, traços e palavras como "logo" ou "escudo" não atrapalham.\nDica: PNG com fundo transparente fica melhor. Em JPG com fundo branco, o jogo tira o branco de fora sozinho.\n\n' +
      LOGO_GROUPS.map(([lg, n]) => [lg, n.toUpperCase(), this.st.clubs.filter(c => c[1] === lg && (!miss || !this.st.logos[c[0]]))]).filter(x => x[2].length).map(([lg, n, cs]) => n + ` (${cs.length})\n` + cs.map(c => `  ${this.logoFile(c) + '.png'}`.padEnd(30) + c[2]).join('\n')).join('\n\n') + '\n';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain' })); a.download = miss ? 'escudos-que-faltam.txt' : 'nomes-dos-escudos.txt'; document.body.appendChild(a); a.click(); a.remove();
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
