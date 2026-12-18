// Tiny synthesized sound effects: no audio files to download.

let ctx: AudioContext | null = null;
let master: GainNode;
let noise: AudioBuffer;

/** Player volume settings, 0..1 each (the pause menu sets these). */
export const volume = {
  master: 1,
  music: 1,
  set(m: number, mu: number) {
    this.master = m;
    this.music = mu;
    if (ctx) master.gain.setTargetAtTime(0.5 * m * m, ctx.currentTime, 0.05);
    if (ctx && musicGain) musicGain.gain.setTargetAtTime(musicOn ? Math.max(0.0001, 0.55 * mu * mu) : 0.0001, ctx.currentTime, 0.1);
  },
};

export function initAudio() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.5 * volume.master * volume.master;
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
  /** One hoof striking the ground: a soft low thud with a little grit. k scales loudness (0..1). */
  hoof: (k = 1) => {
    const p = 0.85 + Math.random() * 0.3;
    tone('sine', 150 * p, 55 * p, 0.07, 0.07 * k);
    noiseBurst('lowpass', 900 * p, 180, 0.05, 0.05 * k, 0.8);
  },
  whistle: () => { tone('sine', 1500, 2300, 0.16, 0.12); tone('sine', 1900, 1250, 0.28, 0.12, 0.2); },
  snort: () => noiseBurst('bandpass', 700, 260, 0.35, 0.16, 1.2),
  neigh: () => { tone('sawtooth', 620, 880, 0.25, 0.05); tone('sawtooth', 900, 420, 0.7, 0.05, 0.22); noiseBurst('bandpass', 1400, 600, 0.6, 0.06, 2); },
  // Fishing: the rod whips, line sings off the reel, the bobber plops down; a bite, the reel's click, a snapped line
  cast: () => { noiseBurst('bandpass', 700, 3200, 0.22, 0.3, 1.6); tone('sine', 2400, 1300, 0.5, 0.025, 0.08); },
  plop: () => { tone('sine', 620, 180, 0.12, 0.3); noiseBurst('lowpass', 1800, 300, 0.18, 0.18, 0.8); },
  bite: () => { tone('sine', 300, 90, 0.2, 0.45); noiseBurst('lowpass', 2600, 250, 0.3, 0.4, 0.7); tone('triangle', 1320, 1320, 0.12, 0.08, 0.06); },
  reel: (k = 1) => { tone('square', 3200 + Math.random() * 300, 2600, 0.018, 0.02 * k); noiseBurst('highpass', 4000, 6000, 0.02, 0.05 * k, 2); },
  snap: () => { noiseBurst('highpass', 5000, 1500, 0.09, 0.4, 1.5); tone('triangle', 1900, 420, 0.25, 0.12); },
};

// ---------- Generative music: a calm pad and plucked melody, drums when fighting ----------
const CHORDS: Record<string, number[][]> = {
  // semitones above A2 (110 Hz)
  calm: [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 10, 15, 19], [-2, 5, 10, 14]], // Am F C G
  dark: [[0, 7, 12, 15], [1, 8, 13, 16], [-2, 5, 10, 13], [0, 3, 7, 12]], // Am Bb Gm Am(low)
};
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const hz = (semi: number) => 110 * Math.pow(2, semi / 12);
let musicGain: GainNode | null = null, padGain: GainNode, combatGain: GainNode, padFilter: BiquadFilterNode;
let nextChord = 0, chordI = 0, nextNote = 0, nextBeat = 0, beatI = 0;
let combatK = 0, mood: 'calm' | 'dark' = 'calm';
let musicOn = true;

function musicInit() {
  if (!ctx || musicGain) return;
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.0001;
  musicGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.55 * volume.music * volume.music), ctx.currentTime + 4);
  musicGain.connect(master);
  padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 900;
  padFilter.Q.value = 0.4;
  padGain = ctx.createGain();
  padGain.gain.value = 0.11;
  padFilter.connect(padGain).connect(musicGain);
  combatGain = ctx.createGain();
  combatGain.gain.value = 0;
  combatGain.connect(musicGain);
  nextChord = nextNote = nextBeat = ctx.currentTime + 0.5;
}

/** One sustained chord: detuned saws through a soft filter, slow swell and fade. */
function padChord(notes: number[], t: number, dur: number) {
  for (const n of notes) for (const det of [-7, 6]) {
    const o = ctx!.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = hz(n);
    o.detune.value = det;
    const g = ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.1);
    o.connect(g).connect(padFilter);
    o.start(t);
    o.stop(t + dur * 1.15);
  }
}

function pluck(semi: number, t: number, vol = 0.07) {
  const o = ctx!.createOscillator();
  o.type = 'triangle';
  o.frequency.value = hz(semi + 12);
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
  o.connect(g).connect(musicGain!);
  o.start(t);
  o.stop(t + 1.7);
}

