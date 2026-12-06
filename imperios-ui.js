// Impérios: interface das civilizações e do baralho dentro do Conquista (mão, alvo das cartas,
// escolha secreta da batalha, revelação, construções no mapa e escolha de civilização).
import { cardArt, cardBg, CIV_TINT } from './imperios-art.js';
import { soldadoHTML } from './soldado-animado.js';
import { CARDS } from './imperios-data.js';
import { play } from './sound.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s);
const TIPO = { exercito: '⚔️ Exército', tatica: '📜 Tática', recurso: '🪙 Recurso' };
export const card = id => CARDS[id];

// ---------- carta ----------
export function cardHTML(id, o = {}) {
  const c = CARDS[id];
  if (!c) return '';
  const civ = c.civ === 'basico' ? 'Básica' : (o.civs && o.civs[c.civ] ? o.civs[c.civ].name : c.civ);
  const cost = o.cost != null ? o.cost : c.custo;
  // o texto da carta é o do cartas.json (efeito); a regra no mapa aparece no detalhe da mão
  const role = c.tipo === 'exercito' ? (c.cb && c.cb.def ? '🛡️ só na defesa' : c.cb && c.cb.atk ? '⚔️ melhor atacando' : c.cb && c.cb.defP > 0 ? '🛡️ melhor defendendo' : '⚔️🛡️ ataque e defesa') : '';
  const txt = c.tipo === 'exercito'
    ? `${c.efeito ? `<span>${esc(c.efeito)}</span>` : ''}<span class="ic-rec">Recrutar: +${c.n} exército${c.n > 1 ? 's' : ''}</span><span class="ic-role">${role}</span>`
    : `<span>${esc(c.efeito || c.txt)}</span>${c.when === 'battle' ? '<span class="ic-rec">⚔ na batalha</span>' : c.when === 'both' ? '<span class="ic-rec">na vez ou na batalha</span>' : ''}`;
  return `<div class="ic ${c.tipo} ${o.sel ? 'sel' : ''} ${o.off ? 'off' : ''} ${o.mini ? 'mini' : ''} ${o.back ? 'back' : ''}" ${o.u != null ? `data-u="${o.u}"` : ''} style="--civ:${CIV_TINT[c.civ] || '#7f8c8d'}">
    <div class="ic-in">
      <div class="ic-top"><b>${esc(c.nome)}</b>${c.tipo !== 'recurso' ? `<span class="ic-cost">${cost}🪙</span>` : ''}</div>
      <div class="ic-art">${c.tipo === 'exercito' ? `${cardBg(c, soldierCiv(c, o))}<div class="ic-sold">${soldadoHTML(soldierCiv(c, o), o.sel ? 'ataque' : 'idle', '100%')}</div>` : cardArt(c)}${c.pw != null ? `<span class="ic-pw">⚔ ${o.pw != null ? o.pw : c.pw}</span>` : ''}</div>
      ${o.mini ? '' : `<div class="ic-type">${TIPO[c.tipo]} · ${esc(civ)}</div><div class="ic-txt">${txt}</div>`}
    </div>
    ${o.back ? '<div class="ic-backside"><span>🏛️</span></div>' : ''}
  </div>`;
}
// carta básica mostra o soldado da civilização de quem tem a carta
const soldierCiv = (c, o) => (c.civ === 'basico' ? o.myCiv || 'basico' : c.civ);
export const backHTML = () => '<div class="ic mini back"><div class="ic-backside"><span>🏛️</span></div></div>';

// ---------- faixa dos jogadores ----------
export function seatInfo(st, i) {
  const I = st.imp && st.imp.seats && st.imp.seats[i];
  if (!I) return '';
  const C = st.imp.civs[I.civ];
  return `${C ? C.ico : ''}${I.stance && I.stance !== 'eq' ? ' ' + STANCE[I.stance][0] : ''} · 🪙 ${I.gold} · 🂠 ${I.hand}${st.imp.mode === 'gloria' ? ` · ⭐ ${I.glory}` : ''}`;
}

