// Corre da Vida: a estrada como DADOS (casas, bifurcações, profissões, casas para comprar e posições do desenho).
// O servidor (vida.js), os bots e a tela leem tudo daqui. Dinheiro em "mil" ($30 = 30 mil).

const CAREERS = [
  { id: 'motoboy', name: 'Motoboy de app', icon: '🛵', salary: 30, degree: false },
  { id: 'influencer', name: 'Influencer', icon: '🤳', salary: 35, degree: false },
  { id: 'caminhoneiro', name: 'Caminhoneiro', icon: '🚛', salary: 40, degree: false },
  { id: 'agente', name: 'Agente de trânsito', icon: '👮', salary: 40, degree: false },
  { id: 'dj', name: 'DJ', icon: '🎧', salary: 45, degree: false },
  { id: 'chef', name: 'Chef de cozinha', icon: '🧑‍🍳', salary: 50, degree: false },
  { id: 'futsal', name: 'Jogador de futsal', icon: '⚽', salary: 55, degree: false },
  { id: 'professora', name: 'Professora', icon: '👩‍🏫', salary: 55, degree: true },
  { id: 'enfermeira', name: 'Enfermeira', icon: '🩺', salary: 65, degree: true },
  { id: 'programador', name: 'Programador', icon: '💻', salary: 80, degree: true },
  { id: 'advogada', name: 'Advogada', icon: '⚖️', salary: 90, degree: true },
  { id: 'medica', name: 'Médica', icon: '🥼', salary: 100, degree: true }
];

const HOUSES = [
  { id: 'kitnet', name: 'Kitnet no centro', icon: '🏢', price: 100 },
  { id: 'ape', name: 'Apê com varanda', icon: '🏬', price: 500 },
  { id: 'serra', name: 'Casa na Serra', icon: '🏡', price: 750 },
  { id: 'praia', name: 'Casa de praia', icon: '🏖️', price: 400 },
  { id: 'bruxelas', name: 'Casa em Bruxelas', icon: '🧇', price: 450 },
  { id: 'lisboa', name: 'Apê em Lisboa', icon: '🚋', price: 500 },
  { id: 'mansao', name: 'Mansão com piscina', icon: '🏰', price: 750 }
];

// como se vence (o anfitrião escolhe ao criar a mesa)
const MODES = {
  rico: { name: 'Mais rico vence', short: 'Mais rico', hint: 'Todo mundo se aposenta; vence quem tiver mais (dinheiro + casa − dívidas).' },
  aposta: { name: 'Tudo ou nada', short: 'Tudo ou nada', hint: 'No fim, escolha: aposentadoria tranquila (+$20) ou aposta em 2 números da roleta (acertou dobra, errou perde metade).' },
  juizo: { name: 'Juízo Final', short: 'Juízo Final', hint: 'No fim, escolha: aposentadoria tranquila ou o Juízo Final: escolha 1 número; acertou, vence na hora; errou, falência.' }
};

// ---------------------------------------------------------------- casas da estrada
// k: start pay gain loss tax baby job marry house fork end · etapa 2: surp (carta surpresa), mom (momento), inv (investimento), v40 (virada dos 40)
const PAY = () => ({ k: 'pay', name: 'Dia do pagamento', icon: '💰' });
// os valores das casas de evento são multiplicados por 4 (pesam de verdade perto dos salários)
const G = (name, icon, amt) => ({ k: 'gain', name, icon, amt: amt * 4 });
const L = (name, icon, amt) => ({ k: 'loss', name, icon, amt: amt * 4 });
const TAX = () => ({ k: 'tax', name: 'Leão do imposto', icon: '🦁' });
const BABY = (twins) => ({ k: 'baby', name: twins ? 'Gêmeos (ou 2 pets)!' : 'Cria ou pet?', icon: twins ? '👶👶' : '👶', n: twins ? 2 : 1 });
const SURP = () => ({ k: 'surp', name: 'Surpresa!', icon: '🎁' });
const MOM = () => ({ k: 'mom', name: 'Momento inesquecível', icon: '📸' });
const INV = () => ({ k: 'inv', name: 'Investimento', icon: '📈' });

