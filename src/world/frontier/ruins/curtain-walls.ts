// Fragments of curtain wall running out from the tower, with parapet remains, ivy and fallen blocks.
import * as THREE from 'three';
import { stoneBatch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, rng } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight, minY, yawAlong, yawQuaternion } from '../props';
import { st } from './palette';
import { ivy } from './ivy';
import type { RuinsSite } from './site';

export function buildCurtainWalls(site: RuinsSite) {
  const { Ro, D } = site;
  buildWallRun(site, D + 1.9, Ro - 0.3, 17, [6.2, 5.8, 4.9, 4.1, 2.6, 3.1, 1.6, 0.9]);
  buildWallRun(site, D - 1.75, Ro - 0.3, 15.5, [5.5, 4.6, 2.2, 3.6, 3.0, 1.4], 1.5, 2);
}

function buildWallRun(site: RuinsSite, a: number, r0: number, r1: number, hs: number[], thick = 1.5, gapAt = -1) {
  const { ring } = site;
  const [ax, az] = ring(a, r0),
    [bx, bz] = ring(a, r1);
  const n = hs.length;
  const r2 = yawAlong(ax, az, bx, bz);
  const seg = (r1 - r0) / n;
  for (let i = 0; i < n; i++) {
    if (i === gapAt) continue;
    const t = (i + 0.5) / n;
    const px = ax + (bx - ax) * t,
      pz = az + (bz - az) * t;
    const by = minY(px, pz, 1) - 0.4;
    const h = hs[i];
    stoneBatch.box(seg + 0.04, h + 0.4, thick, st(), px, by + (h + 0.4) / 2, pz, r2);
    staticBox(px, by + (h + 0.4) / 2, pz, seg / 2, (h + 0.4) / 2, thick / 2, yawQuaternion(r2));
    // the remains of a parapet on the tallest blocks
    if (h > 4.5) {
      const nx = Math.sin(r2),
        nz = Math.cos(r2);
      for (const o of [-1, 1])
        stoneBatch.box(
          0.8,
          0.9,
          0.45,
          st(),
          px + nx * o * (thick / 2 - 0.2),
          by + h + 0.85,
          pz + nz * o * (thick / 2 - 0.2),
          r2,
        );
    }
    if (rng() < 0.45)
      ivy(
        px + Math.sin(r2) * (thick / 2 + 0.1),
        by + 0.4,
        pz + Math.cos(r2) * (thick / 2 + 0.1),
        r2,
        Math.min(h, range(1.5, 3.5)),
        seg,
      );
    // fallen blocks at its foot
    if (rng() < 0.6) {
      const side = rng() < 0.5 ? -1 : 1;
      const fx = px + Math.sin(r2) * side * range(1.4, 2.4),
        fz = pz + Math.cos(r2) * side * range(1.4, 2.4);
      stoneBatch.add(new THREE.BoxGeometry(1.0, 0.55, 0.8), st(), { x: fx, y: groundHeight(fx, fz) + 0.15, z: fz }, [
        range(-0.3, 0.3),
        rng() * 6,
        range(-0.3, 0.3),
      ]);
    }
  }
  reserve((ax + bx) / 2, (az + bz) / 2, (r1 - r0) / 2 + 1.5);
}
