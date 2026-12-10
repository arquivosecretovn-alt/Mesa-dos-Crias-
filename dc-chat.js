// DC dos Crias: chat de texto de cada sala (texto, fotos, GIFs e figurinhas), estilo Discord.
// O servidor guarda as últimas 80 mensagens de cada sala; as fotos ficam guardadas até o servidor reiniciar.

export const STICKERS = [
  { id: 'bora', e: '🔥', t: 'BORA!', c: '#ff7a2f' },
  { id: 'kkk', e: '😂', t: 'KKKKKK', c: '#f4c95d' },
  { id: 'gg', e: '🏆', t: 'GG', c: '#3ec46d' },
  { id: 'rapaz', e: '😳', t: 'RAPAAAZ', c: '#ff5d8f' },
  { id: 'cria', e: '😎', t: 'É CRIA', c: '#5865f2' },
  { id: 'chora', e: '😭', t: 'CHORA', c: '#4cc3ff' },
  { id: 'allin', e: '🃏', t: 'ALL IN', c: '#e63946' },
  { id: 'truco', e: '✊', t: 'TRUCO!', c: '#ffb703' },
  { id: 'dormir', e: '😴', t: 'VAI DORMIR', c: '#8e7dff' },
  { id: 'sacanagem', e: '🤨', t: 'TÁ DE SACANAGEM', c: '#ff8c42' },
  { id: 'segue', e: '⚽', t: 'SEGUE O JOGO', c: '#2ec4b6' },
  { id: 'paga', e: '💸', t: 'PAGA!', c: '#43aa8b' },
  { id: 'tmj', e: '🤝', t: 'TMJ', c: '#90be6d' },
  { id: 'brabo', e: '💪', t: 'BRABO', c: '#f94144' },
  { id: 'suspeito', e: '👀', t: 'SUSPEITO', c: '#b5179e' },
  { id: 'foimal', e: '🙏', t: 'FOI MAL', c: '#adb5bd' },
  { id: 'e-fire', e: '🔥' }, { id: 'e-skull', e: '💀' }, { id: 'e-cry', e: '🥹' }, { id: 'e-salute', e: '🫡' },
  { id: 'e-clown', e: '🤡' }, { id: 'e-goat', e: '🐐' }, { id: 'e-eyes', e: '👀' }, { id: 'e-heart', e: '❤️‍🔥' }
];
const STK = Object.fromEntries(STICKERS.map(s => [s.id, s]));
const stickerHTML = id => {
  const s = STK[id]; if (!s) return '<span class="stk stk-x">?</span>';
  return s.t ? `<span class="stk" style="--sc:${s.c}"><i>${s.e}</i><b>${s.t}</b></span>` : `<span class="stk stk-e"><i>${s.e}</i></span>`;
};

// foto do aparelho → JPEG leve (GIF vai do jeito que está, para continuar animado)
async function compress(file) {
  if (file.type === 'image/gif') {
    if (file.size > 2.8e6) throw new Error('GIF grande demais (até 2,8 MB).');
    return await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
  }
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('Não deu para abrir essa imagem.');
  const max = 1600, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.85, 0.75, 0.6, 0.45]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 2.6e6) return d; }
  throw new Error('Imagem grande demais.');
}

const time = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const day = t => { const d = new Date(t), n = new Date(); const y = new Date(n - 864e5); return d.toDateString() === n.toDateString() ? 'Hoje' : d.toDateString() === y.toDateString() ? 'Ontem' : d.toLocaleDateString('pt-BR'); };
const isImgUrl = u => /^https:\/\/\S+\.(gif|webp|png|jpe?g)(\?\S*)?$/i.test(u) || /^https:\/\/(media\d*\.giphy\.com|i\.giphy\.com|media\.tenor\.com|i\.imgur\.com)\/\S+$/i.test(u);

