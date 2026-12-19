/** The barrow's floor plan: room rectangles, doorway and stair sizes, the way in and out. North (-Z) is deeper. */
import * as THREE from 'three';

export const WALL_THICKNESS = 1; // wall thickness
export const HALL = { x0: -5, x1: 5, z0: -406, z1: -392, h: 7.5 };
export const NICHE_CORRIDOR = { x0: -2.5, x1: 2.5, z0: -425, z1: -407, spring: 3.2 };
export const OSSUARY = { x0: -11, x1: 11, z0: -446, z1: -426, h: 7 };
export const TRAP_CORRIDOR = { x0: -2.5, x1: 2.5, z0: -465, z1: -447, spring: 3.2 };
export const ANTECHAMBER = { x0: -7, x1: 7, z0: -478, z1: -466, h: 6 };
export const TOMB = { x0: -10, x1: 10, z0: -497, z1: -479, h: 8 };
export const DOORWAY_WIDTH = 3.6,
  DOORWAY_SPRING_HEIGHT = 3.0;
export const STAIR = { x: 2, bottom: -399.6, run: 0.55, rise: 0.32, stepCount: 10 };

/** Where you arrive at the foot of the entry stair, facing into the barrow. */
export const CRYPT_ENTRY = { x: 0, z: -402.5, yaw: Math.PI };
/** The top of the stair: climb out here. */
export const CRYPT_EXIT = new THREE.Vector3(0, 3.2, -393.2);
/** Room centres, for quest markers and debugging. */
export const cryptRooms = {
  hall: new THREE.Vector3(0, 0, -400),
  niches: new THREE.Vector3(0, 0, -416),
  ossuary: new THREE.Vector3(0, 0, -436),
  traps: new THREE.Vector3(0, 0, -456),
  antechamber: new THREE.Vector3(0, 0, -472),
  tomb: new THREE.Vector3(0, 0, -488),
};

/** Width of a room along X. */
export const roomWidth = (bounds: { x0: number; x1: number }) => bounds.x1 - bounds.x0;
