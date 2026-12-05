// Xadrez em 2D para a análise da partida e o problema do dia.
// Tabuleiro leve (DOM + SVG), sem 3D: abre por cima de tudo, no lobby ou na mesa.
import { play } from './sound.js';

const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const FILES = 'abcdefgh';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CLS = {
  melhor: { t: 'Melhor lance', s: '★', c: '#5fd38a' },
  boa: { t: 'Boa', s: '', c: '#9fb3c8' },
  imprecisao: { t: 'Imprecisão', s: '?!', c: '#f2c14e' },
  erro: { t: 'Erro', s: '?', c: '#ff9a3c' },
  capivarada: { t: 'Capivarada', s: '??', c: '#ff5a5a' }
};

function parseFen(fen) {
  const out = {};
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      out[FILES[f] + (8 - r)] = { type: ch.toLowerCase(), color: ch === ch.toLowerCase() ? 'b' : 'w' };
      f++;
    }
  });
  return out;
}

// ---------------------------------------------------------------- tabuleiro 2D
class Board2D {
  constructor(el, theme) {
    this.el = el;
    this.theme = theme || { light: '#dcbc8c', dark: '#8a5730', frame: '#3e2410' };
    this.flip = false;
    this.onSquare = null;
    el.classList.add('cb2');
    el.style.setProperty('--l', this.theme.light);
    el.style.setProperty('--d', this.theme.dark);
    el.style.setProperty('--f', this.theme.frame);
    el.onclick = e => { const s = e.target.closest('[data-sq]'); if (s && this.onSquare) this.onSquare(s.dataset.sq); };
  }

  xy(sq) { let f = FILES.indexOf(sq[0]), r = 8 - Number(sq[1]); if (this.flip) { f = 7 - f; r = 7 - r; } return [f, r]; }

  draw(fen, o = {}) {
    const pos = parseFen(fen);
    let h = '';
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const ff = this.flip ? 7 - f : f;
      const sq = FILES[ff] + (this.flip ? r + 1 : 8 - r);
      const p = pos[sq];
      const cls = ['c2q', (ff + Number(sq[1])) % 2 ? 'c2d' : 'c2l'];
      if (o.last && (o.last.from === sq || o.last.to === sq)) cls.push('c2last');
      if (o.sel === sq) cls.push('c2sel');
      if (o.hint === sq) cls.push('c2hint');
      if (o.bad === sq) cls.push('c2bad');
      const coordF = r === 7 ? `<i class="c2f">${FILES[ff]}</i>` : '', coordR = f === 0 ? `<i class="c2r">${sq[1]}</i>` : '';
      h += `<div class="${cls.join(' ')}" data-sq="${sq}">${coordF}${coordR}${p ? `<span class="c2p ${p.color}">${GLYPH[p.type]}</span>` : ''}</div>`;
    }
    let arrows = '';
    (o.arrows || []).forEach(a => {
      const [x1, y1] = this.xy(a.from), [x2, y2] = this.xy(a.to);
      const ax = x1 + 0.5, ay = y1 + 0.5, bx = x2 + 0.5, by = y2 + 0.5;
      const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
      const ex = bx - ux * 0.32, ey = by - uy * 0.32;
      arrows += `<line x1="${ax}" y1="${ay}" x2="${ex}" y2="${ey}" stroke="${a.c}" stroke-width=".17" stroke-linecap="round" opacity=".85"/>
        <polygon points="${bx},${by} ${ex - uy * 0.26},${ey + ux * 0.26} ${ex + uy * 0.26},${ey - ux * 0.26}" fill="${a.c}" opacity=".9"/>`;
    });
    this.el.innerHTML = h + `<svg class="cb2-arrows" viewBox="0 0 8 8">${arrows}</svg>`;
  }
}

function modal(cls, html) {
  document.querySelectorAll('.cz-modal').forEach(m => m.remove());
  const m = document.createElement('div');
  m.className = 'cz-modal ' + cls;
  m.innerHTML = `<div class="cz-card">${html}</div>`;
  document.body.appendChild(m);
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-cz=close]')) close(); });
  const key = e => { if (e.key === 'Escape') close(); if (m.onKey) m.onKey(e); };
  function close() { m.remove(); document.removeEventListener('keydown', key); }
  document.addEventListener('keydown', key);
  return m;
}

