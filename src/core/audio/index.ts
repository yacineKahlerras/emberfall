// Emberfall's sound: everything is synthesized, nothing is downloaded.
//   dsp/        pure sample recipes (foley, creatures, instruments, reverb IR), rendered once and cached
//   engine/     context, mix buses, compressor/limiter, shared convolution reverb, voice pool, 3D listener
//   music/      adaptive score: region themes, combat and boss layers, stingers
//   ambience/   biome beds and incidental sounds
//   sfx/        every one-shot sound effect, grouped by theme
//   ../surface.ts  what is underfoot, for footsteps
// This file is the public face: sfx, music, ambience, volume, plus footsteps, dialogue voices and 3D helpers.
export type { Biome } from './ambience';
export { surfaceAt, /** @public */ addSurface } from '../surface';
export { volume } from './volume';
export { initAudio } from './setup';
export { setListener, sfx3d } from './listener';
export { sfx } from './sfx';
export { stepSound } from './footsteps';
export { bowWave } from './bowWave';
export { voice } from './dialogueVoice';
export { music } from './musicControl';
export { ambience } from './ambienceControl';
export { setCampfires } from './campfire';
export { installUiSounds } from './uiSoundWiring';
export {
  /** @public */ type RenderStats,
  /** @public */ type OfflineApi,
  /** @public */ renderOffline,
} from './offlineRender';
