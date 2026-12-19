// Shared types for the knight: damage options and results, the state of each action in progress,
// and the per-frame controls that the update steps pass along.
import type * as THREE from 'three';
import type { MantlePlan } from '../../game/traversal';
import type { MoveName } from './moves';

export interface DamageOpts {
  ranged?: boolean;
  unblockable?: boolean;
  attacker?: { stagger(t: number, riposte?: boolean): void };
  projectile?: string;
}
export type DamageResult = 'hit' | 'blocked' | 'parried' | null;

/** The swing in progress. */
export interface AttackState {
  move: MoveName;
  time: number;
  hitIndex: number;
  isNextQueued: boolean;
  hasWhooshed: boolean;
  spinStart: number;
}
/** A dodge roll in progress. */
export interface RollState {
  progress: number;
  direction: THREE.Vector3;
}
/** A Leap Slam in progress. */
export interface LeapState {
  time: number;
  landedAt: number;
  target: THREE.Vector3;
}
/** A drink from the flask in progress. */
export interface DrinkState {
  time: number;
  healedSoFar: number;
}
/** A haul up onto a ledge in progress. */
export type MantleState = MantlePlan & { time: number; from: THREE.Vector3; hasPlantedHands: boolean };

/** What the controls ask for this frame, and what the knight is allowed to do; filled in step by step. */
export interface PlayerFrame {
  cameraForward: THREE.Vector3;
  cameraRight: THREE.Vector3;
  /** Playing, alive, and hands free. */
  canAct: boolean;
  isRiding: boolean;
  /** canAct and on foot: on horseback no rolls, blocks, flask, abilities or combos. */
  canActOnFoot: boolean;
  /** canActOnFoot, and not swimming or hauling up a ledge. */
  canFight: boolean;
  /** Camera-relative direction the stick / WASD points, normalised (zero when idle). */
  wishDirection: THREE.Vector3;
  /** 0..1 how far the stick is pushed. */
  moveAmount: number;
  /** wishDirection, or the camera's forward when idle. */
  aimDirection: THREE.Vector3;
  /** Rolling, attacking, leaping, drinking or mantling when the frame began. */
  isBusy: boolean;
  /** Sprint held (or toggled on). */
  isRunHeld: boolean;
  /** The horizontal velocity the knight eases toward this frame, and how fast. */
  targetVelocity: THREE.Vector3;
  acceleration: number;
}