// trechos: cada um vira uma fila de casas desenhada numa linha (x1 → x2, altura y)
const SEGMENTS = [
  { id: 'inicio', y: 110, x1: 50, x2: 50, spaces: [{ k: 'start', name: 'Início', icon: '🚦' }] },
  { id: 'facul', y: 66, x1: 125, x2: 630, spaces: [
    G('Bolsa de estudos', '🎓', 10), PAY(), L('Livros caros', '📚', 6), G('Estágio', '🧑‍💻', 8),
    MOM(), PAY(), SURP(), L('Formatura', '🎓', 8)] },
  { id: 'trampo', y: 154, x1: 125, x2: 630, spaces: [
    PAY(), G('Hora extra', '⏰', 6), SURP(), PAY(), L('Uniforme novo', '👕', 3), G('Gorjeta boa', '💵', 5)] },
  { id: 'meioA', y: 110, x1: 700, x2: 945, spaces: [
    { k: 'job', name: 'Primeiro emprego', icon: '💼' }, G('Vendeu o videogame antigo', '🎮', 5), PAY(), L('Multa de trânsito', '🚨', 5)] },
  { id: 'meioB', y: 280, x1: 945, x2: 55, spaces: [
    G('Freela no fim de semana', '🛠️', 8), PAY(), SURP(), { k: 'marry', name: 'Juntar os trapos', icon: '💍' },
    BABY(false), INV(), TAX(), PAY(), L('Conserto do carro', '🔧', 10),
    BABY(true), MOM(), PAY()] },
  { id: 'meioC', y: 450, x1: 55, x2: 140, spaces: [
    { k: 'house', name: 'Casa própria', icon: '🔑' }, { k: 'fork', name: 'Ficar ou morar fora?', icon: '🧭' }] },
  { id: 'brasil', y: 410, x1: 210, x2: 700, spaces: [
    PAY(), MOM(), L('Enchente na garagem', '🌧️', 12), PAY(), SURP(), BABY(false), G('Viralizou na internet', '📈', 15)] },
  { id: 'fora', y: 490, x1: 205, x2: 745, spaces: [
    L('Passagem só de ida', '✈️', 15), PAY(), G('Salário em euro', '💶', 25), L('Aluguel em Lisboa', '🏙️', 18),
    SURP(), PAY(), MOM(), G('Waffle viral em Bruxelas', '🧇', 14),
    BABY(false), L('Passagem pro Natal', '🎄', 10), PAY()] },
  { id: 'meioD', y: 450, x1: 810, x2: 945, spaces: [G('Restituição do imposto', '🧾', 6), PAY(), INV()] },
  { id: 'meioE', y: 625, x1: 945, x2: 150, spaces: [
    { k: 'v40', name: 'Virada dos 40', icon: '🎂' }, G('Show lotado da sua banda', '🎸', 20), PAY(), BABY(false), L('Reforma da casa', '🧱', 14), TAX(), PAY(),
    MOM(), SURP(), PAY(), G('Promoção no trabalho', '📊', 15),
    L('Carro novo', '🚗', 20), BABY(false), PAY()] },
  { id: 'fim', y: 625, x1: 60, x2: 60, spaces: [{ k: 'end', name: 'Aposentadoria', icon: '🏁' }] }
];

// ---------------------------------------------------------------- etapa 2: cartas
// Surpresa: o efeito vale na hora. cash = ganha/paga; all = cada um dos outros manda (ou você paga a cada um);
// perKid/perPet = por cria/pet; salary = muda o salário; again = gira de novo; pet = ganha pet; mom = ganha momento; gamble = roleta (6+ ganha)
const SURPRISES = [
  { t: 'Achou dinheiro na calça velha', icon: '👖', cash: 20 },
  { t: 'Pneu furou subindo a Serra', icon: '🛞', cash: -20 },
  { t: 'Ganhou a rifa da quermesse', icon: '🎟️', cash: 40 },
  { t: 'Vaquinha da galera pra você', icon: '🤝', all: 8 },
  { t: 'A rodada é sua! Paga pra cada um', icon: '🍻', all: -6 },
  { t: 'Material escolar dos crias', icon: '🎒', perKid: -10 },
  { t: 'Os crias venderam limonada', icon: '🍋', perKid: 12 },
  { t: 'O pet comeu o sofá', icon: '🛋️', perPet: -10 },
  { t: 'Seu pet virou influencer', icon: '🐶', perPet: 20 },
  { t: 'Aumento surpresa no trampo', icon: '📈', salary: 5 },
  { t: 'Cortaram o seu bônus', icon: '✂️', salary: -5 },
  { t: 'Vento a favor: gire de novo!', icon: '🌬️', again: true },
  { t: 'Embalou: gire de novo!', icon: '🚀', again: true },
  { t: 'Um vira-lata caramelo te adotou', icon: '🐕', pet: 1 },
  { t: 'Viagem relâmpago com a galera', icon: '🚐', mom: 1 },
  { t: 'Acertou o placar no bolão da Copa', icon: '⚽', cash: 60 },
  { t: 'Malha fina da Receita', icon: '🧾', cash: -40 },
  { t: 'Colocou tudo numa cripto aleatória', icon: '🪙', gamble: [80, -40] },
  { t: 'Apostou no cavalo azarão', icon: '🐎', gamble: [60, -30] },
  { t: 'Celular caiu no mar', icon: '📱', cash: -32 },
  { t: 'Ganhou no bolão do trampo', icon: '🎰', cash: 40 },
  { t: 'Funcionário do mês', icon: '🏅', cash: 48 }
];

