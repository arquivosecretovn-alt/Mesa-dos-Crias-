// Corre da Vida: a estrada em SVG, carrinhos dos jogadores, roleta de 1 a 10, escolhas e placar.
// As regras ficam no servidor (vida.js); aqui só desenhamos e mandamos as escolhas.
import { BOARD, CAREERS, HOUSES, MODES, INVEST, V40 } from './vida-data.js';
import { play, vibrate } from './sound.js';
import { esc, avatarHTML } from './stage.js';

const $ = s => document.querySelector(s);
const money = v => (v < 0 ? '−' : '') + '$' + Math.abs(Math.round(v)).toLocaleString('pt-BR');
const CAREER = Object.fromEntries(CAREERS.map(c => [c.id, c]));
const HOUSE = Object.fromEntries(HOUSES.map(h => [h.id, h]));
const C = BOARD.cells;
const KIND = { start: '#ffd84a', pay: '#2fbf71', gain: '#7fd3ff', loss: '#ff8a7a', tax: '#c9a0ff', baby: '#ffb3d6', job: '#ff5f5f', marry: '#ff5f5f', house: '#ff5f5f', fork: '#ff5f5f', end: '#ffd84a', surp: '#ffcf5a', mom: '#ff9fe0', inv: '#9be15d', v40: '#ff5f5f' };
const SPIN_COL = ['#e8394f', '#ff8a3c', '#f6c12b', '#8be36b', '#1fa463', '#2ec4b6', '#2a6fdb', '#7a5cff', '#b06ef5', '#f25ca2'];
const LANES = [['🎓 Faculdade', 330, 30], ['🛠️ Trampo direto', 330, 214], ['🇧🇷 Ficar no Brasil', 400, 368], ['✈️ Morar fora (Portugal ou Bélgica)', 330, 552]];

function cellLabel(c) {
  if (c.k === 'gain') return '+' + money(c.amt);
  if (c.k === 'loss') return money(-c.amt);
  if (c.k === 'pay') return 'Salário';
  if (c.k === 'fork') return 'Ficar ou ir?';
  if (c.k === 'tax') return 'Imposto';
  if (c.k === 'baby') return c.n > 1 ? 'Gêmeos/pets' : 'Cria ou pet';
  if (c.k === 'surp') return 'Surpresa';
  if (c.k === 'mom') return 'Momento';
  if (c.k === 'inv') return 'Investir';
  if (c.k === 'v40') return 'Virada dos 40';
  return c.name;
}

function boardSVG() {
  const road = [], spots = [];
  C.forEach(c => c.next.forEach(n => { const d = C[n]; road.push(`M${c.x} ${c.y} L${d.x} ${d.y}`); }));
  C.forEach(c => {
    const big = c.stop || c.k === 'start';
    const r = big ? 27 : 21;
    spots.push(`<g class="vc k-${c.k} ${c.stop ? 'stop' : ''}" data-c="${c.id}" transform="translate(${c.x} ${c.y})">
      <circle r="${r + 4}" class="vc-ring"/><circle r="${r}" fill="${KIND[c.k] || '#ddd'}" class="vc-dot"/>
      <text class="vc-ico" y="${big ? 8 : 6}" font-size="${big ? 22 : 17}">${c.icon}</text>
      <text class="vc-lbl" y="${c.k === 'fork' ? -(r + 9) : r + 15}">${esc(cellLabel(c))}</text></g>`);
  });
  const hills = [[0, 700, 'M0 700 Q120 640 240 690 T520 680 T800 670 T1000 690 V700Z'], [0, 0, 'M0 0 H1000 V22 Q860 40 700 24 T380 30 T0 20Z']];
  return `<svg class="vida-svg" viewBox="0 0 ${BOARD.W} ${BOARD.H}" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="vg-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe9ff"/><stop offset=".5" stop-color="#d9f5c6"/><stop offset="1" stop-color="#a9de8a"/></linearGradient></defs>
    <rect width="${BOARD.W}" height="${BOARD.H}" rx="26" fill="url(#vg-sky)"/>
    ${hills.map(([, , d]) => `<path d="${d}" class="v-hill"/>`).join('')}
    <g class="v-deco">${[[300, 200, '🌳'], [520, 205, '🏫'], [700, 200, '🌳'], [880, 360, '🏙️'], [450, 350, '🌴'], [780, 540, '🎡'], [320, 560, '🏘️'], [960, 560, '⛪'], [140, 360, '🏔️'], [620, 350, '🌻']].map(([x, y, e]) => `<text x="${x}" y="${y}" font-size="30" opacity=".55">${e}</text>`).join('')}</g>
    <path d="${road.join(' ')}" class="v-road"/><path d="${road.join(' ')}" class="v-road-line"/>
    ${LANES.map(([t, x, y]) => `<text x="${x}" y="${y}" class="v-lane">${t}</text>`).join('')}
    ${spots.join('')}
  </svg>`;
}

