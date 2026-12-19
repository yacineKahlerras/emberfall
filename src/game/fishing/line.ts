// Everything in the water while fishing (one group): the line from the rod tip and the red-and-white bobber.
import * as THREE from 'three';
import { rodTipPosition } from './state';

export const fishGroup = new THREE.Group(); // everything in the water, only in the scene while fishing
const LINE_POINTS = 28;
const linePositions = new Float32Array(LINE_POINTS * 3);
const lineGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
export const fishingLine = new THREE.Line(
  lineGeometry,
  new THREE.LineBasicMaterial({ color: 0xf2ead6, transparent: true, opacity: 0.85 }),
);
fishingLine.frustumCulled = false;
fishGroup.add(fishingLine);

export const bobber = new THREE.Group();
{
  const red = new THREE.MeshStandardMaterial({ color: 0xd8321e, roughness: 0.4, emissive: 0x3a0800 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.4 });
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), red);
  const bot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.11, 6), red);
  stem.position.y = 0.09;
  bobber.add(top, bot, stem);
  bobber.scale.setScalar(1.4); // readable at ten metres
}
fishGroup.add(bobber);

/** Line from the rod tip to (x,y,z), sagging when slack. */
export function drawLine(to: THREE.Vector3, sag: number) {
  for (let i = 0; i < LINE_POINTS; i++) {
    const u = i / (LINE_POINTS - 1);
    linePositions[i * 3] = rodTipPosition.x + (to.x - rodTipPosition.x) * u;
    linePositions[i * 3 + 1] = rodTipPosition.y + (to.y - rodTipPosition.y) * u - sag * 4 * u * (1 - u) * (1 - u * 0.4);
    linePositions[i * 3 + 2] = rodTipPosition.z + (to.z - rodTipPosition.z) * u;
  }
  lineGeometry.attributes.position.needsUpdate = true;
}
