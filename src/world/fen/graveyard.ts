import * as THREE from 'three';
import { batch, hdr } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { flame } from '../structures';
import { GRAVEYARD } from '../layout';
import { reserve } from '../nature';
import { addKeepOut, beamGeo, fenStone, gy, ignoreCam, pickR, quatY, rand, rr, toWorld } from './common';
import { addFenTree } from './trees';
import { buildStones, marker, perches, randomTilt, type StoneKind } from './stones';
import { buildTributes, candleCluster, tribute, updateTributes, wiltedBunch } from './tributes';
import { buildCrows, placeCrows, updateCrows } from './crows';

/**
 * Hollow Rest: a walled-in-iron graveyard on the fen's edge. Gate to the west (toward the road),
 * a back gate to the east where the boardwalk begins, rows of weathered headstones, open graves,
 * a weeping angel on the crossing and a stone mausoleum with a black doorway.
 */

/** Spots in front of headstones where the dead can claw their way out. */
export const graveSpots: THREE.Vector3[] = [];
/** The mausoleum's black doorway (ground level) and the yaw that faces out of it: the way down into the barrow. */
export const mausoleumDoor = { pos: new THREE.Vector3(), yaw: 0 };

const GX = GRAVEYARD.x,
  GZ = GRAVEYARD.z;
const X0 = GX - 13,
  X1 = GX + 13,
  Z0 = GZ - 12,
  Z1 = GZ + 12;
const WEST_GATE: [number, number] = [GZ - 1.6, GZ + 1.6];
const EAST_GATE: [number, number] = [GZ - 3.5, GZ - 0.5];
const IRON = 0x1d1c20,
  IRON_RUST = 0x3a2a22;
const STONES = [0x8a877f, 0x7d7b74, 0x96928a, 0x6f6e69, 0x8f8a7c, 0x84827a];
const DIRT = 0x4a3c2c,
  DIRT_FRESH = 0x5a4632,
  GRAVE_GRASS = [0x58603a, 0x4f5a34, 0x626a40];

export function registerGraveyardKeepOut() {
  addKeepOut((x, z, pad) => x > X0 - 0.8 - pad && x < X1 + 0.8 + pad && z > Z0 - 0.8 - pad && z < Z1 + 0.8 + pad);
  reserve(GX, GZ, 18);
}

// ---------- wrought-iron fence ----------
function fencePanel(ax: number, az: number, bx: number, bz: number, lean: number) {
  const len = Math.hypot(bx - ax, bz - az);
  const dx = (bx - ax) / len,
    dz = (bz - az) / len;
  const rot = Math.atan2(-dz, dx);
  const nx = Math.sin(rot),
    nz = Math.cos(rot); // local +Z in world
  const y0 = (gy(ax, az) + gy(bx, bz)) / 2;
  const at = (t: number, h: number): [number, number, number] => [
    ax + dx * t + nx * Math.sin(lean) * h,
    y0 + Math.cos(lean) * h,
    az + dz * t + nz * Math.sin(lean) * h,
  ];
  const n = Math.floor(len / 0.19);
  for (let i = 1; i < n; i++) {
    if (rand() < 0.03) continue;
    const t = (i / n) * len,
      h = 1.55 + (i % 2) * 0.12;
    const bend = rand() < 0.06 ? rr(-0.25, 0.25) : 0;
    const [x, y, z] = at(t, h / 2);
    batch.add(new THREE.BoxGeometry(0.035, h, 0.035), rand() < 0.2 ? IRON_RUST : IRON, { x, y, z }, [lean, rot, bend]);
    const [tx, ty, tz] = at(t, h + 0.07);
    if (!bend)
      batch.add(new THREE.ConeGeometry(0.045, 0.16, 4), IRON, { x: tx, y: ty, z: tz }, [lean, rot + Math.PI / 4, 0]);
    if (i % 2 === 0 && i < n - 1) {
      const [rx, ry, rz] = at(t + len / n / 2, 1.18);
      batch.add(new THREE.TorusGeometry(0.075, 0.012, 3, 8), IRON, { x: rx, y: ry, z: rz }, [lean, rot, 0]);
    }
  }
  for (const h of [0.16, 1.05, 1.3]) {
    const [x, y, z] = at(len / 2, h);
    batch.add(new THREE.BoxGeometry(len, 0.045, 0.05), IRON, { x, y, z }, [lean, rot, 0]);
  }
}

