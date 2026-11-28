// Base comum das mesas de Sueca e UNO: lugares, conexão, eventos para animação.
const SCALE = Number(process.env.TIME_SCALE || 1); // só para testes automáticos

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
    this.lastActivity = Date.now();
  }

  update() { this.lastActivity = Date.now(); this.hooks.update(this); }
  log(text) { this.hooks.log(this, text); }
  push(e) { e.seq = ++this.seq; this.ev.push(e); if (this.ev.length > 40) this.ev.shift(); }
  seatOf(token) { return this.seats.findIndex(p => p && p.token === token); }
  seatedCount() { return this.seats.filter(Boolean).length; }
  clearTimer(n) { if (this.timers[n]) { clearTimeout(this.timers[n]); this.timers[n] = null; } }
  later(ms, fn) { this.clearTimer('flow'); this.timers.flow = setTimeout(() => { this.timers.flow = null; fn(); }, ms * SCALE); }
  destroy() { this.clearTimer('turn'); this.clearTimer('flow'); }

  setTurn(i) {
    this.toAct = i;
    this.deadline = Date.now() + this.turnTime * 1000;
    this.clearTimer('turn');
    this.timers.turn = setTimeout(() => { this.timers.turn = null; this.onTimeout(); }, (this.turnTime * 1000 + 300) * SCALE);
  }

  newSeat(player) {
    return { token: player.token, pid: player.pid, name: player.name, connected: true, discAt: 0, leaving: false };
  }

  sit(player, seatIdx) {
    const existing = this.seatOf(player.token);
    if (existing !== -1) {
      const p = this.seats[existing];
      if (p.leaving) { p.leaving = false; this.update(); return null; }
      return 'Você já está sentado nesta mesa.';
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
      if (p && (p.leaving || (!p.connected && Date.now() - p.discAt > 3 * 60 * 1000))) { this.seats[i] = null; changed = true; }
    });
    if (changed) this.update();
  }

  seatInfo(p) {
    return { pid: p.pid, name: p.name, photo: this.hooks.photo(p.pid), connected: p.connected, leaving: p.leaving };
  }

  summary() {
    const players = this.seats.filter(Boolean);
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, turnTime: this.turnTime,
      seated: players.length, players: players.map(p => ({ name: p.name, photo: this.hooks.photo(p.pid) })),
      playing: this.phase !== 'waiting', createdAt: this.createdAt
    };
  }
}

module.exports = { BaseTable, SCALE };
