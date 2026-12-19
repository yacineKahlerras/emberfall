// Shared types and constants for breakable props: the kinds, their sizes and per-kind limits, and the Prop record.
import * as THREE from 'three';
import type { RAPIER } from '../../core/physics';
import type { Hittable } from '../state';

export type PropKind = 'crate' | 'barrel' | 'pot';
export const PROP_KINDS: PropKind[] = ['crate', 'barrel', 'pot'];
export const RESPAWN_AFTER = 300; // s
export const RESPAWN_DIST = 55; // m: only respawn when the player is at least this far away

/** Most props of each kind (instances in its mesh). */
export const MAX_PROPS_PER_KIND: Record<PropKind, number> = { crate: 90, barrel: 90, pot: 90 };
/** Collider radius and height of each kind at scale 1. */
export const PROP_SIZE: Record<PropKind, { r: number; h: number }> = {
  crate: { r: 0.5, h: 0.8 },
  barrel: { r: 0.44, h: 1 },
  pot: { r: 0.32, h: 0.7 },
};
/** Scales an instance to nothing: how a hidden instance is drawn. */
export const HIDDEN_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);

export interface Prop extends Hittable {
  prop: true;
  kind: PropKind;
  instanceIndex: number; // instance index in its kind's mesh
  x: number;
  z: number;
  y: number;
  yaw: number;
  scale: number;
  broken: boolean;
  /** seconds since it was smashed (counted in 2 s steps) */
  brokenTime: number;
  collider: RAPIER.Collider | null;
}
