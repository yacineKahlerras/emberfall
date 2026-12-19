// Percussion recipes for the score: taiko, toms, snare, shaker, rim, timpani, cymbal, gong.
// ---------- percussion ----------
import type { Mono } from './types';
import { rng, alloc, mtof, normalize, trim } from './util';
import { thump, addModes, noiseBurst } from './resonators';
import { Biquad } from './biquad';
import type { Mode } from './resonators';

export function drum(
  sampleRate: number,
  kind: 'taiko' | 'tom' | 'snare' | 'shaker' | 'rim' | 'timpani' | 'cymbal' | 'gong',
  seed: number,
  midi = 43,
): Mono {
  const random = rng(seed + kind.length * 101);
  let output: Float32Array;
  switch (kind) {
    case 'taiko':
      output = alloc(sampleRate, 0.9);
      thump(output, sampleRate, 0, 120, 52, 0.04, 0.22, 1);
      addModes(
        output,
        sampleRate,
        0,
        [
          { f: 92, a: 0.3, d: 0.15 },
          { f: 160, a: 0.2, d: 0.08 },
        ],
        1,
        random,
      );
      noiseBurst(output, sampleRate, random, 0, {
        type: 'lp',
        f0: 1500,
        f1: 200,
        q: 0.7,
        attack: 0.001,
        decay: 0.05,
        amp: 0.5,
      });
      break;
    case 'tom':
      output = alloc(sampleRate, 0.5);
      thump(output, sampleRate, 0, 210, 130, 0.03, 0.12, 1);
      noiseBurst(output, sampleRate, random, 0, {
        type: 'bp',
        f0: 1200,
        f1: 600,
        q: 1,
        attack: 0.001,
        decay: 0.03,
        amp: 0.45,
      });
      break;
    case 'snare':
      output = alloc(sampleRate, 0.35);
      thump(output, sampleRate, 0, 240, 180, 0.01, 0.05, 0.55);
      noiseBurst(output, sampleRate, random, 0, {
        type: 'bp',
        f0: 5000,
        f1: 3200,
        q: 0.6,
        attack: 0.001,
        decay: 0.07,
        amp: 1,
      });
      break;
    case 'rim':
      output = alloc(sampleRate, 0.12);
      addModes(
        output,
        sampleRate,
        0,
        [
          { f: 1750, a: 1, d: 0.012 },
          { f: 820, a: 0.5, d: 0.015 },
        ],
        1,
        random,
      );
      break;
    case 'shaker':
      output = alloc(sampleRate, 0.14);
      noiseBurst(output, sampleRate, random, 0, {
        type: 'hp',
        f0: 7000,
        f1: 6000,
        q: 0.7,
        attack: 0.012,
        decay: 0.03,
        amp: 1,
      });
      break;
    case 'timpani': {
      output = alloc(sampleRate, 2.4);
      const frequency = mtof(midi);
      addModes(
        output,
        sampleRate,
        0,
        [
          { f: frequency, a: 1, d: 0.7 },
          { f: frequency * 1.5, a: 0.5, d: 0.5 },
          { f: frequency * 1.98, a: 0.35, d: 0.4 },
          { f: frequency * 2.44, a: 0.2, d: 0.3 },
          { f: frequency * 1.003 + 0.5, a: 0.5, d: 0.6 },
        ],
        1,
        random,
      );
      thump(output, sampleRate, 0, frequency * 1.6, frequency, 0.015, 0.08, 0.6);
      noiseBurst(output, sampleRate, random, 0, {
        type: 'lp',
        f0: 2000,
        f1: 400,
        q: 0.7,
        attack: 0.001,
        decay: 0.03,
        amp: 0.4,
      });
      break;
    }
    case 'cymbal': {
      output = alloc(sampleRate, 3);
      const highpass = new Biquad(sampleRate, 'hp', 3500, 0.6),
        peakFilter = new Biquad(sampleRate, 'peak', 7000, 1.5, 4);
      for (let i = 0; i < output.length; i++) {
        const time = i / sampleRate;
        output[i] = peakFilter.run(highpass.run(random() * 2 - 1)) * Math.exp(-time / 0.9) * Math.min(1, time / 0.002);
      }
      break;
    }
    case 'gong': {
      output = alloc(sampleRate, 6);
      const frequency = mtof(midi);
      const modes: Mode[] = [];
      [1, 1.47, 2.09, 2.56, 3.13, 3.69, 4.42].forEach((resonance, i) =>
        modes.push(
          { f: frequency * resonance, a: 1 / (i + 1), d: 2.2 / (1 + i * 0.3) },
          { f: frequency * resonance + 0.8, a: 0.6 / (i + 1), d: 2 / (1 + i * 0.3) },
        ),
      );
      addModes(output, sampleRate, 0, modes, 0.6, random);
      thump(output, sampleRate, 0, frequency * 1.4, frequency, 0.03, 0.2, 0.5);
      break;
    }
  }
  return normalize(trim(output, sampleRate), 0.85);
}
