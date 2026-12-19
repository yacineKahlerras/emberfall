// Climbing foley: hands landing on a ledge and the effort breath of hauling up.
import type { Mono } from './types';
import { rng, alloc, normalize, trim, fadeEdges } from './util';
import { noiseBurst, thump, addModes, crackle } from './resonators';
import { Biquad } from './biquad';
import { voiced, swell } from './voices';

/** Hands landing on a ledge: the flat slap of palms (or gauntlets) on the edge, then a short gritty scrape as they take the weight. */
export function ledgeGrab(sampleRate: number, seed: number, stone: boolean): Mono {
  const random = rng(seed * 131 + (stone ? 3 : 9)),
    output = alloc(sampleRate, 0.45);
  const slap = (at: number, k: number) => {
    const s = Math.floor(at * sampleRate);
    noiseBurst(output, sampleRate, random, s, {
      type: 'bp',
      f0: 2400,
      f1: 1300,
      q: 0.7,
      attack: 0.0006,
      decay: 0.009,
      amp: 0.9 * k,
    });
    noiseBurst(output, sampleRate, random, s, {
      type: 'lp',
      f0: 1200,
      f1: 400,
      q: 0.7,
      attack: 0.001,
      decay: 0.02,
      amp: 0.5 * k,
    });
    thump(output, sampleRate, s, 170, 80, 0.008, 0.025, 0.4 * k);
    if (stone)
      addModes(
        output,
        sampleRate,
        s,
        [
          { f: 420 + random() * 140, a: 0.12 * k, d: 0.012 },
          { f: 1250 + random() * 300, a: 0.06 * k, d: 0.007 },
        ],
        1,
        random,
      );
    else
      addModes(
        output,
        sampleRate,
        s,
        [
          { f: 190 + random() * 50, a: 0.22 * k, d: 0.04 },
          { f: 470 + random() * 80, a: 0.14 * k, d: 0.03 },
        ],
        1,
        random,
      );
  };
  // two hands, a hair apart
  slap(0, 1);
  slap(0.018 + random() * 0.02, 0.7);
  // the scrape: grit under the fingers dragging a little
  const startSample = Math.floor(sampleRate * 0.05),
    length = Math.floor(sampleRate * (0.12 + random() * 0.05));
  const bandpass = new Biquad(sampleRate, 'bp', stone ? 3200 : 1900, 0.9),
    grit = new Float32Array(length);
  crackle(grit, sampleRate, random, stone ? 1600 : 900, 0.08, 0.6);
  for (let i = 0; i < length && startSample + i < output.length; i++) {
    const x = i / length,
      envelope = Math.sin(Math.PI * Math.min(1, x * 1.6)) * Math.pow(1 - x, 0.6);
    output[startSample + i] += (bandpass.run(random() * 2 - 1) * 0.22 + grit[i] * 0.5) * envelope;
  }
  return normalize(trim(output, sampleRate), 0.89);
}

/** A short effort breath through the nose and teeth as the body hauls up: mostly air, a whisper of voice. */
export function effort(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 141),
    base = 115 + random() * 25;
  const v = voiced(sampleRate, seed + 141, {
    dur: 0.24 + random() * 0.06,
    f0: (x) => base * (1.05 - x * 0.15),
    formants: [
      [560 + random() * 80, 4, 1],
      [1150 + random() * 120, 5, 0.5],
      [2600, 6, 0.25],
    ],
    amp: swell(0.18, 1.6),
    breath: 1.3,
    harm: 12,
    jitter: 0.03,
  });
  // a soft airy edge on top
  const highpass = new Biquad(sampleRate, 'hp', 1800, 0.7),
    sampleCount = v.length;
  for (let i = 0; i < sampleCount; i++) {
    const x = i / sampleCount;
    v[i] += highpass.run(random() * 2 - 1) * 0.1 * (x < 0.15 ? x / 0.15 : Math.pow(1 - (x - 0.15) / 0.85, 2));
  }
  return normalize(fadeEdges(v, sampleRate, 4, 30), 0.89);
}
