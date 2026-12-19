// The roofed notice board with papers pinned to it.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { pick } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD, WOOD_D, local, yawToward, groundHeight, propBox } from '../props';
import { at } from './frame';

function noticeBoard(x: number, z: number, rot: number) {
  const y = groundHeight(x, z);
  const P = local(x, z, rot);
  for (const s of [-1, 1]) {
    const [px, pz] = P(s * 1.0, 0);
    batch.box(0.16, 2.7, 0.16, WOOD_D, px, y + 1.35, pz, rot);
  }
  batch.box(2.0, 1.3, 0.1, WOOD, x, y + 1.65, z, rot);
  batch.box(2.15, 0.1, 0.14, WOOD_D, x, y + 2.33, z, rot);
  batch.box(2.15, 0.1, 0.14, WOOD_D, x, y + 0.98, z, rot);
  batch.roof(2.5, 0.8, 0.45, 0x6e4a3a, x, y + 2.7, z, rot);
  const papers = [0xf1e6c8, 0xe8dab4, 0xf6efdc];
  for (const [lx, ly, a] of [
    [-0.6, 1.85, 0.06],
    [-0.05, 1.75, -0.04],
    [0.55, 1.9, 0.1],
    [0.3, 1.42, -0.08],
    [-0.45, 1.38, 0.03],
  ]) {
    const [px, pz] = P(lx, 0.06);
    batch.add(new THREE.BoxGeometry(0.38, 0.48, 0.02), pick(papers), { x: px, y: y + ly, z: pz }, [0, rot, a]);
    const [nx, nz] = P(lx, 0.075);
    batch.box(0.04, 0.04, 0.02, 0x8a2a20, nx, y + ly + 0.19, nz, rot);
  }
  propBox(x, y + 1.3, z, 1.1, 1.3, 0.15, rot);
  reserve(x, z, 1.5);
}

export function placeNoticeBoard() {
  const [nbx, nbz] = at(-72, 12.5);
  noticeBoard(nbx, nbz, yawToward(nbx, nbz, 5, nbz));
}
