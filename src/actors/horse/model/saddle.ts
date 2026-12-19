// The saddle, blanket, girth, breastcollar, bedroll and saddlebags, and the seat and pommel anchors.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import type { Horse } from '../horse';
import { horsePaints } from '../paints';
import { arcSlab, sphere } from '../shapes';

export function buildSaddle(horse: Horse, body: THREE.Group) {
  // --- saddle: bordered wool blanket, padded seat with high pommel and cantle, flaps, girth, breastcollar ---
  const saddleRadius = 0.335;
  addPart(body, arcSlab(saddleRadius, saddleRadius + 0.016, 0.8, 1.86), horsePaints.wool, 0, -0.005, 0.035, 0.95, 1, 1); // cream border showing round the edge
  addPart(
    body,
    arcSlab(saddleRadius + 0.012, saddleRadius + 0.03, 0.72, 1.76),
    horsePaints.cloth,
    0,
    -0.005,
    0.04,
    0.95,
    1,
    1,
  );
  for (const side of [-1, 1])
    addPart(
      body,
      arcSlab(saddleRadius + 0.031, saddleRadius + 0.034, 0.025, 1.76),
      horsePaints.gold,
      0,
      -0.005,
      0.04 + side * 0.3,
      0.95,
      1,
      1,
    );
  addPart(
    body,
    arcSlab(saddleRadius + 0.03, saddleRadius + 0.05, 0.36, 1.5),
    horsePaints.leather,
    0,
    0.0,
    0.03,
    0.96,
    1,
    1,
  ); // flaps
  addPart(
    body,
    arcSlab(saddleRadius + 0.03, saddleRadius + 0.075, 0.5, 0.62),
    horsePaints.leather,
    0,
    0.0,
    -0.0,
    0.96,
    1,
    1,
  ); // seat tree
  addPart(body, sphere(0.2, 18, 8), horsePaints.leather, 0, 0.345, -0.03, 1.2, 0.28, 1.35); // padded seat
  addPart(body, sphere(0.075, 12, 8), horsePaints.leather, 0, 0.39, 0.2, 1.5, 1.1, 0.9); // pommel
  addPart(body, new THREE.TorusGeometry(0.13, 0.03, 6, 14, Math.PI), horsePaints.leather, 0, 0.33, -0.21, 1.1, 0.85, 1); // cantle
  addPart(body, sphere(0.12, 12, 8), horsePaints.leather, 0, 0.38, -0.215, 1.2, 0.55, 0.4);
  for (const sx of [-1, 1])
    addPart(
      body,
      new THREE.BoxGeometry(0.02, 0.06, 0.07),
      horsePaints.tack,
      sx * 0.36,
      0.2,
      0.0,
      1,
      1,
      1,
      0,
      0,
      sx * 0.55,
    ); // stirrup bar keepers
  addPart(body, new THREE.TorusGeometry(0.316, 0.024, 6, 32), horsePaints.tack, 0, -0.03, 0.2, 0.95, 1.06, 1); // girth
  for (const sx of [-1, 1])
    addPart(
      body,
      new THREE.TorusGeometry(0.018, 0.005, 4, 10),
      horsePaints.steel,
      sx * 0.29,
      -0.13,
      0.2,
      1,
      1,
      1,
      0,
      Math.PI / 2,
    ); // girth buckles
  addPart(
    body,
    new THREE.TorusGeometry(0.3, 0.02, 5, 22, Math.PI).rotateX(Math.PI / 2),
    horsePaints.tack,
    0,
    0.02,
    0.46,
    1.0,
    1,
    0.75,
  );
  addPart(body, sphere(0.03), horsePaints.gold, 0, 0.02, 0.69);
  // bedroll strapped behind the cantle, saddlebags hanging either side
  addPart(
    body,
    new THREE.CylinderGeometry(0.075, 0.075, 0.6, 10).rotateZ(Math.PI / 2),
    horsePaints.roll,
    0,
    0.385,
    -0.33,
  );
  for (const sx of [-1, 1]) {
    addPart(
      body,
      new THREE.CylinderGeometry(0.05, 0.05, 0.012, 10).rotateZ(Math.PI / 2),
      horsePaints.wool,
      sx * 0.302,
      0.385,
      -0.33,
    ); // the rolled end
    addPart(
      body,
      new THREE.TorusGeometry(0.079, 0.008, 4, 14).rotateY(Math.PI / 2),
      horsePaints.tack,
      sx * 0.17,
      0.385,
      -0.33,
    );
    addPart(
      body,
      new THREE.BoxGeometry(0.07, 0.17, 0.2),
      horsePaints.leather,
      sx * 0.35,
      0.16,
      -0.38,
      1,
      1,
      1,
      0,
      0,
      sx * 0.3,
    );
    addPart(
      body,
      new THREE.BoxGeometry(0.075, 0.08, 0.21),
      horsePaints.tack,
      sx * 0.365,
      0.22,
      -0.38,
      1,
      1,
      1,
      0,
      0,
      sx * 0.3,
    );
    addPart(
      body,
      new THREE.TorusGeometry(0.014, 0.004, 4, 8),
      horsePaints.steel,
      sx * 0.395,
      0.175,
      -0.38,
      1,
      1,
      1,
      0,
      Math.PI / 2,
      sx * 0.3,
    );
  }
  horse.seat.position.set(0, 0.37, -0.03);
  horse.pommelAnchor.position.set(0, 0.42, 0.2);
  body.add(horse.seat, horse.pommelAnchor);
}
