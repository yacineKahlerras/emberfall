// Creature sounds: crows, the horse (whinny, snort, neigh, hooves, the whistle that calls it), dogs, wolves,
// roars and hisses.
import { randomBetween, cachedBuffer, duck, playNoise, listener, now } from '../engine';
import * as D from '../dsp';
import type { Surface } from '../../surface';
import { surfaceAt } from '../../surface';
import { playVariant, shortVoice } from './kit';
import {
  cawSample,
  wingFlapSample,
  whinnySample,
  snortSample,
  whiteNoiseLoop,
  footstepSample,
  impactSample,
} from './samples';

export const creatureSounds = {
  /** A crow's call (n caws in a run). Meant for sfx3d at the bird. */
  caw: (count = 1) => {
    for (let i = 0; i < Math.max(1, count); i++)
      playVariant('caw', 3, cawSample, {
        gain: 0.3 * (i ? 0.85 : 1),
        delay: i * randomBetween(0.38, 0.52),
        rate: randomBetween(0.94, 1.04),
        pj: 0,
        send: 0.35,
      });
  },
  /** A crow (or `birds` of them) bursting off a perch: wing-beats, and a couple of alarmed caws. Meant for sfx3d. */
  crowFlush: (birds = 1) => {
    const count = Math.max(1, Math.min(3, birds));
    for (let i = 0; i < count; i++)
      playVariant('flaps', 3, wingFlapSample, {
        gain: 0.15 * (i ? 0.7 : 1),
        delay: i ? randomBetween(0.05, 0.35) : 0,
        pj: 0.08,
        gj: 0.15,
        send: 0.12,
        filter: { type: 'lowpass', f: 5000 },
      });
    const savedClock = 1 + (Math.random() < 0.6 ? 1 : 0);
    for (let i = 0; i < savedClock; i++)
      playVariant('caw', 3, cawSample, {
        gain: 0.2 * (i ? 0.8 : 1),
        delay: randomBetween(0.12, 0.25) + i * randomBetween(0.35, 0.5),
        rate: randomBetween(1.0, 1.1),
        pj: 0,
        send: 0.3,
      });
  },
  /** A horse's short whinny, then a breath: refusing, startled, impatient. */
  whinny: () => {
    playVariant('whinny', 2, whinnySample, { gain: 0.3, send: 0.25, pj: 0.04, gj: 0.08 });
    playVariant('snort', 3, snortSample, { gain: 0.22, delay: 0.85 + Math.random() * 0.15 });
  },
  bark: () => {
    playVariant('bark', 3, (i) => cachedBuffer(`sfx:bark:${i}`, (sampleRate) => D.bark(sampleRate, i + 1), 24000), {
      gain: 0.55,
      send: 0.2,
      pj: 0.06,
    });
    if (Math.random() < 0.4)
      playVariant('bark', 3, (i) => cachedBuffer(`sfx:bark:${i}`, (sampleRate) => D.bark(sampleRate, i + 1), 24000), {
        gain: 0.45,
        send: 0.2,
        delay: 0.22 + Math.random() * 0.1,
      });
  },
  howl: () =>
    playVariant('howl', 2, (i) => cachedBuffer(`sfx:howl:${i}`, (sampleRate) => D.howl(sampleRate, i + 1), 24000), {
      gain: 0.32,
      send: 0.8,
      pj: 0.05,
    }),
  roar: () => {
    playVariant('roar', 2, (i) => cachedBuffer(`sfx:roar:${i}`, (sampleRate) => D.roar(sampleRate, i + 1), 24000), {
      gain: 0.75,
      send: 0.4,
      pj: 0.06,
    });
    duck(0.45, 1.2);
  },
  hiss: () => {
    const voice = shortVoice(0.35, 0.15);
    if (!voice) return;
    playNoise(
      voice,
      whiteNoiseLoop(),
      'highpass',
      randomBetween(2600, 3400),
      randomBetween(4500, 6000),
      0.4,
      0.7,
      0.6,
      0,
      0.04,
    );
    playNoise(voice, whiteNoiseLoop(), 'bandpass', 2000, 1200, 0.3, 0.3, 2, 0.02, 0.02);
  },
  /** One hoof striking the ground. k scales loudness (0..1); surface defaults to what is under the listener. */
  hoof: (loudness = 1, surface?: Surface) => {
    const groundSurface = surface ?? (listener.set ? surfaceAt(listener.x, listener.z) : 'dirt');
    playVariant(`hoof:${groundSurface}`, 6, (i) => footstepSample(groundSurface, i), {
      gain: 0.55 * loudness,
      rate: 0.72,
      pj: 0.06,
      send: 0.04,
    });
    if (groundSurface === 'stone' || groundSurface === 'dirt' || groundSurface === 'wood')
      playVariant('clop', 3, (i) => impactSample('bone', i, false), { gain: 0.12 * loudness, rate: 0.55 });
  },
  /** The player whistles for the horse: two fluted notes. */
  whistle: () => {
    const voice = shortVoice(0.35, 0.3);
    if (!voice) return;
    const ctx = voice.engine.ctx,
      time = now(),
      osc = ctx.createOscillator(),
      gain = voice.addNode(ctx.createGain());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1500, time);
    osc.frequency.exponentialRampToValueAtTime(2300, time + 0.14);
    osc.frequency.setValueAtTime(2250, time + 0.2);
    osc.frequency.exponentialRampToValueAtTime(1350, time + 0.5);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.3, time + 0.03);
    gain.gain.linearRampToValueAtTime(0.05, time + 0.17);
    gain.gain.linearRampToValueAtTime(0.3, time + 0.22);
    gain.gain.linearRampToValueAtTime(0, time + 0.52);
    osc.connect(gain).connect(voice.out);
    osc.start(time);
    osc.stop(time + 0.55);
    voice.trackSource(osc, time + 0.55);
    playNoise(voice, whiteNoiseLoop(), 'bandpass', 2000, 1800, 0.45, 0.04, 2, 0, 0.03);
  },
  snort: () =>
    playVariant('snort', 3, (i) => cachedBuffer(`sfx:snort:${i}`, (sampleRate) => D.snort(sampleRate, i + 1)), {
      gain: 0.4,
      send: 0.1,
    }),
  neigh: () => {
    playVariant('neigh', 2, (i) => cachedBuffer(`sfx:neigh:${i}`, (sampleRate) => D.neigh(sampleRate, i + 1), 24000), {
      gain: 0.45,
      send: 0.3,
      pj: 0.05,
    });
    playVariant('snort', 3, (i) => cachedBuffer(`sfx:snort:${i}`, (sampleRate) => D.snort(sampleRate, i + 1)), {
      gain: 0.3,
      delay: 1.05,
    });
  },
};
