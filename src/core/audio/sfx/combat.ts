// Combat sounds: sword swings, impacts by material, hurt and death, blocks and parries, charging, arrows,
// attack telegraphs, alerts, and the fire and boom of abilities.
import * as D from '../dsp';
import { playTone, duck, cachedBuffer, playNoise, now, pickVariant, whiteNoiseLoop } from '../engine';
import { footing } from './footing';
import { playVariant, shortVoice, stingerNote } from './kit';
import { whooshSample, impactSample, gruntSample, footstepSample } from './samples';

let lastAlertTime = -9,
  lastGlintTime = -9;

export const combatSounds = {
  /** Sword swing; pitch varies per combo hit (callers pass 1, 1.1, 1.2...). Low pitch = heavy swing. */
  swoosh: (pitch = 1) => {
    if (pitch < 0.75)
      playVariant('whooshH', 4, (i) => whooshSample('heavy', i), { rate: pitch * 1.3, gain: 0.4, send: 0.1 });
    else playVariant('whooshB', 4, (i) => whooshSample('blade', i), { rate: pitch, gain: 0.3, send: 0.08, pj: 0.04 });
  },
  /** A blow on flesh (default material). */
  hit: (heavy = false) => combatSounds.impact('flesh', heavy),
  /** Material-aware impact: flesh, bone (skeletons), metal (armour, wraiths), slime, wood (crates, treants), shield. */
  impact: (material: D.Material, heavy = false) => {
    const variantCount = material === 'flesh' || material === 'metal' ? 4 : 3;
    playVariant(
      `imp:${material}:${heavy}`,
      variantCount,
      (i) => impactSample(material, i, heavy && (material === 'flesh' || material === 'metal' || material === 'wood')),
      {
        gain: (heavy ? 0.95 : 0.75) * (material === 'metal' ? 0.7 : 1),
        send: material === 'metal' ? 0.25 : 0.1,
        pj: 0.07,
        rate: heavy ? 0.9 : 1,
      },
    );
    // weight under the strike for flesh and wood
    if (heavy && (material === 'flesh' || material === 'wood')) {
      const voice = shortVoice(0.5, 0);
      if (voice) playTone(voice, 'sine', 90, 38, 0.18, 0.7);
    }
    if (heavy) duck(0.25, 0.25);
  },
  clang: () => combatSounds.impact('metal'),
  hurt: () => {
    playVariant('hurt', 3, (i) => gruntSample('hurt', i), { gain: 0.45, send: 0.05, pj: 0.06 });
    playVariant('hurtBody', 4, (i) => impactSample('flesh', i, false), { gain: 0.6, rate: 0.75 });
  },
  squish: () => combatSounds.impact('slime'),
  slam: () => {
    playVariant('slam', 2, (i) => cachedBuffer(`sfx:slam:${i}`, (sampleRate) => D.slam(sampleRate, i + 1)), {
      gain: 1,
      send: 0.3,
      pj: 0.06,
    });
    duck(0.5, 0.6);
  },
  /** Dodge roll: a cloth whoosh, then the body meeting the ground. */
  roll: () => {
    playVariant('roll', 4, (i) => whooshSample('cloth', i), { gain: 0.3, send: 0.05 });
    playVariant('rollLand', 6, (i) => footstepSample(footing.lastSurface, i), { gain: 0.35, rate: 0.7, delay: 0.32 });
  },
  fire: () =>
    playVariant('fire', 3, (i) => cachedBuffer(`sfx:fire:${i}`, (sampleRate) => D.fireWhoosh(sampleRate, i + 1)), {
      gain: 0.42,
      send: 0.2,
    }),
  boom: () => {
    playVariant('boom', 2, (i) => cachedBuffer(`sfx:boom:${i}`, (sampleRate) => D.boom(sampleRate, i + 1)), {
      gain: 1,
      send: 0.35,
      pj: 0.08,
    });
    duck(0.6, 0.8);
  },
  block: () => {
    playVariant('block', 3, (i) => impactSample('shield', i, false), { gain: 0.85, send: 0.15 });
  },
  parry: () => {
    playVariant('parry', 3, (i) => cachedBuffer(`sfx:ring:${i}`, (sampleRate) => D.ring(sampleRate, i + 1)), {
      gain: 0.6,
      send: 0.45,
      pj: 0.03,
    });
    playVariant('parryBody', 3, (i) => impactSample('shield', i, false), { gain: 0.5, rate: 1.2 });
    const voice = shortVoice(0.14, 0.7);
    if (voice) playNoise(voice, whiteNoiseLoop(), 'highpass', 5000, 9000, 0.25, 1, 0.7, 0.02, 0.005);
    duck(0.3, 0.4);
  },
  /** Charging a heavy attack: k 0..1. A rising, tightening hum. */
  charge: (chargeProgress: number) => {
    const voice = shortVoice(0.5, 0.2);
    if (!voice) return;
    const freq = 220 * Math.pow(2, chargeProgress * 1.5);
    playTone(voice, 'sine', freq, freq * 1.02, 0.16, 0.08 + chargeProgress * 0.08, 0, 0.02);
    playTone(voice, 'triangle', freq * 1.5, freq * 1.52, 0.14, 0.03 + chargeProgress * 0.05, 0.01, 0.02);
  },
  arrow: () => playVariant('arrow', 4, (i) => whooshSample('arrow', i), { gain: 0.5, send: 0.1, pj: 0.08 }),
  /** Someone falls: a dying groan and the body hitting the ground. Player death also wants music.stinger('death'). */
  death: () => {
    playVariant('death', 2, (i) => gruntSample('death', i), { gain: 0.35, send: 0.15, pj: 0.06 });
    playVariant('fall', 6, (i) => footstepSample('dirt', i), { gain: 0.35, rate: 0.55, delay: 0.5 });
  },
  /** Attack telegraph: gold = a bright "shing" (blockable); red = a harsher, lower warning (unblockable). */
  glint: (isUnblockable = false) => {
    const time = now();
    if (time - lastGlintTime < 0.06) return;
    lastGlintTime = time;
    if (!isUnblockable) {
      playVariant('glint', 3, (i) => cachedBuffer(`sfx:glint:${i}`, (sampleRate) => D.ring(sampleRate, i + 11, 2900)), {
        gain: 0.45,
        send: 0.35,
        pj: 0.04,
        duration: 0.6,
      });
      const voice = shortVoice(0.18, 0.2);
      if (voice) playNoise(voice, whiteNoiseLoop(), 'highpass', 3500, 9000, 0.14, 0.9, 0.8, 0, 0.03);
    } else {
      playVariant(
        'glintR',
        3,
        (i) => cachedBuffer(`sfx:glintR:${i}`, (sampleRate) => D.ring(sampleRate, i + 21, 830)),
        {
          gain: 0.5,
          send: 0.3,
          pj: 0.03,
          duration: 0.7,
        },
      );
      const voice = shortVoice(0.22, 0.2);
      if (voice) {
        // a tritone, beating against itself
        playTone(voice, 'sawtooth', 370, 360, 0.4, 0.12, 0, 0.01);
        playTone(voice, 'sawtooth', 523, 510, 0.4, 0.1, 0, 0.01);
        playNoise(voice, whiteNoiseLoop(), 'bandpass', 900, 2600, 0.2, 0.6, 1.5, 0, 0.02);
      }
    }
  },
  /** A corpse crumbling to embers and ash. */
  dissolve: () =>
    playVariant('ash', 3, (i) => cachedBuffer(`sfx:ash:${i}`, (sampleRate) => D.ash(sampleRate, i + 1)), {
      gain: 0.2,
      send: 0.2,
      pj: 0.08,
    }),
  /** An enemy notices you. Rate-limited so a pack noticing at once is one cue, not a chord of them. */
  alert: () => {
    const time = now();
    if (time - lastAlertTime < 1.5) return;
    lastAlertTime = time;
    const pitches = [
      [69, 74],
      [69, 75],
      [68, 73],
    ][pickVariant('alert', 3)];
    stingerNote('pizz', 0, pitches[0], 0.3, 0.2);
    stingerNote('pizz', 0.11, pitches[1], 0.34, 0.3);
    const voice = shortVoice(0.2, 0.15);
    if (voice) playNoise(voice, whiteNoiseLoop(), 'bandpass', 1800, 3200, 0.12, 0.5, 2, 0.11, 0.005);
  },
};
