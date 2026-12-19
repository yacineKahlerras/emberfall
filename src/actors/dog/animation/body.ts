// The body: bob, pitch and roll with the gait, lowered for poses, leaning into turns.
import { clamp, lerp } from '../../../core/math';
import { HIP_HEIGHT } from '../constants';
import type { Dog } from '../dog';

export function poseBody(dog: Dog, currentSpeed: number, isMoving: boolean, gallopWeight: number, trotWeight: number) {
  const pose = dog.poseBlend;
  // body: bob, pitch and roll with the gait; lowered for poses
  const step = Math.sin(dog.gaitPhase * Math.PI * 4);
  let bodyHeight =
    HIP_HEIGHT + (isMoving ? -Math.abs(step) * 0.025 * (1 - gallopWeight) : Math.sin(dog.animTime * 2.2) * 0.004);
  let pitch = isMoving ? Math.sin(dog.gaitPhase * Math.PI * 2) * 0.13 * gallopWeight + step * 0.02 * trotWeight : 0;
  if (!dog.isGrounded) pitch = clamp(-dog.verticalSpeed * 0.05, -0.35, 0.35);
  bodyHeight += gallopWeight * Math.max(0, Math.sin(dog.gaitPhase * Math.PI * 2 + 0.6)) * 0.08;
  bodyHeight = lerp(bodyHeight, HIP_HEIGHT - 0.1, pose.sit);
  pitch = lerp(pitch, -0.5, pose.sit);
  bodyHeight = lerp(bodyHeight, 0.2, pose.lie);
  pitch = lerp(pitch, 0, pose.lie);
  bodyHeight = lerp(bodyHeight, HIP_HEIGHT - 0.08, pose.bow);
  pitch = lerp(pitch, 0.32, pose.bow);
  if (dog.state === 'fight' && dog.backOffTime <= 0 && !isMoving) {
    bodyHeight -= 0.05;
    pitch += 0.12;
  } // crouched, ready to spring
  dog.body.position.y = bodyHeight;
  dog.body.rotation.x = pitch;
  dog.body.rotation.z = isMoving ? Math.sin(dog.gaitPhase * Math.PI * 2) * 0.04 * (1 - gallopWeight) : 0;
  // lean into turns
  dog.body.rotation.z += clamp(dog.turnRate * currentSpeed * -0.012, -0.2, 0.2);
  return { bodyHeight, pitch };
}
