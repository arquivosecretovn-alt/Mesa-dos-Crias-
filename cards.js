// Cartas em DOM com frente e verso (vira em 3D trocando a classe .is-back)
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const RANK = { T: '10', J: 'J', Q: 'Q', K: 'K', A: 'A' };

export function rankLabel(r) { return RANK[r] || r; }

function frontHTML(code) {
  const r = rankLabel(code[0]);
  const s = code[1];
  const sym = SUIT[s];
  const isFace = 'JQK'.includes(code[0]);
  return `<span class="idx tl s-${s}"><b>${r}</b><i>${sym}</i></span>` +
    `<span class="pip s-${s}${isFace ? ' face-letter' : ''}">${isFace ? r : sym}</span>` +
    `<span class="idx br s-${s}"><b>${r}</b><i>${sym}</i></span>`;
}

export function createCard(code = '??', opts = {}) {
  const el = document.createElement('div');
  el.className = 'card is-back' + (opts.small ? ' small' : '');
  el.innerHTML = '<div class="card-inner"><div class="face front"></div><div class="face back"></div></div>';
  el.dataset.code = '??';
  if (code && code !== '??') setCard(el, code, { instant: opts.instant !== false });
  return el;
}

// Define a carta. Se trocar de verso para frente, a transição CSS faz a virada.
export function setCard(el, code, { instant = false } = {}) {
  if (el.dataset.code === code) return false;
  const front = el.querySelector('.front');
  if (code && code !== '??') {
    front.innerHTML = frontHTML(code);
    if (instant) {
      const inner = el.querySelector('.card-inner');
      inner.style.transition = 'none';
      el.classList.remove('is-back');
      inner.offsetWidth; // força o layout
      inner.style.transition = '';
    } else {
      el.classList.remove('is-back');
    }
  } else {
    el.classList.add('is-back');
  }
  el.dataset.code = code || '??';
  return true;
}

export function resetCard(el) {
  const inner = el.querySelector('.card-inner');
  inner.style.transition = 'none';
  el.classList.add('is-back');
  el.classList.remove('dim', 'glow');
  el.dataset.code = '??';
  inner.offsetWidth;
  inner.style.transition = '';
}

// ---------- cartas de UNO (desenho próprio) ----------
const UNO_SYM = { S: '⊘', R: '⇄', D: '+2', F: '+4', W: '' };
const unoLabel = v => (UNO_SYM[v] !== undefined ? UNO_SYM[v] : v);

function unoFront(card) {
  const lab = unoLabel(card.v);
  const wild = card.c === 'w';
  const mid = wild ? (card.v === 'F' ? '<b class="w4">+4</b>' : '<b class="wq"></b>') : `<b>${lab}</b>`;
  return `<div class="uface front u-${card.c}${wild ? ' wild' : ''}">` +
    `<span class="uc tl">${wild ? (card.v === 'F' ? '+4' : '★') : lab}</span>` +
    `<span class="oval">${mid}</span>` +
    `<span class="uc br">${wild ? (card.v === 'F' ? '+4' : '★') : lab}</span></div>`;
}

export function createUnoCard(card, opts = {}) {
  const el = document.createElement('div');
  el.className = 'uno' + (card ? '' : ' is-back') + (opts.small ? ' small' : '');
  el.innerHTML = `<div class="uno-in">${card ? unoFront(card) : '<div class="uface front"></div>'}<div class="uface back"><span class="ulogo">CRIAS</span></div></div>`;
  if (card) { el.dataset.id = card.id; el.dataset.c = card.c; el.dataset.v = card.v; }
  return el;
}

export function setUnoCard(el, card) {
  const inner = el.querySelector('.uno-in');
  inner.querySelector('.front').outerHTML = unoFront(card);
  el.dataset.id = card.id; el.dataset.c = card.c; el.dataset.v = card.v;
  el.classList.remove('is-back');
}
