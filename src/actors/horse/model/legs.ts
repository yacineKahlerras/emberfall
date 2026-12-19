// The four legs: shoulder or hip, knee or hock, cannon, fetlock, pastern and hoof.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import { PASTERN_PLANTED_ANGLE } from '../constants';
import type { Horse } from '../horse';
import { horsePaints } from '../paints';
import { loft, sphere } from '../shapes';
import { BoneGroupTag } from '../types';

export function buildLegs(horse: Horse, body: THREE.Group, groupTags: Map<THREE.Object3D, BoneGroupTag>) {
  // --- legs: pivot (shoulder / hip) -> knee / hock -> fetlock, pastern and hoof; clean, slim cannons ---
  let legIndex = 0;
  for (const [front, side] of [
    [true, 1],
    [true, -1],
    [false, 1],
    [false, -1],
  ] as const) {
    const upperLength = front ? 0.87 : 0.8,
      lowerLength = front ? 0.36 : 0.37;
    const pivot = new THREE.Group();
    pivot.position.set(side * (front ? 0.15 : 0.14), front ? 0.22 : 0.14, front ? 0.56 : -0.52);
    body.add(pivot);
    if (front) {
      addPart(
        pivot,
        loft(
          [
            [0, 0, 0.02, 0.12, 0.15],
            [0, -0.3, 0.02, 0.11, 0.14],
            [0, -0.5, 0, 0.08, 0.09],
            [0, -0.72, 0, 0.052, 0.06],
            [0, -upperLength, 0, 0.05, 0.054],
          ],
          12,
          2,
        ),
        horsePaints.coat,
      );
    } else {
      addPart(
        pivot,
        loft(
          [
            [0, 0.02, 0, 0.15, 0.2],
            [0, -0.22, 0.06, 0.15, 0.19],
            [0, -0.42, 0.03, 0.1, 0.13],
            [0, -0.6, -0.02, 0.062, 0.085],
            [0, -upperLength, -0.015, 0.048, 0.07],
          ],
          12,
          2,
        ),
        horsePaints.coat,
      );
    }
    const lower = new THREE.Group();
    lower.position.y = -upperLength;
    pivot.add(lower);
    addPart(lower, sphere(0.056), horsePaints.points, 0, 0, front ? 0 : -0.01, 1, 1.1, front ? 1 : 1.15);
    if (!front) addPart(lower, sphere(0.033), horsePaints.points, 0, 0.03, -0.062);
    // the cannon: flat-sided and slim, a tendon line down the back
    addPart(
      lower,
      loft(
        [
          [0, 0, 0, 0.044, front ? 0.05 : 0.056],
          [0, -0.16, -0.008, 0.034, 0.044],
          [0, -lowerLength + 0.04, -0.01, 0.034, 0.045],
          [0, -lowerLength, -0.006, 0.04, 0.048],
        ],
        10,
      ),
      horsePaints.points,
    );
    const pastern = new THREE.Group();
    pastern.position.y = -lowerLength;
    lower.add(pastern);
    addPart(pastern, sphere(0.05), horsePaints.points, 0, 0, -0.005, 1, 0.95, 1.12);
    addPart(pastern, sphere(0.028), horsePaints.points, 0, -0.035, -0.042, 1, 1.3, 1); // ergot and feathering
    addPart(
      pastern,
      loft(
        [
          [0, 0, 0, 0.038, 0.041],
          [0, -0.13, 0, 0.044, 0.047],
        ],
        10,
      ),
      horsePaints.points,
    );
    // hoof: a flared horn cup with a coronet band, built for a planted pastern so its sole sits flat in stance
    const hoofGeometry = new THREE.CylinderGeometry(0.046, 0.068, 0.09, 14).translate(0, -0.045, 0).scale(1, 1, 1.12);
    const hoofPositions = hoofGeometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hoofPositions.count; i++)
      if (hoofPositions.getZ(i) < -0.02) hoofPositions.setY(i, hoofPositions.getY(i) * 0.82); // lower at the heel
    hoofGeometry.computeVertexNormals();
    addPart(pastern, hoofGeometry.rotateX(PASTERN_PLANTED_ANGLE).translate(0, -0.13, 0), horsePaints.hoof);
    addPart(
      pastern,
      new THREE.TorusGeometry(0.047, 0.01, 5, 14)
        .rotateX(Math.PI / 2)
        .scale(1, 1, 1.1)
        .rotateX(PASTERN_PLANTED_ANGLE)
        .translate(0, -0.133, 0.0),
      horsePaints.points,
    );
    for (const group of [pivot, lower, pastern]) groupTags.set(group, { kind: 'leg', leg: legIndex });
    legIndex++;
    horse.legs.push({
      isFront: front,
      side: side,
      pivot,
      lower,
      pastern,
      upperLength: upperLength,
      lowerLength: lowerLength,
      neutralHoofZ: front ? 0.57 : -0.58,
      isPlanted: true,
    });
  }
}
