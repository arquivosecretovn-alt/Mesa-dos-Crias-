// Sons sintetizados na hora (sem arquivos): cartas, fichas, vez, vitória.
let ctx = null;
let enabled = true;

let fxVol = 0.8;
export function setSound(on) { enabled = on; }
export function setVolume(fx) { fxVol = Math.max(0, Math.min(1, fx / 100)); }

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
  g.gain.value = gain * fxVol * 1.25;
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
  // batalha do Conquista
  dice() { // dados quicando na mesa
    const t = ctx.currentTime;
    [0, 0.07, 0.16, 0.24, 0.29, 0.33].forEach((d, i) => {
      const n = noise(0.04);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 1600; f.Q.value = 2.5;
      const g = ctx.createGain();
      const v = 0.5 * Math.pow(0.72, i);
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(v, t + d + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.035);
      n.connect(f); f.connect(g); g.connect(out(0.7)); n.start(t + d);
      tone(260 + Math.random() * 80, t + d, 0.04, 'sine', v * 0.4);
    });
  },
  drum() { // rufar de tambor (suspense)
    const t = ctx.currentTime;
    for (let i = 0; i < 16; i++) {
      const d = i * 0.05;
      const n = noise(0.05);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 900;
      const g = ctx.createGain();
      const v = 0.05 + 0.18 * (i / 15);
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(v, t + d + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.045);
      n.connect(f); f.connect(g); g.connect(out(0.8)); n.start(t + d);
    }
    tone(98, t + 0.8, 0.35, 'sine', 0.35);
  },
  hit() { // um exército cai
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
    g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(out(1)); o.start(t); o.stop(t + 0.25);
    const n = noise(0.08); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.2, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    n.connect(f); f.connect(g2); g2.connect(out(1)); n.start(t);
  },
  boom() { // explosão (bombas, raio)
    const t = ctx.currentTime;
    const n = noise(0.9); const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.8);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    n.connect(f); f.connect(g); g.connect(out(0.9)); n.start(t);
    tone(60, t, 0.5, 'sine', 0.4);
  },
  // sinuca
  cue() { // taco na bola branca
    const t = ctx.currentTime;
    tone(1250, t, 0.05, 'triangle', 0.22);
    tone(420, t, 0.07, 'sine', 0.3);
  },
  ball(v = 1) { // bola com bola
    const t = ctx.currentTime;
    const k = Math.max(0.08, Math.min(1, v));
    tone(2600 + Math.random() * 500, t, 0.035, 'sine', 0.28 * k);
    tone(5200 + Math.random() * 600, t, 0.02, 'sine', 0.08 * k);
  },
  cushion(v = 1) {
    const t = ctx.currentTime;
    tone(150, t, 0.08, 'sine', 0.25 * Math.max(0.1, Math.min(1, v)));
  },
  pocket() { // bola caindo na caçapa
    const t = ctx.currentTime;
    tone(220, t, 0.12, 'sine', 0.35);
    [0.07, 0.13, 0.17].forEach((d, i) => tone(900 - i * 120, t + d, 0.05, 'triangle', 0.08));
  },
  fanfare() { // continente conquistado
    const t = ctx.currentTime;
    [[392, 0], [523.25, 0.14], [659.25, 0.28], [783.99, 0.42], [659.25, 0.62], [783.99, 0.74]].forEach(([f, d], i) => {
      tone(f, t + d, i === 5 ? 0.7 : 0.18, 'sawtooth', 0.05);
      tone(f * 2, t + d, i === 5 ? 0.6 : 0.15, 'triangle', 0.06);
    });
  },
  // torcida (Modo Treinador): arg 'gol' = explosão de gol, 'oh' = quase, 'vaia' = gol contra nós
  crowd(kind) {
    if (kind === 'canto') { // torcida cantando: 'ô-ô-ô' em coro sobre o burburinho
      const t = ctx.currentTime, n = noise(3.2), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.4); g.gain.setValueAtTime(0.12, t + 2.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      n.connect(bp); bp.connect(g); g.connect(out(1)); n.start(t); n.stop(t + 3.2);
      [[220, 0], [247, 0.5], [262, 1], [220, 1.5], [247, 2], [196, 2.5]].forEach(([f, d]) => { tone(f, t + d, 0.42, 'sawtooth', 0.018); tone(f * 1.5, t + d, 0.42, 'triangle', 0.012); tone(f * 0.99, t + d + 0.02, 0.4, 'sawtooth', 0.014); });
      return;
    }
    const t = ctx.currentTime, dur = kind === 'gol' ? 3.2 : kind === 'oh' ? 1.3 : 1.8;
    const n = noise(dur), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = kind === 'vaia' ? 380 : 700; bp.Q.value = 0.7; lp.type = 'lowpass'; lp.frequency.value = 2600;
    const peak = kind === 'gol' ? 0.55 : 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + (kind === 'gol' ? 0.25 : 0.15));
    g.gain.setValueAtTime(peak, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out(1)); n.start(t); n.stop(t + dur);
    if (kind === 'gol') [0.35, 0.8, 1.25].forEach(d => tone(330 + Math.random() * 40, t + d, 0.35, 'sawtooth', 0.025));
    if (kind === 'oh') { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(150, t + 1); og.gain.setValueAtTime(0.05, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); o.connect(og); og.connect(out(1)); o.start(t); o.stop(t + 1.2); }
  },
  /* v200: burburinho contínuo da torcida com volume controlado (lvl 0 desliga). Usado no Modo Treinador: silêncio antes do pênalti, sobe nos acréscimos de jogo apertado */
  bed(lvl) {
    const t = ctx.currentTime, B = sounds._bed;
    if (!lvl) { if (B) { B.g.gain.cancelScheduledValues(t); B.g.gain.setTargetAtTime(0.0001, t, 0.4); B.off = t + 2; } return; }
    if (!B || (B.off && t > B.off)) {
      if (B) try { B.n.stop(); } catch { /* já parou */ }
      const n = noise(2.5), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      n.loop = true; bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.5; lp.type = 'lowpass'; lp.frequency.value = 2200; g.gain.value = 0.0001;
      n.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out(1)); n.start(t); sounds._bed = { n, g, lvl: 0, off: 0 };
    }
    const b = sounds._bed; b.off = 0; if (Math.abs(b.lvl - lvl) < 0.002) return; const up = lvl > b.lvl; b.lvl = lvl;
    b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(lvl, t, up ? 1.2 : 0.35); // sobe devagar, cai rápido (silêncio do pênalti)
  },
  heart() { // v235: coração batendo (tum-tum) no silêncio antes do pênalti
    const t = ctx.currentTime, d = out(1);
    [[0, 0.42], [0.17, 0.27]].forEach(([dt, v]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(96, t + dt); o.frequency.exponentialRampToValueAtTime(46, t + dt + 0.13); g.gain.setValueAtTime(0.0001, t + dt); g.gain.exponentialRampToValueAtTime(v, t + dt + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.2); o.connect(g); g.connect(d); o.start(t + dt); o.stop(t + dt + 0.24); tone(150, t + dt, 0.07, 'triangle', v * 0.16, d); }); // a nota mais aguda é para a caixinha do celular
  },
  whistle(n) {
    const t = ctx.currentTime; if (sounds._whT && t < sounds._whT) return; sounds._whT = t + 0.35 * (n || 1); // v169: nunca empilha apitos (no máximo um por vez)
    for (let k = 0; k < (n || 1); k++) { const s0 = t + k * 0.42, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(2900, s0); o.frequency.linearRampToValueAtTime(3150, s0 + 0.3);
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 38; lg.gain.value = 90; lfo.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, s0); g.gain.exponentialRampToValueAtTime(0.06, s0 + 0.02); g.gain.setValueAtTime(0.06, s0 + 0.28); g.gain.exponentialRampToValueAtTime(0.0001, s0 + 0.34);
      o.connect(g); g.connect(out(1)); o.start(s0); lfo.start(s0); o.stop(s0 + 0.36); lfo.stop(s0 + 0.36); }
  },
  pop() {
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.setValueAtTime(400, t); o.frequency.exponentialRampToValueAtTime(1200, t + 0.08);
    g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(out(1)); o.start(t); o.stop(t + 0.15);
  }
};

export function play(name, arg) {
  if (!enabled || !ctx || ctx.state !== 'running') return;
  try { sounds[name] && sounds[name](arg); } catch { /* ignora */ }
}

export function vibrate(pattern) {
  try { navigator.vibrate && navigator.vibrate(pattern); } catch { /* ignora */ }
}
