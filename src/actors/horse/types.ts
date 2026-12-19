// Shared types for the horse's rig: bone-group tags for painting, and a leg's joints.
import * as THREE from 'three';

/** Which bone group a part hangs from: colours are worked out from it (socks per leg, the muzzle on the head...). */
export interface BoneGroupTag {
  kind: 'body' | 'neck' | 'head' | 'ear' | 'leg' | 'tail' | 'mane';
  leg?: number;
}

export interface HorseLeg {
  isFront: boolean;
  side: number;
  pivot: THREE.Group;
  lower: THREE.Group;
  pastern: THREE.Group;
  upperLength: number;
  lowerLength: number;
  neutralHoofZ: number; // neutral hoof z in the root frame
  isPlanted: boolean;
}
