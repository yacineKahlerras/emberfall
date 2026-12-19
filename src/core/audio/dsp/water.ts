// Water foley: wading, the bow wave round the legs, swimming strokes, plunging in.
import type { Mono } from './types';
import { rng, alloc, normalize, trim } from './util';
import { noiseBurst, bubble, crackle, thump } from './resonators';
import { brown, pink, loopable } from './noise';
import { Biquad } from './biquad';

/** Wading: a leg pushing through water, the slosh as it lifts, a gulp or two and droplets falling back. */
export function wade(sampleRate: number, seed: number): Mono {
  const random = rng(seed * 83 + 4),
    output = alloc(sampleRate, 0.7);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'lp',
    f0: 900,
    f1: 260,
    q: 0.8,
    attack: 0.03,
    decay: 0.12,
    amp: 0.7,
  });
  noiseBurst(output, sampleRate, random, Math.floor(sampleRate * 0.03), {
    type: 'bp',
    f0: 700,
    f1: 2000,
    q: 0.7,
    attack: 0.04,
    decay: 0.1,
    amp: 0.55,
  });
  const gulpCount = 1 + Math.floor(random() * 2);
  for (let i = 0; i < gulpCount; i++)
    bubble(
      output,
      sampleRate,
      Math.floor(sampleRate * (0.02 + random() * 0.13)),
      250 + random() * 350,
      0.03 + random() * 0.03,
      0.3 * (0.5 + random() * 0.5),
    );
  const dropCount = 5 + Math.floor(random() * 6);
  for (let i = 0; i < dropCount; i++)
    bubble(
      output,
      sampleRate,
      Math.floor(sampleRate * (0.12 + Math.pow(random(), 1.3) * 0.4)),
      1200 + random() * 2200,
      0.006 + random() * 0.008,
      0.12 * (0.4 + random() * 0.6),
    );
  return normalize(trim(output, sampleRate), 0.89);
}

/** Water rushing round the legs (a bow wave), loopable: a churning low wash with a slow surge, fizz and small bubbles. */
export function rushLoop(sampleRate: number, seed: number, seconds = 3): Mono {
  const random = rng(seed * 91 + 6),
    sampleCount = Math.ceil(sampleRate * (seconds + 0.3)),
    output = new Float32Array(sampleCount);
  const brownNoise = brown(sampleCount, random),
    pinkNoise = pink(sampleCount, random),
    lowpass = new Biquad(sampleRate),
    bandpass = new Biquad(sampleRate),
    highpass = new Biquad(sampleRate, 'hp', 3500, 0.7);
  let m = 0.6,
    mix = 0.6;
  for (let i = 0; i < sampleCount; i++) {
    if (i % 4000 === 0) mix = 0.3 + random() * 0.7;
    m += (mix - m) * 0.0006;
    if ((i & 31) === 0) {
      lowpass.set('lp', 350 + 500 * m, 0.7);
      bandpass.set('bp', 800 + 900 * m, 0.6);
    }
    output[i] = lowpass.run(brownNoise[i]) * 0.8 + bandpass.run(pinkNoise[i]) * 2.2 * m;
  }
  const fizz = new Float32Array(sampleCount);
  crackle(fizz, sampleRate, random, 500, 1e6, 0.25);
  for (let i = 0; i < sampleCount; i++) output[i] += highpass.run(fizz[i]);
  const bubbleCount = Math.floor(seconds * 22);
  for (let i = 0; i < bubbleCount; i++)
    bubble(
      output,
      sampleRate,
      Math.floor(random() * (sampleCount - sampleRate * 0.06)),
      500 + random() * 1600,
      0.008 + random() * 0.012,
      0.06 + random() * 0.06,
    );
  return normalize(loopable(output, sampleRate, 0.3), 0.8);
}
// ---------- swimming, mantling, crows, horse, campfire ----------
/**
 * One swimming stroke. pull: the arms sweeping back under the surface, a soft rounded draw of water with a
 * gurgle and a few drops off the hands; kick: the legs, a lighter, quicker swish with a fizz of droplets.
 */
