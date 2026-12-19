// Sounds of things in the world: breaking crates, barrels and pots, debris, cutting grass, doors, chests and
// campfire crackles.
import { combatSounds } from './combat';
import { playVariant, shortVoice, isRecent } from './kit';
import { cachedBuffer, playTone, duck, now } from '../engine';
import * as D from '../dsp';
import { splinterSample, potterySample, debrisSample, grassSample, fireCrackleSample, impactSample } from './samples';
import { audioState } from '../state';

let lastDebrisTime = -9,
  lastGrassCutTime = -9,
  grassCutFatigue = 0,
  lastDoorTime = -9;

export const worldSounds = {
  break: () => {
    combatSounds.impact('wood', true);
    playVariant('breakDeb', 2, (i) => cachedBuffer(`sfx:slam:${i}`, (sampleRate) => D.slam(sampleRate, i + 1)), {
      gain: 0.25,
      rate: 1.8,
    });
  },
  /** A crate (or a barrel) smashed: the crunch of the box, fibres splintering, planks or staves clattering down. */
  splinter: (barrel = false) => {
    playVariant(`spl:${barrel}`, 4, (i) => splinterSample(barrel, i), {
      gain: barrel ? 0.75 : 0.7,
      send: 0.14,
      pj: 0.06,
      gj: 0.1,
    });
    const voice = shortVoice(0.4, 0);
    if (voice) playTone(voice, 'sine', barrel ? 85 : 105, 42, 0.14, 0.6);
    duck(0.2, 0.25);
  },
  /** A clay pot shattering: a hollow knock, bright ceramic clinks and a scatter of shards. */
  shatter: () => {
    playVariant('pot', 4, potterySample, { gain: 0.55, send: 0.16, pj: 0.05, gj: 0.1 });
    const voice = shortVoice(0.25, 0);
    if (voice) playTone(voice, 'sine', 150, 75, 0.06, 0.5);
  },
  /** One piece of debris landing (clay: a potsherd). Meant to be rare and quiet; rate-limited. */
  debris: (clay = false) => {
    const time = now();
    if (isRecent(time, lastDebrisTime, 0.09)) return;
    lastDebrisTime = time;
    playVariant(`deb:${clay}`, 4, (i) => debrisSample(clay, i), {
      gain: clay ? 0.07 : 0.09,
      send: 0.04,
      pj: 0.12,
      gj: 0.3,
    });
  },
  /** A sword sweeping through standing grass. k 0..1: how much was cut. Tires off when it repeats swing after swing. */
  grassCut: (cutAmount = 1) => {
    const time = now(),
      sinceLast = time < lastGrassCutTime ? 9 : time - lastGrassCutTime;
    if (sinceLast < 0.08) return;
    grassCutFatigue = Math.max(0, grassCutFatigue - sinceLast * 0.5) + 0.25; // a long run of swings settles back to a whisper
    lastGrassCutTime = time;
    const tire = 1 - 0.45 * Math.min(1, Math.max(0, grassCutFatigue - 0.25));
    playVariant('grass', 4, grassSample, {
      gain: 0.085 * (0.55 + 0.45 * Math.min(1, cutAmount)) * tire,
      rate: 0.95,
      pj: 0.08,
      gj: 0.15,
      send: 0.04,
      filter: { type: 'lowpass', f: 5200 + Math.random() * 1500 },
    });
  },
  /** A campfire crackle: sap popping, a log settling (big: a log shifting, with a soft fwump). Meant for sfx3d at the fire. */
  crackle: (big = false) => {
    playVariant(`crackle:${big}`, big ? 3 : 4, (i) => fireCrackleSample(big, i), {
      gain: big ? 0.19 : 0.18,
      pj: 0.08,
      gj: 0.2,
      send: 0.12,
    });
  },
  /** Opening a chest: the lid creaks, the latch knocks, then the treasure jingle. */
  chest: () => {
    playVariant('lid', 3, (i) => cachedBuffer(`sfx:creak:${i}`, (sampleRate) => D.creak(sampleRate, i + 1, 0.55, 1)), {
      gain: 0.35,
      send: 0.15,
    });
    playVariant('latch', 3, (i) => impactSample('wood', i, false), { gain: 0.45, rate: 1.6 });
    setTimeout(() => audioState.musicDirector?.stinger('chest'), 280);
  },
  /**
   * A wooden door: the latch, the hinge creaking, the leaf knocking against its frame. open=false is the door
   * swinging shut behind you (a shorter creak, then a firmer thud). Rate-limited so a doorway dither is one sound.
   */
  door: (open = true) => {
    const time = now();
    if (isRecent(time, lastDoorTime, 1.2)) return;
    lastDoorTime = time;
    playVariant('latch', 3, (i) => impactSample('wood', i, false), { gain: 0.1, rate: 2.6, duration: 0.08, send: 0.1 });
    playVariant('door', 3, (i) => cachedBuffer(`sfx:door:${i}`, (sampleRate) => D.creak(sampleRate, i + 5, 0.9, 0.8)), {
      gain: 0.17,
      send: 0.22,
      rate: open ? 1 : 0.92,
      delay: 0.04,
      duration: open ? undefined : 0.58,
    });
    const thudDelay = open ? 0.07 : 0.6;
    playVariant('doorThud', 3, (i) => impactSample('wood', i, false), {
      gain: open ? 0.12 : 0.26,
      rate: 0.62,
      delay: thudDelay,
      send: 0.18,
    });
    if (!open) {
      const voice = shortVoice(0.22, 0);
      if (voice) playTone(voice, 'sine', 95, 45, 0.14, 0.6, thudDelay);
    }
  },
};
