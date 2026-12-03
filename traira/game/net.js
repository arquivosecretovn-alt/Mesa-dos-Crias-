// ============================================================================
// NET — o lado do cliente quando o jogo roda no servidor (Mesa dos Crias).
// Mesma interface da LocalTable: send(ação), advance(dt), state().
//   - os outros jogadores são interpolados entre os dois últimos estados
//   - o seu boneco é previsto na hora (sem esperar o servidor) e corrigido
//
// transport = { send(action), onState(cb) }   ← na Mesa: socket.emit / socket.on
// ============================================================================
import { moveBody, validPos } from './geo.js';

export class NetTable {
  constructor(transport, meId) {
    this.t = transport;
    this.me = meId;
    this.prev = null; this.cur = null;
    this.gap = 1 / 15; this.since = 0;
    this.input = { mx: 0, my: 0 };
    this.pred = null;
    transport.onState(st => this.recv(st));
  }

  send(a) {
    if (a.type === 'move') this.input = { mx: a.mx, my: a.my };
    this.t.send(a);
    return { ok: true, pending: true };
  }

  recv(st) {
    if (this.cur) this.gap = this.gap * 0.85 + Math.max(0.02, Math.min(0.4, this.since)) * 0.15;
    this.prev = this.cur;
    this.cur = st;
    this.since = 0;
    const meS = st.players.find(p => p.id === this.me);
    if (!meS) { this.pred = null; return; }
    if (!this.pred || st.phase !== 'play') { this.pred = { x: meS.x, y: meS.y }; return; }
    // corrige a previsão devagar; se errou muito (duto, reunião), pula
    const d = Math.hypot(meS.x - this.pred.x, meS.y - this.pred.y);
    if (d > 140) { this.pred.x = meS.x; this.pred.y = meS.y; }
    else if (d > 2) { this.pred.x += (meS.x - this.pred.x) * 0.25; this.pred.y += (meS.y - this.pred.y) * 0.25; }
  }

  advance(dt) {
    this.since += dt;
    const st = this.cur;
    if (!st || !this.pred || st.phase !== 'play') return;
    const meS = st.players.find(p => p.id === this.me);
    if (!meS) return;
    const { mx, my } = this.input;
    if (Math.hypot(mx, my) > 0.05) {
      const spd = (st.settings.speed || 235) * (meS.alive ? 1 : 1.12);
      moveBody(this.pred, mx * spd * dt, my * spd * dt);
    }
  }

  state() {
    const st = this.cur;
    if (!st) return null;
    const k = Math.min(1, this.since / this.gap);
    const before = new Map((this.prev?.players || []).map(p => [p.id, p]));
    const players = st.players.map(p => {
      if (p.id === this.me && this.pred && st.phase === 'play') return { ...p, x: this.pred.x, y: this.pred.y, moving: Math.hypot(this.input.mx, this.input.my) > 0.05 };
      const b = before.get(p.id);
      if (!b || Math.hypot(b.x - p.x, b.y - p.y) > 160) return p;
      return { ...p, x: b.x + (p.x - b.x) * k, y: b.y + (p.y - b.y) * k };
    });
    return { ...st, players };
  }
}

// Transporte de teste: um servidor dentro da própria página, com atraso de rede.
export function loopback(room, pid, latency = 90) {
  let cb = () => {};
  const jitter = () => latency * (0.8 + Math.random() * 0.4);
  return {
    deliver: st => setTimeout(() => cb(st), jitter()),
    send: a => setTimeout(() => room.action(pid, a), jitter()),
    onState: f => { cb = f; },
  };
}
