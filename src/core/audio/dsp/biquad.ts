// A sample-by-sample biquad filter (low-pass, high-pass, band-pass, peaking) for offline rendering.
import { TAU, clamp } from './util';

/** RBJ biquad, direct form 1. Coefficients can be changed while running. */
export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private sr: number;
  constructor(
    sampleRate: number,
    type?: 'lp' | 'hp' | 'bp' | 'peak',
    frequency?: number,
    resonance?: number,
    gainDb?: number,
  ) {
    this.sr = sampleRate;
    if (type) this.set(type, frequency!, resonance ?? 0.707, gainDb);
  }
  set(type: 'lp' | 'hp' | 'bp' | 'peak', frequency: number, resonance: number, gainDb = 0) {
    const omega = (TAU * clamp(frequency, 10, this.sr * 0.45)) / this.sr,
      cosine = Math.cos(omega),
      sine = Math.sin(omega),
      alpha = sine / (2 * resonance);
    let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
    if (type === 'lp') {
      b0 = (1 - cosine) / 2;
      b1 = 1 - cosine;
      b2 = b0;
      a0 = 1 + alpha;
      a1 = -2 * cosine;
      a2 = 1 - alpha;
    } else if (type === 'hp') {
      b0 = (1 + cosine) / 2;
      b1 = -(1 + cosine);
      b2 = b0;
      a0 = 1 + alpha;
      a1 = -2 * cosine;
      a2 = 1 - alpha;
    } else if (type === 'bp') {
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
      a0 = 1 + alpha;
      a1 = -2 * cosine;
      a2 = 1 - alpha;
    } else {
      const gainAmplitude = Math.pow(10, gainDb / 40);
      b0 = 1 + alpha * gainAmplitude;
      b1 = -2 * cosine;
      b2 = 1 - alpha * gainAmplitude;
      a0 = 1 + alpha / gainAmplitude;
      a1 = -2 * cosine;
      a2 = 1 - alpha / gainAmplitude;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
    return this;
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
  process(buffer: Float32Array) {
    for (let i = 0; i < buffer.length; i++) buffer[i] = this.run(buffer[i]);
    return buffer;
  }
}
