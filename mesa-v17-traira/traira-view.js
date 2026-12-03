// Traíra dentro da Mesa: o jogo roda num iframe (traira/index.html) e conversa com a sala por esta ponte.
// Como o iframe é outro documento, o CSS do Traíra não encosta em nada da Mesa (nem no pôquer).
export class TrairaMesaView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.onTable = null;
    this.onGame = null;
  }

  mount() {
    document.getElementById('game-layer').innerHTML = '<iframe id="traira-frame" class="kart-frame traira-frame" src="traira/index.html?mesa=1&v=1" allow="autoplay; fullscreen" title="Traíra"></iframe>';
    ['hud', 'hand', 'seats'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ''; });
    const wb = document.getElementById('wait-bar'); if (wb) wb.innerHTML = '';
    const ov = document.getElementById('overlay'); if (ov) ov.classList.remove('show');
    const self = this;
    // a ponte: o iframe é do mesmo site, então chama direto
    window.__trairaNet = {
      table: () => self.st,                                  // estado da sala da Mesa (lugares, anfitrião, rodada)
      onTable(cb) { self.onTable = cb; },
      onState(cb) { self.onGame = cb; },                     // estado do jogo (traira:state)
      send: a => self.app.raw('traira:a', a),                // comandos do jogo
      act: (type, d = {}) => self.app.emit('table:action', { type, ...d }),
      sit: () => self.app.emit('table:sit', {}),
      leave: () => { const b = document.getElementById('btn-leave'); if (b) b.click(); },
      toast: (t, err) => self.app.toast(t, err),
      sound: () => { const s = self.app.settings(); return !s || s.sound !== false; }
    };
    const f = document.getElementById('traira-frame');
    f.addEventListener('load', () => { try { f.contentWindow.focus(); } catch (e) { /* */ } });
  }

  update(st) {
    this.st = st;
    if (!document.getElementById('traira-frame')) this.mount();
    if (this.onTable) { try { this.onTable(st); } catch (e) { console.error('[traira]', e); } }
  }

  onMsg(st) { if (this.onGame) { try { this.onGame(st); } catch (e) { console.error('[traira]', e); } } }

  deactivate() {
    const f = document.getElementById('traira-frame');
    if (f) f.remove();
    this.onTable = this.onGame = null;
    if (window.__trairaNet) window.__trairaNet = null;
  }
}
