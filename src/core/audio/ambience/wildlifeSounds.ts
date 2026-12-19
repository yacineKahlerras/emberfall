// Incidental wildlife sounds placed around the listener: songbirds, a woodpecker, a distant dog, a hawk,
// a fish jumping, frogs and crows.
// ---------- incidentals ----------
import type { AmbiencePlace } from './types';
import { createVoice, randomBetween, now, pickVariant, cachedBuffer, playBuffer, attackDecayEnvelope } from '../engine';
import { randomSpotAroundListener } from './placement';
import * as D from '../dsp';

/** Songbirds of three kinds: a repeating thrush phrase, a two-note "fee-bee", a fast warbling trill. */
export function playBird(place: AmbiencePlace) {
  const voice = createVoice({
    category: 'amb',
    position: randomSpotAroundListener(10, 35, 6),
    send: 0.35,
    gain: randomBetween(0.5, 1),
  });
  if (!voice) return;
  const ctx = voice.engine.ctx,
    startTime = now() + 0.02;
  const kind = pickVariant('birdkind', place === 'forest' ? 3 : 2);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  const gain = voice.addNode(ctx.createGain());
  gain.gain.value = 0;
  osc.connect(gain).connect(voice.out);
  let time = startTime;
  const sing = (startFreq: number, endFreq: number, length: number, amplitude: number) => {
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + length);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(amplitude, time + length * 0.2);
    gain.gain.linearRampToValueAtTime(0, time + length);
    time += length;
  };
  if (kind === 0) {
    // thrush: a short phrase, sung twice
    const count = 3 + Math.floor(Math.random() * 3),
      phrase = Array.from({ length: count }, () => [randomBetween(2200, 4200), randomBetween(0.06, 0.12)] as const);
    for (let repeat = 0; repeat < 2; repeat++) {
      for (const [f, len] of phrase) {
        sing(f, f * randomBetween(0.8, 1.3), len, 0.05);
        time += 0.025;
      }
      time += randomBetween(0.2, 0.4);
    }
  } else if (kind === 1) {
    // fee-bee
    const freq = randomBetween(3600, 4200);
    sing(freq, freq * 0.98, 0.28, 0.04);
    time += 0.06;
    sing(freq * 0.86, freq * 0.84, 0.32, 0.035);
  } else {
    // warbler trill
    const count = 10 + Math.floor(Math.random() * 12),
      base = randomBetween(3000, 5000);
    for (let i = 0; i < count; i++) sing(base * randomBetween(0.85, 1.2), base * randomBetween(0.85, 1.2), 0.05, 0.03);
  }
  osc.start(startTime);
  osc.stop(time + 0.05);
  voice.trackSource(osc, time + 0.05);
}
export function playWoodpecker() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(15, 40, 5), send: 0.45 });
  if (!voice) return;
  const buffer = cachedBuffer('amb:knock', (sampleRate) => D.impact(sampleRate, 'wood', 77, false));
  const count = 10 + Math.floor(Math.random() * 10),
    rate = randomBetween(14, 19),
    pitch = randomBetween(1.6, 2.2);
  for (let i = 0; i < count; i++)
    playBuffer(voice, buffer, { t: now() + i / rate, rate: pitch, gain: 0.32 * (1 - (i / count) * 0.5), dur: 0.05 });
}
export function playDistantDog() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(25, 50, 1), send: 0.4, gain: 0.35 });
  if (!voice) return;
  const count = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < count; i++)
    playBuffer(
      voice,
      cachedBuffer(`sfx:bark:${i % 3}`, (sampleRate) => D.bark(sampleRate, (i % 3) + 1), 24000),
      { t: now() + i * randomBetween(0.25, 0.4), rate: randomBetween(0.95, 1.05) },
    );
}
export function playHawk() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(30, 55, 25), send: 0.6, gain: 0.5 });
  if (!voice) return;
  const ctx = voice.engine.ctx,
    time = now() + 0.02,
    osc = ctx.createOscillator(),
    gain = voice.addNode(ctx.createGain());
  osc.type = 'sawtooth';
  const filter = voice.addNode(ctx.createBiquadFilter());
  filter.type = 'bandpass';
  filter.frequency.value = 2600;
  filter.Q.value = 3;
  osc.frequency.setValueAtTime(2900, time);
  osc.frequency.exponentialRampToValueAtTime(1700, time + 1.1);
  attackDecayEnvelope(gain.gain, time, 0.08, 0.08, 1.1);
  osc.connect(filter).connect(gain).connect(voice.out);
  osc.start(time);
  osc.stop(time + 1.3);
  voice.trackSource(osc, time + 1.3);
}
export function playFishJump() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(10, 25, 0), send: 0.35, gain: 0.3 });
  if (voice)
    playBuffer(
      voice,
      cachedBuffer('amb:fish', (sampleRate) => D.footstep(sampleRate, 'water', 9)),
      { rate: randomBetween(0.85, 1.1) },
    );
}
export function playFrog() {
  const voice = createVoice({
    category: 'amb',
    position: randomSpotAroundListener(5, 25, 0),
    send: 0.25,
    gain: randomBetween(0.25, 0.5),
  });
  if (!voice) return;
  const ctx = voice.engine.ctx,
    time = now() + 0.02,
    freq = randomBetween(85, 160),
    pulses = 2 + Math.floor(Math.random() * 4);
  for (let i = 0; i < pulses; i++) {
    const startTime = time + i * randomBetween(0.09, 0.12);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 1.2, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.07);
    const bandpass = voice.addNode(ctx.createBiquadFilter());
    bandpass.type = 'bandpass';
    bandpass.frequency.value = randomBetween(450, 650);
    bandpass.Q.value = 3;
    const gain = voice.addNode(ctx.createGain());
    attackDecayEnvelope(gain.gain, startTime, 0.25, 0.01, 0.07);
    osc.connect(bandpass).connect(gain).connect(voice.out);
    osc.start(startTime);
    osc.stop(startTime + 0.12);
    voice.trackSource(osc, startTime + 0.12);
  }
}
export function playCrow() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(20, 45, 12), send: 0.5, gain: 0.3 });
  if (!voice) return;
  const count = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < count; i++)
    playBuffer(
      voice,
      cachedBuffer(`amb:caw:${i % 3}`, (sampleRate) => D.caw(sampleRate, (i % 3) + 1), 24000),
      { t: now() + i * randomBetween(0.4, 0.55), rate: randomBetween(0.93, 1.05) },
    );
}
