// The barrel's height, pitch and roll from the front and hind leg heights. Returns how far it pitches up.
import { clamp, damp, lerp } from '../../../core/math';
import type { Horse } from '../horse';
import { GaitFrame } from './gait';

export function poseBody(horse: Horse, dt: number, gait: GaitFrame, frontTarget: number, hindTarget: number) {
  const { gaitSpeed, movingBlend, walkWeight } = gait;
  const body = horse.body;
  horse.frontHeight = lerp(horse.frontHeight, frontTarget, damp(18, dt));
  horse.hindHeight = lerp(horse.hindHeight, hindTarget, damp(18, dt));
  const breathe = Math.sin(horse.animTime * 1.7) * 0.005 * (1 - movingBlend);
  const bodyPitchUp = Math.atan2(horse.frontHeight - 0.22 - (horse.hindHeight - 0.14), 1.08);
  body.position.set(0, (horse.frontHeight - 0.22 + horse.hindHeight - 0.14) / 2 + breathe, 0);
  body.rotation.x = -bodyPitchUp;
  const turnLean = clamp(-horse.turnRate * gaitSpeed * 0.012, -0.16, 0.16);
  body.rotation.z =
    turnLean +
    walkWeight * movingBlend * 0.022 * Math.sin(horse.gaitPhase * Math.PI * 2) -
    horse.restLegBlend * 0.025 * (horse.restingLeg === 3 ? 1 : -1);
  body.updateMatrix();
  return bodyPitchUp;
}
