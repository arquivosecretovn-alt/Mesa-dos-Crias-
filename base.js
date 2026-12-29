// Base comum das mesas de Sueca e UNO: lugares, conexão, eventos para animação.
const SCALE = Number(process.env.TIME_SCALE || 1); // só para testes automáticos

// cores que cada um escolhe para jogar (Conquista, Impérios, Magnata, Corre da Vida, UNO, Sueca, Sinuca)
const PALETTE = [
  { id: 'azul', name: 'Azul', pl: 'azuis', hex: '#3b82f6' }, { id: 'vermelho', name: 'Vermelho', pl: 'vermelhos', hex: '#ef4444' },
  { id: 'verde', name: 'Verde', pl: 'verdes', hex: '#22c55e' }, { id: 'amarelo', name: 'Amarelo', pl: 'amarelos', hex: '#eab308' },
  { id: 'roxo', name: 'Roxo', pl: 'roxos', hex: '#a855f7' }, { id: 'laranja', name: 'Laranja', pl: 'laranjas', hex: '#f97316' },
  { id: 'rosa', name: 'Rosa', pl: 'rosas', hex: '#ec4899' }, { id: 'ciano', name: 'Ciano', pl: 'cianos', hex: '#06b6d4' },
  { id: 'branco', name: 'Branco', pl: 'brancos', hex: '#e5e7eb' }, { id: 'marrom', name: 'Marrom', pl: 'marrons', hex: '#92582a' }
];
const validColor = c => Number.isInteger(c) && c >= 0 && c < PALETTE.length;

class BaseTable {
  constructor(opts, hooks) {
    this.id = opts.id;
    this.name = opts.name;
    this.maxSeats = opts.maxSeats;
    this.turnTime = opts.turnTime;
    this.hostPid = opts.hostPid;
    this.createdAt = Date.now();
    this.hooks = hooks;
    this.seats = Array(this.maxSeats).fill(null);
    this.timers = { turn: null, flow: null };
    this.toAct = -1;
    this.deadline = 0;
    this.phase = 'waiting';
    this.handId = 0;
    this.ev = [];
    this.seq = 0;
    this.started = false;   // o anfitrião aperta "Iniciar partida"
    this.paused = null;     // { by, left }
    this.pendingFlow = null;
    this.lastActivity = Date.now();
    this.botLevel = ['facil', 'medio', 'dificil'].includes(opts.botLevel) ? opts.botLevel : 'medio';
  }

  minPlayers() { return 2; }
  hostSeat() {
    const h = this.seats.findIndex(p => p && p.pid === this.hostPid);
    return h !== -1 ? h : this.seats.findIndex(p => p && !p.bot);
  }
  isHost(token) { const i = this.seatOf(token); return i !== -1 && i === this.hostSeat(); }
  // ---------- salvar e continuar outro dia (Conquista e Magnata) ----------
  saveState() {
    const skip = new Set(['hooks', 'timers', 'seats', 'M', 'B', 'pendingFlow', 'resume', 'ev', '_cmap', 'paused', '_flow', '_flowFn', '_flowLeft']);
    const o = {};
    for (const [k, v] of Object.entries(this)) if (!skip.has(k) && typeof v !== 'function' && !k.startsWith('_bot')) o[k] = v;
    return {
      state: JSON.parse(JSON.stringify(o)),
      seats: this.seats.map(p => (p ? { pid: p.pid, name: p.name, bot: !!p.bot, cpref: p.cpref } : null))
    };
  }
  applyResume() {
    const R = this.resume;
    this.resume = null;
    const keep = { id: this.id, hooks: this.hooks, timers: this.timers, seats: this.seats, hostPid: this.hostPid, name: this.name };
    Object.assign(this, R.state, keep);
    this.ev = []; this.paused = false;
    if (this.afterResume) this.afterResume();
    this.started = true;
    this.log('📂 Partida salva retomada! Cada um no seu lugar.');
    if (this.armTurn) this.armTurn();
    this.update();
  }

