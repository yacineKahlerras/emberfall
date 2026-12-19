// An animal's animation: legs, bob, pecking and grazing, wings, sitting up, and its tail.
import * as THREE from 'three';
import { damp } from '../../core/math';
import type { Critter } from './critter';

/** Four-legged gait: diagonal pairs swing together. */
const FOUR_LEG_PHASES = [0, Math.PI, Math.PI, 0];
const UP = new THREE.Vector3(0, 1, 0),
  bodyRotation = new THREE.Quaternion(); // scratch: Rapier reads it, does not keep it

export function animateCritter(critter: Critter, dt: number, speed: number, dist: number) {
  // --- animation ---
  critter.gaitPhase += dt * (speed > 0 ? 4 + speed * 2.2 : 0);
  const swingAmplitude = speed > 0 ? Math.min(0.9, 0.35 + speed * 0.08) : 0;
  critter.legs.forEach((leg, i) => {
    const phaseOffset = critter.legs.length === 2 ? i * Math.PI : FOUR_LEG_PHASES[i];
    leg.rotation.x = Math.sin(critter.gaitPhase + phaseOffset) * swingAmplitude;
  });
  const bob = speed > 0 ? Math.abs(Math.sin(critter.gaitPhase)) * 0.04 * (speed > 3 ? 2 : 1) : 0;
  critter.body.position.y = bob;
  if (critter.kind === 'chicken') {
    // peck peck
    const peckAngle = critter.grazeAmount > 0.5 ? Math.max(0, Math.sin(critter.animTime * 9)) * 0.7 : 0;
    critter.head.rotation.x = peckAngle + (speed > 0 ? Math.sin(critter.gaitPhase * 2) * 0.15 : 0);
    critter.body.rotation.z = speed > 3 ? Math.sin(critter.animTime * 30) * 0.1 : 0;
  } else {
    critter.head.rotation.x = critter.grazeAmount * 0.9 + Math.sin(critter.animTime * 1.3) * 0.05;
  }
  if (critter.wings.length) {
    const isFlying = critter.flightAmount > 0.02;
    for (const [i, wing] of critter.wings.entries()) {
      wing.visible = isFlying;
      wing.rotation.z = (i ? -1 : 1) * Math.sin(critter.animTime * 28) * 0.9;
    }
    for (const leg of critter.legs) leg.visible = !isFlying;
  }
  if (critter.kind === 'cat' && speed === 0 && critter.waitTime > 0) critter.body.rotation.x = 0; // sitting still
  if (critter.kind === 'squirrel') {
    // freeze and sit up on the haunches to look around, nibble between dashes
    const sitUpAmount = speed === 0 && critter.grazeAmount < 0.5 ? 1 : 0;
    critter.body.rotation.x += (-0.95 * sitUpAmount - critter.body.rotation.x) * damp(10, dt);
    critter.head.rotation.y = sitUpAmount
      ? Math.sin(critter.animTime * 2.3) * 0.7 * (Math.sin(critter.animTime * 0.9) > 0 ? 1 : 0)
      : 0;
  }
  if (critter.tail) {
    if (critter.kind === 'dog') critter.tail.rotation.z = Math.sin(critter.animTime * (dist < 6 ? 18 : 6)) * 0.6;
    else if (critter.kind === 'cat') critter.tail.rotation.z = Math.sin(critter.animTime * 1.7) * 0.5;
    else if (critter.kind === 'squirrel') {
      critter.tail.rotation.z = Math.sin(critter.animTime * 3) * 0.12;
      critter.tail.rotation.x = Math.sin(critter.animTime * 7) * 0.08;
    } else if (critter.kind === 'fox') {
      critter.tail.rotation.z = Math.sin(critter.animTime * 2.2) * 0.3;
      critter.tail.rotation.x = speed > 3 ? 0.6 : 0;
    } else critter.tail.rotation.z = Math.sin(critter.animTime * (critter.kind === 'horse' ? 3 : 2)) * 0.25;
  }
  critter.root.position.copy(critter.pos);
  critter.root.rotation.y = critter.yaw;
  if (critter.rigidBody) {
    critter.rigidBody.setNextKinematicTranslation({
      x: critter.pos.x,
      y: critter.pos.y + critter.bodyHalfHeight,
      z: critter.pos.z,
    });
    critter.rigidBody.setNextKinematicRotation(bodyRotation.setFromAxisAngle(UP, critter.yaw));
  }
}
