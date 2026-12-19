// The projectile models: a thrown bone, an arrow, a boulder, and a glowing orb for the magical kinds.
import * as THREE from 'three';
import { glowSprite } from '../fx';
import { PROJECTILE_PALETTES } from './palettes';
import type { ProjectileKind } from './types';

// ---------- Meshes ----------
const boneModel = (() => {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.7 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), material);
  group.add(shaft);
  for (const y of [-0.26, 0.26])
    for (const x of [-0.04, 0.04]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), material);
      knob.position.set(x, y, 0);
      group.add(knob);
    }
  return group;
})();
const arrowModel = (() => {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x6a4a2a }),
  );
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.03, 0.1, 4).rotateX(Math.PI / 2).translate(0, 0, 0.44),
    new THREE.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.8, roughness: 0.4 }),
  );
  const fletchingMaterial = new THREE.MeshStandardMaterial({ color: 0xc0392b, side: THREE.DoubleSide });
  group.add(shaft, tip);
  for (let i = 0; i < 3; i++) {
    const fletching = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.14).translate(0.03, 0, -0.33), fletchingMaterial);
    fletching.rotation.z = (i / 3) * Math.PI * 2;
    group.add(fletching);
  }
  return group;
})();
const rockGeometry = new THREE.DodecahedronGeometry(0.5, 1);
{
  const positions = rockGeometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const vertex = new THREE.Vector3().fromBufferAttribute(positions, i);
    vertex.multiplyScalar(0.8 + Math.sin(vertex.x * 9) * 0.08 + Math.cos(vertex.y * 7 + vertex.z * 5) * 0.1);
    positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  rockGeometry.computeVertexNormals();
}
const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x7c7770, flatShading: true, roughness: 0.95 });

export function createProjectileModel(kind: ProjectileKind, size: number) {
  if (kind === 'arrow') return arrowModel.clone();
  if (kind === 'bone') return boneModel.clone();
  if (kind === 'rock') {
    const rock = new THREE.Mesh(rockGeometry, rockMaterial);
    rock.scale.setScalar(size);
    rock.castShadow = true;
    return rock;
  }
  const palette = PROJECTILE_PALETTES[kind]!;
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(size * 0.55, 1),
    new THREE.MeshBasicMaterial({ color: palette[palette.length - 1].clone(), toneMapped: false }),
  );
  group.add(core, glowSprite(palette[0].clone().multiplyScalar(0.35), size * 4.5));
  if (kind === 'web') core.scale.set(1.2, 1.2, 0.4);
  return group;
}
