// Movement sounds of the player: wading, swimming, plunging into water, mantling and grabbing ledges, jumping
// and landing.
import { playVariant, shortVoice } from './kit';
import { playTone, duck, playNoise } from '../engine';
import type { Surface } from '../../surface';
import { footing } from './footing';
import {
  wadeSample,
  footstepSample,
  swimStrokeSample,
  plungeSample,
  whooshSample,
  ledgeGrabSample,
  effortSample,
  whiteNoiseLoop,
} from './samples';

export const movementSounds = {
  /** One stride through water. depth in metres (0..~1.4); weight as for footsteps. */
  wade: (depth = 0.3, weight = 0.6) => {
    const depthAmount = Math.min(1, Math.max(0, depth / 0.8)),
      weightClamped = Math.max(0.1, Math.min(1.5, weight));
    playVariant('wade', 6, wadeSample, {
      gain: (0.085 + 0.08 * depthAmount) * (0.45 + 0.55 * weightClamped),
      rate: (1.12 - 0.25 * depthAmount) * (weightClamped > 1.2 ? 0.82 : 1),
      pj: 0.07,
      gj: 0.15,
      send: 0.06,
      filter: { type: 'lowpass', f: 5500 - 2600 * depthAmount },
    });
    // ankle deep: still some of the foot meeting the bottom
    if (depthAmount < 0.4)
      playVariant('step:water', 6, (i) => footstepSample('water', i), {
        gain: 0.14 * (0.45 + 0.55 * Math.min(weightClamped, 1.2)) * (1 - depthAmount * 2.2),
        pj: 0.06,
      });
  },
  /**
   * One swimming stroke. kick=false: the arms' pull, a soft draw of water; kick=true: the lighter swish of the legs.
   * k 0..1: effort (idle treading ~0.3, swimming ~0.75, fast 1).
   */
  swimStroke: (kick = false, effort = 0.75) => {
    const effortLevel = 0.55 + 0.45 * Math.min(1, Math.max(0, effort));
    playVariant(`stroke:${kick}`, 4, (i) => swimStrokeSample(kick, i), {
      gain: (kick ? 0.08 : 0.105) * effortLevel,
      rate: (kick ? 1.05 : 0.97) * (1.06 - 0.1 * effortLevel),
      pj: 0.06,
      gj: 0.15,
      send: 0.05,
      filter: { type: 'lowpass', f: 3200 + 3000 * effortLevel },
    });
  },
  /** Falling or jumping into deep water. k 0..1: impact speed (0 = slipping in, 1 = a long drop). */
  plunge: (impactSpeed = 0.5) => {
    const impact = Math.min(1, Math.max(0, impactSpeed));
    playVariant('plunge', 3, plungeSample, {
      gain: 0.15 + 0.21 * impact,
      rate: 1.12 - 0.22 * impact,
      pj: 0.04,
      gj: 0.08,
      send: 0.08 + 0.06 * impact,
      filter: { type: 'lowpass', f: 3800 + 5000 * impact },
    });
    if (impact > 0.45) {
      const voice = shortVoice(0.3 * impact, 0);
      if (voice) playTone(voice, 'sine', 95, 42, 0.2, 0.6);
    }
    if (impact > 0.6) duck(0.2 * impact, 0.4);
  },
  /** Setting off up a ledge: a short rustle of cloth and kit (pair with ledgeGrab when the hands land). */
  mantle: () => playVariant('mantle', 4, (i) => whooshSample('cloth', i), { gain: 0.14, rate: 1.25, send: 0.03 }),
  /** Hands landing on a ledge: a slap and a scrape on the edge (stone, or planks for 'wood'), and a short effort breath as he hauls up. */
  ledgeGrab: (surface?: Surface) => {
    const stone = surface !== 'wood';
    playVariant(`ledge:${stone}`, 4, (i) => ledgeGrabSample(stone, i), {
      gain: 0.24,
      pj: 0.05,
      gj: 0.12,
      send: stone ? 0.08 : 0.05,
    });
    playVariant('effort', 3, effortSample, {
      category: 'voice',
      gain: 0.11,
      delay: 0.05,
      pj: 0.04,
      gj: 0.12,
      send: 0.03,
      filter: { type: 'lowpass', f: 3800 },
    });
  },
  // ----- movement -----
  jump: () => {
    playVariant('jump', 4, (i) => whooshSample('cloth', i), { gain: 0.18, rate: 1.4 });
    const voice = shortVoice(0.12, 0);
    if (voice) playNoise(voice, whiteNoiseLoop(), 'bandpass', 1100, 700, 0.12, 0.5, 1.2, 0, 0.01); // a little exhale
  },
  /** Landing from a jump or fall. weight 0..1+ (fall speed). */
  land: (weight = 0.6, surface?: Surface) => {
    const s = surface ?? footing.lastSurface;
    const weightClamped = Math.min(1.5, weight);
    playVariant(`land:${s}`, 6, (i) => footstepSample(s, i), {
      gain: 0.35 + 0.35 * weightClamped,
      rate: 0.85 - 0.15 * weightClamped,
    });
    playVariant(`land2:${s}`, 6, (i) => footstepSample(s, i), {
      gain: 0.25 + 0.25 * weightClamped,
      rate: 0.9,
      delay: 0.03,
    });
    if (weightClamped > 0.8) {
      const voice = shortVoice(0.4 * weightClamped, 0);
      if (voice) playTone(voice, 'sine', 110, 45, 0.15, 0.6);
    }
  },
};
