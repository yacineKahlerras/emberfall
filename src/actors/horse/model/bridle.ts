// The bridle on the head, and the bit rings the reins hang from.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import type { Horse } from '../horse';
import { horsePaints } from '../paints';
import { loft, sphere } from '../shapes';

export function buildBridle(horse: Horse) {
  const head = horse.head;
  // bridle: headstall, browband, noseband, cheekpieces, throatlatch and snaffle rings
  addPart(head, new THREE.TorusGeometry(0.135, 0.011, 5, 24), horsePaints.tack, 0, -0.05, 0.0, 0.88, 1.08, 1);
  addPart(
    head,
    new THREE.TorusGeometry(0.1, 0.01, 4, 16, Math.PI).rotateX(-Math.PI / 2 + 0.3),
    horsePaints.tack,
    0,
    0.06,
    0.03,
    1.02,
    1,
    1,
  );
  addPart(head, new THREE.TorusGeometry(0.079, 0.012, 5, 20), horsePaints.tack, 0, -0.017, 0.34, 0.97, 1.08, 1);
  for (const sx of [-1, 1]) {
    addPart(
      head,
      loft(
        [
          [sx * 0.104, -0.02, 0.02, 0.005, 0.016],
          [sx * 0.08, -0.04, 0.24, 0.005, 0.016],
          [sx * 0.074, -0.06, 0.43, 0.005, 0.016],
        ],
        6,
      ),
      horsePaints.tack,
    );
    addPart(
      head,
      new THREE.TorusGeometry(0.026, 0.006, 5, 12),
      horsePaints.steel,
      sx * 0.075,
      -0.075,
      0.45,
      1,
      1,
      1,
      0,
      Math.PI / 2,
    );
    addPart(head, sphere(0.012, 6, 4), horsePaints.gold, sx * 0.1, 0.055, 0.03); // rosettes on the browband
    horse.bitAnchors[sx > 0 ? 0 : 1].position.set(sx * 0.078, -0.09, 0.45);
    head.add(horse.bitAnchors[sx > 0 ? 0 : 1]);
  }
}