// ---------- construções no mapa ----------
export function marksHTML(st, T) {
  const I = st.imp;
  if (!I || !I.walls) return '';
  let h = '';
  I.roads.forEach(i => { const t = T[i]; h += `<g class="imk road" transform="translate(${t.x - 13} ${t.y + 9})"><rect x="-4" y="-2.6" width="8" height="5.2" rx="1.2"/><path d="M-3 0 h6" /></g>`; });
  I.walls.forEach(i => { const t = T[i]; h += `<g class="imk wall" transform="translate(${t.x - 14} ${t.y + 1})"><path d="M-6 4 V-2 H-4.5 V-4 H-3 V-2 H-1 V-4 H1 V-2 H3 V-4 H4.5 V-2 H6 V4 Z"/></g>`; });
  I.wonders.forEach(i => { const t = T[i]; h += `<g class="imk wonder" transform="translate(${t.x + 13} ${t.y + 2})"><path d="M-6 4 L0 -6 L6 4 Z"/><path class="sun" d="M0 -6 v-2.5"/></g>`; });
  (I.guards || []).forEach(g => { const t = T[g.t]; if (!t) return; const c = CARDS[g.id];
    h += `<g class="imk guard" transform="translate(${t.x + 12} ${t.y - 11})"><title>🛡️ ${esc(c ? c.nome : 'Guarda')} de guarda aqui</title><path d="M0 -6.5 L5.5 -4.5 V0.5 C5.5 4 3 6 0 7.2 C-3 6 -5.5 4 -5.5 0.5 V-4.5 Z"/><path class="ln" d="M0 -4 V5"/></g>`; });
  return h;
}

// ---------- escolha de civilização ----------
export function civPanel(v, st) {
  let el = $('#imp-civ');
  const show = st.imp && st.phase !== 'playing' && st.you >= 0 && !v.impCivHidden;
  if (!show) { if (el) el.classList.remove('show'); return; }
  if (!el) { $('#war-wrap').insertAdjacentHTML('beforeend', '<div class="imp-civ" id="imp-civ"></div>'); el = $('#imp-civ'); el.onclick = e => onCiv(v, e); }
  const pick = st.imp.pick || {};
  const mine = pick[st.you];
  const by = c => Object.entries(pick).find(([s, x]) => x === c && st.seats[s]);
  const html = `<div class="imp-civ-card"><div class="imp-civ-h"><b>🏛️ Escolha sua civilização</b><small>Quem não escolher recebe uma por sorteio</small><button class="imp-x" data-civx="1">✕</button></div>
    <div class="imp-civ-grid">${Object.entries(st.imp.civs).map(([k, C]) => {
      const o = by(k);
      const taken = o && Number(o[0]) !== st.you;
      return `<button class="imp-civ-t ${mine === k ? 'sel' : ''} ${taken ? 'taken' : ''}" data-civ="${k}" style="--civ:${C.color}">
        <span class="imp-civ-sold">${soldadoHTML(k, mine === k ? 'ataque' : 'idle', 64)}</span><span class="ico">${C.ico}</span><b>${esc(C.name)}</b><i>${esc(C.motto)}</i><small>${esc(C.power)}</small>${taken ? `<em>${esc(st.seats[o[0]].name)}</em>` : ''}</button>`;
    }).join('')}</div></div>`;
  if (el._h !== html) { el.innerHTML = html; el._h = html; }
  el.classList.add('show');
}
function onCiv(v, e) {
  if (e.target.closest('[data-civx]')) { v.impCivHidden = true; civPanel(v, v.st); return; }
  const b = e.target.closest('[data-civ]');
  if (!b || b.classList.contains('taken')) return;
  play('click');
  v.app.emit('table:action', { type: 'civ', c: b.dataset.civ }).then(r => r && r.error && v.app.toast(r.error, true));
}

