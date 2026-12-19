// Weapon racks holding spears and axes, with a shield leaning against them.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, localToWorld } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD_DARK, WOOD_LIGHT, groundHeight, propBox } from '../props';
import { WEAPON_RACK_SPOTS } from './layout';
import { campPoint, yawToFire, GATE_ANGLE } from './camp-frame';

function weaponRack(x: number, z: number, rot: number) {
  const y = groundHeight(x, z);
  const toWorld = localToWorld(x, z, rot);
  for (const side of [-1, 1]) {
    const [px, pz] = toWorld(side * 1.1, 0);
    batch.box(0.12, 1.7, 0.12, WOOD_DARK, px, y + 0.85, pz, rot);
  }
  batch.box(2.4, 0.1, 0.14, WOOD_DARK, x, y + 1.45, z, rot);
  batch.box(2.4, 0.1, 0.3, WOOD_DARK, x, y + 0.35, z, rot);
  for (let i = 0; i < 5; i++) {
    const lx = -0.85 + i * 0.42;
    const [px, pz] = toWorld(lx, 0.06);
    const tilt = range(-0.12, 0.12);
    if (i % 2 === 0) {
      // spear
      batch.add(new THREE.CylinderGeometry(0.025, 0.03, 2.2, 5), WOOD_LIGHT, { x: px, y: y + 1.2, z: pz }, [
        0,
        rot,
        tilt,
      ]);
      batch.add(
        new THREE.ConeGeometry(0.06, 0.3, 4),
        0xb0b8c0,
        { x: px - Math.cos(rot) * tilt * 1.15, y: y + 2.42, z: pz + Math.sin(rot) * tilt * 1.15 },
        [0, rot, tilt],
      );
    } else {
      // axe
      batch.add(new THREE.CylinderGeometry(0.03, 0.035, 1.2, 5), WOOD_LIGHT, { x: px, y: y + 0.95, z: pz }, [
        0,
        rot,
        tilt,
      ]);
      const [axeHeadX, axeHeadZ] = toWorld(lx + 0.12, 0.06);
      batch.box(0.22, 0.26, 0.04, 0x9aa0a8, axeHeadX, y + 1.42, axeHeadZ, rot);
    }
  }
  // a shield leaning on the rack
  const [shieldX, shieldZ] = toWorld(1.35, 0.25);
  batch.add(
    new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12).rotateX(Math.PI / 2),
    0x7a2a22,
    { x: shieldX, y: y + 0.45, z: shieldZ },
    [-0.25, rot, 0],
  );
  batch.add(
    new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8).rotateX(Math.PI / 2),
    0x8a8a90,
    { x: shieldX, y: y + 0.45, z: shieldZ },
    [-0.25, rot, 0],
  );
  propBox(x, y + 0.85, z, 1.2, 0.85, 0.2, rot);
  reserve(x, z, 1.4);
}

export function placeWeaponRacks() {
  for (const [angleOffset, distance] of WEAPON_RACK_SPOTS) {
    const [rackX, rackZ] = campPoint(GATE_ANGLE + angleOffset, distance);
    weaponRack(rackX, rackZ, yawToFire(rackX, rackZ));
  }
}
