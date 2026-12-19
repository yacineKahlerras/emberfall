import * as THREE from 'three';
import { batch, hdr } from '../../core/batch';
import { scene } from '../../core/engine';
import { staticBox, staticCylinder } from '../../core/physics';
import { flame } from '../structures';
import { CHAPEL } from '../layout';
import { reserve } from '../nature';
import { W, addKeepOut, beamGeo, fenStone, gy, ignoreCam, nearGroup, pickR, quatY, rand, rr, toWorld } from './common';
import { merge, strand } from './geo';
import { swayingMaterial } from './materials';

/**
 * The Drowned Chapel: a gothic chapel sinking into the fen. Its roof has fallen in, the side walls
 * are broken down to their window sills in places, but the stained glass that remains still glows a
 * cold sea-green. The nave (about 11 x 19 m, stone floor above the water) is the boss arena:
 * it is kept clear; everything else hugs the walls.
 */

const CX = CHAPEL.x,
  CZ = CHAPEL.z;
const XW = CX - 10,
  XE = CX + 10; // end walls (west facade with the door, east wall behind the altar)
const ZN = CZ - 6,
  ZS = CZ + 6; // side walls
const T = 0.9,
  EAVE = 7.2,
  APEX = 11.4;
const PL = { x0: XW - 3.4, x1: XE + 1.9, z0: ZN - 1.7, z1: ZS + 1.7 }; // plinth (with a porch to the west)
const STEP_X0 = PL.x0 - 2.1; // the boardwalk ends here; steps climb to the porch
const STONE = [0x86837a, 0x7c7a72, 0x8f8b80, 0x77756d];
const TRIM = 0x6f6c64,
  WOOD = 0x3f342a,
  WOOD_DARK = 0x2e2620,
  IRON = 0x1f1e22;
const GLASS = [0x3fbfb0, 0x2f8fc8, 0x4fcf8a, 0x2a6fb0, 0x8fd8c8, 0x3aa0a8];

// floor level: above the water and above every bump of mud under the footprint
let maxG = -Infinity,
  minG = Infinity;
for (let x = STEP_X0; x <= PL.x1; x += 1)
  for (let z = PL.z0; z <= PL.z1; z += 1) {
    const h = gy(x, z);
    maxG = Math.max(maxG, h);
    minG = Math.min(minG, h);
  }
export const CHAPEL_FLOOR = Math.round(Math.max(W + 0.6, maxG + 0.15) * 100) / 100;
const FY = CHAPEL_FLOOR;

/** Where the boss stands, in front of the altar. */
export const chapelAltar = new THREE.Vector3(XE - 6, FY, CZ);
/** Just inside the doorway. */
export const chapelEntrance = new THREE.Vector3(XW + 1.6, FY, CZ);
/** Where the main boardwalk must end (the foot of the chapel steps). */
export const CHAPEL_STEPS_FOOT = new THREE.Vector3(STEP_X0, 0, CZ);

export function registerChapelKeepOut() {
  addKeepOut(
    (x, z, pad) => x > STEP_X0 - 0.5 - pad && x < PL.x1 + 0.6 + pad && z > PL.z0 - 0.6 - pad && z < PL.z1 + 0.6 + pad,
  );
  reserve(CX, CZ, 15);
}

// ---------- pointed arches ----------
/** Closed outline of a pointed (gothic) opening: width w, sill height, spring line, arc radius r >= w/2. */
function archOutline(p: THREE.Path, cx: number, w: number, sill: number, spring: number, r: number) {
  const h = Math.sqrt(r * r - (r - w / 2) ** 2);
  const a1 = Math.atan2(h, r - w / 2);
  p.moveTo(cx - w / 2, sill);
  p.lineTo(cx + w / 2, sill);
  p.lineTo(cx + w / 2, spring);
  p.absarc(cx + w / 2 - r, spring, r, 0, a1, false);
  p.absarc(cx - w / 2 + r, spring, r, Math.PI - a1, Math.PI, false);
  p.lineTo(cx - w / 2, sill);
  return spring + h;
}

function extrudeWall(shape: THREE.Shape) {
  return new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -T / 2);
}

interface Frame {
  x: number;
  z: number;
  rot: number;
}
const at = (f: Frame, lx: number, lz = 0) => toWorld(f.x, f.z, f.rot, lx, lz);

/**
 * Stained glass inside an opening: coloured panes in a lead grid, the arch head in one piece with a
 * roundel. `loss` is the chance a pane is gone; `upTo` cuts the glass off (shattered above).
 */
function stainedGlass(
  f: Frame,
  cx: number,
  w: number,
  sill: number,
  spring: number,
  r: number,
  k: number,
  loss: number,
  upTo = Infinity,
) {
  const cols = w > 2 ? 3 : 2,
    rows = Math.max(2, Math.round((spring - sill) / 0.75));
  const pw = w / cols,
    ph = (spring - sill) / rows;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const y = sill + (j + 0.5) * ph;
      if (y + ph / 2 > upTo + 0.01 || rand() < loss) continue;
      const [x, z] = at(f, cx - w / 2 + (i + 0.5) * pw);
      batch.box(
        pw,
        ph,
        0.02,
        hdr(rand() < 0.08 ? 0xc8a860 : pickR(GLASS), k * rr(0.75, 1.15)),
        x,
        FY + y,
        z,
        f.rot,
        true,
      );
    }
  // lead
  for (let i = 1; i < cols; i++) {
    const [x, z] = at(f, cx - w / 2 + i * pw);
    const top = Math.min(spring, upTo);
    batch.box(0.035, top - sill, 0.06, IRON, x, FY + (sill + top) / 2, z, f.rot);
  }
  for (let j = 1; j < rows; j++) {
    if (sill + j * ph > upTo) break;
    const [x, z] = at(f, cx);
    batch.box(w, 0.035, 0.06, IRON, x, FY + sill + j * ph, z, f.rot);
  }
  if (upTo < spring + 0.5 || rand() < loss * 0.5) return;
  // the arch head
  const s = new THREE.Shape();
  const h = Math.sqrt(r * r - (r - w / 2) ** 2),
    a1 = Math.atan2(h, r - w / 2);
  s.moveTo(cx - w / 2, spring);
  s.lineTo(cx + w / 2, spring);
  s.absarc(cx + w / 2 - r, spring, r, 0, a1, false);
  s.absarc(cx - w / 2 + r, spring, r, Math.PI - a1, Math.PI, false);
  const head = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 8 }).translate(
    0,
    0,
    -0.01,
  );
  batch.add(head, hdr(pickR(GLASS), k * 0.85), { x: f.x, y: FY, z: f.z }, [0, f.rot, 0], undefined, true);
  batch.box(w, 0.04, 0.06, IRON, ...posAt(f, cx, spring), f.rot);
  const rr0 = Math.min(w * 0.22, h * 0.32);
  const [rx, rz] = at(f, cx);
  batch.add(new THREE.TorusGeometry(rr0, 0.03, 4, 16), IRON, { x: rx, y: FY + spring + h * 0.45, z: rz }, [
    0,
    f.rot,
    0,
  ]);
  batch.add(
    new THREE.CylinderGeometry(rr0 * 0.8, rr0 * 0.8, 0.03, 14).rotateX(Math.PI / 2),
    hdr(0xd8c070, k * 0.9),
    { x: rx, y: FY + spring + h * 0.45, z: rz },
    [0, f.rot, 0],
    undefined,
    true,
  );
}
const posAt = (f: Frame, lx: number, y: number): [number, number, number] => {
  const [x, z] = at(f, lx);
  return [x, FY + y, z];
};