// ---------- dock ----------
export function dockExtras(v, st) {
  const I = st.imp, me = I && I.me;
  if (!me) return '';
  const ok = st.myTurn && ['reinforce', 'attack', 'fortify'].includes(st.stage);
  const playable = ok && me.hand.some(h => CARDS[h.id].when !== 'battle' && h.cost <= I.seats[st.you].gold);
  return `<button class="btn btn-ghost btn-sm wbtn ${playable ? 'glow' : ''}" data-imp="hand">🃏 ${me.hand.length}</button><span class="wchip imp-gold" title="Ouro">🪙 ${I.seats[st.you].gold}</span>${st.myTurn ? `<span class="wchip" title="Ações nesta vez (recrutar, tática, construir, mover)">⚡ ${me.actions}/${I.rules.actions}</span>` : ''}`;
}
// postura de guerra (escolhe antes de atacar; vale até a sua próxima vez)
const STANCE = { atk: ['⚔️', 'Ofensiva', '+1 no maior dado atacando · −1 defendendo'], eq: ['⚖️', 'Equilibrada', 'sem bônus nem penalidade'], def: ['🛡️', 'Defensiva', 'não ataca · +1 no maior dado de defesa · recrutar rende +1'] };
export function stanceHTML(st) {
  const me = st.imp && st.imp.me;
  if (!me || !st.myTurn) return '';
  if (me.stanceLock) { const S = STANCE[me.stance]; return `<span class="wchip" title="${S[2]}">${S[0]} ${S[1]}</span>`; }
  return `<div class="wseg imp-stance" title="Postura de guerra até a sua próxima vez">${Object.entries(STANCE).map(([k, S]) => `<button data-imp="st-${k}" class="${me.stance === k ? 'sel' : ''}" title="${S[1]}: ${S[2]}">${S[0]}<span> ${S[1]}</span></button>`).join('')}</div>`;
}
export function aimMsg(v) {
  const a = v.impAim, c = CARDS[a.id];
  const what = c.tgt === 'mine' ? 'toque num território seu' : c.tgt === 'enemy' ? 'toque num território de outro jogador' : c.tgt === 'polvora' ? 'toque num inimigo vizinho de uma Muralha sua'
    : a.t < 0 ? 'toque na origem (sua, com 2+)' : c.p.range === 'adj' ? 'agora no destino (vizinho seu)' : c.p.range === 'coast' ? 'agora no destino (costeiro seu)' : 'agora no destino (qualquer território seu)';
  return `<div class="wait-msg go wmsg">🃏 <b>${esc(c.nome)}</b>: ${what}</div><button class="btn btn-ghost btn-sm" data-imp="noaim">Cancelar</button>`;
}
export function onDock(v, k) {
  if (k.startsWith('st-')) { const val = k.slice(3); v.send('stance', { v: val }); play('click'); const S = STANCE[val]; v.app.toast(`${S[0]} Postura ${S[1].toLowerCase()}: ${S[2]}`); return true; }
  if (k === 'hand') { v.openModal('imphand'); return true; }
  if (k === 'noaim') { v.impAim = null; v.paintMarks(); v.renderDock(v.st); return true; }
  return false;
}

