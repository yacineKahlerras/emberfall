// The barrel: a deep chest and brisket, shoulders, withers and hindquarters.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import { horsePaints } from '../paints';
import { loft, sphere } from '../shapes';

export function buildBarrel(body: THREE.Group) {
  // --- barrel, a deep chest and brisket, shoulders, withers, hindquarters ---
  addPart(
    body,
    loft(
      [
        [0, 0.03, -0.7, 0.16, 0.18],
        [0, 0.01, -0.46, 0.27, 0.29],
        [0, -0.03, -0.08, 0.3, 0.33],
        [0, -0.03, 0.3, 0.29, 0.34],
        [0, 0.03, 0.58, 0.23, 0.3],
        [0, 0.07, 0.72, 0.12, 0.16],
      ],
      24,
      5,
    ),
    horsePaints.coat,
  );
  addPart(body, sphere(0.27, 22, 14), horsePaints.coat, 0, -0.04, 0.6, 0.86, 1.05, 0.82);
  addPart(body, sphere(0.2, 18, 12), horsePaints.coat, 0, -0.17, 0.5, 0.82, 0.85, 1.05); // brisket, down between the forelegs
  for (const sx of [-1, 1])
    addPart(body, sphere(0.2, 18, 12), horsePaints.coat, sx * 0.12, 0.07, 0.5, 0.7, 1.35, 0.95, -0.35);
  addPart(body, sphere(0.14, 18, 10), horsePaints.coat, 0, 0.27, 0.4, 0.65, 0.7, 1.7);
  for (const sx of [-1, 1])
    addPart(body, sphere(0.27, 22, 14), horsePaints.coat, sx * 0.11, 0.08, -0.52, 0.82, 1.05, 1.0);
  addPart(body, sphere(0.2, 18, 12), horsePaints.coat, 0, 0.25, -0.5, 1.15, 0.55, 1.35);
  addPart(body, sphere(0.22, 18, 12), horsePaints.coat, 0, 0.04, -0.7, 1.0, 1.05, 0.62);
}
