/** State every part of the barrow shares while it is built: the two geometry batches, the cobwebs and the root group. */
import * as THREE from 'three';
import { Batcher } from '../../core/batch';
import { pickR, STONE, cryptStoneMaterial, Webs } from './kit';

export const S = new Batcher(cryptStoneMaterial); // masonry
export const B = new Batcher(); // props, wood, iron, bones, glowing bits
export const webs = new Webs();
export const root = new THREE.Group();
root.name = 'crypt';

export const UP = new THREE.Vector3(0, 1, 0);
export const qY = (a: number) => new THREE.Quaternion().setFromAxisAngle(UP, a);
export const stone = () => pickR(STONE);

/** How many real point lights follow the flames nearest the player. */
export const POOL = 5;
