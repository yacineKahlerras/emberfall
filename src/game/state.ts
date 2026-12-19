import * as THREE from 'three';
import type { Player } from '../actors/player';
import type { Enemy } from '../actors/enemies';
import type { Npc } from '../actors/npcs';

/**
 * Shared game state every system reads: the current mode, game time, the player, enemies, NPCs and
 * everything the sword can hit. Also the hit types used by combat.
 */

export interface HitInfo {
  damage: number;
  dir: THREE.Vector3;
  knock: number;
  crit: boolean;
  heavy: boolean;
}

/** Anything the sword can hit. */
export interface Hittable {
  position: THREE.Vector3; // feet
  radius: number;
  height: number;
  canBeHit(): boolean;
  onHit(info: HitInfo): void;
}

export type Mode = 'start' | 'play' | 'dialog' | 'dead' | 'menu';

export const game = {
  mode: 'start' as Mode,
  time: 0,
  player: null as unknown as Player,
  enemies: [] as Enemy[],
  npcs: [] as Npc[],
  targets: [] as Hittable[],
  cameraYaw: Math.PI,
};
