// The tower doorway: jambs, a broken arch, the threshold, and the worn step up to it.
import { stoneBatch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { groundHeight, yawQuaternion } from '../props';
import { TRIM } from './palette';
import type { RuinsSite } from './site';

export function buildDoorway(site: RuinsSite) {
  const { Ro, T, Rm, y0, floorY, D, ring, tang } = site;
  for (const s of [-1, 1]) {
    const a = D + s * 0.27;
    const [jx, jz] = ring(a, Ro + 0.15);
    stoneBatch.box(0.6, 3.6, 1.0, TRIM, jx, floorY + 1.6, jz, tang(a));
  }
  {
    const [lx, lz] = ring(D, Ro + 0.2);
    stoneBatch.box(2.9, 0.55, 0.9, TRIM, lx, floorY + 3.55, lz, tang(D));
    const [kx, kz] = ring(D, Ro + 0.35);
    stoneBatch.box(0.5, 0.75, 0.5, TRIM, kx, floorY + 3.75, kz, tang(D));
    const [hx, hz] = ring(D, Rm);
    stoneBatch.box(2.4, floorY - y0 + 0.4, T + 0.3, TRIM, hx, (floorY + y0 - 0.4) / 2 + 0.01, hz, tang(D));
  }
}

export function buildThresholdStep(site: RuinsSite) {
  const { Ro, floorY, D, ring, tang } = site;
  const [sx, sz] = ring(D, Ro + 0.95);
  const g = groundHeight(sx, sz);
  const top = Math.max(g + 0.05, (floorY + g) / 2);
  stoneBatch.box(2.4, top - g + 0.5, 0.9, TRIM, sx, (top + g - 0.5) / 2, sz, tang(D));
  staticBox(sx, (top + g - 0.5) / 2, sz, 1.2, (top - g + 0.5) / 2, 0.45, yawQuaternion(tang(D)));
}
