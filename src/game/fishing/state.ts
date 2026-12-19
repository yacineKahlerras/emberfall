// Shared fishing state: the water level, every fishing spot, the current session (phase, timers, fish on the line)
// and scratch vectors reused every frame.
import * as THREE from 'three';
import { MARSH_WATER } from '../../world/layout';
import { type Interactable } from '../interact';
import type { Fish, WaterKind } from './fish-data';

export const WATER_LEVEL = MARSH_WATER; // the lake and the fen sit at the same water level

export interface Spot {
  water: WaterKind;
  stand: THREE.Vector3;
  dir: THREE.Vector3;
  reach: number;
  interactable: Interactable;
}
export const spots: Spot[] = [];

export type FishingPhase = 'off' | 'draw' | 'cast' | 'wait' | 'bite' | 'reel' | 'landed' | 'ready' | 'stow';
export const session = {
  phase: 'off' as FishingPhase,
  timeInPhase: 0, // time in this phase
  spot: null as Spot | null,
  startPosition: new THREE.Vector3(), // where the knight stood when he started
  facingYaw: 0,
  poseBlend: 0, // rod pose blend
  hookPosition: new THREE.Vector3(), // where the bobber lands
  biteAt: 0,
  nibbleTimer: 0,
  fish: null as Fish | null,
  fishSize: 0,
  tension: 0,
  progress: 0,
  surge: 0,
  surgeTimer: 0,
  timeInRed: 0,
  timeSlack: 0,
  reelClickTimer: 0,
  splashTimer: 0,
  bobberPlunge: 0,
  lastHp: 0,
  cameraZoomBefore: 0,
  rodBend: 0,
  isFirstCast: true,
};
export const rodTipPosition = new THREE.Vector3();
export const anchorPoint = new THREE.Vector3();
export const bobberPosition = new THREE.Vector3();
export const scratchPoint = new THREE.Vector3();
export const sidewaysDir = new THREE.Vector3();
