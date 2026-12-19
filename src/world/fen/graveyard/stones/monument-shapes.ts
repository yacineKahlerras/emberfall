/** Shapes of the bigger markers: crosses, an obelisk, a broken column, chest tombs, an urn pedestal, a family vault. */

import * as THREE from 'three';
import { box, letters, createPartList, type TonedPart } from './shape-helpers';

export function crossParts(): TonedPart[] {
  const { parts, stone } = createPartList();
  stone(box(0.7, 0.2, 0.5, 0, 0.1));
  stone(box(0.5, 0.2, 0.36, 0, 0.3));
  stone(box(0.16, 1.42, 0.14, 0, 1.1));
  stone(box(0.7, 0.15, 0.14, 0, 1.4));
  parts.push(...letters(0.32, 0.185, 0.3, 2, 16));
  return parts;
}

export function celticParts(): TonedPart[] {
  const { parts, stone, carve } = createPartList();
  stone(box(0.7, 0.22, 0.48, 0, 0.11));
  stone(box(0.22, 0.34, 0.2, 0, 0.36));
  stone(box(0.16, 1.32, 0.14, 0, 1.18));
  stone(box(0.7, 0.15, 0.14, 0, 1.5));
  stone(new THREE.TorusGeometry(0.22, 0.045, 4, 12).translate(0, 1.5, 0));
  carve(box(0.07, 0.5, 0.01, 0, 0.98, 0.075)); // knotwork groove
  return parts;
}

export function obeliskParts(): TonedPart[] {
  const { parts, stone, carve } = createPartList();
  stone(box(0.95, 0.3, 0.95, 0, 0.15));
  stone(box(0.75, 0.2, 0.75, 0, 0.4));
  stone(box(0.6, 0.62, 0.6, 0, 0.81));
  stone(box(0.7, 0.1, 0.7, 0, 1.17));
  stone(new THREE.CylinderGeometry(0.16, 0.25, 1.9, 4, 3).rotateY(Math.PI / 4).translate(0, 2.17, 0));
  stone(new THREE.ConeGeometry(0.16 * Math.SQRT2 * 0.72, 0.32, 4).rotateY(Math.PI / 4).translate(0, 3.28, 0));
  carve(box(0.4, 0.34, 0.01, 0, 0.84, 0.305));
  parts.push(...letters(0.92, 0.312, 0.3, 3, 17));
  return parts;
}

export function columnParts(): TonedPart[] {
  const { parts, stone, carve } = createPartList();
  // a broken column on a square plinth: a life cut short
  stone(box(0.72, 0.26, 0.72, 0, 0.13));
  stone(box(0.56, 0.5, 0.56, 0, 0.51));
  stone(box(0.64, 0.1, 0.64, 0, 0.81));
  const shaft = new THREE.CylinderGeometry(0.19, 0.21, 1.2, 9, 4).translate(0, 1.46, 0);
  const positions = shaft.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++)
    if (positions.getY(i) > 2.0)
      positions.setY(i, positions.getY(i) + positions.getX(i) * 0.7 + Math.sin(positions.getZ(i) * 31) * 0.05);
  stone(shaft);
  carve(box(0.34, 0.26, 0.01, 0, 0.53, 0.285));
  return parts;
}

export function chestParts(): TonedPart[] {
  const { parts, stone, carve } = createPartList();
  // chest tomb: plinth, panelled box, overhanging lid, corner balusters
  stone(box(1.36, 0.16, 2.36, 0, 0.08));
  stone(box(1.06, 0.6, 2.04, 0, 0.46));
  stone(box(1.24, 0.1, 2.24, 0, 0.81));
  stone(box(1.04, 0.08, 2.0, 0, 0.9));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      stone(new THREE.CylinderGeometry(0.07, 0.08, 0.6, 6).translate(sx * 0.53, 0.46, sz * 1.02));
  for (const sx of [-1, 1]) for (const sz of [-0.48, 0.48]) carve(box(0.01, 0.34, 0.72, sx * 0.535, 0.47, sz));
  carve(box(0.62, 0.3, 0.01, 0, 0.47, 1.025));
  for (const [w, z] of [
    [0.5, 0.45],
    [0.36, 0.32],
    [0.42, 0.2],
  ])
    carve(new THREE.BoxGeometry(w, 0.012, 0.03).translate(0, 0.945, z));
  carve(new THREE.BoxGeometry(0.06, 0.012, 0.5).translate(0, 0.945, -0.4));
  carve(new THREE.BoxGeometry(0.3, 0.012, 0.06).translate(0, 0.945, -0.5));
  return parts;
}

export function pedestalParts(): TonedPart[] {
  const { parts, stone } = createPartList();
  // a die on two steps under a cornice, an urn on top with a cloth draped over it
  stone(box(1.2, 0.2, 1.2, 0, 0.1));
  stone(box(0.98, 0.2, 0.98, 0, 0.3));
  stone(box(0.76, 0.9, 0.76, 0, 0.85));
  stone(box(0.92, 0.12, 0.92, 0, 1.36));
  stone(box(0.8, 0.08, 0.8, 0, 1.46));
  const urn = [
    [0, 0],
    [0.12, 0],
    [0.13, 0.05],
    [0.2, 0.18],
    [0.23, 0.32],
    [0.17, 0.46],
    [0.1, 0.52],
    [0.12, 0.58],
    [0, 0.6],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  stone(new THREE.LatheGeometry(urn, 8).translate(0, 1.5, 0));
  stone(new THREE.ConeGeometry(0.27, 0.42, 8, 1, true).translate(0, 1.88, 0.01).scale(1, 1, 0.9)); // the drape
  parts.push([new THREE.TorusGeometry(0.16, 0.035, 4, 10).translate(0, 0.95, 0.385), 'bronze']);
  parts.push(...letters(0.68, 0.385, 0.4, 2, 20));
  return parts;
}

export function vaultParts(): TonedPart[] {
  const { parts, stone, carve } = createPartList();
  // a little family vault: a stone house with a pediment and a sealed door
  stone(box(1.9, 0.2, 2.5, 0, 0.1));
  stone(box(1.6, 1.5, 2.2, 0, 0.95));
  stone(box(1.8, 0.14, 2.4, 0, 1.77));
  const roof = new THREE.CylinderGeometry(1, 1, 1, 3, 1)
    .rotateZ(Math.PI / 2)
    .rotateX(-Math.PI / 2)
    .rotateY(Math.PI / 2);
  stone(roof.scale(1.95 / 1.732, 0.7 / 1.5, 2.5).translate(0, 1.84 + 0.5 * (0.7 / 1.5), 0));
  for (const sx of [-1, 1]) stone(box(0.22, 1.5, 0.22, sx * 0.72, 0.95, 1.12));
  carve(box(0.7, 1.08, 0.02, 0, 0.74, 1.105)); // the sealed door
  carve(
    new THREE.CylinderGeometry(0.35, 0.35, 0.02, 10, 1, false, -Math.PI / 2, Math.PI)
      .rotateX(Math.PI / 2)
      .translate(0, 1.28, 1.105),
  );
  stone(box(0.86, 0.12, 0.08, 0, 0.14, 1.16)); // threshold
  parts.push(...letters(1.6, 1.12, 0.6, 1, 21));
  stone(box(0.1, 0.34, 0.08, 0, 2.62, 1.0));
  stone(box(0.26, 0.08, 0.08, 0, 2.68, 1.0));
  return parts;
}
