/** Shapes of the slab headstones (round, small, gothic, tablet, scroll, broken) and a broken-off shard. */

import * as THREE from 'three';
import { box, letters, roundShape, slab, createPartList, type TonedPart } from './shape-helpers';

export function roundParts(): TonedPart[] {
  const { parts, stone, carve } = createPartList();
  stone(box(0.9, 0.16, 0.36, 0, 0.08));
  stone(slab(roundShape(0.7, 0.72), 0.15).translate(0, 0.16, 0));
  carve(box(0.46, 0.012, 0.01, 0, 0.98, 0.078)); // carved border arch line
  parts.push(...letters(0.78, 0.078, 0.42, 4, 11));
  carve(new THREE.BoxGeometry(0.035, 0.14, 0.012).translate(0, 1.0, 0.078));
  carve(new THREE.BoxGeometry(0.1, 0.03, 0.012).translate(0, 1.03, 0.078));
  return parts;
}

export function smallParts(): TonedPart[] {
  const { parts, stone } = createPartList();
  stone(slab(roundShape(0.5, 0.36), 0.14));
  parts.push(...letters(0.38, 0.073, 0.3, 2, 12));
  return parts;
}

export function gothicParts(): TonedPart[] {
  const { parts, stone, carve } = createPartList();
  stone(box(0.86, 0.18, 0.38, 0, 0.09));
  const outline = new THREE.Shape();
  outline.moveTo(-0.32, 0);
  outline.lineTo(0.32, 0);
  outline.lineTo(0.32, 0.9);
  outline.quadraticCurveTo(0.3, 1.16, 0, 1.34);
  outline.quadraticCurveTo(-0.3, 1.16, -0.32, 0.9);
  outline.lineTo(-0.32, 0);
  stone(slab(outline, 0.16).translate(0, 0.18, 0));
  // a pointed niche with a carved trefoil
  const niche = new THREE.Shape();
  niche.moveTo(-0.2, 0);
  niche.lineTo(0.2, 0);
  niche.lineTo(0.2, 0.3);
  niche.quadraticCurveTo(0.18, 0.46, 0, 0.56);
  niche.quadraticCurveTo(-0.18, 0.46, -0.2, 0.3);
  niche.lineTo(-0.2, 0);
  carve(new THREE.ShapeGeometry(niche, 4).translate(0, 0.86, 0.084));
  parts.push(...letters(0.72, 0.084, 0.42, 3, 13));
  return parts;
}

export function tabletParts(): TonedPart[] {
  const { parts, stone, carve } = createPartList();
  // shouldered slab with a raised arch in the middle
  stone(box(0.92, 0.16, 0.36, 0, 0.08));
  const outline = new THREE.Shape();
  outline.moveTo(-0.38, 0);
  outline.lineTo(0.38, 0);
  outline.lineTo(0.38, 0.78);
  outline.quadraticCurveTo(0.38, 0.88, 0.28, 0.88);
  outline.lineTo(0.22, 0.88);
  outline.absarc(0, 0.88, 0.22, 0, Math.PI, false);
  outline.lineTo(-0.28, 0.88);
  outline.quadraticCurveTo(-0.38, 0.88, -0.38, 0.78);
  outline.lineTo(-0.38, 0);
  stone(slab(outline, 0.15).translate(0, 0.16, 0));
  carve(new THREE.TorusGeometry(0.1, 0.018, 4, 12).translate(0, 1.05, 0.08)); // a carved wreath
  parts.push(...letters(0.82, 0.078, 0.5, 4, 14));
  return parts;
}

export function scrollParts(): TonedPart[] {
  const { parts, stone } = createPartList();
  stone(box(0.88, 0.16, 0.36, 0, 0.08));
  stone(slab(roundShape(0.66, 0.56), 0.15).translate(0, 0.16, 0));
  // an unfurled scroll draped over the top
  stone(new THREE.CylinderGeometry(0.075, 0.075, 0.86, 8).rotateZ(Math.PI / 2).translate(0, 1.04, 0.05));
  stone(new THREE.BoxGeometry(0.66, 0.3, 0.03).translate(0, 0.9, 0.11).rotateX(0.04));
  parts.push(...letters(0.94, 0.13, 0.44, 3, 15));
  return parts;
}

export function brokenParts(): TonedPart[] {
  const { parts, stone } = createPartList();
  stone(box(0.9, 0.16, 0.36, 0, 0.08));
  const outline = new THREE.Shape();
  outline.moveTo(-0.35, 0);
  outline.lineTo(0.35, 0);
  outline.lineTo(0.35, 0.36);
  outline.lineTo(0.22, 0.5);
  outline.lineTo(0.1, 0.4);
  outline.lineTo(-0.02, 0.6);
  outline.lineTo(-0.16, 0.46);
  outline.lineTo(-0.27, 0.56);
  outline.lineTo(-0.35, 0.5);
  outline.lineTo(-0.35, 0);
  stone(slab(outline, 0.15).translate(0, 0.16, 0));
  parts.push(...letters(0.4, 0.078, 0.4, 2, 18));
  return parts;
}

export function shardParts(): TonedPart[] {
  const { parts, stone } = createPartList();
  // the snapped-off top of a stone, lying face up
  const outline = new THREE.Shape();
  outline.moveTo(-0.35, 0);
  outline.lineTo(-0.22, 0.12);
  outline.lineTo(-0.1, 0.02);
  outline.lineTo(0.02, 0.2);
  outline.lineTo(0.16, 0.06);
  outline.lineTo(0.27, 0.16);
  outline.lineTo(0.35, 0.1);
  outline.lineTo(0.35, 0.3);
  outline.absarc(0, 0.3, 0.35, 0, Math.PI, false);
  outline.lineTo(-0.35, 0);
  stone(
    slab(outline, 0.14)
      .rotateX(-Math.PI / 2)
      .translate(0, 0.07, 0.3),
  );
  return parts;
}
