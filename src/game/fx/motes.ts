// Ambient dust motes that drift upward in a box around the camera.
// Note: placing them at import time draws 660 numbers from the world's seeded rng.
import * as THREE from 'three';
import { camera, scene, glowPointsMaterial } from '../../core/engine';
import { range } from '../../core/math';

// ---------- Ambient floating motes around the camera ----------
const MOTE_COUNT = 220;
const motePositions = new Float32Array(MOTE_COUNT * 3);
const moteGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
const motes = new THREE.Points(moteGeometry, glowPointsMaterial(new THREE.Color(1.4, 1.1, 0.7), 0.08, 6));
motes.frustumCulled = false;
scene.add(motes);
for (let i = 0; i < MOTE_COUNT; i++) motePositions.set([range(-20, 20), range(0, 8), range(-20, 20)], i * 3);
let moteTime = 0;
export function updateMotes(dt: number) {
  moteTime += dt;
  const cameraPos = camera.position;
  for (let i = 0; i < MOTE_COUNT; i++) {
    let x = motePositions[i * 3] + Math.sin(moteTime * 0.3 + i) * 0.004;
    let y = motePositions[i * 3 + 1] + 0.12 * dt;
    let z = motePositions[i * 3 + 2] + Math.cos(moteTime * 0.2 + i) * 0.004;
    // wrap around the camera
    if (x - cameraPos.x > 20) x -= 40;
    if (x - cameraPos.x < -20) x += 40;
    if (z - cameraPos.z > 20) z -= 40;
    if (z - cameraPos.z < -20) z += 40;
    if (y - cameraPos.y > 8) y -= 12;
    if (y - cameraPos.y < -4) y += 12;
    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = y;
    motePositions[i * 3 + 2] = z;
  }
  moteGeometry.attributes.position.needsUpdate = true;
}
