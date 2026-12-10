// Modo Treinador: painel de técnico (escritório), jogos ao vivo em texto (todos) e em 2D (só o seu).
// As regras ficam no servidor (futebol.js / fut-engine.js); aqui só desenhamos e mandamos as decisões.
import { play, vibrate } from './sound.js';
import { esc } from './stage.js';

const $ = s => document.querySelector(s);
const eur = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e6 ? `${s}€${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace('.0', '')} mi` : `${s}€${Math.round(a / 1000)} mil`; };
const LG = { pl: { name: 'Premier League', flag: '🏴', short: 'PL' }, sa: { name: 'Serie A', flag: '🇮🇹', short: 'SA' } };
const FORMS = { '4-4-2': [4, 4, 2], '4-3-3': [4, 3, 3], '4-2-3-1': [4, 5, 1], '4-1-4-1': [4, 5, 1], '3-5-2': [3, 5, 2], '3-4-3': [3, 4, 3], '5-3-2': [5, 3, 2], '5-4-1': [5, 4, 1] };
const STYLES = [['defensivo', '🛡️ Defensivo'], ['equilibrado', '⚖️ Equilibrado'], ['ofensivo', '⚔️ Ofensivo'], ['contra', '⚡ Contra-ataque'], ['posse', '🎯 Toque de bola']];
const POSN = { GOL: 'GOL', DEF: 'DEF', MEI: 'MEI', ATA: 'ATA' };
const TABS = [['live', '📺 Ao vivo'], ['club', '🏠 Clube'], ['squad', '👕 Elenco'], ['tactic', '📋 Tática'], ['market', '🛒 Mercado'], ['youth', '🌱 Base'], ['stadium', '🏟️ Estádio'], ['table', '📊 Tabela'], ['cal', '📅 Jogos'], ['news', '📰 Notícias']];
const FEM = new Set(['juv', 'rom', 'laz', 'fio', 'ata', 'udi', 'int']);
const DO = id => (FEM.has(id) ? 'da' : 'do'), OA = id => (FEM.has(id) ? 'a' : 'o');
const ovrCls = o => (o >= 85 ? 'o5' : o >= 78 ? 'o4' : o >= 70 ? 'o3' : o >= 62 ? 'o2' : 'o1');
const slotsOf = f => { const x = FORMS[f] || FORMS['4-3-3']; return ['GOL', ...Array(x[0]).fill('DEF'), ...Array(x[1]).fill('MEI'), ...Array(x[2]).fill('ATA')]; };
// atributos: Ataque, Defesa, Passe, Físico, Goleiro
const ATN = [['ATQ', 'Ataque'], ['DEF', 'Defesa'], ['PAS', 'Passe'], ['FÍS', 'Físico'], ['GOL', 'Goleiro']];
const atCol = v => (v >= 85 ? '#ffd76a' : v >= 78 ? '#4fd18b' : v >= 70 ? '#8fe08a' : v >= 60 ? '#d7d98b' : '#e08a7a');
const atCell = (v, gk) => (gk === false ? '<td class="fat">–</td>' : `<td class="fat"><i style="--v:${v};--c:${atCol(v)}">${v}</i></td>`);
// uniformes de verdade: [camisa, detalhe, desenho (s liso, v listras, h metade, l mangas), calção]
const KIT = {
  ars: ['#db0007', '#ffffff', 'l', '#ffffff'], avl: ['#670e36', '#95bfe5', 'l', '#ffffff'], bou: ['#da291c', '#111111', 'v', '#111111'], bre: ['#e30613', '#ffffff', 'v', '#111111'],
  bha: ['#0057b8', '#ffffff', 'v', '#0057b8'], che: ['#034694', '#ffffff', 's', '#034694'], cov: ['#6cace4', '#ffffff', 's', '#6cace4'], cry: ['#1b458f', '#c4122e', 'v', '#1b458f'],
  eve: ['#003399', '#ffffff', 's', '#ffffff'], ful: ['#ffffff', '#111111', 's', '#111111'], hul: ['#f5a12d', '#111111', 'v', '#111111'], ips: ['#0044a9', '#ffffff', 's', '#ffffff'],
  lee: ['#ffffff', '#1d428a', 's', '#ffffff'], liv: ['#c8102e', '#f6eb61', 's', '#c8102e'], mci: ['#6cabdd', '#ffffff', 's', '#ffffff'], mun: ['#da291c', '#111111', 's', '#ffffff'],
  new: ['#241f20', '#ffffff', 'v', '#241f20'], nfo: ['#dd0000', '#ffffff', 's', '#ffffff'], sun: ['#eb172b', '#ffffff', 'v', '#111111'], tot: ['#ffffff', '#132257', 's', '#132257'],
  ata: ['#1e71b8', '#111111', 'v', '#111111'], bol: ['#a21c26', '#1a2f48', 'v', '#ffffff'], cag: ['#a01d34', '#002350', 'h', '#002350'], com: ['#003da5', '#ffffff', 's', '#003da5'],
  fio: ['#482e92', '#ffffff', 's', '#482e92'], fro: ['#ffd200', '#0047ab', 's', '#0047ab'], gen: ['#a30d2d', '#002c54', 'h', '#002c54'], int: ['#0068a8', '#111111', 'v', '#111111'],
  juv: ['#ffffff', '#111111', 'v', '#ffffff'], laz: ['#87d8f7', '#ffffff', 's', '#ffffff'], lec: ['#ffde00', '#e2001a', 'v', '#1b2a5c'], mil: ['#fb090b', '#111111', 'v', '#ffffff'],
  mon: ['#e2001a', '#ffffff', 'h', '#ffffff'], nap: ['#12a0d7', '#ffffff', 's', '#ffffff'], par: ['#ffffff', '#ffd200', 'l', '#ffffff'], rom: ['#8e1f2f', '#f0bc42', 's', '#ffffff'],
  sas: ['#00a752', '#111111', 'v', '#111111'], tor: ['#8a1e03', '#ffffff', 's', '#ffffff'], udi: ['#111111', '#ffffff', 'v', '#111111'], ven: ['#111111', '#f37021', 'l', '#111111']
};
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const cdist = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const ALT = [['#ffffff', '#222222', 's', '#ffffff'], ['#1a1a1a', '#f0c040', 's', '#1a1a1a'], ['#f2d21b', '#1a1a1a', 's', '#1a1a1a'], ['#1d3c8f', '#ffffff', 's', '#1d3c8f']];
const kitOf = id => KIT[id] || ['#888888', '#ffffff', 's', '#888888'];
// visitante troca de uniforme quando a cor bate com a do mandante
function kitsFor(h, a) {
  const H = kitOf(h); let A = kitOf(a);
  if (cdist(H[0], A[0]) < 120 || (A[2] !== 's' && cdist(H[0], A[1]) < 90)) A = ALT.slice().sort((x, y) => cdist(H[0], y[0]) - cdist(H[0], x[0]))[0];
  return [H, A];
}
const TUT = [
  ['.fut-tabs [data-tab=club]', '🏠 Clube', 'Aqui fica o resumo: próximo jogo, posição, dinheiro, a meta da diretoria e a satisfação da torcida. Os avisos importantes aparecem no topo, com um botão para resolver.'],
  ['.fut-tabs [data-tab=tactic]', '📋 Tática', 'Escolha formação e estilo. Para escalar, arraste um jogador em cima de outro (ou toque em um e depois no outro) para trocar.'],
  ['.fut-tabs [data-tab=market]', '🛒 Mercado', 'Busque jogadores das duas ligas. Antes da proposta você compara o reforço com o seu titular. O mercado só abre na janela (rodadas 1–4 e 19–22).'],
  ['.fut-tabs [data-tab=squad]', '👕 Elenco', 'Atributos de cada um (Ataque, Defesa, Passe, Físico, Goleiro), contrato e moral. Toque no jogador para renovar, emprestar ou vender.'],
  ['[data-a=ready]', '✅ Pronto', 'Quando terminar, aperte Pronto. A rodada começa quando todos apertarem, quando o tempo acabar ou se ninguém mexer em nada por 3 minutos.']
];

export class FutView {
  constructor(stage, app) {
    this.S = stage; this.app = app; this.st = null;
    this.tab = 'club'; this.lg = null; this.view2d = true; this.sel = null; this.subOut = null;
    this.mkt = { pos: '', lg: '', q: '', max: 0, list: false, res: null, busy: false };
    this.tsub = 'tab'; this.extra = {}; this.calR = null; this.raf = 0; this.pit = null;
  }

  send(type, data = {}) {
    if (this.app.settings().vibrate) vibrate(10);
    return this.app.emit('table:action', { type, ...data }).then(r => { if (r.error) this.app.toast(r.error, true); else play('click'); return r; });
  }

  q(kind, data = {}) { return this.app.emit('fut:query', { kind, ...data }); }

  club(id) { const c = this.st.clubs.find(x => x[0] === id); return c ? { id: c[0], lg: c[1], name: c[2], short: c[3], c1: c[4], c2: c[5], rep: c[6], mgr: c[7], std: c[8], cap: c[9] } : { id, name: id, short: id, c1: '#555', c2: '#999' }; }

  crest(id, big) { const c = this.club(id); return `<i class="fcrest ${big ? 'big' : ''}" style="--c1:${c.c1};--c2:${c.c2}">${esc(c.short)}</i>`; }

  cn(id) { return esc(this.club(id).name); }

