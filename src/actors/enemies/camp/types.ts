// Types for camp life: the campfire, its seats, and what an idle bandit can be doing.
import type { Enemy } from '../enemy';
import type { Kind } from '../types';
import * as THREE from 'three';

// ---------- Camp life: before they notice you, bandits live round their fire ----------

export interface CampSeat {
  x: number;
  z: number;
  yaw: number;
  y: number;
  taken: Enemy | null;
}
export interface Camp {
  fire: THREE.Vector3;
  seats: CampSeat[];
  members: Enemy[];
  chatterTimer: number;
  patrolPhaseSeed: number;
}

export type CampActivity = 'sit' | 'sharpen' | 'warm' | 'stretch' | 'patrol' | 'sleep' | 'wake';
export const CAMP_KINDS: Kind[] = ['bandit', 'banditArcher'];
