// Kart dos Crias dentro da Mesa: o jogo roda num iframe (kart.html) e conversa com a sala por esta ponte.
export class KartView {
  constructor(stage, app) {
    this.S = stage;
    this.app = app;
    this.st = null;
    this.onState = null;
    this.onMsgFn = null;
  }

  mount() {
    document.getElementById('game-layer').innerHTML = '<iframe id="kart-frame" class="kart-frame" src="kart.html?net=1&v=18" allow="autoplay; fullscreen; gamepad" title="Kart dos Crias"></iframe>';
    ['hud', 'hand', 'seats'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ''; });
    const wb = document.getElementById('wait-bar'); if (wb) wb.innerHTML = '';
    const ov = document.getElementById('overlay'); if (ov) ov.classList.remove('show');
    document.body.classList.add('kart-on');
    const self = this;
    // a ponte: o iframe é do mesmo site, então chama direto
    window.__kartNet = {
      state: () => self.st,
      subscribe(onState, onMsg) { self.onState = onState; self.onMsgFn = onMsg; },
      send: (kind, d) => self.app.raw(kind === 's' ? 'kart:s' : 'kart:e', d),
      act: (type, d = {}) => self.app.emit('table:action', { type, ...d }),
      sit: () => self.app.emit('table:sit', {}),
      start: () => self.app.emit('table:start'),
      pause: v => self.app.emit('table:pause', { value: !!v }),
      toast: (t, err) => self.app.toast(t, err),
      sound: () => { const s = self.app.settings(); return !s || s.sound !== false; },
      vol: () => { const s = self.app.settings() || {}; return { fx: s.volFx ?? 80, mus: s.volMus ?? 60 }; }
    };
    const f = document.getElementById('kart-frame');
    f.addEventListener('load', () => { try { f.contentWindow.focus(); } catch (e) { /* */ } });
  }

  update(st) {
    this.st = st;
    if (!document.getElementById('kart-frame')) this.mount();
    if (this.onState) { try { this.onState(st); } catch (e) { console.error('[kart]', e); } }
  }

  onMsg(kind, d) { if (this.onMsgFn) { try { this.onMsgFn(kind, d); } catch (e) { console.error('[kart]', e); } } }

  deactivate() {
    const f = document.getElementById('kart-frame');
    if (f) f.remove();
    this.onState = this.onMsgFn = null;
    if (window.__kartNet) window.__kartNet = null;
    document.body.classList.remove('kart-on');
  }
}
