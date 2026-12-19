// Shared gear types: what the knight has earned (GearState), which merged mesh a part goes into, which bone carries it, and a glint sweep.
import type * as THREE from 'three';

/** Everything the knight's worn gear depends on: hones, armour, bought pieces, level, shards and Emberlings found. */
export interface GearState {
  honeCount: number;
  hasEmberblade: boolean;
  armorTier: number;
  pauldrons: number;
  cloak: number;
  charm: number;
  level: number;
  shardCount: number;
  emberlingCount: number;
}

export type GearMaterialKind = 'metal' | 'matte' | 'gem' | 'glow';
export type GearBoneName = 'torso' | 'hips' | 'armR' | 'armL' | 'head' | 'plume';

/** A glint riding across a newly fitted piece of gear. */
export interface GlintSweep {
  rider: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  time: number;
  duration: number;
  delay: number;
  size: number;
}
