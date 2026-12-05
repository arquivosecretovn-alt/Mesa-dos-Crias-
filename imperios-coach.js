// Impérios: dicas interativas. Olha o estado da partida de quem está jogando e mostra UMA dica por vez,
// na hora certa (início da vez, mão cheia, mercado, ataque com vantagem, território ameaçado, batalha,
// remanejar...). Cada dica aparece poucas vezes; dá para desligar no próprio balão.
import { card } from './imperios-ui.js';
import { esc } from './stage.js';
import { play } from './sound.js';

const KEY = 'mdc_imp_dicas';
const on = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
const setOn = v => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* sem espaço */ } };

let shown = {}, lastAt = 0, cur = null, gameKey = null, hideT = null;

function box() {
  let el = document.getElementById('imp-coach');
  if (!el) {
    el = document.createElement('div');
    el.id = 'imp-coach';
    el.className = 'imp-coach';
    document.body.appendChild(el);
    // o balão não deixa o toque passar para o mapa
    ['pointerdown', 'mousedown', 'touchstart'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
    el.addEventListener('click', e => {
      e.stopPropagation();
      const b = e.target.closest('[data-co]');
      if (!b) return;
      if (b.dataset.co === 'off') { setOn(false); hide(); return; }
      hide();
    });
  }
  return el;
}
function hide() { const el = document.getElementById('imp-coach'); if (el) el.classList.remove('show'); cur = null; clearTimeout(hideT); }

function show(id, html, max = 1) {
  shown[id] = (shown[id] || 0) + 1;
  cur = id; lastAt = Date.now();
  const el = box();
  el.innerHTML = `<div class="co-ico">💡</div><div class="co-txt"><small>DICA</small><p>${html}</p></div>
    <div class="co-btns"><button type="button" class="co-b" data-co="ok">Entendi</button><button type="button" class="co-b off" data-co="off" title="Desligar as dicas do Impérios">Desligar dicas</button></div>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  play('pop');
  clearTimeout(hideT); hideT = setTimeout(hide, 10000);
}

// regras: cada uma diz se vale agora e o texto; a primeira que valer (e que ainda não cansou) aparece
function rules(v, st, T, ADJ, MAP) {
  const I = st.imp, me = I && I.me, my = st.you, R = [];
  if (!I || my < 0) return R;
  const own = st.own, arm = st.arm;
  const mine = own.map((o, i) => (o === my ? i : -1)).filter(i => i >= 0);
  const hand = me ? me.hand.map(h => ({ ...h, c: card(h.id) })) : [];
  const armies = hand.filter(h => h.c && h.c.tipo === 'exercito');
  const tactics = hand.filter(h => h.c && h.c.tipo === 'tatica');
  const res = hand.filter(h => h.c && h.c.tipo === 'recurso');
  const b = I.bt;

  // batalha: o mais importante, aparece na hora
  if (b && b.side && b.step === 'pick') {
    if (b.side === 'd') R.push(['def', `Você está sendo atacado! Escolha cartas de exército para <b>defender</b>: cada uma soma no seu dado (a mais forte no maior). Empate é seu.`, 3]);
    else R.push(['pick', `Escolha de 1 a 3 cartas de exército, uma por dado. A mais forte soma no maior dado. <b>Só vai para o descarte a carta cujo dado perder</b>; as outras voltam para a mão.`, 3]);
    return R;
  }
  if (b && b.side && b.step === 'react') {
    const bt = tactics.filter(h => h.c.when === 'battle' || h.c.when === 'both');
    if (bt.length) R.push(['react', `Janela de reação: você tem <b>${bt.map(h => esc(h.c.nome)).join(', ')}</b>. Use antes da revelação para mexer nos dados.`, 2]);
    return R;
  }
  if (st.phase !== 'playing' || !st.myTurn) {
    // fora da vez: avisa ameaça uma vez ou outra
    const danger = mine.map(i => ({ i, e: ADJ[i].filter(j => own[j] >= 0 && own[j] !== my).reduce((a, j) => Math.max(a, arm[j]), 0) })).filter(x => x.e >= arm[x.i] + 3).sort((a, c) => (c.e - arm[c.i]) - (a.e - arm[a.i]))[0];
    if (danger) R.push(['threat', `Fique de olho: <b>${esc(T[danger.i].name)}</b> (${arm[danger.i]}) tem um vizinho com ${danger.e} exércitos. Na sua vez, reforce ou construa uma Muralha (+2 no maior dado da defesa).`, 2]);
    return R;
  }

  if (st.stage === 'reinforce') {
    if (st.round <= 2) R.push(['reinf', `Distribua seus reforços tocando nos seus territórios (use +1, +3 ou Tudo). Coloque na <b>fronteira</b>, onde o inimigo encosta.`, 1]);
    if (me && me.actions < (I.rules ? I.rules.actions : 2) && armies.length) R.push(['recruit', `Você tem ${armies.length} carta${armies.length > 1 ? 's' : ''} de exército. Em <b>🃏 Mão</b>, toque numa e depois num território seu para <b>recrutar</b> (gasta 1 ação). Guarde as mais fortes para as batalhas.`, 2]);
    if (res.length) R.push(['res', `Cartas de recurso (${res.map(h => esc(h.c.nome)).join(', ')}) dão ouro <b>sem gastar ação</b>: jogue na hora que precisar.`, 2]);
    if (me && !me.bought && I.shop && I.shop.some(x => x.cost <= (I.seats[my] || {}).gold)) {
      const best = I.shop.filter(x => x.cost <= I.seats[my].gold).map(x => card(x.id)).sort((a, c) => (c.pw || 0) - (a.pw || 0))[0];
      if (best) R.push(['shop', `Dá para comprar <b>${esc(best.nome)}</b> no mercado (até 2 compras por vez; as 5 cartas trocam a cada vez).`, 2]);
    }
    if (hand.length >= 6) R.push(['full', `Mão com ${hand.length} cartas (máximo 7). Use ou descarte as fracas, senão o excesso vai para o descarte sozinho.`, 2]);
    R.push(['stance', `Antes de atacar, escolha a <b>postura</b>: ⚔️ Ofensiva (+1 no maior dado atacando), ⚖️ Equilibrada ou 🛡️ Defensiva (não ataca, +1 na defesa e recruta +1).`, 1]);
    // continente quase fechado
    const near = Object.keys(MAP.cont).map(k => { const all = T.map((t, i) => (t.cont === k ? i : -1)).filter(i => i >= 0); const miss = all.filter(i => own[i] !== my); return { k, all, miss }; })
      .filter(x => x.miss.length === 1 && x.all.length > 2)[0];
    if (near) R.push(['cont-' + near.k, `Falta só <b>${esc(T[near.miss[0]].name)}</b> para dominar ${esc(MAP.cont[near.k].name)} (+${MAP.cont[near.k].bonus} exércitos por vez).`, 1]);
  }

  if (st.stage === 'attack') {
    if (me && me.stance === 'def') R.push(['stdef', `Você está na postura 🛡️ Defensiva: nesta vez não dá para atacar. Mude a postura se quiser partir para cima.`, 2]);
    const opp = [];
    mine.forEach(i => { if (arm[i] < 3) return; ADJ[i].forEach(j => { if (own[j] >= 0 && own[j] !== my && arm[i] >= arm[j] * 2 + 1) opp.push({ i, j, r: arm[i] - arm[j] }); }); });
    opp.sort((a, c) => c.r - a.r);
    if (opp[0]) R.push(['adv', `Boa chance: <b>${esc(T[opp[0].i].name)}</b> (${arm[opp[0].i]}) contra <b>${esc(T[opp[0].j].name)}</b> (${arm[opp[0].j]}). Toque no seu território e depois no alvo.`, 3]);
    if (armies.length === 0) R.push(['noarmy', `Sem cartas de exército na mão, seus dados vão sem bônus. Compre no mercado ou espere a próxima vez para ataques arriscados.`, 1]);
    R.push(['stop', `Terminou de atacar? Toque em <b>⏹ Parar ataque…</b> e confirme para remanejar.`, 1]);
  }

  if (st.stage === 'fortify' && me) {
    if (me.moveBlock) R.push(['mvno', `${esc(me.moveBlock)} Toque em <b>Encerrar vez</b> para passar.`, 2]);
    else if (!me.moveOpen && !me.moveFree) R.push(['mv', `Remanejar: o 1º movimento custa 1 ação e 1🪙; depois disso os outros desta vez são de graça. Puxe tropas do interior para a fronteira.`, 2]);
    else R.push(['mvfree', `Remanejamento liberado: mova quanto quiser nesta vez e depois toque em <b>Encerrar vez</b>.`, 1]);
  }
  return R;
}

export function update(v, st, T, ADJ, MAP) {
  if (!st || !st.imp || st.versao !== 'imperios') { hide(); return; }
  const key = st.id + ':' + (st.handId || 0);
  if (key !== gameKey) { gameKey = key; shown = {}; }
  if (!on()) return;
  const list = rules(v, st, T, ADJ, MAP);
  // dica atual que deixou de valer some
  if (cur && !list.some(r => r[0] === cur)) hide();
  const urgent = list[0] && ['def', 'pick', 'react'].includes(list[0][0]);
  if (cur || (!urgent && Date.now() - lastAt < 9000)) return;
  const next = list.find(([id, , max]) => (shown[id] || 0) < max);
  if (next) show(next[0], next[1], next[2]);
}

// botão para religar (aparece no painel de dicas 💡 do jogo)
export const enable = () => { setOn(true); shown = {}; };
export const isOn = on;
