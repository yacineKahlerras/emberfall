// The neck and head: look at what matters, sniff the ground, stretch out at a gallop, tilt when curious.
import * as THREE from 'three';
import { angleDelta, clamp, damp, lerp } from '../../../core/math';
import type { Dog } from '../dog';

export function animateHead(
  dog: Dog,
  dt: number,
  lookTarget: THREE.Vector3 | null,
  isResting: boolean,
  distToPlayer: number,
  gallopWeight: number,
  pitch: number,
  yawn: number,
  scratch: number,
) {
  const pose = dog.poseBlend;
  // head: look at what matters, sniff the ground, stretch out at a gallop
  let headYaw = 0,
    headPitch = 0;
  if (lookTarget) {
    const toLook = lookTarget.clone().sub(dog.pos);
    headYaw = clamp(angleDelta(dog.yaw, Math.atan2(toLook.x, toLook.z)), -0.9, 0.9);
    const flatDist = Math.hypot(toLook.x, toLook.z);
    headPitch = clamp(-Math.atan2(toLook.y + 1.2 - 0.8, flatDist) * 0.6, -0.5, 0.3);
  }
  headPitch += dog.sniffAmount * (0.75 + Math.sin(dog.animTime * 14) * 0.08);
  headYaw += dog.sniffAmount * Math.sin(dog.animTime * 1.7) * 0.4;
  headPitch += gallopWeight * 0.35;
  headPitch -= pose.sit * 0.15;
  headPitch += pose.lie * 0.4;
  headPitch -= yawn * 0.35;
  headYaw += scratch * 0.35;
  dog.neck.rotation.x = lerp(dog.neck.rotation.x, -0.75 + headPitch * 0.6 - pitch, damp(6, dt));
  dog.neck.rotation.y = lerp(dog.neck.rotation.y, headYaw * 0.6, damp(5, dt));
  dog.head.rotation.x = lerp(dog.head.rotation.x, 0.75 + headPitch * 0.4, damp(6, dt));
  dog.head.rotation.y = lerp(dog.head.rotation.y, headYaw * 0.4, damp(5, dt));
  // curious head tilt when looking at the player up close
  dog.head.rotation.z = lerp(
    dog.head.rotation.z,
    scratch > 0 ? 0.45 : isResting && distToPlayer < 3 ? Math.sin(dog.animTime * 0.6) * 0.25 : 0,
    damp(scratch > 0 ? 8 : 3, dt),
  );
}
