// Conquista: Impérios — regras das civilizações e do baralho (só valem na versão 'imperios').
// Instalado no WarTable: os métodos imp* são chamados de pontos certos do war.js.
//
// Batalha (até 3 dados de cada lado, como no Conquista):
//   1. escolha secreta: cada lado escolhe até 1 carta de exército por dado e até 2 táticas de batalha
//   2. revelação: o poder das cartas (maior com maior) soma nos dados; Muralha +2 e Estrada +1 no maior dado
//   3. dados: cada lado rola; táticas relançam, dão +1, tiram dado...
//   1b. janela de reação: táticas "antes da revelação" (Emboscada deixa ver as cartas do outro e trocar as suas)
//   4. resolução par a par (empate é da defesa). Cada carta fica presa ao dado em que somou (maior com maior):
//      só vai para o descarte a carta cujo dado perdeu; as outras voltam para a mão.
//      Quem perdeu menos exércitos ganha a batalha: atacante que vence pode saquear 1🪙 (aí entrega as cartas dele);
//      defensor que vence ganha 1🪙. Gatilhos "ao vencer" valem.
// Vez (fases da especificação): 1 início (zera o que é "por vez", efeitos fixos, vitória) · 2 recursos (+1🪙,
//   Maravilhas, cartas de recurso) · 3 até 2 ações (recrutar, tática, construir, mover; mover custa 1🪙) e
//   combates · 5 compra de 1 carta do mercado, descarte e limite de mão.
const { CIVS, CARDS, RULES, startDeck, marketDeck } = require('./imperios-cards');

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// embaralhar equilibrado: cada tipo de carta (exército forte, médio, fraco, tática, recurso) fica espalhado
// pelo baralho todo, com um pouco de sorte no meio. Assim ninguém compra só cartas de poder 4 e outro só de 1.
const kindOf = id => { const c = CARDS[id]; if (!c) return 'x'; if (c.tipo === 'exercito') return c.pw >= 3 ? 'A3' : c.pw === 2 ? 'A2' : 'A1'; return c.tipo; };
const spreadShuffle = ids => {
  const groups = {};
  for (const id of ids) (groups[kindOf(id)] = groups[kindOf(id)] || []).push(id);
  const keyed = [];
  for (const g of Object.values(groups)) {
    shuffle(g);
    const n = g.length, off = Math.random();
    g.forEach((id, i) => keyed.push({ id, k: (i + off * 0.6 + Math.random() * 0.4) / n }));
  }
  return keyed.sort((a, b) => a.k - b.k).map(x => x.id);
};
const d6 = () => 1 + Math.floor(Math.random() * 6);
const CIV_IDS = Object.keys(CIVS);
const isArmy = id => CARDS[id] && CARDS[id].tipo === 'exercito';
const isBattleCard = c => c.when === 'battle' || c.when === 'both';
const emptyMods = () => ({ plus: 0, reroll: 0, rerollAll: 0, extra: 0, less: 0, oppReroll: 0, noWall: 0, cardPlus: 0, counter: 0, cancel: 0, ambush: 0, ally: -1, allyPw: 0 });
const ACTION_FX = ['recruit', 'drawArmy', 'drawTactic', 'draw', 'flag', 'build', 'polvora', 'move', 'truce', 'sabotage', 'treaty', 'ritual', 'swap'];

