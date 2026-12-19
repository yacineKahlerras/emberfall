// Creature and people voices: a formant voice model, and grunts, barks, howls, roars, neighs, caws and more.
// ---------- voices (creatures and people) ----------
import type { Mono } from './types';
import { rng, TAU, normalize, fadeEdges, alloc, trim } from './util';
import { Biquad } from './biquad';
import { thump, bubble, noiseBurst, crackle } from './resonators';

interface VoiceSpec {
  dur: number;
  f0: (x: number) => number;
  formants: [number, number, number][];
  amp: (x: number) => number;
  breath: number;
  harm: number;
  rough?: number;
  jitter?: number;
}
/** A glottal source (band-limited harmonic sum) through parallel formant band-passes, plus aspiration noise. */
export function voiced(sampleRate: number, seed: number, v: VoiceSpec): Mono {
  const random = rng(seed),
    sampleCount = Math.ceil(sampleRate * v.dur),
    output = new Float32Array(sampleCount),
    source = new Float32Array(sampleCount);
  let phase = 0,
    pitchJitter = 0;
  for (let i = 0; i < sampleCount; i++) {
    const x = i / sampleCount;
    pitchJitter += ((random() * 2 - 1) * (v.jitter ?? 0.01) - pitchJitter) * 0.01;
    const frequency = v.f0(x) * (1 + pitchJitter);
    phase += (TAU * frequency) / sampleRate;
    if (phase > TAU * 1000) phase -= TAU * 1000;
    let s = 0;
    const kmax = Math.min(v.harm, Math.floor((sampleRate * 0.45) / frequency));
    for (let k = 1; k <= kmax; k++) s += Math.sin(phase * k) / Math.pow(k, 1.1);
    const rough = v.rough ? 1 - v.rough * (0.5 + 0.5 * Math.sin(phase * 0.5)) : 1;
    source[i] = (s * 0.4 * rough + (random() * 2 - 1) * v.breath) * v.amp(x);
  }
  for (const [f, q, g] of v.formants) {
    const filter = new Biquad(sampleRate, 'bp', f, q);
    for (let i = 0; i < sampleCount; i++) output[i] += filter.run(source[i]) * g;
  }
  return normalize(fadeEdges(output, sampleRate, 3, 25), 0.89);
}
export const swell = (a: number, d: number) => (x: number) =>
  x < a ? x / a : Math.pow(Math.max(0, 1 - (x - a) / (1 - a)), d);

export function grunt(sampleRate: number, seed: number, kind: 'hurt' | 'death'): Mono {
  const random = rng(seed + 77),
    base = 125 + random() * 30;
  return kind === 'hurt'
    ? voiced(sampleRate, seed, {
        dur: 0.2 + random() * 0.06,
        f0: (x) => base * (1.15 - x * 0.3),
        formants: [
          [640 + random() * 80, 5, 1],
          [1150 + random() * 100, 6, 0.6],
          [2500, 8, 0.25],
        ],
        amp: swell(0.08, 1.4),
        breath: 0.35,
        harm: 30,
        jitter: 0.03,
      })
    : voiced(sampleRate, seed, {
        dur: 0.75,
        f0: (x) => base * (1.1 - x * 0.45),
        formants: [
          [700 - 200 * 0.5, 5, 1],
          [1100, 6, 0.5],
          [2400, 8, 0.2],
        ],
        amp: swell(0.06, 1.2),
        breath: 0.45,
        harm: 30,
        jitter: 0.04,
        rough: 0.3,
      });
}
export function bark(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 5);
  return voiced(sampleRate, seed, {
    dur: 0.13 + random() * 0.04,
    f0: (x) => (480 + random() * 0 + 160 * Math.sin(Math.PI * Math.min(1, x * 1.6))) * (0.9 + 0.2 * ((seed % 5) / 5)),
    formants: [
      [900, 3, 1],
      [1800, 4, 0.7],
      [3000, 6, 0.3],
    ],
    amp: swell(0.1, 1.8),
    breath: 0.5,
    harm: 14,
    rough: 0.3,
    jitter: 0.05,
  });
}
export function howl(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 9),
    b = 360 + random() * 60,
    duration = 2.1 + random() * 0.5;
  return voiced(sampleRate, seed, {
    dur: duration,
    f0: (x) =>
      x < 0.25
        ? b * (1 + 0.7 * Math.pow(x / 0.25, 0.7))
        : x < 0.7
          ? b * 1.7 * (1 + 0.012 * Math.sin(TAU * 5.5 * x * duration))
          : b * (1.7 - 0.55 * ((x - 0.7) / 0.3)),
    formants: [
      [700, 2, 1],
      [1300, 3, 0.4],
      [2600, 5, 0.12],
    ],
    amp: swell(0.15, 1.2),
    breath: 0.12,
    harm: 8,
    jitter: 0.006,
  });
}
export function roar(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 3);
  return voiced(sampleRate, seed, {
    dur: 1.5,
    f0: (x) => (70 + random() * 15) * (1.1 - 0.35 * x),
    formants: [
      [480, 3, 1],
      [900, 4, 0.7],
      [2300, 5, 0.35],
      [3400, 6, 0.15],
    ],
    amp: swell(0.18, 1.1),
    breath: 0.9,
    harm: 60,
    rough: 0.8,
    jitter: 0.1,
  });
}
export function neigh(sampleRate: number, seed: number): Mono {
  return voiced(sampleRate, seed, {
    dur: 1.15,
    f0: (x) =>
      (x < 0.15 ? 650 + 2600 * x : 1040 - 520 * (x - 0.15)) * (1 + 0.07 * (1 - x) * Math.sin(TAU * 11 * x * 1.15)),
    formants: [
      [1000, 3, 1],
      [2200, 4, 0.6],
      [3400, 6, 0.2],
    ],
    amp: swell(0.08, 1.4),
    breath: 0.35,
    harm: 12,
    rough: 0.25,
    jitter: 0.03,
  });
}
export function caw(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 2);
  return voiced(sampleRate, seed, {
    dur: 0.32 + random() * 0.1,
    f0: (x) => 520 * (1.1 - 0.25 * x),
    formants: [
      [1300, 4, 1],
      [2200, 5, 0.6],
    ],
    amp: swell(0.12, 0.9),
    breath: 0.6,
    harm: 18,
    rough: 0.9,
    jitter: 0.08,
  });
}
/** A horse snort / breath: fluttering lips over a puff of noise. */
export function snort(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 4),
    output = alloc(sampleRate, 0.45),
    lowpass = new Biquad(sampleRate, 'lp', 1100, 0.8),
    bandpass = new Biquad(sampleRate, 'bp', 520, 1);
  const flap = 24 + random() * 10;
  for (let i = 0; i < output.length; i++) {
    const x = i / output.length,
      time = i / sampleRate,
      w = random() * 2 - 1;
    const envelope = x < 0.08 ? x / 0.08 : Math.pow(1 - (x - 0.08) / 0.92, 1.5);
    output[i] =
      (lowpass.run(w) * 0.7 + bandpass.run(w) * 0.6) *
      envelope *
      (0.55 + 0.45 * Math.abs(Math.sin(Math.PI * flap * time)));
  }
  return normalize(fadeEdges(output, sampleRate, 3, 20), 0.89);
}
/** A swallow: a throaty glug. */
export function gulp(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 8),
    output = alloc(sampleRate, 0.2);
  thump(output, sampleRate, 0, 240 + random() * 60, 140, 0.03, 0.04, 0.8);
  bubble(output, sampleRate, Math.floor(sampleRate * 0.02), 330 + random() * 120, 0.035, 0.6);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'lp',
    f0: 900,
    f1: 300,
    q: 1.5,
    attack: 0.008,
    decay: 0.03,
    amp: 0.4,
  });
  return normalize(trim(output, sampleRate), 0.89);
}

