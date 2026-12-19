/** Wayside vignette: a cart that lost a wheel on the bandit road. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch } from '../../core/batch';
import { crate, IRON_COLOR, propBox, WOOD_COLOR, WOOD_DARK, WOOD_LIGHT } from '../frontier/props';
import { placeCache, giveCoins } from './caches';
import {
  claimSpot,
  groundHeight,
  pointOffRoad,
  pickRandom,
  random,
  randomRange,
  addTaperedCylinder,
  vec3,
} from './kit';
import { scatterApples, addBarrelOnSide, addSack } from './props';

// ---------------------------------------------------------------------------------------------
// Vignettes
// ---------------------------------------------------------------------------------------------

/** On the bandit road: a cart that lost a wheel; the crates burst; someone left in a hurry. */
export function buildBrokenCart() {
  const { x, z, roadYaw } = pointOffRoad(4, 0.5, -6.5);
  claimSpot(x, z, 5, 'broken cart');
  const rot = roadYaw + 0.35;
  const toWorld = localToWorld(x, z, rot);
  const y = groundHeight(x, z);
  const roll = 0.3; // sagging onto the side with the broken wheel
  const cartPart = (
    w: number,
    h: number,
    d: number,
    c: THREE.ColorRepresentation,
    lx: number,
    ly: number,
    lz: number,
    rx = 0,
  ) => {
    const [px, pz] = toWorld(lx, lz);
    batch.add(new THREE.BoxGeometry(w, h, d), c, { x: px, y: y + ly - lx * Math.tan(roll) * -1, z: pz }, [
      rx,
      rot,
      roll,
    ]);
  };
  cartPart(1.5, 0.12, 2.4, WOOD_COLOR, 0, 0.62, 0);
  cartPart(0.08, 0.45, 2.4, WOOD_LIGHT, 0.72, 0.88, 0);
  cartPart(0.08, 0.45, 2.4, WOOD_LIGHT, -0.72, 0.88, 0);
  cartPart(1.5, 0.45, 0.08, WOOD_LIGHT, 0, 0.88, -1.18);
  cartPart(1.9, 0.1, 0.1, WOOD_DARK, 0, 0.3, -0.2);
  // the good wheel, still on
  {
    const [wx, wz] = toWorld(0.88, -0.2);
    batch.add(
      new THREE.CylinderGeometry(0.6, 0.6, 0.1, 14).rotateZ(Math.PI / 2),
      0x5a3d2b,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.64, 0.64, 0.06, 14).rotateZ(Math.PI / 2),
      IRON_COLOR,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    for (let k = 0; k < 4; k++)
      batch.add(new THREE.BoxGeometry(0.05, 1.12, 0.07), WOOD_LIGHT, { x: wx, y: y + 0.6, z: wz }, [
        (k * Math.PI) / 4,
        rot,
        0,
      ]);
  }
  // the broken one, flat in the grass, spokes snapped out of it
  {
    const [wx, wz] = toWorld(-1.9, 0.9),
      wy = groundHeight(wx, wz) + 0.05;
    batch.add(
      new THREE.TorusGeometry(0.6, 0.06, 4, 14, Math.PI * 1.4).rotateX(Math.PI / 2),
      0x5a3d2b,
      { x: wx, y: wy, z: wz },
      [0, rot + 0.8, 0],
    );
    batch.add(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 8), WOOD_DARK, { x: wx, y: wy + 0.04, z: wz });
    for (let k = 0; k < 3; k++)
      batch.add(new THREE.BoxGeometry(0.05, 0.04, 0.56), WOOD_LIGHT, { x: wx, y: wy + 0.04, z: wz }, [
        0,
        rot + k * 0.9,
        0,
      ]);
    for (let k = 0; k < 3; k++) {
      const [sx, sz] = toWorld(-1.2 + randomRange(-0.6, 0.6), 1.9 + randomRange(-0.5, 0.5));
      batch.add(new THREE.BoxGeometry(0.05, 0.04, 0.55), WOOD_LIGHT, { x: sx, y: groundHeight(sx, sz) + 0.03, z: sz }, [
        0,
        random() * 6,
        0,
      ]);
    }
  }
  // shafts dropped in the road dust, no horse
  for (const sx of [-0.5, 0.5]) {
    const [ax, az] = toWorld(sx, 1.2),
      [bx, bz] = toWorld(sx * 1.2, 3.3);
    addTaperedCylinder(
      batch,
      vec3(ax, y + 0.5, az),
      vec3(bx, groundHeight(bx, bz) + 0.05, bz),
      0.045,
      0.045,
      WOOD_DARK,
      5,
    );
  }
  const [cx, cz] = toWorld(0, 0);
  propBox(cx, y + 0.6, cz, 0.85, 0.55, 1.3, rot);
  // the load: crates slid off and burst, sacks split, apples everywhere
  crate(...toWorld(-1.6, -0.8), rot + 0.5, 0.7, undefined, true, 0xa07a44);
  crate(...toWorld(-1.4, -1.9), rot - 0.3, 0.6, undefined, true, 0x8a6038);
  crate(...toWorld(0.1, -0.2), rot + 0.1, 0.6, y + 0.66, false, 0x9a7044);
  // a burst crate: loose boards
  for (let k = 0; k < 5; k++) {
    const [bx, bz] = toWorld(-2.6 + randomRange(-0.6, 0.6), -1.0 + randomRange(-0.7, 0.7));
    batch.add(
      new THREE.BoxGeometry(0.7, 0.04, 0.13),
      pickRandom([0xa07a48, 0x8a6038]),
      { x: bx, y: groundHeight(bx, bz) + 0.03, z: bz },
      [0, random() * 6, randomRange(-0.15, 0.15)],
    );
  }
  addSack(...toWorld(-0.9, 1.6), rot, 0.9, undefined, 1.2);
  addSack(...toWorld(-2.2, 0.0), rot + 1, 0.8);
  addBarrelOnSide(...toWorld(1.8, -1.4), rot + 1.2);
  scatterApples(...toWorld(-2.4, -1.2), 14, 1.2);
  const [kx, kz] = toWorld(-2.6, -1.0);
  placeCache(kx, groundHeight(kx, kz), kz, 'Search the spilled cargo', giveCoins(30));
}
