// Shared types for the dog: a leg's joints, its behaviour states, and what its brain wants this frame.
import * as THREE from 'three';

export interface DogLeg {
  upper: THREE.Group;
  lower: THREE.Group;
  paw: THREE.Group;
  isFront: boolean;
  side: number;
}

export type DogState = 'follow' | 'idle' | 'explore' | 'zoom' | 'bow' | 'fight';

/** What the brain decided this frame: how fast to go, where to, and what to look at. */
export interface DogIntent {
  wantSpeed: number; // desired speed
  goal: THREE.Vector3 | null;
  lookTarget: THREE.Vector3 | null;
}
