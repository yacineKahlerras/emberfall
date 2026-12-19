// Incidental sounds of places placed around the listener: creaking trees, the anvil, lapping water,
// marsh bubbles, a bell toll, crypt drips and grinding stone, and distant thunder.
import { createVoice, playBuffer, cachedBuffer, pickVariant, randomBetween, now, attackDecayEnvelope } from '../engine';
import { randomSpotAroundListener } from './placement';
import * as D from '../dsp';
import { CITY } from '../../../world/layout';
import { noiseBed } from './noiseBeds';

export function playCreak() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(8, 25, 6), send: 0.4, gain: 0.22 });
  if (voice)
    playBuffer(
      voice,
      cachedBuffer(`amb:creak:${pickVariant('creak', 3)}`, (sampleRate) =>
        D.creak(sampleRate, 40 + pickVariant('creakS', 3), 1.1, 0.7),
      ),
      { rate: randomBetween(0.7, 1) },
    );
}
export function playAnvil() {
  const voice = createVoice({
    category: 'amb',
    position: { x: CITY.x + randomBetween(-20, 20), y: 2, z: CITY.z + randomBetween(-20, 20) },
    send: 0.5,
    gain: 0.32,
  });
  if (!voice) return;
  const count = 2 + Math.floor(Math.random() * 3),
    pitch = randomBetween(1.4, 1.6);
  for (let i = 0; i < count; i++)
    playBuffer(
      voice,
      cachedBuffer(`sfx:metal:${i % 3}:0`, (sampleRate) => D.impact(sampleRate, 'metal', i % 3, false)),
      {
        t: now() + i * randomBetween(0.55, 0.7),
        rate: pitch * randomBetween(0.99, 1.01),
        gain: i === count - 1 ? 0.7 : 1,
      },
    );
}
export function playLap() {
  const voice = createVoice({
    category: 'amb',
    position: randomSpotAroundListener(4, 14, 0),
    send: 0.2,
    gain: randomBetween(0.08, 0.18),
  });
  if (voice)
    playBuffer(
      voice,
      cachedBuffer(`amb:lap:${pickVariant('lap', 4)}`, (sampleRate) =>
        D.footstep(sampleRate, 'water', 50 + (sampleRate % 7) + Math.floor(Math.random() * 99)),
      ),
      { rate: randomBetween(0.5, 0.75), filter: { type: 'lowpass', f: 1500 } },
    );
}
export function playBubbles() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(3, 15, 0), send: 0.2, gain: 0.2 });
  if (!voice) return;
  const ctx = voice.engine.ctx,
    count = 1 + Math.floor(Math.random() * 4);
  for (let i = 0; i < count; i++) {
    const startTime = now() + i * randomBetween(0.05, 0.25),
      freq = randomBetween(180, 420);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.8, startTime + 0.05);
    const gain = voice.addNode(ctx.createGain());
    attackDecayEnvelope(gain.gain, startTime, 0.3, 0.003, 0.05);
    osc.connect(gain).connect(voice.out);
    osc.start(startTime);
    osc.stop(startTime + 0.08);
    voice.trackSource(osc, startTime + 0.08);
  }
}
export function playToll() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(50, 65, 10), send: 1.2, gain: 0.5 });
  if (voice)
    playBuffer(
      voice,
      cachedBuffer('bell:42', (sampleRate) => D.bell(sampleRate, D.mtof(42), 15, 5), 32000),
      { rate: randomBetween(0.98, 1.02) },
    );
}
export function playDrip() {
  const voice = createVoice({
    category: 'amb',
    position: randomSpotAroundListener(3, 18, 3),
    send: 1.1,
    gain: randomBetween(0.12, 0.25),
  });
  if (!voice) return;
  const ctx = voice.engine.ctx,
    startTime = now() + 0.02,
    freq = randomBetween(900, 1800);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startTime);
  osc.frequency.exponentialRampToValueAtTime(freq * 2.1, startTime + 0.04);
  const gain = voice.addNode(ctx.createGain());
  attackDecayEnvelope(gain.gain, startTime, 0.5, 0.002, 0.06);
  osc.connect(gain).connect(voice.out);
  osc.start(startTime);
  osc.stop(startTime + 0.1);
  voice.trackSource(osc, startTime + 0.1);
}
export function playGrind() {
  const voice = createVoice({ category: 'amb', position: randomSpotAroundListener(20, 40, 0), send: 1, gain: 0.25 });
  if (voice)
    playBuffer(
      voice,
      cachedBuffer('amb:grind', (sampleRate) => D.creak(sampleRate, 91, 2.2, 0.25)),
      { rate: randomBetween(0.5, 0.65), filter: { type: 'lowpass', f: 900 } },
    );
}
/** Distant thunder: a slow-swelling low rumble with softer after-rolls. */
export function playDistantThunder(time: number, muffled: boolean) {
  const voice = createVoice({ category: 'amb', pan: Math.random() * 1.2 - 0.6, send: 0.6 });
  if (!voice) return;
  const ctx = voice.engine.ctx,
    source = ctx.createBufferSource();
  source.buffer = noiseBed('brown');
  source.loop = true;
  source.playbackRate.value = 0.6;
  const filter = voice.addNode(ctx.createBiquadFilter());
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(muffled ? 120 : 260, time);
  filter.frequency.exponentialRampToValueAtTime(70, time + 5);
  filter.Q.value = 0.8;
  const gain = voice.addNode(ctx.createGain());
  const peak = (muffled ? 0.25 : 0.6) * (0.7 + Math.random() * 0.3);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.6);
  gain.gain.exponentialRampToValueAtTime(peak * 0.35, time + 1.6);
  gain.gain.exponentialRampToValueAtTime(peak * 0.7, time + 2.2);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 5.5);
  source.connect(filter).connect(gain).connect(voice.out);
  source.start(time, Math.random() * 3);
  source.stop(time + 5.6);
  voice.trackSource(source, time + 5.6);
}