function stonePost(x: number, z: number, big = false) {
  const g = gy(x, z),
    w = big ? 0.75 : 0.46,
    h = big ? 2.5 : 1.85;
  const c = pickR(STONES);
  fenStone.box(w + 0.16, 0.25, w + 0.16, c, x, g + 0.1, z);
  fenStone.box(w, h, w, c, x, g + h / 2, z);
  fenStone.box(w + 0.18, 0.14, w + 0.18, 0x77746c, x, g + h + 0.07, z);
  if (big) {
    fenStone.add(new THREE.SphereGeometry(0.26, 10, 6), c, { x, y: g + h + 0.4, z });
    fenStone.cyl(0.12, 0.2, 0.14, 8, c, x, g + h + 0.2, z);
  } else fenStone.add(new THREE.ConeGeometry(0.33, 0.32, 4), c, { x, y: g + h + 0.3, z }, [0, Math.PI / 4, 0]);
  ignoreCam(staticBox(x, g + h / 2, z, w / 2, h / 2, w / 2));
  return new THREE.Vector3(x, g + h + (big ? 0.66 : 0.46), z);
}
/** Tops of the fence's stone posts (crows like them). */
const postTops: THREE.Vector3[] = [],
  gateTops: THREE.Vector3[] = [];

function fenceRun(ax: number, az: number, bx: number, bz: number, leanAt = -1, gapAt = -1) {
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.ceil(len / 4.2));
  for (let i = 0; i < n; i++) {
    const t0 = i / n,
      t1 = (i + 1) / n;
    const pa: [number, number] = [ax + (bx - ax) * t0, az + (bz - az) * t0],
      pb: [number, number] = [ax + (bx - ax) * t1, az + (bz - az) * t1];
    const dx = (pb[0] - pa[0]) / (len / n),
      dz = (pb[1] - pa[1]) / (len / n);
    if (i > 0) postTops.push(stonePost(pa[0], pa[1]));
    if (i === gapAt) {
      // the panel has come away and lies rusting in the grass: a gap you can step through
      const w = len / n - 0.7;
      gateLeaf(
        pa[0] + dx * 0.35 - dz * 0.6,
        pa[1] + dz * 0.35 + dx * 0.6,
        dx * Math.cos(0.25) - dz * Math.sin(0.25),
        dz * Math.cos(0.25) + dx * Math.sin(0.25),
        w,
        { flat: true },
      );
      continue;
    }
    fencePanel(
      pa[0] + dx * 0.25,
      pa[1] + dz * 0.25,
      pb[0] - dx * 0.25,
      pb[1] - dz * 0.25,
      i === leanAt ? 0.2 : rr(-0.025, 0.025),
    );
    const g = (gy(pa[0], pa[1]) + gy(pb[0], pb[1])) / 2;
    ignoreCam(
      staticBox((pa[0] + pb[0]) / 2, g + 0.8, (pa[1] + pb[1]) / 2, len / n / 2, 0.8, 0.07, quatY(Math.atan2(-dz, dx))),
    );
  }
}

function gateLeaf(
  hx: number,
  hz: number,
  dirX: number,
  dirZ: number,
  width: number,
  opts: { lean?: number; flat?: boolean } = {},
) {
  const g = gy(hx, hz);
  const rot = Math.atan2(-dirZ, dirX);
  if (opts.flat) {
    // torn off its hinges, lying in the grass
    for (let i = 0; i <= 7; i++)
      batch.add(
        new THREE.BoxGeometry(0.035, 0.035, 1.55),
        IRON,
        { x: hx + dirX * (i / 7) * width, y: g + 0.06, z: hz + dirZ * (i / 7) * width },
        [0, rot, 0],
      );
    for (const off of [-0.6, 0.6]) {
      const nx = Math.sin(rot) * off,
        nz = Math.cos(rot) * off;
      batch.add(
        new THREE.BoxGeometry(width, 0.045, 0.05),
        IRON,
        { x: hx + (dirX * width) / 2 + nx, y: g + 0.07, z: hz + (dirZ * width) / 2 + nz },
        [0, rot, 0.03],
      );
    }
    return;
  }
  const lean = opts.lean ?? 0;
  const n = Math.round(width / 0.19);
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * width,
      drop = Math.sin(lean) * t;
    const h = 1.6 + Math.sin((i / n) * Math.PI) * 0.25;
    batch.add(
      new THREE.BoxGeometry(0.035, h, 0.035),
      IRON,
      { x: hx + dirX * t, y: g + 0.12 + h / 2 - drop, z: hz + dirZ * t },
      [0, rot, 0],
    );
    batch.add(
      new THREE.ConeGeometry(0.045, 0.16, 4),
      IRON,
      { x: hx + dirX * t, y: g + 0.2 + h - drop, z: hz + dirZ * t },
      [0, rot + Math.PI / 4, 0],
    );
  }
  for (const h of [0.25, 1.0, 1.45])
    batch.add(
      new THREE.BoxGeometry(width, 0.05, 0.05),
      IRON,
      { x: hx + (dirX * width) / 2, y: g + h - (Math.sin(lean) * width) / 2, z: hz + (dirZ * width) / 2 },
      [0, rot, -lean],
    );
  ignoreCam(staticBox(hx + (dirX * width) / 2, g + 0.9, hz + (dirZ * width) / 2, width / 2, 0.8, 0.05, quatY(rot)));
}