// ---------- alvo das cartas ----------
export function aimTargets(v, st, ADJ) {
  const a = v.impAim, c = CARDS[a.id], my = st.you;
  const out = new Set();
  st.own.forEach((o, i) => {
    if (c.tgt === 'mine' && o === my) out.add(i);
    if (c.tgt === 'enemy' && o !== my && o >= 0) out.add(i);
    if (c.tgt === 'polvora' && o !== my && o >= 0 && ADJ[i].some(j => st.own[j] === my && st.imp.walls.includes(j))) out.add(i);
    if (c.tgt === 'move') {
      if (a.t < 0 && o === my && st.arm[i] >= 2) out.add(i);
      if (a.t >= 0 && o === my && i !== a.t && (c.p.range === 'adj' ? ADJ[a.t].includes(i) : c.p.range === 'coast' ? st.imp.coast.includes(i) : true)) out.add(i);
    }
  });
  return out;
}
export function aimTap(v, i, ADJ) {
  const st = v.st, a = v.impAim, c = CARDS[a.id];
  const ok = aimTargets(v, st, ADJ);
  if (!ok.has(i)) { v.app.toast('Esse território não serve para esta carta.', true); return; }
  if (c.tgt === 'move' && a.t < 0) { a.t = i; v.sel = i; play('click'); v.paintMarks(); v.renderDock(st); return; }
  const d = c.tgt === 'move' ? { u: a.u, t: a.t, t2: i } : { u: a.u, t: i };
  v.impAim = null; v.sel = -1;
  v.send('card', d);
  v.paintMarks(); v.renderDock(st);
}