// ---------- walls ----------
type Bay = { broken: false; glassLoss: number } | { broken: true; hL: number; hR: number; glassUp: number };
const WIN_W = 1.5,
  WIN_SILL = 1.4,
  WIN_SPRING = 3.7;

function sideWall(z: number, out: number, bays: Bay[]) {
  bays.forEach((b, i) => {
    const bx = XW + 2 + i * 4;
    const f: Frame = { x: bx, z, rot: 0 };
    const c = pickR(STONE);
    if (!b.broken) {
      const s = new THREE.Shape();
      s.moveTo(-2.01, 0);
      s.lineTo(2.01, 0);
      s.lineTo(2.01, EAVE);
      s.lineTo(-2.01, EAVE);
      s.closePath();
      const hole = new THREE.Path();
      archOutline(hole, 0, WIN_W, WIN_SILL, WIN_SPRING, WIN_W);
      s.holes.push(hole);
      fenStone.add(extrudeWall(s), c, { x: bx, y: FY, z });
      // cornice
      fenStone.box(4.02, 0.26, T + 0.3, TRIM, bx, FY + EAVE + 0.1, z);
      stainedGlass(f, 0, WIN_W, WIN_SILL, WIN_SPRING, WIN_W, rr(1.3, 1.9), b.glassLoss);
    } else {
      const pier = (2.01 * 2 - WIN_W) / 2;
      fenStone.box(4.02, WIN_SILL, T, c, bx, FY + WIN_SILL / 2, z);
      for (const [side, h] of [
        [-1, b.hL],
        [1, b.hR],
      ] as const) {
        const px = bx + side * (WIN_W / 2 + pier / 2);
        fenStone.box(pier, h, T, c, px, FY + h / 2, z);
        // ragged crown: a few loose courses stepping down toward the gap
        let y = h;
        for (let k = 0; k < 3; k++) {
          const w = pier * rr(0.35, 0.7),
            hh = rr(0.25, 0.5);
          if (rand() < 0.3) break;
          fenStone.box(
            w,
            hh,
            T * rr(0.7, 1),
            c,
            px + ((side * (pier - w)) / 2) * rr(0.3, 1),
            FY + y + hh / 2,
            z + rr(-0.05, 0.05),
            rr(-0.08, 0.08),
          );
          y += hh;
        }
      }
      // jamb stones of the lost arch
      fenStone.box(0.22, 0.6, T + 0.06, TRIM, bx - WIN_W / 2 - 0.08, FY + WIN_SILL + 0.3, z);
      if (b.glassUp > 0)
        stainedGlass(f, 0, WIN_W, WIN_SILL, WIN_SPRING, WIN_W, rr(1.2, 1.6), 0.25, WIN_SILL + b.glassUp);
      // what fell out lies along the foot of the wall, mostly outside
      for (let k = 0; k < 7; k++) {
        const s = rr(0.25, 0.55);
        const [x, zz] = [bx + rr(-2.2, 2.2), z + out * rr(0.7, 1.6) * (k < 5 ? 1 : -0.6)];
        fenStone.add(new THREE.BoxGeometry(s * 1.6, s, s), pickR(STONE), { x, y: FY + s * 0.4, z: zz }, [
          rr(-0.3, 0.3),
          rand() * 3,
          rr(-0.3, 0.3),
        ]);
      }
    }
    // sill course on the outside
    fenStone.box(4.02, 0.16, 0.25, TRIM, bx, FY + WIN_SILL - 0.08, z + out * (T / 2 + 0.1));
  });
  // buttresses between the bays
  for (let i = 0; i <= bays.length; i++) {
    const bx = XW + i * 4;
    const nb = [bays[i - 1], bays[i]].filter(Boolean);
    const low = nb.some((b) => b.broken);
    const h1 = 3.2,
      h2 = low ? rr(1.2, 2.2) : 2.8;
    const c = pickR(STONE);
    fenStone.box(1.0, h1, 1.4, c, bx, FY + h1 / 2, z + out * (T / 2 + 0.7));
    fenStone.add(
      new THREE.BoxGeometry(1.0, 0.25, 1.55),
      TRIM,
      { x: bx, y: FY + h1 + 0.02, z: z + out * (T / 2 + 0.75) },
      [out * 0.45, 0, 0],
    );
    fenStone.box(0.8, h2, 0.9, c, bx, FY + h1 + h2 / 2, z + out * (T / 2 + 0.45));
    if (!low)
      fenStone.add(
        new THREE.BoxGeometry(0.8, 0.22, 1.1),
        TRIM,
        { x: bx, y: FY + h1 + h2 + 0.05, z: z + out * (T / 2 + 0.5) },
        [out * 0.55, 0, 0],
      );
    staticBox(bx, FY + h1 / 2, z + out * (T / 2 + 0.7), 0.5, h1 / 2, 0.7);
  }
  // a plain base course and the collider for the whole wall
  fenStone.box(20.9, 0.4, T + 0.25, TRIM, CX, FY + 0.2, z);
  staticBox(CX, FY + 4, z, 10.45, 4, T / 2);
}

