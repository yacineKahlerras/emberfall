// The facts every AI state reads each frame (where the player is) and the movement it asks for.
import * as THREE from 'three';
import { angleDelta, damp } from '../../../core/math';
import type { Enemy } from '../enemy';

export interface AiFrame {
  dt: number;
  /** Flat (y = 0) vector from the enemy to the player. */
  toPlayer: THREE.Vector3;
  distanceToPlayer: number;
  /** The player is alive and the game isn't on its death screen. */
  isPlayerTargetable: boolean;
  /** Enraged bosses move and swing faster: 1.3, otherwise 1. */
  speedFactor: number;
  /** Direction the state wants to walk this frame (scaled by moveSpeed when applied). */
  moveDirection: THREE.Vector3;
  moveSpeed: number;
  /** Camp life already placed the body this frame: skip the character controller. */
  isMovedByCamp: boolean;
}

/** Turn the enemy toward a flat direction at `rate` (higher is snappier). */
export function faceToward(enemy: Enemy, direction: THREE.Vector3, rate: number, dt: number) {
  if (direction.lengthSq() > 1e-6)
    enemy.yaw += angleDelta(enemy.yaw, Math.atan2(direction.x, direction.z)) * damp(rate, dt);
}
