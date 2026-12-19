import * as THREE from 'three';
import { batch, hdr } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { range, rng, pick } from '../../core/math';
import { addSmokeSource } from '../../game/smoke';
import { reserve } from '../nature';
import { flame } from '../structures';
import { BANDITS } from '../layout';
import { frontierSpots } from './spots';
import {
  WOOD,
  WOOD_D,
  WOOD_L,
  IRON,
  ROPE,
  BONE,
  LOGS,
  HAY,
  local,
  faceTo,
  alongX,
  gy,
  minY,
  V,
  line,
  propBox,
  qY,
  barrel,
  crate,
  sack,
  seatLog,
  woodpile,
  banner,
  hayBale,
} from './props';

const { x: BX, z: BZ } = BANDITS;
const RP = BANDITS.r - 4; // palisade radius
/** Gate faces the road to Millbrook (east-south-east). */
const G = Math.atan2(150 - BZ, -142 - BX);
const pos = (a: number, r: number): [number, number] => [BX + Math.cos(a) * r, BZ + Math.sin(a) * r];
const toFire = (x: number, z: number) => faceTo(x, z, BX, BZ);
const CANVAS = [0x8a3a2e, 0x7a5a3e, 0x9a8466, 0x6e3a2a, 0x8c6a4a];

function skull(x: number, y: number, z: number, rot: number, s = 1, horns = false) {
  const P = local(x, z, rot);
  batch.add(new THREE.IcosahedronGeometry(0.17 * s, 1), BONE, { x, y, z }, [0, rot, 0], { x: 1, y: 0.95, z: 1.1 });
  const [jx, jz] = P(0, 0.07 * s);
  batch.box(0.2 * s, 0.1 * s, 0.18 * s, 0xd8ccb0, jx, y - 0.14 * s, jz, rot);
  for (const ex of [-0.065, 0.065]) {
    const [ex2, ez2] = P(ex * s, 0.155 * s);
    batch.box(0.06 * s, 0.06 * s, 0.03 * s, 0x1a1210, ex2, y - 0.01 * s, ez2, rot);
  }
  if (horns) {
    for (const sx of [-1, 1]) {
      const [hx, hz] = P(sx * 0.2 * s, 0);
      batch.add(new THREE.ConeGeometry(0.06 * s, 0.42 * s, 5), 0xcfc2a0, { x: hx, y: y + 0.12 * s, z: hz }, [
        0,
        rot,
        -sx * 0.9,
      ]);
    }
  }
}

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
    line(V(ax, y + 0.05, az), V(bx, y + h * 0.72, bz), 0.07, dark, 5);
  }
  // poles, ridge, guy ropes and stakes
  for (const e of [-1, 1]) {
    const [px, pz] = P(0, e * (len / 2 + 0.06));
    batch.cyl(0.05, 0.06, h + 0.3, 5, WOOD_D, px, y + (h + 0.3) / 2, pz);
    const [sx, sz] = P(0, e * (len / 2 + 1.15));
    line(V(px, y + h + 0.05, pz), V(sx, gy(sx, sz) + 0.12, sz), 0.012, ROPE, 3);
    batch.box(0.06, 0.32, 0.06, WOOD_D, sx, gy(sx, sz) + 0.1, sz);
    for (const s of [-1, 1]) {
      const [cx, cz] = P(s * (w / 2 + 0.15), e * (len / 2 - 0.2));
      batch.box(0.05, 0.25, 0.05, WOOD_D, cx, gy(cx, cz) + 0.08, cz);
    }
  }
  {
    const [a, b] = [P(0, -len / 2 - 0.3), P(0, len / 2 + 0.3)];
    line(V(a[0], y + h + 0.02, a[1]), V(b[0], y + h + 0.02, b[1]), 0.05, WOOD_D, 5);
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

function watchPlatform(x: number, z: number, rot: number, H = 5) {
  const y = minY(x, z, 1.8);
  const top = y + H;
  const P = local(x, z, rot);
  const q = qY(rot);
  const S = 1.35;
  for (const [lx, lz] of [
    [-S, -S],
    [S, -S],
    [-S, S],
    [S, S],
  ]) {
    const [px, pz] = P(lx, lz);
    batch.add(new THREE.CylinderGeometry(0.13, 0.16, H + 2.6, 6), pick(LOGS), {
      x: px,
      y: y - 0.3 + (H + 2.6) / 2,
      z: pz,
    });
    batch.cone(0.13, 0.35, 6, 0x8a6a48, px, y + H + 2.47, pz);
    propBox(px, y + H / 2, pz, 0.15, H / 2, 0.15, q);
  }
  // cross bracing under the floor
  for (const [ax, az, bx, bz] of [
    [-S, -S, S, -S],
    [-S, S, S, S],
    [-S, -S, -S, S],
    [S, -S, S, S],
  ]) {
    const [p0x, p0z] = P(ax, az),
      [p1x, p1z] = P(bx, bz);
    line(V(p0x, y + 0.6, p0z), V(p1x, y + H - 0.5, p1z), 0.06, WOOD_D, 4);
    line(V(p1x, y + 0.6, p1z), V(p0x, y + H - 0.5, p0z), 0.06, WOOD_D, 4);
    line(V(p0x, y + H - 0.25, p0z), V(p1x, y + H - 0.25, p1z), 0.08, WOOD_D, 5);
  }
  // plank floor
  for (let i = 0; i < 7; i++) {
    const [px, pz] = P(-1.45 + i * 0.483, 0);
    batch.box(0.47, 0.14, 3.2, i % 2 ? WOOD : 0x84603e, px, top - 0.07, pz, rot);
  }
  staticBox(x, top - 0.11, z, 1.6, 0.11, 1.6, q);
  // railing on three sides, a plank breastwork facing out (local -Z, toward the wall)
  for (const [ax, az, bx, bz, solid] of [
    [-S, -S, S, -S, true],
    [-S, -S, -S, S, false],
    [S, -S, S, S, false],
  ] as [number, number, number, number, boolean][]) {
    const [p0x, p0z] = P(ax, az),
      [p1x, p1z] = P(bx, bz);
    const mx = (p0x + p1x) / 2,
      mz = (p0z + p1z) / 2,
      r2 = alongX(p0x, p0z, p1x, p1z);
    if (solid) batch.box(2.8, 0.9, 0.1, 0x6e4a2e, mx, top + 0.45, mz, r2);
    else for (const hy of [0.5, 1.0]) line(V(p0x, top + hy, p0z), V(p1x, top + hy, p1z), 0.045, WOOD_D, 4);
    propBox(mx, top + 0.55, mz, 1.4, 0.55, 0.08, r2);
  }
  // roof of hides
  batch.roof(3.5, 3.6, 1.0, 0x6a4a32, x, y + H + 2.2, z, rot);
  // ladder on the camp side (+Z)
  for (const s of [-0.32, 0.32]) {
    const [ax, az] = P(s, S + 1.25),
      [bx, bz] = P(s, S + 0.3);
    line(V(ax, gy(ax, az), az), V(bx, top + 0.9, bz), 0.05, WOOD_L, 4);
  }
  for (let k = 1; k < 15; k++) {
    const t = k / 15;
    const [ax, az] = P(-0.32, S + 1.25 - t * 0.95),
      [bx, bz] = P(0.32, S + 1.25 - t * 0.95);
    const yy = gy(ax, az) * (1 - t) + (top + 0.9) * t;
    line(V(ax, yy, az), V(bx, yy, bz), 0.03, WOOD_L, 4);
  }
  // a quiver rack and a lantern up top
  const [qx, qz] = P(1.0, -0.9);
  batch.cyl(0.12, 0.1, 0.55, 6, 0x6a3a22, qx, top + 0.28, qz);
  for (let i = 0; i < 4; i++)
    batch.box(0.02, 0.3, 0.02, 0xd8d0c0, qx + range(-0.05, 0.05), top + 0.65, qz + range(-0.05, 0.05));
  frontierSpots.banditPlatforms.push(new THREE.Vector3(x, top, z));
  reserve(x, z, 3);
}

function chiefTent(x: number, z: number, rot: number) {
  const y = minY(x, z, 3.5) - 0.05;
  const P = local(x, z, rot);
  const R = 3.4,
    WH = 2.3;
  const RED = 0x7e2a22,
    RED2 = 0x5e1e18,
    TRIM = 0xb8904a;
  // wall panels around a circle, open at the front
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2; // 0 = local +Z (front)
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.45) continue;
    const lx = Math.sin(a) * R,
      lz = Math.cos(a) * R;
    const [px, pz] = P(lx, lz);
    const wr = rot + a;
    batch.box(2 * R * Math.sin(Math.PI / N) + 0.06, WH, 0.1, i % 2 ? RED : RED2, px, y + WH / 2, pz, wr);
    propBox(px, y + WH / 2, pz, R * Math.sin(Math.PI / N) + 0.05, WH / 2, 0.12, wr);
  }
  batch.cyl(R + 0.02, R + 0.02, 0.18, N, TRIM, x, y + WH - 0.1, z);
  // conical roof (its underside is the ceiling), scalloped trim
  batch.cone(R + 0.45, 2.6, N, RED, x, y + WH + 1.3, z);
  batch.cyl(R + 0.5, R + 0.5, 0.22, N, TRIM, x, y + WH + 0.05, z);
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    batch.add(
      new THREE.ConeGeometry(0.28, 0.4, 3).rotateX(Math.PI),
      i % 2 ? RED2 : TRIM,
      { x: x + Math.cos(a) * (R + 0.48), y: y + WH - 0.25, z: z + Math.sin(a) * (R + 0.48) },
      [0, Math.PI / 2 - a, 0],
      { x: 1, y: 1, z: 0.15 },
    );
  }
  // centre pole rising through the apex with a horned skull
  batch.cyl(0.1, 0.12, WH + 3.6, 6, WOOD_D, x, y + (WH + 3.6) / 2, z);
  skull(x, y + WH + 3.5, z, rot, 1.4, true);
  // tied-back door flaps and torches flanking the opening
  for (const s of [-1, 1]) {
    const [fx, fz] = P(s * R * Math.sin(0.5), R * Math.cos(0.5) + 0.05);
    batch.add(new THREE.CylinderGeometry(0.14, 0.2, WH, 6), RED2, { x: fx, y: y + WH / 2, z: fz });
    const [tx, tz] = P(s * 1.9, R + 0.8);
    const ty = gy(tx, tz);
    line(V(tx, ty - 0.2, tz), V(tx, ty + 1.9, tz), 0.05, WOOD_D, 5);
    batch.cyl(0.12, 0.08, 0.18, 6, IRON, tx, ty + 1.95, tz);
    flame(tx, ty + 2.0, tz, false, 0.9);
  }
  // inside: furs, a crude throne, a bedroll, a lantern
  batch.cyl(2.3, 2.3, 0.03, 12, 0x4a3426, x, y + 0.07, z);
  batch.cyl(1.6, 1.6, 0.035, 10, 0x6a4a2e, x, y + 0.08, z);
  const [thx, thz] = P(-1.7, -1.6);
  const trot = rot + 0.6;
  const T = local(thx, thz, trot);
  batch.box(1.0, 0.5, 0.8, WOOD, thx, y + 0.3, thz, trot);
  let [ax, az] = T(0, -0.42);
  batch.box(1.1, 1.5, 0.16, WOOD_D, ax, y + 0.95, az, trot);
  skull(ax, y + 1.85, az, trot, 1.1, true);
  [ax, az] = T(0, 0.05);
  batch.box(0.9, 0.08, 0.7, 0x8a7a6a, ax, y + 0.58, az, trot);
  propBox(thx, y + 0.5, thz, 0.55, 0.5, 0.45, trot);
  const [bdx, bdz] = P(1.7, -1.4);
  batch.box(0.9, 0.2, 1.9, 0x6e5a4a, bdx, y + 0.12, bdz, rot - 0.6);
  batch.box(0.9, 0.08, 1.2, 0x8a3a2e, bdx, y + 0.25, bdz, rot - 0.6);
  batch.box(0.25, 0.25, 0.25, hdr(0xffb653, 2.2), x, y + 2.6, z, 0, true);
  const [cx, cz] = P(0, -R + 1.0);
  frontierSpots.banditChest.set(cx, gy(cx, cz), cz);
  frontierSpots.banditChestYaw = rot;
  const [kx, kz] = P(0, R + 3.2);
  frontierSpots.chiefSpot.set(kx, gy(kx, kz), kz);
  reserve(x, z, R + 1.5);
}

