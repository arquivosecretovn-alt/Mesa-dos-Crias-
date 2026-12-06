// Traíra dentro da Mesa: esta mesa só cuida dos lugares, do visual de cada cria e do resultado.
// O jogo em si roda na TrairaRoom (traira/server/room.js), que é módulo ES e vem igual ao protótipo.
const { BaseTable } = require('./base');

let M = null;
const ready = Promise.all([import('./traira/server/room.js'), import('./traira/game/theme.js'), import('./traira/game/sprites.js')])
  .then(([room, theme, sprites]) => {
    M = { TrairaRoom: room.TrairaRoom, THEME: theme.THEME, HATS: sprites.HATS.map(h => h.id), FACES: sprites.FACES.map(f => f.id) };
  })
  .catch(e => console.error('[traira] não carregou o jogo:', e));

// mesmos nomes e mesmo sorteio de visual dos bots do protótipo (game/main.js)
const BOT_NAMES = ['Jotinha', 'Babi', 'Dudu', 'Kaká', 'Tchelo', 'Mari', 'Biel', 'Lari', 'Guga', 'Nanda', 'Pedrinho', 'Juju'];
const botLook = (list, keepDefault, def) => (Math.random() < keepDefault ? def : list[1 + Math.floor(Math.random() * (list.length - 1))]);
const shuffle = a => a.sort(() => Math.random() - 0.5);
const HUMAN = 'h'; // id de jogo das pessoas: 'h' + pid da Mesa (o mesmo em qualquer lugar e depois de recarregar)

class TrairaTable extends BaseTable {
  constructor(opts, hooks) {
    const count = Math.max(4, Math.min(10, Math.floor(Number(opts.count) || 8)));
    super({ ...opts, maxSeats: count, turnTime: 60 }, hooks);
    this.game = 'traira';
    this.count = count;
    this.imps = count >= 7 && Number(opts.imps) === 2 ? 2 : 1;
    this.room = null;
    this.round = 0;
    this.cast = new Map();  // id de jogo -> { pid, name } de quem está na partida
    this.result = null;
  }

  minPlayers() { return 1; }
  extraSeat() { return { look: null }; }
  maybeStart() { /* a partida só começa quando o anfitrião aperta Começar */ }

  sit(player, seatIdx) {
    if (player.bot) return 'No Traíra os bots entram sozinhos na partida.';
    const err = super.sit(player, seatIdx);
    // voltou pra mesa no meio da partida: retoma o próprio boneco
    if (!err && this.phase === 'playing' && this.cast.has(HUMAN + player.pid)) this.room.reconnect(HUMAN + player.pid);
    return err;
  }

  idOf(token) { const i = this.seatOf(token); return i === -1 ? null : HUMAN + this.seats[i].pid; }

  act(token, type, d = {}) {
    const i = this.seatOf(token);
    if (type === 'look') {
      if (i === -1) return 'Sente-se primeiro.';
      if (!M) return null;
      const L = {};
      if (Number.isInteger(d.color) && d.color >= 0 && d.color < M.THEME.players.length) L.color = d.color;
      if (Number.isInteger(d.skin) && d.skin >= 0 && d.skin < M.THEME.skins.length) L.skin = d.skin;
      if (M.HATS.includes(d.hat)) L.hat = d.hat;
      if (M.FACES.includes(d.face)) L.face = d.face;
      this.seats[i].look = L;
      this.update();
      return null;
    }
    if (type === 'go') {
      if (!this.isHost(token)) return 'Só o anfitrião começa a partida.';
      if (this.phase === 'playing') return 'A partida já está rolando.';
      if (!M) return 'O jogo ainda está carregando, tente de novo em 1 segundo.';
      this.started = true;
      return this.launch();
    }
    return 'Ação inválida.';
  }

  // comandos do jogo (andar, usar, votar…): vão direto para a sala, que confere tudo
  onPause() { if (this.room) this.room.paused = true; }
  onResume() { if (this.room) { this.room.paused = false; this.room.last = this.room.now(); } }

  input(token, a) {
    if (this.phase !== 'playing' || !this.room || this.paused) return;
    const id = this.idOf(token);
    if (!id || !this.cast.has(id)) return;
    try { this.room.action(id, a); } catch (e) { console.error('[traira] ação recusada:', a && a.type, e.message); }
  }

