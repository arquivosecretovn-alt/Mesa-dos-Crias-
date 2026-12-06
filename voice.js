// Chat de voz na mesa (todos os jogos): cada um fala direto com os outros (WebRTC);
// o servidor só repassa os "apertos de mão" (sinais) entre quem entrou na voz.
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

export class Voice {
  constructor(socket, onChange) {
    this.socket = socket;
    this.onChange = onChange || (() => {});
    this.peers = new Map(); // pid -> { pc, audio }
    this.stream = null;
    this.on = false;
    this.muted = false;
    socket.on('voice:peers', ({ peers }) => { if (this.on) peers.forEach(pid => this.call(pid, true)); });
    socket.on('voice:joined', ({ pid }) => { if (this.on) this.call(pid, false); });
    socket.on('voice:left', ({ pid }) => this.drop(pid));
    socket.on('voice:signal', async ({ from, data }) => {
      if (!this.on) return;
      const P = this.call(from, false);
      try {
        if (data.sdp) {
          await P.pc.setRemoteDescription(data.sdp);
          if (data.sdp.type === 'offer') {
            await P.pc.setLocalDescription(await P.pc.createAnswer());
            this.socket.emit('voice:signal', { to: from, data: { sdp: P.pc.localDescription } });
          }
        } else if (data.ice) await P.pc.addIceCandidate(data.ice);
      } catch (e) { console.warn('[voz]', e.message); }
    });
  }

  async join() {
    if (this.on) return true;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch { return false; }
    this.on = true; this.muted = false;
    this.socket.emit('voice:join');
    this.onChange();
    return true;
  }

  leave() {
    if (!this.on) return;
    this.on = false;
    this.socket.emit('voice:leave');
    [...this.peers.keys()].forEach(pid => this.drop(pid));
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.onChange();
  }

  toggleMute() {
    if (!this.stream) return;
    this.muted = !this.muted;
    this.stream.getAudioTracks().forEach(t => { t.enabled = !this.muted; });
    this.onChange();
  }

  call(pid, initiator) {
    let P = this.peers.get(pid);
    if (P) return P;
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = new Audio(); audio.autoplay = true; audio.playsInline = true;
    P = { pc, audio };
    this.peers.set(pid, P);
    this.stream.getTracks().forEach(t => pc.addTrack(t, this.stream));
    pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); };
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
    this.peers.delete(pid);
    this.onChange();
  }
}
