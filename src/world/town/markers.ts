// World positions the town hands to the particle effects: chimney smoke, the fountain's spout and splashes.
import * as THREE from 'three';

export const smokeSpots: THREE.Vector3[] = [];
export const fountainSpout = new THREE.Vector3();
/** points where the falls land, for splash particles: [x, y, z, ringRadius] */
export const fountainSplash: [number, number, number, number][] = [];
