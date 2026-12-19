// Things breaking and being cut: pottery, splintering crates and barrels, falling debris, swished grass.
// ---------- breakables, cut grass, wading ----------
import type { Mono } from './types';
import { rng, alloc, normalize, trim, peakOf, fadeEdges } from './util';
import { addModes, thump, noiseBurst, crackle, resonate } from './resonators';
import { Biquad } from './biquad';
import { pink } from './noise';

/** A fired-clay pot shattering: a short hollow knock, bright ceramic clinks as it comes apart, then shards skittering out. */
export function pottery(sampleRate: number, seed: number): Mono {
  const random = rng(seed * 41 + 9),
    output = alloc(sampleRate, 1.0);
  const body = 260 + random() * 80;
  addModes(
    output,
    sampleRate,
    0,
    [
      { f: body, a: 0.35, d: 0.018 },
      { f: body * 2.3, a: 0.25, d: 0.012 },
    ],
    1,
    random,
  );
  thump(output, sampleRate, 0, 210, 110, 0.008, 0.02, 0.35);
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 3500,
    f1: 2200,
    q: 0.7,
    attack: 0.0003,
    decay: 0.006,
    amp: 0.9,
  });
  const clink = (at: number, frequency: number, a: number, d: number) => {
    const s = Math.floor(at * sampleRate);
    addModes(
      output,
      sampleRate,
      s,
      [
        { f: frequency, a, d },
        { f: frequency * (1.47 + random() * 0.1), a: a * 0.6, d: d * 0.7 },
        { f: frequency * (2.6 + random() * 0.3), a: a * 0.35, d: d * 0.45 },
      ],
      1,
      random,
    );
    noiseBurst(output, sampleRate, random, s, {
      type: 'hp',
      f0: 6000,
      f1: 4500,
      q: 0.7,
      attack: 0.0002,
      decay: 0.0015,
      amp: a * 0.8,
    });
  };
  // the crack: a quick cluster of clinks
  const clinkCount = 4 + Math.floor(random() * 3);
  for (let i = 0; i < clinkCount; i++)
    clink(0.002 + random() * 0.05, 1800 + random() * 2600, 0.35 + random() * 0.25, 0.025 + random() * 0.03);
  // the scatter: small pieces landing and skittering, bunched early and thinning out
  const shardCount = 10 + Math.floor(random() * 6);
  for (let i = 0; i < shardCount; i++) {
    const x = Math.pow(random(), 1.6);
    clink(0.09 + x * 0.6, 2600 + random() * 4200, (0.22 - x * 0.14) * (0.5 + random() * 0.5), 0.008 + random() * 0.018);
  }
  // grit and crumbs
  const grit = new Float32Array(output.length),
    highpass = new Biquad(sampleRate, 'hp', 2500, 0.7);
  crackle(grit, sampleRate, random, 1800, 0.12, 0.35, Math.floor(sampleRate * 0.01), Math.floor(sampleRate * 0.45));
  for (let i = 0; i < output.length; i++) output[i] += highpass.run(grit[i]) * 0.6;
  return normalize(trim(output, sampleRate), 0.89);
}

