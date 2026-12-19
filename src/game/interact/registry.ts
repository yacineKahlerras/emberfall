// The list of everything the player can use with E; player.ts picks the nearest enabled one.
import type * as THREE from 'three';

/** Things the player can use with E: chests, herbs, shrines, signposts. */
export interface Interactable {
  pos: THREE.Vector3;
  radius: number;
  label: string;
  enabled: boolean;
  use(): void;
}
export const interactables: Interactable[] = [];
