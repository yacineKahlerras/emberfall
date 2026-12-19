// Wild animal bodies: deer, squirrel, fox, rabbit, duck and pigeon.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import { rng } from '../../../core/math';
import type { Critter } from '../critter';
import { critterMaterials } from '../materials';
import { capsule, sphere } from '../shapes';

export function buildDeer(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, capsule(0.2, 0.6), critterMaterials.deer, 0, 1.05, 0, 1, 1.05, 1, Math.PI / 2);
  addPart(body, sphere(0.16), critterMaterials.cream, 0, 0.96, 0.05, 0.9, 0.7, 2.2);
  addPart(body, sphere(0.08), critterMaterials.white, 0, 1.15, -0.5);
  const neck = new THREE.Group();
  neck.position.set(0, 1.15, 0.38);
  addPart(neck, capsule(0.09, 0.35), critterMaterials.deer, 0, 0.2, 0.05, 1, 1, 1, 0.35);
  body.add(neck);
  head.position.set(0, 1.55, 0.55);
  addPart(head, sphere(0.12), critterMaterials.deer, 0, 0, 0, 0.85, 0.9, 1.3);
  addPart(head, sphere(0.03), critterMaterials.black, 0, -0.02, 0.17);
  const isStag = rng() < 0.6;
  for (const sx of [-1, 1]) {
    addPart(head, sphere(0.06), critterMaterials.deer, sx * 0.12, 0.1, -0.04, 0.5, 1.4, 0.7).rotation.z = sx * 0.5;
    addPart(head, sphere(0.022), critterMaterials.black, sx * 0.07, 0.04, 0.09);
    if (isStag) {
      const antler = addPart(head, capsule(0.015, 0.3), critterMaterials.cream, sx * 0.06, 0.25, -0.02);
      antler.rotation.z = -sx * 0.4;
      const tine = addPart(head, capsule(0.012, 0.14), critterMaterials.cream, sx * 0.13, 0.33, 0.04);
      tine.rotation.set(0.6, 0, -sx * 0.9);
    }
  }
  body.add(head);
  critter.addFourLegs(0.12, 0.3, 0.92, 0.035, 0.58, critterMaterials.deer, critterMaterials.dark);
}

export function buildSquirrel(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  // compact body, big curled bushy tail, ear tufts
  addPart(body, sphere(0.075), critterMaterials.squirrel, 0, 0.11, 0, 0.9, 0.95, 1.35);
  addPart(body, sphere(0.05), critterMaterials.squirrelBelly, 0, 0.09, 0.04, 0.8, 0.8, 1.2);
  head.position.set(0, 0.17, 0.09);
  addPart(head, sphere(0.05), critterMaterials.squirrel, 0, 0, 0, 0.95, 0.9, 1.1);
  addPart(head, sphere(0.025), critterMaterials.squirrelBelly, 0, -0.015, 0.04);
  addPart(head, sphere(0.009), critterMaterials.black, 0, 0.0, 0.065);
  for (const sx of [-1, 1]) {
    addPart(head, sphere(0.011), critterMaterials.black, sx * 0.03, 0.015, 0.035);
    addPart(head, new THREE.ConeGeometry(0.014, 0.04, 4), critterMaterials.squirrel, sx * 0.025, 0.05, -0.01);
  }
  body.add(head);
  critter.addFourLegs(0.035, 0.05, 0.07, 0.014, 0.04, critterMaterials.squirrel);
  critter.tail = new THREE.Group();
  critter.tail.position.set(0, 0.12, -0.09);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 4) * 2.4;
    addPart(
      critter.tail,
      sphere(0.045 + i * 0.006),
      critterMaterials.squirrel,
      0,
      Math.sin(angle) * 0.12 + 0.02,
      -Math.cos(angle) * 0.06 + 0.03 * i * 0.2 - 0.02,
      0.8,
      1.1,
      0.9,
    );
  }
  body.add(critter.tail);
}

