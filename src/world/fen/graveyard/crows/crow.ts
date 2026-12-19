/** A crow's state, the flock, and settling crows on their perches. */

import * as THREE from 'three';
import { rand, randRange } from '../../common';

/** Come closer than this (metres) and a perched crow takes off. */
export const SCARE_DISTANCE = 6.5;
/** Circling crows come back once the player is this far from their perch. */
export const CALM_DISTANCE = 11;

export type CrowState = 'perch' | 'flee' | 'wheel' | 'return';
export interface Crow {
  perch: THREE.Vector3;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  pitch: number;
  bankAngle: number;
  state: CrowState;
  /** Seconds since the state began (negative: about to take off, a beat after its neighbour). */
  timeInState: number;
  /** 1 = wings beating, 0 = gliding; while perched, how far the wings are still half open after landing. */
  flapAmount: number;
  flapRate: number;
  lookYaw: number;
  lookTimer: number;
  hopProgress: number;
  phase: number;
  circleCenter: THREE.Vector3;
  circleRadius: number;
  altitude: number;
  circleDirection: number;
}

export const crows: Crow[] = [];

/** Settle `count` crows on a spread of the given perches. */
export function placeCrows(perches: THREE.Vector3[], count: number, center: THREE.Vector3) {
  const pool = perches.slice();
  for (let i = 0; i < count && pool.length; i++) {
    const perch = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    // keep them a few metres apart
    for (let j = pool.length - 1; j >= 0; j--) if (pool[j].distanceTo(perch) < 2.2) pool.splice(j, 1);
    crows.push({
      perch: perch.clone(),
      position: perch.clone(),
      velocity: new THREE.Vector3(),
      yaw: rand() * Math.PI * 2,
      pitch: 0,
      bankAngle: 0,
      state: 'perch',
      timeInState: rand() * 5,
      flapAmount: 0,
      flapRate: randRange(15, 19),
      lookYaw: 0,
      lookTimer: randRange(0.5, 3),
      hopProgress: 0,
      phase: rand() * 100,
      circleCenter: center.clone(),
      circleRadius: randRange(14, 22),
      altitude: randRange(9, 14),
      circleDirection: rand() < 0.5 ? 1 : -1,
    });
  }
}
