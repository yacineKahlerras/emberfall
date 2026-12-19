// The altar at the centre of the ring: a slab on two supports over a flagstone dais, rune carvings and offerings.
import * as THREE from 'three';
import { batch, hdr } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight, minY, local, propBox } from '../props';
import { GREYS, CYAN, VIOLET } from './palette';
import { SX, SZ } from './site';

type LocalFrame = ReturnType<typeof local>;

/** Builds the altar and returns the height of its top surface. */
export function buildAltar(): number {
  const ay = minY(SX, SZ, 1.6) - 0.15;
  const ar = 0.35;
  const A = local(SX, SZ, ar);
  layDais();
  const { slabY, top } = buildAltarSlab(ay, ar, A);
  const ringCol = carveAltarTop(ar, A, top);
  carveSlabSides(ar, A, slabY, ringCol);
  placeOfferings(A, top);
  reserve(SX, SZ, 3.2);
  return top;
}

function layDais() {
  // a low dais of fitted flagstones
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2,
      r = k % 2 ? 2.6 : 2.15;
    const fx = SX + Math.cos(a) * r,
      fz = SZ + Math.sin(a) * r;
    batch.add(
      new THREE.CylinderGeometry(0.5, 0.52, 0.2, 6),
      pick(GREYS),
      { x: fx, y: groundHeight(fx, fz) + 0.03, z: fz },
      [0, rng() * 6, 0],
      { x: 1, y: 1, z: 0.75 },
    );
  }
}

function buildAltarSlab(ay: number, ar: number, A: LocalFrame) {
  batch.cyl(1.9, 2.0, 0.3, 9, 0x858278, SX, ay + 0.15, SZ);
  for (const s of [-1, 1]) {
    const [px, pz] = A(s * 0.85, 0);
    batch.box(0.62, 0.92, 1.0, 0x7e7c74, px, ay + 0.66, pz, ar);
    batch.box(0.74, 0.12, 1.1, 0x86857a, px, ay + 0.26, pz, ar);
  }
  const slabY = ay + 1.05;
  batch.add(new THREE.BoxGeometry(2.7, 0.36, 1.4, 4, 1, 2), 0x8f8a80, { x: SX, y: slabY + 0.18, z: SZ }, [
    0.02,
    ar,
    -0.015,
  ]);
  propBox(SX, ay + 0.7, SZ, 1.35, 0.72, 0.7, ar);
  const top = slabY + 0.37;
  return { slabY, top };
}

function carveAltarTop(ar: number, A: LocalFrame, top: number) {
  // carved ring and strokes on the top, faintly lit
  const ringCol = hdr(CYAN, 1.25);
  batch.add(
    new THREE.TorusGeometry(0.42, 0.022, 3, 28).rotateX(Math.PI / 2),
    ringCol,
    { x: SX, y: top + 0.005, z: SZ },
    undefined,
    undefined,
    true,
  );
  batch.add(
    new THREE.TorusGeometry(0.22, 0.018, 3, 20).rotateX(Math.PI / 2),
    hdr(VIOLET, 1.3),
    { x: SX, y: top + 0.005, z: SZ },
    undefined,
    undefined,
    true,
  );
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const [px, pz] = [SX + Math.cos(a) * 0.62, SZ + Math.sin(a) * 0.62];
    batch.add(
      new THREE.BoxGeometry(0.03, 0.012, 0.16),
      ringCol,
      { x: px, y: top + 0.004, z: pz },
      [0, -a, 0],
      undefined,
      true,
    );
  }
  for (const s of [-1, 1]) {
    const [px, pz] = A(s * 1.0, 0);
    batch.add(
      new THREE.BoxGeometry(0.03, 0.012, 0.6),
      hdr(VIOLET, 1.2),
      { x: px, y: top + 0.004, z: pz },
      [0, ar, 0],
      undefined,
      true,
    );
    for (let k = 0; k < 3; k++) {
      const [qx, qz] = A(s * (0.78 + k * 0.12), range(-0.25, 0.25));
      batch.add(
        new THREE.BoxGeometry(0.025, 0.012, 0.14),
        hdr(VIOLET, 1.2),
        { x: qx, y: top + 0.004, z: qz },
        [0, ar + range(-0.8, 0.8), 0],
        undefined,
        true,
      );
    }
  }
  return ringCol;
}

function carveSlabSides(ar: number, A: LocalFrame, slabY: number, ringCol: THREE.Color) {
  // runes down the long faces of the slab
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const [px, pz] = A(-0.9 + k * 0.45, s * 0.71);
      batch.add(
        new THREE.BoxGeometry(0.03, 0.2, 0.02),
        ringCol,
        { x: px, y: slabY + 0.18, z: pz },
        [0, ar, range(-0.6, 0.6)],
        undefined,
        true,
      );
    }
  }
}

function placeOfferings(A: LocalFrame, top: number) {
  // offerings: guttered candles, a bowl, wilted flowers
  for (const [lx, lz] of [
    [-1.15, 0.45],
    [-1.05, -0.5],
    [1.12, 0.4],
    [1.2, -0.42],
  ]) {
    const [px, pz] = A(lx, lz);
    const ch = range(0.12, 0.24);
    batch.cyl(0.05, 0.055, ch, 6, 0xefe6cf, px, top + ch / 2, pz);
    batch.add(
      new THREE.ConeGeometry(0.025, 0.07, 4),
      hdr(0xffc46b, 2.4),
      { x: px, y: top + ch + 0.04, z: pz },
      undefined,
      undefined,
      true,
    );
  }
  {
    const [bx, bz] = A(0.6, 0.3);
    batch.cyl(0.18, 0.12, 0.1, 8, 0x6a5a4a, bx, top + 0.05, bz);
    const [fx, fz] = A(-0.5, -0.35);
    for (let k = 0; k < 4; k++)
      batch.add(new THREE.IcosahedronGeometry(0.05, 0), pick([0xb388ff, 0xf8f8ff, 0xd8c060]), {
        x: fx + range(-0.1, 0.1),
        y: top + 0.03,
        z: fz + range(-0.1, 0.1),
      });
  }
}
