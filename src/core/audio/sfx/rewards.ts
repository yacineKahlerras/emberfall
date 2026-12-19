// Reward and feedback sounds: abilities ready, shards, chimes, upgrades, healing, pickups, coins, potions,
// levelling up, shopping, warping and the low-health heartbeat.
import { now, jitter, playNoise, currentEngine, pickVariant, playTone, cachedBuffer } from '../engine';
import { isRecent, playOneShot, shortVoice, PENTATONIC, stingerNote, sinceStart, playVariant } from './kit';
import { playChord } from '../music';
import * as D from '../dsp';
import { audioState } from '../state';
import { tinkSample, whiteNoiseLoop, coinSample } from './samples';

let coinStreak = 0,
  lastCoinTime = 0,
  lastReadyTime = -9;

export const rewardSounds = {
  /** An ability ready again: a soft two-note glassy chime, a little higher for each slot. */
  ready: (slot = 0) => {
    const time = now();
    if (isRecent(time, lastReadyTime, 0.12)) return;
    lastReadyTime = time;
    const semitonesUp = [0, 2, 4][Math.abs(slot) % 3];
    playOneShot(tinkSample(), {
      category: 'ui',
      gain: 0.06,
      rate: Math.pow(2, (semitonesUp - 5) / 12) * jitter(0.004),
      send: 0.35,
    });
    playOneShot(tinkSample(), {
      category: 'ui',
      gain: 0.048,
      rate: Math.pow(2, (semitonesUp + 2) / 12) * jitter(0.004),
      delay: 0.075,
      send: 0.4,
    });
    const voice = shortVoice(0.03, 0.3, 'ui');
    if (voice) playNoise(voice, whiteNoiseLoop(), 'highpass', 5500, 9000, 0.22, 0.5, 0.7, 0, 0.05);
  },
  /** An Ember Shard taken: an airy rising swell under the shrine stinger (play music.stinger('shrine') with it). */
  shard: () => {
    const voice = shortVoice(0.16, 0.6);
    if (voice) playNoise(voice, whiteNoiseLoop(), 'bandpass', 700, 5000, 0.6, 0.6, 1.2, 0, 0.3);
    for (let i = 0; i < 4; i++)
      playOneShot(tinkSample(), {
        gain: 0.07,
        rate: Math.pow(2, (PENTATONIC[4 + i] - 12) / 12),
        delay: 0.35 + i * 0.09,
        send: 0.6,
      });
  },
  /** A soft notification (new task, discovery of a minor thing). */
  chime: () => {
    stingerNote('bell', 0, 88, 0.35, 2);
    stingerNote('bell', 0.14, 95, 0.3, 2);
    stingerNote('harp', 0.02, 76, 0.3);
    stingerNote('harp', 0.16, 83, 0.3);
  },
  /** A small reward flourish (skill ready, reward granted). */
  upgrade: () => {
    [72, 76, 79, 84, 88].forEach((midi, i) => stingerNote('harp', i * 0.06, midi, 0.35 + i * 0.04, 1.2));
    stingerNote('bell', 0.3, 96, 0.3, 2);
  },
  heal: () => {
    [67, 72, 76, 79].forEach((midi, i) => stingerNote('harp', i * 0.09, midi, 0.3, 1.5));
    for (let i = 0; i < 4; i++)
      playOneShot(tinkSample(), {
        category: 'sfx',
        gain: 0.12,
        rate: Math.pow(2, (PENTATONIC[3 + Math.floor(Math.random() * 6)] - 12) / 12),
        delay: 0.3 + i * 0.08 + Math.random() * 0.05,
        send: 0.5,
      });
    if (currentEngine) playChord('warm', now(), [60, 67, 76], 0.3, 1, currentEngine.bus.stinger, 0.3);
  },
  /** Picking up an item, targeting: a bright little pluck. */
  pick: () => {
    stingerNote('harp', 0, 84 + [0, 2, 4, 7][pickVariant('pick', 4)], 0.45, 0.6);
    const voice = shortVoice(0.2, 0.05);
    if (voice) playTone(voice, 'sine', 900, 1500, 0.05, 0.3, 0, 0.002);
  },
  heartbeat: () => {
    const voice = shortVoice(0.9, 0, 'ui');
    if (!voice) return;
    playTone(voice, 'sine', 62, 42, 0.13, 0.55, 0, 0.008);
    playTone(voice, 'sine', 58, 40, 0.15, 0.4, 0.2, 0.008);
  },
  /** A coin: quick successions climb a pentatonic scale. */
  coin: () => {
    const time = sinceStart();
    coinStreak = time - lastCoinTime < 0.45 ? Math.min(coinStreak + 1, PENTATONIC.length - 1) : 0;
    lastCoinTime = time;
    playVariant('coin', 4, coinSample, {
      gain: 0.45,
      rate: Math.pow(2, PENTATONIC[coinStreak] / 12),
      pj: 0.012,
      send: 0.15,
    });
  },
  /** Potion: the cork, three gulps, a sparkle as it takes. */
  drink: () => {
    const voice = shortVoice(0.4, 0.05);
    if (voice) {
      playTone(voice, 'sine', 600, 1400, 0.04, 0.6, 0, 0.001);
      playNoise(voice, whiteNoiseLoop(), 'highpass', 3000, 2000, 0.03, 0.4, 0.7, 0, 0.001);
    }
    const gulpDelays = [0.28, 0.58, 0.9];
    gulpDelays.forEach((delay, i) =>
      playVariant(
        'gulp',
        3,
        (variantIndex) =>
          cachedBuffer(`sfx:gulp:${variantIndex}`, (sampleRate) => D.gulp(sampleRate, variantIndex + 1)),
        {
          gain: 0.38 - i * 0.04,
          delay,
          pj: 0.08,
        },
      ),
    );
    for (let i = 0; i < 5; i++)
      playOneShot(tinkSample(), {
        gain: 0.1,
        rate: Math.pow(2, (PENTATONIC[2 + Math.floor(Math.random() * 7)] - 12) / 12),
        delay: 1.15 + i * 0.07,
        send: 0.6,
      });
  },
  levelUp: () => {
    audioState.musicDirector?.stinger('levelUp');
    const voice = shortVoice(0.2, 0.6);
    if (voice) playNoise(voice, whiteNoiseLoop(), 'bandpass', 800, 6000, 0.6, 0.6, 1.2, 0, 0.3);
  },
  /** Buying: coins on the counter and the shop bell. */
  shop: () => {
    playVariant('coin', 4, coinSample, { gain: 0.35, rate: 0.9 });
    playVariant('coin', 4, coinSample, { gain: 0.3, rate: 1.05, delay: 0.07 });
    playOneShot(tinkSample(), { gain: 0.25, rate: 0.75, delay: 0.15, send: 0.4 });
    playOneShot(tinkSample(), { gain: 0.2, rate: 1.0, delay: 0.26, send: 0.4 });
  },
  warp: () => {
    const voice = shortVoice(0.35, 0.7);
    if (voice) {
      playNoise(voice, whiteNoiseLoop(), 'bandpass', 300, 4000, 1, 0.7, 1.4, 0, 0.5);
      playTone(voice, 'sine', 200, 1200, 0.9, 0.12, 0, 0.3);
    }
    [60, 67, 72, 76, 79, 84, 88, 91].forEach((midi, i) => stingerNote('harp', 0.1 + i * 0.07, midi, 0.3, 1.5));
    stingerNote('bell', 0.7, 84, 0.35, 3);
  },
};
