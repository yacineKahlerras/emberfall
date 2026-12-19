import * as THREE from 'three';
import { scene, glowPointsMaterial } from '../../core/engine';
import { range, rng, smoothstep } from '../../core/math';
import { daylight } from '../atmosphere';
import { FOREST_E, FOREST_W, heightAt } from '../layout';
import { isFree } from './spots';
import { isOpenGround } from './open-ground';
import { colorize } from '../../core/batch';
import { addInstancedChunks } from './instancing';

/** Glowing mushrooms and fireflies make the forests feel magical; the fireflies drift and come out at dusk. */

let fireflies: THREE.Points | null = null;
let fireflyMaterial: THREE.ShaderMaterial | null = null;
const FIREFLY_COLOR = new THREE.Color(0xd8ff7a).multiplyScalar(3);
/** Each firefly's resting position (x, y, z triples); they wander around these. */
let fireflyHomePositions = new Float32Array();

export function buildMushroomsAndFireflies() {
  const stem = colorize(new THREE.CylinderGeometry(0.06, 0.09, 0.35, 5).translate(0, 0.17, 0), 0xe8e0d0);
  const stems: THREE.Matrix4[] = [],
    caps: THREE.Matrix4[] = [],
    capTints: THREE.Color[] = [];
  const glowColors = [0x40e0ff, 0xb05cff, 0x5cffb0];
  const matrix = new THREE.Matrix4();
  const fireflyPositions: number[] = [];
  for (const forest of [FOREST_W, FOREST_E]) {
    for (let i = 0; i < 320; i++) {
      const angle = rng() * Math.PI * 2,
        distance = Math.sqrt(rng()) * forest.r;
      const x = forest.x + Math.cos(angle) * distance,
        z = forest.z + Math.sin(angle) * distance;
      if (!isOpenGround(x, z)) continue;
      const y = heightAt(x, z);
      if (i % 2 === 0 && isFree(x, z, 0.3)) {
        const size = range(0.7, 1.8);
        matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(size, size, size));
        stems.push(matrix.clone());
        matrix.compose(
          new THREE.Vector3(x, y + 0.36 * size, z),
          new THREE.Quaternion(),
          new THREE.Vector3(size, size * 0.55, size),
        );
        caps.push(matrix.clone());
        capTints.push(new THREE.Color(glowColors[i % 3]).multiplyScalar(1.3));
      }
      fireflyPositions.push(x, y + range(0.6, 3.5), z);
    }
  }
  addInstancedChunks(
    stem,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
    stems,
    undefined,
    false,
  );
  const capMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.22, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    caps.length,
  );
  caps.forEach((capMatrix, i) => {
    capMesh.setMatrixAt(i, capMatrix);
    capMesh.setColorAt(i, capTints[i]);
  });
  scene.add(capMesh);

  fireflyMaterial = glowPointsMaterial(FIREFLY_COLOR.clone(), 0.35, 22);
  fireflies = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(fireflyPositions, 3)),
    fireflyMaterial,
  );
  fireflyHomePositions = Float32Array.from(fireflyPositions);
  scene.add(fireflies);
}

/** Per frame: fade the fireflies in with the dusk and let them drift. `time` in seconds. */
export function updateNature(time: number, _center?: THREE.Vector3) {
  if (!fireflies || !fireflyMaterial) return;
  // they come out as the light goes: gone in daylight, faint in the forest gloom of late afternoon, full at dusk
  const visibility = Math.max(daylight.night, 1 - smoothstep(0.12, 0.45, daylight.light));
  (fireflyMaterial.uniforms.uColor.value as THREE.Color).copy(FIREFLY_COLOR).multiplyScalar(visibility);
  fireflies.visible = visibility > 0.01;
  if (!fireflies.visible) return;
  const positions = fireflies.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const homeX = fireflyHomePositions[i * 3],
      homeY = fireflyHomePositions[i * 3 + 1],
      homeZ = fireflyHomePositions[i * 3 + 2];
    positions.setXYZ(
      i,
      homeX + Math.sin(time * 0.5 + i) * 0.8,
      homeY + Math.sin(time * 0.9 + i * 1.7) * 0.4,
      homeZ + Math.cos(time * 0.4 + i * 0.7) * 0.8,
    );
  }
  positions.needsUpdate = true;
}
