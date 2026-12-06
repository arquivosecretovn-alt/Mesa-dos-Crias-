// ============================================================================
// SALA DO SERVIDOR — o servidor é quem manda. Roda igual no Node (Mesa dos
// Crias) e no navegador (modo de teste #rede).
//
//   const room = new TrairaRoom({ players, settings, send, onGameOver });
//   room.start();
//   socket.on('table:action', a => room.action(playerId, a));
//   socket.on('disconnect', () => room.disconnect(playerId));
//   // ao voltar com o mesmo playerId: room.reconnect(playerId)
//
// send(playerId, state) deve fazer socket.emit('table:state', state).
// onGameOver(winner) recebe o resumo por jogador pro Ranking/Maestrias.
// ============================================================================
import { createGame, applyAction, tick, viewFor } from '../game/engine.js';
import { newBrain } from '../game/bots.js';

// ações que mudam muito a tela: manda estado na hora em vez de esperar o próximo envio
const URGENT = new Set(['kill', 'report', 'emergency', 'vote', 'chat', 'sabotage', 'fixLights', 'vent', 'task', 'cams']);

export class TrairaRoom {
  constructor({ players, settings = {}, send, onGameOver = () => {}, tickHz = 30, sendHz = 15, awayGrace = 45, now = () => Date.now() }) {
    this.players = players;          // [{ id, name, color, colorName, skin, bot }]
    this.settings = settings;
    this.send = send;
    this.onGameOver = onGameOver;
    this.tickHz = tickHz;
    this.sendHz = sendHz;
    this.awayGrace = awayGrace;      // segundos até um bot assumir quem caiu
    this.now = now;
    this.s = null;
    this.timers = [];
    this.reported = false;
  }

  start() {
    this.stop();
    this.s = createGame(this.players, this.settings);
    this.reported = false;
    this.last = this.now();
    this.timers.push(setInterval(() => this.loop(), 1000 / this.tickHz));
    this.timers.push(setInterval(() => this.broadcast(), 1000 / this.sendHz));
    this.broadcast();
  }

  stop() { this.timers.forEach(clearInterval); this.timers = []; }

  loop() {
    const t = this.now();
    if (this.paused) { this.last = t; return; }   // pausa geral da Mesa: a estação congela
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    // quem caiu há muito tempo vira bot até voltar
    for (const p of this.s.players) {
      if (p.away && !p.bot && t - p.awaySince > this.awayGrace * 1000) {
        p.bot = true; p.brain = newBrain(); p.takeover = true;
      }
    }
    tick(this.s, dt);
    if (this.s.phase === 'over' && !this.reported) {
      this.reported = true;
      this.broadcast();
      this.onGameOver(this.s.winner);
    }
  }

  humans() { return this.s.players.filter(p => (!p.bot || p.takeover) && !p.away); }

  broadcast() {
    if (!this.s) return;
    for (const p of this.humans()) this.send(p.id, viewFor(this.s, p.id));
  }

  action(pid, a) {
    if (!this.s || !a || typeof a.type !== 'string') return { ok: false };
    const p = this.s.players.find(x => x.id === pid);
    if (!p || p.away || (p.bot && !p.takeover)) return { ok: false };
    if (p.takeover) return { ok: false };   // o bot está no controle até reconectar
    const r = applyAction(this.s, pid, a);
    if (r.ok && URGENT.has(a.type)) this.broadcast();
    return r;
  }

  disconnect(pid) {
    const p = this.s?.players.find(x => x.id === pid);
    if (!p) return;
    p.away = true; p.awaySince = this.now(); p.mx = p.my = 0;
  }

  reconnect(pid) {
    const p = this.s?.players.find(x => x.id === pid);
    if (!p) return false;
    p.away = false;
    if (p.takeover) { p.bot = false; p.brain = null; p.takeover = false; p.mx = p.my = 0; }
    this.send(pid, viewFor(this.s, pid));
    return true;
  }
}