  mount() {
    document.getElementById('game-layer').innerHTML = `<div class="fut" id="fut">
      <div class="fut-top" id="fut-top"></div>
      <nav class="fut-tabs" id="fut-tabs"></nav>
      <div class="fut-body" id="fut-body"></div>
      <div class="fut-modal" id="fut-modal"></div><div class="fut-tut" id="fut-tut"></div></div>`;
    document.getElementById('hud').innerHTML = '';
    document.getElementById('hand').innerHTML = '';
    const root = $('#fut');
    root.addEventListener('click', e => this.onClick(e));
    root.addEventListener('change', e => this.onChange(e));
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'fm-q') { this.mkt.q = e.target.value; this.search(); } });
    root.addEventListener('pointerdown', e => this.dragStart(e));
    clearInterval(this.clock);
    this.clock = setInterval(() => { this.renderTop(); this.tickHalf(); }, 1000);
  }

  update(st) {
    const prev = this.st;
    this.st = st; this.at = performance.now();
    if (!prev || !document.getElementById('fut') || prev.id !== st.id) { this.mount(); this.lg = st.club ? st.club.lg : 'pl'; }
    if (!this.lg) this.lg = st.club ? st.club.lg : 'pl';
    const live = st.phase === 'match' || st.phase === 'half';
    const was = prev && (prev.phase === 'match' || prev.phase === 'half');
    if (live && !was) { this.tab = 'live'; play('whistle', 1); this.pit = null; }
    if (st.phase === 'half' && prev && prev.phase !== 'half') { play('whistle', 2); this.halfOpen = true; }
    if (st.phase === 'match' && prev && prev.phase === 'half') { play('whistle', 1); this.halfOpen = false; }
    if (st.phase === 'post' && prev && prev.phase !== 'post') { this.tab = 'live'; play('whistle', 3); }
    if (st.phase === 'office' && prev && prev.phase === 'post') { this.tab = 'club'; this.mkt.res = null; this.extra = {}; }
    // gol: festa, torcida e apito
    if (st.mine) {
      const g = st.mine.side === 'h' ? st.mine.gh : st.mine.ga, o = st.mine.side === 'h' ? st.mine.ga : st.mine.gh;
      const key = st.mine.h + st.mine.a;
      if (this.goalKey === key) {
        if (g > this.myG) { play('crowd', 'gol'); play('fanfare'); this.flash('GOOOL!', true); }
        else if (o > this.opG) { play('crowd', 'vaia'); this.flash('Gol deles…', false); }
        else { const e = st.mine.ev[st.mine.ev.length - 1]; if (e && e.m === st.mine.min && (e.t === 'trave' || e.t === 'defesa') && this.view2d && this.tab === 'live') play('crowd', 'oh'); }
      }
      this.goalKey = key; this.myG = g; this.opG = o;
    }
    this.render();
    // resumo da rodada abre sozinho no fim de cada rodada (uma vez)
    const c = st.club;
    if (st.phase === 'post' && c && c.sum && this.sumShown !== st.season + ':' + c.sum.r && c.sum.r === st.round) { this.sumShown = st.season + ':' + c.sum.r; setTimeout(() => this.summaryModal(), 900); }
    // tutorial na primeira vez no escritório
    if (st.phase === 'office' && c && !this.tutOn) { let seen = false; try { seen = localStorage.getItem('mdc_fut_tut') === '1'; } catch { /* */ } if (!seen) setTimeout(() => this.tutorial(0), 700); this.tutOn = true; }
  }

  flash(t, good) { const el = document.createElement('div'); el.className = 'fut-flash ' + (good ? 'good' : 'bad'); el.textContent = t; $('#fut').appendChild(el); setTimeout(() => el.remove(), 1900); }

  // ---------------------------------------------------------------- topo + abas

  renderTop() {
    const s = this.st; if (!s || !$('#fut-top')) return;
    const c = s.club;
    const left = s.phase === 'office' ? Math.max(0, s.officeLeft - (performance.now() - this.at)) : s.phase === 'half' ? Math.max(0, s.halfLeft - (performance.now() - this.at)) : 0;
    const mm = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
    const me = s.seats[s.you];
    const ready = c && me && s.ready.includes(me.pid), hready = me && s.halfReady.includes(me.pid);
    const ph = !s.started ? '<span class="ft-ph">Esperando começar</span>'
      : s.phase === 'office' ? `<span class="ft-ph off" title="${s.idleSoon ? 'Se ninguém mexer em nada, a rodada começa sozinha' : 'Tempo do escritório'}">${s.idleSoon ? '💤' : '🗂️'} ${s.idleSoon ? 'Começa em' : 'Escritório'} · <b>${mm}</b></span>${c ? `<button class="btn btn-sm ${ready ? 'btn-ghost' : 'btn-primary'}" data-a="ready">${ready ? '✓ Pronto (desfazer)' : '✅ Pronto'}</button>` : ''}${s.isHost ? '<button class="btn btn-ghost btn-sm" data-a="skip" title="Começar a rodada já">⏩</button>' : ''}`
      : s.phase === 'match' ? `<span class="ft-ph live">● AO VIVO · ${s.mine ? s.mine.min : (s.live && s.live.pl[0] ? s.live.pl[0].min : 0)}'</span>`
      : s.phase === 'half' ? `<span class="ft-ph live">⏸ Intervalo · ${mm}</span>${c ? `<button class="btn btn-sm ${hready ? 'btn-ghost' : 'btn-primary'}" data-a="ready">${hready ? '✓ Esperando os outros' : '▶ Voltar pro jogo'}</button>` : ''}`
      : s.phase === 'post' ? '<span class="ft-ph">🏁 Fim da rodada</span>' : '';
    const readyN = s.mgrs.filter(m => s.seats.some(p => p && p.pid === m.pid && p.connected)).length;
    const w = s.win, win = !s.started ? '' : w.last ? '<span class="ft-win last">🔥 Último dia da janela</span>' : w.open ? `<span class="ft-win open">🟢 Janela aberta · ${w.left + 1} rod.</span>` : `<span class="ft-win shut">🔴 Janela fechada · abre ${w.next >= 38 ? 'na próx. temporada' : 'na rodada 19'}</span>`;
    const h = `${c ? this.crest(c.id, true) : '<i class="fcrest big" style="--c1:#1d5b3a;--c2:#e9d58a">⚽</i>'}
      <div class="ft-info"><b>${c ? esc(c.name) : esc(s.name)}</b><small>${c ? `${LG[c.lg].flag} ${LG[c.lg].name} · ` : ''}Temporada ${s.season}/${String(s.season + 1).slice(2)} · Rodada ${Math.min(s.round + 1, s.rounds)}/${s.rounds}</small></div>
      ${c ? `<div class="ft-moods" data-tab="club" title="Satisfação da diretoria e da torcida">${this.moodPill('🏛️', c.board)}${this.moodPill('📣', c.fans)}</div>` : ''}
      ${c ? `<div class="ft-cash ${c.cash < 0 ? 'neg' : ''}"><small>Caixa</small><b>${eur(c.cash)}</b></div>` : ''}
      <div class="ft-phase">${win}${ph}${s.phase === 'office' && readyN > 1 ? `<small class="ft-rdy">${s.ready.length}/${readyN} prontos</small>` : ''}</div>`;
    if (this._top !== h) { this._top = h; $('#fut-top').innerHTML = h; }
  }

  renderTabs() {
    const s = this.st, n = s.offers.filter(o => !o.mine).length;
    const tabs = s.club ? TABS.filter(([k]) => k !== 'live' || s.live || s.lastRes) : [];
    const h = tabs.map(([k, t]) => `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}">${t}${k === 'news' && n ? `<em>${n}</em>` : ''}${k === 'live' && s.live ? '<i class="ft-dot"></i>' : ''}</button>`).join('');
    if (this._tabs !== h) { this._tabs = h; $('#fut-tabs').innerHTML = h; }
  }

  render() {
    const s = this.st;
    this.renderTop(); this.renderTabs();
    const body = $('#fut-body');
    if (!s.club) { this.setBody(this.pickHTML()); return; }
    if (!s.started) { this.setBody(this.pickHTML()); return; }
    if (this.tab === 'live' && !s.live && !s.lastRes) this.tab = 'club';
    if (this.tab === 'live') { this.renderLive(); return; }
    this.stop2d();
    const fn = { club: 'clubHTML', squad: 'squadHTML', tactic: 'tacticHTML', market: 'marketHTML', youth: 'youthHTML', stadium: 'stadiumHTML', table: 'tableHTML', cal: 'calHTML', news: 'newsHTML' }[this.tab] || 'clubHTML';
    this.setBody(this[fn]());
    void body;
  }

  setBody(h) { const b = $('#fut-body'); if (b._h !== h) { const y = b.scrollTop; b._h = h; b.innerHTML = h; b.scrollTop = y; b._live = false; } }

  // ---------------------------------------------------------------- escolher clube / esperar

  pickHTML() {
    const s = this.st, me = s.you >= 0 ? s.seats[s.you] : null;
    const mine = s.club;
    let head;
    if (!me) head = `<div class="fp-head"><h2>⚽ ${esc(s.name)}</h2><p>Carreira contínua: o mundo fica salvo e nunca acaba. Entre como técnico e escolha um clube.</p><button class="btn btn-primary" data-a="sit">🧑‍💼 Entrar como técnico</button></div>`;
    else if (!mine) {
      const free = s.clubs.filter(c => !c[7]).length;
      const when = !s.started ? 'Quando o anfitrião apertar ▶ Começar, rola a primeira rodada.'
        : s.phase === 'office' ? 'A carreira já está rolando: escolha agora e você já pega o escritório desta rodada.'
        : s.phase === 'match' || s.phase === 'half' ? 'Tem rodada em andamento: escolha agora e você assume o clube na hora (dá até para substituir no jogo que está rolando).'
        : 'A rodada acabou de terminar: escolha agora e você já entra no próximo escritório.';
      head = `<div class="fp-head"><h2>👋 Bem-vindo à ${esc(s.name)}!</h2><p>Temporada ${s.season}/${String(s.season + 1).slice(2)} · rodada ${Math.min(s.round + 1, s.rounds)} · ${free} clubes livres. Toque num clube sem técnico para assumir.</p>
        <p class="muted">${when}${s.mgrs.length ? ` Já treinando: ${s.mgrs.map(m => `<b>${esc(m.name)}</b> (${esc(this.club(m.club).short)})`).join(', ')}.` : ''}</p>
        <div class="fp-filter">${[['all', 'Todos'], ['big', '★★★★+ Grandes'], ['mid', '★★★ Médios'], ['small', '★★ Desafio']].map(([k, n]) => `<button class="fchip ${(this.pf || 'all') === k ? 'sel' : ''}" data-pf="${k}">${n}</button>`).join('')}</div></div>`;
    }
    else head = `<div class="fp-head"><h2>${this.crest(mine.id, true)} Você é o técnico ${DO(mine.id)} ${esc(mine.name)}</h2>
      <p>${s.mgrs.length} técnico${s.mgrs.length > 1 ? 's' : ''} nesta carreira: ${s.mgrs.map(m => `<b>${esc(m.name)}</b> (${esc(this.club(m.club).short)})`).join(', ')}.</p>
      ${s.isHost ? `<div class="fp-opts"><span>Escritório</span>${[3, 5, 8, 12].map(m => `<button class="fchip ${s.office === m ? 'sel' : ''}" data-a="office" data-v="${m}">${m} min</button>`).join('')}
        <span>Jogos</span>${[['lento', '🐢 Lento'], ['normal', '⚽ Normal'], ['rapido', '⚡ Rápido']].map(([k, n]) => `<button class="fchip ${s.speed === k ? 'sel' : ''}" data-a="speedv" data-v="${k}">${n}</button>`).join('')}</div>
        <button class="btn btn-primary btn-big" data-a="start">▶ Começar ${s.round || s.season > 2026 ? 'de onde paramos' : 'a temporada'}</button>` : `<p class="muted">Esperando ${esc(s.host ? s.host.name : 'o anfitrião')} começar.</p>`}</div>`;
    const card = row => {
      const [id, lg, name, short, c1, c2, rep, mgr, std, cap] = row;
      const stars = rep >= 90 ? 5 : rep >= 82 ? 4 : rep >= 74 ? 3 : rep >= 66 ? 2 : 1;
      return `<button class="fp-club ${mgr ? 'taken' : ''} ${mine && mine.id === id ? 'me' : ''}" data-pick="${id}" ${mgr || !me || mine ? 'disabled' : ''} style="--c1:${c1};--c2:${c2}">
        ${this.crest(id)}<span><b>${esc(name)}</b><small>${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} · ${esc(std)} (${Math.round(cap / 1000)} mil)</small>${mgr ? `<em>🧑‍💼 ${esc(mgr)}</em>` : ''}</span></button>`;
    };
    return `<div class="fut-pick">${head}${['pl', 'sa'].map(lg => `<h3 class="fp-lg">${LG[lg].flag} ${LG[lg].name}</h3><div class="fp-grid">${s.clubs.filter(c => c[1] === lg && this.pfOk(c[6])).sort((a, b) => b[6] - a[6]).map(card).join('')}</div>`).join('')}</div>`;
  }

  pfOk(rep) { const f = this.pf || 'all'; return f === 'all' || (f === 'big' ? rep >= 82 : f === 'mid' ? rep >= 70 && rep < 82 : rep < 70); }

  // ---------------------------------------------------------------- clube (visão geral)

  clubHTML() {
    const s = this.st, c = s.club, tab = s.tables[c.lg], pos = tab.findIndex(r => r[0] === c.id) + 1, me = tab[pos - 1];
    const nextR = s.round < s.rounds ? c.cal[s.round] : null;
    const last5 = c.cal.slice(0, s.round).slice(-5).reverse();
    const xi = c.xi.map(id => c.squad.find(p => p.id === id)).filter(Boolean);
    const avg = xi.length ? Math.round(xi.reduce((a, p) => a + p.ovr, 0) / xi.length) : 0;
    const inj = c.squad.filter(p => p.inj || p.sus);
    const offers = s.offers.filter(o => !o.mine);
    const best = c.squad.slice().sort((a, b) => b.g - a.g)[0];
    const al = this.alerts();
    const gm = c.goal ? (me[1] ? (pos <= c.goal.pos ? `✅ hoje você cumpre (${pos}º)` : `⚠️ hoje você está ${pos - c.goal.pos} posição${pos - c.goal.pos > 1 ? 'ões' : ''} abaixo`) : 'temporada começando') : '';
    const sum = c.sum && c.sum.r === s.round ? c.sum : null;
    return `${al.length ? `<section class="fcard falerts"><h4>⚠️ Precisa da sua atenção</h4>${al.map(([i, t, a, b]) => `<div class="fal"><span class="fal-i">${i}</span><span class="fal-t">${t}</span><button class="btn btn-primary btn-sm" data-alert="${a}">${b}</button></div>`).join('')}</section>` : ''}
      <div class="fc-grid">
      ${sum ? `<section class="fcard fc-sumc" data-a="summary"><h4>📋 Resumo da rodada ${sum.r}</h4><p class="fsr ${sum.gf > sum.ga ? 'v' : sum.gf < sum.ga ? 'd' : 'e'}">${sum.gf > sum.ga ? 'Vitória' : sum.gf < sum.ga ? 'Derrota' : 'Empate'} ${sum.gf} x ${sum.ga} ${sum.home ? 'contra' : 'fora contra'} ${OA(sum.opp)} ${this.cn(sum.opp)}</p><p>${this.posMove(sum.prev, sum.pos)} · ${sum.net >= 0 ? '+' : ''}${eur(sum.net)}</p><small class="muted">toque para ver tudo</small></section>` : ''}
      <section class="fcard fc-next">${nextR ? `<h4>Próximo jogo · rodada ${s.round + 1}</h4>
        <div class="fc-vs">${this.crest(nextR[0] === 'c' ? c.id : nextR[1], true)}<b>×</b>${this.crest(nextR[0] === 'c' ? nextR[1] : c.id, true)}</div>
        <p>${nextR[0] === 'c' ? `🏠 Em casa, no ${esc(c.std)}` : `✈️ Fora, contra ${OA(nextR[1])} ${this.cn(nextR[1])}`} · adversário em ${s.tables[c.lg].findIndex(r => r[0] === nextR[1]) + 1}º</p>` : '<h4>Temporada encerrada</h4>'}
        <div class="fc-btns"><button class="btn btn-ghost btn-sm" data-tab="tactic">📋 Escalação</button><button class="btn btn-ghost btn-sm" data-tab="market">🛒 Mercado</button></div></section>
      <section class="fcard"><h4>🏛️ Diretoria e 📣 torcida</h4>
        <p class="fgoal">🎯 Meta: <b>${esc(c.goal ? c.goal.t : '')}</b><br><small class="muted">${gm}</small></p>
        ${this.moodBar('🏛️ Diretoria', c.board, c.board >= 70 ? 'confiante' : c.board >= 45 ? 'tranquila' : c.board >= 25 ? 'impaciente' : 'quer te demitir')}
        ${this.moodBar('📣 Torcida', c.fans, c.fans >= 70 ? 'cantando seu nome' : c.fans >= 45 ? 'apoiando' : c.fans >= 25 ? 'desconfiada' : 'protestando')}
        <small class="muted">Cumprir a meta dá bônus. Ficar muito abaixo dela (ou a diretoria zerar) é demissão.</small></section>
      <section class="fcard"><h4>Na tabela</h4><div class="fc-big">${me[1] ? pos + 'º' : '–'} <small>${me[7]} pts · ${me[1]} jogos</small></div>
        <div class="fc-form">${last5.map(([w, o, gf, ga]) => `<span class="fr ${gf > ga ? 'v' : gf < ga ? 'd' : 'e'}" title="${esc(this.club(o).name)}">${gf}-${ga}</span>`).join('') || '<small class="muted">Nenhum jogo ainda</small>'}</div>
        <button class="btn btn-ghost btn-sm" data-tab="table">Ver tabela</button></section>
      <section class="fcard"><h4>Elenco</h4><div class="fc-big">${avg} <small>média dos titulares · ${c.squad.length} jogadores</small></div>
        <p>${inj.length ? inj.map(p => `${p.inj ? '🩹' : '🟥'} ${esc(p.n)}${p.inj ? ` (${p.inj} rod.)` : ''}`).join(' · ') : '✅ Ninguém machucado ou suspenso'}</p>
        ${best && best.g ? `<p>⚽ Artilheiro: <b>${esc(best.n)}</b> (${best.g} gols)</p>` : ''}</section>
      <section class="fcard"><h4>Dinheiro</h4><div class="fc-big ${c.cash < 0 ? 'neg' : ''}">${eur(c.cash)}</div>
        ${c.fin.last ? `<p>Última rodada: <b class="${c.fin.last.net < 0 ? 'neg' : 'pos'}">${c.fin.last.net >= 0 ? '+' : ''}${eur(c.fin.last.net)}</b>${c.fin.last.pub ? ` · 🎟️ ${c.fin.last.pub.toLocaleString('pt-BR')} torcedores` : ''}</p>` : ''}
        <p>Salários: ${eur(c.squad.reduce((a, p) => a + p.wage, 0))} por rodada</p><button class="btn btn-ghost btn-sm" data-tab="stadium">Estádio e finanças</button></section>
      ${offers.length ? `<section class="fcard fc-wide"><h4>📨 Propostas recebidas</h4>${offers.map(o => this.offerRow(o)).join('')}</section>` : ''}
      <section class="fcard fc-wide"><h4>📰 Jornal dos Crias</h4>${this.newsList(s.news.slice(0, 8))}</section>
      <section class="fcard fc-wide fc-help"><h4>Como funciona</h4><p>Cada rodada tem até <b>${s.office} min de escritório</b>. Quando todos apertam <b>✅ Pronto</b>, o tempo acaba ou ninguém mexe em nada por <b>3 min</b>, rolam os 20 jogos ao mesmo tempo: o seu dá para ver em <b>2D</b> ou em <b>texto</b>. No intervalo você tem 35 s para mexer no time. O mercado abre nas rodadas 1–4 e 19–22. A carreira nunca acaba.</p>
        <div class="fc-btns"><button class="btn btn-ghost btn-sm" data-a="tut">🎓 Ver o tutorial de novo</button><button class="btn btn-ghost btn-sm" data-a="quit">👋 Largar o clube</button></div></section>
    </div>`;
  }

  offerRow(o) {
    return `<div class="fo-row"><span>${this.crest(o.from)} <b>${this.cn(o.from)}</b> quer <b>${esc(o.pn)}</b> (${o.povr}) por <b>${eur(o.fee)}</b></span>
      <span><button class="btn btn-primary btn-sm" data-offer="${o.id}" data-acc="1">Aceitar</button><button class="btn btn-ghost btn-sm" data-offer="${o.id}" data-acc="0">Recusar</button></span></div>`;
  }

  // ---------------------------------------------------------------- elenco

  pRow(p, extra = '') {
    const c = this.st.club;
    const st = c && c.xi.includes(p.id) ? '<i class="fx-t">T</i>' : c && c.bench.includes(p.id) ? '<i class="fx-r">R</i>' : '';
    const gk = p.pos === 'GOL';
    return `<tr data-p="${p.id}"><td><span class="fpos ${p.pos}">${POSN[p.pos]}</span></td><td class="fpn">${st}<b>${esc(p.n)}</b>${p.inj ? ` <em class="tag inj">🩹${p.inj}</em>` : ''}${p.sus ? ' <em class="tag sus">🟥</em>' : ''}${p.list ? ' <em class="tag sale">À venda</em>' : ''}${p.wo ? ' <em class="tag wo">😤 quer sair</em>' : ''}</td>
      <td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td>${p.at.map((v, k) => atCell(v, k === 4 ? gk : k === 0 && gk ? false : undefined)).join('')}
      <td><span class="fbar"><i style="width:${p.fit}%;background:${p.fit > 80 ? '#3ddc84' : p.fit > 60 ? '#f6c453' : '#ff6b5b'}"></i></span></td>
      <td>${p.apps}</td><td>${p.g}</td><td>${p.rt ? p.rt.toFixed(1) : '–'}</td><td class="${p.ct <= 1 ? 'neg' : ''}">${this.st.season + p.ct}</td><td>${eur(p.val)}</td>${extra}</tr>`;
  }

  squadHTML() {
    const c = this.st.club;
    return `<div class="fcard"><h4>👕 Elenco profissional · ${c.squad.length} jogadores <small class="muted">(toque num jogador para renovar, emprestar ou vender)</small></h4>
      <div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Id</th><th>Geral</th>${ATN.map(([a, n]) => `<th title="${n}">${a}</th>`).join('')}<th>Físico</th><th>J</th><th>G</th><th>Nota</th><th title="Contrato até">Contr.</th><th>Valor</th></tr></thead>
      <tbody>${c.squad.map(p => this.pRow(p)).join('')}</tbody></table></div></div>`;
  }

  playerModal(id) {
    const s = this.st, c = s.club, p = c.squad.find(x => x.id === id) || c.youth.find(x => x.id === id);
    if (!p) return;
    const yth = c.youth.some(x => x.id === id);
    const sell = Math.round(p.val * 0.75 / 50000) * 50000;
    this.modal(`<h3><span class="fpos ${p.pos}">${p.pos}</span> ${esc(p.n)}${p.wo ? ' <em class="tag wo">😤 quer sair</em>' : ''}</h3>
      <div class="fpm"><div><span class="fovr big ${ovrCls(p.ovr)}">${p.ovr}</span><small>geral</small></div><div><b>${p.pot}</b><small>potencial</small></div><div><b>${p.age}</b><small>anos</small></div><div><b>${p.fit}%</b><small>físico</small></div><div><b>${p.mor}</b><small>moral</small></div></div>
      ${this.atBars(p)}
      ${p.age <= 24 && p.pot > p.ovr ? `<p class="muted">📈 Evoluindo: ${p.prog}% até o próximo ponto. Jogar e um CT melhor aceleram.</p>` : ''}
      <p>${p.apps} jogos · ${p.g} gols · ${p.a} assistências · nota ${p.rt ? p.rt.toFixed(1) : '–'} · ${p.yc} amarelos${p.idle >= 3 ? ` · <b class="neg">${p.idle} rodadas sem jogar</b>` : ''}</p>
      <p>Valor <b>${eur(p.val)}</b> · salário <b>${eur(p.wage)}</b>/rodada · contrato até <b class="${p.ct <= 1 ? 'neg' : ''}">${s.season + p.ct}</b></p>
      <div class="fm-btns">${yth ? `<button class="btn btn-primary" data-a="promote" data-p="${p.id}">⬆️ Subir para o profissional</button>${p.age >= 17 ? `<button class="btn btn-ghost" data-a="loan" data-p="${p.id}">🔄 Emprestar</button>` : ''}<button class="btn btn-ghost" data-a="release" data-p="${p.id}">Dispensar</button>`
        : `${p.ct < 4 ? `<button class="btn btn-primary" data-a="renew" data-p="${p.id}">✍️ Renovar contrato</button>` : ''}
           <button class="btn btn-ghost" data-a="list" data-p="${p.id}">${p.list ? '❌ Tirar da lista de venda' : '🏷️ Colocar à venda'}</button>
           <button class="btn btn-ghost" data-a="sell" data-p="${p.id}" data-fee="${sell}">💰 Venda rápida (${eur(sell)})</button>
           ${p.age <= 21 ? `<button class="btn btn-ghost" data-a="loan" data-p="${p.id}">🔄 Emprestar até o fim da temporada</button>` : ''}
           ${p.age <= 19 ? `<button class="btn btn-ghost" data-a="demote" data-p="${p.id}">⬇️ Voltar para a base</button>` : ''}`}
        <button class="btn btn-ghost" data-close>Fechar</button></div>`);
  }

  tacticHTML() {
    const c = this.st.club, P = id => c.squad.find(p => p.id === id);
    const slots = slotsOf(c.tactic.form), f = FORMS[c.tactic.form];
    const rows = [[0], ...[f[0], f[1], f[2]].map((n, k) => Array.from({ length: n }, (_, j) => 1 + [0, f[0], f[0] + f[1]][k] + j))];
    const dot = k => {
      const p = P(c.xi[k]); if (!p) return `<button class="fdot empty" data-slot="${k}">?</button>`;
      const wrong = p.pos !== slots[k];
      return `<button class="fdot ${this.sel === p.id ? 'sel' : ''} ${wrong ? 'wrong' : ''}" data-sw="${p.id}"><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span><b>${esc(p.n.split(' ').slice(-1)[0])}</b><small>${slots[k]}${wrong ? ' · ' + p.pos : ''}${p.fit < 75 ? ' · ' + p.fit + '%' : ''}</small></button>`;
    };
    const bench = c.bench.map(P).filter(Boolean), rest = c.squad.filter(p => !c.xi.includes(p.id) && !c.bench.includes(p.id));
    const line = arr => arr.map(p => `<button class="fbn ${this.sel === p.id ? 'sel' : ''} ${p.inj || p.sus ? 'out' : ''}" data-sw="${p.id}"><span class="fpos ${p.pos}">${p.pos}</span><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span>${esc(p.n)}${p.inj ? ' 🩹' : p.sus ? ' 🟥' : ''}<small>${p.fit}%</small></button>`).join('');
    const str = (pos) => { const xs = c.xi.map(P).filter(p => p && p.pos === pos); return xs.length ? Math.round(xs.reduce((a, p) => a + p.ovr, 0) / xs.length) : 0; };
    return `<div class="ft-grid">
      <section class="fcard"><h4>Formação</h4><div class="fchips">${Object.keys(FORMS).map(k => `<button class="fchip ${c.tactic.form === k ? 'sel' : ''}" data-form="${k}">${k}</button>`).join('')}</div>
        <h4>Estilo</h4><div class="fchips">${STYLES.map(([k, n]) => `<button class="fchip ${c.tactic.style === k ? 'sel' : ''}" data-style="${k}">${n}</button>`).join('')}</div>
        <div class="fchips"><button class="fchip ${c.tactic.press ? 'sel' : ''}" data-a="press">🔥 Pressão alta ${c.tactic.press ? 'ligada' : 'desligada'}</button><button class="fchip ${c.autoSub ? 'sel' : ''}" data-a="autosub">🔄 Substituições automáticas ${c.autoSub ? 'sim' : 'não'}</button></div>
        <p class="muted">Pressão alta rouba mais bolas, mas cansa e dá mais cartões. Ofensivo cria mais e deixa a defesa aberta.</p>
        <div class="fstr"><span>🧤 Goleiro <b>${str('GOL')}</b></span><span>🛡️ Defesa <b>${str('DEF')}</b></span><span>🎯 Meio <b>${str('MEI')}</b></span><span>⚔️ Ataque <b>${str('ATA')}</b></span></div>
        <button class="btn btn-primary btn-sm" data-a="auto">🪄 Escalar o melhor time</button></section>
      <section class="fcard"><h4>Titulares <small class="muted">${this.sel ? 'agora toque em quem vai trocar de lugar com ele' : 'arraste um jogador em cima de outro para trocar'}</small></h4>
        <div class="fpitch">${rows.slice().reverse().map(r => `<div class="frow">${r.map(dot).join('')}</div>`).join('')}</div></section>
      <section class="fcard"><h4>Banco (${bench.length}/9)</h4><div class="fbench">${line(bench) || '<small class="muted">vazio</small>'}</div>
        <h4>Fora da lista</h4><div class="fbench">${line(rest) || '<small class="muted">ninguém</small>'}</div></section></div>`;
  }

  marketHTML() {
    const m = this.mkt, c = this.st.club;
    const res = m.res ? (m.res.length ? `<div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Clube</th><th>Id</th><th>Geral</th><th>Pot</th><th>J</th><th>G</th><th>Valor</th><th>Pedem</th><th></th></tr></thead><tbody>
      ${m.res.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn"><b>${esc(p.n)}</b>${p.list ? ' <em class="tag sale">À venda</em>' : ''}${p.inj ? ' 🩹' : ''}</td><td><button class="flink" data-club="${p.cl}">${this.crest(p.cl)} ${esc(this.club(p.cl).short)}</button></td>
        <td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td class="muted">${p.pot}</td><td>${p.apps}</td><td>${p.g}</td><td>${eur(p.val)}</td><td>${p.ask ? eur(p.ask) : '<small class="muted">técnico</small>'}</td>
        <td><button class="btn btn-primary btn-sm" data-bid="${p.id}" data-ask="${p.ask || p.val}" data-n="${esc(p.n)}">Proposta</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Ninguém encontrado com esses filtros.</p>') : '<p class="muted">Escolha os filtros e toque em 🔎 Buscar. Dica: toque no escudo de um clube na tabela para ver o elenco inteiro dele.</p>';
    return `<div class="fcard"><h4>🛒 Mercado de transferências <small class="muted">· seu caixa: ${eur(c.cash)} · elenco ${c.squad.length}/34</small></h4>
      <div class="fm-f"><input class="input" id="fm-q" placeholder="Nome do jogador ou clube" value="${esc(m.q)}">
        <div class="fchips">${[['', 'Todos'], ['GOL', 'Goleiros'], ['DEF', 'Defensores'], ['MEI', 'Meias'], ['ATA', 'Atacantes']].map(([k, n]) => `<button class="fchip ${m.pos === k ? 'sel' : ''}" data-mpos="${k}">${n}</button>`).join('')}</div>
        <div class="fchips">${[['', 'As duas ligas'], ['pl', '🏴 Premier'], ['sa', '🇮🇹 Serie A']].map(([k, n]) => `<button class="fchip ${m.lg === k ? 'sel' : ''}" data-mlg="${k}">${n}</button>`).join('')}
          <select id="fm-max" class="input sm">${[[0, 'Qualquer preço'], [5e6, 'até €5 mi'], [15e6, 'até €15 mi'], [30e6, 'até €30 mi'], [60e6, 'até €60 mi'], [c.cash, 'até o meu caixa']].map(([v, n]) => `<option value="${v}" ${m.max === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <select id="fm-age" class="input sm">${[[99, 'Qualquer idade'], [21, 'até 21 anos'], [24, 'até 24'], [28, 'até 28']].map(([v, n]) => `<option value="${v}" ${(m.age || 99) === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <button class="fchip ${m.list ? 'sel' : ''}" data-a="mlist">🏷️ Só à venda</button>
          <button class="btn btn-primary btn-sm" data-a="search">${m.busy ? '…' : '🔎 Buscar'}</button></div></div>
      ${res}</div>
      ${this.st.offers.some(o => o.mine) ? `<div class="fcard"><h4>Suas propostas para os outros técnicos</h4>${this.st.offers.filter(o => o.mine).map(o => `<div class="fo-row"><span>${esc(o.pn)} (${this.cn(o.to)}) · ${eur(o.fee)} · esperando resposta</span><button class="btn btn-ghost btn-sm" data-cancel="${o.id}">Cancelar</button></div>`).join('')}</div>` : ''}`;
  }

  async search() {
    const m = this.mkt; m.busy = true; this.render();
    const r = await this.q('market', { pos: m.pos, lg: m.lg, q: m.q, max: m.max, age: m.age, list: m.list });
    m.busy = false; m.res = r.list || []; if (r.error) this.app.toast(r.error, true);
    this.render();
  }

  // antes da proposta: compara o reforço com o seu titular da posição
  bid(pid, ask) {
    const p = (this.mkt.res || []).find(x => x.id === pid) || (this.clubSquad || []).find(x => x.id === pid);
    if (!p) return;
    const c = this.st.club, mine = c.squad.filter(x => x.pos === p.pos).sort((a, b) => (c.xi.includes(b.id) - c.xi.includes(a.id)) || b.ovr - a.ovr)[0];
    this.bidFee = Math.round(ask / 1e5) * 1e5; this.bidP = p; this.bidAsk = ask;
    const col = (x, lab) => `<div class="fcmp-c"><small>${lab}</small><b>${esc(x.n)}</b><span>${x.age} anos · ${this.crest(x.cl || c.id)} · ${eur(x.val)}</span><div class="fcmp-o"><span class="fovr big ${ovrCls(x.ovr)}">${x.ovr}</span>${x.pot != null ? `<small>pot. ${x.pot}</small>` : ''}</div></div>`;
    this.modal(`<h3>🛒 Proposta por ${esc(p.n)}</h3>
      <div class="fcmp">${col(p, 'Reforço')}${mine ? col(mine, c.xi.includes(mine.id) ? 'Seu titular' : 'Seu melhor ' + p.pos) : '<div class="fcmp-c"><small>Você não tem ninguém nessa posição</small></div>'}</div>
      ${this.atBars(p, mine)}
      ${mine ? `<p class="muted fcmp-tip">${p.ovr > mine.ovr ? `⬆️ Ele é ${p.ovr - mine.ovr} pontos melhor que ${esc(mine.n)}.` : p.ovr < mine.ovr ? `⬇️ ${esc(mine.n)} é melhor hoje.` : 'Mesmo nível do seu titular.'}${p.pot && typeof p.pot === 'string' ? ` Potencial do olheiro: ${p.pot}.` : ''}</p>` : ''}
      <div class="fbid"><small>Pedem ${p.ask ? eur(p.ask) : '(outro técnico decide)'} · seu caixa ${eur(c.cash)}</small>
        <div class="fstep"><button class="btn btn-ghost btn-sm" data-bf="-1000000">−1 mi</button><button class="btn btn-ghost btn-sm" data-bf="-100000">−100 mil</button><b id="fbid-v">${eur(this.bidFee)}</b><button class="btn btn-ghost btn-sm" data-bf="100000">+100 mil</button><button class="btn btn-ghost btn-sm" data-bf="1000000">+1 mi</button></div></div>
      <div class="fm-btns"><button class="btn btn-primary" data-a="bidgo">✍️ Enviar proposta</button><button class="btn btn-ghost" data-close>Cancelar</button></div>`, true);
  }

  async clubModal(id) {
    const r = await this.q('club', { id }); if (r.error) return this.app.toast(r.error, true);
    this.clubSquad = r.squad.map(p => ({ ...p, cl: id })); const c = r.club, mine = this.st.club && this.st.club.id === id;
    this.modal(`<h3>${this.crest(id, true)} ${esc(c.name)}</h3><p class="muted">${LG[c.lg].name} · ${c.pos}º · ${esc(c.std)} (${c.cap.toLocaleString('pt-BR')}) · ${c.form}${c.mgrName ? ` · 🧑‍💼 ${esc(c.mgrName)}` : ''}${c.cash != null ? ` · caixa ${eur(c.cash)}` : ''}</p>
      <div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Id</th><th>Geral</th><th>Pot</th><th>J</th><th>G</th><th>Valor</th><th></th></tr></thead><tbody>
      ${r.squad.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn">${p.xi ? '<i class="fx-t">T</i>' : ''}<b>${esc(p.n)}</b>${p.inj ? ' 🩹' : ''}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td class="muted">${p.pot}</td><td>${p.apps}</td><td>${p.g}</td><td>${eur(p.val)}</td>
        <td>${mine ? '' : `<button class="btn btn-primary btn-sm" data-bid="${p.id}" data-ask="${p.ask || p.val}" data-n="${esc(p.n)}">Proposta</button>`}</td></tr>`).join('')}</tbody></table></div>
      <div class="fm-btns"><button class="btn btn-ghost" data-close>Fechar</button></div>`, true);
  }

  // ---------------------------------------------------------------- base

  youthHTML() {
    const c = this.st.club;
    const cost = [0, 0, 6e6, 12e6, 22e6, 40e6][c.acad + 1];
    return `<div class="fcard"><h4>🌱 Categoria de base · nível ${c.acad}/5</h4>
      <p class="muted">Todo começo de temporada chegam garotos novos (mais e melhores com a base em nível alto). A partir dos 16 anos dá para subir para o profissional; a partir dos 17, emprestar para um clube menor até o fim da temporada (joga mais e volta melhor).</p>
      ${c.acad < 5 ? `<button class="btn btn-ghost btn-sm" data-a="upgrade" data-v="acad">⬆️ Melhorar a base para o nível ${c.acad + 1} (${eur(cost)})</button>` : '<p>✅ Base no nível máximo.</p>'}
      ${c.youth.length ? `<div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Idade</th><th>Geral</th><th>Potencial</th><th></th></tr></thead><tbody>
        ${c.youth.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn"><b>${esc(p.n)}</b>${p.pot >= 85 ? ' <em class="tag gem">💎 Joia</em>' : ''}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td><b class="${p.pot >= 85 ? 'gold' : ''}">${p.pot}</b></td>
          <td><button class="btn btn-primary btn-sm" data-a="promote" data-p="${p.id}" ${p.age < 16 ? 'disabled title="Só com 16 anos"' : ''}>⬆️ Subir</button>${p.age >= 17 ? `<button class="btn btn-ghost btn-sm" data-a="loan" data-p="${p.id}">🔄 Emprestar</button>` : ''}<button class="btn btn-ghost btn-sm" data-a="release" data-p="${p.id}">Dispensar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum garoto na base agora. Os próximos chegam na virada da temporada.</p>'}</div>
      ${c.loans.length ? `<div class="fcard"><h4>🔄 Emprestados (voltam no fim da temporada)</h4><div class="ftw"><table class="ftab"><thead><tr><th>Pos</th><th>Nome</th><th>Onde</th><th>Id</th><th>Geral</th><th>Pot</th><th>J</th><th>G</th><th>Nota</th></tr></thead><tbody>
        ${c.loans.map(p => `<tr><td><span class="fpos ${p.pos}">${p.pos}</span></td><td class="fpn"><b>${esc(p.n)}</b></td><td>${this.crest(p.on)} ${esc(this.club(p.on).short)}</td><td>${p.age}</td><td><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td>${p.pot}</td><td>${p.apps}</td><td>${p.g}</td><td>${p.rt ? p.rt.toFixed(1) : '–'}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  }

  stadiumHTML() {
    const c = this.st.club, L = c.fin.last, S = c.fin.season;
    const tcost = [0, 0, 6e6, 12e6, 22e6, 40e6][c.train + 1];
    return `<div class="fc-grid">
      <section class="fcard"><h4>🏟️ ${esc(c.std)}</h4><div class="fc-big">${c.cap.toLocaleString('pt-BR')} <small>lugares</small></div>
        ${c.build ? `<p>🏗️ Obra em andamento: +${c.build.seats.toLocaleString('pt-BR')} lugares, faltam ${c.build.left} rodadas.</p>` : `<div class="fm-btns">${[[2000, 5e6, 4], [5000, 14e6, 8], [10000, 32e6, 14]].map(([n, v, r]) => `<button class="btn btn-ghost btn-sm" data-a="build" data-v="${n}">+${n.toLocaleString('pt-BR')} · ${eur(v)} · ${r} rod.</button>`).join('')}</div>`}
        <h4>🎟️ Preço do ingresso</h4><div class="fstep"><button class="btn btn-ghost btn-sm" data-tk="-5">−5</button><b>€${c.ticket}</b><button class="btn btn-ghost btn-sm" data-tk="5">+5</button></div>
        <p class="muted">Ingresso caro enche menos o estádio. Vitórias e reputação trazem mais torcida.${L && L.pub ? ` Último jogo em casa: ${L.pub.toLocaleString('pt-BR')} (${Math.round(L.pub / c.cap * 100)}%).` : ''}</p></section>
      <section class="fcard"><h4>🏋️ Centro de treinamento · nível ${c.train}/5</h4><p class="muted">Recupera o físico mais rápido e faz os jovens evoluírem mais.</p>
        ${c.train < 5 ? `<button class="btn btn-ghost btn-sm" data-a="upgrade" data-v="train">⬆️ Nível ${c.train + 1} (${eur(tcost)})</button>` : '<p>✅ Nível máximo.</p>'}
        <h4>🌱 Base · nível ${c.acad}/5</h4><button class="btn btn-ghost btn-sm" data-tab="youth">Ver a base</button></section>
      <section class="fcard"><h4>💶 Última rodada</h4>${L ? `<table class="ffin"><tr><td>🎟️ Bilheteria</td><td>${eur(L.bil)}</td></tr><tr><td>📺 TV</td><td>${eur(L.tv)}</td></tr><tr><td>🤝 Patrocínio</td><td>${eur(L.pat)}</td></tr><tr><td>👕 Salários</td><td class="neg">−${eur(L.sal)}</td></tr><tr><td>🔧 Manutenção e staff</td><td class="neg">−${eur(L.man)}</td></tr><tr class="tot"><td>Saldo</td><td class="${L.net < 0 ? 'neg' : 'pos'}">${eur(L.net)}</td></tr></table>` : '<p class="muted">Depois da primeira rodada aparece aqui.</p>'}
        <h4>Na temporada</h4><p>Entrou ${eur(S.in)} · saiu ${eur(S.out)}</p><p class="muted">No fim da temporada tem prêmio pela posição na tabela.</p></section></div>`;
  }

  // ---------------------------------------------------------------- tabela, artilharia, histórico

  tableHTML() {
    const s = this.st, lg = this.lg, my = s.club && s.club.id;
    const mg = new Map(s.mgrs.map(m => [m.club, m.name]));
    const sub = `<div class="fchips">${['pl', 'sa'].map(k => `<button class="fchip ${lg === k ? 'sel' : ''}" data-lg="${k}">${LG[k].flag} ${LG[k].name}</button>`).join('')}<span class="sp"></span>
      ${[['tab', 'Classificação'], ['art', '⚽ Artilharia'], ['hist', '🏆 Campeões'], ['gal', '🎖️ Galeria']].map(([k, n]) => `<button class="fchip ${this.tsub === k ? 'sel' : ''}" data-tsub="${k}">${n}</button>`).join('')}</div>`;
    if (this.tsub === 'art') {
      const d = this.extra['art' + lg];
      if (!d) { this.q('scorers', { lg }).then(r => { this.extra['art' + lg] = r; this.render(); }); return `<div class="fcard">${sub}<p class="muted">carregando…</p></div>`; }
      const L = (arr, f, lab) => `<div class="fcard"><h4>${lab}</h4><table class="ftab sm"><tbody>${arr.map((p, k) => `<tr><td>${k + 1}</td><td>${this.crest(p.cl)}</td><td class="fpn"><b>${esc(p.n)}</b></td><td><b>${f(p)}</b></td></tr>`).join('') || '<tr><td class="muted">Ainda ninguém.</td></tr>'}</tbody></table></div>`;
      return `<div class="fcard">${sub}<button class="btn btn-ghost btn-sm" data-a="reload">↻ Atualizar</button></div><div class="fc-grid">${L(d.goals, p => p.g + ' gols', '⚽ Gols')}${L(d.assists, p => p.a + ' assist.', '🅰️ Assistências')}${L(d.rating, p => p.rt.toFixed(2), '⭐ Melhores notas')}</div>`;
    }
    if (this.tsub === 'hist') {
      const d = this.extra.hist;
      if (!d) { this.q('hist').then(r => { this.extra.hist = r; this.render(); }); return `<div class="fcard">${sub}<p class="muted">carregando…</p></div>`; }
      return `<div class="fcard">${sub}${d.hist.length ? d.hist.map(h => `<div class="fh-row"><b>${h.season}/${String(h.season + 1).slice(2)}</b>${['pl', 'sa'].map(k => `<span>${LG[k].flag} 🏆 <b>${esc(h.lgs[k].champ)}</b>${h.lgs[k].aw ? `<small>⭐ craque ${esc(h.lgs[k].aw.craque ? h.lgs[k].aw.craque.n + ' (' + h.lgs[k].aw.craque.cl + ')' : '–')} · ⚽ artilheiro ${esc(h.lgs[k].aw.art ? h.lgs[k].aw.art.n + ' (' + h.lgs[k].aw.art.v + ')' : '–')} · 🌱 revelação ${esc(h.lgs[k].aw.rev ? h.lgs[k].aw.rev.n + ' (' + h.lgs[k].aw.rev.cl + ')' : '–')}</small>` : h.lgs[k].top ? ` · artilheiro ${esc(h.lgs[k].top.n)} (${h.lgs[k].top.g})` : ''}</span>`).join('')}</div>`).join('') : '<p class="muted">A primeira temporada ainda não terminou.</p>'}</div>`;
    }
    if (this.tsub === 'gal') {
      return `<div class="fcard">${sub}${s.gal.length ? s.gal.map(m => `<div class="fgal"><b>🧑‍💼 ${esc(m.name)}</b><small>${m.club ? `Hoje no ${esc(this.club(m.club).name)}` : 'Sem clube'} · ${m.hist.filter(h => !h.fired).length} temporada(s)</small>
        <div class="pf-fut-t">${m.titles.filter(t => !t.minor).map(t => `<span class="big">${esc(t.t)} ${t.s}/${String(t.s + 1).slice(2)}<i>${esc(this.club(t.cl).short)}</i></span>`).join('')}${m.titles.filter(t => t.minor).map(t => `<span>${esc(t.t)} · ${t.s}</span>`).join('')}${m.titles.length ? '' : '<small class="muted">Nenhum troféu ainda.</small>'}</div>
        ${m.hist.length ? `<small class="muted">${m.hist.map(h => `${h.s}: ${esc(this.club(h.cl).short)} ${h.fired ? '🚪 demitido' : `${h.pos}º ${h.met ? '🎯' : ''}`}`).join(' · ')}</small>` : ''}</div>`).join('') : '<p class="muted">A galeria enche no fim de cada temporada: títulos, prêmios dos seus jogadores e metas cumpridas. Aparece também no seu perfil do site.</p>'}</div>`;
    }
    const rows = s.tables[lg];
    const zone = k => lg === 'pl' ? (k < 4 ? 'ucl' : k < 6 ? 'uel' : k >= 17 ? 'rel' : '') : (k < 4 ? 'ucl' : k < 6 ? 'uel' : k >= 17 ? 'rel' : '');
    return `<div class="fcard">${sub}<div class="ftw"><table class="ftab fstand"><thead><tr><th>#</th><th></th><th>Clube</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th><th>Pts</th><th>Últimos</th></tr></thead><tbody>
      ${rows.map(([id, P, W, D, L, GF, GA, Pts, form], k) => `<tr class="${id === my ? 'me' : ''} ${mg.has(id) ? 'hum' : ''} ${s.club && s.club.goal && s.club.lg === lg && k + 1 === s.club.goal.pos ? 'goalline' : ''}"><td><i class="zn ${zone(k)}">${k + 1}</i></td><td>${this.crest(id)}</td><td class="fpn"><button class="flink" data-club="${id}"><b>${this.cn(id)}</b></button>${mg.has(id) ? ` <em class="tag mgr">🧑‍💼 ${esc(mg.get(id))}</em>` : ''}</td>
        <td>${P}</td><td>${W}</td><td>${D}</td><td>${L}</td><td>${GF}</td><td>${GA}</td><td>${GF - GA}</td><td><b>${Pts}</b></td><td class="frm">${[...form].map(x => `<i class="${x === 'V' ? 'v' : x === 'D' ? 'd' : 'e'}"></i>`).join('')}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted fleg"><i class="zn ucl"></i> Top 4 · <i class="zn uel"></i> 5º e 6º · <i class="zn rel"></i> zona da degola (só para orgulho: não tem rebaixamento)${s.club && s.club.lg === lg ? ` · <b class="gold">— meta da sua diretoria: ${esc(s.club.goal.t.toLowerCase())}</b>` : ''}</p></div>`;
  }

  // ---------------------------------------------------------------- calendário

  calHTML() {
    const s = this.st, c = s.club;
    const r = this.calR == null ? Math.max(0, Math.min(s.rounds - 1, s.round - 1)) : this.calR, lg = this.lg;
    const key = `fx${lg}${r}${s.round}`, d = this.extra[key];
    if (!d) this.q('fixtures', { lg, r }).then(x => { this.extra[key] = x; this.render(); });
    return `<div class="fc-grid"><section class="fcard"><h4>📅 Jogos ${DO(c.id)} ${esc(c.name)}</h4><div class="fcal">${c.cal.map(([w, o, gf, ga], k) => `<div class="fcal-r ${k === s.round ? 'now' : ''}"><small>${k + 1}</small><span>${w === 'c' ? '🏠' : '✈️'}</span>${this.crest(o)}<b>${this.cn(o)}</b>${gf == null ? '' : `<em class="fr ${gf > ga ? 'v' : gf < ga ? 'd' : 'e'}">${gf}-${ga}</em>`}</div>`).join('')}</div></section>
      <section class="fcard"><h4>Rodada ${r + 1} <span class="fchips inl">${['pl', 'sa'].map(k => `<button class="fchip ${lg === k ? 'sel' : ''}" data-lg="${k}">${LG[k].short}</button>`).join('')}</span></h4>
        <div class="fstep"><button class="btn btn-ghost btn-sm" data-calr="${r - 1}" ${r <= 0 ? 'disabled' : ''}>‹</button><b>${r + 1}/${s.rounds}</b><button class="btn btn-ghost btn-sm" data-calr="${r + 1}" ${r >= s.rounds - 1 ? 'disabled' : ''}>›</button></div>
        ${d ? d.games.map(g => `<div class="fres"><span class="fr-h">${this.cn(g.h)} ${this.crest(g.h)}</span><b>${g.gh == null ? '×' : `${g.gh} - ${g.ga}`}</b><span class="fr-a">${this.crest(g.a)} ${this.cn(g.a)}</span>${g.goals.length ? `<small>${g.goals.map(([m, sd, n]) => `${sd === 'h' ? '⚽' : '⚽'} ${esc(n)} ${m}'`).join(' · ')}</small>` : ''}</div>`).join('') : '<p class="muted">carregando…</p>'}</section></div>`;
  }

  // ---------------------------------------------------------------- notícias e propostas

  newsHTML() {
    const s = this.st, offers = s.offers.filter(o => !o.mine), mine = s.offers.filter(o => o.mine);
    return `<div class="fc-grid">${offers.length ? `<section class="fcard fc-wide"><h4>📨 Propostas pelos seus jogadores</h4>${offers.map(o => this.offerRow(o)).join('')}<p class="muted">Propostas vencem em 2 rodadas (ou quando a janela fecha).</p></section>` : ''}
      ${mine.length ? `<section class="fcard fc-wide"><h4>📤 Suas propostas</h4>${mine.map(o => `<div class="fo-row"><span>${esc(o.pn)} (${this.cn(o.to)}) · ${eur(o.fee)}</span><button class="btn btn-ghost btn-sm" data-cancel="${o.id}">Cancelar</button></div>`).join('')}</section>` : ''}
      <section class="fcard fc-wide"><h4>📰 Jornal dos Crias</h4>${this.newsList(s.news)}</section></div>`;
  }

  renderLive() {
    const s = this.st, b = $('#fut-body');
    if (!b._live) { b._h = null; b._live = true; b.innerHTML = `<div class="fl-wrap"><div class="fl-main"><div id="fl-score"></div><div id="fl-half"></div><div class="fl-tog" id="fl-tog"></div><div id="fl-subs"></div><div class="fl-pitch" id="fl-pitch"><canvas id="fl-cv"></canvas><div class="fl-ev" id="fl-ev"></div></div><div class="fl-feed" id="fl-feed"></div></div><div class="fl-side" id="fl-side"></div></div>`; }
    const M = s.mine;
    const set = (id, h) => { const el = document.getElementById(id); if (el && el._h !== h) { el._h = h; el.innerHTML = h; } };
    if (M) {
      const H = this.club(M.h), A = this.club(M.a);
      set('fl-score', `<div class="fl-sb"><span class="fl-t">${this.crest(M.h, true)}<b>${esc(H.name)}</b></span><span class="fl-g">${M.gh}<i>${M.done ? 'FIM' : s.phase === 'half' ? 'INT' : M.min + "'"}</i>${M.ga}</span><span class="fl-t r"><b>${esc(A.name)}</b>${this.crest(M.a, true)}</span></div>
        <div class="fl-stats"><span>Posse <b>${Math.round(M.st.ps[0] / Math.max(1, M.st.ps[0] + M.st.ps[1]) * 100)}%</b> × <b>${Math.round(M.st.ps[1] / Math.max(1, M.st.ps[0] + M.st.ps[1]) * 100)}%</b></span><span>Finalizações <b>${M.st.sh[0]}</b> × <b>${M.st.sh[1]}</b></span><span>No gol <b>${M.st.on[0]}</b> × <b>${M.st.on[1]}</b></span></div>`);
      set('fl-half', s.phase === 'half' && this.halfOpen !== false ? this.halfHTML(M) : '');
      set('fl-tog', `<button class="fchip ${this.view2d ? 'sel' : ''}" data-v2d="1">📺 2D</button><button class="fchip ${!this.view2d ? 'sel' : ''}" data-v2d="0">📝 Texto ao vivo</button>${!M.done ? `<button class="fchip" data-a="subs">🔄 Substituir (${M.subs[M.side]}/5)</button>` : ''}${s.phase === 'half' && this.halfOpen === false ? '<button class="fchip" data-a="halfopen">⏸ Painel do intervalo</button>' : ''}<span class="sp"></span>${STYLES.map(([k, n]) => `<button class="fchip sm ${s.club.tactic.style === k ? 'sel' : ''}" data-style="${k}" title="${n}">${n.split(' ')[0]}</button>`).join('')}`);
      $('#fl-pitch').hidden = !this.view2d;
      set('fl-feed', this.feedHTML(M, !this.view2d));
      set('fl-subs', this.subOpen && !M.done && s.phase !== 'half' ? this.subsHTML(M) : '');
      if (this.view2d) this.start2d(); else this.stop2d();
    } else {
      set('fl-score', s.lastRes ? '<div class="fl-sb"><b>Rodada encerrada</b></div>' : ''); set('fl-tog', ''); set('fl-feed', ''); set('fl-subs', ''); set('fl-half', ''); $('#fl-pitch').hidden = true; this.stop2d();
    }
    const live = s.live, last = s.lastRes;
    const side = ['pl', 'sa'].map(lg => {
      const games = live ? live[lg] : last ? last.res[lg].map(([h, a, gh, ga]) => ({ h, a, gh, ga, done: true, ev: [] })) : [];
      return `<div class="fl-lg"><h4>${LG[lg].flag} ${LG[lg].name}</h4>${games.map(g => `<div class="fl-g1 ${s.club && (g.h === s.club.id || g.a === s.club.id) ? 'me' : ''}"><span class="h">${esc(this.club(g.h).short)} ${this.crest(g.h)}</span><b>${g.gh} - ${g.ga}</b><span>${this.crest(g.a)} ${esc(this.club(g.a).short)}</span>${g.ev.length ? `<small>${g.ev.slice(-4).map(e => `${e.t === 'gol' ? '⚽' : '🟥'} ${esc(e.n.split(' ').slice(-1)[0])} ${e.m}'`).join(' · ')}</small>` : ''}</div>`).join('')}</div>`;
    }).join('');
    set('fl-side', side);
  }

  feedHTML(M, full) {
    const H = this.club(M.h), A = this.club(M.a), tn = sd => esc(sd === 'h' ? H.short : A.short);
    const line = e => {
      if (e.t === 'gol') return `<p class="g ${e.s === M.side ? 'my' : ''}"><b>${e.m}'</b> ⚽ <b>GOOOL ${DO(e.s === 'h' ? M.h : M.a)} ${esc((e.s === 'h' ? H : A).name)}!</b> ${esc(e.n)}${e.as ? ` (passe de ${esc(e.as)})` : ''}</p>`;
      if (e.t === 'defesa') return `<p><b>${e.m}'</b> 🧤 ${esc(e.n)} chuta e o goleiro defende.</p>`;
      if (e.t === 'fora') return `<p><b>${e.m}'</b> 💨 ${esc(e.n)} (${tn(e.s)}) manda para fora.</p>`;
      if (e.t === 'trave') return `<p><b>${e.m}'</b> 🥅 NA TRAVE! ${esc(e.n)} (${tn(e.s)}) quase marca.</p>`;
      if (e.t === 'amar') return `<p><b>${e.m}'</b> 🟨 Amarelo para ${esc(e.n)} (${tn(e.s)}).</p>`;
      if (e.t === 'verm') return `<p class="r"><b>${e.m}'</b> 🟥 ${e.two ? 'Segundo amarelo: ' : ''}${esc(e.n)} (${tn(e.s)}) expulso!</p>`;
      if (e.t === 'lesao') return `<p><b>${e.m}'</b> 🩹 ${esc(e.n)} (${tn(e.s)}) se machuca (${e.r} rodada${e.r > 1 ? 's' : ''} fora).</p>`;
      if (e.t === 'sub') return `<p class="s"><b>${e.m}'</b> 🔄 ${tn(e.s)}: entra ${esc(e.n)}, sai ${esc(e.o)}.</p>`;
      return '';
    };
    const ev = M.ev.slice().reverse().filter(e => full || ['gol', 'verm', 'sub', 'lesao'].includes(e.t));
    const team = (xi, sd) => `<div class="fl-xi"><h5>${this.crest(sd === 'h' ? M.h : M.a)} ${tn(sd)}</h5>${xi.filter(Boolean).map(p => `<span class="${p.off ? 'off' : ''}"><i class="fpos ${p.pos}">${p.pos[0]}</i>${esc(p.n.split(' ').slice(-1)[0])}${p.g ? ' ⚽'.repeat(p.g) : ''}${p.y ? ' 🟨' : ''}${p.off ? ' 🟥' : ''}<em>${p.rt.toFixed(1)}</em></span>`).join('')}</div>`;
    return `<div class="fl-lines">${ev.map(line).join('') || `<p class="muted">${M.min ? 'Jogo truncado no meio de campo…' : 'Bola rolando!'}</p>`}${M.min ? '' : ''}</div>${full ? `<div class="fl-xis">${team(M.hx, 'h')}${team(M.ax, 'a')}</div>` : ''}`;
  }

  subsHTML(M) {
    const xi = M.side === 'h' ? M.hx : M.ax, bench = M.side === 'h' ? M.hb : M.ab;
    return `<div class="fcard fl-subp"><h4>🔄 Substituição · ${M.subs[M.side]}/5 ${this.subOut ? '· agora escolha quem entra' : '· escolha quem sai'}</h4>
      <div class="fbench">${xi.filter(p => p && !p.off).map(p => `<button class="fbn ${this.subOut === p.id ? 'sel' : ''}" data-sout="${p.id}"><span class="fpos ${p.pos}">${p.pos}</span>${esc(p.n)}<small>${p.fit}% · ${p.rt.toFixed(1)}</small></button>`).join('')}</div>
      ${this.subOut ? `<h4>Entra:</h4><div class="fbench">${bench.filter(p => p && !M.used.includes(p.id)).map(p => `<button class="fbn" data-sin="${p.id}"><span class="fpos ${p.pos}">${p.pos}</span><span class="fovr ${ovrCls(p.ovr)}">${p.ovr}</span>${esc(p.n)}</button>`).join('') || '<small class="muted">Ninguém disponível no banco.</small>'}</div>` : ''}
      <button class="btn btn-ghost btn-sm" data-a="subs">Fechar</button></div>`;
  }

  // campinho 2D: só o jogo do próprio cria

  start2d() { if (this.raf) return; const loop = () => { this.raf = requestAnimationFrame(loop); this.draw2d(); }; this.raf = requestAnimationFrame(loop); }

  stop2d() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }

  // ---------- campinho 2D: jogadores correm, a bola passa de pé em pé, chute com curva, comemoração e torcida ----------
  draw2d() {
    const cv = document.getElementById('fl-cv'), M = this.st && this.st.mine; if (!cv || !M) { this.stop2d(); return; }
    const box = cv.parentElement, W = box.clientWidth, Hh = Math.round(W * 0.62), dpr = Math.min(2, devicePixelRatio || 1);
    if (!W) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); cv.style.height = Hh + 'px'; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const now = performance.now(), key = M.h + M.a;
    if (!this.pit || this.pit.key !== key) this.pit = { key, ps: {}, ball: { x: 0.5, y: 0.5, z: 0 }, path: [], lastMin: -1, minDt: 900, minAt: now, cele: null, crowd: [], last: now, flash: 0 };
    const S = this.pit, dt = Math.min(0.05, (now - S.last) / 1000); S.last = now;
    const [KH, KA] = kitsFor(M.h, M.a);
    // nova jogada chegou do servidor: monta o caminho da bola
    if (M.min !== S.lastMin) { if (S.lastMin >= 0) S.minDt = Math.max(300, Math.min(2000, S.minDt * 0.6 + (now - S.minAt) * 0.4)); S.minAt = now; S.lastMin = M.min; this.plan(M, now); }
    const st = this.st.phase === 'half' || M.done;
    // ---- estádio, torcida e gramado
    const m = Math.round(W * 0.045), top = Math.round(Hh * 0.08), fw = W - 2 * m, fh = Hh - 2 * top, X = x => m + x * fw, Y = y => top + y * fh;
    g.fillStyle = '#16251c'; g.fillRect(0, 0, W, Hh);
    if (!S.crowd.length) for (let i = 0; i < 260; i++) { const t = i < 130, home = Math.random() < 0.72; S.crowd.push([Math.random(), t ? Math.random() * 0.8 : 0.2 + Math.random() * 0.8, t, home, Math.random() * 6]); }
    const jump = S.cele && now < S.cele.until ? 1 : 0;
    for (const [cx, cy, t, home, ph] of S.crowd) {
      const k = home ? KH : KA, yy = t ? cy * (top - 4) : Hh - top + 4 + cy * (top - 6);
      const hop = jump && (S.cele.side === 'h') === home ? Math.abs(Math.sin(now / 120 + ph)) * 3 : Math.sin(now / 900 + ph) * 0.4;
      g.fillStyle = (ph > 3 ? k[0] : k[1]); g.globalAlpha = 0.85; g.fillRect(cx * W, yy - hop, 2.6, 2.6);
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#2f8f46' : '#2a8340'; g.fillRect(X(i / 14), top, fw / 14 + 1, fh); }
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2;
    g.strokeRect(X(0), Y(0), fw, fh); g.beginPath(); g.moveTo(X(0.5), Y(0)); g.lineTo(X(0.5), Y(1)); g.stroke();
    g.beginPath(); g.arc(X(0.5), Y(0.5), fh * 0.15, 0, 7); g.stroke();
    for (const s2 of [0, 1]) {
      const bx = s2 ? X(1) - fw * 0.15 : X(0), bw = fw * 0.15; g.strokeRect(bx, Y(0.2), bw, fh * 0.6); g.strokeRect(s2 ? X(1) - fw * 0.055 : X(0), Y(0.36), fw * 0.055, fh * 0.28);
      // gol com rede
      const gx = s2 ? X(1) : X(0) - fw * 0.025; g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(gx, Y(0.44), fw * 0.025, fh * 0.12);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.6; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(gx, Y(0.44 + k * 0.03)); g.lineTo(gx + fw * 0.025, Y(0.44 + k * 0.03)); g.stroke(); }
      g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.strokeRect(gx, Y(0.44), fw * 0.025, fh * 0.12); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.8)';
    }
    // ---- bola segue o caminho planejado
    const B = S.ball;
    while (S.path.length && now >= S.path[0].t1) { const seg = S.path.shift(); B.x = seg.x1; B.y = seg.y1; B.z = 0; if (seg.onEnd) seg.onEnd(); }
    if (S.path.length && now >= S.path[0].t0) {
      const s = S.path[0], u = Math.min(1, (now - s.t0) / (s.t1 - s.t0)), e = s.shot ? u : u * (2 - u);
      const cx = (s.x0 + s.x1) / 2 + s.cx, cy = (s.y0 + s.y1) / 2 + s.cy;
      B.x = (1 - e) * (1 - e) * s.x0 + 2 * (1 - e) * e * cx + e * e * s.x1; B.y = (1 - e) * (1 - e) * s.y0 + 2 * (1 - e) * e * cy + e * e * s.y1; B.z = Math.sin(Math.PI * u) * s.h;
    } else if (st) { B.x += (0.5 - B.x) * 0.04; B.y += (0.5 - B.y) * 0.04; }
    // ---- jogadores: base da formação, time sobe e desce com a bola, os mais perto correm atrás dela
    const sides = [['h', M.hx, M.hf, KH], ['a', M.ax, M.af, KA]], all = [];
    for (const [sd, xi, form] of sides) {
      const f = FORMS[form] || FORMS['4-3-3'], lines = [1, f[0], f[1], f[2]], home = sd === 'h', poss = S.poss === (home ? 0 : 1);
      let k = 0;
      lines.forEach((n, li) => { for (let j = 0; j < n; j++) {
        const p = xi[k++]; if (!p) continue;
        let bx = li === 0 ? 0.035 : [0, 0.22, 0.42, 0.6][li], by = (j + 1) / (n + 1);
        bx += ((home ? B.x : 1 - B.x) - 0.5) * (li === 0 ? 0.06 : 0.42) + (poss ? 0.05 : -0.03); by += ((B.y - by) * (li === 0 ? 0.3 : 0.22));
        let tx = home ? bx : 1 - bx, ty = by;
        const cel = S.cele && now < S.cele.until;
        if (cel && li > 0) { const cs = S.cele.side === sd; tx = cs ? S.cele.x + Math.sin(k * 2.1) * 0.05 : (home ? 0.35 : 0.65) + Math.sin(k) * 0.08; ty = cs ? S.cele.y + Math.cos(k * 1.7) * 0.05 : 0.5 + Math.cos(k * 1.3) * 0.25; }
        all.push({ p, sd, li, home, tx: Math.max(0.01, Math.min(0.99, tx)), ty: Math.max(0.02, Math.min(0.98, ty)) });
      } });
    }
    if (!(S.cele && now < S.cele.until) && !st) for (const sd of ['h', 'a']) {
      all.filter(o => o.sd === sd && o.li > 0 && !o.p.off).sort((a, b) => Math.hypot(a.tx - B.x, a.ty - B.y) - Math.hypot(b.tx - B.x, b.ty - B.y)).slice(0, 2).forEach((o, i) => { o.tx = B.x + (i ? (o.home ? -0.05 : 0.05) : 0); o.ty = B.y + (i ? 0.04 : 0); o.chase = 1; });
    }
    const R = Math.max(5, W / 78);
    for (const o of all) {
      const P = S.ps[o.p.id] || (S.ps[o.p.id] = { x: o.tx, y: o.ty, vx: 0, vy: 0, ph: Math.random() * 6 });
      if (o.p.off) { P.x += ((o.home ? -0.02 : 1.02) - P.x) * 0.02; }
      const ax = (o.tx - P.x) * 6 - P.vx * 3.2, ay = (o.ty - P.y) * 6 - P.vy * 3.2;
      P.vx += ax * dt; P.vy += ay * dt; const sp = Math.hypot(P.vx, P.vy), mx = o.chase ? 0.34 : 0.24;
      if (sp > mx) { P.vx *= mx / sp; P.vy *= mx / sp; }
      P.x += P.vx * dt; P.y += P.vy * dt; P.ph += sp * dt * 60;
      o.P = P; o.sp = sp;
    }
    // sombras e jogadores (camisa com o desenho do uniforme)
    for (const o of all.sort((a, b) => a.P.y - b.P.y)) {
      const k = o.sd === 'h' ? KH : KA, gk = o.p.pos === 'GOL', x = X(o.P.x), y = Y(o.P.y);
      const hop = S.cele && now < S.cele.until && S.cele.side === o.sd && o.li > 0 ? Math.abs(Math.sin(now / 140 + o.P.ph)) * 5 : Math.abs(Math.sin(o.P.ph)) * Math.min(2, o.sp * 10);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x + 2, y + R * 0.8, R * 0.9, R * 0.35, 0, 0, 7); g.fill();
      if (o.p.off) g.globalAlpha = 0.35;
      this.shirt(g, x, y - hop, R, gk ? (o.sd === 'h' ? ['#f2c200', '#111111', 's'] : ['#21c26b', '#111111', 's']) : k);
      g.globalAlpha = 1;
    }
    // bola com sombra e altura
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(X(B.x) + 2, Y(B.y) + 3, R * 0.5, R * 0.22, 0, 0, 7); g.fill();
    const br = R * 0.5 * (1 + B.z * 0.9);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(B.x), Y(B.y) - B.z * 26, br, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#222'; g.beginPath(); g.arc(X(B.x), Y(B.y) - B.z * 26, br * 0.35, 0, 7); g.fill();
    // nome de quem está com a bola
    const own = all.filter(o => !o.p.off && o.li >= 0).sort((a, b) => Math.hypot(a.P.x - B.x, a.P.y - B.y) - Math.hypot(b.P.x - B.x, b.P.y - B.y))[0];
    if (own && !st && Math.hypot(own.P.x - B.x, own.P.y - B.y) < 0.06) { g.font = '600 12px Outfit, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillText(own.p.n.split(' ').slice(-1)[0], X(own.P.x), Y(own.P.y) - R - 6); g.shadowBlur = 0; }
    if (S.flash > now) { g.fillStyle = `rgba(255,240,180,${(S.flash - now) / 900 * 0.35})`; g.fillRect(0, 0, W, Hh); }
    const lastEv = M.ev[M.ev.length - 1], ev = document.getElementById('fl-ev');
    const txt = lastEv && M.min - lastEv.m <= 1 ? ({ gol: '⚽ GOOOL! ' + lastEv.n, defesa: '🧤 Que defesa!', trave: '🥅 Na trave!', fora: '💨 Pra fora', amar: '🟨 ' + lastEv.n, verm: '🟥 ' + lastEv.n, lesao: '🩹 ' + lastEv.n, sub: '🔄 ' + lastEv.n }[lastEv.t] || '') : this.st.phase === 'half' ? '⏸ Intervalo' : M.done ? 'Fim de jogo' : '';
    if (ev && ev.textContent !== txt) { ev.textContent = txt; ev.classList.toggle('show', !!txt); ev.classList.toggle('goal', !!lastEv && lastEv.t === 'gol' && !!txt); }
  }

  modal(h, wide) { const m = $('#fut-modal'); m.innerHTML = `<div class="fmb ${wide ? 'wide' : ''}">${h}</div>`; m.classList.add('show'); }

  closeModal() { const m = $('#fut-modal'); if (m) { m.classList.remove('show'); m.innerHTML = ''; } }

  // ---------------------------------------------------------------- cliques

  async onClick(e) {
    const s = this.st, t = e.target, d = sel => t.closest(sel);
    if (t.id === 'fut-modal' || d('[data-close]')) { this.closeModal(); return; }
    if (this.dragged && performance.now() - this.dragged < 300) return;
    let el;
    if ((el = d('[data-tut]'))) { const v = el.dataset.tut; this.tutorial(v === 'skip' ? 99 : Number(v)); return; }
    if ((el = d('[data-alert]'))) { const a = el.dataset.alert; if (a === 'auto') this.send('auto'); else if (a.startsWith('tab:')) { this.tab = a.slice(4); this.render(); } else if (a.startsWith('p:')) this.playerModal(a.slice(2)); return; }
    if ((el = d('[data-hs]'))) { const r = await this.send('sub', { out: el.dataset.hs, in: el.dataset.hi }); if (!r.error) play('pop'); return; }
    if ((el = d('[data-bf]'))) { this.bidFee = Math.max(100000, (this.bidFee || 0) + Number(el.dataset.bf)); const v = document.getElementById('fbid-v'); if (v) v.textContent = eur(this.bidFee); play('click'); return; }
    if ((el = d('[data-tab]'))) { this.tab = el.dataset.tab; this.sel = null; this.closeModal(); play('click'); this.render(); $('#fut-body').scrollTop = 0; return; }
    if ((el = d('[data-pick]'))) { const r = await this.send('pick', { club: el.dataset.pick }); if (!r.error) { play('fanfare'); this.tab = 'club'; this.flash('Novo técnico!', true); } return; }
    if ((el = d('[data-bid]'))) { this.bid(el.dataset.bid, Number(el.dataset.ask)); return; }
    if ((el = d('[data-club]'))) { this.clubModal(el.dataset.club); return; }
    if ((el = d('[data-offer]'))) { const acc = el.dataset.acc === '1'; if (acc && !confirm('Vender o jogador por esse valor?')) return; this.send('offer', { id: el.dataset.offer, accept: acc }); return; }
    if ((el = d('[data-cancel]'))) { this.send('cancel', { id: el.dataset.cancel }); return; }
    if ((el = d('[data-form]'))) { this.send('tactic', { form: el.dataset.form }); return; }
    if ((el = d('[data-style]'))) { this.send('tactic', { style: el.dataset.style }); return; }
    if ((el = d('[data-pf]'))) { this.pf = el.dataset.pf; this.render(); return; }
    if ((el = d('[data-lg]'))) { this.lg = el.dataset.lg; this.render(); return; }
    if ((el = d('[data-tsub]'))) { this.tsub = el.dataset.tsub; this.render(); return; }
    if ((el = d('[data-calr]'))) { this.calR = Number(el.dataset.calr); this.render(); return; }
    if ((el = d('[data-tk]'))) { this.send('ticket', { v: s.club.ticket + Number(el.dataset.tk) }); return; }
    if ((el = d('[data-mpos]'))) { this.mkt.pos = el.dataset.mpos; this.search(); return; }
    if ((el = d('[data-mlg]'))) { this.mkt.lg = el.dataset.mlg; this.search(); return; }
    if ((el = d('[data-v2d]'))) { this.view2d = el.dataset.v2d === '1'; this.render(); return; }
    if ((el = d('[data-sout]'))) { this.subOut = el.dataset.sout; this.render(); return; }
    if ((el = d('[data-sin]'))) { const r = await this.send('sub', { out: this.subOut, in: el.dataset.sin }); if (!r.error) { this.subOut = null; this.subOpen = false; } this.render(); return; }
    if ((el = d('[data-sw]'))) {
      const id = el.dataset.sw;
      if (!this.sel) { this.sel = id; this.render(); return; }
      if (this.sel === id) { this.sel = null; this.render(); return; }
      const a = this.sel; this.sel = null; this.send('swap', { a, b: id }); this.render(); return;
    }
    if ((el = d('tr[data-p]'))) { this.playerModal(el.dataset.p); return; }
    if ((el = d('[data-a]'))) {
      const a = el.dataset.a, v = el.dataset.v, pid = el.dataset.p;
      if (a === 'sit') { const r = await this.app.emit('table:sit', {}); if (r.error) this.app.toast(r.error, true); return; }
      if (a === 'start') { const r = await this.app.emit('table:start'); if (r.error) this.app.toast(r.error, true); else play('win'); return; }
      if (a === 'ready') { const me = s.seats[s.you]; this.send('ready', { on: s.phase === 'half' ? true : !s.ready.includes(me.pid) }); return; }
      if (a === 'bidgo') { const r = await this.send('bid', { pid: this.bidP.id, fee: this.bidFee }); if (!r.error) { this.app.toast(`Proposta enviada: ${eur(this.bidFee)}`); play('chip'); if (this.mkt.res) this.mkt.res = this.mkt.res.filter(p => p.id !== this.bidP.id || this.club(p.cl).mgr); this.closeModal(); this.render(); } return; }
      if (a === 'renew') { this.renewModal(pid); return; }
      if (a === 'renewgo') { const r = await this.send('renew', { pid, years: Number(v) }); if (!r.error) { play('win'); this.closeModal(); } return; }
      if (a === 'loan') { if (confirm('Emprestar até o fim da temporada para um clube menor? Ele joga mais e volta melhor.')) { const r = await this.send('loan', { pid }); if (!r.error) this.closeModal(); } return; }
      if (a === 'summary') { this.summaryModal(); return; }
      if (a === 'tut') { this.tutorial(0); return; }
      if (a === 'halfclose') { this.halfOpen = false; this.render(); return; }
      if (a === 'halfopen') { this.halfOpen = true; this.render(); return; }
      if (a === 'subs2') { this.halfOpen = false; this.subOpen = true; this.subOut = null; this.render(); return; }
      if (a === 'skip') { if (confirm('Começar a rodada agora, sem esperar o tempo do escritório?')) this.send('skip'); return; }
      if (a === 'office') { this.send('speed', { office: Number(v) }); return; }
      if (a === 'speedv') { this.send('speed', { v }); return; }
      if (a === 'press') { this.send('tactic', { press: !s.club.tactic.press }); return; }
      if (a === 'autosub') { this.send('tactic', { autoSub: !s.club.autoSub }); return; }
      if (a === 'auto') { this.send('auto'); return; }
      if (a === 'search') { const qi = $('#fm-q'); if (qi) this.mkt.q = qi.value; this.search(); return; }
      if (a === 'mlist') { this.mkt.list = !this.mkt.list; this.search(); return; }
      if (a === 'reload') { this.extra = {}; this.render(); return; }
      if (a === 'subs') { this.subOpen = !this.subOpen; this.subOut = null; this.render(); return; }
      if (a === 'promote') { const r = await this.send('promote', { pid }); if (!r.error) { play('win'); this.closeModal(); } return; }
      if (a === 'release') { if (confirm('Dispensar esse garoto da base?')) { await this.send('release', { pid }); this.closeModal(); } return; }
      if (a === 'demote') { await this.send('demote', { pid }); this.closeModal(); return; }
      if (a === 'list') { await this.send('list', { pid }); this.closeModal(); return; }
      if (a === 'sell') { if (confirm(`Vender agora por ${eur(Number(el.dataset.fee))} para um clube do computador?`)) { const r = await this.send('sell', { pid }); if (!r.error) { play('chip'); this.closeModal(); } } return; }
      if (a === 'build') { if (confirm(`Ampliar o estádio em ${Number(v).toLocaleString('pt-BR')} lugares?`)) this.send('build', { seats: Number(v) }); return; }
      if (a === 'upgrade') { this.send('upgrade', { what: v }); return; }
      if (a === 'quit') { if (confirm(`Largar ${OA(s.club.id)} ${s.club.name}? O clube volta para o computador e você pode escolher outro.`)) this.send('quit'); return; }
    }
  }

  onChange(e) {
    if (e.target.id === 'fm-max') { this.mkt.max = Number(e.target.value); this.search(); }
    if (e.target.id === 'fm-age') { this.mkt.age = Number(e.target.value); this.search(); }
  }

  deactivate() { this.stop2d(); clearInterval(this.clock); this.clock = null; this.closeModal(); }

  moodPill(ico, v) { const c = v >= 70 ? '#3ddc84' : v >= 45 ? '#f6c453' : v >= 25 ? '#ff9b5b' : '#ff5b5b'; return `<span class="fmood" style="--c:${c}"><i>${ico}</i><b>${v}%</b></span>`; }

  moodBar(lab, v, txt) { const c = v >= 70 ? '#3ddc84' : v >= 45 ? '#f6c453' : v >= 25 ? '#ff9b5b' : '#ff5b5b'; return `<div class="fmb2"><span>${lab}</span><div class="fmb2-b"><i style="width:${v}%;background:${c}"></i></div><b style="color:${c}">${v}%</b><small>${txt}</small></div>`; }

  // avisos do escritório: o que precisa de atenção, com um botão para resolver
  alerts() {
    const s = this.st, c = s.club, out = [], P = id => c.squad.find(p => p.id === id);
    if (!c || s.phase !== 'office') return out;
    const xi = c.xi.map(P).filter(Boolean);
    const bad = xi.filter(p => p.inj || p.sus);
    if (bad.length) out.push(['🚑', `${bad.map(p => `<b>${esc(p.n)}</b> ${p.inj ? 'machucado' : 'suspenso'}`).join(', ')} no time titular`, 'auto', 'Escalar o melhor time']);
    const tired = xi.filter(p => p.fit < 75 && !p.inj);
    if (tired.length >= 2) out.push(['🥵', `${tired.length} titulares cansados (${tired.slice(0, 3).map(p => esc(p.n.split(' ').slice(-1)[0]) + ' ' + p.fit + '%').join(', ')})`, 'auto', 'Escalar descansados']);
    else if (tired.length === 1) out.push(['🥵', `<b>${esc(tired[0].n)}</b> está cansado (${tired[0].fit}%)`, 'tab:tactic', 'Ver tática']);
    const offers = s.offers.filter(o => !o.mine);
    if (offers.length) out.push(['📨', `${offers.length} proposta${offers.length > 1 ? 's' : ''} esperando a sua resposta`, 'tab:news', 'Responder']);
    for (const p of c.squad.filter(x => x.wo)) out.push(['😤', `<b>${esc(p.n)}</b> quer sair (moral ${p.mor})`, 'p:' + p.id, 'Conversar']);
    const ending = c.squad.filter(p => p.ct <= 1);
    if (ending.length && s.round >= 18) out.push(['📝', `${ending.length} contrato${ending.length > 1 ? 's' : ''} acaba${ending.length > 1 ? 'm' : ''} no fim da temporada: ${ending.slice(0, 3).map(p => esc(p.n)).join(', ')}${ending.length > 3 ? '…' : ''}`, 'p:' + ending.sort((a, b) => b.ovr - a.ovr)[0].id, 'Renovar']);
    const gem = c.youth.filter(p => p.age >= 16 && p.pot >= 82);
    if (gem.length) out.push(['💎', `${gem.length === 1 ? `<b>${esc(gem[0].n)}</b> (potencial ${gem[0].pot}) pode subir` : `${gem.length} joias na base podem subir`}`, 'tab:youth', 'Ver a base']);
    if (c.cash < 0) out.push(['💸', `Caixa no vermelho (${eur(c.cash)}): a diretoria não gosta`, 'tab:squad', 'Vender alguém']);
    if (s.win.last) out.push(['🔥', 'Último dia da janela: depois desta rodada o mercado fecha', 'tab:market', 'Mercado']);
    if (c.board < 30) out.push(['🏛️', `A diretoria está insatisfeita (${c.board}%). Meta: ${esc(c.goal.t.toLowerCase())}`, 'tab:table', 'Ver tabela']);
    return out;
  }

  posMove(a, b) { if (this.st && this.st.club && this.st.club.sum && this.st.club.sum.r === 1) return `começou a temporada em ${b}º`; return a === b ? `➖ continua em ${b}º` : b < a ? `<b class="pos">▲ subiu para ${b}º</b> (era ${a}º)` : `<b class="neg">▼ caiu para ${b}º</b> (era ${a}º)`; }

  newsList(arr) {
    return arr.map(n => n.h ? `<div class="fhead"><small>JORNAL DOS CRIAS · T${String(n.s || this.st.season).slice(2)} R${n.r}</small><b>${esc(n.t.replace(/^📰\s*/, ''))}</b></div>` : `<p class="fn"><small>R${n.r}</small> ${esc(n.t)}</p>`).join('') || '<p class="muted">Nada por enquanto.</p>';
  }

  summaryModal() {
    const s = this.st, c = s.club; if (!c || !c.sum) return;
    const m = c.sum, nx = s.round < s.rounds ? c.cal[s.round] : null, tab = s.tables[c.lg];
    const npos = nx ? tab.findIndex(r => r[0] === nx[1]) + 1 : 0, nrow = nx ? tab.find(r => r[0] === nx[1]) : null;
    const heads = s.news.filter(n => n.h && n.r === m.r + 0 || (n.h && n.r === m.r)).slice(0, 4);
    this.modal(`<h3>📋 Resumo da rodada ${m.r}</h3>
      <div class="fsum-res ${m.gf > m.ga ? 'v' : m.gf < m.ga ? 'd' : 'e'}">${this.crest(m.home ? c.id : m.opp, true)}<b>${m.home ? m.gf : m.ga} x ${m.home ? m.ga : m.gf}</b>${this.crest(m.home ? m.opp : c.id, true)}<span>${m.gf > m.ga ? 'VITÓRIA' : m.gf < m.ga ? 'DERROTA' : 'EMPATE'}</span></div>
      <div class="fsum-g"><div><small>Tabela</small><p>${this.posMove(m.prev, m.pos)}</p></div><div><small>Dinheiro da rodada</small><p class="${m.net < 0 ? 'neg' : 'pos'}">${m.net >= 0 ? '+' : ''}${eur(m.net)}${m.pub ? `<br><small class="muted">🎟️ ${m.pub.toLocaleString('pt-BR')} no estádio</small>` : ''}</p></div>
        <div><small>Quem jogou bem</small><p>${m.best.map(([n, r], k) => `${['🥇', '🥈', '🥉'][k]} ${esc(n)} <b>${r.toFixed(1)}</b>`).join('<br>')}</p></div>
        <div><small>Satisfação</small><p>🏛️ ${m.board}% · 📣 ${m.fans}%</p></div></div>
      ${nx ? `<div class="fsum-next"><small>Próximo adversário</small><p>${nx[0] === 'c' ? '🏠' : '✈️'} ${this.crest(nx[1])} <b>${this.cn(nx[1])}</b> · ${npos}º com ${nrow ? nrow[7] : 0} pts · ${nrow ? [...nrow[8]].map(x => `<i class="fq ${x === 'V' ? 'v' : x === 'D' ? 'd' : 'e'}">${x}</i>`).join('') : ''}</p></div>` : ''}
      ${heads.length ? `<div class="fsum-h">${this.newsList(heads)}</div>` : ''}
      <div class="fm-btns"><button class="btn btn-primary" data-close>Bora pro escritório</button></div>`);
  }

  atBars(p, cmp) {
    return `<div class="fatb">${ATN.map(([a, n], k) => { if (k === 4 && p.pos !== 'GOL' && (!cmp || cmp.pos !== 'GOL')) return ''; const v = p.at[k], w = cmp ? cmp.at[k] : null;
      return `<div class="fatr"><span>${n}</span><div class="fatb-b"><i style="width:${v}%;background:${atCol(v)}"></i>${w != null ? `<em style="left:${w}%"></em>` : ''}</div><b>${v}</b>${w != null ? `<small class="${v > w ? 'pos' : v < w ? 'neg' : ''}">${v > w ? '+' : ''}${v - w}</small>` : ''}</div>`; }).join('')}</div>`;
  }

  async renewModal(id) {
    const c = this.st.club, p = c.squad.find(x => x.id === id); if (!p) return;
    const r = await this.q('renew', { pid: id }); if (r.error) return this.app.toast(r.error, true);
    this.modal(`<h3>✍️ Renovar com ${esc(p.n)}</h3><p class="muted">Hoje ganha ${eur(r.wage)} por rodada, contrato até ${this.st.season + r.ct}, moral ${r.mor}.${p.wo ? ' Ele quer sair: vai pedir bem mais.' : ''}</p>
      <div class="frn">${r.asks.map((w, k) => `<button class="frn-o" data-a="renewgo" data-p="${id}" data-v="${k + 1}" ${p.age >= 33 && k > 1 ? 'disabled' : ''}><b>${k + 1} ${k ? 'temporadas' : 'temporada'}</b><small>até ${this.st.season + k + 1}</small><span>${eur(w)}/rod.</span><em class="${w > r.wage ? 'neg' : ''}">${w > r.wage ? '+' : ''}${eur(w - r.wage)}</em></button>`).join('')}</div>
      <div class="fm-btns"><button class="btn btn-ghost" data-close>Agora não</button></div>`);
  }

  // arrastar e soltar na escalação (o toque em dois continua valendo)
  dragStart(e) {
    const src = e.target.closest('[data-sw]'); if (!src || e.button > 0) return;
    const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null;
    const move = ev => {
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      if (!ghost) { ghost = src.cloneNode(true); ghost.className += ' fghost'; document.body.appendChild(ghost); src.classList.add('fdrag'); }
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
      ghost.style.display = 'none'; const t = document.elementFromPoint(ev.clientX, ev.clientY); ghost.style.display = '';
      const o = t && t.closest('[data-sw]'); if (over && over !== o) over.classList.remove('fover'); over = o && o !== src ? o : null; if (over) over.classList.add('fover');
      ev.preventDefault();
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!ghost) return;
      ghost.remove(); src.classList.remove('fdrag'); if (over) over.classList.remove('fover');
      this.dragged = performance.now();
      if (over) { this.sel = null; play('pop'); this.send('swap', { a: src.dataset.sw, b: over.dataset.sw }); }
    };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  // intervalo: notas do primeiro tempo e sugestões de troca (35 s)
  halfHTML(M) {
    const xi = (M.side === 'h' ? M.hx : M.ax).filter(p => p && !p.off), bench = (M.side === 'h' ? M.hb : M.ab).filter(p => p && !M.used.includes(p.id));
    const gf = M.side === 'h' ? M.gh : M.ga, ga = M.side === 'h' ? M.ga : M.gh;
    const why = p => (p.inj ? '🩹 machucado' : p.y ? '🟨 pendurado' : p.fit < 70 ? `🥵 ${p.fit}% de físico` : p.rt < 6 ? `📉 nota ${p.rt.toFixed(1)}` : '');
    const used = new Set(), sug = [];
    xi.filter(p => p.pos !== 'GOL' && why(p)).sort((a, b) => a.rt - b.rt).forEach(p => {
      const inn = bench.filter(x => !used.has(x.id) && x.pos === p.pos).sort((a, b) => b.ovr - a.ovr)[0] || bench.filter(x => !used.has(x.id) && x.pos !== 'GOL').sort((a, b) => b.ovr - a.ovr)[0];
      if (inn && sug.length < 3 && M.subs[M.side] + sug.length < 5) { used.add(inn.id); sug.push([p, inn]); }
    });
    const tip = gf < ga ? '⚔️ Perdendo: que tal o estilo Ofensivo e mais um atacante?' : gf > ga ? '🛡️ Ganhando: o Contra-ataque ou o Defensivo seguram o placar.' : '⚖️ Empate: um meia descansado pode desequilibrar.';
    return `<div class="fcard fhalf"><h4>⏸ Intervalo · <span id="fh-left">${Math.ceil(Math.max(0, this.st.halfLeft - (performance.now() - this.at)) / 1000)}</span> s <small class="muted">${tip}</small><button class="btn btn-ghost btn-sm fh-x" data-a="halfclose">Fechar</button></h4>
      <div class="fh-g"><div><small>Notas do 1º tempo</small>${xi.slice().sort((a, b) => b.rt - a.rt).map(p => `<span class="fh-p"><i class="fpos ${p.pos}">${p.pos[0]}</i>${esc(p.n.split(' ').slice(-1)[0])}<em class="${p.rt >= 7 ? 'pos' : p.rt < 6 ? 'neg' : ''}">${p.rt.toFixed(1)}</em><small>${p.fit}%${p.y ? ' 🟨' : ''}</small></span>`).join('')}</div>
      <div><small>Sugestões de troca</small>${sug.length ? sug.map(([o, i]) => `<div class="fh-s"><span>⬇️ ${esc(o.n)} <small>${why(o)}</small></span><span>⬆️ ${esc(i.n)} <small>geral ${i.ovr}</small></span><button class="btn btn-primary btn-sm" data-hs="${o.id}" data-hi="${i.id}">Trocar</button></div>`).join('') : '<p class="muted">Tudo certo: ninguém cansado ou mal no jogo.</p>'}
        <div class="fchips" style="margin-top:8px">${STYLES.map(([k, n]) => `<button class="fchip sm ${this.st.club.tactic.style === k ? 'sel' : ''}" data-style="${k}">${n}</button>`).join('')}</div>
        <button class="btn btn-ghost btn-sm" data-a="subs2">🔄 Outra troca</button></div></div></div>`;
  }

  tickHalf() { const el = document.getElementById('fh-left'); if (el && this.st && this.st.phase === 'half') el.textContent = Math.ceil(Math.max(0, this.st.halfLeft - (performance.now() - this.at)) / 1000); }

  shirt(g, x, y, r, k) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.closePath(); g.fillStyle = k[0]; g.fill(); g.clip();
    g.fillStyle = k[1];
    if (k[2] === 'v') for (let i = -2; i <= 2; i += 2) g.fillRect(x + i * r * 0.42 - r * 0.2, y - r, r * 0.4, r * 2);
    else if (k[2] === 'h') g.fillRect(x, y - r, r, r * 2);
    else if (k[2] === 'l') { g.fillRect(x - r, y - r * 0.35, r * 0.45, r * 0.7); g.fillRect(x + r * 0.55, y - r * 0.35, r * 0.45, r * 0.7); }
    g.restore();
    g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = 1.6; g.strokeStyle = k[2] === 's' ? k[1] : 'rgba(0,0,0,.45)'; g.stroke();
  }

  // monta a jogada até o próximo minuto: toques de pé em pé e, se teve finalização, o chute com curva
  plan(M, now) {
    const S = this.pit, B = S.ball, T = M.ball || { x: 0.5, y: 0.5, side: 0 }, dur = S.minDt * 0.92;
    S.poss = T.side; S.path = [];
    const home = T.side === 0, ev = M.ev.filter(e => e.m === M.min && ['gol', 'defesa', 'fora', 'trave'].includes(e.t)).pop();
    let x = B.x, y = B.y, t = now;
    const seg = (x1, y1, d, o = {}) => { const len = Math.hypot(x1 - x, y1 - y); S.path.push({ x0: x, y0: y, x1, y1, t0: t, t1: t + d, cx: o.cx || 0, cy: o.cy || 0, h: o.h != null ? o.h : Math.min(0.6, len * 1.4) * (len > 0.25 ? 1 : 0.2), shot: o.shot, onEnd: o.onEnd }); t += d; x = x1; y = y1; };
    if (ev) {
      const gx = home ? 1.005 : -0.005, sx = home ? 0.78 + Math.random() * 0.08 : 0.22 - Math.random() * 0.08, sy = 0.3 + Math.random() * 0.4;
      seg((x + sx) / 2, (y + sy) / 2 + (Math.random() - 0.5) * 0.2, dur * 0.22);
      seg(sx, sy, dur * 0.2);
      const curve = (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.08);
      if (ev.t === 'gol') seg(home ? 1.02 : -0.02, 0.45 + Math.random() * 0.1, dur * 0.18, { cx: 0, cy: curve, h: 0.25, shot: 1, onEnd: () => { S.cele = { side: ev.s, until: performance.now() + 3200, x: home ? 0.93 : 0.07, y: Math.random() < 0.5 ? 0.08 : 0.92 }; S.flash = performance.now() + 900; } });
      else if (ev.t === 'trave') { seg(home ? 0.995 : 0.005, Math.random() < 0.5 ? 0.44 : 0.56, dur * 0.16, { cy: curve, h: 0.2, shot: 1 }); seg(home ? 0.86 : 0.14, 0.3 + Math.random() * 0.4, dur * 0.14, { h: 0.1 }); }
      else if (ev.t === 'defesa') { seg(home ? 0.97 : 0.03, 0.47 + Math.random() * 0.06, dur * 0.16, { cy: curve, h: 0.15, shot: 1 }); seg(home ? 0.9 : 0.1, Math.random() < 0.5 ? 0.25 : 0.75, dur * 0.14, { h: 0.15 }); }
      else seg(gx + (home ? 0.03 : -0.03), Math.random() < 0.5 ? 0.3 : 0.7, dur * 0.2, { cy: curve * 1.4, h: 0.45, shot: 1 });
      void gx;
    } else {
      const n = 1 + (Math.random() < 0.6 ? 1 : 0);
      for (let k = 1; k <= n; k++) { const u = k / (n + 1); seg(x + (T.x - x) * u + (Math.random() - 0.5) * 0.08, y + (T.y - y) * u + (Math.random() - 0.5) * 0.22, dur / (n + 1)); }
      seg(T.x, T.y, dur / (n + 1));
    }
  }

  // tutorial de 1 minuto: destaca Clube, Tática, Mercado, Elenco e Pronto
  tutorial(k) {
    const box = $('#fut-tut'); if (!box) return;
    if (k >= TUT.length || !this.st || !this.st.club) { box.classList.remove('show'); box.innerHTML = ''; try { localStorage.setItem('mdc_fut_tut', '1'); } catch { /* */ } return; }
    const [sel, title, txt] = TUT[k], el = document.querySelector('#fut ' + sel);
    if (!el) { this.tutorial(k + 1); return; }
    el.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = el.getBoundingClientRect(), root = $('#fut').getBoundingClientRect();
    const x = r.left - root.left, y = r.top - root.top, below = y < root.height * 0.55;
    box.innerHTML = `<div class="ftu-hole" style="left:${x - 6}px;top:${y - 6}px;width:${r.width + 12}px;height:${r.height + 12}px"></div>
      <div class="ftu-bub ${below ? 'b' : 't'}" style="left:${Math.max(10, Math.min(root.width - 300, x + r.width / 2 - 145))}px;${below ? `top:${y + r.height + 16}px` : `bottom:${root.height - y + 16}px`}">
        <i class="ftu-arr" style="left:${Math.max(16, Math.min(274, x + r.width / 2 - Math.max(10, Math.min(root.width - 300, x + r.width / 2 - 145))))}px"></i>
        <b>${title}</b><p>${txt}</p><div><small>${k + 1}/${TUT.length}</small><button class="btn btn-ghost btn-sm" data-tut="skip">Pular</button><button class="btn btn-primary btn-sm" data-tut="${k + 1}">${k + 1 < TUT.length ? 'Próximo' : 'Bora jogar!'}</button></div></div>`;
    box.classList.add('show');
  }
}
