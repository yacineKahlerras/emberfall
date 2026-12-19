// The four shared particle pools every effect draws from (created, and added to the scene, at import time).
import * as THREE from 'three';
import { range } from '../../core/math';
import { ParticlePool } from './particle-pool';

/** Glowing, unlit sparks, flames and embers. */
export const glowPool = new ParticlePool(
  new THREE.OctahedronGeometry(1, 0),
  new THREE.MeshBasicMaterial({ toneMapped: false }),
  1500,
);
/** Lit, shadow-casting chunks: debris, dust, ash flakes. */
export const solidPool = new ParticlePool(
  new THREE.DodecahedronGeometry(0.6, 0),
  new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }),
  600,
  true,
);

/** Soft round puffs: smoke. */
export const softPool = new ParticlePool(
  new THREE.IcosahedronGeometry(1, 1),
  new THREE.MeshStandardMaterial({ roughness: 1, color: 0xffffff }),
  500,
);
/** Water droplets. */
export const waterPool = new ParticlePool(
  new THREE.SphereGeometry(1, 6, 4),
  new THREE.MeshBasicMaterial({ toneMapped: false }),
  400,
);

const randomDirectionVector = new THREE.Vector3();
/** A random unit vector. Returns the same shared vector each call: clone it to keep it. */
export const randomDirection = () => randomDirectionVector.set(range(-1, 1), range(-1, 1), range(-1, 1)).normalize();
