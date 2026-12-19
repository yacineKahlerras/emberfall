// Noise generators (white, pink, brown) and loop-safe noise beds.
// ---------- noise ----------
import type { Mono } from './types';
import { rng, normalize } from './util';

export function white(n: number, random: () => number) {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = random() * 2 - 1;
  return b;
}
export function pink(n: number, random: () => number) {
  const b = new Float32Array(n);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    b[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return b;
}
export function brown(n: number, random: () => number) {
  const b = new Float32Array(n);
  let v = 0;
  for (let i = 0; i < n; i++) {
    v = (v + 0.02 * (random() * 2 - 1)) * 0.998;
    b[i] = v * 3.5;
  }
  return b;
}
/** A loop-safe noise buffer: the tail is crossfaded into the head so it can loop seamlessly. */
export function loopable(buffer: Float32Array, sampleRate: number, xfade = 0.25) {
  const n = Math.floor(sampleRate * xfade),
    length = buffer.length - n,
    output = new Float32Array(length);
  for (let i = 0; i < length; i++) output[i] = buffer[i];
  for (let i = 0; i < n; i++) {
    const k = i / n;
    output[i] = buffer[i] * Math.sqrt(k) + buffer[length + i] * Math.sqrt(1 - k);
  }
  return output;
}
/** A plain loopable noise bed. */
export function noiseLoop(sampleRate: number, seed: number, kind: 'white' | 'pink' | 'brown', seconds = 4): Mono {
  const random = rng(seed),
    sampleCount = Math.ceil(sampleRate * (seconds + 0.3));
  const b =
    kind === 'white'
      ? white(sampleCount, random)
      : kind === 'pink'
        ? pink(sampleCount, random)
        : brown(sampleCount, random);
  return normalize(loopable(b, sampleRate, 0.3), 0.8);
}
