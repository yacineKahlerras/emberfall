// Helpers the sound effects are played with: one-shots of cached buffers, fresh variants with jitter, short
// live voices, rate limiting and notes on the stinger bus.
import type { MixCategory } from '../engine';
import { createVoice, playBuffer, now, pickVariant, jitter, currentEngine } from '../engine';
import { playNote } from '../music';

export const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

interface OneShotOptions {
  gain?: number;
  rate?: number;
  send?: number;
  category?: MixCategory;
  delay?: number;
  filter?: { type: BiquadFilterType; f: number; q?: number };
  duration?: number;
  pan?: number;
}
/** One-shot of a cached buffer, with its own voice. */
export function playOneShot(buffer: AudioBuffer, options: OneShotOptions = {}) {
  const voice = createVoice({
    category: options.category ?? 'sfx',
    gain: options.gain ?? 1,
    send: options.send ?? 0.12,
    pan: options.pan,
  });
  if (voice)
    playBuffer(voice, buffer, {
      t: now() + (options.delay ?? 0),
      rate: options.rate ?? 1,
      filter: options.filter,
      dur: options.duration,
    });
  return voice;
}
/** A fresh variant each call (never the same twice in a row), with pitch and level jitter. */
export function playVariant(
  name: string,
  variantCount: number,
  getBuffer: (i: number) => AudioBuffer,
  options: OneShotOptions & { pj?: number; gj?: number } = {},
) {
  const i = pickVariant(name, variantCount);
  return playOneShot(getBuffer(i), {
    ...options,
    rate: (options.rate ?? 1) * jitter(options.pj ?? 0.05),
    gain: (options.gain ?? 1) * jitter(options.gj ?? 0.12),
  });
}
/** A short live voice for oscillator/noise one-offs. */
export const shortVoice = (gain = 1, send = 0.12, category: MixCategory = 'sfx') =>
  createVoice({ category, gain, send });

/** Rate limiting: true if `last` was less than `gap` seconds ago (a clock that went backwards, as in offline renders, never counts). */
export const isRecent = (time: number, last: number, gap: number) => time >= last && time - last < gap;
export const sinceStart = () => now();

/** A note on the stinger bus (sfx that are little bits of music). */
export const stingerNote = (
  inst: Parameters<typeof playNote>[0],
  delay: number,
  midi: number,
  velocity: number,
  duration = 1,
) => {
  if (currentEngine) playNote(inst, now() + delay, midi, velocity, duration, currentEngine.bus.stinger);
};
