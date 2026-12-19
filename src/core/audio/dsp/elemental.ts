// Big and elemental sounds: booms, slams, fire, embers and ash, thunder cracks.
// ---------- big and elemental ----------
import type { Mono } from './types';
import { rng, alloc, normalize, trim, fadeEdges } from './util';
import { thump, crackle, noiseBurst, resonate } from './resonators';
import { Biquad } from './biquad';
import { brown, pink, loopable } from './noise';

export function boom(sampleRate: number, seed: number, big = true): Mono {
  const random = rng(seed + 50),
    duration = big ? 1.8 : 1.0,
    output = alloc(sampleRate, duration);
  thump(output, sampleRate, 0, big ? 70 : 90, 28, 0.08, big ? 0.35 : 0.2, 1);
  const lowpass = new Biquad(sampleRate),
    brownNoise = brown(output.length, random);
  for (let i = 0; i < output.length; i++) {
    const time = i / sampleRate;
    if ((i & 31) === 0) lowpass.set('lp', 180 + 3200 * Math.exp(-time / 0.15), 0.7);
    output[i] +=
      lowpass.run(brownNoise[i]) * (time < 0.004 ? time / 0.004 : Math.exp(-time / (big ? 0.45 : 0.25))) * 1.4;
  }
  crackle(output, sampleRate, random, big ? 900 : 500, 0.5, 0.18, Math.floor(sampleRate * 0.05));
  return normalize(trim(output, sampleRate), 0.89);
}
export function slam(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 60),
    output = alloc(sampleRate, 1.2);
  thump(output, sampleRate, 0, 85, 34, 0.05, 0.22, 1);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'lp',
    f0: 1200,
    f1: 140,
    q: 0.7,
    attack: 0.002,
    decay: 0.2,
    amp: 0.8,
  });
  // rubble: tiny stones clattering after the blow
  const debris = new Float32Array(output.length);
  crackle(debris, sampleRate, random, 700, 0.35, 0.8, Math.floor(sampleRate * 0.06));
  const rocks = resonate(debris, sampleRate, [
    { f: 1300, a: 1, d: 0.01 },
    { f: 2300, a: 0.7, d: 0.008 },
    { f: 3700, a: 0.4, d: 0.005 },
  ]);
  for (let i = 0; i < output.length; i++) output[i] += rocks[i] * 0.5;
  return normalize(trim(output, sampleRate), 0.89);
}
export function fireWhoosh(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 70),
    output = alloc(sampleRate, 0.7),
    bandpass = new Biquad(sampleRate);
  for (let i = 0; i < output.length; i++) {
    const x = i / output.length;
    if ((i & 15) === 0) bandpass.set('bp', 300 + 1300 * Math.sin(Math.PI * Math.min(1, x * 1.4)), 0.7);
    output[i] = bandpass.run(random() * 2 - 1) * (x < 0.15 ? x / 0.15 : Math.exp(-(x - 0.15) * 5));
  }
  crackle(output, sampleRate, random, 1500, 0.3, 0.35);
  thump(output, sampleRate, 0, 110, 60, 0.05, 0.15, 0.4);
  return normalize(fadeEdges(output, sampleRate, 3, 30), 0.89);
}
/** Ash and embers crumbling: a soft fading hiss full of tiny crackles. */
export function ash(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 123),
    output = alloc(sampleRate, 0.8),
    bandpass = new Biquad(sampleRate);
  for (let i = 0; i < output.length; i++) {
    const x = i / output.length;
    if ((i & 15) === 0) bandpass.set('bp', 3400 - 2200 * x, 0.8);
    output[i] = bandpass.run(random() * 2 - 1) * (x < 0.12 ? x / 0.12 : Math.pow(1 - (x - 0.12) / 0.88, 1.6)) * 0.6;
  }
  crackle(output, sampleRate, random, 900, 0.35, 0.5);
  return normalize(fadeEdges(output, sampleRate, 5, 40), 0.89);
}
/** A log settling in a campfire: a few sharp sap pops rung through the wood, a soft fwump of air and a hiss. big: a log shifting. */
export function fireCrackle(sampleRate: number, seed: number, big = false): Mono {
  const random = rng(seed * 171 + (big ? 13 : 1)),
    output = alloc(sampleRate, big ? 1.1 : 0.6);
  const pops = new Float32Array(output.length);
  const popCount = (big ? 6 : 3) + Math.floor(random() * 4);
  for (let i = 0; i < popCount; i++) {
    const startSample = Math.floor(sampleRate * Math.pow(random(), 1.4) * (big ? 0.7 : 0.4)),
      a = (0.4 + random() * 0.6) * (i === 0 ? 1 : 0.7),
      w = 2 + Math.floor(random() * 4);
    for (let k = 0; k < w && startSample + k < pops.length; k++)
      pops[startSample + k] += a * (random() < 0.5 ? -1 : 1) * (1 - k / w);
  }
  crackle(pops, sampleRate, random, big ? 260 : 140, big ? 0.35 : 0.2, 0.35);
  const rung = resonate(pops, sampleRate, [
    { f: 1100 + random() * 500, a: 1, d: 0.004 },
    { f: 2600 + random() * 900, a: 0.8, d: 0.003 },
    { f: 5200 + random() * 1200, a: 0.5, d: 0.002 },
  ]);
  for (let i = 0; i < output.length; i++) output[i] += rung[i] * 1.2 + pops[i] * 0.35;
  // the flames breathing: a low, soft fwump under the pops
  noiseBurst(output, sampleRate, random, 0, {
    type: 'lp',
    f0: big ? 700 : 500,
    f1: 160,
    q: 0.7,
    attack: big ? 0.05 : 0.03,
    decay: big ? 0.25 : 0.12,
    amp: big ? 0.5 : 0.25,
  });
  noiseBurst(output, sampleRate, random, Math.floor(sampleRate * 0.02), {
    type: 'bp',
    f0: 3500,
    f1: 2200,
    q: 0.6,
    attack: 0.04,
    decay: big ? 0.3 : 0.15,
    amp: 0.06,
  });
  return normalize(trim(output, sampleRate), 0.89);
}

