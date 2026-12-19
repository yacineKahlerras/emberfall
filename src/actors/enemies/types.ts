// Shared enemy types: the kinds of enemy, the AI states, attack definitions and spawn options.
import type { SwingName } from '../humanoid';
import type { Enemy } from './enemy';
import * as THREE from 'three';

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

export interface EnemyAttack {
  id: string;
  swing?: SwingName; // humanoid pose track
  minRange: number;
  maxRange: number; // distance band where this attack is chosen
  weight: number;
  cooldown: number;
  windup: number;
  strike: number;
  recover: number;
  swingPeak?: number;
  swingHitPoint?: number; // where in the swing the windup ends and the blade connects
  turnRate?: number; // turn rate while winding up
  lungeSpeed?: number; // forward speed during the strike
  hopSpeed?: number; // vertical speed at strike start (pounces)
  isPhase2Only?: boolean; // only once the boss is enraged
  isUnblockable?: boolean; // can't be blocked or parried: a red glint instead of a gold one
  chainsInto?: string; // chain straight into another attack
  onStart?(e: Enemy): void; // windup begins
  onLand?(e: Enemy): void; // the attack lands
  onEachFrame?(e: Enemy, dt: number): void; // every strike frame
}

export interface SpawnOpts {
  dormant?: boolean;
  y?: number;
  sentry?: boolean;
  elite?: boolean;
  buried?: boolean;
  patrol?: THREE.Vector3[];
}