/** A crow beating up off its perch: n fast wing-beats, each a papery whump, slowing and fading as it climbs. */
export function wingFlaps(sampleRate: number, seed: number, n = 7): Mono {
  const random = rng(seed * 151 + 5),
    output = alloc(sampleRate, 0.2 + n * 0.13);
  let t = 0.005,
    gap = 0.085 + random() * 0.015;
  for (let i = 0; i < n; i++) {
    const k = (1 - i / (n + 2)) * (0.75 + random() * 0.25),
      s = Math.floor(t * sampleRate);
    noiseBurst(output, sampleRate, random, s, {
      type: 'lp',
      f0: 900,
      f1: 280,
      q: 0.8,
      attack: 0.012,
      decay: 0.03,
      amp: 0.8 * k,
    });
    noiseBurst(output, sampleRate, random, s + Math.floor(sampleRate * 0.006), {
      type: 'bp',
      f0: 2200 + random() * 800,
      f1: 1300,
      q: 0.8,
      attack: 0.006,
      decay: 0.022,
      amp: 0.4 * k,
    });
    crackle(output, sampleRate, random, 1400, 0.02, 0.1 * k, s, Math.floor(sampleRate * 0.04)); // feathers rattling
    t += gap;
    gap *= 1.07 + random() * 0.05;
  }
  return normalize(trim(output, sampleRate), 0.89);
}

/** A horse's whinny: a high squealing rise that breaks into a shaking, falling neigh, shorter than a full call. */
export function whinny(sampleRate: number, seed: number): Mono {
  const random = rng(seed + 161),
    duration = 0.85 + random() * 0.15,
    topPitch = 1150 + random() * 150,
    trem = 10 + random() * 2.5;
  return voiced(sampleRate, seed + 161, {
    dur: duration,
    f0: (x) => {
      const t = x * duration;
      const frequency =
        x < 0.12
          ? 700 + (topPitch - 700) * Math.pow(x / 0.12, 0.7)
          : topPitch * (1 - 0.55 * Math.pow((x - 0.12) / 0.88, 1.2));
      return frequency * (1 + (0.025 + 0.09 * Math.min(1, x * 2.5)) * Math.sin(TAU * trem * t)); // the whinny's shudder grows
    },
    formants: [
      [1050, 3, 1],
      [2300, 4, 0.55],
      [3500, 6, 0.18],
      [600, 3, 0.4],
    ],
    amp: (x) => swell(0.06, 1.3)(x) * (0.75 + 0.25 * Math.sin(TAU * trem * x * duration)),
    breath: 0.45,
    harm: 12,
    rough: 0.35,
    jitter: 0.035,
  });
}
