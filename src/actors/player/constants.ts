// Tuning numbers for the knight's body: capsule size, speeds, gravity, charge timing and swimming depths.
import * as THREE from 'three';

/** The physics capsule: half the height of its straight middle, and its radius (metres). */
export const CAPSULE_HALF_HEIGHT = 0.5,
  CAPSULE_RADIUS = 0.35;
export const WALK_SPEED = 5.2,
  RUN_SPEED = 9,
  GRAVITY = 28,
  JUMP_SPEED = 9.5;
/** Holding attack: the charge starts after CHARGE_START_TIME seconds and is full at CHARGE_FULL_TIME. */
export const CHARGE_START_TIME = 0.22,
  CHARGE_FULL_TIME = 1.1;
/** Swimming: start past SWIM_START_DEPTH, stand again below SWIM_STOP_DEPTH; feet float SWIM_FLOAT_DEPTH below the surface. */
export const SWIM_START_DEPTH = 1.3,
  SWIM_STOP_DEPTH = 1.1,
  SWIM_FLOAT_DEPTH = 1.1,
  SWIM_SPEED = 2.4,
  SWIM_FAST_SPEED = 4.1;
/** A shared scratch vector for one-off positions (footfalls, dust, splashes). Never hold on to it. */
export const scratchPoint = new THREE.Vector3();
