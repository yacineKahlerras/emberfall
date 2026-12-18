// Tiny synthesized sound effects: no audio files to download.

let ctx: AudioContext | null = null;
let master: GainNode;
let noise: AudioBuffer;

export function initAudio() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function noiseBurst(type: BiquadFilterType, f0: number, f1: number, dur: number, peak: number, q = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  env(g, t, peak, 0.01, dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, peak: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  env(g, t, peak, 0.005, dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  swoosh: (pitch = 1) => noiseBurst('bandpass', 500 * pitch, 2800 * pitch, 0.2, 0.35, 1.4),
  hit: (heavy = false) => {
    noiseBurst('lowpass', 2500, 300, heavy ? 0.18 : 0.1, heavy ? 0.7 : 0.5);
    tone('sine', heavy ? 160 : 220, 50, heavy ? 0.25 : 0.14, heavy ? 0.6 : 0.4);
  },
  clang: () => { tone('triangle', 1400, 900, 0.15, 0.15); tone('square', 2100, 1700, 0.08, 0.05); },
  hurt: () => { tone('sawtooth', 260, 90, 0.22, 0.2); noiseBurst('lowpass', 1200, 200, 0.15, 0.3); },
  squish: () => { tone('sine', 420, 70, 0.18, 0.35); noiseBurst('bandpass', 900, 300, 0.12, 0.15, 3); },
  slam: () => { tone('sine', 90, 30, 0.6, 0.9); noiseBurst('lowpass', 800, 60, 0.6, 0.8); },
  roll: () => noiseBurst('lowpass', 900, 200, 0.3, 0.25),
  break: () => { noiseBurst('bandpass', 1800, 400, 0.2, 0.5, 2); tone('square', 180, 60, 0.12, 0.12); },
  chime: () => [523, 659, 784, 1047].forEach((f, i) => tone('sine', f, f, 0.35, 0.18, i * 0.09)),
  talk: () => tone('triangle', 330 + Math.random() * 120, 300, 0.05, 0.05),
  upgrade: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f * 1.01, 0.5, 0.15, i * 0.07)),
  heal: () => [523, 784, 1047].forEach((f, i) => tone('sine', f, f * 1.5, 0.4, 0.12, i * 0.1)),
  fire: () => { noiseBurst('bandpass', 300, 1400, 0.35, 0.4, 0.8); tone('sawtooth', 120, 60, 0.3, 0.08); },
  boom: () => { tone('sine', 110, 28, 0.7, 0.9); noiseBurst('lowpass', 1600, 80, 0.7, 0.9); noiseBurst('bandpass', 900, 200, 0.4, 0.4, 0.6); },
  block: () => { tone('triangle', 900, 500, 0.18, 0.25); noiseBurst('lowpass', 2200, 400, 0.08, 0.4); },
  parry: () => { tone('triangle', 1800, 1500, 0.5, 0.25); tone('sine', 2700, 2600, 0.6, 0.12); noiseBurst('highpass', 3000, 6000, 0.1, 0.3); },
  charge: (k: number) => tone('sine', 180 + k * 500, 200 + k * 520, 0.08, 0.05 + k * 0.06),
  arrow: () => noiseBurst('highpass', 2500, 900, 0.12, 0.25, 2),
  bark: () => { tone('square', 520, 300, 0.07, 0.1); tone('sawtooth', 380, 220, 0.09, 0.08, 0.02); },
  howl: () => { tone('sine', 300, 600, 0.6, 0.15); tone('sine', 600, 420, 0.9, 0.12, 0.55); },
  roar: () => { tone('sawtooth', 90, 45, 1.3, 0.35); noiseBurst('lowpass', 900, 100, 1.2, 0.6); tone('square', 60, 35, 1.2, 0.08); },
  hiss: () => noiseBurst('highpass', 3000, 5000, 0.4, 0.25, 0.5),
  chest: () => [392, 494, 587, 784].forEach((f, i) => tone('triangle', f, f, 0.3, 0.14, i * 0.07)),
  pick: () => tone('sine', 880, 1320, 0.12, 0.12),
  heartbeat: () => { tone('sine', 70, 45, 0.14, 0.5); tone('sine', 65, 40, 0.16, 0.4, 0.2); },
  coin: () => { tone('square', 1568, 1568, 0.05, 0.05); tone('square', 2093, 2093, 0.18, 0.05, 0.05); },
  drink: () => { for (let i = 0; i < 4; i++) tone('sine', 300 + i * 40, 180, 0.09, 0.12, i * 0.13); },
  levelUp: () => {
    [262, 330, 392, 523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f * 1.005, 0.6, 0.14, i * 0.06));
    tone('sine', 131, 131, 1.2, 0.2, 0.05);
  },
  shop: () => [784, 988].forEach((f, i) => tone('triangle', f, f, 0.2, 0.12, i * 0.08)),
  warp: () => { tone('sine', 200, 1400, 0.9, 0.2); noiseBurst('bandpass', 400, 3000, 0.8, 0.25, 0.7); },
  death: () => { tone('sawtooth', 200, 40, 1.2, 0.25); noiseBurst('lowpass', 600, 80, 1.0, 0.3); },
};
