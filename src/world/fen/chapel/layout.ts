/** The Drowned Chapel's dimensions: wall lines, heights, the plinth and steps, the floor level, and key spots. */

import * as THREE from 'three';
import { CHAPEL } from '../../layout';
import { WATER_LEVEL, groundY } from '../common';

export const CENTER_X = CHAPEL.x,
  CENTER_Z = CHAPEL.z;
export const WEST_WALL_X = CENTER_X - 10,
  EAST_WALL_X = CENTER_X + 10; // end walls (west facade with the door, east wall behind the altar)
export const NORTH_WALL_Z = CENTER_Z - 6,
  SOUTH_WALL_Z = CENTER_Z + 6; // side walls
export const WALL_THICKNESS = 0.9,
  EAVE_HEIGHT = 7.2,
  APEX_HEIGHT = 11.4;
export const PLINTH = {
  x0: WEST_WALL_X - 3.4,
  x1: EAST_WALL_X + 1.9,
  z0: NORTH_WALL_Z - 1.7,
  z1: SOUTH_WALL_Z + 1.7,
}; // plinth (with a porch to the west)
export const STEPS_START_X = PLINTH.x0 - 2.1; // the boardwalk ends here; steps climb to the porch

/** Inner faces of the four walls. */
export const INTERIOR = {
  west: WEST_WALL_X + WALL_THICKNESS / 2,
  east: EAST_WALL_X - WALL_THICKNESS / 2,
  north: NORTH_WALL_Z + WALL_THICKNESS / 2,
  south: SOUTH_WALL_Z - WALL_THICKNESS / 2,
};

// floor level: above the water and above every bump of mud under the footprint
function measureFootprintGround() {
  let highest = -Infinity,
    lowest = Infinity;
  for (let x = STEPS_START_X; x <= PLINTH.x1; x += 1)
    for (let z = PLINTH.z0; z <= PLINTH.z1; z += 1) {
      const height = groundY(x, z);
      highest = Math.max(highest, height);
      lowest = Math.min(lowest, height);
    }
  return { highest, lowest };
}
const footprintGround = measureFootprintGround();
/** The lowest ground under the plinth and steps (the foundations go below it). */
export const LOWEST_GROUND = footprintGround.lowest;
export const CHAPEL_FLOOR = Math.round(Math.max(WATER_LEVEL + 0.6, footprintGround.highest + 0.15) * 100) / 100;
export const FLOOR_Y = CHAPEL_FLOOR;

/** Where the boss stands, in front of the altar. */
export const chapelAltar = new THREE.Vector3(EAST_WALL_X - 6, FLOOR_Y, CENTER_Z);
/** Just inside the doorway. */
export const chapelEntrance = new THREE.Vector3(WEST_WALL_X + 1.6, FLOOR_Y, CENTER_Z);
/** Where the main boardwalk must end (the foot of the chapel steps). */
export const CHAPEL_STEPS_FOOT = new THREE.Vector3(STEPS_START_X, 0, CENTER_Z);

/** The altar block's x, and the top of the two-step dais it stands on. */
export const ALTAR_X = EAST_WALL_X - 2.1;
export const DAIS_TOP = FLOOR_Y + 0.36;
