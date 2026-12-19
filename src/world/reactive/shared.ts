import * as THREE from 'three';
import { MARSH_WATER } from '../layout';

/** Small constants and helpers shared by the reactive-world pieces (cut grass, ripples, footprints). */

export const WATER_Y = MARSH_WATER; // the lake surface sits at the same level as the fen pools
/** Unseeded randomness: these effects are cosmetic and must not disturb the world's seeded rng. */
export const random = Math.random;
export const randomRange = (min: number, max: number) => min + random() * (max - min);
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const UP = new THREE.Vector3(0, 1, 0);