/** End walls. Shape x runs along -z in the world (rotY = pi/2). */
function endFrame(x: number): Frame {
  return { x, z: CZ, rot: Math.PI / 2 };
}

function westFacade() {
  const f = endFrame(XW);
  const s = new THREE.Shape();
  const pts: [number, number][] = [
    [6.45, 0],
    [6.45, EAVE],
    [0.6, APEX - 0.3],
    [0.1, APEX - 0.8],
    [-0.5, APEX - 0.6],
    [-1.3, 9.7],
    [-2.2, 9.9],
    [-2.9, 8.6],
    [-3.8, 8.3],
    [-4.6, 7.0],
    [-5.4, 7.4],
    [-6.45, 6.6],
  ];
  s.moveTo(-6.45, 0);
  for (const [x, y] of pts) s.lineTo(x, y);
  s.closePath();
  const door = new THREE.Path();
  const doorTop = archOutline(door, 0, 3.0, 0.02, 3.2, 3.0);
  const rose = new THREE.Path();
  rose.absarc(0, 8.0, 1.15, 0, Math.PI * 2, false);
  s.holes.push(door, rose);
  fenStone.add(extrudeWall(s), pickR(STONE), { x: f.x, y: FY, z: f.z }, [0, f.rot, 0]);
  // a moulded frame around the door, stepped in two orders
  for (const [w, d] of [
    [3.5, T + 0.18],
    [3.9, T + 0.1],
  ] as const) {
    const ring = new THREE.Shape();
    archOutline(ring, 0, w, 0, 3.2, w);
    const inner = new THREE.Path();
    archOutline(inner, 0, w - 0.5, 0.02, 3.2, w - 0.5);
    ring.holes.push(inner);
    const g = new THREE.ExtrudeGeometry(ring, { depth: d, bevelEnabled: false, curveSegments: 10 }).translate(
      0,
      0,
      -d / 2,
    );
    fenStone.add(g, TRIM, { x: f.x, y: FY, z: f.z }, [0, f.rot, 0]);
  }
  // rose window: wedges of glass, some lost, stone spokes and a ring
  const [rx, rz] = at(f, 0);
  for (let k = 0; k < 8; k++) {
    if (k === 2 || k === 5 || rand() < 0.15) continue;
    const wedge = new THREE.CylinderGeometry(1.1, 1.1, 0.02, 3, 1, false, (k / 8) * Math.PI * 2, Math.PI / 4).rotateX(
      Math.PI / 2,
    );
    batch.add(wedge, hdr(pickR(GLASS), rr(1.4, 2.0)), { x: rx, y: FY + 8.0, z: rz }, [0, f.rot, 0], undefined, true);
  }
  for (let k = 0; k < 4; k++)
    fenStone.add(new THREE.BoxGeometry(2.3, 0.1, T * 0.5), TRIM, { x: rx, y: FY + 8.0, z: rz }, [
      0,
      f.rot,
      (k / 4) * Math.PI,
    ]);
  fenStone.add(
    new THREE.CylinderGeometry(0.3, 0.3, T * 0.6, 12).rotateX(Math.PI / 2),
    TRIM,
    { x: rx, y: FY + 8.0, z: rz },
    [0, f.rot, 0],
  );
  fenStone.add(new THREE.TorusGeometry(1.2, 0.12, 5, 24), TRIM, { x: rx, y: FY + 8.0, z: rz }, [0, f.rot, 0]);
  // coping on the half of the gable that still stands, and a toppled finial at its foot
  const a = new THREE.Vector3(f.x, FY + EAVE + 0.12, CZ - 6.55),
    b = new THREE.Vector3(f.x, FY + APEX - 0.25, CZ - 0.7);
  const cp = beamGeo(a, b, T + 0.25, 0.3);
  fenStone.add(cp.geo, TRIM, cp.pos, cp.rot);
  // buttresses flanking the door
  for (const sz of [-4.3, 4.3]) {
    const h = sz < 0 ? 6.0 : 4.2;
    fenStone.box(1.3, h, 1.0, pickR(STONE), XW - T / 2 - 0.5, FY + h / 2, CZ + sz);
    fenStone.add(
      new THREE.BoxGeometry(1.4, 0.25, 1.1),
      TRIM,
      { x: XW - T / 2 - 0.55, y: FY + h + 0.05, z: CZ + sz },
      [0, 0, 0.5],
    );
    staticBox(XW - T / 2 - 0.5, FY + h / 2, CZ + sz, 0.65, h / 2, 0.5);
  }
  // colliders beside and over the door
  const dz0 = CZ - 1.5,
    dz1 = CZ + 1.5;
  staticBox(XW, FY + EAVE / 2, (ZN - T / 2 + dz0) / 2, T / 2, EAVE / 2, (dz0 - (ZN - T / 2)) / 2);
  staticBox(XW, FY + EAVE / 2, (dz1 + ZS + T / 2) / 2, T / 2, EAVE / 2, (ZS + T / 2 - dz1) / 2);
  staticBox(XW, FY + (doorTop + EAVE) / 2, CZ, T / 2, (EAVE - doorTop) / 2 + 0.3, 1.5);
  // one door leaf, torn off, leaning against the wall inside
  batch.add(
    new THREE.BoxGeometry(0.12, 3.2, 1.45),
    WOOD_DARK,
    { x: XW + T / 2 + 0.45, y: FY + 1.55, z: ZN + T / 2 + 1.0 },
    [0, 0.15, -0.14],
  );
  for (const y of [0.6, 1.6, 2.6])
    batch.add(
      new THREE.BoxGeometry(0.15, 0.1, 1.5),
      IRON,
      { x: XW + T / 2 + 0.38 + (y - 1.55) * 0.14, y: FY + y, z: ZN + T / 2 + 1.0 },
      [0, 0.15, -0.14],
    );
  // the other still hangs from one hinge in the doorway's edge
  batch.add(
    new THREE.BoxGeometry(1.45, 3.0, 0.12),
    WOOD_DARK,
    { x: XW - 0.15, y: FY + 1.55, z: CZ + 1.5 + 0.55 },
    [0, -1.25, 0.08],
  );
}

