// The head: skull, muzzle, eyes, ears, the white blaze and the forelock.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import { HEAD_REST_PITCH } from '../constants';
import type { Horse } from '../horse';
import { horsePaints } from '../paints';
import { HAIR_DARK, HAIR_TIP } from '../palette';
import { hairLock, loft, sphere } from '../shapes';
import { BoneGroupTag } from '../types';

export function buildHead(horse: Horse, neck: THREE.Group, groupTags: Map<THREE.Object3D, BoneGroupTag>) {
  // --- head ---
  const head = horse.head;
  head.position.set(0, 0.6, 0.45);
  head.rotation.x = HEAD_REST_PITCH;
  neck.add(head);
  groupTags.set(head, { kind: 'head' });
  addPart(head, sphere(0.13, 16, 12), horsePaints.coat, 0, -0.05, 0.04, 0.82, 1.08, 1.05);
  addPart(
    head,
    loft(
      [
        [0, 0.02, -0.04, 0.09, 0.09],
        [0, 0, 0.16, 0.083, 0.095],
        [0, -0.015, 0.33, 0.066, 0.08],
        [0, -0.03, 0.45, 0.064, 0.072],
      ],
      14,
      3,
    ),
    horsePaints.coat,
  );
  // jowls, the dark soft muzzle, lips and nostrils
  for (const sx of [-1, 1])
    addPart(head, sphere(0.075, 12, 8), horsePaints.coat, sx * 0.045, -0.1, 0.02, 0.6, 0.95, 1.1);
  addPart(head, sphere(0.078, 14, 10), horsePaints.muzzle, 0, -0.045, 0.49, 0.95, 0.95, 1.08);
  addPart(head, sphere(0.05, 12, 8), horsePaints.muzzle, 0, -0.105, 0.45, 0.8, 0.55, 1.2);
  for (const sx of [-1, 1]) {
    addPart(head, sphere(0.02, 8, 6), horsePaints.dark, sx * 0.042, -0.012, 0.553, 0.7, 1.15, 0.55);
    addPart(head, sphere(0.027, 10, 8), horsePaints.dark, sx * 0.087, 0.05, 0.1);
    addPart(head, sphere(0.034, 8, 6), horsePaints.coat, sx * 0.08, 0.077, 0.09, 1, 0.55, 1.25);
    const ear = new THREE.Group();
    ear.position.set(sx * 0.05, 0.1, -0.05);
    ear.rotation.set(-1.0, 0, -sx * 0.18);
    head.add(ear);
    groupTags.set(ear, { kind: 'ear' });
    addPart(ear, new THREE.ConeGeometry(0.036, 0.14, 7).translate(0, 0.07, 0), horsePaints.coat, 0, 0, 0, 1, 1, 0.6);
    horse.ears.push(ear);
  }
  // white star and blaze down the face
  addPart(head, sphere(0.045, 10, 6), horsePaints.blaze, 0, 0.094, 0.07, 1, 0.24, 1.25);
  addPart(
    head,
    loft(
      [
        [0, 0.094, 0.11, 0.032, 0.006],
        [0, 0.086, 0.22, 0.027, 0.006],
        [0, 0.066, 0.33, 0.026, 0.006],
        [0, 0.043, 0.45, 0.04, 0.006],
      ],
      8,
    ),
    horsePaints.blaze,
  );
  // forelock between the ears
  for (let lockIndex = 0; lockIndex < 4; lockIndex++)
    addPart(
      head,
      hairLock(
        new THREE.Vector3((lockIndex - 1.5) * 0.016, 0.115, -0.045),
        new THREE.Vector3((lockIndex - 1.5) * 0.25, 0.15, 1).normalize(),
        new THREE.Vector3(1, 0, 0),
        0.13 + (lockIndex % 2) * 0.03,
        0.045,
        new THREE.Vector3(0, 0.01, 0),
        0,
        0.6,
        lockIndex * 1.3,
        HAIR_DARK,
        HAIR_TIP,
        3,
      ),
      horsePaints.hair,
    );
}
