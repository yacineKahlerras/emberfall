/** The weeping angel on the crossing of Hollow Rest's paths: a hooded stone mourner with folded wings. */

import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { staticBox } from '../../../core/physics';
import { reserve } from '../../nature';
import { beamGeometry, fenStone, groundY, yawQuaternion } from '../common';

const STATUE_STONE = 0x9d998f,
  PLINTH_STONE = 0x85827a;

function wingGeometry() {
  const outline = new THREE.Shape();
  outline.moveTo(0, 0);
  outline.lineTo(0.1, 0.9);
  outline.quadraticCurveTo(0.3, 1.5, 0.78, 1.62);
  outline.quadraticCurveTo(0.62, 1.0, 0.56, 0.25);
  outline.lineTo(0.48, -0.42);
  outline.lineTo(0.39, -0.12);
  outline.lineTo(0.3, -0.55);
  outline.lineTo(0.2, -0.2);
  outline.lineTo(0.1, -0.5);
  outline.lineTo(0.03, -0.15);
  outline.closePath();
  return new THREE.ExtrudeGeometry(outline, { depth: 0.06, bevelEnabled: false, curveSegments: 6 }).translate(
    0,
    0,
    -0.03,
  );
}

export function buildAngel(centerX: number, centerZ: number, rotation: number) {
  const ground = groundY(centerX, centerZ);
  fenStone.box(1.95, 0.3, 1.95, PLINTH_STONE, centerX, ground + 0.12, centerZ, rotation);
  fenStone.box(1.25, 1.15, 1.25, PLINTH_STONE, centerX, ground + 0.85, centerZ, rotation);
  fenStone.box(1.5, 0.18, 1.5, PLINTH_STONE, centerX, ground + 1.5, centerZ, rotation);
  staticBox(centerX, ground + 1.6, centerZ, 0.7, 1.6, 0.7, yawQuaternion(rotation));
  const top = ground + 1.59;
  const toWorld = localToWorld(centerX, centerZ, rotation);
  /** A point in the statue's frame: local (x, z), `y` above the top of the plinth. */
  const at = (localX: number, y: number, localZ: number) => {
    const [x, z] = toWorld(localX, localZ);
    return { x, y: top + y, z };
  };
  // robe, torso and bowed, hooded head
  fenStone.add(new THREE.CylinderGeometry(0.2, 0.44, 1.45, 10), STATUE_STONE, at(0, 0.72, 0));
  fenStone.add(new THREE.CylinderGeometry(0.16, 0.21, 0.55, 10), STATUE_STONE, at(0, 1.7, -0.02), [0.12, rotation, 0]);
  fenStone.add(new THREE.SphereGeometry(0.15, 10, 8), STATUE_STONE, at(0, 2.05, 0.08));
  fenStone.add(
    new THREE.SphereGeometry(0.19, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    STATUE_STONE,
    at(0, 2.08, 0.04),
    [0.5, rotation, 0],
  );
  // hands raised to the face in grief
  for (const side of [-1, 1]) {
    const shoulder = at(side * 0.2, 1.85, 0),
      hand = at(side * 0.05, 1.98, 0.2);
    const arm = beamGeometry(
      new THREE.Vector3(shoulder.x, shoulder.y, shoulder.z),
      new THREE.Vector3(hand.x, hand.y, hand.z),
      0.1,
      0.1,
    );
    fenStone.add(arm.geometry, STATUE_STONE, arm.position, arm.rotation);
  }
  // folded wings
  const wing = wingGeometry();
  for (const side of [-1, 1]) {
    const sideWing = wing.clone();
    if (side < 0) sideWing.rotateY(Math.PI);
    sideWing.rotateY(side * 0.55).scale(1.05, 1.05, 1.05);
    fenStone.add(sideWing, STATUE_STONE, at(side * 0.1, 1.3, -0.16), [0, rotation, 0]);
  }
  reserve(centerX, centerZ, 2);
}
