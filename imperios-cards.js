// Impérios: civilizações e cartas (baseado na especificação e no cartas.json do usuário).
// No Conquista: Impérios, a batalha continua com até 3 dados de cada lado; antes de rolar, cada lado
// escolhe em segredo até 3 cartas de exército (uma por dado) e o poder delas soma nos dados.
// Fora da batalha, exércitos recrutam tropas, táticas fazem ações e recursos dão ouro (🪙).
// Este arquivo só tem dados: o servidor usa direto e o navegador recebe como /imperios-data.js.

const CIVS = {
  roma: { name: 'Roma', ico: '🦅', color: '#8B0000', motto: 'Legião e Logística', power: 'Compra 1 carta a mais por vez (3 em vez de 2).' },
  mongolia: { name: 'Mongólia', ico: '🐎', color: '#8B4513', motto: 'Cavalaria e Mobilidade', power: 'Cada conquista dá +1 exército no território tomado (até 2 por vez).' },
  egito: { name: 'Egito', ico: '🏺', color: '#FFD700', motto: 'Economia e Maravilhas', power: 'Renda de +1🪙 por vez.' },
  grecia: { name: 'Grécia', ico: '🏛️', color: '#2E8B57', motto: 'Filosofia e Flexibilidade', power: 'Suas táticas custam 1🪙 a menos.' },
  china: { name: 'China', ico: '🐉', color: '#B22222', motto: 'Muralha e Defesa', power: 'Começa com 2 Muralhas nos seus territórios.' },
  vikings: { name: 'Vikings', ico: '⚓', color: '#4682B4', motto: 'Saque e Terror', power: 'Cada conquista rouba 1🪙 do defensor.' },
  astecas: { name: 'Astecas', ico: '🌞', color: '#FF8C00', motto: 'Sacrifício e Elite', power: 'Uma vez por vez, sacrifique 1 carta de exército da mão por 2🪙.' },
  franca: { name: 'França', ico: '⚜️', color: '#1E90FF', motto: 'Diplomacia e Cerco', power: 'Ignora Muralhas quando ataca.' },
  japao: { name: 'Japão', ico: '⛩️', color: '#B22222', motto: 'Honra e Contra-ataque', power: 'Na defesa, cada exército que o atacante perde vale 1🪙 (até 3 por vez dele).' },
  persia: { name: 'Pérsia', ico: '👑', color: '#800080', motto: 'Estradas e Logística', power: 'Começa com 2 Estradas. Remaneja livre entre territórios com Estrada.' }
};

