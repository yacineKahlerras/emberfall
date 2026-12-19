// The fish on the line: a tapered body, forked tail, fin and eyes, tinted per species, hanging from its mouth.
import * as THREE from 'three';
import { clamp } from '../../core/math';
import { fishGroup } from './line';

// the fish on the line: a tapered body, a forked tail, fins, an eye; tinted per species with a pale belly
export const fishMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.32,
  metalness: 0.35,
});
const fishMesh = new THREE.Group();
{
  const shadeBellyPale = (geometry: THREE.BufferGeometry) => {
    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const shade = clamp(0.62 - positions.getY(i) * 2.2, 0.38, 1);
      colors.set([shade * 1.25, shade * 1.25, shade * 1.2], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  };
  // body along +X (head), length ~1
  const body = new THREE.SphereGeometry(1, 18, 10);
  const bodyPositions = body.attributes.position;
  for (let i = 0; i < bodyPositions.count; i++) {
    const x = bodyPositions.getX(i);
    const taper = x < 0 ? 1 - Math.pow(-x, 1.6) * 0.55 : 1 - Math.pow(x, 2.2) * 0.25;
    bodyPositions.setXYZ(i, x * 0.44, bodyPositions.getY(i) * 0.13 * taper, bodyPositions.getZ(i) * 0.065 * taper);
  }
  body.computeVertexNormals();
  fishMesh.add(new THREE.Mesh(shadeBellyPale(body), fishMaterial));
  const tail = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.4, 0, 0, -0.6, 0.13, 0, -0.54, 0, 0, -0.4, 0, 0, -0.54, 0, 0, -0.6, -0.12, 0],
      3,
    ),
  );
  tail.computeVertexNormals();
  const tailMesh = new THREE.Mesh(shadeBellyPale(tail), fishMaterial);
  (tailMesh.material as THREE.Material).side = THREE.DoubleSide;
  fishMesh.add(tailMesh);
  const fin = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0.05, 0.11, 0, -0.18, 0.1, 0, -0.08, 0.2, 0], 3),
  );
  fin.computeVertexNormals();
  fishMesh.add(new THREE.Mesh(shadeBellyPale(fin), fishMaterial));
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.2 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), eyeMaterial);
    eye.position.set(0.32, 0.03, 0.045 * side);
    fishMesh.add(eye);
  }
}
export const fishHolder = new THREE.Group(); // origin at the mouth, fish hanging head-up below it
fishMesh.rotation.z = -Math.PI / 2;
fishMesh.position.y = -0.44;
fishHolder.add(fishMesh);
fishHolder.visible = false;
fishGroup.add(fishHolder);
