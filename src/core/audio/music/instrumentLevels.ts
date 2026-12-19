// Mix levels per instrument: how loud each plays and how much of it goes to the reverb.
import type { Instrument } from './types';

export const INSTRUMENT_LEVEL: Record<Instrument, number> = {
  piano: 0.42,
  lute: 0.75,
  harp: 0.6,
  bell: 0.3,
  pizz: 0.6,
  flute: 0.16,
  brass: 0.11,
  strings: 0.045,
  choir: 0.05,
  warm: 0.04,
  bass: 0.18,
  drone: 0.05,
};
export const INSTRUMENT_REVERB_SEND: Record<Instrument, number> = {
  piano: 0.45,
  lute: 0.3,
  harp: 0.5,
  bell: 0.7,
  pizz: 0.25,
  flute: 0.45,
  brass: 0.4,
  strings: 0.45,
  choir: 0.6,
  warm: 0.4,
  bass: 0.1,
  drone: 0.4,
};
