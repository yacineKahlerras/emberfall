// Small town furniture: benches, trees in planters, festive bunting and the wooden archways over the roads.
import * as THREE from 'three';
import { batch, hdrColor } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { pick } from '../../core/math';
import { TIMBER, STONE, FLOWERS } from './palette';

export function buildBench(x: number, z: number, rotY: number) {
  batch.box(1.8, 0.12, 0.5, 0x7a5636, x, 0.5, z, rotY);
  batch.box(1.8, 0.4, 0.1, 0x7a5636, x - Math.sin(rotY) * 0.22, 0.75, z - Math.cos(rotY) * 0.22, rotY);
  for (const sx of [-0.75, 0.75])
    batch.box(0.12, 0.5, 0.45, 0x4a3426, x + Math.cos(rotY) * sx, 0.25, z - Math.sin(rotY) * sx, rotY);
  staticBox(x, 0.4, z, 0.9, 0.4, 0.3, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY));
}

export function planterTree(x: number, z: number) {
  batch.solidCyl(0.8, 0.9, 0.6, 10, STONE, x, 0.3, z);
  batch.cyl(0.7, 0.7, 0.05, 10, 0x4a3a2a, x, 0.61, z);
  batch.cyl(0.12, 0.18, 2.4, 6, 0x6b4a32, x, 1.6, z);
  for (const [ox, oy, oz, r] of [
    [0, 3.3, 0, 1.3],
    [0.7, 2.9, 0.3, 0.8],
    [-0.6, 3.0, -0.4, 0.85],
    [0.1, 3.9, -0.2, 0.8],
  ]) {
    batch.add(new THREE.IcosahedronGeometry(r, 1), pick([0x5f9e3f, 0x6aab45, 0x548f38]), {
      x: x + ox,
      y: oy,
      z: z + oz,
    });
  }
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    batch.add(new THREE.IcosahedronGeometry(0.11, 0), pick(FLOWERS), {
      x: x + Math.cos(angle) * 0.55,
      y: 0.72,
      z: z + Math.sin(angle) * 0.55,
    });
  }
}

/** Festive pennant strings: sagging rope with little triangle flags. */
export function bunting(from: THREE.Vector3, to: THREE.Vector3, sag = 0.9) {
  const pennant = new THREE.ConeGeometry(0.17, 0.36, 3);
  pennant.rotateX(Math.PI).scale(1, 1, 0.12);
  const pieces = Math.max(4, Math.floor(from.distanceTo(to) / 0.7));
  let previous = from.clone();
  for (let i = 1; i <= pieces; i++) {
    const t = i / pieces;
    const point = from.clone().lerp(to, t);
    point.y -= Math.sin(t * Math.PI) * sag;
    const mid = previous.clone().add(point).multiplyScalar(0.5);
    const len = previous.distanceTo(point);
    const dir = point.clone().sub(previous).normalize();
    const rope = new THREE.CylinderGeometry(0.015, 0.015, len, 4);
    rope.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    batch.add(rope, 0x3a2a1e, mid);
    if (i < pieces)
      batch.add(pennant, FLOWERS[i % FLOWERS.length], { x: point.x, y: point.y - 0.2, z: point.z }, [
        0,
        Math.atan2(dir.x, dir.z) + Math.PI / 2,
        0,
      ]);
    previous = point;
  }
}

/** Wooden archway marking a road into town. */
export function roadArchway(x: number, z: number, rotY: number, banner: number) {
  const cos = Math.cos(rotY),
    sin = Math.sin(rotY);
  for (const sx of [-3.2, 3.2]) {
    const px = x + cos * sx,
      pz = z - sin * sx;
    batch.solidBox(0.5, 4.6, 0.5, TIMBER, px, 2.3, pz, rotY);
    batch.box(0.8, 0.5, 0.8, STONE, px, 0.25, pz, rotY);
    batch.box(0.22, 0.3, 0.22, hdrColor(0xffc46b, 3), px + sin * 0.4, 3.4, pz + cos * 0.4, rotY, true);
  }
  batch.box(7.6, 0.4, 0.5, TIMBER, x, 4.7, z, rotY);
  batch.roof(8.2, 1.4, 0.9, 0x8f3c2a, x, 4.9, z, rotY);
  batch.box(1.4, 1.6, 0.06, banner, x, 3.6, z, rotY);
  batch.box(0.6, 0.6, 0.07, 0xd4af37, x, 3.7, z, rotY);
}
