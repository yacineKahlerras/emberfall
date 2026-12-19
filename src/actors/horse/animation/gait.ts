// Gait timing: blends walk, trot and gallop by speed, and sets stride length so planted hooves never slide.
import { clamp, lerp, smoothstep } from '../../../core/math';
import { heightAt } from '../../../world/layout';
import { WALK_SPEED } from '../constants';
import type { Horse } from '../horse';
import { ride } from '../ride-state';

/** This frame's gait: speed, how much the horse is moving, and the walk / trot / gallop blend. */
export interface GaitFrame {
  gaitSpeed: number;
  movingBlend: number;
  gallopWeight: number;
  trotWeight: number;
  walkWeight: number;
  dutyFactor: number;
  strideHalf: number;
}

export function advanceGait(horse: Horse, dt: number): GaitFrame {
  const gaitSpeed = Math.max(horse.groundSpeed, Math.abs(horse.turnRate) * 1.1);
  const movingBlend = clamp(gaitSpeed / 0.35, 0, 1);
  horse.animTime += dt;
  horse.isOnFlatFloor = Math.abs(heightAt(horse.position.x, horse.position.z) - horse.position.y) > 0.25; // on a floor or bridge

  // --- gait timing: stride length follows speed so planted hooves never slide ---
  const gallopWeight = smoothstep(10.2, 12.4, gaitSpeed);
  const trotWeight = smoothstep(4.0, 5.6, gaitSpeed) * (1 - gallopWeight);
  const walkWeight = 1 - trotWeight - gallopWeight;
  const dutyFactor = walkWeight * 0.62 + trotWeight * 0.36 + gallopWeight * 0.26;
  const maxStrideHalf = walkWeight * 0.46 + trotWeight * 0.58 + gallopWeight * 0.7;
  let stridePeriod =
    walkWeight * lerp(1.15, 0.8, clamp(gaitSpeed / WALK_SPEED, 0, 1)) + trotWeight * 0.5 + gallopWeight * 0.42;
  let strideHalf = (gaitSpeed * dutyFactor * stridePeriod) / 2;
  if (strideHalf > maxStrideHalf) {
    stridePeriod *= maxStrideHalf / strideHalf;
    strideHalf = maxStrideHalf;
  }
  if (gaitSpeed > 0.02) horse.gaitPhase = (horse.gaitPhase + dt / stridePeriod) % 1;
  if (ride.isRiding) ride.gallopBlend = gallopWeight;
  return { gaitSpeed, movingBlend, gallopWeight, trotWeight, walkWeight, dutyFactor, strideHalf };
}
