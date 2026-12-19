import * as THREE from 'three';
import { batch, hdr } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { range, rng, pick } from '../../core/math';
import { reserve } from '../nature';
import { STONES } from '../layout';
import { frontierSpots } from './spots';
import { gy, minY, local, faceTo, propBox } from './props';

const GREYS = [0x8a8880, 0x7e7c74, 0x938e82, 0x86857a, 0x7a7d76, 0x8f8a7c];
const LICHEN = [0xa8b04a, 0x9aa84a, 0xc8903a, 0xb8c0a0, 0xd2b45a, 0x7a9a5a];
const CYAN = 0x6fe0ff,
  VIOLET = 0xb07aff;

/** Smooth-ish hash so neighbouring box faces share their jitter and the stone stays closed. */
function h3(x: number, y: number, z: number, k: number) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 4.17) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** A weathered monolith: tapered, rounded crown, chipped faces. Base at y = 0, local +Z = inner face. */
function monolithGeo(w: number, h: number, d: number, seed: number) {
  const g = new THREE.BoxGeometry(w, h, d, 2, 5, 2);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const t = y / h;
    const taper = 1 - 0.28 * t * t;
    const jx = h3(x, y, z, seed) * 0.07 * w,
      jz = h3(x, y, z, seed + 1) * 0.025 * d,
      jy = h3(x, y, z, seed + 2) * 0.05 * h;
    x = x * taper + jx;
    z = z * taper + jz;
    if (t > 0.99)
      y -= Math.pow(Math.abs(x) / (w / 2), 2) * 0.45 * w + Math.abs(h3(x, 0, z, seed + 3)) * 0.12; // rounded, broken crown
    else if (t > 0.01) y += jy;
    p.setXYZ(i, x, y, z);
  }
  return g;
}

/** Glowing rune strokes carved into a face (local XY plane at z = 0). */
function glyph(cx: number, cy: number, s: number, color: THREE.Color) {
  const parts: THREE.BufferGeometry[] = [];
  const n = 2 + Math.floor(rng() * 3);
  parts.push(new THREE.BoxGeometry(0.035, s, 0.02).translate(cx, cy, 0));
  for (let i = 0; i < n; i++) {
    const g = new THREE.BoxGeometry(0.03, s * range(0.35, 0.6), 0.02);
    g.rotateZ(pick([0.7, -0.7, Math.PI / 2, 0.45, -0.45]));
    g.translate(cx + range(-0.12, 0.12) * s * 3, cy + range(-0.35, 0.35) * s, 0);
    parts.push(g);
  }
  return parts.map((g) => ({ g, color }));
}

