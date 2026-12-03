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
// k: start pay gain loss tax baby job marry house fork end
const PAY = () => ({ k: 'pay', name: 'Dia do pagamento', icon: '💰' });
// os valores das casas de evento são multiplicados por 4 (pesam de verdade perto dos salários)
const G = (name, icon, amt) => ({ k: 'gain', name, icon, amt: amt * 4 });
const L = (name, icon, amt) => ({ k: 'loss', name, icon, amt: amt * 4 });
const TAX = () => ({ k: 'tax', name: 'Leão do imposto', icon: '🦁' });
const BABY = (twins) => ({ k: 'baby', name: twins ? 'Gêmeos!' : 'Nasceu um cria!', icon: twins ? '👶👶' : '👶', n: twins ? 2 : 1 });

// trechos: cada um vira uma fila de casas desenhada numa linha (x1 → x2, altura y)
const SEGMENTS = [
  { id: 'inicio', y: 110, x1: 50, x2: 50, spaces: [{ k: 'start', name: 'Início', icon: '🚦' }] },
  { id: 'facul', y: 66, x1: 125, x2: 630, spaces: [
    G('Bolsa de estudos', '🎓', 10), PAY(), L('Livros caros', '📚', 6), G('Estágio', '🧑‍💻', 8),
    L('Festa da república', '🎉', 4), PAY(), G('Monitoria', '✏️', 5), L('Formatura', '🎓', 8)] },
  { id: 'trampo', y: 154, x1: 125, x2: 630, spaces: [
    PAY(), G('Hora extra', '⏰', 6), PAY(), L('Uniforme novo', '👕', 3), G('Gorjeta boa', '💵', 5)] },
  { id: 'meioA', y: 110, x1: 700, x2: 945, spaces: [
    { k: 'job', name: 'Primeiro emprego', icon: '💼' }, G('Vendeu o videogame antigo', '🎮', 5), PAY(), L('Multa de trânsito', '🚨', 5)] },
  { id: 'meioB', y: 280, x1: 945, x2: 55, spaces: [
    G('Freela no fim de semana', '🛠️', 8), PAY(), L('Celular caiu no mar', '📱', 8), { k: 'marry', name: 'Juntar os trapos', icon: '💍' },
    BABY(false), G('Ganhou no bolão do trampo', '🎰', 10), TAX(), PAY(), L('Conserto do carro', '🔧', 10),
    BABY(true), G('Funcionário do mês', '🏅', 12), PAY()] },
  { id: 'meioC', y: 450, x1: 55, x2: 140, spaces: [
    { k: 'house', name: 'Casa própria', icon: '🔑' }, { k: 'fork', name: 'Ficar ou morar fora?', icon: '🧭' }] },
  { id: 'brasil', y: 410, x1: 210, x2: 700, spaces: [
    PAY(), G('Churrasco com a família', '🍖', 4), L('Enchente na garagem', '🌧️', 12), PAY(), G('Viralizou na internet', '📈', 15), BABY(false), L('Festa de aniversário', '🎂', 6)] },
  { id: 'fora', y: 490, x1: 205, x2: 745, spaces: [
    L('Passagem só de ida', '✈️', 15), PAY(), G('Salário em euro', '💶', 25), L('Aluguel em Lisboa', '🏙️', 18),
    G('Bico de verão no Algarve', '🏝️', 12), PAY(), L('Frio da Bélgica: casaco novo', '🧥', 6), G('Waffle viral em Bruxelas', '🧇', 14),
    BABY(false), L('Passagem pro Natal', '🎄', 10), PAY()] },
  { id: 'meioD', y: 450, x1: 810, x2: 945, spaces: [G('Restituição do imposto', '🧾', 6), PAY(), L('Dentista', '🦷', 7)] },
  { id: 'meioE', y: 625, x1: 945, x2: 150, spaces: [
    G('Show lotado da sua banda', '🎸', 20), PAY(), BABY(false), L('Reforma da casa', '🧱', 14), TAX(), PAY(),
    G('Herança da tia', '👵', 18), L('Delivery todo dia', '🍔', 5), PAY(), G('Promoção no trabalho', '📊', 15),
    L('Carro novo', '🚗', 20), BABY(false), PAY()] },
  { id: 'fim', y: 625, x1: 60, x2: 60, spaces: [{ k: 'end', name: 'Aposentadoria', icon: '🏁' }] }
];

// liga os trechos: inicio → facul/trampo → meioA → meioB → meioC (casa, bifurcação) → brasil/fora → meioD → meioE → fim
const LINKS = [['inicio', ['facul', 'trampo']], ['facul', ['meioA']], ['trampo', ['meioA']], ['meioA', ['meioB']], ['meioB', ['meioC']],
  ['meioC', ['brasil', 'fora']], ['brasil', ['meioD']], ['fora', ['meioD']], ['meioD', ['meioE']], ['meioE', ['fim']]];
const STOPS = new Set(['job', 'marry', 'house', 'fork', 'end']);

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

module.exports = { BOARD, CAREERS, HOUSES, MODES, validate };
