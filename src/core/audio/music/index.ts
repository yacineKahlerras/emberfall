// Adaptive score. Each region has its own theme (key, mode, tempo, instruments and motifs); a phrase
// generator states, varies and answers the motifs with rests between, so it never loops audibly. Themes
// crossfade on region change. A combat layer (drums + ostinato, plus a boss layer) fades in over the
// region theme and ends on a resolving cadence. Stingers mark discoveries, rewards, victory and death.
// This file is the front door: each part lives in its own file next to it.
export type { Instrument, Region, StingerKind } from './types';
export { prewarmNote, playNote, playChord } from './instruments';
export { playDrum, drumPrewarmJobs } from './drums';
export { MusicDirector } from './director';
