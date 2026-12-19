/** The west facade: a broken gable with the great doorway, a rose window, buttresses and the torn-off doors. */

import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { beamGeometry, fenStone, rand, randRange, randomPick } from '../common';
import { archOutline, extrudeWall, frameToWorld, type Frame } from './arches';
import {
  APEX_HEIGHT,
  CENTER_Z,
  EAVE_HEIGHT,
  FLOOR_Y,
  NORTH_WALL_Z,
  SOUTH_WALL_Z,
  WALL_THICKNESS,
  WEST_WALL_X,
} from './layout';
import { GLASS_COLORS, IRON, STONE_COLORS, TRIM, WOOD_DARK } from './palette';

/** End walls. Shape x runs along -z in the world (rotY = pi/2). */
export function endFrame(x: number): Frame {
  return { x, z: CENTER_Z, rot: Math.PI / 2 };
}

/** The broken top edge of the west gable, from the south eave round to the north side. */
const GABLE_OUTLINE: [number, number][] = [
  [6.45, 0],
  [6.45, EAVE_HEIGHT],
  [0.6, APEX_HEIGHT - 0.3],
  [0.1, APEX_HEIGHT - 0.8],
  [-0.5, APEX_HEIGHT - 0.6],
  [-1.3, 9.7],
  [-2.2, 9.9],
  [-2.9, 8.6],
  [-3.8, 8.3],
  [-4.6, 7.0],
  [-5.4, 7.4],
  [-6.45, 6.6],
];
const ROSE_HEIGHT = 8.0;

/** The gable wall with the door and rose window cut out; returns the height of the door's arch top. */
function buildGableWall(frame: Frame) {
  const outline = new THREE.Shape();
  outline.moveTo(-6.45, 0);
  for (const [x, y] of GABLE_OUTLINE) outline.lineTo(x, y);
  outline.closePath();
  const door = new THREE.Path();
  const doorTop = archOutline(door, 0, 3.0, 0.02, 3.2, 3.0);
  const rose = new THREE.Path();
  rose.absarc(0, ROSE_HEIGHT, 1.15, 0, Math.PI * 2, false);
  outline.holes.push(door, rose);
  fenStone.add(extrudeWall(outline), randomPick(STONE_COLORS), { x: frame.x, y: FLOOR_Y, z: frame.z }, [
    0,
    frame.rot,
    0,
  ]);
  // a moulded frame around the door, stepped in two orders
  for (const [width, depth] of [
    [3.5, WALL_THICKNESS + 0.18],
    [3.9, WALL_THICKNESS + 0.1],
  ] as const) {
    const ring = new THREE.Shape();
    archOutline(ring, 0, width, 0, 3.2, width);
    const inner = new THREE.Path();
    archOutline(inner, 0, width - 0.5, 0.02, 3.2, width - 0.5);
    ring.holes.push(inner);
    const geometry = new THREE.ExtrudeGeometry(ring, { depth, bevelEnabled: false, curveSegments: 10 }).translate(
      0,
      0,
      -depth / 2,
    );
    fenStone.add(geometry, TRIM, { x: frame.x, y: FLOOR_Y, z: frame.z }, [0, frame.rot, 0]);
  }
  return doorTop;
}

// rose window: wedges of glass, some lost, stone spokes and a ring
function buildRoseWindow(frame: Frame) {
  const [roseX, roseZ] = frameToWorld(frame, 0);
  for (let i = 0; i < 8; i++) {
    if (i === 2 || i === 5 || rand() < 0.15) continue;
    const wedge = new THREE.CylinderGeometry(1.1, 1.1, 0.02, 3, 1, false, (i / 8) * Math.PI * 2, Math.PI / 4).rotateX(
      Math.PI / 2,
    );
    batch.add(
      wedge,
      hdrColor(randomPick(GLASS_COLORS), randRange(1.4, 2.0)),
      { x: roseX, y: FLOOR_Y + ROSE_HEIGHT, z: roseZ },
      [0, frame.rot, 0],
      undefined,
      true,
    );
  }
  for (let i = 0; i < 4; i++)
    fenStone.add(
      new THREE.BoxGeometry(2.3, 0.1, WALL_THICKNESS * 0.5),
      TRIM,
      { x: roseX, y: FLOOR_Y + ROSE_HEIGHT, z: roseZ },
      [0, frame.rot, (i / 4) * Math.PI],
    );
  fenStone.add(
    new THREE.CylinderGeometry(0.3, 0.3, WALL_THICKNESS * 0.6, 12).rotateX(Math.PI / 2),
    TRIM,
    { x: roseX, y: FLOOR_Y + ROSE_HEIGHT, z: roseZ },
    [0, frame.rot, 0],
  );
  fenStone.add(new THREE.TorusGeometry(1.2, 0.12, 5, 24), TRIM, { x: roseX, y: FLOOR_Y + ROSE_HEIGHT, z: roseZ }, [
    0,
    frame.rot,
    0,
  ]);
}

