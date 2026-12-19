// The shared state of a rest in progress: which fire, which phase, the camera's drift and the menu's selection.
import * as THREE from 'three';
import { RAPIER } from '../../core/physics';
import type { Interactable } from '../interact';

export interface Fire {
  name: string;
  pos: THREE.Vector3;
  ground: number;
  it: Interactable;
}
export const fires: Fire[] = [];
export const restFires = fires; // debug / tests

export type Phase = 'off' | 'settle' | 'menu' | 'pass' | 'wake' | 'rise';
export const restState = {
  phase: 'off' as Phase,
  timeInPhase: 0, // seconds in this phase
  fire: null as Fire | null,
  from: new THREE.Vector3(), // where the knight stood
  spot: new THREE.Vector3(), // where he sits
  yaw: 0,
  orbitSway: 0, // camera sway around orbitCenter
  orbitCenter: 0, // centre of the camera's arc around the fire
  orbitSpeed: 0.12,
  cameraBlend: 0,
  selected: 0,
  isNavHeld: false,
  choice: 0,
  clockAtStart: 0, // clock at the start of the pass
  clockSpan: 0, // how far the clock runs
  fireBoost: 0, // the fire flaring
  emberTimer: 0,
  crackleTimer: 0,
  isSwordDown: false,
  hpBefore: 0,
  flaskBefore: 0,
};

/** The rest card and the dark veil over the screen during the time-lapse (built on first use). */
export const restUi = {
  menu: null as HTMLDivElement | null,
  veil: null as HTMLDivElement | null,
};

/** One reusable physics ray for the seat and camera checks. */
export const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

export function setPhase(phase: Phase) {
  restState.phase = phase;
  restState.timeInPhase = 0;
}

export const isResting = () => restState.phase !== 'off';

/** Smooth 0..1 ease in and out. */
export const smoothEase = (progress: number) => progress * progress * (3 - 2 * progress);

export function lerpAngle(a: number, b: number, amount: number) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * amount;
}
