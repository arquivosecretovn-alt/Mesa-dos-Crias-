// DC dos Crias: chamada de voz nas salas do lobby (como no Discord). Cada um fala direto com os outros (WebRTC);
// o servidor só repassa os "apertos de mão". Tem mudo, ensurdecer, volume de cada um e o "quem está falando".
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

export class Voice {
  constructor(socket, onChange, onSpeak) {
    this.socket = socket;
    this.onChange = onChange || (() => {});
    this.onSpeak = onSpeak || (() => {});
    this.peers = new Map(); // pid -> { pc, audio, an }
    this.stream = null;
    this.on = false;
    this.ch = null;
    this.muted = false;
    this.deaf = false;
    this.vol = {};          // pid -> volume 0..2 escolhido por mim
    this.speaking = new Set();
    this.ac = null; this.myAn = null;
    socket.on('voice:peers', ({ peers }) => { if (this.on) peers.forEach(pid => this.call(pid, true)); });
    socket.on('voice:left', ({ pid }) => this.drop(pid));
    socket.on('voice:signal', async ({ from, data }) => {
      if (!this.on) return;
      const P = this.call(from, false);
      try {
        if (data.sdp) {
          await P.pc.setRemoteDescription(data.sdp);
          if (data.sdp.type === 'offer') { await P.pc.setLocalDescription(await P.pc.createAnswer()); this.socket.emit('voice:signal', { to: from, data: { sdp: P.pc.localDescription } }); }
        } else if (data.ice) await P.pc.addIceCandidate(data.ice);
      } catch (e) { console.warn('[voz]', e.message); }
    });
    // reconectou (internet caiu e voltou): entra de novo na mesma sala
    socket.on('connect', () => { if (this.on && this.ch) { const ch = this.ch; [...this.peers.keys()].forEach(pid => this.drop(pid)); this.socket.emit('dc:join', { ch, muted: this.muted, deaf: this.deaf }, () => {}); } });
    setInterval(() => this.tickSpeak(), 120);
  }

  async join(ch) {
    if (this.on && this.ch === ch) return { ok: true };
    if (!this.stream) {
      try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch { return { error: 'Não deu para usar o microfone. Libere a permissão do microfone no navegador.' }; }
      this.stream.getAudioTracks().forEach(t => { t.enabled = !this.muted && !this.deaf; });
      this.myAn = this.analyser(this.stream);
    }
    if (this.on) [...this.peers.keys()].forEach(pid => this.drop(pid)); // trocando de sala
    this.on = true; this.ch = ch;
    const r = await new Promise(res => this.socket.emit('dc:join', { ch, muted: this.muted, deaf: this.deaf }, res));
    if (!r || r.error) { this.on = false; this.ch = null; this.stopMic(); this.onChange(); return r || { error: 'Não deu para entrar na sala.' }; }
    this.onChange();
    return { ok: true };
  }

  leave() {
    if (!this.on) return;
    this.on = false; this.ch = null;
    this.socket.emit('voice:leave');
    [...this.peers.keys()].forEach(pid => this.drop(pid));
    this.stopMic();
    this.speaking.clear();
    this.onChange();
  }
  stopMic() { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); this.stream = null; this.myAn = null; }

  setMic() { if (this.stream) this.stream.getAudioTracks().forEach(t => { t.enabled = !this.muted && !this.deaf; }); }
  sendState() { if (this.on) this.socket.emit('dc:state', { muted: this.muted, deaf: this.deaf }); }
  toggleMute() { if (this.deaf) { this.deaf = false; this.muted = false; } else this.muted = !this.muted; this.setMic(); this.applyVol(); this.sendState(); this.onChange(); }
  // ensurdecer: não ouve ninguém e o microfone também desliga (igual ao Discord)
  toggleDeaf() { this.deaf = !this.deaf; this.setMic(); this.applyVol(); this.sendState(); this.onChange(); }
  setVol(pid, v) { this.vol[pid] = v; this.applyVol(); }
  applyVol() { for (const [pid, P] of this.peers) { P.audio.muted = this.deaf; P.audio.volume = Math.min(1, this.vol[pid] != null ? this.vol[pid] : 1); } }

  call(pid, initiator) {
    let P = this.peers.get(pid);
    if (P) return P;
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = new Audio(); audio.autoplay = true; audio.playsInline = true;
    P = { pc, audio, an: null };
    this.peers.set(pid, P);
    if (this.stream) this.stream.getTracks().forEach(t => pc.addTrack(t, this.stream));
    pc.ontrack = e => { audio.srcObject = e.streams[0]; this.applyVol(); audio.play().catch(() => {}); P.an = this.analyser(e.streams[0]); };
    pc.onicecandidate = e => { if (e.candidate) this.socket.emit('voice:signal', { to: pid, data: { ice: e.candidate } }); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.drop(pid); this.onChange(); };
    if (initiator) (async () => {
      try { await pc.setLocalDescription(await pc.createOffer()); this.socket.emit('voice:signal', { to: pid, data: { sdp: pc.localDescription } }); } catch (e) { console.warn('[voz]', e.message); }
    })();
    this.onChange();
    return P;
  }

  drop(pid) {
    const P = this.peers.get(pid);
    if (!P) return;
    try { P.pc.close(); } catch { /* já fechado */ }
    P.audio.srcObject = null;
    this.peers.delete(pid); this.speaking.delete(pid);
    this.onChange();
  }

  // ---------- quem está falando (o contorno verde) ----------
  analyser(stream) {
    try {
      this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)();
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
      const src = this.ac.createMediaStreamSource(stream), an = this.ac.createAnalyser();
      an.fftSize = 512; src.connect(an);
      return { an, buf: new Uint8Array(an.fftSize), lvl: 0 };
    } catch { return null; }
  }
  level(A) {
    if (!A) return 0;
    A.an.getByteTimeDomainData(A.buf);
    let s = 0; for (let i = 0; i < A.buf.length; i++) { const v = (A.buf[i] - 128) / 128; s += v * v; }
    const rms = Math.sqrt(s / A.buf.length);
    A.lvl = Math.max(rms, A.lvl * 0.82); // segura um pouquinho para não piscar
    return A.lvl;
  }
  tickSpeak() {
    if (!this.on) return;
    const now = new Set();
    if (!this.muted && !this.deaf && this.level(this.myAn) > 0.035) now.add('me');
    for (const [pid, P] of this.peers) if (this.level(P.an) > 0.03) now.add(pid);
    const same = now.size === this.speaking.size && [...now].every(x => this.speaking.has(x));
    if (!same) { this.speaking = now; this.onSpeak(now); }
  }
}
