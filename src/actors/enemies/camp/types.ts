// Types for camp life: the campfire, its seats, and what an idle bandit can be doing.
import * as THREE from 'three';
import type { Enemy } from '../enemy';
import type { Kind } from '../types';

// ---------- Camp life: before they notice you, bandits live round their fire ----------

/** A spot on a log by the fire; `yaw` faces the fire. */
export interface CampSeat {
  x: number;
  z: number;
  yaw: number;
  seatHeight: number;
  occupant: Enemy | null;
}
/** One campfire and the bandits who idle round it. */
export interface Camp {
  fire: THREE.Vector3;
  seats: CampSeat[];
  members: Enemy[];
  chatterTimer: number; // seconds until someone says something
  patrolPhaseSeed: number; // offsets when gate guards turn round on patrol
}

export type CampActivity = 'sit' | 'sharpen' | 'warm' | 'stretch' | 'patrol' | 'sleep' | 'wake';
/** The kinds that idle at camp. */
export const CAMP_KINDS: Kind[] = ['bandit', 'banditArcher'];
