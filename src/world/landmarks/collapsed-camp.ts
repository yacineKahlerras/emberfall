/** Wayside vignette: a traveller's camp on the moor road, overrun. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch } from '../../core/batch';
import { WOOD_DARK } from '../frontier/props';
import { GRASS_CLEAR } from '../layout';
import { placeCache, giveCoins } from './caches';
import { buildFireRing } from './fires';
import { claimSpot, groundHeight, pointOffRoad, addTaperedCylinder, vec3 } from './kit';
import { addBedroll, addRoundShield, addSack } from './props';

/** On the moor road: a traveller's camp, overrun; the tent down, the fire long cold. */
export function buildCollapsedCamp() {
  const { x, z, roadYaw } = pointOffRoad(7, 0.45, 9);
  claimSpot(x, z, 5, 'collapsed camp');
  const rot = roadYaw + 0.9;
  const toWorld = localToWorld(x, z, rot);
  buildFireRing(x, z, false);
  // the tent: one pole still up, the ridge down, canvas sagging to the ground
  {
    const [ax, az] = toWorld(-1.2, 2.4),
      [bx, bz] = toWorld(1.4, 2.6);
    const ya = groundHeight(ax, az),
      yb = groundHeight(bx, bz);
    addTaperedCylinder(batch, vec3(ax, ya - 0.1, az), vec3(ax + 0.15, ya + 1.5, az), 0.04, 0.04, WOOD_DARK, 5);
    addTaperedCylinder(batch, vec3(ax + 0.15, ya + 1.5, az), vec3(bx, yb + 0.12, bz), 0.035, 0.035, WOOD_DARK, 5); // ridge, slumped
    const rx = (ax + bx) / 2,
      rz = (az + bz) / 2,
      ry = (ya + yb) / 2;
    const slope = Math.atan2(1.4, 2.6);
    for (const s of [-1, 1]) {
      const [cx, cz] = localToWorld(rx, rz, rot)(0, s * 0.55);
      batch.add(new THREE.BoxGeometry(2.8, 0.04, 1.3), s < 0 ? 0xb8a888 : 0xa8987a, { x: cx, y: ry + 0.4, z: cz }, [
        s * 0.75,
        rot,
        -slope * 0.6,
      ]);
    }
    addTaperedCylinder(
      batch,
      vec3(bx + 0.4, yb + 0.05, bz + 0.2),
      vec3(bx + 1.6, yb + 0.05, bz - 0.6),
      0.035,
      0.035,
      WOOD_DARK,
      5,
    ); // the snapped second pole
  }
  const [bx, bz] = toWorld(1.6, -0.6);
  addBedroll(bx, bz, rot + 1.3, 0x5a6a7a, 0x6a4a3a);
  GRASS_CLEAR.push({ x, z, r: 2.2 }, { x: bx, z: bz, r: 1.6 });
  // a pot knocked over, a pack spilled, a spear snapped
  {
    const [px, pz] = toWorld(-0.9, -0.9),
      y = groundHeight(px, pz);
    batch.add(
      new THREE.CylinderGeometry(0.2, 0.16, 0.28, 9, 1, true).rotateZ(Math.PI / 2 - 0.2),
      0x2e2a28,
      { x: px, y: y + 0.17, z: pz },
      [0, rot + 0.5, 0],
    );
  }
  const [kx, kz] = toWorld(-1.9, 0.6);
  batch.add(new THREE.BoxGeometry(0.5, 0.55, 0.3), 0x7a5a3a, { x: kx, y: groundHeight(kx, kz) + 0.2, z: kz }, [
    0,
    rot - 0.3,
    1.2,
  ]);
  addSack(...toWorld(-2.4, 1.2), rot, 0.55);
  {
    const [ax, az] = toWorld(0.6, -2.2),
      [cx, cz] = toWorld(2.2, -1.6);
    addTaperedCylinder(
      batch,
      vec3(ax, groundHeight(ax, az) + 0.05, az),
      vec3(cx, groundHeight(cx, cz) + 0.05, cz),
      0.03,
      0.03,
      WOOD_DARK,
      5,
    );
    const [dx, dz] = toWorld(2.6, -2.6);
    addTaperedCylinder(
      batch,
      vec3(cx + 0.3, groundHeight(cx, cz) + 0.05, cz - 0.3),
      vec3(dx, groundHeight(dx, dz) + 0.05, dz),
      0.03,
      0.03,
      WOOD_DARK,
      5,
    );
    batch.add(
      new THREE.ConeGeometry(0.06, 0.25, 4).rotateZ(Math.PI / 2),
      0x6c7378,
      { x: dx + 0.1, y: groundHeight(dx, dz) + 0.06, z: dz },
      [0, rot, 0],
    );
  }
  addRoundShield(
    ...toWorld(0.2, 1.5),
    groundHeight(...toWorld(0.2, 1.5)) + 0.04,
    rot + 0.4,
    Math.PI / 2 - 0.08,
    0x3a4a6a,
  );
  placeCache(kx, groundHeight(kx, kz), kz, 'Rummage through the abandoned pack', giveCoins(20, 1));
}