// ---------- mão (janela) ----------
// onde, no mapa, a carta de exército vale mais (Muralha, Maravilha, Estrada nos seus territórios)
function whereHTML(st, c, names) {
  const cb = c.cb || {}, I = st.imp, my = st.you;
  const pick = (list, label, k) => {
    const mine = (list || []).filter(i => st.own[i] === my);
    return mine.length ? `<b>+${k}</b> ${label} em ${mine.slice(0, 6).map(i => esc(names[i])).join(', ')}${mine.length > 6 ? '…' : ''}` : `<b>+${k}</b> ${label}: você ainda não tem nenhuma (construa com a tática)`;
  };
  const out = [];
  if (cb.wallHere) out.push(pick(I.walls, 'com Muralha', cb.wallHere));
  if (cb.wonderHere) out.push(pick(I.wonders, 'com Maravilha', cb.wonderHere));
  if (cb.roadHere) out.push(pick(I.roads, 'com Estrada', cb.roadHere));
  if (cb.def) out.unshift('Só entra quando um território seu é <b>atacado</b>: aparece na escolha da defesa, seja qual for o território.');
  else out.unshift('Fica na mão: entra em qualquer batalha sua, atacando ou defendendo (você escolhe na hora).');
  return `<small class="imp-where">🗺 ${out.join('<br>')}</small>`;
}
export function handModal(v, st) {
  const I = st.imp, me = I.me;
  if (!me) return '<div class="wm-card"><p>Você não está jogando.</p></div>';
  const gold = I.seats[st.you].gold;
  const civ = I.civs[I.seats[st.you].civ];
  const ok = st.myTurn && ['reinforce', 'attack', 'fortify'].includes(st.stage);
  const selU = v.impSel != null && me.hand.some(h => h.u === v.impSel) ? v.impSel : null;
  const sel = selU != null ? me.hand.find(h => h.u === selU) : null;
  const acts = I.rules.actions, used = me.actions;
  let act = '<small class="imp-hint">Toque numa carta para ver o que dá para fazer.</small>';
  if (sel) {
    const c = CARDS[sel.id];
    const isAct = c.tipo !== 'recurso';
    const why = !ok ? (c.when === 'battle' ? 'Use na janela de reação de uma batalha.' : 'Só na sua vez.') : c.when === 'battle' ? 'Esta tática é usada na janela de reação de uma batalha.' : isAct && used >= acts ? `Você já fez as ${acts} ações desta vez.` : sel.cost > gold ? `Faltam ${sel.cost - gold}🪙.` : '';
    act = `<button class="btn btn-primary btn-sm" data-ip="play" ${why ? 'disabled' : ''}>${c.tipo === 'exercito' ? `Recrutar +${c.n}` : c.tipo === 'recurso' ? 'Usar' : 'Jogar'}${c.tipo !== 'recurso' ? ` · ${sel.cost}🪙` : ''}</button>`
      + (c.cb && c.cb.alt && ok && used < acts && gold >= 1 ? '<button class="btn btn-ghost btn-sm" data-ip="alt">📜 Como tática · 1🪙</button>' : '')
      + (civ && I.seats[st.you].civ === 'astecas' && c.tipo === 'exercito' && ok && !me.sacUsed ? '<button class="btn btn-ghost btn-sm" data-ip="sac">🌞 Sacrificar · +2🪙</button>' : '')
      + (ok ? '<button class="btn btn-ghost btn-sm" data-ip="toss">🗑 Descartar</button>' : '')
      + (why ? `<small class="imp-hint">${esc(why)}</small>` : '')
      + `<small class="imp-map">🗺 No mapa: ${esc(c.tipo === 'exercito' ? `recruta +${c.n} exército${c.n > 1 ? 's' : ''} num território seu; na batalha, poder ${c.pw}${c.txt ? ' · ' + c.txt : ''}` : c.txt)}</small>`
      + (c.tipo === 'exercito' ? whereHTML(st, c, v.terrNames ? v.terrNames() : []) : '');
  }
  const shop = (I.shop || []).map((m, k) => `<div class="imp-shop-i">${cardHTML(m.id, { mini: true, cost: m.cost, myCiv: I.seats[st.you].civ })}<button class="btn btn-ghost btn-sm" data-buy="${k}" ${!ok || me.bought || m.cost > gold ? 'disabled' : ''}>${m.cost}🪙</button></div>`).join('');
  const order = { recurso: 0, exercito: 1, tatica: 2 };
  const hand = me.hand.slice().sort((a, b) => order[CARDS[a.id].tipo] - order[CARDS[b.id].tipo] || CARDS[a.id].custo - CARDS[b.id].custo);
  return `<div class="wm-card imp-hand-m">
    <div class="imp-hand-h"><b>${civ ? civ.ico + ' ' + esc(civ.name) : '🃏 Sua mão'}</b><span class="wchip" title="Ações nesta vez">⚡ ${used}/${acts}</span><span class="wchip">🪙 ${gold}</span><span class="wchip" title="Baralho / descarte">🂠 ${me.deck} · ♻ ${me.disc}</span><button class="imp-x" data-ip="close">✕</button></div>
    ${civ ? `<p class="imp-civ-pw"><b>${esc(civ.motto)}:</b> ${esc(civ.power)}</p>` : ''}
    ${hand.length ? [
      ['▶ Para usar na sua vez', h => CARDS[h.id].tipo !== 'exercito' && CARDS[h.id].when !== 'battle'],
      ['⚔️🛡️ Exércitos · recrute agora ou guarde para atacar/defender', h => CARDS[h.id].tipo === 'exercito'],
      ['⚡ Táticas de batalha · usadas na janela de reação', h => CARDS[h.id].tipo !== 'exercito' && CARDS[h.id].when === 'battle']
    ].map(([t, f]) => { const hs = hand.filter(f); return hs.length ? `<div class="imp-hgrp"><small>${t} (${hs.length})</small><div class="imp-hand">${hs.map(h => cardHTML(h.id, { u: h.u, cost: h.cost, sel: h.u === selU, off: (CARDS[h.id].when === 'battle') || h.cost > gold, civs: I.civs, myCiv: I.seats[st.you].civ })).join('')}</div></div>` : ''; }).join('') : '<p class="wc-empty">Sua mão está vazia.</p>'}
    <div class="imp-hand-act">${act}</div>
    <div class="imp-shop"><div class="imp-shop-h"><b>🛒 Mercado</b><small>${me.bought ? `você já comprou ${I.maxBuys || 2} nesta vez` : `até ${I.maxBuys || 2} compras por vez (${me.buys || 0}/${I.maxBuys || 2}) · as 5 cartas trocam a cada vez`} · ${I.market} no baralho comum</small></div><div class="imp-shop-row">${shop}</div></div>
  </div>`;
}
export function onHandModal(v, e) {
  const st = v.st, I = st.imp;
  const b = e.target.closest('[data-ip]');
  if (b) {
    const k = b.dataset.ip;
    if (k === 'close') { v.closeModal(); return true; }
    const sel = I.me.hand.find(h => h.u === v.impSel);
    if (!sel) return true;
    const c = CARDS[sel.id];
    if (k === 'sac') { v.send('sac', { u: sel.u }); v.impSel = null; return true; }
    if (k === 'toss') { v.send('toss', { u: sel.u }); v.impSel = null; play('click'); return true; }
    if (k === 'alt') { v.send('card', { u: sel.u, alt: true }); v.impSel = null; play('click'); return true; }
    if (k === 'play') {
      if (c.tgt) { v.impAim = { u: sel.u, id: sel.id, t: -1 }; v.closeModal(); v.paintMarks(); v.renderDock(st); play('click'); }
      else { v.send('card', { u: sel.u }); v.impSel = null; play('click'); }
      return true;
    }
  }
  const bb = e.target.closest('[data-buy]');
  if (bb) { v.send('buy', { k: Number(bb.dataset.buy) }); play('pop'); return true; }
  const cd = e.target.closest('.ic[data-u]');
  if (cd) { v.impSel = Number(cd.dataset.u) === v.impSel ? null : Number(cd.dataset.u); play('click'); v.refreshModal(true); return true; }
  return false;
}