function drum(t: number, low: boolean) {
  const o = ctx!.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(low ? 95 : 160, t);
  o.frequency.exponentialRampToValueAtTime(low ? 38 : 70, t + 0.25);
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(low ? 0.5 : 0.22, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (low ? 0.45 : 0.2));
  o.connect(g).connect(combatGain);
  o.start(t);
  o.stop(t + 0.5);
}

export const music = {
  get on() { return musicOn; },
  toggle() {
    musicOn = !musicOn;
    if (musicGain && ctx) musicGain.gain.setTargetAtTime(musicOn ? Math.max(0.0001, 0.55 * volume.music * volume.music) : 0.0001, ctx.currentTime, 0.4);
    return musicOn;
  },
  /** Call every frame. \`combat\`: enemies are fighting you; \`dark\`: haunted places. */
  update(dt: number, combat: boolean, dark: boolean) {
    if (!ctx) return;
    musicInit();
    combatK += ((combat ? 1 : 0) - combatK) * Math.min(1, dt * (combat ? 1.5 : 0.35));
    combatGain.gain.setTargetAtTime(combatK * 0.9, ctx.currentTime, 0.1);
    padFilter.frequency.setTargetAtTime((dark ? 600 : 950) + combatK * 900, ctx.currentTime, 0.5);
    mood = dark ? 'dark' : 'calm';
    const now = ctx.currentTime, ahead = now + 0.3;
    // chords every 8 s (4 s in combat)
    if (nextChord < ahead) {
      const len = combatK > 0.5 ? 4 : 8;
      const ch = CHORDS[mood][chordI++ % 4];
      padChord(ch, nextChord, len);
      nextChord += len;
    }
    // sparse melody that leans on the chord tones
    if (nextNote < ahead) {
      if (Math.random() < (combatK > 0.5 ? 0.3 : 0.55)) {
        const s = SCALE[Math.floor(Math.random() * SCALE.length)];
        pluck(s + (Math.random() < 0.3 ? 12 : 0), nextNote);
        if (Math.random() < 0.25) pluck(s + 7, nextNote + 0.25, 0.04);
      }
      nextNote += [0.5, 0.75, 1, 1.5][Math.floor(Math.random() * 4)];
    }
    // war drums: low on 1 and 3, light on the off-beats
    if (nextBeat < ahead) {
      if (combatK > 0.05) { const b = beatI % 8; if (b === 0 || b === 3 || b === 4) drum(nextBeat, true); else if (b % 2 === 1) drum(nextBeat, false); }
      beatI++;
      nextBeat += 60 / 110 / 2;
    }
  },
};

// ---------- Ambience: wind everywhere, birdsong in the green places, frogs and drips in the fen ----------
export type Biome = 'town' | 'field' | 'forest' | 'marsh' | 'haunt' | 'heath';
let ambGain: GainNode | null = null, windGain: GainNode, windFilter: BiquadFilterNode;
let nextBird = 0, nextFrog = 0, nextDrip = 0, windT = 0;

function ambInit() {
  if (!ctx || ambGain) return;
  ambGain = ctx.createGain();
  ambGain.gain.value = 0.0001;
  ambGain.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 3);
  ambGain.connect(master);
  // looping noise through a band-pass whose centre wanders: gusts
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 420;
  windFilter.Q.value = 0.7;
  windGain = ctx.createGain();
  windGain.gain.value = 0.03;
  src.connect(windFilter).connect(windGain).connect(ambGain);
  src.start();
}

/** A songbird: a few quick, rising-falling whistles. */
function bird(t: number, pan: number) {
  const base = 2400 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 4), step = 0.07 + Math.random() * 0.06;
  const p = ctx!.createStereoPanner();
  p.pan.value = pan;
  p.connect(ambGain!);
  for (let i = 0; i < n; i++) {
    const s = t + i * step, f = base * (1 + (Math.random() - 0.5) * 0.25);
    const o = ctx!.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, s);
    o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.35 : 0.75), s + step * 0.8);
    const g = ctx!.createGain();
    env(g, s, 0.018 + Math.random() * 0.014, 0.008, step * 0.8);
    o.connect(g).connect(p);
    o.start(s);
    o.stop(s + step);
  }
}

/** A frog: a throaty, pulsing croak. */
function frog(t: number, pan: number) {
  const f = 90 + Math.random() * 70, pulses = 2 + Math.floor(Math.random() * 3);
  const p = ctx!.createStereoPanner();
  p.pan.value = pan;
  p.connect(ambGain!);
  for (let i = 0; i < pulses; i++) {
    const s = t + i * 0.11;
    const o = ctx!.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(f * 1.15, s);
    o.frequency.exponentialRampToValueAtTime(f, s + 0.08);
    const lp = ctx!.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = ctx!.createGain();
    env(g, s, 0.05, 0.01, 0.08);
    o.connect(lp).connect(g).connect(p);
    o.start(s);
    o.stop(s + 0.12);
  }
}

