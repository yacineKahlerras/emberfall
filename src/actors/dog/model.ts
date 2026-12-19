// Builds the dog's body: torso, neck and collar, head, legs and tail, merged into one skinned mesh.
import * as THREE from 'three';
import { addPart } from '../add-part';
import { skinMerge } from '../merge';
import { HIP_HEIGHT, LOWER_LEG_LENGTH, UPPER_LEG_LENGTH } from './constants';
import type { Dog } from './dog';
import { dogMaterials } from './materials';
import { capsule, sphere } from './shapes';

export function buildDogModel(dog: Dog) {
  const body = dog.body;
  body.position.y = HIP_HEIGHT;
  dog.root.add(body);
  // torso: deep chest, tucked belly, round rump, cream bib
  addPart(body, sphere(0.2, 12, 10), dogMaterials.coat, 0, 0.02, 0.2, 0.95, 1.05, 1.1);
  addPart(body, capsule(0.17, 0.3), dogMaterials.coat, 0, 0.03, -0.02, 1, 1, 1, Math.PI / 2);
  addPart(body, sphere(0.18, 12, 10), dogMaterials.coat, 0, 0.04, -0.24, 1, 0.98, 1);
  addPart(body, sphere(0.15, 10, 8), dogMaterials.light, 0, -0.07, 0.27, 0.85, 1.05, 0.7);
  addPart(body, sphere(0.13, 10, 6), dogMaterials.light, 0, -0.09, 0.0, 0.85, 0.5, 1.6);
  // a ruff of longer fur on the chest and back
  for (let i = 0; i < 5; i++)
    addPart(
      body,
      sphere(0.06, 6, 5),
      dogMaterials.light,
      (i - 2) * 0.05,
      -0.16 - Math.abs(i - 2) * 0.01,
      0.3,
      1,
      1.4,
      0.8,
    );
  addPart(body, sphere(0.1, 8, 6), dogMaterials.dark, 0, 0.17, -0.05, 1.2, 0.35, 2.4);

  // neck, collar and tag
  dog.neck.position.set(0, 0.12, 0.3);
  dog.neck.rotation.x = -0.75;
  body.add(dog.neck);
  addPart(dog.neck, capsule(0.11, 0.14), dogMaterials.coat, 0, 0.1, 0);
  addPart(dog.neck, sphere(0.1, 8, 6), dogMaterials.light, 0, 0.06, 0.06, 1, 1.2, 0.8);
  addPart(
    dog.neck,
    new THREE.TorusGeometry(0.115, 0.022, 6, 16),
    dogMaterials.collar,
    0,
    0.04,
    0,
    1,
    1,
    1.05,
    Math.PI / 2 + 0.25,
  );
  addPart(
    dog.neck,
    new THREE.CylinderGeometry(0.03, 0.03, 0.008, 10),
    dogMaterials.gold,
    0,
    -0.04,
    0.13,
    1,
    1,
    1,
    Math.PI / 2 - 0.4,
  );

  // head: skull, stop, muzzle, nose, eyes with highlights, brows, floppy ears, opening jaw with tongue
  const head = dog.head;
  head.position.set(0, 0.22, 0.02);
  head.rotation.x = 0.75;
  dog.neck.add(head);
  addPart(head, sphere(0.13, 12, 10), dogMaterials.coat, 0, 0.02, 0, 1.0, 0.92, 1.05);
  addPart(head, sphere(0.08, 10, 8), dogMaterials.dark, 0, 0.11, -0.02, 1.1, 0.4, 1.1);
  addPart(head, capsule(0.065, 0.1), dogMaterials.coat, 0, -0.03, 0.13, 1, 0.85, 1, Math.PI / 2);
  addPart(head, sphere(0.062, 8, 6), dogMaterials.light, 0, -0.055, 0.15, 1.05, 0.7, 1.4);
  addPart(head, sphere(0.036, 8, 6), dogMaterials.nose, 0, -0.005, 0.245, 1.2, 0.85, 0.9);
  for (const sx of [-1, 1]) {
    addPart(head, sphere(0.027, 8, 6), dogMaterials.eye, sx * 0.065, 0.04, 0.1);
    addPart(head, sphere(0.008, 4, 3), dogMaterials.shine, sx * 0.068, 0.05, 0.123);
    addPart(head, sphere(0.03, 6, 4), dogMaterials.dark, sx * 0.065, 0.075, 0.09, 1.3, 0.45, 0.8, 0, 0, -sx * 0.25);
    const ear = new THREE.Group();
    ear.position.set(sx * 0.105, 0.07, -0.02);
    head.add(ear);
    addPart(ear, sphere(0.07, 8, 6), dogMaterials.dark, sx * 0.02, -0.08, 0, 0.35, 1.25, 0.85, 0, 0, sx * 0.15);
    dog.ears.push(ear);
  }
  dog.jaw.position.set(0, -0.07, 0.07);
  head.add(dog.jaw);
  addPart(dog.jaw, capsule(0.045, 0.08), dogMaterials.light, 0, -0.01, 0.07, 1, 0.6, 1, Math.PI / 2);
  addPart(dog.jaw, sphere(0.04, 6, 4), dogMaterials.mouth, 0, 0.012, 0.08, 0.9, 0.3, 1.5);
  dog.tongue = addPart(
    dog.jaw,
    capsule(0.028, 0.08),
    dogMaterials.tongue,
    0,
    0.0,
    0.13,
    1,
    0.35,
    1,
    Math.PI / 2 + 0.25,
  );

  // legs: shoulder/hip -> upper -> lower -> paw
  for (const [front, side] of [
    [true, -1],
    [true, 1],
    [false, -1],
    [false, 1],
  ] as const) {
    const upper = new THREE.Group();
    upper.position.set(side * 0.1, front ? -0.04 : 0.0, front ? 0.25 : -0.27);
    body.add(upper);
    addPart(
      upper,
      capsule(front ? 0.06 : 0.075, UPPER_LEG_LENGTH - 0.04),
      dogMaterials.coat,
      0,
      -UPPER_LEG_LENGTH / 2,
      front ? 0 : -0.01,
      1,
      1,
      front ? 1 : 1.3,
    );
    if (!front) addPart(upper, sphere(0.09, 8, 6), dogMaterials.coat, 0, -0.03, -0.02, 0.8, 1.1, 1.2);
    const lower = new THREE.Group();
    lower.position.set(0, -UPPER_LEG_LENGTH, 0);
    upper.add(lower);
    addPart(
      lower,
      capsule(0.042, LOWER_LEG_LENGTH - 0.04),
      front ? dogMaterials.light : dogMaterials.coat,
      0,
      -LOWER_LEG_LENGTH / 2,
      0,
    );
    // feathering on the back of the legs
    addPart(lower, sphere(0.04, 6, 4), dogMaterials.light, 0, -0.06, -0.04, 0.8, 1.6, 0.7);
    const paw = new THREE.Group();
    paw.position.set(0, -LOWER_LEG_LENGTH, 0);
    lower.add(paw);
    addPart(paw, sphere(0.05, 8, 6), dogMaterials.light, 0, -0.005, 0.025, 1, 0.6, 1.35);
    for (const tx of [-0.022, 0, 0.022]) addPart(paw, sphere(0.016, 5, 4), dogMaterials.light, tx, -0.01, 0.07);
    dog.legs.push({ upper, lower, paw, isFront: front, side });
  }

  // feathered tail: three segments that wag with a lag down the chain
  let parent: THREE.Object3D = body;
  for (let i = 0; i < 3; i++) {
    const segment = new THREE.Group();
    segment.position.set(0, i === 0 ? 0.1 : 0.13, i === 0 ? -0.4 : 0);
    parent.add(segment);
    addPart(segment, capsule(0.035 - i * 0.006, 0.1), dogMaterials.coat, 0, 0.07, 0);
    addPart(
      segment,
      sphere(0.05 - i * 0.006, 6, 5),
      i === 2 ? dogMaterials.light : dogMaterials.coat,
      0,
      0.07,
      -0.03,
      0.9,
      1.5,
      0.8,
    );
    dog.tail.push(segment);
    parent = segment;
  }
  dog.root.traverse((object) => {
    object.castShadow = true;
  });
  // the whole dog is one skinned mesh driven by its joints (plus the eye glints and the tongue, which pants on its own)
  skinMerge(dog.root, { keep: (mesh) => mesh === dog.tongue });
  dog.root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh)
      object.castShadow =
        (object as THREE.Mesh).material !== dogMaterials.shine && (object as THREE.Mesh).material !== dogMaterials.eye;
  });
}