function buildFence() {
  fenceRun(X0, Z0, X1, Z0, 3, 5); // north, one panel sagging outward, one fallen
  fenceRun(X0, Z1, X1, Z1, -1, 2); // south, a panel down
  fenceRun(X0, Z0, X0, WEST_GATE[0]);
  fenceRun(X0, WEST_GATE[1], X0, Z1);
  fenceRun(X1, Z0, X1, EAST_GATE[0]);
  fenceRun(X1, EAST_GATE[1], X1, Z1, 1);
  for (const [x, z] of [
    [X0, Z0],
    [X1, Z0],
    [X0, Z1],
    [X1, Z1],
  ])
    postTops.push(stonePost(x, z, true));
  // west gate: tall pillars, an iron arch with a nameplate, both leaves swung in
  gateTops.push(...WEST_GATE.map((z) => stonePost(X0, z, true)));
  postTops.push(...gateTops);
  const g = gy(X0, GZ);
  for (const [r, tube] of [
    [1.6, 0.04],
    [1.38, 0.03],
  ] as const) {
    batch.add(new THREE.TorusGeometry(r, tube, 4, 20, Math.PI), IRON, { x: X0, y: g + 2.45, z: GZ }, [
      0,
      Math.PI / 2,
      0,
    ]);
  }
  for (let k = 1; k < 8; k++) {
    const a = (k / 8) * Math.PI;
    batch.add(
      new THREE.BoxGeometry(0.03, 0.22, 0.03),
      IRON,
      { x: X0, y: g + 2.45 + Math.sin(a) * 1.49, z: GZ - Math.cos(a) * 1.49 },
      [a - Math.PI / 2, Math.PI / 2, 0],
    );
  }
  batch.box(0.05, 0.36, 1.5, IRON, X0, g + 3.55, GZ);
  batch.box(0.07, 0.26, 1.36, 0x4a4238, X0, g + 3.55, GZ);
  batch.cone(0.06, 0.28, 4, IRON, X0, g + 4.21, GZ);
  gateLeaf(X0 + 0.15, WEST_GATE[0] + 0.3, Math.sin(1.2), Math.cos(1.2), 1.35);
  gateLeaf(X0 + 0.15, WEST_GATE[1] - 0.3, Math.sin(1.0), -Math.cos(1.0), 1.35);
  // back gate: posts, one leaf hanging off a hinge, the other flat in the grass
  for (const z of EAST_GATE) stonePost(X1, z, true);
  gateLeaf(X1 - 0.1, EAST_GATE[0] + 0.3, -Math.sin(0.5), Math.cos(0.5), 1.0, { lean: 0.22 });
  gateLeaf(X1 + 1.1, EAST_GATE[1] + 0.6, 0.4, 0.92, 1.0, { flat: true });
}

// ---------- headstones ----------
/** The headstone kinds for an ordinary grave, roughly in proportion. */
const HEAD_KINDS: StoneKind[] = [
  'round',
  'gothic',
  'cross',
  'tablet',
  'small',
  'celtic',
  'broken',
  'round',
  'scroll',
  'gothic',
  'column',
  'cross',
  'tablet',
  'broken',
  'celtic',
  'round',
  'obelisk',
  'scroll',
  'small',
];

function headstone(kind: StoneKind, x: number, z: number, rotY: number) {
  const s = kind === 'small' ? rr(1.05, 1.2) : rr(1.12, 1.32);
  const tilt = randomTilt(kind);
  marker(kind, x, z, rotY, s, tilt, kind === 'small' ? 0 : rand() < 0.2 ? rr(0.05, 0.14) : 0);
  if (kind === 'broken') {
    // the snapped-off top lies in the grass in front
    const [fx, fz] = toWorld(x, z, rotY, rr(-0.25, 0.25), 0.7);
    marker('shard', fx, fz, rotY + rr(-0.5, 0.5) + Math.PI, s, [rr(-0.08, 0.08), rr(-0.08, 0.08)]);
  }
}

