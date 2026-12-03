// ============================================================================
// MAPA — a estação "Esperança". Coordenadas em unidades do mundo.
// Salas e corredores são retângulos; a área andável é a união deles.
// ============================================================================

const rooms = [
  { id: 'cafe',    name: 'Refeitório',    x: 950,  y: 120,  w: 700, h: 520, floor: 'cafe' },
  { id: 'reactor', name: 'Reator',        x: 120,  y: 280,  w: 530, h: 480, floor: 'reactor' },
  { id: 'lab',     name: 'Laboratório',   x: 120,  y: 1000, w: 530, h: 460, floor: 'lab' },
  { id: 'elec',    name: 'Elétrica',      x: 950,  y: 1040, w: 450, h: 420, floor: 'elec' },
  { id: 'nav',     name: 'Navegação',     x: 1950, y: 280,  w: 530, h: 480, floor: 'nav' },
  { id: 'storage', name: 'Armazém',       x: 1950, y: 1000, w: 530, h: 460, floor: 'storage' },
  { id: 'sec',     name: 'Segurança',     x: 700,  y: 700,  w: 450, h: 260, floor: 'sec' },
  { id: 'comms',   name: 'Comunicações',  x: 1450, y: 700,  w: 450, h: 260, floor: 'comms' },
];

const halls = [
  { id: 'h1',  x: 650,  y: 430,  w: 300, h: 140 }, // Reator ↔ Refeitório
  { id: 'h2',  x: 1650, y: 430,  w: 300, h: 140 }, // Refeitório ↔ Navegação
  { id: 'h3',  x: 330,  y: 760,  w: 140, h: 240 }, // Reator ↔ Laboratório
  { id: 'h4',  x: 2130, y: 760,  w: 140, h: 240 }, // Navegação ↔ Armazém
  { id: 'h5',  x: 650,  y: 1180, w: 300, h: 140 }, // Laboratório ↔ Elétrica
  { id: 'h6',  x: 1400, y: 1180, w: 550, h: 140 }, // Elétrica ↔ Armazém
  { id: 'h7',  x: 1230, y: 640,  w: 140, h: 400 }, // Refeitório ↔ Elétrica
  { id: 'h8',  x: 760,  y: 570,  w: 120, h: 130 }, // corredor oeste ↔ Segurança
  { id: 'h9',  x: 1150, y: 780,  w: 80,  h: 110 }, // Segurança ↔ corredor central
  { id: 'h10', x: 1730, y: 570,  w: 120, h: 130 }, // corredor leste ↔ Comunicações
  { id: 'h11', x: 1370, y: 780,  w: 80,  h: 110 }, // corredor central ↔ Comunicações
].map(h => ({ ...h, floor: 'hall' }));

// Obstáculos: c = círculo (x,y,r) | retângulo (x,y,w,h). kind = como desenhar.
const obstacles = [
  { kind: 'button', c: true, x: 1300, y: 390, r: 62 },
  { kind: 'table', c: true, x: 1120, y: 300, r: 46 },
  { kind: 'table', c: true, x: 1480, y: 300, r: 46 },
  { kind: 'table', c: true, x: 1120, y: 520, r: 46 },
  { kind: 'table', c: true, x: 1480, y: 520, r: 46 },
  { kind: 'core', c: true, x: 330, y: 500, r: 72 },
  { kind: 'bench', x: 190, y: 1290, w: 240, h: 56 },
  { kind: 'scanner', c: true, x: 545, y: 1330, r: 40 },
  { kind: 'gen', x: 990, y: 1330, w: 90, h: 90 },
  { kind: 'gen', x: 1290, y: 1340, w: 80, h: 80 },
  { kind: 'holo', c: true, x: 2190, y: 520, r: 55 },
  { kind: 'crate', x: 2060, y: 1230, w: 90, h: 90 },
  { kind: 'crate', x: 2310, y: 1140, w: 110, h: 70 },
  { kind: 'crate', x: 2330, y: 1340, w: 90, h: 90 },
  { kind: 'camdesk', x: 880, y: 704, w: 170, h: 42 },
  { kind: 'dish', c: true, x: 1790, y: 860, r: 34 },
  { kind: 'panel', x: 1129, y: 1042, w: 62, h: 40 },
];

