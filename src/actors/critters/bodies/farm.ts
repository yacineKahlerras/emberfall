// Farm animal bodies: chicken, sheep, cow, pig, goat and horse.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import { rng } from '../../../core/math';
import type { Critter } from '../critter';
import { critterMaterials } from '../materials';
import { capsule, sphere } from '../shapes';

export function buildChicken(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, sphere(0.16), critterMaterials.white, 0, 0.3, 0, 1, 0.95, 1.25);
  addPart(body, new THREE.ConeGeometry(0.1, 0.2, 6), critterMaterials.white, 0, 0.42, -0.2, 1, 1, 1, -0.6);
  for (const sx of [-1, 1]) addPart(body, sphere(0.09), critterMaterials.cream, sx * 0.14, 0.32, 0, 0.4, 0.8, 1.3);
  head.position.set(0, 0.45, 0.15);
  addPart(head, sphere(0.09), critterMaterials.white, 0, 0, 0);
  addPart(head, new THREE.ConeGeometry(0.035, 0.09, 5), critterMaterials.beak, 0, -0.01, 0.1, 1, 1, 1, Math.PI / 2);
  addPart(head, sphere(0.04), critterMaterials.red, 0, 0.09, 0.02, 0.6, 1, 1.4);
  addPart(head, sphere(0.025), critterMaterials.red, 0, -0.06, 0.07);
  for (const sx of [-1, 1]) addPart(head, sphere(0.015), critterMaterials.black, sx * 0.06, 0.02, 0.06);
  body.add(head);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.06, 0.2, 0);
    addPart(leg, new THREE.CylinderGeometry(0.015, 0.015, 0.2, 4), critterMaterials.orange, 0, -0.1, 0);
    addPart(leg, new THREE.BoxGeometry(0.06, 0.015, 0.08), critterMaterials.orange, 0, -0.2, 0.02);
    body.add(leg);
    critter.legs.push(leg);
  }
}

export function buildSheep(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  // fluffy body from overlapping puffs
  for (const [x, y, z, radius] of [
    [0, 0.62, 0, 0.32],
    [0, 0.66, 0.22, 0.26],
    [0, 0.66, -0.22, 0.27],
    [0.15, 0.72, 0, 0.22],
    [-0.15, 0.72, 0, 0.22],
    [0, 0.82, 0.05, 0.2],
  ]) {
    addPart(body, sphere(radius), critterMaterials.wool, x, y, z);
  }
  head.position.set(0, 0.75, 0.45);
  addPart(head, sphere(0.13), critterMaterials.dark, 0, 0, 0.05, 0.85, 0.9, 1.25);
  addPart(head, sphere(0.12), critterMaterials.wool, 0, 0.1, -0.02, 1, 0.7, 1);
  for (const sx of [-1, 1]) {
    addPart(head, sphere(0.06), critterMaterials.dark, sx * 0.14, 0.03, -0.02, 1.4, 0.5, 0.8);
    addPart(head, sphere(0.02), critterMaterials.white, sx * 0.07, 0.04, 0.17);
  }
  body.add(head);
  critter.addFourLegs(0.13, 0.2, 0.42, 0.05, 0.3, critterMaterials.dark);
}

export function buildCow(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, capsule(0.38, 0.7), critterMaterials.white, 0, 1.05, 0, 1, 1, 1, Math.PI / 2);
  for (const [x, y, z, size] of [
    [0.25, 1.2, 0.2, 0.22],
    [-0.3, 1.05, -0.25, 0.25],
    [0.2, 0.95, -0.4, 0.18],
    [-0.1, 1.35, 0.35, 0.16],
  ]) {
    addPart(body, sphere(size), critterMaterials.black, x, y, z, 0.6, 1, 1.2);
  }
  addPart(body, sphere(0.14), critterMaterials.pink, 0, 0.72, -0.2, 1.2, 0.8, 1);
  head.position.set(0, 1.3, 0.72);
  addPart(head, sphere(0.22), critterMaterials.white, 0, 0, 0.05, 0.9, 0.95, 1.2);
  addPart(head, sphere(0.15), critterMaterials.pink, 0, -0.08, 0.27, 1.1, 0.75, 0.8);
  for (const sx of [-1, 1]) {
    addPart(
      head,
      new THREE.ConeGeometry(0.04, 0.22, 6),
      critterMaterials.cream,
      sx * 0.17,
      0.18,
      -0.02,
      1,
      1,
      1,
      0,
    ).rotation.z = -sx * 0.9;
    addPart(head, sphere(0.07), critterMaterials.white, sx * 0.24, 0.05, -0.05, 1.5, 0.5, 0.8);
    addPart(head, sphere(0.03), critterMaterials.black, sx * 0.11, 0.06, 0.22);
  }
  body.add(head);
  critter.addFourLegs(0.22, 0.4, 0.8, 0.08, 0.45, critterMaterials.white, critterMaterials.dark);
  critter.tail = new THREE.Group();
  critter.tail.position.set(0, 1.15, -0.72);
  addPart(critter.tail, capsule(0.025, 0.5), critterMaterials.white, 0, -0.28, 0);
  body.add(critter.tail);
}

