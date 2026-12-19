// Fragments of curtain wall running out from the tower, with parapet remains, ivy and fallen blocks.
import * as THREE from 'three';
import { stoneBatch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, rng } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight, lowestGroundUnder, yawAlong, yawQuaternion } from '../props';
import { pickStoneColor } from './palette';
import { ivy } from './ivy';
import type { RuinsSite } from './site';

export function buildCurtainWalls(site: RuinsSite) {
  const { outerRadius, doorAngle } = site;
  buildWallRun(site, doorAngle + 1.9, outerRadius - 0.3, 17, [6.2, 5.8, 4.9, 4.1, 2.6, 3.1, 1.6, 0.9]);
  buildWallRun(site, doorAngle - 1.75, outerRadius - 0.3, 15.5, [5.5, 4.6, 2.2, 3.6, 3.0, 1.4], 1.5, 2);
}

function buildWallRun(
  site: RuinsSite,
  angle: number,
  startRadius: number,
  endRadius: number,
  heights: number[],
  thickness = 1.5,
  gapAt = -1,
) {
  const { ringPoint } = site;
  const [ax, az] = ringPoint(angle, startRadius),
    [bx, bz] = ringPoint(angle, endRadius);
  const blockCount = heights.length;
  const wallYaw = yawAlong(ax, az, bx, bz);
  const blockLength = (endRadius - startRadius) / blockCount;
  for (let i = 0; i < blockCount; i++) {
    if (i === gapAt) continue;
    const progress = (i + 0.5) / blockCount;
    const px = ax + (bx - ax) * progress,
      pz = az + (bz - az) * progress;
    const baseY = lowestGroundUnder(px, pz, 1) - 0.4;
    const height = heights[i];
    stoneBatch.box(
      blockLength + 0.04,
      height + 0.4,
      thickness,
      pickStoneColor(),
      px,
      baseY + (height + 0.4) / 2,
      pz,
      wallYaw,
    );
    staticBox(
      px,
      baseY + (height + 0.4) / 2,
      pz,
      blockLength / 2,
      (height + 0.4) / 2,
      thickness / 2,
      yawQuaternion(wallYaw),
    );
    // the remains of a parapet on the tallest blocks
    if (height > 4.5) {
      const normalX = Math.sin(wallYaw),
        normalZ = Math.cos(wallYaw);
      for (const parapetSide of [-1, 1])
        stoneBatch.box(
          0.8,
          0.9,
          0.45,
          pickStoneColor(),
          px + normalX * parapetSide * (thickness / 2 - 0.2),
          baseY + height + 0.85,
          pz + normalZ * parapetSide * (thickness / 2 - 0.2),
          wallYaw,
        );
    }
    if (rng() < 0.45)
      ivy(
        px + Math.sin(wallYaw) * (thickness / 2 + 0.1),
        baseY + 0.4,
        pz + Math.cos(wallYaw) * (thickness / 2 + 0.1),
        wallYaw,
        Math.min(height, range(1.5, 3.5)),
        blockLength,
      );
    // fallen blocks at its foot
    if (rng() < 0.6) {
      const side = rng() < 0.5 ? -1 : 1;
      const fallenX = px + Math.sin(wallYaw) * side * range(1.4, 2.4),
        fallenZ = pz + Math.cos(wallYaw) * side * range(1.4, 2.4);
      stoneBatch.add(
        new THREE.BoxGeometry(1.0, 0.55, 0.8),
        pickStoneColor(),
        { x: fallenX, y: groundHeight(fallenX, fallenZ) + 0.15, z: fallenZ },
        [range(-0.3, 0.3), rng() * 6, range(-0.3, 0.3)],
      );
    }
  }
  reserve((ax + bx) / 2, (az + bz) / 2, (endRadius - startRadius) / 2 + 1.5);
}
