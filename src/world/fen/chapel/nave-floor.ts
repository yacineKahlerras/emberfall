/** The nave's floor: an inlaid ring with faint glowing runes, creeping moss and puddles, heaved flags and cracks. */

import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { fenStone, rand, randRange, randomPick } from '../common';
import { CENTER_X, CENTER_Z, FLOOR_Y, INTERIOR } from './layout';
import { SIGIL_GLOW, STONE_COLORS } from './palette';

const MOSS_COLORS = [0x4a5a32, 0x55663a, 0x3f4c2c];
const PUDDLE = 0x1f2620;

// a ring of dark stone inlaid in the floor, faint runes around it
function buildRuneRing() {
  batch.add(new THREE.RingGeometry(3.3, 3.6, 48).rotateX(-Math.PI / 2), 0x34332f, {
    x: CENTER_X,
    y: FLOOR_Y + 0.012,
    z: CENTER_Z,
  });
  batch.add(new THREE.RingGeometry(2.4, 2.48, 40).rotateX(-Math.PI / 2), 0x3c3a35, {
    x: CENTER_X,
    y: FLOOR_Y + 0.012,
    z: CENTER_Z,
  });
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const x = CENTER_X + Math.cos(angle) * 2.95,
      z = CENTER_Z + Math.sin(angle) * 2.95;
    batch.add(
      new THREE.BoxGeometry(0.09, 0.006, 0.36),
      hdrColor(SIGIL_GLOW, 0.9),
      { x, y: FLOOR_Y + 0.014, z },
      [0, -angle, 0],
      undefined,
      true,
    );
    batch.add(
      new THREE.BoxGeometry(0.22, 0.006, 0.06),
      hdrColor(SIGIL_GLOW, 0.9),
      { x, y: FLOOR_Y + 0.014, z },
      [0, -angle + (i % 2 ? 0.6 : -0.6), 0],
      undefined,
      true,
    );
  }
}

// moss creeping across the flags, dark puddles where water seeps up
function spreadMossAndPuddles() {
  const { west, east, north, south } = INTERIOR;
  for (let i = 0; i < 26; i++) {
    const isNearWall = rand() < 0.7;
    const x = randRange(west + 0.4, east - 3.8),
      z = isNearWall
        ? rand() < 0.5
          ? randRange(north + 0.2, north + 1.6)
          : randRange(south - 1.6, south - 0.2)
        : randRange(north + 1, south - 1);
    const size = randRange(0.4, 1.4);
    const patch = new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
    batch.add(
      patch,
      i % 4 === 0 ? PUDDLE : randomPick(MOSS_COLORS),
      { x, y: FLOOR_Y + 0.008 + i * 0.0003, z },
      [0, rand() * 3, 0],
      { x: size, y: 1, z: size * randRange(0.5, 0.9) },
    );
  }
}

// heaved and cracked flagstones
function heaveFlagstones() {
  const { west, east, north, south } = INTERIOR;
  for (let i = 0; i < 14; i++) {
    const x = randRange(west + 0.5, east - 4),
      z = rand() < 0.5 ? randRange(north + 0.3, north + 1.2) : randRange(south - 1.2, south - 0.3);
    fenStone.add(
      new THREE.BoxGeometry(randRange(0.5, 0.9), 0.1, randRange(0.4, 0.7)),
      randomPick(STONE_COLORS),
      { x, y: FLOOR_Y + 0.03, z },
      [randRange(-0.1, 0.1), rand() * 3, randRange(-0.1, 0.1)],
    );
  }
  for (let i = 0; i < 12; i++) {
    const x = randRange(west + 1, east - 4),
      z = randRange(north + 1, south - 1);
    batch.add(new THREE.BoxGeometry(randRange(0.6, 1.6), 0.004, 0.025), 0x2a2925, { x, y: FLOOR_Y + 0.006, z }, [
      0,
      rand() * 3,
      0,
    ]);
  }
}

export function dressNaveFloor() {
  buildRuneRing();
  spreadMossAndPuddles();
  heaveFlagstones();
}
