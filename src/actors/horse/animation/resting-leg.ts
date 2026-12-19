// Standing still: after a while one hind leg is cocked at rest, and now and then the weight shifts to the other.
import { damp, lerp } from '../../../core/math';
import type { Horse } from '../horse';

export function updateRestingLeg(horse: Horse, dt: number, gaitSpeed: number) {
  // idle: one hind leg cocked at rest after a while
  if (gaitSpeed >= 0.05 && horse.stillTime > 4) horse.restingLeg = horse.restingLeg === 3 ? 2 : 3; // next rest, the other hind
  horse.stillTime = gaitSpeed < 0.05 ? horse.stillTime + dt : 0;
  // shifting weight: after a long rest the cocked hind swaps over
  if (horse.stillTime > 22 && horse.restLegBlend > 0.95 && Math.random() < dt * 0.05) {
    horse.isSwappingRestLeg = true;
    horse.stillTime = 1.5;
  }
  if (horse.isSwappingRestLeg && horse.restLegBlend < 0.04) {
    horse.isSwappingRestLeg = false;
    horse.restingLeg = horse.restingLeg === 3 ? 2 : 3;
  }
  horse.restLegBlend = lerp(
    horse.restLegBlend,
    horse.stillTime > 4 && horse.grazeWanted < 0.3 && !horse.isSwappingRestLeg ? 1 : 0,
    damp(2, dt),
  );
}
