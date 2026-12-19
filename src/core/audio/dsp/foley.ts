// Combat and handling foley: swings through the air, impacts by material, metal rings, coins, creaks.
import type { Mono, Material } from './types';
import { rng, alloc, TAU, normalize, fadeEdges, trim } from './util';
import { Biquad } from './biquad';
import { thump, noiseBurst, crackle, addModes, bubble, resonate } from './resonators';
import type { Mode } from './resonators';

/** Air moving past something: a band of noise whose centre follows the speed envelope. */
export function whoosh(sampleRate: number, kind: 'blade' | 'cloth' | 'heavy' | 'arrow', seed: number): Mono {
  const random = rng(seed * 13 + kind.length);
  const duration = kind === 'blade' ? 0.3 : kind === 'cloth' ? 0.42 : kind === 'heavy' ? 0.5 : 0.28;
  const output = alloc(sampleRate, duration + 0.05),
    sampleCount = output.length;
  const peakAt = kind === 'arrow' ? 0.08 : 0.5 + random() * 0.12;
  const [fLo, fHi] =
    kind === 'blade'
      ? [700, 2900 + random() * 700]
      : kind === 'cloth'
        ? [260, 900]
        : kind === 'heavy'
          ? [260, 1500]
          : [1400, 4200];
  const bandpass = new Biquad(sampleRate),
    edge = new Biquad(sampleRate),
    lowpass = new Biquad(sampleRate, 'lp', 7000, 0.7);
  const flutter = 14 + random() * 10;
  for (let i = 0; i < sampleCount; i++) {
    const x = i / sampleCount;
    const envelope = x < peakAt ? Math.pow(x / peakAt, 1.8) : Math.exp(-(x - peakAt) * (kind === 'arrow' ? 6 : 9));
    if ((i & 15) === 0) {
      const frequency = fLo + (fHi - fLo) * envelope;
      bandpass.set('bp', frequency, kind === 'cloth' ? 0.8 : 1.3);
      edge.set('bp', frequency * 2.3, 9);
    }
    const w = random() * 2 - 1;
    let s = bandpass.run(w);
    if (kind === 'blade' || kind === 'arrow') s += edge.run(w) * 0.35;
    if (kind === 'cloth') s *= 0.75 + 0.25 * Math.sin(TAU * flutter * (i / sampleRate) + random() * 0.3);
    output[i] = lowpass.run(s) * envelope;
  }
  if (kind === 'heavy') thump(output, sampleRate, Math.floor(sampleCount * peakAt * 0.7), 90, 50, 0.05, 0.12, 0.2);
  return normalize(fadeEdges(output, sampleRate, 2, 20), 0.89);
}

/** A blow landing on something. */
export function impact(sampleRate: number, material: Material, seed: number, heavy: boolean): Mono {
  const random = rng(seed * 97 + material.length * 5 + (heavy ? 1 : 0));
  const output = alloc(
    sampleRate,
    material === 'metal' ? (heavy ? 1.6 : 1.1) : material === 'shield' ? 0.8 : heavy ? 0.5 : 0.35,
  );
  const strength = heavy ? 1 : 0.8;
  switch (material) {
    case 'flesh':
      fleshImpact(output, sampleRate, random, heavy, strength);
      break;
    case 'bone':
      boneImpact(output, sampleRate, random, heavy, strength);
      break;
    case 'metal':
      metalImpact(output, sampleRate, random, heavy, strength);
      break;
    case 'slime':
      slimeImpact(output, sampleRate, random, heavy, strength);
      break;
    case 'wood':
      woodImpact(output, sampleRate, random, heavy, strength);
      break;
    case 'shield':
      shieldImpact(output, sampleRate, random, heavy, strength);
      break;
  }
  return normalize(trim(output, sampleRate), 0.89);
}

function fleshImpact(output: Float32Array, sampleRate: number, random: () => number, heavy: boolean, strength: number) {
  thump(output, sampleRate, 0, heavy ? 120 : 160, heavy ? 42 : 55, 0.02, heavy ? 0.09 : 0.06, 1);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'lp',
    f0: 2200,
    f1: 450,
    q: 0.7,
    attack: 0.001,
    decay: heavy ? 0.05 : 0.035,
    amp: 0.8,
  });
  noiseBurst(output, sampleRate, random, 0, {
    type: 'bp',
    f0: 2800,
    f1: 1800,
    q: 1.2,
    attack: 0.0005,
    decay: 0.01,
    amp: 0.6,
  });
  if (heavy)
    crackle(output, sampleRate, random, 3000, 0.03, 0.4, Math.floor(sampleRate * 0.004), Math.floor(sampleRate * 0.06));
}

