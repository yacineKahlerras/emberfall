/** Where every fen tree stands: the per-kind instance lists, filled by addFenTree. */

import * as THREE from 'three';
import { staticCylinder } from '../../../core/physics';
import { reserve } from '../../nature';
import { groundY, ignoreCam, rand, randRange } from '../common';

/** gnarl0..gnarl3 are four different dead oaks (see meshes.ts). */
export type FenTreeKind = 'gnarl0' | 'gnarl1' | 'gnarl2' | 'gnarl3' | 'willow' | 'stump';
export const instancesByKind: Record<FenTreeKind, { matrices: THREE.Matrix4[]; colors: THREE.Color[] }> = {
  gnarl0: { matrices: [], colors: [] },
  gnarl1: { matrices: [], colors: [] },
  gnarl2: { matrices: [], colors: [] },
  gnarl3: { matrices: [], colors: [] },
  willow: { matrices: [], colors: [] },
  stump: { matrices: [], colors: [] },
};

/** Plant one tree (also used by the graveyard). Gets a trunk collider the camera ignores. */
export function addFenTree(
  kind: FenTreeKind,
  x: number,
  z: number,
  scale: number,
  rotY = rand() * Math.PI * 2,
  tilt = 0.06,
) {
  const y = groundY(x, z);
  const rotation = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(randRange(-tilt, tilt), rotY, randRange(-tilt, tilt), 'YXZ'),
  );
  instancesByKind[kind].matrices.push(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y - 0.05, z),
      rotation,
      new THREE.Vector3(scale, scale * randRange(0.9, 1.15), scale),
    ),
  );
  const brightness = randRange(0.85, 1.1);
  instancesByKind[kind].colors.push(
    new THREE.Color(brightness * randRange(0.95, 1.05), brightness, brightness * randRange(0.9, 1.0)),
  );
  const trunkRadius = (kind === 'willow' ? 0.6 : kind === 'stump' ? 0.38 : 0.36) * scale;
  const colliderHalfHeight = kind === 'stump' ? 0.9 : 1.6;
  ignoreCam(staticCylinder(x, y + colliderHalfHeight - 0.2, z, colliderHalfHeight, trunkRadius));
  reserve(x, z, (kind === 'willow' ? 3 : kind === 'stump' ? 0.8 : 1.6) * scale);
}
