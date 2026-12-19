// Life on the plaza: lamps and bunting, benches and planter trees, market stalls, the notice board, a hay cart.
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { buildLampPost, buildStall } from '../structures';
import { CITY } from '../layout';
import { buildBench, planterTree, bunting } from './street-props';
import { TIMBER } from './palette';

export function buildPlazaDressing() {
  const { x: cx, z: cz } = CITY;
  // lamps and bunting around the plaza
  const lamps: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + 0.2;
    const x = cx + Math.cos(angle) * 15.5,
      z = cz + Math.sin(angle) * 15.5;
    buildLampPost(x, z, i % 2 === 0);
    lamps.push(new THREE.Vector3(x, 3.5, z));
  }
  for (let i = 0; i < lamps.length; i++) bunting(lamps[i], lamps[(i + 1) % lamps.length], 0.7);
  for (let i = 0; i < 4; i++) bunting(lamps[i], new THREE.Vector3(cx, 5.2, cz), 0.4);

  // benches facing the fountain, trees in planters
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    buildBench(
      cx + Math.cos(angle) * 9.5,
      cz + Math.sin(angle) * 9.5,
      Math.atan2(Math.cos(angle), Math.sin(angle)) + Math.PI,
    );
  }
  for (const angle of [0.55, 2.6, 3.7, 5.3]) planterTree(cx + Math.cos(angle) * 19.5, cz + Math.sin(angle) * 19.5);

  // market stalls, notice board, cart
  buildStall(cx - 9, cz + 8, 0.6, 0xc0392b);
  buildStall(cx + 9, cz + 8, -0.6, 0x2e86c1);
  buildStall(cx + 10, cz - 7, -2.4, 0x27ae60);
  batch.solidBox(1.8, 1.4, 0.15, 0x7a5636, cx + 6, 1.7, cz - 11, 0.3);
  for (const sx of [-0.8, 0.8]) batch.box(0.14, 2.4, 0.14, TIMBER, cx + 6 + sx * 0.95, 1.2, cz - 11 - sx * 0.3, 0.3);
  for (let i = 0; i < 4; i++)
    batch.box(
      0.35,
      0.45,
      0.02,
      0xf1e6c8,
      cx + 5.4 + (i % 2) * 0.6 + (i > 1 ? 0.2 : 0),
      1.9 - (i > 1 ? 0.5 : 0),
      cz - 10.88,
      0.3,
    );
  // hay cart
  const cartX = cx - 12,
    cartZ = cz + 14;
  batch.solidBox(2.4, 0.5, 1.4, 0x7a5636, cartX, 0.9, cartZ, 0.4);
  batch.box(2.1, 0.7, 1.2, 0xe0c060, cartX, 1.45, cartZ, 0.4);
  for (const [sx, sz] of [
    [-0.8, 0.75],
    [0.8, 0.75],
    [-0.8, -0.75],
    [0.8, -0.75],
  ]) {
    const wheelX = cartX + Math.cos(0.4) * sx + Math.sin(0.4) * sz,
      wheelZ = cartZ - Math.sin(0.4) * sx + Math.cos(0.4) * sz;
    batch.add(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 12), 0x4a3426, { x: wheelX, y: 0.45, z: wheelZ }, [
      0,
      0.4,
      Math.PI / 2,
    ]);
  }
}
