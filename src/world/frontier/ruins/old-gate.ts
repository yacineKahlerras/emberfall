// The old gate on the road in: two stone pillars, the lintel fallen beside them.
import * as THREE from 'three';
import { stoneBatch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { reserve } from '../../nature';
import { groundHeight, minY, yawQuaternion, rubble, propBox } from '../props';
import { ST, st, TRIM } from './palette';
import { ivy } from './ivy';
import type { RuinsSite } from './site';

export function buildOldGate(site: RuinsSite) {
  const { D, ring, tang } = site;
  const [gx, gz] = ring(D, 14);
  const r2 = tang(D);
  const lx = Math.cos(r2),
    lz = -Math.sin(r2),
    rx = Math.sin(r2),
    rz = Math.cos(r2);
  const hs = [4.6, 3.1];
  [-1, 1].forEach((o, i) => {
    const px = gx + lx * o * 2.3,
      pz = gz + lz * o * 2.3;
    const by = minY(px, pz, 0.8) - 0.4;
    stoneBatch.box(1.3, hs[i] + 0.4, 1.3, st(), px, by + (hs[i] + 0.4) / 2, pz, r2);
    stoneBatch.box(1.6, 0.6, 1.6, TRIM, px, by + 0.6, pz, r2);
    staticBox(px, by + (hs[i] + 0.4) / 2, pz, 0.65, (hs[i] + 0.4) / 2, 0.65, yawQuaternion(r2));
    if (i === 0) stoneBatch.box(1.5, 0.4, 1.5, TRIM, px, by + hs[i] + 0.55, pz, r2);
    if (i === 0) ivy(px + rx * 0.7, by + 0.4, pz + rz * 0.7, r2, 3.2, 1.2);
  });
  const fx = gx + lx * 3.6 + rx * 1.2,
    fz = gz + lz * 3.6 + rz * 1.2;
  stoneBatch.add(new THREE.BoxGeometry(4.6, 0.6, 0.9), TRIM, { x: fx, y: groundHeight(fx, fz) + 0.18, z: fz }, [
    0.08,
    r2 + 1.2,
    0.1,
  ]);
  propBox(fx, groundHeight(fx, fz) + 0.3, fz, 2.3, 0.3, 0.45, r2 + 1.2);
  rubble(stoneBatch, gx + lx * 2.3, gz + lz * 2.3, 1.6, 8, ST);
  reserve(gx, gz, 4);
}