function boneImpact(output: Float32Array, sampleRate: number, random: () => number, heavy: boolean, strength: number) {
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 3200,
    f1: 2000,
    q: 0.8,
    attack: 0.0003,
    decay: 0.004,
    amp: 1,
  });
  const b = 0.9 + random() * 0.25;
  addModes(
    output,
    sampleRate,
    0,
    [
      { f: 820 * b, a: 0.5, d: 0.06 },
      { f: 1430 * b, a: 0.4, d: 0.045 },
      { f: 2210 * b, a: 0.3, d: 0.03 },
      { f: 3150 * b, a: 0.2, d: 0.018 },
    ],
    strength,
    random,
  );
  thump(output, sampleRate, 0, 220, 100, 0.01, 0.03, 0.4 * strength);
  crackle(output, sampleRate, random, 2500, 0.04, 0.35, Math.floor(sampleRate * 0.006), Math.floor(sampleRate * 0.08));
}

function metalImpact(output: Float32Array, sampleRate: number, random: () => number, heavy: boolean, strength: number) {
  const frequency = (heavy ? 420 : 560) * (0.92 + random() * 0.16);
  const ratios = [1, 2.32, 4.25, 6.63, 9.38, 12.1],
    amps = [1, 0.75, 0.55, 0.35, 0.22, 0.12],
    decays = [0.55, 0.42, 0.3, 0.2, 0.13, 0.08];
  const modes: Mode[] = [];
  ratios.forEach((resonance, i) => {
    const d = decays[i] * (heavy ? 1.3 : 1);
    modes.push(
      { f: frequency * resonance, a: amps[i] * 0.5, d },
      { f: frequency * resonance + 0.6 + random() * 1.8, a: amps[i] * 0.4, d },
    );
  });
  addModes(output, sampleRate, 0, modes, 0.6, random);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 4000,
    f1: 2500,
    q: 0.7,
    attack: 0.0003,
    decay: 0.006,
    amp: 1.2,
  });
  thump(output, sampleRate, 0, 200, 90, 0.01, 0.03, 0.4);
}

function slimeImpact(output: Float32Array, sampleRate: number, random: () => number, heavy: boolean, strength: number) {
  const bandpass = new Biquad(sampleRate),
    n = Math.floor(sampleRate * 0.28);
  for (let i = 0; i < n; i++) {
    const time = i / sampleRate,
      x = time / 0.28;
    if ((i & 15) === 0)
      bandpass.set('bp', 260 + 700 * Math.sin(Math.PI * Math.min(1, x * 1.3)) + 80 * Math.sin(TAU * 18 * time), 4);
    output[i] += bandpass.run(random() * 2 - 1) * Math.sin(Math.PI * Math.min(1, x * 1.1 + 0.02)) * 1.6;
  }
  thump(output, sampleRate, 0, 180, 70, 0.02, 0.06, 0.5);
  for (let b = 0; b < 3; b++)
    bubble(output, sampleRate, Math.floor(sampleRate * (0.03 + random() * 0.15)), 300 + random() * 400, 0.025, 0.35);
}

function woodImpact(output: Float32Array, sampleRate: number, random: () => number, heavy: boolean, strength: number) {
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 2500,
    f1: 1200,
    q: 0.7,
    attack: 0.0005,
    decay: 0.008,
    amp: 1,
  });
  addModes(
    output,
    sampleRate,
    0,
    [
      { f: 240 + random() * 60, a: 0.6, d: 0.07 },
      { f: 590 + random() * 90, a: 0.5, d: 0.05 },
      { f: 1100 + random() * 200, a: 0.3, d: 0.03 },
    ],
    1,
    random,
  );
  crackle(output, sampleRate, random, 4000, 0.09, 0.6, Math.floor(sampleRate * 0.004), Math.floor(sampleRate * 0.3));
  thump(output, sampleRate, 0, 130, 60, 0.02, 0.08, 0.6);
}