function mound(x: number, z: number, rotY: number, fresh: boolean) {
  const g = gy(x, z);
  batch.add(
    new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    fresh ? DIRT_FRESH : pickR(GRAVE_GRASS),
    { x, y: g - 0.04, z },
    [0, rotY, 0],
    { x: rr(0.48, 0.56), y: fresh ? 0.3 : rr(0.12, 0.2), z: rr(0.95, 1.1) },
  );
  if (!fresh && rand() < 0.35) {
    // a stone kerb around older graves
    const c = pickR(STONES);
    for (const s of [-1, 1]) {
      const [kx, kz] = toWorld(x, z, rotY, s * 0.6, 0);
      fenStone.add(new THREE.BoxGeometry(0.12, 0.16, 2.2), c, { x: kx, y: g + 0.05, z: kz }, [
        0,
        rotY,
        rr(-0.05, 0.05),
      ]);
    }
    const [ex, ez] = toWorld(x, z, rotY, 0, 1.08);
    fenStone.add(new THREE.BoxGeometry(1.32, 0.16, 0.12), c, { x: ex, y: g + 0.05, z: ez }, [0, rotY, 0]);
  }
  if (rand() < 0.2) {
    // wilted flowers left by someone who still remembers
    const [fx, fz] = toWorld(x, z, rotY, rr(-0.2, 0.2), rr(-0.3, 0.3));
    wiltedBunch(fx, fz, rotY + rr(-0.6, 0.6), gy(fx, fz) + 0.1);
  }
}

