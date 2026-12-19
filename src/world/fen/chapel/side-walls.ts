/** The nave's long side walls: bay by bay (whole with a window, or broken down), with buttresses between. */

import * as THREE from 'three';
import { staticBox } from '../../../core/physics';
import { fenStone, rand, randRange, randomPick } from '../common';
import { archOutline, extrudeWall, type Frame } from './arches';
import { WINDOW_SILL, WINDOW_SPRING, WINDOW_WIDTH, type Bay } from './bays';
import { CENTER_X, EAVE_HEIGHT, FLOOR_Y, WALL_THICKNESS, WEST_WALL_X } from './layout';
import { STONE_COLORS, TRIM } from './palette';
import { stainedGlass } from './stained-glass';

// ---------- walls ----------
/** A whole bay: a wall panel pierced by a pointed window, with a cornice and stained glass. */
function wholeBay(frame: Frame, bayX: number, z: number, color: number, glassLoss: number) {
  const outline = new THREE.Shape();
  outline.moveTo(-2.01, 0);
  outline.lineTo(2.01, 0);
  outline.lineTo(2.01, EAVE_HEIGHT);
  outline.lineTo(-2.01, EAVE_HEIGHT);
  outline.closePath();
  const hole = new THREE.Path();
  archOutline(hole, 0, WINDOW_WIDTH, WINDOW_SILL, WINDOW_SPRING, WINDOW_WIDTH);
  outline.holes.push(hole);
  fenStone.add(extrudeWall(outline), color, { x: bayX, y: FLOOR_Y, z });
  // cornice
  fenStone.box(4.02, 0.26, WALL_THICKNESS + 0.3, TRIM, bayX, FLOOR_Y + EAVE_HEIGHT + 0.1, z);
  stainedGlass(frame, 0, WINDOW_WIDTH, WINDOW_SILL, WINDOW_SPRING, WINDOW_WIDTH, randRange(1.3, 1.9), glassLoss);
}

/** A broken bay: the wall below the sill, two ragged piers, a jamb stone, what glass is left, and fallen stones. */
function brokenBay(
  frame: Frame,
  bayX: number,
  z: number,
  outward: number,
  color: number,
  bay: Extract<Bay, { broken: true }>,
) {
  const pierWidth = (2.01 * 2 - WINDOW_WIDTH) / 2;
  fenStone.box(4.02, WINDOW_SILL, WALL_THICKNESS, color, bayX, FLOOR_Y + WINDOW_SILL / 2, z);
  for (const [side, height] of [
    [-1, bay.hL],
    [1, bay.hR],
  ] as const) {
    const pierX = bayX + side * (WINDOW_WIDTH / 2 + pierWidth / 2);
    fenStone.box(pierWidth, height, WALL_THICKNESS, color, pierX, FLOOR_Y + height / 2, z);
    // ragged crown: a few loose courses stepping down toward the gap
    let y = height;
    for (let i = 0; i < 3; i++) {
      const courseWidth = pierWidth * randRange(0.35, 0.7),
        courseHeight = randRange(0.25, 0.5);
      if (rand() < 0.3) break;
      fenStone.box(
        courseWidth,
        courseHeight,
        WALL_THICKNESS * randRange(0.7, 1),
        color,
        pierX + ((side * (pierWidth - courseWidth)) / 2) * randRange(0.3, 1),
        FLOOR_Y + y + courseHeight / 2,
        z + randRange(-0.05, 0.05),
        randRange(-0.08, 0.08),
      );
      y += courseHeight;
    }
  }
  // jamb stones of the lost arch
  fenStone.box(0.22, 0.6, WALL_THICKNESS + 0.06, TRIM, bayX - WINDOW_WIDTH / 2 - 0.08, FLOOR_Y + WINDOW_SILL + 0.3, z);
  if (bay.glassUp > 0)
    stainedGlass(
      frame,
      0,
      WINDOW_WIDTH,
      WINDOW_SILL,
      WINDOW_SPRING,
      WINDOW_WIDTH,
      randRange(1.2, 1.6),
      0.25,
      WINDOW_SILL + bay.glassUp,
    );
  // what fell out lies along the foot of the wall, mostly outside
  for (let i = 0; i < 7; i++) {
    const size = randRange(0.25, 0.55);
    const [x, stoneZ] = [bayX + randRange(-2.2, 2.2), z + outward * randRange(0.7, 1.6) * (i < 5 ? 1 : -0.6)];
    fenStone.add(
      new THREE.BoxGeometry(size * 1.6, size, size),
      randomPick(STONE_COLORS),
      { x, y: FLOOR_Y + size * 0.4, z: stoneZ },
      [randRange(-0.3, 0.3), rand() * 3, randRange(-0.3, 0.3)],
    );
  }
}

