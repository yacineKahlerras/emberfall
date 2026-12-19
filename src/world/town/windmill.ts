// The windmill in the fields south of town, and its turning sails (the town's only per-frame animation).
import * as THREE from 'three';
import { batch, hdrColor } from '../../core/batch';
import { scene } from '../../core/engine';
import { reserve } from '../nature';
import { heightAt } from '../layout';
import { STONE } from './palette';

let windmillBlades: THREE.Group | null = null;

export function windmill(x: number, z: number) {
  const y = heightAt(x, z) - 0.2;
  batch.solidCyl(2.4, 3.2, 9, 8, 0xe8dcc4, x, y + 4.5, z);
  batch.cyl(3.4, 3.4, 0.4, 8, STONE, x, y + 0.2, z);
  batch.cone(3.0, 3.6, 8, 0x8f3c2a, x, y + 10.8, z);
  batch.box(1.1, 1.9, 0.1, 0x5c3a22, x, y + 1.0, z + 3.0);
  batch.box(0.7, 0.8, 0.08, hdrColor(0xffb653, 2.2), x, y + 5.6, z + 2.62, 0, true);
  // blades on a hub facing +Z
  const hub = new THREE.Group();
  hub.position.set(x, y + 8.6, z + 2.9);
  const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.85 });
  const sailMaterial = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.9, side: THREE.DoubleSide });
  hub.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 10).rotateX(Math.PI / 2), woodMaterial));
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.5, 0.18), woodMaterial);
    beam.position.y = 3.3;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 5), sailMaterial);
    cloth.position.set(0.8, 3.6, 0.05);
    arm.add(beam, cloth);
    hub.add(arm);
  }
  hub.traverse((o) => {
    o.castShadow = true;
  });
  scene.add(hub);
  windmillBlades = hub;
  reserve(x, z, 5);
}

/** Things in town that animate every frame. */
export function updateTown(dt: number) {
  if (windmillBlades) windmillBlades.rotation.z += dt * 0.5;
}
