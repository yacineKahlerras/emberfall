// Small shared helpers for the sample recipes: a seeded random generator, pitch conversion, level
// measurement, normalising, edge fades and trimming.
export const TAU = Math.PI * 2;
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Small fast seeded PRNG (mulberry32), returns [0,1). */
export function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function peakOf(buffer: Float32Array) {
  let p = 0;
  for (let i = 0; i < buffer.length; i++) {
    const a = Math.abs(buffer[i]);
    if (a > p) p = a;
  }
  return p;
}
export function rmsOf(buffer: Float32Array) {
  let s = 0;
  for (let i = 0; i < buffer.length; i++) s += buffer[i] * buffer[i];
  return Math.sqrt(s / Math.max(1, buffer.length));
}
export function normalize(buffer: Float32Array, peak = 0.89) {
  const currentPeak = peakOf(buffer);
  if (currentPeak > 1e-9) {
    const scale = peak / currentPeak;
    for (let i = 0; i < buffer.length; i++) buffer[i] *= scale;
  }
  return buffer;
}
/** Short fades at both ends so nothing clicks. */
export function fadeEdges(buffer: Float32Array, sampleRate: number, inMs = 1, outMs = 20) {
  const fadeInSamples = Math.min(buffer.length, Math.floor((sampleRate * inMs) / 1000)),
    fadeOutSamples = Math.min(buffer.length, Math.floor((sampleRate * outMs) / 1000));
  for (let i = 0; i < fadeInSamples; i++) buffer[i] *= i / fadeInSamples;
  for (let i = 0; i < fadeOutSamples; i++) buffer[buffer.length - 1 - i] *= i / fadeOutSamples;
  return buffer;
}
/** Trim trailing near-silence (keeps buffers short), then fade the new tail. */
export function trim(buffer: Float32Array, sampleRate: number, relativeFloor = 0.0008) {
  let endSample = buffer.length;
  const floor = peakOf(buffer) * relativeFloor; // about -62 dB below the peak
  while (endSample > sampleRate * 0.03 && Math.abs(buffer[endSample - 1]) < floor) endSample--;
  const output = buffer.slice(0, Math.min(buffer.length, endSample + Math.floor(sampleRate * 0.01)));
  return fadeEdges(output, sampleRate, 0, 8);
}

export const alloc = (sampleRate: number, seconds: number) =>
  new Float32Array(Math.max(1, Math.ceil(sampleRate * seconds)));