// EXÉRCITO: [id, nome, civ, custo, qtd, poder, combate, texto, arte]
//   Na sua vez: paga o custo e recruta "poder" exércitos (mín. 1) num território seu.
//   Na batalha: escolhida em segredo (uma por dado); ao revelar, o poder soma no dado correspondente.
// combate: def (só defesa) · wallHere/wonderHere/roadHere (+k se o território da batalha tiver) · ifWonder · ifWon · ifAttacked
//   atk/defP (+k atacando / ±k defendendo) · ifMoreHand · ifArmies · ifTactics · ifRoads · noWall
//   revealDraw · revealDrawDef · revealStrip · revealBurn · revealSac · revealPay · revealRaze · revealKhan
//   winGold · winSteal · winDraw · winArmy · winDefDraw
const ARMY = [
  ['basico_recruta', 'Recruta', 'basico', 1, 6, 1, {}, '', 'recruta'],
  ['basico_infantaria', 'Infantaria', 'basico', 2, 4, 2, {}, '', 'infantaria'],
  ['basico_arqueiro', 'Arqueiro', 'basico', 3, 3, 2, { revealStrip: 1 }, 'Ao ser revelado, o oponente descarta 1 carta da mão.', 'arqueiro'],
  ['basico_cavaleiro', 'Cavaleiro', 'basico', 4, 2, 3, {}, '', 'cavaleiro'],
  ['basico_guarnicao', 'Guarnição', 'basico', 1, 3, 0, { def: 1, wallHere: 1 }, 'Só na defesa. +1 se o território tiver Muralha.', 'guarnicao'],
  ['roma_legionario', 'Legionário', 'roma', 3, 1, 3, { ifWon: 1 }, '+1 se você venceu uma batalha antes nesta vez.', 'legionario'],
  ['roma_centuriao', 'Centurião', 'roma', 5, 1, 4, { revealDraw: 1 }, 'Ao ser revelado, compre 1 carta.', 'centuriao'],
  ['roma_engenheiro_militar', 'Engenheiro Militar', 'roma', 2, 1, 1, { road: 1 }, 'Ao recrutar, constrói uma Estrada nesse território.', 'engenheiro'],
  ['mongolia_arqueiro_cavalo', 'Arqueiro a Cavalo', 'mongolia', 2, 1, 2, { winArmy: 1 }, 'Ao vencer atacando, +1 exército no território tomado.', 'arqueiro_cavalo'],
  ['mongolia_lanceiro', 'Lanceiro Mongol', 'mongolia', 3, 1, 3, { ifAttacked: 2 }, '+2 se você já atacou esse território nesta vez.', 'lanceiro'],
  ['mongolia_khan', 'Khan', 'mongolia', 6, 1, 5, { revealKhan: 1 }, 'Ao ser revelado, traz 1 exército de um território seu vizinho para a batalha.', 'khan'],
  ['egito_arqueiro_nubio', 'Arqueiro Núbio', 'egito', 2, 1, 2, { ifWonder: 1 }, '+1 se você tiver uma Maravilha.', 'nubio'],
  ['egito_carro_guerra', 'Carro de Guerra', 'egito', 4, 1, 3, { winGold: 2 }, 'Ao vencer, ganhe 2🪙.', 'carro'],
  ['egito_guarda_real', 'Guarda Real', 'egito', 5, 1, 4, { def: 1, wonderHere: 2 }, 'Só na defesa. +2 se o território tiver Maravilha.', 'guarda_real'],
  ['grecia_hoplita', 'Hoplita', 'grecia', 3, 1, 3, { ifMoreHand: 1 }, '+1 se você tiver mais cartas na mão que o oponente.', 'hoplita'],
  ['grecia_falange', 'Falange', 'grecia', 5, 1, 4, { ifArmies: 3 }, '+1 se você tiver 3+ cartas de exército na mão.', 'falange'],
  ['grecia_peltasta', 'Peltasta', 'grecia', 2, 1, 2, { alt: 1 }, 'Também pode ser usada como tática (custo 1🪙): compre 1 carta.', 'peltasta'],
  ['china_besteiro', 'Besteiro', 'china', 2, 1, 2, { defP: 1 }, '+1 na defesa.', 'besteiro'],
  ['china_soldado_muralha', 'Soldado da Muralha', 'china', 3, 1, 3, { wallHere: 2 }, '+2 se o território tiver Muralha.', 'soldado_muralha'],
  ['china_general', 'General', 'china', 5, 1, 4, { revealDrawDef: 1 }, 'Ao ser revelado na defesa, compre 1 carta.', 'general'],
  ['vikings_berserker', 'Berserker', 'vikings', 3, 1, 3, { atk: 1, defP: -1 }, '+1 atacando; −1 defendendo.', 'berserker'],
  ['vikings_saqueador', 'Saqueador', 'vikings', 2, 1, 2, { winSteal: 1 }, 'Ao vencer, roube 1🪙 do oponente.', 'saqueador'],
  ['vikings_draco', 'Draco', 'vikings', 5, 1, 4, { revealBurn: 1 }, 'Ao ser revelado, o oponente descarta 1 carta de recurso (ou perde 1🪙).', 'draco'],
  ['astecas_jaguar', 'Guerreiro Jaguar', 'astecas', 3, 1, 3, { revealSac: 2 }, 'Ao ser revelado, sacrifica a carta de exército mais fraca da mão para +2.', 'jaguar'],
  ['astecas_aguia', 'Guerreiro Águia', 'astecas', 2, 1, 2, { winDraw: 1 }, 'Ao vencer, compre 1 carta.', 'aguia'],
  ['astecas_sacerdote_guerreiro', 'Sacerdote Guerreiro', 'astecas', 5, 1, 4, { revealPay: 2 }, 'Ao ser revelado, sacrifica 1 carta de recurso (ou 1🪙) para +2.', 'sacerdote_guerreiro'],
  ['franca_mosqueteiro', 'Mosqueteiro', 'franca', 3, 1, 3, { ifTactics: 2 }, '+1 se você tiver 2+ táticas na mão.', 'mosqueteiro'],
  ['franca_artilharia', 'Artilharia', 'franca', 5, 1, 4, { noWall: 1 }, 'Ignora a Muralha do defensor.', 'artilharia'],
  ['franca_engenheiro_cerco', 'Engenheiro de Cerco', 'franca', 2, 1, 2, { revealRaze: 1 }, 'Ao ser revelado atacando, destrói a Muralha do alvo.', 'engenheiro_cerco'],
  ['japao_samurai', 'Samurai', 'japao', 3, 1, 3, { defP: 1, winDefDraw: 1 }, '+1 na defesa; ao vencer na defesa, compre 1 carta.', 'samurai'],
  ['japao_ashigaru', 'Ashigaru', 'japao', 2, 1, 2, { ifArmies: 2 }, '+1 se você tiver 2+ cartas de exército na mão.', 'ashigaru'],
  ['japao_ronin', 'Ronin', 'japao', 5, 1, 4, { revealStrip: 1 }, 'Ao ser revelado, o oponente descarta 1 carta da mão.', 'ronin'],
  ['persia_imortal', 'Imortal', 'persia', 3, 1, 3, { ifRoads: 2 }, '+1 se você tiver 2+ Estradas.', 'imortal'],
  ['persia_arqueiro_persa', 'Arqueiro Persa', 'persia', 2, 1, 2, { roadHere: 1 }, '+1 se o seu território da batalha tiver Estrada.', 'arqueiro_persa'],
  ['persia_cataphract', 'Cataphract', 'persia', 5, 1, 4, { winArmy: 1 }, 'Ao vencer atacando, +1 exército no território tomado.', 'cataphract']
];
// TÁTICA e RECURSO: [id, nome, tipo, civ, custo, qtd, quando, alvo, efeito, params, texto, arte]
// quando: turn (na sua vez) · battle (na escolha secreta da batalha) · both
// alvo: mine (território seu) · enemy (território inimigo) · move (origem e destino seus) · polvora (inimigo vizinho de uma Muralha sua)
const OTHER = [
  ['basico_emboscada', 'Emboscada', 'tatica', 'basico', 2, 2, 'battle', null, 'dice', { reroll: 1, ambush: 1 }, 'Antes da revelação: você vê as cartas do oponente, pode trocar as suas e ainda relança seu menor dado.', 'emboscada'],
  ['basico_reforco', 'Reforço', 'tatica', 'basico', 2, 2, 'turn', null, 'drawArmy', { n: 2 }, 'Compre 2 cartas de exército do seu baralho.', 'reforco'],
  ['basico_retirada', 'Retirada', 'tatica', 'basico', 1, 2, 'battle', null, 'cancel', {}, 'Cancela a batalha na revelação: as cartas voltam para a mão, mas você perde 1🪙.', 'retirada'],
  ['basico_diplomacia', 'Diplomacia', 'tatica', 'basico', 3, 2, 'turn', 'enemy', 'truce', { give: 2 }, 'O dono do território não pode te atacar até a sua próxima vez e ganha 2🪙 seus.', 'diplomacia'],
  ['basico_sabotagem', 'Sabotagem', 'tatica', 'basico', 2, 2, 'turn', 'enemy', 'sabotage', {}, 'O dono do território descarta 1 carta de recurso ou tática.', 'sabotagem'],
  ['basico_marcha_forcada', 'Marcha Forçada', 'tatica', 'basico', 2, 2, 'turn', 'move', 'move', { n: 1, range: 'adj' }, 'Mova 1 exército para um território seu vizinho, sem custo (vale até no meio dos ataques).', 'marcha'],
  ['basico_golpe_de_sorte', 'Golpe de Sorte', 'tatica', 'basico', 2, 2, 'battle', null, 'dice', { reroll: 1 }, 'Relança seu menor dado nesta batalha.', 'sorte'],
  ['basico_maldicao', 'Maldição', 'tatica', 'basico', 2, 2, 'battle', null, 'dice', { oppReroll: 1 }, 'O oponente relança o maior dado dele (vale o novo).', 'maldicao'],
  ['basico_colheita', 'Colheita', 'recurso', 'basico', 0, 6, 'turn', null, 'gold', { g: 2 }, 'Ganhe 2🪙.', 'colheita'],
  ['basico_comercio', 'Comércio', 'recurso', 'basico', 0, 4, 'turn', null, 'gold', { g: 1, draw: 1 }, 'Ganhe 1🪙 e compre 1 carta.', 'comercio'],
  ['basico_tributo', 'Tributo', 'recurso', 'basico', 0, 2, 'turn', null, 'gold', { g: 3, sac: 1 }, 'Ganhe 3🪙, mas descarte 1 carta de exército da mão (a mais fraca).', 'tributo'],
  ['roma_conquista', 'Conquista', 'tatica', 'roma', 4, 1, 'turn', null, 'flag', { f: 'conquista' }, 'Depois de vencer e tomar um território nesta vez, compre 1 carta de recurso.', 'conquista'],
  ['roma_disciplina', 'Disciplina', 'tatica', 'roma', 2, 1, 'battle', null, 'dice', { plus: 1 }, 'Seus dados nesta batalha têm +1 (máx. 6).', 'disciplina'],
  ['roma_senado', 'Senado', 'tatica', 'roma', 3, 1, 'turn', null, 'draw', { n: 2, discard: 1 }, 'Compre 2 cartas; a mais barata da mão vai para o descarte.', 'senado'],
  ['mongolia_terror', 'Terror', 'tatica', 'mongolia', 2, 1, 'battle', null, 'dice', { terror: 1 }, 'O oponente descarta a carta de exército mais fraca que escolheu e rola 1 dado a menos (mín. 1).', 'terror'],
  ['mongolia_yam', 'Yam', 'tatica', 'mongolia', 3, 1, 'turn', 'move', 'move', { n: 1, range: 'adj', draw: 1 }, 'Compre 1 carta e mova 1 exército para um vizinho seu, sem custo.', 'yam'],
  ['mongolia_cerco_rapido', 'Cerco Rápido', 'tatica', 'mongolia', 3, 1, 'battle', null, 'dice', { noWall: 1 }, 'Ignora a Muralha do defensor nesta batalha.', 'cerco_rapido'],
  ['egito_construir_maravilha', 'Construir Maravilha', 'tatica', 'egito', 5, 1, 'turn', 'mine', 'build', { b: 'wonder' }, 'Maravilha num território seu: +1🪙 por vez (máx. 2).', 'maravilha'],
  ['egito_inundacao_nilo', 'Inundação do Nilo', 'tatica', 'egito', 2, 1, 'turn', null, 'gold', { g: 3, nile: 1 }, 'Ganhe 3🪙. Na sua próxima vez, todas as cartas custam +1.', 'nilo'],
  ['egito_sacerdote', 'Sacerdote', 'tatica', 'egito', 3, 1, 'turn', null, 'drawTactic', { n: 1 }, 'Compre 1 tática do seu baralho; ela custa 1 a menos nesta vez. Se for de dados, seus dados ganham +1 na próxima batalha.', 'sacerdote'],
  ['grecia_agora', 'Ágora', 'tatica', 'grecia', 2, 1, 'turn', null, 'swap', { n: 1 }, 'Troque 1 carta da mão com o baralho: a mais fraca vai para o descarte e você compra 1.', 'agora'],
  ['grecia_filosofia', 'Filosofia', 'tatica', 'grecia', 3, 1, 'turn', null, 'draw', { n: 1, look: 2 }, 'Olhe 2 cartas: fica com a melhor, a outra vai para o fundo.', 'filosofia'],
  ['grecia_alianca_helenica', 'Aliança Helênica', 'tatica', 'grecia', 4, 1, 'battle', null, 'dice', { extra: 1, ally: 1 }, 'Um terceiro jogador vira aliado: não pode te atacar nesta rodada, o exército mais forte da mão dele luta com você e você rola o dado dele (1 a mais).', 'alianca'],
  ['china_construir_muralha', 'Construir Muralha', 'tatica', 'china', 4, 1, 'turn', 'mine', 'build', { b: 'wall' }, 'Muralha num território seu: +2 no maior dado de defesa lá.', 'muralha'],
  ['china_polvora', 'Pólvora', 'tatica', 'china', 3, 1, 'turn', 'polvora', 'polvora', { n: 3 }, 'Gasta 1 Muralha sua: um inimigo vizinho dela perde 3 exércitos (fica 1).', 'polvora'],
  ['china_mandato_ceu', 'Mandato do Céu', 'tatica', 'china', 2, 1, 'turn', null, 'draw', { n: 1, armyBoost: 1 }, 'Compre 1 carta; se for de exército, nesta vez suas cartas ganham +1 de poder e seus dados +1 na próxima batalha.', 'mandato'],
  ['vikings_saque', 'Saque', 'tatica', 'vikings', 2, 1, 'turn', null, 'flag', { f: 'saque' }, 'Na próxima conquista desta vez, roube 2🪙 do defensor.', 'saque'],
  ['vikings_furia_nordica', 'Fúria Nórdica', 'tatica', 'vikings', 3, 1, 'turn', null, 'flag', { f: 'furia' }, 'Nesta vez, atacando: suas cartas +1 e seus dados +1. Até a sua próxima vez você não pode usar cartas na defesa.', 'furia'],
  ['vikings_longship', 'Longship', 'tatica', 'vikings', 3, 1, 'turn', 'move', 'move', { n: 2, range: 'coast' }, 'Mova 2 exércitos para um território seu costeiro (com rota por mar), sem custo.', 'longship'],
  ['astecas_sacrificio_ritual', 'Sacrifício Ritual', 'tatica', 'astecas', 2, 1, 'both', null, 'ritual', { rerollAll: 1, g: 3, draw: 1 }, 'Na sua vez: sacrifique 1 exército da mão, ganhe 3🪙 e compre 1. Na batalha: relance todos os seus dados (fica o melhor de cada).', 'ritual'],
  ['astecas_flor_canto', 'Flor e Canto', 'tatica', 'astecas', 3, 1, 'turn', null, 'draw', { n: 2, boostBoth: 1 }, 'Compre 2 cartas; se as duas forem de exército, cada uma ganha +1 de poder nesta vez.', 'flor'],
  ['astecas_pressagio', 'Presságio', 'tatica', 'astecas', 2, 1, 'turn', null, 'draw', { n: 1, look: 3 }, 'Olhe 3 cartas do topo: fica com a melhor, as outras vão para o fundo.', 'pressagio'],
  ['franca_diplomacia_francesa', 'Diplomacia Francesa', 'tatica', 'franca', 2, 1, 'turn', 'enemy', 'truce', { take: 1 }, 'O dono do território não pode te atacar até a sua próxima vez, e você ganha 1🪙 dele.', 'diplomacia_fr'],
  ['franca_cerco', 'Cerco', 'tatica', 'franca', 3, 1, 'battle', null, 'dice', { oppLess: 1, noWall: 1 }, 'Ignora a Muralha e o oponente rola 1 dado a menos (mín. 1).', 'cerco'],
  ['franca_tratado', 'Tratado', 'tatica', 'franca', 4, 1, 'turn', 'enemy', 'treaty', { n: 2 }, 'Você e o dono do território compram 2 cartas e não se atacam por 2 rodadas.', 'tratado'],
  ['japao_seppuku', 'Seppuku', 'tatica', 'japao', 1, 1, 'turn', null, 'ritual', { g: 1, draw: 2 }, 'Sacrifique 1 exército da mão: compre 2 cartas e ganhe 1🪙.', 'seppuku'],
  ['japao_bushido', 'Bushido', 'tatica', 'japao', 3, 1, 'battle', null, 'dice', { defOnly: 1, plus: 1, cardPlus: 2 }, 'Só na defesa: suas cartas ganham +2 e seus dados +1.', 'bushido'],
  ['japao_contra_ataque', 'Contra-ataque', 'tatica', 'japao', 2, 1, 'battle', null, 'dice', { defOnly: 1, counter: 2 }, 'Só na defesa: se você perder a batalha, o atacante perde 2 exércitos (fica 1).', 'contra'],
  ['persia_estrada_real', 'Estrada Real', 'tatica', 'persia', 3, 1, 'turn', 'mine', 'build', { b: 'road' }, 'Estrada num território seu: +1 no maior dado das batalhas de lá e remanejo livre entre Estradas.', 'estrada'],
  ['persia_satrapa', 'Sátrapa', 'tatica', 'persia', 2, 1, 'turn', null, 'draw', { n: 1, resGold: 1 }, 'Compre 1 carta; se for de recurso, ganhe 1🪙.', 'satrapa'],
  ['persia_guerra_manobra', 'Guerra de Manobra', 'tatica', 'persia', 3, 1, 'turn', 'move', 'move', { n: 2, range: 'adj', roadDraw: 1 }, 'Mova até 2 exércitos para um vizinho seu, sem custo; se o destino tiver Estrada, compre 1.', 'manobra']
];
// ---------- fonte da verdade: cartas.json (o arquivo do dono, sem mexer) ----------
// Nome, tipo, civilização, custo, poder, efeito, efeito_dados e quantidade vêm de lá; as tabelas acima
// só dizem COMO cada carta funciona no mapa (alvo, quando joga, efeito no jogo, arte).
const CIV_ID = { basico: 'basico', 'Roma': 'roma', 'Mongólia': 'mongolia', 'Egito': 'egito', 'Grécia': 'grecia', 'China': 'china', 'Vikings': 'vikings', 'Astecas': 'astecas', 'França': 'franca', 'Japão': 'japao', 'Pérsia': 'persia' };
function loadSource() {
  const fs = require('fs'), path = require('path');
  const raw = fs.readFileSync(path.join(__dirname, 'cartas.json'), 'utf8');
  // o arquivo tem comentários // (não é JSON puro): tira só na leitura
  const clean = raw.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n').replace(/,(\s*[\]}])/g, '$1');
  return JSON.parse(clean).cartas;
}
const SOURCE = loadSource();
const CARDS = {};
ARMY.forEach(([id, nome, civ, custo, q, pw, cb, txt, art]) => { CARDS[id] = { id, nome, tipo: 'exercito', civ, custo, q, pw, cb, txt, art, when: 'turn', tgt: 'mine', fx: 'recruit', n: Math.max(1, pw) }; });
OTHER.forEach(([id, nome, tipo, civ, custo, q, when, tgt, fx, p, txt, art]) => { CARDS[id] = { id, nome, tipo, civ, custo, q, when, tgt, fx, p, txt, art }; });
// junta: os campos do cartas.json mandam
for (const c of SOURCE) {
  const L = CARDS[c.id];
  if (!L) throw new Error('cartas.json: falta a regra da carta ' + c.id);
  Object.assign(L, { nome: c.nome, tipo: c.tipo, civilizacao: c.civilizacao, civ: CIV_ID[c.civilizacao] || c.civilizacao, custo: c.custo, poder: c.poder, efeito: c.efeito, efeito_dados: c.efeito_dados, quantidade: c.quantidade, q: c.quantidade });
  if (L.tipo === 'exercito') { L.pw = c.poder; L.n = Math.max(1, c.poder); }
}
Object.keys(CARDS).forEach(id => { if (!SOURCE.some(c => c.id === id)) throw new Error('carta inventada fora do cartas.json: ' + id); });

