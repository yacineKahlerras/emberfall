// What the dead garrison left: braziers of ghostly green fire, scattered bones, a shield and sword, a ghost-light.
import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { range, rng } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD_DARK, BONE, groundHeight, brazier, greenFlame } from '../props';
import type { RuinsSite } from './site';

export function placeGhostBraziers(site: RuinsSite) {
  const { outerRadius, doorAngle, ringPoint } = site;
  for (const side of [-1, 1]) {
    const [brazierX, brazierZ] = ringPoint(doorAngle + side * 0.42, outerRadius + 2.4);
    const coalsY = brazier(brazierX, brazierZ, 1.15);
    greenFlame(brazierX, coalsY, brazierZ, side === 1, 1.15);
    reserve(brazierX, brazierZ, 0.8);
  }
}

export function scatterBones(site: RuinsSite) {
  const { outerRadius, doorAngle, angleBetween, ringPoint } = site;
  // bones and a broken shield: the garrison that did not leave
  for (let i = 0; i < 9; i++) {
    const angle = rng() * Math.PI * 2,
      radius = range(outerRadius + 1.5, 14);
    const [boneX, boneZ] = ringPoint(angle, radius);
    if (angleBetween(angle, doorAngle) < 0.3) continue;
    const boneGroundY = groundHeight(boneX, boneZ);
    if (i % 3 === 0) {
      batch.add(
        new THREE.IcosahedronGeometry(0.15, 1),
        BONE,
        { x: boneX, y: boneGroundY + 0.12, z: boneZ },
        [0, rng() * 6, 0],
        {
          x: 1,
          y: 0.9,
          z: 1.15,
        },
      );
    }
    batch.add(
      new THREE.CylinderGeometry(0.035, 0.035, 0.5, 5).rotateZ(Math.PI / 2),
      BONE,
      { x: boneX + 0.25, y: boneGroundY + 0.04, z: boneZ },
      [0, rng() * 6, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.03, 0.03, 0.4, 5).rotateZ(Math.PI / 2),
      BONE,
      { x: boneX - 0.1, y: boneGroundY + 0.04, z: boneZ + 0.2 },
      [0, rng() * 6, 0],
    );
  }
}

export function dropShieldAndSword(site: RuinsSite) {
  const { outerRadius, doorAngle, ringPoint } = site;
  const [shieldX, shieldZ] = ringPoint(doorAngle - 0.9, outerRadius + 3);
  batch.add(
    new THREE.CylinderGeometry(0.45, 0.45, 0.06, 10),
    0x4a5a6a,
    { x: shieldX, y: groundHeight(shieldX, shieldZ) + 0.12, z: shieldZ },
    [0.25, 0.7, 0],
  );
  batch.add(
    new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8),
    0x8a8a90,
    { x: shieldX, y: groundHeight(shieldX, shieldZ) + 0.16, z: shieldZ },
    [0.25, 0.7, 0],
  );
  const [swordX, swordZ] = ringPoint(doorAngle - 1.05, outerRadius + 3.6);
  batch.add(
    new THREE.BoxGeometry(0.06, 0.02, 1.0),
    0x9aa0a8,
    { x: swordX, y: groundHeight(swordX, swordZ) + 0.04, z: swordZ },
    [0, 0.9, 0],
  );
  batch.add(
    new THREE.BoxGeometry(0.3, 0.05, 0.06),
    WOOD_DARK,
    { x: swordX, y: groundHeight(swordX, swordZ) + 0.05, z: swordZ },
    [0, 0.9, 0],
  );
}

export function placeGhostLight(site: RuinsSite) {
  const { innerRadius, floorY, doorAngle, ringPoint } = site;
  const [lightX, lightZ] = ringPoint(doorAngle, innerRadius - 0.5);
  batch.box(0.12, 0.12, 0.12, hdrColor(0x7affb0, 1.6), lightX, floorY + 2.6, lightZ, 0, true);
}
