// The village well: a stone ring under a little roof, with a winch, a bucket and a water trough.
import * as THREE from 'three';
import { batch, stoneBatch } from '../../../core/batch';
import { staticCylinder } from '../../../core/physics';
import { reserve } from '../../nature';
import { WOOD, WOOD_D, STONE, IRON, ROPE, local, groundHeight, vec3, cylinderBetween, propBox } from '../props';
import { at, yard } from './frame';

function well(x: number, z: number, rot: number) {
  const y = groundHeight(x, z);
  stoneBatch.cyl(1.15, 1.25, 0.95, 14, STONE, x, y + 0.45, z);
  batch.add(new THREE.TorusGeometry(1.15, 0.12, 5, 14).rotateX(Math.PI / 2), 0x9a9184, { x, y: y + 0.95, z });
  batch.cyl(0.95, 0.95, 0.04, 14, 0x1e3440, x, y + 0.7, z);
  staticCylinder(x, y + 0.5, z, 0.5, 1.28);
  const P = local(x, z, rot);
  for (const s of [-1, 1]) {
    const [px, pz] = P(s * 1.05, 0);
    batch.box(0.18, 2.5, 0.18, WOOD, px, y + 1.75, pz, rot);
  }
  const [rx, rz] = P(0, 0);
  batch.roof(2.9, 2.0, 0.9, 0x8f3c2a, rx, y + 2.95, rz, rot);
  batch.add(new THREE.CylinderGeometry(0.12, 0.12, 2.0, 8).rotateZ(Math.PI / 2), WOOD_D, { x: rx, y: y + 2.2, z: rz }, [
    0,
    rot,
    0,
  ]);
  batch.add(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 8).rotateZ(Math.PI / 2), ROPE, { x: rx, y: y + 2.2, z: rz }, [
    0,
    rot,
    0,
  ]);
  cylinderBetween(vec3(rx, y + 2.15, rz), vec3(rx, y + 1.5, rz), 0.015, ROPE, 3);
  batch.cyl(0.18, 0.15, 0.3, 8, 0x6e4a2e, rx, y + 1.35, rz);
  // crank handle
  const [cx, cz] = P(1.25, 0);
  batch.box(0.06, 0.4, 0.06, IRON, cx, y + 2.05, cz, rot);
  // a bucket and a water trough beside it
  const [bx, bz] = P(-1.3, 0.9);
  batch.cyl(0.2, 0.16, 0.32, 8, 0x6e4a2e, bx, y + 0.16, bz);
  batch.cyl(0.21, 0.21, 0.04, 8, IRON, bx, y + 0.22, bz);
  const [tx, tz] = P(0, 2.0);
  batch.box(2.0, 0.55, 0.7, WOOD, tx, y + 0.28, tz, rot);
  batch.box(1.8, 0.05, 0.5, 0x2a4f58, tx, y + 0.5, tz, rot);
  propBox(tx, y + 0.3, tz, 1.0, 0.3, 0.35, rot);
  reserve(x, z + 0.5, 2.5);
}

export function placeWell() {
  const [wx, wz] = at(-163, 9.8);
  well(wx, wz, yard(wx, wz));
}
