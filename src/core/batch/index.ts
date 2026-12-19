// Static geometry batching: the Batcher class, the shared default and stone batches, and colour helpers.
// World builders add thousands of pieces to these, then call build() once to merge them into few draw calls.
import * as THREE from 'three';
import { Batcher } from './batcher';
import { stoneMaterial } from './stoneMaterial';

export { Batcher } from './batcher';
export { stoneMaterial } from './stoneMaterial';

export const batch = new Batcher();

/** HDR color (values above 1 glow under bloom). */
export const hdrColor = (hex: number, brightness: number) => new THREE.Color(hex).multiplyScalar(brightness);

export const stoneBatch = new Batcher(stoneMaterial);
