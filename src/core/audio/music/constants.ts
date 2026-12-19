// Score-wide constants: the instrument sample rate and how far ahead notes are scheduled.
import * as D from '../dsp';

export const INSTRUMENT_SAMPLE_RATE = 32000; // instrument sample rate
export const SCHEDULE_AHEAD = 0.9; // schedule this far ahead (s)
export const mtof = D.mtof;
