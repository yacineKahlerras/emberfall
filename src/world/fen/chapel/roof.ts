/** The ruined roof: one intact truss, one given way, ridge and purlins, a few slates, fallen timbers; moss hangs from it all. */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { beamGeometry, ignoreCam, rand, randRange, randomPick } from '../common';
import { strandGeometry } from '../geo';
import { APEX_HEIGHT, CENTER_Z, EAST_WALL_X, FLOOR_Y, NORTH_WALL_Z, SOUTH_WALL_Z, WEST_WALL_X } from './layout';
import { SLATE_COLORS, WOOD, WOOD_DARK } from './palette';

// ---------- the ruined roof ----------
/** Moss strands hanging from the timbers, merged into one swaying mesh by buildChapel. */
export const roofMossStrands: THREE.BufferGeometry[] = [];

function beam(a: THREE.Vector3, b: THREE.Vector3, width: number, height: number, color = WOOD) {
  const timber = beamGeometry(a, b, width, height);
  batch.add(timber.geometry, color, timber.position, timber.rotation);
  // moss hangs from the timbers
  const strandSlots = Math.floor(a.distanceTo(b) / 1.3);
  for (let i = 0; i < strandSlots; i++)
    if (rand() < 0.45) {
      const top = a.clone().lerp(b, (i + rand()) / Math.max(1, strandSlots));
      top.y -= height / 2;
      roofMossStrands.push(
        strandGeometry(top, randRange(0.6, 1.8), randRange(0.1, 0.2), 0x8a9670, 0x56633f, i * 7 + top.x),
      );
    }
}

/** A point `y` above the chapel floor. */
const floorPoint = (x: number, y: number, z: number) => new THREE.Vector3(x, FLOOR_Y + y, z);
/** The intact truss, and the one that has given way. */
const INTACT_TRUSS_X = EAST_WALL_X - 8,
  BROKEN_TRUSS_X = EAST_WALL_X - 4;

function buildTrusses() {
  // an intact truss
  const tx = INTACT_TRUSS_X;
  beam(floorPoint(tx, 7.05, NORTH_WALL_Z - 0.2), floorPoint(tx, 7.05, SOUTH_WALL_Z + 0.2), 0.3, 0.34);
  beam(floorPoint(tx, 7.3, NORTH_WALL_Z - 0.5), floorPoint(tx, APEX_HEIGHT - 0.25, CENTER_Z), 0.28, 0.3);
  beam(floorPoint(tx, 7.3, SOUTH_WALL_Z + 0.5), floorPoint(tx, APEX_HEIGHT - 0.25, CENTER_Z), 0.28, 0.3);
  beam(floorPoint(tx, 7.05, CENTER_Z), floorPoint(tx, APEX_HEIGHT - 0.25, CENTER_Z), 0.24, 0.24);
  for (const side of [-1, 1])
    beam(floorPoint(tx, 8.2, CENTER_Z), floorPoint(tx, 9.2, CENTER_Z + side * 3.1), 0.16, 0.16);
  // the next has given way: half a tie beam dangles, one rafter holds
  const tx2 = BROKEN_TRUSS_X;
  beam(floorPoint(tx2, 7.05, NORTH_WALL_Z - 0.2), floorPoint(tx2 + 0.5, 4.1, NORTH_WALL_Z + 4.8), 0.3, 0.34);
  beam(floorPoint(tx2, 7.3, SOUTH_WALL_Z + 0.5), floorPoint(tx2, APEX_HEIGHT - 0.25, CENTER_Z), 0.28, 0.3);
  // ridge and purlins running to the east gable, the north one snapped
  beam(
    floorPoint(tx, APEX_HEIGHT - 0.15, CENTER_Z),
    floorPoint(EAST_WALL_X - 0.4, APEX_HEIGHT - 0.15, CENTER_Z),
    0.24,
    0.26,
  );
  beam(floorPoint(tx, 9.2, CENTER_Z + 3.1), floorPoint(EAST_WALL_X - 0.4, 9.2, CENTER_Z + 3.1), 0.2, 0.22);
  beam(floorPoint(EAST_WALL_X - 0.4, 9.2, CENTER_Z - 3.1), floorPoint(tx2 - 1.2, 9.2, CENTER_Z - 3.1), 0.2, 0.22);
  beam(floorPoint(tx2 - 1.2, 9.2, CENTER_Z - 3.1), floorPoint(tx2 - 2.6, 6.4, CENTER_Z - 2.4), 0.2, 0.22);
}