function cage(x: number, z: number, rot: number) {
  const y = minY(x, z, 1.4);
  const P = local(x, z, rot);
  const W = 2.4,
    H = 2.3,
    F = 0.3;
  batch.box(W + 0.2, F, W + 0.2, 0x5e4130, x, y + F / 2, z, rot);
  batch.box(W - 0.2, 0.06, W - 0.2, HAY, x, y + F + 0.02, z, rot);
  for (const [lx, lz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const [px, pz] = P((lx * W) / 2, (lz * W) / 2);
    batch.box(0.16, H + 0.1, 0.16, WOOD_D, px, y + F + H / 2, pz, rot);
  }
  // bars on each side, lashed top and bottom
  for (let side = 0; side < 4; side++) {
    const sr = rot + (side * Math.PI) / 2;
    const S = local(x, z, sr);
    for (let i = 1; i < 8; i++) {
      const [px, pz] = S(-W / 2 + (i * W) / 8, W / 2);
      batch.cyl(0.045, 0.05, H, 5, pick(LOGS), px, y + F + H / 2, pz);
    }
    for (const hy of [0.15, H - 0.1]) {
      const [mx, mz] = S(0, W / 2);
      batch.box(W, 0.1, 0.1, WOOD_D, mx, y + F + hy, mz, sr);
    }
    const [mx, mz] = S(0, W / 2);
    propBox(mx, y + F + H / 2, mz, W / 2, H / 2 + F / 2, 0.08, sr);
  }
  for (let i = 0; i < 6; i++) {
    const [ax, az] = P(-W / 2, -W / 2 + (i + 0.5) * (W / 6)),
      [bx, bz] = P(W / 2, -W / 2 + (i + 0.5) * (W / 6));
    line(V(ax, y + F + H + 0.05, az), V(bx, y + F + H + 0.05, bz), 0.05, WOOD_D, 4);
  }
  // padlock on the door side, a bucket inside, chain
  const [lx, lz] = P(0.4, W / 2 + 0.08);
  batch.box(0.14, 0.18, 0.08, 0x6a6a70, lx, y + F + 1.1, lz, rot);
  const [bx, bz] = P(0.7, -0.6);
  batch.cyl(0.18, 0.14, 0.3, 8, 0x6e4a2e, bx, y + F + 0.15, bz);
  frontierSpots.prisoner.set(x, y + F, z);
  reserve(x, z, 2.2);
}

function weaponRack(x: number, z: number, rot: number) {
  const y = gy(x, z);
  const P = local(x, z, rot);
  for (const s of [-1, 1]) {
    const [px, pz] = P(s * 1.1, 0);
    batch.box(0.12, 1.7, 0.12, WOOD_D, px, y + 0.85, pz, rot);
  }
  batch.box(2.4, 0.1, 0.14, WOOD_D, x, y + 1.45, z, rot);
  batch.box(2.4, 0.1, 0.3, WOOD_D, x, y + 0.35, z, rot);
  for (let i = 0; i < 5; i++) {
    const lx = -0.85 + i * 0.42;
    const [px, pz] = P(lx, 0.06);
    const tilt = range(-0.12, 0.12);
    if (i % 2 === 0) {
      // spear
      batch.add(new THREE.CylinderGeometry(0.025, 0.03, 2.2, 5), WOOD_L, { x: px, y: y + 1.2, z: pz }, [0, rot, tilt]);
      batch.add(
        new THREE.ConeGeometry(0.06, 0.3, 4),
        0xb0b8c0,
        { x: px - Math.cos(rot) * tilt * 1.15, y: y + 2.42, z: pz + Math.sin(rot) * tilt * 1.15 },
        [0, rot, tilt],
      );
    } else {
      // axe
      batch.add(new THREE.CylinderGeometry(0.03, 0.035, 1.2, 5), WOOD_L, { x: px, y: y + 0.95, z: pz }, [0, rot, tilt]);
      const [hx, hz] = P(lx + 0.12, 0.06);
      batch.box(0.22, 0.26, 0.04, 0x9aa0a8, hx, y + 1.42, hz, rot);
    }
  }
  // a shield leaning on the rack
  const [sx, sz] = P(1.35, 0.25);
  batch.add(
    new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12).rotateX(Math.PI / 2),
    0x7a2a22,
    { x: sx, y: y + 0.45, z: sz },
    [-0.25, rot, 0],
  );
  batch.add(
    new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8).rotateX(Math.PI / 2),
    0x8a8a90,
    { x: sx, y: y + 0.45, z: sz },
    [-0.25, rot, 0],
  );
  propBox(x, y + 0.85, z, 1.2, 0.85, 0.2, rot);
  reserve(x, z, 1.4);
}

