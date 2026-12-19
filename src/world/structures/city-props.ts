// Street furniture shared by the town and the hamlet: lamp posts and market stalls.
import * as THREE from 'three';
import { batch, hdrColor } from '../../core/batch';
import { scene } from '../../core/engine';
import { pick } from '../../core/math';

// ---------- City ----------
export function buildLampPost(x: number, z: number, light: boolean) {
  batch.solidCyl(0.08, 0.12, 3.2, 6, 0x2e2e33, x, 1.6, z);
  batch.box(0.4, 0.5, 0.4, 0x2e2e33, x, 3.25, z);
  batch.box(0.28, 0.36, 0.28, hdrColor(0xffc46b, 3.5), x, 3.25, z, 0, true);
  batch.cone(0.35, 0.3, 4, 0x2e2e33, x, 3.65, z);
  if (light) {
    const lampLight = new THREE.PointLight(0xffb45e, 10, 14, 1.6);
    lampLight.position.set(x, 3.1, z);
    scene.add(lampLight);
  }
}

export function buildStall(x: number, z: number, rotY: number, color: number) {
  const cos = Math.cos(rotY),
    sin = Math.sin(rotY);
  for (const [lx, lz] of [
    [-1.4, -0.9],
    [1.4, -0.9],
    [-1.4, 0.9],
    [1.4, 0.9],
  ]) {
    batch.box(0.12, 2.4, 0.12, 0x5a3d2b, x + lx * cos + lz * sin, 1.2, z - lx * sin + lz * cos, rotY);
  }
  batch.solidBox(2.8, 0.9, 1.4, 0x7a5636, x, 0.45, z, rotY);
  for (let i = 0; i < 5; i++) {
    const lx = -1.35 + i * 0.68;
    batch.box(0.68, 0.12, 2.2, i % 2 ? 0xf4efe6 : color, x + lx * cos, 2.45, z - lx * sin, rotY);
  }
  // goods
  for (let i = 0; i < 4; i++) {
    const lx = -1 + i * 0.66;
    batch.box(0.4, 0.3, 0.4, pick([0xd9534f, 0xf0ad4e, 0x8bc34a, 0xffe082]), x + lx * cos, 1.05, z - lx * sin, rotY);
  }
}