const M = {
  impOn() { return this.versao === 'imperios'; },
  impName(s) { return this.seats[s] ? this.seats[s].name : 'Alguém'; },
  impGold(s, n) { const I = this.ps[s].imp; const before = I.gold; I.gold = Math.max(0, Math.min(RULES.cap, I.gold + n)); return I.gold - before; },
  impWalls() { return this.impSt.walls; },
  impLog(text) { this.log(text); if (this.impSt) { this.impSt.log.push(text); if (this.impSt.log.length > 300) this.impSt.log.shift(); } },
  impAction(s) { const I = this.ps[s].imp; if (I.actions >= RULES.actions) return `Você já fez as ${RULES.actions} ações desta vez.`; return null; },
  impOwned(list, s) { return list.filter(t => this.own[t] === s); },

  // ---------- escolha de civilização (antes da partida) ----------
  impPickCiv(i, c) {
    if (!this.impOn()) return 'Só no Impérios.';
    if (this.phase === 'playing') return 'A partida já começou.';
    if (!CIVS[c]) return 'Civilização desconhecida.';
    this.civPick = this.civPick || {};
    const taken = Object.entries(this.civPick).find(([s, v]) => v === c && Number(s) !== i && this.seats[s]);
    if (taken) return `${CIVS[c].name} já foi escolhida por ${this.impName(Number(taken[0]))}.`;
    this.civPick[i] = c;
    this.update();
    return null;
  },

  // ---------- início da partida ----------
  impSetup() {
    this.impSt = { walls: [], wonders: [], roads: [], guard: {}, truce: [], market: shuffle(marketDeck()), uid: 0, log: [] };
    this.civPick = this.civPick || {};
    const used = new Set();
    // quem escolheu primeiro fica com a civilização; o resto é sorteado
    this.order.forEach(s => { const c = this.civPick[s]; if (c && CIVS[c] && !used.has(c) && this.seats[s] && !this.seats[s].bot) used.add(c); else delete this.civPick[s]; });
    this.order.forEach(s => {
      let c = this.civPick[s];
      if (!c) { c = shuffle(CIV_IDS.filter(x => !used.has(x)))[0] || CIV_IDS[0]; used.add(c); this.civPick[s] = c; }
      const P = this.ps[s];
      P.imp = { stance: 'eq', civ: c, gold: RULES.startGold, deck: spreadShuffle(startDeck(c)), hand: [], disc: [], flags: {}, sacUsed: false, nileNext: false, weak: false, japGold: 0, mongol: 0, discount: 0, wonTurn: false, actions: 0, bought: false, glory: 0, boost: [], dicePlus: 0, cardPlus: 0 };
      this.impDraw(s, RULES.startHand);
      const mine = shuffle(this.terrOf(s));
      if (c === 'china') mine.slice(0, 2).forEach(t => this.impSt.walls.push(t));
      if (c === 'persia') mine.slice(0, 2).forEach(t => this.impSt.roads.push(t));
    });
    this.impLog('Rodada 1 iniciada');
    this.impLog(`🏛️ Civilizações: ${this.order.map(s => `${this.impName(s)} ${CIVS[this.civPick[s]].ico} ${CIVS[this.civPick[s]].name}`).join(' · ')}`);
  },

  // ---------- baralho ----------
  impNewCard(id) { return { u: ++this.impSt.uid, id }; },
  impRefill(I) { if (!I.deck.length && I.disc.length) { I.deck = spreadShuffle(I.disc); I.disc = []; } },
  impDraw(s, n, filter) {
    const I = this.ps[s].imp;
    const got = [];
    for (let k = 0; k < n; k++) {
      this.impRefill(I);
      if (!I.deck.length) break;
      let idx = I.deck.length - 1;
      if (filter) { idx = -1; for (let j = I.deck.length - 1; j >= 0; j--) if (filter(I.deck[j])) { idx = j; break; } if (idx < 0) { if (I.disc.length) { I.deck = spreadShuffle(I.deck.concat(I.disc)); I.disc = []; k--; continue; } break; } }
      const id = I.deck.splice(idx, 1)[0];
      const c = this.impNewCard(id);
      I.hand.push(c);
      got.push(c);
    }
    // limite de mão: o excesso sai na hora (a mais fraca, que não seja exército se der)
    let tossed = 0;
    while (I.hand.length > RULES.hand) { (this.impDiscardWeakest(s, id => CARDS[id].tipo !== 'exercito') || this.impDiscardWeakest(s, () => true)); tossed++; }
    if (tossed) this.push({ type: 'impToss', seat: s, n: tossed });
    return got;
  },
  impDiscard(s, u) { const I = this.ps[s].imp; const k = I.hand.findIndex(h => h.u === u); if (k < 0) return null; const [h] = I.hand.splice(k, 1); I.disc.push(h.id); return h; },
  // descarta a carta mais fraca da mão que passe no filtro (para sacrifícios automáticos)
  impDiscardWeakest(s, filter, except) {
    const I = this.ps[s].imp;
    const list = I.hand.filter(h => h.u !== except && filter(h.id)).sort((a, b) => (CARDS[a.id].custo - CARDS[b.id].custo) || ((CARDS[a.id].pw || 0) - (CARDS[b.id].pw || 0)));
    return list.length ? this.impDiscard(s, list[0].u) : null;
  },
  impDiscardRandom(s, filter) {
    const I = this.ps[s].imp;
    const list = I.hand.filter(h => !filter || filter(h.id));
    return list.length ? this.impDiscard(s, list[Math.floor(Math.random() * list.length)].u) : null;
  },

  // ---------- turno ----------
  impTurnStart(s) {
    const P = this.ps[s], I = P.imp;
    const S = this.impSt;
    S.truce = S.truce.filter(x => (x.until ? this.round < x.until : x.a !== s));
    I.flags = {}; I.sacUsed = false; I.discount = 0; I.mongol = 0; I.weak = false; I.wonTurn = false; I.atkT = [];
    I.actions = 0; I.moveOpen = false; I.bought = false; I.buys = 0; I.boost = []; I.dicePlus = 0; I.cardPlus = 0;
    I.stance = 'eq'; I.stanceLock = false; // postura volta a equilibrada; escolhe de novo na distribuição
    this.impShopRefresh(); // mercado novo a cada vez
    this.order.forEach(k => { if (this.ps[k] && this.ps[k].imp) this.ps[k].imp.japGold = 0; });
    if (I.nileNext) { I.flags.nile = true; I.nileNext = false; }
    const wonders = Math.min(RULES.maxWonders, this.impOwned(S.wonders, s).length);
    const inc = RULES.income + wonders + (I.civ === 'egito' ? 1 : 0);
    const got = this.impGold(s, inc);
    const drew = this.round > 1 ? this.impDraw(s, RULES.draw + (I.civ === 'roma' ? 1 : 0)).length : 0;
    this.push({ type: 'impTurn', seat: s, gold: got, drew });
    this.impLog(`${this.impName(s)} começou a vez: +${got}🪙${drew ? `, +${drew} carta${drew > 1 ? 's' : ''}` : ''}.`);
  },
  // fim de rodada: pontos de glória e vitória de todos (fase 1 da rodada seguinte)
  impRoundStart() {
    const S = this.impSt;
    if (this.mode === 'gloria') {
      this.order.forEach(s => {
        const P = this.ps[s];
        if (!P || !P.alive) return;
        const terr = this.terrOf(s).length;
        const pts = Math.floor(terr / RULES.gloryPerTerr) + Math.min(RULES.maxWonders, this.impOwned(S.wonders, s).length);
        P.imp.glory += pts;
        if (pts) this.push({ type: 'impGlory', seat: s, n: pts, total: P.imp.glory });
      });
    }
    this.impLog(`Rodada ${this.round} iniciada`);
    for (const s of this.order) { if (this.phase !== 'playing') break; if (this.ps[s] && this.ps[s].alive) this.checkWin(s); }
  },
  impRegions(s) { return Object.keys(this.M.CONT_TERR).filter(c => this.M.CONT_TERR[c].every(t => this.own[t] === s)).length; },
  impGloryDone(s) { const I = this.ps[s].imp; return I.glory >= RULES.gloryTarget || this.impRegions(s) >= RULES.gloryRegions; },
  impGloryText(s) { const I = s >= 0 && this.ps[s] && this.ps[s].imp; return `Glória: chegar a ${RULES.gloryTarget} pontos (${I ? I.glory : 0} agora) ou dominar ${RULES.gloryRegions} continentes inteiros.`; },
  impTurnEnd(s) {
    const I = this.ps[s] && this.ps[s].imp;
    if (!I) return;
    let n = 0;
    while (I.hand.length > RULES.hand) { this.impDiscardWeakest(s, id => CARDS[id].tipo !== 'exercito') || this.impDiscardWeakest(s, () => true); n++; }
    if (n) this.push({ type: 'impToss', seat: s, n });
  },

  impCost(s, c) {
    const I = this.ps[s].imp;
    let v = c.custo;
    if (c.tipo === 'tatica' && I.civ === 'grecia') v -= 1;
    if (c.tipo === 'tatica' && I.discount) v -= I.discount;
    if (I.flags.nile && c.tipo !== 'recurso') v += 1;
    return Math.max(0, v);
  },
  impTruced(atk, def) {
    if (!this.impOn() || def < 0) return false;
    return this.impSt.truce.some(x => (x.b === atk && x.a === def) || (x.mutual && x.a === atk && x.b === def));
  },
  impNeighborsEnemy(t, s) { return this.M.ADJ[t].filter(j => this.own[j] !== s && this.own[j] >= 0); },

  // ---------- jogar carta na sua vez ----------
  impPlay(s, u, d = {}) {
    if (!this.impOn()) return 'Só no Impérios.';
    const P = this.ps[s], I = P.imp;
    const h = I.hand.find(x => x.u === u);
    if (!h) return 'Essa carta não está na sua mão.';
    const c = CARDS[h.id];
    if (this.stage === 'battle' && this.bt) return 'Na batalha, escolha as cartas no painel da batalha.';
    if (s !== this.seat) return 'Não é a sua vez.';
    if (c.when === 'battle') return 'Essa tática é usada na escolha secreta de uma batalha.';
    if (!['reinforce', 'attack', 'fortify'].includes(this.stage)) return 'Agora não.';
    const cost = this.impCost(s, c);
    if (I.gold < cost) return `Precisa de ${cost}🪙 (você tem ${I.gold}).`;
    const t = Number.isInteger(d.t) ? d.t : -1, t2 = Number.isInteger(d.t2) ? d.t2 : -1;
    const ev = { type: 'impCard', seat: s, id: c.id, t, t2, hits: [] };
    const S = this.impSt;
    const alt = !!d.alt && c.cb && c.cb.alt;
    const isAction = alt || ACTION_FX.includes(c.fx);
    if (isAction) { const e = this.impAction(s); if (e) return e; }
    if (alt) {
      // Peltasta usada como tática: 1🪙, compra 1
      if (I.gold < 1) return 'Precisa de 1🪙.';
      I.gold -= 1; this.impDiscard(s, u); I.actions++;
      ev.alt = 1; ev.drew = this.impDraw(s, 1).length;
      this.push(ev);
      this.impLog(`🃏 ${this.impName(s)} usou ${c.nome} como tática (comprou 1 carta).`);
      return null;
    }
    // validação do alvo
    if (c.tgt === 'mine' && (t < 0 || this.own[t] !== s)) return 'Escolha um território seu.';
    if (c.tgt === 'enemy' && (t < 0 || this.own[t] === s || this.own[t] < 0 || !this.ps[this.own[t]] || !this.ps[this.own[t]].alive)) return 'Escolha um território de outro jogador.';
    if (c.tgt === 'move') {
      if (t < 0 || t2 < 0 || t === t2 || this.own[t] !== s || this.own[t2] !== s) return 'Escolha a origem e o destino, os dois seus.';
      if (c.p.range === 'adj' && !this.M.ADJ[t].includes(t2)) return 'O destino precisa ser vizinho da origem.';
      if (c.p.range === 'coast' && !this.M.coast.has(t2)) return 'O destino precisa ser costeiro (ter rota por mar).';
      if (this.arm[t] < 2) return 'A origem precisa ter pelo menos 2 exércitos.';
    }
    if (c.tgt === 'polvora') {
      if (t < 0 || this.own[t] === s || this.own[t] < 0) return 'Escolha um território inimigo vizinho de uma Muralha sua.';
      if (!this.M.ADJ[t].some(j => this.own[j] === s && S.walls.includes(j))) return 'O alvo precisa ser vizinho de uma Muralha sua.';
    }
    if (c.fx === 'build') {
      const L = c.p.b === 'wall' ? S.walls : c.p.b === 'wonder' ? S.wonders : S.roads;
      if (L.includes(t)) return 'Esse território já tem essa construção.';
      if (c.p.b === 'wonder' && this.impOwned(S.wonders, s).length >= RULES.maxWonders) return `No máximo ${RULES.maxWonders} Maravilhas.`;
    }
    if (c.fx === 'ritual' && !I.hand.some(x => x.u !== u && isArmy(x.id))) return 'Precisa de outra carta de exército na mão para sacrificar.';
    // paga e tira da mão
    I.gold -= cost;
    if (isAction) I.actions++;
    if (c.tipo === 'tatica' && I.discount) I.discount = 0;
    this.impDiscard(s, u);
    const p = c.p || {};
    const owner = t >= 0 ? this.own[t] : -1;
    switch (c.fx) {
      case 'recruit': {
        const n = c.n + (I.stance === 'def' ? 1 : 0); // postura defensiva: cada recrutamento rende +1
        this.arm[t] += n;
        this.push({ type: 'place', seat: s, t, n });
        if (c.cb.road && !S.roads.includes(t)) { S.roads.push(t); ev.build = 'road'; }
        ev.n = n;
        break;
      }
      case 'gold': {
        ev.gold = this.impGold(s, p.g || 0);
        if (p.draw) ev.drew = this.impDraw(s, p.draw).length;
        if (p.sac) ev.sac = !!this.impDiscardWeakest(s, isArmy);
        if (p.nile) I.nileNext = true;
        break;
      }
      case 'drawArmy': ev.drew = this.impDraw(s, p.n, isArmy).length; break;
      case 'drawTactic': {
        const got = this.impDraw(s, p.n, id => CARDS[id].tipo === 'tatica');
        ev.drew = got.length; I.discount = 1;
        if (got.some(x => CARDS[x.id].efeito_dados)) { I.dicePlus = Math.max(I.dicePlus, 1); ev.boost = 1; }
        break;
      }
      case 'swap': { const x = this.impDiscardWeakest(s, () => true); ev.drew = this.impDraw(s, 1).length; ev.lost = x ? x.id : null; break; }
      case 'draw': {
        if (p.look) {
          this.impRefill(I);
          const top = I.deck.splice(Math.max(0, I.deck.length - p.look));
          if (top.length) {
            top.sort((a, b) => CARDS[b].custo - CARDS[a].custo);
            I.hand.push(this.impNewCard(top[0]));
            I.deck.unshift(...top.slice(1));
            ev.drew = 1;
          }
        } else {
          const got = this.impDraw(s, p.n);
          ev.drew = got.length;
          if (p.armyBoost && got.some(x => isArmy(x.id))) { I.cardPlus = 1; I.dicePlus = Math.max(I.dicePlus, 1); ev.boost = 1; }
          if (p.boostBoth && got.length === 2 && got.every(x => isArmy(x.id))) { I.boost.push(...got.map(x => x.u)); ev.boost = 1; }
          if (p.resGold && got.some(x => CARDS[x.id].tipo === 'recurso')) ev.gold = this.impGold(s, 1);
        }
        if (p.g) ev.gold = (ev.gold || 0) + this.impGold(s, p.g);
        if (p.discard) this.impDiscardWeakest(s, () => true);
        break;
      }
      case 'flag': I.flags[p.f] = true; if (p.f === 'furia') I.weak = true; break; // Fúria: sem cartas na defesa até a próxima vez
      case 'build': {
        const L = p.b === 'wall' ? S.walls : p.b === 'wonder' ? S.wonders : S.roads;
        L.push(t); ev.build = p.b;
        break;
      }
      case 'polvora': {
        const w = this.M.ADJ[t].find(j => this.own[j] === s && S.walls.includes(j));
        S.walls.splice(S.walls.indexOf(w), 1);
        const k = Math.min(p.n, this.arm[t] - 1);
        this.arm[t] -= k;
        ev.hits.push({ t, n: -k, from: w, kind: 'fire' });
        ev.lostWall = w;
        break;
      }
      case 'move': {
        const n = Math.min(p.n, this.arm[t] - 1);
        this.arm[t] -= n; this.arm[t2] += n;
        this.push({ type: 'move', seat: s, from: t, to: t2, n, air: !this.M.ADJ[t].includes(t2) });
        if (p.draw) ev.drew = this.impDraw(s, p.draw).length;
        if (p.roadDraw && S.roads.includes(t2)) ev.drew = this.impDraw(s, 1).length;
        break;
      }
      case 'truce': {
        S.truce.push({ a: s, b: owner, round: this.round, seat: s });
        if (p.give) { const g = Math.min(p.give, I.gold); I.gold -= g; this.impGold(owner, g); ev.give = g; }
        if (p.take) { const O = this.ps[owner].imp; const g = Math.min(p.take, O.gold); O.gold -= g; this.impGold(s, g); ev.take = g; }
        ev.to = owner;
        break;
      }
      case 'sabotage': {
        const x = this.impDiscardRandom(owner, id => CARDS[id].tipo !== 'exercito');
        ev.to = owner; ev.lost = x ? x.id : null;
        break;
      }
      case 'treaty': {
        this.impDraw(s, p.n); this.impDraw(owner, p.n);
        S.truce.push({ a: s, b: owner, mutual: true, until: this.round + 2 });
        ev.to = owner;
        break;
      }
      case 'ritual': {
        this.impDiscardWeakest(s, isArmy);
        ev.gold = this.impGold(s, p.g || 0);
        ev.drew = this.impDraw(s, p.draw || 0).length;
        break;
      }
      default: break;
    }
    this.push(ev);
    this.impLog(`🃏 ${this.impName(s)} jogou ${c.nome}${t >= 0 ? ` em ${this.M.terr[t].name}` : ''}.`);
    this.checkWin(s);
    return null;
  },

  // postura de guerra da vez (vale até a sua próxima vez): ofensiva, equilibrada ou defensiva
  impStance(s, v) {
    const I = this.ps[s].imp;
    if (s !== this.seat) return 'Só na sua vez.';
    if (!['atk', 'eq', 'def'].includes(v)) return 'Postura inválida.';
    if (I.stanceLock || (I.atkT && I.atkT.length)) return 'A postura se escolhe antes de atacar.';
    if (this.stage !== 'reinforce' && this.stage !== 'attack') return 'A postura se escolhe antes de atacar.';
    I.stance = v;
    this.push({ type: 'impStance', seat: s, v });
    this.impLog(`${{ atk: '⚔️', eq: '⚖️', def: '🛡️' }[v]} ${this.impName(s)} escolheu postura ${{ atk: 'ofensiva', eq: 'equilibrada', def: 'defensiva' }[v]}.`);
    return null;
  },

  // Astecas: sacrifica 1 exército da mão por 2🪙 (uma vez por vez)
  impSacrifice(s, u) {
    const I = this.ps[s].imp;
    if (I.civ !== 'astecas') return 'Só os Astecas fazem sacrifícios.';
    if (s !== this.seat || !['reinforce', 'attack', 'fortify'].includes(this.stage)) return 'Só na sua vez.';
    if (I.sacUsed) return 'Você já fez um sacrifício nesta vez.';
    const h = I.hand.find(x => x.u === u);
    if (!h || !isArmy(h.id)) return 'Escolha uma carta de exército da sua mão.';
    this.impDiscard(s, u);
    I.sacUsed = true;
    const g = this.impGold(s, 2);
    this.push({ type: 'impSac', seat: s, id: h.id, gold: g });
    return null;
  },

  // comprar do mercado comum
  // fase 5: compra 1 carta do baralho básico comum (as 3 de cima ficam à mostra), pagando o custo dela (mín. 1)
  // mercado: 5 cartas à mostra, trocadas a cada vez (as que ninguém comprou voltam para o fundo do baralho comum)
  impShopRefresh() {
    const S = this.impSt;
    S.shop = S.shop || [];
    if (S.shop.length) S.market.unshift(...shuffle(S.shop));
    S.shop = S.market.splice(-RULES.marketShow).reverse();
  },
  impMarket() { const S = this.impSt; if (!S.shop) this.impShopRefresh(); return S.shop; },
  impBuyCost(id) { return Math.max(1, CARDS[id].custo); },
  impBuy(s, k = 0) {
    const I = this.ps[s].imp;
    if (s !== this.seat || !['reinforce', 'attack', 'fortify'].includes(this.stage)) return 'Só na sua vez.';
    if ((I.buys || 0) >= RULES.maxBuys) return `Você já comprou ${RULES.maxBuys} cartas nesta vez.`;
    const show = this.impMarket();
    const id = show[Math.max(0, Math.min(show.length - 1, Math.floor(Number(k) || 0)))];
    if (!id) return 'O mercado acabou.';
    const cost = this.impBuyCost(id);
    if (I.gold < cost) return `Essa carta custa ${cost}🪙.`;
    I.gold -= cost;
    this.impSt.shop.splice(this.impSt.shop.indexOf(id), 1);
    I.buys = (I.buys || 0) + 1;
    I.bought = I.buys >= RULES.maxBuys;
    I.hand.push(this.impNewCard(id));
    this.impDraw(s, 0);
    this.push({ type: 'impBuy', seat: s, id });
    this.impLog(`🛒 ${this.impName(s)} comprou ${CARDS[id].nome} no mercado.`);
    return null;
  },
  // descarte voluntário
  impToss(s, u) {
    if (s !== this.seat) return 'Só na sua vez.';
    const h = this.impDiscard(s, u);
    if (!h) return 'Essa carta não está na sua mão.';
    this.push({ type: 'impToss', seat: s, n: 1, vol: true });
    return null;
  },
  // remanejar custa 1🪙 (grátis entre Estradas e para a Pérsia) e conta como ação
  // remanejar no Impérios: a 1ª movimentação da vez gasta 1 ação e 1🪙 (grátis entre Estradas ou para a Pérsia);
  // depois disso os outros movimentos da mesma vez saem de graça (como no Conquista de sempre)
  impMoveFree(s, from, to) { const I = this.ps[s].imp, S = this.impSt; return I.civ === 'persia' || (S.roads.includes(from) && S.roads.includes(to)); },
  impMoveBlock(s) {
    const I = this.ps[s].imp;
    if (I.moveOpen) return null;
    if (I.actions >= RULES.actions) return `Você já usou as ${RULES.actions} ações desta vez, então não dá para remanejar (só entre Estradas).`;
    if (I.gold < RULES.moveCost && I.civ !== 'persia') return `Remanejar custa ${RULES.moveCost}🪙 e você está sem ouro (entre Estradas é grátis).`;
    return null;
  },
  impMoveCheck(s, from, to) {
    if (this.impMoveFree(s, from, to)) return null;
    return this.impMoveBlock(s);
  },
  impMovePay(s, from, to) {
    const I = this.ps[s].imp;
    const free = this.impMoveFree(s, from, to);
    if (!free && !I.moveOpen) { I.gold -= RULES.moveCost; I.actions++; I.moveOpen = true; }
    this.impLog(`🚶 ${this.impName(s)} remanejou de ${this.M.terr[from].name} para ${this.M.terr[to].name}${free ? ' (grátis)' : I.moveOpen && !free ? '' : ''}.`);
  },

  // ---------- batalha ----------
  impBattleInit(b) {
    b.pair = null;
    b.step = 'pick';
    b.pick = { a: null, d: null };
    b.react = { a: null, d: null };
    b.adjust = [];
    b.loot = false;
    b.mods = { a: emptyMods(), d: emptyMods() };
    b.cards = { a: [], d: [] };
    b.tacs = { a: [], d: [] };
    b.bonus = { a: [], d: [], ta: 0, td: 0 };
    b.fx = [];
  },
  impSideOf(b, s) { return s === b.seat ? 'a' : s === b.def ? 'd' : null; },
  impSeatOf(b, side) { return side === 'a' ? b.seat : b.def; },
  impStepTimer(ms) {
    const b = this.bt;
    b.deadline = Date.now() + ms;
    this.clearTimer('battle');
    this.timers.battle = setTimeout(() => { this.timers.battle = null; this.battleTimeout(b.id); }, ms * require('./base').SCALE);
  },
  // 🛡️ carta de defesa de guarda: quem defende com uma carta "só na defesa" e ela sobrevive,
  // ela fica parada naquele território e entra sozinha em toda defesa dali (não volta para a mão).
  impGuards() {
    const S = this.impSt; if (!S) return {};
    S.guard = S.guard || {};
    for (const t of Object.keys(S.guard)) {
      const g = S.guard[t];
      if (this.own[t] !== g.s || !this.ps[g.s] || !this.ps[g.s].imp) { if (this.ps[g.s] && this.ps[g.s].imp) this.ps[g.s].imp.disc.push(g.h.id); delete S.guard[t]; }
    }
    return S.guard;
  },
  impGuardOf(b) { const g = this.impGuards()[b.to]; return g && g.s === b.def ? g : null; },
  // entra na batalha junto com as cartas escolhidas (ocupa um dos dados da defesa)
  impGuardJoin(b) {
    const g = this.impGuardOf(b);
    if (!g || b.guardU != null) return;
    const I = this.ps[b.def].imp;
    while (b.cards.d.length >= b.dd && b.cards.d.length) I.hand.push(b.cards.d.pop());
    if (b.dd < 1) return;
    b.cards.d.unshift(g.h); b.guardU = g.h.u;
    b.fx = b.fx || [];
  },
  // quem está impedido de usar cartas na defesa (Fúria Nórdica) ou não tem carta
  impEligible(b, side) {
    const s = this.impSeatOf(b, side);
    const I = s >= 0 && this.ps[s] ? this.ps[s].imp : null;
    if (!I || (side === 'd' && I.weak)) return [];
    return I.hand.filter(h => isArmy(h.id) && !(side === 'a' && CARDS[h.id].cb.def));
  },
  // 1) escolha secreta das cartas de exército (1 a 3, uma por dado) + atacante decide se saqueia ao vencer
  impBattlePick(s, d = {}, type = null) {
    const b = this.bt;
    if (!b || this.stage !== 'battle') return 'Nenhuma batalha agora.';
    const side = this.impSideOf(b, s);
    if (!side) return 'Você não está nesta batalha.';
    // cada passo tem o seu comando (um clique duplo não pula a janela de táticas)
    const want = { pick: 'bpick', react: 'breact', adjust: 'badjust' }[b.step];
    if (type && want && type !== want) return 'Esse passo da batalha já passou.';
    if (b.step === 'react') return this.impBattleReact(s, d);
    if (b.step === 'adjust') return this.impBattleAdjust(s, d);
    if (b.step !== 'pick') return 'Não é hora de escolher cartas.';
    if (b.pick[side]) return 'Você já escolheu.';
    const I = this.ps[s].imp;
    const cards = [...new Set((d.cards || []).map(Number))];
    const gd = side === 'd' && this.impGuardOf(b) ? 1 : 0;
    const max = (side === 'a' ? b.ad : b.dd) - gd;
    const elig = this.impEligible(b, side);
    if (cards.length > max) return gd ? `A carta de guarda já ocupa um dado: no máximo ${max} carta${max === 1 ? '' : 's'} a mais.` : `No máximo ${max} carta${max > 1 ? 's' : ''} de exército (uma por dado).`;
    if (elig.length && !cards.length && !gd && max > 0) return 'Escolha pelo menos 1 carta de exército.';
    for (const u of cards) if (!elig.some(h => h.u === u)) return side === 'd' && I.weak ? 'Fúria Nórdica: você não pode usar cartas na defesa até a sua próxima vez.' : 'Carta de exército inválida.';
    b.cards[side] = cards.map(u => { const h = I.hand.find(x => x.u === u); I.hand.splice(I.hand.indexOf(h), 1); return h; });
    if (side === 'a') b.loot = !!d.loot;
    b.pick[side] = true;
    this.push({ type: 'impPicked', id: b.id, side, n: b.cards[side].length, step: 'pick' });
    this.impNextStep();
    return null;
  },
  // 2) janela de reação: táticas "antes da revelação" (cada lado sabe só quantas cartas o outro escolheu)
  impBattleReact(s, d = {}) {
    const b = this.bt;
    const side = this.impSideOf(b, s);
    if (b.react[side]) return 'Você já reagiu.';
    const I = this.ps[s].imp;
    if (side === 'd' && I.weak && (d.tacs || []).length) return 'Fúria Nórdica: sem cartas na defesa até a sua próxima vez.';
    const tacs = [...new Set((d.tacs || []).map(Number))];
    if (tacs.length > RULES.maxTactics) return `No máximo ${RULES.maxTactics} táticas por batalha.`;
    let cost = 0;
    for (const u of tacs) {
      const h = I.hand.find(x => x.u === u);
      if (!h || !isBattleCard(CARDS[h.id])) return 'Essa carta não é tática de batalha.';
      const c = CARDS[h.id];
      if (c.p.defOnly && side !== 'd') return `${c.nome} só na defesa.`;
      cost += this.impCost(s, c) + (c.fx === 'cancel' ? 1 : 0);
    }
    if (cost > I.gold) return `As táticas custam ${cost}🪙 (você tem ${I.gold}).`;
    I.gold -= cost;
    b.tacs[side] = tacs.map(u => { const h = I.hand.find(x => x.u === u); I.hand.splice(I.hand.indexOf(h), 1); I.disc.push(h.id); return h; });
    b.react[side] = true;
    this.push({ type: 'impPicked', id: b.id, side, n: b.tacs[side].length, step: 'react' });
    this.impNextStep();
    return null;
  },
  // 3) Emboscada: quem usou vê as cartas do outro e pode trocar as suas
  impBattleAdjust(s, d = {}) {
    const b = this.bt;
    const side = this.impSideOf(b, s);
    if (!b.adjust.includes(side)) return 'Você não usou Emboscada.';
    const I = this.ps[s].imp;
    const gh = side === 'd' && b.guardU != null ? b.cards.d.find(h => h.u === b.guardU) : null;
    const mineNow = b.cards[side].filter(h => h !== gh);
    const pool = [...mineNow, ...this.impEligible(b, side)];
    const cards = [...new Set((d.cards || []).map(Number))].filter(u => !gh || u !== gh.u);
    const max = (side === 'a' ? b.ad : b.dd) - (gh ? 1 : 0);
    if (cards.length > max) return `No máximo ${max} cartas.`;
    if (pool.length && !cards.length && !gh) return 'Escolha pelo menos 1 carta de exército.';
    if (cards.some(u => !pool.some(h => h.u === u))) return 'Carta inválida.';
    I.hand.push(...mineNow);
    b.cards[side] = cards.map(u => { const h = I.hand.find(x => x.u === u); I.hand.splice(I.hand.indexOf(h), 1); return h; });
    if (gh) b.cards[side].unshift(gh);
    b.adjust = b.adjust.filter(x => x !== side);
    this.push({ type: 'impPicked', id: b.id, side, n: b.cards[side].length, step: 'adjust' });
    this.impNextStep();
    return null;
  },
  // tempo esgotado / quem não pode jogar: escolhe sozinho (a carta mais forte, sem táticas)
  impAutoStep(side) {
    const b = this.bt;
    if (!b || !b.step) return;
    const s = this.impSeatOf(b, side);
    if (b.step === 'pick' && !b.pick[side]) {
      const elig = this.impEligible(b, side).sort((x, y) => CARDS[y.id].pw - CARDS[x.id].pw);
      const I = s >= 0 && this.ps[s] ? this.ps[s].imp : null;
      b.cards[side] = elig.slice(0, 1).map(h => { I.hand.splice(I.hand.indexOf(h), 1); return h; });
      b.pick[side] = true;
      this.push({ type: 'impPicked', id: b.id, side, n: b.cards[side].length, step: 'pick', auto: true });
    } else if (b.step === 'react' && !b.react[side]) {
      b.react[side] = true;
      this.push({ type: 'impPicked', id: b.id, side, n: 0, step: 'react', auto: true });
    } else if (b.step === 'adjust' && b.adjust.includes(side)) {
      b.adjust = b.adjust.filter(x => x !== side);
    }
    this.impNextStep();
  },
  impAutoPick(side) { this.impAutoStep(side); },
  impNextStep() {
    const b = this.bt;
    if (!b) return;
    if (b.step === 'pick' && b.pick.a && b.pick.d) {
      this.impGuardJoin(b);
      b.step = 'react';
      this.impStepTimer(RULES.reactMs);
      if (!this.defCanRoll(b)) this.impAutoStep('d');
      return;
    }
    if (b.step === 'react' && b.react.a && b.react.d) {
      if (this.impApplyTactics()) return;
      if (b.adjust.length) { b.step = 'adjust'; this.impStepTimer(RULES.adjustMs); if (b.adjust.includes('d') && !this.defCanRoll(b)) this.impAutoStep('d'); return; }
      this.impReveal();
      return;
    }
    if (b.step === 'adjust' && !b.adjust.length) this.impReveal();
  },
  // aplica as táticas da janela de reação; devolve true se a batalha foi cancelada
  impApplyTactics() {
    const b = this.bt;
    const sideSeat = { a: b.seat, d: b.def };
    for (const side of ['a', 'd']) {
      const m = b.mods[side], o = b.mods[side === 'a' ? 'd' : 'a'];
      const opp = side === 'a' ? 'd' : 'a';
      for (const h of b.tacs[side]) {
        const c = CARDS[h.id], p = c.p || {};
        if (c.fx === 'cancel') m.cancel = 1;
        if (c.fx === 'ritual') m.rerollAll = 1;
        if (c.fx !== 'dice') continue;
        m.plus += p.plus || 0; m.reroll += p.reroll || 0; m.extra += p.extra || 0; m.cardPlus += p.cardPlus || 0; m.counter += p.counter || 0;
        if (p.noWall) m.noWall = 1;
        if (p.oppLess) o.less += p.oppLess;
        if (p.oppReroll) o.oppReroll += p.oppReroll;
        if (p.ambush) m.ambush = 1;
        if (p.terror) {
          o.less += 1;
          const list = b.cards[opp];
          if (list.length) { list.sort((x, y) => CARDS[x.id].pw - CARDS[y.id].pw); const lost = list.shift(); this.ps[sideSeat[opp]].imp.disc.push(lost.id); b.fx.push({ side: opp, txt: `😱 Terror: ${CARDS[lost.id].nome} fugiu antes da revelação!` }); }
        }
        if (p.ally) {
          // aliado: um terceiro jogador; o exército mais forte da mão dele luta junto e ele não pode te atacar nesta rodada
          const me = sideSeat[side], foe = sideSeat[opp];
          const cands = this.order.filter(k => k !== me && k !== foe && this.ps[k] && this.ps[k].alive && this.ps[k].imp);
          let best = null;
          cands.forEach(k => this.ps[k].imp.hand.forEach(x => { if (isArmy(x.id) && (!best || CARDS[x.id].pw > best.pw)) best = { k, pw: CARDS[x.id].pw, id: x.id }; }));
          if (!best && cands.length) best = { k: cands[0], pw: 0, id: null };
          if (best) {
            m.ally = best.k; m.allyPw = best.pw;
            this.impSt.truce.push({ a: me, b: best.k, round: this.round, seat: me });
            b.fx.push({ side, txt: `🤝 Aliança: ${this.impName(best.k)} luta junto${best.id ? ` com ${CARDS[best.id].nome} (${best.pw})` : ''}` });
          }
        }
      }
    }
    // Emboscada dos dois lados se anula (fica só o relançamento)
    b.adjust = ['a', 'd'].filter(k => b.mods[k].ambush && !b.mods[k === 'a' ? 'd' : 'a'].ambush && sideSeat[k] >= 0);
    if (b.mods.a.cancel || b.mods.d.cancel) {
      for (const side of ['a', 'd']) if (sideSeat[side] >= 0) this.ps[sideSeat[side]].imp.hand.push(...b.cards[side]);
      const who = b.mods.a.cancel ? b.seat : b.def;
      this.push({ type: 'impReveal', id: b.id, cards: { a: b.cards.a.map(h => h.id), d: b.cards.d.map(h => h.id) }, tacs: { a: b.tacs.a.map(h => h.id), d: b.tacs.d.map(h => h.id) }, cancel: who });
      this.impLog(`🏳️ ${this.impName(who)} usou Retirada: a batalha foi cancelada antes da revelação.`);
      this.clearTimer('battle'); this.clearTimer('bauto');
      this.push({ type: 'bend', id: b.id, retreat: true });
      this.bt = null;
      this.stage = 'attack';
      if (this.phase === 'playing') { this.armTurn(); this.update(); }
      return true;
    }
    return false;
  },

  impReveal() {
    const b = this.bt;
    const S = this.impSt;
    const sideSeat = { a: b.seat, d: b.def };
    const terrOf = { a: b.from, d: b.to };
    // poder das cartas + efeitos ao revelar
    for (const side of ['a', 'd']) {
      const s = sideSeat[side];
      const opp = side === 'a' ? 'd' : 'a', os = sideSeat[opp];
      const I = s >= 0 ? this.ps[s].imp : null;
      const tt = terrOf[side];
      const vals = [];
      for (const h of b.cards[side]) {
        const c = CARDS[h.id], cb = c.cb || {};
        let v = c.pw;
        if (cb.wallHere && S.walls.includes(tt)) v += cb.wallHere;
        if (cb.wonderHere && S.wonders.includes(tt)) v += cb.wonderHere;
        if (cb.roadHere && S.roads.includes(tt)) v += cb.roadHere;
        if (cb.ifWonder && this.impOwned(S.wonders, s).length) v += cb.ifWonder;
        if (cb.ifWon && I.wonTurn) v += cb.ifWon;
        if (cb.ifAttacked && side === 'a' && (I.atkT || []).filter(x => x === b.to).length > 1) v += cb.ifAttacked;
        if (cb.atk && side === 'a') v += cb.atk;
        if (cb.defP && side === 'd') v += cb.defP;
        if (cb.ifMoreHand && os >= 0 && I.hand.length > this.ps[os].imp.hand.length) v += cb.ifMoreHand;
        if (cb.ifArmies && I.hand.filter(x => isArmy(x.id)).length >= cb.ifArmies) v += 1;
        if (cb.ifTactics && I.hand.filter(x => CARDS[x.id].tipo === 'tatica').length >= cb.ifTactics) v += 1;
        if (cb.ifRoads && this.impOwned(S.roads, s).length >= cb.ifRoads) v += 1;
        if (side === 'a' && I.flags.furia) v += 1;
        if (I.boost.includes(h.u)) v += 1; // Flor e Canto
        v += I.cardPlus; // Mandato do Céu
        v += b.mods[side].cardPlus; // Bushido
        // ao ser revelado
        if (cb.revealDraw) { this.impDraw(s, 1); b.fx.push({ side, txt: `${c.nome}: comprou 1 carta` }); }
        if (cb.revealDrawDef && side === 'd') { this.impDraw(s, 1); b.fx.push({ side, txt: `${c.nome}: comprou 1 carta` }); }
        if (cb.revealStrip && os >= 0) { const x = this.impDiscardRandom(os); if (x) b.fx.push({ side, txt: `${c.nome}: o oponente descartou ${CARDS[x.id].nome}` }); }
        if (cb.revealBurn && os >= 0) { const x = this.impDiscardRandom(os, id => CARDS[id].tipo === 'recurso'); if (x) b.fx.push({ side, txt: `${c.nome}: queimou ${CARDS[x.id].nome}` }); else if (this.ps[os].imp.gold) { this.ps[os].imp.gold--; b.fx.push({ side, txt: `${c.nome}: o oponente perdeu 1🪙` }); } }
        if (cb.revealSac) { const x = this.impDiscardWeakest(s, isArmy); if (x) { v += cb.revealSac; b.fx.push({ side, txt: `${c.nome}: sacrificou ${CARDS[x.id].nome} (+${cb.revealSac})` }); } }
        if (cb.revealPay) { const x = this.impDiscardWeakest(s, id => CARDS[id].tipo === 'recurso'); if (x || I.gold > 0) { if (!x) I.gold--; v += cb.revealPay; b.fx.push({ side, txt: `${c.nome}: sacrifício (+${cb.revealPay})` }); } }
        if (cb.revealRaze && side === 'a' && S.walls.includes(b.to)) { S.walls.splice(S.walls.indexOf(b.to), 1); b.fx.push({ side, txt: `${c.nome}: derrubou a Muralha!`, raze: b.to }); }
        if (cb.noWall) b.mods[side].noWall = 1;
        if (cb.revealKhan) {
          const from = this.M.ADJ[tt].filter(j => this.own[j] === s && this.arm[j] > 1).sort((x, y) => this.arm[y] - this.arm[x])[0];
          if (from != null) { this.arm[from]--; this.arm[tt]++; b.fx.push({ side, txt: `${c.nome}: +1 exército chegou de ${this.M.terr[from].name}`, move: { from, to: tt } }); }
        }
        vals.push({ v: Math.max(0, v), h });
      }
      if (b.mods[side].ally >= 0 && b.mods[side].allyPw) vals.push({ v: b.mods[side].allyPw, h: null }); // exército do aliado
      vals.sort((x, y) => y.v - x.v);
      b.bonus[side] = vals.map(x => x.v);
      b.pair = b.pair || {};
      b.pair[side] = vals.map(x => x.h); // carta k soma no dado k
    }
    // construções no maior dado
    const wallOn = S.walls.includes(b.to) && !b.mods.a.noWall && this.ps[b.seat].imp.civ !== 'franca';
    b.bonus.td = (wallOn ? RULES.wall : 0) + (S.roads.includes(b.to) ? RULES.road : 0);
    b.bonus.ta = S.roads.includes(b.from) ? RULES.road : 0;
    b.wallOn = wallOn;
    // dados com o que sobrou de exército (o Khan pode ter mexido)
    b.ad = Math.max(1, Math.min(3, this.arm[b.from] - 1) + b.mods.a.extra - b.mods.a.less);
    b.dd = Math.max(1, Math.min(3, this.arm[b.to]) + b.mods.d.extra - b.mods.d.less);
    b.step = 'roll';
    b.deadline = Date.now() + 15000;
    this.push({ type: 'impReveal', id: b.id, cards: { a: b.cards.a.map(h => h.id), d: b.cards.d.map(h => h.id) }, tacs: { a: b.tacs.a.map(h => h.id), d: b.tacs.d.map(h => h.id) },
      bonus: { a: b.bonus.a, d: b.bonus.d, ta: b.bonus.ta, td: b.bonus.td }, wall: wallOn, ad: b.ad, dd: b.dd, fx: b.fx });
    this.clearTimer('battle');
    this.timers.battle = setTimeout(() => { this.timers.battle = null; this.battleTimeout(b.id); }, 15000 * require('./base').SCALE);
    if (!this.defCanRoll(b)) this.autoDef(b.id, 2200);
  },

  // modificadores dos dados logo depois de rolar
  impApplyRoll(b, side) {
    const m = b.mods[side];
    let v = b[side].slice();
    const fxs = [];
    if (m.rerollAll) { v = v.map(x => Math.max(x, d6())); fxs.push('relançou todos'); }
    for (let k = 0; k < m.reroll; k++) { v.sort((x, y) => y - x); const i = v.length - 1; const old = v[i]; v[i] = d6(); fxs.push(`relançou ${old}→${v[i]}`); }
    for (let k = 0; k < m.oppReroll; k++) { v.sort((x, y) => y - x); const old = v[0]; v[0] = d6(); fxs.push(`maldição ${old}→${v[0]}`); }
    const s = side === 'a' ? b.seat : b.def;
    const I = s >= 0 && this.ps[s] ? this.ps[s].imp : null;
    const plus = m.plus + (I ? I.dicePlus : 0);
    if (I && I.dicePlus) { I.dicePlus = 0; fxs.push('+1 nos dados'); }
    if (plus) v = v.map(x => Math.min(6, x + plus));
    if (I && side === 'a' && I.flags.furia) v = v.map(x => Math.min(6, x + 1));
    if (I && side === 'a' && I.flags.khan) v[0] = Math.min(6, v[0] + 1);
    b[side] = v.sort((x, y) => y - x);
    if (fxs.length) b.fx.push({ side, txt: fxs.join(' · ') });
  },
  // totais: dado + carta (maior com maior) + construção no maior dado
  impTotals(b, side, dice) {
    const bon = b.bonus[side] || [];
    const top = side === 'a' ? b.bonus.ta : b.bonus.td;
    return dice.map((v, k) => v + (bon[k] || 0) + (k === 0 ? top || 0 : 0));
  },

  // depois da resolução: cartas, gatilhos e ganhos
  impAfterBattle(b, la, ld, won, lost) {
    const sa = b.seat, sd = b.def;
    const atkWin = won || ld > la;
    const defWin = !won && la > ld;
    const A = this.ps[sa].imp, D = sd >= 0 && this.ps[sd] ? this.ps[sd].imp : null;
    const out = { atkWin, defWin, fx: [], gone: { a: [], d: [] } };
    // cada carta segue o dado dela: dado perdeu → descarte; dado ganhou (ou nem comparou) → volta para a mão
    const fate = (I, side, all) => {
      if (!I) return;
      const pair = (b.pair && b.pair[side]) || b.cards[side];
      const lostK = (lost && lost[side]) || [];
      const goneU = new Set();
      pair.forEach((h, k) => { if (h && (all || lostK.includes(k))) goneU.add(h.u); });
      const S = this.impSt; S.guard = S.guard || {};
      for (const h of b.cards[side]) {
        const isGuard = side === 'd' && h.u === b.guardU;
        if (goneU.has(h.u) || (isGuard && won)) {
          const still = !isGuard || (S.guard[b.to] && S.guard[b.to].h.u === h.u);
          if (still) { I.disc.push(h.id); out.gone[side].push(h.id); }
          if (isGuard && still) { delete S.guard[b.to]; out.fx.push(`🛡️ ${CARDS[h.id].nome} caiu e saiu de ${this.M.terr[b.to].name}`); }
        } else if (isGuard) { /* continua de guarda */ }
        else if (side === 'd' && CARDS[h.id].cb.def && !won && !S.guard[b.to]) {
          S.guard[b.to] = { s: sd, h }; out.fx.push(`🛡️ ${CARDS[h.id].nome} ficou de guarda em ${this.M.terr[b.to].name}`);
          this.impLog(`🛡️ ${CARDS[h.id].nome} de ${this.impName(sd)} ficou de guarda em ${this.M.terr[b.to].name}: agora só defende ali.`);
        } else I.hand.push(h);
      }
    };
    if (atkWin) {
      // saque: o atacante entrega as cartas dele em troca de 1🪙 do defensor
      if (b.loot && D) { fate(A, 'a', true); const g = Math.min(1, D.gold); D.gold -= g; this.impGold(sa, g); out.loot = g; out.fx.push(`Saque: +${g}🪙`); }
      else fate(A, 'a');
      fate(D, 'd'); A.wonTurn = true;
    } else {
      fate(A, 'a'); fate(D, 'd');
      if (defWin && D) out.fx.push(`Defesa: +${this.impGold(sd, 1)}🪙`);
    }
    for (const side of ['a', 'd']) if (out.gone[side].length) out.fx.push(`${side === 'a' ? 'Ataque' : 'Defesa'} descartou ${out.gone[side].map(id => CARDS[id].nome).join(', ')} (dado perdeu)`);
    if (this.mode === 'gloria' && won) { A.glory += 2; out.fx.push('+2 de glória'); }
    this.impLog(`⚔️ Batalha ${this.M.terr[b.from].name} → ${this.M.terr[b.to].name}: ataque perdeu ${la}, defesa perdeu ${ld}. ${atkWin ? 'Ataque venceu.' : defWin ? 'Defesa venceu.' : 'Empate.'}`);
    const win = atkWin ? 'a' : defWin ? 'd' : null;
    if (win) {
      const ws = win === 'a' ? sa : sd, ls = win === 'a' ? sd : sa;
      const W = this.ps[ws].imp, L = ls >= 0 && this.ps[ls] ? this.ps[ls].imp : null;
      for (const h of b.cards[win]) {
        const cb = CARDS[h.id].cb || {};
        if (cb.winGold) out.fx.push(`${CARDS[h.id].nome}: +${this.impGold(ws, cb.winGold)}🪙`);
        if (cb.winSteal && L) { const g = Math.min(cb.winSteal, L.gold); L.gold -= g; this.impGold(ws, g); if (g) out.fx.push(`${CARDS[h.id].nome}: roubou ${g}🪙`); }
        if (cb.winDraw) { this.impDraw(ws, cb.winDraw); out.fx.push(`${CARDS[h.id].nome}: comprou 1`); }
        if (cb.winDefDraw && win === 'd') { this.impDraw(ws, 1); out.fx.push(`${CARDS[h.id].nome}: comprou 1`); }
        if (cb.winArmy && win === 'a' && won) out.army = (out.army || 0) + cb.winArmy;
      }
    }
    // contra-ataque (defesa perdeu a batalha)
    if (b.mods.d.counter && atkWin) {
      const k = Math.min(b.mods.d.counter, this.arm[b.from] - 1);
      if (k > 0) { this.arm[b.from] -= k; out.counter = k; out.fx.push(`Contra-ataque: o atacante perdeu ${k}`); }
    }
    this.impJapan(sa, sd, la);
    this._impExtra = out.army || 0;
    return out;
  },
  impJapan(sa, sd, la) {
    if (sd < 0 || !this.ps[sd] || !this.ps[sd].imp || this.ps[sd].imp.civ !== 'japao' || la <= 0) return 0;
    const J = this.ps[sd].imp;
    const g = Math.min(la, 3 - J.japGold);
    if (g > 0) { J.japGold += g; this.impGold(sd, g); }
    return g;
  },

  // batalha rápida (bot contra bot): escolhe cartas sozinho e aplica só na primeira rolagem
  impReturnCards(b) {
    if (!b || !b.cards) return;
    const back = { a: b.seat, d: b.def };
    for (const side of ['a', 'd']) if (back[side] >= 0 && this.ps[back[side]] && this.ps[back[side]].imp) this.ps[back[side]].imp.hand.push(...b.cards[side].filter(h => !(side === 'd' && h.u === b.guardU)));
    b.cards = { a: [], d: [] };
  },
  // batalha rápida: monta os bônus da primeira rolagem com as cartas escolhidas pelos bots
  impQuick(sa, sd, from, to) {
    const S = this.impSt;
    const take = (s, side, n) => { const list = this.impQuickCards(s, side, n); const I = this.ps[s].imp; list.forEach(h => I.hand.splice(I.hand.indexOf(h), 1)); return list; };
    const gq = sd >= 0 ? this.impGuardOf({ to, def: sd }) : null;
    const q = { cards: { a: take(sa, 'a', Math.min(3, this.arm[from] - 1)), d: sd >= 0 && this.ps[sd] && this.ps[sd].imp ? take(sd, 'd', Math.min(3, this.arm[to]) - (gq ? 1 : 0)) : [] } };
    if (gq && Math.min(3, this.arm[to]) >= 1) { q.cards.d.unshift(gq.h); q.guardU = gq.h.u; }
    q.to = to;
    const val = (h, side, s) => { const c = CARDS[h.id], cb = c.cb || {}; let v = c.pw + (side === 'a' ? cb.atk || 0 : cb.defP || 0); const tt = side === 'a' ? from : to;
      if (cb.wallHere && S.walls.includes(tt)) v += cb.wallHere; if (cb.wonderHere && S.wonders.includes(tt)) v += cb.wonderHere; if (cb.roadHere && S.roads.includes(tt)) v += cb.roadHere;
      if (side === 'a' && this.ps[s].imp.flags.furia) v += 1; return Math.max(0, v); };
    const wallOn = S.walls.includes(to) && this.ps[sa].imp.civ !== 'franca' && !q.cards.a.some(h => CARDS[h.id].cb.noWall);
    const pr = (side, s) => q.cards[side].map(h => ({ v: val(h, side, s), h })).sort((x, y) => y.v - x.v);
    const pa = pr('a', sa), pd = pr('d', sd);
    q.pair = { a: pa.map(x => x.h), d: pd.map(x => x.h) };
    q.bonus = { a: pa.map(x => x.v), d: pd.map(x => x.v),
      ta: S.roads.includes(from) ? RULES.road : 0, td: (wallOn ? RULES.wall : 0) + (S.roads.includes(to) ? RULES.road : 0) };
    return q;
  },
  impQuickEnd(q, sa, sd, won, lost) {
    const A = this.ps[sa].imp, D = sd >= 0 && this.ps[sd] ? this.ps[sd].imp : null;
    const S = this.impSt; S.guard = S.guard || {};
    const fate = (I, side) => { if (!I) return; q.pair[side].forEach((h, k) => {
      const isGuard = side === 'd' && h.u === q.guardU, dead = (lost && lost[side] || []).includes(k);
      if (dead || (isGuard && won)) { if (!isGuard || (S.guard[q.to] && S.guard[q.to].h.u === h.u)) { I.disc.push(h.id); if (isGuard) delete S.guard[q.to]; } }
      else if (isGuard) { /* continua de guarda */ }
      else if (side === 'd' && CARDS[h.id].cb.def && !won && !S.guard[q.to]) S.guard[q.to] = { s: sd, h };
      else I.hand.push(h); }); };
    fate(A, 'a'); fate(D, 'd');
    if (won) { A.wonTurn = true; if (this.mode === 'gloria') A.glory += 2; }
    else if (D) this.impGold(sd, 1);
  },
  impQuickCards(s, side, n) {
    const I = this.ps[s] && this.ps[s].imp;
    if (!I || (side === 'd' && I.weak)) return [];
    const list = I.hand.filter(h => isArmy(h.id) && !(side === 'a' && CARDS[h.id].cb.def)).sort((x, y) => CARDS[y.id].pw - CARDS[x.id].pw);
    // guarda pelo menos 1 exército para recrutar, e só arrisca as boas
    // 1 a 3 cartas (quem tem, usa pelo menos 1); as fracas além da primeira ficam para recrutar
    return list.slice(0, Math.min(n, list.length)).filter((h, k) => k === 0 || CARDS[h.id].pw >= 2);
  },

  // ---------- conquista ----------
  impOnConquer(s, from, to, def) {
    const I = this.ps[s].imp;
    const D = def >= 0 && this.ps[def] ? this.ps[def].imp : null;
    const ev = { type: 'impConq', seat: s, def, to, gold: 0, stole: 0, army: 0, drew: 0 };
    const steal = n => { if (!D || n <= 0) return; const g = Math.min(n, D.gold); D.gold -= g; ev.stole += this.impGold(s, g); };
    if (I.civ === 'vikings') steal(1);
    if (I.flags.saque) { steal(2); delete I.flags.saque; }
    if (I.flags.conquista) { ev.drew += this.impDraw(s, 1, id => CARDS[id].tipo === 'recurso').length; delete I.flags.conquista; }
    if (I.civ === 'mongolia' && I.mongol < 2) { I.mongol++; ev.army += 1; }
    if (this._impExtra) { ev.army += this._impExtra; this._impExtra = 0; }
    return ev;
  },

  // ---------- estado para o navegador ----------
  impSnap(you) {
    const S = this.impSt;
    const b = this.bt;
    const snap = { civs: CIVS, pick: this.civPick || {}, rules: RULES };
    if (!S) return snap;
    Object.assign(snap, { guards: Object.entries(this.impGuards()).map(([t, g]) => ({ t: +t, s: g.s, id: g.h.id })), walls: S.walls, wonders: S.wonders, roads: S.roads, truce: S.truce.map(x => ({ a: x.a, b: x.b, mutual: !!x.mutual })), market: S.market.length,
      shop: this.impMarket().map(id => ({ id, cost: this.impBuyCost(id) })), maxBuys: RULES.maxBuys, coast: [...this.M.coast], mode: this.mode });
    snap.seats = this.seats.map((p, i) => {
      const P = this.ps[i];
      if (!P || !P.imp) return null;
      const I = P.imp;
      return { stance: I.stance, civ: I.civ, gold: I.gold, hand: I.hand.length, deck: I.deck.length, disc: I.disc.length, weak: I.weak, flags: Object.keys(I.flags), glory: I.glory, regions: this.impRegions(i) };
    });
    const me = you >= 0 && this.ps[you] && this.ps[you].imp ? this.ps[you].imp : null;
    if (me) snap.me = { hand: me.hand.map(h => ({ u: h.u, id: h.id, cost: this.impCost(you, CARDS[h.id]), boost: me.boost.includes(h.u) })), flags: me.flags, sacUsed: me.sacUsed, discount: me.discount, nile: !!me.flags.nile, deck: me.deck.length, disc: me.disc.length,
      actions: me.actions, bought: me.bought, buys: me.buys || 0, stance: me.stance, stanceLock: !!(me.atkT && me.atkT.length), cardPlus: me.cardPlus, dicePlus: me.dicePlus, moveFree: me.civ === 'persia', moveOpen: !!me.moveOpen, moveBlock: this.stage === 'fortify' || this.stage === 'attack' ? this.impMoveBlock(you) : null };
    if (b && b.step) {
      const side = this.impSideOf(b, you);
      const opp = side === 'a' ? 'd' : 'a';
      snap.bt = { step: b.step, picked: { a: !!b.pick.a, d: !!b.pick.d }, reacted: { a: !!b.react.a, d: !!b.react.d }, adjust: b.adjust, side,
        n: { a: b.cards.a.length, d: b.cards.d.length }, loot: b.loot, guard: (() => { const g = this.impGuardOf(b); return g ? g.h.id : null; })(),
        mine: side ? { cards: b.cards[side].map(h => ({ u: h.u, id: h.id })), tacs: b.tacs[side].map(h => h.id) } : null,
        oppCards: side && b.step === 'adjust' && b.adjust.includes(side) ? b.cards[opp].map(h => h.id) : null,
        reveal: b.step === 'roll' ? { cards: { a: b.cards.a.map(h => h.id), d: b.cards.d.map(h => h.id) }, tacs: { a: b.tacs.a.map(h => h.id), d: b.tacs.d.map(h => h.id) }, bonus: b.bonus, wall: b.wallOn, fx: b.fx } : null };
    }
    return snap;
  }
};

function install(Table) { Object.assign(Table.prototype, M); }
module.exports = { install, CIVS, CARDS, RULES };
