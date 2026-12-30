// Modo Treinador (estilo Brasfoot / Football Manager): cada cria assume um clube da Premier League ou da Serie A.
// Carreira contínua: o mundo fica salvo e não acaba nunca (temporada vira, garotos sobem, veteranos se aposentam).
// Rodada = escritório (5 min para contratar, escalar, mexer no estádio) -> todos os jogos ao vivo -> resultados.
const { BaseTable, SCALE } = require('./base');
const E = require('./fut-engine');
const FA = require('./fut-attr');
const FB = require('./fut-board');
const { LEAGUES, FORMS, STYLES, ROUNDS, clamp } = E;

const OFFICE = [0, 3, 5, 8, 12];       // minutos de escritório (0 = sem relógio: a rodada só começa quando todos os técnicos apertam Pronto)
// v227: relógio elástico — o minuto com lance dura mais e o minuto vazio dura menos, com saldo: a partida inteira dura o mesmo que antes,
// mas o desenho tem tempo de mostrar os lances (antes metade ficava só no texto). Só conta o jogo de quem está assistindo.
const CK_SH = new Set(['gol', 'defesa', 'fora', 'trave', 'anul']);
function drawWork(M) { // quanto tempo (ms) o campo precisa para mostrar o que aconteceu neste minuto
  let w = 0; const ev = M.ev.filter(e => e.m === M.min), sh = ev.filter(e => CK_SH.has(e.t)).pop();
  if (sh && (sh.t === 'gol' || sh.k || sh.z !== 'longe')) w += sh.k === 'pen' ? 15500 /* v235: pênalti com suspense */ : sh.k ? 9800 : 7000;
  if (ev.some(e => e.t === 'ck')) w += 3500;
  if (ev.some(e => e.t === 'amar' || e.t === 'verm' || e.t === 'lesao')) w += 3000;
  return w;
}
const CK_END = 4600; // ms que o 2º tempo economiza, em média, para a espera do apito final
function addWork(C, ms, games) { for (const M of games) { const k = M.h + '|' + M.a; C.back[k] = (C.back[k] || 0) + drawWork(M) * Math.min(1, ms / 2511); } return Math.max(0, ...Object.values(C.back)); }
function endWait(C, ms, games) { const w = addWork(C, ms, games), late = f => games.some(M => M.ev.some(e => f(e) && e.m >= M.min - 2)), gol = late(e => e.t === 'gol'), pen = late(e => e.k === 'pen'); return 2500 + Math.round(Math.min(pen ? 20000 : gol ? 12500 /* v235 */ : 5600 * Math.max(0.7, Math.min(1, ms / 2511)), w)); } // apito final: a transmissão só sai do ar depois do último lance (antes 2,5 s fixos: o lance dos acréscimos, até gol, podia não aparecer)
function nextMinute(C, ms, min, games, extra = 0) { // C = { bal, back }: saldo em ms e trabalho pendente de cada jogo
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), need = addWork(C, ms, games);
  if (!need && !games.length) return Math.round((Object.keys(C.back).length ? 0.4 : 1) * ms) + extra; // jogo dos crias acabou e o campo já mostrou tudo: os acréscimos dos outros jogos passam depressa
  const k = lim((92 - min) / 12, 0, 1), cap = 4 * ms * k, mid = -CK_END * Math.max(0.7, Math.min(1, ms / 2511)) * lim((min - 46) / 42, 0, 1); // até 4 minutos de folga para cada lado; no fim sobra o tempo que endWait vai gastar
  let td = lim(need, 0.62 * ms, 2.5 * ms); td = lim(lim(td, ms + mid - cap - C.bal, ms + mid + cap - C.bal), 0.62 * ms, 2.5 * ms);
  C.bal += td - ms; for (const k in C.back) C.back[k] = Math.max(0, C.back[k] - td - extra * 0.5);
  return Math.round(td + extra);
}
const SPEED = { normal: 2411 /* v237: 4% mais rápido (era 2511 / 1302 / 2790) */ /* v226: tudo 7% mais rápido (era 2700 / 1400 / 3000) */ /* v212: +12,5% para o desenho alcançar o motor (menos lances só no texto) */, rapido: 1250, lento: 2679 }; /* v199: mais cadenciado (v198 2100, v197 1700) */ // ms por minuto de jogo (v147: mais cadenciado, para o 2D/3D não virar pingue-pongue)
const IDLE = 180000;   // 3 min sem ninguém mexer: a rodada começa
const HALF = 35000;    // intervalo
const money = v => (Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1).replace('.0', '') + ' mi' : Math.round(v / 1000) + ' mil');
const R = Math.random;
// clássicos (rivalidades de verdade entre os clubes do jogo)
const DERBY = new Set(['ben-por', 'ben-scp', 'por-scp', 'bra-vsc', 'ben-bra', 'bra-por', 'bra-scp', 'cdn-mrt', 'aja-fey', 'aja-psv', 'fey-psv', 'fey-spa', 'exc-fey', 'exc-spa', 'aja-azk', 'gro-hee', 'aja-utr', 'fen-gal', 'bjk-gal', 'bjk-fen', 'fen-trb', 'gal-trb', 'bjk-trb', 'wba-wol', 'avl-bir', 'bir-wba', 'car-swa', 'pom-sou', 'mlw-whu', 'cht-mlw', 'bla-bur', 'bla-pne', 'bur-pne', 'der-nfo', 'ips-nor', 'mbr-sun', 'mbr-new', 'tot-whu', 'che-whu', 'ars-whu', 'bre-qpr', 'ful-qpr', 'hil-nas', 'ahy-pyr', 'caz-pac', 'ars-tot', 'ars-che', 'che-tot', 'eve-liv', 'liv-mun', 'mci-mun', 'new-sun', 'bha-cry', 'che-ful', 'lee-mun', 'ars-mun', 'liv-mci', 'avl-cov', 'hul-lee', 'ips-tot',
  'int-mil', 'laz-rom', 'juv-tor', 'int-juv', 'juv-nap', 'fio-juv', 'juv-mil', 'bol-fio', 'gen-par', 'mil-nap', 'int-nap', 'rom-nap', 'ata-bre', 'com-int', 'udi-ven',
  'bay-bvb', 'bvb-s04', 'hsv-svw', 'bmg-koe', 'b04-koe', 'sge-m05', 'scf-vfb', 'tsg-vfb', 'fcu-s04', 'boc-riv', 'est-rcn', 'cea-for', 'nau-spo', 'acg-goi', 'goi-vno', 'acg-vno', 'ava-cri', 'ame-cam', 'ame-cru', 'lan-rac', 'nac-pen', 'atn-dim', 'coc-uch', 'cer-oli', 'bsc-idv', 'bsc-ldu', 'fla-riv', 'atm-rma', 'bar-rma', 'bar-esp', 'bet-sev', 'bil-rso', 'atm-get', 'get-rma', 'ray-rma', 'atm-ray', 'lev-val', 'vil-val', 'elc-val', 'ala-bil', 'clt-dep', 'mal-sev', 'bil-osa', 'osa-rso', 'bil-rcs', 'est-gim', 'nob-rcn', 'ind-rac', 'hur-slo', 'bel-tal', 'ins-tal', 'bel-ins', 'ban-lan', 'boc-ind', 'boc-slo', 'rac-riv', 'ind-riv', 'riv-slo', 'arg-vel', 'gme-ira', 'pla-tig', 'atu-ccs', 'boc-rac', 'boc-pal', 'atm-rma', 'bar-rma', 'bay-bvb', 'ben-scp', 'ben-por', 'por-scp', 'fen-gal', 'aja-psv', 'om-psg', 'and-bru', 'b04-bvb', 'bar-psg', 'lil-rcl', 'asm-ogn', 'ogn-om', 'ol-om', 'ol-psg', 'pfc-psg', 'lor-ren', 'ren-sb29', 'hac-ren', 'lil-psg', 'fla-flu', 'fla-vas', 'bot-fla', 'flu-vas', 'bot-flu', 'bot-vas', 'cor-pal', 'cor-sao', 'pal-sao', 'cor-san', 'pal-san', 'san-sao', 'gre-sci', 'cam-cru', 'bah-vit', 'cap-cfc', 'cha-gre', 'mir-sao', 'pal-rbb']);
const LGD = { pl: 'da Premier League', sa: 'da Serie A', de: 'da Bundesliga', es: 'da LaLiga', fr: 'da Ligue 1', pt: 'da Liga Portugal', nl: 'da Eredivisie', tr: 'da Süper Lig', br: 'do Brasileirão', ar: 'da Liga Argentina', bb: 'da Série B', ch: 'da Championship' };
const isDerby = (a, b) => DERBY.has([a, b].sort().join('-'));
// nome de um torneio pela chave (liga, copa nacional ou continental)
const AWN = k => (E.LEAGUES[k] ? E.LEAGUES[k].name : E.CUPS[k] ? E.CUPS[k].name : E.WCUPS[k] ? E.WCUPS[k].name : k === 'fa' ? 'FA Cup' : (Object.values(E.DOMS).find(d => d.key === k) || {}).name || k);
// coletiva de imprensa: perguntas e respostas (efeitos pequenos: moral, torcida, diretoria e um empurrão no jogo)
const PRESS = {
  jogo: [['O que você espera do jogo contra {opp}?', 'Qual o plano para enfrentar {opp}?', 'Como você vê o adversário de amanhã, {opp}?'], [
    ['Vamos pra cima. É jogo para ganhar e ponto.', { mor: 5, fans: 3, boost: 0.02, risk: 4, tone: 'confiante' }],
    ['Respeitamos muito {oppA}. Vai ser equilibrado.', { mor: 2, board: 2, tone: 'respeito' }],
    ['Eles que se preocupem com a gente.', { mor: 7, fans: 6, boost: 0.03, opp: 0.02, risk: 6, tone: 'provocação' }],
    ['Estudamos muito. Tem um ponto fraco ali que vamos explorar.', { mor: 3, board: 2, boost: 0.015, tone: 'estratégia' }],
    ['Prefiro não falar do adversário. Falo do meu time.', { mor: 3, board: 1, tone: 'foco' }],
    ['Um empate fora não seria ruim, mas jogamos para vencer.', { board: 3, fans: -1, tone: 'cautela' }],
    ['O favorito são eles. Toda a pressão está do outro lado.', { mor: 3, fans: 1, boost: 0.01, tone: 'malandragem' }],
    ['Se jogarmos o que sabemos, não tem para ninguém.', { mor: 6, fans: 4, boost: 0.02, risk: 5, tone: 'confiante' }]]],
  classico: [['Clássico é diferente? A rivalidade pesa?', 'O que esse clássico representa para você?', 'A torcida só fala desse jogo. Como lidar com isso?'], [
    ['Clássico não se joga, se ganha. A torcida vai empurrar.', { fans: 6, mor: 4, boost: 0.015, risk: 4, tone: 'raça' }],
    ['É um jogo de três pontos como qualquer outro.', { board: 3, mor: 1, tone: 'frieza' }],
    ['A gente sabe quem manda nessa cidade.', { fans: 9, mor: 6, boost: 0.02, opp: 0.03, risk: 8, tone: 'provocação' }],
    ['Os jogadores já sabem: nesse jogo ninguém tira o pé.', { mor: 5, fans: 4, boost: 0.015, risk: 3, tone: 'raça' }],
    ['Peço respeito e paz nas arquibancadas. Futebol é festa.', { board: 4, fans: 1, tone: 'serenidade' }],
    ['Clássico se ganha no detalhe, e a gente treinou o detalhe.', { mor: 3, board: 2, boost: 0.01, tone: 'estratégia' }],
    ['Eles vivem do passado. A gente vive o presente.', { fans: 8, mor: 5, boost: 0.015, opp: 0.025, risk: 7, tone: 'provocação' }]]],
  pressao: [['O time está em {pos}º. Existe pressão?', 'Em {pos}º lugar, dá para sonhar alto?', 'A diretoria está satisfeita com o {pos}º lugar?'], [
    ['Pressão é privilégio. Gosto disso.', { mor: 4, board: 1, tone: 'confiante' }],
    ['Estamos em construção, peço paciência.', { board: 3, fans: -2, tone: 'calma' }],
    ['Se não ganharmos, a culpa é minha.', { board: 5, mor: 3, risk: 3, tone: 'responsabilidade' }],
    ['A tabela só importa no fim. Agora é jogo a jogo.', { board: 2, mor: 2, tone: 'foco' }],
    ['Quero esse time brigando lá em cima até o fim.', { fans: 5, mor: 3, risk: 4, tone: 'ambição' }],
    ['Com mais um ou dois reforços, ninguém nos segura.', { fans: 3, board: -3, tone: 'recado à diretoria' }],
    ['O grupo está fechado comigo. Isso é o que importa.', { mor: 5, tone: 'grupo' }]]],
  craque: [['E o {star}? Ele decide?', '{star} está no nível de seleção?', 'Tem muita gente de olho no {star}. Ele fica?'], [
    ['É o melhor jogador do campeonato, ponto final.', { star: 12, mor: -1, tone: 'elogio' }],
    ['Ninguém é maior que o grupo.', { mor: 4, star: -3, tone: 'grupo' }],
    ['Ele precisa render mais. Sabe disso.', { star: -10, mor: 2, boost: 0.005, tone: 'cobrança' }],
    ['Ele é a nossa referência, dentro e fora de campo.', { star: 8, mor: 2, tone: 'liderança' }],
    ['Ele fica. Não está à venda, por dinheiro nenhum.', { star: 10, fans: 4, board: -2, tone: 'blindagem' }],
    ['Todo jogador tem preço, mas hoje ele é nosso.', { star: -4, board: 3, tone: 'realismo' }],
    ['Prefiro não individualizar. Amanhã falo do coletivo.', { mor: 2, tone: 'discrição' }]]],
  final: [['É uma decisão. Como o grupo chega?', 'Vale taça. Dá para dormir antes de um jogo assim?', 'O que você disse ao grupo para essa decisão?'], [
    ['Chegamos com fome de título.', { mor: 6, fans: 4, boost: 0.02, risk: 4, tone: 'confiante' }],
    ['Com respeito e muito trabalho. Detalhes decidem.', { board: 3, mor: 3, tone: 'respeito' }],
    ['Quem entra em final para perder? Vamos ser campeões.', { mor: 8, fans: 7, boost: 0.03, opp: 0.02, risk: 7, tone: 'provocação' }],
    ['Disse para eles curtirem. Final é para quem chegou longe.', { mor: 5, board: 2, boost: 0.01, tone: 'leveza' }],
    ['Essa taça é para a torcida, que esperou muito.', { fans: 8, mor: 3, risk: 3, tone: 'torcida' }],
    ['Treinamos pênaltis a semana toda. Estamos prontos para tudo.', { mor: 3, board: 2, boost: 0.01, tone: 'estratégia' }]]],
  tatica: [['Vai mudar alguma coisa na forma de jogar?', 'O time vai ser mais ofensivo ou mais cauteloso?', 'Tem alguma surpresa na escalação?'], [
    ['Surpresa só amanhã. Não dou mapa para o adversário.', { mor: 2, board: 1, boost: 0.01, tone: 'mistério' }],
    ['Vamos manter o que vem dando certo.', { mor: 3, board: 2, tone: 'continuidade' }],
    ['Vamos pressionar desde o primeiro minuto.', { fans: 4, mor: 3, boost: 0.015, risk: 3, tone: 'agressividade' }],
    ['Primeiro não sofrer gol. O resto vem.', { board: 3, fans: -2, tone: 'pragmatismo' }],
    ['Quem treinou melhor na semana, joga.', { mor: 4, star: -2, tone: 'meritocracia' }]]],
  arbitro: [['A arbitragem preocupa?', 'O que você achou da escolha do árbitro?'], [
    ['Confio no árbitro. Que deixe o jogo correr.', { board: 3, tone: 'respeito' }],
    ['Espero que hoje o VAR funcione dos dois lados.', { fans: 5, board: -3, risk: 3, tone: 'polêmica' }],
    ['Não falo de arbitragem. Falo do meu trabalho.', { board: 2, mor: 1, tone: 'foco' }],
    ['Fomos muito prejudicados na temporada. Chega.', { fans: 7, board: -4, mor: 2, risk: 4, tone: 'revolta' }]]],
  torcida: [['Que recado você manda para a torcida?', 'A torcida pode fazer diferença amanhã?'], [
    ['Lota o estádio e empurra, que a gente devolve em campo.', { fans: 7, mor: 2, boost: 0.01, tone: 'chamado' }],
    ['Peço apoio nos 90 minutos, até quando estiver difícil.', { fans: 4, mor: 3, tone: 'união' }],
    ['A torcida já fez a parte dela. Agora é com a gente.', { fans: 5, mor: 4, tone: 'gratidão' }],
    ['Cobrar faz parte, mas o grupo precisa de tranquilidade.', { board: 2, fans: -2, mor: 3, tone: 'calma' }]]],
  momento: [['Como você explica o momento do time?', 'O que mudou nas últimas semanas?'], [
    ['Muito trabalho no dia a dia. Nada cai do céu.', { board: 3, mor: 3, tone: 'trabalho' }],
    ['O grupo comprou a ideia. Agora é jogo a jogo.', { mor: 5, tone: 'grupo' }],
    ['Ainda está longe do que eu quero ver.', { mor: -2, board: 3, boost: 0.01, tone: 'exigência' }],
    ['Fase boa a gente aproveita, fase ruim a gente trabalha.', { mor: 3, board: 2, tone: 'equilíbrio' }]]]
};
const PRESS_X = ['craque', 'tatica', 'arbitro', 'torcida', 'momento']; // terceira pergunta sorteada
const PRESS_N = 4; // respostas mostradas por pergunta (sorteadas do banco)
// clubes italianos que em português são "a" (a Juventus, a Roma, a Inter...)
const FEM = new Set(['cha', 'juv', 'rom', 'laz', 'fio', 'ata', 'udi', 'int', 'ldu']);
const camp = c => (FEM.has(c.id) ? 'CAMPEÃ' : 'CAMPEÃO');
// "da Champions, da Europa League, da Libertadores e da Sul-Americana" (só as copas que existem neste mundo)
const CUPN = { ucl: 'Champions', uel: 'Europa League', uecl: 'Conference League', lib: 'Libertadores', sul: 'Sul-Americana' };
const cupList = W => { const n = E.cupKeys(W).map(k => 'da ' + CUPN[k]); return n.length > 1 ? n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1] : n[0] || ''; };
const contNight = W => (W.cups && W.cups.lib ? 'noite continental' : 'noite europeia');
const oa = c => (FEM.has(c.id) ? 'a' : 'o'), O = c => (FEM.has(c.id) ? 'A' : 'O'), do_ = c => (FEM.has(c.id) ? 'da' : 'do'), pelo = c => (FEM.has(c.id) ? 'pela' : 'pelo');

class FutTable extends BaseTable {
  constructor(opts, hooks) {
    super({ ...opts, maxSeats: 6, turnTime: 60 }, hooks);
    this.game = 'fut';
    this.W = E.migrate(opts.world);
    this.office = OFFICE.includes(Number(opts.office)) ? Number(opts.office) : 0;
    this.speed = SPEED[opts.speed] ? opts.speed : 'normal';
    this.ownClock = true;
    this.ready = new Set();
    this.officeEnd = 0;
    this.live = null;   // { lg: [match...] } durante a rodada
    this.lastRes = null;
    this.half = false;
    this.offerSeq = 1;
    this.dirty = false;
    this.name = opts.name || this.W.name;
  }

  minPlayers() { return 1; }
  sit(player, seatIdx) { if (player.bot) return 'O Modo Treinador é só para os crias (sem bots).'; return super.sit(player, seatIdx); }
  extraSeat() { return {}; }
  clubOfPid(pid) { const id = this.W.managers[pid]; return id ? this.W.clubs[id] : null; }
  clubOf(token) { const i = this.seatOf(token); return i === -1 ? null : this.clubOfPid(this.seats[i].pid); }
  save(now) { this.dirty = false; if (this.noSave) return; if (this.hooks.futSave) this.hooks.futSave(this.W, now); }
  news(t, cl) { this.W.news.unshift({ r: this.W.round + 1, s: this.W.season, t, cl: cl || null }); if (this.W.news.length > 80) this.W.news.length = 80; }

  maybeStart() {
    if (!this.started || this.phase !== 'waiting' || this.timers.flow) return;
    this.later(600, () => this.openOffice());
  }
  start(token) {
    if (this.started) return null;
    if (!this.isHost(token)) return 'Só o anfitrião pode iniciar.';
    const noClub = this.seats.filter(p => p && !p.bot && !this.W.managers[p.pid]);
    if (!Object.keys(this.W.managers).some(pid => this.seats.some(p => p && p.pid === pid))) return 'Escolha um clube primeiro.';
    if (noClub.length) return `Falta escolher clube: ${noClub.map(p => p.name).join(', ')}.`;
    this.started = true;
    this.log('⚽ Carreira em andamento! Primeiro o escritório: contrate, escale e aperte "Pronto".');
    this.update();
    this.maybeStart();
    return null;
  }
  onResume(dur) { if (this.phase === 'office') { this.officeEnd += dur; this.lastAct += dur; } if (this.phase === 'half') this.halfEnd += dur; }
  touch() { if (this.phase === 'office') this.lastAct = Date.now(); }
  humMatch(M) { const W = this.W; return [M.h, M.a].some(id => W.clubs[id] && W.clubs[id].mgr && this.hum(W.clubs[id].mgr)); }
  // o que a tela pode ver da disputa de pênaltis (no jogo de cria, só as cobranças que já aconteceram)
  pkView(M) {
    if (!M.pk) return null; const P = id => this.W.players[id];
    const n = this.humMatch(M) ? Math.min(M.pkN == null ? 0 : M.pkN, M.pk.k.length) : M.pk.k.length, ks = M.pk.k.slice(0, n);
    return { k: ks.map(k => ({ s: k.s, n: P(k.p) ? P(k.p).n : '?', r: k.r, sc: k.sc })), sc: ks.length ? ks[ks.length - 1].sc : [0, 0], end: n >= M.pk.k.length };
  }
  hum(pid) { return this.seats.some(p => p && p.connected && !p.leaving && p.pid === pid); }
  toast(pid, text) { if (this.hooks.emit) this.hooks.emit(this, pid, 'fut:toast', { text }); }
  head(t, cl) { this.W.news.unshift({ r: this.W.round + 1, s: this.W.season, t, cl: cl || null, h: 1 }); if (this.W.news.length > 80) this.W.news.length = 80; }

