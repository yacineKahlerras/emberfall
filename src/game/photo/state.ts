// Photo mode's live settings (camera orbit, lens, look, the knight) and everything saved on entry to restore on exit.
import * as THREE from 'three';
import { type Mode } from '../state';
import type { Filter, PoseName } from './settings';

export const photo = {
  isActive: false,
  pivot: new THREE.Vector3(),
  orbitYaw: 0,
  orbitPitch: 0.2,
  orbitDistance: 4,
  roll: 0,
  fov: 62,
  filter: 'none' as Filter,
  vignette: 0.12,
  isDepthOfFieldOn: false,
  focusDistance: 5,
  isPlayerHidden: false,
  pose: 'as is' as PoseName,
  isPanelOpen: true,
  framesSinceOpen: 0,
  shouldShoot: false,
};

// ---------------------------------------------------------------- what we restore on the way out
export const beforePhoto = {
  mode: 'play' as Mode,
  cameraPosition: new THREE.Vector3(),
  cameraQuaternion: new THREE.Quaternion(),
  fov: 62,
  vignette: 0.12,
  saturation: 1.12,
  tint: new THREE.Color(),
  exposure: 1,
  time: 0,
  daySpeed: 1,
  playerVisible: true,
  bones: [] as {
    object: THREE.Object3D;
    position: THREE.Vector3;
    quaternion: THREE.Quaternion;
    scale: THREE.Vector3;
    visible: boolean;
  }[],
  modelState: null as Record<string, unknown> | null,
  isPosed: false,
};