export function swimStroke(sampleRate: number, seed: number, kick: boolean): Mono {
  const random = rng(seed * 113 + (kick ? 7 : 2)),
    output = alloc(sampleRate, kick ? 0.45 : 0.7),
    sampleCount = output.length;
  const duration = kick ? 0.16 + random() * 0.05 : 0.3 + random() * 0.08,
    peakAt = kick ? 0.35 : 0.45;
  const bandpass = new Biquad(sampleRate),
    lowpass = new Biquad(sampleRate),
    source = pink(sampleCount, random);
  const fA = kick ? 900 + random() * 300 : 380 + random() * 120,
    fB = kick ? 2300 + random() * 600 : 1000 + random() * 250;
  const m = Math.floor(duration * sampleRate);
  for (let i = 0; i < m; i++) {
    const x = i / m;
    const envelope = x < peakAt ? Math.pow(x / peakAt, 1.6) : Math.pow(1 - (x - peakAt) / (1 - peakAt), 1.8);
    if ((i & 15) === 0) {
      const frequency = fA + (fB - fA) * Math.sin(Math.PI * x);
      bandpass.set('bp', frequency, kick ? 0.9 : 0.75);
      lowpass.set('lp', frequency * 2.2, 0.6);
    }
    output[i] = lowpass.run(bandpass.run(source[i])) * envelope * (kick ? 1 : 1.3);
  }
  // body: the water moving as a mass (pull only)
  if (!kick)
    noiseBurst(output, sampleRate, random, Math.floor(sampleRate * duration * 0.2), {
      type: 'lp',
      f0: 520,
      f1: 220,
      q: 0.7,
      attack: duration * 0.3,
      decay: duration * 0.35,
      amp: 0.35,
    });
  const gulpCount = kick ? (random() < 0.5 ? 1 : 0) : 1 + Math.floor(random() * 2);
  for (let i = 0; i < gulpCount; i++)
    bubble(
      output,
      sampleRate,
      Math.floor(sampleRate * duration * (0.3 + random() * 0.5)),
      kick ? 500 + random() * 400 : 260 + random() * 260,
      0.025 + random() * 0.02,
      0.16 * (0.5 + random() * 0.5),
    );
  const dropCount = kick ? 4 + Math.floor(random() * 4) : 3 + Math.floor(random() * 4);
  for (let i = 0; i < dropCount; i++)
    bubble(
      output,
      sampleRate,
      Math.floor(sampleRate * (duration * 0.6 + Math.pow(random(), 1.2) * (kick ? 0.2 : 0.32))),
      1400 + random() * 2400,
      0.004 + random() * 0.006,
      0.07 * (0.4 + random() * 0.6),
    );
  return normalize(trim(output, sampleRate), 0.89);
}

/**
 * A body plunging into deep water: the slap of the surface, the heavy whump of the water closing over,
 * the cavity's deep gulp, then a crown of spray raining back down.
 */
export function plunge(sampleRate: number, seed: number): Mono {
  const random = rng(seed * 127 + 11),
    output = alloc(sampleRate, 1.4);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 2600,
    f1: 1200,
    q: 0.6,
    attack: 0.001,
    decay: 0.012,
    amp: 0.55,
  });
  noiseBurst(output, sampleRate, random, 0, {
    type: 'bp',
    f0: 1600,
    f1: 500,
    q: 0.6,
    attack: 0.004,
    decay: 0.07,
    amp: 0.8,
  });
  noiseBurst(output, sampleRate, random, Math.floor(sampleRate * 0.01), {
    type: 'lp',
    f0: 900,
    f1: 180,
    q: 0.7,
    attack: 0.012,
    decay: 0.16,
    amp: 0.9,
  });
  thump(output, sampleRate, 0, 120, 55, 0.03, 0.09, 0.45);
  // the cavity closing: a big low bubble, then a few smaller ones
  bubble(output, sampleRate, Math.floor(sampleRate * (0.09 + random() * 0.04)), 130 + random() * 50, 0.07, 0.55);
  for (let i = 0; i < 4; i++)
    bubble(
      output,
      sampleRate,
      Math.floor(sampleRate * (0.12 + random() * 0.25)),
      280 + random() * 500,
      0.02 + random() * 0.03,
      0.22 * (0.5 + random() * 0.5),
    );
  // the spray falls back: a hiss that thins, and droplets
  noiseBurst(output, sampleRate, random, Math.floor(sampleRate * 0.18), {
    type: 'hp',
    f0: 3500,
    f1: 2500,
    q: 0.6,
    attack: 0.08,
    decay: 0.22,
    amp: 0.12,
  });
  const dropCount = 22 + Math.floor(random() * 10);
  for (let i = 0; i < dropCount; i++)
    bubble(
      output,
      sampleRate,
      Math.floor(sampleRate * (0.2 + Math.pow(random(), 1.5) * 0.85)),
      1100 + random() * 2800,
      0.004 + random() * 0.008,
      0.1 * (0.3 + random() * 0.7),
    );
  return normalize(trim(output, sampleRate), 0.89);
}