  // ---------- escritório ----------
  // acaba quando o tempo acaba, quando todos apertam Pronto, ou depois de 3 min sem ninguém mexer em nada
  openOffice() {
    this.phase = 'office';
    this.ready.clear();
    const W = this.W;
    // noite europeia: só jogam os clubes das copas; quem não joga já conta como pronto
    this.xk = null;
    this.kind = E.cupDue(W) ? 'cup' : E.domDue(W) ? 'dom' : (this.xk = E.xDue(W)) ? 'x' : 'league';
    this.cupGames = this.kind === 'cup' ? E.cupGames(W) : this.kind === 'dom' ? E.domGames(W) : this.kind === 'x' ? E.xGames(W, this.xk) : null;
    this.cupClubs = this.cupGames ? new Set(this.cupGames.flatMap(g => [g.h, g.a])) : null;
    // sem relógio: o clube de um técnico ausente também segura a noite (ele precisa vir e apertar Pronto)
    const humanPlays = !this.cupClubs || Object.entries(W.managers).some(([pid, cid]) => this.cupClubs.has(cid) && (this.office === 0 || this.hum(pid)));
    this.instant = false; this.more = 0; this.skipOn = false;
    if (this.kind !== 'league' && !humanPlays) { this.instantNight(); return; }
    this.officeEnd = this.office === 0 ? Infinity : Date.now() + this.office * 60000 * SCALE;
    this.lastAct = Date.now();
    if (this.kind === 'dom') { const d = W.dom.day, ns = Object.keys(E.DOMS).filter(lg => W.dom[lg]).map(lg => E.DOMS[lg].name); this.head(`🏆 NOITE DE COPA: ${E.DSTAGE[d]} ${ns.length > 1 ? 'das copas nacionais' : 'da ' + ns[0]}${d === 5 ? ` — as finais: ${ns.join(', ')}!` : ''}.`); }
    if (this.kind === 'x') this.xHead();
    if (this.kind === 'cup') { const d = W.cups.day, n = E.cupKeys(W).length; this.head(`🌍 ${contNight(W).toUpperCase()}: ${E.cupStage(W, null, d)} ${cupList(W)}${d === E.cupDays(W).length - 1 ? ` — as ${['', 'uma', 'duas', 'três', 'quatro', 'cinco'][n] || n} finais!` : ''}.`); }
    for (const c of Object.values(W.clubs)) if (!c.mgr) { if (c.squad.length < 18) { E.aiFill(W, c); E.autoLineup(W, c); } E.fixLineup(W, c); } else if (c.bench.length < 10) E.fixLineup(W, c); // banco do técnico completa até 10 no começo do escritório
    if (E.lastDay(W.round)) this.head(`🔥 ÚLTIMO DIA DA JANELA! Os clubes correm atrás de reforços: depois desta rodada o mercado só abre ${W.round < 18 ? 'na rodada 19' : 'na próxima temporada'}.`);
    this.makePress();
    this.officeTick();
    this.update();
  }
  // noite de copa sem nenhum cria em campo: os jogos acontecem na hora e o escritório da liga abre em seguida
  instantNight() {
    const W = this.W;
    this.phase = 'match'; this.instant = true;
    this.buildLive();
    for (const M of this.all()) { let k = 0; while (!M.done && k++ < 140) this.stepOne(M); if (!M.done) M.done = true; }
    this.log(this.kind === 'cup' ? `🌍 ${contNight(W)[0].toUpperCase() + contNight(W).slice(1)} sem crias em campo: resultados na aba Copas.` : this.kind === 'x' ? `${E.XN_ICO[this.xk]} ${E.xName(W, this.xk)} (${E.xStage(W, this.xk)}) sem crias em campo: resultados na aba ${this.xk === 'mid' ? 'Tabela' : 'Copas'}.` : '🏆 Noite de copa sem crias em campo: resultados na aba Copas.');
    this.endRound();
  }
  officeTick() {
    if (this.phase !== 'office' || this.office === 0) return;
    const now = Date.now(), idleEnd = this.lastAct + IDLE * SCALE;
    if (now >= this.officeEnd || now >= idleEnd) {
      if (now < this.officeEnd) this.log('⏩ Ninguém mexeu em nada por 3 minutos: bola rolando!');
      this.kickoff(); return;
    }
    this.later(Math.max(200, Math.min(5000 * SCALE, Math.min(this.officeEnd, idleEnd) - now) / SCALE), () => this.officeTick());
  }
  // técnicos que precisam apertar Pronto (sem relógio: todos da carreira, mesmo quem não está na mesa; na noite de copa só quem joga)
  needReady() { return Object.entries(this.W.managers).filter(([, cid]) => !this.cupClubs || this.cupClubs.has(cid)).map(([pid]) => pid); }
  checkReady() {
    if (this.office === 0 && this.phase === 'office') { const need = this.needReady(); if (need.length && need.every(pid => this.ready.has(pid))) this.later(1500, () => this.kickoff()); }
    const here = this.seats.filter(p => p && p.connected && !p.leaving && this.W.managers[p.pid] && (!this.cupClubs || this.phase !== 'office' || this.cupClubs.has(this.W.managers[p.pid])));
    if (this.office !== 0 && this.phase === 'office' && here.length && here.every(p => this.ready.has(p.pid))) this.later(1500, () => this.kickoff());
    if (this.phase === 'half' && here.length && here.every(p => this.halfReady.has(p.pid))) this.later(800, () => this.resumeHalf());
  }

