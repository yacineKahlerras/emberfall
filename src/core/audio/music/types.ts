// Shared types of the score: instruments, drums, themes, scheduled notes, regions and stingers.
import type { Zone } from '../../../world/layout';

export type SampledInstrument = 'piano' | 'lute' | 'harp' | 'bell' | 'pizz';
export type Instrument = SampledInstrument | 'flute' | 'brass' | 'strings' | 'choir' | 'warm' | 'bass' | 'drone';
export type DrumKind = 'taiko' | 'tom' | 'snare' | 'shaker' | 'rim' | 'timpani' | 'cymbal' | 'gong' | 'swell';
// ---------- themes ----------
type Accompaniment = 'strum' | 'arp' | 'piano' | 'march' | 'drone' | 'none';
export interface Theme {
  id: string;
  root: number;
  scale: number[];
  bpm: number;
  beatsPerBar: number;
  isMinor: boolean;
  progression: number[];
  barsPerChord: number;
  lead: Instrument;
  altLead?: Instrument;
  leadOctave: number;
  motifs: [number[], number[]][];
  restChance: number;
  accompaniment: Accompaniment;
  pad?: 'warm' | 'choir' | 'strings';
  padVelocity: number;
  bellChance: number;
  level: number;
  isFragmentary?: boolean;
}
export type Region = Zone | 'crypt';
export interface ScheduledNote {
  beat: number;
  degree: number;
  duration: number;
  velocity: number;
  instrument: Instrument;
}
export type StingerKind =
  'discovery' | 'shrine' | 'levelUp' | 'quest' | 'chest' | 'victory' | 'death' | 'secret' | 'rest';