/** A crate or barrel giving way: the blow on a hollow box, fibres tearing, then planks (or staves and a hoop) clattering down. */
export function splinter(sampleRate: number, seed: number, barrel: boolean): Mono {
  const random = rng(seed * 53 + (barrel ? 17 : 3)),
    output = alloc(sampleRate, 1.1);
  const f0 = barrel ? 120 + random() * 30 : 170 + random() * 50;
  thump(output, sampleRate, 0, f0 * 1.6, f0 * 0.7, 0.015, barrel ? 0.09 : 0.06, 0.8);
  addModes(
    output,
    sampleRate,
    0,
    barrel
      ? [
          { f: f0, a: 0.5, d: 0.11 },
          { f: f0 * 2.05, a: 0.35, d: 0.07 },
          { f: f0 * 3.4, a: 0.2, d: 0.04 },
        ]
      : [
          { f: f0 * 1.4, a: 0.45, d: 0.06 },
          { f: f0 * 3.2, a: 0.35, d: 0.04 },
          { f: f0 * 5.9, a: 0.2, d: 0.025 },
        ],
    1,
    random,
  );
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: 2800,
    f1: 1400,
    q: 0.7,
    attack: 0.0004,
    decay: 0.007,
    amp: 1,
  });
  // the splinter: a fast irregular burst of cracks rung through the wood
  const tear = new Float32Array(output.length),
    tlen = 0.08 + random() * 0.1;
  crackle(
    tear,
    sampleRate,
    random,
    9000,
    tlen * 0.6,
    1,
    Math.floor(sampleRate * 0.004),
    Math.floor(sampleRate * tlen * 2),
  );
  const resonated = resonate(tear, sampleRate, [
    { f: 700 + random() * 300, a: 1, d: 0.006 },
    { f: 1500 + random() * 400, a: 0.8, d: 0.005 },
    { f: 2900 + random() * 600, a: 0.6, d: 0.003 },
  ]);
  for (let i = 0; i < output.length; i++) output[i] += resonated[i] * 0.9 + tear[i] * 0.25;
  // the last board letting go
  if (random() < 0.6) {
    const s = Math.floor(sampleRate * (0.05 + random() * 0.08));
    noiseBurst(output, sampleRate, random, s, {
      type: 'bp',
      f0: 2200,
      f1: 1200,
      q: 0.9,
      attack: 0.0005,
      decay: 0.012,
      amp: 0.5,
    });
    crackle(output, sampleRate, random, 5000, 0.03, 0.4, s, Math.floor(sampleRate * 0.06));
  }
  // loose pieces knocking on the ground
  const popCount = 3 + Math.floor(random() * 3);
  for (let i = 0; i < popCount; i++) {
    const startSample = Math.floor(sampleRate * (0.16 + i * (0.07 + random() * 0.07) + random() * 0.03)),
      a = (0.35 - i * 0.05) * (0.6 + random() * 0.4);
    const frequency = (barrel ? 380 : 520) + random() * 400;
    addModes(
      output,
      sampleRate,
      startSample,
      [
        { f: frequency, a, d: 0.03 },
        { f: frequency * 2.7, a: a * 0.5, d: 0.016 },
        { f: frequency * 0.5, a: a * 0.4, d: 0.04 },
      ],
      1,
      random,
    );
    noiseBurst(output, sampleRate, random, startSample, {
      type: 'hp',
      f0: 2400,
      f1: 1500,
      q: 0.7,
      attack: 0.0004,
      decay: 0.004,
      amp: a * 0.6,
    });
  }
  if (barrel) {
    // an iron hoop dropping
    const startSample = Math.floor(sampleRate * (0.22 + random() * 0.15)),
      frequency = 520 + random() * 120;
    addModes(
      output,
      sampleRate,
      startSample,
      [
        { f: frequency, a: 0.12, d: 0.25 },
        { f: frequency * 2.43, a: 0.09, d: 0.16 },
        { f: frequency * 4.1, a: 0.06, d: 0.09 },
        { f: frequency * 2.43 + 1.7, a: 0.06, d: 0.15 },
      ],
      1,
      random,
    );
  }
  return normalize(trim(output, sampleRate), 0.89);
}

/** One small piece of debris landing: a dry wooden tick or a tiny clay clink. */
export function debrisTick(sampleRate: number, seed: number, clay: boolean): Mono {
  const random = rng(seed * 61 + (clay ? 5 : 1)),
    output = alloc(sampleRate, 0.12);
  const frequency = clay ? 3000 + random() * 2500 : 900 + random() * 700;
  addModes(
    output,
    sampleRate,
    0,
    [
      { f: frequency, a: 0.5, d: clay ? 0.012 : 0.01 },
      { f: frequency * 2.3, a: 0.3, d: 0.006 },
    ],
    1,
    random,
  );
  noiseBurst(output, sampleRate, random, 0, {
    type: 'hp',
    f0: clay ? 6000 : 3000,
    f1: 2000,
    q: 0.7,
    attack: 0.0002,
    decay: 0.002,
    amp: 0.6,
  });
  return normalize(trim(output, sampleRate), 0.89);
}

/** A blade through standing grass: an airy band of noise that swells and fades, brushed by the blades, with a few soft snips. */
export function grassSwish(sampleRate: number, seed: number): Mono {
  const random = rng(seed * 71 + 2),
    duration = 0.3 + random() * 0.1,
    output = alloc(sampleRate, duration),
    sampleCount = output.length;
  const bandpass = new Biquad(sampleRate),
    highpass = new Biquad(sampleRate, 'hp', 1000, 0.6),
    lowpass = new Biquad(sampleRate, 'lp', 6500, 0.6);
  const peakAt = 0.22 + random() * 0.12,
    fA = 1500 + random() * 500,
    fB = 3300 + random() * 900;
  const source = pink(sampleCount, random);
  let m = 0.8,
    mix = 0.8;
  for (let i = 0; i < sampleCount; i++) {
    const x = i / sampleCount;
    const envelope = x < peakAt ? Math.pow(x / peakAt, 1.4) : Math.pow(1 - (x - peakAt) / (1 - peakAt), 2.2);
    if ((i & 15) === 0) bandpass.set('bp', fA + (fB - fA) * Math.sin(Math.PI * Math.min(1, x * 1.15)), 0.55);
    if (i % 900 === 0) mix = 0.55 + random() * 0.45; // blades brushing past: a soft irregular flutter
    m += (mix - m) * 0.004;
    output[i] = lowpass.run(highpass.run(bandpass.run(source[i]))) * envelope * m;
  }
  const sn = new Float32Array(sampleCount),
    bandpass2 = new Biquad(sampleRate, 'bp', 4800, 1.2);
  crackle(
    sn,
    sampleRate,
    random,
    220,
    0.15,
    0.5,
    Math.floor(sampleCount * peakAt * 0.6),
    Math.floor(sampleCount * 0.6),
  );
  const peak = peakOf(output) || 1;
  for (let i = 0; i < sampleCount; i++) output[i] += bandpass2.run(sn[i]) * peak * 0.5;
  return normalize(fadeEdges(output, sampleRate, 3, 30), 0.89);
}
