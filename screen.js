// Transmissão de tela (live, igual ao Discord): qualquer um transmite a própria tela (o computador inteiro,
// um programa ou uma aba, como um vídeo do YouTube) e os amigos assistem de onde estiverem.
// O vídeo vai direto de quem transmite para cada um que assiste (WebRTC); o servidor só repassa os "apertos de mão".
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
export const canShare = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
// qualidade da transmissão (quem transmite escolhe; dá para trocar ao vivo)
export const QUALITY = {
  nitido: { label: 'Nítido', sub: 'resolução cheia da tela (até 1440p), 30 qps', w: 2560, h: 1440, fps: 30, br: 10e6, hint: 'detail', deg: 'maintain-resolution' },
  fluido: { label: 'Fluido', sub: '1080p a 60 qps (jogos e vídeos rápidos)', w: 1920, h: 1080, fps: 60, br: 9e6, hint: 'motion', deg: 'maintain-framerate' },
  leve: { label: 'Leve', sub: '720p, para internet fraca', w: 1280, h: 720, fps: 30, br: 2.5e6, hint: 'motion', deg: 'balanced' }
};
// o Chrome começa uma transmissão em ~300 kb/s e sobe devagar (imagem borrada nos primeiros segundos):
// aqui ele já começa alto, e o áudio vai em estéreo com qualidade de música
function boost(sdp, kbps) {
  const L = sdp.split('\r\n'), out = [], fmtp = new Set();
  L.forEach(l => { const m = l.match(/^a=fmtp:(\d+) /); if (m) fmtp.add(m[1]); });
  const gp = `x-google-start-bitrate=${Math.round(kbps * 0.6)};x-google-min-bitrate=${Math.round(kbps * 0.25)};x-google-max-bitrate=${kbps}`;
  const vid = new Set(), opus = new Set();
  L.forEach(l => { const m = l.match(/^a=rtpmap:(\d+) (VP8|VP9|H264|AV1)\//i); if (m) vid.add(m[1]); const o = l.match(/^a=rtpmap:(\d+) opus\//i); if (o) opus.add(o[1]); });
  for (const l of L) {
    const f = l.match(/^a=fmtp:(\d+) (.*)$/);
    if (f && vid.has(f[1]) && !/x-google-/.test(l)) { out.push(l + ';' + gp); continue; }
    if (f && opus.has(f[1]) && !/stereo=1/.test(l)) { out.push(l + ';stereo=1;sprop-stereo=1;maxaveragebitrate=128000'); continue; }
    out.push(l);
    const r = l.match(/^a=rtpmap:(\d+) /);
    if (r && vid.has(r[1]) && !fmtp.has(r[1])) out.push(`a=fmtp:${r[1]} ${gp}`);
  }
  return out.join('\r\n');
}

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
    try { this.q = localStorage.getItem('mdc_scrq') || 'nitido'; } catch { this.q = 'nitido'; }
    if (!QUALITY[this.q]) this.q = 'nitido';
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
          if (data.sdp) await pc.setRemoteDescription(data.sdp.type === 'answer' ? { type: 'answer', sdp: boost(data.sdp.sdp, Math.round(this.qq().br / 1000)) } : data.sdp);
          else if (data.ice) await pc.addIceCandidate(data.ice);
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

  state() { return { sharing: !!this.stream, local: this.stream, viewers: this.viewers, lives: this.lives, remote: this.remote, video: this.video, q: this.q }; }
  qq() { return QUALITY[this.q] || QUALITY.nitido; }
  // troca a qualidade (inclusive no meio da live, sem precisar parar)
  async setQuality(k) {
    if (!QUALITY[k]) return;
    this.q = k; try { localStorage.setItem('mdc_scrq', k); } catch { /* */ }
    const Q = this.qq(), v = this.stream && this.stream.getVideoTracks()[0];
    if (v) {
      v.contentHint = Q.hint;
      try { await v.applyConstraints({ width: { max: Q.w }, height: { max: Q.h }, frameRate: { ideal: Q.fps, max: Q.fps } }); } catch { /* alguns navegadores não deixam trocar ao vivo */ }
      for (const pc of this.out.values()) this.tune(pc);
    }
    this.ui.onChange();
  }
  tune(pc) {
    const Q = this.qq();
    pc.getSenders().filter(s => s.track && s.track.kind === 'video').forEach(snd => {
      try {
        const p = snd.getParameters();
        if (!p.encodings || !p.encodings.length) p.encodings = [{}];
        Object.assign(p.encodings[0], { maxBitrate: Q.br, maxFramerate: Q.fps, scaleResolutionDownBy: 1, priority: 'high', networkPriority: 'high' });
        p.degradationPreference = Q.deg;
        snd.setParameters(p).catch(() => {});
      } catch { /* navegador antigo */ }
    });
  }
  // resolução / quadros por segundo / taxa que está chegando (ou saindo), para mostrar na janelinha
  async stats() {
    const pc = this.inPc || (this.stream && this.out.values().next().value);
    if (!pc) return null;
    try {
      const st = await pc.getStats(); let r = null;
      st.forEach(x => { if (x.kind === 'video' && (x.type === 'inbound-rtp' || x.type === 'outbound-rtp') && (!r || (x.frameHeight || 0) > (r.frameHeight || 0))) r = x; });
      if (!r) return null;
      const now = performance.now(), bytes = r.bytesReceived || r.bytesSent || 0;
      const prev = this._st && this._st.pc === pc ? this._st : null;
      const mbps = prev ? (bytes - prev.bytes) * 8 / ((now - prev.t) * 1000) : 0;
      this._st = { pc, bytes, t: now };
      return { w: r.frameWidth || 0, h: r.frameHeight || 0, fps: Math.round(r.framesPerSecond || 0), mbps };
    } catch { return null; }
  }

  // ---------- quem transmite ----------
  async start() {
    if (this.stream) return true;
    if (!canShare) { this.ui.toast('Este aparelho não consegue transmitir a tela (use o computador). Mas dá para assistir!', true); return false; }
    try {
      // já abre com "Tela inteira" escolhida (dá para trocar por uma janela ou aba): mostra o computador todo,
      // inclusive outros programas, e continua transmitindo mesmo com o navegador minimizado
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'monitor', frameRate: { ideal: this.qq().fps, max: this.qq().fps }, width: { max: this.qq().w }, height: { max: this.qq().h } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, sampleRate: 48000 }, systemAudio: 'include', selfBrowserSurface: 'include', surfaceSwitching: 'include', monitorTypeSurfaces: 'include'
      });
    } catch { this.stream = null; return false; } // a pessoa cancelou a escolha
    const r = await new Promise(res => this.socket.emit('screen:start', {}, res));
    if (!r || r.error) { this.ui.toast(r && r.error ? r.error : 'Não deu para transmitir agora.', true); this.stopTracks(); return false; }
    const v = this.stream.getVideoTracks()[0];
    if (v) { v.contentHint = this.qq().hint; v.onended = () => this.stop(); }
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
      pc.addTrack(t, this.stream);
    });
    this.tune(pc);
    pc.onicecandidate = e => { if (e.candidate) this.socket.emit('screen:signal', { to: pid, data: { ice: e.candidate } }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') this.tune(pc); if (['failed', 'closed'].includes(pc.connectionState)) this.dropOut(pid); };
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
