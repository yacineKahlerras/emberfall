// The two-wheeled farm cart, empty or loaded with hay, produce or barrels.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, pick } from '../../../core/math';
import { WOOD, WOOD_D, WOOD_L, IRON, HAY, HAY_D } from './palette';
import { groundHeight, local } from './ground-frame';
import { propBox } from './colliders';
import { barrel, crate } from './containers';

/** Two-wheeled farm cart. Shafts point along local +Z and rest on the ground. */
export function cart(x: number, z: number, rot: number, load: 'hay' | 'produce' | 'barrels' | 'none') {
  const y = groundHeight(x, z);
  const P = local(x, z, rot);
  const box = (
    w: number,
    h: number,
    d: number,
    c: THREE.ColorRepresentation,
    lx: number,
    ly: number,
    lz: number,
    tilt = 0,
  ) => {
    const [px, pz] = P(lx, lz);
    batch.add(new THREE.BoxGeometry(w, h, d), c, { x: px, y: y + ly, z: pz }, [tilt, rot, 0]);
  };
  box(1.5, 0.12, 2.4, WOOD, 0, 0.95, 0);
  for (const sx of [-1, 1]) box(0.08, 0.45, 2.4, WOOD_L, sx * 0.72, 1.22, 0);
  for (const sz of [-1, 1]) box(1.5, 0.45, 0.08, WOOD_L, 0, 1.22, sz * 1.18);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    box(0.1, 0.6, 0.1, WOOD_D, sx * 0.72, 1.18, sz * 1.18);
  box(1.9, 0.1, 0.1, WOOD_D, 0, 0.6, -0.2); // axle
  for (const sx of [-1, 1]) {
    const [wx, wz] = P(sx * 0.88, -0.2);
    batch.add(
      new THREE.CylinderGeometry(0.6, 0.6, 0.1, 14).rotateZ(Math.PI / 2),
      0x5a3d2b,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.64, 0.64, 0.06, 14).rotateZ(Math.PI / 2),
      IRON,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.14, 0.14, 0.2, 8).rotateZ(Math.PI / 2),
      WOOD_D,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    const [sx2, sz2] = P(sx * 0.95, -0.2);
    for (let k = 0; k < 4; k++)
      batch.add(new THREE.BoxGeometry(0.05, 1.12, 0.07), WOOD_L, { x: sx2, y: y + 0.6, z: sz2 }, [
        (k * Math.PI) / 4,
        rot,
        0,
      ]);
  }
  // shafts slope down to the ground in front
  const tilt = Math.atan2(0.82, 2.1);
  for (const sx of [-0.5, 0.5]) box(0.09, 0.09, 2.3, WOOD_D, sx, 0.56, 2.2, tilt);
  if (load === 'hay') {
    box(1.35, 0.55, 2.25, HAY, 0, 1.35, 0);
    const [hx, hz] = P(0.1, 0.1);
    batch.add(new THREE.IcosahedronGeometry(0.8, 1), HAY_D, { x: hx, y: y + 1.65, z: hz }, [0, rot, 0], {
      x: 0.85,
      y: 0.45,
      z: 1.3,
    });
  } else if (load === 'produce') {
    for (const [lx, lz] of [
      [-0.35, -0.6],
      [0.35, -0.6],
      [-0.35, 0.5],
      [0.3, 0.45],
    ]) {
      const [px, pz] = P(lx, lz);
      const top = crate(px, pz, rot + range(-0.15, 0.15), 0.6, y + 1.0, false);
      const c = pick([0xd9534f, 0x8bc34a, 0xf0ad4e, 0x7a3a8a]);
      for (let i = 0; i < 5; i++)
        batch.add(new THREE.IcosahedronGeometry(0.1, 0), c, {
          x: px + range(-0.18, 0.18),
          y: top + 0.04,
          z: pz + range(-0.18, 0.18),
        });
    }
  } else if (load === 'barrels') {
    for (const lz of [-0.6, 0.5]) {
      const [px, pz] = P(0, lz);
      barrel(px, pz, 0.85, y + 1.0, false);
    }
  }
  const [cx, cz] = P(0, 0.4);
  propBox(cx, y + 0.8, cz, 0.85, 0.8, 1.6, rot);
}
