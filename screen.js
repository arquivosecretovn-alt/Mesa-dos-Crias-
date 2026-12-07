// Transmissão de tela (live, igual ao Discord): qualquer um transmite a própria tela (o computador inteiro,
// um programa ou uma aba, como um vídeo do YouTube) e os amigos assistem de onde estiverem.
// O vídeo vai direto de quem transmite para cada um que assiste (WebRTC); o servidor só repassa os "apertos de mão".
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
export const canShare = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);

export class Screen {
  constructor(socket, ui) {
    this.socket = socket;
    this.ui = ui;               // { onChange(), toast(msg, bad), onLive(live) }
    this.stream = null;         // minha tela (quando eu transmito)
    this.out = new Map();       // pid -> RTCPeerConnection (eu mandando)
    this.viewers = 0;
    this.lives = [];            // lives que eu posso assistir [{ pid, name, photo, n }]
    this.inPc = null;           // conexão da live que eu assisto
    this.remote = null;         // { pid, name } a live que eu estou assistindo
    this.video = null;          // vídeo recebido
    socket.on('live:list', d => {
      const before = new Set(this.lives.map(l => l.pid));
      this.lives = d.lives || []; this.viewers = Math.max(0, d.mine || 0);
      if (this.remote && !this.lives.some(l => l.pid === this.remote.pid)) { this.closeIn(); this.remote = null; }
      this.lives.filter(l => !before.has(l.pid)).forEach(l => this.ui.onLive && this.ui.onLive(l));
      this.ui.onChange();
    });
    socket.on('screen:off', d => { if (this.remote && this.remote.pid === d.pid) { this.closeIn(); this.remote = null; this.ui.toast('A transmissão terminou.'); } this.lives = this.lives.filter(l => l.pid !== d.pid); this.ui.onChange(); });
    socket.on('screen:want', ({ from }) => this.sendTo(from));
    socket.on('screen:bye', ({ from }) => this.dropOut(from));
    socket.on('screen:signal', async ({ from, data }) => {
      try {
        if (this.stream && this.out.has(from)) {           // resposta de quem assiste a minha live
          const pc = this.out.get(from);
          if (data.sdp) await pc.setRemoteDescription(data.sdp); else if (data.ice) await pc.addIceCandidate(data.ice);
          return;
        }
        if (!this.remote || from !== this.remote.pid) return; // oferta da live que eu pedi
        const pc = this.ensureIn();
        if (data.sdp) {
          await pc.setRemoteDescription(data.sdp);
          if (data.sdp.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); this.socket.emit('screen:signal', { to: from, data: { sdp: pc.localDescription } }); }
        } else if (data.ice) await pc.addIceCandidate(data.ice);
      } catch (e) { console.warn('[tela]', e.message); }
    });
  }

  state() { return { sharing: !!this.stream, local: this.stream, viewers: this.viewers, lives: this.lives, remote: this.remote, video: this.video }; }

  // ---------- quem transmite ----------
  async start() {
    if (this.stream) return true;
    if (!canShare) { this.ui.toast('Este aparelho não consegue transmitir a tela (use o computador). Mas dá para assistir!', true); return false; }
    try {
      // já abre com "Tela inteira" escolhida (dá para trocar por uma janela ou aba): mostra o computador todo,
      // inclusive outros programas, e continua transmitindo mesmo com o navegador minimizado
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'monitor', frameRate: { ideal: 30, max: 30 }, width: { max: 1920 }, height: { max: 1080 } },
        audio: true, systemAudio: 'include', selfBrowserSurface: 'include', surfaceSwitching: 'include', monitorTypeSurfaces: 'include'
      });
    } catch { this.stream = null; return false; } // a pessoa cancelou a escolha
    const r = await new Promise(res => this.socket.emit('screen:start', {}, res));
    if (!r || r.error) { this.ui.toast(r && r.error ? r.error : 'Não deu para transmitir agora.', true); this.stopTracks(); return false; }
    const v = this.stream.getVideoTracks()[0];
    if (v) { v.contentHint = 'motion'; v.onended = () => this.stop(); }
    if (this.remote) this.unwatch(); // quem transmite não assiste ao mesmo tempo
    this.ui.onChange();
    return true;
  }
  stop() {
    if (!this.stream) return;
    this.socket.emit('screen:stop');
    [...this.out.keys()].forEach(pid => this.dropOut(pid));
    this.stopTracks(); this.viewers = 0;
    this.ui.onChange();
  }
  stopTracks() { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
  async sendTo(pid) {
    if (!this.stream) return;
    this.dropOut(pid);
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.out.set(pid, pc);
    this.stream.getTracks().forEach(t => {
      const snd = pc.addTrack(t, this.stream);
      if (t.kind === 'video') { try { const p = snd.getParameters(); p.encodings = [{ maxBitrate: 2500000, maxFramerate: 30 }]; snd.setParameters(p).catch(() => {}); } catch { /* navegador antigo */ } }
    });
    pc.onicecandidate = e => { if (e.candidate) this.socket.emit('screen:signal', { to: pid, data: { ice: e.candidate } }); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.dropOut(pid); };
    try { await pc.setLocalDescription(await pc.createOffer()); this.socket.emit('screen:signal', { to: pid, data: { sdp: pc.localDescription } }); } catch (e) { console.warn('[tela]', e.message); }
  }
  dropOut(pid) { const pc = this.out.get(pid); if (!pc) return; try { pc.close(); } catch { /* */ } this.out.delete(pid); }

  // ---------- quem assiste ----------
  watch(pid) {
    const L = this.lives.find(l => l.pid === pid);
    if (!L || this.stream) return false;
    if (this.remote && this.remote.pid !== pid) this.unwatch();
    this.closeIn();
    this.remote = { pid: L.pid, name: L.name };
    this.socket.emit('screen:want', { live: pid });
    this.ui.onChange();
    return true;
  }
  unwatch() { if (this.remote) this.socket.emit('screen:bye', { live: this.remote.pid }); this.closeIn(); this.remote = null; this.ui.onChange(); }
  ensureIn() {
    if (this.inPc) return this.inPc;
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.inPc = pc;
    pc.ontrack = e => { this.video = e.streams[0]; this.ui.onChange(); };
    pc.onicecandidate = e => { if (e.candidate && this.remote) this.socket.emit('screen:signal', { to: this.remote.pid, data: { ice: e.candidate } }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.remote) { const id = this.remote.pid; this.ui.toast('A transmissão caiu. Tentando de novo…', true); setTimeout(() => this.watch(id), 1200); } };
    return pc;
  }
  closeIn() { if (this.inPc) { try { this.inPc.close(); } catch { /* */ } } this.inPc = null; this.video = null; }
}
