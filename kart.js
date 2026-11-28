// Kart dos Crias online: até 6 pilotos (o resto do grid é bot).
// A física roda em cada tela: cada um manda a posição do próprio kart e o anfitrião manda a dos bots.
// O servidor só organiza a sala, dá a largada, repassa as posições e fecha o resultado.
const { BaseTable } = require('./base');

const TRACKS = ['serra', 'praia', 'lisboa'];
const TRACK_NAME = { serra: 'Circuito da Serra', praia: 'Praia dos Crias', lisboa: 'Ladeiras de Lisboa' };
const CHARS = ['cria', 'capi', 'mica', 'tuca', 'jacare', 'vovo', 'robo', 'sardinha', 'waffle'];
const KARTS = ['classico', 'foguete', 'buggy', 'bolha'];
const GRID = 6;

class KartTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: 6, turnTime: 60 }, hooks);
    this.game = 'kart';
    this.track = TRACKS.includes(opts.track) ? opts.track : 'rodizio';
    this.nextTrack = 0;
    this.race = 0;
    this.grid = [];
    this.startAt = 0;
    this.finish = {};
    this.prog = {};
    this.result = null;
    this.raceTrack = null;
  }

  minPlayers() { return 1; }
  extraSeat() { return { char: null, kart: null, color: null }; }

  // depois de "Iniciar partida", as corridas vão saindo uma atrás da outra
  maybeStart() {
    if (this.phase !== 'waiting' || this.timers.flow || !this.started) return;
    if (!this.seats.some(p => p && p.connected && !p.leaving)) return;
    this.later(800, () => this.startRace());
  }

  startRace() {
    const humans = this.seats.map((p, seat) => (p && !p.leaving ? { p, seat } : null)).filter(Boolean);
    if (!humans.length) { this.phase = 'waiting'; this.started = false; this.update(); return; }
    this.race++;
    this.handId++;
    this.raceTrack = this.track === 'rodizio' ? TRACKS[this.nextTrack++ % TRACKS.length] : this.track;
    const used = new Set(humans.map(h => h.p.char).filter(Boolean));
    const pool = CHARS.filter(c => !used.has(c)).sort(() => Math.random() - 0.5);
    const grid = humans.map(({ p, seat }) => ({ id: 'p' + seat, seat, name: p.name, char: CHARS.includes(p.char) ? p.char : CHARS[seat % CHARS.length], kart: KARTS.includes(p.kart) ? p.kart : 'classico', color: Number.isInteger(p.color) ? p.color : seat % 6, bot: false }));
    // duas pessoas com a mesma cor: a segunda ganha uma cor livre
    const taken = new Set();
    grid.forEach(g => { if (taken.has(g.color)) g.color = [0, 1, 2, 3, 4, 5].find(c => !taken.has(c)) ?? g.color; taken.add(g.color); });
    let b = 0;
    while (grid.length < GRID) { const c = pool[b] || CHARS[b % CHARS.length]; grid.push({ id: 'b' + b, seat: -1, char: c, kart: KARTS[Math.floor(Math.random() * KARTS.length)], bot: true }); b++; }
    // quem chegou atrás na corrida anterior larga na frente
    const lastOrder = this.result ? this.result.order.map(o => o.id) : null;
    if (lastOrder) grid.sort((x, y) => { const ix = lastOrder.indexOf(x.id), iy = lastOrder.indexOf(y.id); return (iy === -1 ? -1 : iy) - (ix === -1 ? -1 : ix); });
    else grid.sort(() => Math.random() - 0.5);
    this.grid = grid;
    this.finish = {};
    this.prog = {};
    this.result = null;
    this._clock = false;
    this.phase = 'racing';
    this.startAt = Date.now();
    this.push({ type: 'start', race: this.race, track: this.raceTrack, grid });
    this.log(`🏁 Corrida ${this.race}: ${TRACK_NAME[this.raceTrack]}! Valendo!`);
    // corrida trava? fecha sozinha em 6 minutos
    this.later(6 * 60 * 1000, () => this.endRace());
    this.update();
  }

  // posições que passam pelo servidor: guarda só o progresso, para o resultado de quem não terminou
  track_(id, prog) { if (this.phase === 'racing' && typeof id === 'string' && Number.isFinite(prog)) this.prog[id] = prog; }

  canControl(token, id) {
    const i = this.seatOf(token);
    if (i === -1) return false;
    if (id === 'p' + i) return true;
    return /^b\d$/.test(id) && i === this.hostSeat();
  }

  act(token, type, d = {}) {
    const i = this.seatOf(token);
    if (type === 'setup') {
      if (i === -1) return 'Sente-se primeiro.';
      const p = this.seats[i];
      if (CHARS.includes(d.char)) p.char = d.char;
      if (KARTS.includes(d.kart)) p.kart = d.kart;
      if (Number.isInteger(d.color) && d.color >= 0 && d.color < 6) p.color = d.color;
      this.update();
      return null;
    }
    if (type === 'track') {
      if (!this.isHost(token)) return 'Só o anfitrião escolhe a pista.';
      const t = String(d.track);
      if (t !== 'rodizio' && !TRACKS.includes(t)) return 'Pista inválida.';
      this.track = t;
      this.update();
      return null;
    }
    if (type === 'go') {
      if (!this.isHost(token)) return 'Só o anfitrião dá a largada.';
      if (this.phase === 'results') { this.clearTimer('flow'); this.phase = 'waiting'; }
      if (!this.started) return this.start(token);
      if (this.phase === 'waiting') { this.maybeStart(); return null; }
      return null;
    }
    if (type === 'finish') {
      if (this.phase !== 'racing') return null;
      const id = String(d.id), r = Number(d.race), time = Number(d.time);
      if (r !== this.race || !this.canControl(token, id) || !this.grid.some(g => g.id === id)) return null;
      if (this.finish[id] || !Number.isFinite(time) || time < 10) return null;
      this.finish[id] = { time, at: Date.now() };
      const g = this.grid.find(x => x.id === id);
      if (!g.bot) { const m = Math.floor(time / 60), sec = (time % 60).toFixed(1).padStart(4, '0'); this.log(`🏁 ${this.nameOf(g)} cruzou a linha (${m}:${sec}).`); }
      this.checkEnd();
      return null;
    }
    return 'Ação inválida.';
  }

  nameOf(g) { return g.bot ? g.name || g.char : (this.seats[g.seat] ? this.seats[g.seat].name : g.name); }

  checkEnd() {
    if (this.phase !== 'racing') return;
    const humans = this.grid.filter(g => !g.bot && this.seats[g.seat] && this.seats[g.seat].connected);
    const allIn = humans.every(g => this.finish[g.id]);
    if (allIn) { this.later(2500, () => this.endRace()); return; }
    // o primeiro chegou: os outros têm 60 s
    if (Object.keys(this.finish).length === 1 && !this._clock) { this._clock = true; this.later(60000, () => this.endRace()); }
  }

  endRace() {
    if (this.phase !== 'racing') return;
    const done = this.grid.filter(g => this.finish[g.id]).sort((a, b) => this.finish[a.id].time - this.finish[b.id].time);
    const rest = this.grid.filter(g => !this.finish[g.id]).sort((a, b) => (this.prog[b.id] || 0) - (this.prog[a.id] || 0));
    const order = [...done, ...rest].map(g => ({ id: g.id, seat: g.seat, bot: g.bot, char: g.char, name: g.bot ? null : this.nameOf(g), time: this.finish[g.id] ? this.finish[g.id].time : null }));
    this.result = { race: this.race, track: this.raceTrack, order };
    this.phase = 'results';
    this.push({ type: 'end', race: this.race });
    const win = order[0];
    this.log(win.bot ? '🏁 Um bot venceu essa! Revanche já já.' : `🏁 ${win.name} venceu a corrida!`);
    order.forEach((o, pos) => {
      if (o.bot) return;
      const p = this.seats[o.seat];
      if (!p) return;
      this.hooks.stat(p.pid, p.name, 'kart', st => {
        st.races = (st.races || 0) + 1;
        if (pos === 0) st.wins = (st.wins || 0) + 1;
        if (pos < 3) st.podiums = (st.podiums || 0) + 1;
        if (o.time && (!st.best || o.time < st.best)) st.best = Math.round(o.time * 10) / 10;
      });
    });
    this.update();
    // próxima corrida sozinha em 14 s (o anfitrião pode adiantar)
    this.later(14000, () => {
      this.phase = 'waiting';
      this.seats.forEach((p, k) => { if (p && p.leaving) this.seats[k] = null; });
      this.update();
      this.maybeStart();
    });
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    this.seats[i] = null;
    this.log(`${p.name} saiu da sala.`);
    if (!this.seats.some(Boolean)) { this.clearTimer('flow'); this.started = false; this.phase = 'waiting'; }
    else if (this.phase === 'racing') this.checkEnd();
    this.update();
  }

  setConnected(token, connected) {
    super.setConnected(token, connected);
    if (!connected && this.phase === 'racing') this.checkEnd();
  }

  snapshot(token) {
    const you = this.seatOf(token);
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, you, phase: this.phase, handId: this.handId,
      seats: this.seats.map(p => (p ? { ...this.seatInfo(p), char: p.char, kart: p.kart, color: p.color } : null)),
      track: this.track, race: this.race, raceTrack: this.raceTrack, grid: this.grid,
      raceMs: this.phase === 'racing' ? Date.now() - this.startAt : 0,
      finished: Object.keys(this.finish), result: this.result, ev: this.ev, hostPid: this.hostPid,
      isHost: you !== -1 && you === this.hostSeat(), toAct: -1, myTurn: false, turnLeft: 0,
      ...this.common()
    };
  }

  summary() { return { ...super.summary(), track: this.track, race: this.race }; }
}

module.exports = { KartTable, TRACKS };