function openGrave(x: number, z: number, rotY: number, extra: 'shovel' | 'lid' | 'none') {
  const g = gy(x, z);
  batch.add(new THREE.BoxGeometry(0.86, 0.02, 1.9), 0x080605, { x, y: g + 0.015, z }, [0, rotY, 0]);
  for (const [lx, lz, w, d] of [
    [-0.5, 0, 0.16, 2.1],
    [0.5, 0, 0.16, 2.1],
    [0, -1.02, 1.16, 0.16],
    [0, 1.02, 1.16, 0.16],
  ]) {
    const [px, pz] = toWorld(x, z, rotY, lx, lz);
    batch.add(new THREE.BoxGeometry(w, 0.12, d), DIRT, { x: px, y: g + 0.04, z: pz }, [0, rotY, 0]);
  }
  // the spoil heap beside it, clods rolled off
  const [sx, sz] = toWorld(x, z, rotY, 1.15, 0.1);
  batch.add(
    new THREE.SphereGeometry(1, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    DIRT_FRESH,
    { x: sx, y: gy(sx, sz) - 0.05, z: sz },
    [0, rotY, 0],
    { x: 0.62, y: 0.5, z: 1.05 },
  );
  for (let k = 0; k < 6; k++) {
    const [cx, cz] = toWorld(x, z, rotY, rr(0.4, 1.9), rr(-1.1, 1.2));
    batch.add(new THREE.DodecahedronGeometry(rr(0.06, 0.13), 0), DIRT, { x: cx, y: gy(cx, cz) + 0.03, z: cz }, [
      rand() * 3,
      rand() * 3,
      0,
    ]);
  }
  if (extra === 'shovel') {
    const top = new THREE.Vector3(sx + 0.15, gy(sx, sz) + 1.25, sz + 0.1),
      bot = new THREE.Vector3(sx, gy(sx, sz) + 0.35, sz);
    const h = beamGeo(bot, top, 0.045, 0.045);
    batch.add(h.geo, 0x6a5238, h.pos, h.rot);
    batch.add(new THREE.BoxGeometry(0.22, 0.3, 0.025), 0x3a3836, { x: bot.x - 0.03, y: bot.y - 0.05, z: bot.z }, [
      0,
      rotY,
      -0.15,
    ]);
  } else if (extra === 'lid') {
    // a coffin lid propped against the spoil heap
    const [lx, lz] = toWorld(x, z, rotY, -1.0, 0.1);
    batch.add(new THREE.BoxGeometry(0.62, 0.06, 1.85), 0x4a3828, { x: lx, y: gy(lx, lz) + 0.5, z: lz }, [
      0,
      rotY,
      -1.05,
    ]);
    batch.add(new THREE.BoxGeometry(0.06, 0.03, 0.5), 0x2a2420, { x: lx + 0.02, y: gy(lx, lz) + 0.55, z: lz }, [
      0,
      rotY,
      -1.05,
    ]);
  }
}

function woodCross(x: number, z: number, rotY: number) {
  const g = gy(x, z);
  const lean = rr(-0.2, 0.2);
  batch.add(new THREE.BoxGeometry(0.09, 1.2, 0.07), 0x5a4a38, { x, y: g + 0.5, z }, [0, rotY, lean]);
  batch.add(new THREE.BoxGeometry(0.6, 0.08, 0.07), 0x5a4a38, { x: x + Math.sin(lean) * -0.35, y: g + 0.8, z }, [
    0,
    rotY,
    lean,
  ]);
}

// ---------- the mausoleum ----------
function mausoleum(cx: number, cz: number, rot: number) {
  const g = gy(cx, cz);
  const S = fenStone,
    W2 = (lx: number, lz: number) => toWorld(cx, cz, rot, lx, lz);
  const box = (w: number, h: number, d: number, c: number, lx: number, y: number, lz: number, solid = false) => {
    const [x, z] = W2(lx, lz);
    S.box(w, h, d, c, x, g + y, z, rot);
    if (solid) staticBox(x, g + y, z, w / 2, h / 2, d / 2, quatY(rot));
  };
  const STONE = 0x8c887e,
    TRIM = 0x7a766c,
    DARK = 0x050405;
  box(5.8, 0.4, 6.6, TRIM, 0, 0.2, 0, true);
  box(2.9, 0.27, 0.4, TRIM, 0, 0.135, 3.5, true);
  box(2.9, 0.13, 0.4, TRIM, 0, 0.065, 3.9);
  box(4.6, 3.3, 4.8, STONE, 0, 2.05, -0.5, true);
  box(4.9, 0.25, 5.1, TRIM, 0, 3.72, -0.5);
  box(4.8, 0.22, 5.0, TRIM, 0, 0.51, -0.5);
  // portico
  for (const sx of [-1.75, 1.75]) {
    const [x, z] = W2(sx, 2.75);
    box(0.6, 0.22, 0.6, TRIM, sx, 0.51, 2.75);
    S.cyl(0.19, 0.23, 2.75, 10, STONE, x, g + 1.99, z);
    box(0.6, 0.22, 0.6, TRIM, sx, 3.43, 2.75);
    ignoreCam(staticBox(x, g + 2, z, 0.23, 1.6, 0.23));
  }
  box(4.9, 0.5, 1.5, STONE, 0, 3.6, 2.45);
  // roof: a stone gable over body and porch, a cross on the front peak, urns at the eaves
  const [rx, rz] = W2(0, -0.1);
  S.roof(6.9, 5.4, 1.5, 0x67635b, rx, g + 3.84, rz, rot + Math.PI / 2);
  const [fx, fz] = W2(0, 3.0);
  S.box(0.16, 0.75, 0.14, STONE, fx, g + 5.6, fz, rot);
  S.box(0.5, 0.14, 0.14, STONE, fx, g + 5.72, fz, rot);
  for (const sx of [-2.5, 2.5])
    for (const sz of [3.1, -3.3]) {
      const [ux, uz] = W2(sx, sz);
      S.cyl(0.1, 0.17, 0.12, 8, TRIM, ux, g + 3.95, uz);
      S.add(new THREE.SphereGeometry(0.2, 8, 6), STONE, { x: ux, y: g + 4.2, z: uz }, undefined, {
        x: 1,
        y: 1.2,
        z: 1,
      });
    }
  // inscription over the portico: a pale plate with weathered letters
  box(2.3, 0.32, 0.06, 0xa6a296, 0, 3.6, 3.22);
  for (let k = 0; k < 9; k++) {
    const [lx, lz] = W2(-0.88 + k * 0.22, 3.26);
    batch.box(0.1, 0.15, 0.02, 0x3a3832, lx, g + 3.6, lz, rot);
  }
  // the doorway: black inside, framed in stone, a rusted grille hanging open
  const [dx, dz] = W2(0, 1.93);
  mausoleumDoor.pos.set(dx, g, dz);
  mausoleumDoor.yaw = rot;
  batch.box(1.5, 2.0, 0.06, DARK, dx, g + 1.4, dz, rot);
  batch.add(
    new THREE.CylinderGeometry(0.75, 0.75, 0.06, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
    DARK,
    { x: dx, y: g + 2.4, z: dz },
    [0, rot, 0],
  );
  for (const sx of [-0.92, 0.92]) box(0.3, 2.85, 0.24, TRIM, sx, 1.82, 2.0);
  box(0.3, 0.42, 0.26, TRIM, 0, 3.2, 2.0);
  const [hx, hz] = W2(-0.75, 2.12);
  const swing = rot + 0.9;
  for (let i = 0; i <= 7; i++) {
    const t = i * 0.2;
    batch.box(0.035, 2.2, 0.035, IRON_RUST, hx + Math.cos(swing) * t, g + 1.5, hz - Math.sin(swing) * t, swing);
  }
  for (const y of [0.55, 1.5, 2.5])
    batch.box(1.42, 0.05, 0.05, IRON_RUST, hx + Math.cos(swing) * 0.7, g + y, hz - Math.sin(swing) * 0.7, swing);
  // cracks, a fallen urn, ivy creeping up one side
  for (const [lx, y, h, a] of [
    [1.6, 2.4, 1.1, 0.3],
    [-1.9, 1.6, 0.8, -0.4],
  ]) {
    const [cx2, cz2] = W2(lx, 1.92);
    batch.add(new THREE.BoxGeometry(0.03, h, 0.02), 0x2a2824, { x: cx2, y: g + y, z: cz2 }, [0, rot, a]);
  }
  const [ux, uz] = W2(2.7, 3.9);
  S.add(
    new THREE.CylinderGeometry(0.17, 0.11, 0.42, 8).rotateZ(Math.PI / 2),
    STONE,
    { x: ux, y: gy(ux, uz) + 0.15, z: uz },
    [0, rot + 0.6, 0],
  );
  for (let k = 0; k < 7; k++) {
    const [ix, iz] = W2(2.32, rr(-2.6, 1.6));
    const h = rr(0.8, 2.8);
    batch.add(
      new THREE.IcosahedronGeometry(1, 1),
      pickR([0x3a5230, 0x45603a, 0x34482a]),
      { x: ix, y: g + 0.4 + h / 2, z: iz },
      [0, rot + Math.PI / 2, 0],
      { x: rr(0.5, 0.9), y: h / 2, z: 0.12 },
    );
  }
  reserve(cx, cz, 4.5);
}

// ---------- the weeping angel on the crossing ----------
function wingGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.1, 0.9);
  s.quadraticCurveTo(0.3, 1.5, 0.78, 1.62);
  s.quadraticCurveTo(0.62, 1.0, 0.56, 0.25);
  s.lineTo(0.48, -0.42);
  s.lineTo(0.39, -0.12);
  s.lineTo(0.3, -0.55);
  s.lineTo(0.2, -0.2);
  s.lineTo(0.1, -0.5);
  s.lineTo(0.03, -0.15);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.03);
}