export function buildStones() {
  const { x: SX, z: SZ } = STONES;
  const R = 9.2;
  const center = new THREE.Vector3(SX, gy(SX, SZ), SZ);
  const runeCol = () => hdr(rng() < 0.6 ? CYAN : VIOLET, range(1.1, 1.5));

  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.17 + range(-0.04, 0.04);
    const x = SX + Math.cos(a) * R,
      z = SZ + Math.sin(a) * R;
    const yaw = faceTo(x, z, SX, SZ) + range(-0.12, 0.12);
    const color = pick(GREYS);
    const w = range(1.2, 1.6),
      d = range(0.7, 0.95);
    if (i === 5) {
      // the fallen stone: lying on its back, half sunk, its stump still standing
      const h = 4.6;
      const g = monolithGeo(w, h, d, i * 7);
      const y = minY(x, z, 2.5) - 0.25;
      const fallYaw = yaw + 0.5;
      // toppled outward: rotated -90° about local X, the crown points along local -Z (away from the centre)
      const P = local(x, z, fallYaw);
      const [fx, fz] = P(0, -0.8);
      batch.add(g, color, { x: fx, y: y + d / 2, z: fz }, [-Math.PI / 2 + 0.06, fallYaw, 0.05]);
      const [cx, cz] = P(0, -0.8 - h / 2);
      propBox(cx, y + d / 2, cz, w / 2, d / 2, h / 2, fallYaw);
      batch.add(monolithGeo(w * 0.95, 0.9, d * 0.95, 99), color, { x, y: y - 0.1, z }, [0, yaw, 0]);
      for (let k = 0; k < 5; k++) {
        const [lx, lz] = P(range(-0.45, 0.45), -0.8 - range(0.5, h - 0.8));
        batch.add(
          new THREE.IcosahedronGeometry(range(0.15, 0.3), 0),
          pick(LICHEN),
          { x: lx, y: y + d + 0.01, z: lz },
          [0, rng() * 6, 0],
          { x: 1, y: 0.15, z: 1 },
        );
      }
      reserve(cx, cz, 2.8);
      continue;
    }
    const h = range(3.4, 5.0) * (i === 0 ? 1.25 : 1);
    const lean: [number, number] =
      i === 2 ? [-0.2, 0.04] : i === 7 ? [0.05, 0.16] : [range(-0.05, 0.05), range(-0.05, 0.05)];
    const y = minY(x, z, 0.9) - 0.6;
    const rot: [number, number, number] = [lean[0], yaw, lean[1]];
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ'));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    batch.add(monolithGeo(w, h, d, i * 7), color, { x, y, z }, rot);
    // collider: centre of the stone along its (leaning) axis
    const mid = new THREE.Vector3(0, h / 2, 0).applyMatrix4(m);
    staticBox(mid.x, mid.y, mid.z, w * 0.45, h / 2, d * 0.45, q);
    // lichen patches and moss at the foot (local space, then the stone's transform)
    const local3 = (lx: number, ly: number, lz: number) => new THREE.Vector3(lx, ly, lz).applyMatrix4(m);
    for (let k = 0; k < 7; k++) {
      const side = pick([1, -1]);
      const ly = range(0.7, h * 0.85);
      const taper = 1 - 0.28 * (ly / h) ** 2;
      const onFront = rng() < 0.6;
      const p = onFront
        ? local3(range(-0.4, 0.4) * w * taper, ly, side * (d / 2) * taper + side * 0.02)
        : local3(side * (w / 2) * taper + side * 0.02, ly, range(-0.3, 0.3) * d);
      const sc = range(0.12, 0.26);
      const g = new THREE.IcosahedronGeometry(1, 0);
      g.scale(onFront ? sc : 0.05, sc * range(0.6, 1.1), onFront ? 0.05 : sc);
      batch.add(g, pick(LICHEN), p, rot);
    }
    for (let k = 0; k < 4; k++) {
      const p = local3(range(-0.6, 0.6) * w, 0.62, range(-0.6, 0.6) * d);
      batch.add(
        new THREE.IcosahedronGeometry(range(0.2, 0.35), 0),
        0x4a6a32,
        { x: p.x, y: gy(p.x, p.z) + 0.05, z: p.z },
        [0, rng() * 6, 0],
        { x: 1.2, y: 0.4, z: 1.2 },
      );
    }
    // runes on the inner face of most stones
    if (i % 3 !== 1) {
      const col = runeCol();
      const n = 2 + Math.floor(rng() * 3);
      const glyphs: { g: THREE.BufferGeometry; color: THREE.Color }[] = [];
      for (let k = 0; k < n; k++) glyphs.push(...glyph(0, 1.5 + k * 0.62, 0.36, col));
      for (const { g, color: c } of glyphs) {
        // push each stroke onto the tapered, chipped face
        g.computeBoundingBox();
        const ly = g.boundingBox!.getCenter(new THREE.Vector3()).y;
        const taper = 1 - 0.28 * (ly / h) ** 2;
        g.translate(0, 0, (d / 2) * taper + 0.035);
        batch.add(g, c, { x, y, z }, rot, undefined, true);
      }
    }
    reserve(x, z, 1.6);
  }

  // --- the altar: a slab on two squat supports, runes cut into its face ---
  const ay = minY(SX, SZ, 1.6) - 0.15;
  const ar = 0.35;
  const A = local(SX, SZ, ar);
  // a low dais of fitted flagstones
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2,
      r = k % 2 ? 2.6 : 2.15;
    const fx = SX + Math.cos(a) * r,
      fz = SZ + Math.sin(a) * r;
    batch.add(
      new THREE.CylinderGeometry(0.5, 0.52, 0.2, 6),
      pick(GREYS),
      { x: fx, y: gy(fx, fz) + 0.03, z: fz },
      [0, rng() * 6, 0],
      { x: 1, y: 1, z: 0.75 },
    );
  }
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
  reserve(SX, SZ, 3.2);

  // little cairns between the stones
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    const cx = SX + Math.cos(a) * (R + 3.5),
      cz = SZ + Math.sin(a) * (R + 3.5);
    let y = gy(cx, cz);
    for (let k = 0; k < 4; k++) {
      const s = 0.38 - k * 0.07;
      batch.add(
        new THREE.DodecahedronGeometry(s, 0),
        pick(GREYS),
        { x: cx + range(-0.05, 0.05), y: y + s * 0.6, z: cz + range(-0.05, 0.05) },
        [rng() * 3, rng() * 3, 0],
        { x: 1, y: 0.65, z: 1 },
      );
      y += s * 1.05;
    }
    reserve(cx, cz, 0.8);
  }
  frontierSpots.stonesCenter.copy(center);
  frontierSpots.stonesAltar.set(SX, top, SZ);
}
