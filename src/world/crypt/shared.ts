/** State every part of the barrow shares while it is built: the two geometry batches, the cobwebs and the root group. */
import * as THREE from 'three';
import { Batcher } from '../../core/batch';
import { pickRandom, STONE, cryptStoneMaterial } from './kit';
import { Webs } from './webs';

export const masonryBatch = new Batcher(cryptStoneMaterial); // masonry
export const propBatch = new Batcher(); // props, wood, iron, bones, glowing bits
export const cobwebs = new Webs();
export const cryptRoot = new THREE.Group();
cryptRoot.name = 'crypt';

export const UP_AXIS = new THREE.Vector3(0, 1, 0);
export const yawRotation = (a: number) => new THREE.Quaternion().setFromAxisAngle(UP_AXIS, a);
export const randomStoneColor = () => pickRandom(STONE);

/** How many real point lights follow the flames nearest the player. */
export const LIGHT_POOL_SIZE = 5;
