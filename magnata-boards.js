// Magnata: registro de tabuleiros. Cada tabuleiro é só DADOS (casas, grupos, preços, cartas,
// cantos, dinheiro e tema visual); o motor (magnata.js), os bots e o desenho leem tudo daqui.
// Regras iguais em todos: cantos em 0, N/4, N/2 e 3N/4; grupos de 2 ou 3 no mesmo lado
// (o primeiro e o último com 2); 4 transportes no meio de cada lado; 2 companhias; 2 impostos.
// validateBoard() confere tudo isso ao carregar.

const r10 = v => Math.round(v / 10) * 10;
// aluguéis proporcionais ao preço (a mesma conta que o clássico sempre usou)
const rentsFor = price => { const f = 0.6 + 0.4 * price / 400; return [Math.max(2, Math.round(price * 0.1 / 2) * 2), ...[0.5, 1.5, 3.3, 4.2, 5.2].map(m => r10(price * m * f))]; };

// ------------------------------------------------------------------ CLÁSSICO (igual ao de sempre)
function classico() {
  const GROUPS = [
    { name: 'Teresópolis', color: '#8b5a2b', house: 50 }, { name: 'Serra', color: '#7cc8f0', house: 50 },
    { name: 'Rio de Janeiro', color: '#e0559b', house: 100 }, { name: 'Porto', color: '#f08a2c', house: 100 },
    { name: 'Bruxelas', color: '#e0383e', house: 150 }, { name: 'Lisboa', color: '#f2cc2f', house: 150 },
    { name: 'Lisboa Nobre', color: '#2f9e5a', house: 200 }, { name: 'Luxo', color: '#2b4fb3', house: 200 }
  ];
  const P = (name, g, price, city, icon) => ({ k: 'prop', name, g, price, city, icon });
  const cells = [
    { k: 'go', name: 'Início', icon: '🏁' },
    P('Várzea', 0, 60, 'Teresópolis', '🏘️'), { k: 'chest', name: 'Surpresa' }, P('Feirinha do Alto', 0, 60, 'Teresópolis', '🧺'),
    { k: 'tax', name: 'Imposto de Renda', amount: 200, icon: '💸' }, { k: 'rail', name: 'Aeroporto do Galeão', price: 200, city: 'Rio de Janeiro', icon: '✈️' },
    P('Agriões', 1, 100, 'Teresópolis', '🌿'), { k: 'chance', name: 'Sorte' }, P('Soberbo', 1, 100, 'Teresópolis', '🌄'), P('Dedo de Deus', 1, 120, 'Teresópolis', '⛰️'),
    { k: 'jail', name: 'Prisão', icon: '🚔' },
    P('Lapa', 2, 140, 'Rio de Janeiro', '🎶'), { k: 'util', name: 'Companhia de Luz', price: 150, icon: '💡' }, P('Copacabana', 2, 140, 'Rio de Janeiro', '🏖️'), P('Ipanema', 2, 160, 'Rio de Janeiro', '🌅'),
    { k: 'rail', name: 'Estação de São Bento', price: 200, city: 'Porto', icon: '🚂' },
    P('Ribeira', 3, 180, 'Porto', '⛵'), { k: 'chest', name: 'Surpresa' }, P('Foz do Douro', 3, 180, 'Porto', '🌊'), P('Avenida dos Aliados', 3, 200, 'Porto', '🏛️'),
    { k: 'free', name: 'Descanso', icon: '🏖️' },
    P('Ixelles', 4, 220, 'Bruxelas', '🍺'), { k: 'chance', name: 'Sorte' }, P('Atomium', 4, 220, 'Bruxelas', '⚛️'), P('Grand-Place', 4, 240, 'Bruxelas', '🏰'),
    { k: 'rail', name: 'Metro de Lisboa', price: 200, city: 'Lisboa', icon: '🚇' },
    P('Alfama', 5, 260, 'Lisboa', '🎸'), P('Bairro Alto', 5, 260, 'Lisboa', '🍷'), { k: 'util', name: 'Águas da Serra', price: 150, icon: '🚰' }, P('Belém', 5, 280, 'Lisboa', '🥧'),
    { k: 'gojail', name: 'Vá para a prisão', icon: '👮' },
    P('Chiado', 6, 300, 'Lisboa', '☕'), P('Avenida da Liberdade', 6, 300, 'Lisboa', '🛍️'), { k: 'chest', name: 'Surpresa' }, P('Cascais', 6, 320, 'Lisboa', '🏝️'),
    { k: 'rail', name: 'Estação Bruxelas-Sul', price: 200, city: 'Bruxelas', icon: '🚄' },
    { k: 'chance', name: 'Sorte' }, P('Leblon', 7, 350, 'Rio de Janeiro', '💎'), { k: 'tax', name: 'Taxa de Luxo', amount: 100, icon: '💸' }, P('Avenue Louise', 7, 400, 'Bruxelas', '👜')
  ];
  cells.forEach(c => { if (c.k === 'chance') c.icon = '🍀'; if (c.k === 'chest') c.icon = '🎁'; });
  const chance = [
    { t: 'Avance até o Início e receba $200.', go: 0 },
    { t: 'Pegue um voo até a Avenue Louise.', go: 39 },
    { t: 'Vá passear em Ixelles. Se passar pelo Início, receba $200.', go: 21 },
    { t: 'Noite de fado: vá para Alfama. Se passar pelo Início, receba $200.', go: 26 },
    { t: 'Vá até o transporte mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Vá até a companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
    { t: 'Volte 3 casas.', back: 3 },
    { t: 'Vá direto para a prisão, sem passar pelo Início.', jail: true },
    { t: 'Habeas corpus! Guarde esta carta para sair da prisão.', jailCard: true },
    { t: 'Você acertou o bolão: receba $150.', cash: 150 },
    { t: 'Multa por estacionar na calçada: pague $25.', cash: -25 },
    { t: 'Reforma geral: pague $25 por casa e $100 por hotel.', repair: [25, 100] },
    { t: 'Você virou síndico do prédio: pague $50 a cada jogador.', payEach: 50 },
    { t: 'Vendeu a coleção de figurinhas: receba $50.', cash: 50 },
    { t: 'Bora pro Porto! Vá até a Estação de São Bento.', go: 15 }
  ];
  const chest = [
    { t: 'Erro do banco a seu favor: receba $200.', cash: 200 },
    { t: 'Consulta no dentista: pague $50.', cash: -50 },
    { t: 'Dividendos das ações: receba $50.', cash: 50 },
    { t: 'Habeas corpus! Guarde esta carta para sair da prisão.', jailCard: true },
    { t: 'Vá direto para a prisão, sem passar pelo Início.', jail: true },
    { t: 'Restituição do imposto: receba $20.', cash: 20 },
    { t: 'É seu aniversário! Cada jogador te dá $10.', collectEach: 10 },
    { t: 'O seguro venceu: receba $100.', cash: 100 },
    { t: 'Conta do hospital: pague $100.', cash: -100 },
    { t: 'Matrícula da escola: pague $50.', cash: -50 },
    { t: 'Freela de fim de semana: receba $25.', cash: 25 },
    { t: 'Obras na rua: pague $40 por casa e $115 por hotel.', repair: [40, 115] },
    { t: 'Ganhou o concurso de churrasco: receba $10.', cash: 10 },
    { t: 'Herança da tia: receba $100.', cash: 100 },
    { t: 'Avance até o Início e receba $200.', go: 0 }
  ];
  return finish({
    id: 'classico', name: 'Clássico dos Crias', short: 'Clássico', emoji: '🏔️', minutes: 60,
    title: 'MAGNATA', sub: 'edição dos crias', startCash: 1500, goBonus: 200, bail: 50, railRent: 25,
    deck: { chance: 'Sorte', chest: 'Surpresa', chanceIcon: '🍀', chestIcon: '🎁' },
    theme: { key: 'classico', center: 'skyline' },
    groups: GROUPS, cells, chance, chest
  });
}

// ------------------------------------------------------------------ montador dos novos tabuleiros
// lados: um texto por lado com o tipo de cada casa entre os cantos
// P imóvel · R transporte · U companhia · C carta de sorte · S carta de surpresa · T imposto
function build(def) {
  const n = def.sides[0].length, N = (n + 1) * 4;
  const cells = [];
  let p = 0, r = 0, u = 0, t = 0;
  const G = def.groups.length;
  // preço de cada grupo: sobe do primeiro ao último, proporcional à escala do tabuleiro
  const gBase = g => r10(def.scale * (60 + 290 * g / (G - 1)));
  const sizes = def.groups.map(x => x.n);
  const gOf = []; sizes.forEach((sz, g) => { for (let k = 0; k < sz; k++) gOf.push([g, k, sz]); });
  def.sides.forEach((side, s) => {
    cells.push({ k: ['go', 'jail', 'free', 'gojail'][s], name: def.corners[s][0], icon: def.corners[s][1] });
    [...side].forEach(ch => {
      if (ch === 'P') {
        const [g, k, sz] = gOf[p]; const [name, icon, city] = def.props[p++];
        const b = gBase(g);
        const price = g === G - 1 && k === sz - 1 ? b + r10(50 * def.scale) : sz === 3 && k === 2 ? Math.min(b + r10(20 * def.scale), gBase(g + 1)) : b;
        cells.push({ k: 'prop', name, icon, city, g, price });
      } else if (ch === 'R') { const [name, icon] = def.rails[r++]; cells.push({ k: 'rail', name, icon, price: r10(200 * def.scale) }); }
      else if (ch === 'U') { const [name, icon] = def.utils[u++]; cells.push({ k: 'util', name, icon, price: r10(150 * def.scale) }); }
      else if (ch === 'T') { const [name, icon, amount] = def.taxes[t++]; cells.push({ k: 'tax', name, icon, amount }); }
      else if (ch === 'C') cells.push({ k: 'chance', name: def.deck.chance, icon: def.deck.chanceIcon });
      else if (ch === 'S') cells.push({ k: 'chest', name: def.deck.chest, icon: def.deck.chestIcon });
      else if (ch === 'W') cells.push({ k: 'wheel', name: def.wheel.name, icon: def.wheel.icon });
      else if (ch === 'M') cells.push({ k: 'coaster', name: def.coaster.name, icon: def.coaster.icon });
      else throw new Error(`${def.id}: tipo de casa desconhecido "${ch}"`);
    });
  });
  if (cells.length !== N) throw new Error(`${def.id}: ${cells.length} casas, esperado ${N}`);
  // casa de cada grupo custa proporcional ao preço do grupo
  const groups = def.groups.map((x, g) => ({ name: x.name, color: x.color, house: r10(gBase(g) * 0.5 + 20 * def.scale) }));
  // cartas: alvos por nome lógico ('fim', 'g3', 'rail2') viram o número da casa
  const firstOf = g => cells.findIndex(c => c.k === 'prop' && c.g === g);
  const lastProp = cells.map((c, i) => (c.k === 'prop' ? i : -1)).filter(i => i >= 0).pop();
  const rails = cells.map((c, i) => (c.k === 'rail' ? i : -1)).filter(i => i >= 0);
  const target = v => (typeof v === 'number' ? v : v === 'fim' ? lastProp : v[0] === 'g' ? firstOf(Number(v.slice(1))) : rails[Number(v.slice(4))]);
  const fix = list => list.map(c => {
    const o = { ...c };
    if (o.go != null) o.go = target(o.go);
    if (o.go != null) o.t = o.t.replace('{casa}', cells[o.go].name);
    return o;
  });
  return finish({ ...def, cells, groups, chance: fix(def.chance), chest: fix(def.chest) });
}

// completa os campos calculados e confere as regras
function finish(B) {
  B.size = B.cells.length;
  B.side = B.size / 4 - 1;
  B.corners = [0, B.size / 4, B.size / 2, (3 * B.size) / 4];
  B.jailPos = B.size / 4;
  B.cells.forEach((c, i) => { c.i = i; if (c.k === 'prop') { c.rent = rentsFor(c.price); c.house = B.groups[c.g].house; } });
  B.gidx = B.groups.map((_, g) => B.cells.filter(c => c.g === g).map(c => c.i));
  B.rails = B.cells.filter(c => c.k === 'rail').map(c => c.i);
  B.utils = B.cells.filter(c => c.k === 'util').map(c => c.i);
  B.railRent = B.railRent || r10(25 * (B.scale || 1));
  B.props = B.cells.filter(c => c.k === 'prop').length;
  return B;
}

// confere as regras mínimas; devolve a lista de problemas (vazia = ok)
function validateBoard(B) {
  const err = [];
  const N = B.cells.length, q = N / 4, sideOf = i => Math.floor(i / q);
  if (N % 4) err.push(`tamanho ${N} não divide em 4 lados`);
  [['go', 0], ['jail', q], ['free', 2 * q], ['gojail', 3 * q]].forEach(([k, i]) => { if (!B.cells[i] || B.cells[i].k !== k) err.push(`canto ${i} deveria ser ${k}`); });
  if (B.cells.filter(c => ['go', 'jail', 'free', 'gojail'].includes(c.k)).length !== 4) err.push('precisa de exatamente 4 cantos');
  const count = k => B.cells.filter(c => c.k === k).length;
  if (count('rail') !== 4) err.push('precisa de 4 transportes');
  B.rails.forEach(i => { if (i % q !== (q / 2)) err.push(`transporte ${i} não está no meio do lado`); });
  if (new Set(B.rails.map(sideOf)).size !== 4) err.push('um transporte em cada lado');
  if (count('util') !== 2) err.push('precisa de 2 companhias');
  if (count('tax') !== 2) err.push('precisa de 2 impostos');
  const cardSides = new Set(B.cells.filter(c => c.k === 'chance' || c.k === 'chest').map(c => sideOf(c.i)));
  if (cardSides.size !== 4) err.push('cartas de Sorte/Surpresa precisam estar nos 4 lados');
  B.gidx.forEach((list, g) => {
    if (list.length < 2 || list.length > 3) err.push(`grupo ${g} com ${list.length} imóveis`);
    if (new Set(list.map(sideOf)).size !== 1) err.push(`grupo ${g} não está todo no mesmo lado`);
    if ((g === 0 || g === B.groups.length - 1) && list.length !== 2) err.push(`o grupo ${g} (primeiro/último) deve ter 2`);
  });
  let last = 0;
  B.cells.forEach(c => {
    if (c.k !== 'prop') return;
    if (c.price < last) err.push(`preço caiu em ${c.name}`);
    last = c.price;
    if (c.rent.join() !== rentsFor(c.price).join()) err.push(`aluguel de ${c.name} fora da conta`);
    if (!c.name || !c.icon) err.push(`casa ${c.i} sem nome ou ícone`);
  });
  for (let g = 1; g < B.gidx.length; g++) if (B.gidx[g][0] < B.gidx[g - 1][B.gidx[g - 1].length - 1]) err.push(`grupo ${g} fora de ordem`);
  [...B.chance, ...B.chest].forEach(c => { if (c.go != null && !(c.go >= 0 && c.go < N)) err.push(`carta com destino inválido: ${c.t}`); });
  if (!B.chance.length || !B.chest.length) err.push('faltam cartas');
  if (!(B.startCash > 0 && B.goBonus > 0)) err.push('dinheiro inicial / bônus do Início');
  // casas especiais (só em alguns tabuleiros): roda da sorte precisa de prêmios; montanha-russa vem em par
  if (count('wheel') && !(B.wheel && Array.isArray(B.wheel.prizes) && B.wheel.prizes.length >= 4)) err.push('roda da sorte sem prêmios');
  if (count('coaster') && count('coaster') !== 2) err.push('montanha-russa precisa de exatamente 2 casas');
  B.cells.forEach(c => { if (!['go', 'jail', 'free', 'gojail', 'prop', 'rail', 'util', 'tax', 'chance', 'chest', 'wheel', 'coaster'].includes(c.k)) err.push(`casa ${c.i} de tipo desconhecido`); });
  return err;
}

// ------------------------------------------------------------------ VOLTA AO MUNDO (40 casas)
const mundo = () => build({
  id: 'mundo', name: 'Volta ao Mundo', short: 'Mundo', emoji: '🌍', minutes: 60,
  title: 'VOLTA AO MUNDO', sub: 'magnata · passaporte carimbado', startCash: 1650, goBonus: 220, bail: 50, scale: 1.1,
  theme: { key: 'mundo', center: 'mapa' },
  corners: [['Embarque', '🛫'], ['Imigração', '🛂'], ['Escala', '☕'], ['Deportado', '🚨']],
  deck: { chance: 'Bilhete', chest: 'Souvenir', chanceIcon: '🎫', chestIcon: '🧳' },
  sides: ['PCPTRPPSP', 'PPUPRPSPP', 'PCPPRPUPP', 'PPCPRTPSP'],
  groups: [
    { name: 'Caribe e Himalaia', color: '#19a79a', n: 2 }, { name: 'América Latina', color: '#a57fdc', n: 3 },
    { name: 'Rota da Seda', color: '#ff7b61', n: 3 }, { name: 'Europa Antiga', color: '#d8a32a', n: 3 },
    { name: 'Hemisfério Sul', color: '#8c3d82', n: 3 }, { name: 'Mediterrâneo', color: '#1f6f78', n: 3 },
    { name: 'Ásia Futurista', color: '#4a63c9', n: 3 }, { name: 'Capitais do Mundo', color: '#9b1c3a', n: 2 }
  ],
  props: [['Havana', '🚗', 'Cuba'], ['Katmandu', '🏔️', 'Nepal'],
    ['Lima', '🦙', 'Peru'], ['Bogotá', '☕', 'Colômbia'], ['Cidade do México', '🌮', 'México'],
    ['Marrakech', '🫖', 'Marrocos'], ['Cairo', '🐪', 'Egito'], ['Istambul', '🕌', 'Turquia'],
    ['Atenas', '🏛️', 'Grécia'], ['Praga', '🏰', 'Tchéquia'], ['Budapeste', '♨️', 'Hungria'],
    ['Cidade do Cabo', '🐧', 'África do Sul'], ['Buenos Aires', '💃', 'Argentina'], ['Sydney', '🦘', 'Austrália'],
    ['Barcelona', '⛪', 'Espanha'], ['Roma', '🍝', 'Itália'], ['Amsterdã', '🌷', 'Holanda'],
    ['Seul', '🎤', 'Coreia do Sul'], ['Singapura', '🦁', 'Singapura'], ['Tóquio', '🗻', 'Japão'],
    ['Paris', '🗼', 'França'], ['Nova York', '🗽', 'EUA']],
  rails: [['Aeroporto de Heathrow', '✈️'], ['Aeroporto de Dubai', '🛩️'], ['Aeroporto de Haneda', '🛬'], ['Aeroporto JFK', '🛫']],
  utils: [['Energia Solar', '☀️'], ['Wi-Fi Global', '📶']],
  taxes: [['Taxa de Embarque', '🧾', 200], ['Excesso de Bagagem', '🧳', 100]],
  chance: [
    { t: 'Volte ao Embarque e receba $220 de milhas.', go: 0 },
    { t: 'Voo direto para {casa}!', go: 'fim' },
    { t: 'Mochilão: vá para {casa}. Se passar pelo Embarque, receba $220.', go: 'g3' },
    { t: 'Festival de lanternas: vá para {casa}. Se passar pelo Embarque, receba $220.', go: 'g6' },
    { t: 'Corra para o aeroporto mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Recarregue tudo na companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
    { t: 'Esqueceu o passaporte no hotel: volte 3 casas.', back: 3 },
    { t: 'Visto vencido! Vá direto para a Imigração, sem passar pelo Embarque.', jail: true },
    { t: 'Visto diplomático! Guarde esta carta para sair da Imigração.', jailCard: true },
    { t: 'Ganhou um concurso de fotos de viagem: receba $150.', cash: 150 },
    { t: 'Perdeu a conexão e pagou outro voo: pague $25.', cash: -25 },
    { t: 'Manutenção dos hotéis: pague $25 por casa e $100 por hotel.', repair: [25, 100] },
    { t: 'Você foi o guia do grupo: pague $50 a cada jogador.', payEach: 50 },
    { t: 'Vendeu suas fotos para uma revista: receba $50.', cash: 50 },
    { t: 'Trem noturno: vá até o {casa}.', go: 'rail1' }
  ],
  chest: [
    { t: 'Câmbio a seu favor: receba $200.', cash: 200 },
    { t: 'Vacina de viagem: pague $50.', cash: -50 },
    { t: 'Reembolso da companhia aérea: receba $50.', cash: 50 },
    { t: 'Visto diplomático! Guarde esta carta para sair da Imigração.', jailCard: true },
    { t: 'Mala suspeita na esteira: vá direto para a Imigração.', jail: true },
    { t: 'Tax free no aeroporto: receba $20.', cash: 20 },
    { t: 'Cartões-postais da galera! Cada jogador te dá $10.', collectEach: 10 },
    { t: 'Seguro-viagem pagou: receba $100.', cash: 100 },
    { t: 'Hospital no exterior: pague $100.', cash: -100 },
    { t: 'Curso de idiomas: pague $50.', cash: -50 },
    { t: 'Freela de tradutor: receba $25.', cash: 25 },
    { t: 'Reforma dos hostels: pague $40 por casa e $115 por hotel.', repair: [40, 115] },
    { t: 'Ganhou no cassino do navio: receba $10.', cash: 10 },
    { t: 'Herança de um tio que mora fora: receba $100.', cash: 100 },
    { t: 'Volte ao Embarque e receba $220.', go: 0 }
  ]
});

// ------------------------------------------------------------------ ROLÊ NOTURNO (32 casas, rápido)
const noturno = () => build({
  id: 'noturno', name: 'Rolê Noturno', short: 'Rolê', emoji: '🌃', minutes: 30,
  title: 'ROLÊ NOTURNO', sub: 'magnata · partida rápida', startCash: 1000, goBonus: 150, bail: 40, scale: 0.7,
  theme: { key: 'noturno', center: 'noite' },
  corners: [['Esquenta', '🍻'], ['Blitz', '🚓'], ['Afterzinho', '🌅'], ['Vai pra Blitz', '🚨']],
  deck: { chance: 'Rolê Aleatório', chest: 'Open Bar', chanceIcon: '🎲', chestIcon: '🍸' },
  sides: ['PCPRPPP', 'PUPRTPS', 'PTPRPUC', 'PPPRPSP'],
  groups: [
    { name: 'Boteco', color: '#ff6a00', n: 2 }, { name: 'Roda de Samba', color: '#ffd400', n: 3 },
    { name: 'Baile', color: '#39ff88', n: 3 }, { name: 'Balada', color: '#00e5ff', n: 3 },
    { name: 'Festival', color: '#ff2fa0', n: 3 }, { name: 'VIP', color: '#b14dff', n: 2 }
  ],
  props: [['Boteco do Zé', '🍺'], ['Pastelaria 24h', '🥟'],
    ['Bar do Karaokê', '🎤'], ['Roda de Samba', '🥁'], ['Forró da Vila', '🪗'],
    ['Pagode na Laje', '🎶'], ['Baile da Quebrada', '🔊'], ['Sertanejo Bar', '🤠'],
    ['Balada Eletrônica', '🎧'], ['Rooftop Bar', '🍸'], ['Show de Rock', '🎸'],
    ['Festival de Verão', '🎪'], ['Camarote VIP', '🥂'], ['Estádio Lotado', '🏟️'],
    ['Festa no Iate', '🛥️'], ['Cobertura Secreta', '🌃']],
  rails: [['Metrô da Madrugada', '🚇'], ['Uber Black', '🚘'], ['Van da Galera', '🚐'], ['Mototáxi', '🛵']],
  utils: [['Gelo & Cia', '🧊'], ['Paredão de Som', '🔊']],
  taxes: [['Couvert Artístico', '🧾', 120], ['Conta do Uber', '💸', 80]],
  chance: [
    { t: 'Volta pro Esquenta e recebe $150 da vaquinha.', go: 0 },
    { t: 'Te colocaram na lista: vá para {casa}.', go: 'fim' },
    { t: 'Bora pra {casa}! Se passar pelo Esquenta, receba $150.', go: 'g3' },
    { t: 'Chame um transporte: vá ao mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Faltou gelo: vá até a companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
    { t: 'Esqueceu o celular no bar: volte 3 casas.', back: 3 },
    { t: 'Foi parado na Blitz! Vá direto, sem passar pelo Esquenta.', jail: true },
    { t: 'Amigo do segurança! Guarde esta carta para sair da Blitz.', jailCard: true },
    { t: 'Ganhou a aposta da sinuca: receba $100.', cash: 100 },
    { t: 'Quebrou um copo: pague $20.', cash: -20 },
    { t: 'Reforma das baladas: pague $20 por casa e $80 por hotel.', repair: [20, 80] },
    { t: 'Pagou a rodada pra todo mundo: $30 para cada jogador.', payEach: 30 }
  ],
  chest: [
    { t: 'Achou dinheiro no bolso da jaqueta: receba $120.', cash: 120 },
    { t: 'Pegou um táxi caro: pague $40.', cash: -40 },
    { t: 'Ganhou o concurso de dança: receba $40.', cash: 40 },
    { t: 'Amigo do segurança! Guarde esta carta para sair da Blitz.', jailCard: true },
    { t: 'Briga na fila? Vá direto para a Blitz.', jail: true },
    { t: 'É seu aniversário! Cada jogador te dá $10 do presente.', collectEach: 10 },
    { t: 'Discotecou de graça e levou cachê: receba $60.', cash: 60 },
    { t: 'Comprou ingresso com cambista: pague $60.', cash: -60 },
    { t: 'Vaquinha voltou com troco: receba $20.', cash: 20 },
    { t: 'Sorteio de camarote: vá para {casa}.', go: 'g4' },
    { t: 'Volta pro Esquenta e recebe $150.', go: 0 },
    { t: 'Freela de bartender: receba $30.', cash: 30 }
  ]
});

// ------------------------------------------------------------------ BRASILZÃO (48 casas, longo)
const brasilzao = () => build({
  id: 'brasilzao', name: 'Brasilzão', short: 'Brasilzão', emoji: '🇧🇷', minutes: 90,
  title: 'BRASILZÃO', sub: 'magnata · do Oiapoque ao Chuí', startCash: 2000, goBonus: 250, bail: 60, scale: 1.15,
  theme: { key: 'brasilzao', center: 'tropical' },
  corners: [['Partida', '🟢'], ['Xilindró', '🔒'], ['Feriadão', '🏖️'], ['Vai pro Xilindró', '👮']],
  deck: { chance: 'Sorte ou Revés', chest: 'Correio', chanceIcon: '🍀', chestIcon: '📮' },
  sides: ['PCPPPRPPTPP', 'PSPUPRPCPSP', 'PCPPSRPUPCP', 'PPSPPRPTPPP'],
  groups: [
    { name: 'Feiras do Norte', color: '#5d4037', n: 2 }, { name: 'Sertão e Dunas', color: '#ff8c2a', n: 3 },
    { name: 'Bahia', color: '#e0457b', n: 3 }, { name: 'Minas', color: '#7a4cc2', n: 3 },
    { name: 'Pantanal', color: '#8bc34a', n: 3 }, { name: 'Sul', color: '#00a6a6', n: 3 },
    { name: 'Centro e Amazônia', color: '#c0392b', n: 3 }, { name: 'Litoral Nordestino', color: '#2a6fdb', n: 3 },
    { name: 'Rio', color: '#ffd23f', n: 3 }, { name: 'São Paulo', color: '#1e9e4a', n: 2 }
  ],
  props: [['Feira de Caruaru', '🪗', 'Caruaru (PE)'], ['Mercado Ver-o-Peso', '🐟', 'Belém (PA)'],
    ['Jalapão', '🏕️', 'Tocantins'], ['Lençóis Maranhenses', '🏜️', 'Maranhão'], ['Jericoacoara', '🪁', 'Ceará'],
    ['Pelourinho', '🥁', 'Salvador (BA)'], ['Farol da Barra', '🗼', 'Salvador (BA)'], ['Porto Seguro', '⛱️', 'Bahia'],
    ['Ouro Preto', '⛪', 'Minas Gerais'], ['Inhotim', '🎨', 'Minas Gerais'], ['Pampulha', '🏛️', 'Belo Horizonte (MG)'],
    ['Bonito', '🐠', 'Mato Grosso do Sul'], ['Pantanal', '🐊', 'Mato Grosso'], ['Chapada dos Guimarães', '🏞️', 'Mato Grosso'],
    ['Curitiba', '🌲', 'Paraná'], ['Gramado', '🍫', 'Rio Grande do Sul'], ['Florianópolis', '🏄', 'Santa Catarina'],
    ['Brasília', '🛸', 'Distrito Federal'], ['Chapada dos Veadeiros', '🌄', 'Goiás'], ['Teatro Amazonas', '🎭', 'Manaus (AM)'],
    ['Maragogi', '🐬', 'Alagoas'], ['Porto de Galinhas', '🏝️', 'Pernambuco'], ['Fernando de Noronha', '🐢', 'Pernambuco'],
    ['Copacabana', '🏖️', 'Rio de Janeiro'], ['Pão de Açúcar', '🚡', 'Rio de Janeiro'], ['Leblon', '🍹', 'Rio de Janeiro'],
    ['Jardins', '🛍️', 'São Paulo'], ['Avenida Paulista', '🏙️', 'São Paulo']],
  rails: [['Aeroporto de Guarulhos', '✈️'], ['Rodoviária do Tietê', '🚌'], ['Porto de Santos', '🚢'], ['Trem do Corcovado', '🚞']],
  utils: [['Usina de Itaipu', '⚡'], ['Águas do São Francisco', '💧']],
  taxes: [['IPVA', '🚗', 220], ['Pedágio', '🚧', 120]],
  chance: [
    { t: 'Volte para a Partida e receba $250.', go: 0 },
    { t: 'Promoção de passagem: vá para {casa}.', go: 'fim' },
    { t: 'Carnaval! Vá para {casa}. Se passar pela Partida, receba $250.', go: 'g2' },
    { t: 'Festa junina: vá para {casa}. Se passar pela Partida, receba $250.', go: 'g1' },
    { t: 'Pegue o transporte mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Conta de luz chegou: vá à companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
    { t: 'Pegou a estrada errada: volte 3 casas.', back: 3 },
    { t: 'Revés! Vá direto para o Xilindró, sem passar pela Partida.', jail: true },
    { t: 'Habeas corpus! Guarde esta carta para sair do Xilindró.', jailCard: true },
    { t: 'Acertou a Mega da Virada: receba $200.', cash: 200 },
    { t: 'Multa de radar: pague $40.', cash: -40 },
    { t: 'Reforma geral: pague $30 por casa e $120 por hotel.', repair: [30, 120] },
    { t: 'Churrasco por sua conta: pague $50 a cada jogador.', payEach: 50 },
    { t: 'Vendeu artesanato na feira: receba $60.', cash: 60 },
    { t: 'Pé na estrada: vá até a {casa}.', go: 'rail2' },
    { t: 'Ganhou um bolão do Brasileirão: receba $100.', cash: 100 }
  ],
  chest: [
    { t: 'Caiu o PIX de um cliente antigo: receba $220.', cash: 220 },
    { t: 'Consulta no dentista: pague $60.', cash: -60 },
    { t: 'Rendimento da poupança: receba $60.', cash: 60 },
    { t: 'Habeas corpus! Guarde esta carta para sair do Xilindró.', jailCard: true },
    { t: 'Carta registrada da Justiça: vá direto para o Xilindró.', jail: true },
    { t: 'Restituição do Imposto de Renda: receba $40.', cash: 40 },
    { t: 'É seu aniversário! Cada jogador te dá $15.', collectEach: 15 },
    { t: 'O 13º caiu: receba $120.', cash: 120 },
    { t: 'Conserto do carro: pague $120.', cash: -120 },
    { t: 'Material escolar: pague $60.', cash: -60 },
    { t: 'Freela no fim de semana: receba $30.', cash: 30 },
    { t: 'Obras na rua: pague $45 por casa e $130 por hotel.', repair: [45, 130] },
    { t: 'Ganhou o concurso de quadrilha: receba $15.', cash: 15 },
    { t: 'Herança da vó: receba $120.', cash: 120 },
    { t: 'Volte para a Partida e receba $250.', go: 0 },
    { t: 'Convite para a praia: vá para {casa}.', go: 'g7' }
  ]
});


// ------------------------------------------------------------------ PARQUE DOS CRIAS (56 casas, com roda da sorte e montanha-russa)
const parque = () => build({
  id: 'parque', name: 'Parque dos Crias', short: 'Parque', emoji: '🎢', minutes: 90,
  title: 'PARQUE DOS CRIAS', sub: 'magnata · roda da sorte e montanha-russa', startCash: 2200, goBonus: 250, bail: 60, scale: 1.2,
  theme: { key: 'parque', center: 'parque' },
  corners: [['Entrada', '🎈'], ['Fila do Brinquedo', '⏳'], ['Área de Descanso', '🌳'], ['Vá pra fila!', '📢']],
  deck: { chance: 'Ingresso', chest: 'Brinde', chanceIcon: '🎟️', chestIcon: '🧸' },
  // casas novas: W roda da sorte (gira e sorteia um prêmio), M montanha-russa (te leva até a outra)
  wheel: { name: 'Roda da Sorte', icon: '🎰', verb: 'girou a Roda da Sorte', desc: 'Gire a Roda da Sorte: pode ganhar, perder ou andar casas.', prizes: [
    { l: '+$100', cash: 100 }, { l: '−$80', cash: -80 }, { l: 'Ande 3', move: 3 }, { l: '+$50', cash: 50 },
    { l: '+$20 de cada', each: 20 }, { l: 'Pague $150', cash: -150 }, { l: 'Volte 2', move: -2 }, { l: 'Jackpot $300', cash: 300, big: true }] },
  coaster: { name: 'Montanha-Russa', icon: '🎢', desc: 'Embarque na Montanha-Russa: ela te leva até a outra Montanha-Russa do parque (passando pela Entrada, recebe o bônus).' },
  sides: ['PWPCPTRPSPMWU', 'PPCPWPRSPWPTU', 'PPCPPPRPPSPPM', 'PPCPWPRPPSWPP'],
  groups: [
    { name: 'Doces', color: '#ff8fc7', n: 2 }, { name: 'Jogos', color: '#7fd3ff', n: 3 },
    { name: 'Infantil', color: '#ffd84a', n: 3 }, { name: 'Parque Aquático', color: '#2ec4b6', n: 3 },
    { name: 'Radicais', color: '#ff7a2f', n: 3 }, { name: 'Shows', color: '#b06ef5', n: 3 },
    { name: 'Sustos', color: '#4b4f66', n: 3 }, { name: 'Comilança', color: '#e8473f', n: 3 },
    { name: 'Adrenalina', color: '#2f6fe0', n: 3 }, { name: 'VIP', color: '#d4a017', n: 2 }
  ],
  props: [['Barraca de Pipoca', '🍿'], ['Algodão-Doce', '🍭'],
    ['Pescaria', '🎣'], ['Tiro ao Alvo', '🎯'], ['Fliperama', '🕹️'],
    ['Carrossel', '🎠'], ['Xícaras Malucas', '☕'], ['Trenzinho', '🚂'],
    ['Toboágua', '🛝'], ['Rio Lento', '🛶'], ['Piscina de Ondas', '🌊'],
    ['Bate-Bate', '🚗'], ['Barco Viking', '🏴‍☠️'], ['Kamikaze', '🌀'],
    ['Palco Principal', '🎤'], ['Circo', '🎪'], ['Show de Mágica', '🎩'],
    ['Casa do Terror', '👻'], ['Trem Fantasma', '🦇'], ['Labirinto de Espelhos', '🪞'],
    ['Food Trucks', '🚚'], ['Churros', '🥨'], ['Sorveteria', '🍦'],
    ['Tirolesa', '🧗'], ['Torre do Pânico', '🗼'], ['Super Twister', '🌪️'],
    ['Roda-Gigante VIP', '🎡'], ['Camarote dos Fogos', '🎆']],
  rails: [['Teleférico', '🚡'], ['Trem do Parque', '🚞'], ['Monotrilho', '🚝'], ['Barca do Lago', '🛥️']],
  utils: [['Usina de Luzes', '💡'], ['Bilheteria', '🎟️']],
  taxes: [['Ingresso VIP', '💸', 200], ['Estacionamento', '🅿️', 120]],
  chance: [
    { t: 'Passe livre! Volte à Entrada e receba o bônus.', go: 0 },
    { t: 'Corra para {casa}!', go: 'fim' },
    { t: 'Fila andou: vá até {casa}.', go: 'g4' },
    { t: 'Hora do show: vá até {casa}.', go: 'g5' },
    { t: 'Pegue o transporte mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Vá até a companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
    { t: 'Esqueceu a mochila: volte 3 casas.', back: 3 },
    { t: 'Furou a fila! Vá direto para a Fila do Brinquedo.', jail: true },
    { t: 'Fura-fila oficial! Guarde para sair da Fila do Brinquedo.', jailCard: true },
    { t: 'Ganhou o urso gigante na pescaria: receba $150.', cash: 150 },
    { t: 'Perdeu o celular no Kamikaze: pague $60.', cash: -60 },
    { t: 'Manutenção dos brinquedos: pague $30 por casa e $120 por hotel.', repair: [30, 120] },
    { t: 'Pagou o lanche da galera: pague $50 a cada jogador.', payEach: 50 },
    { t: 'Foto oficial vendida: receba $60.', cash: 60 },
    { t: 'Vá até {casa}.', go: 'rail2' }
  ],
  chest: [
    { t: 'Ingresso premiado: receba $200.', cash: 200 },
    { t: 'Protetor solar caro: pague $40.', cash: -40 },
    { t: 'Patrocínio do parque: receba $60.', cash: 60 },
    { t: 'Fura-fila oficial! Guarde para sair da Fila do Brinquedo.', jailCard: true },
    { t: 'Foi pego furando a fila: vá direto para a Fila do Brinquedo.', jail: true },
    { t: 'Troco esquecido: receba $25.', cash: 25 },
    { t: 'É seu aniversário no parque! Cada jogador te dá $15.', collectEach: 15 },
    { t: 'Seguro do brinquedo pagou: receba $120.', cash: 120 },
    { t: 'Enjoou na xícara: pague $90 de farmácia.', cash: -90 },
    { t: 'Ingresso do amigo: pague $50.', cash: -50 },
    { t: 'Ganhou no tiro ao alvo: receba $30.', cash: 30 },
    { t: 'Reforma das barracas: pague $45 por casa e $130 por hotel.', repair: [45, 130] },
    { t: 'Achou um vale-churros: receba $15.', cash: 15 },
    { t: 'Prêmio de visitante 1 milhão: receba $150.', cash: 150 },
    { t: 'Passe livre! Volte à Entrada e receba o bônus.', go: 0 }
  ]
});

// ------------------------------------------------------------------ QUEBRADA DOS CRIAS (56 casas: de Teresópolis a Los Angeles, passando por Kingston e Amsterdã)
// casas especiais: W disputa de pênaltis (gira e sorteia), M lançamento (leva até o outro lançamento)
const quebrada = () => build({
  id: 'quebrada', name: 'Quebrada dos Crias', short: 'Quebrada', emoji: '🦁', minutes: 90,
  title: 'QUEBRADA DOS CRIAS', sub: 'magnata · da quebrada pro mundo', startCash: 2200, goBonus: 250, bail: 60, scale: 1.2,
  theme: { key: 'quebrada', center: 'quebrada' },
  corners: [['Pontapé Inicial', '⚽'], ['Cadeia', '🚔'], ['Resenha na Laje', '🔊'], ['Vá pra Cadeia', '👮']],
  deck: { chance: 'Lance Livre', chest: 'Caixinha', chanceIcon: '🏀', chestIcon: '🍃' },
  wheel: { name: 'Disputa de Pênaltis', icon: '🥅', verb: 'bateu o pênalti', desc: 'Bata o pênalti: a roleta decide se é golaço, defesa, cartão ou hat-trick.',
    prizes: [
      { l: 'Golaço +$150', cash: 150 }, { l: 'Defendeu −$80', cash: -80 }, { l: 'Ande 3', move: 3 }, { l: '+$50', cash: 50 },
      { l: '+$20 de cada', each: 20 }, { l: 'Cartão: $150', cash: -150 }, { l: 'Impedido: volte 2', move: -2 }, { l: 'Hat-trick $300', cash: 300, big: true }] },
  coaster: { name: 'Lançamento', icon: '🚀', desc: 'Recebe um lançamento de 40 metros e vai direto até o outro Lançamento (passando pelo Pontapé Inicial, recebe o bônus).' },
  sides: ['PWPCPTRPSPMWU', 'PPCPWPRSPWPTU', 'PPCPPPRPPSPPM', 'PPCPWPRPPSWPP'],
  groups: [
    { name: 'Serra Fluminense', color: '#8d6e63', n: 2 }, { name: 'Brasil', color: '#ff8c2a', n: 3 },
    { name: 'Portugal', color: '#00bcd4', n: 3 }, { name: 'Bélgica', color: '#6b8e23', n: 3 },
    { name: 'Jamaica', color: '#e53935', n: 3 }, { name: 'Holanda', color: '#fdd835', n: 3 },
    { name: 'Espanha', color: '#2e9d43', n: 3 }, { name: 'Europa da Bola', color: '#7b2fbf', n: 3 },
    { name: 'Estados Unidos', color: '#1e5fd0', n: 3 }, { name: 'Califórnia', color: '#d4a017', n: 2 }
  ],
  props: [['Teresópolis', '⛰️', 'Rio de Janeiro'], ['Petrópolis', '👑', 'Rio de Janeiro'],
    ['Salvador', '🥁', 'Bahia'], ['São Paulo', '🏙️', 'Brasil'], ['Rio de Janeiro', '🏖️', 'Brasil'],
    ['Coimbra', '🎓', 'Portugal'], ['Porto', '🍷', 'Portugal'], ['Lisboa', '🚋', 'Portugal'],
    ['Gante', '🏰', 'Bélgica'], ['Antuérpia', '💎', 'Bélgica'], ['Bruxelas', '⚛️', 'Bélgica'],
    ['Montego Bay', '🏝️', 'Jamaica'], ['Negril', '🌅', 'Jamaica'], ['Kingston', '🎤', 'Jamaica'],
    ['Utrecht', '🚲', 'Holanda'], ['Roterdã', '⚓', 'Holanda'], ['Amsterdã', '🍃', 'Holanda'],
    ['Valência', '🍊', 'Espanha'], ['Madri', '👑', 'Espanha'], ['Barcelona', '🔵', 'Espanha'],
    ['Milão', '⚽', 'Itália'], ['Manchester', '🔴', 'Inglaterra'], ['Paris', '🗼', 'França'],
    ['Chicago', '🏀', 'Estados Unidos'], ['Miami', '🌴', 'Estados Unidos'], ['Nova York', '🗽', 'Estados Unidos'],
    ['San Francisco', '🌉', 'Califórnia'], ['Los Angeles', '🎬', 'Califórnia']],
  rails: [['Aeroporto do Galeão', '✈️'], ['Aeroporto de Lisboa', '🛫'], ['Trem Bruxelas–Amsterdã', '🚄'], ['Ônibus da Torcida', '🚌']],
  utils: [['Gato de Luz', '💡'], ['Wi-Fi da Lan', '📶']],
  taxes: [['Mensalidade do Time', '💸', 200], ['Multa do Juiz', '🟨', 120]],
  chance: [
    { t: 'Contra-ataque! Volte ao Pontapé Inicial e receba o bônus.', go: 0 },
    { t: 'Jogo dos Lakers: voe até {casa}.', go: 'fim' },
    { t: 'Bora pro Brasil: vá até {casa}. Se passar pelo Pontapé Inicial, receba o bônus.', go: 'g1' },
    { t: 'Noite de reggae na Jamaica: vá até {casa}. Se passar pelo Pontapé Inicial, receba o bônus.', go: 'g4' },
    { t: 'Pegue o transporte mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Vá até a companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
    { t: 'Pisou na bola: volte 3 casas.', back: 3 },
    { t: 'Rodou na blitz! Vá direto pra Cadeia, sem passar pelo Pontapé Inicial.', jail: true },
    { t: 'Habeas corpus! Guarde para sair da Cadeia.', jailCard: true },
    { t: 'Ganhou o campeonato de FIFA: receba $150.', cash: 150 },
    { t: 'Quebrou o controle no rage quit: pague $60.', cash: -60 },
    { t: 'Reforma geral nos imóveis: pague $30 por casa e $120 por hotel.', repair: [30, 120] },
    { t: 'Pagou a rodada da resenha: pague $50 a cada jogador.', payEach: 50 },
    { t: 'Clutch 1v5 no campeonato da lan: receba $100.', cash: 100 },
    { t: 'Vá até {casa}.', go: 'rail2' }
  ],
  chest: [
    { t: 'O bolão do Brasileirão bateu: receba $200.', cash: 200 },
    { t: 'Chuteira nova: pague $60.', cash: -60 },
    { t: 'Vendeu uma skin rara: receba $80.', cash: 80 },
    { t: 'Habeas corpus! Guarde para sair da Cadeia.', jailCard: true },
    { t: 'Briga na pelada: vá direto pra Cadeia.', jail: true },
    { t: 'Achou $25 no bolso da bermuda.', cash: 25 },
    { t: 'É seu aniversário! Cada cria te dá $15.', collectEach: 15 },
    { t: 'Patrocínio do time da várzea: receba $120.', cash: 120 },
    { t: 'Torceu o tornozelo no basquete: pague $90.', cash: -90 },
    { t: 'Ingresso do clássico: pague $50.', cash: -50 },
    { t: 'Ganhou a aposta da enterrada: receba $30.', cash: 30 },
    { t: 'Caixa de som nova pro baile: pague $45 por casa e $130 por hotel.', repair: [45, 130] },
    { t: 'A horta da laje deu boa: receba $100.', cash: 100 },
    { t: 'Tributo ao reggae lotou: receba $150 da bilheteria.', cash: 150 },
    { t: 'Contra-ataque! Volte ao Pontapé Inicial e receba o bônus.', go: 0 }
  ]
});

// ------------------------------------------------------------------ MAGNATA DO FUTEBOL (56 casas: clubes por país, estádios no lugar das estações)
const futebol = () => build({
  id: 'futebol', name: 'Magnata do Futebol', short: 'Futebol', emoji: '⚽', minutes: 90,
  title: 'MAGNATA DO FUTEBOL', sub: 'compre os clubes, domine o campeonato', startCash: 2200, goBonus: 250, bail: 60, scale: 1.2,
  theme: { key: 'futebol', center: 'futebol' },
  corners: [['Pontapé Inicial', '⚽'], ['Cadeia', '🚔'], ['Intervalo', '⏸️'], ['Vá pra Cadeia', '👮']],
  deck: { chance: 'VAR', chest: 'Bolão', chanceIcon: '📺', chestIcon: '💰' },
  wheel: { name: 'Disputa de Pênaltis', icon: '🥅', verb: 'bateu o pênalti', desc: 'Bata o pênalti: a roleta decide se é golaço, defesa, cartão ou hat-trick.',
    prizes: [
      { l: 'Golaço +$150', cash: 150 }, { l: 'Defendeu −$80', cash: -80 }, { l: 'Ande 3', move: 3 }, { l: '+$50', cash: 50 },
      { l: '+$20 de cada', each: 20 }, { l: 'Cartão: $150', cash: -150 }, { l: 'Impedido: volte 2', move: -2 }, { l: 'Hat-trick $300', cash: 300, big: true }] },
  coaster: { name: 'Contra-ataque', icon: '🏃', desc: 'Puxa o contra-ataque e vai direto até o outro Contra-ataque (passando pelo Pontapé Inicial, recebe o bônus).' },
  sides: ['PWPCPTRPSPMWU', 'PPCPWPRSPWPTU', 'PPCPPPRPPSPPM', 'PPCPWPRPPSWPP'],
  groups: [
    { name: 'Várzea', color: '#8d6e63', n: 2 }, { name: 'Paulistas', color: '#ff8c2a', n: 3 },
    { name: 'Cariocas', color: '#00bcd4', n: 3 }, { name: 'Portugal', color: '#2e9d43', n: 3 },
    { name: 'Bélgica', color: '#e53935', n: 3 }, { name: 'Argentina', color: '#7fb6ff', n: 3 },
    { name: 'Itália', color: '#1e5fd0', n: 3 }, { name: 'Inglaterra', color: '#b0185a', n: 3 },
    { name: 'Alemanha', color: '#fdd835', n: 3 }, { name: 'El Clásico', color: '#d4a017', n: 2 }
  ],
  props: [['Bangu', '🔴', 'Rio de Janeiro'], ['Madureira', '🟡', 'Rio de Janeiro'],
    ['Santos', '⚪', 'São Paulo'], ['Palmeiras', '🟢', 'São Paulo'], ['Corinthians', '⚫', 'São Paulo'],
    ['Fluminense', '🟩', 'Rio de Janeiro'], ['Flamengo', '🟥', 'Rio de Janeiro'], ['Vasco da Gama', '⚓', 'Rio de Janeiro'],
    ['Sporting', '🦁', 'Lisboa'], ['Porto', '🐉', 'Porto'], ['Benfica', '🦅', 'Lisboa'],
    ['Club Brugge', '🔷', 'Bruges'], ['Standard Liège', '🔺', 'Liège'], ['Anderlecht', '💜', 'Bruxelas'],
    ['Racing', '🩵', 'Avellaneda'], ['River Plate', '🎗️', 'Buenos Aires'], ['Boca Juniors', '💙', 'Buenos Aires'],
    ['Napoli', '🌋', 'Nápoles'], ['Juventus', '🦓', 'Turim'], ['Milan', '😈', 'Milão'],
    ['Arsenal', '💣', 'Londres'], ['Manchester City', '🩵', 'Manchester'], ['Liverpool', '🔴', 'Liverpool'],
    ['Leipzig', '🐂', 'Leipzig'], ['Dortmund', '🐝', 'Dortmund'], ['Bayern', '🍺', 'Munique'],
    ['Barcelona', '🔵', 'Barcelona'], ['Real Madrid', '👑', 'Madri']],
  rails: [['Maracanã', '🏟️'], ['São Januário', '⚓'], ['Estádio da Luz', '💡'], ['Santiago Bernabéu', '🏟️']],
  utils: [['Direitos de TV', '📺'], ['Bilheteria', '🎟️']],
  taxes: [['Folha Salarial', '💸', 200], ['Multa da Federação', '🟨', 120]],
  chance: [
    { t: 'Saída rápida! Volte ao Pontapé Inicial e receba o bônus.', go: 0 },
    { t: 'Convocado para o clássico: vá até {casa}.', go: 'fim' },
    { t: 'Excursão para São Paulo: vá até {casa}. Se passar pelo Pontapé Inicial, receba o bônus.', go: 'g1' },
    { t: 'Jogo na Bélgica: vá até {casa}. Se passar pelo Pontapé Inicial, receba o bônus.', go: 'g4' },
    { t: 'Vá ao estádio mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Vá até a companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
    { t: 'O VAR anulou: volte 3 casas.', back: 3 },
    { t: 'Briga de torcida! Vá direto pra Cadeia.', jail: true },
    { t: 'Habeas corpus! Guarde para sair da Cadeia.', jailCard: true },
    { t: 'Prêmio de melhor em campo: receba $150.', cash: 150 },
    { t: 'Multa por cera: pague $60.', cash: -60 },
    { t: 'Reforma dos estádios: pague $30 por casa e $120 por hotel.', repair: [30, 120] },
    { t: 'Pagou o churrasco pós-jogo: pague $50 a cada jogador.', payEach: 50 },
    { t: 'Venda de camisas bateu recorde: receba $100.', cash: 100 },
    { t: 'Vá até {casa}.', go: 'rail2' }
  ],
  chest: [
    { t: 'Acertou o placar exato no bolão: receba $200.', cash: 200 },
    { t: 'Chuteira nova: pague $60.', cash: -60 },
    { t: 'Vendeu um jogador da base: receba $80.', cash: 80 },
    { t: 'Habeas corpus! Guarde para sair da Cadeia.', jailCard: true },
    { t: 'Invadiu o campo: vá direto pra Cadeia.', jail: true },
    { t: 'Achou $25 no bolso do agasalho.', cash: 25 },
    { t: 'É seu aniversário! Cada cria te dá $15.', collectEach: 15 },
    { t: 'Patrocínio master no uniforme: receba $120.', cash: 120 },
    { t: 'Lesão no treino: pague $90 de fisioterapia.', cash: -90 },
    { t: 'Sócio-torcedor atrasado: pague $50.', cash: -50 },
    { t: 'Ganhou a aposta do gol olímpico: receba $30.', cash: 30 },
    { t: 'Gramado novo nos CTs: pague $45 por casa e $130 por hotel.', repair: [45, 130] },
    { t: 'Premiação da Copa do Brasil: receba $100.', cash: 100 },
    { t: 'Casa cheia no clássico: receba $150 da bilheteria.', cash: 150 },
    { t: 'Saída rápida! Volte ao Pontapé Inicial e receba o bônus.', go: 0 }
  ]
});

// ------------------------------------------------------------------ METRÓPOLE DOS CRIAS (64 casas, 14 bairros: uma cidade inventada, bairro por bairro; o centro é uma maquete 3D que cresce com a partida)
// casas especiais: W táxi maluco (gira e sorteia), M teleférico (leva até a outra estação)
const metropole = () => build({
  id: 'metropole', name: 'Metrópole dos Crias', short: 'Metrópole', emoji: '🏙️', minutes: 90,
  title: 'METRÓPOLE', sub: 'a cidade dos crias', startCash: 3150, goBonus: 300, bail: 60, scale: 1.25,
  theme: { key: 'metropole', center: 'metropole', d3: true },
  corners: [['Marco Zero', '🚩'], ['Delegacia', '🚔'], ['Parque Central', '🌳'], ['Vá pra Delegacia', '👮']],
  deck: { chance: 'Manchete', chest: 'Cartas', chanceIcon: '📰', chestIcon: '🃏' },
  wheel: { name: 'Táxi Maluco', icon: '🚕', verb: 'entrou no Táxi Maluco', desc: 'Entre no táxi e veja onde a corrida acaba: grana, multa ou atalho.',
    prizes: [
      { l: 'Gorjeta +$150', cash: 150 }, { l: 'Multa −$80', cash: -80 }, { l: 'Atalho: ande 3', move: 3 }, { l: 'Troco +$50', cash: 50 },
      { l: 'Racha: $20 de cada', each: 20 }, { l: 'Bandeira 2: $150', cash: -150 }, { l: 'Errou a rua: volte 2', move: -2 }, { l: 'Recompensa $300', cash: 300, big: true }] },
  coaster: { name: 'Teleférico', icon: '🚡', art: 'o', desc: 'Sobe no Teleférico e desce direto na outra estação, do outro lado da cidade (passando pelo Marco Zero, recebe o bônus).' },
  sides: ['PPCPPPURPPPMPPP', 'PWPPTSPRPPWPPCP', 'PPPSPPPRPPPMPPP', 'PPCPWUPRPSPTPCP'],
  groups: [
    { name: 'Beira-Rio', color: '#8d6e63', n: 2 }, { name: 'Cinturão Verde', color: '#7cb342', n: 3 },
    { name: 'Subúrbio', color: '#ff8c2a', n: 3 }, { name: 'Zona Industrial', color: '#78909c', n: 3 },
    { name: 'Morro dos Crias', color: '#e53935', n: 3 }, { name: 'Vila Universitária', color: '#00bcd4', n: 3 },
    { name: 'Centro Histórico', color: '#f7a8b8', n: 3 }, { name: 'Bairro Boêmio', color: '#d81b7a', n: 3 },
    { name: 'Bairro Oriental', color: '#6d1027', n: 3 }, { name: 'Zona Portuária', color: '#1e5fd0', n: 3 },
    { name: 'Orla', color: '#fdd835', n: 3 }, { name: 'Polo Tech', color: '#7b2fbf', n: 3 },
    { name: 'Centro Financeiro', color: '#1f9d55', n: 3 }, { name: 'Alto da Cobertura', color: '#d4a017', n: 2 }
  ],
  props: [['Cais Velho', '🛶', 'Beira-Rio'], ['Palafitas', '🏚️', 'Beira-Rio'],
    ['Horta da Vó', '🥬', 'Cinturão Verde'], ['Sítio do Zé', '🐄', 'Cinturão Verde'], ['Feira da Roça', '🧺', 'Cinturão Verde'],
    ['Rua do Campinho', '⚽', 'Subúrbio'], ['Praça do Coreto', '🎺', 'Subúrbio'], ['Estação Velha', '🚉', 'Subúrbio'],
    ['Galpão 7', '📦', 'Zona Industrial'], ['Fábrica de Pipas', '🏭', 'Zona Industrial'], ['Cervejaria', '🍺', 'Zona Industrial'],
    ['Escadaria', '🏘️', 'Morro dos Crias'], ['Laje do Baile', '🔊', 'Morro dos Crias'], ['Mirante', '🌄', 'Morro dos Crias'],
    ['República', '🎒', 'Vila Universitária'], ['Biblioteca 24h', '📚', 'Vila Universitária'], ['Estádio', '🏟️', 'Vila Universitária'],
    ['Igreja Matriz', '⛪', 'Centro Histórico'], ['Casa de Azulejo', '🏡', 'Centro Histórico'], ['Chafariz Velho', '⛲', 'Centro Histórico'],
    ['Beco do Samba', '🥁', 'Bairro Boêmio'], ['Bar da Esquina', '🍻', 'Bairro Boêmio'], ['Teatro Popular', '🎭', 'Bairro Boêmio'],
    ['Rua das Lanternas', '🏮', 'Bairro Oriental'], ['Casa do Lámen', '🍜', 'Bairro Oriental'], ['Templo Dourado', '⛩️', 'Bairro Oriental'],
    ['Doca Seca', '⚓', 'Zona Portuária'], ['Mercado do Peixe', '🐟', 'Zona Portuária'], ['Marina', '⛵', 'Zona Portuária'],
    ['Quiosque do Sol', '🍹', 'Orla'], ['Calçadão', '🏖️', 'Orla'], ['Píer da Roda', '🎡', 'Orla'],
    ['Estúdio de Games', '🎮', 'Polo Tech'], ['Lab de Robôs', '🤖', 'Polo Tech'], ['Data Center', '🖥️', 'Polo Tech'],
    ['Avenida dos Bancos', '🏦', 'Centro Financeiro'], ['Torre Espelhada', '🏢', 'Centro Financeiro'], ['Bolsa dos Crias', '📈', 'Centro Financeiro'],
    ['Jardim Suspenso', '🌇', 'Alto da Cobertura'], ['Cobertura do Magnata', '👑', 'Alto da Cobertura']],
  rails: [['Metrô Linha Crias', '🚇'], ['Rodoviária Central', '🚌'], ['Barca da Baía', '⛴️'], ['Heliporto', '🚁']],
  utils: [['Usina Solar', '☀️'], ['Fibra dos Crias', '📶']],
  taxes: [['IPTU', '🧾', 200], ['Pedágio da Ponte', '🌉', 130]],
  chance: [
    { t: 'Feriado na cidade! Volte ao Marco Zero e receba o bônus.', go: 0 },
    { t: 'Convite para a festa do ano: vá até {casa}.', go: 'fim' },
    { t: 'Dia de feira: vá até {casa}. Se passar pelo Marco Zero, receba o bônus.', go: 'g1' },
    { t: 'Tem roda de samba: vá até {casa}. Se passar pelo Marco Zero, receba o bônus.', go: 'g7' },
    { t: 'Noite das lanternas: vá até {casa}. Se passar pelo Marco Zero, receba o bônus.', go: 'g8' },
    { t: 'Pegue o transporte mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Vá até a companhia mais próxima. Se tiver dono, pague 10× os dados.', near: 'util' },
    { t: 'Rua interditada: volte 3 casas.', back: 3 },
    { t: 'Caiu na blitz! Vá direto pra Delegacia, sem passar pelo Marco Zero.', jail: true },
    { t: 'Habeas corpus! Guarde para sair da Delegacia.', jailCard: true },
    { t: 'Seu prédio virou cartão-postal: receba $150.', cash: 150 },
    { t: 'Estacionou na vaga do prefeito: pague $60.', cash: -60 },
    { t: 'Vistoria dos bombeiros: pague $30 por casa e $120 por hotel.', repair: [30, 120] },
    { t: 'Virou prefeito por um dia: pague $50 a cada jogador.', payEach: 50 },
    { t: 'Alugou a fachada para propaganda: receba $100.', cash: 100 },
    { t: 'Vá até {casa}.', go: 'rail2' }
  ],
  chest: [
    { t: 'A prefeitura devolveu imposto: receba $200.', cash: 200 },
    { t: 'Conta de luz atrasada: pague $60.', cash: -60 },
    { t: 'Vendeu o carro velho: receba $80.', cash: 80 },
    { t: 'Habeas corpus! Guarde para sair da Delegacia.', jailCard: true },
    { t: 'Som alto depois das dez: vá direto pra Delegacia.', jail: true },
    { t: 'Carta de atalho: vá até {casa}. Se passar pelo Marco Zero, receba o bônus.', go: 'g10' },
    { t: 'Carta de aniversário: cada cria te dá $25.', collectEach: 25 },
    { t: 'Ganhou a licitação da praça: receba $120.', cash: 120 },
    { t: 'O elevador quebrou: pague $90.', cash: -90 },
    { t: 'Rateio do condomínio: pague $50.', cash: -50 },
    { t: 'Bilhete de integração: pegue o transporte mais próximo. Se tiver dono, pague o dobro.', near: 'rail' },
    { t: 'Pintura nova nos prédios: pague $45 por casa e $130 por hotel.', repair: [45, 130] },
    { t: 'Carta de sorte: receba $100.', cash: 100 },
    { t: 'Gravaram um filme no seu bairro: receba $150.', cash: 150 },
    { t: 'Feriado na cidade! Volte ao Marco Zero e receba o bônus.', go: 0 }
  ]
});
// partida salva na Metrópole de antes (12 bairros): leva cada casa antiga para a casa nova do mesmo imóvel
const METRO_12 = ['PWPCPPTRPSPPMPU', 'PPCPPWPRSPPWPPC', 'PPSPPTPRPUPMPPS', 'PPCWPSPRPCPWSPP'];
function metroMapa(B) {
  const tipo = { prop: 'P', rail: 'R', util: 'U', chance: 'C', chest: 'S', tax: 'T', wheel: 'W', coaster: 'M' }, novas = {}, n = {};
  B.cells.forEach(c => { const k = tipo[c.k]; if (k) (novas[k] = novas[k] || []).push(c.i); });
  return METRO_12.map(s => 'X' + s).join('').split('').map((k, i) => {
    if (k === 'X') return i;
    let q = (n[k] = (n[k] == null ? -1 : n[k]) + 1);
    if (k === 'P') q += q < 17 ? 0 : q < 20 ? 3 : 6; // o Centro Histórico entrou antes do Boêmio e o Oriental logo depois dele
    return novas[k][q % novas[k].length];
  });
}
const BOARDS = {};
[classico(), mundo(), noturno(), brasilzao(), parque(), quebrada(), futebol(), metropole()].forEach(B => {
  const err = validateBoard(B);
  if (err.length) throw new Error(`Tabuleiro "${B.id}" inválido: ${err.join('; ')}`);
  BOARDS[B.id] = B;
});
// nomes antigos de mesas e mesas sem tabuleiro abrem no clássico
const ALIAS = { crias: 'classico', brasil: 'brasilzao' };
const boardOf = id => BOARDS[ALIAS[id] || id] || BOARDS.classico;

module.exports = { BOARDS, boardOf, validateBoard, rentsFor, metroMapa };