// buttresses between the bays
function buttresses(z: number, outward: number, bays: Bay[]) {
  for (let i = 0; i <= bays.length; i++) {
    const buttressX = WEST_WALL_X + i * 4;
    const neighbours = [bays[i - 1], bays[i]].filter(Boolean);
    const isLow = neighbours.some((bay) => bay.broken);
    const lowerHeight = 3.2,
      upperHeight = isLow ? randRange(1.2, 2.2) : 2.8;
    const color = randomPick(STONE_COLORS);
    fenStone.box(
      1.0,
      lowerHeight,
      1.4,
      color,
      buttressX,
      FLOOR_Y + lowerHeight / 2,
      z + outward * (WALL_THICKNESS / 2 + 0.7),
    );
    fenStone.add(
      new THREE.BoxGeometry(1.0, 0.25, 1.55),
      TRIM,
      { x: buttressX, y: FLOOR_Y + lowerHeight + 0.02, z: z + outward * (WALL_THICKNESS / 2 + 0.75) },
      [outward * 0.45, 0, 0],
    );
    fenStone.box(
      0.8,
      upperHeight,
      0.9,
      color,
      buttressX,
      FLOOR_Y + lowerHeight + upperHeight / 2,
      z + outward * (WALL_THICKNESS / 2 + 0.45),
    );
    if (!isLow)
      fenStone.add(
        new THREE.BoxGeometry(0.8, 0.22, 1.1),
        TRIM,
        { x: buttressX, y: FLOOR_Y + lowerHeight + upperHeight + 0.05, z: z + outward * (WALL_THICKNESS / 2 + 0.5) },
        [outward * 0.55, 0, 0],
      );
    staticBox(
      buttressX,
      FLOOR_Y + lowerHeight / 2,
      z + outward * (WALL_THICKNESS / 2 + 0.7),
      0.5,
      lowerHeight / 2,
      0.7,
    );
  }
}

/** A side wall along z; `outward` is -1 for the north wall, +1 for the south. */
export function sideWall(z: number, outward: number, bays: Bay[]) {
  bays.forEach((bay, i) => {
    const bayX = WEST_WALL_X + 2 + i * 4;
    const frame: Frame = { x: bayX, z, rot: 0 };
    const color = randomPick(STONE_COLORS);
    if (!bay.broken) wholeBay(frame, bayX, z, color, bay.glassLoss);
    else brokenBay(frame, bayX, z, outward, color, bay);
    // sill course on the outside
    fenStone.box(4.02, 0.16, 0.25, TRIM, bayX, FLOOR_Y + WINDOW_SILL - 0.08, z + outward * (WALL_THICKNESS / 2 + 0.1));
  });
  buttresses(z, outward, bays);
  // a plain base course and the collider for the whole wall
  fenStone.box(20.9, 0.4, WALL_THICKNESS + 0.25, TRIM, CENTER_X, FLOOR_Y + 0.2, z);
  staticBox(CENTER_X, FLOOR_Y + 4, z, 10.45, 4, WALL_THICKNESS / 2);
}
