// The legs: walk, trot and gallop gaits blended by speed, bent into the current pose, with pawfall sounds.
import * as THREE from 'three';
import { clamp, lerp } from '../../../core/math';
import { emitStep } from '../../humanoid';
import type { Dog } from '../dog';

const pawWorldPos = new THREE.Vector3();

export function animateLegs(dog: Dog, dt: number, currentSpeed: number, isMoving: boolean, scratch: number) {
  const pose = dog.poseBlend;
  // --- gait ---
  // stride frequency rises with speed; walk is 4-beat, trot pairs diagonals, gallop is a rotary bound
  const strideRate = isMoving ? 1.25 + currentSpeed * 0.32 : 0;
  dog.gaitPhase = (dog.gaitPhase + dt * strideRate) % 1;
  const gallopWeight = clamp((currentSpeed - 6) / 2, 0, 1);
  const trotWeight = clamp((currentSpeed - 2.2) / 1.5, 0, 1) * (1 - gallopWeight);
  const walkWeight = 1 - trotWeight - gallopWeight;
  // per leg phase offsets: [LF, RF, LH, RH]
  const phaseOffset = (i: number) => {
    const walkOffset = [0, 0.5, 0.75, 0.25][i];
    const trotOffset = [0, 0.5, 0.5, 0][i];
    const gallopOffset = [0.55, 0.65, 0, 0.1][i];
    return walkOffset * walkWeight + trotOffset * trotWeight + gallopOffset * gallopWeight;
  };
  const swingAmplitude = isMoving ? Math.min(0.95, 0.4 + currentSpeed * 0.07) : 0;
  for (let i = 0; i < 4; i++) {
    const leg = dog.legs[[0, 1, 2, 3][i]];
    const legPhase = (dog.gaitPhase + phaseOffset(i)) * Math.PI * 2;
    const swing = -Math.sin(legPhase) * swingAmplitude;
    const lift = Math.max(0, Math.cos(legPhase)) * (0.5 + currentSpeed * 0.07) * (isMoving ? 1 : 0);
    let upperAngle = swing,
      lowerAngle = leg.isFront ? lift * 1.4 : lift * 0.9;
    if (!leg.isFront) {
      upperAngle += 0.1;
      lowerAngle += -0.15;
    }
    // poses
    if (leg.isFront) {
      upperAngle = lerp(upperAngle, 0.45, pose.sit);
      upperAngle = lerp(upperAngle, -1.45, pose.lie);
      upperAngle = lerp(upperAngle, -1.15, pose.bow);
      lowerAngle = lerp(lowerAngle, 0.2, pose.bow);
    } else {
      upperAngle = lerp(upperAngle, -1.25, pose.sit);
      lowerAngle = lerp(lowerAngle, 2.1, pose.sit);
      upperAngle = lerp(upperAngle, -1.3, pose.lie);
      lowerAngle = lerp(lowerAngle, 2.3, pose.lie);
      upperAngle = lerp(upperAngle, 0.35, pose.bow);
    }
    // the right hind leg comes up to scratch behind the ear
    if (scratch > 0 && !leg.isFront && leg.side > 0) {
      const kick = Math.sin(dog.animTime * 22) * 0.25;
      upperAngle = lerp(upperAngle, -0.6 + kick, scratch);
      lowerAngle = lerp(lowerAngle, 1.2 - kick, scratch);
    }
    leg.upper.rotation.x = upperAngle;
    leg.lower.rotation.x = lowerAngle;
    leg.paw.rotation.x = -lowerAngle * 0.5 - upperAngle * 0.3;
    leg.upper.rotation.z =
      pose.lie * (leg.isFront ? 0 : leg.side * 0.35) +
      (scratch > 0 && !leg.isFront && leg.side > 0 ? scratch * 0.5 : 0);
    // pawfalls (only near the player)
    const isDown = !isMoving || Math.cos(legPhase) <= 0;
    if (isDown && !dog.isPawDown[i] && dog.isGrounded && dog.distToPlayer < 20) {
      leg.paw.getWorldPosition(pawWorldPos);
      pawWorldPos.y = Math.min(pawWorldPos.y, dog.pos.y + 0.04);
      emitStep(pawWorldPos, clamp(0.12 + currentSpeed * 0.04, 0.12, 0.5), 'dog');
    }
    dog.isPawDown[i] = isDown;
  }
  return { gallopWeight, trotWeight };
}
