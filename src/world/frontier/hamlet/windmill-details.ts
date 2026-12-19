// The windmill's small details: the door with its lantern, shuttered lit windows, and flour sacks.
import { batch, hdr, stoneBatch } from '../../../core/batch';
import { rng } from '../../../core/math';
import { WOOD_D, STONE, local, sack } from '../props';
import type { MillFrame } from './windmill-frame';

export function buildMillDoor(mill: MillFrame) {
  const { rot, P, rB, base } = mill;
  // door with an arched frame and a lantern
  const [dx, dz] = P(0, rB - 0.08);
  batch.box(1.5, 2.3, 0.2, STONE, dx, base + 1.1, dz, rot);
  batch.box(1.1, 1.95, 0.24, 0x5c3a22, dx, base + 0.95, dz, rot);
  const [sx_, sz_] = P(0, rB + 0.45);
  stoneBatch.box(1.8, 0.35, 0.9, STONE, sx_, base - 0.17, sz_, rot);
  const [lx, lz] = P(0.95, rB + 0.12);
  batch.box(0.24, 0.32, 0.24, hdr(0xffc46b, 3), lx, base + 2.1, lz, rot, true);
}

export function buildMillWindows(mill: MillFrame) {
  const { x, z, rot, base, rAt } = mill;
  // windows (lit) with shutters, up the tower on different sides
  const win = hdr(0xffb653, 2.2);
  for (const [ang, h] of [
    [0.5, 3.0],
    [-2.1, 4.6],
    [2.6, 8.4],
    [0, 8.6],
  ]) {
    const r = rAt(h) - 0.05;
    const wr = rot + ang;
    const wx = x + Math.sin(wr) * r,
      wz = z + Math.cos(wr) * r;
    batch.box(0.75, 0.95, 0.12, WOOD_D, wx, base + h, wz, wr);
    batch.box(0.55, 0.75, 0.14, win, wx, base + h, wz, wr, true);
    const Q = local(wx, wz, wr);
    for (const s of [-1, 1]) {
      const [px, pz] = Q(s * 0.55, 0.06);
      batch.box(0.3, 0.85, 0.05, 0x3f6f5a, px, base + h, pz, wr + s * 0.35);
    }
  }
}

export function placeFlourSacks(mill: MillFrame) {
  const { P, rB } = mill;
  // sacks of flour by the door
  for (const s of [-1, 1]) {
    const [px, pz] = P(s * 1.5, rB + 0.6);
    sack(px, pz, rng() * 6, 1.1);
  }
}