export function initDCChat(o) {
  const { socket, emit, toast, esc, avatarHTML, me, visible, onUnread } = o;
  const msgs = new Map(), loaded = new Set();
  let ch = null, root = null, gifOn = null, pane = null;
  const unread = new Map();
  let seen = {}; try { seen = JSON.parse(localStorage.getItem('mdc_dcseen') || '{}'); } catch { /* */ }
  const markSeen = c => { const l = msgs.get(c) || []; seen[c] = l.length ? l[l.length - 1].t : Date.now(); unread.set(c, 0); try { localStorage.setItem('mdc_dcseen', JSON.stringify(seen)); } catch { /* */ } onUnread(); };
  const linkify = t => esc(t).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  const emojiOnly = t => /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\s){1,12}$/u.test(t) && !/\d/.test(t);

  function body(m) {
    const parts = [];
    if (m.text) {
      const tt = m.text.trim();
      if (isImgUrl(tt)) parts.push(`<img class="dcm-gif" src="${esc(tt)}" loading="lazy" alt="GIF" data-big="${esc(tt)}">`);
      else parts.push(`<div class="dcm-t ${emojiOnly(tt) ? 'big' : ''}">${linkify(m.text)}</div>`);
    }
    if (m.img) parts.push(`<img class="dcm-img" src="${esc(m.img)}" loading="lazy" alt="foto" data-big="${esc(m.img)}" onerror="this.outerHTML='<div class=&quot;dcm-exp&quot;>🖼️ foto expirou</div>'">`);
    if (m.gif) parts.push(`<img class="dcm-gif" src="${esc(m.gif)}" loading="lazy" alt="GIF" data-big="${esc(m.gif)}">`);
    if (m.st) parts.push(`<div class="dcm-st">${stickerHTML(m.st)}</div>`);
    return parts.join('');
  }
  function renderList(keepScroll) {
    if (!root) return;
    const box = root.querySelector('#dcc-list'), l = msgs.get(ch) || [];
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    let h = '', prev = null, lastDay = '';
    for (const m of l) {
      const d = day(m.t);
      if (d !== lastDay) { h += `<div class="dcm-day"><span>${d}</span></div>`; lastDay = d; prev = null; }
      const cont = prev && prev.pid === m.pid && m.t - prev.t < 5 * 60e3;
      h += `<div class="dcm ${cont ? 'cont' : ''} ${m.pid === me() ? 'mine' : ''}" data-mid="${m.id}">
        ${cont ? `<span class="dcm-tm">${time(m.t)}</span>` : `<span class="dcm-av">${avatarHTML(m.name, m.photo)}</span>`}
        <div class="dcm-b">${cont ? '' : `<div class="dcm-h"><b>${esc(m.name)}</b><small>${day(m.t) === 'Hoje' ? 'hoje às ' : day(m.t) + ' '}${time(m.t)}</small></div>`}${body(m)}</div>
        ${m.pid === me() ? `<button class="dcm-del" data-mdel="${m.id}" title="Apagar">🗑</button>` : ''}</div>`;
      prev = m;
    }
    if (!l.length) h = `<div class="dcm-empty"><b>Começo da conversa em ${esc(chName())}</b><small>Manda um "salve", uma foto, um GIF ou uma figurinha.</small></div>`;
    box.innerHTML = h;
    if (!keepScroll || atEnd) { box.scrollTop = box.scrollHeight; box.querySelectorAll('img').forEach(im => im.addEventListener('load', () => { if (box.scrollHeight - box.scrollTop - box.clientHeight < 300) box.scrollTop = box.scrollHeight; }, { once: true })); }
  }
  let channels = [];
  const chName = () => { const c = channels.find(x => x.id === ch); return c ? `${c.ico} ${c.name}` : '#'; };
  function header() { if (root) root.querySelector('#dcc-name').textContent = chName(); }

  async function load(c) {
    const r = await emit('dc:chat:get', { ch: c });
    if (r.error) return;
    msgs.set(c, r.msgs || []); loaded.add(c);
    if (c === ch) { renderList(); if (visible()) markSeen(c); }
  }
  function select(c) {
    if (!c) return;
    ch = c; closePane(); header();
    if (!loaded.has(c)) { if (root) root.querySelector('#dcc-list').innerHTML = '<div class="dcm-empty"><small>Carregando…</small></div>'; load(c); }
    else { renderList(); markSeen(c); }
    try { localStorage.setItem('mdc_dcch', c); } catch { /* */ }
    o.onSelect && o.onSelect(c);
  }

  socket.on('dc:chat', ({ ch: c, msg }) => {
    if (!loaded.has(c)) { if (msg.pid !== me()) unread.set(c, (unread.get(c) || 0) + 1); onUnread(); return; }
    const l = msgs.get(c); if (l.some(x => x.id === msg.id)) return; l.push(msg); if (l.length > 160) l.splice(0, l.length - 80);
    if (c === ch && root && visible()) { renderList(true); markSeen(c); }
    else if (msg.pid !== me()) { unread.set(c, (unread.get(c) || 0) + 1); onUnread(); }
    if (c === ch && root && !visible()) renderList(true);
  });
  socket.on('dc:chat:del', ({ ch: c, id }) => { const l = msgs.get(c); if (!l) return; const k = l.findIndex(m => m.id === id); if (k >= 0) { l.splice(k, 1); if (c === ch) renderList(true); } });
  socket.on('connect', () => { loaded.clear(); if (ch) load(ch); });

  async function send(d) {
    if (!ch) return false;
    const r = await emit('dc:chat:send', { ch, ...d });
    if (r.error) { toast(r.error, true); return false; }
    return true;
  }
  async function sendFile(f) {
    if (!f || !/^image\//.test(f.type)) return toast('Só dá para mandar imagens e GIFs.', true);
    const tip = root.querySelector('#dcc-up'); tip.hidden = false; tip.textContent = '📤 Enviando foto…';
    try { const d = await compress(f); await send({ img: d }); } catch (e) { toast(e.message || 'Não deu para mandar a foto.', true); }
    tip.hidden = true;
  }

  // painéis de GIF e figurinhas
  function closePane() { pane = null; if (root) { const p = root.querySelector('#dcc-pane'); p.hidden = true; p.innerHTML = ''; root.querySelectorAll('[data-dcp]').forEach(b => b.classList.remove('on')); } }
  async function openPane(k) {
    if (pane === k) return closePane();
    pane = k; const p = root.querySelector('#dcc-pane'); p.hidden = false;
    root.querySelectorAll('[data-dcp]').forEach(b => b.classList.toggle('on', b.dataset.dcp === k));
    if (k === 'stk') { p.innerHTML = `<div class="dcp-t">Figurinhas dos Crias</div><div class="stk-grid">${STICKERS.map(s => `<button data-stk="${s.id}">${stickerHTML(s.id)}</button>`).join('')}</div>`; return; }
    if (gifOn === null) { try { const r = await (await fetch('/gifs?q=')).json(); gifOn = !r.off; if (gifOn) p.dataset.trend = JSON.stringify(r.list); } catch { gifOn = false; } }
    if (pane !== 'gif') return;
    p.innerHTML = gifOn
      ? `<div class="dcp-t">GIFs</div><input class="dcp-q" id="dcc-gq" placeholder="Procurar GIF (ex.: comemoração, chorando)" autocomplete="off"><div class="gif-grid" id="dcc-gg"></div><small class="dcp-by">via GIPHY</small>`
      : `<div class="dcp-t">GIF por link</div><small>Abra o <a href="https://giphy.com" target="_blank" rel="noopener">Giphy</a> ou o <a href="https://tenor.com/pt-BR" target="_blank" rel="noopener">Tenor</a>, toque com o botão direito no GIF → <b>Copiar endereço da imagem</b> e cole aqui:</small><form id="dcc-gl"><input class="dcp-q" id="dcc-glink" placeholder="https://media.giphy.com/....gif" autocomplete="off"><button class="btn btn-primary btn-sm">Mandar</button></form><small class="muted">Dá também para mandar um arquivo .gif pelo 📎.</small>`;
    if (gifOn) { gifGrid(JSON.parse(p.dataset.trend || '[]')); const q = p.querySelector('#dcc-gq'); q.focus(); let tm; q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(async () => { try { gifGrid((await (await fetch('/gifs?q=' + encodeURIComponent(q.value))).json()).list); } catch { /* */ } }, 350); }); }
    else p.querySelector('#dcc-glink').focus();
  }
  function gifGrid(list) { const g = root.querySelector('#dcc-gg'); if (g) g.innerHTML = list.length ? list.map(x => `<button data-gif="${esc(x.url)}"><img src="${esc(x.prev)}" loading="lazy" alt="GIF"></button>`).join('') : '<small class="muted">Nada encontrado.</small>'; }

  function mount(el) {
    root = el;
    el.innerHTML = `<div class="dcc-head"><b id="dcc-name">#</b><small>chat da sala · todos os crias veem</small></div>
      <div class="dcc-list" id="dcc-list"></div>
      <div class="dcc-up" id="dcc-up" hidden></div>
      <div class="dcc-pane" id="dcc-pane" hidden></div>
      <form class="dcc-form" id="dcc-form">
        <label class="dcc-b" title="Mandar foto ou GIF do aparelho">📎<input type="file" accept="image/*" id="dcc-file" hidden></label>
        <textarea id="dcc-in" rows="1" maxlength="1200" placeholder="Conversar na sala…" autocomplete="off"></textarea>
        <button type="button" class="dcc-b gif" data-dcp="gif" title="GIF">GIF</button>
        <button type="button" class="dcc-b" data-dcp="stk" title="Figurinhas">🙂</button>
        <button class="dcc-b send" title="Enviar">➤</button>
      </form>
      <div class="dcc-drop" id="dcc-drop">Solte a imagem para mandar</div>`;
    const inp = el.querySelector('#dcc-in');
    const grow = () => { inp.style.height = 'auto'; inp.style.height = Math.min(140, inp.scrollHeight) + 'px'; };
    inp.addEventListener('input', grow);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); el.querySelector('#dcc-form').requestSubmit(); } });
    inp.addEventListener('paste', e => { const f = [...(e.clipboardData || {}).files || []].find(x => /^image\//.test(x.type)); if (f) { e.preventDefault(); sendFile(f); } });
    el.querySelector('#dcc-form').addEventListener('submit', async e => {
      e.preventDefault(); const t = inp.value; if (!t.trim()) return;
      inp.value = ''; grow();
      if (!(await send({ text: t }))) { inp.value = t; grow(); }
    });
    el.querySelector('#dcc-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; sendFile(f); });
    el.addEventListener('click', async e => {
      const p = e.target.closest('[data-dcp]'); if (p) { openPane(p.dataset.dcp); return; }
      const s = e.target.closest('[data-stk]'); if (s) { closePane(); send({ st: s.dataset.stk }); return; }
      const g = e.target.closest('[data-gif]'); if (g) { closePane(); send({ gif: g.dataset.gif }); return; }
      const d = e.target.closest('[data-mdel]'); if (d) { if (confirm('Apagar essa mensagem?')) { const r = await emit('dc:chat:del', { ch, id: d.dataset.mdel }); if (r.error) toast(r.error, true); } return; }
      const b = e.target.closest('[data-big]'); if (b) { lightbox(b.dataset.big); }
    });
    el.addEventListener('submit', e => { if (e.target.id !== 'dcc-gl') return; e.preventDefault(); const u = el.querySelector('#dcc-glink').value.trim(); if (!u) return; closePane(); send({ gif: u }); });
    // arrastar imagem para o chat
    const drop = el.querySelector('#dcc-drop');
    el.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); drop.classList.add('on'); } });
    el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) drop.classList.remove('on'); });
    el.addEventListener('drop', e => { drop.classList.remove('on'); const f = [...e.dataTransfer.files].find(x => /^image\//.test(x.type)); if (f) { e.preventDefault(); sendFile(f); } });
    header(); if (ch) { loaded.has(ch) ? renderList() : load(ch); }
  }
  function lightbox(src) {
    const d = document.createElement('div'); d.className = 'dc-lb';
    d.innerHTML = `<img src="${esc(src)}" alt=""><a href="${esc(src)}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">Abrir original</a>`;
    d.addEventListener('click', e => { if (!e.target.closest('a')) d.remove(); });
    document.body.appendChild(d);
  }
  return {
    mount, select,
    get ch() { return ch; },
    channels(list) {
      channels = list; header();
      if (!ch || !list.some(c => c.id === ch)) { let want = null; try { want = localStorage.getItem('mdc_dcch'); } catch { /* */ } select(list.some(c => c.id === want) ? want : list[0] && list[0].id); }
    },
    shown() { if (ch && loaded.has(ch)) { renderList(true); markSeen(ch); } },
    unread: c => unread.get(c) || 0,
    totalUnread: () => [...unread.values()].reduce((a, b) => a + b, 0)
  };
}
