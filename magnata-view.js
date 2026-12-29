// Magnata: tabuleiro com as cidades dos crias, peões com a foto de cada um, dados animados,
// cartas, imóveis, negociação e falência. As regras ficam no servidor.
import { BOARDS } from './magnata-board.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

const $ = s => document.querySelector(s);
const money = v => '$' + Math.round(v).toLocaleString('pt-BR');
const BUYABLE = b => b.k === 'prop' || b.k === 'rail' || b.k === 'util';
const ICON = { go: '🏁', chest: '🎁', chance: '🍀', tax: '💸', rail: '🚆', util: '💡', jail: '🚔', free: '🏖️', gojail: '👮', wheel: '🎰', coaster: '🎢' };

// posição de cada casa na grade 11×11 (o Início fica no canto inferior direito)
// tabuleiro da mesa (Clássico, Volta ao Mundo, Rolê Noturno ou Brasilzão): tudo vem dos dados
let B = BOARDS.classico, BOARD = B.cells, GROUPS = B.groups, GROUP_IDX = B.gidx;
function applyBoard(id) { B = BOARDS[id] || BOARDS.classico; BOARD = B.cells; GROUPS = B.groups; GROUP_IDX = B.gidx; }
// roda da sorte: disco com os prêmios do tabuleiro (8 fatias), gira até o sorteado
const WCOL = ['#ff5f7e', '#ffd84a', '#3ec7f0', '#8be36b', '#b06ef5', '#ff9d3c', '#2ec4b6', '#f25ca2'];
const WCOL_Q = ['#e53935', '#fdd835', '#2e9d43', '#ff8c2a', '#e53935', '#fdd835', '#2e9d43', '#1e5fd0'];
const WCOL_F = ['#2e9d43', '#f4f1e8', '#1e7a34', '#f4f1e8', '#2e9d43', '#f4f1e8', '#1e7a34', '#d4a017'];
const WCOL_M = ['#f6c453', '#e53935', '#1e5fd0', '#1f9d55', '#ff8c2a', '#7b2fbf', '#78909c', '#00a6c0'];
function wheelHTML(prizes, theme) {
  const n = prizes.length, a = 360 / n, R = 92, COL = theme === 'quebrada' ? WCOL_Q : theme === 'futebol' ? WCOL_F : theme === 'metropole' ? WCOL_M : WCOL;
  const pt = d => [Math.sin(d * Math.PI / 180) * R, -Math.cos(d * Math.PI / 180) * R].map(v => v.toFixed(1)).join(' ');
  const slices = prizes.map((z, k) => `<path d="M0 0 L${pt(k * a)} A${R} ${R} 0 0 1 ${pt((k + 1) * a)}Z" fill="${COL[k % COL.length]}"/>
    ${(() => { const t = k * a + a / 2, x = (Math.sin(t * Math.PI / 180) * 56).toFixed(1), y = (-Math.cos(t * Math.PI / 180) * 56).toFixed(1), rot = t > 180 ? t + 90 : t - 90; return `<text transform="translate(${x} ${y}) rotate(${rot})" text-anchor="middle" dominant-baseline="middle" style="font-size:${z.l.length > 13 ? 8 : z.l.length > 10 ? 9.5 : 11}px">${esc(z.l)}</text>`; })()}`).join('');
  return `<div class="mc-wheel" id="mc-wheel"><div class="mw-title">${esc(B.wheel.name)}</div><div class="mw-disc"><svg viewBox="-100 -100 200 200">${slices}<circle r="96" class="mw-rim"/><circle r="14" class="mw-hub"/></svg></div><i class="mw-ptr"></i><b class="mw-res"></b></div>`;
}
// posição de cada casa na grade (n casas entre cantos; o Início fica no canto inferior direito)
function cellPos(i) {
  const n = B.side, q = n + 1, E = n + 2;
  if (i <= q) return { r: E, c: E - i, side: 'b' };
  if (i <= 2 * q) return { r: E - (i - q), c: 1, side: 'l' };
  if (i <= 3 * q) return { r: 1, c: 1 + (i - 2 * q), side: 't' };
  return { r: 1 + (i - 3 * q), c: E, side: 'r' };
}
const short = n => n.replace('Avenida', 'Av.').replace('Estação', 'Est.').replace('Companhia', 'Cia.').replace(/Aeroporto (do|de)/, 'Aerop.').replace('Aeroporto Internacional', 'Aeroporto').replace(' dos Ministérios', '').replace(' de Brasília', '').replace('Rodoviária do', 'Rodov.');

