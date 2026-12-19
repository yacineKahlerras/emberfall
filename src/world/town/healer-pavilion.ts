// The healer's pavilion on the west side of the plaza: an open-sided striped canopy on carved posts,
// a table of glowing remedies, herb bundles, a cot and crates of supplies.
import * as THREE from 'three';
import { batch, hdrColor } from '../../core/batch';
import { staticCylinder } from '../../core/physics';
import { range, pick } from '../../core/math';
import { reserve } from '../nature';
import { CITY } from '../layout';
import { TIMBER } from './palette';

const PAVILION_RADIUS = 3.4,
  POST_HEIGHT = 2.5;
const LILAC = 0xb8a8d8,
  CREAM = 0xf3ead8,
  TRIM_PURPLE = 0x6a4a8a;
const POTIONS = [0x8bf0c0, 0xff7aa8, 0x7ab8ff, 0xffd166, 0xb388ff];

// healer's pavilion (west): open-sided striped canopy on carved posts, a table of remedies
export function buildHealerPavilion() {
  const { x: cx, z: cz } = CITY;
  const hx = cx - 20,
    hz = cz - 1;
  buildCanopy(hx, hz);
  buildRemedies(hx, hz);
  reserve(hx, hz, PAVILION_RADIUS + 0.6);
}

/** The striped canopy with its valance, the dark underside, the finial and the six posts. */
function buildCanopy(hx: number, hz: number) {
  const R = PAVILION_RADIUS,
    postH = POST_HEIGHT;
  for (let i = 0; i < 12; i++) {
    // canopy in alternating stripes
    const stripe = new THREE.ConeGeometry(R + 0.3, 1.9, 2, 1, true, (i / 12) * Math.PI * 2, Math.PI / 6);
    batch.add(stripe, i % 2 ? LILAC : CREAM, { x: hx, y: postH + 0.95, z: hz });
    // scalloped valance hanging from the rim
    const angle = ((i + 0.5) / 12) * Math.PI * 2;
    batch.add(
      new THREE.CircleGeometry(0.55, 10, 0, Math.PI).rotateZ(Math.PI),
      i % 2 ? CREAM : LILAC,
      { x: hx + Math.sin(angle) * (R + 0.28), y: postH + 0.02, z: hz + Math.cos(angle) * (R + 0.28) },
      [0, angle, 0],
    );
  }
  // underside of the canopy (seen from inside)
  const canopyInside = new THREE.ConeGeometry(R + 0.26, 1.86, 24, 1, true);
  const indices = canopyInside.index!.array as Uint16Array;
  for (let i = 0; i < indices.length; i += 3) {
    const first = indices[i];
    indices[i] = indices[i + 2];
    indices[i + 2] = first;
  }
  canopyInside.computeVertexNormals();
  batch.add(canopyInside, 0x9a8ab8, { x: hx, y: postH + 0.94, z: hz });
  batch.cyl(R + 0.32, R + 0.32, 0.12, 24, TRIM_PURPLE, hx, postH + 0.02, hz);
  batch.cyl(0.12, 0.12, 0.9, 8, TIMBER, hx, postH + 2.2, hz);
  batch.add(new THREE.SphereGeometry(0.2, 10, 8), 0xd4af37, { x: hx, y: postH + 2.75, z: hz });
  batch.box(0.04, 0.5, 0.7, TRIM_PURPLE, hx, postH + 2.4, hz + 0.37);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = hx + Math.sin(angle) * R,
      pz = hz + Math.cos(angle) * R;
    batch.cyl(0.09, 0.11, postH, 8, TIMBER, px, postH / 2, pz);
    batch.add(new THREE.SphereGeometry(0.13, 8, 6), 0xd4af37, { x: px, y: postH + 0.12, z: pz });
    staticCylinder(px, postH / 2, pz, postH / 2, 0.12);
  }
}

// rug, table with glowing potions, herb bundles, a cot, crates of supplies
function buildRemedies(hx: number, hz: number) {
  const R = PAVILION_RADIUS,
    postH = POST_HEIGHT;
  batch.cyl(2.6, 2.6, 0.03, 20, 0x7a3a4a, hx, 0.03, hz);
  batch.cyl(2.2, 2.2, 0.035, 20, 0xc89a5a, hx, 0.035, hz);
  batch.solidBox(2.2, 0.08, 0.9, 0x7a5636, hx - 0.6, 0.85, hz, Math.PI / 2);
  for (const [ox, oz] of [
    [-0.45, -0.9],
    [-0.45, 0.9],
    [-0.75, -0.9],
    [-0.75, 0.9],
  ])
    batch.box(0.08, 0.85, 0.08, TIMBER, hx + ox, 0.42, hz + oz);
  for (let i = 0; i < 7; i++) {
    const px = hx - 0.6 + range(-0.3, 0.3),
      pz = hz - 0.85 + i * 0.28;
    const potionColor = POTIONS[i % POTIONS.length];
    batch.add(
      new THREE.SphereGeometry(0.09, 8, 6),
      hdrColor(potionColor, 1.8),
      { x: px, y: 0.98, z: pz },
      undefined,
      undefined,
      true,
    );
    batch.cyl(0.025, 0.03, 0.1, 6, 0xd8e8f0, px, 1.1, pz);
    batch.cyl(0.03, 0.03, 0.03, 6, 0x6a4a2e, px, 1.16, pz);
  }
  batch.box(0.4, 0.06, 0.3, 0xf1e6c8, hx - 0.65, 0.92, hz + 0.65, 0.3);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 1.2 + Math.PI * 0.9;
    const bundleX = hx + Math.sin(angle) * (R - 0.4),
      bundleZ = hz + Math.cos(angle) * (R - 0.4);
    batch.box(0.02, 0.4, 0.02, 0x3a2a1e, bundleX, postH - 0.2, bundleZ);
    batch.add(new THREE.ConeGeometry(0.12, 0.45, 6).rotateX(Math.PI), pick([0x6a9a3a, 0x8aa84a, 0xa86a3a]), {
      x: bundleX,
      y: postH - 0.55,
      z: bundleZ,
    });
  }
  batch.solidBox(0.9, 0.45, 2.0, 0x7a5636, hx - 2.1, 0.25, hz + 0.6, 0.15);
  batch.box(0.85, 0.12, 1.9, 0xf3ead8, hx - 2.1, 0.52, hz + 0.6, 0.15);
  batch.box(0.6, 0.15, 0.35, 0xe9e2f5, hx - 2.1, 0.62, hz - 0.1, 0.15);
  batch.solidBox(0.7, 0.7, 0.7, 0xb58a4f, hx + 0.2, 0.35, hz - 2.4, 0.4);
  batch.box(0.55, 0.55, 0.55, 0xa07a44, hx + 0.25, 1.0, hz - 2.4, 0.9);
}