// common rafters and what is left of the slates on the south slope
function buildSouthSlope() {
  const tx = INTACT_TRUSS_X;
  for (let x = tx + 0.9; x < EAST_WALL_X - 0.5; x += 0.95) {
    if (rand() < 0.25) continue;
    const rafter = beamGeometry(
      floorPoint(x, 7.3, SOUTH_WALL_Z + 0.5),
      floorPoint(x, APEX_HEIGHT - 0.35, CENTER_Z + 0.2),
      0.1,
      0.14,
    );
    batch.add(rafter.geometry, WOOD, rafter.position, rafter.rotation);
  }
  const upSlope = new THREE.Vector3(0, APEX_HEIGHT - 0.25 - 7.3, CENTER_Z - (SOUTH_WALL_Z + 0.5));
  const slopeLength = upSlope.length();
  upSlope.normalize();
  const outward = new THREE.Vector3(0, -upSlope.z, upSlope.y); // outward: up and to the south
  const pitch = Math.atan2(outward.z, outward.y);
  for (let row = 0; row < 8; row++) {
    const distanceUp = 0.4 + row * 0.62;
    if (distanceUp > slopeLength - 0.3) break;
    const x0 = tx + 2.2 + rand() * 1.8 + row * 0.35,
      x1 = EAST_WALL_X - 0.4 - (row > 5 ? rand() * 2 : 0);
    if (x1 - x0 < 0.6) continue;
    const base = floorPoint(0, 7.3, SOUTH_WALL_Z + 0.5)
      .addScaledVector(upSlope, distanceUp)
      .addScaledVector(outward, 0.13);
    batch.add(
      new THREE.BoxGeometry(x1 - x0, 0.05, 0.72),
      randomPick(SLATE_COLORS),
      { x: (x0 + x1) / 2, y: base.y, z: base.z },
      [pitch + randRange(-0.03, 0.03), 0, randRange(-0.01, 0.01)],
    );
  }
}

function buildFallenTimbers() {
  // a fallen rafter leaning from the south wall into the nave, its wall-end still up
  beam(
    floorPoint(WEST_WALL_X + 3.4, 7.0, SOUTH_WALL_Z - 0.2),
    floorPoint(WEST_WALL_X + 5.6, 0.2, SOUTH_WALL_Z - 1.4),
    0.26,
    0.3,
    WOOD_DARK,
  );
  // a tie beam that came down along the north wall
  const fallenA = floorPoint(WEST_WALL_X + 5.2, 0.17, NORTH_WALL_Z + 0.7),
    fallenB = floorPoint(WEST_WALL_X + 11.4, 0.26, NORTH_WALL_Z + 0.66);
  const fallen = beamGeometry(fallenA, fallenB, 0.32, 0.34);
  batch.add(fallen.geometry, WOOD_DARK, fallen.position, fallen.rotation);
  ignoreCam(staticBox((fallenA.x + fallenB.x) / 2, FLOOR_Y + 0.2, (fallenA.z + fallenB.z) / 2, 3.1, 0.18, 0.17));
  // stubs of the lost trusses still wedged in the west wall tops
  for (const x of [WEST_WALL_X + 3.6, WEST_WALL_X + 8.4]) {
    const stub = beamGeometry(
      floorPoint(x, 7.0, SOUTH_WALL_Z + 0.4),
      floorPoint(x + 0.3, 8.1, SOUTH_WALL_Z - 1.4),
      0.26,
      0.3,
    );
    batch.add(stub.geometry, WOOD_DARK, stub.position, stub.rotation);
  }
}

export function roof() {
  buildTrusses();
  buildSouthSlope();
  buildFallenTimbers();
}
