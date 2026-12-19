// Footfall recipes, one texture per surface.
// ---------- foley ----------
import type { Surface, Mono } from './types';
import { rng, alloc, normalize, trim } from './util';
import { thump, noiseBurst, crackle, addModes, bubble } from './resonators';

/** One footfall: heel then toe, texture by surface. weight is baked in only as subtle body; the player scales gain/pitch live. */
export function footstep(sampleRate: number, surface: Surface, seed: number): Mono {
  const random = rng(seed * 31 + surface.length * 7);
  const output = alloc(sampleRate, surface === 'water' ? 0.5 : 0.28);
  const toeAt = Math.floor(sampleRate * (0.022 + random() * 0.025));
  const heel = (start: number, k: number) => {
    switch (surface) {
      case 'grass':
        thump(output, sampleRate, start, 120, 60, 0.012, 0.025, 0.45 * k);
        noiseBurst(output, sampleRate, random, start, {
          type: 'bp',
          f0: 3800,
          f1: 2200,
          q: 0.7,
          attack: 0.004,
          decay: 0.045,
          amp: 0.35 * k,
        });
        noiseBurst(output, sampleRate, random, start, {
          type: 'lp',
          f0: 1400,
          f1: 500,
          q: 0.6,
          attack: 0.006,
          decay: 0.05,
          amp: 0.25 * k,
        });
        crackle(output, sampleRate, random, 900, 0.05, 0.25 * k, start, Math.floor(sampleRate * 0.12));
        break;
      case 'dirt':
        thump(output, sampleRate, start, 140, 65, 0.01, 0.022, 0.6 * k);
        noiseBurst(output, sampleRate, random, start, {
          type: 'bp',
          f0: 1800,
          f1: 900,
          q: 0.9,
          attack: 0.002,
          decay: 0.035,
          amp: 0.45 * k,
        });
        crackle(output, sampleRate, random, 2200, 0.035, 0.35 * k, start, Math.floor(sampleRate * 0.1));
        break;
      case 'stone':
      case 'crypt':
        noiseBurst(output, sampleRate, random, start, {
          type: 'hp',
          f0: 2500,
          f1: 1800,
          q: 0.7,
          attack: 0.0005,
          decay: 0.006,
          amp: 0.9 * k,
        });
        addModes(
          output,
          sampleRate,
          start,
          [
            { f: 380 + random() * 120, a: 0.25 * k, d: 0.012 },
            { f: 1150 + random() * 300, a: 0.12 * k, d: 0.008 },
          ],
          1,
          random,
        );
        thump(output, sampleRate, start, 160, 80, 0.008, 0.015, 0.35 * k);
        noiseBurst(output, sampleRate, random, start + Math.floor(sampleRate * 0.008), {
          type: 'bp',
          f0: 5200,
          f1: 3500,
          q: 1,
          attack: 0.01,
          decay: 0.03,
          amp: (surface === 'crypt' ? 0.3 : 0.18) * k,
        });
        if (surface === 'crypt')
          crackle(output, sampleRate, random, 1500, 0.04, 0.2 * k, start, Math.floor(sampleRate * 0.09));
        break;
      case 'wood':
        noiseBurst(output, sampleRate, random, start, {
          type: 'hp',
          f0: 1800,
          f1: 1200,
          q: 0.7,
          attack: 0.0005,
          decay: 0.004,
          amp: 0.5 * k,
        });
        addModes(
          output,
          sampleRate,
          start,
          [
            { f: 150 + random() * 40, a: 0.55 * k, d: 0.05 },
            { f: 380 + random() * 70, a: 0.4 * k, d: 0.04 },
            { f: 760 + random() * 120, a: 0.22 * k, d: 0.025 },
            { f: 1320 + random() * 200, a: 0.12 * k, d: 0.015 },
          ],
          1,
          random,
        );
        break;
      case 'water': {
        noiseBurst(output, sampleRate, random, start, {
          type: 'bp',
          f0: 900,
          f1: 2600,
          q: 0.6,
          attack: 0.012,
          decay: 0.09,
          amp: 0.55 * k,
        });
        noiseBurst(output, sampleRate, random, start, {
          type: 'lp',
          f0: 700,
          f1: 300,
          q: 0.7,
          attack: 0.008,
          decay: 0.07,
          amp: 0.4 * k,
        });
        const bubbleCount = 2 + Math.floor(random() * 3);
        for (let b = 0; b < bubbleCount; b++)
          bubble(
            output,
            sampleRate,
            start + Math.floor(sampleRate * (0.02 + random() * 0.16)),
            500 + random() * 700,
            0.02 + random() * 0.02,
            0.22 * k * (0.5 + random() * 0.5),
          );
        break;
      }
    }
  };
  heel(0, 1);
  heel(toeAt, 0.55);
  return normalize(trim(output, sampleRate), 0.89);
}