export function buildPig(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, sphere(0.32), critterMaterials.pigPink, 0, 0.42, 0, 0.9, 0.85, 1.35);
  head.position.set(0, 0.48, 0.42);
  addPart(head, sphere(0.18), critterMaterials.pigPink, 0, 0, 0);
  addPart(
    head,
    new THREE.CylinderGeometry(0.08, 0.09, 0.08, 10),
    critterMaterials.pigDark,
    0,
    -0.03,
    0.17,
    1,
    1,
    1,
    Math.PI / 2,
  );
  for (const sx of [-1, 1]) {
    addPart(head, sphere(0.06), critterMaterials.pigPink, sx * 0.12, 0.14, 0, 0.9, 0.4, 1.2).rotation.z = sx * 0.5;
    addPart(head, sphere(0.02), critterMaterials.black, sx * 0.07, 0.05, 0.15);
  }
  body.add(head);
  critter.addFourLegs(0.14, 0.22, 0.26, 0.05, 0.14, critterMaterials.pigPink, critterMaterials.pigDark);
  critter.tail = new THREE.Group();
  critter.tail.position.set(0, 0.5, -0.42);
  addPart(critter.tail, new THREE.TorusGeometry(0.04, 0.012, 5, 10), critterMaterials.pigPink, 0, 0, -0.03);
  body.add(critter.tail);
}

export function buildGoat(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, capsule(0.17, 0.4), critterMaterials.goat, 0, 0.62, 0, 1, 1, 1, Math.PI / 2);
  head.position.set(0, 0.88, 0.36);
  addPart(head, sphere(0.12), critterMaterials.goat, 0, 0, 0.04, 0.8, 0.9, 1.3);
  addPart(head, capsule(0.03, 0.08), critterMaterials.goat, 0, -0.14, 0.08); // beard
  for (const sx of [-1, 1]) {
    addPart(head, capsule(0.022, 0.18), critterMaterials.horn, sx * 0.05, 0.14, -0.06, 1, 1, 1, -0.6);
    addPart(head, sphere(0.05), critterMaterials.goat, sx * 0.12, 0.02, -0.02, 1.4, 0.4, 0.8);
    addPart(head, sphere(0.02), critterMaterials.black, sx * 0.07, 0.04, 0.1);
  }
  body.add(head);
  critter.addFourLegs(0.1, 0.2, 0.5, 0.035, 0.38, critterMaterials.goat, critterMaterials.dark);
}

export function buildHorse(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  const coatMaterial = rng() < 0.5 ? critterMaterials.horse : critterMaterials.tan;
  addPart(body, capsule(0.3, 0.9), coatMaterial, 0, 1.25, 0, 1, 1.05, 1, Math.PI / 2);
  addPart(body, new THREE.BoxGeometry(0.5, 0.08, 0.5), critterMaterials.saddle, 0, 1.55, 0.02);
  const neck = new THREE.Group();
  neck.position.set(0, 1.35, 0.55);
  addPart(neck, capsule(0.14, 0.55), coatMaterial, 0, 0.3, 0.12, 1, 1, 0.8, 0.55);
  addPart(neck, new THREE.BoxGeometry(0.05, 0.6, 0.12), critterMaterials.mane, 0, 0.38, -0.02, 1, 1, 1, 0.55);
  body.add(neck);
  head.position.set(0, 1.95, 0.88);
  addPart(head, capsule(0.11, 0.32), coatMaterial, 0, -0.05, 0.08, 1, 1, 1, Math.PI / 2 + 0.6);
  addPart(head, sphere(0.09), critterMaterials.dark, 0, -0.18, 0.25);
  for (const sx of [-1, 1]) {
    addPart(head, new THREE.ConeGeometry(0.035, 0.12, 5), coatMaterial, sx * 0.07, 0.12, -0.06);
    addPart(head, sphere(0.025), critterMaterials.black, sx * 0.09, 0.0, 0.05);
  }
  body.add(head);
  critter.addFourLegs(0.18, 0.5, 1.0, 0.06, 0.82, coatMaterial, critterMaterials.dark);
  critter.tail = new THREE.Group();
  critter.tail.position.set(0, 1.4, -0.78);
  addPart(critter.tail, capsule(0.06, 0.55), critterMaterials.mane, 0, -0.3, -0.06, 1, 1, 1, 0.25);
  body.add(critter.tail);
}
