// The live audio state shared by the audio files: the context, the music director, the ambience and the
// music on/off switch.
import type { MusicDirector } from './music';
import type { Ambience } from './ambience';

export const audioState = {
  context: null as AudioContext | null,
  musicDirector: null as MusicDirector | null,
  ambience: null as Ambience | null,
  isMusicOn: true,
};
