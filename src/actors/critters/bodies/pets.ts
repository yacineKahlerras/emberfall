// Town pet bodies: dog and cat.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import { rng } from '../../../core/math';
import type { Critter } from '../critter';
import { critterMaterials } from '../materials';
import { capsule, sphere } from '../shapes';

export function buildDog(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, capsule(0.16, 0.42), critterMaterials.tan, 0, 0.5, 0, 1, 1, 1, Math.PI / 2);
  addPart(body, sphere(0.13), critterMaterials.cream, 0, 0.45, 0.22, 1, 0.9, 1);
  head.position.set(0, 0.72, 0.38);
  addPart(head, sphere(0.15), critterMaterials.tan, 0, 0, 0);
  addPart(head, sphere(0.09), critterMaterials.cream, 0, -0.04, 0.14, 0.9, 0.75, 1.2);
  addPart(head, sphere(0.035), critterMaterials.black, 0, -0.01, 0.25);
  for (const sx of [-1, 1]) {
    addPart(head, sphere(0.07), critterMaterials.brown, sx * 0.13, 0.04, -0.03, 0.5, 1.3, 0.9).rotation.z = sx * 0.4;
    addPart(head, sphere(0.025), critterMaterials.black, sx * 0.06, 0.05, 0.13);
  }
  body.add(head);
  critter.addFourLegs(0.09, 0.18, 0.4, 0.045, 0.28, critterMaterials.tan, critterMaterials.cream);
  critter.tail = new THREE.Group();
  critter.tail.position.set(0, 0.6, -0.36);
  addPart(critter.tail, capsule(0.03, 0.22), critterMaterials.tan, 0, 0.12, 0);
  critter.tail.rotation.x = -0.7;
  body.add(critter.tail);
}

export function buildCat(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  const furMaterial = rng() < 0.5 ? critterMaterials.ginger : critterMaterials.dark;
  addPart(body, capsule(0.09, 0.26), furMaterial, 0, 0.26, 0, 1, 1, 1, Math.PI / 2);
  head.position.set(0, 0.38, 0.22);
  addPart(head, sphere(0.09), furMaterial, 0, 0, 0, 1, 0.9, 0.95);
  addPart(head, sphere(0.04), critterMaterials.cream, 0, -0.03, 0.07, 1.2, 0.8, 0.8);
  for (const sx of [-1, 1]) {
    addPart(head, new THREE.ConeGeometry(0.035, 0.08, 4), furMaterial, sx * 0.05, 0.08, -0.01);
    addPart(head, sphere(0.016), critterMaterials.beak, sx * 0.035, 0.015, 0.075);
  }
  body.add(head);
  critter.addFourLegs(0.05, 0.11, 0.2, 0.025, 0.15, furMaterial);
  critter.tail = new THREE.Group();
  critter.tail.position.set(0, 0.3, -0.2);
  addPart(critter.tail, capsule(0.02, 0.28), furMaterial, 0, 0.15, -0.05, 1, 1, 1, -0.4);
  body.add(critter.tail);
}
