/** Outside the walls: the porch columns (one snapped, its drums in the water), rubble on the ledges, ivy. */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticCylinder } from '../../../core/physics';
import { WATER_LEVEL, fenStone, groundY, rand, randRange, randomPick } from '../common';
import {
  CENTER_Z,
  EAST_WALL_X,
  FLOOR_Y,
  NORTH_WALL_Z,
  PLINTH,
  SOUTH_WALL_Z,
  WALL_THICKNESS,
  WEST_WALL_X,
} from './layout';
import { STONE_COLORS, TRIM } from './palette';

const IVY_COLORS = [0x34482a, 0x3a5230, 0x2f4226];

// ---------- outside: columns, drums in the water, rubble on the plinth, ivy ----------
// the porch columns: one standing to half height, one snapped with its drums in the water
const standingColumn = { x: PLINTH.x0 + 0.8, z: PLINTH.z0 + 0.9 },
  snappedColumn = { x: PLINTH.x0 + 0.8, z: PLINTH.z1 - 0.9 };

function buildPorchColumns() {
  for (const [column, height] of [
    [standingColumn, 3.6],
    [snappedColumn, 0.9],
  ] as const) {
    fenStone.box(1.0, 0.3, 1.0, TRIM, column.x, FLOOR_Y + 0.15, column.z);
    fenStone.add(new THREE.CylinderGeometry(0.36, 0.4, height, 12), randomPick(STONE_COLORS), {
      x: column.x,
      y: FLOOR_Y + 0.3 + height / 2,
      z: column.z,
    });
    if (column === snappedColumn)
      fenStone.add(
        new THREE.DodecahedronGeometry(0.33, 0),
        randomPick(STONE_COLORS),
        { x: column.x + 0.08, y: FLOOR_Y + 0.3 + height, z: column.z },
        [0.4, 0.3, 0],
        { x: 1, y: 0.6, z: 1 },
      );
    staticCylinder(column.x, FLOOR_Y + 0.3 + height / 2, column.z, height / 2 + 0.15, 0.4);
  }
  fenStone.box(1.1, 0.45, 1.1, TRIM, standingColumn.x, FLOOR_Y + 0.3 + 3.6 + 0.2, standingColumn.z, 0.3);
  // drums rolled off the plinth into the water
  for (const [offsetX, offsetZ, yaw] of [
    [-1.6, 1.4, 0.4],
    [-3.0, 2.4, 1.2],
    [-0.4, 2.6, 2.0],
  ]) {
    const x = snappedColumn.x + offsetX,
      z = snappedColumn.z + offsetZ;
    const y = Math.max(groundY(x, z) + 0.34, WATER_LEVEL - 0.2);
    fenStone.add(
      new THREE.CylinderGeometry(0.38, 0.38, 0.9, 12).rotateZ(Math.PI / 2),
      randomPick(STONE_COLORS),
      { x, y, z },
      [0, yaw, randRange(-0.1, 0.1)],
    );
  }
  // a fallen capital lying on the porch
  fenStone.add(
    new THREE.BoxGeometry(1.0, 0.42, 1.0),
    TRIM,
    { x: snappedColumn.x + 1.3, y: FLOOR_Y + 0.2, z: snappedColumn.z - 0.6 },
    [0.15, 0.7, 0.1],
  );
}

// rubble on the ledges and in the shallows
function scatterOutsideRubble() {
  for (let i = 0; i < 40; i++) {
    const side = Math.floor(rand() * 3);
    let x: number, z: number;
    if (side === 0) {
      x = randRange(WEST_WALL_X, EAST_WALL_X);
      z =
        rand() < 0.5
          ? randRange(PLINTH.z0 - 1.5, NORTH_WALL_Z - WALL_THICKNESS / 2 - 0.2)
          : randRange(SOUTH_WALL_Z + WALL_THICKNESS / 2 + 0.2, PLINTH.z1 + 1.5);
    } else if (side === 1) {
      x = randRange(EAST_WALL_X + WALL_THICKNESS / 2 + 0.2, PLINTH.x1 + 1.6);
      z = randRange(PLINTH.z0, PLINTH.z1);
    } else {
      x = randRange(PLINTH.x0 - 1.5, WEST_WALL_X - WALL_THICKNESS / 2 - 0.3);
      z = rand() < 0.5 ? randRange(PLINTH.z0 - 1, CENTER_Z - 2.6) : randRange(CENTER_Z + 2.6, PLINTH.z1 + 1);
    }
    const isOnPlinth = x > PLINTH.x0 && x < PLINTH.x1 && z > PLINTH.z0 && z < PLINTH.z1;
    const base = isOnPlinth ? FLOOR_Y : Math.max(groundY(x, z), WATER_LEVEL - 0.35);
    const size = randRange(0.15, 0.5);
    fenStone.add(
      new THREE.DodecahedronGeometry(size, 0),
      randomPick(STONE_COLORS),
      { x, y: base + size * 0.35, z },
      [rand() * 3, rand() * 3, 0],
      { x: randRange(1, 1.6), y: 0.8, z: 1 },
    );
  }
}

// ivy climbing the outer walls
function growIvy() {
  for (let i = 0; i < 12; i++) {
    const wall = i % 3;
    const height = randRange(1.8, 4.5);
    const color = randomPick(IVY_COLORS);
    if (wall < 2) {
      const z = wall === 0 ? NORTH_WALL_Z - WALL_THICKNESS / 2 - 0.08 : SOUTH_WALL_Z + WALL_THICKNESS / 2 + 0.08;
      batch.add(
        new THREE.IcosahedronGeometry(1, 1),
        color,
        { x: randRange(WEST_WALL_X + 1, EAST_WALL_X - 1), y: FLOOR_Y + height / 2, z },
        undefined,
        { x: randRange(0.8, 1.6), y: height / 2, z: 0.14 },
      );
    } else {
      batch.add(
        new THREE.IcosahedronGeometry(1, 1),
        color,
        { x: EAST_WALL_X + WALL_THICKNESS / 2 + 0.08, y: FLOOR_Y + height / 2, z: CENTER_Z + randRange(-5.5, 5.5) },
        undefined,
        { x: 0.14, y: height / 2, z: randRange(0.8, 1.4) },
      );
    }
  }
}

export function surroundings() {
  buildPorchColumns();
  scatterOutsideRubble();
  growIvy();
}
