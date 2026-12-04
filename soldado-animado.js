// Soldado animado (modelo do dono: soldados.json + SoldadoAnimado.jsx + SoldadoAnimado.css), sem React.
// Cada civilização tem uma folha de sprite em /assets/soldados/<civ>.png com quadros de 128x128.
// A folha tem uma linha por animação (idle, ataque, defesa, dano), na ordem de "linhas".
// Se a imagem não carregar, cai no soldado "procedural": o ícone num círculo com as animações em CSS.

export const SOLDADOS = {
  versao: '1.0',
  tamanho_frame: 128,
  animacoes: { idle: 4, ataque: 6, defesa: 4, dano: 3 },
  linhas: ['idle', 'ataque', 'defesa', 'dano'],
  colunas: 6,
  soldados: {
    Roma: { sheet: '/assets/soldados/roma.png', cor: '#8B0000' },
    'Mongólia': { sheet: '/assets/soldados/mongolia.png', cor: '#8B4513' },
    Egito: { sheet: '/assets/soldados/egito.png', cor: '#FFD700' },
    'Grécia': { sheet: '/assets/soldados/grecia.png', cor: '#2E8B57' },
    China: { sheet: '/assets/soldados/china.png', cor: '#B22222' },
    Vikings: { sheet: '/assets/soldados/vikings.png', cor: '#4682B4' },
    Astecas: { sheet: '/assets/soldados/astecas.png', cor: '#FF8C00' },
    'França': { sheet: '/assets/soldados/franca.png', cor: '#1E90FF' },
    'Japão': { sheet: '/assets/soldados/japao.png', cor: '#B22222' },
    'Pérsia': { sheet: '/assets/soldados/persia.png', cor: '#800080' },
    'Básico': { sheet: '/assets/soldados/basico.png', cor: '#7b8794' }
  }
};
// o soldados.json do dono é a fonte: carrega e sobrepõe os valores acima (que ficam só de reserva)
fetch('/soldados.json').then(r => (r.ok ? r.json() : null)).then(j => {
  if (!j) return;
  if (j.tamanho_frame) SOLDADOS.tamanho_frame = j.tamanho_frame;
  if (j.animacoes) Object.assign(SOLDADOS.animacoes, j.animacoes);
  if (j.soldados) Object.entries(j.soldados).forEach(([k, v]) => { SOLDADOS.soldados[k] = { ...(SOLDADOS.soldados[k] || {}), ...v }; });
}).catch(() => {});
const ICONES = {
  Roma: '🛡️', 'Mongólia': '🏹', Egito: '🏺', 'Grécia': '🏹',
  China: '🎯', Vikings: '🪓', Astecas: '🗡️', 'França': '🔫',
  'Japão': '⚔️', 'Pérsia': '🗡️', 'Básico': '⚔️'
};
// ids das civilizações do jogo → nomes do modelo
const NOME = { roma: 'Roma', mongolia: 'Mongólia', egito: 'Egito', grecia: 'Grécia', china: 'China', vikings: 'Vikings', astecas: 'Astecas', franca: 'França', japao: 'Japão', persia: 'Pérsia', basico: 'Básico' };
const nomeDe = civ => NOME[civ] || civ;

// a folha carregou? (true / false / undefined = ainda testando)
const ok = {};
function testa(nome) {
  if (nome in ok) return;
  ok[nome] = undefined;
  const img = new Image();
  img.onload = () => { ok[nome] = true; };
  img.onerror = () => {
    ok[nome] = false;
    // troca os que já estão na tela pelo procedural
    document.querySelectorAll(`.soldado-sheet[data-civ="${nome}"]`).forEach(el => { el.outerHTML = procedural(nome, el.dataset.estado, el.style.width); });
  };
  img.src = SOLDADOS.soldados[nome].sheet;
}
const tam = t => (typeof t === 'number' ? t + 'px' : t);
function procedural(nome, estado, t) {
  const cfg = SOLDADOS.soldados[nome];
  return `<div class="soldado-procedural soldado-${estado}" data-civ="${nome}" data-estado="${estado}" style="width:${t};height:${t};--cor:${cfg.cor}" title="${nome} - ${estado}"><span class="soldado-icone">${ICONES[nome] || '⚔️'}</span></div>`;
}
function pos(estado, f) {
  const r = Math.max(0, SOLDADOS.linhas.indexOf(estado));
  const C = SOLDADOS.colunas, R = SOLDADOS.linhas.length;
  return `${(f / (C - 1) * 100).toFixed(3)}% ${(r / (R - 1) * 100).toFixed(3)}%`;
}

// HTML do soldado. tamanho: número (px) ou medida CSS ('100%')
export function soldadoHTML(civ, estado = 'idle', tamanho = 128) {
  const nome = nomeDe(civ);
  const cfg = SOLDADOS.soldados[nome];
  if (!cfg) return '';
  testa(nome);
  const t = tam(tamanho);
  if (ok[nome] === false) return procedural(nome, estado, t);
  const C = SOLDADOS.colunas, R = SOLDADOS.linhas.length;
  return `<div class="soldado-sheet soldado-${estado}" data-civ="${nome}" data-estado="${estado}" data-o="${Math.floor(Math.random() * 6)}" title="${nome} - ${estado}"
    style="width:${t};height:${t};background-image:url(${cfg.sheet});background-size:${C * 100}% ${R * 100}%;background-position:${pos(estado, 0)}"></div>`;
}

// troca a animação de um soldado (ou de todos dentro de um elemento); "volta" = ms até voltar ao idle
export function setEstado(el, estado, volta = 0) {
  if (!el) return;
  const list = el.matches && el.matches('.soldado-sheet,.soldado-procedural') ? [el] : [...el.querySelectorAll('.soldado-sheet,.soldado-procedural')];
  list.forEach(s => {
    s.classList.remove('soldado-idle', 'soldado-ataque', 'soldado-defesa', 'soldado-dano');
    s.classList.add('soldado-' + estado);
    s.dataset.estado = estado;
    s.dataset.t0 = String(tick);
    clearTimeout(s._volta);
    if (volta) s._volta = setTimeout(() => setEstado(s, 'idle'), volta);
  });
}

// um relógio só para todos os soldados da tela (120 ms por quadro, como no modelo)
let tick = 0;
setInterval(() => {
  tick++;
  const els = document.getElementsByClassName('soldado-sheet');
  for (let i = 0; i < els.length; i++) {
    const s = els[i];
    const estado = s.dataset.estado || 'idle';
    const n = SOLDADOS.animacoes[estado] || 4;
    // ataque, defesa e dano começam do primeiro quadro quando trocam
    const base = estado === 'idle' ? tick + Number(s.dataset.o || 0) : tick - Number(s.dataset.t0 || 0);
    s.style.backgroundPosition = pos(estado, ((base % n) + n) % n);
  }
}, 120);
