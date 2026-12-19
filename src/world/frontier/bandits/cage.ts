// The prisoner's cage: a barred wooden box on a floor of hay.
import { batch } from '../../../core/batch';
import { pick } from '../../../core/math';
import { reserve } from '../../nature';
import { frontierSpots } from '../spots';
import { WOOD_D, LOGS, HAY, local, minY, vec3, cylinderBetween, propBox } from '../props';
import { pos, toFire, G } from './camp-frame';

function cage(x: number, z: number, rot: number) {
  const y = minY(x, z, 1.4);
  const P = local(x, z, rot);
  const W = 2.4,
    H = 2.3,
    F = 0.3;
  batch.box(W + 0.2, F, W + 0.2, 0x5e4130, x, y + F / 2, z, rot);
  batch.box(W - 0.2, 0.06, W - 0.2, HAY, x, y + F + 0.02, z, rot);
  for (const [lx, lz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const [px, pz] = P((lx * W) / 2, (lz * W) / 2);
    batch.box(0.16, H + 0.1, 0.16, WOOD_D, px, y + F + H / 2, pz, rot);
  }
  // bars on each side, lashed top and bottom
  for (let side = 0; side < 4; side++) {
    const sr = rot + (side * Math.PI) / 2;
    const S = local(x, z, sr);
    for (let i = 1; i < 8; i++) {
      const [px, pz] = S(-W / 2 + (i * W) / 8, W / 2);
      batch.cyl(0.045, 0.05, H, 5, pick(LOGS), px, y + F + H / 2, pz);
    }
    for (const hy of [0.15, H - 0.1]) {
      const [mx, mz] = S(0, W / 2);
      batch.box(W, 0.1, 0.1, WOOD_D, mx, y + F + hy, mz, sr);
    }
    const [mx, mz] = S(0, W / 2);
    propBox(mx, y + F + H / 2, mz, W / 2, H / 2 + F / 2, 0.08, sr);
  }
  for (let i = 0; i < 6; i++) {
    const [ax, az] = P(-W / 2, -W / 2 + (i + 0.5) * (W / 6)),
      [bx, bz] = P(W / 2, -W / 2 + (i + 0.5) * (W / 6));
    cylinderBetween(vec3(ax, y + F + H + 0.05, az), vec3(bx, y + F + H + 0.05, bz), 0.05, WOOD_D, 4);
  }
  // padlock on the door side, a bucket inside, chain
  const [lx, lz] = P(0.4, W / 2 + 0.08);
  batch.box(0.14, 0.18, 0.08, 0x6a6a70, lx, y + F + 1.1, lz, rot);
  const [bx, bz] = P(0.7, -0.6);
  batch.cyl(0.18, 0.14, 0.3, 8, 0x6e4a2e, bx, y + F + 0.15, bz);
  frontierSpots.prisoner.set(x, y + F, z);
  reserve(x, z, 2.2);
}

export function placeCage() {
  const [cx, cz] = pos(G - 2.55, 15);
  cage(cx, cz, toFire(cx, cz));
}
