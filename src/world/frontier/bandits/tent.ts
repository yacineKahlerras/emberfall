// An A-frame canvas tent with rolled-back flaps, guy ropes, patches and a bedroll.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD_D, ROPE, local, groundHeight, minY, vec3, cylinderBetween, propBox } from '../props';
import { CANVAS, TENTS } from './layout';
import { pos, toFire, G } from './camp-frame';

/** A-frame canvas tent; the opening at local +Z. */
function tent(x: number, z: number, rot: number, len: number, w: number, h: number, color: number) {
  const y = minY(x, z, Math.max(len, w) / 2) - 0.05;
  const P = local(x, z, rot);
  batch.roof(len, w, h, color, x, y, z, rot + Math.PI / 2);
  const dark = new THREE.Color(color).multiplyScalar(0.55);
  // dark opening and rolled-back flaps
  const [ox, oz] = P(0, len / 2 + 0.02);
  batch.roof(0.05, w * 0.5, h * 0.66, 0x1e1712, ox, y, oz, rot + Math.PI / 2);
  for (const s of [-1, 1]) {
    const [ax, az] = P(s * w * 0.27, len / 2 + 0.07),
      [bx, bz] = P(s * w * 0.1, len / 2 + 0.07);
    cylinderBetween(vec3(ax, y + 0.05, az), vec3(bx, y + h * 0.72, bz), 0.07, dark, 5);
  }
  // poles, ridge, guy ropes and stakes
  for (const e of [-1, 1]) {
    const [px, pz] = P(0, e * (len / 2 + 0.06));
    batch.cyl(0.05, 0.06, h + 0.3, 5, WOOD_D, px, y + (h + 0.3) / 2, pz);
    const [sx, sz] = P(0, e * (len / 2 + 1.15));
    cylinderBetween(vec3(px, y + h + 0.05, pz), vec3(sx, groundHeight(sx, sz) + 0.12, sz), 0.012, ROPE, 3);
    batch.box(0.06, 0.32, 0.06, WOOD_D, sx, groundHeight(sx, sz) + 0.1, sz);
    for (const s of [-1, 1]) {
      const [cx, cz] = P(s * (w / 2 + 0.15), e * (len / 2 - 0.2));
      batch.box(0.05, 0.25, 0.05, WOOD_D, cx, groundHeight(cx, cz) + 0.08, cz);
    }
  }
  {
    const [a, b] = [P(0, -len / 2 - 0.3), P(0, len / 2 + 0.3)];
    cylinderBetween(vec3(a[0], y + h + 0.02, a[1]), vec3(b[0], y + h + 0.02, b[1]), 0.05, WOOD_D, 5);
  }
  // sewn-on patches on the slopes
  const th = Math.atan2(h, w / 2),
    nl = Math.hypot(h, w / 2);
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1;
    const lz = range(-len / 3, len / 3);
    const t = range(0.3, 0.6);
    const lx = s * (w / 2) * (1 - t) + s * (h / nl) * 0.025,
      ly = h * t + (w / 2 / nl) * 0.025;
    const [px, pz] = P(lx, lz);
    batch.add(
      new THREE.BoxGeometry(range(0.4, 0.6), 0.02, range(0.4, 0.7)),
      pick([0x9a8466, 0x5a4a3a, 0xa86a4a]),
      { x: px, y: y + ly, z: pz },
      [0, rot, -s * th],
    );
  }
  // bedroll peeking out of the opening
  const [rx, rz] = P(0.2, len / 2 - 0.5);
  batch.add(
    new THREE.CylinderGeometry(0.18, 0.18, 0.9, 8).rotateZ(Math.PI / 2),
    pick([0x6a5a8a, 0x5a6a4a, 0x8a5a3a]),
    { x: rx, y: y + 0.18, z: rz },
    [0, rot, 0],
  );
  propBox(x, y + h * 0.45, z, w * 0.36, h * 0.45, len / 2, rot);
  reserve(x, z, Math.max(len, w) * 0.6 + 0.8);
}

/** Pitch the ring of tents around the fire. */
export function placeTents() {
  const tents = TENTS;
  tents.forEach(([da, r, len, w, h], i) => {
    const [tx, tz] = pos(G + da, r);
    tent(tx, tz, toFire(tx, tz) + range(-0.15, 0.15), len, w, h, CANVAS[i % CANVAS.length]);
  });
}
