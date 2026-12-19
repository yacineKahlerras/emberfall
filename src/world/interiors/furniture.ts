// Furniture shared by the walk-in buildings: a stone hearth with a real fire, a round table with stools,
// and a bulging barrel.
import * as THREE from 'three';
import { staticCylinder } from '../../core/physics';
import { addFlame } from '../structures';
import type { LocalFrame } from './frame';
import { TIMBER, STONE } from './palette';

/** Stone hearth against the left wall with a real fire. */
export function hearth(frame: LocalFrame, lx: number, lz: number, light = true) {
  const { box, add, worldPoint } = frame;
  box(0.9, 2.0, 2.2, STONE, lx, 1.0, lz);
  box(0.6, 0.9, 1.2, 0x1c1410, lx + 0.18, 0.55, lz);
  box(1.05, 0.16, 2.5, TIMBER, lx + 0.05, 2.05, lz);
  box(1.3, 0.12, 2.0, STONE, lx + 0.35, 0.06, lz);
  for (let i = 0; i < 3; i++)
    add(
      new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6).rotateX(Math.PI / 2),
      0x5a3a22,
      lx + 0.25,
      0.18 + (i === 2 ? 0.1 : 0),
      lz - 0.15 + i * 0.15,
      [0, 0.3 * i, 0],
    );
  const firePosition = worldPoint(lx + 0.3, 0.15, lz);
  addFlame(firePosition.x, firePosition.y, firePosition.z, light, 1.3);
  // pots and a kettle on the mantel
  add(new THREE.SphereGeometry(0.14, 8, 6), 0x3a3a40, lx + 0.1, 2.25, lz - 0.6);
  add(new THREE.CylinderGeometry(0.08, 0.1, 0.25, 8), 0xb08a5a, lx + 0.1, 2.25, lz + 0.5);
  add(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 8), 0x6a8a5a, lx + 0.1, 2.22, lz + 0.75);
}

/** A round table with three stools, a mug at each seat, a plate and (optionally) a lit candle. */
export function roundTable(frame: LocalFrame, lx: number, lz: number, candle = true) {
  const { cyl, add, worldPoint } = frame;
  cyl(0.62, 0.62, 0.08, 16, 0x8a5e3a, lx, 0.8, lz);
  cyl(0.08, 0.12, 0.75, 8, TIMBER, lx, 0.4, lz);
  cyl(0.35, 0.4, 0.06, 10, TIMBER, lx, 0.05, lz);
  const [px, pz] = frame.toWorld(lx, lz);
  staticCylinder(px, 0.45, pz, 0.45, 0.62);
  for (let i = 0; i < 3; i++) {
    const seatAngle = (i / 3) * Math.PI * 2 + 0.4;
    const stoolX = lx + Math.cos(seatAngle) * 0.95,
      stoolZ = lz + Math.sin(seatAngle) * 0.95;
    cyl(0.22, 0.2, 0.06, 10, 0x7d5839, stoolX, 0.48, stoolZ);
    for (let k = 0; k < 3; k++) {
      const legAngle = (k / 3) * Math.PI * 2;
      add(
        new THREE.CylinderGeometry(0.025, 0.03, 0.46, 5),
        TIMBER,
        stoolX + Math.cos(legAngle) * 0.14,
        0.23,
        stoolZ + Math.sin(legAngle) * 0.14,
        [Math.sin(legAngle) * 0.12, 0, -Math.cos(legAngle) * 0.12],
      );
    }
    // a mug at each seat
    const mugX = lx + Math.cos(seatAngle) * 0.38,
      mugZ = lz + Math.sin(seatAngle) * 0.38;
    cyl(0.06, 0.055, 0.14, 8, 0x9a7048, mugX, 0.91, mugZ);
    cyl(0.055, 0.055, 0.02, 8, 0xf3ead8, mugX, 0.98, mugZ);
  }
  cyl(0.18, 0.18, 0.02, 12, 0xd8d0c0, lx + 0.1, 0.85, lz - 0.12);
  add(new THREE.SphereGeometry(0.07, 6, 5), 0xc0392b, lx + 0.1, 0.9, lz - 0.12);
  if (candle) {
    cyl(0.035, 0.035, 0.16, 6, 0xf3ead8, lx - 0.15, 0.92, lz + 0.05);
    const candleTop = worldPoint(lx - 0.15, 1.0, lz + 0.05);
    addFlame(candleTop.x, candleTop.y, candleTop.z, false, 0.28);
  }
}

/** A bulging barrel with three iron hoops, standing or lying on its side. */
export function barrel(frame: LocalFrame, lx: number, y: number, lz: number, lying = false, r = 0.38) {
  const geometry = new THREE.CylinderGeometry(r, r, r * 2.3, 12);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const heightFraction = positions.getY(i) / (r * 1.15);
    const bulge = 1 + 0.14 * (1 - heightFraction * heightFraction);
    positions.setX(i, positions.getX(i) * bulge);
    positions.setZ(i, positions.getZ(i) * bulge);
  }
  geometry.computeVertexNormals();
  frame.add(lying ? geometry.clone().rotateZ(Math.PI / 2) : geometry, 0x7a5232, lx, y, lz);
  for (const t of [-0.6, 0, 0.6]) {
    const hoop = new THREE.TorusGeometry(r * (1 + 0.14 * (1 - t * t)) + 0.01, 0.02, 4, 16)
      .rotateX(Math.PI / 2)
      .translate(0, t * r * 1.15, 0);
    frame.add(lying ? hoop.rotateZ(Math.PI / 2) : hoop, 0x3a3a40, lx, y, lz);
  }
}
