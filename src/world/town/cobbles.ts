// The cobblestones of the plaza (laid in rings) and of the streets leading out of it, as one instanced mesh.
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { scene } from '../../core/engine';
import { range, rng } from '../../core/math';
import { CITY, heightAt } from '../layout';
import { STREET_ANGLES } from './streets';

// --- Plaza: cobblestones laid in rings around a three-tier fountain ---
export function buildCobbles() {
  const { x: cx, z: cz } = CITY;
  batch.cyl(17.4, 17.6, 0.1, 48, 0x7d7468, cx, 0.0, cz);
  const stoneGeometry = new THREE.CylinderGeometry(0.3, 0.32, 0.1, 7);
  const stones: THREE.Matrix4[] = [],
    tints: THREE.Color[] = [];
  const matrix = new THREE.Matrix4();
  const addStone = (x: number, z: number, size = 1) => {
    // sit on the terrain and tilt with it, so stones never float or poke out on slopes
    const height = heightAt(x, z),
      step = 0.3;
    const groundNormal = new THREE.Vector3(
      heightAt(x - step, z) - heightAt(x + step, z),
      2 * step,
      heightAt(x, z - step) - heightAt(x, z + step),
    ).normalize();
    const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), groundNormal);
    const rotation = tilt.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6));
    matrix.compose(
      new THREE.Vector3(x, height + 0.035 + rng() * 0.015, z),
      rotation,
      new THREE.Vector3(size * range(0.95, 1.15), 0.7, size * range(0.95, 1.15)),
    );
    stones.push(matrix.clone());
    tints.push(new THREE.Color().setHSL(0.07 + range(-0.025, 0.025), range(0.1, 0.2), range(0.4, 0.52)));
  };
  for (let radius = 4.2; radius < 17; radius += 0.62) {
    const count = Math.floor((Math.PI * 2 * radius) / 0.62);
    const offset = rng();
    for (let i = 0; i < count; i++) {
      const angle = ((i + offset) / count) * Math.PI * 2;
      addStone(cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius);
    }
  }
  // cobbled streets out of the plaza
  for (const angle of STREET_ANGLES) {
    for (let radius = 17; radius < 44; radius += 0.62) {
      for (let k = -3; k <= 3; k++) {
        const px = cx + Math.cos(angle) * radius - Math.sin(angle) * k * 0.62 + range(-0.08, 0.08);
        const pz = cz + Math.sin(angle) * radius + Math.cos(angle) * k * 0.62 + range(-0.08, 0.08);
        if (Math.abs(heightAt(px, pz)) > 0.6) continue;
        addStone(px, pz, 0.95);
      }
    }
  }
  const cobbles = new THREE.InstancedMesh(
    stoneGeometry,
    new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
    stones.length,
  );
  stones.forEach((stoneMatrix, i) => {
    cobbles.setMatrixAt(i, stoneMatrix);
    cobbles.setColorAt(i, tints[i]);
  });
  cobbles.receiveShadow = true;
  scene.add(cobbles);
}
