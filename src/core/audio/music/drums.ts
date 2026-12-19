// The percussion kit: one drum hit, and the idle pre-render jobs for it.
import type { DrumKind } from './types';
import { currentEngine, createVoice, cachedBuffer, now, playBuffer } from '../engine';
import * as D from '../dsp';
import { INSTRUMENT_SAMPLE_RATE } from './constants';
import { prewarmNote } from './instruments';

const DRUM_LEVEL: Record<DrumKind, number> = {
  taiko: 0.85,
  tom: 0.5,
  snare: 0.32,
  shaker: 0.13,
  rim: 0.25,
  timpani: 0.6,
  cymbal: 0.22,
  gong: 0.5,
  swell: 0.3,
};
export function playDrum(kind: DrumKind, time: number, velocity: number, dest: AudioNode, midi = 38) {
  if (!currentEngine) return;
  const voice = createVoice({
    category: dest === currentEngine.bus.stinger ? 'stinger' : 'music',
    destination: dest,
    send: kind === 'shaker' || kind === 'rim' ? 0.15 : 0.35,
    startTime: time,
  });
  if (!voice) return;
  if (kind === 'swell') {
    const buffer = cachedBuffer('drum:swell', (sampleRate) => D.drum(sampleRate, 'cymbal', 4).reverse());
    const startTime = time - buffer.duration,
      earliest = now() + 0.01;
    playBuffer(voice, buffer, {
      t: Math.max(startTime, earliest),
      offset: Math.max(0, earliest - startTime),
      gain: velocity * DRUM_LEVEL.swell,
    });
    return;
  }
  const pitched = kind === 'timpani' || kind === 'gong';
  const base = pitched ? Math.round(midi / 5) * 5 : 0;
  const variant = pitched ? 0 : Math.floor(Math.random() * 3);
  const hitBuffer = cachedBuffer(
    `drum:${kind}:${pitched ? base : variant}`,
    (sampleRate) => D.drum(sampleRate, kind, variant + 1, base),
    kind === 'gong' ? INSTRUMENT_SAMPLE_RATE : undefined,
  );
  const rate = pitched ? Math.pow(2, (midi - base) / 12) : 1 + (Math.random() - 0.5) * 0.04;
  playBuffer(voice, hitBuffer, { t: time, rate, gain: velocity * DRUM_LEVEL[kind] * (0.9 + Math.random() * 0.2) });
}

/** Idle prewarm jobs for the percussion kit (combat starts must not hitch). */
export function drumPrewarmJobs(): (() => void)[] {
  const jobs: (() => void)[] = [];
  for (const drumKind of ['taiko', 'tom', 'snare', 'shaker', 'rim', 'cymbal'] as const)
    for (let variant = 0; variant < 3; variant++)
      jobs.push(() =>
        cachedBuffer(`drum:${drumKind}:${variant}`, (sampleRate) => D.drum(sampleRate, drumKind, variant + 1, 0)),
      );
  for (const midi of [25, 30, 35, 40, 45])
    jobs.push(() => cachedBuffer(`drum:timpani:${midi}`, (sampleRate) => D.drum(sampleRate, 'timpani', 1, midi)));
  jobs.push(() => cachedBuffer('drum:swell', (sampleRate) => D.drum(sampleRate, 'cymbal', 4).reverse()));
  for (const midi of [48, 52, 56, 60, 64, 68, 72]) jobs.push(() => prewarmNote('pizz', midi));
  return jobs;
}