function shieldImpact(
  output: Float32Array,
  sampleRate: number,
  random: () => number,
  heavy: boolean,
  strength: number,
) {
  // a braced shield: a dull wooden thunk with an iron boss ringing underneath
  thump(output, sampleRate, 0, 150, 70, 0.015, 0.07, 1);
  addModes(
    output,
    sampleRate,
    0,
    [
      { f: 190, a: 0.5, d: 0.08 },
      { f: 470, a: 0.35, d: 0.05 },
    ],
    1,
    random,
  );
  const frequency = 680 * (0.95 + random() * 0.1);
  addModes(
    output,
    sampleRate,
    0,
    [
      { f: frequency, a: 0.22, d: 0.35 },
      { f: frequency * 2.71, a: 0.16, d: 0.22 },
      { f: frequency * 5.1, a: 0.1, d: 0.12 },
      { f: frequency * 2.71 + 1.3, a: 0.12, d: 0.22 },
    ],
    1,
    random,
  );
  noiseBurst(output, sampleRate, random, 0, {
    type: 'lp',
    f0: 3000,
    f1: 600,
    q: 0.7,
    attack: 0.0005,
    decay: 0.03,
    amp: 0.8,
  });
}

/** A struck bright metal ring (parry), long and shimmering. */
export function ring(sampleRate: number, seed: number, frequency = 1350): Mono {
  const random = rng(seed * 7 + 3),
    output = alloc(sampleRate, 2.2);
  const ratios = [1, 2.76, 5.4, 8.93],
    decays = [1.5, 0.9, 0.5, 0.3],
    amps = [1, 0.6, 0.35, 0.2];
  const modes: Mode[] = [];
  ratios.forEach((resonance, i) => {
    modes.push(
      { f: frequency * resonance, a: amps[i], d: decays[i] },
      { f: frequency * resonance * 1.0018 + 0.7, a: amps[i] * 0.8, d: decays[i] * 0.9 },
    );
  });
  addModes(output, sampleRate, 0, modes, 0.5, random);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 6000,
    f1: 3500,
    q: 0.7,
    attack: 0.0003,
    decay: 0.008,
    amp: 1.4,
  });
  return normalize(trim(output, sampleRate), 0.89);
}

/** A coin: two quick clinks of small bright inharmonic modes. */
export function coin(sampleRate: number, seed: number): Mono {
  const random = rng(seed * 11 + 1),
    output = alloc(sampleRate, 0.7);
  const clink = (at: number, frequency: number, a: number) =>
    addModes(
      output,
      sampleRate,
      Math.floor(at * sampleRate),
      [
        { f: frequency, a, d: 0.22 },
        { f: frequency * 1.53, a: a * 0.6, d: 0.16 },
        { f: frequency * 2.31, a: a * 0.4, d: 0.1 },
        { f: frequency * 3.04, a: a * 0.25, d: 0.06 },
        { f: frequency * 1.003 + 2, a: a * 0.5, d: 0.2 },
      ],
      1,
      random,
    );
  const clinkFreq = 2100 + random() * 300;
  clink(0, clinkFreq, 1);
  clink(0.045 + random() * 0.03, clinkFreq * (1.08 + random() * 0.1), 0.45);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 7000,
    f1: 5000,
    q: 0.7,
    attack: 0.0002,
    decay: 0.003,
    amp: 0.8,
  });
  return normalize(trim(output, sampleRate), 0.89);
}

/** Wood stick-slip creak (doors, lids, branches): a jittered pulse train through wooden resonances. */
export function creak(sampleRate: number, seed: number, duration = 0.7, pitch = 1): Mono {
  const random = rng(seed * 19 + 5),
    sampleCount = Math.ceil(sampleRate * duration),
    source = new Float32Array(sampleCount);
  let next = 0;
  for (let i = 0; i < sampleCount; i++) {
    const x = i / sampleCount;
    if (i >= next) {
      source[i] = (0.6 + random() * 0.4) * Math.sin(Math.PI * Math.min(1, x * 1.2));
      const frequency = (28 + 40 * Math.sin(Math.PI * x) + 12 * Math.sin(TAU * 1.7 * x)) * pitch;
      next = i + Math.max(4, Math.floor((sampleRate / frequency) * (0.8 + random() * 0.4)));
    }
  }
  const output = resonate(source, sampleRate, [
    { f: 340 * pitch, a: 1, d: 0.02 },
    { f: 790 * pitch, a: 0.8, d: 0.016 },
    { f: 1460 * pitch, a: 0.5, d: 0.012 },
    { f: 2550 * pitch, a: 0.3, d: 0.008 },
  ]);
  return normalize(fadeEdges(output, sampleRate, 5, 30), 0.89);
}
