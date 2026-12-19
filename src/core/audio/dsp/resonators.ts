import { TAU } from './util';
import { Biquad } from './biquad';

// Building blocks that add sound into a buffer: modal resonators, crackles, pitched thumps, noise bursts, bubbles.
// ---------- resonators ----------
export interface Mode {
  f: number;
  a: number;
  d: number;
} // frequency Hz, amplitude, decay time constant (s)
/** Add a bank of exponentially decaying sinusoids, starting at sample `start`. */
export function addModes(
  output: Float32Array,
  sampleRate: number,
  start: number,
  modes: Mode[],
  gain = 1,
  phaseR?: () => number,
) {
  for (const mode of modes) {
    if (mode.f >= sampleRate * 0.47) continue;
    const omega = (TAU * mode.f) / sampleRate,
      c = Math.cos(omega),
      s = Math.sin(omega),
      decayPerSample = Math.exp(-1 / (mode.d * sampleRate));
    const phase = phaseR ? phaseR() * TAU : 0;
    let real = Math.cos(phase) * mode.a * gain,
      imag = Math.sin(phase) * mode.a * gain;
    const sampleCount = Math.min(output.length - start, Math.ceil(mode.d * sampleRate * 7));
    for (let i = 0; i < sampleCount; i++) {
      output[start + i] += imag;
      const nextReal = decayPerSample * (real * c - imag * s);
      imag = decayPerSample * (real * s + imag * c);
      real = nextReal;
    }
  }
}
/** Excite a resonator bank with an arbitrary signal (a filter bank of narrow two-pole resonators). */
export function resonate(input: Float32Array, sampleRate: number, modes: Mode[]) {
  const output = new Float32Array(input.length);
  for (const mode of modes) {
    if (mode.f >= sampleRate * 0.47) continue;
    const decayPerSample = Math.exp(-1 / (mode.d * sampleRate)),
      omega = (TAU * mode.f) / sampleRate,
      a1 = -2 * decayPerSample * Math.cos(omega),
      a2 = decayPerSample * decayPerSample,
      gain = mode.a * (1 - decayPerSample) * 2;
    let y1 = 0,
      y2 = 0;
    for (let i = 0; i < input.length; i++) {
      const y = gain * input[i] - a1 * y1 - a2 * y2;
      y2 = y1;
      y1 = y;
      output[i] += y;
    }
  }
  return output;
}

/** Sparse random impulses ("crackle"), density per second along a decaying envelope. */
export function crackle(
  output: Float32Array,
  sampleRate: number,
  random: () => number,
  density: number,
  decay: number,
  amplitude: number,
  start = 0,
  length?: number,
) {
  const n = length ?? output.length - start;
  for (let i = 0; i < n; i++) {
    const time = i / sampleRate,
      envelope = Math.exp(-time / decay);
    if (random() < (density * envelope) / sampleRate) {
      const a = amplitude * envelope * (0.3 + random() * 0.7) * (random() < 0.5 ? -1 : 1),
        w = 2 + Math.floor(random() * 6);
      for (let k = 0; k < w && start + i + k < output.length; k++) output[start + i + k] += a * (1 - k / w);
    }
  }
}

/** A decaying pitched thump (sine with a falling pitch). */
export function thump(
  output: Float32Array,
  sampleRate: number,
  start: number,
  f0: number,
  f1: number,
  sweep: number,
  decay: number,
  amplitude: number,
) {
  let phase = 0;
  const sampleCount = Math.min(output.length - start, Math.ceil(decay * sampleRate * 7));
  for (let i = 0; i < sampleCount; i++) {
    const time = i / sampleRate,
      frequency = f1 + (f0 - f1) * Math.exp(-time / sweep);
    phase += (TAU * frequency) / sampleRate;
    const attackRamp = Math.min(1, time / 0.0015);
    output[start + i] += Math.sin(phase) * Math.exp(-time / decay) * amplitude * attackRamp;
  }
}

/** Filtered-noise burst: shaped by an attack/decay envelope, a biquad sweeping from f0 to f1. */
export function noiseBurst(
  output: Float32Array,
  sampleRate: number,
  random: () => number,
  start: number,
  options: {
    type: 'lp' | 'hp' | 'bp';
    f0: number;
    f1: number;
    q?: number;
    attack?: number;
    decay: number;
    amp: number;
    len?: number;
  },
) {
  const filter = new Biquad(sampleRate),
    q = options.q ?? 0.8,
    attack = options.attack ?? 0.002;
  const sampleCount = Math.min(output.length - start, Math.ceil((options.len ?? options.decay * 7) * sampleRate));
  for (let i = 0; i < sampleCount; i++) {
    const time = i / sampleRate;
    if ((i & 15) === 0)
      filter.set(
        options.type,
        options.f1 + (options.f0 - options.f1) * Math.exp(-time / Math.max(0.01, options.decay * 0.8)),
        q,
      );
    const envelope = (time < attack ? time / attack : Math.exp(-(time - attack) / options.decay)) * options.amp;
    output[start + i] += filter.run(random() * 2 - 1) * envelope;
  }
}
/** A bubble: a sine whose pitch rises as it pops (Minnaert resonance). */
export function bubble(
  output: Float32Array,
  sampleRate: number,
  start: number,
  frequency: number,
  decay: number,
  amplitude: number,
) {
  let phase = 0;
  const sampleCount = Math.min(output.length - start, Math.ceil(decay * sampleRate * 6));
  for (let i = 0; i < sampleCount; i++) {
    const time = i / sampleRate;
    phase += (TAU * frequency * (1 + (time / decay) * 0.35)) / sampleRate;
    output[start + i] += Math.sin(phase) * Math.exp(-time / decay) * amplitude * Math.min(1, time / 0.001);
  }
}
