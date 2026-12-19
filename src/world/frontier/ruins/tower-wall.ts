// The tower's round wall: segments with a jagged, broken top, corbels, arrow slits and ivy; and the standard on top.
import { batch, stoneBatch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, rng, fbm } from '../../../core/math';
import { yawQuaternion, banner } from '../props';
import { st, TRIM, DARK } from './palette';
import { ivy } from './ivy';
import type { RuinsSite } from './site';

/** The highest surviving stretch of wall (where the standard flies). */
export type WallCrown = { a: number; top: number };

export function buildTowerWall(site: RuinsSite): WallCrown {
  const { Ro, T, Rm, y0, floorY, D, angD, ring, tang, ledgeY, breach } = site;
  const N = 26;
  let crown = { a: 0, top: -Infinity };
  for (let i = 0; i < N; i++) {
    const a = D + ((i + 0.5) / N) * Math.PI * 2;
    const k = Math.exp(-((angD(a, breach) / 0.55) ** 2));
    const k2 = Math.exp(-((angD(a, breach - 2.0) / 0.4) ** 2)); // a second, smaller collapse
    let h = 14.2 - (14.2 - (ledgeY - floorY) - 1.25) * k - 3.2 * k2 + fbm(i * 0.9, 3.3) * 2.2;
    h = Math.max(h, ledgeY - floorY + 1.1);
    const top = floorY + h;
    const [px, pz] = ring(a, Rm);
    const w = (2 * Math.PI * Ro) / N + 0.12;
    const r2 = tang(a);
    const isDoor = i === 0 || i === N - 1;
    if (!isDoor && top > crown.top && angD(a, breach) > 1.2) crown = { a, top };
    const bottom = y0 - 0.4;
    if (isDoor) {
      const lintel = floorY + 3.3;
      stoneBatch.box(w, top - lintel, T, st(), px, (lintel + top) / 2, pz, r2);
      staticBox(px, (lintel + top) / 2, pz, w / 2, (top - lintel) / 2, T / 2, yawQuaternion(r2));
    } else {
      stoneBatch.box(w, top - bottom, T, st(), px, (bottom + top) / 2, pz, r2);
      staticBox(px, (bottom + top) / 2, pz, w / 2, (top - bottom) / 2, T / 2, yawQuaternion(r2));
    }
    // jagged crown: a smaller stone or two left standing on top
    if (rng() < 0.7) {
      const [qx, qz] = ring(a + range(-0.05, 0.05), Rm + range(-0.15, 0.15));
      const hh = range(0.3, 0.9);
      stoneBatch.box(
        w * range(0.4, 0.8),
        hh,
        T * range(0.6, 0.9),
        st(),
        qx,
        top + hh / 2 - 0.05,
        qz,
        r2 + range(-0.1, 0.1),
      );
    }
    // corbels and merlons survive only where the wall is near full height
    if (h > 13.2) {
      const [cx, cz] = ring(a, Ro + 0.25);
      stoneBatch.box(w, 0.6, 0.6, TRIM, cx, floorY + 12.7, cz, r2);
      if (i % 2 === 0) {
        const [mx, mz] = ring(a, Ro + 0.05);
        stoneBatch.box(w * 0.8, 1.1, 0.7, st(), mx, top + 0.5, mz, r2);
      }
    }
    // battered plinth and a string course
    const [bx, bz] = ring(a, Ro + 0.3);
    if (!isDoor) stoneBatch.box(w + 0.2, 1.4, 0.9, TRIM, bx, y0 + 0.55, bz, r2);
    if (h > 7.4) {
      const [sx, sz] = ring(a, Ro + 0.08);
      stoneBatch.box(w + 0.05, 0.3, 0.35, TRIM, sx, floorY + 7.0, sz, r2);
    }
    // arrow slits
    if (!isDoor && i % 4 === 1) {
      for (const sy of [2.6, 8.8]) {
        if (sy + 1 > h) continue;
        const [lx, lz] = ring(a, Ro + 0.02);
        batch.box(0.2, 1.3, 0.08, DARK, lx, floorY + sy, lz, r2);
      }
    }
    // ivy creeping up the outside
    if (rng() < 0.4) {
      const [vx, vz] = ring(a, Ro + 0.12);
      ivy(vx, y0 + 0.5, vz, r2, Math.min(h - 0.5, range(3, 8)), w * 1.1);
    }
  }
  return crown;
}

export function raiseStandard(site: RuinsSite, crown: WallCrown) {
  const { Rm, ring, tang } = site;
  const [fx, fz] = ring(crown.a, Rm);
  banner(fx, fz, tang(crown.a), 0x3e4a3a, 3.4, 1.0, 2.2, 'none', crown.top - 0.3);
}