  start(token) {
    if (this.started) return null;
    if (this.resume) {
      if (!this.isHost(token)) return 'Só o anfitrião pode continuar a partida.';
      const missing = this.resume.seats.map((x, k) => (x && !this.seats[k] ? x.name : null)).filter(Boolean);
      if (missing.length) return `Falta sentar: ${missing.join(', ')} (ou chame um bot para o lugar).`;
      this.applyResume();
      return null;
    }
    if (!this.isHost(token)) return 'Só o anfitrião pode iniciar.';
    if (this.seats.filter(p => p && p.connected).length < this.minPlayers()) return `Precisa de pelo menos ${this.minPlayers()} jogadores sentados.`;
    this.started = true;
    this.log('▶️ A partida começou!');
    this.update();
    this.maybeStart();
    return null;
  }
  hostInfo() { const h = this.hostSeat(); return h === -1 ? null : { seat: h, name: this.seats[h].name }; }

  pause(token, on) {
    const i = this.seatOf(token);
    if (i === -1) return 'Só quem está jogando pode pausar.';
    if (on) {
      if (this.paused || ['waiting', 'ended', 'results'].includes(this.phase)) return 'Não dá para pausar agora.';
      const left = this.timers.turn ? Math.max(1000, this.deadline - Date.now()) : this.turnTime * 1000;
      this.clearTimer('turn');
      this.paused = { by: this.seats[i].name, left, at: Date.now() };
      if (this.timers.flow && this._flow) { this._flowLeft = Math.max(0, this._flow.at - Date.now()); this._flowFn = this._flow.fn; this.clearTimer('flow'); }
      if (this.onPause) this.onPause();
      this.log(`⏸️ ${this.seats[i].name} pausou o jogo.`);
    } else {
      if (!this.paused) return null;
      const left = this.paused.left;
      const dur = Date.now() - (this.paused.at || Date.now());
      this.paused = null;
      if (this.onResume) this.onResume(dur);
      this.log(`▶️ ${this.seats[i].name} retomou o jogo.`);
      if (this.toAct >= 0 && !this.ownClock) {
        this.deadline = Date.now() + left;
        this.timers.turn = setTimeout(() => { this.timers.turn = null; this.onTimeout(); }, left * SCALE);
      }
      if (this.pendingFlow) { const fn = this.pendingFlow; this.pendingFlow = null; fn(); }
      else if (this._flowFn) { const fn = this._flowFn, ms = this._flowLeft; this._flowFn = null; this.later(ms / SCALE, fn); }
    }
    this.update();
    return null;
  }

  update() { this.lastActivity = Date.now(); this.hooks.update(this); }
  log(text) { this.hooks.log(this, text); }
  push(e) { e.seq = ++this.seq; this.ev.push(e); if (this.ev.length > 40) this.ev.shift(); }
  seatOf(token) { return this.seats.findIndex(p => p && p.token === token); }
  seatedCount() { return this.seats.filter(Boolean).length; }
  clearTimer(n) { if (this.timers[n]) { clearTimeout(this.timers[n]); this.timers[n] = null; } }
  later(ms, fn) {
    this.clearTimer('flow');
    this._flow = { fn, at: Date.now() + ms * SCALE };
    this.timers.flow = setTimeout(() => {
      this.timers.flow = null; this._flow = null;
      if (this.paused) this.pendingFlow = fn; else this.run(fn);
    }, ms * SCALE);
  }
  // v238: erro dentro de uma mesa fica nela (antes derrubava o servidor inteiro e todas as mesas)
  run(fn) { try { fn(); } catch (e) { if (this.hooks.fail) this.hooks.fail(this, e); else console.error(e); if (this.recover) this.recover(); } }
  destroy() { this.clearTimer('turn'); this.clearTimer('flow'); clearTimeout(this._botTimer); this._botTimer = null; }

  setTurn(i) {
    this.toAct = i;
    this.deadline = Date.now() + this.turnTime * 1000;
    this.clearTimer('turn');
    if (this.paused) { this.paused.left = this.turnTime * 1000; return; }
    this.timers.turn = setTimeout(() => { this.timers.turn = null; this.onTimeout(); }, (this.turnTime * 1000 + 300) * SCALE);
  }

  newSeat(player) {
    return { token: player.token, pid: player.pid, name: player.name, connected: true, discAt: 0, leaving: false, bot: !!player.bot, cpref: validColor(player.cpref) ? player.cpref : null };
  }

