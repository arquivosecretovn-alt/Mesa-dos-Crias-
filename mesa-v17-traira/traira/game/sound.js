// ============================================================================
// SOM — efeitos sintetizados com WebAudio (sem arquivos).
// ============================================================================
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination); } catch { this.ctx = null; }
  }
  tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slide = 0, attack = 0.005 } = {}) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, { vol = 0.3, at = 0, freq = 1200, q = 0.8 } = {}) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + at;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }
  play(name) {
    switch (name) {
      case 'click': this.tone(880, 0.07, { type: 'triangle', vol: 0.18 }); break;
      case 'error': this.tone(180, 0.18, { type: 'square', vol: 0.12, slide: 0.7 }); break;
      case 'task': this.tone(660, 0.12, { type: 'triangle', vol: 0.25 }); this.tone(990, 0.22, { type: 'triangle', vol: 0.25, at: 0.1 }); break;
      case 'kill': this.noise(0.25, { vol: 0.5, freq: 700 }); this.tone(140, 0.4, { type: 'sawtooth', vol: 0.22, slide: 0.4 }); break;
      case 'meeting':
        for (let i = 0; i < 3; i++) { this.tone(520, 0.22, { type: 'square', vol: 0.16, at: i * 0.32, slide: 1.5 }); }
        break;
      case 'vote': this.tone(520, 0.08, { type: 'triangle', vol: 0.18 }); this.tone(780, 0.1, { type: 'triangle', vol: 0.15, at: 0.06 }); break;
      case 'chat': this.tone(1200, 0.05, { type: 'sine', vol: 0.08 }); break;
      case 'vent': this.noise(0.3, { vol: 0.35, freq: 300, q: 0.5 }); this.tone(220, 0.2, { type: 'triangle', vol: 0.15, slide: 2 }); break;
      case 'eject': this.noise(1.2, { vol: 0.25, freq: 400, q: 0.3 }); break;
      case 'reveal': this.tone(196, 0.9, { type: 'sawtooth', vol: 0.12, attack: 0.15 }); this.tone(294, 0.9, { type: 'sawtooth', vol: 0.08, attack: 0.15, at: 0.05 }); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.22, at: i * 0.13 })); break;
      case 'step': this.noise(0.05, { vol: 0.07, freq: 900 + Math.random() * 500, q: 2.5 }); break;
      case 'bubble': this.tone(300 + Math.random() * 500, 0.06, { type: 'sine', vol: 0.06, slide: 1.6 }); break;
      case 'alarm': this.tone(880, 0.22, { type: 'square', vol: 0.07 }); this.tone(660, 0.22, { type: 'square', vol: 0.07, at: 0.24 }); break;
      case 'sabotage': this.tone(300, 0.6, { type: 'sawtooth', vol: 0.14, slide: 0.3 }); this.noise(0.4, { vol: 0.2, freq: 200 }); break;
      case 'fixed': [523, 784, 1046].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.18, at: i * 0.08 })); break;
      case 'cams': this.tone(1400, 0.05, { type: 'square', vol: 0.05 }); this.noise(0.15, { vol: 0.08, freq: 3000 }); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', vol: 0.2, at: i * 0.16 })); break;
    }
  }
}

// ============================================================================
// MÚSICA — trilha gerada na hora: clima espacial na partida, tensão na reunião.
// ============================================================================
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
const PROG = [[45, 48, 52, 57], [41, 45, 48, 52], [48, 52, 55, 60], [43, 47, 50, 55]]; // Lám, Fá, Dó, Sol
const PENTA = [69, 72, 74, 76, 79, 81, 84];

export class Music {
  constructor(sound) { this.snd = sound; this.mode = 'off'; this.on = true; this.timer = null; this.bar = 0; }
  ensure() {
    const c = this.snd.ctx;
    if (!c || this.out) return !!c;
    this.out = c.createGain(); this.out.gain.value = 0.0001;
    const delay = c.createDelay(1.5); delay.delayTime.value = 0.56;
    const fb = c.createGain(); fb.gain.value = 0.38;
    const wet = c.createGain(); wet.gain.value = 0.5;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(this.out);
    this.echo = delay;
    this.out.connect(this.snd.master);
    return true;
  }
  set(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (!this.ensure()) return;
    const c = this.snd.ctx;
    const target = mode === 'off' || !this.on || this.snd.muted ? 0.0001 : mode === 'meeting' ? 0.3 : 0.26;
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setTargetAtTime(target, c.currentTime, 0.6);
    if (!this.timer) { this.next = c.currentTime + 0.1; this.timer = setInterval(() => this.schedule(), 60); }
  }
  refresh() { const m = this.mode; this.mode = null; this.set(m); }
  voice(freq, t, dur, { type = 'sawtooth', vol = 0.05, cut = 900, attack = 0.02, echo = false } = {}) {
    const c = this.snd.ctx;
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.out);
    if (echo) g.connect(this.echo);
    o.start(t); o.stop(t + dur + 0.05);
  }
  hat(t, vol = 0.03) {
    const c = this.snd.ctx;
    const len = Math.ceil(c.sampleRate * 0.04);
    const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); s.buffer = b;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
    const g = c.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t);
  }
  schedule() {
    const c = this.snd.ctx;
    if (!c || this.mode === 'off') return;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.3) {
      const t = this.next;
      if (this.mode === 'meeting') {
        // pulso tenso: baixo em colcheias + chimbal
        const step = this.bar % 16;
        const root = step < 8 ? 33 : step < 12 ? 36 : 40;
        this.voice(NOTE(root + (step % 2 ? 12 : 0)), t, 0.22, { type: 'square', vol: 0.05, cut: 500 });
        this.hat(t, step % 4 === 2 ? 0.05 : 0.02);
        if (step % 8 === 0) this.voice(NOTE(69 + (step ? 3 : 0)), t, 1.2, { type: 'triangle', vol: 0.03, cut: 2000, echo: true });
        this.bar++;
        this.next += 0.25;
      } else {
        // clima espacial: acorde longo + notinhas com eco
        const step = this.bar % 16, chord = PROG[Math.floor(this.bar / 16) % PROG.length];
        if (step === 0) {
          for (const n of chord) { this.voice(NOTE(n) * 0.998, t, 6.4, { vol: 0.022, cut: 700, attack: 1.4 }); this.voice(NOTE(n) * 1.003, t, 6.4, { vol: 0.018, cut: 650, attack: 1.6 }); }
          this.voice(NOTE(chord[0] - 12), t, 6, { type: 'sine', vol: 0.07, cut: 300, attack: 0.8 });
        }
        if (Math.random() < 0.42) this.voice(NOTE(PENTA[Math.floor(Math.random() * PENTA.length)]), t, 0.9, { type: 'triangle', vol: 0.035, cut: 3000, echo: true });
        this.bar++;
        this.next += 0.4;
      }
    }
  }
}