// Momentos: lembranças que valem dinheiro no fim (o valor só aparece na aposentadoria)
const MOMENTS = [
  ['Pôr do sol na Pedra do Sino', '🌄'], ['Final da Copa com a galera', '⚽'], ['Mochilão pela Europa', '🎒'], ['Pescaria com o coroa', '🎣'],
  ['Churrasco de domingo que virou lenda', '🍖'], ['Viagem pra Jamaica', '🇯🇲'], ['Pular de paraquedas', '🪂'], ['Noite de pôquer histórica', '🃏'],
  ['Réveillon em Copacabana', '🎆'], ['Show de reggae na praia', '🎤'], ['Travessia da Serra dos Órgãos', '🥾'], ['Natal com a família toda', '🎄'],
  ['Primeira vitória no kart', '🏎️'], ['Fado em Alfama', '🎶'], ['Cerveja na Grand-Place', '🍺'], ['Maracanã lotado', '🏟️'],
  ['Ensinou o cria a andar de bicicleta', '🚲'], ['Mergulho em Arraial do Cabo', '🤿'], ['Aurora boreal', '🌌'], ['Cesta de três no último segundo', '🏀']
];
const MOMENT_VALUES = [20, 30, 30, 40, 40, 50, 60, 80];
const INVEST = { cost: 30, pay: 25 };   // compra um número; cada vez que alguém tira esse número na roleta, recebe
const V40 = [
  { id: 'troca', label: 'Mudar de carreira', icon: '🔄', hint: 'Sorteia 2 profissões novas: pode ganhar mais… ou menos' },
  { id: 'crise', label: 'Crise dos 40', icon: '🏎️', hint: 'Compra um carro esportivo: paga $40 e ganha 2 momentos' },
  { id: 'firme', label: 'Seguir firme', icon: '🧱', hint: 'Experiência conta: +$10 no salário' }
];

// liga os trechos: inicio → facul/trampo → meioA → meioB → meioC (casa, bifurcação) → brasil/fora → meioD → meioE → fim
const LINKS = [['inicio', ['facul', 'trampo']], ['facul', ['meioA']], ['trampo', ['meioA']], ['meioA', ['meioB']], ['meioB', ['meioC']],
  ['meioC', ['brasil', 'fora']], ['brasil', ['meioD']], ['fora', ['meioD']], ['meioD', ['meioE']], ['meioE', ['fim']]];
const STOPS = new Set(['job', 'marry', 'house', 'fork', 'v40', 'end']);

function buildBoard() {
  const cells = [];
  const first = {}, last = {};
  for (const seg of SEGMENTS) {
    const n = seg.spaces.length;
    seg.spaces.forEach((sp, k) => {
      const t = n === 1 ? 0 : k / (n - 1);
      const id = cells.length;
      cells.push({ ...sp, id, seg: seg.id, x: Math.round(seg.x1 + (seg.x2 - seg.x1) * t), y: seg.y, next: [], stop: STOPS.has(sp.k) });
      if (k === 0) first[seg.id] = id;
      if (k > 0) cells[id - 1].next.push(id);
      last[seg.id] = id;
    });
  }
  for (const [from, tos] of LINKS) cells[last[from]].next.push(...tos.map(t => first[t]));
  // a bifurcação do começo é escolhida antes da primeira girada (faculdade ou trampo)
  const forkOpts = { [first.inicio]: [{ label: 'Faculdade', icon: '🎓', hint: 'Empréstimo de $40 · recebe depois · profissões com diploma' }, { label: 'Trampo direto', icon: '🛠️', hint: 'Começa a ganhar já · profissões sem diploma' }],
    [last.meioC]: [{ label: 'Ficar no Brasil', icon: '🇧🇷', hint: 'Caminho curto e tranquilo' }, { label: 'Morar fora', icon: '✈️', hint: 'Caminho longo: ganha em euro, mas gasta mais' }] };
  return { cells, start: first.inicio, end: last.fim, forkOpts, W: 1000, H: 700 };
}

const BOARD = buildBoard();

// confere a estrada: todo caminho chega ao fim, bifurcações com 2 saídas e opções
function validate(B = BOARD) {
  const err = [];
  B.cells.forEach(c => {
    if (c.k !== 'end' && !c.next.length) err.push(`casa ${c.id} sem saída`);
    if (c.next.length > 1 && !B.forkOpts[c.id]) err.push(`bifurcação ${c.id} sem opções`);
    if ((c.k === 'gain' || c.k === 'loss') && !(c.amt > 0)) err.push(`casa ${c.id} sem valor`);
  });
  const seen = new Set(), stack = [B.start];
  while (stack.length) { const i = stack.pop(); if (seen.has(i)) continue; seen.add(i); stack.push(...B.cells[i].next); }
  if (seen.size !== B.cells.length) err.push('casas fora do caminho');
  return err;
}

module.exports = { BOARD, CAREERS, HOUSES, MODES, SURPRISES, MOMENTS, MOMENT_VALUES, INVEST, V40, validate };
