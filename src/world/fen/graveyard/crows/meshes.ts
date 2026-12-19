/** The flock's two InstancedMeshes (bodies, wings) and writing each crow's pose into them. */

import * as THREE from 'three';
import { nearGroup } from '../../common';
import { crows } from './crow';
import { crowBodyGeometry, crowWingGeometry } from './shapes';

/** Null until createCrowMeshes() runs. */
export const crowMeshes: { bodies: THREE.InstancedMesh | null; wings: THREE.InstancedMesh | null } = {
  bodies: null,
  wings: null,
};

export function createCrowMeshes() {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  crowMeshes.bodies = new THREE.InstancedMesh(crowBodyGeometry(), material, crows.length);
  crowMeshes.wings = new THREE.InstancedMesh(crowWingGeometry(), material, crows.length * 2);
  for (const mesh of [crowMeshes.bodies, crowMeshes.wings]) {
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    nearGroup.add(mesh);
  }
}

// scratch objects
const bodyMatrix = new THREE.Matrix4(),
  wingMatrix = new THREE.Matrix4(),
  rotation = new THREE.Quaternion(),
  euler = new THREE.Euler(),
  unitScale = new THREE.Vector3(1, 1, 1);
const shoulder = new THREE.Vector3(),
  wingScale = new THREE.Vector3();

// write the instances
export function writeCrowInstances() {
  const { bodies, wings } = crowMeshes;
  crows.forEach((crow, i) => {
    const isFlying = crow.state !== 'perch' && crow.timeInState >= 0;
    euler.set(crow.pitch, crow.yaw, crow.bankAngle, 'YXZ');
    rotation.setFromEuler(euler);
    bodyMatrix.compose(crow.position, rotation, unitScale);
    bodies!.setMatrixAt(i, bodyMatrix);
    const beat = isFlying
      ? crow.flapAmount > 0.5
        ? Math.sin(crow.timeInState * crow.flapRate + crow.phase) * 0.9
        : 0.12 + Math.sin(crow.timeInState * 2 + crow.phase) * 0.05
      : 0;
    for (let wing = 0; wing < 2; wing++) {
      const side = wing ? -1 : 1;
      // folded along the back while perched (a half-open shrug as it lands); spread and beating in flight
      const fold = isFlying ? 0 : 1 - crow.flapAmount * 0.6;
      euler.set(0, side * fold * 1.45, side * (beat + fold * 0.25), 'YXZ');
      rotation.setFromEuler(euler);
      wingMatrix.compose(shoulder.set(side * 0.055, 0.17, 0.03), rotation, wingScale.set(side, 1, 1));
      wings!.setMatrixAt(i * 2 + wing, wingMatrix.premultiply(bodyMatrix));
    }
  });
  bodies!.instanceMatrix.needsUpdate = true;
  wings!.instanceMatrix.needsUpdate = true;
}
