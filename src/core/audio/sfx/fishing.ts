// Fishing sounds: the cast, the bobber plopping down, a bite, the reel clicking and a snapped line.
import { playTone, randomBetween, playNoise, whiteNoiseLoop } from '../engine';
import { playVariant, shortVoice, stingerNote } from './kit';
import { whooshSample, footstepSample } from './samples';

export const fishingSounds = {
  // Fishing: the rod whips, line sings off the reel, the bobber plops down; a bite, the reel's click, a snapped line
  cast: () => {
    playVariant('whooshB', 4, (i) => whooshSample('blade', i), { gain: 0.4, rate: 0.85 });
    const voice = shortVoice(0.06, 0.2);
    if (voice) playTone(voice, 'sine', 2400, 1300, 0.5, 0.5, 0.08, 0.02);
  },
  plop: () => {
    playVariant('plop', 6, (i) => footstepSample('water', i), { gain: 0.45, rate: 1.35, send: 0.2 });
    const voice = shortVoice(0.25, 0.1);
    if (voice) playTone(voice, 'sine', 480, 900, 0.05, 0.5, 0.01, 0.002);
  },
  bite: () => {
    playVariant('bite', 6, (i) => footstepSample('water', i), { gain: 0.5, rate: 0.85, send: 0.2 });
    playVariant('bite2', 6, (i) => footstepSample('water', i), { gain: 0.5, rate: 1.1, delay: 0.08 });
  },
  reel: (level = 1) => {
    const voice = shortVoice(0.35 * level, 0);
    if (!voice) return;
    const freq = randomBetween(3000, 3500);
    playTone(voice, 'square', freq, freq * 0.85, 0.012, 0.25, 0, 0.001);
    playNoise(voice, whiteNoiseLoop(), 'highpass', 5000, 6000, 0.015, 0.4, 1.5, 0, 0.001);
  },
  snap: () => {
    stingerNote('pizz', 0, 96, 0.8, 0.3);
    playVariant('snap', 4, (i) => whooshSample('arrow', i), { gain: 0.35, rate: 1.4 });
    const voice = shortVoice(0.3, 0.05);
    if (voice) playNoise(voice, whiteNoiseLoop(), 'highpass', 5000, 1500, 0.08, 0.8, 1.5, 0, 0.001);
  },
};