function angel(cx: number, cz: number, rot: number) {
  const g = gy(cx, cz);
  const S = fenStone,
    C = 0x9d998f,
    PL = 0x85827a;
  S.box(1.95, 0.3, 1.95, PL, cx, g + 0.12, cz, rot);
  S.box(1.25, 1.15, 1.25, PL, cx, g + 0.85, cz, rot);
  S.box(1.5, 0.18, 1.5, PL, cx, g + 1.5, cz, rot);
  staticBox(cx, g + 1.6, cz, 0.7, 1.6, 0.7, quatY(rot));
  const top = g + 1.59;
  const at = (lx: number, y: number, lz: number) => {
    const [x, z] = toWorld(cx, cz, rot, lx, lz);
    return { x, y: top + y, z };
  };
  // robe, torso and bowed, hooded head
  S.add(new THREE.CylinderGeometry(0.2, 0.44, 1.45, 10), C, at(0, 0.72, 0));
  S.add(new THREE.CylinderGeometry(0.16, 0.21, 0.55, 10), C, at(0, 1.7, -0.02), [0.12, rot, 0]);
  S.add(new THREE.SphereGeometry(0.15, 10, 8), C, at(0, 2.05, 0.08));
  S.add(new THREE.SphereGeometry(0.19, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), C, at(0, 2.08, 0.04), [0.5, rot, 0]);
  // hands raised to the face in grief
  for (const sx of [-1, 1]) {
    const a = at(sx * 0.2, 1.85, 0),
      b = at(sx * 0.05, 1.98, 0.2);
    const arm = beamGeo(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z), 0.1, 0.1);
    S.add(arm.geo, C, arm.pos, arm.rot);
  }
  // folded wings
  const wing = wingGeometry();
  for (const sx of [-1, 1]) {
    const w = wing.clone();
    if (sx < 0) w.rotateY(Math.PI);
    w.rotateY(sx * 0.55).scale(1.05, 1.05, 1.05);
    S.add(w, C, at(sx * 0.1, 1.3, -0.16), [0, rot, 0]);
  }
  reserve(cx, cz, 2);
}

