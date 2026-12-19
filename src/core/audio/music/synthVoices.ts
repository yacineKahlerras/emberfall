// Live-synthesized instruments built from oscillators: flute, brass, bass and sustained pads (strings, choir, drone).
import { cachedBuffer } from '../engine';
import * as D from '../dsp';
import type { Voice } from '../engine';
import { mtof } from './constants';
import type { Instrument } from './types';

const fluteWaves = new WeakMap<BaseAudioContext, PeriodicWave>();
function fluteWave(ctx: BaseAudioContext) {
  let wave = fluteWaves.get(ctx);
  if (!wave) {
    const real = new Float32Array([0, 0, 0, 0, 0, 0]),
      imag = new Float32Array([0, 1, 0.22, 0.07, 0.03, 0.01]);
    wave = ctx.createPeriodicWave(real, imag);
    fluteWaves.set(ctx, wave);
  }
  return wave;
}
const whiteNoiseBuffer = () => cachedBuffer('noise:white', (sampleRate) => D.noiseLoop(sampleRate, 3, 'white', 2));
export function playFlute(voice: Voice, time: number, midi: number, gain: number, duration: number) {
  const ctx = voice.engine.ctx,
    freq = mtof(midi),
    endTime = time + duration;
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(fluteWave(ctx));
  osc.frequency.setValueAtTime(freq * 0.985, time);
  osc.frequency.exponentialRampToValueAtTime(freq, time + 0.06);
  const lfo = ctx.createOscillator(),
    vibratoDepth = voice.addNode(ctx.createGain());
  lfo.frequency.value = 4.6 + Math.random() * 0.9;
  vibratoDepth.gain.setValueAtTime(0, time);
  vibratoDepth.gain.linearRampToValueAtTime(freq * 0.006, time + Math.min(duration, 0.7) + 0.01);
  lfo.connect(vibratoDepth).connect(osc.frequency);
  const ampEnvelope = voice.addNode(ctx.createGain());
  ampEnvelope.gain.setValueAtTime(0, time);
  ampEnvelope.gain.linearRampToValueAtTime(gain, time + 0.08);
  ampEnvelope.gain.setTargetAtTime(gain * 0.82, time + 0.08, 0.25);
  ampEnvelope.gain.setTargetAtTime(0, endTime, 0.09);
  osc.connect(ampEnvelope).connect(voice.out);
  // breath: a chiff at the start, then a whisper of air around the pitch
  const breath = ctx.createBufferSource();
  breath.buffer = whiteNoiseBuffer();
  breath.loop = true;
  const bandpass = voice.addNode(ctx.createBiquadFilter());
  bandpass.type = 'bandpass';
  bandpass.frequency.value = freq * 2;
  bandpass.Q.value = 1.5;
  const breathGain = voice.addNode(ctx.createGain());
  breathGain.gain.setValueAtTime(0, time);
  breathGain.gain.linearRampToValueAtTime(gain * 0.5, time + 0.02);
  breathGain.gain.setTargetAtTime(gain * 0.08, time + 0.03, 0.05);
  breathGain.gain.setTargetAtTime(0, endTime, 0.08);
  breath.connect(bandpass).connect(breathGain).connect(voice.out);
  const stop = endTime + 0.6;
  for (const source of [osc, lfo, breath]) {
    source.start(time, source === breath ? Math.random() : 0);
    source.stop(stop);
    voice.trackSource(source, stop);
  }
}

export function playBrass(voice: Voice, time: number, midi: number, gain: number, duration: number) {
  const ctx = voice.engine.ctx,
    freq = mtof(midi),
    endTime = time + duration;
  const lowpass = voice.addNode(ctx.createBiquadFilter());
  lowpass.type = 'lowpass';
  lowpass.Q.value = 1.1;
  lowpass.frequency.setValueAtTime(freq * 1.2, time);
  lowpass.frequency.linearRampToValueAtTime(Math.min(9000, freq * (3 + gain * 25)), time + 0.07);
  lowpass.frequency.setTargetAtTime(Math.min(6000, freq * 3), time + 0.08, 0.3);
  lowpass.frequency.setTargetAtTime(freq, endTime, 0.1);
  const ampEnvelope = voice.addNode(ctx.createGain());
  ampEnvelope.gain.setValueAtTime(0, time);
  ampEnvelope.gain.linearRampToValueAtTime(gain, time + 0.05);
  ampEnvelope.gain.setTargetAtTime(gain * 0.75, time + 0.05, 0.3);
  ampEnvelope.gain.setTargetAtTime(0, endTime, 0.12);
  lowpass.connect(ampEnvelope).connect(voice.out);
  const stop = endTime + 0.8;
  for (const detune of [-6, 5, 0]) {
    const osc = ctx.createOscillator();
    osc.type = detune === 0 ? 'square' : 'sawtooth';
    osc.frequency.setValueAtTime(detune === 0 ? freq / 2 : freq, time);
    osc.detune.setValueAtTime(detune - 35, time);
    osc.detune.linearRampToValueAtTime(detune, time + 0.06);
    const oscGain = voice.addNode(ctx.createGain());
    oscGain.gain.value = detune === 0 ? 0.25 : 0.5;
    osc.connect(oscGain).connect(lowpass);
    osc.start(time);
    osc.stop(stop);
    voice.trackSource(osc, stop);
  }
}

