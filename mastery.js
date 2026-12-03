// Maestrias: nível por jogo (pela experiência acumulada) e conquistas
export const LEVELS = [
  { name: 'Iniciante', xp: 0, icon: '🌱', c: '#8a8a99' },
  { name: 'Bronze', xp: 25, icon: '🥉', c: '#cd7f32' },
  { name: 'Prata', xp: 80, icon: '🥈', c: '#c0c6d0' },
  { name: 'Ouro', xp: 200, icon: '🥇', c: '#f6c453' },
  { name: 'Platina', xp: 450, icon: '💠', c: '#5fd3e6' },
  { name: 'Diamante', xp: 900, icon: '💎', c: '#7aa8ff' },
  { name: 'Mestre', xp: 1600, icon: '👑', c: '#c084fc' },
  { name: 'Lenda', xp: 3000, icon: '🔥', c: '#ff6b4a' }
];

const n = v => Number(v) || 0;

export const XP = {
  poker: s => n(s.hands) + n(s.won) * 3 + n(s.royal) * 100 + n(s.monster) * 15 + n(s.allinWins) * 5,
  sueca: s => n(s.hands) * 2 + n(s.games) * 5 + n(s.matches) * 25 + n(s.capotes) * 30,
  uno: s => n(s.rounds) * 2 + n(s.wins) * 8 + n(s.titles) * 40 + n(s.multi) * 3 + n(s.stack8) * 5,
  chess: s => n(s.games) * 8 + n(s.wins) * 20 + n(s.draws) * 6 + n(s.mates) * 10 + n(s.quick) * 15,
  war: s => n(s.games) * 10 + n(s.wins) * 40 + n(s.conquests) + n(s.kills) * 15,
  mono: s => n(s.games) * 10 + n(s.wins) * 40 + n(s.bought) * 2 + Math.floor(n(s.rent) / 200),
  sinuca: s => n(s.games) * 8 + n(s.wins) * 25 + n(s.balls) * 2 + n(s.eights) * 10,
  kart: s => n(s.races) * 6 + n(s.wins) * 25 + n(s.podiums) * 8,
  vida: s => n(s.games) * 8 + n(s.wins) * 25 + n(s.kids) * 2 + n(s.juizo) * 20 + Math.floor(Math.max(0, n(s.best)) / 100),
  traira: s => n(s.games) * 8 + n(s.wins) * 25 + n(s.impWins) * 10 + n(s.kills) * 4 + n(s.tasks) + n(s.votes) * 5
};

export const ACHIEVEMENTS = {
  poker: [
    ['🏅', 'Primeira vitória', 'Ganhe uma mão', s => n(s.won) >= 1],
    ['🦈', 'Tubarão', 'Ganhe 50 mãos', s => n(s.won) >= 50],
    ['💥', 'Monstro', 'Ganhe com quadra ou melhor', s => n(s.monster) >= 1],
    ['👑', 'Royal Flush', 'Ganhe com um Royal Flush', s => n(s.royal) >= 1],
    ['🔥', 'All-in heroico', 'Ganhe 5 mãos indo all-in', s => n(s.allinWins) >= 5]
  ],
  sueca: [
    ['🚩', 'Primeira partida', 'Ganhe uma partida', s => n(s.matches) >= 1],
    ['🧹', 'Capote!', 'Faça as 120', s => n(s.capotes) >= 1],
    ['🤝', 'Dupla de ouro', 'Ganhe 10 partidas', s => n(s.matches) >= 10]
  ],
  uno: [
    ['✋', 'Bateu!', 'Ganhe uma rodada', s => n(s.wins) >= 1],
    ['🎰', 'Combo', 'Jogue 3+ cartas iguais de uma vez', s => n(s.multi) >= 1],
    ['😈', 'Pesadelo', 'Acumule +8 ou mais', s => n(s.stack8) >= 1],
    ['🏆', 'Campeão', 'Chegue a 500 pontos', s => n(s.titles) >= 1]
  ],
  chess: [
    ['♟️', 'Xeque-mate', 'Vença por mate', s => n(s.mates) >= 1],
    ['⚡', 'Relâmpago', 'Dê mate em até 20 lances', s => n(s.quick) >= 1],
    ['🧠', 'Grande Mestre', 'Vença 25 partidas', s => n(s.wins) >= 25]
  ],
  war: [
    ['🎖️', 'General', 'Vença uma partida', s => n(s.wins) >= 1],
    ['⚔️', 'Rolo compressor', 'Conquiste 100 territórios', s => n(s.conquests) >= 100],
    ['☠️', 'Exterminador', 'Elimine 5 exércitos', s => n(s.kills) >= 5],
    ['🌍', 'Dono do mundo', 'Vença 10 partidas', s => n(s.wins) >= 10]
  ],
  mono: [
    ['🎩', 'Magnata', 'Vença uma partida', s => n(s.wins) >= 1],
    ['🏘️', 'Corretor', 'Compre 40 imóveis', s => n(s.bought) >= 40],
    ['💰', 'Milionário', 'Chegue a $10.000 de patrimônio', s => n(s.best) >= 10000],
    ['🏦', 'Banqueiro', 'Receba $20.000 em aluguéis', s => n(s.rent) >= 20000]
  ],
  sinuca: [
    ['🎱', 'Primeira vitória', 'Vença uma partida de sinuca', s => n(s.wins) >= 1],
    ['🎯', 'Mão firme', 'Encaçape 50 bolas', s => n(s.balls) >= 50],
    ['🏆', 'Rei da 8', 'Vença 10 partidas encaçapando a 8', s => n(s.eights) >= 10],
    ['🔥', 'Tubarão', 'Vença 25 partidas', s => n(s.wins) >= 25]
  ],
  kart: [
    ['🏁', 'Primeira volta', 'Termine uma corrida online', s => n(s.races) >= 1],
    ['🥇', 'Primeiro lugar', 'Vença uma corrida', s => n(s.wins) >= 1],
    ['🏆', 'Freguês do pódio', 'Suba no pódio 20 vezes', s => n(s.podiums) >= 20],
    ['🔥', 'Piloto lendário', 'Vença 25 corridas', s => n(s.wins) >= 25]
  ],
  vida: [
    ['🚗', 'Pé na estrada', 'Termine uma partida do Corre da Vida', s => n(s.games) >= 1],
    ['🏆', 'Venceu na vida', 'Vença uma partida', s => n(s.wins) >= 1],
    ['👪', 'Família grande', 'Tenha 20 crias somando as partidas', s => n(s.kids) >= 20],
    ['⚡', 'Cravou o Juízo', 'Vença no Juízo Final', s => n(s.juizo) >= 1]
  ],
  traira: [
    ['🚀', 'Primeira missão', 'Jogue uma partida de Traíra', s => n(s.games) >= 1],
    ['🔪', 'Traíra de respeito', 'Vença 5 partidas como Traíra', s => n(s.impWins) >= 5],
    ['🔧', 'Faz-tudo', 'Termine 100 tarefas', s => n(s.tasks) >= 100],
    ['🕵️', 'Detetive', 'Vote certo em 25 Traíras', s => n(s.votes) >= 25]
  ]
};

export function levelOf(game, stats) {
  const xp = stats ? XP[game](stats) : 0;
  let k = 0;
  while (k + 1 < LEVELS.length && xp >= LEVELS[k + 1].xp) k++;
  const cur = LEVELS[k], next = LEVELS[k + 1];
  const pct = next ? Math.min(100, Math.round(100 * (xp - cur.xp) / (next.xp - cur.xp))) : 100;
  return { ...cur, index: k, xp, next, pct };
}
