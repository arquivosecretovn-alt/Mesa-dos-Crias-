// Sons sintetizados na hora (sem arquivos): cartas, fichas, vez, vitória.
let ctx = null;
let enabled = true;

export function setSound(on) { enabled = on; }

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function out(gain = 0.5) {
  const g = ctx.createGain();
  g.gain.value = gain;
  g.connect(ctx.destination);
  return g;
}

function noise(dur) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}

function tone(freq, start, dur, type = 'sine', vol = 0.3, dest) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(vol, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g); g.connect(dest || out(1));
  o.start(start); o.stop(start + dur + 0.05);
}

const sounds = {
  card() {
    const t = ctx.currentTime;
    const n = noise(0.09);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    n.connect(f); f.connect(g); g.connect(out(0.6));
    n.start(t);
  },
  flip() {
    const t = ctx.currentTime;
    const n = noise(0.06);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 3500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(f); f.connect(g); g.connect(out(0.5));
    n.start(t);
  },
  chip() {
    const t = ctx.currentTime;
    [0, 0.045, 0.085].forEach((d, i) => {
      tone(3200 + i * 420 + Math.random() * 300, t + d, 0.05, 'triangle', 0.12);
      tone(5400 + Math.random() * 500, t + d, 0.025, 'sine', 0.05);
    });
  },
  chips() { // muitas fichas (pote)
    const t = ctx.currentTime;
    for (let i = 0; i < 9; i++) {
      const d = i * 0.035 + Math.random() * 0.02;
      tone(2800 + Math.random() * 1800, t + d, 0.05, 'triangle', 0.09);
    }
  },
  check() {
    const t = ctx.currentTime;
    tone(190, t, 0.09, 'sine', 0.5);
    tone(170, t + 0.11, 0.09, 'sine', 0.45);
  },
  fold() {
    const t = ctx.currentTime;
    const n = noise(0.25);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(4000, t);
    f.frequency.exponentialRampToValueAtTime(400, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.23);
    n.connect(f); f.connect(g); g.connect(out(0.6));
    n.start(t);
  },
  turn() {
    const t = ctx.currentTime;
    tone(880, t, 0.25, 'sine', 0.22);
    tone(1318.5, t + 0.12, 0.35, 'sine', 0.2);
  },
  tick() {
    tone(1500, ctx.currentTime, 0.04, 'square', 0.04);
  },
  allin() {
    const t = ctx.currentTime;
    tone(220, t, 0.5, 'sawtooth', 0.08);
    tone(330, t + 0.05, 0.5, 'sawtooth', 0.06);
    sounds.chips();
  },
  win() {
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.1, 0.45, 'triangle', 0.18));
    tone(1318.5, t + 0.42, 0.7, 'sine', 0.14);
  },
  lose() {
    const t = ctx.currentTime;
    tone(392, t, 0.25, 'triangle', 0.1);
    tone(330, t + 0.15, 0.35, 'triangle', 0.1);
  },
  click() { tone(900, ctx.currentTime, 0.03, 'sine', 0.08); },
  shuffle() {
    const t = ctx.currentTime;
    for (let i = 0; i < 14; i++) {
      const d = i * 0.028 + Math.random() * 0.01;
      const n = noise(0.03);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 2200 + Math.random() * 1500; f.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.22, t + d + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.028);
      n.connect(f); f.connect(g); g.connect(out(0.6));
      n.start(t + d);
    }
  },
  whoosh() {
    const t = ctx.currentTime;
    const n = noise(0.35);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3000, t + 0.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.33);
    n.connect(f); f.connect(g); g.connect(out(0.6)); n.start(t);
  },
  uno() {
    const t = ctx.currentTime;
    [659.25, 880, 1174.66].forEach((f, i) => tone(f, t + i * 0.07, 0.3, 'square', 0.06));
  },
  slam() {
    const t = ctx.currentTime;
    tone(110, t, 0.18, 'sine', 0.5);
    sounds.card();
  },
  pop() {
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.setValueAtTime(400, t); o.frequency.exponentialRampToValueAtTime(1200, t + 0.08);
    g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(out(1)); o.start(t); o.stop(t + 0.15);
  }
};

export function play(name) {
  if (!enabled || !ctx || ctx.state !== 'running') return;
  try { sounds[name] && sounds[name](); } catch { /* ignora */ }
}

export function vibrate(pattern) {
  try { navigator.vibrate && navigator.vibrate(pattern); } catch { /* ignora */ }
}
