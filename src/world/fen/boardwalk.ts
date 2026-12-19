import * as THREE from 'three';
import { batch, hdr } from '../../core/batch';
import { staticBox, staticCylinder } from '../../core/physics';
import { distToSegment } from '../../core/math';
import { reserve } from '../nature';
import { CHAPEL_STEPS_FOOT } from './chapel';
import { W, addKeepOut, beamGeo, gy, ignoreCam, pickR, rand, rr } from './common';

/**
 * Plank boardwalks on posts: one from Hollow Rest's back gate out to the drowned chapel's steps,
 * and a spur that wanders north and gives out, its last planks sagging into the water.
 */

type P = [number, number];
export const MAIN_WALK: P[] = [
  [135.4, 176],
  [143.5, 172.8],
  [151.2, 168.1],
  [158.3, 163.7],
  [163.2, 160.1],
  [CHAPEL_STEPS_FOOT.x, CHAPEL_STEPS_FOOT.z],
];
export const SPUR_WALK: P[] = [
  [150.9, 167.0],
  [149.4, 161.5],
  [146.6, 154.6],
  [143.4, 149.6],
];
const WALK_W = 2.0;
const PLANK = [0x6b5a48, 0x5e5040, 0x74644f, 0x564a3c, 0x7a6a52, 0x4e4236, 0x665846];
const POST = 0x3e342a,
  BEAM = 0x4a3e31,
  ROPE = 0x7a6848,
  IRON = 0x1f1f22;

const distTo = (pts: P[], x: number, z: number) => {
  let d = Infinity;
  for (let i = 0; i + 1 < pts.length; i++)
    d = Math.min(d, distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
  return d;
};
export function registerWalkKeepOut() {
  addKeepOut(
    (x, z, pad) => distTo(MAIN_WALK, x, z) < WALK_W / 2 + 0.4 + pad || distTo(SPUR_WALK, x, z) < WALK_W / 2 + 0.4 + pad,
  );
}

class Path {
  len: number[] = [0];
  constructor(public pts: P[]) {
    for (let i = 1; i < pts.length; i++)
      this.len.push(this.len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  get total() {
    return this.len[this.len.length - 1];
  }
  at(s: number) {
    s = Math.max(0, Math.min(this.total, s));
    let i = 0;
    while (i < this.pts.length - 2 && this.len[i + 1] < s) i++;
    const [ax, az] = this.pts[i],
      [bx, bz] = this.pts[i + 1];
    const L = this.len[i + 1] - this.len[i],
      t = (s - this.len[i]) / L;
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / L, tz: (bz - az) / L };
  }
}

/** Deck height along a path: clear of the water and the mud, never steeper than a gentle ramp. */
function deckProfile(path: Path, step: number) {
  const n = Math.ceil(path.total / step) + 1;
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = path.at(i * step);
    y.push(Math.max(gy(p.x, p.z) + 0.16, W + 0.42));
  }
  const k = 0.05; // max rise per sample (10% grade)
  for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - k);
  for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - k);
  // smooth a little so the planks don't staircase
  return y.map((v, i) => (y[Math.max(0, i - 1)] + v * 2 + y[Math.min(n - 1, i + 1)]) / 4);
}