function eastWall() {
  const f = endFrame(XE);
  const s = new THREE.Shape();
  s.moveTo(-6.45, 0);
  s.lineTo(6.45, 0);
  s.lineTo(6.45, EAVE);
  s.lineTo(0, APEX);
  s.lineTo(-6.45, EAVE);
  s.closePath();
  const hole = new THREE.Path();
  const W2 = 2.4,
    SILL = 2.2,
    SPR = 6.0,
    R = 2.64;
  archOutline(hole, 0, W2, SILL, SPR, R);
  s.holes.push(hole);
  fenStone.add(extrudeWall(s), pickR(STONE), { x: f.x, y: FY, z: f.z }, [0, f.rot, 0]);
  stainedGlass(f, 0, W2, SILL, SPR, R, 2.3, 0.06);
  // mullions splitting the great window into three lights
  for (const lx of [-0.4, 0.4]) {
    const [x, z] = at(f, lx);
    fenStone.box(0.14, SPR - SILL + 0.6, 0.3, TRIM, x, FY + (SILL + SPR + 0.6) / 2, z, f.rot);
  }
  const [wx, wz] = at(f, 0);
  fenStone.box(W2 + 0.5, 0.2, T + 0.3, TRIM, wx, FY + SILL - 0.1, wz, f.rot);
  for (const sx of [-1, 1]) {
    const a = new THREE.Vector3(f.x, FY + EAVE + 0.12, CZ + sx * 6.55),
      b = new THREE.Vector3(f.x, FY + APEX + 0.12, CZ);
    const cp = beamGeo(a, b, T + 0.25, 0.3);
    fenStone.add(cp.geo, TRIM, cp.pos, cp.rot);
  }
  // a stone cross on the gable
  fenStone.box(0.2, 1.1, 0.18, TRIM, f.x, FY + APEX + 0.75, CZ);
  fenStone.box(0.18, 0.18, 0.7, TRIM, f.x, FY + APEX + 0.95, CZ);
  for (const sz of [-3.6, 3.6]) {
    fenStone.box(1.4, 5.2, 1.0, pickR(STONE), XE + T / 2 + 0.6, FY + 2.6, CZ + sz);
    fenStone.add(
      new THREE.BoxGeometry(1.5, 0.25, 1.1),
      TRIM,
      { x: XE + T / 2 + 0.65, y: FY + 5.25, z: CZ + sz },
      [0, 0, -0.5],
    );
    staticBox(XE + T / 2 + 0.6, FY + 2.6, CZ + sz, 0.7, 2.6, 0.5);
  }
  staticBox(XE, FY + EAVE / 2, CZ, T / 2, EAVE / 2, 6.45);
}

// ---------- plinth, porch, steps ----------
function foundation(deckEnd: number) {
  const bot = minG - 0.5;
  const h = FY - bot;
  const cx = (PL.x0 + PL.x1) / 2,
    cz = (PL.z0 + PL.z1) / 2,
    lx = PL.x1 - PL.x0,
    lz = PL.z1 - PL.z0;
  fenStone.box(lx, h, lz, 0x6e6c66, cx, bot + h / 2, cz);
  fenStone.box(lx + 0.3, 0.22, lz + 0.3, TRIM, cx, FY - 0.13, cz); // a projecting top course
  fenStone.box(lx + 0.08, 0.45, lz + 0.08, 0x46503c, cx, W + 0.05, cz); // slime at the waterline
  staticBox(cx, bot + h / 2, cz, lx / 2, h / 2, lz / 2);
  // steps from the boardwalk up to the porch, between low cheek walls
  const rise = FY - deckEnd;
  const n = Math.max(2, Math.ceil(rise / 0.19));
  const tread = (PL.x0 - STEP_X0) / n;
  for (let i = 0; i < n; i++) {
    const top = deckEnd + (rise * (i + 1)) / n;
    const x = STEP_X0 + tread * (i + 0.5);
    const b = Math.min(gy(x, CZ), W) - 0.5;
    fenStone.box(tread + 0.04, top - b, 3.6, pickR([0x7a776f, 0x726f68]), x, (top + b) / 2, CZ);
    staticBox(x, (top + b) / 2, CZ, tread / 2, (top - b) / 2, 1.8);
  }
  for (const sz of [-2.05, 2.05]) {
    const b = Math.min(gy(STEP_X0, CZ + sz), W) - 0.5;
    const top = FY + 0.45;
    fenStone.box(PL.x0 - STEP_X0 + 0.2, top - b, 0.5, TRIM, (STEP_X0 + PL.x0) / 2 - 0.1, (top + b) / 2, CZ + sz);
    staticBox((STEP_X0 + PL.x0) / 2, (top + b) / 2, CZ + sz, (PL.x0 - STEP_X0) / 2, (top - b) / 2, 0.25);
  }
}

// ---------- the ruined roof ----------
const strands: THREE.BufferGeometry[] = [];
function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, color = WOOD) {
  const g = beamGeo(a, b, w, h);
  batch.add(g.geo, color, g.pos, g.rot);
  // moss hangs from the timbers
  const n = Math.floor(a.distanceTo(b) / 1.3);
  for (let k = 0; k < n; k++)
    if (rand() < 0.45) {
      const p = a.clone().lerp(b, (k + rand()) / Math.max(1, n));
      p.y -= h / 2;
      strands.push(strand(p, rr(0.6, 1.8), rr(0.1, 0.2), 0x8a9670, 0x56633f, k * 7 + p.x));
    }
}

