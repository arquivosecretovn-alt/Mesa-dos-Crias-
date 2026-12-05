// Opções de personalização. Cada jogador escolhe as suas — só mudam a tela dele.

export const FELTS = [
  { id: 'classico', name: 'Verde Clássico', c: '#0e6b3d' },
  { id: 'esmeralda', name: 'Esmeralda', c: '#078a63' },
  { id: 'royal', name: 'Azul Royal', c: '#1c4fa3' },
  { id: 'oceano', name: 'Oceano', c: '#0b6f82' },
  { id: 'vinho', name: 'Vinho', c: '#7a1631' },
  { id: 'roxo', name: 'Roxo Real', c: '#57308f' },
  { id: 'grafite', name: 'Grafite', c: '#323944' },
  { id: 'meianoite', name: 'Meia-noite', c: '#151c33' },
  { id: 'sunset', name: 'Pôr do Sol', c: '#b1471c' },
  { id: 'rosa', name: 'Rosa Choque', c: '#a11d63' },
  { id: 'reggae', name: 'Reggae (One Love)', c: '#1d7a33', pat: 1 },
  { id: 'gramado', name: 'Gramado', c: '#1f7a34', pat: 1 },
  { id: 'cassino', name: 'Cassino Vermelho', c: '#8e1420', pat: 1 },
  { id: 'couro', name: 'Couro', c: '#6b3f1f', pat: 1 },
  { id: 'galaxia', name: 'Galáxia', c: '#24124a', pat: 1 },
  { id: 'camuflado', name: 'Camuflado', c: '#4a5a2a', pat: 1 }
];

export const RAILS = [
  { id: 'madeira', name: 'Madeira' },
  { id: 'couro', name: 'Couro Preto' },
  { id: 'cromado', name: 'Cromado' },
  { id: 'ouro', name: 'Ouro' },
  { id: 'neon', name: 'Neon' },
  { id: 'carbono', name: 'Fibra de Carbono' },
  { id: 'marmore', name: 'Mármore' }
];

export const BACKS = [
  { id: 'classico', name: 'Clássico Vermelho' },
  { id: 'azul', name: 'Clássico Azul' },
  { id: 'dourado', name: 'Black & Gold' },
  { id: 'neon', name: 'Neon' },
  { id: 'galaxia', name: 'Galáxia' },
  { id: 'ondas', name: 'Ondas' },
  { id: 'carbono', name: 'Carbono' },
  { id: 'brasil', name: 'Brasil' },
  { id: 'portugal', name: 'Portugal' },
  { id: 'belgica', name: 'Bélgica' },
  { id: 'reggae', name: 'Reggae' },
  { id: 'leao', name: 'Leão de Judá' },
  { id: 'bola', name: 'Bola de Futebol' },
  { id: 'crias', name: 'Dos Crias' },
  { id: 'camuflado', name: 'Camuflado' }
];

export const FACES = [
  { id: 'classica', name: 'Clássica' },
  { id: 'quatro', name: '4 Cores' },
  { id: 'jumbo', name: 'Jumbo (números grandes)' },
  { id: 'noturna', name: 'Noturna' },
  { id: 'vintage', name: 'Vintage' }
];

export const ROOMS = [
  { id: 'cassino', name: 'Cassino', c: '#3a0d14' },
  { id: 'neon', name: 'Neon City', c: '#1a0b3b' },
  { id: 'lounge', name: 'Lounge Dourado', c: '#2b1f0f' },
  { id: 'oceano', name: 'Fundo do Mar', c: '#06263a' },
  { id: 'floresta', name: 'Floresta', c: '#0c2617' },
  { id: 'noite', name: 'Noite Pura', c: '#0b0c10' },
  { id: 'jamaica', name: 'Jamaica', c: '#13240f' },
  { id: 'estadio', name: 'Estádio à Noite', c: '#07101f' }
];

export const SPEEDS = [
  { id: 'rapida', name: 'Rápida', v: 0.6 },
  { id: 'normal', name: 'Normal', v: 1 },
  { id: 'suave', name: 'Cinemática', v: 1.35 }
];

export const AVATARS = ['😎', '🤠', '🦊', '🐯', '🦁', '🐼', '🐸', '🐙', '👽', '🤖', '🎩', '👑',
  '🔥', '⚡', '🍀', '🎲', '💎', '🦄', '🐺', '🦈', '🐵', '🥷', '🧙', '🤑'];

export const REACTIONS = ['😂', '🔥', '😱', '👏', '😎', '🤡', '💸', '🙏', '😭', '🤬', '🫡', '🍀'];

export const DEFAULTS = {
  felt: 'classico', rail: 'madeira', back: 'classico', face: 'classica',
  room: 'cassino', speed: 'normal', sound: true, vibrate: true, chess: 'madeira', volFx: 80, volMus: 60
};

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.max(0, Math.min(255, Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}

export function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('mdc_settings') || '{}') }; }
  catch { return { ...DEFAULTS }; }
}

export function saveSettings(s) {
  try { localStorage.setItem('mdc_settings', JSON.stringify(s)); } catch { /* sem storage */ }
}

export function applySettings(s) {
  const b = document.body;
  const felt = FELTS.find(f => f.id === s.felt) || FELTS[0];
  const room = ROOMS.find(r => r.id === s.room) || ROOMS[0];
  const speed = SPEEDS.find(x => x.id === s.speed) || SPEEDS[1];
  b.dataset.rail = s.rail;
  b.dataset.back = s.back;
  b.dataset.face = s.face;
  b.dataset.room = s.room;
  b.dataset.felt = felt.pat ? felt.id : '';
  b.style.setProperty('--felt', felt.c);
  b.style.setProperty('--felt-hi', shade(felt.c, 0.22));
  b.style.setProperty('--felt-lo', shade(felt.c, -0.45));
  b.style.setProperty('--room', room.c);
  b.style.setProperty('--spd', speed.v);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', shade(room.c, -0.3));
  return speed.v;
}
