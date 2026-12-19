/** One grave's pieces: its headstone, the mound (or open pit with spoil heap), or a pauper's wooden cross. */

import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { batch } from '../../../core/batch';
import { beamGeometry, fenStone, groundY, rand, randRange, randomPick } from '../common';
import { placeWiltedBunch } from './flowers';
import { DIRT, DIRT_FRESH, GRAVE_GRASS, STONE_COLORS } from './palette';
import { placeMarker, randomTilt, type StoneKind } from './stones';

/** What lies beside an open grave: a shovel stuck in the spoil, a coffin lid, or nothing. */
export type OpenGraveExtra = 'shovel' | 'lid' | 'none';

export function headstone(kind: StoneKind, x: number, z: number, rotY: number) {
  const scale = kind === 'small' ? randRange(1.05, 1.2) : randRange(1.12, 1.32);
  const tilt = randomTilt(kind);
  placeMarker(kind, x, z, rotY, scale, tilt, kind === 'small' ? 0 : rand() < 0.2 ? randRange(0.05, 0.14) : 0);
  if (kind === 'broken') {
    // the snapped-off top lies in the grass in front
    const [shardX, shardZ] = localToWorld(x, z, rotY)(randRange(-0.25, 0.25), 0.7);
    placeMarker('shard', shardX, shardZ, rotY + randRange(-0.5, 0.5) + Math.PI, scale, [
      randRange(-0.08, 0.08),
      randRange(-0.08, 0.08),
    ]);
  }
}

export function mound(x: number, z: number, rotY: number, isFresh: boolean) {
  const toWorld = localToWorld(x, z, rotY);
  const ground = groundY(x, z);
  batch.add(
    new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    isFresh ? DIRT_FRESH : randomPick(GRAVE_GRASS),
    { x, y: ground - 0.04, z },
    [0, rotY, 0],
    { x: randRange(0.48, 0.56), y: isFresh ? 0.3 : randRange(0.12, 0.2), z: randRange(0.95, 1.1) },
  );
  if (!isFresh && rand() < 0.35) {
    // a stone kerb around older graves
    const color = randomPick(STONE_COLORS);
    for (const side of [-1, 1]) {
      const [kerbX, kerbZ] = toWorld(side * 0.6, 0);
      fenStone.add(new THREE.BoxGeometry(0.12, 0.16, 2.2), color, { x: kerbX, y: ground + 0.05, z: kerbZ }, [
        0,
        rotY,
        randRange(-0.05, 0.05),
      ]);
    }
    const [endX, endZ] = toWorld(0, 1.08);
    fenStone.add(new THREE.BoxGeometry(1.32, 0.16, 0.12), color, { x: endX, y: ground + 0.05, z: endZ }, [0, rotY, 0]);
  }
  if (rand() < 0.2) {
    // wilted flowers left by someone who still remembers
    const [flowersX, flowersZ] = toWorld(randRange(-0.2, 0.2), randRange(-0.3, 0.3));
    placeWiltedBunch(flowersX, flowersZ, rotY + randRange(-0.6, 0.6), groundY(flowersX, flowersZ) + 0.1);
  }
}

export function openGrave(x: number, z: number, rotY: number, extra: OpenGraveExtra) {
  const toWorld = localToWorld(x, z, rotY);
  const ground = groundY(x, z);
  batch.add(new THREE.BoxGeometry(0.86, 0.02, 1.9), 0x080605, { x, y: ground + 0.015, z }, [0, rotY, 0]);
  for (const [localX, localZ, width, depth] of [
    [-0.5, 0, 0.16, 2.1],
    [0.5, 0, 0.16, 2.1],
    [0, -1.02, 1.16, 0.16],
    [0, 1.02, 1.16, 0.16],
  ]) {
    const [edgeX, edgeZ] = toWorld(localX, localZ);
    batch.add(new THREE.BoxGeometry(width, 0.12, depth), DIRT, { x: edgeX, y: ground + 0.04, z: edgeZ }, [0, rotY, 0]);
  }
  // the spoil heap beside it, clods rolled off
  const [spoilX, spoilZ] = toWorld(1.15, 0.1);
  batch.add(
    new THREE.SphereGeometry(1, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    DIRT_FRESH,
    { x: spoilX, y: groundY(spoilX, spoilZ) - 0.05, z: spoilZ },
    [0, rotY, 0],
    { x: 0.62, y: 0.5, z: 1.05 },
  );
  for (let i = 0; i < 6; i++) {
    const [clodX, clodZ] = toWorld(randRange(0.4, 1.9), randRange(-1.1, 1.2));
    batch.add(
      new THREE.DodecahedronGeometry(randRange(0.06, 0.13), 0),
      DIRT,
      { x: clodX, y: groundY(clodX, clodZ) + 0.03, z: clodZ },
      [rand() * 3, rand() * 3, 0],
    );
  }
  if (extra === 'shovel') {
    const top = new THREE.Vector3(spoilX + 0.15, groundY(spoilX, spoilZ) + 1.25, spoilZ + 0.1),
      bottom = new THREE.Vector3(spoilX, groundY(spoilX, spoilZ) + 0.35, spoilZ);
    const handle = beamGeometry(bottom, top, 0.045, 0.045);
    batch.add(handle.geometry, 0x6a5238, handle.position, handle.rotation);
    batch.add(
      new THREE.BoxGeometry(0.22, 0.3, 0.025),
      0x3a3836,
      { x: bottom.x - 0.03, y: bottom.y - 0.05, z: bottom.z },
      [0, rotY, -0.15],
    );
  } else if (extra === 'lid') {
    // a coffin lid propped against the spoil heap
    const [lidX, lidZ] = toWorld(-1.0, 0.1);
    batch.add(new THREE.BoxGeometry(0.62, 0.06, 1.85), 0x4a3828, { x: lidX, y: groundY(lidX, lidZ) + 0.5, z: lidZ }, [
      0,
      rotY,
      -1.05,
    ]);
    batch.add(
      new THREE.BoxGeometry(0.06, 0.03, 0.5),
      0x2a2420,
      { x: lidX + 0.02, y: groundY(lidX, lidZ) + 0.55, z: lidZ },
      [0, rotY, -1.05],
    );
  }
}

export function woodCross(x: number, z: number, rotY: number) {
  const ground = groundY(x, z);
  const lean = randRange(-0.2, 0.2);
  batch.add(new THREE.BoxGeometry(0.09, 1.2, 0.07), 0x5a4a38, { x, y: ground + 0.5, z }, [0, rotY, lean]);
  batch.add(new THREE.BoxGeometry(0.6, 0.08, 0.07), 0x5a4a38, { x: x + Math.sin(lean) * -0.35, y: ground + 0.8, z }, [
    0,
    rotY,
    lean,
  ]);
}