function roof() {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, FY + y, z);
  // an intact truss
  const tx = XE - 8;
  beam(V(tx, 7.05, ZN - 0.2), V(tx, 7.05, ZS + 0.2), 0.3, 0.34);
  beam(V(tx, 7.3, ZN - 0.5), V(tx, APEX - 0.25, CZ), 0.28, 0.3);
  beam(V(tx, 7.3, ZS + 0.5), V(tx, APEX - 0.25, CZ), 0.28, 0.3);
  beam(V(tx, 7.05, CZ), V(tx, APEX - 0.25, CZ), 0.24, 0.24);
  for (const s of [-1, 1]) beam(V(tx, 8.2, CZ), V(tx, 9.2, CZ + s * 3.1), 0.16, 0.16);
  // the next has given way: half a tie beam dangles, one rafter holds
  const tx2 = XE - 4;
  beam(V(tx2, 7.05, ZN - 0.2), V(tx2 + 0.5, 4.1, ZN + 4.8), 0.3, 0.34);
  beam(V(tx2, 7.3, ZS + 0.5), V(tx2, APEX - 0.25, CZ), 0.28, 0.3);
  // ridge and purlins running to the east gable, the north one snapped
  beam(V(tx, APEX - 0.15, CZ), V(XE - 0.4, APEX - 0.15, CZ), 0.24, 0.26);
  beam(V(tx, 9.2, CZ + 3.1), V(XE - 0.4, 9.2, CZ + 3.1), 0.2, 0.22);
  beam(V(XE - 0.4, 9.2, CZ - 3.1), V(tx2 - 1.2, 9.2, CZ - 3.1), 0.2, 0.22);
  beam(V(tx2 - 1.2, 9.2, CZ - 3.1), V(tx2 - 2.6, 6.4, CZ - 2.4), 0.2, 0.22);
  // common rafters and what is left of the slates on the south slope
  for (let x = tx + 0.9; x < XE - 0.5; x += 0.95) {
    if (rand() < 0.25) continue;
    const g = beamGeo(V(x, 7.3, ZS + 0.5), V(x, APEX - 0.35, CZ + 0.2), 0.1, 0.14);
    batch.add(g.geo, WOOD, g.pos, g.rot);
  }
  const up = new THREE.Vector3(0, APEX - 0.25 - 7.3, CZ - (ZS + 0.5));
  const slopeLen = up.length();
  up.normalize();
  const nrm = new THREE.Vector3(0, -up.z, up.y); // outward: up and to the south
  const pitch = Math.atan2(nrm.z, nrm.y);
  for (let row = 0; row < 8; row++) {
    const d = 0.4 + row * 0.62;
    if (d > slopeLen - 0.3) break;
    const x0 = tx + 2.2 + rand() * 1.8 + row * 0.35,
      x1 = XE - 0.4 - (row > 5 ? rand() * 2 : 0);
    if (x1 - x0 < 0.6) continue;
    const base = V(0, 7.3, ZS + 0.5)
      .addScaledVector(up, d)
      .addScaledVector(nrm, 0.13);
    batch.add(
      new THREE.BoxGeometry(x1 - x0, 0.05, 0.72),
      pickR([0x3a3f45, 0x343a40, 0x40454a]),
      { x: (x0 + x1) / 2, y: base.y, z: base.z },
      [pitch + rr(-0.03, 0.03), 0, rr(-0.01, 0.01)],
    );
  }
  // a fallen rafter leaning from the south wall into the nave, its wall-end still up
  beam(V(XW + 3.4, 7.0, ZS - 0.2), V(XW + 5.6, 0.2, ZS - 1.4), 0.26, 0.3, WOOD_DARK);
  // a tie beam that came down along the north wall
  const fa = V(XW + 5.2, 0.17, ZN + 0.7),
    fb = V(XW + 11.4, 0.26, ZN + 0.66);
  const fg = beamGeo(fa, fb, 0.32, 0.34);
  batch.add(fg.geo, WOOD_DARK, fg.pos, fg.rot);
  ignoreCam(staticBox((fa.x + fb.x) / 2, FY + 0.2, (fa.z + fb.z) / 2, 3.1, 0.18, 0.17));
  // stubs of the lost trusses still wedged in the west wall tops
  for (const x of [XW + 3.6, XW + 8.4]) {
    const g = beamGeo(V(x, 7.0, ZS + 0.4), V(x + 0.3, 8.1, ZS - 1.4), 0.26, 0.3);
    batch.add(g.geo, WOOD_DARK, g.pos, g.rot);
  }
}

// ---------- altar, statues, candles ----------
function candle(x: number, y: number, z: number, h: number, r: number, lit: 'no' | 'flame' | 'light') {
  batch.cyl(r, r * 1.08, h, 7, pickR([0xd9cfb2, 0xcfc4a4, 0xe2d9c0]), x, y + h / 2, z);
  batch.add(new THREE.CylinderGeometry(r * 1.8, r * 2.2, 0.012, 8), 0xd4c9aa, { x, y: y + 0.006, z });
  if (rand() < 0.6)
    batch.add(
      new THREE.SphereGeometry(r * 0.45, 5, 4),
      0xe0d6bc,
      { x: x + r * 0.9, y: y + h * rr(0.4, 0.9), z },
      undefined,
      { x: 0.7, y: 1.6, z: 0.7 },
    );
  batch.cyl(0.004, 0.004, 0.035, 3, 0x1a1410, x, y + h + 0.017, z);
  if (lit !== 'no') flame(x, y + h + 0.005, z, lit === 'light', 0.32);
}

function skull(x: number, y: number, z: number, rot: number) {
  const B = 0xd6cdb6;
  batch.add(new THREE.SphereGeometry(0.1, 8, 6), B, { x, y: y + 0.09, z }, [0, rot, 0], { x: 0.9, y: 0.95, z: 1.15 });
  const [jx, jz] = toWorld(x, z, rot, 0, 0.07);
  batch.box(0.12, 0.06, 0.09, B, jx, y + 0.03, jz, rot);
  for (const s of [-1, 1]) {
    const [ex, ez] = toWorld(x, z, rot, s * 0.035, 0.105);
    batch.add(new THREE.SphereGeometry(0.024, 5, 4), 0x16120e, { x: ex, y: y + 0.1, z: ez });
  }
}

