/** The east wall behind the altar: the great three-light window, gable coping, a stone cross, buttresses. */

import * as THREE from 'three';
import { staticBox } from '../../../core/physics';
import { beamGeometry, fenStone, randomPick } from '../common';
import { archOutline, extrudeWall, frameToWorld, type Frame } from './arches';
import { APEX_HEIGHT, CENTER_Z, EAST_WALL_X, EAVE_HEIGHT, FLOOR_Y, WALL_THICKNESS } from './layout';
import { STONE_COLORS, TRIM } from './palette';
import { stainedGlass } from './stained-glass';
import { endFrame } from './west-facade';

/** The great window's opening. */
const GREAT_WINDOW = { width: 2.4, sill: 2.2, spring: 6.0, radius: 2.64 };

function buildGreatWindow(frame: Frame) {
  const { width, sill, spring, radius } = GREAT_WINDOW;
  stainedGlass(frame, 0, width, sill, spring, radius, 2.3, 0.06);
  // mullions splitting the great window into three lights
  for (const localX of [-0.4, 0.4]) {
    const [x, z] = frameToWorld(frame, localX);
    fenStone.box(0.14, spring - sill + 0.6, 0.3, TRIM, x, FLOOR_Y + (sill + spring + 0.6) / 2, z, frame.rot);
  }
  const [windowX, windowZ] = frameToWorld(frame, 0);
  fenStone.box(width + 0.5, 0.2, WALL_THICKNESS + 0.3, TRIM, windowX, FLOOR_Y + sill - 0.1, windowZ, frame.rot);
}

function buildGableTop(frame: Frame) {
  for (const side of [-1, 1]) {
    const eaveEnd = new THREE.Vector3(frame.x, FLOOR_Y + EAVE_HEIGHT + 0.12, CENTER_Z + side * 6.55),
      apexEnd = new THREE.Vector3(frame.x, FLOOR_Y + APEX_HEIGHT + 0.12, CENTER_Z);
    const coping = beamGeometry(eaveEnd, apexEnd, WALL_THICKNESS + 0.25, 0.3);
    fenStone.add(coping.geometry, TRIM, coping.position, coping.rotation);
  }
  // a stone cross on the gable
  fenStone.box(0.2, 1.1, 0.18, TRIM, frame.x, FLOOR_Y + APEX_HEIGHT + 0.75, CENTER_Z);
  fenStone.box(0.18, 0.18, 0.7, TRIM, frame.x, FLOOR_Y + APEX_HEIGHT + 0.95, CENTER_Z);
}

function buildEastButtresses() {
  for (const offsetZ of [-3.6, 3.6]) {
    fenStone.box(
      1.4,
      5.2,
      1.0,
      randomPick(STONE_COLORS),
      EAST_WALL_X + WALL_THICKNESS / 2 + 0.6,
      FLOOR_Y + 2.6,
      CENTER_Z + offsetZ,
    );
    fenStone.add(
      new THREE.BoxGeometry(1.5, 0.25, 1.1),
      TRIM,
      { x: EAST_WALL_X + WALL_THICKNESS / 2 + 0.65, y: FLOOR_Y + 5.25, z: CENTER_Z + offsetZ },
      [0, 0, -0.5],
    );
    staticBox(EAST_WALL_X + WALL_THICKNESS / 2 + 0.6, FLOOR_Y + 2.6, CENTER_Z + offsetZ, 0.7, 2.6, 0.5);
  }
}

export function eastWall() {
  const frame = endFrame(EAST_WALL_X);
  const outline = new THREE.Shape();
  outline.moveTo(-6.45, 0);
  outline.lineTo(6.45, 0);
  outline.lineTo(6.45, EAVE_HEIGHT);
  outline.lineTo(0, APEX_HEIGHT);
  outline.lineTo(-6.45, EAVE_HEIGHT);
  outline.closePath();
  const hole = new THREE.Path();
  archOutline(hole, 0, GREAT_WINDOW.width, GREAT_WINDOW.sill, GREAT_WINDOW.spring, GREAT_WINDOW.radius);
  outline.holes.push(hole);
  fenStone.add(extrudeWall(outline), randomPick(STONE_COLORS), { x: frame.x, y: FLOOR_Y, z: frame.z }, [
    0,
    frame.rot,
    0,
  ]);
  buildGreatWindow(frame);
  buildGableTop(frame);
  buildEastButtresses();
  staticBox(EAST_WALL_X, FLOOR_Y + EAVE_HEIGHT / 2, CENTER_Z, WALL_THICKNESS / 2, EAVE_HEIGHT / 2, 6.45);
}