/** A water drip: a short pitched plink. */
function drip(t: number, pan: number) {
  const o = ctx!.createOscillator();
  o.type = 'sine';
  const f = 900 + Math.random() * 900;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.05);
  const g = ctx!.createGain();
  env(g, t, 0.025, 0.003, 0.09);
  const p = ctx!.createStereoPanner();
  p.pan.value = pan;
  o.connect(g).connect(p).connect(ambGain!);
  o.start(t);
  o.stop(t + 0.12);
}

// ---------- Rain: a hiss layer and a rare, distant roll of thunder (weather.ts sets ambience.rain) ----------
let rainGain: GainNode | null = null, rainLP: BiquadFilterNode, nextThunder = 0;

function rainInit() {
  if (!ctx || rainGain) return;
  rainGain = ctx.createGain();
  rainGain.gain.value = 0;
  rainLP = ctx.createBiquadFilter();
  rainLP.type = 'lowpass';
  rainLP.frequency.value = 7000;
  rainLP.connect(rainGain).connect(ambGain!);
  // fine hiss of drops, plus a softer low patter, each from its own offset into the noise loop
  for (const [type, f, q, g, rate] of [['highpass', 1500, 0.5, 1, 1], ['bandpass', 520, 0.6, 0.55, 0.93]] as const) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = rate;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    const lg = ctx.createGain();
    lg.gain.value = g;
    src.connect(fl).connect(lg).connect(rainLP);
    src.start(0, Math.random());
  }
}

/** Distant thunder: a slow-swelling low rumble with a few softer after-rolls. */
function thunder(t: number, muffled: boolean) {
  const src = ctx!.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.playbackRate.value = 0.5;
  const lp = ctx!.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(muffled ? 110 : 190, t);
  lp.frequency.exponentialRampToValueAtTime(70, t + 5);
  lp.Q.value = 0.8;
  const g = ctx!.createGain();
  const peak = (muffled ? 0.06 : 0.14) * (0.7 + Math.random() * 0.3);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.6);
  g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 1.6);
  g.gain.exponentialRampToValueAtTime(peak * 0.7, t + 2.2);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 5.5);
  const p = ctx!.createStereoPanner();
  p.pan.value = Math.random() * 1.2 - 0.6;
  src.connect(lp).connect(g).connect(p).connect(ambGain!);
  src.start(t, Math.random() * 0.5);
  src.stop(t + 5.6);
}

export const ambience = {
  /** Rain intensity 0..1, set by the weather each frame. */
  rain: 0,
  /** True while the player is underground: rain and thunder are heard dull and far. */
  rainMuffled: false,
  update(dt: number, biome: Biome, altitude: number) {
    if (!ctx) return;
    ambInit();
    const now = ctx.currentTime;
    if (this.rain > 0.001 || rainGain) {
      rainInit();
      const r = this.rain;
      rainGain!.gain.setTargetAtTime(r * (0.05 + 0.03 * r) * (this.rainMuffled ? 0.3 : 1), now, 0.5);
      rainLP.frequency.setTargetAtTime(this.rainMuffled ? 650 : 7000, now, 0.3);
      if (r > 0.85 && now > nextThunder) {
        if (nextThunder > 0) thunder(now + 0.05, this.rainMuffled);
        nextThunder = now + 30 + Math.random() * 45;
      }
      if (r < 0.85) nextThunder = Math.max(nextThunder, now + 8 + Math.random() * 12);
    }
    windT += dt;
    // wind: stronger in the open and up high, gusting slowly
    const gust = 0.6 + 0.4 * Math.sin(windT * 0.23) * Math.sin(windT * 0.07 + 1.3);
    const open = biome === 'heath' ? 1.4 : biome === 'field' ? 1 : biome === 'forest' ? 0.55 : biome === 'town' ? 0.4 : 0.8;
    windGain.gain.setTargetAtTime((0.012 + 0.03 * gust * open) * (1 + Math.min(altitude, 30) / 20), now, 0.6);
    windFilter.frequency.setTargetAtTime(300 + gust * 380, now, 0.6);
    const pan = () => Math.random() * 1.6 - 0.8;
    const birdy = biome === 'forest' ? 1.3 : biome === 'field' || biome === 'town' ? 3.5 : biome === 'heath' ? 6 : 0;
    if (birdy && now > nextBird) { bird(now + 0.05, pan()); nextBird = now + birdy * (0.4 + Math.random() * 1.2); }
    if (!birdy) nextBird = now + 1;
    if (biome === 'marsh' && now > nextFrog) { frog(now + 0.05, pan()); nextFrog = now + 0.5 + Math.random() * 2.2; }
    if ((biome === 'marsh' || biome === 'haunt') && now > nextDrip) { drip(now + 0.05, pan()); nextDrip = now + 1.2 + Math.random() * 3; }
  },
};
