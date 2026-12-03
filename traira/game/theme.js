// ============================================================================
// THEME — tudo que é visual e fácil de trocar fica aqui.
// Mude cores, fontes e proporções sem mexer na lógica do jogo.
// ============================================================================

export const THEME = {
  font: {
    display: "'Baloo 2', 'Trebuchet MS', system-ui, sans-serif",
    body: "'Nunito', 'Segoe UI', system-ui, sans-serif",
  },

  // Espaço lá fora
  space: '#060a19',
  nebulaA: 'rgba(80, 60, 190, 0.20)',
  nebulaB: 'rgba(20, 150, 190, 0.14)',
  star: '#cfe0ff',

  // Paredes
  wallTop: '#1a2140',
  wallEdge: '#36406b',
  wallFaceTop: '#56628f',
  wallFaceBottom: '#3b4572',
  wallFaceLine: 'rgba(0,0,0,0.25)',
  wallThickness: 28,
  wallFaceHeight: 38,

  // Pisos por sala (a = base, b = detalhe)
  floors: {
    cafe:    { a: '#5b6c95', b: '#52628a', style: 'checker' },
    reactor: { a: '#4a4f68', b: '#3f4459', style: 'plates' },
    lab:     { a: '#c9d6e6', b: '#b4c3d6', style: 'tiles' },
    elec:    { a: '#3a3f4f', b: '#2f3341', style: 'grate' },
    nav:     { a: '#3d4f8a', b: '#36467c', style: 'carpet' },
    storage: { a: '#6d6a63', b: '#5f5c56', style: 'diamond' },
    hall:    { a: '#525a75', b: '#474e67', style: 'hall' },
    sec:     { a: '#3b3550', b: '#332e46', style: 'carpet' },
    comms:   { a: '#4b5a6e', b: '#415063', style: 'plates' },
  },

  // Objetos do cenário
  prop: {
    table: '#8a97bd', tableTop: '#a3b0d4', tableRim: '#5d6992',
    metal: '#7d87a6', metalDark: '#4d5574',
    crate: '#b0874f', crateDark: '#86643a',
    screen: '#5ff0ff', screenWarm: '#ffd65f',
    reactorGlow: '#59e6ff',
    danger: '#ff4057',
  },

  // luzes da estação
  lamp: '#ffd99a',
  windowSpace: '#0a1030',
  alarm: '#ff2a48',

  outline: '#141a2e',
  pants: '#2b3150',
  darkness: 'rgba(3, 5, 14, 0.9)',
  ghostDarkness: 'rgba(3, 5, 14, 0.35)',

  // Interface
  ui: {
    panel: 'rgba(14, 19, 40, 0.86)',
    panelSolid: '#111833',
    panelEdge: 'rgba(140, 165, 255, 0.22)',
    text: '#eef2ff',
    muted: '#9aa6cc',
    task: '#ffd23f',      // amarelo das tarefas
    taskBar: '#47e08a',   // barra de progresso
    danger: '#ff4057',    // traíra / matar
    report: '#ff8a3d',
    ok: '#47e08a',
  },

  // Jogadores: cor da roupa e do boné
  players: [
    { name: 'Vermelho', body: '#e8414b' },
    { name: 'Azul',     body: '#3d6df2' },
    { name: 'Verde',    body: '#26b45e' },
    { name: 'Rosa',     body: '#f06cc0' },
    { name: 'Laranja',  body: '#f59330' },
    { name: 'Amarelo',  body: '#f4d23c' },
    { name: 'Preto',    body: '#454d63' },
    { name: 'Branco',   body: '#e6ecf5' },
    { name: 'Roxo',     body: '#8b5cf0' },
    { name: 'Marrom',   body: '#9a6a42' },
    { name: 'Ciano',    body: '#3fd6e8' },
    { name: 'Lima',     body: '#a4e046' },
  ],
  skins: ['#f6d4b4', '#e9b88f', '#cf9466', '#a46a45', '#73492f'],
};

// Utilitário: escurece/clareia um hex
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt < 0) { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}
