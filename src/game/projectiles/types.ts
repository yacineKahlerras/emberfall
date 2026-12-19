// The shapes of a projectile in flight and of the options for spawning one.
import type * as THREE from 'three';
import type { Hittable } from '../state';

export type ProjectileKind = 'fire' | 'bolt' | 'arrow' | 'bone' | 'rock' | 'web' | 'seed' | 'arcane' | 'frost';

/** A projectile in flight (or an arrow stuck in the ground). */
export interface Projectile {
  kind: ProjectileKind;
  owner: 'player' | 'enemy';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  radius: number;
  splash: number;
  gravity: number;
  life: number;
  model: THREE.Object3D;
  spin: THREE.Vector3;
  homing: Hittable | null;
  source: unknown;
  stuckTimeLeft: number; // arrows stay stuck in the ground for a while
  isDud: boolean; // knocked aside by a shield: tumbles away harmlessly
  restingRotation: THREE.Quaternion | null; // resting orientation of a stuck arrow (it shivers around it)
}

export interface ProjectileOptions {
  kind: ProjectileKind;
  owner: 'player' | 'enemy';
  from: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  radius?: number;
  splash?: number;
  gravity?: number;
  life?: number;
  size?: number;
  homing?: Hittable | null;
  source?: unknown;
}
