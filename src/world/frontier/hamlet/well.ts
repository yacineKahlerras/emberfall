// The village well: a stone ring under a little roof, with a winch, a bucket and a water trough.
import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { batch, stoneBatch } from '../../../core/batch';
import { staticCylinder } from '../../../core/physics';
import { reserve } from '../../nature';
import { WOOD_COLOR, WOOD_DARK, STONE, IRON_COLOR, ROPE, groundHeight, vec3, cylinderBetween, propBox } from '../props';
import { yardPoint, yawToYard } from './frame';

function well(x: number, z: number, rot: number) {
  const y = groundHeight(x, z);
  stoneBatch.cyl(1.15, 1.25, 0.95, 14, STONE, x, y + 0.45, z);
  batch.add(new THREE.TorusGeometry(1.15, 0.12, 5, 14).rotateX(Math.PI / 2), 0x9a9184, { x, y: y + 0.95, z });
  batch.cyl(0.95, 0.95, 0.04, 14, 0x1e3440, x, y + 0.7, z);
  staticCylinder(x, y + 0.5, z, 0.5, 1.28);
  const toWorld = localToWorld(x, z, rot);
  for (const side of [-1, 1]) {
    const [px, pz] = toWorld(side * 1.05, 0);
    batch.box(0.18, 2.5, 0.18, WOOD_COLOR, px, y + 1.75, pz, rot);
  }
  const [roofX, roofZ] = toWorld(0, 0);
  batch.roof(2.9, 2.0, 0.9, 0x8f3c2a, roofX, y + 2.95, roofZ, rot);
  batch.add(
    new THREE.CylinderGeometry(0.12, 0.12, 2.0, 8).rotateZ(Math.PI / 2),
    WOOD_DARK,
    { x: roofX, y: y + 2.2, z: roofZ },
    [0, rot, 0],
  );
  batch.add(
    new THREE.CylinderGeometry(0.15, 0.15, 0.5, 8).rotateZ(Math.PI / 2),
    ROPE,
    { x: roofX, y: y + 2.2, z: roofZ },
    [0, rot, 0],
  );
  cylinderBetween(vec3(roofX, y + 2.15, roofZ), vec3(roofX, y + 1.5, roofZ), 0.015, ROPE, 3);
  batch.cyl(0.18, 0.15, 0.3, 8, 0x6e4a2e, roofX, y + 1.35, roofZ);
  // crank handle
  const [crankX, crankZ] = toWorld(1.25, 0);
  batch.box(0.06, 0.4, 0.06, IRON_COLOR, crankX, y + 2.05, crankZ, rot);
  // a bucket and a water trough beside it
  const [bucketX, bucketZ] = toWorld(-1.3, 0.9);
  batch.cyl(0.2, 0.16, 0.32, 8, 0x6e4a2e, bucketX, y + 0.16, bucketZ);
  batch.cyl(0.21, 0.21, 0.04, 8, IRON_COLOR, bucketX, y + 0.22, bucketZ);
  const [troughX, troughZ] = toWorld(0, 2.0);
  batch.box(2.0, 0.55, 0.7, WOOD_COLOR, troughX, y + 0.28, troughZ, rot);
  batch.box(1.8, 0.05, 0.5, 0x2a4f58, troughX, y + 0.5, troughZ, rot);
  propBox(troughX, y + 0.3, troughZ, 1.0, 0.3, 0.35, rot);
  reserve(x, z + 0.5, 2.5);
}

export function placeWell() {
  const [wellX, wellZ] = yardPoint(-163, 9.8);
  well(wellX, wellZ, yawToYard(wellX, wellZ));
}
