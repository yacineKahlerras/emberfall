// The audio engine: context, mix buses, one shared convolution reverb, a listener for positional sound,
// a voice pool with stealing, cached sample buffers and the small helpers every sound is built from.
// This file is the front door: each part lives in its own file next to it.
export type { MixCategory, Vec, Engine } from './types';
export { currentEngine, now, withEngine, setEngine } from './current';
export { buildEngine } from './mixGraph';
export { listener, pendingPosition, withPosition, MAX_HEARING_DISTANCE, spatialize } from './positional';
export { type VoiceOptions, Voice, createVoice } from './voice';
export { toBuffer, cachedBuffer, hasCachedBuffer, prewarmBuffers, whiteNoiseLoop } from './buffers';
export { pickVariant, jitter, randomBetween } from './random';
export { playBuffer, attackDecayEnvelope, playTone, playNoise, formantBank } from './playback';
export { duck, updateDuck } from './ducking';
export { normalize } from '../dsp';
