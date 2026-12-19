// Animates the dog each frame, step by step: poses, legs, body, head, mouth, ears and tail.
import * as THREE from 'three';
import { angleDelta, damp, lerp } from '../../../core/math';
import type { Dog } from '../dog';
import { poseBody } from './body';
import { animateEars } from './ears';
import { animateHead } from './head';
import { animateLegs } from './legs';
import { animateMouth } from './mouth';
import { blendPoses } from './poses';
import { wagTail } from './tail';

export function animateDog(dog: Dog, dt: number, lookTarget: THREE.Vector3 | null, distToPlayer: number) {
  dog.distToPlayer = distToPlayer;
  const currentSpeed = dog.speed;
  const isMoving = currentSpeed > 0.15;
  const { isResting, yawn, scratch } = blendPoses(dog, dt, isMoving);
  const { gallopWeight, trotWeight } = animateLegs(dog, dt, currentSpeed, isMoving, scratch);
  const { bodyHeight, pitch } = poseBody(dog, currentSpeed, isMoving, gallopWeight, trotWeight);
  animateHead(dog, dt, lookTarget, isResting, distToPlayer, gallopWeight, pitch, yawn, scratch);
  animateMouth(dog, dt, currentSpeed, isResting, yawn);
  animateEars(dog, dt, bodyHeight, gallopWeight, yawn, scratch);
  wagTail(dog, isResting, distToPlayer, gallopWeight, scratch);

  dog.root.position.copy(dog.pos);
  const prevYaw = dog.root.rotation.y;
  dog.root.rotation.y = dog.yaw;
  dog.turnRate = lerp(dog.turnRate, angleDelta(prevYaw, dog.yaw) / Math.max(dt, 1e-4), damp(8, dt));
}