// ---------- batalha: escolha secreta ----------
export function pickPanel(v) {
  const el = $('#imp-pick');
  const st = v.st, b = v.bv;
  if (!el || !b) return;
  const live = st.imp && st.imp.bt && st.bt && st.bt.id === b.id ? st.imp.bt : null;
  if (!live || live.step === 'roll' || b.step === 'roll') { el.classList.remove('show'); return; }
  el.classList.add('show');
  const side = live.side, step = live.step;
  const who = k => { const s = k === 'a' ? b.seat : b.def; const p = s >= 0 ? st.seats[s] : null; return p ? p.name : 'Neutro'; };
  const done = k => (step === 'pick' ? live.picked[k] : step === 'react' ? live.reacted[k] : !live.adjust.includes(k));
  const status = k => `${done(k) ? '<span class="ok">✓ pronto</span>' : `<span class="wait">${step === 'react' ? 'pensando em táticas' : step === 'adjust' ? 'ajustando' : 'escolhendo'}<i class="dots"><b></b><b></b><b></b></i></span>`} ${'🂠'.repeat(live.picked[k] ? live.n[k] : 0)}`;
  const STEP = { pick: '1. Escolha secreta', react: '2. Janela de reação', adjust: '3. Emboscada' };
  let mine = '';
  const I = st.imp, me = I.me;
  const n = (side === 'a' ? b.ad : b.dd) - (side === 'd' && live.guard ? 1 : 0);
  if (side && me) {
    const myCiv = I.seats[st.you] && I.seats[st.you].civ;
    const weak = side === 'd' && I.seats[st.you] && I.seats[st.you].weak;
    v.impPick = v.impPick && v.impPick.id === b.id && v.impPick.step === step ? v.impPick : { id: b.id, step, cards: step === 'adjust' ? (live.mine ? live.mine.cards.map(c => c.u) : []) : [], tacs: [], loot: false };
    const P = v.impPick;
    if (step === 'pick' && !live.picked[side]) {
      const arms = me.hand.filter(h => CARDS[h.id].tipo === 'exercito' && !(side === 'a' && CARDS[h.id].cb.def) && !weak).sort((x, y) => CARDS[y.id].pw - CARDS[x.id].pw);
      P.cards = P.cards.filter(u => arms.some(h => h.u === u));
      const gId = side === 'd' && live.guard ? live.guard : null;
      mine = `<div class="imp-pk-h"><b>Escolha em segredo</b><small>${weak ? 'Fúria Nórdica: sem cartas na defesa nesta rodada.' : gId ? (n > 0 ? `🛡️ ${esc(CARDS[gId].nome)} já está de guarda aqui e entra sozinha. Você pode somar até ${n} carta${n > 1 ? 's' : ''}.` : `🛡️ ${esc(CARDS[gId].nome)} já está de guarda aqui e ocupa o seu dado.`) : `1 a ${n} carta${n > 1 ? 's' : ''} de exército (uma por dado). O poder soma no dado.${side === 'd' && arms.some(h => CARDS[h.id].cb.def) ? ' Carta 🛡️ "só na defesa" que sobreviver fica de guarda neste território.' : ''}`}</small></div>
        ${gId ? `<div class="imp-pk-row mine guard">${cardHTML(gId, { mini: true, myCiv })}</div>` : ''}
        <div class="imp-pk-row">${arms.length ? arms.map(h => cardHTML(h.id, { u: h.u, sel: P.cards.includes(h.u), myCiv, civs: I.civs })).join('') : '<small class="imp-hint">Sem cartas de exército: seus exércitos lutam só com os dados.</small>'}</div>
        <div class="imp-pk-go">${side === 'a' ? `<div class="imp-pk-loot"><small>Se vencer:</small><button class="${P.loot ? '' : 'on'}" data-pk="keep">🃏 Manter as cartas</button><button class="${P.loot ? 'on' : ''}" data-pk="loot">💰 Saquear 1🪙</button></div>` : ''}<button class="btn btn-primary" data-pk="go" ${arms.length && !P.cards.length && !gId && n > 0 ? 'disabled' : ''}>✓ Pronto${P.cards.length ? ` (${P.cards.length})` : ''}</button></div>`;
    } else if (step === 'react' && !live.reacted[side]) {
      const gold = I.seats[st.you].gold;
      const tacs = weak ? [] : me.hand.filter(h => (CARDS[h.id].when === 'battle' || CARDS[h.id].when === 'both') && !(CARDS[h.id].p.defOnly && side !== 'd'));
      P.tacs = P.tacs.filter(u => tacs.some(h => h.u === u));
      const spend = P.tacs.reduce((a, u) => { const h = me.hand.find(x => x.u === u); return a + h.cost + (CARDS[h.id].fx === 'cancel' ? 1 : 0); }, 0);
      const opp = side === 'a' ? 'd' : 'a';
      mine = `<div class="imp-pk-h"><b>Táticas antes da revelação?</b><small>O oponente escolheu ${live.n[opp]} carta${live.n[opp] === 1 ? '' : 's'}. Até 2 táticas${spend ? ` · gasta ${spend}🪙 de ${gold}` : ''}.</small></div>
        ${live.mine && live.mine.cards.length ? `<div class="imp-pk-row mine">${live.mine.cards.map(c => cardHTML(c.id, { mini: true, myCiv })).join('')}</div>` : ''}
        <div class="imp-pk-row tac">${tacs.length ? tacs.map(h => cardHTML(h.id, { u: h.u, sel: P.tacs.includes(h.u), cost: h.cost, off: h.cost > gold, civs: I.civs })).join('') : '<small class="imp-hint">Nenhuma tática de batalha na mão.</small>'}</div>
        <div class="imp-pk-go"><button class="btn btn-primary" data-pk="go" ${spend > gold ? 'disabled' : ''}>${P.tacs.length ? `✓ Usar ${P.tacs.length} tática${P.tacs.length > 1 ? 's' : ''}` : '✓ Sem táticas'}</button></div>`;
    } else if (step === 'adjust' && live.adjust.includes(side)) {
      const pool = [...(live.mine ? live.mine.cards.filter(c => !(side === 'd' && live.guard && c.id === live.guard && c === live.mine.cards[0])) : []), ...me.hand.filter(h => CARDS[h.id].tipo === 'exercito' && !(side === 'a' && CARDS[h.id].cb.def)).map(h => ({ u: h.u, id: h.id }))];
      mine = `<div class="imp-pk-h"><b>🌿 Emboscada: as cartas do oponente</b><small>Troque as suas se quiser (até ${n}).</small></div>
        <div class="imp-pk-row opp">${(live.oppCards || []).map(id => cardHTML(id, { mini: true, myCiv: I.seats[side === 'a' ? b.def : b.seat] ? I.seats[side === 'a' ? b.def : b.seat].civ : null })).join('') || '<small class="imp-hint">sem cartas</small>'}</div>
        <div class="imp-pk-row">${pool.map(h => cardHTML(h.id, { u: h.u, sel: P.cards.includes(h.u), myCiv, civs: I.civs })).join('')}</div>
        <div class="imp-pk-go"><button class="btn btn-primary" data-pk="go" ${pool.length && !P.cards.length ? 'disabled' : ''}>✓ Revelar</button></div>`;
    } else mine = `<div class="imp-pk-h"><b>✓ Feito</b><small>esperando o oponente…</small></div>`;
  }
  const html = `<div class="imp-pk-step">${STEP[step] || ''}</div><div class="imp-pk-st"><span style="--c:${v.color(b.seat)}">⚔️ ${esc(who('a'))} ${status('a')}</span><span style="--c:${v.color(b.def)}">🛡️ ${esc(who('d'))} ${status('d')}</span></div>${mine}`;
  if (el._h !== html) { el.innerHTML = html; el._h = html; }
  el.onclick = e => {
    const P = v.impPick;
    if (!P) return;
    const k = e.target.closest('[data-pk]');
    if (k) {
      const a = k.dataset.pk;
      if (a === 'keep' || a === 'loot') { P.loot = a === 'loot'; play('click'); el._h = null; pickPanel(v); return; }
      if (a === 'go') {
        if (P.sentAt && Date.now() - P.sentAt < 1500) return; // evita clique duplo
        P.sentAt = Date.now();
        if (step === 'pick') v.send('bpick', { cards: P.cards, loot: P.loot });
        else if (step === 'react') v.send('breact', { tacs: P.tacs });
        else v.send('badjust', { cards: P.cards });
        play('pop');
      }
      return;
    }
    const cd = e.target.closest('.ic[data-u]');
    if (!cd || cd.classList.contains('off')) return;
    const u = Number(cd.dataset.u);
    const isTac = step === 'react';
    const list = isTac ? P.tacs : P.cards;
    const max = isTac ? 2 : n;
    if (list.includes(u)) list.splice(list.indexOf(u), 1);
    else { if (list.length >= max) list.shift(); list.push(u); }
    play('click');
    el._h = null;
    pickPanel(v);
  };
}