export function buildFox(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, capsule(0.1, 0.32), critterMaterials.fox, 0, 0.34, 0, 1, 1, 1, Math.PI / 2);
  addPart(body, sphere(0.09), critterMaterials.white, 0, 0.29, 0.16, 0.9, 0.9, 1);
  head.position.set(0, 0.47, 0.28);
  addPart(head, sphere(0.095), critterMaterials.fox, 0, 0, 0, 1.05, 0.9, 1);
  addPart(head, new THREE.ConeGeometry(0.05, 0.14, 6), critterMaterials.fox, 0, -0.02, 0.12, 1, 1, 1, Math.PI / 2);
  addPart(head, sphere(0.045), critterMaterials.white, 0, -0.04, 0.08, 1.2, 0.6, 1.4);
  addPart(head, sphere(0.018), critterMaterials.black, 0, -0.015, 0.19);
  for (const sx of [-1, 1]) {
    addPart(head, new THREE.ConeGeometry(0.04, 0.1, 4), critterMaterials.fox, sx * 0.055, 0.1, -0.02);
    addPart(head, new THREE.ConeGeometry(0.02, 0.05, 4), critterMaterials.black, sx * 0.055, 0.14, -0.015);
    addPart(head, sphere(0.014), critterMaterials.black, sx * 0.045, 0.025, 0.07);
  }
  body.add(head);
  // black socks
  critter.addFourLegs(0.06, 0.15, 0.27, 0.03, 0.2, critterMaterials.fox, critterMaterials.black);
  critter.tail = new THREE.Group();
  critter.tail.position.set(0, 0.36, -0.24);
  addPart(critter.tail, capsule(0.07, 0.24), critterMaterials.fox, 0, -0.05, -0.14, 1, 1, 1, -1.1);
  addPart(critter.tail, sphere(0.06), critterMaterials.white, 0, -0.14, -0.3, 1, 1, 1.2);
  body.add(critter.tail);
}

export function buildRabbit(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, sphere(0.13), critterMaterials.rabbit, 0, 0.15, 0, 0.9, 0.85, 1.2);
  addPart(body, sphere(0.05), critterMaterials.white, 0, 0.18, -0.15);
  head.position.set(0, 0.25, 0.12);
  addPart(head, sphere(0.08), critterMaterials.rabbit, 0, 0, 0.02);
  for (const sx of [-1, 1]) {
    addPart(head, capsule(0.025, 0.14), critterMaterials.rabbit, sx * 0.035, 0.14, -0.03, 1, 1, 0.5, -0.2);
    addPart(head, sphere(0.015), critterMaterials.black, sx * 0.05, 0.02, 0.07);
  }
  body.add(head);
  critter.addFourLegs(0.06, 0.08, 0.1, 0.025, 0.05, critterMaterials.rabbit);
}

export function buildDuck(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, sphere(0.14), critterMaterials.duckBrown, 0, 0.1, 0, 0.9, 0.7, 1.3);
  addPart(body, sphere(0.08), critterMaterials.duckBrown, 0, 0.16, -0.15, 0.7, 0.6, 1);
  head.position.set(0, 0.26, 0.13);
  addPart(head, sphere(0.07), rng() < 0.5 ? critterMaterials.duckGreen : critterMaterials.duckBrown, 0, 0, 0);
  addPart(head, new THREE.BoxGeometry(0.06, 0.02, 0.08), critterMaterials.beak, 0, -0.01, 0.08);
  for (const sx of [-1, 1]) addPart(head, sphere(0.012), critterMaterials.black, sx * 0.045, 0.02, 0.04);
  body.add(head);
}

export function buildPigeon(critter: Critter) {
  const body = critter.body,
    head = critter.head;
  addPart(body, sphere(0.07), critterMaterials.pigeon, 0, 0.1, 0, 0.85, 0.85, 1.4);
  addPart(body, sphere(0.045), critterMaterials.pigeonNeck, 0, 0.15, 0.06);
  addPart(body, new THREE.BoxGeometry(0.06, 0.015, 0.1), critterMaterials.dark, 0, 0.11, -0.1, 1, 1, 1, -0.3);
  head.position.set(0, 0.19, 0.08);
  addPart(head, sphere(0.035), critterMaterials.pigeon, 0, 0, 0);
  addPart(head, new THREE.ConeGeometry(0.01, 0.03, 4), critterMaterials.beak, 0, -0.005, 0.04, 1, 1, 1, Math.PI / 2);
  body.add(head);
  for (const sx of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(sx * 0.05, 0.13, 0);
    addPart(wing, new THREE.BoxGeometry(0.16, 0.01, 0.09), critterMaterials.pigeon, sx * 0.08, 0, 0);
    wing.visible = false;
    body.add(wing);
    critter.wings.push(wing);
  }
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.025, 0.06, 0);
    addPart(leg, new THREE.CylinderGeometry(0.006, 0.006, 0.06, 4), critterMaterials.pigDark, 0, -0.03, 0);
    body.add(leg);
    critter.legs.push(leg);
  }
}