/** A campfire burning, loopable: a low breathy roar that swells and settles, a faint hiss and a sparse crackle of sap and embers. */
export function fireLoop(sampleRate: number, seed: number, seconds = 6): Mono {
  const random = rng(seed * 181 + 3),
    sampleCount = Math.ceil(sampleRate * (seconds + 0.3)),
    output = new Float32Array(sampleCount);
  const brownNoise = brown(sampleCount, random),
    pinkNoise = pink(sampleCount, random),
    lowpass = new Biquad(sampleRate),
    hiss = new Biquad(sampleRate, 'bp', 3000, 0.5);
  let m = 0.6,
    mix = 0.6;
  for (let i = 0; i < sampleCount; i++) {
    if (i % 3000 === 0) mix = 0.35 + random() * 0.65;
    m += (mix - m) * 0.0005;
    if ((i & 31) === 0) lowpass.set('lp', 220 + 260 * m, 0.7);
    output[i] = lowpass.run(brownNoise[i]) * 0.9 * m + hiss.run(pinkNoise[i]) * 0.05 * (0.6 + 0.4 * m);
  }
  const pops = new Float32Array(sampleCount);
  crackle(pops, sampleRate, random, 9, 1e6, 0.9); // sparse sharp ticks
  crackle(pops, sampleRate, random, 55, 1e6, 0.25); // fine sizzle of embers
  const rung = resonate(pops, sampleRate, [
    { f: 1400, a: 1, d: 0.004 },
    { f: 3100, a: 0.7, d: 0.003 },
    { f: 5600, a: 0.4, d: 0.002 },
  ]);
  for (let i = 0; i < sampleCount; i++) output[i] += rung[i] * 0.9 + pops[i] * 0.25;
  return normalize(loopable(output, sampleRate, 0.3), 0.8);
}

/** The crack of a near lightning strike: a tearing, ripping burst of discharges that splits the air, with a hard low punch. */
export function thunderCrack(sampleRate: number, seed: number): Mono {
  const random = rng(seed * 191 + 7),
    output = alloc(sampleRate, 1.6),
    sampleCount = output.length;
  // the rip: a dense run of discharges whose rate and brightness fall away
  const rip = new Float32Array(sampleCount);
  crackle(rip, sampleRate, random, 9000, 0.12, 1);
  crackle(rip, sampleRate, random, 1800, 0.45, 0.6, Math.floor(sampleRate * 0.05));
  const highpass = new Biquad(sampleRate, 'hp', 700, 0.6),
    lowpass = new Biquad(sampleRate);
  for (let i = 0; i < sampleCount; i++) {
    const time = i / sampleRate;
    if ((i & 31) === 0) lowpass.set('lp', 900 + 8000 * Math.exp(-time / 0.18), 0.6);
    output[i] = lowpass.run(highpass.run(rip[i])) * 0.9;
  }
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 4000,
    f1: 1500,
    q: 0.6,
    attack: 0.001,
    decay: 0.03,
    amp: 0.8,
  });
  noiseBurst(output, sampleRate, random, 0, {
    type: 'lp',
    f0: 1500,
    f1: 120,
    q: 0.7,
    attack: 0.004,
    decay: 0.25,
    amp: 0.9,
  });
  thump(output, sampleRate, 0, 75, 32, 0.08, 0.3, 0.7);
  return normalize(trim(output, sampleRate), 0.89);
}