  // ---------- coletiva antes de clássicos e jogos grandes ----------
  makePress() {
    const W = this.W;
    for (const [pid, cid] of Object.entries(W.managers)) {
      const c = W.clubs[cid]; c.press = null; c.pb = 0;
      const me = W.clubs[cid], nx = this.myNext(me); if (!nx) continue;
      const opp = W.clubs[nx.opp], cup = !LEAGUES[nx.comp], derby = isDerby(cid, nx.opp);
      const pos = cup ? 0 : E.standings(W, c.lg).findIndex(x => x.id === cid) + 1, opos = cup ? 0 : E.standings(W, c.lg).findIndex(x => x.id === nx.opp) + 1;
      const final = /Final|Semifinal|Quartas/.test(nx.stage || '');
      const big = derby || final || (opp.rep >= 85 && c.rep >= 80) || (!cup && W.round >= 5 && opos && opos <= 3);
      if (!big) continue;
      const star = c.xi.map(id => W.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr)[0];
      const k2 = derby ? 'classico' : pos ? 'pressao' : 'momento', xs = PRESS_X.filter(k => k !== k2 && (star || k !== 'craque') && (pos || k !== 'momento'));
      const keys = [final ? 'final' : 'jogo', k2, xs[Math.floor(Math.random() * xs.length)] || 'tatica'];
      const fill = t => t.replace('{opp}', `${oa(opp)} ${opp.name}`).replace('{oppA}', `${oa(opp)} ${opp.name}`).replace('{pos}', pos || '–').replace('{star}', star ? star.n : 'seu craque');
      const pick = k => { const q = PRESS[k][0], ix = PRESS[k][1].map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, PRESS_N).sort((x, y) => x - y); return { k, t: fill(Array.isArray(q) ? q[Math.floor(Math.random() * q.length)] : q), ix, opts: ix.map(i => fill(PRESS[k][1][i][0])) }; };
      c.press = { opp: opp.id, derby, why: derby ? 'clássico' : final ? (nx.stage || 'decisão') : 'jogo grande', star: star ? star.id : null,
        qs: keys.map(pick), ans: [null, null, null] };
    }
  }
  pressAnswer(c, qi, ai) {
    const W = this.W, pr = c.press; if (!pr) return 'Não tem coletiva agora.';
    if (!(qi >= 0 && qi < 3) || pr.ans[qi] != null) return 'Pergunta já respondida.';
    const q = pr.qs[qi], k = q.k, oi = q.ix ? q.ix[ai] : ai, fx = PRESS[k] && PRESS[k][1][oi] && PRESS[k][1][oi][1]; if (!fx || !q.opts[ai]) return 'Resposta inválida.';
    pr.ans[qi] = ai;
    const each = id => W.players[id];
    if (fx.mor) c.squad.map(each).forEach(p => { p.mor = clamp(p.mor + fx.mor, 10, 100); });
    if (fx.star && pr.star && W.players[pr.star]) W.players[pr.star].mor = clamp(W.players[pr.star].mor + fx.star, 10, 100);
    if (fx.fans) c.fans = clamp(c.fans + fx.fans, 0, 100);
    if (fx.board) c.board = clamp(c.board + fx.board, 0, 100);
    c.pb = Math.min(0.05, (c.pb || 0) + (fx.boost || 0));
    c.prisk = (c.prisk || 0) + (fx.risk || 0);
    if (fx.opp && W.clubs[pr.opp]) W.clubs[pr.opp].pb = Math.min(0.04, (W.clubs[pr.opp].pb || 0) + fx.opp);
    if (pr.ans.every(x => x != null)) {
      const spicy = pr.ans.map((x, i) => [i, PRESS[pr.qs[i].k][1][pr.qs[i].ix ? pr.qs[i].ix[x] : x][1]]).sort((a, b) => (b[1].opp || 0) - (a[1].opp || 0) || (b[1].fans || 0) - (a[1].fans || 0))[0];
      const quote = pr.qs[spicy[0]].opts[pr.ans[spicy[0]]];
      this.head(`🎤 ${c.mgrName || 'O técnico'} ${do_(c)} ${c.name} antes do ${pr.why} contra ${oa(W.clubs[pr.opp])} ${W.clubs[pr.opp].name}: "${quote}"`, c.id);
      pr.done = true;
    }
    return null;
  }

  // ---------- olheiros: relatório de um jogador (sai na rodada seguinte) e viagens em busca de joias ----------
  scoutTick() {
    const W = this.W; W.tick = (W.tick || 0) + 1;
    const note = p => (p.pot >= 88 ? 'Craque em formação: vale quase qualquer preço' : p.pot >= 82 ? 'Pode ser titular de time grande' : p.pot >= 76 ? 'Bom jogador, pode crescer um pouco' : 'Não vai muito além do que já é');
    for (const cid of Object.values(W.managers)) {
      const c = W.clubs[cid], sc = c.scout; if (!sc) continue;
      sc.pend = sc.pend.filter(x => {
        if (x.r >= W.tick) return true;
        const p = W.players[x.pid]; if (p && p.cl) { sc.rep[p.id] = { pot: Math.round(p.pot), ovr: Math.round(p.ovr), s: W.season, note: note(p) }; this.news(`🔭 Relatório pronto: ${p.n} (${W.clubs[p.cl].short}), potencial ${Math.round(p.pot)}. ${note(p)}.`, cid); }
        return false;
      });
      if (sc.trip && sc.trip.r < W.tick) {
        const reg = sc.trip.reg, pool = Object.values(W.players).filter(p => p.cl && p.cl !== cid && !p.yth && p.age <= 21 && (reg === 'br' ? ['br', 'bb'].includes(W.clubs[p.cl].lg) : W.clubs[p.cl].lg === reg) && p.pot >= 74);
        const found = pool.sort((a, b) => b.pot - a.pot + (R() - 0.5) * (14 - FB.stf(c, 'olh') * 0.5)).slice(0, 4 + Math.round(FB.stf(c, 'olh') / 6));
        found.forEach(p => { sc.rep[p.id] = { pot: Math.round(p.pot), ovr: Math.round(p.ovr), s: W.season, note: note(p) }; });
        sc.found = found.map(p => p.id); sc.trip = null;
        this.news(`🔭 Seus olheiros voltaram ${{ pl: 'da Inglaterra', sa: 'da Itália', de: 'da Alemanha', es: 'da Espanha', fr: 'da França', pt: 'de Portugal', nl: 'da Holanda', tr: 'da Turquia', br: 'do Brasil', ar: 'da Argentina', eu: 'do resto da Europa', am: 'da América do Sul' }[reg]} com ${found.length} joias: ${found.slice(0, 3).map(p => p.n).join(', ')}…`, cid);
      }
    }
  }

  // ---------- rodada ao vivo ----------
  kickoff() {
    if (this.phase !== 'office') return;
    const W = this.W;
    this.save('pend'); // v238: o que mudou no escritório e ainda esperava a vez de gravar vai agora, antes de a bola rolar
    this.phase = 'match';
    this.half = false; this.skipOn = false;
    this.posBefore = {};
    for (const lg of Object.keys(LEAGUES)) E.standings(W, lg).forEach((c, k) => { this.posBefore[c.id] = k + 1; });
    this.buildLive();
    // empurrão (ou a motivação do rival) que veio da coletiva
    for (const M of this.all()) { const H = W.clubs[M.h], A = W.clubs[M.a], xh = (FB.stf(H, 'aux') - 10) * 0.0015, xa = (FB.stf(A, 'aux') - 10) * 0.0015; if (H.pb || A.pb || xh || xa) M.boost = { h: 1 + (H.pb || 0) + xh, a: 1 + (A.pb || 0) + xa }; } // coletiva + auxiliar técnico
    for (const c of Object.values(W.clubs)) { if (c.press && !c.press.done) c.press = null; c.pb = 0; }
    this.tickDur = SPEED[this.speed]; this.clk = { bal: 0, back: {} }; this.tv = new Set();
    this.tick();
  }
  buildLive() {
    const W = this.W, r = W.round;
    this.live = {};
    for (const c of Object.values(W.clubs)) {
      c.autoSub = !c.mgr || !this.hum(c.mgr) || !!c.autoSubPref;
      if (c.mgr) E.fixLineup(W, c);
    }
    if (this.kind === 'dom') {
      for (const lg of Object.keys(E.DOMS)) { const k = E.DOMS[lg].key; this.live[k] = this.cupGames.filter(g => g.dom === lg).map(g => { const M = E.newMatch(W, k, g.h, g.a, { cup: true, dom: true, neutral: g.neutral, stage: E.DSTAGE[W.dom.day] }); M.g = g; return M; }); }
      this.log(`🏆 ${E.DSTAGE[W.dom.day]} das copas nacionais começou!`);
    } else if (this.kind === 'x') {
      for (const g of this.cupGames) { const M = E.newMatch(W, g.lg, g.h, g.a, { cup: !!(g.tie || g.cupk), neutral: !!g.neutral, stage: g.stage }); M.g = g; const lk = g.cupk === 'po' ? 'po' : g.lg; (this.live[lk] = this.live[lk] || []).push(M); }
      this.log(`${E.XN_ICO[this.xk]} ${E.xName(W, this.xk)}: ${E.xStage(W, this.xk)} começou!`);
    } else if (this.kind === 'cup') {
      for (const k of E.cupKeys(W)) this.live[k] = this.cupGames.filter(g => g.cup === k).map(g => { const M = E.newMatch(W, k, g.h, g.a, { cup: true, neutral: g.neutral, stage: E.cupStage(W, k, W.cups.day) }); M.g = g; return M; });
      this.log(`🌍 ${E.cupStage(W, null, W.cups.day)} ${cupList(W)} começou!`);
    } else {
      for (const lg of Object.keys(LEAGUES)) this.live[lg] = W.fixtures[lg][r].map(([h, a]) => E.newMatch(W, lg, h, a));
      this.log(`🏟️ Rodada ${r + 1} começou!`);
    }
  }
  all() { return Object.values(this.live || {}).flat(); }
  tick() {
    const ms = SPEED[this.speed], t0 = Date.now();
    const all = this.all();
    for (const M of all) this.stepOne(M);
    const min = Math.max(...all.map(M => M.min));
    if (all.every(M => M.done)) {
      // disputa de pênaltis no jogo de um cria: uma cobrança a cada ~2,6 s (os outros jogos já mostram o placar final)
      const pk = all.filter(M => M.pk && this.humMatch(M) && (M.pkN || 0) < M.pk.k.length);
      if (pk.length) { for (const M of pk) { if (M.pkN == null) { M.pkN = 0; } else M.pkN++; } this.update(); this.later(pk.some(M => M.pkN === 0) ? 4200 : 5600 /* v235: cobrança com suspense (era 2700) */, () => this.tick()); return; }
      const w = this.instant || !this.clk ? 2500 : all.some(M => M.pk && this.humMatch(M)) ? 3600 : endWait(this.clk, ms, all.filter(M => this.humMatch(M) && M.min === min)); /* v227 */
      this.update(); this.later(!this.instant && this.watching() ? Math.min(w, 2500) : w, () => this.finish(Date.now() + (this.instant ? 0 : w + 24000) * SCALE)); return;
    }
    if (min === 45 && !this.half) {
      // intervalo de 35 s: painel com as notas e sugestões de troca (se todos apertarem "Voltar pro jogo", recomeça antes)
      this.half = true; this.phase = 'half'; this.halfReady = new Set(); this.halfEnd = Date.now() + HALF * SCALE;
      this.update(); this.later(HALF, () => this.halfTick(Date.now() + 28000 * SCALE)); return;
    }
    // lance grande no jogo de um cria: o relógio segura um pouco para dar tempo de ver (e o 2D mostrar o gol antes do placar)
    let extra = 0;
    for (const M of all) {
      if (!((M.h && this.W.clubs[M.h].mgr && this.hum(this.W.clubs[M.h].mgr)) || (this.W.clubs[M.a].mgr && this.hum(this.W.clubs[M.a].mgr)))) continue;
      for (const e of M.ev) if (e.m === M.min) extra = Math.max(extra, e.t === 'gol' ? 2507 : e.t === 'anul' ? 2893 : 0); /* v204: o relógio não para mais em defesa/chute para fora/trave/lance (só no gol, para o replay, e no VAR) */
    }
    extra = Math.round(extra * Math.sqrt(ms / 1000));
    if (!this.clk) this.clk = { bal: 0, back: {} };
    this.tickDur = nextMinute(this.clk, ms, min, all.filter(M => this.humMatch(M) && (!M.done || M.min === min)), extra); /* v227 */
    this.update();
    this.later(Math.max(this.tickDur * 0.3, this.tickDur - (Date.now() - t0) / SCALE), () => this.tick()); // v238: em servidor lento o cálculo somava no relógio e a partida esticava
  }
  // v238: erro no minuto de um jogo não derruba os outros (nem o servidor): registra e segue
  stepOne(M) { if (M.done) return; try { E.stepMatch(this.W, M); } catch (e) { if (this.hooks.fail) this.hooks.fail(this, e); if (M.min >= 125) M.done = true; } }
  // a etapa da rodada falhou no meio: retoma do ponto seguinte em vez de deixar a mesa parada para sempre
  recover() {
    if (this.timers.flow || !this.started) return;
    if (this.skipOn && this.live) { this.later(1000, () => this.skipTick()); return; } // v240
    if (this.phase === 'match' && this.live && !this.all().every(M => M.done)) this.later(this.tickDur || 2000, () => this.tick());
    else if (this.phase === 'half') this.later(1500, () => this.resumeHalf());
    else if (this.phase === 'match' || this.phase === 'post') this.later(4000, () => { this.live = null; this.openOffice(); });
    else if (this.phase === 'office' && this.office !== 0) this.later(5000, () => this.officeTick());
  }
  // v238: o 2º tempo espera o campo terminar o 1º e deixa pelo menos 15 s para as trocas depois que a bola para
  halfTick(t1) { if (this.phase !== 'half') return; const now = Date.now(); if (this.watching() && now < t1) { this.later(300, () => this.halfTick(t1)); return; } if (now < this.halfEnd - 60) { this.later((this.halfEnd - now) / SCALE, () => this.halfTick(t1)); return; } this.resumeHalf(); }
  // v238: quem está com o campo aberto avisa quando ele terminou de mostrar; só então a rodada acaba (com limite, para nunca ficar presa)
  watching() { return !!this.tv && this.seats.some(p => p && p.connected && !p.leaving && this.tv.has(p.pid)); }
  finish(t1) { if (this.phase === 'match' && this.watching() && Date.now() < t1) { this.later(300, () => this.finish(t1)); return; } this.endRound(); }
  // v240: nenhum time de quem está na mesa tem jogo para ver (folga, noite dos outros ou jogo que já acabou): dá para pular o resto
  // quem caiu há menos de 2 min ainda conta como presente (ninguém pula o jogo de quem só perdeu a conexão)
  seated(pid) { return this.seats.some(p => p && !p.leaving && p.pid === pid && (p.connected || Date.now() - p.discAt < 120000)); }
  seatMatch(M) { return [M.h, M.a].some(id => { const c = this.W.clubs[id]; return !!(c && c.mgr && this.seated(c.mgr)); }); }
  canSkip() {
    if ((this.phase !== 'match' && this.phase !== 'half') || !this.live || this.instant || this.skipOn || this.watching()) return false;
    const all = this.all();
    return all.some(M => !M.done) && !all.some(M => this.seatMatch(M) && (!M.done || (M.pk && (M.pkN || 0) < M.pk.k.length)));
  }
  skipRest(name) {
    const all = this.all(); this.skipOn = true; this.skipAll = !all.some(M => this.seatMatch(M)); this.phase = 'match'; this.half = true; this.skipUp = Date.now();
    for (const M of all) if (!M.done) for (const id of [M.h, M.a]) { const c = this.W.clubs[id]; if (c && c.mgr) c.autoSub = true; } // técnico ausente: o auxiliar faz as trocas
    this.log(`⏭️ ${name} pulou para o fim: ninguém da mesa está em campo.`);
    this.update(); this.later(30, () => this.skipTick());
  }
  // em fatias curtas: terminar os 122 jogos de uma vez parava o servidor para as outras mesas
  skipTick() {
    const t0 = Date.now(), all = this.all();
    for (const M of all) { while (!M.done && Date.now() - t0 < 35) { this.stepOne(M); M.skN = (M.skN || 0) + 1; if (M.skN > 160) M.done = true; } if (Date.now() - t0 >= 35) break; }
    if (all.some(M => !M.done)) { if (Date.now() - this.skipUp > 700) { this.skipUp = Date.now(); this.update(); } this.later(25, () => this.skipTick()); return; }
    this.skipOn = false; this.instant = this.skipAll; this.update(); this.later(900, () => this.endRound());
  }
  resumeHalf() { if (this.phase !== 'half') return; this.phase = 'match'; if (this.clk) this.clk.back = {}; this.log('▶️ Começa o segundo tempo!'); this.tick(); }

  // fim da noite europeia: resultados, tabelas dos grupos, classificados, prêmios e campeões
  endCupRound() {
    const W = this.W, C = W.cups, d = C.day, res = {};
    this.scoutTick(); this.pressRisk();
    if (!W.mgrInfo) W.mgrInfo = {};
    for (const [k, ms] of Object.entries(this.live)) {
      res[k] = ms.map(M => [M.h, M.a, M.gh, M.ga]);
      const CN = E.CUPS[k].name;
      for (const M of ms) {
        const H = W.clubs[M.h], A = W.clubs[M.a];
        if (!M.neutral) { const m = E.cupMoney(W, H); if (H.mgr) H.fin.cup = m; }
        const out = E.cupResult(W, M.g, M);
        for (const [c, gf, ga, o] of [[H, M.gh, M.ga, A], [A, M.ga, M.gh, H]]) {
          c.fans = clamp(c.fans + (gf > ga ? 3 : gf < ga ? -2 : 0), 0, 100);
          if (c.mgr) this.news(`${E.CUPS[k].ico} ${gf > ga ? '✅' : gf < ga ? '❌' : '➖'} ${CN}: ${c.name} ${gf > ga ? 'venceu' : gf < ga ? 'perdeu para' : 'empatou com'} ${oa(o)} ${o.name} (${M.gh} x ${M.ga}).`, c.id);
        }
        if (out) {
          const w = W.clubs[out.win], l = W.clubs[out.lose], how = out.pen ? ` nos pênaltis (${Math.max(...out.pen)} a ${Math.min(...out.pen)})` : out.st === 'f' ? '' : ` no agregado (${Math.max(...out.agg)} a ${Math.min(...out.agg)})`;
          if (out.st === 'f') {
            this.head(`${E.CUPS[k].ico} ${w.name.toUpperCase()} É ${camp(w)} DA ${CN.toUpperCase()}! Venceu ${oa(l)} ${l.name} na final${how}.`);
            w.fans = clamp(w.fans + 15, 0, 100); w.board = clamp(w.board + 12, 0, 100);
            if (w.mgr) { const info = W.mgrInfo[w.mgr] || (W.mgrInfo[w.mgr] = { name: w.mgrName, since: W.season }); (info.titles = info.titles || []).push({ s: W.season, t: `${E.CUPS[k].ico} ${CN}`, cl: w.id, k }); this.toast(w.mgr, `${E.CUPS[k].ico} CAMPEÃO DA ${CN.toUpperCase()}!`); }
          } else {
            const f2 = E.cupFmt2(W), fase = { po: 'as oitavas', r16: 'as quartas', qf: 'a semifinal', sf: 'a final' }[out.st], cai = { po: 'no play-off', r16: 'nas oitavas', qf: 'nas quartas', sf: 'na semifinal' }[out.st];
            if (f2 && (out.st === 'po' || out.st === 'r16') && !w.mgr && !l.mgr) continue;
            this.head(`${E.CUPS[k].ico} ${w.name} avança para ${fase} da ${CN}: eliminou ${oa(l)} ${l.name}${how}.`, w.mgr ? w.id : l.mgr ? l.id : null);
            if (l.mgr) { l.fans = clamp(l.fans - 4, 0, 100); this.news(`💔 ${l.name} caiu ${cai} da ${CN}.`, l.id); }
          }
        }
      }
    }
    E.cupAdvance(W);
    // depois da última rodada da fase de liga/grupos: quem passou direto, quem vai ao play-off e quem caiu
    if (d === (E.cupFmt2(W) ? 7 : 5)) for (const k of E.cupKeys(W)) {
      const cup = C[k], CN = E.CUPS[k].name, f2 = E.cupFmt2(W);
      for (const cid of Object.values(W.managers)) {
        if (!cup.teams.includes(cid)) continue;
        const c = W.clubs[cid];
        if (!f2) {
          const q = cup.qf.find(t => t.a === cid || t.b === cid);
          if (q) { const o = W.clubs[q.a === cid ? q.b : q.a]; this.head(`${E.CUPS[k].ico} ${c.name} nas quartas da ${CN}! Pega ${oa(o)} ${o.name} (ida ${q.b === cid ? 'em casa' : 'fora'}).`, cid); c.fans = clamp(c.fans + 6, 0, 100); }
          else { this.head(`${E.CUPS[k].ico} ${c.name} cai na fase de grupos da ${CN}.`, cid); c.fans = clamp(c.fans - 6, 0, 100); }
          continue;
        }
        const r16 = cup.r16.find(t => t.a === cid || t.b === cid), po = (cup.po || []).find(t => t.a === cid || t.b === cid);
        if (r16) { const o = W.clubs[r16.a === cid ? r16.b : r16.a]; this.head(`${E.CUPS[k].ico} ${c.name} nas oitavas da ${CN}! Pega ${oa(o)} ${o.name}.`, cid); c.fans = clamp(c.fans + 8, 0, 100); }
        else if (po) { const o = W.clubs[po.a === cid ? po.b : po.a]; this.head(`${E.CUPS[k].ico} ${c.name} vai ao play-off da ${CN} contra ${oa(o)} ${o.name} (ida ${po.b === cid ? 'em casa' : 'fora'}).`, cid); c.fans = clamp(c.fans + 2, 0, 100); }
        else if (k === 'lib' && cup.out[cid] === 'grupos' && C.sul && C.sul.po && C.sul.po.some(t => t.b === cid)) { this.head(`${E.CUPS[k].ico} ${c.name} é 3º no grupo da ${CN} e cai para o play-off da Sul-Americana.`, cid); }
        else { this.head(`${E.CUPS[k].ico} ${c.name} cai na ${cup.grp ? 'fase de grupos' : 'fase de liga'} da ${CN}.`, cid); c.fans = clamp(c.fans - 6, 0, 100); }
      }
    }
    E.afterCup(W);
    this.lastRes = { r: W.round - 1, res, cup: d };
    this.live = null;
    this.log(`🌍 Fim da ${contNight(W)} (${E.cupStage(W, null, d)}).`);
    this.phase = 'post';
    this.save(true);
    this.update();
    this.later(this.instant ? 1500 : 9000, () => this.openOffice());
  }
  // fim da noite de copa nacional
  endDomRound() {
    const W = this.W, D = W.dom, d = D.day, res = {};
    this.scoutTick(); this.pressRisk();
    if (!W.mgrInfo) W.mgrInfo = {};
    for (const lg of Object.keys(E.DOMS)) {
      const k = E.DOMS[lg].key, CN = E.DOMS[lg].name, ms = this.live[k] || [];
      res[k] = ms.map(M => [M.h, M.a, M.gh, M.ga]);
      for (const M of ms) {
        const H = W.clubs[M.h], A = W.clubs[M.a];
        if (!M.neutral) E.cupMoney(W, H);
        const out = E.domResult(W, M.g, M);
        for (const [c, gf, ga, o] of [[H, M.gh, M.ga, A], [A, M.ga, M.gh, H]]) if (c.mgr) this.news(`🏆 ${gf > ga ? '✅' : gf < ga ? '❌' : '➖'} ${CN}: ${c.name} ${gf > ga ? 'venceu' : gf < ga ? 'perdeu para' : 'empatou com'} ${oa(o)} ${o.name} (${M.gh} x ${M.ga}).`, c.id);
        if (!out) continue;
        const w = W.clubs[out.win], l = W.clubs[out.lose], how = out.pen ? ` nos pênaltis (${Math.max(...out.pen)} a ${Math.min(...out.pen)})` : out.two ? ` no agregado (${Math.max(...out.agg)} a ${Math.min(...out.agg)})` : '';
        if (out.st === 4) {
          this.head(`🏆 ${w.name.toUpperCase()} É ${camp(w)} DA ${CN.toUpperCase()}! Venceu ${oa(l)} ${l.name} na final ${E.DOMS[lg].venue}${how}.`);
          w.fans = clamp(w.fans + 10, 0, 100); w.board = clamp(w.board + 8, 0, 100);
          if (w.mgr) { const info = W.mgrInfo[w.mgr] || (W.mgrInfo[w.mgr] = { name: w.mgrName, since: W.season }); (info.titles = info.titles || []).push({ s: W.season, t: `🏆 ${CN}`, cl: w.id, k: E.DOMS[lg].key }); this.toast(w.mgr, `🏆 CAMPEÃO DA ${CN.toUpperCase()}!`); }
        } else if (w.mgr || l.mgr) {
          this.news(`🏆 ${CN}: ${w.name} ${['avança para as oitavas', 'está nas quartas', 'está na semifinal', 'está na final'][out.st]}${how}; ${oa(l)} ${l.name} está fora.`, w.mgr ? w.id : l.id);
          if (l.mgr) l.fans = clamp(l.fans - 3, 0, 100);
        }
      }
    }
    E.domAdvance(W);
    E.afterCup(W);
    this.lastRes = { r: W.round - 1, res, dom: d };
    this.live = null;
    this.log(`🏆 Fim da noite de copa (${E.DSTAGE[d]}).`);
    this.phase = 'post';
    this.save(true);
    this.update();
    this.later(this.instant ? 1500 : 9000, () => this.openOffice());
  }
  // manchete que abre a noite extra (meio de semana da Championship, FA Cup, Mundiais)
  xHead() {
    const W = this.W, k = this.xk, st = E.xStage(W, k), ico = E.XN_ICO[k], nm = c => W.clubs[c].name;
    if (k === 'mid') this.head(W.mid.day < E.CH_MID.length ? `${ico} CHAMPIONSHIP NO MEIO DE SEMANA: ${st}.` : `${ico} PLAY-OFF DA CHAMPIONSHIP: ${st.replace('Play-off · ', '')} — vale uma vaga na Premier League!`);
    else if (k === 'fa') this.head(`🏆 FA CUP, O TORNEIO MAIS ANTIGO DO MUNDO: ${st}${W.faPool.day === 5 ? ` — ${nm(this.cupGames[0].h)} x ${nm(this.cupGames[0].a)} em Wembley!` : '.'}`);
    else if (k === 'ic') {
      const I = W.ic; this.icNews();
      const g = this.cupGames[0];
      this.head(`🌍 COPA INTERCONTINENTAL DA FIFA: ${st} — ${nm(g.h)} x ${nm(g.a)}${I.day === 2 ? '. Vale o título de melhor clube do mundo!' : '.'}`);
    } else if (k === 'cwc') this.head(`🌐 MUNDIAL DE CLUBES DA FIFA (32 clubes): ${st}${W.cwc.day === 6 ? ` — ${nm(this.cupGames[0].h)} x ${nm(this.cupGames[0].a)}!` : '.'}`);
  }
  // Copa Intercontinental: campeões dos continentes e a fase entre convidados (uma vez por temporada)
  icNews() {
    const W = this.W, I = W.ic, nm = c => W.clubs[c].name;
    if (!I || I.newsDone || !I.pre) return; I.newsDone = 1;
    const cn = Object.entries(I.conf).filter(([, id]) => id && W.clubs[id]).map(([cf, id]) => `${nm(id)} (${E.WD_CONT[cf]})`);
    if (cn.length) this.head(`🌍 Campeões continentais da temporada: ${cn.join(', ')}.`);
    for (const g of I.pre || []) this.head(`🌍 Copa Intercontinental: ${nm(g.h)} ${g.gh} x ${g.ga} ${nm(g.a)}${g.pen ? ` (${Math.max(...g.pen)} a ${Math.min(...g.pen)} nos pênaltis)` : ''} — ${nm(g.win)} avança.`);
  }
  // fim da noite extra: resultados, mata-mata, títulos
  endXRound() {
    const W = this.W, k = this.xk, d = k === 'mid' ? W.mid.day : k === 'fa' ? W.faPool.day : k === 'ic' ? W.ic.day : W.cwc.day, st = E.xStage(W, k), res = {};
    this.scoutTick(); this.pressRisk();
    if (!W.mgrInfo) W.mgrInfo = {};
    const CN = E.xName(W, k), ico = E.XN_ICO[k];
    if (k === 'ic') this.icNews();
    for (const [lk, ms] of Object.entries(this.live)) {
      res[lk] = ms.map(M => [M.h, M.a, M.gh, M.ga]);
      for (const M of ms) {
        const H = W.clubs[M.h], A = W.clubs[M.a], g = M.g;
        if (k === 'mid' && !g.tie) { E.roundMoney(W, H, true); E.roundMoney(W, A, false); }
        else if (!M.neutral) E.cupMoney(W, H);
        const out = E.xResult(W, k, g, M);
        for (const [c, gf, ga, o] of [[H, M.gh, M.ga, A], [A, M.ga, M.gh, H]]) {
          if (!g.tie && k !== 'mid') c.fans = clamp(c.fans + (gf > ga ? 2 : gf < ga ? -1 : 0), 0, 100);
          if (c.mgr) this.news(`${ico} ${gf > ga ? '✅' : gf < ga ? '❌' : '➖'} ${CN}: ${c.name} ${gf > ga ? 'venceu' : gf < ga ? 'perdeu para' : 'empatou com'} ${oa(o)} ${o.name} (${M.gh} x ${M.ga}).`, c.id);
        }
        if (!out) continue;
        const w = W.clubs[out.win], l = W.clubs[out.lose], how = out.pen ? ` nos pênaltis (${Math.max(...out.pen)} a ${Math.min(...out.pen)})` : out.two ? ` no agregado (${Math.max(...out.agg)} a ${Math.min(...out.agg)})` : '';
        const isFinal = (k === 'mid' && out.st === 'f') || (k === 'fa' && out.st === 5) || out.final;
        if (isFinal) {
          if (k === 'mid') { this.head(`⬆️ ${w.name.toUpperCase()} VOLTA À PREMIER LEAGUE! Venceu ${oa(l)} ${l.name} na final do play-off em Wembley${how}.`); w.fans = clamp(w.fans + 15, 0, 100); w.board = clamp(w.board + 10, 0, 100); }
          else { this.head(`${ico} ${w.name.toUpperCase()} É ${camp(w)} ${k === 'fa' ? 'DA FA CUP' : k === 'ic' ? 'DA COPA INTERCONTINENTAL' : 'DO MUNDIAL DE CLUBES'}! Venceu ${oa(l)} ${l.name} na final${how}.${k === 'ic' || k === 'cwc' ? ' É o melhor clube do mundo!' : ''}`); w.fans = clamp(w.fans + (k === 'fa' ? 10 : 18), 0, 100); w.board = clamp(w.board + (k === 'fa' ? 8 : 14), 0, 100); }
          if (w.mgr) { const info = W.mgrInfo[w.mgr] || (W.mgrInfo[w.mgr] = { name: w.mgrName, since: W.season }); (info.titles = info.titles || []).push({ s: k === 'cwc' ? W.season - 1 : W.season, t: k === 'mid' ? '⬆️ Acesso à Premier League (play-off)' : `${ico} ${CN}`, cl: w.id, minor: k === 'mid' ? 1 : 0, k }); this.toast(w.mgr, k === 'mid' ? '⬆️ ACESSO! Vocês estão na Premier League!' : `${ico} CAMPEÃO ${k === 'fa' ? 'DA FA CUP' : k === 'ic' ? 'DA COPA INTERCONTINENTAL' : 'DO MUNDIAL'}!`); }
          if (l.mgr) { l.fans = clamp(l.fans - 4, 0, 100); this.news(`💔 ${l.name} perdeu a final ${k === 'mid' ? 'do play-off' : 'da ' + CN}.`, l.id); }
        } else {
          const nx = k === 'fa' ? ['a 4ª fase', 'as oitavas', 'as quartas', 'a semifinal em Wembley', 'a final'][out.st] : k === 'mid' ? 'a final do play-off em Wembley' : k === 'ic' ? (out.st === 0 ? 'a Copa Challenger' : 'a final') : ['', '', '', 'as quartas', 'a semifinal', 'a final'][out.st];
          if (w.mgr || l.mgr || k === 'ic' || (k === 'cwc' && out.st >= 4) || (k === 'fa' && out.st >= 3)) this.head(`${ico} ${CN}: ${w.name} vai para ${nx}${how}; ${oa(l)} ${l.name} está fora.`, w.mgr ? w.id : l.mgr ? l.id : null);
          if (l.mgr) l.fans = clamp(l.fans - 3, 0, 100);
        }
      }
    }
    E.xAdvance(W, k);
    // Mundial de Clubes: depois dos grupos, quem passou
    if (k === 'cwc' && d === 2) for (const cid of Object.values(W.managers)) {
      const C = W.cwc; if (!C.teams.includes(cid)) continue;
      const c = W.clubs[cid], t = C.ko[3].find(x => x.a === cid || x.b === cid);
      if (t) { const o = W.clubs[t.a === cid ? t.b : t.a]; this.head(`🌐 ${c.name} nas oitavas do Mundial de Clubes! Pega ${oa(o)} ${o.name}.`, cid); c.fans = clamp(c.fans + 6, 0, 100); }
      else { this.head(`🌐 ${c.name} cai na fase de grupos do Mundial de Clubes.`, cid); c.fans = clamp(c.fans - 6, 0, 100); }
    }
    E.afterCup(W);
    this.lastRes = { r: W.round - 1, res, x: k, stage: st, name: CN };
    this.live = null;
    this.log(`${ico} Fim: ${CN} (${st}).`);
    this.phase = 'post';
    this.save(true);
    this.update();
    this.later(this.instant ? 1500 : 9000, () => this.openOffice());
  }
  // quem falou grosso na coletiva e perdeu paga com a torcida
  pressRisk() {
    for (const M of this.all()) for (const [cid, gf, ga] of [[M.h, M.gh, M.ga], [M.a, M.ga, M.gh]]) {
      const c = this.W.clubs[cid]; if (!c.prisk) continue;
      if (gf < ga && c.mgr) { c.fans = clamp(c.fans - c.prisk, 0, 100); this.head(`📰 Falou demais? ${c.name} perde depois da coletiva e a torcida cobra ${c.mgrName}.`, cid); }
      else if (gf > ga && c.mgr) c.fans = clamp(c.fans + 2, 0, 100);
      c.prisk = 0; c.press = null;
    }
  }
  // carreira do técnico: retrospecto geral e campanha por competição (jogos, gols, artilheiros) de cada temporada
  mgrRec() {
    const W = this.W; if (!W.mgrInfo) W.mgrInfo = {};
    for (const M of this.all()) for (const side of ['h', 'a']) {
      const cid = M[side], c = W.clubs[cid]; if (!c || !c.mgr) continue;
      { const fm = c.fam || (c.fam = {}), fo = c.tactic.form; fm[fo] = Math.min(20, (fm[fo] == null ? 6 : fm[fo]) + 1); } // entrosamento: mais um jogo nesse desenho
      const info = W.mgrInfo[c.mgr] || (W.mgrInfo[c.mgr] = { name: c.mgrName, since: W.season });
      const gf = side === 'h' ? M.gh : M.ga, ga = side === 'h' ? M.ga : M.gh, opp = side === 'h' ? M.a : M.h, r = gf > ga ? 'w' : gf < ga ? 'l' : 'd';
      const R0 = info.rec = info.rec || { j: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }; R0.j++; R0[r]++; R0.gf += gf; R0.ga += ga;
      if (gf - ga > 0 && (!info.best || gf - ga > info.best.gf - info.best.ga || (gf - ga === info.best.gf - info.best.ga && gf > info.best.gf))) info.best = { gf, ga, opp, cl: cid, s: W.season, k: M.lg };
      for (const id of new Set([...(side === 'h' ? M.hx : M.ax), ...M.sub])) { const q = W.players[id]; if (q && q.cl === cid && M.rt && M.rt[id] != null) { (q.rh = q.rh || []).push(Math.round(Math.min(10, M.rt[id]) * 10) / 10); if (q.rh.length > 20) q.rh.shift(); } }
      info.camp = info.camp || {};
      const key = W.season + ':' + M.lg, C = info.camp[key] || (info.camp[key] = { s: W.season, k: M.lg, cl: cid, j: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, res: [], sc: {} });
      C.j++; C[r]++; C.gf += gf; C.ga += ga; C.cl = cid;
      C.res.push([opp, gf, ga, M.stage || (M.cup ? '' : 'R' + (W.round + 1)), side === 'h' ? 1 : 0, M.pk && M.pk.sc ? (side === 'h' ? M.pk.sc.join('-') : M.pk.sc.slice().reverse().join('-')) : '']);
      if (C.res.length > 50) C.res.shift();
      for (const e of M.ev) if (e.t === 'gol' && e.s === side && W.players[e.p]) { const n = W.players[e.p].n; C.sc[n] = (C.sc[n] || 0) + 1; }
      for (const e of M.ev) if (e.t === 'gol' && e.s === side) { const g = info.gt || (info.gt = {}), k = e.ogl ? 'contra' : (e.tp || 'outro'); g[k] = (g[k] || 0) + 1; } /* v184: tipos de gol da carreira */
      const ks = Object.keys(info.camp); if (ks.length > 80) { const keep = new Set((info.titles || []).map(t => t.s + ':' + t.k)); for (const k of ks.slice(0, ks.length - 80)) if (!keep.has(k)) delete info.camp[k]; }
    }
  }
  endRound() {
    this.mgrRec();
    if (this.kind === 'dom') return this.endDomRound();
    if (this.kind === 'x') return this.endXRound();
    if (this.kind === 'cup') return this.endCupRound();
    this.scoutTick(); this.pressRisk();
    const W = this.W, r = W.round, LGN = { pl: 'Premier League', sa: 'Serie A', de: 'Bundesliga', es: 'LaLiga', fr: 'Ligue 1', pt: 'Liga Portugal', nl: 'Eredivisie', tr: 'Süper Lig', br: 'Brasileirão', ar: 'Liga Argentina', bb: 'Série B', ch: 'Championship' };
    const res = {}, mine = {};
    for (const [lg, ms] of Object.entries(this.live)) {
      res[lg] = ms.map(M => [M.h, M.a, M.gh, M.ga]);
      W.results[lg][r] = ms.map(M => [M.gh, M.ga, M.ev.filter(e => e.t === 'gol').map(e => [e.m, e.s, e.p])]);
      for (const M of ms) {
        E.roundMoney(W, W.clubs[M.h], true);
        E.roundMoney(W, W.clubs[M.a], false);
        for (const side of ['h', 'a']) mine[side === 'h' ? M.h : M.a] = { M, side };
      }
    }
    const pos = {};
    for (const lg of Object.keys(LEAGUES)) E.standings(W, lg).forEach((c, k) => { pos[c.id] = k + 1; });
    // satisfação de todo mundo
    for (const [cid, { M, side }] of Object.entries(mine)) E.moodRound(W, W.clubs[cid], side === 'h' ? M.gh : M.ga, side === 'h' ? M.ga : M.gh, pos[cid]);
    // jornal: manchetes dos clubes dos crias + a rodada
    for (const lg of Object.keys(LEAGUES)) {
      const tab = E.standings(W, lg), lead = tab[0];
      if (this.posBefore && this.posBefore[lead.id] !== 1 && r >= 2) this.head(`📰 ${lead.name.toUpperCase()} ASSUME A PONTA! Novo líder ${LGD[lg]} com ${lead.st.Pts} pontos.`);
      const big = this.live[lg].slice().sort((a, b) => Math.abs(b.gh - b.ga) - Math.abs(a.gh - a.ga))[0];
      if (big && Math.abs(big.gh - big.ga) >= 4) { const w = big.gh > big.ga ? W.clubs[big.h] : W.clubs[big.a], l = big.gh > big.ga ? W.clubs[big.a] : W.clubs[big.h]; this.head(`📰 PASSEIO! ${w.name} atropela ${oa(l)} ${l.name}: ${Math.max(big.gh, big.ga)} a ${Math.min(big.gh, big.ga)}.`); }
    }
    for (const [pid, cid] of Object.entries(W.managers)) {
      const c = W.clubs[cid], x = mine[cid]; if (!x) continue;
      const { M, side } = x, gf = side === 'h' ? M.gh : M.ga, ga = side === 'h' ? M.ga : M.gh, o = W.clubs[side === 'h' ? M.a : M.h];
      this.news(`${gf > ga ? '✅' : gf < ga ? '❌' : '➖'} ${c.name} ${gf > ga ? 'venceu' : gf < ga ? 'perdeu para' : 'empatou com'} ${o.name}: ${M.gh} x ${M.ga}.`, cid);
      const f = c.st.form.join('');
      if (gf - ga >= 3) this.head(`📰 SHOW ${do_(c).toUpperCase()} ${c.short}! ${c.name} passa por cima ${do_(o)} ${o.name} (${gf} a ${ga}).`, cid);
      else if (ga - gf >= 3) this.head(`📰 VEXAME! ${c.name} leva ${ga} ${do_(o)} ${o.name} e a torcida protesta.`, cid);
      else if (f.endsWith('VVV') && !f.endsWith('VVVV')) this.head(`📰 EMBALADO: ${c.name} chega à 3ª vitória seguida e ${c.mgrName} vira o queridinho da torcida.`, cid);
      else if (f.endsWith('DDD')) this.head(`📰 CRISE! Terceira derrota seguida ${do_(c)} ${c.name}. ${c.mgrName} balança no cargo?`, cid);
      const hat = {}; M.ev.forEach(e => { if (e.t === 'gol') hat[e.p] = (hat[e.p] || 0) + 1; });
      for (const [p, n] of Object.entries(hat)) if (n >= 3 && W.players[p] && W.players[p].cl === cid) this.head(`📰 HAT-TRICK! ${W.players[p].n} faz ${n} e leva a bola para casa.`, cid);
      // virada e gol no fim: as manchetes que todo mundo comenta
      { let a2 = 0, b2 = 0, down = 0; for (const e of M.ev) if (e.t === 'gol') { if (e.s === side) a2++; else b2++; if (a2 < b2) down = Math.max(down, b2 - a2); }
        if (down && gf > ga) this.head(`📰 VIRADA! ${c.name} sai atrás${down > 1 ? ` por ${down} gols` : ''} e vence ${do_(o)} ${o.name} por ${gf} a ${ga}.`, cid);
        const lastG = M.ev.filter(e => e.t === 'gol').pop();
        if (lastG && lastG.m >= 88 && lastG.s === side && gf - ga <= 1 && gf >= ga && W.players[lastG.p]) this.head(`📰 NO APAGAR DAS LUZES! ${W.players[lastG.p].n} marca aos ${lastG.m}' e ${gf > ga ? 'dá a vitória' : 'salva o empate'} ${do_(c)} ${c.name}.`, cid); }
      if (M.motm && W.players[M.motm] && W.players[M.motm].cl === cid) this.news(`⭐ ${W.players[M.motm].n} foi o craque do jogo contra ${oa(o)} ${o.name} (nota ${Math.round(Math.min(10, M.rt[M.motm]) * 10) / 10}).`, cid);
      // resumo da rodada para o técnico
      const xi = new Set([...(side === 'h' ? M.hx : M.ax), ...M.sub.filter(id => W.players[id] && W.players[id].cl === cid)]);
      const best = [...xi].filter(id => M.rt[id] != null).sort((a, b) => M.rt[b] - M.rt[a]).slice(0, 3).map(id => [W.players[id].n, Math.round(Math.min(10, M.rt[id]) * 10) / 10]);
      c.sum = { r: r + 1, gf, ga, opp: o.id, home: side === 'h', pos: pos[cid], prev: this.posBefore ? this.posBefore[cid] : pos[cid], net: c.fin.last ? c.fin.last.net : 0, pub: c.fin.last ? c.fin.last.pub : 0, best, board: Math.round(c.board), fans: Math.round(c.fans) };
    }
    E.afterRound(W);
    { const cu = E.callUps(W); if (cu.length) { // janela de seleções
      this.news('🌍 Data FIFA: os principais jogadores de cada país foram convocados e desfalcam as equipes na próxima rodada.');
      for (const cid of Object.values(W.managers)) { const c = W.clubs[cid]; const ns = c ? c.squad.map(id => W.players[id]).filter(p => p && p.cv).sort((a, b) => b.ovr - a.ovr).slice(0, 4).map(p => p.n) : []; if (ns.length) this.news(`🌍 Convocados do ${c.name}: ${ns.join(', ')}${c.squad.filter(id => W.players[id] && W.players[id].cv).length > ns.length ? ' e outros' : ''}.`, cid); } } }
    // quem não joga reclama (só nos clubes dos crias): 1ª vez fica chateado, 2ª vez quer sair
    for (const cid of Object.values(W.managers)) {
      const c = W.clubs[cid];
      const top = c.squad.map(id => W.players[id]).sort((a, b) => b.ovr - a.ovr);
      top.slice(0, 14).forEach(p => {
        if (p.idle >= 4 && p.age >= 20 && !p.inj && !p.loan && (!p.cmpl || r - p.cmpl >= 5) && R() < 0.5) {
          p.cmpl = r; p.mor = Math.max(10, p.mor - 12); p.nc = (p.nc || 0) + 1;
          if (p.nc >= 2 && !p.wo) { p.wo = true; this.head(`📰 ${p.n.toUpperCase()} QUER SAIR! Sem espaço, o jogador ${do_(c)} ${c.name} pede para ser negociado.`, cid); }
          else this.head(`😤 ${p.n} desabafa: "Eu preciso jogar, não vim aqui para ficar no banco."`, cid);
        }
      });
      for (const p of top) if (p.wo && p.mor >= 78) { p.wo = false; p.nc = 0; this.news(`🙂 ${p.n} está feliz de novo e não pensa mais em sair.`, cid); }
    }
    this.lastRes = { r, res };
    this.live = null;
    W.round++;
    this.jobsTick(); // v168: clubes maiores de olho no técnico
    this.faTick(); // v174: jogadores sem contrato
    if (E.windowOpen(W.round)) { this.offersTick(); this.aiMarket(); }
    else W.offers = W.offers.filter(o => W.round - o.r < 2 && W.players[o.pid] && W.players[o.pid].cl === o.to); // fora da janela: as que sobraram ainda valem até vencer
    for (const c of Object.values(W.clubs)) if (c.cash < -20e6 && c.mgr) this.news(`⚠️ ${c.name} está no vermelho (${money(c.cash)}). Venda jogadores ou corte salários.`, c.id);
    // diretoria sem paciência no meio da temporada
    for (const [pid, cid] of Object.entries(W.managers)) {
      const c = W.clubs[cid];
      if (c.board <= 5 && W.round >= 12 && W.round < ROUNDS) this.fire(pid, `a diretoria perdeu a paciência (satisfação ${Math.round(c.board)}%)`);
      else if (c.board < 25 && W.round >= 6 && R() < 0.3) this.head(`📰 Diretoria ${do_(c)} ${c.name} perde a paciência com ${c.mgrName}: "Precisamos de resultados".`, cid);
      else if (c.fans > 85 && R() < 0.25) this.head(`📰 Torcida ${do_(c)} ${c.name} canta o nome de ${c.mgrName} no estádio!`, cid);
    }
    let msg = `🏁 Fim da rodada ${r + 1}.`;
    if (W.round >= ROUNDS) msg = this.seasonEnd();
    this.log(msg);
    this.phase = 'post';
    this.save(true);
    this.update();
    this.later(this.instant && W.round > 0 && W.round < ROUNDS ? 1500 : 9000, () => this.openOffice()); // v240: rodada pulada não segura a tela de resultado (na virada de temporada, sim)
  }
  // virada de temporada: prêmios, metas da diretoria, troféus na galeria, demissões
  seasonEnd() {
    const W = this.W, s = E.newSeason(W), LGN = { pl: 'Premier League', sa: 'Serie A', de: 'Bundesliga', es: 'LaLiga', fr: 'Ligue 1', pt: 'Liga Portugal', nl: 'Eredivisie', tr: 'Süper Lig', br: 'Brasileirão', ar: 'Liga Argentina', bb: 'Série B', ch: 'Championship' };
    if (!W.mgrInfo) W.mgrInfo = {};
    for (const lg of Object.keys(LEAGUES)) {
      const a = s.lgs[lg].awards, cn = x => (x && W.clubs[x.cl] ? W.clubs[x.cl].short : '');
      if (a) this.head(`🏅 Prêmios ${LGD[lg]} ${s.season}/${String(s.season + 1).slice(2)}: craque ${a.craque ? `${a.craque.n} (${cn(a.craque)})` : '–'} · artilheiro ${a.art ? `${a.art.n} (${a.art.v} gols)` : '–'} · revelação ${a.rev ? `${a.rev.n} (${cn(a.rev)})` : '–'}.`);
    }
    if (s.aw && s.aw.year) {
      const y = s.aw.year, cn = x => (x && W.clubs[x.cl] ? W.clubs[x.cl].name : '');
      if (y.podium[0]) this.head(`🏅 MELHOR JOGADOR DO ANO: ${y.podium[0].n} (${cn(y.podium[0])}), com ${y.podium[0].g} gols e ${y.podium[0].a} assistências em ${y.podium[0].j} jogos.${y.podium[1] ? ` No pódio: ${y.podium[1].n} e ${y.podium[2] ? y.podium[2].n : '–'}.` : ''}`);
      if (y.top) this.head(`⚽ Artilheiro do ano: ${y.top.n} (${cn(y.top)}), ${y.top.v} gols somando todas as competições.`);
    }
    for (const [pid, cid] of Object.entries(W.managers)) {
      const c = W.clubs[cid], g = s.goals[cid], info = W.mgrInfo[pid] || (W.mgrInfo[pid] = { name: c.mgrName, since: s.season });
      info.name = c.mgrName || info.name;
      info.titles = info.titles || []; info.hist = info.hist || [];
      info.hist.unshift({ s: s.season, cl: cid, pos: g.pos, met: g.met });
      const lg = c.lg, a = s.lgs[lg].awards || {};
      if (s.lgs[lg].champ === cid) { info.titles.push({ s: s.season, t: `🏆 ${LGN[lg]}`, cl: cid, k: lg }); this.toast(pid, `🏆 CAMPEÃO! ${c.name} é campeão ${LGD[lg]}!`); }
      for (const [k, lab] of [['craque', '⭐ Craque da liga'], ['art', '⚽ Artilheiro'], ['rev', '🌱 Revelação']]) if (a[k] && a[k].cl === cid) info.titles.push({ s: s.season, t: `${lab}: ${a[k].n}`, cl: cid, minor: 1 });
      // prêmios novos: copas, assistências, seleções e do ano (jogadores do seu clube)
      if (s.aw) {
        const mine = [];
        for (const [k, x] of Object.entries(s.aw.comps)) {
          const nm = AWN(k);
          if (k !== lg || x.kind === 'cup') { if (x.best && x.best.cl === cid) mine.push(`⭐ Craque · ${nm}: ${x.best.n}`); if (x.top && x.top.cl === cid) mine.push(`⚽ Artilheiro · ${nm}: ${x.top.n}`); }
          if (x.ast && x.ast.cl === cid) mine.push(`🅰️ Garçom · ${nm}: ${x.ast.n}`);
          const n = x.xi.filter(y => y.cl === cid).length; if (n) mine.push(`📋 ${n} na seleção · ${nm}`);
        }
        const y = s.aw.year;
        if (y) { y.podium.forEach((r, i) => { if (r.cl === cid) { mine.unshift(`${['🏅 Melhor jogador do ano', '🥈 2º melhor do ano', '🥉 3º melhor do ano'][i]}: ${r.n}`); if (!i) this.toast(pid, `🏅 ${r.n}, do seu ${c.name}, é o MELHOR JOGADOR DO ANO!`); } }); if (y.top && y.top.cl === cid) mine.push(`⚽ Artilheiro do ano: ${y.top.n}`); const n = y.xi.filter(z => z.cl === cid).length; if (n) mine.push(`📋 ${n} na seleção do ano`); }
        for (const t of mine.slice(0, 12)) info.titles.push({ s: s.season, t, cl: cid, minor: 1 });
        if (mine.length) this.news(`🏅 Prêmios da temporada para o ${c.name}: ${mine.slice(0, 6).join(' · ')}${mine.length > 6 ? ` e mais ${mine.length - 6}` : ''}.`, cid);
      }
      if (g.met) { info.titles.push({ s: s.season, t: `🎯 Meta cumprida (${g.goal})`, cl: cid, minor: 1 }); this.head(`🎯 META CUMPRIDA! ${c.name} terminou em ${g.pos}º (${g.goal.toLowerCase()}) e a diretoria pagou bônus de ${money(g.bonus)}.`, cid); }
      if (!g.met && (g.pos - g.gpos >= 5 || c.board < 25)) this.fire(pid, `a meta era "${g.goal.toLowerCase()}" e o time terminou em ${g.pos}º`);
      else if (!g.met) this.head(`😬 Meta não cumprida: ${c.name} terminou em ${g.pos}º (a meta era ${g.goal.toLowerCase()}). A diretoria dá mais uma chance.`, cid);
    }
    // sobe e desce
    if (s.down && s.up) {
      const nm = ids => ids.map(id => W.clubs[id].name).join(', ').replace(/, ([^,]*)$/, ' e $1');
      this.head(`⬇️ REBAIXADOS: ${nm(s.down)} caem para a Série B. ⬆️ ${nm(s.up)} sobem para a Série A!`);
      for (const [pid, cid] of Object.entries(W.managers)) {
        const c = W.clubs[cid];
        if (s.down.includes(cid)) { this.toast(pid, `⬇️ ${c.name} foi rebaixado para a Série B.`); c.fans = clamp(c.fans - 15, 0, 100); }
        if (s.up.includes(cid)) { this.toast(pid, `⬆️ ACESSO! ${c.name} está de volta à Série A!`); c.fans = clamp(c.fans + 15, 0, 100); (W.mgrInfo[pid].titles = W.mgrInfo[pid].titles || []).push({ s: s.season, t: '⬆️ Acesso à Série A', cl: cid, minor: 1 }); }
      }
    }
    if (s.downE && s.upE) {
      const nm = ids => ids.map(id => W.clubs[id].name).join(', ').replace(/, ([^,]*)$/, ' e $1');
      this.head(`⬇️ PREMIER LEAGUE: ${nm(s.downE)} caem para a Championship. ⬆️ ${nm(s.upE)} sobem (${W.clubs[s.poWin] ? W.clubs[s.poWin].name + ' pelo play-off' : 'o 3º pelo play-off'})!`);
      for (const [pid, cid] of Object.entries(W.managers)) {
        const c = W.clubs[cid];
        if (s.downE.includes(cid)) { this.toast(pid, `⬇️ ${c.name} foi rebaixado para a Championship.`); c.fans = clamp(c.fans - 15, 0, 100); }
        if (s.upE.includes(cid) && cid !== s.poWin) { this.toast(pid, `⬆️ ACESSO! ${c.name} está na Premier League!`); c.fans = clamp(c.fans + 15, 0, 100); (W.mgrInfo[pid].titles = W.mgrInfo[pid].titles || []).push({ s: s.season, t: '⬆️ Acesso à Premier League', cl: cid, minor: 1 }); }
      }
    }
    if (W.cwc && W.cwc.season === W.season) this.head(`🌐 VEM AÍ O MUNDIAL DE CLUBES! 32 clubes de todos os continentes na pré-temporada ${W.season}/${String(W.season + 1).slice(2)}: ${W.cwc.teams.filter(id => W.clubs[id].mgr).map(id => W.clubs[id].name).join(', ') || 'nenhum cria classificado desta vez'}.`);
    for (const [pid, c0, d] of s.free) { const p = W.players[pid], c = W.clubs[c0]; if (p) this.head(`📝 ${p.n} saiu de graça ${do_(c)} ${c.name}: o contrato acabou e ele assinou com ${oa(W.clubs[d])} ${W.clubs[d].name}.`, c0); }
    for (const [pid, c0] of s.back) { const c = W.clubs[c0]; if (c.mgr && W.players[pid]) this.news(`↩️ ${W.players[pid].n} voltou do empréstimo (geral ${Math.round(W.players[pid].ovr)}).`, c0); }
    for (const c of Object.values(W.clubs)) if (!c.mgr && c.squad.length < 18) { E.aiFill(W, c); E.autoLineup(W, c); }
    for (const c of Object.values(W.clubs)) if (c.mgr && c.squad.length < 18) { E.aiFill(W, c); E.fixLineup(W, c); this.news(`🧩 A diretoria ${do_(c)} ${c.name} trouxe reforços baratos para completar o elenco.`, c.id); }
    for (const c of Object.values(W.clubs)) if (c.mgr) this.news(`🎯 Meta da diretoria para ${W.season}/${String(W.season + 1).slice(2)}: ${c.goal.t.toLowerCase()}.`, c.id);
    return `🏆 Fim da temporada! Campeões: ${Object.keys(s.lgs).map(lg => `${s.lgs[lg].champName} (${LGN[lg] || lg})`).join(', ')}. Nova temporada ${W.season}/${String(W.season + 1).slice(2)} já começa.`;
  }
  fire(pid, why) {
    const W = this.W, cid = W.managers[pid]; if (!cid) return;
    const c = W.clubs[cid], nm = c.mgrName || 'O técnico';
    delete W.managers[pid]; c.mgr = null; c.mgrName = null; c.board = 50; this.ready.delete(pid);
    // o computador assume: completa o elenco (o técnico demitido podia deixar o time com 11) e escala
    E.aiFill(W, c); c.formSet = 0; E.autoLineup(W, c);
    W.fired = W.fired || {}; W.fired[pid] = { rep: c.rep, until: W.season + 1 };
    if (W.mgrInfo && W.mgrInfo[pid]) (W.mgrInfo[pid].hist = W.mgrInfo[pid].hist || []).unshift({ s: W.season, cl: cid, fired: 1 });
    this.head(`📰 DEMITIDO! ${nm} não é mais técnico ${do_(c)} ${c.name}: ${why}.`);
    this.toast(pid, `🚪 Você foi demitido ${do_(c)} ${c.name}. Escolha outro clube (só os menores te aceitam por enquanto).`);
    this.log(`🚪 ${nm} foi demitido ${do_(c)} ${c.name}.`);
  }

  // v168: ofertas de emprego para o técnico que vai bem (diretoria satisfeita): clubes maiores sem técnico, no máximo 5 por vez, valem 4 rodadas
  jobsTick() {
    const W = this.W; W.jobs = W.jobs || {};
    for (const [pid, cid] of Object.entries(W.managers)) {
      const c = W.clubs[cid]; if (!c) continue;
      const L = (W.jobs[pid] || []).filter(o => W.round - o.r < 4 && W.clubs[o.cl] && !W.clubs[o.cl].mgr); W.jobs[pid] = L;
      if (L.length >= 5 || W.round < 3) continue;
      const good = c.board >= 68 ? (c.board - 60) / 40 : 0; if (good <= 0 || R() > 0.16 * good) continue;
      const cand = Object.values(W.clubs).filter(x => x.id !== cid && !x.mgr && !E.GUEST[x.lg] && x.rep >= c.rep + 2 && x.rep <= c.rep + 8 + good * 10 && !L.some(o => o.cl === x.id));
      if (!cand.length) continue;
      const x = cand[Math.floor(R() * cand.length)]; L.push({ cl: x.id, r: W.round });
      this.toast(pid, `📨 ${oa(x) === 'o' ? 'O' : 'A'} ${x.name} quer você como técnico! Veja em Clube → Propostas de emprego (vale 4 rodadas).`);
      this.news(`📨 Proposta de emprego: ${x.name} (${(LEAGUES[x.lg] && LEAGUES[x.lg].name) || x.lg}) quer ${c.mgrName || 'o técnico'}.`, cid);
    }
  }
  // propostas: as antigas vencem; o computador faz ofertas pelos jogadores dos crias (mais no último dia e por quem quer sair)
  offersTick() {
    const W = this.W, last = E.lastDay(W.round);
    W.offers = W.offers.filter(o => W.round - o.r < 2 && W.players[o.pid] && W.players[o.pid].cl === o.to);
    for (const cid of Object.values(W.managers)) {
      const c = W.clubs[cid];
      const wo = c.squad.map(id => W.players[id]).filter(p => p.wo || p.list);
      for (let k = 0; k < (last ? 2 : 1); k++) {
        if (R() > (last ? 0.75 : 0.35) && !(wo.length && R() < 0.5)) continue;
        const cands = (wo.length && R() < 0.6 ? wo : c.squad.map(id => W.players[id]).filter(p => p.ovr >= 68)).sort(() => R() - 0.5);
        const p = cands[0]; if (!p || W.offers.some(o => o.pid === p.id && o.ai)) continue;
        const buyers = Object.values(W.clubs).filter(b => !b.mgr && b.id !== cid && b.rep >= c.rep - 12 && b.cash > E.valueOf(p) * 1.2);
        const fee = Math.round(E.valueOf(p) * (0.95 + R() * 0.45) * (last ? 1.1 : 1) / 50000) * 50000;
        const rich = buyers.filter(x => x.cash >= fee), b = rich[Math.floor(R() * rich.length)]; if (!b) continue; // só oferece quem tem o dinheiro
        W.offers.push({ id: 'o' + (this.offerSeq++) + '_' + W.round, r: W.round, from: b.id, to: cid, pid: p.id, fee, ai: true });
        this.news(`📨 ${b.name} ofereceu ${money(fee)} por ${p.n}.`, cid);
      }
    }
  }
  // o mercado anda sozinho entre os clubes do computador (no último dia da janela, bem mais agitado)
  // v174: mercado do computador de verdade — cada clube olha o próprio elenco e compra pela posição que falta ou está fraca;
  // clube no vermelho vende o mais valorizado; grandes emprestam jovens para os menores; jogador sem contrato assina durante a temporada
  aiNeeds(c) {
    const W = this.W, G = { GOL: ['GOL'], ZAG: ['ZAG'], LAT: ['LD', 'LE'], MEI: ['VOL', 'MC', 'MEI', 'MD', 'ME'], ATA: ['PD', 'PE', 'SA', 'CA'] }, MIN = { GOL: 2, ZAG: 4, LAT: 3, MEI: 6, ATA: 4 };
    const grp = p => { const pp = E.ppOf(p); for (const g in G) if (G[g].includes(pp)) return g; return 'MEI'; };
    const sq = c.squad.map(id => W.players[id]).filter(p => p && !p.inj), xi = c.xi.map(id => W.players[id]).filter(Boolean), avg = xi.reduce((a, p) => a + p.ovr, 0) / Math.max(1, xi.length);
    const out = [];
    for (const g in G) { const L = sq.filter(p => grp(p) === g), n = L.length, best = L.map(p => p.ovr).sort((x, y) => y - x), weak = xi.filter(p => grp(p) === g).map(p => p.ovr).sort((x, y) => x - y)[0];
      if (n < MIN[g]) out.push({ g, why: 'falta', pri: 3 + MIN[g] - n, bar: Math.max(avg - 8, (best[0] || avg) - 10) });
      else if (weak != null && weak < avg - 4) out.push({ g, why: 'fraca', pri: 1 + (avg - weak) / 4, bar: weak + 2 }); }
    return { list: out.sort((x, y) => y.pri - x.pri), grp, avg, G };
  }
  aiBuy(buyer, last) {
    const W = this.W; if (buyer.squad.length >= 30 || buyer.cash < 1e6) return null;
    const N = this.aiNeeds(buyer), need = N.list[0]; if (!need) return null;
    const budget = buyer.cash * (last ? 0.7 : 0.55);
    let best = null, bs = -1e9;
    for (let k = 0; k < 220; k++) { // amostra do mundo (rápido): jogadores de clubes do computador de reputação igual ou menor
      const p = this._allP[Math.floor(R() * this._allP.length)]; if (!p || !p.cl || p.cl === buyer.id || p.loan || p.age > 31 || p.inj) continue;
      const sc0 = W.clubs[p.cl]; if (!sc0 || sc0.mgr || sc0.rep > buyer.rep + 4 || N.grp(p) !== need.g || p.ovr < need.bar) continue;
      const fee = E.askPrice(W, p) * (sc0.xi.includes(p.id) && sc0.rep >= buyer.rep - 3 ? 1.2 : 1); if (fee > budget) continue;
      const sc = p.ovr - need.bar - Math.max(0, p.age - 27) * 0.8 - fee / Math.max(1e6, budget) * 3 + (p.pot > p.ovr + 4 && p.age <= 23 ? 2 : 0);
      if (sc > bs) { bs = sc; best = { p, fee: Math.round(fee / 50000) * 50000, from: sc0, need }; } }
    if (!best || E.canSell(W, best.from, best.p)) return null;
    E.transfer(W, best.p, buyer.id, best.fee); E.autoLineup(W, buyer); return best;
  }
  aiMarket() {
    const W = this.W, last = E.lastDay(W.round), ai = Object.values(W.clubs).filter(c => !c.mgr);
    this._allP = Object.values(W.players).filter(p => p.cl && W.clubs[p.cl] && !W.clubs[p.cl].mgr);
    const done = [], big = [];
    // 1 e 2: compras pela necessidade do elenco (cada clube 1 a 3 negócios por janela)
    for (const c of ai) { if (R() > (last ? 0.52 : 0.196)) continue; const r = this.aiBuy(c, last); /* v177: +15% de negócios */ if (r) { done.push(r); if (r.p.ovr >= 80 || r.fee >= 30e6) big.push(['buy', r, c]); } }
    // 4: no vermelho, vende o mais valorizado para um clube maior que pode pagar
    for (const c of ai) { if (c.cash > -3e6 || R() > 0.5) continue;
      const p = c.squad.map(id => W.players[id]).filter(q => q && !q.loan && !E.canSell(W, c, q)).sort((x, y) => E.valueOf(y) - E.valueOf(x))[0]; if (!p) continue;
      const fee = Math.round(E.valueOf(p) * 0.95 / 50000) * 50000, b = ai.filter(x => x.id !== c.id && x.rep >= c.rep && x.cash > fee * 1.4 && x.squad.length < 30).sort((x, y) => y.rep - x.rep)[0]; if (!b) continue;
      E.transfer(W, p, b.id, fee); E.autoLineup(W, b); done.push({ p, fee, from: c }); big.push(['cash', { p, fee, from: c }, b]); }
    // 5: empréstimos — grande empresta jovem sem espaço para um menor (volta no fim da temporada)
    for (const c of ai) { if (c.rep < 74 || R() > (last ? 0.15 : 0.06)) continue;
      const y = c.squad.map(id => W.players[id]).filter(q => q && q.age >= 17 && q.age <= 21 && !c.xi.includes(q.id) && !q.loan && !E.canSell(W, c, q)).sort((a2, b2) => b2.pot - a2.pot)[0]; if (!y) continue;
      const d = ai.filter(x => x.id !== c.id && LEAGUES[x.lg] && x.rep < c.rep - 5 && x.squad.length < 28).sort((a2, b2) => Math.abs(a2.rep - y.ovr - 4) - Math.abs(b2.rep - y.ovr - 4))[0]; if (!d) continue;
      c.squad = c.squad.filter(x => x !== y.id); c.bench = c.bench.filter(x => x !== y.id); d.squad.push(y.id); y.cl = d.id; y.loan = { from: c.id, s: W.season }; E.autoLineup(W, c); E.autoLineup(W, d); W.mk.loans++; }
    W.mk.n += done.length;
    for (const [k, r, c] of big.slice(0, last ? 8 : 4)) {
      if (k === 'buy') (last ? this.head : this.news).call(this, `${last ? '🔥 ÚLTIMO DIA: ' : '🔁 '}${r.p.n} trocou ${oa(r.from)} ${r.from.name} ${pelo(c)} ${c.name} por ${money(r.fee)}${r.need.why === 'falta' ? ' (o clube precisava de alguém na posição)' : ''}.`);
      else this.news(`💸 No vermelho, ${oa(r.from) === 'o' ? 'o' : 'a'} ${r.from.name} vende ${r.p.n} ${pelo(c) === 'pela' ? 'à' : 'ao'} ${c.name} por ${money(r.fee)}.`); }
    if (done.length > big.length) this.news(`🔁 Mercado: ${done.length} transferências entre os clubes do computador nesta rodada${W.mk.loans ? ` · ${W.mk.loans} empréstimos na temporada` : ''}.`);
  }
  // 6: sem contrato — quem sobra é dispensado e fica livre; clube que precisa contrata de graça a qualquer momento
  faTick() {
    const W = this.W; W.faPool = (W.faPool || []).filter(id => W.players[id] && !W.players[id].cl && !W.players[id].ret);
    for (const id of W.faPool) { const p = W.players[id]; if (p.faS != null && p.faS < W.season - 1) p.ret = W.season; } W.faPool = W.faPool.filter(id => !W.players[id].ret); /* ninguém quis em 1 temporada: aposenta */
    W.mk = W.mk || { s: W.season, n: 0, loans: 0 }; if (W.mk.s !== W.season) W.mk = { s: W.season, n: 0, loans: 0 };
    const ai = Object.values(W.clubs).filter(c => !c.mgr);
    for (const c of ai) if (c.squad.length > 30) { const p = c.squad.map(id => W.players[id]).filter(q => q && !c.xi.includes(q.id) && !q.loan && q.age >= 28 && !E.canSell(W, c, q)).sort((a2, b2) => a2.ovr - b2.ovr)[0];
      if (p) { c.squad = c.squad.filter(x => x !== p.id); c.bench = c.bench.filter(x => x !== p.id); p.cl = null; p.faS = W.season; W.faPool.push(p.id); } }
    if (!W.faPool.length) return;
    for (const c of ai) { if (c.squad.length >= 26 || R() > 0.25) continue; const N = this.aiNeeds(c), need = N.list[0]; if (!need) continue;
      const p = W.faPool.map(id => W.players[id]).filter(q => N.grp(q) === need.g && q.ovr >= need.bar - 4).sort((a2, b2) => b2.ovr - a2.ovr)[0]; if (!p) continue;
      W.faPool = W.faPool.filter(x => x !== p.id); p.cl = c.id; c.squad.push(p.id); p.ct = 1 + Math.floor(R() * 2); p.wage = Math.round(E.wageOf(p) * 0.85); p.mor = 70; E.autoLineup(W, c);
      if (p.ovr >= 76) this.news(`✍️ Sem clube, ${p.n} (${E.ppOf(p)}, geral ${Math.round(p.ovr)}) assinou com ${oa(c)} ${c.name}.`); }
  }

  // ---------- ações ----------
  act(token, type, d = {}) {
    const i = this.seatOf(token);
    if (i === -1) return 'Sente-se na mesa primeiro.';
    const seat = this.seats[i], W = this.W, prevAct = this.lastAct;
    this.touch();
    if (type === 'alive') { // a pessoa está mexendo na tela (trocando aba, lendo): não conta como parado
      if (this.phase === 'office' && prevAct + IDLE * SCALE < this.officeEnd && Date.now() - prevAct > 15000 * SCALE) this.update();
      return null;
    }
    if (type === 'tv') { if (!this.tv) this.tv = new Set(); if (d.on) this.tv.add(seat.pid); else if (this.tv.delete(seat.pid) && this.phase === 'half' && !this.watching() && this.halfEnd < Date.now() + 15000 * SCALE) { this.halfEnd = Date.now() + 15000 * SCALE; this.update(); } return null; } // v238
    if (type === 'skipRest') { // v240: qualquer um da mesa pula quando ninguém dela está em campo
      if (this.skipOn) return null;
      if (this.phase !== 'match' && this.phase !== 'half') return 'Não tem jogo rolando.';
      if (!this.canSkip()) return 'Tem time da mesa em campo: não dá para pular agora.';
      this.skipRest(seat.name); return null;
    }
    if (type === 'more') {
      if (this.phase !== 'office') return 'Só no escritório.';
      if (this.office === 0) return 'Sem relógio: a rodada só começa quando todos apertarem Pronto.';
      if ((this.more || 0) >= 3) return 'Já pediram mais tempo 3 vezes nesta rodada.';
      this.more = (this.more || 0) + 1; this.officeEnd = Math.max(this.officeEnd, Date.now()) + 120000 * SCALE;
      this.log(`⏳ ${seat.name} pediu mais 2 minutos de escritório.`); this.update(); return null;
    }
    const shut = () => (E.windowOpen(W.round) ? null : `A janela de transferências está fechada (abre ${E.nextWindow(W.round) >= 38 ? 'na próxima temporada' : 'na rodada 19'}).`);
    if (type === 'pick') {
      const c = W.clubs[String(d.club)];
      if (!c) return 'Clube não encontrado.';
      if (E.GUEST[c.lg]) return 'Os clubes convidados só jogam as copas continentais: escolha um da Premier League, da Serie A ou do Brasileirão.';
      if (W.managers[seat.pid]) return 'Você já treina um clube nesta carreira.';
      if (c.mgr) return `${O(c)} ${c.name} já tem técnico.`;
      const fz = W.fired && W.fired[seat.pid];
      if (fz && W.season < fz.until && c.rep > fz.rep - 4) return 'Depois da demissão, só clubes menores que o seu antigo te aceitam (até o fim da próxima temporada).';
      W.managers[seat.pid] = c.id; c.mgr = seat.pid; c.mgrName = seat.name;
      if (!W.mgrInfo) W.mgrInfo = {};
      W.mgrInfo[seat.pid] = { name: seat.name, since: W.season, from: W.round };
      this.news(`🤝 ${seat.name} é o novo técnico ${do_(c)} ${c.name}!`, c.id);
      // a base começa do zero (nível 1), mas o clube já tem uma joia esperando o técnico novo (com sorte, mais de uma)
      c.acad = 1;
      const nj = 1 + (R() < 0.255 ? 1 : 0) + (R() < 0.068 ? 1 : 0), joias = [];
      for (let i = 0; i < nj; i++) {
        const p = E.youthPlayer(W, c, 15 + Math.floor(R() * 2));
        p.ovr = Math.max(p.ovr, 50 + Math.floor(R() * 5)); p.pot = i === 0 ? 86 + Math.floor(R() * 7) : 83 + Math.floor(R() * 7); p.jo = 1; p.mor = 85;
        joias.push(p);
      }
      this.news(`💎 Na base ${do_(c)} ${c.name} ${joias.length > 1 ? `tem ${joias.length} joias` : 'tem uma joia'} esperando o técnico novo: ${joias.map(p => `${p.n} (${p.pp}, ${p.age} anos)`).join(', ')}. Treine bem e ${joias.length > 1 ? 'eles podem virar craques' : 'ele pode virar craque'} do clube.`, c.id);
      this.toast(seat.pid, `💎 ${joias.length > 1 ? `${joias.length} joias` : 'Uma joia'} na sua base: ${joias.map(p => p.n).join(', ')}! Veja na aba Base.`);
      for (const p of this.seats) if (p && p.pid !== seat.pid && this.hooks.emit) this.hooks.emit(this, p.pid, 'fut:toast', { text: `🤝 ${seat.name} chegou e assumiu ${oa(c)} ${c.name}!` });
      if (this.started && this.phase === 'office') this.ready.delete(seat.pid);
      this.log(`🤝 ${seat.name} assumiu ${oa(c)} ${c.name}.`);
      this.save(true); this.update(); return null; // v238: grava na hora (antes podia esperar 3 min)
    }
    if (type === 'job' || type === 'jobno') { // v168: aceitar ou recusar proposta de emprego
      const L = (W.jobs && W.jobs[seat.pid]) || [], o = L.find(x => x.cl === String(d.club)); if (!o) return 'Essa proposta não existe mais.';
      W.jobs[seat.pid] = L.filter(x => x !== o);
      if (type === 'jobno') { this.update(); return null; }
      if (this.phase === 'match' || this.phase === 'half') return 'Espere o jogo acabar.';
      const nc = W.clubs[o.cl], oc = this.clubOfPid(seat.pid); if (!nc || nc.mgr) return 'Esse clube já contratou outro técnico.';
      if (oc) { delete W.managers[seat.pid]; oc.mgr = null; oc.mgrName = null; E.aiFill(W, oc); oc.formSet = 0; E.autoLineup(W, oc); W.offers = W.offers.filter(x => x.to !== oc.id && x.from !== oc.id); if (W.mgrInfo && W.mgrInfo[seat.pid]) (W.mgrInfo[seat.pid].hist = W.mgrInfo[seat.pid].hist || []).unshift({ s: W.season, cl: oc.id, left: 1 }); this.head(`📰 ${seat.name} deixa ${oa(oc)} ${oc.name} e assume ${oa(nc)} ${nc.name}!`); }
      W.managers[seat.pid] = nc.id; nc.mgr = seat.pid; nc.mgrName = seat.name; nc.board = Math.max(nc.board || 50, 60);
      if (!W.mgrInfo) W.mgrInfo = {}; if (!W.mgrInfo[seat.pid]) W.mgrInfo[seat.pid] = { name: seat.name, since: W.season, from: W.round };
      W.jobs[seat.pid] = []; E.fixLineup(W, nc);
      this.news(`🤝 ${seat.name} é o novo técnico ${do_(nc)} ${nc.name}!`, nc.id);
      if (this.started && this.phase === 'office') this.ready.delete(seat.pid);
      this.log(`🤝 ${seat.name} trocou de clube: agora treina ${oa(nc)} ${nc.name}.`);
      this.save(true); this.update(); return null;
    }
    const c = this.clubOfPid(seat.pid);
    if (!c) return 'Escolha um clube primeiro.';
    c.mgrName = seat.name;
    const inMatch = this.phase === 'match' || this.phase === 'half';
    const myMatch = () => this.all().find(M => M.h === c.id || M.a === c.id);
    switch (type) {
      case 'ready': {
        if (this.phase === 'half') { this.halfReady.add(seat.pid); this.update(); this.checkReady(); return null; }
        if (this.phase !== 'office') return 'Só no escritório.';
        if (d.on === false) this.ready.delete(seat.pid); else this.ready.add(seat.pid);
        this.update(); this.checkReady(); return null;
      }
      case 'tactic': {
        if (d.form && FORMS[d.form]) { const changed = c.tactic.form !== d.form; c.tactic.form = d.form; if (changed) { c.tactic.pos = null; c.tactic.slots = null; } if (changed && !inMatch) E.autoLineup(W, c); }
        for (const k of Object.keys(E.INSTR)) if (d[k] && E.INSTR[k][d[k]]) c.tactic[k] = d[k];
        if (d.reset) { c.tactic.pos = null; c.tactic.slots = null; }
        if (d.style && STYLES[d.style]) c.tactic.style = d.style;
        if (d.press != null) c.tactic.press = !!d.press;
        if (d.autoSub != null) { c.autoSubPref = !!d.autoSub; if (inMatch) c.autoSub = !!d.autoSub; }
        this.update(); return null;
      }
      case 'move': { // desenho livre: o técnico arrasta a vaga k para (x, y) do campo; a função da vaga sai do lugar
        const k = Math.floor(Number(d.k)); if (!(k >= 1 && k <= 10)) return 'Vaga inválida.';
        const x = clamp(Number(d.x) || 0, 0.12, 0.8), y = clamp(Number(d.y) || 0, 0.05, 0.95);
        c.tactic.pos = E.clubXY(c).map(v => v.slice()); c.tactic.slots = E.clubSlots(c).slice();
        c.tactic.pos[k] = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]; c.tactic.slots[k] = E.roleAt(x, y);
        this.update(); return null;
      }
      case 'role': { // capitão e cobradores (pênalti, falta, escanteio)
        const r = String(d.r); if (!['cap', 'pk', 'fk', 'ck', 'spT'].includes(r)) return 'Função inválida.';
        const id = d.pid ? String(d.pid) : null; if (id && !c.squad.includes(id)) return 'Jogador fora do elenco.';
        c.tactic[r] = id; this.update(); return null;
      }
      case 'fn': { // função da vaga k (estilo FM): muda como o jogador se mexe e o que ele faz em campo
        const k = Math.floor(Number(d.k)); if (!(k >= 0 && k <= 10)) return 'Vaga inválida.';
        const pp = k === 0 ? 'GOL' : E.clubSlots(c)[k], r = String(d.r || '');
        if (!E.roleOk(pp, r)) return 'Essa função não serve para essa posição.';
        if (!c.tactic.roles) c.tactic.roles = c.xi.map((_, i) => E.fnAt(c, i));
        c.tactic.roles[k] = r; c.tactic.rolesSet = 1; this.update(); return null;
      }
      case 'pi': { // instrução individual (profundidade/chute/passe/recuado)
        const id = String(d.pid || ''), v = String(d.v || ''); if (!c.xi.includes(id)) return 'Só os titulares recebem instrução.';
        if (!c.tactic.pi) c.tactic.pi = {};
        if (!v || v === 'nenhuma') delete c.tactic.pi[id]; else if (E.PIFX[v]) c.tactic.pi[id] = v; else return 'Instrução inválida.';
        for (const k of Object.keys(c.tactic.pi)) if (!c.squad.includes(k)) delete c.tactic.pi[k];
        this.update(); return null;
      }
      case 'fnauto': { E.autoRoles(W, c); c.tactic.rolesSet = 1; this.update(); return null; }
      case 'num': { // número da camisa (se já for de alguém, os dois trocam)
        const p = W.players[String(d.pid)], n = Math.floor(Number(d.num));
        if (!p || !(c.squad.includes(p.id) || c.youth.includes(p.id))) return 'Jogador inválido.';
        if (!(n >= 1 && n <= 99)) return 'Escolha um número de 1 a 99.';
        const other = [...c.squad, ...c.youth].map(id => W.players[id]).find(q => q && q.id !== p.id && q.num === n);
        if (other) other.num = p.num || 0;
        p.num = n; if (other && !other.num) E.ensureNums(W, c);
        this.update(); return null;
      }
      case 'auto': { if (inMatch) return 'Durante o jogo use as substituições.'; E.autoLineup(W, c); this.update(); return null; }
      case 'lineup': {
        if (inMatch) return 'Durante o jogo use as substituições.';
        const xi = Array.isArray(d.xi) ? d.xi.map(String).slice(0, 11) : [];
        const bench = Array.isArray(d.bench) ? d.bench.map(String).slice(0, 10) : [];
        if (xi.length !== 11 || new Set(xi).size !== 11) return 'O time precisa de 11 titulares.';
        const ok = id => c.squad.includes(id);
        if (!xi.every(ok) || !bench.every(ok)) return 'Jogador fora do elenco.';
        const bad = xi.map(id => W.players[id]).find(p => p.inj || p.sus || p.cv);
        if (bad) return `${bad.n} não pode jogar (${bad.inj ? 'machucado' : bad.cv ? 'convocado para a seleção' : 'suspenso'}).`;
        if (!xi.some(id => W.players[id].pos === 'GOL')) return 'Falta um goleiro no time.';
        // o goleiro vai sempre para a primeira posição
        xi.sort((a, b) => (W.players[a].pos === 'GOL' ? -1 : 0) - (W.players[b].pos === 'GOL' ? -1 : 0));
        c.xi = xi; c.bench = bench.filter(id => !xi.includes(id));
        this.update(); return null;
      }
      case 'swap': { // troca dois jogadores de lugar (titular <-> reserva/titular)
        if (inMatch) return 'Durante o jogo use as substituições.';
        const a = String(d.a), b = String(d.b);
        if (!c.squad.includes(a) || !c.squad.includes(b) || a === b) return 'Jogador inválido.';
        const pa = W.players[a], pb = W.players[b];
        const ia = c.xi.indexOf(a), ib = c.xi.indexOf(b);
        // quem sai fica exatamente no lugar de quem entrou (no banco ou na lista de fora): a ordem que o técnico montou não muda
        const sa = c.squad.indexOf(a), sb = c.squad.indexOf(b);
        if (ia >= 0 && ib >= 0) { c.xi[ia] = b; c.xi[ib] = a; }
        else if (ia >= 0 || ib >= 0) {
          const [inn, out, k] = ia >= 0 ? [b, a, ia] : [a, b, ib];
          const pin = W.players[inn]; if (pin.inj || pin.sus || pin.cv) return `${pin.n} não pode jogar.`;
          const kb = c.bench.indexOf(inn);
          c.xi[k] = inn; if (kb >= 0) c.bench[kb] = out;
          c.squad[sa] = b; c.squad[sb] = a;
        } else {
          const ka = c.bench.indexOf(a), kb = c.bench.indexOf(b);
          if (ka >= 0 && kb < 0) c.bench[ka] = b; else if (kb >= 0 && ka < 0) c.bench[kb] = a; else if (ka >= 0 && kb >= 0) { c.bench[ka] = b; c.bench[kb] = a; }
          c.squad[sa] = b; c.squad[sb] = a; // na lista de fora, cada um fica no lugar do outro (dá para reordenar à vontade)
        }
        void pa; void pb;
        this.update(); return null;
      }
      case 'mswap': { // v137: dois titulares trocam de posição no meio do jogo (cada um assume a vaga do outro)
        const M = myMatch(); if (!M || M.done) return 'Seu time não está jogando agora.';
        const xi = M.h === c.id ? M.hx : M.ax, a = String(d.a), b = String(d.b), ia = xi.indexOf(a), ib = xi.indexOf(b);
        if (ia < 0 || ib < 0 || ia === ib) return 'Os dois precisam estar em campo.';
        if (M.off.includes(a) || M.off.includes(b)) return 'Jogador expulso não muda de posição.';
        if (ia === 0 || ib === 0) { const g = W.players[ia === 0 ? b : a]; if (!g || g.pos !== 'GOL') return 'Só um goleiro pode ir para o gol.'; }
        xi[ia] = b; xi[ib] = a; this.update(); return null;
      }
      case 'sub': {
        const M = myMatch(); if (!M || M.done) return 'Seu time não está jogando agora.';
        const tm = M.h === c.id ? 'h' : 'a';
        const outP = String(d.out), inP = String(d.in);
        if (!(tm === 'h' ? M.hx : M.ax).includes(outP)) return 'Esse jogador não está em campo.';
        if (M.off.includes(outP)) return 'Ele foi expulso.';
        if (M.subs[tm] >= 5) return 'Você já fez as 5 substituições.';
        if (!(tm === 'h' ? M.hb : M.ab).includes(inP) || M.sub.includes(inP)) return 'Esse jogador não pode entrar.';
        if (!E.doSub(W, M, tm, outP, inP)) return 'Não deu para substituir.';
        this.update(); return null;
      }
      case 'bid': { // proposta: dinheiro + (opcional) jogador na troca + (opcional) % de revenda
        const p = W.players[String(d.pid)]; const fee = Math.max(0, Math.round(Number(d.fee) || 0));
        const sellOn = [0, 10, 20].includes(Number(d.sellOn)) ? Number(d.sellOn) : 0;
        const sp = d.swap ? W.players[String(d.swap)] : null;
        if (!p || !p.cl) return 'Jogador não encontrado.';
        if (p.cl === c.id) return 'Ele já é seu.';
        if (p.yth) return 'Garoto da base de outro clube não está à venda.';
        if (shut()) return shut();
        if (p.loan) return 'Ele está emprestado: não dá para negociar agora.';
        if (inMatch) return 'O mercado fecha durante os jogos.';
        if (d.swap && (!sp || sp.cl !== c.id || sp.loan)) return 'O jogador da troca precisa ser do seu elenco.';
        if (fee < 50000 && !sp) return 'Proposta muito baixa.';
        if (c.cash < fee) return `Falta dinheiro: você tem ${money(c.cash)}.`;
        { FB.ensure(W, c); const be = FB.checkBuy(W, c, fee, Math.max(E.wageOf(p), Math.round(p.wage * 1.1)), sp ? sp.wage : 0); if (be) return be; } // verba e folha da diretoria
        if (c.squad.length - (sp ? 1 : 0) >= 34) return 'Seu elenco já tem 34 jogadores. Venda alguém antes.';
        const seller = W.clubs[p.cl];
        const terms = `${money(fee)}${sp ? ` + ${sp.n}` : ''}${sellOn ? ` (${sellOn}% de revenda)` : ''}`;
        if (seller.mgr) {
          if (W.offers.some(o => o.from === c.id && o.pid === p.id)) return 'Você já fez proposta por ele.';
          W.offers.push({ id: 'o' + (this.offerSeq++) + '_' + W.round, r: W.round, from: c.id, to: seller.id, pid: p.id, fee, swap: sp ? sp.id : null, sellOn });
          this.news(`📨 ${c.name} ofereceu ${terms} por ${p.n}.`, seller.id);
          this.toast(seller.mgr, `📨 ${c.name} quer ${p.n}: ${terms}`);
          this.update(); return null;
        }
        const why = E.canSell(W, seller, p); if (why) return why;
        const ask = E.askPrice(W, p), effAsk = Math.round(ask * (1 - sellOn * 0.006));
        let swapVal = 0;
        if (sp) {
          const avg = seller.xi.length ? seller.xi.reduce((t, id) => t + W.players[id].ovr, 0) / seller.xi.length : 60;
          if (sp.ovr < avg - 8 || sp.age > 31 || seller.squad.length >= 32) return `${O(seller)} ${seller.name} não quer ${sp.n} na troca (precisa ser alguém do nível do time deles).`;
          swapVal = Math.round(E.valueOf(sp) * 0.85);
        }
        if (seller.xi.includes(p.id) && seller.rep > c.rep + 12 && fee + swapVal < ask * 1.5) return `${O(seller)} ${seller.name} não quer vender um titular para um clube menor (só por ${money(ask * 1.5)} ou mais).`;
        const wid = W.season + ':' + (W.round < 18 ? 1 : 2), key = c.id + ':' + p.id;
        W.neg = W.neg || {};
        let n = W.neg[key]; if (!n || n.w !== wid) n = W.neg[key] = { w: wid, t: 0 };
        const sameTerms = n.counter != null && n.swap === (sp ? sp.id : null) && n.sellOn === sellOn;
        if ((sameTerms && fee >= n.counter) || fee + swapVal >= effAsk) {
          const star = p.ovr >= Math.max(...c.squad.map(id => W.players[id].ovr)) - 1;
          E.transfer(W, p, c.id, fee);
          if (sellOn) p.sellOn = { cl: seller.id, pct: sellOn };
          if (sp) { E.transfer(W, sp, seller.id, 0); E.autoLineup(W, seller); }
          delete W.neg[key];
          if (star) { c.fans = Math.min(100, c.fans + 6); this.head(`📰 BOMBA! ${c.name} contrata ${p.n} e a torcida vai à loucura.`, c.id); }
          this.news(`✍️ ${c.name} contratou ${p.n} (${seller.name}): ${terms}.`, c.id);
          this.log(`✍️ ${seat.name} contratou ${p.n}: ${terms}!`);
          this.save(); this.update(); return null;
        }
        if (n.t >= 3) return `${O(seller)} ${seller.name} cansou de negociar ${p.n} nesta janela.`;
        n.t++;
        if (fee + swapVal >= effAsk * 0.72) {
          const counter = Math.max(50000, Math.ceil((effAsk * (1 - 0.025 * n.t) - swapVal) / 50000) * 50000);
          Object.assign(n, { counter, swap: sp ? sp.id : null, sellOn });
          return { counter, left: 3 - n.t, msg: `${O(seller)} ${seller.name} fez uma contraproposta: ${money(counter)}${sp ? ` + ${sp.n}` : ''}${sellOn ? ` com ${sellOn}% de revenda` : ''}.` };
        }
        return `${O(seller)} ${seller.name} recusou. Pedem perto de ${money(Math.max(0, effAsk - swapVal))}${sp ? ` além de ${sp.n}` : ''}. (${3 - n.t} tentativa${3 - n.t === 1 ? '' : 's'} nesta janela)`;
      }
      case 'offer': { // aceitar ou recusar proposta recebida
        const k = W.offers.findIndex(o => o.id === String(d.id) && o.to === c.id && !o.cnt);
        if (k < 0) return 'Proposta não existe mais.';
        if (inMatch) return 'Espere o fim da rodada.';
        const of = W.offers[k];
        const p = W.players[of.pid], buyer = W.clubs[of.from];
        if (!d.accept) { W.offers.splice(k, 1); this.news(`🙅 ${c.name} recusou ${money(of.fee)} ${do_(buyer)} ${buyer.name} por ${p.n}.`, buyer.mgr ? buyer.id : c.id); if (buyer.mgr) this.toast(buyer.mgr, `🙅 ${c.name} recusou sua proposta por ${p.n}.`); this.update(); return null; }
        const err = this.closeOffer(of, of.fee); if (err) return err;
        W.offers.splice(W.offers.indexOf(of), 1);
        this.save(); this.update(); return null;
      }
      case 'counter': { // contraproposta para quem quer comprar um jogador seu
        const of = W.offers.find(o => o.id === String(d.id) && o.to === c.id && !o.cnt);
        if (!of) return 'Proposta não existe mais.';
        const v = Math.round(Number(d.counter) || 0), p = W.players[of.pid], buyer = W.clubs[of.from];
        if (v <= of.fee) return 'A contraproposta precisa ser maior que a oferta.';
        if (of.ai) { // o computador aceita se não for exagero; senão desiste
          if (v <= of.fee * 1.25 && R() < 0.65 && buyer.cash >= v) { const err = this.closeOffer(of, v); if (err) return err; W.offers.splice(W.offers.indexOf(of), 1); this.save(); this.update(); return { msg: `${O(buyer)} ${buyer.name} aceitou ${money(v)}!` }; }
          W.offers.splice(W.offers.indexOf(of), 1); this.news(`🚪 ${buyer.name} achou caro e desistiu de ${p.n}.`, c.id); this.update(); return { msg: `${O(buyer)} ${buyer.name} achou caro e desistiu.` };
        }
        of.cnt = { fee: v }; this.toast(buyer.mgr, `↩️ ${c.name} pediu ${money(v)} por ${p.n}.`); this.news(`↩️ ${c.name} pediu ${money(v)} por ${p.n}.`, buyer.id);
        this.update(); return null;
      }
      case 'cntreply': { // quem fez a proposta responde a contraproposta do outro cria
        const of = W.offers.find(o => o.id === String(d.id) && o.from === c.id && o.cnt);
        if (!of) return 'Contraproposta não existe mais.';
        const seller = W.clubs[of.to], p = W.players[of.pid];
        if (!d.accept) { W.offers.splice(W.offers.indexOf(of), 1); this.toast(seller.mgr, `🙅 ${c.name} recusou pagar ${money(of.cnt.fee)} por ${p.n}.`); this.update(); return null; }
        if (c.cash < of.cnt.fee) return `Falta dinheiro: você tem ${money(c.cash)}.`;
        { const be = FB.checkBuy(W, c, of.cnt.fee, 0); if (be) return be; }
        const err = this.closeOffer(of, of.cnt.fee); if (err) return err;
        W.offers.splice(W.offers.indexOf(of), 1);
        this.save(); this.update(); return null;
      }
      case 'cancel': { const k = W.offers.findIndex(o => o.id === String(d.id) && o.from === c.id); if (k >= 0) W.offers.splice(k, 1); this.update(); return null; }
      case 'list': { // coloca à venda: aparece no mercado e o computador manda ofertas mais rápido
        const p = W.players[String(d.pid)]; if (!p || p.cl !== c.id) return 'Jogador não é seu.';
        p.list = !p.list; this.update(); return null;
      }
      case 'sell': { // venda rápida para o computador (75% do valor)
        if (inMatch) return 'O mercado fecha durante os jogos.';
        const p = W.players[String(d.pid)]; if (!p || p.cl !== c.id) return 'Jogador não é seu.';
        if (shut()) return shut();
        const why = E.canSell(W, c, p); if (why) return why.replace('O clube vendedor ficaria', 'Você ficaria').replace('Eles não vendem: ficariam', 'Você ficaria');
        const fee = Math.round(E.valueOf(p) * 0.75 / 50000) * 50000;
        if (p.ovr >= Math.max(...c.squad.map(id => W.players[id].ovr)) - 1) c.fans = Math.max(0, c.fans - 8);
        const buyers = Object.values(W.clubs).filter(b => !b.mgr && b.cash > fee && b.squad.length < 30).sort((a, b) => Math.abs(a.rep - p.ovr) - Math.abs(b.rep - p.ovr));
        const b = buyers[0]; if (!b) return 'Nenhum clube tem dinheiro para ele agora.';
        E.transfer(W, p, b.id, fee); E.fixLineup(W, c);
        this.news(`💰 ${c.name} vendeu ${p.n} para ${oa(b)} ${b.name} por ${money(fee)}.`, c.id);
        this.save(); this.update(); return null;
      }
      case 'press': { if (this.phase !== 'office') return 'A coletiva é no escritório.'; const e = this.pressAnswer(c, Number(d.q), Number(d.ans)); if (e) return e; this.update(); return null; }
      case 'pressSkip': { if (!c.press) return null; c.press = null; c.board = clamp(c.board - 2, 0, 100); this.news(`🙊 ${c.mgrName || 'O técnico'} não foi à coletiva. A diretoria não gostou.`, c.id); this.update(); return null; }
      case 'scout': {
        const p = W.players[String(d.pid)]; if (!p || !p.cl || p.cl === c.id) return 'Escolha um jogador de outro clube.';
        c.scout = c.scout || { pend: [], rep: {}, found: [], trip: null };
        if (c.scout.rep[p.id] && c.scout.rep[p.id].s === W.season) return 'Você já tem o relatório dele nesta temporada.';
        if (c.scout.pend.some(x => x.pid === p.id)) return 'Os olheiros já estão de olho nele.';
        if (c.scout.pend.length >= 4) return 'Seus olheiros já estão em 4 missões. Espere a próxima rodada.';
        const sCost = Math.round(150000 * (1.3 - FB.stf(c, 'olh') * 0.03) / 10000) * 10000;
        if (c.cash < sCost) return `Falta dinheiro (€${Math.round(sCost / 1000)} mil).`;
        c.cash -= sCost; c.scout.pend.push({ pid: p.id, r: W.tick || 0 });
        this.news(`🔭 Olheiro mandado para observar ${p.n} (${W.clubs[p.cl].short}). Relatório na próxima rodada.`, c.id);
        this.update(); return null;
      }
      case 'trip': {
        const reg = ['pl', 'sa', 'de', 'es', 'fr', 'pt', 'nl', 'tr', 'br', 'ar', 'eu', 'am'].includes(d.reg) ? d.reg : null; if (!reg) return 'Região inválida.';
        c.scout = c.scout || { pend: [], rep: {}, found: [], trip: null };
        if (c.scout.trip) return 'Já tem olheiros viajando.';
        const tCost = Math.round(600000 * (1.3 - FB.stf(c, 'olh') * 0.03) / 10000) * 10000;
        if (c.cash < tCost) return `A viagem custa €${Math.round(tCost / 1000)} mil.`;
        c.cash -= tCost; c.scout.trip = { reg, r: W.tick || 0 };
        this.news(`✈️ Olheiros viajaram ${{ pl: 'pela Inglaterra', sa: 'pela Itália', de: 'pela Alemanha', es: 'pela Espanha', fr: 'pela França', pt: 'por Portugal', nl: 'pela Holanda', tr: 'pela Turquia', br: 'pelo Brasil', ar: 'pela Argentina', eu: 'pelo resto da Europa', am: 'pela América do Sul' }[reg]} atrás de jovens com futuro.`, c.id);
        this.update(); return null;
      }
      case 'renew': { // renovar contrato: o jogador pede um salário (mais caro se quer sair)
        const p = W.players[String(d.pid)]; if (!p || p.cl !== c.id || p.loan) return 'Jogador não é seu.';
        const y = clamp(Math.round(Number(d.years) || 3), 1, 5);
        if (p.ct >= 4) return `${p.n} ainda tem ${p.ct} temporadas de contrato.`;
        if (p.mor < 30) return `${p.n} está chateado (moral ${Math.round(p.mor)}) e não quer conversar agora. Coloque ele para jogar.`;
        const ask = this.renewAsk(p, y);
        if (p.age >= 33 && y > 2) return 'Com essa idade ele só aceita até 2 temporadas.';
        p.wage = ask; p.ct = y; p.mor = Math.min(100, p.mor + 8); if (p.wo) { p.wo = false; p.nc = 0; }
        this.news(`✍️ ${p.n} renovou ${y === 1 ? 'por 1 temporada' : `por ${y} temporadas`} (${money(ask)} por rodada).`, c.id);
        this.save(); this.update(); return null;
      }
      case 'loan': { // empréstimo de jovem até o fim da temporada (joga mais e volta melhor)
        if (shut()) return shut();
        if (inMatch) return 'Espere o fim da rodada.';
        const id = String(d.pid), p = W.players[id];
        if (!p || (!c.squad.includes(id) && !c.youth.includes(id))) return 'Jogador não é seu.';
        if (p.age > 21) return 'Só jogadores de até 21 anos podem ser emprestados.';
        if (p.age < 17) return 'Muito novo para ser emprestado (mínimo 17 anos).';
        const dest = Object.values(W.clubs).filter(b => !b.mgr && LEAGUES[b.lg] && b.rep < c.rep && b.squad.length < 30).sort((a, b) => Math.abs(a.rep - p.ovr - 6) - Math.abs(b.rep - p.ovr - 6))[0];
        if (!dest) return 'Nenhum clube quis ele emprestado agora.';
        c.squad = c.squad.filter(x => x !== id); c.youth = c.youth.filter(x => x !== id); c.xi = c.xi.filter(x => x !== id); c.bench = c.bench.filter(x => x !== id);
        dest.squad.push(id); p.cl = dest.id; p.yth = false; p.exY = 1; p.loan = { from: c.id, s: W.season }; p.list = false;
        E.fixLineup(W, c); E.autoLineup(W, dest);
        this.news(`🔄 ${p.n} foi emprestado ${pelo(dest) === 'pela' ? 'à' : 'ao'} ${dest.name} até o fim da temporada.`, c.id);
        this.save(); this.update(); return null;
      }
      case 'release': { // dispensa garoto da base
        const id = String(d.pid); if (!c.youth.includes(id)) return 'Só dá para dispensar garotos da base.';
        c.youth = c.youth.filter(x => x !== id); W.players[id].cl = null; W.players[id].ret = W.season; this.update(); return null;
      }
      case 'promote': {
        const id = String(d.pid); const p = W.players[id];
        if (!c.youth.includes(id)) return 'Ele não está na base.';
        if (p.age < 16) return 'Muito novo: só sobe com 16 anos.';
        if (c.squad.length >= 34) return 'Elenco cheio (34).';
        E.promote(W, c, id); this.news(`⬆️ ${p.n} (${p.age} anos) subiu da base para o profissional ${do_(c)} ${c.name}.`, c.id);
        this.update(); return null;
      }
      case 'ytrain': { // treino individual do garoto: foco, intensidade, nova posição, mentor
        const id = String(d.pid), p = W.players[id];
        if (!c.youth.includes(id)) return 'Ele não está na base.';
        const t = p.tp || (p.tp = { f: 'eq', i: 2 });
        if (d.f != null) { if (!E.YT_FOCUS[d.f]) return 'Treino desconhecido.'; if (d.f === 'gol' && p.pos !== 'GOL') return 'Treino de goleiro é só para goleiros.'; if (d.f === 'pos' && p.pos === 'GOL') return 'Goleiro não muda de posição.'; t.f = d.f; if (d.f !== 'pos') { t.to = null; t.pr = 0; } }
        if (d.a != null) { const a = String(d.a), def = FA.A16.find(x => x[0] === a); if (!def) return 'Atributo desconhecido.'; if ((def[2] === 'gol') !== (p.pos === 'GOL') && def[2] === 'gol') return 'Atributo de goleiro é só para goleiros.'; t.a = a; t.f = 'at'; }
        if (d.to != null) { const to = String(d.to); if (!E.posOk(p.pp, to)) return 'Essa posição é muito diferente da dele.'; if (t.to !== to) t.pr = 0; t.to = to; t.f = 'pos'; }
        if (d.i != null) { const i = Number(d.i); if (![1, 2, 3].includes(i)) return 'Intensidade inválida.'; t.i = i; }
        if (d.m !== undefined) {
          if (!d.m) t.m = null;
          else { const m = W.players[String(d.m)]; if (!m || m.cl !== c.id || m.yth || m.age < 27 || m.pos !== p.pos) return 'O mentor precisa ser do elenco, ter 27+ anos e jogar no mesmo setor.';
            const busy = c.youth.find(y => y !== id && W.players[y].tp && W.players[y].tp.m === m.id); if (busy) return `${m.n} já é mentor de ${W.players[busy].n}.`; t.m = m.id; }
        }
        this.update(); return null;
      }
      case 'ysess': { // treino especial do garoto: aplica na hora (foco + intensidade + mentor) e recarrega em algumas rodadas
        const id = String(d.pid), p = W.players[id];
        if (!c.youth.includes(id)) return 'Ele não está na base.';
        if (this.phase !== 'office') return 'Treino especial só no escritório.';
        if (p.inj > 0) return `${p.n} está machucado (${p.inj} rodada${p.inj > 1 ? 's' : ''}).`;
        const now = W.season * 100 + W.round; if (p.tsr && p.tsr > now) return `${p.n} ainda está recuperando do último treino especial (${p.tsr - now} rodada${p.tsr - now > 1 ? 's' : ''}).`;
        const t = p.tp || (p.tp = { f: 'eq', i: 2 }), I = E.YT_INT[t.i] || E.YT_INT[2];
        const m = t.m && W.players[t.m], mentor = m && m.cl === c.id && !m.yth && m.age >= 27 && m.pos === p.pos ? 1.25 : 1;
        const before = { ovr: Math.round(p.ovr), pot: Math.round(p.pot), at: E.attrs(p).slice() }, aKey = t.f === 'at' && t.a ? t.a : null, a0 = aKey ? E.A16(p)[aKey] : 0;
        const ageF = p.age <= 17 ? 1.2 : p.age <= 19 ? 1 : 0.8, acad = c.acad || 2;
        let inj = 0, boom = 0;
        // risco do treino forte
        if (t.i === 3 && R() < 0.06) { inj = 1 + Math.floor(R() * 2); p.inj = inj; }
        const g = I.g * mentor * ageF * (1 + acad * 0.08) * (inj ? 0.4 : 1);
        // geral sobe na direção do potencial (mais devagar perto do teto)
        const gap = Math.max(0, p.pot - p.ovr); p.ovr = Math.min(p.pot, p.ovr + Math.min(gap, (t.f === 'eq' ? 0.24 : 0.15) /* v213: treino especial rende ~30% menos */ * g * (0.5 + Math.min(1, gap / 15) * 0.5)));
        // foco: o atributo escolhido sobe bem mais
        const YA = { atq: 0, def: 1, pas: 2, fis: 3, gol: 4 }, k = YA[t.f];
        if (k != null && !(k === 4 && p.pos !== 'GOL')) p.at[k] = Math.min(16, p.at[k] + 0.85 * g);
        else if (t.f === 'eq') for (let j = 0; j < 4; j++) p.at[j] = Math.min(16, p.at[j] + 0.15 * g);
        if (t.f === 'pos' && t.to && E.posOk(p.pp, t.to)) t.pr = Math.min(99, (t.pr || 0) + 12 * g);
        if (aKey) { p.ax = p.ax || {}; p.ax[aKey] = Math.min(E.AX_MAX, Math.round(((p.ax[aKey] || 0) + 1.6 * g) * 100) / 100); } // v140: o atributo escolhido sobe na hora
        // a joia escondida: às vezes o potencial cresce (no máx. +10 na vida pelo treino especial)
        const pch = (0.03 + acad * 0.01 + (mentor > 1 ? 0.03 : 0) + (t.i === 3 ? 0.02 : 0)) * (p.age <= 18 ? 1.2 : p.age <= 20 ? 1 : 0.4);
        if (!inj && (p.ptb || 0) < 5 && R() < pch * 0.6) { boom = R() < 0.1 ? 2 : 1; boom = Math.min(boom, 5 - (p.ptb || 0)); p.pot = Math.min(93, p.pot + boom); /* v213: o salto de potencial é mais raro e menor (máx +5, teto 93) */ p.ptb = (p.ptb || 0) + boom; }
        p.mor = Math.min(100, p.mor + 2);
        p.tsr = now + ([0, 2, 3, 4][t.i || 2]); // recarga: leve 2, normal 3, forte 4 rodadas
        p.ys = (p.ys || 0) + (p.ovr - before.ovr);
        const after = { ovr: Math.round(p.ovr), pot: Math.round(p.pot), at: E.attrs(p).slice() };
        if (boom >= 2) this.news(`💎 Na base ${do_(c)} ${c.name}, ${p.n} (${p.age} anos) impressionou no treino: os olheiros já falam em potencial ${after.pot}.`, c.id);
        this.save(); this.update();
        return { res: { before, after, exact: { ovr: Math.round((p.ovr - before.ovr) * 10) / 10 }, inj, boom, next: p.tsr - now, focus: t.f, n: p.n, ak: aKey, a0, a1: aKey ? E.A16(p)[aKey] : 0 } };
      }
      case 'tryout': { // peneira: candidatos novos para a base
        const T = E.TRYOUT[d.lvl]; if (!T) return 'Escolha a peneira.';
        if (c.tryR === W.round) return 'Uma peneira por rodada.';
        if (c.cash < T.cost) return `A peneira custa ${money(T.cost)}.`;
        c.cash -= T.cost; c.fin.season.out += T.cost; c.tryR = W.round;
        c.tryout = { r: W.round, lvl: d.lvl, list: E.makeTryout(W, c, d.lvl) };
        const best = c.tryout.list.reduce((a, b) => (b.hi > a.hi ? b : a));
        this.news(`🔎 ${T.n}: ${c.tryout.list.length} garotos fizeram teste ${do_(c)} ${c.name}.${best.hi >= 90 ? ` Os olheiros estão de olho em ${best.n} (${best.pp}, ${best.age} anos).` : ''}`, c.id);
        this.update(); return null;
      }
      case 'ysign': { // contrata um garoto da peneira
        const t = c.tryout, k = Number(d.k);
        if (!t || !t.list[k]) return 'Faça uma peneira primeiro.';
        if (t.list[k].signed) return 'Ele já está na base.';
        if (c.youth.length >= E.YOUTH_MAX) return `A base está cheia (${E.YOUTH_MAX}). Dispense ou suba alguém.`;
        if (c.cash < t.list[k].fee) return `Ele pede ${money(t.list[k].fee)} de luvas.`;
        const p = E.signTryout(W, c, k); c.fin.season.out += t.list[k].fee;
        this.news(`🌱 ${p.n} (${p.pp}, ${p.age} anos) assinou com a base ${do_(c)} ${c.name}.`, c.id);
        this.save(); this.update(); return null;
      }
      case 'demote': { // devolve para a base quem tem até 19 anos
        const id = String(d.pid); const p = W.players[id];
        if (!c.squad.includes(id) || p.age > 19) return 'Só jogadores de até 19 anos voltam para a base.';
        if (inMatch) return 'Espere o fim da rodada.';
        c.squad = c.squad.filter(x => x !== id); c.xi = c.xi.filter(x => x !== id); c.bench = c.bench.filter(x => x !== id); c.youth.push(id); p.yth = true;
        E.fixLineup(W, c); this.update(); return null;
      }
      case 'ticket': { const v = Math.round(Number(d.v)); if (!(v >= 10 && v <= 250)) return 'Preço entre 10 e 250.'; c.ticket = v; this.update(); return null; }
      case 'build': {
        if (c.build) return 'Já tem obra no estádio.';
        const opt = { 2000: [5e6, 4], 5000: [14e6, 8], 10000: [32e6, 14] }[Number(d.seats)];
        if (!opt) return 'Escolha uma ampliação.';
        if (c.cap + Number(d.seats) > 90000) return 'O estádio já está no tamanho máximo (90 mil).';
        if (c.cash < opt[0]) return `A obra custa ${money(opt[0])}.`;
        c.cash -= opt[0]; c.build = { seats: Number(d.seats), left: opt[1], cost: opt[0] };
        this.news(`🏗️ ${c.name} começou a ampliar o ${c.std} (+${Number(d.seats).toLocaleString('pt-BR')} lugares, ${opt[1]} rodadas).`, c.id);
        this.save(); this.update(); return null;
      }
      case 'budmove': { const e = FB.move(W, c, d.dir === 'wt' ? 'wt' : 'tw', Math.max(0, Number(d.amt) || 0)); if (e) return e; this.save(); this.update(); return null; } // verba <-> folha
      case 'upgrade': { // centro de treinamento ou categoria de base
        const k = d.what === 'acad' ? 'acad' : 'train';
        if (c[k] >= 5) return 'Já está no nível máximo.';
        const cost = (k === 'acad' ? [0, 0, 10e6, 15e6, 20e6, 25e6] : [0, 0, 6e6, 12e6, 22e6, 40e6])[c[k] + 1] || 40e6; // base: 1→2 €10 mi, 2→3 €15 mi, 3→4 €20 mi, 4→5 €25 mi
        if (c.cash < cost) return `Custa ${money(cost)}.`;
        c.cash -= cost; c[k]++;
        this.news(`${k === 'acad' ? '🌱 Base' : '🏋️ CT'} ${do_(c)} ${c.name} subiu para o nível ${c[k]}.`, c.id);
        this.save(); this.update(); return null;
      }
      case 'skip': { // anfitrião manda começar a rodada já
        if (this.phase !== 'office') return 'Só no escritório.';
        if (!this.isHost(token)) return 'Só o anfitrião.';
        this.later(500, () => this.kickoff()); return null;
      }
      case 'speed': { if (!this.isHost(token)) return 'Só o anfitrião.'; if (SPEED[d.v]) this.speed = d.v; if (OFFICE.includes(Number(d.office)) && Number(d.office) !== this.office) { this.office = Number(d.office); if (this.phase === 'office') { this.officeEnd = this.office === 0 ? Infinity : Date.now() + this.office * 60000 * SCALE; this.lastAct = Date.now(); this.officeTick(); this.checkReady(); } } this.update(); return null; }
      case 'rename': { if (!this.isHost(token)) return 'Só o anfitrião.'; const n = String(d.name || '').trim().slice(0, 28); if (n) { this.W.name = n; this.name = n; this.save(); } this.update(); return null; }
      case 'quit': { // larga o clube (vira computador)
        if (inMatch) return 'Espere o fim da rodada.';
        delete W.managers[seat.pid]; c.mgr = null; c.mgrName = null; this.ready.delete(seat.pid);
        W.offers = W.offers.filter(o => o.to !== c.id && o.from !== c.id); E.fixLineup(W, c);
        this.checkReady();
        this.news(`👋 ${seat.name} deixou o comando ${do_(c)} ${c.name}.`, c.id);
        this.save(); this.update(); return null;
      }
      default: return 'Ação desconhecida.';
    }
  }

  closeOffer(of, fee) {
    const W = this.W, c = W.clubs[of.to], buyer = W.clubs[of.from], p = W.players[of.pid], sp = of.swap ? W.players[of.swap] : null;
    if (!p || p.cl !== c.id) return 'Ele não está mais no elenco.';
    if (!E.windowOpen(W.round) && !(of.r != null && E.windowOpen(of.r) && W.round - of.r < 2)) return 'A janela de transferências está fechada.'; // proposta feita com a janela aberta ainda pode ser aceita
    if (buyer.cash < fee && !of.ai) return `${O(buyer)} ${buyer.name} não tem mais esse dinheiro.`; // clube do computador sempre honra a proposta que fez
    if (sp && sp.cl !== buyer.id) return `${sp.n} não está mais ${do_(buyer)} ${buyer.name}.`;
    const why = E.canSell(W, c, p); if (why && !sp) return why.replace('O clube vendedor ficaria', 'Você ficaria').replace('Eles não vendem: ficariam', 'Você ficaria');
    if (p.ovr >= Math.max(...c.squad.map(id => W.players[id].ovr)) - 1) { c.fans = Math.max(0, c.fans - 8); this.head(`📰 Torcida ${do_(c)} ${c.name} chiou com a venda de ${p.n}.`, c.id); }
    E.transfer(W, p, buyer.id, fee);
    if (of.sellOn) p.sellOn = { cl: c.id, pct: of.sellOn };
    if (sp) E.transfer(W, sp, c.id, 0);
    for (const x of [c, buyer]) if (x.mgr) E.fixLineup(W, x); else E.autoLineup(W, x);
    const terms = `${money(fee)}${sp ? ` + ${sp.n}` : ''}${of.sellOn ? ` (${of.sellOn}% de revenda)` : ''}`;
    this.news(`💰 ${c.name} vendeu ${p.n} para ${oa(buyer)} ${buyer.name}: ${terms}.`, c.id);
    if (buyer.mgr) { this.news(`✍️ ${buyer.name} contratou ${p.n}: ${terms}.`, buyer.id); this.toast(buyer.mgr, `✍️ Negócio fechado: ${p.n} é seu!`); }
    this.log(`💰 ${p.n} foi para ${oa(buyer)} ${buyer.name}: ${terms}.`);
    return null;
  }
  renewAsk(p, y) { return Math.round(Math.max(p.wage, E.wageOf(p)) * (1.08 + (p.wo ? 0.45 : 0) + (y >= 4 ? 0.06 : 0) + (p.mor < 50 ? 0.1 : 0)) / 1000) * 1000; }
  // consultas que não vão no estado (mercado, elenco de outro clube, artilharia...)
  query(token, kind, d = {}) {
    const W = this.W, me = this.clubOf(token);
    this.touch();
    if (kind === 'renew') { const p = W.players[String(d.pid)]; if (!p || !me || p.cl !== me.id) return { error: 'Jogador não é seu.' }; return { asks: [1, 2, 3, 4, 5].map(y => this.renewAsk(p, y)), wage: p.wage, mor: Math.round(p.mor), ct: p.ct }; }
    const scr = me && me.scout ? me.scout.rep : {};
    const pl = (p, full) => ({ id: p.id, ax: p.ax || null, n: p.n, nat: E.natOf(p, W), pos: p.pos, pp: p.pp || p.pos, age: p.age, ovr: Math.round(p.ovr), scout: scr[p.id] ? scr[p.id].note : null, pot: full || (me && p.cl === me.id) ? Math.round(p.pot) : scr[p.id] ? Math.round(p.pot) : potBand(p), cl: p.cl, val: E.valueOf(p), wage: p.wage, g: p.g, a: p.a, apps: p.apps, rt: p.apps ? Math.round(p.rt / p.apps * 10) / 10 : 0, inj: p.inj, sus: p.sus, susK: p.susK || (p.sus ? 'r' : ''), ld: Math.round(p.load || 0), list: !!p.list, fit: Math.round(p.fit), at: E.attrs(p), ct: p.ct, wo: !!p.wo, loan: !!p.loan });
    if (kind === 'market') {
      const pos = ['GOL', 'DEF', 'MEI', 'ATA'].includes(d.pos) ? d.pos : null, pp = PPS.includes(d.pp) ? d.pp : null;
      const q = String(d.q || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const max = Number(d.max) || Infinity, lg = LEAGUES[d.lg] || E.GUEST[d.lg] ? d.lg : null, minO = Number(d.min) || 0, age = Number(d.age) || 99;
      let list = Object.values(W.players).filter(p => p.cl && !p.yth && (!me || p.cl !== me.id) && (!pos || p.pos === pos) && (!pp || (p.pp || '') === pp) && (!lg || W.clubs[p.cl].lg === lg) && p.ovr >= minO && p.age <= age);
      if (q) list = list.filter(p => (p.n + ' ' + W.clubs[p.cl].name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q));
      if (d.list) list = list.filter(p => p.list);
      // ordenar: nota (padrão), preço (mais barato ou mais caro), idade (mais novo ou mais velho), potencial
      const SORTS = { ovr: (a, b) => b[0].ovr - a[0].ovr, ovr_a: (a, b) => a[0].ovr - b[0].ovr, val: (a, b) => a[1] - b[1] || b[0].ovr - a[0].ovr, val_d: (a, b) => b[1] - a[1], age: (a, b) => a[0].age - b[0].age || b[0].ovr - a[0].ovr, age_d: (a, b) => b[0].age - a[0].age || b[0].ovr - a[0].ovr, pot: (a, b) => b[0].pot - a[0].pot || b[0].ovr - a[0].ovr };
      const sortF = SORTS[d.sort] || SORTS.ovr;
      list = list.map(p => [p, E.valueOf(p)]).filter(([, v]) => v <= max).sort(sortF).slice(0, 80);
      return { list: list.map(([p]) => ({ ...pl(p), ask: W.clubs[p.cl].mgr ? null : E.askPrice(W, p) })) };
    }
    if (kind === 'pone') { const p = W.players[String(d.id)]; if (!p || !p.cl) return { error: 'Jogador não encontrado.' }; return { p: { ...pl(p), ask: W.clubs[p.cl].mgr ? null : E.askPrice(W, p) } }; } // v196: um jogador qualquer (destaques clicáveis)
    if (kind === 'club') {
      const c = W.clubs[String(d.id)]; if (!c) return { error: 'Clube não encontrado.' };
      const tab = E.standings(W, c.lg); const pos = tab.indexOf(c) + 1;
      return { club: { id: c.id, name: c.name, short: c.short, lg: c.lg, c1: c.c1, c2: c.c2, std: c.std, cap: c.cap, rep: Math.round(c.rep), mgrName: c.mgr ? c.mgrName : null, pos, st: c.st, form: c.tactic.form, cash: c.mgr ? null : c.cash },
        squad: c.squad.map(id => W.players[id]).sort(posSort).map(p => ({ ...pl(p), ask: c.mgr ? null : E.askPrice(W, p), xi: c.xi.includes(p.id) })) };
    }
    /* v196: melhores jogadores (nota média) de qualquer copa, pelos números por competição (p.ss[k] = [jogos, gols, assist., soma das notas]) */
    const compBest = (k, ok) => Object.values(W.players).filter(p => p.cl && p.ss && p.ss[k] && p.ss[k][0] >= 2 && ok(p)).sort((a, b) => b.ss[k][3] / b.ss[k][0] - a.ss[k][3] / a.ss[k][0]).slice(0, 15).map(p => ({ id: p.id, n: p.n, nat: E.natOf(p, W), cl: p.cl, rt: Math.round(p.ss[k][3] / p.ss[k][0] * 100) / 100, apps: p.ss[k][0] }));
    if (kind === 'cupscorers') {
      if (!W.cups) return { goals: [] }; const k = E.CUPS[d.cup] && W.cups[d.cup] ? d.cup : 'ucl';
      const ps = Object.values(W.players).filter(p => p.cl && p.cg && W.cups[k].teams.includes(p.cl)).sort((a, b) => b.cg - a.cg || (b.ca || 0) - (a.ca || 0)).slice(0, 15);
      const as = Object.values(W.players).filter(p => p.cl && p.ca && W.cups[k].teams.includes(p.cl)).sort((a, b) => b.ca - a.ca || (b.cg || 0) - (a.cg || 0)).slice(0, 15); /* v192: assistências da copa */
      return { rating: compBest(k, p => W.cups[k].teams.includes(p.cl)), goals: ps.map(p => ({ id: p.id, n: p.n, nat: E.natOf(p, W), cl: p.cl, g: p.cg, a: p.ca || 0 })), assists: as.map(p => ({ id: p.id, n: p.n, nat: E.natOf(p, W), cl: p.cl, g: p.cg || 0, a: p.ca })) };
    }
    if (kind === 'awards') {
      // corrida ao vivo (temporada atual) ou prêmios de uma temporada que passou
      const h = d.season ? W.hist.find(x => x.season === Number(d.season) && x.aw) : null;
      const aw = h ? h.aw : E.awardsNow(W);
      const pr = r => (r ? { ...r, club: W.clubs[r.cl] ? W.clubs[r.cl].short : '', age: W.players[r.id] ? W.players[r.id].age : null } : null);
      return { season: h ? h.season : W.season, live: !h, seasons: W.hist.filter(x => x.aw).map(x => x.season), names: Object.fromEntries(Object.keys(aw.comps).map(k => [k, AWN(k)])),
        comps: Object.fromEntries(Object.entries(aw.comps).map(([k, a]) => [k, { kind: a.kind, j: a.j, best: pr(a.best), top: pr(a.top), ast: pr(a.ast), rev: pr(a.rev), xi: a.xi.map(pr) }])),
        year: aw.year ? { podium: aw.year.podium.map(pr), top: pr(aw.year.top), ast: pr(aw.year.ast), xi: aw.year.xi.map(pr) } : null };
    }
    if (kind === 'cuphist') return { hist: (W.cupHist || []).slice(0, 20), dom: (W.domHist || []).slice(0, 20), wc: (W.wcHist || []).slice(0, 20) };
    if (kind === 'domscorers') { const ck = typeof d.ck === 'string' ? d.ck : null, lg0 = E.DOMS[d.lg] ? d.lg : 'pl', r = { goals: Object.values(W.players).filter(p => p.cl && p.dg && W.clubs[p.cl].lg === lg0).sort((a, b) => b.dg - a.dg).slice(0, 15).map(p => ({ id: p.id, n: p.n, nat: E.natOf(p, W), cl: p.cl, g: p.dg })) }; if (ck) { r.rating = compBest(ck, () => true); const as = Object.values(W.players).filter(p => p.cl && p.ss && p.ss[ck] && p.ss[ck][2]).sort((a, b) => b.ss[ck][2] - a.ss[ck][2]).slice(0, 15); r.assists = as.map(p => ({ id: p.id, n: p.n, nat: E.natOf(p, W), cl: p.cl, a: p.ss[ck][2], g: p.ss[ck][1] })); } return r; }
    if (kind === 'domscorers_old') { const lg = E.DOMS[d.lg] ? d.lg : 'pl'; return { goals: Object.values(W.players).filter(p => p.cl && p.dg && W.clubs[p.cl].lg === lg).sort((a, b) => b.dg - a.dg).slice(0, 15).map(p => ({ id: p.id, n: p.n, nat: E.natOf(p, W), cl: p.cl, g: p.dg })) }; }
    if (kind === 'scorers') {
      const lg = LEAGUES[d.lg] ? d.lg : 'pl';
      const ps = Object.values(W.players).filter(p => p.cl && W.clubs[p.cl].lg === lg && (p.g || p.a || p.apps));
      const top = (f, n = 15) => ps.slice().sort((a, b) => f(b) - f(a)).slice(0, n).map(p => ({ ...pl(p), club: W.clubs[p.cl].short, c1: W.clubs[p.cl].c1 }));
      return { goals: top(p => p.g * 100 + p.a), assists: top(p => p.a * 100 + p.g), rating: top(p => (p.apps >= Math.max(3, W.round * 0.4) ? p.rt / p.apps : 0)) };
    }
    const awc = x => (x ? { n: x.n, v: x.v, cl: W.clubs[x.cl] ? W.clubs[x.cl].short : '' } : null);
    if (kind === 'opp') { // relatório do adversário (auxiliar técnico): escalação provável, pontos fortes e fracos e sugestão de tática
      if (!me) return { none: true };
      const nx = this.myNext(me); if (!nx) return { none: true };
      const op = W.clubs[nx.opp], aux = FB.stf(me, 'aux'), P = id => W.players[id];
      const sec = c => { const o = {}; for (const g of ['GOL', 'DEF', 'MEI', 'ATA']) { const xs = c.xi.map(P).filter(p => p && p.pos === g); o[g] = xs.length ? Math.round(xs.reduce((a, p) => a + p.ovr, 0) / xs.length) : 0; } return o; };
      const avg = c => { const xs = c.xi.map(P).filter(Boolean); return xs.length ? xs.reduce((a, p) => a + p.ovr, 0) / xs.length : 60; };
      const sAt = (c, g, k) => { const xs = c.xi.map(P).filter(p => p && p.pos === g); return xs.length ? xs.reduce((a, p) => a + E.attr(p, k), 0) / xs.length : 60; };
      const so = sec(op), sm = sec(me), gap = avg(op) - avg(me), T = op.tactic || {};
      const pos = LEAGUES[op.lg] && op.lg === me.lg ? E.standings(W, op.lg).findIndex(x => x.id === op.id) + 1 : 0;
      const form = (op.st && op.st.form || []).slice(-5);
      const xi = op.xi.map((id, k) => { const p = P(id); return p ? { n: p.n, nat: E.natOf(p, W), pp: E.clubSlots(op)[k] || p.pp || p.pos, pos: p.pos, ovr: Math.round(p.ovr), fit: Math.round(p.fit), g: p.g, tr: aux >= 9 ? E.traits(p).map(t => E.TRAIT_N[t]) : [] } : null; }).filter(Boolean);
      const out = op.squad.map(P).filter(p => p && (p.inj || p.sus) && p.ovr >= avg(op) - 3).sort((a, b) => b.ovr - a.ovr).slice(0, 3).map(p => ({ n: p.n, why: p.inj ? `lesionado (${p.inj} rod.)` : 'suspenso' }));
      const ins = [], sug = {}, why = [];
      // força geral
      if (gap >= 4) { ins.push(['⚠️', `Time mais forte que o nosso (geral ${Math.round(avg(op))} contra ${Math.round(avg(me))}).`]); sug.style = 'contra'; sug.line = 'baixa'; sug.perda = 'recompor'; why.push('Contra-ataque, linha baixa e recompor: fechar os espaços e sair rápido.'); }
      else if (gap <= -4) { ins.push(['💪', `Somos favoritos (geral ${Math.round(avg(me))} contra ${Math.round(avg(op))}).`]); sug.style = 'ofensivo'; sug.press = true; sug.perda = 'contra'; why.push('Ofensivo com pressão alta e contrapressão: sufocar desde o começo.'); }
      else { ins.push(['⚖️', 'Jogo equilibrado no papel: detalhe decide.']); sug.style = 'equilibrado'; why.push('Equilibrado: não abrir espaço e esperar o momento.'); }
      // setores
      const diff = ['DEF', 'MEI', 'ATA'].map(g => [g, sm[g] - so[g]]).sort((a, b) => a[1] - b[1]), SN = { DEF: 'defesa', MEI: 'meio-campo', ATA: 'ataque' };
      if (diff[0][1] <= -3) ins.push(['🔴', `O ${SN[diff[0][0]]} deles é melhor que o nosso (${so[diff[0][0]]} x ${sm[diff[0][0]]}).`]);
      if (diff[2][1] >= 3) ins.push(['🟢', `Nosso ${SN[diff[2][0]]} leva vantagem (${sm[diff[2][0]]} x ${so[diff[2][0]]}).`]);
      // velocidade da defesa deles x nosso ataque
      const theirDefSp = sAt(op, 'DEF', 3), ourAtkSp = sAt(me, 'ATA', 3);
      if (ourAtkSp - theirDefSp >= 4 || (T.line === 'alta' && ourAtkSp >= 72)) { ins.push(['🏃', `${T.line === 'alta' ? 'Eles jogam com a linha alta' : 'Os zagueiros deles são lentos'} e nossos atacantes são rápidos: bola nas costas.`]); sug.pass = 'direto'; why.push('Bola longa nas costas da defesa.'); }
      else if (theirDefSp - ourAtkSp >= 5) { ins.push(['🐢', 'A defesa deles é mais rápida que o nosso ataque: bola no pé e paciência.']); sug.pass = 'curto'; }
      // craque deles
      const star = op.xi.map(P).filter(p => p && p.pos !== 'GOL').sort((a, b) => E.attr(b, 0) - E.attr(a, 0))[0];
      if (star && aux >= 7) { const at = E.attr(star, 0); ins.push(['⭐', `Perigo: ${star.n} (${star.pp || star.pos}, ataque ${at}${star.g ? `, ${star.g} gols na liga` : ''}).`]); if (at >= 84) { sug.mk = 'sim'; why.push(`Marcação individual em ${star.n}.`); } }
      // forma
      const v = form.filter(x => x === 'V').length, l = form.filter(x => x === 'D').length;
      if (form.length >= 3 && v >= 4) ins.push(['🔥', `Embalados: ${v} vitórias nos últimos ${form.length} jogos.`]);
      else if (form.length >= 3 && l >= 3) { ins.push(['🧊', `Em crise: ${l} derrotas nos últimos ${form.length}. Pressionar cedo pode quebrar o time.`]); sug.tempo = 'rapido'; }
      // cansaço
      const tired = op.xi.map(P).filter(p => p && p.fit < 80).length;
      if (tired >= 3 && aux >= 8) { ins.push(['🥵', `${tired} titulares deles chegam cansados: ritmo acelerado no 2º tempo.`]); sug.tempo = 'rapido'; }
      // jogo aéreo
      const ourHead = me.xi.map(P).filter(p => p && p.pos === 'ATA' && E.attr(p, 3) >= 78).length, theirAir = sAt(op, 'DEF', 3);
      if (ourHead && theirAir < 70 && aux >= 10) { ins.push(['🎯', 'Zaga deles sofre no alto e temos centroavante forte: cruzamento alto.']); sug.cruz = 'alto'; }
      // táticas deles (só auxiliar bom enxerga)
      if (aux >= 12 && T.line) ins.push(['🔎', `Eles costumam jogar com ${E.INSTR.line[T.line].toLowerCase()}${T.press ? ' e pressão alta' : ''}, estilo ${String(T.style || 'equilibrado')}.`]);
      if (out.length) ins.push(['🚑', `Desfalques deles: ${out.map(x => `${x.n} (${x.why})`).join(', ')}.`]);
      const show = Math.max(2, Math.min(ins.length, 2 + Math.floor(aux / 4)));
      return { opp: op.id, comp: AWN(nx.comp), stage: nx.stage || '', home: nx.home, neutral: !!nx.neutral, pos, form, form5: form.join(''), tac: { form: T.form, style: aux >= 9 ? T.style : null, line: aux >= 12 ? T.line : null },
        xi, out, sec: { op: so, me: sm }, ins: ins.slice(0, show), hidden: Math.max(0, ins.length - show), sug, why, aux, auxName: me.staff && me.staff.aux ? me.staff.aux.n : 'Auxiliar' };
    }
    if (kind === 'car') { // aba Carreira: troféus, campanhas, retrospecto e temporadas do técnico
      const seat = this.seats[this.seatOf(token)], pid = d.pid || (seat && seat.pid), info = (W.mgrInfo || {})[pid];
      if (!info) return { none: true };
      const nm = k => AWN(k), pick = C => C && { ...C, name: nm(C.k), sc: Object.entries(C.sc || {}).sort((a, b) => b[1] - a[1]).slice(0, 6) };
      const titles = (info.titles || []).map(t => ({ ...t, camp: t.k ? pick((info.camp || {})[t.s + ':' + t.k]) : null }));
      const cur = Object.values(info.camp || {}).filter(C => C.s === W.season).map(pick);
      const seasons = {}; for (const C of Object.values(info.camp || {})) { const x = seasons[C.s] = seasons[C.s] || { s: C.s, cl: C.cl, j: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }; for (const f of ['j', 'w', 'd', 'l', 'gf', 'ga']) x[f] += C[f]; }
      return { name: info.name, since: info.since, club: W.managers[pid] || null, rec: info.rec || null, gt: info.gt || null, best: info.best ? { ...info.best, name: nm(info.best.k) } : null, titles, cur, hist: info.hist || [], seasons: Object.values(seasons).sort((a, b) => b.s - a.s), season: W.season };
    }
    if (kind === 'hist') return { hist: W.hist.slice(0, 20).map(h => ({ season: h.season, lgs: Object.fromEntries(Object.entries(h.lgs).map(([k, v]) => [k, { champ: v.champName, aw: v.awards ? { craque: awc(v.awards.craque), art: awc(v.awards.art), rev: awc(v.awards.rev) } : null, top: v.top ? { n: v.top.n, g: v.top.g, cl: W.clubs[v.top.cl] ? W.clubs[v.top.cl].short : '' } : null, table: v.table.slice(0, 20).map(([id, pts]) => [W.clubs[id] ? W.clubs[id].short : id, pts]) }])) })) };
    if (kind === 'fixtures') {
      const lg = LEAGUES[d.lg] ? d.lg : (me ? me.lg : 'pl'), r = clamp(Math.floor(Number(d.r)), 0, ROUNDS - 1);
      return { lg, r, games: W.fixtures[lg][r].map(([h, a], k) => { const x = W.results[lg][r] && W.results[lg][r][k]; return { h, a, gh: x ? x[0] : null, ga: x ? x[1] : null, goals: x ? x[2].map(([m, s, p]) => [m, s, W.players[p] ? W.players[p].n : '?']) : [] }; }) };
    }
    return { error: 'Consulta desconhecida.' };
  }

  stand(token) {
    const i = this.seatOf(token);
    if (i === -1) return;
    const p = this.seats[i];
    if (this.office !== 0) this.ready.delete(p.pid); // sem relógio: quem já apertou Pronto e saiu continua pronto
    this.seats[i] = null;
    this.log(`${p.name} saiu da mesa (o clube continua dele, com escalação automática).`);
    this.update();
    this.checkReady();
  }
  destroy() { super.destroy(); this.save(true); }

  // ---------- estado para cada um ----------
  // v238: o que é igual para todo mundo (tabelas, clubes, placares, emprestados) é montado uma vez por envio, não uma vez por pessoa
  update() { this._sh = {}; try { super.update(); } finally { this._sh = null; } }
  snapshot(token) {
    const sh = this._sh || {}, one = (k, f) => (k in sh ? sh[k] : (sh[k] = f()));
    const W = this.W, you = this.seatOf(token), me = you >= 0 ? this.clubOfPid(this.seats[you].pid) : null;
    const P = id => W.players[id];
    const pl = p => ({ tro: p.tro || [], id: p.id, ax: p.ax || null, num: p.num || 0, n: p.n, nat: E.natOf(p, W), pos: p.pos, pp: p.pp || p.pos, age: p.age, ovr: Math.round(p.ovr), pot: Math.round(p.pot), val: E.valueOf(p), wage: p.wage, fit: Math.round(p.fit), mor: Math.round(p.mor), inj: p.inj, sus: p.sus, cv: p.cv ? 1 : 0, oh: p.oh || [], hist: p.hist || [], rh: p.rh || [], yc: p.yc, g: p.g, a: p.a, apps: p.apps, rt: p.apps ? Math.round(p.rt / p.apps * 10) / 10 : 0, last: p.last, list: !!p.list, prog: Math.round((p.ovr % 1) * 100), at: E.attrs(p), ct: p.ct, wo: !!p.wo, idle: p.idle || 0 });
    const tab = lg => E.standings(W, lg).map(c => [c.id, c.st.P, c.st.W, c.st.D, c.st.L, c.st.GF, c.st.GA, c.st.Pts, c.st.form.join('')]);
    const live = one('live', () => this.live ? Object.fromEntries(Object.entries(this.live).map(([lg, ms]) => [lg, ms.map(M => ({ h: M.h, a: M.a, gh: M.gh, ga: M.ga, min: M.min, done: M.done, pk: M.pk ? this.pkView(M) && { sc: this.pkView(M).sc, end: this.pkView(M).end } : null, ev: M.ev.filter(e => e.t === 'gol' || e.t === 'verm').map(e => ({ m: e.m, t: e.t, s: e.s, n: P(e.p) ? P(e.p).n : '?' })) }))])) : null);
    let mine = null;
    if (me && this.live) {
      const M = this.all().find(x => x.h === me.id || x.a === me.id);
      if (M) {
        const nm = id => { const p = P(id); return p ? { id, tr: E.traits(p), num: p.num || 0, n: p.n, pos: p.pos, pp: p.pp || p.pos, ovr: Math.round(p.ovr), fit: Math.round(p.fit), ...(() => { const a = E.A16(p); return { sk: E.STR5(p).sk, wf: E.STR5(p).wf, dc: a.dec, po: a.pos, cb: a.cab, sp: a.vel, ac: a.ace, dr: a.dri, ds: a.des, fo: a.for, vi: a.vis, pc: a.psc, pl: a.psl, re: a.res, ag: a.agi, cm: a.cmp, go: a.sai }; })(), de: E.attr(p, 1), at: E.attr(p, 0), /* v139: velocidade, arranque, drible, desarme, força e visão no 2D */ inj: p.inj > 0 && M.ev.some(e => e.t === 'lesao' && e.p === id), rt: M.rt[id] != null ? Math.round(M.rt[id] * 10) / 10 : 6.2, y: !!M.yel[id], off: M.off.includes(id), g: M.ev.filter(e => e.t === 'gol' && e.p === id).length } : null; };
        mine = { spell: M.spell || null, play: M.play || null, lg: M.lg, stage: M.stage, cup: M.cup, h: M.h, a: M.a, gh: M.gh, ga: M.ga, min: M.min, done: M.done, pk: this.pkView(M), side: M.h === me.id ? 'h' : 'a', st: M.st, ball: M.ball, subs: M.subs,
          hx: M.hx.map((id, k) => ({ ...nm(id), rl: E.fnAt(W.clubs[M.h], k) })), ax: M.ax.map((id, k) => ({ ...nm(id), rl: E.fnAt(W.clubs[M.a], k) })), hb: M.hb.map(nm), ab: M.ab.map(nm), used: M.sub, hf: W.clubs[M.h].tactic.form, af: W.clubs[M.a].tactic.form, hty: { ck: W.clubs[M.h].tactic.ckR || null, ckT: W.clubs[M.h].tactic.ck || null, mk: W.clubs[M.h].tactic.mk === 'sim' ? 1 : 0, gk: W.clubs[M.h].tactic.gkd || null, pe: W.clubs[M.h].tactic.perda || null, cz: W.clubs[M.h].tactic.cruz || null, star: M.star ? M.star.h : null, s: W.clubs[M.h].tactic.style, p: W.clubs[M.h].tactic.pass, t: W.clubs[M.h].tactic.tempo, w: W.clubs[M.h].tactic.width, l: W.clubs[M.h].tactic.line, pr: !!W.clubs[M.h].tactic.press }, aty: { ck: W.clubs[M.a].tactic.ckR || null, ckT: W.clubs[M.a].tactic.ck || null, mk: W.clubs[M.a].tactic.mk === 'sim' ? 1 : 0, gk: W.clubs[M.a].tactic.gkd || null, pe: W.clubs[M.a].tactic.perda || null, cz: W.clubs[M.a].tactic.cruz || null, star: M.star ? M.star.a : null, s: W.clubs[M.a].tactic.style, p: W.clubs[M.a].tactic.pass, t: W.clubs[M.a].tactic.tempo, w: W.clubs[M.a].tactic.width, l: W.clubs[M.a].tactic.line, pr: !!W.clubs[M.a].tactic.press }, hp: E.clubXY(W.clubs[M.h]), ap: E.clubXY(W.clubs[M.a]), hsl: E.clubSlots(W.clubs[M.h]), asl: E.clubSlots(W.clubs[M.a]),
          ev: M.ev.map(e => ({ m: e.m, t: e.t, s: e.s, n: P(e.p) ? P(e.p).n : '?', as: e.as && P(e.as) ? P(e.as).n : null, o: e.o && P(e.o) ? P(e.o).n : null, r: e.r, two: e.two, k: e.k || null, z: e.z || null, b: e.b || 0, why: e.why || null, var: e.var || 0, f: e.f && P(e.f) ? P(e.f).n : null, og: e.og || null, sd: e.sd || null, pa: e.pa && P(e.pa) ? P(e.pa).n : null, hd: e.hd || 0, rt: e.rt || null, tat: e.tat || 0, ss: e.ss || 0, tp: e.tp || null, ogl: e.ogl || 0, by: e.by && P(e.by) ? P(e.by).n : null })) };
      }
    }
    const club = me ? {
      id: me.id, name: me.name, short: me.short, lg: me.lg, c1: me.c1, c2: me.c2, std: me.std, cap: me.cap, rep: Math.round(me.rep), cash: me.cash, ticket: me.ticket, train: me.train, acad: me.acad,
      tactic: me.tactic, slots: E.clubSlots(me), xy: E.clubXY(me), xfit: me.xi.map((id, k) => W.players[id] ? Math.round(E.fitPos(E.ppOf(W.players[id]), E.clubSlots(me)[k]) * 100) : 0),
      fns: me.xi.map((id, k) => { const p = W.players[id], pp = k === 0 ? 'GOL' : E.clubSlots(me)[k]; if (!p || !E.ROLES[pp]) return null; return { r: E.fnAt(me, k), tr: E.traits(p).map(t => E.TRAIT_N[t]), opts: E.ROLES[pp].map(([key, n, dsc]) => [key, n, dsc, Math.round((E.roleFit(p, key) - 1) * 1000) / 10]) }; }), autoSub: !!me.autoSubPref, xi: me.xi, bench: me.bench, build: me.build, fin: me.fin,
      dir: (FB.ensure(W, me), FB.view(W, me)),
      board: Math.round(me.board), fans: Math.round(me.fans), fam: Math.round(E.famLevel(me) * 100), piN: E.PI_N, goal: me.goal, sum: me.sum || null, press: me.press || null,
      scout: me.scout ? { pend: me.scout.pend.map(x => ({ pid: x.pid, n: W.players[x.pid] ? W.players[x.pid].n : '?', cl: W.players[x.pid] ? W.players[x.pid].cl : null })), trip: me.scout.trip, nrep: Object.keys(me.scout.rep).length,
        found: (me.scout.found || []).map(id => W.players[id]).filter(p => p && p.cl).map(p => ({ id: p.id, n: p.n, nat: E.natOf(p, W), pos: p.pos, pp: p.pp || p.pos, age: p.age, ovr: Math.round(p.ovr), pot: Math.round(p.pot), cl: p.cl, val: E.valueOf(p), note: me.scout.rep[p.id] ? me.scout.rep[p.id].note : '' })) } : null,
      loans: one('loaned', () => Object.values(W.players).filter(p => p.loan)).filter(p => p.loan.from === me.id).map(p => ({ ...pl(p), on: p.cl })),
      order: me.squad.slice(), // ordem salva do elenco (a lista 'fora' da tática segue ela)
      squad: me.squad.map(P).sort(posSort).map(pl), youth: me.youth.map(P).sort(posSort).map(p => ({ ...pl(p), tp: p.tp ? { f: p.tp.f, i: p.tp.i, to: p.tp.to || null, pr: Math.round(p.tp.pr || 0), m: p.tp.m || null, done: p.tp.done || null } : { f: 'eq', i: 2 }, ys: Math.round((p.ys || 0) * 10) / 10, sx: Math.max(0, (p.tsr || 0) - (W.season * 100 + W.round)), ptb: p.ptb || 0, jo: p.jo ? 1 : 0, opts: PPS.filter(to => E.posOk(p.pp || p.pos, to)) })),
      tryout: me.tryout ? { r: me.tryout.r, lvl: me.tryout.lvl, list: me.tryout.list.map(x => ({ n: x.n, pp: x.pp, pos: x.pos, age: x.age, ovr: x.ovr, lo: x.lo, hi: x.hi, nat: x.nat, fee: x.fee, signed: !!x.signed })) } : null, tryNow: me.tryR === W.round,
      cal: W.fixtures[me.lg].map((games, r) => { const k = games.findIndex(g => g.includes(me.id)); const g = games[k]; if (!g) return ['-', null, null, null]; const x = W.results[me.lg][r] && W.results[me.lg][r][k]; return [g[0] === me.id ? 'c' : 'f', g[0] === me.id ? g[1] : g[0], x ? (g[0] === me.id ? x[0] : x[1]) : null, x ? (g[0] === me.id ? x[1] : x[0]) : null]; })
    } : null;
    const offers = me ? W.offers.filter(o => o.to === me.id || o.from === me.id).map(o => ({ ...o, pn: P(o.pid) ? P(o.pid).n : '?', povr: P(o.pid) ? Math.round(P(o.pid).ovr) : 0, sn: o.swap && P(o.swap) ? P(o.swap).n : null, mine: o.from === me.id })) : [];
    return {
      id: this.id, game: this.game, name: this.name, you, phase: this.phase, hostPid: this.hostPid, isHost: you !== -1 && you === this.hostSeat(),
      season: W.season, round: W.round, rounds: ROUNDS, office: this.office, speed: this.speed, officeLeft: this.phase === 'office' && this.office !== 0 ? Math.max(0, Math.min(this.officeEnd, this.lastAct + IDLE * SCALE) - Date.now()) : 0,
      idleSoon: this.phase === 'office' && this.office !== 0 && this.lastAct + IDLE * SCALE < this.officeEnd, more: this.more || 0, tickDur: this.tickDur || SPEED[this.speed], halfLeft: this.phase === 'half' ? Math.max(0, this.halfEnd - Date.now()) : 0, halfReady: this.halfReady ? [...this.halfReady] : [],
      canSkip: this.canSkip(), skipping: this.skipOn && this.live ? [this.all().filter(M => M.done).length, this.all().length] : null,
      win: { open: E.windowOpen(W.round), last: E.lastDay(W.round), left: E.windowOpen(W.round) ? (W.round <= 5 ? 5 - W.round : 23 - W.round) : 0, next: E.nextWindow(W.round) },
      gal: Object.entries(W.mgrInfo || {}).map(([pid, x]) => ({ pid, name: x.name, titles: x.titles || [], hist: (x.hist || []).slice(0, 12), club: W.managers[pid] || null })),
      ready: [...this.ready], need: this.phase === 'office' ? this.needReady() : [], career: W.id, kind: this.kind || 'league',
      cups: W.cups && W.cups.season === W.season ? this.cupView(me) : null,
      dom: W.dom && W.dom.season === W.season ? this.domView(me) : null,
      xc: this.xView(me), xk: this.kind === 'x' ? this.xk : null, xname: this.kind === 'x' ? E.xName(W, this.xk) : null, xstage: this.kind === 'x' ? E.xStage(W, this.xk) : null,
      logos: this.hooks.logoVer ? this.hooks.logoVer() : {},
      bgs: this.hooks.bgVer ? this.hooks.bgVer() : {},
      myNext: me ? this.myNext(me) : null,
      ccal: me ? this.cupCal(me) : [],
      clubs: one('clubs', () => Object.values(W.clubs).map(c => [c.id, c.lg, c.name, c.short, c.c1, c.c2, Math.round(c.rep), c.mgr ? c.mgrName || '?' : null, c.std, c.cap])),
      tables: one('tables', () => Object.fromEntries(Object.keys(LEAGUES).map(lg => [lg, tab(lg)]))), live, mine, club, offers, lastRes: this.lastRes,
      jobs: you >= 0 && W.jobs && W.jobs[this.seats[you].pid] ? W.jobs[this.seats[you].pid].map(o => { const x = W.clubs[o.cl]; return { cl: o.cl, name: x.name, lg: x.lg, rep: x.rep, exp: o.r + 4, cash: x.cash, goal: x.goal ? x.goal.t : '' }; }) : [],
      next: W.round < ROUNDS ? Object.fromEntries(Object.keys(LEAGUES).map(lg => [lg, W.fixtures[lg][W.round]])) : null,
      news: W.news.slice(0, 40).filter(n => !n.cl || (me && n.cl === me.id) || /contratou|vendeu|técnico|campeão|inaugurou/.test(n.t)).slice(0, 30),
      mgrs: Object.entries(W.managers).map(([pid, cid]) => ({ pid, club: cid, name: W.clubs[cid].mgrName || (W.mgrInfo && W.mgrInfo[pid] ? W.mgrInfo[pid].name : '?') })),
      seats: this.seats.map(p => (p ? { ...this.seatInfo(p), club: W.managers[p.pid] || null, ready: this.ready.has(p.pid) } : null)),
      ev: this.ev, ...this.common()
    };
  }
  cupView(me) {
    const W = this.W, C = W.cups, f2 = E.cupFmt2(W), days = E.cupDays(W), stages = E.cupStages(W);
    const v = { day: C.day, stage: stages[C.day] || 'Copas encerradas', days, stages, fmt: f2 ? 2 : 1 };
    for (const k of E.cupKeys(W)) {
      const cup = C[k], row = id => { const t = cup.tab[id]; return [id, t.P, t.W, t.D, t.L, t.GF, t.GA, t.Pts]; };
      v[k] = { name: E.CUPS[k].name, ico: E.CUPS[k].ico, res: cup.res, qf: cup.qf, sf: cup.sf, f: cup.f, champ: cup.champ, out: cup.out, mine: !!(me && cup.teams.includes(me.id)) };
      if (cup.groups) { v[k].groups = cup.groups.map((g, gi) => E.groupTable(cup, gi).map(row)); v[k].gfix = cup.gfix; }
      if (f2) { v[k].first = cup.first; v[k].nmd = cup.nmd; v[k].grp = !!cup.grp; v[k].po = cup.po; v[k].r16 = cup.r16; if (!cup.grp) { v[k].lp = E.lpTable(cup).map(row); v[k].lpfix = cup.lpfix; } }
    }
    return v;
  }
  domView(me) {
    const D = this.W.dom, v = { day: D.day, stage: E.DSTAGE[D.day] || 'Copas encerradas', days: E.DOM_DAYS, stages: E.DSTAGE };
    for (const lg of Object.keys(E.DOMS)) { const c = D[lg]; if (!c) continue; v[E.DOMS[lg].key] = { name: E.DOMS[lg].name, lg, venue: E.DOMS[lg].venue, rounds: c.rounds, seeded: c.seeded, champ: c.champ, out: c.out, mine: !!(me && me.lg === lg && c.out[me.id] == null) }; }
    return v;
  }
  // jogos de copa do clube na temporada (para o calendário): os que já foram, o da noite atual e as próximas noites enquanto estiver vivo
  cupCal(me) {
    const W = this.W, out = [];
    const C = W.cups;
    if (C && C.season === W.season) for (const k of E.cupKeys(W)) {
      const cup = C[k]; if (!cup.teams.includes(me.id)) continue;
      const f2 = E.cupFmt2(W), days = E.cupDays(W);
      for (let d = 0; d < days.length; d++) {
        const ph = f2 ? E.cupPhase(cup, d) : null; if (f2 && !ph) continue;
        const base = { r: days[d], comp: k, stage: E.cupStage(W, k, d) };
        if (d < C.day) { const g = (cup.res[d] || []).find(x => x[0] === me.id || x[1] === me.id); if (g) out.push({ ...base, opp: g[0] === me.id ? g[1] : g[0], home: g[0] === me.id, gf: g[0] === me.id ? g[2] : g[3], ga: g[0] === me.id ? g[3] : g[2] }); }
        else if (cup.out[me.id] == null && !cup.champ) {
          const g = d === C.day && E.cupDue(W) ? E.cupGames(W).find(x => x.h === me.id || x.a === me.id) : null;
          if (g) { out.push({ ...base, opp: g.h === me.id ? g.a : g.h, home: g.h === me.id && !g.neutral, neutral: !!g.neutral }); continue; }
          if (!(d > C.day || !E.cupDue(W))) continue;
          if (!f2) { const f = d < 6 && cup.gfix[d] ? cup.gfix[d].find(x => x[0] === me.id || x[1] === me.id) : null; out.push(f ? { ...base, opp: f[0] === me.id ? f[1] : f[0], home: f[0] === me.id } : { ...base, opp: null }); continue; }
          if (ph.t === 'lp') { const fx = (cup.grp ? cup.gfix : cup.lpfix)[ph.md].find(x => x[0] === me.id || x[1] === me.id); out.push(fx ? { ...base, opp: fx[0] === me.id ? fx[1] : fx[0], home: fx[0] === me.id } : { ...base, opp: null }); continue; }
          // mata-mata: se a fase já foi montada, só quem está nela joga; se não, o adversário ainda é desconhecido
          const built = ph.t === 'f' ? cup.f : (cup[ph.t] || []).length ? cup[ph.t] : null;
          if (ph.t === 'po' && !built) continue;
          if (built) { const t = ph.t === 'f' ? built : built.find(x => x.a === me.id || x.b === me.id); if (!t || (t.a !== me.id && t.b !== me.id)) continue; const o = t.a === me.id ? t.b : t.a; out.push({ ...base, opp: o, home: ph.t === 'f' ? false : ph.leg ? t.a === me.id : t.b === me.id, neutral: ph.t === 'f' }); }
          else out.push({ ...base, opp: null });
        }
      }
    }
    const D = W.dom, dc = D && D.season === W.season ? D[me.lg] : null;
    if (dc) {
      const DR = [0, 1, 2, 3, 3, 4];
      for (let d = 0; d < E.DOM_DAYS.length; d++) {
        const base = { r: E.DOM_DAYS[d], comp: E.DOMS[me.lg].key, stage: E.DSTAGE[d] }, ties = dc.rounds[DR[d]] || [], t = ties.find(x => x.a === me.id || x.b === me.id);
        if (d < D.day) { if (t) { const leg = t.legs[d === 4 ? 1 : 0]; if (leg) out.push({ ...base, opp: t.a === me.id ? t.b : t.a, gf: t.a === me.id ? leg[0] : leg[1], ga: t.a === me.id ? leg[1] : leg[0], pen: d !== 3 && t.pen ? (t.a === me.id ? t.pen : [t.pen[1], t.pen[0]]) : null }); } }
        else if (dc.out[me.id] == null && !dc.champ) {
          if (d === 0 && ties.length && !t) continue; // cabeça de chave pula a 1ª fase
          const g = d === D.day && E.domDue(W) ? E.domGames(W).find(x => x.h === me.id || x.a === me.id) : null;
          if (g) out.push({ ...base, opp: g.h === me.id ? g.a : g.h, home: g.h === me.id && !g.neutral, neutral: !!g.neutral });
          else if (t && !t.legs[d === 4 ? 1 : 0]) out.push({ ...base, opp: t.a === me.id ? t.b : t.a });
          else out.push({ ...base, opp: null });
        }
      }
    }
    // Championship no meio de semana (e play-off), FA Cup, Copa Intercontinental e Mundial de Clubes
    const vs = (base, h, a, gh, ga, neutral) => ({ ...base, opp: h === me.id ? a : h, home: h === me.id && !neutral, neutral: !!neutral, ...(gh != null ? { gf: h === me.id ? gh : ga, ga: h === me.id ? ga : gh } : {}) });
    const M = W.mid;
    if (M && M.season === W.season && me.lg === 'ch') {
      M.fix.forEach((fx, k) => { const i = fx.findIndex(([h, a]) => h === me.id || a === me.id); if (i < 0) return; const [h, a] = fx[i], r = M.res[k] && M.res[k][i]; out.push(vs({ r: E.CH_MID[k], comp: 'ch', mid: 1, stage: E.midStage(k) }, h, a, r ? r[0] : null, r ? r[1] : null)); });
    }
    if (M && M.season === W.season && M.po) {
      const n = E.CH_MID.length;
      M.po.sf.forEach(t => { if (t.a !== me.id && t.b !== me.id) return; [[n, t.b, t.a, 0], [n + 1, t.a, t.b, 1]].forEach(([d, h, a, li]) => { const l = t.legs[li]; out.push(vs({ r: E.MID_DAYS[d], comp: 'po', stage: E.midStage(d) }, h, a, l ? (h === t.a ? l[0] : l[1]) : null, l ? (h === t.a ? l[1] : l[0]) : null)); }); });
      const f = M.po.f; if (f && (f.a === me.id || f.b === me.id)) { const l = f.legs[0]; out.push(vs({ r: E.MID_DAYS[n + 2], dd: 3, comp: 'po', stage: E.midStage(n + 2) }, f.a, f.b, l ? l[0] : null, l ? l[1] : null, true)); }
    }
    const F = W.faPool;
    if (F && F.season === W.season && E.FA_CUP.lgs.includes(me.lg)) {
      for (let d = 0; d < E.FA_DAYS.length; d++) {
        const base = { r: E.FA_DAYS[d], comp: 'fa', stage: E.FA_STAGE[d] }, t = (F.rounds[d] || []).find(x => x.a === me.id || x.b === me.id);
        if (t) { const l = t.legs[0]; out.push({ ...vs(base, t.a, t.b, l ? l[0] : null, l ? l[1] : null, d >= 4), pen: t.pen ? (t.a === me.id ? t.pen : [t.pen[1], t.pen[0]]) : null }); }
        else if (d >= F.day && F.out[me.id] == null && !F.champ && !(d === 0 && F.seeded.includes(me.id))) out.push({ ...base, opp: null });
      }
    }
    const I = W.ic;
    if (I && I.season === W.season) I.ties.forEach((t, d) => { if (t && (t.a === me.id || t.b === me.id)) { const l = t.legs[0]; out.push(vs({ r: E.IC_DAYS[d], dd: d === 2 ? 3 : 0, comp: 'ic', stage: E.IC_STAGE[d] }, t.a, t.b, l ? l[0] : null, l ? l[1] : null, true)); } });
    const C2 = W.cwc;
    if (C2 && C2.season === W.season && C2.teams.includes(me.id)) {
      C2.gfix.forEach((fx, d) => { const f = fx.find(x => x[0] === me.id || x[1] === me.id); if (!f) return; const r = (C2.res[d] || []).find(x => x[0] === f[0] && x[1] === f[1]); out.push(vs({ r: 0, dd: -(7 - d) * 4, comp: 'cwc', stage: E.CWC_STAGE[d] }, f[0], f[1], r ? r[2] : null, r ? r[3] : null, true)); });
      C2.ko.forEach((ts, d) => { const t = ts && ts.find(x => x.a === me.id || x.b === me.id); if (t) { const l = t.legs[0]; out.push(vs({ r: 0, dd: -(7 - d) * 4, comp: 'cwc', stage: E.CWC_STAGE[d] }, t.a, t.b, l ? l[0] : null, l ? l[1] : null, true)); } });
    }
    return out;
  }
  // FA Cup, play-off da Championship, Copa Intercontinental e Mundial de Clubes (aba Copas / Tabela)
  xView(me) {
    const W = this.W, v = {};
    if (W.faPool && W.faPool.season === W.season) v.fa = { name: E.FA_CUP.name, day: W.faPool.day, days: E.FA_DAYS, stages: E.FA_STAGE, rounds: W.faPool.rounds, seeded: W.faPool.seeded, champ: W.faPool.champ, out: W.faPool.out, mine: !!(me && E.FA_CUP.lgs.includes(me.lg)) };
    if (W.mid && W.mid.season === W.season) v.po = { day: W.mid.day, n: E.CH_MID.length, po: W.mid.po, mid: E.CH_MID };
    if (W.ic && W.ic.season === W.season) v.ic = { name: E.WCUPS.ic.name, day: W.ic.day, days: E.IC_DAYS, stages: E.IC_STAGE, conf: W.ic.conf, pre: W.ic.pre, ties: W.ic.ties, champ: W.ic.champ, ucl: W.ic.ucl || null, lib: W.ic.lib || null };
    if (W.cwc && W.cwc.season === W.season) { const C = W.cwc; v.cwc = { name: E.WCUPS.cwc.name, day: C.day, stages: E.CWC_STAGE, teams: C.teams, groups: C.groups.map((g, gi) => E.cwcGroup(C, gi).map(id => { const t = C.tab[id]; return [id, t.P, t.W, t.D, t.L, t.GF, t.GA, t.Pts]; })), gfix: C.gfix, res: C.res, ko: C.ko, champ: C.champ, mine: !!(me && C.teams.includes(me.id)) }; }
    v.hist = (W.wcHist || []).slice(0, 12);
    v.conf = Object.fromEntries(Object.values(W.clubs).filter(c => c.lg === 'wd').map(c => [c.id, c.conf]));
    return v;
  }
  // próximo jogo do clube (liga ou copa)
  myNext(me) {
    const W = this.W;
    if (E.domDue(W)) { const g = E.domGames(W).find(x => x.h === me.id || x.a === me.id); if (g) return { comp: g.cup, opp: g.h === me.id ? g.a : g.h, home: g.h === me.id && !g.neutral, neutral: !!g.neutral, stage: E.DSTAGE[W.dom.day] }; }
    if (E.cupDue(W)) { const g = E.cupGames(W).find(x => x.h === me.id || x.a === me.id); if (g) return { comp: g.cup, opp: g.h === me.id ? g.a : g.h, home: g.h === me.id && !g.neutral, neutral: !!g.neutral, stage: E.cupStage(W, g.cup, W.cups.day) }; }
    { const xk = E.xDue(W); if (xk) { const g = E.xGames(W, xk).find(x => x.h === me.id || x.a === me.id); if (g) return { comp: g.cupk || g.lg, opp: g.h === me.id ? g.a : g.h, home: g.h === me.id && !g.neutral, neutral: !!g.neutral, stage: g.stage }; } }
    if (W.round >= ROUNDS) return null;
    // liga menor tem rodada de folga: mostra o próximo jogo de verdade
    for (let r = W.round; r < ROUNDS; r++) {
      const x = W.fixtures[me.lg] && W.fixtures[me.lg][r] && W.fixtures[me.lg][r].find(f => f.includes(me.id)); /* v222: clube sem tabela de liga não derruba mais */
      if (x) return { comp: me.lg, opp: x[0] === me.id ? x[1] : x[0], home: x[0] === me.id, stage: r === W.round ? `Rodada ${r + 1}` : `Rodada ${r + 1} (folga na ${W.round + 1})`, rest: r !== W.round };
    }
    return null;
  }
  summary() { const n = Object.keys(this.W.managers).length; return { ...super.summary(), career: this.W.id, season: this.W.season, round: this.W.round, mgrs: n, free: Object.values(this.W.clubs).filter(c => !E.GUEST[c.lg]).length - n }; }
}
const PPS = ['GOL', 'LD', 'ZAG', 'LE', 'VOL', 'MC', 'MEI', 'MD', 'ME', 'PD', 'PE', 'SA', 'CA'];
const ORD = Object.fromEntries(PPS.map((x, i) => [x, i]));
function clamp01(v) { return Math.max(30, Math.min(99, v)); }
function posSort(a, b) { return (ORD[a.pp] != null ? ORD[a.pp] : 5) - (ORD[b.pp] != null ? ORD[b.pp] : 5) || b.ovr - a.ovr; }
// potencial dos outros clubes aparece só como faixa (olheiro)
function potBand(p) { const v = Math.round(p.pot); return v >= 88 ? '88+' : v >= 82 ? '82-87' : v >= 76 ? '76-81' : v >= 70 ? '70-75' : '<70'; }

module.exports = { FutTable, OFFICE, SPEED };
