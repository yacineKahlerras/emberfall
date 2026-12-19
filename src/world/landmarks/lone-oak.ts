/** Landmark: the Lone Oak, a windswept tree on the hill above the keep road, a picnic in its shade. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch } from '../../core/batch';
import { staticCylinder } from '../../core/physics';
import { lowestGroundUnder } from '../frontier/props';
import { GRASS_CLEAR } from '../layout';
import { placeCache, giveCoins } from './caches';
import { claimSpot, groundHeight, addLeafBlob, pickRandom, random, randomRange, addTaperedCylinder, vec3 } from './kit';
import { LANDMARKS } from './places';
import { scatterApples, scatterFlowers } from './props';

// ---------------------------------------------------------------------------------------------
// L5: The Lone Oak, windswept on the hill above the keep road, a picnic in its shade
// ---------------------------------------------------------------------------------------------

export function buildLoneOak() {
  const { x, z } = LANDMARKS.loneOak;
  claimSpot(x, z, 8, 'lone oak');
  const y0 = lowestGroundUnder(x, z, 0.9) - 0.15;
  const BARK = 0x5e4330,
    BARK_LIGHT = 0x6a4a33;
  // the wind comes off the western moor: trunk and crown stream east (+x)
  const treeScale = 1.55; // a big old tree: everything below is in the units of an ordinary oak, scaled up
  const spine = [vec3(0, 0, 0), vec3(0.5, 2.6, 0.1), vec3(1.7, 5.0, 0.3), vec3(3.4, 6.9, 0.2), vec3(5.4, 8.0, -0.1)];
  const radii = [0.75, 0.56, 0.44, 0.32, 0.2].map((r) => r * treeScale);
  const toTreeWorld = (p: THREE.Vector3) =>
    p
      .clone()
      .multiplyScalar(treeScale)
      .add(vec3(x, y0, z));
  for (let i = 0; i < spine.length - 1; i++)
    addTaperedCylinder(
      batch,
      toTreeWorld(spine[i]),
      toTreeWorld(spine[i + 1]),
      radii[i],
      radii[i + 1],
      i % 2 ? BARK_LIGHT : BARK,
      8,
    );
  addTaperedCylinder(
    batch,
    toTreeWorld(vec3(1.1, 4.0, 0.2)),
    toTreeWorld(vec3(0.2, 6.9, -0.8)),
    0.28 * treeScale,
    0.14 * treeScale,
    BARK,
    6,
  ); // the one limb that fought the wind
  addTaperedCylinder(
    batch,
    toTreeWorld(vec3(2.5, 6.0, 0.25)),
    toTreeWorld(vec3(3.6, 7.0, 2.0)),
    0.2 * treeScale,
    0.1 * treeScale,
    BARK_LIGHT,
    5,
  );
  addTaperedCylinder(
    batch,
    toTreeWorld(vec3(2.5, 6.0, 0.25)),
    toTreeWorld(vec3(4.0, 6.6, -1.8)),
    0.2 * treeScale,
    0.1 * treeScale,
    BARK_LIGHT,
    5,
  );
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.4;
    addTaperedCylinder(
      batch,
      toTreeWorld(vec3(Math.cos(a) * 0.4, 0.5, Math.sin(a) * 0.4)),
      toTreeWorld(vec3(Math.cos(a) * 1.6, -0.15, Math.sin(a) * 1.6)),
      0.3 * treeScale,
      0.08 * treeScale,
      BARK,
      5,
    );
  }
  // a crown combed flat by the wind: wide, low lobes streaming downwind
  const leafColors = [0x4f8f38, 0x5a9c3e, 0x467f32, 0x63a443, 0x3f7a30];
  const lobes: [number, number, number, number][] = [
    [0.6, 7.5, -0.4, 2.0],
    [2.6, 8.3, 0.3, 2.6],
    [4.8, 8.4, -0.2, 2.5],
    [6.8, 7.9, 0.2, 1.9],
    [8.2, 7.4, -0.1, 1.2],
    [2.2, 8.1, -1.9, 1.8],
    [3.6, 7.8, 2.0, 1.9],
    [5.6, 7.9, 1.6, 1.6],
    [5.4, 8.0, -1.8, 1.6],
    [0.4, 6.9, -1.5, 1.2],
    [3.8, 9.2, 0, 1.6],
  ];
  lobes.forEach(([lx, ly, lz, r], k) =>
    addLeafBlob(
      batch,
      x + lx * treeScale,
      y0 + ly * treeScale,
      z + lz * treeScale,
      r * treeScale,
      leafColors[k % leafColors.length],
      0.48,
    ),
  );
  for (let k = 0; k < 14; k++) {
    const t = random();
    addLeafBlob(
      batch,
      x + (0.5 + t * 8) * treeScale,
      y0 + (7.0 + randomRange(-0.4, 0.6)) * treeScale,
      z + randomRange(-2.4, 2.4) * treeScale,
      randomRange(0.5, 0.8) * treeScale,
      pickRandom(leafColors),
      0.6,
    );
  }
  staticCylinder(x, y0 + 2, z, 2, 0.75 * treeScale);
  buildPicnic(x, z);
  scatterFlowers(x + 1.5, z - 2.5, 14, 2.5);
}

/** The picnic under the crown, looking down over the town, with a basket to open. */
function buildPicnic(x: number, z: number) {
  // the picnic under the crown, looking down over the town
  const px = x + 4.2,
    pz = z + 3.2,
    rot = 0.35;
  const toWorld = localToWorld(px, pz, rot);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const [qx, qz] = toWorld((i - 1.5) * 0.5, (j - 1) * 0.5);
      batch.add(
        new THREE.BoxGeometry(0.5, 0.03, 0.5),
        (i + j) % 2 ? 0xe8dcc8 : 0xb83c34,
        { x: qx, y: groundHeight(qx, qz) + 0.02, z: qz },
        [0, rot, 0],
      );
    }
  const [kx, kz] = toWorld(0.65, 0.35),
    ky = groundHeight(kx, kz);
  batch.add(new THREE.BoxGeometry(0.5, 0.28, 0.34), 0xa07a44, { x: kx, y: ky + 0.17, z: kz }, [0, rot + 0.2, 0]);
  batch.add(new THREE.TorusGeometry(0.2, 0.02, 4, 10, Math.PI), 0x8a6434, { x: kx, y: ky + 0.31, z: kz }, [
    0,
    rot + 0.2,
    0,
  ]);
  batch.add(new THREE.BoxGeometry(0.52, 0.03, 0.18), 0xe8dcc8, { x: kx, y: ky + 0.32, z: kz }, [0, rot + 0.2, 0.3]);
  const [lx, lz] = toWorld(-0.4, -0.1);
  batch.add(
    new THREE.CapsuleGeometry(0.1, 0.25, 3, 6).rotateZ(Math.PI / 2),
    0xc89050,
    { x: lx, y: groundHeight(lx, lz) + 0.12, z: lz },
    [0, rot + 0.6, 0],
  );
  const [bx, bz] = toWorld(0.15, -0.35);
  batch.add(new THREE.CylinderGeometry(0.07, 0.08, 0.26, 7), 0x3a6a4a, {
    x: bx,
    y: groundHeight(bx, bz) + 0.16,
    z: bz,
  });
  batch.add(new THREE.CylinderGeometry(0.025, 0.035, 0.1, 6), 0x3a6a4a, {
    x: bx,
    y: groundHeight(bx, bz) + 0.34,
    z: bz,
  });
  const [cx, cz] = toWorld(-0.1, 0.4);
  batch.add(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 7), 0xd8d0c0, {
    x: cx,
    y: groundHeight(cx, cz) + 0.07,
    z: cz,
  });
  const [ox, oz] = toWorld(-0.75, 0.3);
  batch.add(new THREE.BoxGeometry(0.26, 0.05, 0.36), 0x6a2a22, { x: ox, y: groundHeight(ox, oz) + 0.05, z: oz }, [
    0,
    rot - 0.4,
    0,
  ]); // a book left open
  batch.add(new THREE.BoxGeometry(0.24, 0.02, 0.34), 0xf0e8d6, { x: ox, y: groundHeight(ox, oz) + 0.085, z: oz }, [
    0,
    rot - 0.4,
    0,
  ]);
  scatterApples(px - 0.2, pz + 0.1, 3, 0.4);
  GRASS_CLEAR.push({ x: px, z: pz, r: 2.4 });
  placeCache(kx, ky + 0.2, kz, 'Open the picnic basket', giveCoins(25, 0, 3));
}