// ---------- hooked lantern posts ----------
function lanternPost(x: number, z: number, dirX: number, dirZ: number) {
  const g = gy(x, z);
  batch.cyl(0.08, 0.1, 3.3, 6, 0x2e2620, x, g + 1.65, z);
  const top = g + 3.2;
  const arm = beamGeo(
    new THREE.Vector3(x, top, z),
    new THREE.Vector3(x + dirX * 0.85, top + 0.12, z + dirZ * 0.85),
    0.05,
    0.05,
  );
  batch.add(arm.geo, IRON, arm.pos, arm.rot);
  batch.add(
    new THREE.TorusGeometry(0.1, 0.015, 3, 8, Math.PI * 1.5),
    IRON,
    { x: x + dirX * 0.92, y: top + 0.02, z: z + dirZ * 0.92 },
    [0, Math.atan2(-dirZ, dirX), 0],
  );
  const lx = x + dirX * 0.8,
    lz = z + dirZ * 0.8,
    ly = top - 0.7;
  batch.cyl(0.008, 0.008, 0.35, 3, IRON, lx, top - 0.12, lz);
  batch.cone(0.19, 0.2, 4, IRON, lx, ly + 0.32, lz);
  batch.cyl(0.04, 0.04, 0.08, 6, IRON, lx, ly + 0.45, lz);
  batch.box(0.28, 0.035, 0.28, IRON, lx, ly - 0.2, lz);
  for (const [ox, oz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    batch.box(0.025, 0.42, 0.025, IRON, lx + ox * 0.125, ly, lz + oz * 0.125);
  batch.box(0.2, 0.03, 0.2, hdr(0xffb35c, 1.2), lx, ly + 0.2, lz, 0, true);
  flame(lx, ly - 0.17, lz, true, 0.45);
  ignoreCam(staticBox(x, g + 1.6, z, 0.1, 1.6, 0.1));
}

export function buildGraveyard() {
  buildFence();
  // flagstone path from the gate, around the angel, out to the back gate
  for (let x = X0 + 0.5; x < X1 - 0.2; x += rr(0.7, 0.95)) {
    const zc = x > GX + 7 ? GZ - ((x - GX - 7) / 6) * 2 : GZ;
    for (const off of [-0.45, 0.45]) {
      const z = zc + off + rr(-0.12, 0.12);
      if (Math.abs(x - GX) < 1.7 && Math.abs(z - GZ) < 1.7) continue;
      fenStone.add(
        new THREE.BoxGeometry(rr(0.55, 0.8), 0.08, rr(0.5, 0.75)),
        pickR([0x6e6b64, 0x7a766e, 0x65625c]),
        { x, y: gy(x, z) + 0.015, z },
        [rr(-0.03, 0.03), rr(-0.3, 0.3), 0],
      );
    }
  }
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2,
      x = GX + Math.cos(a) * 1.85,
      z = GZ + Math.sin(a) * 1.85;
    fenStone.add(new THREE.BoxGeometry(0.55, 0.08, 0.5), pickR([0x6e6b64, 0x7a766e]), { x, y: gy(x, z) + 0.015, z }, [
      0,
      -a,
      0,
    ]);
  }
  angel(GX, GZ, -Math.PI / 2);
  mausoleum(GX + 7.5, GZ + 8.3, Math.PI);
  // dead trees: one twisted oak inside the fence, more crowding round it outside
  addFenTree('gnarl0', X0 + 3.3, Z1 - 2.6, 1.55, 0.8, 0.03);
  addFenTree('gnarl3', GX + 0.3, Z0 + 1.6, 1.35, 2.2, 0.05);
  addFenTree('gnarl3', X0 - 3.5, Z0 - 2.5, 1.5, 4.1, 0.09);
  addFenTree('gnarl1', X1 + 3.2, Z1 + 2.6, 1.3, undefined, 0.1);
  addFenTree('gnarl2', GX - 4, Z1 + 3.4, 1.2, undefined, 0.08);

  // rows of graves on both sides of the path, stones at the head, facing the path
  const cols = [GX - 9.8, GX - 6.4, GX - 3, GX + 3, GX + 6.4, GX + 9.8];
  const open: Record<string, 'shovel' | 'lid' | 'none'> = { '1,1': 'shovel', '4,0': 'lid', '2,2': 'none' };
  // the better-off lie under tombs: a family vault, chest tombs, an urn on a pedestal
  const tombs: Record<string, StoneKind> = { '0,0': 'vault', '3,1': 'chest', '3,2': 'chest', '2,3': 'pedestal' };
  // and some are still visited: candles and flowers at their feet
  const visited = new Set(['0,1', '5,1', '3,0', '1,3', '0,2', '2,0']);
  const slots: { x: number; z: number; face: number; row: number; col: number }[] = [];
  [GZ - 9.4, GZ - 5.2].forEach((z, row) => cols.forEach((x, col) => slots.push({ x, z, face: 0, row, col })));
  [GZ + 5.4, GZ + 9.6].forEach((z, r) =>
    cols.forEach((x, col) => {
      if (col < 4) slots.push({ x, z, face: Math.PI, row: r + 2, col });
    }),
  );
  const mounds: THREE.Vector3[] = [],
    opens: THREE.Vector3[] = [];
  let k = 0;
  for (const s of slots) {
    if (s.row === 3 && s.col === 0) continue; // the dead tree stands here
    const key = `${s.col},${s.row}`;
    const x = s.x + rr(-0.35, 0.35),
      z = s.z + rr(-0.2, 0.2),
      rot = s.face + rr(-0.12, 0.12);
    const tomb = tombs[key];
    if (tomb) {
      const [tx, tz] = toWorld(s.x, s.z, s.face, 0, tomb === 'pedestal' ? 0.6 : 1.0);
      const sc = tomb === 'pedestal' ? 1.1 : 1;
      const base = marker(tomb, tx, tz, s.face + rr(-0.04, 0.04), sc, randomTilt(tomb));
      if (tomb === 'chest') candleCluster(tx + rr(-0.2, 0.2), tz + rr(-0.3, 0.3), 3, base + 0.94);
      if (tomb === 'vault') tribute(tx, tz, s.face, 1.6, 4, true);
      if (tomb === 'pedestal') tribute(tx, tz, s.face, 0.85, 3, true);
      continue;
    }
    const kind = HEAD_KINDS[k++ % HEAD_KINDS.length];
    headstone(kind, x, z, rot);
    const [mx, mz] = toWorld(x, z, rot, 0, 1.35);
    const o = open[key];
    if (o) {
      openGrave(mx, mz, rot, o);
      opens.push(new THREE.Vector3(mx, gy(mx, mz), mz));
    } else {
      mound(mx, mz, rot, rand() < 0.15);
      mounds.push(new THREE.Vector3(mx, gy(mx, mz), mz));
      if (visited.has(key))
        tribute(
          x,
          z,
          rot,
          kind === 'obelisk' || kind === 'column' ? 0.6 : 0.38,
          2 + Math.floor(rand() * 3),
          rand() < 0.75,
        );
    }
  }
  // a vigil at the angel's feet
  {
    const [ax, az] = toWorld(GX, GZ, -Math.PI / 2, 0, 1.25);
    candleCluster(ax, az, 5, undefined, 0.3);
    wiltedBunch(ax + 0.35, az + 0.3, -Math.PI / 2 + 0.4);
  }
  // paupers' graves: wooden crosses squeezed in along the fence
  for (const [x, z, r] of [
    [X1 - 1.4, Z0 + 2.6, 0],
    [X0 + 1.6, GZ + 5.4, Math.PI],
    [X1 - 1.5, Z0 + 6.8, 0.1],
  ]) {
    woodCross(x, z, r);
    const [mx, mz] = toWorld(x, z, r, 0, 1.2);
    mound(mx, mz, r, false);
  }
  // the dead rise from the open graves first, then from fresh-turned earth all over
  graveSpots.push(...opens);
  for (let i = 0; graveSpots.length < 8 && i < mounds.length; i++)
    graveSpots.push(mounds[Math.floor((i * mounds.length) / (8 - opens.length)) % mounds.length]);

  lanternPost(X0 + 1.6, GZ + 2.6, 0, -1);
  lanternPost(X1 - 1.0, GZ + 1.8, 0, -1);

  buildStones();
  buildTributes();
  // crows: on the gate posts to greet you, the rest on stones, tombs and the fence
  const center = new THREE.Vector3(GX, gy(GX, GZ), GZ);
  placeCrows(gateTops, 2, center);
  placeCrows(
    [...perches, ...postTops.filter((p) => !gateTops.includes(p)), new THREE.Vector3(GX, gy(GX, GZ) + 3.92, GZ + 0.05)],
    7,
    center,
  );
  buildCrows();
}

/** Candle flicker and the crows (call while the player is near the fen). */
export function updateGraveyard(t: number, dt: number, player: THREE.Vector3) {
  updateTributes(t);
  updateCrows(dt, player);
}