// Estações de tarefa. type = minijogo. side = parede onde o console encosta
// ('pad' = a tarefa é feita em cima de um objeto do chão). (x,y) = centro.
const stations = [
  { id: 'c1', room: 'cafe',    type: 'unlock',    label: 'Baixar dados',          x: 1560, y: 142, side: 'n' },
  { id: 'c2', room: 'cafe',    type: 'calibrate', label: 'Ajustar purificador',   x: 1040, y: 142, side: 'n' },
  { id: 'r1', room: 'reactor', type: 'calibrate', label: 'Calibrar reator',       x: 520,  y: 302, side: 'n' },
  { id: 'r2', room: 'reactor', type: 'unlock',    label: 'Ligar reator',          x: 142,  y: 650, side: 'w' },
  { id: 'r3', room: 'reactor', type: 'fuel',      label: 'Abastecer motor',       x: 560,  y: 738, side: 's' },
  { id: 'l1', room: 'lab',     type: 'unlock',    label: 'Analisar amostra',      x: 220,  y: 1022, side: 'n' },
  { id: 'l2', room: 'lab',     type: 'wires',     label: 'Religar microscópio',   x: 570,  y: 1022, side: 'n' },
  { id: 'l3', room: 'lab',     type: 'scan',      label: 'Escanear no medidor',   x: 545,  y: 1330, side: 'pad' },
  { id: 'e1', room: 'elec',    type: 'wires',     label: 'Religar fios',          x: 1040, y: 1062, side: 'n' },
  { id: 'e2', room: 'elec',    type: 'calibrate', label: 'Ajustar disjuntor',     x: 1180, y: 1438, side: 's' },
  { id: 'n1', room: 'nav',     type: 'calibrate', label: 'Pilotar a nave',        x: 2458, y: 520,  side: 'e' },
  { id: 'n2', room: 'nav',     type: 'wires',     label: 'Religar painel',        x: 2380, y: 302,  side: 'n' },
  { id: 's1', room: 'storage', type: 'unlock',    label: 'Abrir cofre',           x: 2400, y: 1022, side: 'n' },
  { id: 's2', room: 'storage', type: 'fuel',      label: 'Encher o galão',        x: 2190, y: 1438, side: 's' },
  { id: 'm1', room: 'comms',   type: 'align',     label: 'Sintonizar antena',     x: 1560, y: 722, side: 'n' },
  { id: 'm2', room: 'comms',   type: 'wires',     label: 'Religar roteador',      x: 1640, y: 938, side: 's' },
  { id: 'x1', room: 'sec',     type: 'align',     label: 'Ajustar sinal das câmeras', x: 770, y: 938, side: 's' },
];

// O console vira obstáculo retangular encostado na parede
for (const s of stations) {
  if (s.side === 'pad') { s.w = 80; s.h = 64; continue; }
  const horiz = s.side === 'n' || s.side === 's';
  s.w = horiz ? 62 : 40;
  s.h = horiz ? 40 : 62;
  obstacles.push({ kind: 'console', station: s.id, x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h });
}

// Dutos (só o Traíra usa). links = para onde pode ir (o botão cicla).
const vents = [
  { id: 'v1', x: 205,  y: 380,  links: ['v2'] },
  { id: 'v2', x: 205,  y: 1410, links: ['v1'] },
  { id: 'v3', x: 2025, y: 700,  links: ['v6'] },
  { id: 'v6', x: 1590, y: 590,  links: ['v3'] },
  { id: 'v4', x: 2420, y: 1260, links: ['v5'] },
  { id: 'v5', x: 1010, y: 1190, links: ['v4'] },
  { id: 'v7', x: 1100, y: 920,  links: ['v8'] },
  { id: 'v8', x: 1500, y: 920,  links: ['v7'] },
];

// Câmeras de segurança (o que aparece no monitor)
const cameras = [
  { name: 'Refeitório',       x: 1300, y: 420 },
  { name: 'Corredor Oeste',   x: 790,  y: 520 },
  { name: 'Corredor Central', x: 1300, y: 900 },
  { name: 'Corredor Sul',     x: 1680, y: 1250 },
];

export const MAP = {
  name: 'Estação Esperança',
  w: 2600,
  h: 1600,
  rooms,
  halls,
  floors: [...rooms, ...halls],
  obstacles,
  stations,
  vents,
  cameras,
  button: { x: 1300, y: 390 },
  camDesk: { x: 965, y: 725, stand: { x: 965, y: 790 } },
  lights: { x: 1160, y: 1062, stand: { x: 1160, y: 1116 } },
};

export const USE_RANGE = 92;
export const VENT_RANGE = 62;
export const REPORT_RANGE = 120;
export const BUTTON_RANGE = 118;
export const DEVICE_RANGE = 100;