function altar() {
  const ax = XE - 2.1;
  // two-step dais across the east end
  fenStone.box(XE - T / 2 - (XE - 4.6), 0.18, 8.4, TRIM, (XE - T / 2 + XE - 4.6) / 2, FY + 0.09, CZ);
  fenStone.box(XE - T / 2 - (XE - 3.8), 0.36, 8.0, pickR(STONE), (XE - T / 2 + XE - 3.8) / 2, FY + 0.18, CZ);
  staticBox((XE - T / 2 + XE - 4.6) / 2, FY + 0.09, CZ, (XE - T / 2 - (XE - 4.6)) / 2, 0.09, 4.2);
  staticBox((XE - T / 2 + XE - 3.8) / 2, FY + 0.18, CZ, (XE - T / 2 - (XE - 3.8)) / 2, 0.18, 4.0);
  const top = FY + 0.36;
  // the altar block, its top slab and a carved front
  fenStone.box(1.2, 1.05, 2.8, 0x8a867c, ax, top + 0.525, CZ);
  fenStone.box(1.5, 0.14, 3.15, 0x9a968c, ax, top + 1.12, CZ);
  fenStone.box(1.32, 0.16, 2.95, TRIM, ax, top + 0.08, CZ);
  batch.box(0.04, 0.62, 2.1, 0x2a2824, ax - 0.61, top + 0.55, CZ);
  staticBox(ax, top + 0.6, CZ, 0.75, 0.6, 1.58);
  // a sigil that glows faintly, the colour of the windows
  const SIG = hdr(0x5fe0c0, 1.5);
  batch.add(
    new THREE.TorusGeometry(0.24, 0.018, 4, 24),
    SIG,
    { x: ax - 0.64, y: top + 0.55, z: CZ },
    [0, Math.PI / 2, 0],
    undefined,
    true,
  );
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    const a2 = a + (Math.PI * 2) / 3;
    const p = new THREE.Vector3(ax - 0.645, top + 0.55 + Math.sin(a) * 0.2, CZ + Math.cos(a) * 0.2);
    const q = new THREE.Vector3(ax - 0.645, top + 0.55 + Math.sin(a2) * 0.2, CZ + Math.cos(a2) * 0.2);
    const g = beamGeo(p, q, 0.02, 0.02);
    batch.add(g.geo, SIG, g.pos, g.rot, undefined, true);
  }
  // a rotten altar cloth: runner over the top, ends hanging at the sides
  batch.box(0.85, 0.025, 3.35, 0x2c1f30, ax, top + 1.205, CZ);
  for (const s of [-1, 1])
    batch.add(new THREE.BoxGeometry(0.85, 0.7, 0.025), 0x2c1f30, { x: ax, y: top + 0.88, z: CZ + s * 1.69 }, [
      0,
      0,
      rr(-0.04, 0.04),
    ]);
  // candles on the altar
  const ty = top + 1.22;
  const spots: [number, number, number, 'no' | 'flame' | 'light'][] = [
    [ax - 0.1, CZ - 1.15, 0.3, 'flame'],
    [ax + 0.25, CZ - 0.8, 0.16, 'no'],
    [ax, CZ - 0.3, 0.22, 'no'],
    [ax + 0.1, CZ, 0.38, 'light'],
    [ax - 0.25, CZ + 0.35, 0.12, 'no'],
    [ax + 0.2, CZ + 0.75, 0.26, 'no'],
    [ax - 0.05, CZ + 1.15, 0.22, 'flame'],
  ];
  for (const [x, z, h, lit] of spots) candle(x, ty, z, h, rr(0.035, 0.05), lit);
  skull(ax - 0.3, ty, CZ + 0.6, -Math.PI / 2 + 0.3);
  // clusters of candles on the dais steps, a few skulls among them
  for (const s of [-1, 1]) {
    const bx = XE - 4.2,
      bz = CZ + s * 3.0;
    for (let k = 0; k < 6; k++) {
      const a = k * 2.4,
        d = k === 0 ? 0 : rr(0.15, 0.4);
      candle(
        bx + Math.cos(a) * d,
        FY + 0.18,
        bz + Math.sin(a) * d,
        k === 0 ? 0.42 : rr(0.08, 0.3),
        rr(0.035, 0.055),
        k === 0 ? 'flame' : 'no',
      );
    }
    skull(bx + 0.5, FY + 0.36, bz - s * 0.6, -Math.PI / 2 - s * 0.4);
  }
  // iron candelabra, long burnt out, flanking the altar
  for (const s of [-1, 1]) {
    const x = XE - 3.3,
      z = CZ + s * 2.1,
      y = FY + 0.36;
    batch.cyl(0.2, 0.26, 0.08, 6, IRON, x, y + 0.04, z);
    batch.cyl(0.025, 0.035, 1.7, 5, IRON, x, y + 0.85, z);
    batch.box(0.04, 0.04, 0.9, IRON, x, y + 1.6, z);
    for (const dz of [-0.45, 0, 0.45]) {
      batch.cyl(0.06, 0.03, 0.06, 6, IRON, x, y + 1.65 + (dz ? 0 : 0.12), z + dz);
      batch.cyl(0.03, 0.03, rr(0.05, 0.15), 6, 0xd4c9aa, x, y + 1.72 + (dz ? 0 : 0.12), z + dz);
    }
    ignoreCam(staticCylinder(x, y + 0.9, z, 0.9, 0.1));
  }
  // robed statues either side of the great window, one has lost its head
  for (const s of [-1, 1]) {
    const x = XE - 1.15,
      z = CZ + s * 3.4,
      y = FY + 0.36;
    fenStone.box(0.95, 0.75, 0.95, TRIM, x, y + 0.375, z);
    fenStone.add(new THREE.CylinderGeometry(0.2, 0.36, 1.7, 9), 0x9a968c, { x, y: y + 0.75 + 0.85, z });
    fenStone.add(new THREE.CylinderGeometry(0.24, 0.2, 0.22, 9), 0x9a968c, { x, y: y + 2.5, z });
    if (s < 0) {
      fenStone.add(new THREE.SphereGeometry(0.2, 9, 7), 0x9a968c, { x: x - 0.05, y: y + 2.78, z }, undefined, {
        x: 1,
        y: 1.15,
        z: 1,
      });
      fenStone.add(
        new THREE.SphereGeometry(0.25, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.6),
        0x8e8a80,
        { x, y: y + 2.82, z },
        [0, 0, 0.45],
      );
    } else {
      fenStone.add(new THREE.DodecahedronGeometry(0.12, 0), 0x9a968c, { x, y: y + 2.66, z });
      fenStone.add(
        new THREE.SphereGeometry(0.2, 9, 7),
        0x8e8a80,
        { x: x - 1.6, y: FY + 0.36 + 0.19, z: z - 0.9 },
        undefined,
        { x: 1, y: 1.15, z: 1 },
      );
    }
    // hands folded in prayer
    fenStone.add(new THREE.BoxGeometry(0.22, 0.3, 0.14), 0x9a968c, { x: x - 0.3, y: y + 2.05, z }, [
      0,
      Math.PI / 2,
      0.3,
    ]);
    staticBox(x, y + 1.3, z, 0.48, 1.3, 0.48);
  }
}