// baralho inicial (como no script do usuário): as 6 exclusivas + 14 básicas = 20 cartas
const START_BASICS = ['basico_recruta', 'basico_recruta', 'basico_recruta', 'basico_recruta', 'basico_infantaria', 'basico_infantaria',
  'basico_arqueiro', 'basico_cavaleiro', 'basico_colheita', 'basico_colheita', 'basico_emboscada', 'basico_golpe_de_sorte', 'basico_colheita', 'basico_comercio'];
const startDeck = civ => [...Object.values(CARDS).filter(c => c.civ === civ).map(c => c.id), ...START_BASICS];
// mercado comum: as básicas com as quantidades da especificação
const marketDeck = () => Object.values(CARDS).filter(c => c.civ === 'basico').flatMap(c => Array(c.q).fill(c.id));

// regras da especificação (renda 1, teto 12, mão 7, 2 ações, mover custa 1) + o que o mapa pede
const RULES = { startGold: 3, income: 1, cap: 12, hand: 7, draw: 2, startHand: 5, maxWonders: 2, wall: 2, road: 1, actions: 2, moveCost: 1, marketShow: 5, maxBuys: 2, pickMs: 20000, reactMs: 12000, adjustMs: 12000, maxTactics: 2, gloryTarget: 60, gloryPerTerr: 3, gloryRegions: 4 };

module.exports = { CIVS, CARDS, START_BASICS, startDeck, marketDeck, RULES };