const icoOf = b => b.icon || ICON[b.k] || '';
// silhueta das cidades no centro do tabuleiro (desenho próprio)
const ART = {};
ART.skyline = `<svg class="mc-sky" viewBox="0 0 400 70" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <path d="M0 70 L0 52 L18 40 L30 46 L44 22 L50 30 L54 8 L60 30 L68 26 L84 44 L96 38 L110 50 L110 70Z" class="m"/>
  <path d="M120 70 V48 H128 V40 H136 V48 H146 V34 H156 V48 H162 V70Z" class="b"/>
  <path d="M168 70 Q200 22 232 70" class="br"/><path d="M168 70 Q200 30 232 70 M176 70 V58 M188 70 V48 M200 70 V44 M212 70 V48 M224 70 V58" class="brl"/>
  <g class="at"><circle cx="262" cy="28" r="5"/><circle cx="250" cy="40" r="4"/><circle cx="274" cy="40" r="4"/><circle cx="262" cy="52" r="4"/><circle cx="250" cy="16" r="3.4"/><circle cx="274" cy="16" r="3.4"/>
  <path d="M262 28 L250 40 M262 28 L274 40 M262 28 L262 52 M262 28 L250 16 M262 28 L274 16 M262 56 V70 M256 70 L262 56 L268 70"/></g>
  <path d="M290 70 V54 Q290 48 296 48 H326 Q332 48 332 54 V70Z M294 56 h8 v6 h-8z M306 56 h8 v6 h-8z M318 56 h8 v6 h-8z M311 48 V40 L320 38" class="tr"/>
  <path d="M340 70 V44 H352 V30 H362 V44 H372 V36 H384 V70Z M400 70 V50 H388 V70Z" class="b"/>
</svg>`;
// dado 3D igual ao do Conquista (6 faces em CSS 3D, cai girando e quica)
// mapa-múndi estilizado (desenho próprio) com rota de voo
ART.mapa = `<svg class="mc-art map" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
  <g class="grid">${[40, 80, 120, 160].map(y => `<path d="M0 ${y} H400"/>`).join('')}${[50, 100, 150, 200, 250, 300, 350].map(x => `<path d="M${x} 0 V200"/>`).join('')}</g>
  <path class="land" d="M38 52 Q60 30 98 38 Q120 44 112 62 Q96 70 92 86 Q84 96 70 92 Q58 80 48 76 Q30 70 38 52Z"/>
  <path class="land" d="M92 104 Q110 98 118 116 Q122 140 108 166 Q98 178 94 160 Q90 138 84 124 Q82 108 92 104Z"/>
  <path class="land" d="M176 40 Q200 30 224 38 Q232 50 214 58 Q196 60 186 56 Q172 52 176 40Z"/>
  <path class="land" d="M188 74 Q216 66 232 80 Q240 104 226 130 Q214 150 204 136 Q196 116 190 104 Q180 90 188 74Z"/>
  <path class="land" d="M236 36 Q290 22 338 40 Q356 56 334 70 Q306 74 290 88 Q270 92 256 76 Q238 62 236 36Z"/>
  <path class="land" d="M318 128 Q340 120 356 132 Q360 148 342 152 Q322 150 318 138Z"/>
  <path class="route" d="M70 70 Q150 10 206 50 T330 60 T340 140"/>
  <g class="pins"><circle cx="70" cy="70" r="4"/><circle cx="206" cy="50" r="4"/><circle cx="330" cy="60" r="4"/><circle cx="340" cy="140" r="4"/></g>
  <text x="300" y="30" class="plane">✈</text>
</svg>`;
// cidade à noite: prédios com janelas acesas, lua e estrelas
ART.noite = `<svg class="mc-art night" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <g class="stars">${Array.from({ length: 34 }, (_, k) => `<circle cx="${(k * 97) % 400}" cy="${(k * 53) % 110}" r="${k % 3 ? 1 : 1.8}"/>`).join('')}</g>
  <circle class="moon" cx="330" cy="40" r="18"/><circle class="moon-cut" cx="339" cy="34" r="16"/>
  <g class="bld">${[[0, 120, 34], [36, 90, 28], [66, 135, 40], [108, 70, 26], [136, 110, 34], [172, 60, 22], [196, 100, 36], [234, 80, 30], [266, 125, 38], [306, 95, 30], [338, 115, 34], [374, 85, 26]].map(([x, h, w]) => `<rect x="${x}" y="${200 - h}" width="${w}" height="${h}"/>${Array.from({ length: Math.floor(h / 16) }, (_, r) => [0, 1].map(c => (((x + r * 7 + c * 3) % 5) < 2 ? `<rect class="win" x="${x + 6 + c * (w / 2 - 2)}" y="${200 - h + 8 + r * 16}" width="5" height="7"/>` : '')).join('')).join('')}`).join('')}</g>
  <path class="neon" d="M150 190 H250"/>
</svg>`;
// parque de diversões: roda-gigante girando (toque para acelerar), montanha-russa com carrinho, balões (toque para estourar)
ART.parque = `<svg class="mc-art park" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet">
  <g class="bunting">${Array.from({ length: 16 }, (_, k) => `<path d="M${k * 25} 6 l12 14 l12 -14z" class="fl f${k % 4}"/>`).join('')}<path d="M0 6 H400" class="rope"/></g>
  <g class="coaster-track"><path id="mc-track" d="M150 188 C170 120 190 120 205 160 S235 70 262 96 S300 175 318 140 S350 40 372 72 S392 160 400 188"/>
    ${Array.from({ length: 14 }, (_, k) => `<path d="M${158 + k * 17} 200 V${120 + ((k * 37) % 50)}" class="post"/>`).join('')}
    <g class="cart"><rect x="-9" y="-6" width="18" height="9" rx="3"/><circle cx="-5" cy="4" r="2.6"/><circle cx="5" cy="4" r="2.6"/><circle class="rider" cx="-3" cy="-8" r="3"/><circle class="rider r2" cx="4" cy="-8" r="3"/>
      <animateMotion dur="6s" repeatCount="indefinite" rotate="auto" calcMode="spline" keyTimes="0;0.5;1" keySplines=".5 0 .5 1;.5 0 .5 1"><mpath href="#mc-track"/></animateMotion></g></g>
  <g class="fw" data-fw="1"><path d="M60 200 L86 112 L112 200" class="leg"/><path d="M66 200 L86 112 L106 200" class="leg"/>
    <g class="fw-rot"><circle cx="86" cy="112" r="64" class="rim"/><circle cx="86" cy="112" r="56" class="rim2"/>${Array.from({ length: 12 }, (_, k) => { const a = k * Math.PI / 6; return `<path d="M86 112 L${(86 + 64 * Math.cos(a)).toFixed(1)} ${(112 + 64 * Math.sin(a)).toFixed(1)}" class="spoke"/><circle cx="${(86 + 64 * Math.cos(a)).toFixed(1)}" cy="${(112 + 64 * Math.sin(a)).toFixed(1)}" r="7" class="gon g${k % 4}"/>`; }).join('')}<circle cx="86" cy="112" r="7" class="hub"/></g></g>
  <g class="tent"><path d="M300 200 V170 L330 146 L360 170 V200Z" class="t1"/>${[0, 1, 2, 3, 4].map(k => `<path d="M${306 + k * 12} 200 V172" class="tstripe"/>`).join('')}<path d="M322 200 V182 Q330 174 338 182 V200Z" class="door"/><path d="M300 170 L330 146 L360 170Z" class="t2"/><path d="M330 146 V134" class="pole"/><path d="M330 134 l10 4 l-10 4z" class="flag"/></g>
  <g class="balloons">${[[200, 0], [228, 1.3], [178, 2.4], [250, 3.1], [214, 4.2]].map(([x, d], k) => `<g class="bal b${k}" data-bal="${k}" style="--d:${d}s"><path d="M${x} 200 q3 -16 0 -30" class="str"/><ellipse cx="${x}" cy="160" rx="9" ry="11"/></g>`).join('')}</g>
</svg>`;
// quebrada: muro grafitado, golzinho (toque na bola para chutar), cesta de basquete (toque para arremessar),
// paredão de som do reggae pulsando (toque para o grave) e folhas verdes nos cantos
const leaf = (x, y, sc, rot) => `<g class="leaf" transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})"><path d="M0 0 V16" class="stem"/>${[[-90, 34], [-60, 29], [-120, 29], [-32, 21], [-148, 21], [-10, 12], [-170, 12]].map(([a, L]) => { const w = L * 0.17; return `<path transform="rotate(${a + 90})" d="M0 0 C${w} ${-L * 0.3} ${w} ${-L * 0.7} 0 ${-L} C${-w} ${-L * 0.7} ${-w} ${-L * 0.3} 0 0Z"/>`; }).join('')}</g>`;
ART.quebrada = `<svg class="mc-art quebr" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet">
  <g class="flagline">${Array.from({ length: 16 }, (_, k) => `<path d="M${k * 25} 6 l12 14 l12 -14z" class="fl q${k % 3}"/>`).join('')}<path d="M0 6 H400" class="rope"/></g>
  <path class="wall" d="M0 118 H400 V200 H0Z"/>
  <g class="bricks">${Array.from({ length: 5 }, (_, r) => Array.from({ length: 14 }, (_, c) => `<rect x="${c * 30 + (r % 2) * 15 - 15}" y="${120 + r * 16}" width="28" height="14" rx="1"/>`).join('')).join('')}</g>
  <g class="graf"><text x="117" y="150" class="gtag t1">CRIAS</text><text x="236" y="150" class="gtag t2">10</text><circle cx="270" cy="132" r="6" class="sp3"/><path d="M120 156 h50" class="drip"/></g>
  <g class="goal"><path d="M18 196 V132 H112 V196" class="post"/><g class="net">${Array.from({ length: 9 }, (_, k) => `<path d="M${24 + k * 11} 134 V194"/>`).join('')}${Array.from({ length: 6 }, (_, k) => `<path d="M20 ${142 + k * 10} H110"/>`).join('')}</g></g>
  <g class="kball" data-kick="1"><circle cx="152" cy="186" r="9" class="ball"/><path d="M152 179 l5 4 l-2 6 h-6 l-2 -6z" class="pent"/></g>
  <g class="hoop"><path d="M382 200 V64" class="pole"/><rect x="336" y="58" width="40" height="30" rx="2" class="bkb"/><rect x="348" y="68" width="16" height="12" class="square"/><path d="M332 92 H356" class="rim"/><path d="M334 93 L338 108 M342 93 L343 108 M348 93 L347 108 M354 93 L350 108 M336 100 H353" class="hnet"/></g>
  <g class="bball" data-hoop="1"><circle cx="304" cy="186" r="9" class="bb"/><path d="M295 186 H313 M304 177 V195 M297 180 q7 6 0 12 M311 180 q-7 6 0 12" class="bbl"/></g>
  <g class="sound" data-sound="1">
    <g class="waves"><path d="M176 150 q-14 -20 0 -40 M168 156 q-24 -26 0 -52 M224 150 q14 -20 0 -40 M232 156 q24 -26 0 -52"/></g>
    <rect x="178" y="128" width="44" height="72" rx="4" class="box"/>
    <circle cx="200" cy="146" r="10" class="cone"><animate attributeName="r" values="10;11.6;10" dur=".55s" repeatCount="indefinite"/></circle>
    <circle cx="200" cy="178" r="15" class="cone"><animate attributeName="r" values="15;17;15" dur=".55s" repeatCount="indefinite"/></circle>
    <circle cx="200" cy="146" r="3.5" class="dome"/><circle cx="200" cy="178" r="5" class="dome"/>
    <path d="M178 132 H222" class="rasta r1"/><path d="M178 136 H222" class="rasta r2"/><path d="M178 140 H222" class="rasta r3"/>
  </g>
  ${leaf(14, 198, 1.25, -18)}${leaf(386, 198, 1.25, 18)}${leaf(250, 199, .8, 8)}
</svg>`;
// futebol: estádio à noite com refletores, torcida, placar e gol (toque na bola para chutar, na torcida para a ola)
ART.futebol = `<svg class="mc-art fut" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet">
  <g class="lights"><path d="M18 8 L18 70" class="mast"/><rect x="6" y="2" width="24" height="10" rx="2" class="lamp"/><path d="M382 8 L382 70" class="mast"/><rect x="370" y="2" width="24" height="10" rx="2" class="lamp"/>
    <path d="M30 10 L150 120 L60 120Z" class="beam"/><path d="M370 10 L250 120 L340 120Z" class="beam"/></g>
  <g class="crowd" data-wave="1">${Array.from({ length: 3 }, (_, r) => Array.from({ length: 40 }, (_, c) => `<circle cx="${c * 10 + 5 + (r % 2) * 5}" cy="${92 + r * 8}" r="3.4" class="fan f${(c * 7 + r * 3) % 5}" style="animation-delay:${(c * 45)}ms"/>`).join('')).join('')}</g>
  <path d="M0 118 H400 V200 H0Z" class="pitch"/>
  <g class="stripes">${Array.from({ length: 8 }, (_, k) => `<rect x="${k * 50}" y="118" width="25" height="82"/>`).join('')}</g>
  <g class="lines"><path d="M200 118 V200"/><ellipse cx="200" cy="168" rx="38" ry="18"/><path d="M0 122 H400"/><path d="M400 140 H352 V196 H400"/></g>
  <rect x="44" y="22" width="96" height="24" rx="4" class="board"/><text x="92" y="39" class="score">CRIAS 2 × 1</text>
  <g class="goal"><path d="M396 150 H366 V194 H396" class="post"/><g class="net">${Array.from({ length: 5 }, (_, k) => `<path d="M${370 + k * 6} 152 V192"/>`).join('')}${Array.from({ length: 5 }, (_, k) => `<path d="M368 ${158 + k * 8} H394"/>`).join('')}</g></g>
  <g class="kball" data-kick="1"><circle cx="250" cy="182" r="8" class="ball"/><path d="M250 176 l4 3 l-1.6 5 h-4.8 l-1.6 -5z" class="pent"/></g>
</svg>`;
// tropical: sol, morro e coqueiros
ART.tropical = `<svg class="mc-art trop" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <circle class="sun" cx="320" cy="70" r="34"/>
  <path class="hill" d="M0 200 L0 150 Q40 120 70 140 Q100 60 140 70 Q170 80 180 130 Q200 150 230 150 L400 160 L400 200Z"/>
  <path class="sea" d="M0 182 Q50 172 100 182 T200 182 T300 182 T400 182 V200 H0Z"/>
  <g class="palm"><path d="M300 200 Q306 160 296 128"/><path class="leaf" d="M296 128 Q276 118 258 128 M296 128 Q290 108 274 102 M296 128 Q312 110 330 112 M296 128 Q318 126 330 142 M296 128 Q300 108 310 100"/></g>
  <g class="palm"><path d="M356 200 Q360 170 352 146"/><path class="leaf" d="M352 146 Q336 138 322 146 M352 146 Q348 130 336 124 M352 146 Q366 132 380 134 M352 146 Q370 146 378 160"/></g>
</svg>`;
// metrópole em 2D (quando o aparelho não abre o 3D ou o jogador desliga): prédios ao entardecer, em três camadas
ART.metropole = `<svg class="mc-art metro" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <circle class="sol" cx="292" cy="92" r="30"/>
  ${[0, 1, 2].map(c => `<g class="cam c${c}">${Array.from({ length: 13 + c * 2 }, (_, k) => { const n = 13 + c * 2, w = 400 / n, h = [104, 78, 50][c] * (0.55 + ((k * 37 + c * 53) % 50) / 100), x = k * w; return `<rect x="${x.toFixed(1)}" y="${(200 - h).toFixed(1)}" width="${(w - 1.5).toFixed(1)}" height="${h.toFixed(1)}"/>${c ? Array.from({ length: Math.floor(h / 11) }, (_, r) => Array.from({ length: 3 }, (_, q) => ((k * 7 + r * 5 + q * 3 + c) % 4 ? `<rect class="jan" x="${(x + 3 + q * (w - 5) / 3).toFixed(1)}" y="${(204 - h + r * 11).toFixed(1)}" width="${((w - 12) / 3).toFixed(1)}" height="5"/>` : '')).join('')).join('') : ''}`; }).join('')}</g>`).join('')}
</svg>`;
function dcubeHTML() {
  return `<div class="dcube wht">${[1, 2, 3, 4, 5, 6].map(v => `<i class="f f${v}">${dieFace(v).replace(/<i /g, '<b ').replace(/<\/i>/g, '</b>')}</i>`).join('')}</div>`;
}
const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
const cubeRot = (v, spins) => { const [x, y] = FACE_ROT[v] || [0, 0]; const tilt = (Math.random() - 0.5) * 16; return `rotateZ(${tilt.toFixed(1)}deg) rotateX(${x + 360 * spins}deg) rotateY(${y + 360 * spins}deg)`; };
function dieFace(v) {
  const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[v] || [];
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<i class="${pips.includes(k) ? 'on' : ''}"></i>`).join('');
}

export class MagnataView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.queue = [];
    this.busy = false;
    this.lastSeq = 0;
    this.modal = null;
  }

  mount(st) {
    this.drop3d(); document.body.classList.remove('mono-neg');
    this._dk = ''; this._dkH = 0; this._dkCam = null;
    document.getElementById('game-layer').classList.remove('mono-dock', 'mono-sheet', 'mono-answer', 'mono-ask');
    document.getElementById('game-layer').innerHTML = `
      <div class="war-players mono-players" id="mono-players"></div>
      <div class="mono-wrap" id="mono-wrap">
        <div class="mono-cam" id="mono-cam"><div class="mono-board" id="mono-board" data-theme="${B.theme.key}" style="grid-template-columns:2.2fr repeat(${B.side},1fr) 2.2fr;grid-template-rows:2.2fr repeat(${B.side},1fr) 2.2fr">
          ${BOARD.map(b => this.cellHTML(b)).join('')}
          <div class="mono-center" id="mono-center" style="grid-row:2/${B.side + 2};grid-column:2/${B.side + 2}">
            ${ART[B.theme.center] || ART.skyline}
            <div class="mc-deck chance" id="deck-chance"><i></i><i></i><span>${B.deck.chanceIcon}<b>${esc(B.deck.chance.toUpperCase())}</b></span></div>
            <div class="mc-deck chest" id="deck-chest"><i></i><i></i><span>${B.deck.chestIcon}<b>${esc(B.deck.chest.toUpperCase())}</b></span></div>
            <div class="mc-logo"><span>${esc(B.title)}</span><small>${esc(B.sub)}</small></div>
            <div class="mc-dice" id="mc-dice"><div class="mdz"><div class="mdz-throw">${dcubeHTML()}</div></div><div class="mdz"><div class="mdz-throw">${dcubeHTML()}</div></div><b class="mdz-sum" id="mdz-sum"></b></div>
            <div class="mc-last" id="mc-last"></div>
            <div class="mc-card" id="mc-card"></div>
            ${B.wheel ? wheelHTML(B.wheel.prizes, B.theme.key) : ''}
            <div class="mc-fx" id="mc-fx"></div>
          </div>
          <div class="mono-tokens" id="mono-tokens"></div>
        </div></div>
        <div class="war-zoom mono-zoom"><button data-z="in" title="Aproximar">＋</button><button data-z="out" title="Afastar">－</button><button data-z="fit" title="Ver o tabuleiro todo">⤢</button><button data-z="follow" title="Seguir a vez">🎯</button>${B.theme.d3 ? '<button data-3d="1" title="Cidade em 3D">3D</button>' : ''}</div>
        <div class="mono-tip" id="mono-tip"></div>
        <div class="mono-offer" id="mono-offer"></div>
      </div>
      <div class="war-modal mono-modal" id="mono-modal"></div>`;
    document.getElementById('hud').innerHTML = '';
    document.getElementById('hand').innerHTML = '';
    this.cells = BOARD.map(b => document.querySelector(`.mcell[data-i="${b.i}"]`));
    $('#mono-board').onclick = e => {
      if (this._dragged) return;
      const c = e.target.closest('.mcell'); if (!c) return;
      const i = Number(c.dataset.i);
      // negociando: tocar num imóvel seu ou de quem você escolheu coloca/tira ele do negócio
      if (this.modal === 'trade' && this.trade && this.trade.to >= 0) {
        const o = this.st.owner[i], key = o === this.st.you ? 'give' : o === this.trade.to ? 'get' : null;
        if (!key) { this.app.toast('Esse imóvel não é seu nem de quem está no negócio.'); return; }
        const b = BOARD[i];
        if (b.k === 'prop' && GROUP_IDX[b.g].some(x => this.st.houses[x] > 0)) { this.app.toast('Venda as casas do grupo antes de negociar.'); return; }
        const list = this.trade[key];
        this.trade[key] = list.includes(i) ? list.filter(x => x !== i) : [...list, i];
        play('click'); this.refreshModal(true); return;
      }
      play('click'); this.openModal('prop', i);
    };
    $('#game-layer').querySelector('.mono-zoom').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      play('click');
      if (b.dataset['3d']) { this.toggle3d(); return; }
      const z = b.dataset.z;
      if (z === 'fit') { this.follow = false; this.cam = { z: 1, x: 0, y: 0 }; this.applyCam(true); }
      else if (z === 'follow') { this.follow = true; this.cam.z = Math.max(this.cam.z, this.zoomDefault()); this.focusTurn(true); }
      else this.zoomBy(z === 'in' ? 1.35 : 1 / 1.35);
      this.paintZoomBtns();
    };
    $('#mono-modal').onclick = e => this.onModal(e);
    $('#mono-center').addEventListener('click', e => this.onArt(e));
    window.__mdcMono = this; // gancho para testes
    this.initTip();
    this.dPos = st.seats.map(p => (p ? p.pos : 0));
    this.cash = st.seats.map(p => (p ? p.cash : 0));
    this.lastSeq = Math.max(0, ...st.ev.map(e => e.seq));
    this.queue = [];
    this.busy = false;
    this.tokens = {};
    this.cam = { z: 1, x: 0, y: 0 };
    this._zInit = false;
    this.follow = false;
    // no celular em pé o tabuleiro fica pequeno: começa mais perto, seguindo quem joga (ver fitBoard)
    this.fitBoard();
    this.initCam();
    this.paintZoomBtns();
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => { if (this.modal) this.dockTrade(); this.fitBoard(); this.placeTokens(true); });
    this.ro.observe($('#mono-wrap'));
    this.S.onLayout = () => { this.fitBoard(); this.placeTokens(true); };
    this.start3d();
  }

  // ---------- cidade em 3D (só nos tabuleiros com theme.d3): fica entre as casas e o que está no meio ----------
  want3d() { try { return localStorage.getItem('mdc_mono3d') !== '0'; } catch { return true; } }
  drop3d() { this.g3n = (this.g3n || 0) + 1; if (this.g3) { try { this.g3.dispose(); } catch { /* */ } this.g3 = null; } const bd = $('#mono-board'); if (bd) { bd.classList.remove('g3'); const c = $('#mono-gl'); if (c) c.remove(); } }
  async start3d() {
    const btn = document.querySelector('.mono-zoom [data-3d]'); if (!B.theme.d3 || !btn) return;
    btn.classList.toggle('on', this.want3d()); if (!this.want3d()) return;
    const id = this.g3n = (this.g3n || 0) + 1, bd = $('#mono-board'), board = B;
    try {
      const { Mono3D } = await import('./mono-3d.js');
      if (id !== this.g3n || !bd.isConnected || board !== B) return;
      const c = document.createElement('canvas'); c.id = 'mono-gl'; c.className = 'mono-gl'; bd.insertBefore(c, $('#mono-center'));
      this.g3 = new Mono3D(this, c, B, { onLost: () => this.drop3d() });
      bd.classList.add('g3'); this.g3.zoom(this.cam.z);
    } catch (e) { console.warn('[tabuleiro 3D] ficou em 2D:', e); this.drop3d(); btn.classList.remove('on'); }
  }
  toggle3d() {
    const on = !this.want3d(); try { localStorage.setItem('mdc_mono3d', on ? '1' : '0'); } catch { /* */ }
    play('click'); this.drop3d(); if (on) this.start3d(); else { const b = document.querySelector('.mono-zoom [data-3d]'); if (b) b.classList.remove('on'); }
    this.app.toast(on ? '🏙️ Cidade em 3D' : 'Tabuleiro em 2D (mais leve)');
  }

  cellHTML(b) {
    const p = cellPos(b.i);
    const corner = B.corners.includes(b.i);
    const grp = b.k === 'prop' ? GROUPS[b.g] : null;
    const icon = icoOf(b);
    const sub = b.price ? `<span class="mc-price">${money(b.price)}</span>` : b.amount ? `<span class="mc-price">${money(b.amount)}</span>` : '';
    return `<div class="mcell s-${p.side} ${corner ? 'corner' : ''} k-${b.k}" data-i="${b.i}" style="grid-row:${p.r};grid-column:${p.c};${grp ? `--g:${grp.color}` : ''}">
      ${grp ? '<i class="mc-strip"><span class="mc-houses"></span></i>' : ''}
      <div class="mc-body">${icon ? `<span class="mc-ico">${icon}</span>` : ''}<span class="mc-name">${esc(corner ? b.name : short(b.name))}</span>${sub}</div>
      ${BUYABLE(b) ? '<i class="mc-own"><span class="mc-owner"></span></i>' : ''}</div>`;
  }

  fitBoard() {
    const wrap = $('#mono-wrap');
    const bd = $('#mono-board');
    if (!wrap || !bd) return;
    const gl = document.getElementById('game-layer');
    const W = gl ? gl.clientWidth : wrap.clientWidth, H = gl ? gl.clientHeight : wrap.clientHeight;
    if (gl) gl.classList.toggle('mono-side', W >= 900 && W / Math.max(1, H) >= 1.3);
    const w = wrap.clientWidth, h = wrap.clientHeight;
    // tela larga: tabuleiro retangular (casas mais largas e mais fundas, o nome não some embaixo dos peões)
    const wide = !!(gl && gl.classList.contains('mono-side'));
    // colunas: cantos largos (casas laterais compridas); linhas: cantos mais baixos (sobra altura para as laterais)
    const Cc = wide ? 2.6 : 2.2, Cr = wide ? 1.85 : 2.2, mg = B.theme.d3 ? (wide ? 34 : 16) : 0; // no 3D sobra espaço para a moldura
    let bw, bh;
    if (wide) { bh = Math.max(260, Math.min(h - 6 - mg, 1180)); bw = Math.max(260, Math.min(w - 112 - mg, bh * 1.85)); }
    else bw = bh = Math.max(260, Math.min(w - 10 - mg, h - 10 - mg, 1180));
    const uX = bw / (B.side + 2 * Cc), uY = bh / (B.side + 2 * Cr);
    bd.style.width = bw + 'px'; bd.style.height = bh + 'px';
    bd.style.gridTemplateColumns = `${Cc}fr repeat(${B.side},1fr) ${Cc}fr`;
    bd.style.gridTemplateRows = `${Cr}fr repeat(${B.side},1fr) ${Cr}fr`;
    bd.style.setProperty('--u', Math.min(uX, uY * 1.25).toFixed(2) + 'px');
    this.tok = Math.max(22, uY * (wide ? 0.55 : 0.62));
    bd.style.setProperty('--ut', this.tok.toFixed(1) + 'px');
    bd.classList.toggle('wide', wide);
    wrap.classList.remove('tilt');
    this.size = Math.max(bw, bh); this.sw = bw; this.sh = bh;
    // zoom inicial só depois que a tela tem tamanho de verdade
    if (this.cam && !this._zInit && w > 100 && h > 100) { this._zInit = true; this.cam.z = this.zoomDefault(); this.follow = this.cam.z > 1; this.paintZoomBtns(); this.focusTurn(false); }
    if (this.cam) this.applyCam(false);
    if (this.g3) { try { this.g3.layout(); } catch (e) { console.warn('[tabuleiro 3D] ficou em 2D:', e); this.drop3d(); } }
  }

  // ---------- câmera: zoom, arrastar e seguir a vez ----------
  zoomDefault() {
    const wrap = $('#mono-wrap');
    if (!wrap) return 1;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return 1;
    return w < 620 && h > w * 1.15 ? Math.min(B.side > 13 ? 2.1 : 1.8, (h / w) * (B.side > 13 ? 1.25 : 1.1)) : 1; // tabuleiro de 64 casas começa um pouco mais perto
  }

  clampCam() {
    const wrap = $('#mono-wrap');
    if (!wrap || !this.size) return;
    const c = this.cam;
    c.z = Math.max(1, Math.min(3, c.z));
    const mx = Math.max(0, ((this.sw || this.size) * c.z - wrap.clientWidth) / 2 + 12), my = Math.max(0, ((this.sh || this.size) * c.z - wrap.clientHeight) / 2 + 12);
    c.x = Math.max(-mx, Math.min(mx, c.x));
    c.y = Math.max(-my, Math.min(my, c.y));
  }

  applyCam(animate, ms = 550) {
    const cam = $('#mono-cam');
    if (!cam) return;
    this.clampCam();
    const c = this.cam;
    cam.style.transition = animate ? `transform ${this.S.ms(ms)}ms cubic-bezier(.2,.8,.25,1)` : 'none';
    cam.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px) scale(${c.z.toFixed(3)})`;
    cam.style.setProperty('--zi', Math.max(1, c.z / 1.35).toFixed(3)); // a carta sorteada não cresce junto com o zoom
    const wrap = $('#mono-wrap');
    if (wrap) wrap.classList.toggle('zoomed', c.z > 1.01);
    if (this.g3) this.g3.zoom(c.z);
  }

  // centra um ponto do tabuleiro (coordenadas dentro dele) na tela
  camTo(px, py, animate = true, ms) {
    if (!this.size || this.cam.z <= 1.01) return;
    this.cam.x = ((this.sw || this.size) / 2 - px) * this.cam.z;
    this.cam.y = ((this.sh || this.size) / 2 - py) * this.cam.z;
    this.applyCam(animate, ms);
  }

  camCell(i, animate = true, ms) { if (!this.follow || !this.cells) return; const c = this.cellCenter(i); this.camTo(c.x, c.y, animate, ms); }
  camCenter() { if (this.follow && this.size) this.camTo((this.sw || this.size) / 2, (this.sh || this.size) / 2); }
  focusTurn(animate = true) {
    const st = this.st;
    if (!st || !this.follow) return;
    const s = st.turn >= 0 ? st.turn : st.you;
    if (s >= 0 && st.seats[s]) this.camCell(this.dPos[s] ?? st.seats[s].pos, animate);
  }

  zoomBy(k, sx, sy) {
    const wrap = $('#mono-wrap');
    const r = wrap.getBoundingClientRect();
    const c = this.cam;
    const nz = Math.max(1, Math.min(3, c.z * k));
    // mantém o ponto sob o dedo/mouse no lugar
    const px = (sx == null ? r.left + r.width / 2 : sx) - (r.left + r.width / 2), py = (sy == null ? r.top + r.height / 2 : sy) - (r.top + r.height / 2);
    c.x = px - (px - c.x) * nz / c.z;
    c.y = py - (py - c.y) * nz / c.z;
    c.z = nz;
    if (nz <= 1.01) this.follow = false;
    this.applyCam(true, 250);
    this.paintZoomBtns();
  }

  paintZoomBtns() {
    const z = $('#game-layer') && $('#game-layer').querySelector('.mono-zoom');
    if (!z) return;
    z.querySelector('[data-z=follow]').classList.toggle('on', !!this.follow);
    z.querySelector('[data-z=fit]').classList.toggle('on', this.cam.z <= 1.01);
  }

  initCam() {
    const wrap = $('#mono-wrap');
    const pts = new Map();
    let g = null;
    wrap.addEventListener('pointerdown', e => {
      if (e.target.closest('.mono-zoom')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this._dragged = false;
      if (pts.size === 1) g = { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false };
      else if (pts.size === 2) { const [a, b] = [...pts.values()]; g = { pinch: true, d: Math.hypot(a.x - b.x, a.y - b.y), z: this.cam.z, moved: true }; }
    });
    wrap.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !g) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (g.pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const k = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(10, g.d);
        const target = Math.max(1, Math.min(3, g.z * k));
        this.zoomBy(target / this.cam.z, (a.x + b.x) / 2, (a.y + b.y) / 2);
        this._dragged = true;
        return;
      }
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.moved && Math.hypot(dx, dy) > 8 && this.cam.z > 1.01) { g.moved = true; this.follow = false; this.paintZoomBtns(); try { wrap.setPointerCapture(e.pointerId); } catch { /* */ } }
      if (g.moved) { this._dragged = true; this.cam.x = g.cx + dx; this.cam.y = g.cy + dy; this.applyCam(false); }
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (pts.size === 0) { g = null; setTimeout(() => { this._dragged = false; }, 30); }
    };
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('wheel', e => { e.preventDefault(); this.zoomBy(e.deltaY > 0 ? 1 / 1.15 : 1.15, e.clientX, e.clientY); }, { passive: false });
    wrap.addEventListener('dblclick', e => { if (e.target.closest('.mono-zoom')) return; this.zoomBy(this.cam.z > 1.3 ? 1 / this.cam.z : 1.8 / this.cam.z, e.clientX, e.clientY); });
  }

  update(st) {
    const prev = this.st;
    this.st = st;
    const themeChanged = this.themeId !== (st.board || 'classico');
    if (themeChanged) { this.themeId = st.board || 'classico'; applyBoard(this.themeId); }
    const rebuilt = this.S.configure({ key: 'mono:' + st.id, n: st.maxSeats, you: st.you, handSpace: 0, kind: 'mono' });
    if (rebuilt || themeChanged || !prev || prev.id !== st.id || !document.getElementById('mono-board')) {
      this.mount(st);
      this.paintBoard(st);
      this.placeTokens(true);
    } else {
      const evs = st.ev.filter(e => e.seq > this.lastSeq);
      this.lastSeq = Math.max(this.lastSeq, ...st.ev.map(e => e.seq));
      if (evs.some(e => e.type === 'start')) { this.queue = []; this.dPos = st.seats.map(p => (p ? p.pos : 0)); this.hideResult(); this.placeTokens(true); }
      else this.queue.push(...evs);
      if (!this.busy) this.runQueue();
      this.paintBoard(st);
    }
    if (prev && !prev.myTurn && st.myTurn && st.phase === 'playing') { play('turn'); if (this.app.settings().vibrate) vibrate([20, 40, 20]); }
    this.renderPlayers(st);
    this.renderDock(st);
    this.refreshModal();
    if (st.offer && st.offer.to === st.you && this.modal !== 'offer' && this.modal !== 'trade' && this.lastOfferId !== st.offer.id) { this.lastOfferId = st.offer.id; this.openModal('offer'); }
    else if (st.offer && st.offer.to === st.you && this.modal === 'trade' && !this.trade.counter && this.lastOfferId !== st.offer.id) { this.lastOfferId = st.offer.id; this.app.toast(`🤝 ${st.seats[st.offer.from] ? st.seats[st.offer.from].name : ''} te mandou uma proposta: responda na barrinha.`); }
    if (!st.offer && (this.modal === 'offer' || (this.modal === 'trade' && this.trade && this.trade.counter))) this.closeModal();
    this.renderOfferBar(st);
    this.renderAuction(st);
    if (st.phase !== 'ended') this.hideResult();
  }

  // leilão: painel no meio da tela com o imóvel, o maior lance, o tempo e os botões de lance
  renderAuction(st) {
    let el = document.getElementById('mono-auction');
    const A = st.phase === 'playing' ? st.auction : null;
    if (!A) { if (el) el.classList.remove('show'); clearInterval(this._auT); return; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'mono-auction'; el.className = 'mono-auction';
      document.getElementById('game-layer').appendChild(el);
      el.addEventListener('click', e => {
        if (e.target.closest('[data-ma-min]')) { this.aucMin = !this.aucMin; play('click'); this.renderAuction(this.st); return; }
        if (el.classList.contains('arming')) return; // acabou de aparecer: ignora o clique que vinha para outro botão
        const b = e.target.closest('[data-bid-amt]');
        if (b && !b.disabled) { this.aucPick = Number(b.dataset.bidAmt); play('click'); this.renderAuction(this.st); return; }
        const c = e.target.closest('[data-bid-ok]');
        if (c && !c.disabled && this.aucPick) { const v = this.aucPick; this.aucPick = 0; play('chip'); this.send('bid', { amt: v }); }
      });
    }
    // lote novo: some a escolha antiga, abre o painel e trava os botões por um instante
    const lotKey = `${A.i}:${A.queue}:${A.seller}`;
    if (this.aucLot !== lotKey) { this.aucLot = lotKey; this.aucPick = 0; this.aucMin = false; el.classList.add('arming'); clearTimeout(this._aucArm); this._aucArm = setTimeout(() => el.classList.remove('arming'), 1200); }
    const b = BOARD[A.i], me = st.seats[st.you];
    const need = A.high >= 0 ? A.amt + 10 : A.min;
    const seller = st.seats[A.seller] ? st.seats[A.seller].name : '';
    const canBid = me && me.inGame && me.alive && st.you !== A.seller && st.you !== A.high;
    const color = b.k === 'prop' ? GROUPS[b.g].color : '#5a5f70';
    if (this.aucPick && (this.aucPick < need || !canBid || this.aucPick > me.cash)) this.aucPick = 0; // alguém cobriu: escolha de novo
    const btns = canBid ? [need, need + 50, need + 100, need + 250].map(v => `<button class="btn ${v === this.aucPick ? 'btn-primary' : 'btn-ghost'} btn-sm" data-bid-amt="${v}" ${v > me.cash ? 'disabled' : ''}>${money(v)}</button>`).join('') : '';
    const ok = canBid ? `<button class="btn btn-sm ma-ok ${this.aucPick ? 'btn-primary' : 'btn-ghost'}" data-bid-ok ${this.aucPick ? '' : 'disabled'}>${this.aucPick ? `✋ Confirmar lance de ${money(this.aucPick)}` : 'Escolha um valor acima'}</button>` : '';
    el.classList.toggle('mini', !!this.aucMin);
    el.innerHTML = `<div class="ma-h"><b>🔨 Leilão${A.why === 'falencia' ? ' de falência' : A.why === 'banco' ? ' do banco' : ''}${this.aucMin ? ` · ${esc(short(b.name))}${A.high >= 0 ? ` · ${money(A.amt)}` : ''}` : ''}</b><span class="ma-t" id="ma-t"></span><button class="ma-min" data-ma-min title="${this.aucMin ? 'Abrir' : 'Minimizar'}">${this.aucMin ? '▴' : '▾'}</button></div>
      <div class="ma-card" style="--g:${color}"><i></i><div><b>${icoOf(b)} ${esc(b.name)}</b><small>vale ${money(b.price)}${st.mort[A.i] ? ' · hipotecado' : ''} · ${A.why === 'banco' ? 'ninguém comprou, o dinheiro vai pro banco' : 'de ' + esc(seller)}${A.queue ? ` · faltam ${A.queue}` : ''}</small></div></div>
      <div class="ma-high">${A.high >= 0 ? `Maior lance: <b>${money(A.amt)}</b> · ${esc(st.seats[A.high] ? st.seats[A.high].name : '')}` : `Lance mínimo: <b>${money(A.min)}</b>`}</div>
      ${canBid ? `<div class="ma-btns">${btns}</div>${ok}<small class="ma-cash">Seu dinheiro: ${money(me.cash)} · toque no valor e depois em confirmar</small>` : `<small class="ma-note">${st.you === A.seller ? (A.why === 'falencia' ? 'O que entrar paga os seus credores.' : 'O lance vencedor vem para você.') : st.you === A.high ? 'Você está ganhando! Lance no fim dá mais 7 s.' : 'Só os jogadores na partida dão lance.'}</small>`}`;
    el.classList.add('show');
    const end = Date.now() + A.left;
    clearInterval(this._auT);
    const tick = () => { const t = document.getElementById('ma-t'); if (t) { const sec = Math.max(0, Math.ceil((end - Date.now()) / 1000)); t.textContent = `⏱ ${sec}s`; t.classList.toggle('low', sec <= 4); } };
    tick(); this._auT = setInterval(tick, 250);
  }

  paintBoard(st) {
    BOARD.forEach((b, i) => {
      const c = this.cells[i];
      if (!c) return;
      const o = st.owner[i];
      const own = c.querySelector('.mc-own');
      const col = o >= 0 && st.seats[o] ? st.seats[o].color : null;
      if (own) own.style.background = col || '';
      c.classList.toggle('owned', !!col);
      c.classList.toggle('mort', !!st.mort[i]);
      c.classList.toggle('mine', o === st.you && st.you >= 0);
      const ow = c.querySelector('.mc-owner');
      const oh = col && st.seats[o] ? avatarHTML(st.seats[o].name, st.seats[o].photo) : '';
      if (ow && ow._h !== oh) { ow.innerHTML = oh; ow._h = oh; ow.style.setProperty('--c', col || 'transparent'); }
      const pr = c.querySelector('.mc-price');
      if (pr && BUYABLE(b)) {
        const txt = o >= 0 ? (st.mort[i] ? 'hipotecada' : '⇢ ' + this.rentText(i, st)) : money(b.price);
        if (pr.textContent !== txt) pr.textContent = txt;
        pr.classList.toggle('rent', o >= 0);
      }
      c.classList.toggle('grp', b.k === 'prop' && o >= 0 && GROUP_IDX[b.g].every(k => st.owner[k] === o));
      const h = c.querySelector('.mc-houses');
      if (h) {
        const n = st.houses[i];
        const html = n === 5 ? '<b class="hotel"></b>' : '<b class="house"></b>'.repeat(n);
        c.classList.toggle('built', n > 0); h.dataset.n = n;
        if (h.innerHTML !== html) { h.innerHTML = html; if (n) { h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); } }
      }
    });
    if (this.g3) this.g3.update(st);
  }

  rentText(i, st) {
    const b = BOARD[i], o = st.owner[i];
    if (b.k === 'prop') {
      const h = st.houses[i];
      if (h) return money(b.rent[h]);
      const full = GROUP_IDX[b.g].every(k => st.owner[k] === o && !st.mort[k]);
      return money(b.rent[0] * (full ? 2 : 1));
    }
    if (b.k === 'rail') { const n = BOARD.filter(x => x.k === 'rail' && st.owner[x.i] === o).length; return money(B.railRent * Math.pow(2, n - 1)); }
    if (b.k === 'util') { const n = BOARD.filter(x => x.k === 'util' && st.owner[x.i] === o).length; return n === 2 ? '10× dados' : '4× dados'; }
    return '';
  }

  initTip() {
    const tip = $('#mono-tip'), bd = $('#mono-board');
    bd.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const c = e.target.closest('.mcell');
      if (!c) { tip.classList.remove('show'); return; }
      const i = Number(c.dataset.i), b = BOARD[i], st = this.st;
      const r = $('#mono-wrap').getBoundingClientRect();
      tip.style.left = (e.clientX - r.left + 14) + 'px';
      tip.style.top = (e.clientY - r.top + 14) + 'px';
      if (tip._i !== i) {
        tip._i = i;
        const o = st.owner[i];
        const grp = b.k === 'prop' ? GROUPS[b.g] : null;
        tip.innerHTML = `<b style="${grp ? `border-color:${grp.color}` : ''}">${esc(b.name)}</b>${grp ? `<small>${esc(grp.name)}</small>` : b.city ? `<small>${esc(b.city)}</small>` : ''}
          ${BUYABLE(b) ? (o >= 0 && st.seats[o] ? `<span><i style="background:${st.seats[o].color}"></i>${esc(st.seats[o].name)}${st.mort[i] ? ' · hipotecada' : ''}</span><span class="big">Aluguel ${this.rentText(i, st)}</span>${b.k === 'prop' && st.houses[i] ? `<span>${st.houses[i] === 5 ? '🏨 hotel' : '🏠'.repeat(st.houses[i])}</span>` : ''}` : `<span class="big">${money(b.price)}</span><span>à venda</span>`) : ''}
          ${this.st.seats.filter(p => p && p.inGame && p.alive && p.pos === i).map(p => `<span>📍 ${esc(p.name)} está aqui</span>`).join('')}<small>clique para ver detalhes</small>`;
      }
      tip.classList.add('show');
    });
    bd.addEventListener('pointerleave', () => { tip.classList.remove('show'); tip._i = -1; });
  }

  highlightSeat(s) {
    const st = this.st;
    if (this.cam && this.cam.z > 1.01 && st.seats[s]) { const c = this.cellCenter(this.dPos[s] ?? st.seats[s].pos); this.camTo(c.x, c.y); }
    this.cells.forEach((c, i) => c.classList.toggle('dimc', BUYABLE(BOARD[i]) ? st.owner[i] !== s : true));
    clearTimeout(this._dim);
    this._dim = setTimeout(() => this.cells.forEach(c => c.classList.remove('dimc')), 2800);
  }

  // ---------- peões ----------
  // onde o peão fica: na borda de fora da casa, longe do nome (os de cima/baixo em fila, os laterais também)
  cellCenter(i, k = 0, n = 1) {
    const c = this.cells[i];
    const L = c.offsetLeft, T = c.offsetTop, W = c.offsetWidth, H = c.offsetHeight;
    const x = L + W / 2, y = T + H / 2;
    const t = this.tok || Math.min(W, H) * 0.6, side = cellPos(i).side, pad = Math.max(2, t * 0.06);
    if (B.corners.includes(i)) {
      // canto: peões em fila na borda de cima, o nome do canto (embaixo do ícone) fica livre
      const step = n > 1 ? Math.min(t * 0.82, (W - t - 2 * pad) / (n - 1)) : 0;
      return { x: x + (k - (n - 1) / 2) * step, y: T + pad + t * 0.6 };
    }
    // o peão é desenhado com translate(-50%, -60%): o ponto devolvido fica 60% abaixo do topo dele
    if (side === 'b' || side === 't') {
      const step = n > 1 ? Math.min(t * 0.82, (W - t - 2 * pad) / (n - 1)) : 0;
      const px = x + (k - (n - 1) / 2) * step;
      return { x: px, y: side === 'b' ? T + H - pad - t * 0.4 : T + pad + t * 0.6 };
    }
    const span = W * 0.55 - t;
    const step = n > 1 ? Math.min(t * 0.82, Math.max(t * 0.3, span / (n - 1))) : 0;
    const py = y + t * 0.1;
    return side === 'l' ? { x: L + pad + t / 2 + k * step, y: py } : { x: L + W - pad - t / 2 - k * step, y: py };
  }

  tokenEl(s) {
    const st = this.st;
    const p = st.seats[s];
    let el = this.tokens[s];
    if (!el) {
      el = document.createElement('div');
      el.className = 'mtoken';
      $('#mono-tokens').appendChild(el);
      this.tokens[s] = el;
    }
    const html = avatarHTML(p.name, p.photo);
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
    el.style.setProperty('--c', p.color);
    el.classList.toggle('jail', p.jail > 0);
    el.classList.toggle('turn', st.turn === s);
    return el;
  }

  placeTokens(instant) {
    const st = this.st;
    if (!st || !this.cells) return;
    const live = st.seats.map((p, s) => (p && p.inGame && p.alive ? s : -1)).filter(s => s >= 0);
    Object.keys(this.tokens).forEach(s => { if (!live.includes(Number(s))) { this.tokens[s].remove(); delete this.tokens[s]; } });
    const by = {};
    live.forEach(s => { const pos = this.dPos[s] ?? st.seats[s].pos; (by[pos] = by[pos] || []).push(s); });
    Object.entries(by).forEach(([pos, list]) => list.forEach((s, k) => {
      const el = this.tokenEl(s);
      if (el._moving) return;
      const c = this.cellCenter(Number(pos), k, list.length);
      el.style.transition = instant ? 'none' : '';
      el.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -60%)`;
    }));
  }

  async hop(s, from, steps) {
    const st0 = s;
    const el = this.tokenEl(s);
    el._moving = true;
    el.style.transition = 'none';
    const dir = steps < 0 ? -1 : 1;
    const n = Math.abs(steps);
    const per = this.S.ms(n > 8 ? 120 : 170);
    let pos = from;
    for (let k = 0; k < n; k++) {
      const a = this.cellCenter(pos);
      pos = (pos + dir + BOARD.length) % BOARD.length;
      const b = this.cellCenter(pos);
      if (this.follow && st0 === this.st.turn) this.camTo(b.x, b.y, true, per * 1.4);
      await new Promise(res => {
        const anim = el.animate([
          { transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -60%)` },
          { transform: `translate(${(a.x + b.x) / 2}px, ${(a.y + b.y) / 2 - 16}px) translate(-50%, -60%) scale(1.15)` },
          { transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)` }
        ], { duration: per, easing: 'ease-in-out', fill: 'forwards' });
        anim.onfinish = () => { el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)`; anim.cancel(); res(); };
      });
      if (pos === 0 && dir > 0) this.floatCash(s, B.goBonus);
      play('chip');
    }
    el._moving = false;
    this.dPos[s] = pos;
    this.cells[pos].classList.remove('land'); void this.cells[pos].offsetWidth; this.cells[pos].classList.add('land');
  }

  async jump(s, to) {
    const el = this.tokenEl(s);
    el._moving = true;
    const a = this.cellCenter(this.dPos[s] ?? 0), b = this.cellCenter(to);
    if (this.follow) this.camTo(b.x, b.y, true, 650);
    await new Promise(res => {
      const anim = el.animate([
        { transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -60%)` },
        { transform: `translate(${(a.x + b.x) / 2}px, ${(a.y + b.y) / 2 - 60}px) translate(-50%, -60%) scale(1.5)` },
        { transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)` }
      ], { duration: this.S.ms(650), easing: 'ease-in-out', fill: 'forwards' });
      anim.onfinish = () => { el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)`; anim.cancel(); res(); };
    });
    el._moving = false;
    this.dPos[s] = to;
  }

  // ---------- fila de animações ----------
  async runQueue() {
    this.busy = true;
    while (this.queue.length) {
      const e = this.queue.shift();
      if (!this.st) { this.queue = []; break; } // saiu da mesa no meio da animação
      try { await this.play(e, this.queue.length); } catch (err) { if (this.st) console.error(err); }
    }
    this.busy = false;
    if (this.st) { this.dPos = this.st.seats.map(p => (p ? p.pos : 0)); this.placeTokens(false); this.focusTurn(); }
  }

  wait(ms) { return new Promise(r => setTimeout(r, this.S.ms(ms))); }

  async play(e, backlog) {
    const st = this.st;
    const nm = s => (st.seats[s] ? esc(st.seats[s].name) : 'Jogador');
    const fast = backlog > 5;
    switch (e.type) {
      case 'dice': if (!fast) this.camCenter(); await this.rollDice(e.dice, fast); break;
      case 'move':
        if (fast) { this.dPos[e.seat] = e.to; this.placeTokens(true); break; }
        if (e.coaster) await this.coasterRide(e.seat, e.to);
        else if (e.jump) await this.jump(e.seat, e.to);
        else await this.hop(e.seat, e.from, e.steps);
        if (e.passGo && e.jump) this.floatCash(e.seat, B.goBonus);
        if (e.passGo && B.theme.key === 'parque') this.fireworks(1);
        if (e.passGo && (B.theme.key === 'quebrada' || B.theme.key === 'futebol')) this.cheer();
        break;
      case 'jail':
        if (!fast) await this.jump(e.seat, B.jailPos);
        this.last(`🚔 ${nm(e.seat)} foi para ${esc(BOARD[B.jailPos].name)}`);
        play('lose');
        break;
      case 'free': this.last(`🔓 ${nm(e.seat)} saiu de ${esc(BOARD[B.jailPos].name)}`); break;
      case 'wheel': if (!fast) this.camCenter(); await this.showWheel(e, fast); if (!fast) this.focusTurn(); break;
      case 'coaster': this.last(`${B.coaster.icon} ${nm(e.seat)} pegou ${B.coaster.name === 'Lançamento' ? 'um' : B.coaster.art || 'a'} <b>${esc(B.coaster.name)}</b>!`); if ((B.theme.key === 'quebrada' || B.theme.key === 'futebol')) this.cheer(); if (this.g3) this.g3.coaster(); break;
      case 'buy':
        if (B.theme.key === 'parque') this.fireworks(2);
        if ((B.theme.key === 'quebrada' || B.theme.key === 'futebol')) this.cheer();
        this.last(`🏠 ${nm(e.seat)} comprou <b>${esc(BOARD[e.i].name)}</b>`);
        this.floatCash(e.seat, -e.price);
        this.flash(e.i, st.seats[e.seat] ? st.seats[e.seat].color : '#fff');
        play('chips');
        break;
      case 'rent':
        this.last(`💰 ${nm(e.seat)} paga ${money(e.amount)} de aluguel a ${nm(e.to)}`);
        this.flyMoney(e.seat, e.to, e.amount);
        play('chips');
        await this.wait(450);
        break;
      case 'tax': this.last(`💸 ${nm(e.seat)}: ${esc(BOARD[e.i].name)} (${money(e.amount)})`); this.floatCash(e.seat, -e.amount); break;
      case 'card': if (!fast) this.camCenter(); await this.showCard(e, fast); if (!fast) this.focusTurn(); break;
      case 'build': this.last(`🏗️ ${nm(e.seat)} construiu em ${esc(BOARD[e.i].name)}`); play('chip'); if (B.theme.key === 'parque' || (B.theme.key === 'metropole' && st.houses[e.i] === 5)) this.fireworks(3); if ((B.theme.key === 'quebrada' || B.theme.key === 'futebol')) this.cheer(); break;
      case 'sell': this.last(`🔨 ${nm(e.seat)} vendeu casa em ${esc(BOARD[e.i].name)}`); break;
      case 'mortgage': this.last(`📄 ${nm(e.seat)} hipotecou ${esc(BOARD[e.i].name)}`); break;
      case 'unmortgage': this.last(`✅ ${nm(e.seat)} resgatou ${esc(BOARD[e.i].name)}`); break;
      case 'pass': break;
      case 'auction': play('flip'); this.last(`🔨 Leilão: <b>${esc(BOARD[e.i].name)}</b>${e.seller >= 0 ? ` de ${nm(e.seller)}` : ' (ninguém comprou)'}${e.why === 'falencia' ? ' (falência)' : ''}`); break;
      case 'bid': play('chip'); break;
      case 'sold': play('win'); this.last(`🔨 ${esc(BOARD[e.i].name)} foi para ${nm(e.to)} por ${money(e.amt)}`); break;
      case 'unsold': this.last(`🔨 Ninguém quis ${esc(BOARD[e.i].name)}`); break;
      case 'debt': if (e.seat === st.you) { this.app.toast(`Você deve ${money(e.amount)}! Venda casas ou hipoteque.`, true); play('lose'); } break;
      case 'offer': if (e.to === st.you) play('pop'); this.last(`🤝 ${nm(e.seat)} fez uma proposta a ${nm(e.to)}`); break;
      case 'deal': this.last(`✅ Negócio fechado entre ${nm(e.seat)} e ${nm(e.to)}!`); play('win'); [...e.give, ...e.get].forEach(i => this.flash(i, '#fff')); break;
      case 'nodeal': this.last(`❌ ${nm(e.to)} recusou a proposta`); break;
      case 'bankrupt': this.last(`💸 ${nm(e.seat)} faliu!`); play('allin'); await this.wait(700); break;
      case 'turn': this.last(e.seat === st.you ? '<b>Sua vez!</b> Role os dados' : `Vez de <b>${nm(e.seat)}</b>`); if (!fast && this.follow && st.seats[e.seat]) this.camCell(this.dPos[e.seat] ?? st.seats[e.seat].pos); break;
      case 'end': await this.wait(600); this.showResult(this.st); break;
      default: break;
    }
  }

  async rollDice(d, fast) {
    const box = $('#mc-dice');
    if (!box) return;
    const slots = box.querySelectorAll('.mdz');
    const sum = $('#mdz-sum');
    box.classList.remove('double', 'done');
    if (sum) sum.textContent = '';
    if (!fast) {
      // chacoalha na mão e depois arremessa
      play('shuffle');
      box.classList.add('rolling');
      await this.wait(380);
      box.classList.remove('rolling');
    }
    const durs = [];
    d.forEach((v, k) => {
      const cube = slots[k].querySelector('.dcube'), thr = slots[k].querySelector('.mdz-throw');
      const fin = cubeRot(v, fast ? 0 : 2 + k);
      if (fast || !cube.animate) { cube.style.transform = fin; return; }
      const from = `rotateZ(0deg) rotateX(${Math.floor(Math.random() * 360)}deg) rotateY(${Math.floor(Math.random() * 360)}deg)`;
      const dur = this.S.ms(950 + k * 170);
      durs.push(dur);
      cube.animate([{ transform: from }, { transform: fin }], { duration: dur, easing: 'cubic-bezier(.12,.75,.22,1)', fill: 'forwards' });
      cube.style.transform = fin;
      const sx = (k ? 1 : -1) * (20 + Math.random() * 30);
      thr.animate([
        { transform: `translate(${sx.toFixed(0)}px,-56px) scale(1.25)`, offset: 0 },
        { transform: 'translate(0,0) scale(1)', offset: 0.42 },
        { transform: 'translate(0,-16px) scale(1.06)', offset: 0.62 },
        { transform: 'translate(0,0) scale(1)', offset: 0.8 },
        { transform: 'translate(0,-5px) scale(1)', offset: 0.9 },
        { transform: 'translate(0,0) scale(1)', offset: 1 }
      ], { duration: dur, easing: 'ease-in' });
    });
    if (!fast) { setTimeout(() => play('chip'), durs[0] * 0.42); setTimeout(() => play('chip'), (durs[1] || durs[0]) * 0.45); await this.wait(Math.max(...durs, 0)); }
    box.classList.toggle('double', d[0] === d[1]);
    if (sum) sum.textContent = d[0] + d[1];
    void box.offsetWidth; box.classList.add('done');
    if (!fast) await this.wait(180);
  }

  async showCard(e, fast) {
    const deck = $('#deck-' + e.kind);
    if (deck) { deck.classList.remove('draw'); void deck.offsetWidth; deck.classList.add('draw'); }
    if (!fast) await this.wait(250);
    const c = $('#mc-card');
    c.className = 'mc-card ' + e.kind;
    c.innerHTML = `<small>${e.kind === 'chance' ? `${B.deck.chanceIcon} ${esc(B.deck.chance)}` : `${B.deck.chestIcon} ${esc(B.deck.chest)}`}</small><p>${esc(e.t)}</p>`;
    void c.offsetWidth;
    c.classList.add('show');
    play('pop');
    clearTimeout(this._ct);
    this._ct = setTimeout(() => c.classList.remove('show'), this.S.ms(3200));
    if (!fast) await this.wait(1300);
  }

  // ---------- Parque: roda da sorte, montanha-russa, fogos e brinquedos do centro ----------
  async showWheel(e, fast) {
    const w = $('#mc-wheel'), who = esc(this.st.seats[e.seat] ? this.st.seats[e.seat].name : '');
    const msg = `${B.wheel.icon} ${who} ${esc(B.wheel.verb || 'girou a ' + B.wheel.name)}: <b>${esc(e.l)}</b>`;
    if (!w || fast) { this.last(msg); return; }
    const n = B.wheel.prizes.length, a = 360 / n;
    const disc = w.querySelector('.mw-disc'), center = $('#mono-center');
    // a roleta sempre para com a fatia sorteada embaixo da seta (no topo)
    const cur = this._wr || 0, want = (360 - (e.slot * a + a / 2)) % 360;
    this._wr = cur + 1440 + ((want - (cur % 360)) + 720) % 360;
    w.querySelector('.mw-res').textContent = '';
    center.classList.add('wheeling');
    w.classList.remove('done'); w.classList.add('show');
    disc.style.transition = 'none'; void disc.offsetWidth;
    disc.style.transition = `transform ${this.S.ms(2600)}ms cubic-bezier(.12,.75,.2,1)`;
    disc.style.transform = `rotate(${this._wr}deg)`;
    play('flip');
    const tick = setInterval(() => play('chip'), this.S.ms(160));
    await this.wait(2650);
    clearInterval(tick);
    w.querySelector('.mw-res').textContent = e.l;
    w.classList.add('done');
    play(e.bad ? 'lose' : 'win');
    if (e.big) { this.fireworks(5); if ((B.theme.key === 'quebrada' || B.theme.key === 'futebol')) this.cheer(); }
    this.last(msg);
    await this.wait(1400);
    w.classList.remove('show');
    center.classList.remove('wheeling');
  }

  // Quebrada: a torcida vibra (bandeiras subindo e o som do baile)
  cheer() {
    const c = $('#mono-center');
    if (!c) return;
    c.classList.remove('cheer'); void c.offsetWidth; c.classList.add('cheer');
    clearTimeout(this._cheer); this._cheer = setTimeout(() => c.classList.remove('cheer'), 1800);
  }

  // roda-gigante do Parque: fica parada e dá uma volta quando alguém toca (rotação pelo próprio SVG, igual em todo navegador)
  spinFerris(g) {
    if (!g) return;
    const from = this._fwA || 0, to = from + 360, t0 = performance.now(), dur = 3200;
    cancelAnimationFrame(this._fwRaf);
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      this._fwA = from + (to - from) * e;
      g.setAttribute('transform', `rotate(${this._fwA.toFixed(2)} 86 112)`);
      if (k < 1) this._fwRaf = requestAnimationFrame(step); else this._fwA %= 360;
    };
    this._fwRaf = requestAnimationFrame(step);
  }

  async coasterRide(s, to) {
    const el = this.tokenEl(s);
    el._moving = true;
    const a = this.cellCenter(this.dPos[s] ?? 0), b = this.cellCenter(to);
    const mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - (this.sh || this.size) * 0.35;
    play('allin');
    if (this.follow) this.camTo(b.x, b.y, true, 1400);
    await new Promise(res => {
      const T = (x, y, r = 0, sc = 1) => ({ transform: `translate(${x}px, ${y}px) translate(-50%, -60%) rotate(${r}deg) scale(${sc})` });
      const anim = el.animate([T(a.x, a.y), T(a.x + (mx - a.x) * 0.4, my + 40, -60, 1.3), T(mx, my, 180, 1.6), T(mx + (b.x - mx) * 0.6, my + 40, 300, 1.3), T(b.x, b.y, 360)],
        { duration: this.S.ms(1500), easing: 'ease-in-out', fill: 'forwards' });
      anim.onfinish = () => { el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -60%)`; anim.cancel(); res(); };
    });
    el._moving = false;
    this.dPos[s] = to;
    this.cells[to].classList.remove('land'); void this.cells[to].offsetWidth; this.cells[to].classList.add('land');
  }

  // fogos de artifício no céu do centro
  fireworks(n = 2) {
    const fx = $('#mc-fx');
    if (!fx) return;
    const cols = ['#ffd84a', '#ff5f7e', '#3ec7f0', '#8be36b', '#b06ef5', '#fff'];
    for (let k = 0; k < n; k++) {
      setTimeout(() => {
        const b = document.createElement('i');
        b.className = 'fw-burst';
        b.style.left = (15 + Math.random() * 70) + '%'; b.style.top = (12 + Math.random() * 40) + '%';
        b.style.setProperty('--c', cols[Math.floor(Math.random() * cols.length)]);
        b.innerHTML = Array.from({ length: 12 }, (_, j) => `<b style="--a:${j * 30}deg"></b>`).join('');
        fx.appendChild(b);
        setTimeout(() => b.remove(), 1300);
      }, this.S.ms(k * 260));
    }
  }

  // toques no centro: a roda-gigante acelera, os balões estouram (e voltam)
  onArt(e) {
    if (this._dragged) return;
    const fw = e.target.closest('[data-fw]');
    if (fw) { this.spinFerris(fw.querySelector('.fw-rot')); play('flip'); return; }
    const bal = e.target.closest('[data-bal]');
    if (bal && !bal.classList.contains('pop')) { bal.classList.add('pop'); play('pop'); setTimeout(() => bal.classList.remove('pop'), 2600); return; }
    // Quebrada: chute no gol, arremesso na cesta, caixas de som
    const k = e.target.closest('[data-kick],[data-hoop],[data-sound],[data-wave]');
    if (k) {
      const cls = k.dataset.kick != null ? 'kick' : k.dataset.hoop != null ? 'shoot' : k.dataset.wave != null ? 'wave' : 'boom';
      const art = k.closest('svg');
      if (art.classList.contains(cls)) return;
      art.classList.add(cls); play(cls === 'boom' || cls === 'wave' ? 'allin' : 'pop');
      setTimeout(() => { if (cls !== 'boom' && cls !== 'wave') play('win'); }, 650);
      setTimeout(() => art.classList.remove(cls), cls === 'boom' ? 1400 : cls === 'wave' ? 2200 : 1500);
    }
  }

  last(html) { const el = $('#mc-last'); if (el) { el.innerHTML = html; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); } }

  flash(i, color) {
    const c = this.cells[i];
    if (!c) return;
    c.style.setProperty('--fl', color);
    c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
  }

  chipOf(s) { return document.querySelector(`#mono-players [data-seat="${s}"]`); }

  floatCash(s, v) {
    const chip = this.chipOf(s);
    if (!chip) return;
    const p = this.S.rel(chip);
    const el = document.createElement('div');
    el.className = 'cash-float ' + (v >= 0 ? 'up' : 'down');
    el.textContent = (v >= 0 ? '+' : '−') + money(Math.abs(v));
    el.style.left = p.x + 'px';
    el.style.top = p.y + 20 + 'px';
    this.S.fx.appendChild(el);
    el.animate([{ transform: 'translate(-50%,0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,8px) scale(1.1)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,30px)', opacity: 0 }],
      { duration: this.S.ms(1500), easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
  }

  flyMoney(from, to, v) {
    const a = this.chipOf(from), b = this.chipOf(to);
    this.floatCash(from, -v);
    if (!a || !b) return;
    const pa = this.S.rel(a), pb = this.S.rel(b);
    for (let k = 0; k < 4; k++) {
      const el = document.createElement('div');
      el.className = 'bill';
      el.textContent = '$';
      this.S.fx.appendChild(el);
      this.S.fly(el, { x: pa.x, y: pa.y + 10 }, { x: pb.x, y: pb.y + 10 }, { dur: 600, delay: k * 80, arc: 40 });
    }
    setTimeout(() => this.floatCash(to, v), this.S.ms(650));
  }

  // ---------- jogadores ----------
  renderPlayers(st) {
    const el = $('#mono-players');
    if (!el) return;
    const idx = [...Array(st.maxSeats).keys()];
    const order = st.order && st.order.length ? [...st.order, ...idx.filter(i => !st.order.includes(i))] : idx;
    const html = order.map(i => {
      const p = st.seats[i];
      if (!p) return st.you < 0 ? `<button class="wp empty" data-sit="${i}" style="--c:#888"><span class="wp-av">＋</span><span class="wp-info"><b>Sentar</b><small>lugar livre</small></span></button>` : '';
      const turn = st.turn === i;
      return `<div class="wp ${turn ? 'turn' : ''} ${p.inGame && !p.alive ? 'dead' : ''} ${i === st.you ? 'me' : ''}" data-seat="${i}" style="--c:${p.color}">
        <span class="wp-av">${avatarHTML(p.name, p.photo)}</span>
        <span class="wp-info"><b>${esc(p.name)}${i === st.you ? ' (você)' : ''}</b>
        <small>${p.inGame ? (p.alive ? `<span class="cash">${money(p.cash)}</span>${p.jail ? ' · 🔒' : ''}${p.jailCards ? ' · 🎫' : ''}` : '💸 faliu') : 'próxima partida'}</small></span>
        ${turn ? `<i class="wp-time ${st.turnHeld ? 'held' : ''}"></i>` : ''}${turn && st.turnHeld ? '<em class="wp-held">⏸ negociando</em>' : ''}
      </div>`;
    }).join('');
    if (el.innerHTML !== html) {
      el.innerHTML = html;
      el.querySelectorAll('[data-sit]').forEach(b => { b.onclick = () => this.app.emit('table:sit', { seat: Number(b.dataset.sit) }).then(r => r.error && this.app.toast(r.error, true)); });
      el.querySelectorAll('.wp[data-seat]').forEach(c => { c.onclick = () => { if (!this.st.seats[Number(c.dataset.seat)].inGame) return; this.openModal('folio', Number(c.dataset.seat)); this.highlightSeat(Number(c.dataset.seat)); }; });
      this._tkey = null;
    }
    // relógio da vez: só reinicia quando o prazo muda (sem redesenhar a faixa toda)
    const tk = st.turn >= 0 ? st.turn + ':' + Math.round((Date.now() + st.turnLeft) / 1500) : '';
    if (tk !== this._tkey) {
      const turnChanged = !this._tkey || this._tkey.split(':')[0] !== tk.split(':')[0];
      this._tkey = tk;
      const t = el.querySelector('.wp-time');
      if (t) {
        t.classList.remove('run');
        t.style.setProperty('--t', Math.round(st.turnLeft) + 'ms');
        void t.offsetWidth;
        requestAnimationFrame(() => t.classList.add('run'));
      }
      const cur = el.querySelector('.wp.turn');
      if (cur && turnChanged && el.scrollWidth > el.clientWidth) el.scrollTo({ left: cur.offsetLeft - (el.clientWidth - cur.offsetWidth) / 2, behavior: 'smooth' });
    }
    this.S.seatPos = st.seats.map((p, i) => { const a = el.querySelector(`[data-seat="${i}"] .wp-av`); return a ? this.S.rel(a) : { x: 0, y: 0 }; });
    const bar = document.getElementById('emo-bar');
    const mine = st.you >= 0 ? el.querySelector(`[data-seat="${st.you}"]`) : null;
    if (mine && bar && !this._dk) { // com o painel de negociação aberto, a faixa de jogadores (e o emoji) dá lugar ao tabuleiro
      const r = this.S.rel(mine);
      bar.classList.remove('rev'); bar.classList.add('down');
      bar.style.left = Math.min(this.S.stage.clientWidth - 24, r.x + mine.offsetWidth / 2 + 20) + 'px';
      bar.style.top = (r.y + 2) + 'px';
      bar.classList.add('show');
    } else if (bar) bar.classList.remove('show');
    this.placeTokens(false);
  }

  // ---------- barra de ações ----------
  renderDock(st) {
    document.getElementById('dock').classList.remove('my-turn');
    const wb = document.getElementById('wait-bar');
    const me = st.you >= 0 ? st.seats[st.you] : null;
    const inGame = me && me.inGame && me.alive;
    const props = inGame ? '<button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button><button class="btn btn-ghost btn-sm wbtn" data-ma="trade">🤝</button>' : '';
    let html;
    if (st.phase === 'waiting') html = `<div class="wait-msg">${st.started ? 'Embaralhando as cartas…' : '🎩 Esperando a partida começar'}</div>`;
    else if (st.phase === 'ended') html = '<div class="wait-msg">Fim de jogo!</div>';
    else if (!st.myTurn) {
      const t = st.turn >= 0 && st.seats[st.turn] ? st.seats[st.turn].name : '…';
      const clock = st.endsIn ? ` · ⏱ ${Math.ceil(st.endsIn / 60000)} min` : '';
      html = `<div class="wait-msg wmsg">${st.you >= 0 && !inGame ? (me && me.inGame ? '💸 Você faliu · ' : '👀 Entra na próxima · ') : ''}Vez de ${esc(t)}${clock}</div>${inGame ? '<button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button><button class="btn btn-ghost btn-sm wbtn" data-ma="trade" title="Negociar">🤝</button>' : ''}`;
    } else if (st.stage === 'roll') {
      const jail = me.jail > 0;
      html = jail
        ? `<div class="wait-msg go wmsg">🔒 Preso (${me.jail}ª tentativa)</div><button class="btn btn-ghost btn-sm" data-ma="bail">Pagar ${money(B.bail)}</button>${me.jailCards ? '<button class="btn btn-ghost btn-sm" data-ma="jailcard">🎫 Usar</button>' : ''}<button class="btn btn-primary btn-sm" data-ma="roll">🎲 Tentar dupla</button>`
        : `${props}<button class="btn btn-primary mono-roll" data-ma="roll">🎲 ${st.again ? 'Dupla! Rolar de novo' : 'Rolar dados'}</button>`;
    } else if (st.stage === 'buy') {
      const b = BOARD[me.pos];
      html = `<div class="wait-msg go wmsg"><b>${esc(b.name)}</b> · ${money(b.price)}</div><button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button><button class="btn btn-ghost btn-sm" data-ma="pass">Passar</button><button class="btn btn-primary btn-sm" data-ma="buy" ${me.cash < b.price ? 'disabled' : ''}>Comprar</button>`;
    } else if (st.stage === 'debt') {
      html = `<div class="wait-msg go wmsg bad">Deve <b>${money(st.debt.total)}</b><small>${esc(st.debt.reason || '')}</small></div><button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button><button class="btn btn-ghost btn-sm" data-ma="props" title="Venda casas, hipoteque ou leiloe um imóvel">🔨 Leiloar</button><button class="btn btn-ghost btn-sm" data-ma="bankrupt">Falir</button><button class="btn btn-primary btn-sm" data-ma="pay" ${me.cash < st.debt.total ? 'disabled' : ''}>Pagar</button>`;
    } else if (st.stage === 'post') {
      html = `${props}<button class="btn btn-primary btn-sm mono-end" data-ma="end">Encerrar vez ✓</button>`;
    } else html = '<div class="wait-msg">…</div>';
    if (st.auction) html = `<div class="wait-msg wmsg">🔨 Leilão em andamento…</div>${inGame ? '<button class="btn btn-ghost btn-sm wbtn" data-ma="props">🏠</button><button class="btn btn-ghost btn-sm wbtn" data-ma="trade" title="Negociar">🤝</button>' : ''}`;
    if (st.offer && st.offer.from === st.you) html = `<div class="wait-msg wmsg">⏳ Esperando ${esc(st.seats[st.offer.to] ? st.seats[st.offer.to].name : '')}…</div><button class="btn btn-ghost btn-sm" data-ma="cancel">Retirar</button>` + html.replace(/<div class="wait-msg[^]*?<\/div>/, '');
    if (wb.innerHTML !== html) wb.innerHTML = html;
    wb.onclick = e => this.onDock(e);
    document.getElementById('my-hand-name').classList.remove('show');
  }

  onDock(e) {
    const b = e.target.closest('[data-ma]');
    if (!b || this.app.game() !== 'mono') return;
    const k = b.dataset.ma;
    if (k === 'props') { this.openModal('props'); return; }
    if (k === 'trade') { this.openModal('trade'); return; }
    if (k === 'bankrupt' && !confirm('Declarar falência? Seus imóveis vão a leilão para a galera e você sai da partida.')) return;
    if (k === 'pass' && !b.classList.contains('sure')) {
      b.classList.add('sure'); b.textContent = 'Não comprar? Vai a leilão'; play('click');
      clearTimeout(this._passT); this._passT = setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Passar'; }, 3500);
      return;
    }
    play('click');
    this.send(k);
  }

  send(type, data = {}) {
    return this.app.emit('table:action', { type, ...data }).then(r => { if (r.error) this.app.toast(r.error, true); return r; });
  }

  // ---------- janelas ----------
  openModal(kind, arg) {
    this.modal = kind;
    this.marg = arg;
    if (kind === 'trade') this.trade = { to: -1, give: [], get: [], cashGive: 0, cashGet: 0, ...(arg || {}), first: arg ? [...(arg.give || []), ...(arg.get || [])] : [] };
    this.refreshModal(true);
    play('pop');
  }

  closeModal() {
    this.modal = null;
    const m = $('#mono-modal'); if (m) m.classList.remove('show', 'mt-lado', 'mt-baixo');
    this.dockSpace('');
    if (this.cells) this.cells.forEach(c => c && c.classList.remove('intrade'));
  }

  // negociação: painel que nunca cobre o tabuleiro (e dá para tocar nos imóveis nele): à esquerda ou, no celular em pé, embaixo
  dockTrade() {
    const m = $('#mono-modal'), gl = document.getElementById('game-layer');
    if (!m || !gl) return;
    const mode = this.modal !== 'trade' && this.modal !== 'offer' ? '' : gl.clientWidth >= 560 ? 'dock' : 'sheet';
    m.classList.toggle('mt-lado', mode === 'dock'); m.classList.toggle('mt-baixo', mode === 'sheet');
    m.classList.toggle('ask', this.modal === 'offer'); // só responder: painel mais estreito
    this.dockSpace(mode);
    const T = this.modal === 'trade' ? this.trade : null, o = this.modal === 'offer' ? this.st.offer : null;
    const sel = new Set(T ? [...T.give, ...T.get] : o ? [...o.give, ...o.get] : []);
    if (this.cells) this.cells.forEach((c, i) => c && c.classList.toggle('intrade', sel.has(i)));
  }

  // abre espaço para o painel: o tabuleiro inteiro passa a caber no que sobrou e, ao fechar, o zoom volta como estava
  dockSpace(mode) {
    const gl = document.getElementById('game-layer'); if (!gl) return;
    const ask = this.modal === 'offer', key = mode ? mode + (ask ? '-ask' : '') : '', was = this._dk || '';
    gl.classList.toggle('mono-answer', !!mode && (ask || !!(this.trade && this.trade.counter))); // a barrinha da proposta some: o painel já mostra tudo
    document.body.classList.toggle('mono-neg', !!mode); // celular deitado: a barra de baixo cede a altura
    let sh = 0;
    if (mode === 'sheet') { const c = document.querySelector('#mono-modal .wm-card'), H = gl.clientHeight; sh = ask && c ? Math.min(c.scrollHeight + 14, Math.round(H * 0.56)) : Math.round(H * 0.58); }
    if (key === was && Math.abs(sh - (this._dkH || 0)) < 8) return;
    this._dk = key; this._dkH = sh;
    gl.classList.toggle('mono-dock', mode === 'dock'); gl.classList.toggle('mono-sheet', mode === 'sheet'); gl.classList.toggle('mono-ask', !!mode && ask);
    gl.style.setProperty('--sheet', sh + 'px');
    if (!$('#mono-board') || !this.cam) return;
    if (key && !was) { this._dkCam = { z: this.cam.z, follow: this.follow }; this.cam = { z: 1, x: 0, y: 0 }; this.follow = false; }
    this.fitBoard();
    if (!key && this._dkCam) { const k = this._dkCam; this._dkCam = null; if (this.cam.z <= 1.01 && k.z > 1.01) { this.cam.z = k.z; this.follow = k.follow; this.applyCam(false); this.focusTurn(false); } }
    this.paintZoomBtns(); this.placeTokens(true);
    if (!!key !== !!was && this.st) this.renderPlayers(this.st);
  }

  // ver a escritura no meio de uma proposta: ao fechar, a proposta volta
  closeBack() {
    const o = this.st && this.st.offer, back = this.modal === 'prop' && o && o.to === this.st.you;
    this.closeModal(); if (back) this.openModal('offer');
  }

  rentLine(b, i, st) {
    if (b.k === 'prop') return b.rent.map((r, k) => `<tr class="${st.owner[i] >= 0 && st.houses[i] === k && !(k === 0 && st.houses[i] > 0) ? 'cur' : ''}"><td>${['Terreno', '1 casa', '2 casas', '3 casas', '4 casas', 'Hotel'][k]}</td><td>${money(r)}</td></tr>`).join('')
      + `<tr><td colspan="2" class="note">Com o grupo todo, o aluguel do terreno dobra. Casa: ${money(b.house)}</td></tr>`;
    if (b.k === 'rail') return [1, 2, 3, 4].map(n => `<tr><td>${n} transporte${n > 1 ? 's' : ''}</td><td>${money(B.railRent * Math.pow(2, n - 1))}</td></tr>`).join('');
    if (b.k === 'util') return '<tr><td>1 companhia</td><td>4× os dados</td></tr><tr><td>2 companhias</td><td>10× os dados</td></tr>';
    return '';
  }

  refreshModal(force) {
    const m = $('#mono-modal');
    if (!m || !this.modal) return;
    const st = this.st;
    let html = '';
    if (this.modal === 'prop') {
      const i = this.marg, b = BOARD[i];
      const o = st.owner[i];
      const col = b.k === 'prop' ? GROUPS[b.g].color : '#3a3f4f';
      html = `<div class="wm-card deed"><div class="deed-top" style="background:${col}"><small>${b.k === 'prop' ? esc(GROUPS[b.g].name) : b.city ? esc(b.city) : ''}</small><b>${esc(b.name)}</b></div>
        ${BUYABLE(b) ? `<table class="deed-t">${this.rentLine(b, i, st)}</table>
        <div class="deed-foot"><span>Preço ${money(b.price)}</span><span>Hipoteca ${money(b.price / 2)}</span></div>
        <div class="deed-own">${o >= 0 && st.seats[o] ? `<span class="wb-dot" style="background:${st.seats[o].color}"></span>${esc(st.seats[o].name)}${st.mort[i] ? ' · hipotecada' : ''}` : 'Disponível'}</div>
        ${this.canTrade() && o >= 0 && st.seats[o] && st.seats[o].alive && !st.offer ? `<button class="btn btn-primary deed-trade" data-dtrade="${i}">🤝 ${o === st.you ? 'Oferecer num negócio' : `Propor negócio a ${esc(st.seats[o].name)}`}</button>` : ''}`
        : `<p class="deed-txt">${{ go: `Ganhe ${money(B.goBonus)} cada vez que passar por aqui.`, jail: `Só visitando… ou preso. Saia tirando dupla, pagando ${money(B.bail)} ou com o habeas corpus.`, free: `${esc(BOARD[B.corners[2]].name)}: nada acontece, aproveite.`, gojail: `Vá direto para ${esc(BOARD[B.jailPos].name)}, sem passar por ${esc(BOARD[0].name)}.`, chance: `Tire uma carta de ${esc(B.deck.chance)}.`, chest: `Tire uma carta de ${esc(B.deck.chest)}.`, tax: `Pague ${money(b.amount || 0)} ao banco.`, wheel: (B.wheel && B.wheel.desc) || '', coaster: (B.coaster && B.coaster.desc) || '' }[b.k] || ''}</p>`}
        <button class="btn btn-ghost" data-m="close">Fechar</button></div>`;
    } else if (this.modal === 'folio') {
      const S = this.marg, p = st.seats[S];
      if (!p) { this.closeModal(); return; }
      const mine = BOARD.filter(b => st.owner[b.i] === S);
      const byG = {};
      mine.forEach(b => { const k = b.k === 'prop' ? 'g' + b.g : b.k; (byG[k] = byG[k] || []).push(b); });
      const groups = Object.entries(byG).map(([k, list]) => {
        const g = k[0] === 'g' ? GROUPS[Number(k.slice(1))] : null;
        const all = g ? GROUP_IDX[Number(k.slice(1))].length : BOARD.filter(b => b.k === k).length;
        return `<div class="fo-g" style="--g:${g ? g.color : '#6b7080'}"><div class="fo-h"><i></i><b>${g ? esc(g.name) : k === 'rail' ? 'Transportes' : 'Companhias'}</b><span>${list.length}/${all}${list.length === all ? ' ✓' : ''}</span></div>
          ${list.map(b => `<button class="fo-row ${st.mort[b.i] ? 'mort' : ''}" data-deed="${b.i}"><span>${icoOf(b)} ${esc(b.name)}</span><small>${b.k === 'prop' && st.houses[b.i] ? (st.houses[b.i] === 5 ? '🏨' : '🏠'.repeat(st.houses[b.i])) : ''}</small><b>${st.mort[b.i] ? 'hipot.' : this.rentText(b.i, st)}</b></button>`).join('')}</div>`;
      }).join('');
      html = `<div class="wm-card folio" style="--c:${p.color}">
        <div class="fo-top"><span class="fo-av">${avatarHTML(p.name, p.photo)}</span><div><b>${esc(p.name)}</b><small>${p.alive ? (p.jail ? `🔒 em ${esc(BOARD[B.jailPos].name)} · ` : '') + `casa ${esc(BOARD[p.pos].name)}` : '💸 faliu'}</small></div></div>
        <div class="ar-sum" style="--c:${p.color}"><div><b>${money(p.cash)}</b><small>dinheiro</small></div><div><b>${money(p.worth)}</b><small>patrimônio</small></div><div><b>${mine.length}</b><small>imóveis</small></div><div><b>${mine.reduce((a, b) => a + (st.houses[b.i] || 0), 0)}</b><small>construções</small></div></div>
        <div class="ar-list">${groups || '<p class="wc-empty">Nenhum imóvel ainda.</p>'}</div>
        <button class="btn btn-ghost" data-m="close">Fechar</button></div>`;
    } else if (this.modal === 'props') {
      const mineIdx = BOARD.filter(b => st.owner[b.i] === st.you).map(b => b.i);
      const can = st.myTurn;
      const rows = mineIdx.map(i => {
        const b = BOARD[i];
        const full = b.k === 'prop' && GROUP_IDX[b.g].every(k => st.owner[k] === st.you);
        return `<div class="pr-row ${st.mort[i] ? 'mort' : ''}" style="--g:${b.k === 'prop' ? GROUPS[b.g].color : '#5a5f70'}">
          <i class="pr-dot"></i><span class="pr-name"><b>${esc(b.name)}</b><small>${b.k === 'prop' ? `${st.houses[i] === 5 ? '🏨 hotel' : st.houses[i] ? '🏠'.repeat(st.houses[i]) : full ? 'grupo completo' : 'terreno'}` : b.k === 'rail' ? 'transporte' : 'companhia'}${st.mort[i] ? ' · hipotecada' : ''}</small></span>
          ${can ? `<span class="pr-btns">${full && !st.mort[i] && st.houses[i] < 5 ? `<button data-pa="build" data-i="${i}" title="Construir (${money(b.house)})">＋🏠</button>` : ''}${b.k === 'prop' && st.houses[i] ? `<button data-pa="sell" data-i="${i}" title="Vender casa">－🏠</button>` : ''}${st.mort[i] ? `<button data-pa="unmortgage" data-i="${i}">Resgatar</button>` : (!st.houses[i] ? `<button data-pa="mortgage" data-i="${i}">Hipotecar</button>` : '')}${st.stage === 'debt' && !st.auction ? `<button data-pa="auction" data-i="${i}" title="A galera dá lances; o dinheiro vem para você">🔨 Leiloar</button>` : ''}</span>` : ''}
        </div>`;
      }).join('');
      html = `<div class="wm-card props"><b>Meus imóveis</b><small>${st.seats[st.you] ? `Dinheiro: <b>${money(st.seats[st.you].cash)}</b> · Patrimônio: ${money(st.seats[st.you].worth)}` : ''}${can ? '' : ' · gerencie na sua vez'}</small>
        <div class="pr-list">${rows || '<p class="wc-empty">Você ainda não tem imóveis. Caia numa casa livre e compre!</p>'}</div>
        <button class="btn btn-ghost" data-m="close">Fechar</button></div>`;
    } else if (this.modal === 'trade') {
      const T = this.trade;
      const others = st.order.filter(s2 => s2 !== st.you && st.seats[s2] && st.seats[s2].alive);
      if (T.to < 0 && others.length === 1) T.to = others[0];
      const head = T.counter ? `↩️ Contraproposta para ${esc(st.seats[T.to] ? st.seats[T.to].name : '')}` : '🤝 Negociar';
      html = `<div class="wm-card trade2"><div class="t2-head"><b>${head}</b><small>Toque nos imóveis aqui ou no tabuleiro para colocar ou tirar do negócio</small></div>
        ${T.counter ? '' : `<div class="tr-who">${others.map(s2 => `<button class="${T.to === s2 ? 'on' : ''}" data-to="${s2}" style="--c:${st.seats[s2].color}">${avatarHTML(st.seats[s2].name, st.seats[s2].photo)}<span>${esc(st.seats[s2].name)}</span><small>${money(st.seats[s2].cash)}</small></button>`).join('')}</div>`}
        ${T.to >= 0 ? `<div class="t2-cols">${this.tradeCol('give', st.you, T)}${this.tradeCol('get', T.to, T)}</div>${this.tradeSum(T.give, T.cashGive, T.get, T.cashGet, 'Você dá', 'Você recebe')}`
          : '<p class="wc-empty">Escolha com quem negociar.</p>'}
        <div class="wm-row"><button class="btn btn-primary" data-m="${T.counter ? 'counter' : 'offer'}" ${T.to < 0 || (!T.give.length && !T.get.length && !T.cashGive && !T.cashGet) ? 'disabled' : ''}>${T.counter ? 'Enviar contraproposta' : 'Enviar proposta'}</button><button class="btn btn-ghost" data-m="close">Voltar</button></div></div>`;
    } else if (this.modal === 'offer') {
      const o = st.offer;
      if (!o) { this.closeModal(); return; }
      const mineToAnswer = o.to === st.you;
      const from = st.seats[o.from], to = st.seats[o.to];
      const left = Math.round(o.left || 0);
      html = `<div class="wm-card trade2 incoming" style="--c:${from ? from.color : '#888'}">
        <div class="t2-head"><span class="t2-av">${from ? avatarHTML(from.name, from.photo) : ''}</span><div><b>${o.counter ? '↩️ Contraproposta' : '🤝 Proposta'} de ${esc(from ? from.name : '')}</b><small>${mineToAnswer ? 'O jogo espera a sua resposta' : `para ${esc(to ? to.name : '')}`}</small></div></div>
        <div class="t2-timer" data-k="${o.id}"><i style="--t:${left}ms"></i></div>
        ${o.msg ? `<p class="t2-msg">“${esc(o.msg)}”</p>` : ''}
        <div class="t2-cols">${this.offerCol(mineToAnswer ? 'Você recebe' : `${esc(from ? from.name : '')} dá`, o.give, o.cashGive)}${this.offerCol(mineToAnswer ? 'Você dá' : `${esc(to ? to.name : '')} dá`, o.get, o.cashGet)}</div>
        ${mineToAnswer ? this.tradeSum(o.get, o.cashGet, o.give, o.cashGive, 'Você dá', 'Você recebe', st.seats[st.you].cash) : ''}
        <div class="wm-row">${mineToAnswer ? '<button class="btn btn-primary" data-m="accept"><span class="bi">✅ </span>Aceitar</button><button class="btn btn-ghost" data-m="tocounter"><span class="bi">↩️ </span>Contraproposta</button><button class="btn btn-ghost" data-m="decline"><span class="bi">❌ </span>Recusar</button>'
          : o.from === st.you ? '<button class="btn btn-ghost" data-m="withdraw">Retirar proposta</button><button class="btn btn-ghost" data-m="close">Fechar</button>' : '<button class="btn btn-ghost" data-m="close">Fechar</button>'}</div></div>`;
    }
    if (force || m._h !== html) {
      const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.cash : null;
      if (focused && !force) return; // não atrapalha quem está digitando
      const sc = m.querySelector('.ar-list, .pr-list');
      const top = sc ? sc.scrollTop : 0;
      m.innerHTML = html;
      m._h = html;
      const sc2 = m.querySelector('.ar-list, .pr-list');
      if (sc2 && !force) sc2.scrollTop = top;
    }
    m.classList.add('show');
    this.dockTrade();
    const tm = m.querySelector('.t2-timer');
    if (tm && tm._k !== tm.dataset.k) { tm._k = tm.dataset.k; tm.classList.remove('run'); void tm.offsetWidth; tm.classList.add('run'); }
    m.querySelectorAll('[data-cash]').forEach(inp => { inp.oninput = () => { this.trade[inp.dataset.cash] = Math.max(0, Math.floor(Number(inp.value) || 0)); }; });
  }

  renderOfferBar(st) {
    const el = $('#mono-offer');
    if (!el) return;
    const o = st.offer;
    const html = o && st.seats[o.from] && st.seats[o.to] ? `<button class="mo-bar" data-k="${o.id}" style="--c:${st.seats[o.from].color}">🤝 <b>${esc(st.seats[o.from].name)}</b> ➜ <b>${esc(st.seats[o.to].name)}</b><span class="mo-t"><i style="--t:${Math.round(o.left || 0)}ms"></i></span><small>${o.to === st.you ? 'responder' : 'ver'}</small></button>` : '';
    if (el._h !== html) {
      el._h = html; el.innerHTML = html;
      const b = el.querySelector('.mo-bar');
      if (b) { b.onclick = () => this.openModal('offer'); const t = b.querySelector('.mo-t'); void t.offsetWidth; t.classList.add('run'); }
    }
  }
  canTrade() { const st = this.st; const me = st && st.you >= 0 ? st.seats[st.you] : null; return !!(st && st.phase === 'playing' && me && me.inGame && me.alive); }
  valOf(list) { return list.reduce((a, i) => a + (this.st.mort[i] ? BOARD[i].price / 2 : BOARD[i].price), 0); }
  tradeCol(key, seat, T) {
    const st = this.st, sel = T[key], cashKey = key === 'give' ? 'cashGive' : 'cashGet';
    const p = st.seats[seat];
    const ini = T.first || []; // os imóveis que já vieram no negócio aparecem primeiro na lista
    const mine = BOARD.filter(b => st.owner[b.i] === seat).sort((x, y) => ini.includes(y.i) - ini.includes(x.i) || x.i - y.i);
    const blocked = b => b.k === 'prop' && GROUP_IDX[b.g].some(k => st.houses[k] > 0);
    const chips = mine.map(b => `<button class="t2-p ${sel.includes(b.i) ? 'on' : ''} ${blocked(b) ? 'blk' : ''}" data-tp="${key}" data-i="${b.i}" style="--g:${b.k === 'prop' ? GROUPS[b.g].color : '#5a5f70'}" ${blocked(b) ? 'disabled title="Tem casas no grupo"' : ''}>
        <i></i><span>${icoOf(b)} ${esc(short(b.name))}</span><small>${st.mort[b.i] ? 'hipot.' : money(b.price)}</small></button>`).join('');
    return `<div class="t2-col ${key}"><div class="t2-h">${key === 'give' ? 'Você dá' : `${esc(p ? p.name : '')} dá`}<b>${money(this.valOf(sel) + T[cashKey])}</b></div>
      <div class="t2-list">${chips || '<small class="muted">sem imóveis</small>'}</div>
      <div class="t2-cash"><span class="t2-money">💵 ${money(T[cashKey])}</span>${[10, 50, 100, 500].map(v => `<button data-cs="${cashKey}" data-v="${v}">+${v}</button>`).join('')}<button data-cs="${cashKey}" data-v="0" class="z">zerar</button></div>
      <small class="t2-max">tem ${money(p ? p.cash : 0)}</small></div>`;
  }
  offerCol(title, list, cash) {
    const st = this.st;
    const chips = list.map(i => `<span class="t2-p on" style="--g:${BOARD[i].k === 'prop' ? GROUPS[BOARD[i].g].color : '#5a5f70'}"><i></i><span>${icoOf(BOARD[i])} ${esc(short(BOARD[i].name))}</span><small class="${st.mort[i] ? 'hip' : 'pr'}">${st.mort[i] ? 'hipot.' : money(BOARD[i].price)}</small></span>`).join('');
    return `<div class="t2-col"><div class="t2-h">${title}<b>${money(this.valOf(list) + cash)}</b></div><div class="t2-list">${chips}${cash ? `<span class="t2-cashpill">💵 ${money(cash)}</span>` : ''}${!list.length && !cash ? '<small class="muted">nada</small>' : ''}</div></div>`;
  }
  tradeSum(giveL, giveC, getL, getC, a, b, caixa) {
    const g = this.valOf(giveL) + giveC, r = this.valOf(getL) + getC, d = r - g;
    return `<div class="t2-sum"><span>${a} <b>${money(g)}</b></span><span>${b} <b>${money(r)}</b></span><span class="${d >= 0 ? 'good' : 'bad'}">${d >= 0 ? '▲' : '▼'} ${money(Math.abs(d))} <small>(valor de tabela)</small></span>${caixa != null ? `<span class="cx">Seu dinheiro <b>${money(caixa)}</b></span>` : ''}</div>`;
  }

  onModal(e) {
    const m = $('#mono-modal');
    if (e.target === m) { if (this.modal !== 'offer' && this.modal !== 'trade') this.closeBack(); return; }
    const st = this.st;
    const dd = e.target.closest('[data-deed]');
    if (dd) { this.openModal('prop', Number(dd.dataset.deed)); return; }
    const pa = e.target.closest('[data-pa]');
    if (pa) {
      const i = Number(pa.dataset.i);
      if (pa.dataset.pa === 'auction' && !confirm(`Leiloar ${BOARD[i].name}? A galera dá lances e o dinheiro vem para você.`)) return;
      play('click'); this.send(pa.dataset.pa, { i }); return;
    }
    const to = e.target.closest('[data-to]');
    if (to) { const keep = this.trade && this.trade.to < 0 ? this.trade.give : []; this.trade = { to: Number(to.dataset.to), give: keep, get: [], cashGive: 0, cashGet: 0 }; play('click'); this.refreshModal(true); return; }
    const dt = e.target.closest('[data-dtrade]');
    if (dt) { const i = Number(dt.dataset.dtrade), o = st.owner[i]; this.openModal('trade', o === st.you ? { give: [i] } : { to: o, get: [i] }); return; }
    const cs = e.target.closest('[data-cs]');
    if (cs) {
      const T = this.trade, k = cs.dataset.cs, other = k === 'cashGive' ? 'cashGet' : 'cashGive', v = Number(cs.dataset.v);
      if (!v) T[k] = 0;
      else if (T[other] > 0) { const x = Math.min(T[other], v); T[other] -= x; T[k] += v - x; }
      else T[k] += v;
      const cap = k === 'cashGive' ? st.seats[st.you].cash : (st.seats[T.to] ? st.seats[T.to].cash : 0);
      if (T[k] > cap) { T[k] = cap; this.app.toast('Não tem mais dinheiro que isso 💸'); }
      play('chip'); this.refreshModal(true); return;
    }
    const tp = e.target.closest('[data-tp]');
    if (tp) {
      const list = this.trade[tp.dataset.tp], i = Number(tp.dataset.i);
      this.trade[tp.dataset.tp] = list.includes(i) ? list.filter(x => x !== i) : [...list, i];
      play('click');
      this.refreshModal(true);
      return;
    }
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const k = b.dataset.m;
    if (k === 'close') this.closeBack();
    if (k === 'offer') { const T = this.trade; this.send('offer', { to: T.to, give: T.give, get: T.get, cashGive: T.cashGive, cashGet: T.cashGet }).then(r => { if (!r.error) { this.closeModal(); this.app.toast('Proposta enviada 🤝'); } }); }
    if (k === 'accept' || k === 'decline') { this.send(k).then(() => this.closeModal()); }
    if (k === 'withdraw') { this.send('cancel').then(() => this.closeModal()); }
    if (k === 'tocounter') { const o = st.offer; if (!o) return; this.modal = 'trade'; this.trade = { to: o.from, counter: true, give: o.get.slice(), get: o.give.slice(), cashGive: o.cashGet, cashGet: o.cashGive, first: [...o.get, ...o.give] }; play('click'); this.refreshModal(true); return; }
    if (k === 'counter') { const T = this.trade; this.send('counter', { give: T.give, get: T.get, cashGive: T.cashGive, cashGet: T.cashGet }).then(r => { if (!r.error) { this.closeModal(); this.app.toast('Contraproposta enviada ↩️'); } }); }
    void st;
  }

  // ---------- resultado ----------
  showResult(st) {
    const r = st.result;
    if (!r || st.phase !== 'ended') return;
    const w = r.winner >= 0 ? st.seats[r.winner] : null;
    const ov = document.getElementById('overlay');
    const mine = r.winner === st.you;
    ov.innerHTML = `<div class="ov-card ${mine ? 'good' : ''}">
      ${w ? `<div class="ov-winner"><span class="mini-av big">${avatarHTML(w.name, w.photo)}</span></div>` : ''}
      <h3>${w ? `${esc(w.name)} é o Magnata! 🎩` : 'Fim de jogo'}</h3>
      <div class="ov-sub">${esc(r.reason)}</div>
      <ol class="mono-rank">${r.ranking.map(x => `<li class="${x.alive ? '' : 'out'}"><b>${st.seats[x.seat] ? esc(st.seats[x.seat].name) : 'Jogador'}</b><span>${x.alive ? money(x.worth) : 'faliu'}</span></li>`).join('')}</ol>
      <div class="ov-sub">Nova partida em instantes</div></div>`;
    ov.classList.add('show');
    if (mine) { this.app.confetti(); play('win'); } else if (st.you >= 0) play('lose');
  }

  hideResult() { const ov = document.getElementById('overlay'); if (ov) ov.classList.remove('show'); }

  deactivate() {
    this._dk = ''; this._dkH = 0; this._dkCam = null;
    document.getElementById('game-layer').classList.remove('mono-dock', 'mono-sheet', 'mono-answer', 'mono-ask');
    this.closeModal();
  }
}
