// Musical instrument recipes (piano, plucked strings, bells, tinks), rendered once and pitched by playback rate.
// ---------- musical instruments (rendered at a modest rate, pitched by playbackRate) ----------
import type { Mono } from './types';
import { rng, mtof, clamp, TAU, normalize, fadeEdges, trim, alloc } from './util';
import { noiseBurst, addModes } from './resonators';
import { Biquad } from './biquad';
import type { Mode } from './resonators';

/** Piano note: additive partials with stiffness inharmonicity, two-string beating and a two-stage decay. */
export function piano(sampleRate: number, midi: number, seed: number): Mono {
  const random = rng(seed + midi * 3),
    f0 = mtof(midi),
    duration = clamp(2 + (100 - midi) * 0.065, 1.8, 6),
    sampleCount = Math.ceil(sampleRate * duration),
    output = new Float32Array(sampleCount);
  const inharmonicity = 0.00008 * Math.pow(2, (midi - 48) / 18);
  const slow = clamp(9 - (midi - 36) * 0.11, 1.6, 9);
  for (let k = 1; k <= 36; k++) {
    const partialFreq = k * f0 * Math.sqrt(1 + inharmonicity * k * k);
    if (partialFreq > Math.min(sampleRate * 0.45, 9000)) break;
    let a = (1 / Math.pow(k, 1.25)) * (0.25 + 0.75 * Math.abs(Math.sin((Math.PI * k) / 7.4)));
    a /= 1 + Math.pow(partialFreq / 2600, 2);
    const fastDecay = 0.22 + 0.9 / k,
      slowDecay = slow / (1 + 0.3 * (k - 1));
    const fastDecayPerSample = Math.exp(-1 / (fastDecay * sampleRate)),
      slowDecayPerSample = Math.exp(-1 / (slowDecay * sampleRate));
    const detune = (0.4 + random() * 0.8) / 1200;
    const w1 = (TAU * partialFreq * (1 + detune)) / sampleRate,
      w2 = (TAU * partialFreq * (1 - detune)) / sampleRate;
    const c1 = Math.cos(w1),
      s1 = Math.sin(w1),
      c2 = Math.cos(w2),
      s2 = Math.sin(w2);
    let re1 = 1,
      im1 = 0,
      re2 = Math.cos(random() * 0.5),
      im2 = Math.sin(random() * 0.5),
      fastLevel = 0.62 * a,
      slowLevel = 0.38 * a;
    for (let i = 0; i < sampleCount; i++) {
      output[i] += (im1 + im2) * (fastLevel + slowLevel);
      fastLevel *= fastDecayPerSample;
      slowLevel *= slowDecayPerSample;
      const a1 = re1 * c1 - im1 * s1;
      im1 = re1 * s1 + im1 * c1;
      re1 = a1;
      const a2 = re2 * c2 - im2 * s2;
      im2 = re2 * s2 + im2 * c2;
      re2 = a2;
    }
  }
  noiseBurst(output, sampleRate, random, 0, {
    type: 'lp',
    f0: 2500,
    f1: 900,
    q: 0.7,
    attack: 0.0005,
    decay: 0.006,
    amp: 0.25,
  });
  return normalize(fadeEdges(output, sampleRate, 1.5, 80), 0.8);
}

