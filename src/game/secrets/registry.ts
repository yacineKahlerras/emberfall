// The list of every Emberling hiding spot, and how many have been found.
import type * as THREE from 'three';
import type { Interactable } from '../interact';

export const SECRET_COUNT = 30;
export type SecretKind = 'stone' | 'cairn';
export interface Secret {
  kind: SecretKind;
  pos: THREE.Vector3;
  root: THREE.Group;
  movingPart: THREE.Object3D; // the stone that tips over, or the cairn's fallen capstone
  glint: THREE.Sprite | null;
  interactable: Interactable;
  found: boolean;
  liftTime: number; // seconds into the reveal animation; -1 when not animating
  glintPhase: number;
}
export const secrets: Secret[] = [];

export const countSecretsFound = () => secrets.filter((s) => s.found).length;