function spinnerHTML() {
  const slices = SPIN_COL.map((col, k) => {
    const a0 = (k * 36 - 90) * Math.PI / 180, a1 = ((k + 1) * 36 - 90) * Math.PI / 180, R = 90;
    const tx = Math.cos((k * 36 + 18 - 90) * Math.PI / 180) * 64, ty = Math.sin((k * 36 + 18 - 90) * Math.PI / 180) * 64;
    return `<path d="M0 0 L${(Math.cos(a0) * R).toFixed(1)} ${(Math.sin(a0) * R).toFixed(1)} A${R} ${R} 0 0 1 ${(Math.cos(a1) * R).toFixed(1)} ${(Math.sin(a1) * R).toFixed(1)}Z" fill="${col}"/><text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" class="vs-n">${k + 1}</text>`;
  }).join('');
  return `<div class="vs-disc"><svg viewBox="-100 -100 200 200">${slices}<circle r="94" class="vs-rim"/><circle r="16" class="vs-hub"/></svg></div><i class="vs-ptr"></i><b class="vs-res"></b><span class="vs-tap">Girar!</span>`;
}

export class VidaView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.queue = [];
    this.busy = false;
    this.dPos = [];
    this.spinRot = 0;
  }

  mount(st) {
    document.getElementById('game-layer').innerHTML = `
      <div class="war-players mono-players vida-players" id="vida-players"></div>
      <div class="vida-wrap" id="vida-wrap"><div class="vida-board" id="vida-board">${boardSVG()}<div class="vida-tokens" id="vida-tokens"></div></div></div>
      <div class="vida-spin" id="vida-spin">${spinnerHTML()}</div>
      <div class="vida-banner" id="vida-banner"></div>
      <div class="war-modal vida-modal" id="vida-modal"></div>`;
    document.getElementById('hud').innerHTML = '';
    document.getElementById('hand').innerHTML = '';
    this.tokens = {};
    this.dPos = st.seats.map(p => (p && p.inGame ? p.pos : BOARD.start));
    this.lastSeq = Math.max(0, ...st.ev.map(e => e.seq));
    this.queue = [];
    this.busy = false;
    $('#vida-spin').onclick = () => { const s = this.st; if (s && s.myTurn && s.stage === 'spin') this.send('spin'); };
    $('#vida-modal').onclick = e => this.onModal(e);
    $('#vida-board').onclick = e => { const c = e.target.closest('[data-c]'); if (c) this.tip(Number(c.dataset.c)); };
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe($('#vida-wrap'));
    this.fit();
  }

  // PC: a estrada inteira na tela; celular: estrada maior com rolagem, seguindo a vez
  fit() {
    const gl = document.getElementById('game-layer'), wrap = $('#vida-wrap'), bd = $('#vida-board');
    if (!gl || !wrap || !bd) return;
    gl.classList.toggle('vida-side', gl.clientWidth >= 900 && gl.clientWidth / Math.max(1, gl.clientHeight) >= 1.25);
    const w = wrap.clientWidth, h = wrap.clientHeight, ar = BOARD.W / BOARD.H;
    let bw = Math.min(w - 8, (h - 8) * ar);
    if (bw < 760) bw = Math.max(760, w - 8); // telas pequenas: rola
    bd.style.width = bw + 'px'; bd.style.height = bw / ar + 'px';
    wrap.classList.toggle('scroll', bw > w || bw / ar > h);
    this.placeTokens(true);
  }

  update(st) {
    const prev = this.st;
    this.st = st;
    if (!prev || !document.getElementById('vida-board') || prev.id !== st.id) this.mount(st);
    const evs = st.ev.filter(e => e.seq > (this.lastSeq || 0));
    if (evs.length) {
      this.lastSeq = Math.max(...evs.map(e => e.seq));
      if (evs.some(e => e.type === 'start')) { this.queue = []; this.dPos = st.seats.map(p => (p && p.inGame ? p.pos : BOARD.start)); this.hideResult(); }
      this.queue.push(...evs);
      if (!this.busy) this.runQueue();
    }
    if (!this.busy) { this.dPos = st.seats.map((p, i) => (p && p.inGame ? p.pos : (this.dPos[i] ?? BOARD.start))); this.placeTokens(false); }
    this.renderPlayers(st);
    this.renderDock(st);
    this.renderModal(st);
    $('#vida-spin').classList.toggle('ready', !!(st.myTurn && st.stage === 'spin' && !this.busy));
    if (st.phase === 'playing') this.hideResult(); // a história fica aberta até a próxima partida (ou até fechar)
    else if (!this.busy && st.result) this.showResult(st);
  }

  send(type, data = {}) {
    if (this.app.settings().vibrate) vibrate(12);
    return this.app.emit('table:action', { type, ...data }).then(r => { if (r.error) this.app.toast(r.error, true); return r; });
  }

  // ---------------------------------------------------------------- carrinhos
  tokenEl(s) {
    const p = this.st.seats[s];
    let el = this.tokens[s];
    if (!el) { el = document.createElement('div'); el.className = 'vtoken'; $('#vida-tokens').appendChild(el); this.tokens[s] = el; }
    const html = `<span class="vt-car">${avatarHTML(p.name, p.photo)}</span><span class="vt-pegs">${p.spouse ? '<i class="pg sp"></i>' : ''}${'<i class="pg kid"></i>'.repeat(Math.min(6, p.kids || 0))}</span>`;
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
    el.style.setProperty('--c', p.color || '#888');
    el.classList.toggle('turn', this.st.turn === s);
    el.classList.toggle('out', !!p.out);
    return el;
  }

  posOf(cell, k = 0, n = 1) {
    const bd = $('#vida-board');
    const sx = bd.clientWidth / BOARD.W, sy = bd.clientHeight / BOARD.H;
    const c = C[cell];
    const off = n > 1 ? (k - (n - 1) / 2) * 15 : 0;
    return { x: (c.x + off) * sx, y: (c.y - 6 + (n > 1 ? (k % 2) * 8 : 0)) * sy };
  }

  placeTokens(instant) {
    const st = this.st;
    if (!st || !$('#vida-tokens')) return;
    const live = st.seats.map((p, i) => (p && p.inGame ? i : -1)).filter(i => i >= 0);
    Object.keys(this.tokens).forEach(s => { if (!live.includes(Number(s))) { this.tokens[s].remove(); delete this.tokens[s]; } });
    const by = {};
    live.forEach(s => { const pos = this.dPos[s] ?? st.seats[s].pos; (by[pos] = by[pos] || []).push(s); });
    Object.entries(by).forEach(([pos, list]) => list.forEach((s, k) => {
      const el = this.tokenEl(s);
      if (el._moving) return;
      const p = this.posOf(Number(pos), k, list.length);
      el.style.transition = instant ? 'none' : '';
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -80%)`;
    }));
  }

  follow(cell) {
    const wrap = $('#vida-wrap');
    if (!wrap || !wrap.classList.contains('scroll')) return;
    const p = this.posOf(cell);
    wrap.scrollTo({ left: p.x - wrap.clientWidth / 2, top: p.y - wrap.clientHeight / 2, behavior: 'smooth' });
  }

  async drive(s, path) {
    const el = this.tokenEl(s);
    el._moving = true;
    let from = this.dPos[s] ?? BOARD.start;
    for (const cell of path) {
      const a = this.posOf(from), b = this.posOf(cell);
      this.follow(cell);
      await new Promise(res => {
        const T = (x, y, sc = 1) => ({ transform: `translate(${x}px, ${y}px) translate(-50%, -80%) scale(${sc})` });
        const an = el.animate([T(a.x, a.y), T((a.x + b.x) / 2, (a.y + b.y) / 2 - 14, 1.12), T(b.x, b.y)], { duration: this.S.ms(240), easing: 'ease-in-out', fill: 'forwards' });
        an.onfinish = () => { el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -80%)`; an.cancel(); res(); };
      });
      play('chip');
      const g = document.querySelector(`.vc[data-c="${cell}"]`);
      if (g) { g.classList.remove('hit'); void g.getBoundingClientRect(); g.classList.add('hit'); }
      from = cell;
    }
    el._moving = false;
    this.dPos[s] = from;
  }

  // ---------------------------------------------------------------- roleta
  async spinTo(n, fast) {
    const box = $('#vida-spin');
    if (!box) return;
    const disc = box.querySelector('.vs-disc');
    const target = 360 - ((n - 1) * 36 + 18);
    this.spinRot = this.spinRot + 1440 + ((target - (this.spinRot % 360)) + 360) % 360;
    box.classList.add('spinning'); box.classList.remove('done');
    box.querySelector('.vs-res').textContent = '';
    disc.style.transition = `transform ${this.S.ms(fast ? 300 : 1900)}ms cubic-bezier(.15,.8,.25,1)`;
    disc.style.transform = `rotate(${this.spinRot}deg)`;
    play('flip');
    const tick = fast ? null : setInterval(() => play('chip'), this.S.ms(140));
    await this.wait(fast ? 320 : 1950);
    clearInterval(tick);
    box.classList.remove('spinning'); box.classList.add('done');
    box.querySelector('.vs-res').textContent = n;
  }

  wait(ms) { return new Promise(r => setTimeout(r, this.S.ms(ms))); }

  async runQueue() {
    this.busy = true;
    while (this.queue.length) {
      const e = this.queue.shift();
      try { await this.playEv(e, this.queue.length > 6); } catch (err) { console.error(err); }
    }
    this.busy = false;
    if (this.st) { this.dPos = this.st.seats.map((p, i) => (p && p.inGame ? p.pos : (this.dPos[i] ?? BOARD.start))); this.placeTokens(false); this.update(this.st); }
  }

  async playEv(e, fast) {
    const st = this.st;
    const nm = s => (st.seats[s] ? esc(st.seats[s].name) : 'Alguém');
    switch (e.type) {
      case 'turn': this.banner(e.seat === st.you ? '<b>Sua vez!</b> Gire a roleta' : `Vez de <b>${nm(e.seat)}</b>`); if (st.seats[e.seat]) this.follow(this.dPos[e.seat] ?? BOARD.start); break;
      case 'spin': await this.spinTo(e.n, fast); if (e.gamble) { this.banner(`🎲 ${nm(e.seat)} arriscou na roleta · deu <b>${e.n}</b>`); play('drum'); break; } this.banner(e.bet ? `🎯 ${nm(e.seat)} apostou no ${e.bet.join(' e ')} · deu <b>${e.n}</b>` : `🎡 ${nm(e.seat)} tirou <b>${e.n}</b>`); break;
      case 'move': if (fast) { this.dPos[e.seat] = e.path[e.path.length - 1] ?? this.dPos[e.seat]; this.placeTokens(true); } else await this.drive(e.seat, e.path); break;
      case 'cash': this.floatCash(e.seat, e.amt); this.banner(`${e.amt >= 0 ? '💰' : '💸'} ${nm(e.seat)}: ${esc(e.why || '')} <b>${e.amt >= 0 ? '+' : ''}${money(e.amt)}</b>`); play(e.amt >= 0 ? 'chips' : 'lose'); if (!fast) await this.wait(450); break;
      case 'loan': this.banner(`🏦 ${nm(e.seat)} pegou ${e.n} empréstimo${e.n > 1 ? 's' : ''}`); break;
      case 'note': this.banner(`${nm(e.seat)}: ${esc(e.t)}`); break;
      case 'path': this.banner(e.opt === 0 ? `🎓 ${nm(e.seat)} foi para a faculdade` : `🛠️ ${nm(e.seat)} foi direto pro trampo`); break;
      case 'career': { const c = CAREER[e.career]; if (c) this.banner(`${c.icon} ${nm(e.seat)} agora é <b>${esc(c.name)}</b> · ${money(c.salary)}`); play('pop'); break; }
      case 'marry': this.banner(`💍 ${nm(e.seat)} juntou os trapos!`); this.hearts(e.seat); play('win'); if (!fast) await this.wait(500); break;
      case 'baby': this.banner(`👶 ${nm(e.seat)} ${e.n > 1 ? 'teve gêmeos' : 'teve um cria'}!`); play('pop'); this.burst(e.seat, ['🍼', '👶', '🧸', '💙']); if (!fast) await this.wait(400); break;
      case 'pet': this.banner(`🐾 ${nm(e.seat)} ganhou ${e.n > 1 ? 'dois pets' : 'um pet'}!`); play('pop'); this.burst(e.seat, ['🐾', '🐶', '🐱', '🦴']); if (!fast) await this.wait(400); break;
      case 'surp': this.banner(`🎁 Surpresa de ${nm(e.seat)}: <b>${esc(e.t)}</b>${e.txt ? ` · ${esc(e.txt)}` : ''}`); if (!fast) await this.flipCard('surp', e.icon, e.t, e.txt, nm(e.seat)); break;
      case 'mom': this.banner(`${e.icon} ${nm(e.seat)} viveu: <b>${esc(e.t)}</b>`); if (!fast) await this.flipCard('mom', e.icon, e.t, e.seat === st.you ? 'Vale dinheiro na aposentadoria' : 'Valor secreto até o fim', nm(e.seat)); break;
      case 'invest': this.banner(`📈 ${nm(e.seat)} investiu no número <b>${e.n}</b>`); play('chips'); break;
      case 'invhit': this.floatCash(e.seat, e.amt); this.banner(`💹 Deu ${e.n}! O investimento de ${nm(e.seat)} rendeu <b>+${money(e.amt)}</b>`); play('chips'); this.burst(e.seat, ['🪙', '💵', '🪙']); if (!fast) await this.wait(350); break;
      case 'v40': { const o = V40.find(x => x.id === e.choice); this.banner(`🎂 Virada dos 40 de ${nm(e.seat)}: <b>${o ? esc(o.label) : ''}</b>`); play('fanfare'); this.burst(e.seat, ['🎂', '🎉', '🕯️']); if (!fast) await this.wait(600); break; }
      case 'house': { const h = HOUSE[e.house]; if (h) this.banner(`${h.icon} ${nm(e.seat)} comprou <b>${esc(h.name)}</b>`); play('chips'); break; }
      case 'fork': this.banner(`🧭 ${nm(e.seat)}: ${esc(BOARD.forkOpts[e.at][e.opt].label)}`); break;
      case 'retire': this.banner(`🏖️ ${nm(e.seat)} se aposentou`); play('win'); break;
      case 'bet': this.banner(e.hit ? `🎉 ${nm(e.seat)} acertou! ${e.juizo ? 'Venceu no Juízo Final!' : 'Dobrou o dinheiro!'}` : `💥 ${nm(e.seat)} errou${e.juizo ? ': falência!' : ': perdeu metade.'}`); play(e.hit ? 'win' : 'allin'); if (e.hit && e.seat === st.you) this.app.confetti(); if (!fast) await this.wait(900); break;
      case 'end': await this.wait(500); this.showResult(this.st); break;
      default: break;
    }
  }

  banner(html) { const el = $('#vida-banner'); if (!el) return; el.innerHTML = html; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); }

  chipOf(s) { return document.querySelector(`#vida-players .wp[data-seat="${s}"]`); }
  floatCash(s, v) {
    const chip = this.tokens[s] || this.chipOf(s);
    if (!chip) return;
    const p = this.S.rel(chip);
    const el = document.createElement('div');
    el.className = 'cash-float ' + (v >= 0 ? 'up' : 'down');
    el.textContent = (v >= 0 ? '+' : '−') + money(Math.abs(v)).replace('−', '');
    el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    this.S.fx.appendChild(el);
    el.animate([{ transform: 'translate(-50%,0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-14px) scale(1.1)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-40px)', opacity: 0 }],
      { duration: this.S.ms(1500), easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
  }
  hearts(s) {
    const t = this.tokens[s]; if (!t) return;
    const p = this.S.rel(t);
    for (let k = 0; k < 7; k++) {
      const el = document.createElement('div'); el.className = 'v-heart'; el.textContent = '💖';
      el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; this.S.fx.appendChild(el);
      el.animate([{ transform: 'translate(-50%,0) scale(.5)', opacity: 1 }, { transform: `translate(${-50 + (k - 3) * 40}%, -90px) scale(1.2)`, opacity: 0 }], { duration: this.S.ms(1300 + k * 80), easing: 'ease-out' }).onfinish = () => el.remove();
    }
  }

  // chuva de emojis saindo do carrinho
  burst(s, list) {
    const t = this.tokens[s] || this.chipOf(s); if (!t || document.body.classList.contains('eco')) return;
    const p = this.S.rel(t);
    for (let k = 0; k < 8; k++) {
      const el = document.createElement('div'); el.className = 'v-heart'; el.textContent = list[k % list.length];
      el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; this.S.fx.appendChild(el);
      const dx = (Math.random() - 0.5) * 160, dy = -60 - Math.random() * 70;
      el.animate([{ transform: 'translate(-50%,0) scale(.4) rotate(0)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx}px), ${dy}px) scale(1.15) rotate(${(Math.random() - 0.5) * 60}deg)`, opacity: 0 }],
        { duration: this.S.ms(1100 + k * 70), easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => el.remove();
    }
  }

  // carta que vira no meio da tela (surpresa ou momento)
  async flipCard(kind, icon, title, sub, who) {
    const host = document.getElementById('game-layer'); if (!host) return;
    const el = document.createElement('div');
    el.className = 'v-flip ' + kind;
    el.innerHTML = `<div class="vf-in"><div class="vf-back">${kind === 'surp' ? '🎁' : '📸'}<small>${kind === 'surp' ? 'Surpresa' : 'Momento'}</small></div>
      <div class="vf-front"><span class="vf-who">${who}</span><span class="vf-ico">${icon}</span><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
    host.appendChild(el);
    el.onclick = () => el.classList.add('gone');
    play('flip');
    await this.wait(80);
    el.classList.add('open');
    await this.wait(520);
    play(kind === 'surp' ? 'whoosh' : 'pop');
    await this.wait(1500);
    el.classList.add('gone');
    setTimeout(() => el.remove(), 500);
  }

  tip(i) {
    const c = C[i];
    const txt = { start: 'Começo da estrada: escolha faculdade ou trampo direto.', pay: 'Dia do pagamento: recebe o salário ao passar ou parar aqui.', gain: `Ganha ${money(c.amt || 0)}.`, loss: `Paga ${money(c.amt || 0)} (falta dinheiro? empréstimo automático).`,
      tax: 'Leão do imposto: paga 30% do salário.', baby: `Escolha: ${c.n > 1 ? 'gêmeos' : 'um cria'} (a galera manda presente) ou ${c.n > 1 ? '2 pets' : 'um pet'} (vira momento).`,
      surp: 'Vira uma carta surpresa: pode ser bom, ruim ou girar de novo.', mom: 'Ganha um momento inesquecível: vale dinheiro na aposentadoria (valor secreto).',
      inv: `Investimento: paga ${money(INVEST.cost)} num número; toda vez que alguém tirar ele na roleta, você recebe ${money(INVEST.pay)}.`,
      v40: 'Parada: virada dos 40! Mudar de carreira, crise dos 40 ou seguir firme.', job: 'Parada: quem fez faculdade escolhe a profissão; quem já trabalha ganha promoção.',
      marry: 'Parada: juntar os trapos! Cada um manda um presente.', house: 'Parada: escolha uma casa para comprar (ou siga no aluguel).', fork: 'Parada: escolha ficar no Brasil (curto) ou morar fora (longo, ganha em euro).', end: 'Aposentadoria.' }[c.k] || '';
    this.banner(`${c.icon} <b>${esc(c.name)}</b> · ${esc(txt)}`);
  }

  // ---------------------------------------------------------------- painel dos jogadores e barra de baixo
  renderPlayers(st) {
    const el = $('#vida-players');
    if (!el) return;
    const idx = [...Array(st.maxSeats).keys()];
    const order = st.order && st.order.length ? [...st.order, ...idx.filter(i => !st.order.includes(i))] : idx;
    const html = order.map(i => {
      const p = st.seats[i];
      if (!p) return st.you < 0 ? `<button class="wp empty" data-sit="${i}" style="--c:#888"><span class="wp-av">＋</span><span class="wp-info"><b>Sentar</b><small>lugar livre</small></span></button>` : '';
      const c = p.career ? CAREER[p.career] : null, h = p.house ? HOUSE[p.house] : null;
      const info = p.inGame ? `<span class="cash">${money(p.cash)}</span>${p.loans ? ` <span class="debt">−${p.loans}🏦</span>` : ''}<br>${c ? `${c.icon} ${money(p.salary)}` : p.degree ? '🎓 na facul' : '…'}${p.spouse ? ' 💍' : ''}${p.kids ? ` 👶${p.kids}` : ''}${p.pets ? ` 🐾${p.pets}` : ''}${p.momN ? ` 📸${p.momN}` : ''}${p.inv ? ` 📈${p.inv}` : ''}${h ? ` ${h.icon}` : ''}${p.out ? ' · 💥 faliu' : p.retired ? ' · 🏖️' : ''}` : 'próxima partida';
      return `<div class="wp vwp ${st.turn === i ? 'turn' : ''} ${p.out ? 'dead' : ''} ${i === st.you ? 'me' : ''}" data-seat="${i}" style="--c:${p.color || '#888'}">
        <span class="wp-av">${avatarHTML(p.name, p.photo)}</span><span class="wp-info"><b>${esc(p.name)}${i === st.you ? ' (você)' : ''}</b><small>${info}</small></span>
        ${st.turn === i && st.turnLeft ? `<i class="wp-time" style="--t:${st.turnLeft}ms"></i>` : ''}</div>`;
    }).join('');
    if (el._h !== html) {
      el._h = html; el.innerHTML = html;
      el.querySelectorAll('[data-sit]').forEach(b => { b.onclick = () => this.app.emit('table:sit', { seat: Number(b.dataset.sit) }).then(r => { if (r.error) this.app.toast(r.error, true); }); });
      const t = el.querySelector('.wp-time'); if (t) { void t.offsetWidth; t.classList.add('run'); }
    }
  }

  renderDock(st) {
    document.getElementById('dock').classList.remove('my-turn');
    const wb = document.getElementById('wait-bar');
    let html;
    const mode = MODES[st.mode] || MODES.rico;
    if (st.phase === 'waiting') html = `<div class="wait-msg">${st.started ? 'Ligando os carros…' : `🚦 Esperando a partida começar · ${esc(mode.name)}`}</div>`;
    else if (st.phase === 'ended') html = '<div class="wait-msg">Fim da corrida!</div>';
    else if (!st.myTurn) html = `<div class="wait-msg wmsg">Vez de <b>${esc(st.seats[st.turn] ? st.seats[st.turn].name : '…')}</b><small>${esc(mode.name)}</small></div>`;
    else if (st.stage === 'spin') html = `<button class="btn btn-primary vida-go" data-va="spin">🎡 Girar a roleta</button>`;
    else html = '<div class="wait-msg go wmsg">Sua escolha ⤴</div>';
    if (wb.innerHTML !== html) wb.innerHTML = html;
    wb.onclick = e => { const b = e.target.closest('[data-va]'); if (b && b.dataset.va === 'spin') this.send('spin'); };
    document.getElementById('my-hand-name').classList.remove('show');
  }

  // ---------------------------------------------------------------- escolhas (só para quem está na vez)
  renderModal(st) {
    const m = $('#vida-modal');
    if (!m) return;
    const need = st.myTurn && !this.busy && ['path', 'career', 'fork', 'house', 'retire', 'family', 'invest', 'v40'].includes(st.stage) && st.opts;
    if (!need) { m.classList.remove('show'); m._k = ''; return; }
    const key = st.stage + ':' + st.handId + ':' + JSON.stringify(st.opts);
    if (m._k === key) { m.classList.add('show'); return; }
    m._k = key;
    this.pick = [];
    const me = st.seats[st.you];
    let html = '';
    if (st.stage === 'path' || st.stage === 'fork') {
      html = `<div class="wm-card vchoice"><b>${st.stage === 'path' ? '🚦 Como você começa?' : '🧭 Ficar ou morar fora?'}</b><div class="vc-opts">
        ${st.opts.map((o, k) => `<button class="vc-opt" data-o="${k}"><span class="vo-ico">${o.icon}</span><b>${esc(o.label)}</b><small>${esc(o.hint)}</small></button>`).join('')}</div></div>`;
    } else if (st.stage === 'family' || st.stage === 'v40') {
      html = `<div class="wm-card vchoice"><b>${st.stage === 'family' ? '👶 Cria ou pet?' : '🎂 Virada dos 40!'}</b><small>${st.stage === 'family' ? 'Os dois entram na sua história' : 'Toda vida tem uma virada. Qual vai ser a sua?'}</small><div class="vc-opts">
        ${st.opts.map((o, k) => `<button class="vc-opt" data-o="${k}"><span class="vo-ico">${o.icon}</span><b>${esc(o.label)}</b><small>${esc(o.hint)}</small></button>`).join('')}</div></div>`;
    } else if (st.stage === 'invest') {
      const o = st.opts;
      html = `<div class="wm-card vchoice"><b>📈 Investimento</b><small>Pague ${money(o.cost)} e escolha um número. Toda vez que <b>qualquer um</b> tirar esse número na roleta, você recebe ${money(o.pay)} (até aposentado).${o.mine ? ` Seu número hoje: <b>${o.mine}</b> (trocar custa de novo).` : ''}</small>
        <div class="vc-nums vinv"><div>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button data-o="${n}" style="--c:${SPIN_COL[n - 1]}" class="${o.taken.includes(n) ? 'taken' : ''} ${o.mine === n ? 'on' : ''}" title="${o.taken.includes(n) ? 'outro jogador também tem' : ''}">${n}</button>`).join('')}</div>
        <small class="vn-h">${o.taken.length ? 'Números com risco já são de outros (dá pra dividir)' : 'Ninguém investiu ainda'}</small></div>
        <button class="vc-opt ghost" data-o="-1"><span class="vo-ico">🙅</span><b>Não investir</b></button></div>`;
    } else if (st.stage === 'career') {
      html = `<div class="wm-card vchoice"><b>💼 Escolha sua profissão</b><small>${me && me.degree ? 'Com diploma: as melhores pagam mais' : 'Sem diploma'}</small><div class="vc-opts">
        ${st.opts.map((c, k) => `<button class="vc-opt" data-o="${k}"><span class="vo-ico">${c.icon}</span><b>${esc(c.name)}</b><small>Salário ${money(c.salary)} por pagamento</small></button>`).join('')}</div></div>`;
    } else if (st.stage === 'house') {
      html = `<div class="wm-card vchoice"><b>🔑 Casa própria</b><small>Você tem ${money(me ? me.cash : 0)}. Se faltar, o banco empresta ($20 cada, devolve $25 no fim). No fim, a casa conta pelo valor.</small><div class="vc-opts">
        ${st.opts.map((h, k) => `<button class="vc-opt" data-o="${k}"><span class="vo-ico">${h.icon}</span><b>${esc(h.name)}</b><small>${money(h.price)}</small></button>`).join('')}
        <button class="vc-opt ghost" data-o="-1"><span class="vo-ico">📦</span><b>Seguir no aluguel</b><small>não comprar agora</small></button></div></div>`;
    } else if (st.stage === 'retire') {
      html = `<div class="wm-card vchoice"><b>🏁 Aposentadoria</b><small>Você chegou com ${money(me ? me.fortune : 0)} (dinheiro + casa − dívidas).</small><div class="vc-opts">
        ${st.opts.map(o => `<button class="vc-opt ${o.nums ? 'risk' : ''}" data-r="${o.id}"><span class="vo-ico">${o.nums ? (o.id === 'juizo' ? '⚡' : '🎲') : '🏖️'}</span><b>${esc(o.label)}</b><small>${esc(o.hint)}</small></button>`).join('')}</div>
        <div class="vc-nums" hidden><small class="vn-h"></small><div>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button data-n="${n}" style="--c:${SPIN_COL[n - 1]}">${n}</button>`).join('')}</div><button class="btn btn-primary vn-go" disabled>Girar!</button></div></div>`;
    }
    m.innerHTML = html;
    m.classList.add('show');
    play('pop');
  }

  onModal(e) {
    const st = this.st;
    if (!st || !st.myTurn) return;
    const o = e.target.closest('[data-o]');
    if (o) { const opt = Number(o.dataset.o); play('click'); this.send({ path: 'path', career: 'career', fork: 'fork', house: 'house', family: 'family', invest: 'invest', v40: 'v40' }[st.stage], { opt }); return; }
    const r = e.target.closest('[data-r]');
    if (r) {
      const opt = st.opts.find(x => x.id === r.dataset.r);
      if (!opt) return;
      if (!opt.nums) { this.send('retire', { choice: opt.id }); return; }
      this.betKind = opt;
      this.pick = [];
      const box = $('#vida-modal .vc-nums'); box.hidden = false;
      box.querySelector('.vn-h').textContent = opt.nums === 1 ? 'Escolha 1 número da roleta' : 'Escolha 2 números da roleta';
      $('#vida-modal').querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', b === r));
      play('click');
      return;
    }
    const n = e.target.closest('[data-n]');
    if (n && this.betKind) {
      const v = Number(n.dataset.n);
      this.pick = this.pick.includes(v) ? this.pick.filter(x => x !== v) : [...this.pick, v].slice(-this.betKind.nums);
      $('#vida-modal').querySelectorAll('[data-n]').forEach(b => b.classList.toggle('on', this.pick.includes(Number(b.dataset.n))));
      $('#vida-modal .vn-go').disabled = this.pick.length !== this.betKind.nums;
      play('click');
      return;
    }
    if (e.target.closest('.vn-go') && this.betKind) this.send('retire', { choice: this.betKind.id, nums: this.pick });
  }

  // ---------------------------------------------------------------- fim
  showResult(st) {
    const r = st.result;
    if (!r || st.phase !== 'ended') return;
    const ov = document.getElementById('overlay');
    if (ov._k === st.handId) return;
    ov._k = st.handId;
    const w = r.winner >= 0 ? st.seats[r.winner] : null;
    const mine = r.winner === st.you;
    const nameOf = x => (st.seats[x.seat] ? esc(st.seats[x.seat].name) : 'Jogador');
    const medal = k => ['🥇', '🥈', '🥉'][k] || `${k + 1}º`;
    const podium = r.ranking.slice(0, 3).map((x, k) => { const p = st.seats[x.seat]; return `<div class="vp-step s${k + 1}" style="--c:${p ? p.color || '#888' : '#888'}"><span class="mini-av">${p ? avatarHTML(p.name, p.photo) : ''}</span><b>${nameOf(x)}</b><small>${x.juizo ? '⚡' : x.out ? '💥' : money(x.fortune)}</small><i>${medal(k)}</i></div>`; });
    const order = [podium[1], podium[0], podium[2]].filter(Boolean).join('');
    const lives = r.ranking.map((x, k) => {
      const p = st.seats[x.seat], c = x.career ? CAREER[x.career] : null, h = x.house ? HOUSE[x.house] : null;
      const parts = x.out ? '<span class="vb-out">💥 faliu no Juízo Final</span>' : `<span>💵 ${money(x.cash)}</span>${h ? `<span>${h.icon} ${money(h.price)}</span>` : ''}${x.momTotal ? `<span>📸 ${money(x.momTotal)}</span>` : ''}${x.loans ? `<span class="neg">🏦 −${money(x.loans * 25)}</span>` : ''}`;
      const story = (x.story || []).map((e, j) => `<li style="--d:${j * 70}ms"><i>${e.icon}</i><span>${esc(e.t)}</span></li>`).join('');
      const moms = (x.moments || []).map(m => `<span class="vm" title="${esc(m.t)}">${m.icon} ${money(m.v)}</span>`).join('');
      return `<details class="vlife" style="--c:${p ? p.color || '#888' : '#888'}" ${k === 0 || x.seat === st.you ? 'open' : ''}>
        <summary><b>${medal(k)} ${nameOf(x)}</b>${c ? `<small>${c.icon} ${esc(c.name)}</small>` : ''}<small>${x.kids ? `👶${x.kids} ` : ''}${x.pets ? `🐾${x.pets}` : ''}</small><em>${x.juizo ? '⚡ Juízo Final' : x.out ? '💥' : money(x.fortune)}</em></summary>
        <div class="vl-sum">${parts}</div>${moms ? `<div class="vl-moms">${moms}</div>` : ''}<ol class="vl-story">${story}</ol></details>`;
    }).join('');
    ov.innerHTML = `<div class="ov-card vida-end ${mine ? 'good' : ''}">
      <h3>${w ? `${esc(w.name)} venceu o Corre da Vida! 🏆` : 'Fim da corrida'}</h3>
      <div class="ov-sub">${esc((MODES[r.mode] || MODES.rico).name)} · dinheiro + casa + momentos − dívidas</div>
      <div class="vpodium">${order}</div>
      <div class="vlives"><small class="ov-sub">📖 A história de cada um</small>${lives}</div>
      <div class="ov-sub">O anfitrião aperta Iniciar para outra partida <button class="btn vend-x">Ver o tabuleiro</button></div></div>`;
    ov.classList.add('show');
    const x = ov.querySelector('.vend-x'); if (x) x.onclick = () => ov.classList.remove('show');
    play('fanfare');
    if (mine) { this.app.confetti(); setTimeout(() => play('win'), 600); } else if (st.you >= 0) setTimeout(() => play('lose'), 600);
  }

  hideResult() { const ov = document.getElementById('overlay'); if (ov) { ov.classList.remove('show'); ov._k = null; } }

  deactivate() {
    if (this.ro) { this.ro.disconnect(); this.ro = null; }
    const m = $('#vida-modal'); if (m) m.classList.remove('show');
    this.hideResult();
    const gl = document.getElementById('game-layer'); if (gl) gl.classList.remove('vida-side');
  }
}
