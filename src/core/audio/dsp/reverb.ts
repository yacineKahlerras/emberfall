// The impulse response for the shared convolution reverb.
// ---------- reverb ----------
import type { Stereo } from './types';
import { rng, TAU, fadeEdges } from './util';

/** Stereo impulse response: early reflections plus a decorrelated exponentially decaying tail that darkens over time. */
export function impulseResponse(
  sampleRate: number,
  seed: number,
  options: { rt60: number; pre: number; damp0: number; damp1: number; early: number; len?: number },
): Stereo {
  const random = rng(seed),
    length = options.len ?? Math.min(options.rt60 * 1.1, 4.5),
    sampleCount = Math.ceil(sampleRate * length);
  const renderChannel = (side: number): Float32Array => {
    const b = new Float32Array(sampleCount);
    const preDelaySamples = Math.floor(options.pre * sampleRate);
    // early reflections: a handful of distinct taps, slightly different per ear
    for (let i = 0; i < 12; i++) {
      const t = 0.006 + Math.pow(random(), 1.3) * 0.075 + side * random() * 0.004;
      const at = Math.floor(t * sampleRate);
      if (at < sampleCount) b[at] += (random() < 0.5 ? -1 : 1) * options.early * (0.9 - t * 7) * (0.5 + random() * 0.5);
    }
    let lp = 0;
    for (let i = preDelaySamples; i < sampleCount; i++) {
      const time = (i - preDelaySamples) / sampleRate,
        k = time / length;
      const cutoff = options.damp0 * Math.pow(options.damp1 / options.damp0, k);
      const a = 1 - Math.exp((-TAU * cutoff) / sampleRate);
      lp += a * (random() * 2 - 1 - lp);
      const fadeIn = Math.min(1, time / 0.012);
      b[i] += lp * Math.exp((-6.91 * time) / options.rt60) * fadeIn * 1.6;
    }
    return fadeEdges(b, sampleRate, 0, 40);
  };
  return { l: renderChannel(0), r: renderChannel(1) };
}
