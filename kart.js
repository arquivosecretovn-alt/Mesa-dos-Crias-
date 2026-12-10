// Kart dos Crias online: até 8 pilotos (o resto do grid é bot). Modos: corridas soltas, campeonato de 4 pistas
// (pontos e pódio no fim) e batalha de balões (arena; quem perde os 3 balões sai; vence o último).
// A física roda em cada tela: cada um manda a posição do próprio kart e o anfitrião manda a dos bots.
// O servidor só organiza a sala, dá a largada, repassa as posições e fecha o resultado.
const { BaseTable } = require('./base');

const TRACKS = ['serra', 'praia', 'lisboa', 'teresopolis', 'porto', 'bruxelas', 'kingston', 'vale'];
const TRACK_NAME = { serra: 'Circuito da Serra', praia: 'Praia dos Crias', lisboa: 'Ladeiras de Lisboa', teresopolis: 'Teresópolis à Noite', porto: 'Ribeira do Porto', bruxelas: 'Bruxelas Real', kingston: 'Kingston Reggae', vale: 'Vale das Cachoeiras', arena: 'Arena dos Balões' };
const KMODES = ['corrida', 'campeonato', 'balao'];
// arenas abertas da batalha de balões (o anfitrião escolhe; 'sorteio' troca a cada batalha)
const ARENAS = ['arena', 'arena_praca', 'arena_praia', 'arena_neon'];
Object.assign(TRACK_NAME, { arena: 'Coliseu dos Crias', arena_praca: 'Praça da Serra à Noite', arena_praia: 'Areia de Kingston', arena_neon: 'Arena Neon' });
const CUP_RACES = 4, CUP_PTS = [15, 12, 10, 8, 6, 4, 2, 1];
const BATTLE_MS = 3 * 60 * 1000;
const CHARS = ['cria', 'capi', 'mica', 'tuca', 'jacare', 'vovo', 'robo', 'sardinha', 'waffle'];
const KARTS = ['classico', 'foguete', 'buggy', 'bolha', 'muscle', 'eletrico', 'moto', 'lambreta', 'cross'];
const CHAR_NAME = { cria: 'Cria', capi: 'Capi', mica: 'Mica', tuca: 'Tuca', jacare: 'Zé Jacaré', vovo: 'Vovó Turbo', robo: 'Robozinho', sardinha: 'Dona Sardinha', waffle: 'Barão Waffle' };
const GRID = 8;

class KartTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: GRID, turnTime: 60 }, hooks);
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
    this.kmode = KMODES.includes(opts.kmode) ? opts.kmode : 'corrida';
    this.cup = null;          // campeonato em andamento: { race, order, pts, names }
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
    this.raceMode = this.kmode;
    if (this.kmode === 'balao') this.raceTrack = ARENAS.includes(this.arena) ? this.arena : ARENAS[this.race % ARENAS.length];
    else if (this.kmode === 'campeonato') {
      // novo campeonato: 4 pistas sorteadas (a escolhida pelo anfitrião abre, se não for rodízio)
      if (!this.cup || this.cup.race >= CUP_RACES) {
        const pool = TRACKS.filter(t => t !== this.track).sort(() => Math.random() - 0.5);
        const order = (this.track !== 'rodizio' ? [this.track, ...pool] : pool).slice(0, CUP_RACES);
        this.cup = { race: 0, order, pts: {}, names: {} };
      }
      this.raceTrack = this.cup.order[this.cup.race];
    } else this.raceTrack = this.track === 'rodizio' ? TRACKS[this.nextTrack++ % TRACKS.length] : this.track;
    const used = new Set(humans.map(h => h.p.char).filter(Boolean));
    const pool = CHARS.filter(c => !used.has(c)).sort(() => Math.random() - 0.5);
    const grid = humans.map(({ p, seat }) => ({ id: 'p' + seat, seat, name: p.name, char: CHARS.includes(p.char) ? p.char : CHARS[seat % CHARS.length], kart: KARTS.includes(p.kart) ? p.kart : 'classico', color: Number.isInteger(p.color) ? p.color : seat % GRID, bot: false }));
    // duas pessoas com a mesma cor: a segunda ganha uma cor livre
    const taken = new Set();
    grid.forEach(g => { if (taken.has(g.color)) g.color = [0, 1, 2, 3, 4, 5, 6, 7].find(c => !taken.has(c)) ?? g.color; taken.add(g.color); });
    let b = 0;
    // no campeonato os bots são os mesmos nas 4 pistas
    const cupBots = this.kmode === 'campeonato' && this.cup && this.cup.bots;
    while (grid.length < GRID) { const c = cupBots && cupBots[b] ? cupBots[b].char : pool[b] || CHARS[b % CHARS.length]; grid.push({ id: 'b' + b, seat: -1, char: c, kart: cupBots && cupBots[b] ? cupBots[b].kart : KARTS[Math.floor(Math.random() * KARTS.length)], bot: true }); b++; }
    if (this.kmode === 'campeonato' && this.cup && !this.cup.bots) this.cup.bots = grid.filter(g => g.bot).map(g => ({ char: g.char, kart: g.kart }));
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
    this.push({ type: 'start', race: this.race, track: this.raceTrack, grid, mode: this.raceMode });
    this.log(this.raceMode === 'balao' ? '🎈 Batalha de balões! Estoure os balões da galera e não perca os seus.'
      : this.raceMode === 'campeonato' ? `🏆 Campeonato · pista ${this.cup.race + 1}/${CUP_RACES}: ${TRACK_NAME[this.raceTrack]}!` : `🏁 Corrida ${this.race}: ${TRACK_NAME[this.raceTrack]}! Valendo!`);
    // corrida trava? fecha sozinha em 6 minutos (batalha: 3 minutos + largada)
    this.later(this.raceMode === 'balao' ? BATTLE_MS + 5000 : 6 * 60 * 1000, () => this.endRace());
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

  onResume(dur) { if (this.startAt) this.startAt += dur; }

  act(token, type, d = {}) {
    const i = this.seatOf(token);
    if (type === 'setup') {
      if (i === -1) return 'Sente-se primeiro.';
      const p = this.seats[i];
      if (CHARS.includes(d.char)) p.char = d.char;
      if (KARTS.includes(d.kart)) p.kart = d.kart;
      if (Number.isInteger(d.color) && d.color >= 0 && d.color < GRID) p.color = d.color;
      this.update();
      return null;
    }
    if (type === 'kmode') {
      if (!this.isHost(token)) return 'Só o anfitrião escolhe o modo.';
      if (!KMODES.includes(d.kmode)) return 'Modo inválido.';
      if (this.phase === 'racing') return 'Espere a corrida acabar.';
      this.kmode = d.kmode; this.cup = null;
      this.update();
      return null;
    }
    if (type === 'track') {
      if (!this.isHost(token)) return 'Só o anfitrião escolhe a pista.';
      const t = String(d.track);
      if (ARENAS.includes(t) || t === 'sorteio') { this.arena = t; this.update(); return null; }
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
      if (this.finish[id] || !Number.isFinite(time) || time < (this.raceMode === 'balao' ? 1 : 10)) return null;
      this.finish[id] = { time, at: Date.now() };
      const g = this.grid.find(x => x.id === id);
      // na batalha, "terminar" = perder o último balão
      if (this.raceMode === 'balao') this.log(`🎈 ${this.nameOf(g)} perdeu todos os balões!`);
      else if (!g.bot) { const m = Math.floor(time / 60), sec = (time % 60).toFixed(1).padStart(4, '0'); this.log(`🏁 ${this.nameOf(g)} cruzou a linha (${m}:${sec}).`); }
      this.checkEnd();
      return null;
    }
    return 'Ação inválida.';
  }

  nameOf(g) { return g.bot ? g.name || CHAR_NAME[g.char] || g.char : (this.seats[g.seat] ? this.seats[g.seat].name : g.name); }

  checkEnd() {
    if (this.phase !== 'racing') return;
    if (this.raceMode === 'balao') {
      // sobrou só um (ou nenhum humano com balão): acabou
      const alive = this.grid.filter(g => !this.finish[g.id] && (g.bot || (this.seats[g.seat] && this.seats[g.seat].connected)));
      const humansAlive = alive.filter(g => !g.bot);
      if (alive.length <= 1 || !humansAlive.length) this.later(2500, () => this.endRace());
      return;
    }
    const humans = this.grid.filter(g => !g.bot && this.seats[g.seat] && this.seats[g.seat].connected);
    const allIn = humans.every(g => this.finish[g.id]);
    if (allIn) { this.later(2500, () => this.endRace()); return; }
    // o primeiro chegou: os outros têm 60 s
    if (Object.keys(this.finish).length === 1 && !this._clock) { this._clock = true; this.later(60000, () => this.endRace()); }
  }

  endRace() {
    if (this.phase !== 'racing') return;
    const battle = this.raceMode === 'balao';
    const done = this.grid.filter(g => this.finish[g.id]).sort((a, b) => (battle ? -1 : 1) * (this.finish[a.id].time - this.finish[b.id].time));
    const rest = this.grid.filter(g => !this.finish[g.id]).sort((a, b) => (this.prog[b.id] || 0) - (this.prog[a.id] || 0));
    // corrida: quem chegou primeiro, depois quem andou mais. Batalha: quem ainda tem balão (mais balões), depois quem saiu por último
    const list = battle ? [...rest, ...done] : [...done, ...rest];
    const order = list.map(g => ({ id: g.id, seat: g.seat, bot: g.bot, char: g.char, name: g.bot ? null : this.nameOf(g), time: !battle && this.finish[g.id] ? this.finish[g.id].time : null, out: battle ? !!this.finish[g.id] : undefined, balloons: battle && !this.finish[g.id] ? Math.floor((this.prog[g.id] || 0) / 1000) : undefined }));
    this.result = { race: this.race, track: this.raceTrack, order, mode: this.raceMode };
    if (this.raceMode === 'campeonato' && this.cup) {
      const c = this.cup;
      order.forEach((o, pos) => { c.pts[o.id] = (c.pts[o.id] || 0) + (CUP_PTS[pos] || 0); c.names[o.id] = { name: o.name, char: o.char, bot: o.bot, seat: o.seat }; });
      c.race++;
      const table = Object.keys(c.pts).map(id => ({ id, ...c.names[id], pts: c.pts[id], add: CUP_PTS[order.findIndex(o => o.id === id)] || 0 })).sort((a, b) => b.pts - a.pts);
      this.result.cup = { race: c.race, of: CUP_RACES, table, final: c.race >= CUP_RACES, next: c.race < CUP_RACES ? c.order[c.race] : null };
      if (c.race >= CUP_RACES) {
        const champ = table[0];
        this.log(champ.bot ? '🏆 Um bot levou o campeonato! Revanche?' : `🏆 ${champ.name} é o campeão do Kart dos Crias!`);
        table.slice(0, 3).forEach((t, k) => {
          const p = !t.bot && this.seats[t.seat];
          if (p) this.hooks.stat(p.pid, p.name, 'kart', st => { st.cupPodiums = (st.cupPodiums || 0) + 1; if (k === 0) st.cups = (st.cups || 0) + 1; });
        });
      }
    }
    this.phase = 'results';
    this.push({ type: 'end', race: this.race });
    const win = order[0];
    this.log(battle ? (win.bot ? '🎈 Um bot ficou com o último balão!' : `🎈 ${win.name} venceu a batalha de balões!`) : win.bot ? '🏁 Um bot venceu essa! Revanche já já.' : `🏁 ${win.name} venceu a corrida!`);
    order.forEach((o, pos) => {
      if (o.bot) return;
      const p = this.seats[o.seat];
      if (!p) return;
      this.hooks.stat(p.pid, p.name, 'kart', st => {
        if (battle) { st.battles = (st.battles || 0) + 1; if (pos === 0) st.battleWins = (st.battleWins || 0) + 1; return; }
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
      track: this.track, arena: this.arena || 'sorteio', race: this.race, raceTrack: this.raceTrack, grid: this.grid, kmode: this.kmode, raceMode: this.raceMode || this.kmode,
      cup: this.cup ? { race: this.cup.race, of: CUP_RACES, order: this.cup.order } : null, battleMs: BATTLE_MS,
      raceMs: this.phase === 'racing' ? (this.paused ? this.paused.at : Date.now()) - this.startAt : 0,
      finished: Object.keys(this.finish), result: this.result, ev: this.ev, hostPid: this.hostPid,
      isHost: you !== -1 && you === this.hostSeat(), toAct: -1, myTurn: false, turnLeft: 0,
      ...this.common()
    };
  }

  summary() { return { ...super.summary(), track: this.track, race: this.race, kmode: this.kmode }; }
}

module.exports = { KartTable, TRACKS };