  // cor de cada lugar: quem escolheu primeiro fica com a cor; os outros pegam a cor padrão do lugar ou a primeira livre
  colorMap() {
    const out = Array(this.maxSeats).fill(-1), taken = new Set();
    this.seats.forEach((p, i) => { if (p && validColor(p.cpref) && !taken.has(p.cpref)) { out[i] = p.cpref; taken.add(p.cpref); } });
    this.seats.forEach((p, i) => {
      if (!p || out[i] >= 0) return;
      const c = !taken.has(i % 6) ? i % 6 : PALETTE.findIndex((_, k) => !taken.has(k));
      out[i] = c; taken.add(c);
    });
    return out;
  }
  colorIdx(i) { const c = (this._cmap || this.colorMap())[i]; return c >= 0 ? c : i % PALETTE.length; }
  colorHex(i) { return PALETTE[this.colorIdx(i)].hex; }

  setColor(token, c) {
    const i = this.seatOf(token);
    if (i === -1) return 'Sente-se primeiro.';
    if (!validColor(c)) return 'Cor inválida.';
    if (this.started && this.phase !== 'waiting' && this.phase !== 'ended') return 'A cor só muda antes da partida começar.';
    const other = this.colorMap().findIndex((x, k) => x === c && k !== i && this.seats[k] && validColor(this.seats[k].cpref));
    if (other >= 0) return `Essa cor já é de ${this.seats[other].name}.`;
    this.seats[i].cpref = c;
    this.update();
    return null;
  }

  sit(player, seatIdx) {
    const existing = this.seatOf(player.token);
    if (existing !== -1) {
      const p = this.seats[existing];
      if (p.leaving) { p.leaving = false; this.update(); return null; }
      return 'Você já está sentado nesta mesa.';
    }
    // partida salva: cada um volta para o lugar dele; quem não estava na partida só assiste
    if (this.resume && !player.bot) {
      const k = this.resume.seats.findIndex(x => x && !x.bot && x.pid === player.pid);
      if (k === -1) return 'Esta mesa está continuando uma partida salva: só quem jogou pode sentar (você pode assistir).';
      seatIdx = k;
      if (this.seats[k] && this.seats[k].bot) this.seats[k] = null; // um bot guardava o lugar
    }
    if (seatIdx == null || seatIdx < 0 || seatIdx >= this.maxSeats) seatIdx = this.seats.findIndex(s => !s);
    if (seatIdx === -1) return 'A mesa está cheia.';
    if (this.seats[seatIdx]) return 'Esse lugar já está ocupado.';
    this.seats[seatIdx] = Object.assign(this.newSeat(player), this.extraSeat ? this.extraSeat() : {});
    this.log(`${player.name} sentou na mesa.`);
    this.update();
    this.maybeStart();
    return null;
  }

  updateProfile(token, name) {
    const i = this.seatOf(token);
    if (i === -1) return;
    this.seats[i].name = name;
    this.update();
  }

  setConnected(token, connected) {
    const i = this.seatOf(token);
    if (i === -1) return;
    this.seats[i].connected = connected;
    this.seats[i].discAt = connected ? 0 : Date.now();
    if (connected) this.maybeStart();
    this.update();
  }

  sweep() {
    if (this.phase !== 'waiting') return;
    let changed = false;
    this.seats.forEach((p, i) => {
      if (p && (p.leaving || (!p.connected && Date.now() - p.discAt > 10 * 60 * 1000))) { this.seats[i] = null; changed = true; }
    });
    if (changed) this.update();
  }

  common() {
    return {
      started: this.started, host: this.hostInfo(), hostPid: this.hostPid, paused: this.paused ? { by: this.paused.by } : null, botLevel: this.botLevel,
      minPlayers: this.minPlayers(), viewers: this.hooks.viewers ? this.hooks.viewers(this) : 0
    };
  }

  seatInfo(p) {
    const i = this.seats.indexOf(p), ci = i >= 0 ? this.colorIdx(i) : 0;
    return { pid: p.pid, name: p.name, photo: this.hooks.photo(p.pid), connected: p.connected, leaving: p.leaving, bot: !!p.bot, ci, pc: PALETTE[ci].hex };
  }

  summary() {
    const players = this.seats.filter(Boolean);
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, turnTime: this.turnTime, hostPid: this.hostPid,
      seated: players.length, players: players.map(p => ({ name: p.name, photo: this.hooks.photo(p.pid) })),
      playing: this.phase !== 'waiting', started: this.started, createdAt: this.createdAt, botLevel: this.botLevel, bots: players.filter(p => p.bot).length
    };
  }
}

module.exports = { BaseTable, SCALE, PALETTE };
