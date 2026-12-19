/** Candles and skulls on the altar and the dais steps, and the burnt-out iron candelabra flanking it. */

import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { batch } from '../../../core/batch';
import { staticCylinder } from '../../../core/physics';
import { addFlame } from '../../structures';
import { ignoreCam, rand, randRange, randomPick } from '../common';
import { ALTAR_X, CENTER_Z, DAIS_TOP, EAST_WALL_X, FLOOR_Y } from './layout';
import { IRON } from './palette';

/** 'no': a cold wick; 'flame': a flame; 'light': a flame that also casts light. */
type CandleLight = 'no' | 'flame' | 'light';

const WAX_COLORS = [0xd9cfb2, 0xcfc4a4, 0xe2d9c0];
const BONE = 0xd6cdb6;

function candle(x: number, y: number, z: number, height: number, radius: number, lit: CandleLight) {
  batch.cyl(radius, radius * 1.08, height, 7, randomPick(WAX_COLORS), x, y + height / 2, z);
  batch.add(new THREE.CylinderGeometry(radius * 1.8, radius * 2.2, 0.012, 8), 0xd4c9aa, { x, y: y + 0.006, z });
  if (rand() < 0.6)
    batch.add(
      new THREE.SphereGeometry(radius * 0.45, 5, 4),
      0xe0d6bc,
      { x: x + radius * 0.9, y: y + height * randRange(0.4, 0.9), z },
      undefined,
      { x: 0.7, y: 1.6, z: 0.7 },
    );
  batch.cyl(0.004, 0.004, 0.035, 3, 0x1a1410, x, y + height + 0.017, z);
  if (lit !== 'no') addFlame(x, y + height + 0.005, z, lit === 'light', 0.32);
}

function skull(x: number, y: number, z: number, yaw: number) {
  const toWorld = localToWorld(x, z, yaw);
  batch.add(new THREE.SphereGeometry(0.1, 8, 6), BONE, { x, y: y + 0.09, z }, [0, yaw, 0], {
    x: 0.9,
    y: 0.95,
    z: 1.15,
  });
  const [jawX, jawZ] = toWorld(0, 0.07);
  batch.box(0.12, 0.06, 0.09, BONE, jawX, y + 0.03, jawZ, yaw);
  for (const side of [-1, 1]) {
    const [eyeX, eyeZ] = toWorld(side * 0.035, 0.105);
    batch.add(new THREE.SphereGeometry(0.024, 5, 4), 0x16120e, { x: eyeX, y: y + 0.1, z: eyeZ });
  }
}

/** Candles standing on the altar top: [x, z, height, lit]. */
const ALTAR_CANDLES: [number, number, number, CandleLight][] = [
  [ALTAR_X - 0.1, CENTER_Z - 1.15, 0.3, 'flame'],
  [ALTAR_X + 0.25, CENTER_Z - 0.8, 0.16, 'no'],
  [ALTAR_X, CENTER_Z - 0.3, 0.22, 'no'],
  [ALTAR_X + 0.1, CENTER_Z, 0.38, 'light'],
  [ALTAR_X - 0.25, CENTER_Z + 0.35, 0.12, 'no'],
  [ALTAR_X + 0.2, CENTER_Z + 0.75, 0.26, 'no'],
  [ALTAR_X - 0.05, CENTER_Z + 1.15, 0.22, 'flame'],
];

// candles on the altar
export function placeAltarCandles() {
  const altarTopY = DAIS_TOP + 1.22;
  for (const [x, z, height, lit] of ALTAR_CANDLES) candle(x, altarTopY, z, height, randRange(0.035, 0.05), lit);
  skull(ALTAR_X - 0.3, altarTopY, CENTER_Z + 0.6, -Math.PI / 2 + 0.3);
}

// clusters of candles on the dais steps, a few skulls among them
export function placeDaisCandles() {
  for (const side of [-1, 1]) {
    const clusterX = EAST_WALL_X - 4.2,
      clusterZ = CENTER_Z + side * 3.0;
    for (let i = 0; i < 6; i++) {
      const angle = i * 2.4,
        distance = i === 0 ? 0 : randRange(0.15, 0.4);
      candle(
        clusterX + Math.cos(angle) * distance,
        FLOOR_Y + 0.18,
        clusterZ + Math.sin(angle) * distance,
        i === 0 ? 0.42 : randRange(0.08, 0.3),
        randRange(0.035, 0.055),
        i === 0 ? 'flame' : 'no',
      );
    }
    skull(clusterX + 0.5, FLOOR_Y + 0.36, clusterZ - side * 0.6, -Math.PI / 2 - side * 0.4);
  }
}

// iron candelabra, long burnt out, flanking the altar
export function buildCandelabra() {
  for (const side of [-1, 1]) {
    const x = EAST_WALL_X - 3.3,
      z = CENTER_Z + side * 2.1,
      y = FLOOR_Y + 0.36;
    batch.cyl(0.2, 0.26, 0.08, 6, IRON, x, y + 0.04, z);
    batch.cyl(0.025, 0.035, 1.7, 5, IRON, x, y + 0.85, z);
    batch.box(0.04, 0.04, 0.9, IRON, x, y + 1.6, z);
    for (const offsetZ of [-0.45, 0, 0.45]) {
      batch.cyl(0.06, 0.03, 0.06, 6, IRON, x, y + 1.65 + (offsetZ ? 0 : 0.12), z + offsetZ);
      batch.cyl(0.03, 0.03, randRange(0.05, 0.15), 6, 0xd4c9aa, x, y + 1.72 + (offsetZ ? 0 : 0.12), z + offsetZ);
    }
    ignoreCam(staticCylinder(x, y + 0.9, z, 0.9, 0.1));
  }
}
