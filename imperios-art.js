// Impérios: ilustrações animadas das cartas (SVG desenhado aqui mesmo, nada de fotos).
// Cada carta de exército tem o seu soldado (capacete, arma, escudo, montaria) e cada tática/recurso uma cena.
// As animações usam SMIL (<animateTransform>) para funcionar dentro do SVG sem CSS extra.

const SK = { a: '#f1c49b', b: '#c98b5e', c: '#8a5a3b' };
const sh = (h, k) => {
  const n = parseInt(h.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
};
const rot = (vals, dur, cx, cy, delay = 0) => `<animateTransform attributeName="transform" type="rotate" values="${vals.map(v => `${v} ${cx} ${cy}`).join(';')}" dur="${dur}s" begin="${delay}s" repeatCount="indefinite" calcMode="spline" keySplines="${vals.slice(1).map(() => '.45 0 .55 1').join(';')}"/>`;
const bob = (dy, dur, delay = 0) => `<animateTransform attributeName="transform" type="translate" values="0 0;0 ${dy};0 0" dur="${dur}s" begin="${delay}s" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" additive="sum"/>`;
const fade = (vals, dur, delay = 0) => `<animate attributeName="opacity" values="${vals}" dur="${dur}s" begin="${delay}s" repeatCount="indefinite"/>`;

// ---------- peças do soldado ----------
function helmet(k, c, x, y) {
  const m = '#aeb6bf', g = '#d4a63a';
  switch (k) {
    case 'roman': return `<path d="M${x - 7} ${y} a7 7 0 0 1 14 0 v2 h-14z" fill="${m}"/><path d="M${x - 7} ${y + 2} v5 h3 v-5z M${x + 4} ${y + 2} v5 h3 v-5z" fill="${m}"/><path d="M${x - 1.5} ${y - 7} h3 v-4 h-3z" fill="${c}"/>`;
    case 'crest': return `<path d="M${x - 7} ${y} a7 7 0 0 1 14 0 v2 h-14z" fill="${g}"/><path d="M${x - 11} ${y - 6} q11 -9 22 0 l-2 2 q-9 -6 -18 0z" fill="#c0392b"/>`;
    case 'cone': return `<path d="M${x - 7} ${y + 1} L${x} ${y - 10} L${x + 7} ${y + 1}z" fill="${m}"/><path d="M${x - 1} ${y + 1} h2 v6 h-2z" fill="${m}"/>`;
    case 'horned': return `<path d="M${x - 7} ${y + 1} a7 7 0 0 1 14 0z" fill="${m}"/><path d="M${x - 6} ${y - 2} q-6 -2 -6 -9 q3 5 8 5z M${x + 6} ${y - 2} q6 -2 6 -9 q-3 5 -8 5z" fill="#f2e6c8"/>`;
    case 'kabuto': return `<path d="M${x - 9} ${y + 2} q9 -16 18 0z" fill="#2c2c2c"/><path d="M${x - 10} ${y + 2} h20 l-3 4 h-14z" fill="#8b1e1e"/><path d="M${x - 6} ${y - 7} q6 -8 12 0 q-6 -4 -12 0z" fill="${g}"/>`;
    case 'jingasa': return `<path d="M${x - 12} ${y + 2} L${x} ${y - 6} L${x + 12} ${y + 2}z" fill="#3a3a3a"/>`;
    case 'straw': return `<path d="M${x - 13} ${y + 2} L${x} ${y - 5} L${x + 13} ${y + 2}z" fill="#d9b86c"/><path d="M${x - 13} ${y + 2} h26" stroke="#a9873e" stroke-width="1"/>`;
    case 'nemes': return `<path d="M${x - 8} ${y - 2} q8 -9 16 0 v12 l-4 -2 v-6 h-8 v6 l-4 2z" fill="#e6c34a"/><path d="M${x - 8} ${y} h16 M${x - 8} ${y + 3} h16 M${x - 8} ${y + 6} h16" stroke="#2a5aa0" stroke-width="1.1"/>`;
    case 'corinth': return `<path d="M${x - 7} ${y + 6} v-6 a7 7 0 0 1 14 0 v6 h-3 v-4 h-8 v4z" fill="${g}"/><path d="M${x - 10} ${y - 5} q10 -10 20 0 q-4 1 -10 -2 q-6 3 -10 2z" fill="${c}"/>`;
    case 'feather': return `<path d="M${x - 11} ${y + 1} q11 -5 22 0 l-4 1 q-7 -2 -14 0z" fill="#2b2b3a"/><path d="M${x + 4} ${y - 2} q8 -10 10 -4 q-4 0 -10 4z" fill="#f4f4f4"/>`;
    case 'fur': return `<path d="M${x - 8} ${y + 2} a8 7 0 0 1 16 0z" fill="#7b5a3c"/><path d="M${x - 9} ${y + 2} h18 v2 h-18z" fill="#5c412a"/><path d="M${x} ${y - 5} v-6" stroke="${c}" stroke-width="1.5"/>`;
    case 'spike': return `<path d="M${x - 7} ${y + 1} a7 7 0 0 1 14 0z" fill="${m}"/><path d="M${x} ${y - 6} l1 -7 l1 7z" fill="${m}"/><path d="M${x - 8} ${y + 1} h16 v3 h-16z" fill="#6b4a2c"/>`;
    case 'chinese': return `<path d="M${x - 7} ${y + 1} a7 7 0 0 1 14 0z" fill="#c0392b"/><path d="M${x - 9} ${y + 1} h18 v2 h-18z" fill="${g}"/><circle cx="${x}" cy="${y - 7}" r="2" fill="${g}"/>`;
    case 'cnhat': return `<path d="M${x - 11} ${y + 2} q11 -12 22 0z" fill="#2f2a22"/><circle cx="${x}" cy="${y - 4}" r="1.6" fill="#c0392b"/>`;
    case 'plume': return `<path d="M${x - 7} ${y + 1} a7 7 0 0 1 14 0z" fill="${g}"/><path d="M${x} ${y - 6} q6 -10 12 -8 q-6 2 -10 9z" fill="#c0392b"/>`;
    case 'jaguar': return `<path d="M${x - 9} ${y + 6} v-6 a9 9 0 0 1 18 0 v6 l-3 -3 h-12z" fill="#e3a72f"/><circle cx="${x - 4}" cy="${y - 3}" r="1.2" fill="#3b2a12"/><circle cx="${x + 3}" cy="${y - 5}" r="1.2" fill="#3b2a12"/><circle cx="${x + 5}" cy="${y}" r="1" fill="#3b2a12"/><path d="M${x - 8} ${y - 7} l2 -4 l2 3z M${x + 8} ${y - 7} l-2 -4 l-2 3z" fill="#e3a72f"/>`;
    case 'eagle': return `<path d="M${x - 8} ${y + 3} q0 -12 8 -12 q9 0 11 7 l-5 2 v3z" fill="#6b4a2c"/><path d="M${x + 6} ${y - 4} l7 3 l-6 2z" fill="#e6b84a"/><circle cx="${x + 3}" cy="${y - 5}" r="1" fill="#fff"/>`;
    case 'crown': return `<path d="M${x - 9} ${y + 1} q9 -10 18 0z" fill="#16a085"/>${[-8, -4, 0, 4, 8].map((d, i) => `<path d="M${x + d} ${y - 2} q${i % 2 ? 2 : -2} -12 ${i % 2 ? 5 : -3} -14" stroke="${['#e74c3c', '#27ae60', '#f1c40f', '#27ae60', '#e74c3c'][i]}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`).join('')}`;
    case 'tiara': return `<path d="M${x - 7} ${y + 1} L${x - 5} ${y - 9} H${x + 5} L${x + 7} ${y + 1}z" fill="#d4a63a"/><path d="M${x - 9} ${y + 1} h18 v6 q-9 4 -18 0z" fill="#ecdcb0"/>`;
    case 'turban': return `<ellipse cx="${x}" cy="${y - 2}" rx="9" ry="6" fill="#f2efe4"/><path d="M${x - 8} ${y - 1} q8 -6 16 0" stroke="#c9bf9f" fill="none"/><circle cx="${x}" cy="${y - 3}" r="1.6" fill="#c0392b"/>`;
    case 'hood': return `<path d="M${x - 9} ${y + 8} q-1 -18 9 -18 q10 0 9 18 l-3 -4 v-6 h-12 v6z" fill="#3e6b3a"/>`;
    case 'cap': return `<path d="M${x - 7} ${y + 1} a7 6 0 0 1 14 0z" fill="#8b6b45"/>`;
    case 'hard': return `<path d="M${x - 8} ${y + 1} a8 8 0 0 1 16 0z" fill="#7f8c8d"/><path d="M${x - 10} ${y + 1} h20 v2 h-20z" fill="#5d6d7e"/>`;
    case 'band': return `<path d="M${x - 7} ${y - 2} h14 v2.5 h-14z" fill="#e6c34a"/><path d="M${x + 6} ${y - 2} l3 -6" stroke="#f4f4f4" stroke-width="1.5"/>`;
    case 'bear': return `<path d="M${x - 10} ${y + 10} q-2 -20 10 -20 q12 0 10 20 l-4 -6 h-12z" fill="#5a3d26"/><circle cx="${x - 6}" cy="${y - 8}" r="2.5" fill="#5a3d26"/><circle cx="${x + 6}" cy="${y - 8}" r="2.5" fill="#5a3d26"/>`;
    default: return '';
  }
}
function weapon(k, x, y, anim) {
  // (x,y) = mão; desenhado apontando para cima e girado pela animação do braço
  switch (k) {
    case 'spear': return `<path d="M${x} ${y + 14} V${y - 30}" stroke="#8b6b45" stroke-width="1.8"/><path d="M${x - 2.5} ${y - 29} L${x} ${y - 37} L${x + 2.5} ${y - 29}z" fill="#d9dde2"/>`;
    case 'lance': return `<path d="M${x} ${y + 10} V${y - 36}" stroke="#a0784a" stroke-width="2"/><path d="M${x - 2} ${y - 35} L${x} ${y - 44} L${x + 2} ${y - 35}z" fill="#e3e7ea"/><path d="M${x} ${y - 30} l7 3 l-7 3z" fill="#c0392b"/>`;
    case 'sword': return `<path d="M${x} ${y} V${y - 22}" stroke="#dfe4e8" stroke-width="2.6" stroke-linecap="round"/><path d="M${x - 4} ${y} h8" stroke="#d4a63a" stroke-width="2"/>`;
    case 'gladius': return `<path d="M${x} ${y} V${y - 16}" stroke="#dfe4e8" stroke-width="3" stroke-linecap="round"/><path d="M${x - 3.5} ${y} h7" stroke="#8b6b45" stroke-width="2"/>`;
    case 'katana': return `<path d="M${x} ${y} q2 -14 -1 -28" stroke="#eef1f3" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M${x - 3} ${y} h6" stroke="#2c2c2c" stroke-width="2"/><path d="M${x} ${y} v5" stroke="#8b1e1e" stroke-width="2.2"/>`;
    case 'khopesh': return `<path d="M${x} ${y} v-10 q0 -9 7 -10 q-4 3 -4 9 v11" fill="#d4a63a"/>`;
    case 'axe': return `<path d="M${x} ${y + 10} V${y - 20}" stroke="#7a5532" stroke-width="2"/><path d="M${x} ${y - 18} q8 -4 9 4 q-5 -2 -9 2z M${x} ${y - 18} q-8 -4 -9 4 q5 -2 9 2z" fill="#cfd5da"/>`;
    case 'club': return `<path d="M${x} ${y + 6} V${y - 22}" stroke="#6b4a2c" stroke-width="3.2"/>${[-18, -12, -6].map(d => `<path d="M${x - 1.6} ${y + d} l-3 1 l3 1z M${x + 1.6} ${y + d} l3 1 l-3 1z" fill="#1d1d24"/>`).join('')}`;
    case 'hammer': return `<path d="M${x} ${y + 8} V${y - 16}" stroke="#7a5532" stroke-width="2"/><path d="M${x - 5} ${y - 19} h10 v5 h-10z" fill="#7f8c8d"/>`;
    case 'pick': return `<path d="M${x} ${y + 8} V${y - 16}" stroke="#7a5532" stroke-width="2"/><path d="M${x - 9} ${y - 13} q9 -8 18 0 q-9 -4 -18 0z" fill="#95a5a6"/>`;
    case 'halberd': return `<path d="M${x} ${y + 14} V${y - 32}" stroke="#8b6b45" stroke-width="1.8"/><path d="M${x} ${y - 30} q8 1 7 9 q-3 -4 -7 -3z" fill="#d9dde2"/><path d="M${x - 2} ${y - 31} L${x} ${y - 38} L${x + 2} ${y - 31}z" fill="#d9dde2"/>`;
    case 'knife': return `<path d="M${x} ${y} l-2 -9 l2 -4 l2 4z" fill="#1d1d24"/>`;
    case 'javelin': return `<path d="M${x} ${y + 8} V${y - 28}" stroke="#a0784a" stroke-width="1.4"/><path d="M${x - 1.8} ${y - 27} L${x} ${y - 33} L${x + 1.8} ${y - 27}z" fill="#d9dde2"/>`;
    case 'banner': return `<path d="M${x} ${y + 14} V${y - 34}" stroke="#7a5532" stroke-width="1.8"/><path d="M${x} ${y - 34} h14 l-4 6 l4 6 h-14z" fill="#c0392b">${anim ? `<animateTransform attributeName="transform" type="skewY" values="0;-6;0" dur="1.4s" repeatCount="indefinite"/>` : ''}</path>`;
    default: return '';
  }
}
function shield(k, c, x, y) {
  const dk = sh(c, -0.35), lt = sh(c, 0.25);
  switch (k) {
    case 'round': return `<circle cx="${x}" cy="${y}" r="9" fill="${c}" stroke="${dk}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="2.6" fill="#d4a63a"/>`;
    case 'wood': return `<circle cx="${x}" cy="${y}" r="9.5" fill="#a87444" stroke="#5a3d26" stroke-width="1.6"/><path d="M${x - 9} ${y} h18 M${x} ${y - 9} v18" stroke="${c}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="2.4" fill="#7f8c8d"/>`;
    case 'scutum': return `<rect x="${x - 7}" y="${y - 12}" width="14" height="24" rx="3" fill="${c}" stroke="${dk}" stroke-width="1.4"/><path d="M${x} ${y - 10} v20 M${x - 5} ${y} h10" stroke="#e6c34a" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="2.2" fill="#e6c34a"/>`;
    case 'kite': return `<path d="M${x - 8} ${y - 10} h16 v6 q0 10 -8 16 q-8 -6 -8 -16z" fill="${c}" stroke="${dk}" stroke-width="1.4"/><path d="M${x} ${y - 9} v18" stroke="${lt}" stroke-width="2"/>`;
    case 'tower': return `<rect x="${x - 8}" y="${y - 14}" width="16" height="28" rx="2" fill="${c}" stroke="${dk}" stroke-width="1.6"/><path d="M${x - 8} ${y - 6} h16 M${x - 8} ${y + 4} h16" stroke="${dk}" stroke-width="1"/>`;
    case 'aspis': return `<circle cx="${x}" cy="${y}" r="10" fill="#c79a3a" stroke="#7a5a1c" stroke-width="1.6"/><path d="M${x - 4} ${y - 4} l8 8 M${x + 4} ${y - 4} l-8 8" stroke="${c}" stroke-width="2.2"/>`;
    case 'crescent': return `<path d="M${x - 8} ${y - 8} q8 6 16 0 q0 14 -8 18 q-8 -4 -8 -18z" fill="#a87444" stroke="#5a3d26" stroke-width="1.2"/>`;
    case 'wicker': return `<path d="M${x - 7} ${y - 12} h14 v20 q-7 6 -14 0z" fill="#c9a46a" stroke="#7a5532" stroke-width="1.2"/>${[-8, -4, 0, 4].map(d => `<path d="M${x - 7} ${y + d} h14" stroke="#7a5532" stroke-width=".7"/>`).join('')}`;
    case 'aztec': return `<circle cx="${x}" cy="${y}" r="9" fill="#f4e3b5" stroke="#16a085" stroke-width="2"/><path d="M${x - 9} ${y + 3} h18" stroke="#e74c3c" stroke-width="2"/>${[-6, 0, 6].map(d => `<path d="M${x + d} ${y + 9} v5" stroke="#27ae60" stroke-width="1.6"/>`).join('')}`;
    default: return '';
  }
}
function horse(c, x, y, armored) {
  const hc = armored ? '#8e98a1' : '#7a4e2d', dk = armored ? '#5d6670' : '#4e301a';
  return `<g><g>${bob(-1.5, .5)}
    <path d="M${x - 22} ${y - 14} q2 -10 22 -10 q16 0 20 6 l8 -12 q5 -3 7 2 l-4 14 q-2 6 -8 6 h-4 q-2 8 -14 9 h-14 q-12 -1 -13 -15z" fill="${hc}"/>
    ${armored ? `<path d="M${x - 20} ${y - 12} q20 -12 38 -2 v8 q-20 6 -38 0z" fill="${sh(c, -0.2)}" opacity=".9"/>` : `<path d="M${x - 18} ${y - 10} h26 v6 h-26z" fill="${c}"/>`}
    <path d="M${x + 26} ${y - 22} q-4 -6 -10 -4" stroke="${dk}" stroke-width="3" fill="none"/>
    <path d="M${x - 22} ${y - 12} q-8 2 -9 12" stroke="${dk}" stroke-width="3" fill="none"/></g>
    <g stroke="${dk}" stroke-width="3.4" stroke-linecap="round">
      <path d="M${x - 16} ${y - 4} v14">${rot([20, -20, 20], .5, x - 16, y - 4)}</path>
      <path d="M${x - 9} ${y - 4} v14">${rot([-20, 20, -20], .5, x - 9, y - 4)}</path>
      <path d="M${x + 9} ${y - 4} v14">${rot([-20, 20, -20], .5, x + 9, y - 4)}</path>
      <path d="M${x + 16} ${y - 4} v14">${rot([20, -20, 20], .5, x + 16, y - 4)}</path></g></g>`;
}
// soldado em pé (ou montado): corpo + cabeça + capacete + braço com arma + escudo
function soldier(o) {
  const c = o.c || '#c0392b', skin = o.skin || SK.a;
  const x = o.x || 50, base = o.base || 88, s = o.s || 1;
  const mounted = !!o.mount;
  const hip = mounted ? base - 30 : base - 22;
  const neck = hip - 20;
  const hy = neck - 7;
  let out = '';
  if (o.mount === 'horse') out += horse(c, x, base, o.armored);
  if (o.mount === 'chariot') out += `<g>${bob(-1, .45)}<path d="M${x - 30} ${base - 22} h34 v-10 h-34z" fill="#c79a3a" stroke="#7a5a1c" stroke-width="1.4"/></g><g><circle cx="${x - 14}" cy="${base - 10}" r="10" fill="none" stroke="#6b4a2c" stroke-width="2.2"/>${[0, 45, 90, 135].map(a => `<path d="M${x - 14} ${base - 20} V${base}" stroke="#6b4a2c" stroke-width="1.3" transform="rotate(${a} ${x - 14} ${base - 10})"/>`).join('')}${rot([0, 360], 1.2, x - 14, base - 10)}</g>${horse('#c79a3a', x + 26, base, false)}`;
  const body = `
    ${o.cape ? `<path d="M${x - 7} ${neck + 2} q-8 18 -4 ${hip - neck + 6} h22 q4 -10 -4 -${hip - neck - 6}z" fill="${o.cape}">${rot([0, 4, 0], 2.2, x, neck)}</path>` : ''}
    ${mounted ? `<path d="M${x - 6} ${hip} l-6 14 M${x + 6} ${hip} l6 12" stroke="${sh(c, -0.4)}" stroke-width="5" stroke-linecap="round"/>` : `<path d="M${x - 5} ${hip} v20 M${x + 5} ${hip} v20" stroke="${o.legs || sh(c, -0.45)}" stroke-width="5.2" stroke-linecap="round"/><path d="M${x - 8} ${base} h6 M${x + 2} ${base} h6" stroke="#3b2a1a" stroke-width="3" stroke-linecap="round"/>`}
    <path d="M${x - 9} ${hip + 2} L${x - 8} ${neck + 2} q8 -4 16 0 L${x + 9} ${hip + 2}z" fill="${c}"/>
    ${o.armor ? `<path d="M${x - 8} ${neck + 4} h16 M${x - 8} ${neck + 9} h16 M${x - 8} ${neck + 14} h16" stroke="${o.armor}" stroke-width="1.6"/>` : ''}
    <path d="M${x - 9} ${hip} h18 v3 h-18z" fill="#5a3d26"/>
    <rect x="${x - 2.5}" y="${neck - 2}" width="5" height="4" fill="${skin}"/>
    <circle cx="${x}" cy="${hy}" r="6.5" fill="${skin}"/>
    <circle cx="${x + 2.4}" cy="${hy - .5}" r=".9" fill="#2b1d12"/>
    ${o.beard ? `<path d="M${x - 5} ${hy + 2} q5 9 10 0z" fill="${o.beard}"/>` : ''}
    ${helmet(o.helmet, o.crest || '#c0392b', x, hy - 3)}`;
  const shoulder = { x: x + 7, y: neck + 4 };
  const hand = { x: x + 12, y: neck + 14 };
  const atk = o.anim === 'attack' ? [0, -40, 30, 0] : o.anim === 'thrust' ? [10, -10, 10] : [4, -4, 4];
  let arm;
  if (o.weapon === 'bow' || o.weapon === 'crossbow' || o.weapon === 'musket') {
    // arma de tiro apontando para a frente, com flecha/fumaça saindo
    const ax = x + 8, ay = neck + 8;
    const gun = o.weapon === 'bow' ? `<path d="M${ax + 8} ${ay - 14} q8 14 0 28" stroke="#7a5532" stroke-width="2" fill="none"/><path d="M${ax + 8} ${ay - 14} L${ax + 2} ${ay} L${ax + 8} ${ay + 14}" stroke="#eee" stroke-width=".7" fill="none"><animate attributeName="d" values="M${ax + 8} ${ay - 14} L${ax + 2} ${ay} L${ax + 8} ${ay + 14};M${ax + 8} ${ay - 14} L${ax - 4} ${ay} L${ax + 8} ${ay + 14};M${ax + 8} ${ay - 14} L${ax + 8} ${ay} L${ax + 8} ${ay + 14}" dur="1.6s" repeatCount="indefinite"/></path>`
      : o.weapon === 'crossbow' ? `<path d="M${ax - 2} ${ay} h22" stroke="#6b4a2c" stroke-width="3"/><path d="M${ax + 16} ${ay - 9} q4 9 0 18" stroke="#3b2a1a" stroke-width="2" fill="none"/>`
        : `<path d="M${ax - 4} ${ay + 2} L${ax + 26} ${ay - 4}" stroke="#5a3d26" stroke-width="3.2"/><path d="M${ax + 10} ${ay} L${ax + 27} ${ay - 4}" stroke="#7f8c8d" stroke-width="1.8"/>`;
    const shot = o.weapon === 'musket'
      ? `<circle cx="${ax + 31}" cy="${ay - 5}" r="3" fill="#ddd" opacity="0">${fade('0;0;.9;0', 1.6)}<animate attributeName="r" values="2;2;7;10" dur="1.6s" repeatCount="indefinite"/></circle>`
      : `<path d="M${ax} ${ay} h12" stroke="#5a3d26" stroke-width="1.2" opacity="0"><animateTransform attributeName="transform" type="translate" values="0 0;0 0;40 -4" keyTimes="0;.6;1" dur="1.6s" repeatCount="indefinite"/>${fade('0;0;1;1;0', 1.6)}</path>`;
    arm = `${gun}${shot}<path d="M${shoulder.x - 2} ${shoulder.y} L${ax + 6} ${ay}" stroke="${skin}" stroke-width="4" stroke-linecap="round"/>`;
  } else {
    arm = `<g>${rot(atk, o.anim === 'attack' ? 1.8 : 2.4, shoulder.x, shoulder.y)}
      <path d="M${shoulder.x} ${shoulder.y} L${hand.x} ${hand.y}" stroke="${skin}" stroke-width="4" stroke-linecap="round"/>
      ${weapon(o.weapon, hand.x, hand.y, true)}</g>`;
  }
  const shieldG = o.shield ? `<g>${rot([0, -3, 0], 2.4, x - 8, neck + 12)}${shield(o.shield, o.sc || c, x - 9, neck + 12)}</g>` : '';
  return `<g transform="translate(${x} ${base}) scale(${s}) translate(${-x} ${-base})">${out}<g>${mounted ? bob(-1.5, .5) : bob(-1, 1.8, o.delay || 0)}${o.weapon === 'banner' ? arm : ''}${body}${o.weapon !== 'banner' ? arm : ''}${shieldG}</g></g>`;
}

// ---------- cenários ----------
function bg(c, kind = 'field') {
  const top = sh(c, -0.55), mid = sh(c, -0.15);
  return `<defs><linearGradient id="g-${c.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".72" stop-color="${mid}"/><stop offset="1" stop-color="${sh(c, 0.25)}"/></linearGradient></defs>
    <rect width="100" height="100" fill="url(#g-${c.slice(1)})"/>
    <circle cx="80" cy="22" r="10" fill="#fff6d0" opacity=".5"/>
    ${kind === 'field' ? `<path d="M0 78 q25 -8 50 -2 t50 -2 V100 H0z" fill="${sh(c, -0.5)}" opacity=".55"/><path d="M0 88 H100 V100 H0z" fill="#3b2a1a" opacity=".5"/>` : ''}`;
}
const dice = (x, y, s, v, spin) => `<g transform="translate(${x} ${y}) scale(${s})"><g>${spin ? rot([0, 360], 2.2, 0, 0) : ''}<rect x="-8" y="-8" width="16" height="16" rx="3.5" fill="#fff" stroke="#c0392b" stroke-width="1.2"/>${({ 1: [[0, 0]], 3: [[-4, -4], [0, 0], [4, 4]], 5: [[-4, -4], [4, -4], [0, 0], [-4, 4], [4, 4]], 6: [[-4, -4], [4, -4], [-4, 0], [4, 0], [-4, 4], [4, 4]] }[v] || [[0, 0]]).map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.6" fill="#c0392b"/>`).join('')}</g></g>`;
const coin = (x, y, r, d = 0) => `<g><circle cx="${x}" cy="${y}" r="${r}" fill="#f1c40f" stroke="#b7950b" stroke-width="1.2"/><text x="${x}" y="${y + r * 0.38}" font-size="${r * 1.1}" text-anchor="middle" fill="#9a7d0a" font-weight="900">$</text>${bob(-4, 1.6, d)}</g>`;
const wall = (y, c) => `<path d="M8 ${y} h84 v-18 h-6 v4 h-6 v-4 h-6 v4 h-6 v-4 h-6 v4 h-6 v-4 h-6 v4 h-6 v-4 h-6 v4 h-6 v-4 h-6 v4 h-6 v-4 h-6 v4 h-6 v-4 h-6z" fill="${c || '#a39279'}" stroke="#5c5040" stroke-width="1"/>${[0, 1, 2, 3, 4].map(k => `<path d="M${10 + k * 18} ${y - 9} h12" stroke="#5c5040" stroke-width=".8"/>`).join('')}`;
const flame = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 q-8 -6 -2 -18 q2 6 6 4 q-2 -8 4 -12 q2 10 6 12 q6 10 -6 14z" fill="#ff7a1a"><animateTransform attributeName="transform" type="scale" values="1 1;1.06 .92;1 1" dur=".6s" repeatCount="indefinite"/></path><path d="M2 -2 q-4 -4 0 -10 q4 6 4 10z" fill="#ffe08a"/></g>`;
const scroll = (x, y, s, txt = '') => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-16" y="-10" width="32" height="22" fill="#f3e3bc" stroke="#a0784a"/><circle cx="-16" cy="1" r="3" fill="#d9c08d"/><circle cx="16" cy="1" r="3" fill="#d9c08d"/>${[-5, 0, 5].map(d => `<path d="M-11 ${d} h22" stroke="#a0784a" stroke-width=".8"/>`).join('')}${txt}</g>`;
const arrowsFly = n => Array.from({ length: n }, (_, k) => `<path d="M10 ${30 + k * 9} h12 M22 ${30 + k * 9} l-3 -2 M22 ${30 + k * 9} l-3 2" stroke="#3b2a1a" stroke-width="1.3" fill="none"><animateTransform attributeName="transform" type="translate" values="-20 10;80 -6" dur="${1.2 + k * 0.15}s" repeatCount="indefinite"/></path>`).join('');
const ship = (c, x = 50, y = 74) => `<g><g>${rot([-3, 3, -3], 3, x, y)}<path d="M${x - 32} ${y} h64 q-6 12 -20 12 h-24 q-14 0 -20 -12z" fill="#7a4e2d"/><path d="M${x + 28} ${y} q8 -4 6 -14 q-4 4 -8 4z" fill="#d4a63a"/><path d="M${x} ${y} V${y - 42}" stroke="#4e301a" stroke-width="2"/><path d="M${x - 16} ${y - 38} h32 v28 h-32z" fill="${c}"/><path d="M${x - 16} ${y - 30} h32 M${x - 16} ${y - 20} h32" stroke="#fff" stroke-width="2.4" opacity=".7"/>${[-22, -12, -2, 8, 18].map(d => `<circle cx="${x + d}" cy="${y + 4}" r="3" fill="#d4a63a" stroke="#7a5a1c"/>`).join('')}</g></g><path d="M0 ${y + 12} q12 -4 25 0 t25 0 t25 0 t25 0 V100 H0z" fill="#2471a3" opacity=".8"><animateTransform attributeName="transform" type="translate" values="0 0;-6 1;0 0" dur="2.4s" repeatCount="indefinite"/></path>`;

