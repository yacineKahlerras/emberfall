// The lake's shared shader inputs: water level, ground map, rain, sun, and the rings left by leaping fish.
import * as THREE from 'three';
import { KEY_LIGHT_DIR } from '../../core/engine';
import { MARSH_WATER, WORLD_SIZE } from '../layout';

export const WATER_Y = MARSH_WATER;
/** How many fish-leap rings can spread on the water at once. */
export const FISH_RING_SLOTS = 4;
export const lakeUniforms = {
  uLakeGround: { value: null as THREE.Texture | null },
  uLakeSize: { value: WORLD_SIZE },
  uLakeY: { value: WATER_Y },
  uLakeRain: { value: 0 },
  uLakeSun: { value: KEY_LIGHT_DIR },
  // xy = where, z = start time, w = size
  uJumps: { value: Array.from({ length: FISH_RING_SLOTS }, () => new THREE.Vector4(0, 0, -100, 1)) },
};
