// The windmill's body: stone plinth, whitewashed tapered tower, the gallery around it, and the turning cap.
import * as THREE from 'three';
import { batch, stoneBatch } from '../../../core/batch';
import { staticCylinder } from '../../../core/physics';
import { WOOD, WOOD_D, WOOD_L, STONE, STONE_D, groundHeight, vec3, cylinderBetween } from '../props';
import type { MillFrame } from './windmill-frame';

export function buildMillTower(mill: MillFrame) {
  const { x, z, y0, PLASTER, H, rB, rT, base, rAt } = mill;
  // plinth of fieldstone (masonry shader)
  stoneBatch.cyl(3.7, 4.1, 1.4, 10, STONE, x, y0 + 0.5, z);
  stoneBatch.cyl(3.85, 3.85, 0.25, 10, STONE_D, x, y0 + 1.25, z);
  // tapered tower
  batch.cyl(rT, rB, H, 8, PLASTER, x, base + H / 2, z);
  staticCylinder(x, base + H / 2 - 0.7, z, H / 2 + 0.7, rB);
  for (const h of [0.15, 3.6, 7.1]) batch.cyl(rAt(h) + 0.07, rAt(h) + 0.09, 0.28, 8, WOOD_D, x, base + h, z);
  // vertical corner timbers on the octagon
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ra = rB + 0.02,
      rb = rT + 0.02;
    cylinderBetween(
      vec3(x + Math.cos(a) * ra, base, z + Math.sin(a) * ra),
      vec3(x + Math.cos(a) * rb, base + H, z + Math.sin(a) * rb),
      0.08,
      WOOD_D,
      4,
    );
  }
}

export function buildMillGallery(mill: MillFrame) {
  const { x, z, base, rAt } = mill;
  // gallery: a plank deck with railing at mid height
  const gH = base + 6.2,
    gR = 4.2;
  batch.cyl(gR, gR, 0.18, 16, WOOD, x, gH, z);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2,
      a2 = ((i + 1) / 16) * Math.PI * 2;
    const px = x + Math.cos(a) * (gR - 0.1),
      pz = z + Math.sin(a) * (gR - 0.1);
    batch.box(0.09, 0.95, 0.09, WOOD_D, px, gH + 0.55, pz);
    cylinderBetween(
      vec3(px, gH + 1.0, pz),
      vec3(x + Math.cos(a2) * (gR - 0.1), gH + 1.0, z + Math.sin(a2) * (gR - 0.1)),
      0.04,
      WOOD_D,
      4,
    );
    cylinderBetween(
      vec3(px, gH + 0.55, pz),
      vec3(x + Math.cos(a2) * (gR - 0.1), gH + 0.55, z + Math.sin(a2) * (gR - 0.1)),
      0.03,
      WOOD_L,
      4,
    );
    // brackets under the deck
    if (i % 2 === 0) {
      const rr = rAt(gH - base - 0.9);
      cylinderBetween(
        vec3(x + Math.cos(a) * rr, gH - 1.1, z + Math.sin(a) * rr),
        vec3(x + Math.cos(a) * (gR - 0.4), gH - 0.1, z + Math.sin(a) * (gR - 0.4)),
        0.05,
        WOOD_D,
        4,
      );
    }
  }
}

export function buildMillCap(mill: MillFrame) {
  const { x, z, rot, P, ROOF, rT, top } = mill;
  // cap: eave ring, conical roof, finial
  batch.cyl(rT + 0.45, rT + 0.3, 0.35, 8, WOOD_D, x, top + 0.1, z);
  batch.cone(rT + 0.75, 3.4, 8, ROOF, x, top + 1.95, z);
  batch.cyl(0.08, 0.08, 1.0, 6, WOOD_D, x, top + 3.9, z);
  batch.add(new THREE.SphereGeometry(0.16, 8, 6), 0xd4af37, { x, y: top + 4.45, z });
  // cap housing the axle, poking out toward the sails
  const [hx, hz] = P(0, 2.3);
  batch.add(new THREE.BoxGeometry(1.2, 1.2, 2.6), ROOF, { x: hx, y: top + 0.65, z: hz }, [0, rot, 0]);
  batch.roof(2.6, 1.5, 0.6, 0x7a3322, hx, top + 1.25, hz, rot + Math.PI / 2);
  // tail pole that turns the cap, braced to the ground behind
  const [t0x, t0z] = P(0, -rT + 0.2),
    [t1x, t1z] = P(0, -rT - 5.5);
  cylinderBetween(vec3(t0x, top + 0.3, t0z), vec3(t1x, groundHeight(t1x, t1z) + 0.2, t1z), 0.14, WOOD_D, 6);
  for (const sx of [-1, 1]) {
    const [bx, bz] = P(sx * 1.6, -rT - 0.4);
    cylinderBetween(vec3(bx, top - 0.6, bz), vec3(t1x, groundHeight(t1x, t1z) + 1.4, t1z), 0.06, WOOD_D, 4);
  }
  batch.add(
    new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8).rotateZ(Math.PI / 2),
    WOOD,
    { x: t1x, y: groundHeight(t1x, t1z) + 0.3, z: t1z },
    [0, rot, 0],
  ); // winch
}