// ---------- catálogo ----------
const U = {
  recruta: c => soldier({ c: '#8b6b45', helmet: 'cap', weapon: 'spear', anim: 'thrust' }),
  infantaria: c => soldier({ c: '#7b8794', helmet: 'cone', weapon: 'sword', shield: 'round', sc: '#2e86c1', anim: 'attack' }),
  arqueiro: c => soldier({ c: '#3e6b3a', helmet: 'hood', weapon: 'bow' }) + arrowsFly(1),
  cavaleiro: c => soldier({ c: '#7b8794', helmet: 'cone', weapon: 'lance', shield: 'kite', sc: '#c0392b', mount: 'horse', s: 0.92 }),
  guarnicao: c => wall(88, '#8e8270') + soldier({ c: '#6d7b8a', helmet: 'cone', weapon: 'spear', shield: 'tower', sc: '#7f8c8d', base: 76, s: 0.8 }),
  legionario: c => soldier({ c: '#c0392b', helmet: 'roman', weapon: 'gladius', shield: 'scutum', sc: '#b03a2e', armor: '#d5d8dc', anim: 'attack' }),
  centuriao: c => soldier({ c: '#a93226', helmet: 'crest', weapon: 'gladius', shield: 'scutum', sc: '#922b21', armor: '#d4a63a', cape: '#7b241c', anim: 'attack' }),
  engenheiro: c => `<path d="M14 88 q36 -12 72 0" stroke="#d9c08d" stroke-width="6" fill="none"/>` + soldier({ c: '#a04000', helmet: 'cap', weapon: 'hammer', anim: 'attack' }),
  arqueiro_cavalo: c => soldier({ c: '#8e9b3a', helmet: 'fur', weapon: 'bow', mount: 'horse', s: 0.92 }) + arrowsFly(2),
  lanceiro: c => soldier({ c: '#6e7b3a', helmet: 'spike', weapon: 'spear', shield: 'round', sc: '#5c412a', armor: '#a3a86b', anim: 'thrust' }),
  khan: c => soldier({ c: '#6c3483', helmet: 'fur', crest: '#f1c40f', weapon: 'sword', cape: '#4a235a', mount: 'horse', anim: 'attack', beard: '#2b1d12', s: 0.92 }),
  nubio: c => soldier({ c: '#f2efe4', skin: SK.c, helmet: 'band', weapon: 'bow', legs: SK.c }) + arrowsFly(1),
  carro: c => soldier({ c: '#f2efe4', skin: SK.b, helmet: 'nemes', weapon: 'bow', mount: 'chariot', x: 38, s: 0.85 }),
  guarda_real: c => soldier({ c: '#f2efe4', skin: SK.b, helmet: 'nemes', weapon: 'khopesh', shield: 'tower', sc: '#2a5aa0', armor: '#d4a63a', anim: 'attack' }),
  hoplita: c => soldier({ c: '#2e86c1', helmet: 'corinth', crest: '#c0392b', weapon: 'spear', shield: 'aspis', sc: '#1a5276', anim: 'thrust' }),
  falange: c => [24, 50, 76].map((x, i) => soldier({ c: '#2e86c1', helmet: 'corinth', crest: '#c0392b', weapon: 'spear', shield: 'aspis', sc: '#1a5276', x, s: 0.72, anim: 'thrust', delay: i * 0.3 })).join(''),
  peltasta: c => soldier({ c: '#5499c7', helmet: 'cap', weapon: 'javelin', shield: 'crescent', anim: 'attack' }),
  besteiro: c => soldier({ c: '#b03a2e', helmet: 'cnhat', weapon: 'crossbow', armor: '#e6b0aa' }),
  soldado_muralha: c => wall(70, '#9c8f7a') + soldier({ c: '#b03a2e', helmet: 'chinese', weapon: 'halberd', armor: '#f5b041', anim: 'thrust' }),
  general: c => soldier({ c: '#922b21', helmet: 'plume', weapon: 'sword', armor: '#f4d03f', cape: '#641e16', beard: '#1b1b1b', anim: 'attack' }) + `<path d="M30 30 V10 h-12 l4 5 l-4 5 h12" fill="#f1c40f" stroke="#7d6608"/>`,
  berserker: c => soldier({ c: '#5a3d26', helmet: 'bear', weapon: 'axe', beard: '#d35400', anim: 'attack', skin: SK.a }),
  saqueador: c => soldier({ c: '#5d6d7e', helmet: 'horned', weapon: 'axe', shield: 'wood', sc: '#c0392b', beard: '#e67e22', anim: 'attack' }),
  draco: c => `<path d="M66 20 q16 -6 18 8 q-6 -2 -8 4 q-4 -6 -10 -2z" fill="#27ae60"/>` + soldier({ c: '#34495e', helmet: 'horned', weapon: 'banner', shield: 'wood', sc: '#27ae60', beard: '#f5cba7' }),
  jaguar: c => soldier({ c: '#e3a72f', helmet: 'jaguar', weapon: 'club', shield: 'aztec', skin: SK.b, anim: 'attack', armor: '#3b2a12' }),
  aguia: c => soldier({ c: '#6b4a2c', helmet: 'eagle', weapon: 'club', shield: 'aztec', skin: SK.b, anim: 'attack' }),
  sacerdote_guerreiro: c => soldier({ c: '#16a085', helmet: 'crown', weapon: 'knife', cape: '#c0392b', skin: SK.b, anim: 'attack' }),
  mosqueteiro: c => soldier({ c: '#2e4a9e', helmet: 'feather', weapon: 'musket', armor: '#f4f4f4' }),
  artilharia: c => `<g>${rot([0, -3, 0], .8, 40, 74)}<path d="M18 72 L62 60 l3 10 L22 80z" fill="#2c3e50"/><circle cx="64" cy="65" r="4" fill="#1b2631"/></g><circle cx="30" cy="82" r="9" fill="none" stroke="#6b4a2c" stroke-width="3"/><circle cx="70" cy="58" r="4" fill="#eee" opacity="0">${fade('0;.9;0', 1.4)}<animate attributeName="r" values="3;12;16" dur="1.4s" repeatCount="indefinite"/></circle>` + soldier({ c: '#2e4a9e', helmet: 'feather', weapon: 'none', x: 80, s: 0.62 }),
  engenheiro_cerco: c => wall(88, '#9c8f7a') + `<path d="M58 70 l10 -6 l4 8 l-8 2z" fill="#7d6e5a"><animateTransform attributeName="transform" type="translate" values="0 0;6 10;0 0" dur="1.8s" repeatCount="indefinite"/></path>` + soldier({ c: '#5d6d7e', helmet: 'hard', weapon: 'pick', anim: 'attack', x: 40, base: 74, s: 0.82 }),
  samurai: c => soldier({ c: '#8b1e1e', helmet: 'kabuto', weapon: 'katana', armor: '#2c2c2c', anim: 'attack' }) + `<g opacity=".7">${[[20, 20], [82, 40], [14, 56]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#f8c8dc"><animateTransform attributeName="transform" type="translate" values="0 0;8 30" dur="${3 + i}s" repeatCount="indefinite"/></circle>`).join('')}</g>`,
  ashigaru: c => soldier({ c: '#5b2c6f', helmet: 'jingasa', weapon: 'spear', armor: '#2c2c2c', anim: 'thrust' }),
  ronin: c => soldier({ c: '#566573', helmet: 'straw', weapon: 'katana', cape: '#34495e', anim: 'attack' }),
  imortal: c => soldier({ c: '#8e44ad', helmet: 'tiara', weapon: 'spear', shield: 'wicker', armor: '#d4a63a', beard: '#1b1b1b', anim: 'thrust' }),
  arqueiro_persa: c => soldier({ c: '#a569bd', helmet: 'turban', weapon: 'bow', beard: '#1b1b1b' }) + arrowsFly(1),
  cataphract: c => soldier({ c: '#7d3c98', helmet: 'spike', weapon: 'lance', armor: '#bdc3c7', mount: 'horse', armored: true, s: 0.92 })
};
const SC = {
  emboscada: () => `<path d="M0 90 q12 -30 26 -8 q10 -26 24 -2 q14 -28 26 0 q12 -22 24 4 V100 H0z" fill="#1e4d2b"/>${[[22, 74], [52, 76], [80, 78]].map(([x, y], i) => `<g>${fade('0;1;1;0', 2.4, i * 0.5)}<ellipse cx="${x - 3}" cy="${y}" rx="2.4" ry="1.4" fill="#fff"/><ellipse cx="${x + 3}" cy="${y}" rx="2.4" ry="1.4" fill="#fff"/><circle cx="${x - 3}" cy="${y}" r=".9" fill="#c0392b"/><circle cx="${x + 3}" cy="${y}" r=".9" fill="#c0392b"/></g>`).join('')}${dice(78, 26, 1, 5, true)}`,
  reforco: () => [18, 38, 58, 78].map((x, i) => soldier({ c: '#7b8794', helmet: 'cone', weapon: 'spear', shield: 'round', sc: '#c0392b', x, s: 0.55, base: 88, delay: i * 0.2 })).join(''),
  retirada: () => `<path d="M40 88 V22" stroke="#6b4a2c" stroke-width="3"/><path d="M40 24 q14 -6 28 0 q-14 6 -28 12" fill="#fff"><animate attributeName="d" values="M40 24 q14 -6 28 0 q-14 6 -28 12;M40 24 q14 6 28 0 q-14 -6 -28 12;M40 24 q14 -6 28 0 q-14 6 -28 12" dur="1.6s" repeatCount="indefinite"/></path>`,
  diplomacia: () => scroll(50, 40, 1.3) + `<path d="M24 76 q12 -10 26 0 q14 -10 26 0" stroke="#f1c49b" stroke-width="8" fill="none" stroke-linecap="round"><animateTransform attributeName="transform" type="translate" values="0 0;0 -2;0 0" dur="1s" repeatCount="indefinite"/></path>`,
  sabotagem: () => `<path d="M30 80 l40 -50" stroke="#bdc3c7" stroke-width="4" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" values="0 50 55;-12 50 55;0 50 55" dur="1.2s" repeatCount="indefinite"/></path><path d="M26 84 l8 -8" stroke="#5a3d26" stroke-width="6" stroke-linecap="round"/>` + flame(72, 82, 1),
  marcha: () => [20, 42, 64].map((x, i) => `<path d="M${x} ${80 - i * 12} q4 -6 8 0 q2 6 -4 7 q-6 -1 -4 -7z" fill="#3b2a1a" opacity="0">${fade('0;1;0', 1.8, i * 0.4)}</path>`).join('') + `<path d="M20 30 h50 l-8 -8 M70 30 l-8 8" stroke="#f4d03f" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  sorte: () => dice(36, 58, 1.8, 6, true) + dice(66, 44, 1.4, 5, true) + `<path d="M76 76 q-6 -6 0 -10 q6 4 0 10 q6 -6 10 0 q-4 6 -10 0 q6 6 0 10 q-6 -4 0 -10 q-6 6 -10 0 q4 -6 10 0z" fill="#27ae60"/>`,
  maldicao: () => `<circle cx="50" cy="56" r="26" fill="#6c3483" opacity=".35">${fade('.2;.5;.2', 2)}</circle><path d="M38 52 a12 12 0 1 1 24 0 v8 h-24z" fill="#ecf0f1"/><circle cx="45" cy="52" r="3" fill="#1b1b1b"/><circle cx="55" cy="52" r="3" fill="#1b1b1b"/>` + dice(74, 30, 1.1, 1, true),
  colheita: () => [26, 42, 58, 74].map((x, i) => `<g>${rot([-6, 6, -6], 2, x, 90, i * 0.3)}<path d="M${x} 90 V50" stroke="#b7950b" stroke-width="2"/>${[0, 8, 16].map(d => `<ellipse cx="${x - 3}" cy="${54 + d}" rx="2.4" ry="4.4" fill="#f4d03f"/><ellipse cx="${x + 3}" cy="${54 + d}" rx="2.4" ry="4.4" fill="#f4d03f"/>`).join('')}</g>`).join(''),
  comercio: () => `<path d="M50 30 V78 M30 40 h40" stroke="#7a5532" stroke-width="3"/><g>${rot([-8, 8, -8], 2.4, 50, 40)}<path d="M30 40 l-8 18 h16z M70 40 l-8 18 h16z" fill="#d4a63a" opacity=".8"/></g>` + coin(26, 72, 6) + coin(74, 72, 6, 0.5),
  tributo: () => `<rect x="28" y="56" width="44" height="28" rx="3" fill="#7a4e2d" stroke="#4e301a" stroke-width="2"/><path d="M28 56 q22 -16 44 0" fill="#935d33"/>` + coin(40, 50, 6) + coin(56, 46, 6, 0.4) + coin(48, 36, 5, 0.8),
  conquista: () => `<path d="M10 92 q40 -40 80 0z" fill="#4a6b2c"/><path d="M50 56 V14" stroke="#5a3d26" stroke-width="3"/><path d="M50 16 h28 l-6 8 l6 8 h-28z" fill="#c0392b"><animate attributeName="d" values="M50 16 h28 l-6 8 l6 8 h-28z;M50 16 h26 l-4 9 l6 7 h-28z;M50 16 h28 l-6 8 l6 8 h-28z" dur="1.2s" repeatCount="indefinite"/></path><path d="M60 26 l4 -6 l4 6" stroke="#f1c40f" stroke-width="1.5" fill="none"/>`,
  disciplina: () => [22, 40, 58, 76].map((x, i) => `<g>${bob(-2, 1, i * 0.25)}${shield('scutum', '#c0392b', x, 60)}</g>`).join('') + dice(50, 26, 1, 6, false),
  senado: () => [20, 36, 64, 80].map(x => `<rect x="${x - 4}" y="34" width="8" height="48" fill="#ecf0f1"/>`).join('') + `<path d="M10 34 L50 14 L90 34z" fill="#ecf0f1"/>` + scroll(50, 62, 0.8),
  terror: () => `<path d="M0 100 V60 q50 -30 100 0 V100z" fill="#1b1b1b" opacity=".6"/>${[30, 70].map((x, i) => `<g>${rot([-4, 4, -4], 1.6, x, 90, i * 0.3)}<path d="M${x} 90 V30" stroke="#5a3d26" stroke-width="2"/><path d="M${x - 8} 36 a8 8 0 1 1 16 0 v6 h-16z" fill="#ecf0f1"/><circle cx="${x - 3}" cy="36" r="2" fill="#1b1b1b"/><circle cx="${x + 3}" cy="36" r="2" fill="#1b1b1b"/></g>`).join('')}`,
  yam: () => `<rect x="18" y="52" width="30" height="34" fill="#a87444"/><path d="M14 52 L33 36 L52 52z" fill="#7a4e2d"/>` + soldier({ c: '#8e9b3a', helmet: 'fur', weapon: 'none', mount: 'horse', x: 70, s: 0.55 }) + scroll(30, 26, 0.6),
  cerco_rapido: () => wall(88, '#9c8f7a') + [30, 62].map((x, i) => `<g><path d="M${x} 88 l10 -40 M${x + 8} 88 l10 -40" stroke="#7a5532" stroke-width="2"/>${[0, 1, 2, 3].map(k => `<path d="M${x + 2 + k * 2.5} ${80 - k * 10} h8" stroke="#7a5532" stroke-width="1.6"/>`).join('')}${bob(-2, 1, i * 0.4)}</g>`).join(''),
  maravilha: () => `<path d="M14 88 L50 22 L86 88z" fill="#e5c07b"/><path d="M50 22 L86 88 H58z" fill="#c8a35a"/>${[40, 54, 68, 80].map(y => `<path d="M${14 + (88 - y) * 0} ${y}" />`).join('')}<circle cx="50" cy="22" r="5" fill="#fff6d0">${fade('.4;1;.4', 1.8)}</circle>`,
  nilo: () => [62, 72, 82].map((y, i) => `<path d="M0 ${y} q12 -6 25 0 t25 0 t25 0 t25 0" stroke="#5dade2" stroke-width="5" fill="none"><animateTransform attributeName="transform" type="translate" values="0 0;-12 0;0 0" dur="${2 + i * 0.4}s" repeatCount="indefinite"/></path>`).join('') + `<path d="M20 50 q6 -20 12 0 M70 48 q6 -20 12 0" stroke="#27ae60" stroke-width="3" fill="none"/>`,
  sacerdote: () => `<circle cx="50" cy="44" r="22" fill="#f9e79f" opacity=".3">${fade('.2;.6;.2', 2)}</circle><path d="M50 30 a8 9 0 1 1 0.1 0 M50 48 V80 M38 54 h24" stroke="#d4a63a" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  agora: () => [22, 40, 60, 78].map(x => `<rect x="${x - 3}" y="40" width="6" height="44" fill="#ecf0f1"/>`).join('') + `<path d="M12 40 L50 22 L88 40z" fill="#ecf0f1"/><path d="M30 64 q8 -8 16 0 q-8 6 -16 0z" fill="#fff"><animateTransform attributeName="transform" type="translate" values="0 0;0 -4;0 0" dur="1.6s" repeatCount="indefinite"/></path>`,
  filosofia: () => scroll(50, 66, 1) + `<g>${bob(-3, 2)}<ellipse cx="50" cy="38" rx="14" ry="16" fill="#8d6e63"/><circle cx="44" cy="34" r="5" fill="#fff"/><circle cx="56" cy="34" r="5" fill="#fff"/><circle cx="44" cy="34" r="2.2" fill="#1b1b1b"/><circle cx="56" cy="34" r="2.2" fill="#1b1b1b"/><path d="M48 40 l2 4 l2 -4z" fill="#f1c40f"/></g>`,
  alianca: () => shield('aspis', '#2e86c1', 38, 56) + shield('aspis', '#c0392b', 62, 56) + `<path d="M30 30 l40 40 M70 30 l-40 40" stroke="#d9dde2" stroke-width="3"/>` + dice(50, 22, 0.9, 6, true),
  muralha: () => `<path d="M0 70 q20 -14 40 -4 t40 -8 t20 4 V100 H0z" fill="#4a6b2c"/>` + `<path d="M0 74 q20 -14 40 -4 t40 -8 t20 4" stroke="#a39279" stroke-width="10" fill="none"/><path d="M0 68 q20 -14 40 -4 t40 -8 t20 4" stroke="#8e8270" stroke-width="3" stroke-dasharray="4 3" fill="none"/>` + `<rect x="40" y="40" width="14" height="24" fill="#a39279"/><path d="M38 40 h18 l-9 -10z" fill="#c0392b"/>`,
  polvora: () => `<circle cx="56" cy="40" r="6" fill="#fff6d0"><animate attributeName="r" values="4;24;30" dur="1.4s" repeatCount="indefinite"/>${fade('1;.6;0', 1.4)}</circle><path d="M20 86 L50 46" stroke="#c0392b" stroke-width="5" stroke-linecap="round"/><path d="M18 88 l6 -2" stroke="#ff7a1a" stroke-width="4">${fade('1;0;1', .3)}</path>` + flame(30, 92, 0.6),
  mandato: () => `<circle cx="50" cy="40" r="18" fill="#f5b041"/><path d="M10 70 q14 -20 28 -6 q14 14 26 -4 q12 -14 26 2" stroke="#c0392b" stroke-width="7" fill="none" stroke-linecap="round"><animate attributeName="d" values="M10 70 q14 -20 28 -6 q14 14 26 -4 q12 -14 26 2;M10 66 q14 -12 28 0 q14 8 26 -8 q12 -8 26 6;M10 70 q14 -20 28 -6 q14 14 26 -4 q12 -14 26 2" dur="2.4s" repeatCount="indefinite"/></path><circle cx="88" cy="70" r="4" fill="#c0392b"/>`,
  saque: () => tributoChest() + `<path d="M64 30 l16 16" stroke="#7a5532" stroke-width="3"/><path d="M72 28 q10 -2 10 8 q-6 -2 -10 2z" fill="#cfd5da"/>`,
  furia: () => flame(30, 90, 1.6) + flame(70, 92, 1.3) + `<g>${bob(-2, .8)}${helmet('horned', '#c0392b', 50, 56)}</g>`,
  longship: () => ship('#c0392b'),
  ritual: () => `<path d="M24 88 h52 l-6 -18 h-40z" fill="#7d6e5a"/><path d="M30 70 h40 l-4 -12 h-32z" fill="#9c8f7a"/><circle cx="50" cy="30" r="14" fill="#f5b041">${fade('.6;1;.6', 1.6)}</circle>` + flame(50, 58, 0.7),
  flor: () => `<path d="M50 88 V50" stroke="#27ae60" stroke-width="3"/>${[0, 72, 144, 216, 288].map(a => `<ellipse cx="50" cy="38" rx="6" ry="12" fill="#e84393" transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="6" fill="#f1c40f"/>${[0, 1, 2].map(i => `<text x="${70 + i * 6}" y="${40 - i * 8}" font-size="10" fill="#fff" opacity="0">♪${fade('0;1;0', 2, i * 0.5)}</text>`).join('')}`,
  pressagio: () => `<ellipse cx="50" cy="50" rx="30" ry="16" fill="#fff"/><circle cx="50" cy="50" r="12" fill="#2471a3"><animate attributeName="cx" values="44;56;44" dur="3s" repeatCount="indefinite"/></circle><circle cx="50" cy="50" r="5" fill="#1b1b1b"><animate attributeName="cx" values="44;56;44" dur="3s" repeatCount="indefinite"/></circle>${[[20, 22], [80, 24], [78, 80]].map(([x, y], i) => `<path d="M${x} ${y - 4} l1.5 3 l3 1 l-3 1 l-1.5 3 l-1.5 -3 l-3 -1 l3 -1z" fill="#f9e79f">${fade('.2;1;.2', 1.4, i * 0.4)}</path>`).join('')}`,
  diplomacia_fr: () => scroll(50, 48, 1.4) + `<path d="M50 34 q-6 6 0 14 q6 -8 0 -14 M44 46 q-6 0 -6 6 M56 46 q6 0 6 6" stroke="#2e4a9e" stroke-width="2.4" fill="none"/><circle cx="66" cy="62" r="6" fill="#c0392b"/>`,
  cerco: () => wall(70, '#9c8f7a') + U.artilharia().replace('translate(80 88) scale(0.62)', 'translate(80 88) scale(0.62)'),
  tratado: () => scroll(50, 50, 1.6) + `<circle cx="62" cy="64" r="7" fill="#c0392b"/><path d="M58 64 h8" stroke="#922b21" stroke-width="2"/><path d="M30 42 q10 -6 20 0" stroke="#5a3d26" stroke-width="1.2" fill="none"><animate attributeName="stroke-dasharray" values="0 40;40 0" dur="2s" repeatCount="indefinite"/></path>`,
  seppuku: () => `<path d="M30 64 l40 -10" stroke="#eef1f3" stroke-width="3" stroke-linecap="round"/><path d="M26 65 l8 -2" stroke="#2c2c2c" stroke-width="4"/>${[[24, 20], [60, 14], [80, 34], [40, 30]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#f8c8dc"><animateTransform attributeName="transform" type="translate" values="0 0;10 60" dur="${3 + i * 0.6}s" repeatCount="indefinite"/></circle>`).join('')}`,
  bushido: () => `<circle cx="50" cy="40" r="20" fill="#c0392b"/>` + soldier({ c: '#8b1e1e', helmet: 'kabuto', weapon: 'katana', armor: '#2c2c2c', anim: 'attack', s: 0.8 }),
  contra: () => `<path d="M24 76 L76 24 M76 76 L24 24" stroke="#eef1f3" stroke-width="3.4" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" values="0 50 50;8 50 50;0 50 50" dur="1s" repeatCount="indefinite"/></path><path d="M70 82 q-20 10 -36 -4 l-2 6 M32 78 l6 -1" stroke="#f4d03f" stroke-width="3" fill="none"/>`,
  estrada: () => `<path d="M30 100 L46 40 h8 L70 100z" fill="#c9a46a"/>${[90, 74, 60, 50].map((y, i) => `<path d="M${49 - i * 0.5} ${y} h${2 + i * 0}" stroke="#fff" stroke-width="3" opacity=".7"/>`).join('')}<rect x="74" y="56" width="8" height="24" rx="3" fill="#bdc3c7"/>`,
  satrapa: () => `<path d="M30 56 l6 -18 l8 12 l6 -16 l6 16 l8 -12 l6 18z" fill="#f1c40f" stroke="#b7950b"/>` + coin(34, 74, 6) + coin(50, 78, 6, 0.4) + coin(66, 74, 6, 0.8),
  manobra: () => `<path d="M10 60 q20 -30 40 -10 q20 20 40 -14" stroke="#f4d03f" stroke-width="4" fill="none" stroke-dasharray="6 4"><animate attributeName="stroke-dashoffset" values="20;0" dur="1s" repeatCount="indefinite"/></path><path d="M86 30 l4 8 l-9 -1z" fill="#f4d03f"/>${[20, 50, 78].map(x => `<circle cx="${x}" cy="76" r="5" fill="#8e44ad" stroke="#fff"/>`).join('')}`
};
function tributoChest() { return SC.tributo(); }

// cores do modelo do dono (soldados.json)
const CIV_TINT = { basico: '#7f8c8d', roma: '#8B0000', mongolia: '#8B4513', egito: '#C9A227', grecia: '#2E8B57', china: '#B22222', vikings: '#4682B4', astecas: '#FF8C00', franca: '#1E90FF', japao: '#B22222', persia: '#800080' };

// arte de uma carta (SVG completo, 100x100)
// só o fundo (céu, sol e chão) para pôr o soldado animado por cima
export function cardBg(card, civ) {
  const tint = CIV_TINT[civ || card.civ] || '#7f8c8d';
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" class="imp-art">${bg(tint, 'field')}</svg>`;
}
export function cardArt(card) {
  const tint = CIV_TINT[card.civ] || '#7f8c8d';
  const fn = U[card.art] || SC[card.art];
  const inner = fn ? fn(tint) : '';
  const isSea = card.art === 'longship';
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" class="imp-art">${bg(isSea ? '#1f6fa8' : tint, U[card.art] ? 'field' : 'plain')}${inner}</svg>`;
}
export { CIV_TINT, helmet, weapon, shield, sh, SK };
