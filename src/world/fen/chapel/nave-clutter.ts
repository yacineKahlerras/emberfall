/** Clutter around the nave's edges (the middle stays clear for the boss): rubble, broken pews, fallen slates. */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { fenStone, ignoreCam, rand, randRange, randomPick } from '../common';
import { CENTER_Z, EAST_WALL_X, FLOOR_Y, INTERIOR, WEST_WALL_X } from './layout';
import { SLATE_COLORS, STONE_COLORS, WOOD, WOOD_DARK } from './palette';

// rubble along the foot of every wall, inside
function scatterRubble() {
  const { west, east, north, south } = INTERIOR;
  for (let i = 0; i < 46; i++) {
    const wall = i % 4;
    let x: number, z: number;
    if (wall < 2) {
      x = randRange(west + 0.3, east - 0.3);
      z = wall === 0 ? north + randRange(0.15, 0.7) : south - randRange(0.15, 0.7);
    } else {
      z = randRange(north + 0.3, south - 0.3);
      x = wall === 2 ? west + randRange(0.15, 0.7) : east - randRange(0.15, 0.5);
      if (wall === 2 && Math.abs(z - CENTER_Z) < 2) continue;
    }
    const size = randRange(0.12, 0.4);
    if (rand() < 0.5)
      fenStone.add(
        new THREE.DodecahedronGeometry(size, 0),
        randomPick(STONE_COLORS),
        { x, y: FLOOR_Y + size * 0.5, z },
        [rand() * 3, rand() * 3, 0],
      );
    else
      fenStone.add(
        new THREE.BoxGeometry(size * 1.8, size, size * 1.1),
        randomPick(STONE_COLORS),
        { x, y: FLOOR_Y + size * 0.45, z },
        [randRange(-0.2, 0.2), rand() * 3, randRange(-0.2, 0.2)],
      );
  }
}

/** A pew at (x, z): `back` is which side its backrest is on (-1/+1), `tip` how far it has tipped over (radians). */
function pew(x: number, z: number, back: number, tip: number) {
  const rot = 0;
  const baseY = FLOOR_Y;
  batch.add(new THREE.BoxGeometry(2.3, 0.07, 0.46), WOOD, { x, y: baseY + 0.46 + Math.sin(tip) * 0.3, z }, [
    0,
    rot,
    tip,
  ]);
  batch.add(
    new THREE.BoxGeometry(2.3, 0.55, 0.06),
    WOOD,
    { x, y: baseY + 0.78 + Math.sin(tip) * 0.3, z: z + back * 0.22 },
    [back * -0.12, rot, tip],
  );
  for (const side of [-1, 1]) {
    const endX = x + side * 1.1,
      drop = side * Math.sin(tip) * 1.1;
    batch.add(new THREE.BoxGeometry(0.07, 0.95, 0.5), WOOD_DARK, { x: endX, y: baseY + 0.47 + drop * 0.5, z }, [
      0,
      0,
      tip,
    ]);
  }
  ignoreCam(staticBox(x, baseY + 0.5, z, 1.15, 0.5, 0.28));
}

// broken pews pushed against the walls at the west end
function placePews() {
  const { north, south } = INTERIOR;
  pew(WEST_WALL_X + 3.0, north + 0.55, -1, 0);
  pew(WEST_WALL_X + 3.2, south - 0.55, 1, 0.22);
  pew(WEST_WALL_X + 5.8, south - 0.6, 1, -0.18);
  // a toppled pew lying on its back against the north wall
  batch.add(
    new THREE.BoxGeometry(2.3, 0.46, 0.07),
    WOOD,
    { x: WEST_WALL_X + 6.0, y: FLOOR_Y + 0.23, z: north + 0.35 },
    [0, 0.08, 0],
  );
  batch.add(
    new THREE.BoxGeometry(2.3, 0.06, 0.55),
    WOOD,
    { x: WEST_WALL_X + 6.0, y: FLOOR_Y + 0.04, z: north + 0.65 },
    [0, 0.08, 0],
  );
}

// loose slates fallen from the roof
function scatterFallenSlates() {
  const { north, south } = INTERIOR;
  for (let i = 0; i < 24; i++) {
    const x = randRange(EAST_WALL_X - 9, EAST_WALL_X - 1),
      z = rand() < 0.75 ? randRange(south - 1.6, south - 0.2) : randRange(north + 0.2, north + 1.2);
    batch.add(
      new THREE.BoxGeometry(randRange(0.25, 0.4), 0.025, randRange(0.18, 0.3)),
      randomPick(SLATE_COLORS),
      { x, y: FLOOR_Y + 0.02, z },
      [randRange(-0.15, 0.15), rand() * 3, randRange(-0.15, 0.15)],
    );
  }
}

export function clutterNave() {
  scatterRubble();
  placePews();
  scatterFallenSlates();
}
