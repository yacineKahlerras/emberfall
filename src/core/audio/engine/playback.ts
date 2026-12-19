// The building blocks every sound is made from: play a buffer, an oscillator tone, a filtered noise burst, a formant bank.
// ---------- building blocks ----------
import { Voice } from './voice';
import { now } from './current';

/** Parallel band-pass formants from source into destination: each [frequency, Q, level], levels scaled by levelScale. */
export function formantBank(
  voice: Voice,
  source: AudioNode,
  destination: AudioNode,
  formants: number[][],
  levelScale: number,
) {
  const ctx = voice.engine.ctx;
  for (const [frequency, resonance, level] of formants) {
    const bandpass = voice.addNode(ctx.createBiquadFilter());
    bandpass.type = 'bandpass';
    bandpass.frequency.value = frequency;
    bandpass.Q.value = resonance;
    const formantGain = voice.addNode(ctx.createGain());
    formantGain.gain.value = level * levelScale;
    source.connect(bandpass).connect(formantGain).connect(destination);
  }
}

/** Play a buffer through a voice. Returns the source. */
export function playBuffer(
  voice: Voice,
  buffer: AudioBuffer,
  options: {
    t?: number;
    rate?: number;
    gain?: number;
    filter?: { type: BiquadFilterType; f: number; q?: number };
    offset?: number;
    dur?: number;
    loop?: boolean;
    fadeIn?: number;
  } = {},
) {
  const ctx = voice.engine.ctx,
    time = options.t ?? now();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = options.rate ?? 1;
  source.loop = !!options.loop;
  let head: AudioNode = source;
  if (options.filter) {
    const filter = ctx.createBiquadFilter();
    filter.type = options.filter.type;
    filter.frequency.value = options.filter.f;
    filter.Q.value = options.filter.q ?? 0.7;
    head.connect(filter);
    head = filter;
    voice.addNode(filter);
  }
  const gainNode = ctx.createGain();
  const gain = options.gain ?? 1;
  if (options.fadeIn) {
    gainNode.gain.setValueAtTime(0, time);
    gainNode.gain.linearRampToValueAtTime(gain, time + options.fadeIn);
  } else gainNode.gain.value = gain;
  head.connect(gainNode).connect(voice.out);
  voice.addNode(gainNode);
  const duration = options.dur ?? (buffer.duration - (options.offset ?? 0)) / (options.rate ?? 1);
  source.start(time, options.offset ?? 0);
  if (options.dur !== undefined || options.loop) {
    gainNode.gain.setValueAtTime(gain, time + Math.max(0, duration - 0.04));
    gainNode.gain.linearRampToValueAtTime(0, time + duration);
    source.stop(time + duration + 0.01);
  }
  voice.trackSource(source, time + duration + 0.02);
  return source;
}
/** Exponential attack/decay envelope on a gain param. */
export function attackDecayEnvelope(param: AudioParam, time: number, peak: number, attack: number, decay: number) {
  param.setValueAtTime(0.0001, time);
  param.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
  param.exponentialRampToValueAtTime(0.0001, time + attack + decay);
}
/** A plain oscillator tone with pitch glide and AD envelope. */
export function playTone(
  voice: Voice,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  duration: number,
  peak: number,
  delay = 0,
  attack = 0.005,
) {
  const ctx = voice.engine.ctx,
    time = now() + delay;
  const oscillator = ctx.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(startFreq, time);
  if (endFreq !== startFreq) oscillator.frequency.exponentialRampToValueAtTime(endFreq, time + duration);
  const gainNode = ctx.createGain();
  attackDecayEnvelope(gainNode.gain, time, peak, attack, duration);
  oscillator.connect(gainNode).connect(voice.out);
  voice.addNode(gainNode);
  voice.playSource(oscillator, time, time + attack + duration + 0.05);
  return oscillator;
}
/** Filtered noise burst with a swept filter. */
export function playNoise(
  voice: Voice,
  buffer: AudioBuffer,
  type: BiquadFilterType,
  startFreq: number,
  endFreq: number,
  duration: number,
  peak: number,
  resonance = 1,
  delay = 0,
  attack = 0.01,
) {
  const ctx = voice.engine.ctx,
    time = now() + delay;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = resonance;
  filter.frequency.setValueAtTime(startFreq, time);
  filter.frequency.exponentialRampToValueAtTime(endFreq, time + duration);
  const gainNode = ctx.createGain();
  attackDecayEnvelope(gainNode.gain, time, peak, attack, duration);
  source.connect(filter).connect(gainNode).connect(voice.out);
  voice.addNode(filter);
  voice.addNode(gainNode);
  voice.playSource(source, time, time + attack + duration + 0.05, Math.random() * (buffer.duration - 0.1));
}