// ---------- the nave: floor dressing, pews, rubble ----------
function nave() {
  const ix0 = XW + T / 2,
    ix1 = XE - T / 2,
    iz0 = ZN + T / 2,
    iz1 = ZS - T / 2;
  // a ring of dark stone inlaid in the floor, faint runes around it
  batch.add(new THREE.RingGeometry(3.3, 3.6, 48).rotateX(-Math.PI / 2), 0x34332f, { x: CX, y: FY + 0.012, z: CZ });
  batch.add(new THREE.RingGeometry(2.4, 2.48, 40).rotateX(-Math.PI / 2), 0x3c3a35, { x: CX, y: FY + 0.012, z: CZ });
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const x = CX + Math.cos(a) * 2.95,
      z = CZ + Math.sin(a) * 2.95;
    batch.add(
      new THREE.BoxGeometry(0.09, 0.006, 0.36),
      hdr(0x5fe0c0, 0.9),
      { x, y: FY + 0.014, z },
      [0, -a, 0],
      undefined,
      true,
    );
    batch.add(
      new THREE.BoxGeometry(0.22, 0.006, 0.06),
      hdr(0x5fe0c0, 0.9),
      { x, y: FY + 0.014, z },
      [0, -a + (k % 2 ? 0.6 : -0.6), 0],
      undefined,
      true,
    );
  }
  // moss creeping across the flags, dark puddles where water seeps up
  for (let k = 0; k < 26; k++) {
    const nearWall = rand() < 0.7;
    const x = rr(ix0 + 0.4, ix1 - 3.8),
      z = nearWall ? (rand() < 0.5 ? rr(iz0 + 0.2, iz0 + 1.6) : rr(iz1 - 1.6, iz1 - 0.2)) : rr(iz0 + 1, iz1 - 1);
    const s = rr(0.4, 1.4);
    const geo = new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
    batch.add(
      geo,
      k % 4 === 0 ? 0x1f2620 : pickR([0x4a5a32, 0x55663a, 0x3f4c2c]),
      { x, y: FY + 0.008 + k * 0.0003, z },
      [0, rand() * 3, 0],
      { x: s, y: 1, z: s * rr(0.5, 0.9) },
    );
  }
  // heaved and cracked flagstones
  for (let k = 0; k < 14; k++) {
    const x = rr(ix0 + 0.5, ix1 - 4),
      z = rand() < 0.5 ? rr(iz0 + 0.3, iz0 + 1.2) : rr(iz1 - 1.2, iz1 - 0.3);
    fenStone.add(new THREE.BoxGeometry(rr(0.5, 0.9), 0.1, rr(0.4, 0.7)), pickR(STONE), { x, y: FY + 0.03, z }, [
      rr(-0.1, 0.1),
      rand() * 3,
      rr(-0.1, 0.1),
    ]);
  }
  for (let k = 0; k < 12; k++) {
    const x = rr(ix0 + 1, ix1 - 4),
      z = rr(iz0 + 1, iz1 - 1);
    batch.add(new THREE.BoxGeometry(rr(0.6, 1.6), 0.004, 0.025), 0x2a2925, { x, y: FY + 0.006, z }, [0, rand() * 3, 0]);
  }
  // rubble along the foot of every wall, inside
  for (let k = 0; k < 46; k++) {
    const side = k % 4;
    let x: number, z: number;
    if (side < 2) {
      x = rr(ix0 + 0.3, ix1 - 0.3);
      z = side === 0 ? iz0 + rr(0.15, 0.7) : iz1 - rr(0.15, 0.7);
    } else {
      z = rr(iz0 + 0.3, iz1 - 0.3);
      x = side === 2 ? ix0 + rr(0.15, 0.7) : ix1 - rr(0.15, 0.5);
      if (side === 2 && Math.abs(z - CZ) < 2) continue;
    }
    const s = rr(0.12, 0.4);
    if (rand() < 0.5)
      fenStone.add(new THREE.DodecahedronGeometry(s, 0), pickR(STONE), { x, y: FY + s * 0.5, z }, [
        rand() * 3,
        rand() * 3,
        0,
      ]);
    else
      fenStone.add(new THREE.BoxGeometry(s * 1.8, s, s * 1.1), pickR(STONE), { x, y: FY + s * 0.45, z }, [
        rr(-0.2, 0.2),
        rand() * 3,
        rr(-0.2, 0.2),
      ]);
  }
  // broken pews pushed against the walls at the west end
  const pew = (x: number, z: number, back: number, tip: number) => {
    const rot = 0;
    const yb = FY;
    batch.add(new THREE.BoxGeometry(2.3, 0.07, 0.46), WOOD, { x, y: yb + 0.46 + Math.sin(tip) * 0.3, z }, [
      0,
      rot,
      tip,
    ]);
    batch.add(
      new THREE.BoxGeometry(2.3, 0.55, 0.06),
      WOOD,
      { x, y: yb + 0.78 + Math.sin(tip) * 0.3, z: z + back * 0.22 },
      [back * -0.12, rot, tip],
    );
    for (const s of [-1, 1]) {
      const ex = x + s * 1.1,
        drop = s * Math.sin(tip) * 1.1;
      batch.add(new THREE.BoxGeometry(0.07, 0.95, 0.5), WOOD_DARK, { x: ex, y: yb + 0.47 + drop * 0.5, z }, [
        0,
        0,
        tip,
      ]);
    }
    ignoreCam(staticBox(x, yb + 0.5, z, 1.15, 0.5, 0.28));
  };
  pew(XW + 3.0, iz0 + 0.55, -1, 0);
  pew(XW + 3.2, iz1 - 0.55, 1, 0.22);
  pew(XW + 5.8, iz1 - 0.6, 1, -0.18);
  // a toppled pew lying on its back against the north wall
  batch.add(new THREE.BoxGeometry(2.3, 0.46, 0.07), WOOD, { x: XW + 6.0, y: FY + 0.23, z: iz0 + 0.35 }, [0, 0.08, 0]);
  batch.add(new THREE.BoxGeometry(2.3, 0.06, 0.55), WOOD, { x: XW + 6.0, y: FY + 0.04, z: iz0 + 0.65 }, [0, 0.08, 0]);
  // loose slates fallen from the roof
  for (let k = 0; k < 24; k++) {
    const x = rr(XE - 9, XE - 1),
      z = rand() < 0.75 ? rr(iz1 - 1.6, iz1 - 0.2) : rr(iz0 + 0.2, iz0 + 1.2);
    batch.add(
      new THREE.BoxGeometry(rr(0.25, 0.4), 0.025, rr(0.18, 0.3)),
      pickR([0x3a3f45, 0x343a40, 0x40454a]),
      { x, y: FY + 0.02, z },
      [rr(-0.15, 0.15), rand() * 3, rr(-0.15, 0.15)],
    );
  }
}