// ---------------------------------------------------------------- análise da partida
export function openAnalysis(an, opts = {}) {
  if (!an || an.status !== 'done') return;
  const P = an.plies, names = an.names || { w: 'Brancas', b: 'Pretas' };
  const m = modal('cz-an', `
    <div class="cz-head"><b>📊 Análise da partida</b><button class="cz-x" data-cz="close">✕</button></div>
    <div class="cz-acc">${['w', 'b'].map(c => `<div class="cz-side ${c}"><span class="dot ${c}"></span><b>${esc(names[c])}</b><em>${an.acc[c]}%</em><small>precisão</small>
      <span class="cz-cnt">${['imprecisao', 'erro', 'capivarada'].map(k => `<i style="--c:${CLS[k].c}" title="${CLS[k].t}">${CLS[k].s} ${an.counts[c][k]}</i>`).join('')}<i style="--c:${CLS.melhor.c}" title="Melhores lances">★ ${an.counts[c].melhor}</i></span></div>`).join('')}</div>
    <div class="cz-body">
      <div class="cz-left"><div class="cz-evbar"><i></i></div><div class="cz-board"></div></div>
      <div class="cz-right">
        <svg class="cz-graph" viewBox="0 0 300 80" preserveAspectRatio="none"></svg>
        <div class="cz-note"></div>
        <div class="cz-nav"><button data-n="first">⏮</button><button data-n="prev">◀</button><button data-n="next">▶</button><button data-n="last">⏭</button><button data-n="flip" title="Virar">🔄</button></div>
        <div class="cz-list"></div>
      </div>
    </div>
    <small class="cz-foot">Análise do bot da casa (profundidade curta): serve de guia, não é sentença.${an.cut ? ' Só os primeiros 80 lances foram analisados.' : ''}</small>`);
  const board = new Board2D(m.querySelector('.cz-board'), opts.theme);
  board.flip = opts.color === 'b';
  let k = -1; // -1 = posição inicial
  // gráfico da vantagem
  const E = [an.e0, ...P.map(p => p.e)].map(e => Math.max(-1000, Math.min(1000, e)));
  const X = i => (i / Math.max(1, E.length - 1)) * 300, Y = e => 40 - (e / 1000) * 38;
  const area = `M0 40 ${E.map((e, i) => `L${X(i).toFixed(1)} ${Y(e).toFixed(1)}`).join(' ')} L300 40Z`;
  const g = m.querySelector('.cz-graph');
  const dots = P.map((p, i) => (['erro', 'capivarada'].includes(p.cls) ? `<circle cx="${X(i + 1).toFixed(1)}" cy="${Y(E[i + 1]).toFixed(1)}" r="2.6" fill="${CLS[p.cls].c}"/>` : '')).join('');
  g.innerHTML = `<rect width="300" height="80" fill="#2a2d3a"/><path d="${area}" fill="#f2f2f2" opacity=".9"/><line x1="0" y1="40" x2="300" y2="40" stroke="#888" stroke-width=".5"/>${dots}<line class="cz-cur" x1="0" y1="0" x2="0" y2="80" stroke="#f6c453" stroke-width="1.4"/>`;
  g.onclick = e => { const r = g.getBoundingClientRect(); go(Math.round(((e.clientX - r.left) / r.width) * (E.length - 1)) - 1); };
  // lista de lances
  const list = m.querySelector('.cz-list');
  let lh = '';
  for (let i = 0; i < P.length; i += 2) {
    const cell = j => (P[j] ? `<button data-k="${j}" class="mv c-${P[j].cls}" style="--c:${CLS[P[j].cls].c}">${esc(P[j].san)}<sup>${CLS[P[j].cls].s}</sup></button>` : '<span></span>');
    lh += `<div class="row"><i>${i / 2 + 1}.</i>${cell(i)}${cell(i + 1)}</div>`;
  }
  list.innerHTML = lh;
  list.onclick = e => { const b = e.target.closest('[data-k]'); if (b) go(Number(b.dataset.k)); };
  m.querySelector('.cz-nav').onclick = e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    const n = b.dataset.n;
    if (n === 'flip') { board.flip = !board.flip; return go(k); }
    go({ first: -1, prev: k - 1, next: k + 1, last: P.length - 1 }[n]);
  };
  m.onKey = e => { if (e.key === 'ArrowLeft') go(k - 1); if (e.key === 'ArrowRight') go(k + 1); };
  function go(i) {
    k = Math.max(-1, Math.min(P.length - 1, i));
    const p = P[k], fen = k < 0 ? an.startFen : p.fen;
    // seta verde = o melhor lance que havia na posição anterior; seta da cor do erro = o que foi jogado
    const arrows = [];
    if (p && p.best) arrows.push({ from: p.best.from, to: p.best.to, c: '#3fcf7a' });
    board.draw(fen, { last: p, arrows });
    const e = E[k + 1];
    m.querySelector('.cz-evbar i').style.height = (50 + Math.max(-48, Math.min(48, (e / 1000) * 48))) + '%';
    m.querySelector('.cz-cur').setAttribute('x1', X(k + 1)); m.querySelector('.cz-cur').setAttribute('x2', X(k + 1));
    const ev = Math.abs(e) >= 2000 ? (e > 0 ? 'Mate para as brancas' : 'Mate para as pretas') : `${e >= 0 ? '+' : '−'}${(Math.abs(e) / 100).toFixed(1)}`;
    m.querySelector('.cz-note').innerHTML = k < 0 ? `<b>Posição inicial</b><small>Use ◀ ▶ ou toque nos lances</small>`
      : `<b style="color:${CLS[p.cls].c}">${Math.floor(k / 2) + 1}${p.color === 'w' ? '.' : '…'} ${esc(p.san)} · ${CLS[p.cls].t}</b><small>${p.best ? `Melhor era <b>${esc(p.best.san)}</b> (seta verde)` : p.cls === 'melhor' ? 'O lance que o bot também jogaria' : 'Lance que mantém a posição'} · avaliação ${ev}</small>`;
    list.querySelectorAll('.mv').forEach(b => b.classList.toggle('on', Number(b.dataset.k) === k));
    const on = list.querySelector('.mv.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    play('chip');
  }
  // abre no primeiro erro grave de quem pediu (ou no começo)
  const firstBad = P.findIndex(p => ['erro', 'capivarada'].includes(p.cls) && (!opts.color || p.color === opts.color));
  go(firstBad >= 0 ? firstBad : -1);
}

