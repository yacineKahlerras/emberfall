/** Songbird flocks (data shapes and the shared list): each flock sits on perches near a town spot. */
import * as THREE from 'three';

export const BIRDS_PER_FLOCK = 7;
export interface Bird {
  x: number;
  y: number;
  z: number;
  yaw: number;
  flying: number; // 0 perched, 1 flying
  flightTime: number;
  flightDuration: number;
  takeOffDelay: number;
  peckTimer: number;
  hopTimer: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  midX: number;
  midY: number;
  midZ: number;
  toX: number;
  toY: number;
  toZ: number;
}
export interface Flock {
  centerX: number;
  centerZ: number;
  radius: number;
  perches: THREE.Vector3[];
  birds: Bird[];
  calmTimer: number;
  firstInstance: number;
  isActive: boolean;
}
export const flocks: Flock[] = [];
/** A zero scale: parks a bird instance out of sight. */
export const HIDDEN_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);
