// The fields on Millbrook's outskirts: wheat, and fenced vegetable plots with scarecrows.
import { batch } from '../../../core/batch';
import * as THREE from 'three';
import { reserve } from '../../nature';
import { fence, wheatField, cropRows } from '../../town';
import { WOOD_D, groundHeight } from '../props';
import { cx, cz } from './frame';

export function buildFields() {
  wheatField(cx + 2, cz + 33, 16, 9, 0.05);
  wheatField(cx - 22, cz + 24, 10, 12, 0.5);
  wheatField(cx + 30, cz + 24, 12, 9, -0.35);
  plot(cx + 22, cz - 21, 12, 7, 's', [
    [0x3f8f3a, 0.28],
    [0xe07a2a, 0.36],
  ]);
  plot(cx + 26, cz + 13, 11, 7, 'n', [
    [0x5a9a3a, 0.3],
    [0x8a3a5a, 0.24],
  ]);
}

/** A fenced vegetable plot with a gate on its north or south side, rows of crops and a scarecrow. */
function plot(px: number, pz: number, w: number, d: number, gate: 'n' | 's', crops: [number, number][]) {
  const x0 = px - w / 2,
    x1 = px + w / 2,
    z0 = pz - d / 2,
    z1 = pz + d / 2;
  const gz = gate === 'n' ? z0 : z1,
    oz = gate === 'n' ? z1 : z0;
  fence(
    [
      [px - 1.4, gz],
      [x0, gz],
      [x0, oz],
      [x1, oz],
      [x1, gz],
      [px + 1.4, gz],
    ],
    false,
  );
  crops.forEach(([color, size], i) =>
    cropRows(px - w / 4 + (i * w) / 2, pz, Math.floor(d / 1.1) - 1, w / 2 - 1.2, color, size),
  );
  // scarecrow
  const sy = groundHeight(px, pz + 0.4);
  batch.box(0.1, 2.2, 0.1, WOOD_D, px, sy + 1.1, pz + 0.4);
  batch.box(1.4, 0.08, 0.08, WOOD_D, px, sy + 1.7, pz + 0.4);
  batch.box(0.5, 0.7, 0.3, 0x6a5a8a, px, sy + 1.55, pz + 0.4);
  batch.add(new THREE.IcosahedronGeometry(0.22, 1), 0xd8c088, { x: px, y: sy + 2.15, z: pz + 0.4 });
  batch.cone(0.42, 0.4, 8, 0xb89a48, px, sy + 2.42, pz + 0.4);
  batch.cyl(0.42, 0.42, 0.04, 8, 0xb89a48, px, sy + 2.24, pz + 0.4);
  reserve(px, pz, Math.max(w, d) * 0.6);
}
