// Playing notes and chords: sampled instruments (piano, lute, harp, bell, pizzicato) and the live synth voices.
// ---------- instruments ----------
import type { SampledInstrument, Instrument } from './types';
import { cachedBuffer, currentEngine, createVoice, playBuffer } from '../engine';
import * as D from '../dsp';
import { mtof, INSTRUMENT_SAMPLE_RATE } from './constants';
import { INSTRUMENT_REVERB_SEND, INSTRUMENT_LEVEL } from './instrumentLevels';
import { playFlute, playBrass, playBass, playPad } from './synthVoices';

const SAMPLE_ROOT_SPACING: Record<SampledInstrument, number> = { piano: 3, lute: 3, harp: 3, bell: 6, pizz: 4 };
function sampledNote(kind: SampledInstrument, midi: number) {
  const spacing = SAMPLE_ROOT_SPACING[kind],
    root = Math.round(midi / spacing) * spacing;
  const buffer = cachedBuffer(
    `${kind}:${root}`,
    (sampleRate) => {
      switch (kind) {
        case 'piano':
          return D.piano(sampleRate, root, 11);
        case 'lute':
          return D.pluck(sampleRate, root, 12, { bright: 0.45, decay: 2.2, body: 'lute' });
        case 'harp':
          return D.pluck(sampleRate, root, 13, { bright: 0.55, decay: 4, body: 'harp' });
        case 'pizz':
          return D.pluck(sampleRate, root, 14, { bright: 0.3, decay: 0.6, body: 'bass' });
        case 'bell':
          return D.bell(sampleRate, mtof(root), 15, 5);
      }
    },
    INSTRUMENT_SAMPLE_RATE,
  );
  return { b: buffer, rate: Math.pow(2, (midi - root) / 12) };
}
/** Render a sample root ahead of time (idle prewarm). */
export function prewarmNote(kind: SampledInstrument, midi: number) {
  sampledNote(kind, midi);
}

/** Play one note. dur is the held length in seconds (sampled instruments ring past it naturally). */
export function playNote(
  inst: Instrument,
  time: number,
  midi: number,
  velocity: number,
  duration: number,
  dest: AudioNode,
  sendMul = 1,
): void {
  if (!currentEngine) return;
  const voice = createVoice({
    category: dest === currentEngine.bus.stinger ? 'stinger' : 'music',
    destination: dest,
    send: INSTRUMENT_REVERB_SEND[inst] * sendMul,
    startTime: time,
  });
  if (!voice) return;
  const gain = velocity * INSTRUMENT_LEVEL[inst];
  switch (inst) {
    case 'piano':
    case 'lute':
    case 'harp':
    case 'bell':
    case 'pizz': {
      const { b, rate } = sampledNote(inst, midi);
      const length = inst === 'piano' && duration < 1.2 ? Math.min(b.duration / rate, duration + 1.4) : undefined;
      playBuffer(voice, b, { t: time, rate: rate * (1 + (Math.random() - 0.5) * 0.002), gain, dur: length });
      return;
    }
    case 'flute':
      return playFlute(voice, time, midi, gain, duration);
    case 'brass':
      return playBrass(voice, time, midi, gain, duration);
    case 'bass':
      return playBass(voice, time, midi, gain, duration);
    default:
      return playPad(voice, time, [midi], gain, duration, inst);
  }
}
/** A sustained chord on one voice (shared filter): pads, choir, strings, drone. */
export function playChord(
  inst: 'strings' | 'choir' | 'warm' | 'drone',
  time: number,
  midis: number[],
  velocity: number,
  duration: number,
  dest: AudioNode,
  attack?: number,
) {
  if (!currentEngine) return;
  const voice = createVoice({
    category: dest === currentEngine.bus.stinger ? 'stinger' : 'music',
    destination: dest,
    send: INSTRUMENT_REVERB_SEND[inst],
    startTime: time,
  });
  if (voice) playPad(voice, time, midis, velocity * INSTRUMENT_LEVEL[inst], duration, inst, attack);
}