function walkway(pts: P[], breakAt?: number) {
  const path = new Path(pts);
  const STEP = 0.5;
  const prof = deckProfile(path, STEP);
  const deckY = (s: number) => {
    const f = Math.max(0, Math.min(prof.length - 1.001, s / STEP)),
      i = Math.floor(f);
    return prof[i] + (prof[i + 1] - prof[i]) * (f - i);
  };
  const end = breakAt ?? path.total;
  // sag past the break: planks dip and tilt into the water
  const sag = (s: number) => (s > end ? (s - end) * 0.32 : 0);

  // planks
  for (let s = 0.18; s < path.total - 0.1; s += 0.33) {
    const p = path.at(s);
    const nearEnds = s < 1 || s > path.total - 1;
    const past = s - end;
    if (!nearEnds && rand() < (past > 0 ? 0.25 + past * 0.12 : 0.045)) continue;
    const y = deckY(s) - 0.035 - sag(s) + rr(-0.008, 0.008);
    const rot = Math.atan2(-p.tz, p.tx);
    const short = !nearEnds && rand() < 0.08;
    const len = short ? rr(1.1, 1.4) : rr(1.85, 2.08);
    const off = short ? ((rand() < 0.5 ? -1 : 1) * (WALK_W - len)) / 2 : rr(-0.05, 0.05);
    const nx = -p.tz,
      nz = p.tx;
    const roll = past > 0 ? rr(-0.25, 0.25) * Math.min(1, past) : rr(-0.012, 0.012);
    batch.add(
      new THREE.BoxGeometry(rr(0.26, 0.31), 0.07, len),
      pickR(PLANK),
      { x: p.x + nx * off, y, z: p.z + nz * off },
      [roll, rot + rr(-0.045, 0.045), past > 0 ? rr(-0.15, 0.15) : 0],
    );
    // the odd iron nail head
    if (rand() < 0.3)
      batch.box(0.04, 0.02, 0.04, IRON, p.x + nx * (off + len / 2 - 0.12), y + 0.04, p.z + nz * (off + len / 2 - 0.12));
  }

  // bays between post pairs: stringers, headers, posts, the odd rail with a sagging rope; colliders follow the deck
  const bays = Math.max(1, Math.round(path.total / 2.4));
  const bl = path.total / bays;
  let railSide = 1;
  for (let b = 0; b <= bays; b++) {
    const s = b * bl;
    const p = path.at(s),
      y = deckY(s) - sag(s);
    const nx = -p.tz,
      nz = p.tx;
    const broken = s > end + 1.5;
    for (const side of [-1, 1]) {
      const px = p.x + nx * side * 0.98,
        pz = p.z + nz * side * 0.98;
      const g = gy(px, pz);
      const rail = side === railSide && b % 2 === 0 && !broken && b > 0;
      const top = y + (rail ? 0.95 : -0.02) + (broken && side < 0 ? 0.4 : 0);
      const bot = g - 0.4;
      if (top - bot < 0.2) continue;
      const tilt: [number, number, number] = [rr(-0.05, 0.05), 0, rr(-0.05, 0.05)];
      batch.add(
        new THREE.CylinderGeometry(0.075, 0.095, top - bot, 6),
        POST,
        { x: px, y: (top + bot) / 2, z: pz },
        tilt,
      );
      if (rail) {
        batch.add(new THREE.CylinderGeometry(0.1, 0.085, 0.06, 6), BEAM, { x: px, y: top + 0.03, z: pz });
        ignoreCam(staticCylinder(px, y + 0.5, pz, 0.5, 0.1));
      }
    }
    if (b % 3 === 1) railSide = -railSide;
    // header beam across under the deck
    const ha = new THREE.Vector3(p.x - nx * 1.05, y - 0.19, p.z - nz * 1.05),
      hb = new THREE.Vector3(p.x + nx * 1.05, y - 0.19, p.z + nz * 1.05);
    const h = beamGeo(ha, hb, 0.16, 0.16);
    if (!broken) batch.add(h.geo, BEAM, h.pos, h.rot);
    if (b === bays) break;
    const q = path.at(s + bl),
      y1 = deckY(s + bl) - sag(s + bl);
    // stringers under the planks
    for (const off of [-0.7, 0.7]) {
      if (s > end && off < 0) continue;
      const a = new THREE.Vector3(p.x + nx * off, y - 0.11, p.z + nz * off),
        c = new THREE.Vector3(q.x + nx * off, y1 - 0.11, q.z + nz * off);
      const st = beamGeo(a, c, 0.13, 0.12);
      batch.add(st.geo, BEAM, st.pos, st.rot);
    }
    // a rope strung between the rail posts on one side
    if (b % 2 === 0 && b + 2 <= bays && s + 2 * bl < end) {
      const q2 = path.at(s + 2 * bl),
        y2 = deckY(s + 2 * bl);
      const side = railSide;
      const a = new THREE.Vector3(p.x + nx * side * 0.98, y + 0.85, p.z + nz * side * 0.98);
      const c = new THREE.Vector3(q2.x - q2.tz * side * 0.98, y2 + 0.85, q2.z + q2.tx * side * 0.98);
      const mid = a
        .clone()
        .lerp(c, 0.5)
        .add(new THREE.Vector3(0, -0.22, 0));
      for (const [u, v] of [
        [a, mid],
        [mid, c],
      ]) {
        const r = beamGeo(u, v, 0.035, 0.035);
        batch.add(r.geo, ROPE, r.pos, r.rot);
      }
    }
    // walkable deck
    if (s + bl <= end + 0.3) {
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const quat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, Math.atan2(-p.tz, p.tx), Math.atan2(y1 - y, len), 'YXZ'),
      );
      staticBox((p.x + q.x) / 2, (y + y1) / 2 - 0.1, (p.z + q.z) / 2, len / 2 + 0.06, 0.1, WALK_W / 2, quat);
    }
  }
  for (let s = 0; s < path.total; s += 1.5) {
    const p = path.at(s);
    reserve(p.x, p.z, 1.6);
  }
  return { path, deckY };
}

/** Corpse-light: a rusted cage lantern on a crooked pole, glowing a cold, faint cyan. */
function corpseLantern(x: number, z: number, deck: number, dirX: number, dirZ: number) {
  const g = gy(x, z);
  const top = deck + 2.6;
  batch.add(new THREE.CylinderGeometry(0.07, 0.1, top - g + 0.4, 6), POST, { x, y: (top + g - 0.4) / 2, z }, [
    rr(-0.04, 0.04),
    0,
    rr(-0.04, 0.04),
  ]);
  const arm = beamGeo(
    new THREE.Vector3(x, top - 0.1, z),
    new THREE.Vector3(x + dirX * 0.75, top + 0.05, z + dirZ * 0.75),
    0.06,
    0.06,
  );
  batch.add(arm.geo, POST, arm.pos, arm.rot);
  const lx = x + dirX * 0.7,
    lz = z + dirZ * 0.7,
    ly = top - 0.55;
  batch.cyl(0.006, 0.006, 0.3, 3, IRON, lx, top - 0.12, lz);
  batch.cone(0.17, 0.16, 4, IRON, lx, ly + 0.27, lz);
  batch.box(0.26, 0.03, 0.26, IRON, lx, ly - 0.18, lz);
  for (const [ox, oz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    batch.box(0.025, 0.36, 0.025, IRON, lx + ox * 0.11, ly, lz + oz * 0.11);
  batch.box(0.15, 0.22, 0.15, hdr(0x6fe8d8, 1.6), lx, ly - 0.02, lz, 0, true);
  ignoreCam(staticCylinder(x, g + 1.5, z, 1.5, 0.12));
}

/** Builds both boardwalks; returns the deck height where the main walk meets the chapel steps. */
export function buildBoardwalks() {
  const main = walkway(MAIN_WALK);
  const spurPath = new Path(SPUR_WALK);
  walkway(SPUR_WALK, spurPath.total - 4.5);
  for (const s of [0.42, 0.78]) {
    const p = main.path.at(main.path.total * s);
    corpseLantern(p.x - p.tz * 1.25, p.z + p.tx * 1.25, main.deckY(main.path.total * s), p.tz, -p.tx);
  }
  return main.deckY(main.path.total);
}