/** Plucked string (Karplus-Strong with fractional delay and a pluck-position comb), with a small body. */
export function pluck(
  sampleRate: number,
  midi: number,
  seed: number,
  options: { bright: number; decay: number; body: 'lute' | 'harp' | 'bass' },
): Mono {
  const random = rng(seed + midi * 5),
    frequency = mtof(midi),
    duration = options.decay + 0.3,
    sampleCount = Math.ceil(sampleRate * duration),
    output = new Float32Array(sampleCount);
  const s = 0.5 - options.bright * 0.42; // loop filter weight on the older sample: 0.5 darkest
  const delayLength = sampleRate / frequency - s;
  const L = Math.ceil(delayLength) + 4,
    line = new Float32Array(L);
  const g = Math.pow(10, -3 / (options.decay * frequency));
  // excitation: a short noise burst, softened and combed by pluck position
  const exLen = Math.max(2, Math.floor(delayLength)),
    excitation = new Float32Array(exLen);
  let lp = 0;
  const a = 0.15 + options.bright * 0.8;
  for (let i = 0; i < exLen; i++) {
    lp += a * (random() * 2 - 1 - lp);
    excitation[i] = lp;
  }
  const pos = Math.floor(exLen * (options.body === 'harp' ? 0.5 : 0.18));
  for (let i = exLen - 1; i >= pos; i--) excitation[i] -= excitation[i - pos];
  let w = 0,
    prev = 0;
  for (let i = 0; i < sampleCount; i++) {
    const readPos = w - delayLength;
    const readIndex = Math.floor(readPos),
      readFrac = readPos - readIndex;
    const i0 = ((readIndex % L) + L) % L,
      i1 = (i0 + 1) % L;
    const d = line[i0] * (1 - readFrac) + line[i1] * readFrac; // delayed by N
    const y = (i < exLen ? excitation[i] : 0) + g * ((1 - s) * d + s * prev);
    prev = d;
    line[w % L] = y;
    output[i] = y;
    w++;
  }
  const bodies: [number, number, number][] =
    options.body === 'lute'
      ? [
          [260, 2, 5],
          [560, 2.5, 3.5],
          [2600, 1, -3],
        ]
      : options.body === 'harp'
        ? [
            [200, 1.5, 3],
            [3500, 0.8, -4],
          ]
        : [
            [110, 1.5, 4],
            [900, 0.8, -6],
          ];
  for (const [bf, q, db] of bodies) new Biquad(sampleRate, 'peak', bf, q, db).process(output);
  new Biquad(sampleRate, 'hp', Math.min(70, frequency * 0.6), 0.7).process(output);
  return normalize(trim(fadeEdges(output, sampleRate, 0.5, 60), sampleRate), 0.8);
}

/** A bell: the classic church-bell partial set (hum, prime, minor third, fifth, nominal...) with beating pairs. */
export function bell(sampleRate: number, f0: number, seed: number, duration = 5): Mono {
  const random = rng(seed + 400),
    output = alloc(sampleRate, duration);
  const PARTIALS: [number, number, number][] = [
    [0.5, 0.55, 1],
    [1, 1, 0.75],
    [1.183, 0.55, 0.55],
    [1.506, 0.35, 0.45],
    [2, 0.5, 0.35],
    [2.514, 0.22, 0.25],
    [2.662, 0.2, 0.22],
    [3.011, 0.16, 0.16],
    [4.166, 0.09, 0.1],
  ];
  const modes: Mode[] = [];
  for (const [q, a, d] of PARTIALS) {
    modes.push(
      { f: f0 * q, a, d: d * duration * 0.55 },
      { f: f0 * q + 0.4 + random() * 1.4, a: a * 0.7, d: d * duration * 0.5 },
    );
  }
  addModes(output, sampleRate, 0, modes, 0.6, random);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'bp',
    f0: f0 * 4,
    f1: f0 * 3,
    q: 1,
    attack: 0.0005,
    decay: 0.01,
    amp: 0.3,
  });
  return normalize(trim(fadeEdges(output, sampleRate, 1, 200), sampleRate), 0.8);
}

/** Small glassy chime (FM-like: a sine pair with a 3.5:1 partial). For UI sparkle and potions. */
export function tink(sampleRate: number, frequency: number, seed: number): Mono {
  const random = rng(seed + 900),
    output = alloc(sampleRate, 1.2);
  addModes(
    output,
    sampleRate,
    0,
    [
      { f: frequency, a: 1, d: 0.35 },
      { f: frequency * 2.01, a: 0.25, d: 0.18 },
      { f: frequency * 3.5, a: 0.18, d: 0.09 },
      { f: frequency * 1.002 + 1, a: 0.5, d: 0.3 },
    ],
    1,
    random,
  );
  return normalize(trim(output, sampleRate), 0.8);
}