  launch() {
    const humans = this.seats.map((p, seat) => (p && !p.leaving ? { p, seat } : null)).filter(Boolean);
    if (!humans.length) return 'Ninguém sentado na mesa.';
    const { THEME, HATS, FACES } = M;
    const nColors = THEME.players.length, nSkins = THEME.skins.length;
    const taken = new Set();
    const players = humans.map(({ p, seat }) => {
      const L = p.look || {};
      let c = Number.isInteger(L.color) ? L.color : seat % nColors;
      // duas pessoas com a mesma cor: a segunda ganha uma cor livre
      if (taken.has(c)) c = [...Array(nColors).keys()].find(k => !taken.has(k));
      taken.add(c);
      return { id: HUMAN + p.pid, name: String(p.name).slice(0, 12), color: c, colorName: THEME.players[c].name,
        skin: Number.isInteger(L.skin) ? L.skin : c % nSkins, hat: L.hat || 'cap', face: L.face || 'none', bot: false };
    });
    const freeColors = shuffle([...Array(nColors).keys()].filter(k => !taken.has(k)));
    const used = new Set(players.map(p => p.name.toLowerCase()));
    const names = shuffle(BOT_NAMES.filter(n => !used.has(n.toLowerCase())));
    for (let k = 0; players.length < this.count; k++) {
      const c = freeColors[k % freeColors.length];
      players.push({ id: 'b' + k, name: names[k % names.length], color: c, colorName: THEME.players[c].name,
        skin: Math.floor(Math.random() * nSkins), hat: botLook(HATS, 0.35, 'cap'), face: botLook(FACES, 0.55, 'none'), bot: true });
    }
    if (this.room) this.room.stop();
    this.cast = new Map(humans.map(({ p }) => [HUMAN + p.pid, { pid: p.pid, name: p.name }]));
    this.round++;
    this.handId++;
    this.result = null;
    this.phase = 'playing';
    this.room = new M.TrairaRoom({
      players,
      settings: { impostors: this.imps },
      send: (id, st) => { const c = this.cast.get(id); if (c) this.hooks.emit(this, c.pid, 'traira:state', st); },
      onGameOver: w => this.gameOver(w)
    });
    this.room.start();
    // quem já estava fora quando a partida começou fica parado (um bot assume em 45 s)
    humans.forEach(({ p }) => { if (!p.connected) this.room.disconnect(HUMAN + p.pid); });
    this.log(`🚀 Partida ${this.round} do Traíra: ${humans.length} ${humans.length === 1 ? 'cria' : 'crias'} + ${this.count - humans.length} bots, ${this.imps} ${this.imps === 1 ? 'Traíra' : 'Traíras'} na estação.`);
    this.update();
    return null;
  }

  gameOver(w) {
    if (this.room) this.room.stop();
    this.phase = 'waiting';
    this.result = { team: w.team, reason: w.reason, duration: w.duration, meetings: w.meetings, round: this.round };
    this.log(w.team === 'impostor' ? `🔪 ${w.impostors.length > 1 ? 'Os Traíras venceram' : 'O Traíra venceu'}! ${w.reason}` : `🧑‍🚀 A tripulação venceu! ${w.reason}`);
    // Ranking e Maestrias: só as pessoas (os bots ficam de fora)
    for (const r of w.players || []) {
      const c = this.cast.get(r.id);
      if (!c) continue;
      this.hooks.stat(c.pid, c.name, 'traira', st => {
        st.games = (st.games || 0) + 1;
        if (r.won) st.wins = (st.wins || 0) + 1;
        if (r.won && r.role === 'impostor') st.impWins = (st.impWins || 0) + 1;
        st.kills = (st.kills || 0) + (r.kills || 0);
        st.tasks = (st.tasks || 0) + (r.tasks || 0);
        st.votes = (st.votes || 0) + (r.votesRight || 0);
      });
    }
    // quem saiu durante a partida libera o lugar agora
    this.seats.forEach((p, k) => { if (p && p.leaving) this.seats[k] = null; });
    this.update();
  }

  stopGame() {
    if (this.room) this.room.stop();
    this.room = null;
    this.cast = new Map();
    this.phase = 'waiting';
    this.started = false;
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    this.seats[i] = null;
    this.log(`${p.name} saiu da estação.`);
    if (this.phase === 'playing' && this.room) this.room.disconnect(HUMAN + p.pid);
    if (!this.seats.some(Boolean)) this.stopGame();
    this.update();
  }

  setConnected(token, connected) {
    super.setConnected(token, connected);
    const id = this.idOf(token);
    if (!id || this.phase !== 'playing' || !this.room || !this.cast.has(id)) return;
    if (connected) this.room.reconnect(id); else this.room.disconnect(id);
  }

  destroy() { super.destroy(); if (this.room) this.room.stop(); this.room = null; }

  snapshot(token) {
    const you = this.seatOf(token);
    const me = you === -1 ? null : this.seats[you];
    const myId = me ? HUMAN + me.pid : null;
    return {
      id: this.id, game: this.game, name: this.name, maxSeats: this.maxSeats, you, phase: this.phase, handId: this.handId,
      seats: this.seats.map(p => (p ? { ...this.seatInfo(p), look: p.look } : null)),
      count: this.count, imps: this.imps, round: this.round, result: this.result,
      myId, inGame: this.phase === 'playing' && myId && this.cast.has(myId) ? myId : null,
      ev: this.ev, hostPid: this.hostPid, isHost: you !== -1 && you === this.hostSeat(), toAct: -1, myTurn: false, turnLeft: 0,
      ...this.common()
    };
  }

  // entre uma partida e outra a sala está esperando o anfitrião (não em pausa)
  summary() { return { ...super.summary(), started: this.phase === 'playing', count: this.count, imps: this.imps, round: this.round }; }
}

module.exports = { TrairaTable, ready };
