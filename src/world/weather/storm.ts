// Thunderstorms: when to strike lightning, and routing its thunder to the audio module.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { weather } from './state';
import { lightning, strike, updateLightning } from './lightning';
import { randomBetween } from './helpers';

// ---------- lightning ----------
let secondsToNextStrike = 8;
export function stepStorm(dt: number, playerPos: THREE.Vector3, indoors: boolean) {
  if (weather.storm > 0.6 && !indoors) {
    secondsToNextStrike -= dt * weather.storm;
    if (secondsToNextStrike <= 0) {
      strike(playerPos);
      secondsToNextStrike = randomBetween(5, 16) * (Math.random() < 0.2 ? 0.25 : 1); // sometimes two in quick succession
    }
  }
  updateLightning(dt);
}
// thunder: the audio module's own sfx.thunder if it has one (distance m, loudness 0..1)
lightning.onThunder ??= (distance, loudness) => {
  const playThunder = (sfx as unknown as Record<string, unknown>).thunder;
  if (typeof playThunder === 'function')
    (playThunder as (distance: number, loudness: number) => void).call(sfx, distance, loudness);
};
