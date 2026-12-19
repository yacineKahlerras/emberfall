// The camp gate: two big posts, a crossbeam with skulls and a sign, and two leaves swung open inward.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, pick } from '../../../core/math';
import { WOOD_D, ROPE, LOGS, yawAlong, groundHeight, vec3, cylinderBetween, yawQuaternion } from '../props';
import { skull } from './skull';
import { pos, G, RP, gapHalf } from './camp-frame';

export function buildGate() {
  const nx = Math.cos(G),
    nz = Math.sin(G);
  const posts = [pos(G - gapHalf, RP), pos(G + gapHalf, RP)];
  buildGatePosts(posts, nx, nz);
  buildGateCrossbeam(posts, nx, nz);
  buildGateLeaves(posts, nx, nz);
}

function buildGatePosts(posts: [number, number][], nx: number, nz: number) {
  for (const [px, pz] of posts) {
    const y = groundHeight(px, pz);
    batch.add(new THREE.CylinderGeometry(0.42, 0.46, 7.6, 7), 0x5a3d2b, { x: px, y: y - 0.6 + 3.8, z: pz });
    batch.cone(0.42, 0.8, 7, 0x8a6a48, px, y + 7.4, pz);
    staticBox(px, y + 3, pz, 0.45, 3.6, 0.45);
    skull(px + nx * 0.47, y + 5.2, pz + nz * 0.47, Math.atan2(nx, nz), 1.1);
  }
}

function buildGateCrossbeam(posts: [number, number][], nx: number, nz: number) {
  const [ax, az] = posts[0],
    [bx, bz] = posts[1];
  const y = Math.max(groundHeight(ax, az), groundHeight(bx, bz));
  cylinderBetween(vec3(ax, y + 6.1, az), vec3(bx, y + 6.1, bz), 0.24, 0x5e4130, 7);
  cylinderBetween(vec3(ax, y + 5.55, az), vec3(bx, y + 5.55, bz), 0.18, 0x67462e, 7);
  const mx = (ax + bx) / 2,
    mz = (az + bz) / 2;
  skull(mx + nx * 0.3, y + 6.15, mz + nz * 0.3, Math.atan2(nx, nz), 1.5, true);
  // a crude sign hanging below
  for (const s of [-0.6, 0.6]) {
    const tx = mx - nz * s,
      tz = mz + nx * s;
    cylinderBetween(vec3(tx, y + 5.45, tz), vec3(tx, y + 4.9, tz), 0.012, ROPE, 3);
  }
  batch.box(1.7, 0.55, 0.08, 0x6e4a2e, mx + nx * 0.1, y + 4.7, mz + nz * 0.1, yawAlong(ax, az, bx, bz));
  batch.box(1.0, 0.08, 0.1, 0x8e1f2b, mx + nx * 0.12, y + 4.72, mz + nz * 0.12, yawAlong(ax, az, bx, bz) + 0.4);
  batch.box(1.0, 0.08, 0.1, 0x8e1f2b, mx + nx * 0.12, y + 4.72, mz + nz * 0.12, yawAlong(ax, az, bx, bz) - 0.4);
}

function buildGateLeaves(posts: [number, number][], nx: number, nz: number) {
  for (let k = 0; k < 2; k++) {
    const [hx, hz] = posts[k],
      [ox, oz] = posts[1 - k];
    const tl = Math.hypot(ox - hx, oz - hz);
    const tx = (ox - hx) / tl,
      tz = (oz - hz) / tl;
    const open = 1.25 + range(-0.1, 0.1);
    const dx = tx * Math.cos(open) - nx * Math.sin(open),
      dz = tz * Math.cos(open) - nz * Math.sin(open);
    const leaf = 3.0;
    const r2 = yawAlong(0, 0, dx, dz);
    for (let i = 0; i < 6; i++) {
      const d = 0.45 + i * 0.5;
      const x = hx + dx * d,
        z = hz + dz * d;
      const h = range(3.9, 4.3),
        y = groundHeight(x, z) + 0.05;
      batch.cyl(0.2, 0.21, h, 6, pick(LOGS), x, y + h / 2, z);
      batch.cone(0.2, 0.55, 6, 0x8a6a48, x, y + h + 0.27, z);
    }
    const cx = hx + dx * (leaf / 2 + 0.2),
      cz = hz + dz * (leaf / 2 + 0.2);
    const cy = groundHeight(cx, cz);
    // braces on the inner face (Z of the leaf)
    const inX = -dz,
      inZ = dx;
    const sgn = inX * -nx + inZ * -nz > 0 ? 1 : -1;
    for (const hy of [1.0, 3.0])
      batch.box(leaf, 0.2, 0.12, WOOD_D, cx + inX * sgn * 0.24, cy + hy, cz + inZ * sgn * 0.24, r2);
    batch.add(
      new THREE.BoxGeometry(leaf * 1.1, 0.16, 0.1),
      WOOD_D,
      { x: cx + inX * sgn * 0.26, y: cy + 2.0, z: cz + inZ * sgn * 0.26 },
      [0, r2, 0.6],
    );
    staticBox(cx, cy + 2.1, cz, leaf / 2, 2.1, 0.22, yawQuaternion(r2));
  }
}
