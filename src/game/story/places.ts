// Where the main quest givers stand. Shared by the objective text (map target) and the people who stand there.
import * as THREE from 'three';
import { CAMP, CITY, GRAVEYARD, HAMLET } from '../../world/layout';

export const ELDER_POSITION = new THREE.Vector3(CITY.x + 2, 0, CITY.z - 6);
export const SMITH_POSITION = new THREE.Vector3(CITY.x + 15.5, 0, CITY.z - 2);
export const HEALER_POSITION = new THREE.Vector3(CITY.x - 15, 0, CITY.z - 1);
export const BRANN_POSITION = new THREE.Vector3(CAMP.x - 1, 0, CAMP.z + 1);
export const REEVE_POSITION = new THREE.Vector3(HAMLET.x + 4.5, 0, HAMLET.z - 3);
export const OSRIC_POSITION = new THREE.Vector3(GRAVEYARD.x - 27, 0, GRAVEYARD.z - 5);
