// Butterflies fluttering over meadows and gardens (one instanced mesh, only the nearby ones move).
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { range, rng } from '../../core/math';
import { heightAt } from '../../world/layout';

// ---------- Butterflies fluttering over meadows and gardens ----------
const BUTTERFLY_COUNT = 120;
let butterflyMesh: THREE.InstancedMesh | null = null;
const butterflies: { home: THREE.Vector3; phase: number; speed: number; isFar: boolean }[] = [];
export function spawnButterflies() {
  const wingGeometry = new THREE.CircleGeometry(0.07, 6)
    .scale(1, 0.8, 1)
    .translate(0.07, 0, 0)
    .rotateX(-Math.PI / 2);
  butterflyMesh = new THREE.InstancedMesh(
    wingGeometry,
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    BUTTERFLY_COUNT * 2,
  );
  butterflyMesh.frustumCulled = false;
  const colors = [0xffd23a, 0xff7a3a, 0xf4f4ff, 0x7ab8ff, 0xff8ad0];
  const meadows: [number, number, number][] = [
    [0, 55, 30],
    [40, 95, 25],
    [-45, 85, 18],
    [30, 10, 40],
    [-60, 30, 30],
    [80, 20, 25],
    [6, 190, 30],
    [-60, 165, 25],
    [190, 20, 30],
  ];
  for (let i = 0; i < BUTTERFLY_COUNT; i++) {
    const [x, z, radius] = meadows[i % meadows.length];
    const angle = rng() * 6.28,
      dist = Math.sqrt(rng()) * radius;
    butterflies.push({
      home: new THREE.Vector3(x + Math.cos(angle) * dist, 0, z + Math.sin(angle) * dist),
      phase: rng() * 100,
      speed: range(0.6, 1.2),
      isFar: false,
    });
    const color = new THREE.Color(colors[i % colors.length]);
    butterflyMesh.setColorAt(i * 2, color);
    butterflyMesh.setColorAt(i * 2 + 1, color);
  }
  scene.add(butterflyMesh);
}
const tempMatrix = new THREE.Matrix4(),
  tempQuat = new THREE.Quaternion(),
  tempEuler = new THREE.Euler(),
  tempVector = new THREE.Vector3(),
  UNIT_SCALE = new THREE.Vector3(1, 1, 1);
const ZERO_SCALE_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);
export function updateButterflies(time: number, playerPos: THREE.Vector3) {
  if (!butterflyMesh) return;
  let hasMoved = false; // all far away and already folded: nothing to upload
  for (let i = 0; i < butterflies.length; i++) {
    const butterfly = butterflies[i];
    // only the ones near the player flutter (and cost anything); the rest fold away
    const isFarAway = Math.abs(butterfly.home.x - playerPos.x) > 75 || Math.abs(butterfly.home.z - playerPos.z) > 75;
    if (isFarAway) {
      if (!butterfly.isFar) {
        butterfly.isFar = true;
        butterflyMesh.setMatrixAt(i * 2, ZERO_SCALE_MATRIX);
        butterflyMesh.setMatrixAt(i * 2 + 1, ZERO_SCALE_MATRIX);
        hasMoved = true;
      }
      continue;
    }
    butterfly.isFar = false;
    hasMoved = true;
    const flightTime = time * butterfly.speed + butterfly.phase;
    const x = butterfly.home.x + Math.sin(flightTime * 0.7) * 2.5 + Math.sin(flightTime * 1.9) * 0.6;
    const z = butterfly.home.z + Math.cos(flightTime * 0.5) * 2.5 + Math.cos(flightTime * 2.3) * 0.6;
    const y = heightAt(x, z) + 0.7 + Math.sin(flightTime * 3.1) * 0.35 + Math.abs(Math.sin(flightTime * 7)) * 0.1;
    const yaw = Math.atan2(Math.cos(flightTime * 0.7) * 0.7, -Math.sin(flightTime * 0.5) * 0.5);
    const flap = Math.sin(time * 22 + butterfly.phase) * 1.1;
    for (let side = 0; side < 2; side++) {
      tempEuler.set(0, yaw, side ? Math.PI - flap : flap, 'YXZ');
      tempQuat.setFromEuler(tempEuler);
      tempMatrix.compose(tempVector.set(x, y, z), tempQuat, UNIT_SCALE);
      butterflyMesh.setMatrixAt(i * 2 + side, tempMatrix);
    }
  }
  if (hasMoved) butterflyMesh.instanceMatrix.needsUpdate = true;
}
