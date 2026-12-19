// Interface sounds: dialogue blips, button hover and click, panels opening and closing, errors.
import { voice } from '../dialogueVoice';
import { shortVoice, playVariant, playOneShot, stingerNote } from './kit';
import { playTone, randomBetween, jitter, playNoise, whiteNoiseLoop } from '../engine';
import { impactSample, tinkSample } from './samples';

export const uiSounds = {
  /** Dialogue blip with the default voice. Prefer voice(seed) per speaker. */
  talk: (seed: number | string = 'villager') => voice(seed, 0.5),
  // ----- UI -----
  /** Pointer over a button: a barely-there tick. */
  hover: () => {
    const voice = shortVoice(0.12, 0, 'ui');
    if (voice) {
      playTone(voice, 'sine', randomBetween(2300, 2500), 2000, 0.03, 0.6, 0, 0.002);
    }
  },
  /** Button press: a soft wooden "tock" with a touch of chime. */
  click: () => {
    playVariant('click', 3, (i) => impactSample('wood', i, false), {
      category: 'ui',
      gain: 0.25,
      rate: 2.2,
      duration: 0.12,
      send: 0,
    });
    playOneShot(tinkSample(), { category: 'ui', gain: 0.05, rate: 0.84 * jitter(0.01), duration: 0.25, send: 0.1 });
  },
  /** A panel opens (map, shop, journal): paper swish up and a rising fifth. */
  open: () => {
    const voice = shortVoice(0.12, 0.05, 'ui');
    if (voice) playNoise(voice, whiteNoiseLoop(), 'bandpass', 700, 2600, 0.16, 0.8, 1, 0, 0.05);
    stingerNote('harp', 0.03, 72, 0.25, 0.8);
    stingerNote('harp', 0.1, 79, 0.25, 0.8);
  },
  close: () => {
    const voice = shortVoice(0.1, 0.05, 'ui');
    if (voice) playNoise(voice, whiteNoiseLoop(), 'bandpass', 2400, 700, 0.15, 0.8, 1, 0, 0.03);
    stingerNote('harp', 0.02, 79, 0.2, 0.8);
    stingerNote('harp', 0.09, 72, 0.2, 0.8);
  },
  /** Not allowed / can't afford. */
  error: () => {
    const voice = shortVoice(0.12, 0.02, 'ui');
    if (voice) {
      playTone(voice, 'triangle', 220, 200, 0.09, 0.6, 0, 0.004);
      playTone(voice, 'triangle', 185, 170, 0.12, 0.5, 0.09, 0.004);
    }
  },
};
