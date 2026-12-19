// The audio engine: context, mix buses, one shared convolution reverb, a listener for positional sound,
// a voice pool with stealing, cached sample buffers and the small helpers every sound is built from.
// This file is the front door: each part lives in its own file next to it.
export type { MixCategory as Cat, Vec, Engine } from './types';
export { currentEngine as E, now, withEngine, setEngine } from './current';
export { buildEngine } from './mixGraph';
export {
  listener,
  pendingPosition as pendingPos,
  withPosition,
  MAX_HEARING_DISTANCE as MAX_DIST,
  spatialize,
} from './positional';
export { type VoiceOptions as VoiceOpts, Voice, createVoice } from './voice';
export { toBuffer, cachedBuffer, hasCachedBuffer as hasBuf, prewarmBuffers } from './buffers';
export { pickVariant, jitter, randomBetween as rand } from './random';
export { playBuffer, attackDecayEnvelope, playTone, playNoise } from './playback';
export { duck, updateDuck } from './ducking';
export { normalize } from '../dsp';