// ---------------------------------------------------------------- problema do dia
const KIND = { m1: 'Mate em 1', m2: 'Mate em 2' };
const PKEY = 'mdc_puzzle';
const loadP = () => { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch { return {}; } };
const saveP = v => { try { localStorage.setItem(PKEY, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
export function dayNumber(d = new Date()) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86400000); }
export function puzzleState() { const s = loadP(); return { solvedToday: s.day === dayNumber() && s.solved, streak: s.streak || 0 }; }

export async function openPuzzle(opts = {}) {
  const { PUZZLES } = await import('./chess-puzzles.js');
  const today = dayNumber();
  let idx = opts.index != null ? opts.index : ((today % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
  const daily = opts.index == null;
  const pz = PUZZLES[idx];
  const side = pz.fen.split(' ')[1];
  const st0 = loadP();
  const m = modal('cz-pz', `
    <div class="cz-head"><b>🧩 ${daily ? 'Problema do dia' : 'Problema extra'} · ${KIND[pz.kind] || 'Tática'}</b><button class="cz-x" data-cz="close">✕</button></div>
    <div class="cz-pzinfo"><span class="dot ${side}"></span><b>${side === 'w' ? 'Brancas' : 'Pretas'} jogam e dão ${pz.kind === 'm1' ? 'mate em 1 lance' : 'mate em 2 lances'}</b>
      <small>${daily ? `Nº ${today + 1} · 🔥 sequência: <b class="cz-streak">${st0.streak || 0} dia${(st0.streak || 0) === 1 ? '' : 's'}</b>` : `Problema ${idx + 1} de ${PUZZLES.length}`}</small></div>
    <div class="cz-board cz-pzboard"></div>
    <div class="cz-msg">Toque na peça e depois na casa de destino.</div>
    <div class="cz-btns"><button class="btn btn-ghost btn-sm" data-p="hint">💡 Dica</button><button class="btn btn-ghost btn-sm" data-p="sol">👀 Ver solução</button><button class="btn btn-primary btn-sm" data-p="next" style="display:none">🔀 Outro problema</button></div>`);
  const board = new Board2D(m.querySelector('.cz-board'), opts.theme);
  board.flip = side === 'b';
  let fen = pz.fen, step = 0, sel = null, last = null, done = false, tries = 0, used = false;
  const msg = (t, cls = '') => { const el = m.querySelector('.cz-msg'); el.className = 'cz-msg ' + cls; el.innerHTML = t; };
  const draw = (o = {}) => board.draw(fen, { last, sel, ...o });
  const pos = () => parseFen(fen);
  draw();
  board.onSquare = sq => {
    if (done) return;
    const p = pos()[sq];
    if (!sel) { if (p && p.color === side) { sel = sq; play('click'); draw(); } return; }
    if (p && p.color === side) { sel = sq === sel ? null : sq; draw(); return; }
    const mv = sel + sq, S = pz.steps[step];
    sel = null;
    if (!S.accept.includes(mv)) {
      tries++;
      play('lose');
      msg(tries >= 3 ? 'Não é esse. Que tal usar a 💡 dica?' : 'Não é esse lance. Tente de novo!', 'bad');
      draw({ bad: sq });
      return;
    }
    // aceitou: mostra o lance (a casa final pode ser outro mate aceito: usa o lance escolhido se for o da solução)
    const playMv = S.play.from + S.play.to === mv ? S.play : { ...S.play, from: mv.slice(0, 2), to: mv.slice(2, 4) };
    fen = playMv === S.play ? S.play.fen : applySimple(fen, playMv);
    last = playMv;
    play('chip');
    draw();
    if (S.reply) {
      msg('Boa! Agora o adversário responde…', 'good');
      setTimeout(() => { fen = S.reply.fen; last = S.reply; play('chip'); step++; draw(); msg('Sua vez: dê o mate!', ''); }, 700);
      return;
    }
    finish(true);
  };
  function finish(ok) {
    done = true;
    m.querySelector('[data-p=next]').style.display = '';
    m.querySelector('[data-p=sol]').style.display = 'none'; m.querySelector('[data-p=hint]').style.display = 'none';
    if (!ok) return;
    play('win');
    let extra = '';
    if (daily) {
      const s = loadP();
      if (s.day !== today || !s.solved) {
        const streak = s.day === today - 1 && s.solved ? (s.streak || 0) + 1 : (s.day === today ? s.streak || 1 : 1);
        saveP({ day: today, solved: !used, streak: used ? 0 : streak });
        if (!used) { extra = ` 🔥 Sequência de ${streak} dia${streak > 1 ? 's' : ''}!`; const el = m.querySelector('.cz-streak'); if (el) el.textContent = `${streak} dia${streak > 1 ? 's' : ''}`; }
        if (opts.onSolved && !used) opts.onSolved(streak);
      }
    }
    msg(`♚ Xeque-mate! ${used ? 'Resolvido com ajuda.' : tries ? `Resolvido em ${tries + 1} tentativas.` : 'De primeira!'}${extra}`, 'good');
  }
  m.querySelector('.cz-btns').onclick = e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p === 'hint') { used = true; const S = pz.steps[step]; draw({ hint: S.play.from }); msg('A peça que joga está marcada. (Com dica não conta na sequência.)'); }
    if (b.dataset.p === 'sol') {
      used = true;
      const S = pz.steps[step];
      draw({ arrows: [{ from: S.play.from, to: S.play.to, c: '#3fcf7a' }] });
      msg(`Solução: <b>${esc(pz.steps.map(x => x.play.san + (x.reply ? ' ' + x.reply.san : '')).join(' '))}</b>`);
    }
    if (b.dataset.p === 'next') { let n; do { n = Math.floor(Math.random() * PUZZLES.length); } while (n === idx && PUZZLES.length > 1); openPuzzle({ ...opts, index: n }); }
  };
}

// lance simples (sem roque/en passant): só usado quando o jogador acha outro mate válido no último lance
function applySimple(fen, mv) {
  const pos = parseFen(fen);
  pos[mv.to] = pos[mv.from]; delete pos[mv.from];
  if (pos[mv.to] && pos[mv.to].type === 'p' && /[18]/.test(mv.to[1])) pos[mv.to] = { ...pos[mv.to], type: 'q' };
  let rows = [];
  for (let r = 8; r >= 1; r--) {
    let row = '', n = 0;
    for (const f of FILES) { const p = pos[f + r]; if (!p) { n++; continue; } if (n) { row += n; n = 0; } row += p.color === 'w' ? p.type.toUpperCase() : p.type; }
    if (n) row += n;
    rows.push(row);
  }
  const parts = fen.split(' ');
  return [rows.join('/'), parts[1] === 'w' ? 'b' : 'w', '-', '-', '0', '1'].join(' ');
}
