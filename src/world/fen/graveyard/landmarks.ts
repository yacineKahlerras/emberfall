/** Spots in Hollow Rest that other parts of the game need: where the dead rise, and the way into the barrow. */

import * as THREE from 'three';

/** Spots in front of headstones where the dead can claw their way out. */
export const graveSpots: THREE.Vector3[] = [];
/** The mausoleum's black doorway (ground level) and the yaw that faces out of it: the way down into the barrow. */
export const mausoleumDoor = { pos: new THREE.Vector3(), yaw: 0 };