// ---------- batalha: revelação ----------
export function revealHTML(rev, side, civ) {
  if (!rev || !rev.cards) return '';
  const ids = rev.cards[side] || [], tacs = (rev.tacs && rev.tacs[side]) || [];
  const bon = (rev.bonus && rev.bonus[side]) || [];
  const sorted = ids.slice().sort((x, y) => CARDS[y].pw - CARDS[x].pw);
  return `<div class="imp-rev">${sorted.map((id, k) => cardHTML(id, { mini: true, pw: bon[k], myCiv: civ })).join('')}${tacs.map(id => `<span class="imp-tac" title="${esc(CARDS[id].txt)}">📜 ${esc(CARDS[id].nome)}</span>`).join('')}${!ids.length && !tacs.length ? '<small class="imp-hint">sem cartas</small>' : ''}</div>`;
}
// soldado de cada lado na batalha
export function battleSoldier(st, seat, estado) {
  const I = st.imp && st.imp.seats && st.imp.seats[seat];
  return `<div class="imp-sold">${soldadoHTML(I ? I.civ : 'basico', estado || 'idle', 60)}</div>`;
}
export function slotBonus(rev, side, j) {
  if (!rev || !rev.bonus) return 0;
  const bon = rev.bonus[side] || [];
  return (bon[j] || 0) + (j === 0 ? (side === 'a' ? rev.bonus.ta : rev.bonus.td) || 0 : 0);
}