export function playBass(voice: Voice, time: number, midi: number, gain: number, duration: number) {
  const ctx = voice.engine.ctx,
    freq = mtof(midi);
  const lowpass = voice.addNode(ctx.createBiquadFilter());
  lowpass.type = 'lowpass';
  lowpass.Q.value = 2;
  lowpass.frequency.setValueAtTime(freq * 9, time);
  lowpass.frequency.exponentialRampToValueAtTime(freq * 2, time + 0.18);
  const ampEnvelope = voice.addNode(ctx.createGain());
  ampEnvelope.gain.setValueAtTime(0, time);
  ampEnvelope.gain.linearRampToValueAtTime(gain, time + 0.006);
  ampEnvelope.gain.setTargetAtTime(gain * 0.5, time + 0.01, 0.12);
  ampEnvelope.gain.setTargetAtTime(0, time + duration, 0.05);
  lowpass.connect(ampEnvelope).connect(voice.out);
  const stop = time + duration + 0.4;
  for (const [type, mul, lvl] of [
    ['sawtooth', 1, 0.6],
    ['sine', 0.5, 0.7],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq * mul;
    const oscGain = voice.addNode(ctx.createGain());
    oscGain.gain.value = lvl;
    osc.connect(oscGain).connect(lowpass);
    osc.start(time);
    osc.stop(stop);
    voice.trackSource(osc, stop);
  }
}

export function playPad(
  voice: Voice,
  time: number,
  midis: number[],
  gain: number,
  duration: number,
  kind: Instrument,
  attackIn?: number,
) {
  const ctx = voice.engine.ctx,
    endTime = time + duration;
  const attack = attackIn ?? Math.min(duration * 0.4, kind === 'drone' ? 3 : 1.6),
    release = kind === 'drone' ? 2.5 : 1.4;
  const lowpass = voice.addNode(ctx.createBiquadFilter());
  lowpass.type = 'lowpass';
  lowpass.Q.value = 0.4;
  lowpass.frequency.value = kind === 'warm' ? 850 : kind === 'strings' ? 1900 : kind === 'drone' ? 420 : 2600;
  const ampEnvelope = voice.addNode(ctx.createGain());
  ampEnvelope.gain.setValueAtTime(0.0001, time);
  ampEnvelope.gain.linearRampToValueAtTime(gain, time + attack);
  ampEnvelope.gain.setValueAtTime(gain, Math.max(time + attack, endTime));
  ampEnvelope.gain.linearRampToValueAtTime(0.0001, Math.max(time + attack, endTime) + release);
  if (kind === 'choir') {
    // "aah": two vowel formants in parallel
    const formantSum = voice.addNode(ctx.createGain());
    for (const [f, q, lvl] of [
      [700, 4, 1],
      [1150, 5, 0.6],
      [2600, 6, 0.15],
    ]) {
      const bandpass = voice.addNode(ctx.createBiquadFilter());
      bandpass.type = 'bandpass';
      bandpass.frequency.value = f;
      bandpass.Q.value = q;
      const formantGain = voice.addNode(ctx.createGain());
      formantGain.gain.value = lvl * 2.2;
      lowpass.connect(bandpass).connect(formantGain).connect(formantSum);
    }
    formantSum.connect(ampEnvelope);
  } else lowpass.connect(ampEnvelope);
  ampEnvelope.connect(voice.out);
  const stop = Math.max(time + attack, endTime) + release + 0.1;
  const dets = kind === 'drone' ? [-4, 4] : kind === 'strings' ? [-9, 0, 8] : [-7, 6];
  for (const midi of midis)
    for (const detune of dets) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = mtof(midi);
      osc.detune.value = detune + (Math.random() - 0.5) * 3;
      const oscGain = voice.addNode(ctx.createGain());
      oscGain.gain.value = 1 / dets.length;
      osc.connect(oscGain).connect(lowpass);
      osc.start(time + Math.random() * 0.01);
      osc.stop(stop);
      voice.trackSource(osc, stop);
    }
  if (kind === 'drone') {
    const source = ctx.createOscillator();
    source.type = 'sine';
    source.frequency.value = mtof(midis[0]) / 2;
    const subGain = voice.addNode(ctx.createGain());
    subGain.gain.value = 1.2;
    source.connect(subGain).connect(ampEnvelope);
    source.start(time);
    source.stop(stop);
    voice.trackSource(source, stop);
  }
}
