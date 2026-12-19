// The fields on Millbrook's outskirts: wheat, and fenced vegetable plots with scarecrows.
import { batch } from '../../../core/batch';
import * as THREE from 'three';
import { reserve } from '../../nature';
import { buildFence, buildWheatField, buildCropRows } from '../../town';
import { WOOD_DARK, groundHeight } from '../props';
import { YARD_X, YARD_Z } from './frame';

export function buildFields() {
  buildWheatField(YARD_X + 2, YARD_Z + 33, 16, 9, 0.05);
  buildWheatField(YARD_X - 22, YARD_Z + 24, 10, 12, 0.5);
  buildWheatField(YARD_X + 30, YARD_Z + 24, 12, 9, -0.35);
  vegetablePlot(YARD_X + 22, YARD_Z - 21, 12, 7, 's', [
    [0x3f8f3a, 0.28],
    [0xe07a2a, 0.36],
  ]);
  vegetablePlot(YARD_X + 26, YARD_Z + 13, 11, 7, 'n', [
    [0x5a9a3a, 0.3],
    [0x8a3a5a, 0.24],
  ]);
}

/** A fenced vegetable plot with a gate on its north or south side, rows of crops and a scarecrow. */
function vegetablePlot(
  px: number,
  pz: number,
  width: number,
  depth: number,
  gate: 'n' | 's',
  crops: [number, number][],
) {
  const x0 = px - width / 2,
    x1 = px + width / 2,
    z0 = pz - depth / 2,
    z1 = pz + depth / 2;
  const gateZ = gate === 'n' ? z0 : z1,
    farZ = gate === 'n' ? z1 : z0;
  buildFence(
    [
      [px - 1.4, gateZ],
      [x0, gateZ],
      [x0, farZ],
      [x1, farZ],
      [x1, gateZ],
      [px + 1.4, gateZ],
    ],
    false,
  );
  crops.forEach(([color, size], i) =>
    buildCropRows(px - width / 4 + (i * width) / 2, pz, Math.floor(depth / 1.1) - 1, width / 2 - 1.2, color, size),
  );
  // scarecrow
  const scarecrowY = groundHeight(px, pz + 0.4);
  batch.box(0.1, 2.2, 0.1, WOOD_DARK, px, scarecrowY + 1.1, pz + 0.4);
  batch.box(1.4, 0.08, 0.08, WOOD_DARK, px, scarecrowY + 1.7, pz + 0.4);
  batch.box(0.5, 0.7, 0.3, 0x6a5a8a, px, scarecrowY + 1.55, pz + 0.4);
  batch.add(new THREE.IcosahedronGeometry(0.22, 1), 0xd8c088, { x: px, y: scarecrowY + 2.15, z: pz + 0.4 });
  batch.cone(0.42, 0.4, 8, 0xb89a48, px, scarecrowY + 2.42, pz + 0.4);
  batch.cyl(0.42, 0.42, 0.04, 8, 0xb89a48, px, scarecrowY + 2.24, pz + 0.4);
  reserve(px, pz, Math.max(width, depth) * 0.6);
}