// ---------- outside: columns, drums in the water, rubble on the plinth, ivy ----------
function surroundings() {
  // the porch columns: one standing to half height, one snapped with its drums in the water
  const colA = { x: PL.x0 + 0.8, z: PL.z0 + 0.9 },
    colB = { x: PL.x0 + 0.8, z: PL.z1 - 0.9 };
  for (const [c, h] of [
    [colA, 3.6],
    [colB, 0.9],
  ] as const) {
    fenStone.box(1.0, 0.3, 1.0, TRIM, c.x, FY + 0.15, c.z);
    fenStone.add(new THREE.CylinderGeometry(0.36, 0.4, h, 12), pickR(STONE), { x: c.x, y: FY + 0.3 + h / 2, z: c.z });
    if (c === colB)
      fenStone.add(
        new THREE.DodecahedronGeometry(0.33, 0),
        pickR(STONE),
        { x: c.x + 0.08, y: FY + 0.3 + h, z: c.z },
        [0.4, 0.3, 0],
        { x: 1, y: 0.6, z: 1 },
      );
    staticCylinder(c.x, FY + 0.3 + h / 2, c.z, h / 2 + 0.15, 0.4);
  }
  fenStone.box(1.1, 0.45, 1.1, TRIM, colA.x, FY + 0.3 + 3.6 + 0.2, colA.z, 0.3);
  // drums rolled off the plinth into the water
  for (const [dx, dz, ry] of [
    [-1.6, 1.4, 0.4],
    [-3.0, 2.4, 1.2],
    [-0.4, 2.6, 2.0],
  ]) {
    const x = colB.x + dx,
      z = colB.z + dz;
    const y = Math.max(gy(x, z) + 0.34, W - 0.2);
    fenStone.add(new THREE.CylinderGeometry(0.38, 0.38, 0.9, 12).rotateZ(Math.PI / 2), pickR(STONE), { x, y, z }, [
      0,
      ry,
      rr(-0.1, 0.1),
    ]);
  }
  // a fallen capital lying on the porch
  fenStone.add(
    new THREE.BoxGeometry(1.0, 0.42, 1.0),
    TRIM,
    { x: colB.x + 1.3, y: FY + 0.2, z: colB.z - 0.6 },
    [0.15, 0.7, 0.1],
  );
  // rubble on the ledges and in the shallows
  for (let k = 0; k < 40; k++) {
    const side = Math.floor(rand() * 3);
    let x: number, z: number;
    if (side === 0) {
      x = rr(XW, XE);
      z = rand() < 0.5 ? rr(PL.z0 - 1.5, ZN - T / 2 - 0.2) : rr(ZS + T / 2 + 0.2, PL.z1 + 1.5);
    } else if (side === 1) {
      x = rr(XE + T / 2 + 0.2, PL.x1 + 1.6);
      z = rr(PL.z0, PL.z1);
    } else {
      x = rr(PL.x0 - 1.5, XW - T / 2 - 0.3);
      z = rand() < 0.5 ? rr(PL.z0 - 1, CZ - 2.6) : rr(CZ + 2.6, PL.z1 + 1);
    }
    const onPlinth = x > PL.x0 && x < PL.x1 && z > PL.z0 && z < PL.z1;
    const base = onPlinth ? FY : Math.max(gy(x, z), W - 0.35);
    const s = rr(0.15, 0.5);
    fenStone.add(
      new THREE.DodecahedronGeometry(s, 0),
      pickR(STONE),
      { x, y: base + s * 0.35, z },
      [rand() * 3, rand() * 3, 0],
      { x: rr(1, 1.6), y: 0.8, z: 1 },
    );
  }
  // ivy climbing the outer walls
  for (let k = 0; k < 12; k++) {
    const side = k % 3;
    const h = rr(1.8, 4.5);
    const IVY = pickR([0x34482a, 0x3a5230, 0x2f4226]);
    if (side < 2) {
      const z = side === 0 ? ZN - T / 2 - 0.08 : ZS + T / 2 + 0.08;
      batch.add(new THREE.IcosahedronGeometry(1, 1), IVY, { x: rr(XW + 1, XE - 1), y: FY + h / 2, z }, undefined, {
        x: rr(0.8, 1.6),
        y: h / 2,
        z: 0.14,
      });
    } else {
      batch.add(
        new THREE.IcosahedronGeometry(1, 1),
        IVY,
        { x: XE + T / 2 + 0.08, y: FY + h / 2, z: CZ + rr(-5.5, 5.5) },
        undefined,
        { x: 0.14, y: h / 2, z: rr(0.8, 1.4) },
      );
    }
  }
}

/** Builds the chapel. `deckEnd` is the boardwalk height where it meets the steps. */
export function buildChapel(deckEnd: number) {
  foundation(deckEnd);
  sideWall(ZN, -1, [
    { broken: true, hL: 3.6, hR: 5.4, glassUp: 0.7 },
    { broken: false, glassLoss: 0.1 },
    { broken: false, glassLoss: 0.35 },
    { broken: false, glassLoss: 0.05 },
    { broken: true, hL: 6.3, hR: 4.6, glassUp: 1.3 },
  ]);
  sideWall(ZS, 1, [
    { broken: false, glassLoss: 0.2 },
    { broken: true, hL: 4.4, hR: 2.9, glassUp: 0 },
    { broken: false, glassLoss: 0.15 },
    { broken: false, glassLoss: 0.4 },
    { broken: false, glassLoss: 0.05 },
  ]);
  westFacade();
  eastWall();
  roof();
  altar();
  nave();
  surroundings();
  if (strands.length) {
    const moss = new THREE.Mesh(merge(strands), swayingMaterial(0.5, true, 'chapelMoss'));
    moss.castShadow = true;
    nearGroup.add(moss);
  }
  // a cold light from the great window, pulsing faintly (see updateChapel)
  chapelLight.position.set(XE - 2.6, FY + 4.6, CZ);
  scene.add(chapelLight);
}

const chapelLight = new THREE.PointLight(0x5fd8c8, 0, 24, 1.4);
export function updateChapel(t: number) {
  chapelLight.intensity = 9 * (0.82 + 0.12 * Math.sin(t * 0.9) + 0.06 * Math.sin(t * 2.7 + 1.3));
}