function skullPole(x: number, z: number, rot: number) {
  const y = gy(x, z);
  line(V(x, y - 0.3, z), V(x, y + 2.9, z), 0.07, WOOD_D, 6, 0.05);
  skull(x, y + 3.0, z, rot, 1.1, true);
  const P = local(x, z, rot);
  const [ax, az] = P(-0.5, 0),
    [bx, bz] = P(0.5, 0);
  line(V(ax, y + 2.4, az), V(bx, y + 2.4, bz), 0.04, WOOD_D, 4);
  for (const s of [-0.42, 0.42]) {
    const [px, pz] = P(s, 0);
    line(V(px, y + 2.38, pz), V(px, y + 1.95, pz), 0.01, ROPE, 3);
    batch.box(0.05, 0.3, 0.05, BONE, px, y + 1.8, pz, rot + s);
  }
  const [rx, rz] = P(0.1, 0.08);
  batch.add(new THREE.BoxGeometry(0.3, 0.6, 0.02), 0x8e1f2b, { x: rx, y: y + 2.05, z: rz }, [0, rot, 0.1]);
  propBox(x, y + 1.3, z, 0.12, 1.3, 0.12, rot);
}

export function buildBandits() {
  // --- palisade of sharpened logs ---
  const gapHalf = 3.3 / RP;
  const start = G + gapHalf,
    end = G + Math.PI * 2 - gapHalf;
  const step = 0.5 / RP;
  for (let a = start; a <= end + 1e-6; a += step) {
    const [x, z] = pos(a + range(-0.003, 0.003), RP + range(-0.08, 0.08));
    const r = range(0.22, 0.28),
      h = range(4.4, 5.3);
    const base = gy(x, z) - 0.6;
    const col = pick(LOGS);
    batch.add(new THREE.CylinderGeometry(r, r * 1.06, h, 6), col, { x, y: base + h / 2, z }, [
      range(-0.025, 0.025),
      rng() * 6,
      range(-0.025, 0.025),
    ]);
    batch.add(new THREE.ConeGeometry(r, 0.75, 6), 0x8a6a48, { x, y: base + h + 0.37, z }, [0, rng() * 6, 0]);
  }
  // binding beams inside and colliders, chord by chord
  const chords = Math.ceil(((end - start) * RP) / 3);
  for (let i = 0; i < chords; i++) {
    const a0 = start + ((end - start) * i) / chords,
      a1 = start + ((end - start) * (i + 1)) / chords;
    const [x0, z0] = pos(a0, RP),
      [x1, z1] = pos(a1, RP);
    const mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2,
      len = Math.hypot(x1 - x0, z1 - z0);
    const r2 = alongX(x0, z0, x1, z1);
    const yb = gy(mx, mz);
    const [ix, iz] = pos((a0 + a1) / 2, RP - 0.36);
    for (const hy of [1.2, 3.3]) batch.box(len + 0.1, 0.16, 0.14, WOOD_D, ix, yb + hy, iz, r2);
    staticBox(mx, yb + 2.2, mz, len / 2 + 0.05, 2.8, 0.38, qY(r2));
  }
  // --- gate: two big posts, a crossbeam with skulls, leaves swung open inward ---
  const nx = Math.cos(G),
    nz = Math.sin(G);
  const posts = [pos(G - gapHalf, RP), pos(G + gapHalf, RP)];
  for (const [px, pz] of posts) {
    const y = gy(px, pz);
    batch.add(new THREE.CylinderGeometry(0.42, 0.46, 7.6, 7), 0x5a3d2b, { x: px, y: y - 0.6 + 3.8, z: pz });
    batch.cone(0.42, 0.8, 7, 0x8a6a48, px, y + 7.4, pz);
    staticBox(px, y + 3, pz, 0.45, 3.6, 0.45);
    skull(px + nx * 0.47, y + 5.2, pz + nz * 0.47, Math.atan2(nx, nz), 1.1);
  }
  {
    const [ax, az] = posts[0],
      [bx, bz] = posts[1];
    const y = Math.max(gy(ax, az), gy(bx, bz));
    line(V(ax, y + 6.1, az), V(bx, y + 6.1, bz), 0.24, 0x5e4130, 7);
    line(V(ax, y + 5.55, az), V(bx, y + 5.55, bz), 0.18, 0x67462e, 7);
    const mx = (ax + bx) / 2,
      mz = (az + bz) / 2;
    skull(mx + nx * 0.3, y + 6.15, mz + nz * 0.3, Math.atan2(nx, nz), 1.5, true);
    // a crude sign hanging below
    for (const s of [-0.6, 0.6]) {
      const tx = mx - nz * s,
        tz = mz + nx * s;
      line(V(tx, y + 5.45, tz), V(tx, y + 4.9, tz), 0.012, ROPE, 3);
    }
    batch.box(1.7, 0.55, 0.08, 0x6e4a2e, mx + nx * 0.1, y + 4.7, mz + nz * 0.1, alongX(ax, az, bx, bz));
    batch.box(1.0, 0.08, 0.1, 0x8e1f2b, mx + nx * 0.12, y + 4.72, mz + nz * 0.12, alongX(ax, az, bx, bz) + 0.4);
    batch.box(1.0, 0.08, 0.1, 0x8e1f2b, mx + nx * 0.12, y + 4.72, mz + nz * 0.12, alongX(ax, az, bx, bz) - 0.4);
  }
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
    const r2 = alongX(0, 0, dx, dz);
    for (let i = 0; i < 6; i++) {
      const d = 0.45 + i * 0.5;
      const x = hx + dx * d,
        z = hz + dz * d;
      const h = range(3.9, 4.3),
        y = gy(x, z) + 0.05;
      batch.cyl(0.2, 0.21, h, 6, pick(LOGS), x, y + h / 2, z);
      batch.cone(0.2, 0.55, 6, 0x8a6a48, x, y + h + 0.27, z);
    }
    const cx = hx + dx * (leaf / 2 + 0.2),
      cz = hz + dz * (leaf / 2 + 0.2);
    const cy = gy(cx, cz);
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
    staticBox(cx, cy + 2.1, cz, leaf / 2, 2.1, 0.22, qY(r2));
  }
  reserve(BX, BZ, RP + 3);

  // --- watch platforms flanking the gate inside ---
  for (const s of [-1, 1]) {
    const [px, pz] = pos(G + s * 0.62, RP - 4.5);
    watchPlatform(px, pz, toFire(px, pz));
  }

  // --- central campfire: stone ring, logs, a roasting spit, seats ---
  {
    const y = gy(BX, BZ);
    batch.cyl(1.25, 1.3, 0.05, 12, 0x2e2622, BX, y + 0.02, BZ);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const sx = BX + Math.cos(a) * 1.1,
        sz = BZ + Math.sin(a) * 1.1;
      batch.add(
        new THREE.DodecahedronGeometry(range(0.22, 0.3), 0),
        pick([0x77736c, 0x6a665f, 0x84807a]),
        { x: sx, y: gy(sx, sz) + 0.1, z: sz },
        [rng() * 3, rng() * 3, 0],
        { x: 1, y: 0.75, z: 1 },
      );
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.3;
      batch.add(
        new THREE.CylinderGeometry(0.1, 0.12, 1.3, 6).rotateZ(Math.PI / 2),
        0x3a2a1e,
        { x: BX, y: y + 0.18 + (i % 2) * 0.08, z: BZ },
        [0, a, 0.25 * (i % 2 ? 1 : -1)],
      );
    }
    for (let i = 0; i < 6; i++)
      batch.add(
        new THREE.DodecahedronGeometry(0.09, 0),
        hdr(0xff5a1a, 1.8),
        { x: BX + range(-0.4, 0.4), y: y + 0.08, z: BZ + range(-0.4, 0.4) },
        undefined,
        undefined,
        true,
      );
    flame(BX, y + 0.15, BZ, true, 1.9);
    addSmokeSource(new THREE.Vector3(BX, y + 1.6, BZ), true);
    frontierSpots.banditFire.set(BX, y, BZ);
    // spit across the fire, perpendicular to the gate axis
    const sr = G + Math.PI / 2;
    const S = local(BX, BZ, sr);
    for (const s of [-1, 1]) {
      const [px, pz] = S(s * 1.45, 0);
      const py = gy(px, pz);
      line(V(px, py - 0.2, pz), V(px, py + 1.05, pz), 0.04, WOOD_D, 5);
      const [ax, az] = S(s * 1.45, 0.16),
        [bx, bz] = S(s * 1.45, -0.16);
      line(V(px, py + 0.95, pz), V(ax, py + 1.3, az), 0.03, WOOD_D, 4);
      line(V(px, py + 0.95, pz), V(bx, py + 1.3, bz), 0.03, WOOD_D, 4);
    }
    {
      const [ax, az] = S(-1.75, 0),
        [bx, bz] = S(1.75, 0);
      line(V(ax, y + 1.15, az), V(bx, y + 1.15, bz), 0.035, 0x3a2a1e, 5);
      // a roasting boar haunch
      batch.add(new THREE.IcosahedronGeometry(0.4, 1), 0x7a3a1e, { x: BX, y: y + 1.12, z: BZ }, [0, sr, 0], {
        x: 1.6,
        y: 0.85,
        z: 0.9,
      });
      const [lx, lz] = S(0.75, 0);
      batch.add(new THREE.IcosahedronGeometry(0.18, 0), 0x8a4a2a, { x: lx, y: y + 1.12, z: lz }, [0, sr, 0], {
        x: 1.2,
        y: 0.8,
        z: 0.8,
      });
      const [ex, ez] = S(0.98, 0);
      batch.add(new THREE.SphereGeometry(0.07, 6, 4), BONE, { x: ex, y: y + 1.12, z: ez });
      const [hx, hz] = S(1.7, 0.02);
      batch.box(0.06, 0.3, 0.06, WOOD_D, hx, y + 1.0, hz, sr);
    }
    for (let i = 0; i < 4; i++) {
      const a = G + Math.PI / 4 + (i * Math.PI) / 2;
      const [lx, lz] = pos(a, 3.3);
      seatLog(lx, lz, alongX(0, 0, -Math.sin(a), Math.cos(a)), range(1.8, 2.3));
    }
    // tankards and a cooking pot by the seats
    for (let i = 0; i < 3; i++) {
      const a = G + 0.2 + i * 2.1;
      const [tx, tz] = pos(a, 2.55);
      batch.cyl(0.07, 0.065, 0.16, 7, 0x6e4a2e, tx, gy(tx, tz) + 0.08, tz);
    }
    const [kx, kz] = pos(G - 0.5, 2.6);
    batch.cyl(0.32, 0.26, 0.4, 10, 0x2a2a2e, kx, gy(kx, kz) + 0.2, kz);
    batch.cyl(0.26, 0.26, 0.03, 10, 0x6a4a2a, kx, gy(kx, kz) + 0.39, kz);
    reserve(BX, BZ, 4.5);
  }

  // --- tents around the fire, the chief's pavilion at the back ---
  const tents: [number, number, number, number, number][] = [
    [1.25, 13, 3.4, 2.8, 2.1],
    [1.9, 13.5, 3.0, 2.6, 1.9],
    [-1.25, 13, 3.6, 3.0, 2.2],
    [-1.9, 13.5, 3.0, 2.6, 1.9],
    [2.55, 12.5, 3.2, 2.7, 2.0],
  ];
  tents.forEach(([da, r, len, w, h], i) => {
    const [tx, tz] = pos(G + da, r);
    tent(tx, tz, toFire(tx, tz) + range(-0.15, 0.15), len, w, h, CANVAS[i % CANVAS.length]);
  });
  {
    const [cx, cz] = pos(G + Math.PI, 15.5);
    chiefTent(cx, cz, toFire(cx, cz));
    const [bx, bz] = pos(G + Math.PI - 0.3, 11.6);
    banner(bx, bz, toFire(bx, bz) + Math.PI / 2, 0x8e1f2b, 5.6, 1.3, 2.6, 'skull');
    reserve(bx, bz, 0.8);
    const [kx, kz] = pos(G + Math.PI + 0.3, 11.6);
    skullPole(kx, kz, toFire(kx, kz));
    reserve(kx, kz, 0.8);
  }
  // banners just inside the gate
  for (const s of [-1, 1]) {
    const [bx, bz] = pos(G + s * 0.2, RP - 3);
    skullPole(bx, bz, Math.atan2(Math.cos(G), Math.sin(G)));
    reserve(bx, bz, 0.8);
  }

  // --- the prisoner's cage ---
  {
    const [cx, cz] = pos(G - 2.55, 15);
    cage(cx, cz, toFire(cx, cz));
  }

  // --- lean-to store against the palisade ---
  {
    const [sx, sz] = pos(G + 2.55, RP - 3.0);
    const rot = toFire(sx, sz);
    const P = local(sx, sz, rot);
    const y = gy(sx, sz);
    for (const lx of [-2, 0, 2]) {
      const [px, pz] = P(lx, 1.3);
      batch.cyl(0.08, 0.1, 2.3, 5, WOOD_D, px, y + 1.15, pz);
    }
    const [rx, rz] = P(0, 0);
    batch.add(new THREE.BoxGeometry(4.8, 0.12, 3.2), 0x6a4a32, { x: rx, y: y + 2.75, z: rz }, [-0.3, rot, 0]);
    for (const [lx, lz] of [
      [-1.5, -0.6],
      [-0.7, -0.5],
    ]) {
      const [px, pz] = P(lx, lz);
      barrel(px, pz);
    }
    let [px, pz] = P(0.4, -0.5);
    const t = crate(px, pz, rot + 0.1, 0.8);
    crate(px, pz, rot - 0.3, 0.6, t, false);
    [px, pz] = P(1.4, -0.3);
    crate(px, pz, rot + 0.4, 0.75);
    for (const lx of [-1.8, -1.1, 1.6]) {
      const [qx, qz] = P(lx, 0.6);
      sack(qx, qz, rng() * 6);
    }
    [px, pz] = P(0.6, 0.6);
    hayBale(px, pz, rot);
    reserve(sx, sz, 3);
  }

  // --- weapon racks, supplies, firewood ---
  for (const [da, r] of [
    [1.58, RP - 2.4],
    [Math.PI - 0.55, 12.2],
  ]) {
    const [wx, wz] = pos(G + da, r);
    weaponRack(wx, wz, toFire(wx, wz));
  }
  for (const [da, r] of [
    [0.95, RP - 3],
    [-0.95, RP - 3],
    [-1.58, RP - 2.4],
    [Math.PI + 0.62, RP - 3.4],
  ]) {
    const [sx, sz] = pos(G + da, r);
    const rot = toFire(sx, sz);
    const P = local(sx, sz, rot);
    let [px, pz] = P(-0.6, 0);
    const t = crate(px, pz, rot + range(-0.2, 0.2), 0.8);
    if (rng() < 0.6) crate(px + range(-0.08, 0.08), pz, rot + range(-0.4, 0.4), 0.6, t, false);
    [px, pz] = P(0.5, 0.2);
    barrel(px, pz);
    [px, pz] = P(1.25, -0.2);
    barrel(px, pz, 0.9);
    [px, pz] = P(-0.3, 0.9);
    sack(px, pz, rng() * 6);
    reserve(sx, sz, 2);
  }
  {
    const [wx, wz] = pos(G - 2.0, RP - 2.2);
    woodpile(wx, wz, toFire(wx, wz) + Math.PI / 2, 6);
    reserve(wx, wz, 1.5);
  }

  // --- where the bandits stand about ---
  const standSpots: [number, number][] = [
    [0.6, 5.2],
    [2.2, 5.6],
    [-1.5, 5.6],
    [0.32, RP - 6],
    [-0.32, RP - 6],
    [-2.25, 10.5],
    [2.55, 17],
    [1.58, 9.2],
  ];
  for (const [da, r] of standSpots) {
    const [px, pz] = pos(G + da, r);
    frontierSpots.banditPosts.push(new THREE.Vector3(px, gy(px, pz), pz));
  }
}
