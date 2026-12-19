/** Pieces of the graveyard's wrought-iron fence: railing panels, stone posts and gate leaves. */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { fenStone, groundY, ignoreCam, randRange, randomPick, rand, yawQuaternion } from '../common';
import { IRON, IRON_RUST, STONE_COLORS } from './palette';

/** A railing panel from a to b, its bars leaning out by `lean` radians; a few bars missing or bent. */
export function fencePanel(ax: number, az: number, bx: number, bz: number, lean: number) {
  const length = Math.hypot(bx - ax, bz - az);
  const dirX = (bx - ax) / length,
    dirZ = (bz - az) / length;
  const yaw = Math.atan2(-dirZ, dirX);
  const normalX = Math.sin(yaw),
    normalZ = Math.cos(yaw); // local +Z in world
  const baseY = (groundY(ax, az) + groundY(bx, bz)) / 2;
  /** World position `along` metres down the panel, `height` up its (leaning) bars. */
  const at = (along: number, height: number): [number, number, number] => [
    ax + dirX * along + normalX * Math.sin(lean) * height,
    baseY + Math.cos(lean) * height,
    az + dirZ * along + normalZ * Math.sin(lean) * height,
  ];
  const barCount = Math.floor(length / 0.19);
  for (let i = 1; i < barCount; i++) {
    if (rand() < 0.03) continue;
    const along = (i / barCount) * length,
      height = 1.55 + (i % 2) * 0.12;
    const bend = rand() < 0.06 ? randRange(-0.25, 0.25) : 0;
    const [x, y, z] = at(along, height / 2);
    batch.add(new THREE.BoxGeometry(0.035, height, 0.035), rand() < 0.2 ? IRON_RUST : IRON, { x, y, z }, [
      lean,
      yaw,
      bend,
    ]);
    const [tipX, tipY, tipZ] = at(along, height + 0.07);
    if (!bend)
      batch.add(new THREE.ConeGeometry(0.045, 0.16, 4), IRON, { x: tipX, y: tipY, z: tipZ }, [
        lean,
        yaw + Math.PI / 4,
        0,
      ]);
    if (i % 2 === 0 && i < barCount - 1) {
      const [ringX, ringY, ringZ] = at(along + length / barCount / 2, 1.18);
      batch.add(new THREE.TorusGeometry(0.075, 0.012, 3, 8), IRON, { x: ringX, y: ringY, z: ringZ }, [lean, yaw, 0]);
    }
  }
  for (const height of [0.16, 1.05, 1.3]) {
    const [x, y, z] = at(length / 2, height);
    batch.add(new THREE.BoxGeometry(length, 0.045, 0.05), IRON, { x, y, z }, [lean, yaw, 0]);
  }
}

/** A stone fence post (`isBig`: a gate or corner pillar with a ball finial). Returns where a crow can sit on it. */
export function stonePost(x: number, z: number, isBig = false) {
  const ground = groundY(x, z),
    width = isBig ? 0.75 : 0.46,
    height = isBig ? 2.5 : 1.85;
  const color = randomPick(STONE_COLORS);
  fenStone.box(width + 0.16, 0.25, width + 0.16, color, x, ground + 0.1, z);
  fenStone.box(width, height, width, color, x, ground + height / 2, z);
  fenStone.box(width + 0.18, 0.14, width + 0.18, 0x77746c, x, ground + height + 0.07, z);
  if (isBig) {
    fenStone.add(new THREE.SphereGeometry(0.26, 10, 6), color, { x, y: ground + height + 0.4, z });
    fenStone.cyl(0.12, 0.2, 0.14, 8, color, x, ground + height + 0.2, z);
  } else
    fenStone.add(new THREE.ConeGeometry(0.33, 0.32, 4), color, { x, y: ground + height + 0.3, z }, [0, Math.PI / 4, 0]);
  ignoreCam(staticBox(x, ground + height / 2, z, width / 2, height / 2, width / 2));
  return new THREE.Vector3(x, ground + height + (isBig ? 0.66 : 0.46), z);
}

/**
 * An iron gate leaf hinged at (hingeX, hingeZ), reaching `width` along (dirX, dirZ).
 * `lean`: sagging off its hinge; `flat`: torn off and lying in the grass.
 */
export function gateLeaf(
  hingeX: number,
  hingeZ: number,
  dirX: number,
  dirZ: number,
  width: number,
  options: { lean?: number; flat?: boolean } = {},
) {
  const ground = groundY(hingeX, hingeZ);
  const yaw = Math.atan2(-dirZ, dirX);
  if (options.flat) {
    // torn off its hinges, lying in the grass
    for (let i = 0; i <= 7; i++)
      batch.add(
        new THREE.BoxGeometry(0.035, 0.035, 1.55),
        IRON,
        { x: hingeX + dirX * (i / 7) * width, y: ground + 0.06, z: hingeZ + dirZ * (i / 7) * width },
        [0, yaw, 0],
      );
    for (const offset of [-0.6, 0.6]) {
      const offsetX = Math.sin(yaw) * offset,
        offsetZ = Math.cos(yaw) * offset;
      batch.add(
        new THREE.BoxGeometry(width, 0.045, 0.05),
        IRON,
        { x: hingeX + (dirX * width) / 2 + offsetX, y: ground + 0.07, z: hingeZ + (dirZ * width) / 2 + offsetZ },
        [0, yaw, 0.03],
      );
    }
    return;
  }
  const lean = options.lean ?? 0;
  const barCount = Math.round(width / 0.19);
  for (let i = 0; i <= barCount; i++) {
    const along = (i / barCount) * width,
      drop = Math.sin(lean) * along;
    const height = 1.6 + Math.sin((i / barCount) * Math.PI) * 0.25;
    batch.add(
      new THREE.BoxGeometry(0.035, height, 0.035),
      IRON,
      { x: hingeX + dirX * along, y: ground + 0.12 + height / 2 - drop, z: hingeZ + dirZ * along },
      [0, yaw, 0],
    );
    batch.add(
      new THREE.ConeGeometry(0.045, 0.16, 4),
      IRON,
      { x: hingeX + dirX * along, y: ground + 0.2 + height - drop, z: hingeZ + dirZ * along },
      [0, yaw + Math.PI / 4, 0],
    );
  }
  for (const height of [0.25, 1.0, 1.45])
    batch.add(
      new THREE.BoxGeometry(width, 0.05, 0.05),
      IRON,
      {
        x: hingeX + (dirX * width) / 2,
        y: ground + height - (Math.sin(lean) * width) / 2,
        z: hingeZ + (dirZ * width) / 2,
      },
      [0, yaw, -lean],
    );
  ignoreCam(
    staticBox(
      hingeX + (dirX * width) / 2,
      ground + 0.9,
      hingeZ + (dirZ * width) / 2,
      width / 2,
      0.8,
      0.05,
      yawQuaternion(yaw),
    ),
  );
}
