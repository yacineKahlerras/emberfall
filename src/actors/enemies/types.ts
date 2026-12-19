// Shared enemy types: the kinds of enemy, the AI states, attack definitions and spawn options.
import * as THREE from 'three';
import type { SwingName } from '../humanoid';
import type { Enemy } from './enemy';

/** Every kind of enemy. */
export type Kind =
  | 'slime'
  | 'skeleton'
  | 'shieldSkel'
  | 'archer'
  | 'mage'
  | 'wolf'
  | 'spider'
  | 'spiderling'
  | 'golem'
  | 'treant'
  | 'brood'
  | 'bandit'
  | 'banditArcher'
  | 'chief'
  | 'ghoul'
  | 'wraith'
  | 'lich';

/** The AI states (see ai/update.ts for which file handles each). */
export type EnemyState =
  | 'idle'
  | 'alert'
  | 'intro'
  | 'rise'
  | 'chase'
  | 'windup'
  | 'strike'
  | 'recover'
  | 'hurt'
  | 'stagger'
  | 'search'
  | 'return'
  | 'dead'
  | 'dormant';

/**
 * One attack an enemy can choose. Timing: `windup` (telegraph) -> `strike` (the blow) -> `recover`, in seconds.
 * Humanoids also play the `swing` pose track: the windup reaches `swingPeak`, and the hit lands at
 * `swingHitPoint` of the track.
 */
export interface EnemyAttack {
  id: string;
  swing?: SwingName; // humanoid pose track
  minRange: number;
  maxRange: number; // distance band where this attack is chosen
  weight: number; // how likely it is picked among the attacks that fit (0: only reachable by chaining)
  cooldown: number; // seconds before it can be picked again
  windup: number;
  strike: number;
  recover: number;
  swingPeak?: number; // where in the swing track the windup ends (default 0.4)
  swingHitPoint?: number; // where in the swing the windup ends and the blade connects
  turnRate?: number; // turn rate while winding up
  lungeSpeed?: number; // forward speed during the strike
  hopSpeed?: number; // vertical speed at strike start (pounces)
  isPhase2Only?: boolean; // only once the boss is enraged
  isUnblockable?: boolean; // can't be blocked or parried: a red glint instead of a gold one
  chainsInto?: string; // chain straight into another attack
  onStart?(enemy: Enemy): void; // windup begins
  onLand?(enemy: Enemy): void; // the attack lands
  onEachFrame?(enemy: Enemy, dt: number): void; // every windup and strike frame
}

/** Options for spawnEnemy. */
export interface SpawnOpts {
  /** asleep until the player comes close (bosses roar awake) */
  dormant?: boolean;
  /** height to stand at (walls, ledges), instead of the ground */
  y?: number;
  /** turns and shoots but never walks (archers on walls) */
  sentry?: boolean;
  /** bigger, tougher and always carrying loot; left out: a 10% chance for ordinary foes */
  elite?: boolean;
  /** waits under a grave and claws out when the player comes near (ghouls) */
  buried?: boolean;
  /** walks this loop of waypoints when idle */
  patrol?: THREE.Vector3[];
}
