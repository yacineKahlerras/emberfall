// The sound of cutting grass (the clippings themselves are shards).
import * as THREE from 'three';
import { sfx3d } from '../../core/audio';

/** The swish of a blade through grass. k 0..1: how much was cut. */
export function playGrassCutSound(pos: THREE.Vector3, k = 1) {
  sfx3d('grassCut', pos, k);
}
