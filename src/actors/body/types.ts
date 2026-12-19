// Shared types for building bodies: the bone rig, the material kinds parts are sorted into, and skin-weight blends.
import type * as THREE from 'three';

/** The bones every humanoid body is built on (see humanoid/rig.ts). */
export interface Rig {
  root: THREE.Object3D;
  body: THREE.Bone;
  hips: THREE.Bone;
  torso: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  eyes: THREE.Bone;
  /** Lower lip and mouth (opens for speech); plume crest (springs with motion). */
  mouth: THREE.Bone;
  plume: THREE.Bone;
  armR: THREE.Bone;
  armL: THREE.Bone;
  elbowR: THREE.Bone;
  elbowL: THREE.Bone;
  handR: THREE.Bone;
  handL: THREE.Bone;
  legR: THREE.Bone;
  legL: THREE.Bone;
  kneeR: THREE.Bone;
  kneeL: THREE.Bone;
  footR: THREE.Bone;
  footL: THREE.Bone;
}

/** Which merged mesh a part goes into: matte skin and cloth, shiny metal, or unlit glow. */
export type MaterialKind = 'matte' | 'metal' | 'glow' | 'cloth';
/** Smoothly hand a part over to another bone along the part's local Y axis. */
export interface BoneBlend {
  to: THREE.Bone;
  from: number;
  until: number;
  max?: number;
}
