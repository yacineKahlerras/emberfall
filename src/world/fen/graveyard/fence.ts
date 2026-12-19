/** The wrought-iron fence round Hollow Rest: runs of panels between stone posts, the main gate and the back gate. */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { groundY, ignoreCam, randRange, yawQuaternion } from '../common';
import { CENTER_Z, EAST_GATE, EAST_X, NORTH_Z, SOUTH_Z, WEST_GATE, WEST_X } from './bounds';
import { fencePanel, gateLeaf, stonePost } from './fence-parts';
import { IRON } from './palette';

/** Tops of the fence's stone posts (crows like them). */
export const postTops: THREE.Vector3[] = [],
  gateTops: THREE.Vector3[] = [];

/**
 * A straight fence from a to b, split into ~4 m panels between posts. Panel `leanAt` sags outward;
 * panel `gapAt` has come away and lies in the grass.
 */
function fenceRun(ax: number, az: number, bx: number, bz: number, leanAt = -1, gapAt = -1) {
  const length = Math.hypot(bx - ax, bz - az);
  const panelCount = Math.max(1, Math.ceil(length / 4.2));
  for (let i = 0; i < panelCount; i++) {
    const startFraction = i / panelCount,
      endFraction = (i + 1) / panelCount;
    const start: [number, number] = [ax + (bx - ax) * startFraction, az + (bz - az) * startFraction],
      end: [number, number] = [ax + (bx - ax) * endFraction, az + (bz - az) * endFraction];
    const dirX = (end[0] - start[0]) / (length / panelCount),
      dirZ = (end[1] - start[1]) / (length / panelCount);
    if (i > 0) postTops.push(stonePost(start[0], start[1]));
    if (i === gapAt) {
      // the panel has come away and lies rusting in the grass: a gap you can step through
      const width = length / panelCount - 0.7;
      gateLeaf(
        start[0] + dirX * 0.35 - dirZ * 0.6,
        start[1] + dirZ * 0.35 + dirX * 0.6,
        dirX * Math.cos(0.25) - dirZ * Math.sin(0.25),
        dirZ * Math.cos(0.25) + dirX * Math.sin(0.25),
        width,
        { flat: true },
      );
      continue;
    }
    fencePanel(
      start[0] + dirX * 0.25,
      start[1] + dirZ * 0.25,
      end[0] - dirX * 0.25,
      end[1] - dirZ * 0.25,
      i === leanAt ? 0.2 : randRange(-0.025, 0.025),
    );
    const ground = (groundY(start[0], start[1]) + groundY(end[0], end[1])) / 2;
    ignoreCam(
      staticBox(
        (start[0] + end[0]) / 2,
        ground + 0.8,
        (start[1] + end[1]) / 2,
        length / panelCount / 2,
        0.8,
        0.07,
        yawQuaternion(Math.atan2(-dirZ, dirX)),
      ),
    );
  }
}

/** The iron arch over the main gate: two arcs with bars between, a nameplate and a spike on top. */
function buildWestGateArch() {
  const ground = groundY(WEST_X, CENTER_Z);
  for (const [radius, tube] of [
    [1.6, 0.04],
    [1.38, 0.03],
  ] as const) {
    batch.add(
      new THREE.TorusGeometry(radius, tube, 4, 20, Math.PI),
      IRON,
      { x: WEST_X, y: ground + 2.45, z: CENTER_Z },
      [0, Math.PI / 2, 0],
    );
  }
  for (let i = 1; i < 8; i++) {
    const angle = (i / 8) * Math.PI;
    batch.add(
      new THREE.BoxGeometry(0.03, 0.22, 0.03),
      IRON,
      { x: WEST_X, y: ground + 2.45 + Math.sin(angle) * 1.49, z: CENTER_Z - Math.cos(angle) * 1.49 },
      [angle - Math.PI / 2, Math.PI / 2, 0],
    );
  }
  batch.box(0.05, 0.36, 1.5, IRON, WEST_X, ground + 3.55, CENTER_Z);
  batch.box(0.07, 0.26, 1.36, 0x4a4238, WEST_X, ground + 3.55, CENTER_Z);
  batch.cone(0.06, 0.28, 4, IRON, WEST_X, ground + 4.21, CENTER_Z);
}

export function buildFence() {
  fenceRun(WEST_X, NORTH_Z, EAST_X, NORTH_Z, 3, 5); // north, one panel sagging outward, one fallen
  fenceRun(WEST_X, SOUTH_Z, EAST_X, SOUTH_Z, -1, 2); // south, a panel down
  fenceRun(WEST_X, NORTH_Z, WEST_X, WEST_GATE[0]);
  fenceRun(WEST_X, WEST_GATE[1], WEST_X, SOUTH_Z);
  fenceRun(EAST_X, NORTH_Z, EAST_X, EAST_GATE[0]);
  fenceRun(EAST_X, EAST_GATE[1], EAST_X, SOUTH_Z, 1);
  for (const [x, z] of [
    [WEST_X, NORTH_Z],
    [EAST_X, NORTH_Z],
    [WEST_X, SOUTH_Z],
    [EAST_X, SOUTH_Z],
  ])
    postTops.push(stonePost(x, z, true));
  // west gate: tall pillars, an iron arch with a nameplate, both leaves swung in
  gateTops.push(...WEST_GATE.map((z) => stonePost(WEST_X, z, true)));
  postTops.push(...gateTops);
  buildWestGateArch();
  gateLeaf(WEST_X + 0.15, WEST_GATE[0] + 0.3, Math.sin(1.2), Math.cos(1.2), 1.35);
  gateLeaf(WEST_X + 0.15, WEST_GATE[1] - 0.3, Math.sin(1.0), -Math.cos(1.0), 1.35);
  // back gate: posts, one leaf hanging off a hinge, the other flat in the grass
  for (const z of EAST_GATE) stonePost(EAST_X, z, true);
  gateLeaf(EAST_X - 0.1, EAST_GATE[0] + 0.3, -Math.sin(0.5), Math.cos(0.5), 1.0, { lean: 0.22 });
  gateLeaf(EAST_X + 1.1, EAST_GATE[1] + 0.6, 0.4, 0.92, 1.0, { flat: true });
}