// coping on the half of the gable that still stands, and a toppled finial at its foot
function buildCoping(frame: Frame) {
  const eaveEnd = new THREE.Vector3(frame.x, FLOOR_Y + EAVE_HEIGHT + 0.12, CENTER_Z - 6.55),
    apexEnd = new THREE.Vector3(frame.x, FLOOR_Y + APEX_HEIGHT - 0.25, CENTER_Z - 0.7);
  const coping = beamGeometry(eaveEnd, apexEnd, WALL_THICKNESS + 0.25, 0.3);
  fenStone.add(coping.geometry, TRIM, coping.position, coping.rotation);
}

// buttresses flanking the door
function buildDoorButtresses() {
  for (const offsetZ of [-4.3, 4.3]) {
    const height = offsetZ < 0 ? 6.0 : 4.2;
    fenStone.box(
      1.3,
      height,
      1.0,
      randomPick(STONE_COLORS),
      WEST_WALL_X - WALL_THICKNESS / 2 - 0.5,
      FLOOR_Y + height / 2,
      CENTER_Z + offsetZ,
    );
    fenStone.add(
      new THREE.BoxGeometry(1.4, 0.25, 1.1),
      TRIM,
      { x: WEST_WALL_X - WALL_THICKNESS / 2 - 0.55, y: FLOOR_Y + height + 0.05, z: CENTER_Z + offsetZ },
      [0, 0, 0.5],
    );
    staticBox(WEST_WALL_X - WALL_THICKNESS / 2 - 0.5, FLOOR_Y + height / 2, CENTER_Z + offsetZ, 0.65, height / 2, 0.5);
  }
}

// colliders beside and over the door
function addFacadeColliders(doorTop: number) {
  const doorNorthZ = CENTER_Z - 1.5,
    doorSouthZ = CENTER_Z + 1.5;
  staticBox(
    WEST_WALL_X,
    FLOOR_Y + EAVE_HEIGHT / 2,
    (NORTH_WALL_Z - WALL_THICKNESS / 2 + doorNorthZ) / 2,
    WALL_THICKNESS / 2,
    EAVE_HEIGHT / 2,
    (doorNorthZ - (NORTH_WALL_Z - WALL_THICKNESS / 2)) / 2,
  );
  staticBox(
    WEST_WALL_X,
    FLOOR_Y + EAVE_HEIGHT / 2,
    (doorSouthZ + SOUTH_WALL_Z + WALL_THICKNESS / 2) / 2,
    WALL_THICKNESS / 2,
    EAVE_HEIGHT / 2,
    (SOUTH_WALL_Z + WALL_THICKNESS / 2 - doorSouthZ) / 2,
  );
  staticBox(
    WEST_WALL_X,
    FLOOR_Y + (doorTop + EAVE_HEIGHT) / 2,
    CENTER_Z,
    WALL_THICKNESS / 2,
    (EAVE_HEIGHT - doorTop) / 2 + 0.3,
    1.5,
  );
}

function buildDoorLeaves() {
  // one door leaf, torn off, leaning against the wall inside
  batch.add(
    new THREE.BoxGeometry(0.12, 3.2, 1.45),
    WOOD_DARK,
    { x: WEST_WALL_X + WALL_THICKNESS / 2 + 0.45, y: FLOOR_Y + 1.55, z: NORTH_WALL_Z + WALL_THICKNESS / 2 + 1.0 },
    [0, 0.15, -0.14],
  );
  for (const y of [0.6, 1.6, 2.6])
    batch.add(
      new THREE.BoxGeometry(0.15, 0.1, 1.5),
      IRON,
      {
        x: WEST_WALL_X + WALL_THICKNESS / 2 + 0.38 + (y - 1.55) * 0.14,
        y: FLOOR_Y + y,
        z: NORTH_WALL_Z + WALL_THICKNESS / 2 + 1.0,
      },
      [0, 0.15, -0.14],
    );
  // the other still hangs from one hinge in the doorway's edge
  batch.add(
    new THREE.BoxGeometry(1.45, 3.0, 0.12),
    WOOD_DARK,
    { x: WEST_WALL_X - 0.15, y: FLOOR_Y + 1.55, z: CENTER_Z + 1.5 + 0.55 },
    [0, -1.25, 0.08],
  );
}

export function westFacade() {
  const frame = endFrame(WEST_WALL_X);
  const doorTop = buildGableWall(frame);
  buildRoseWindow(frame);
  buildCoping(frame);
  buildDoorButtresses();
  addFacadeColliders(doorTop);
  buildDoorLeaves();
}
