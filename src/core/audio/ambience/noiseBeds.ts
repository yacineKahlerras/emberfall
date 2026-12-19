// The ambience sample rate and its shared looping noise beds (white, pink, brown).
import { cachedBuffer } from '../engine';
import * as D from '../dsp';

export const AMBIENCE_SAMPLE_RATE = 32000;
export const noiseBed = (kind: 'white' | 'pink' | 'brown') =>
  cachedBuffer(`amb:${kind}`, (sampleRate) => D.noiseLoop(sampleRate, kind.length * 7, kind, 5), AMBIENCE_SAMPLE_RATE);
