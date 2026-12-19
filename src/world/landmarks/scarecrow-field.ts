/** Wayside vignette: a field gone to seed by Millbrook, the scarecrow still on watch. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch } from '../../core/batch';
import { HAY_COLOR, HAY_DARK, WOOD_DARK, WOOD_LIGHT, propCylinder } from '../frontier/props';
import { claimSpot, groundHeight, pickRandom, random, randomRange, addTaperedCylinder, vec3 } from './kit';

/** By Millbrook: a field gone to seed and the scarecrow still on watch. */
export function buildScarecrowField() {
  const x = 30,
    z = 148,
    rot = 0.2;
  claimSpot(x, z, 8, 'scarecrow');
  const toWorld = localToWorld(x, z, rot);
  // overgrown wheat: ragged rows of tall seed heads, gaps where it lodged
  for (let i = -6; i <= 6; i++)
    for (let j = -4; j <= 4; j++) {
      if (random() < 0.18) continue;
      const [px, pz] = toWorld(i * 0.85 + randomRange(-0.25, 0.25), j * 0.95 + randomRange(-0.2, 0.2));
      const h = randomRange(0.9, 1.35);
      const lean = random() < 0.15 ? randomRange(0.6, 1.1) : randomRange(0, 0.25);
      const c = pickRandom([HAY_COLOR, HAY_DARK, 0xd2b45a, 0xc8a850, 0x9aa04a]);
      batch.add(
        new THREE.ConeGeometry(0.16, h, 5).translate(0, h / 2, 0),
        c,
        { x: px, y: groundHeight(px, pz) - 0.05, z: pz },
        [lean, random() * 6.28, randomRange(-0.1, 0.1)],
      );
    }
  // a fence that's half down
  for (let i = 0; i < 7; i++) {
    const [px, pz] = toWorld(-6.4 + i * 2.1, -4.9);
    const py = groundHeight(px, pz);
    if (i === 3) {
      batch.add(new THREE.BoxGeometry(0.12, 0.12, 1.3), WOOD_DARK, { x: px, y: py + 0.06, z: pz }, [
        0,
        rot + 1.2,
        Math.PI / 2,
      ]);
      continue;
    }
    batch.add(new THREE.BoxGeometry(0.12, 1.2, 0.12), WOOD_DARK, { x: px, y: py + 0.5, z: pz }, [
      0,
      rot,
      i % 2 ? 0.12 : -0.05,
    ]);
    if (i < 6 && i !== 2)
      batch.add(
        new THREE.BoxGeometry(2.1, 0.08, 0.06),
        WOOD_LIGHT,
        { x: px + Math.cos(rot) * 1.05, y: py + 0.8, z: pz - Math.sin(rot) * 1.05 },
        [0, rot, i === 4 ? 0.3 : 0],
      );
  }
  // the scarecrow
  const y = groundHeight(x, z);
  addTaperedCylinder(batch, vec3(x, y - 0.3, z), vec3(x, y + 2.5, z), 0.06, 0.05, WOOD_DARK, 6);
  const [ax, az] = toWorld(-0.9, 0),
    [bx, bz] = toWorld(0.9, 0);
  addTaperedCylinder(batch, vec3(ax, y + 1.85, az), vec3(bx, y + 1.9, bz), 0.04, 0.04, WOOD_DARK, 5);
  batch.add(new THREE.BoxGeometry(0.62, 0.8, 0.3), 0x4a5a7a, { x, y: y + 1.5, z }, [0, rot, 0.06]);
  batch.add(new THREE.BoxGeometry(0.2, 0.22, 0.32), 0x8a6a48, { x: x + 0.1, y: y + 1.35, z }, [0, rot, 0.2]); // a patch
  for (const s of [-1, 1]) {
    const [sx, sz] = toWorld(s * 0.6, 0);
    batch.add(new THREE.BoxGeometry(0.55, 0.22, 0.24), 0x445272, { x: sx, y: y + 1.85, z: sz }, [0, rot, s * 0.05]);
    const [hx, hz] = toWorld(s * 0.95, 0);
    for (let k = 0; k < 3; k++)
      batch.add(
        new THREE.ConeGeometry(0.04, 0.3, 4).rotateZ((-s * Math.PI) / 2),
        HAY_COLOR,
        { x: hx, y: y + 1.8 + k * 0.05, z: hz },
        [randomRange(-0.4, 0.4), rot, randomRange(-0.3, 0.3)],
      );
  }
  for (let k = 0; k < 4; k++)
    batch.add(new THREE.ConeGeometry(0.04, 0.32, 4).rotateX(Math.PI), HAY_COLOR, {
      x: x + randomRange(-0.2, 0.2),
      y: y + 1.05,
      z: z + randomRange(-0.1, 0.1),
    });
  batch.add(new THREE.IcosahedronGeometry(0.26, 1), 0xc8b08a, { x, y: y + 2.18, z }, [0.1, rot, 0.08], {
    x: 1,
    y: 1.1,
    z: 0.95,
  });
  const [ex, ez] = toWorld(0, 0.22);
  for (const s of [-1, 1])
    batch.add(
      new THREE.BoxGeometry(0.06, 0.06, 0.04),
      0x1a1410,
      { x: ex + Math.cos(rot) * s * 0.09, y: y + 2.22, z: ez - Math.sin(rot) * s * 0.09 },
      [0, rot, 0],
    );
  batch.add(new THREE.CylinderGeometry(0.42, 0.44, 0.03, 10), 0xb89a48, { x, y: y + 2.38, z }, [0.15, 0, 0.1]);
  batch.add(new THREE.ConeGeometry(0.2, 0.32, 8), 0xa88a40, { x, y: y + 2.55, z }, [0.15, 0, 0.1]);
  // a crow on the arm, unimpressed
  const [cx, cz] = toWorld(0.7, 0);
  batch.add(new THREE.IcosahedronGeometry(0.1, 0), 0x1a1a1e, { x: cx, y: y + 2.02, z: cz }, undefined, {
    x: 1.4,
    y: 0.9,
    z: 0.8,
  });
  batch.add(new THREE.IcosahedronGeometry(0.06, 0), 0x1a1a1e, { x: cx + 0.1, y: y + 2.12, z: cz });
  batch.add(new THREE.ConeGeometry(0.02, 0.07, 4).rotateZ(-Math.PI / 2), 0x3a3020, {
    x: cx + 0.17,
    y: y + 2.12,
    z: cz,
  });
  propCylinder(x, y + 1.1, z, 1.1, 0.25);
}
