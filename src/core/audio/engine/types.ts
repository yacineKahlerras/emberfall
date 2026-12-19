// Shared audio engine types: mix categories, world positions and the engine record (context plus buses).
import { Voice } from './voice';

export type MixCategory = 'sfx' | 'ui' | 'voice' | 'music' | 'stinger' | 'amb';
export interface Vec {
  x: number;
  y?: number;
  z: number;
}

export interface Engine {
  ctx: BaseAudioContext;
  mix: GainNode;
  out: GainNode; // master volume
  bus: Record<MixCategory, GainNode>;
  musicDuck: GainNode;
  ambDuck: GainNode;
  ambTone: BiquadFilterNode; // dulls the outdoors when indoors
  reverbIn: GainNode;
  wet: GainNode;
  wetTone: BiquadFilterNode;
  /** Manual clock for offline rendering; null = ctx.currentTime. */
  clock: number | null;
  voices: Voice[];
  duckUntil: number;
  duckDepth: number;
}
