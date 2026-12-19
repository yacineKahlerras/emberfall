// Two-bone IK that bends each leg to reach its fetlock target.
import * as THREE from 'three';
import { clamp } from '../../../core/math';
import type { Horse } from '../horse';
import { tempVector } from '../scratch';
import { Foot } from './footfalls';

const bodyInverseMatrix = new THREE.Matrix4();

export function solveLegIk(horse: Horse, feet: Foot[]) {
  const body = horse.body;
  bodyInverseMatrix.copy(body.matrix).invert();

  // --- legs: two-bone IK to the fetlock in the body frame; knees fold forward, hocks back ---
  const bodyPitch = body.rotation.x;
  for (let i = 0; i < 4; i++) {
    const leg = horse.legs[i],
      foot = feet[i];
    tempVector.set(leg.pivot.position.x, foot.y, foot.z).applyMatrix4(bodyInverseMatrix);
    const targetZ = tempVector.z - leg.pivot.position.z,
      targetY = tempVector.y - leg.pivot.position.y;
    const reach = clamp(Math.hypot(targetZ, targetY), 0.1, leg.upperLength + leg.lowerLength - 1e-4);
    const aimAngle = Math.atan2(targetZ, -targetY);
    const bend = Math.acos(
      clamp(
        (leg.upperLength * leg.upperLength + reach * reach - leg.lowerLength * leg.lowerLength) /
          (2 * leg.upperLength * reach),
        -1,
        1,
      ),
    );
    const upperAngle = aimAngle + (leg.isFront ? bend : -bend);
    const jointZ = Math.sin(upperAngle) * leg.upperLength,
      jointY = -Math.cos(upperAngle) * leg.upperLength;
    const lowerAngle = Math.atan2(targetZ - jointZ, -(targetY - jointY));
    leg.pivot.rotation.x = -upperAngle;
    leg.lower.rotation.x = -(lowerAngle - upperAngle);
    leg.pastern.rotation.x = -(foot.pasternAngle + bodyPitch - lowerAngle);
  }
}
