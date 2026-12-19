// Where each hoof goes this frame (stance or swing), and how high the body may sit above the planted hooves.
import { lerp, smoothstep } from '../../../core/math';
import { FETLOCK_HEIGHT, GAIT_PHASE_OFFSETS, PASTERN_PLANTED_ANGLE } from '../constants';
import type { Horse } from '../horse';
import { GaitFrame } from './gait';
import { hoofFall } from './hoofbeats';

/** Where a hoof goes this frame, in the root frame: the fetlock target (z, y) and the pastern angle. */
export interface Foot {
  z: number;
  y: number;
  pasternAngle: number;
}

export function planFootfalls(horse: Horse, gait: GaitFrame) {
  const { gaitSpeed, movingBlend, gallopWeight, trotWeight, walkWeight, dutyFactor, strideHalf } = gait;
  const liftHeights = [
    walkWeight * 0.13 + trotWeight * 0.28 + gallopWeight * 0.34,
    walkWeight * 0.1 + trotWeight * 0.21 + gallopWeight * 0.27,
  ];
  const feet: Foot[] = [];
  let frontTarget = Infinity,
    hindTarget = Infinity,
    frontGround = 0,
    hindGround = 0;
  for (let i = 0; i < 4; i++) {
    const leg = horse.legs[i];
    const phaseOffset =
      GAIT_PHASE_OFFSETS.walk[i] * walkWeight +
      GAIT_PHASE_OFFSETS.trot[i] * trotWeight +
      GAIT_PHASE_OFFSETS.gallop[i] * gallopWeight;
    const legPhase = (((horse.gaitPhase + phaseOffset) % 1) + 1) % 1;
    let strideZ: number, liftY: number, pasternAngle: number, isPlanted: boolean;
    if (legPhase < dutyFactor) {
      const stanceProgress = legPhase / dutyFactor;
      strideZ = strideHalf * (1 - 2 * stanceProgress);
      liftY = 0;
      pasternAngle = PASTERN_PLANTED_ANGLE - smoothstep(0.7, 1, stanceProgress) * 0.75 * movingBlend; // heel peels off at the end of the stride
      isPlanted = true;
    } else {
      const swingProgress = (legPhase - dutyFactor) / (1 - dutyFactor);
      strideZ = -strideHalf + 2 * strideHalf * (swingProgress * swingProgress * (3 - 2 * swingProgress));
      // fronts fold sharply right after lift-off; hinds swing through flatter
      liftY =
        liftHeights[leg.isFront ? 0 : 1] *
        Math.sin(Math.PI * Math.pow(swingProgress, leg.isFront ? 0.6 : 0.8)) *
        movingBlend;
      pasternAngle = lerp(
        PASTERN_PLANTED_ANGLE,
        lerp(leg.isFront ? -1.15 : -0.75, PASTERN_PLANTED_ANGLE, smoothstep(0.45, 0.95, swingProgress)),
        movingBlend,
      );
      isPlanted = movingBlend < 0.5;
    }
    // resting hind: toe tipped on the ground, hock slack
    if (i === horse.restingLeg && horse.restLegBlend > 0.01) {
      liftY += 0.07 * horse.restLegBlend;
      strideZ += 0.07 * horse.restLegBlend;
      pasternAngle = lerp(pasternAngle, -0.35, horse.restLegBlend);
      if (horse.restLegBlend > 0.5) isPlanted = false;
    }
    const footZ = leg.neutralHoofZ + strideZ;
    const groundY = horse.groundOffsetAt(leg.pivot.position.x, footZ);
    feet.push({ z: footZ, y: groundY + FETLOCK_HEIGHT + liftY, pasternAngle: pasternAngle });
    if (!leg.isPlanted && isPlanted && movingBlend > 0.5) hoofFall(horse, leg, footZ, groundY, gaitSpeed);
    leg.isPlanted = isPlanted;
    if (isPlanted) {
      const offsetZ = footZ - leg.pivot.position.z;
      const allowedHeight =
        groundY + FETLOCK_HEIGHT + Math.sqrt(Math.max(0, (leg.upperLength + leg.lowerLength) ** 2 - offsetZ * offsetZ));
      if (leg.isFront) frontTarget = Math.min(frontTarget, allowedHeight);
      else hindTarget = Math.min(hindTarget, allowedHeight);
    }
    if (leg.isFront) frontGround += groundY / 2;
    else hindGround += groundY / 2;
  }
  // a pair with no hoof down floats at its rest height (lifted a touch in the gallop's suspension)
  if (frontTarget === Infinity)
    frontTarget = frontGround + FETLOCK_HEIGHT + 1.22 + gallopWeight * 0.04 + trotWeight * 0.03;
  if (hindTarget === Infinity)
    hindTarget = hindGround + FETLOCK_HEIGHT + 1.15 + gallopWeight * 0.04 + trotWeight * 0.03;
  frontTarget = Math.min(frontTarget, frontGround + FETLOCK_HEIGHT + 1.225);
  hindTarget = Math.min(hindTarget, hindGround + FETLOCK_HEIGHT + 1.155);
  return { feet, frontTarget, hindTarget };
}
