// Dialogue voices: soft babbled syllables with a stable pitch and timbre per speaker.
import {
  currentEngine,
  jitter,
  createVoice,
  now,
  randomBetween,
  pickVariant,
  playNoise,
  cachedBuffer,
  duck,
} from './engine';
import * as D from './dsp';

// ---------- dialogue voices ----------
const hashSpeaker = (speaker: string | number) => {
  if (typeof speaker === 'number') return speaker >>> 0;
  let hash = 2166136261;
  for (let i = 0; i < speaker.length; i++) hash = Math.imul(hash ^ speaker.charCodeAt(i), 16777619);
  return hash >>> 0;
};
const VOWEL_FORMANTS: [number, number][] = [
  [730, 1090],
  [530, 1840],
  [300, 2200],
  [570, 840],
  [440, 1020],
  [660, 1700],
];
/**
 * A dialogue syllable: soft voiced babble with a stable pitch and timbre per speaker (seed: name or number).
 * intensity 0..1: calm to excited/shouting (higher, louder, brighter). Call every few revealed characters.
 */
export function voice(seed: number | string, intensity = 0.5) {
  if (!currentEngine) return;
  const hash = hashSpeaker(seed),
    hashByte1 = (hash & 0xff) / 255,
    hashByte2 = ((hash >> 8) & 0xff) / 255,
    hashByte3 = ((hash >> 16) & 0xff) / 255;
  const deep = hashByte1 < 0.5;
  const basePitch = (deep ? 95 + hashByte2 * 60 : 175 + hashByte2 * 90) * (1 + intensity * 0.18) * jitter(0.05);
  const fscale = (deep ? 1 : 1.15) * (0.94 + hashByte3 * 0.12);
  const voice = createVoice({ category: 'voice', gain: 0.32 + intensity * 0.12, send: 0.08 });
  if (!voice) return;
  const ctx = voice.engine.ctx,
    time = now(),
    duration = randomBetween(0.06, 0.11);
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const contour = Math.random() < 0.5 ? 1.06 : 0.94;
  osc.frequency.setValueAtTime(basePitch, time);
  osc.frequency.linearRampToValueAtTime(basePitch * contour, time + duration);
  const [a, b] = VOWEL_FORMANTS[pickVariant(`vow:${hash}`, VOWEL_FORMANTS.length)];
  const gain = voice.addNode(ctx.createGain());
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(1, time + 0.012);
  gain.gain.setValueAtTime(1, time + duration - 0.03);
  gain.gain.linearRampToValueAtTime(0, time + duration);
  const lowpass = voice.addNode(ctx.createBiquadFilter());
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 2400 + intensity * 1500;
  for (const [f, q, lvl] of [
    [a * fscale, 6, 1],
    [b * fscale, 9, 0.55],
  ]) {
    const bandpass = voice.addNode(ctx.createBiquadFilter());
    bandpass.type = 'bandpass';
    bandpass.frequency.value = f;
    bandpass.Q.value = q;
    const formantGain = voice.addNode(ctx.createGain());
    formantGain.gain.value = lvl * 1.6;
    osc.connect(bandpass).connect(formantGain).connect(gain);
  }
  gain.connect(lowpass).connect(voice.out);
  osc.start(time);
  osc.stop(time + duration + 0.02);
  voice.trackSource(osc, time + duration + 0.02);
  if (Math.random() < 0.35)
    playNoise(
      voice,
      cachedBuffer('noise:white', (sampleRate) => D.noiseLoop(sampleRate, 3, 'white', 2)),
      'bandpass',
      4500,
      3500,
      0.02,
      0.08,
      2,
      0,
      0.002,
    ); // a consonant
  duck(0.35, 0.5);
}
