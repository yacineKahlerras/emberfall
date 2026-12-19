// The list of walk-in buildings and whether the player is currently indoors.
import * as THREE from 'three';

export interface Interior {
  name: string;
  x: number;
  z: number;
  rot: number;
  /** Half the inside width (local x) and half the inside depth (local z). */
  hw: number;
  hd: number;
  roof: THREE.Group;
  /** Materials of the roof group, faded out together while the player is inside. */
  roofMaterials: THREE.MeshStandardMaterial[];
  /** 0 = roof fully drawn, 1 = roof hidden (player inside). */
  roofFade: number;
  /** world-space spots for NPCs: [x, z, yaw] */
  spots: Record<string, [number, number, number]>;
}

export const interiors: Interior[] = [];
/** true while the player stands inside any interior (the camera tightens up) */
export const indoor = { on: false, blend: 0 };
