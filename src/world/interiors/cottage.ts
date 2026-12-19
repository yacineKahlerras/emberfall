// A family cottage you can walk into: bed, cradle, kitchen hearth with a pot, table, and a chest with a
// little reward.
import * as THREE from 'three';
import { addFlame } from '../structures';
import { buildChest, rewards } from '../../game/interact';
import { buildShell } from './shell';
import type { LocalFrame } from './frame';
import { hearth } from './furniture';
import { TIMBER, TIMBER_DARK } from './palette';

const COTTAGE_WIDTH = 8,
  COTTAGE_DEPTH = 6.6;

/** A family cottage: bed, cradle, kitchen hearth with a pot, table, a chest with a little reward. */
export function buildCottage(x: number, z: number, rot: number, smoke: THREE.Vector3[]) {
  const w = COTTAGE_WIDTH,
    d = COTTAGE_DEPTH;
  const { frame, interior, chimneyTop } = buildShell('Cottage', x, z, rot, w, d, 0xf3ead8, 0x3e5d78);
  smoke.push(chimneyTop);
  const { add, worldPoint } = frame;
  const hw = w / 2,
    hd = d / 2;
  hearth(frame, -hw + 0.6, -0.4);
  // cooking pot on a hook
  add(
    new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65),
    0x2a2a30,
    -hw + 0.95,
    0.75,
    -0.4,
  );
  add(new THREE.TorusGeometry(0.18, 0.02, 4, 12).rotateX(Math.PI / 2), 0x2a2a30, -hw + 0.95, 0.83, -0.4);

  buildBed(frame);
  buildKitchenTable(frame);
  buildCottageDecor(frame);

  const chestPosition = worldPoint(hw - 0.7, 0, hd - 0.8);
  buildChest(chestPosition.x, chestPosition.z, rot - Math.PI / 2, rewards.vitality(5), 'Open the family chest');

  interior.spots = {
    mother: [
      ...worldPoint(-0.6, 0, 1.2)
        .toArray()
        .filter((_, i) => i !== 1),
      rot + 0.6,
    ] as [number, number, number],
    child: [
      ...worldPoint(1.6, 0, -0.6)
        .toArray()
        .filter((_, i) => i !== 1),
      rot - 1.2,
    ] as [number, number, number],
  };
  return interior;
}

// bed with quilt and pillows in the back right corner
function buildBed(frame: LocalFrame) {
  const { box, solid } = frame;
  const hw = COTTAGE_WIDTH / 2,
    hd = COTTAGE_DEPTH / 2;
  solid(1.5, 0.45, 2.2, TIMBER, hw - 1.0, 0.3, -hd + 1.3);
  box(1.4, 0.18, 2.0, 0xf3ead8, hw - 1.0, 0.6, -hd + 1.35);
  box(1.46, 0.12, 1.4, 0x7a3a5a, hw - 1.0, 0.7, -hd + 1.65);
  for (let i = 0; i < 4; i++)
    box(0.35, 0.125, 0.35, [0xb8913a, 0x8a2a4a][i % 2], hw - 1.52 + i * 0.35, 0.71, -hd + 1.2 + (i % 2) * 0.01);
  box(1.2, 0.18, 0.4, 0xffffff, hw - 1.0, 0.76, -hd + 0.5);
  box(1.56, 1.1, 0.12, TIMBER_DARK, hw - 1.0, 0.65, -hd + 0.22);
}

// table, benches, bread and a candle
function buildKitchenTable(frame: LocalFrame) {
  const { box, cyl, add, solid, worldPoint } = frame;
  solid(1.6, 0.08, 0.9, 0x8a5e3a, 0.6, 0.8, 0.6);
  for (const [sx, sz] of [
    [-0.7, -0.35],
    [0.7, -0.35],
    [-0.7, 0.35],
    [0.7, 0.35],
  ])
    box(0.08, 0.78, 0.08, TIMBER, 0.6 + sx, 0.4, 0.6 + sz);
  for (const sz of [-0.75, 0.75]) {
    box(1.5, 0.06, 0.3, 0x7d5839, 0.6, 0.46, 0.6 + sz);
    for (const sx of [-0.6, 0.6]) box(0.06, 0.44, 0.24, TIMBER, 0.6 + sx, 0.22, 0.6 + sz);
  }
  add(new THREE.SphereGeometry(0.16, 8, 6).scale(1.4, 0.7, 1), 0xc08a4a, 0.3, 0.9, 0.5);
  cyl(0.2, 0.2, 0.02, 12, 0xd8d0c0, 0.95, 0.85, 0.7);
  cyl(0.035, 0.035, 0.18, 6, 0xf3ead8, 0.8, 0.93, 0.35);
  const candleTop = worldPoint(0.8, 1.02, 0.35);
  addFlame(candleTop.x, candleTop.y, candleTop.z, false, 0.28);
}

// shelves with crockery, a cradle, a spinning wheel, rug
function buildCottageDecor(frame: LocalFrame) {
  const { box, cyl, add } = frame;
  const hw = COTTAGE_WIDTH / 2,
    hd = COTTAGE_DEPTH / 2;
  box(1.8, 0.06, 0.3, TIMBER, -1.2, 1.7, -hd + 0.3);
  for (let i = 0; i < 5; i++)
    cyl(0.08, 0.06, 0.16, 8, [0xd8d0c0, 0x5a7a9a, 0xb08a5a][i % 3], -1.9 + i * 0.35, 1.81, -hd + 0.3);
  box(0.9, 0.35, 0.55, 0x9a6a42, hw - 2.3, 0.35, -hd + 0.5);
  add(new THREE.TorusGeometry(0.28, 0.03, 4, 12, Math.PI).rotateZ(Math.PI), 0x9a6a42, hw - 2.3, 0.2, -hd + 0.5, [
    0,
    Math.PI / 2,
    0,
  ]);
  add(new THREE.TorusGeometry(0.45, 0.03, 5, 20), 0x7d5839, -hw + 1.0, 0.9, hd - 1.2, [0, Math.PI / 2, 0]);
  box(0.06, 0.9, 0.06, TIMBER, -hw + 1.0, 0.45, hd - 1.2);
  box(2.2, 0.02, 1.4, 0x4a6a3a, 0.4, 0.13, -0.9);
  box(1.9, 0.025, 1.1, 0xc8b27a, 0.4, 0.13, -0.9);
}
