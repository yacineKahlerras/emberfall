/** Masonry toolkit for the barrow: solid blocks, walls with arched doorways, rooms, vaulted corridors, pilasters, corner webs. */
import * as THREE from 'three';
import { staticBox } from '../../core/physics';
import { rand, rr, TRIM, FLOOR } from './kit';
import { T, DOOR_W, DOOR_SPRING } from './plan';
import { S, webs, qY, stone } from './shared';

// ======================================================================
// Masonry helpers
// ======================================================================
/** Solid masonry block that blocks walking and the camera. */
export function block(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: number = stone(),
  rotY = 0,
) {
  S.box(w, h, d, color, x, y, z, rotY);
  staticBox(x, y, z, w / 2, h / 2, d / 2, qY(rotY));
}

/**
 * A straight wall (axis-aligned) whose face may hold an arched doorway. Along X when alongX, else along Z.
 * (cx, cz) is the wall's centre line; `open` is the doorway centre along the wall in world units.
 */
export function wall(
  alongX: boolean,
  cx: number,
  cz: number,
  len: number,
  h: number,
  open?: number,
  w = DOOR_W,
  spring = DOOR_SPRING,
) {
  const y0 = -0.3;
  if (open === undefined) {
    block(alongX ? len : T, h - y0, alongX ? T : len, cx, (h + y0) / 2, cz);
    return;
  }
  // local u runs along the wall; for walls along Z the rotation maps u to -z
  const uc = alongX ? open - cx : -(open - cz);
  const L = len / 2,
    r = w / 2;
  const sh = new THREE.Shape();
  sh.moveTo(-L, y0);
  sh.lineTo(uc - r, y0);
  sh.lineTo(uc - r, spring);
  sh.absarc(uc, spring, r, Math.PI, 0, true);
  sh.lineTo(uc + r, y0);
  sh.lineTo(L, y0);
  sh.lineTo(L, h);
  sh.lineTo(-L, h);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 18 }).translate(
    0,
    0,
    -T / 2,
  );
  const rotY = alongX ? 0 : Math.PI / 2;
  S.add(geo, stone(), { x: cx, y: 0, z: cz }, [0, rotY, 0]);
  // colliders: the two sides and everything above the spring line
  const toW = (u: number): [number, number] => (alongX ? [cx + u, cz] : [cx, cz - u]);
  const side = (u0: number, u1: number) => {
    const [x, z] = toW((u0 + u1) / 2),
      hl = (u1 - u0) / 2;
    staticBox(x, (h + y0) / 2, z, alongX ? hl : T / 2, (h - y0) / 2, alongX ? T / 2 : hl);
  };
  side(-L, uc - r);
  side(uc + r, L);
  const [lx, lz] = toW(uc);
  staticBox(lx, (h + spring) / 2, lz, alongX ? r : T / 2, (h - spring) / 2, alongX ? T / 2 : r);
  // dressed voussoirs and jambs on both faces, a threshold stone underfoot
  const n = 9,
    rm = r + 0.24;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * (i + 0.5)) / n;
    const [vx, vz] = toW(uc + Math.cos(a) * rm);
    const key = i === (n - 1) / 2;
    S.add(
      new THREE.BoxGeometry(((Math.PI * rm) / n) * 0.93, key ? 0.62 : 0.48, T + 0.18),
      key ? 0x9a9284 : TRIM,
      { x: vx, y: spring + Math.sin(a) * (rm + (key ? 0.06 : 0)), z: vz },
      [0, rotY, a + Math.PI / 2],
    );
  }
  for (const s of [-1, 1]) {
    const [jx, jz] = toW(uc + s * (r + 0.2));
    S.add(new THREE.BoxGeometry(0.42, spring + 0.3, T + 0.16), TRIM, { x: jx, y: (spring - 0.3) / 2, z: jz }, [
      0,
      rotY,
      0,
    ]);
    S.add(new THREE.BoxGeometry(0.56, 0.22, T + 0.24), 0x8a8276, { x: jx, y: spring, z: jz }, [0, rotY, 0]);
  }
  S.add(new THREE.BoxGeometry(w + 0.2, 0.1, T + 0.3), 0x5e5850, { x: lx, y: -0.02, z: lz }, [0, rotY, 0]);
}

/** A room: floor, four walls (doorways where asked; `skip` leaves a side open), ceiling slab with ribs. */
export function room(
  R: { x0: number; x1: number; z0: number; z1: number; h: number },
  doors: { n?: number; s?: number; skipN?: boolean; skipS?: boolean },
) {
  const cx = (R.x0 + R.x1) / 2,
    cz = (R.z0 + R.z1) / 2,
    W = R.x1 - R.x0,
    D = R.z1 - R.z0;
  S.box(W + 0.02, 0.3, D + 0.02, FLOOR, cx, -0.15, cz);
  wall(false, R.x0 - T / 2, cz, D + 2 * T, R.h);
  wall(false, R.x1 + T / 2, cz, D + 2 * T, R.h);
  if (!doors.skipN) wall(true, cx, R.z0 - T / 2, W + 2 * T, R.h, doors.n);
  if (!doors.skipS) wall(true, cx, R.z1 + T / 2, W + 2 * T, R.h, doors.s);
  S.box(W + 2 * T, 0.6, D + 2 * T, 0x5a554d, cx, R.h + 0.3, cz);
  staticBox(cx, R.h + 0.3, cz, W / 2 + T, 0.3, D / 2 + T);
  // base course (broken by the doorways) and cornice around the walls
  for (const x of [R.x0 + 0.12, R.x1 - 0.12]) {
    S.box(0.24, 0.42, D, TRIM, x, 0.21, cz);
    S.box(0.34, 0.28, D, TRIM, x, R.h - 0.5, cz);
  }
  for (const [z, door, skip] of [
    [R.z0 + 0.12, doors.n, doors.skipN],
    [R.z1 - 0.12, doors.s, doors.skipS],
  ] as const) {
    if (skip) continue;
    S.box(W, 0.28, 0.34, TRIM, cx, R.h - 0.5, z);
    if (door === undefined) {
      S.box(W, 0.42, 0.24, TRIM, cx, 0.21, z);
      continue;
    }
    for (const [a, b] of [
      [R.x0, door - DOOR_W / 2 - 0.45],
      [door + DOOR_W / 2 + 0.45, R.x1],
    ])
      if (b - a > 0.1) S.box(b - a, 0.42, 0.24, TRIM, (a + b) / 2, 0.21, z);
  }
}

/** Barrel vault over a corridor running along Z (with transverse ribs), resting on its side walls. */
export function vaultedCorridor(
  R: { x0: number; x1: number; z0: number; z1: number; spring: number },
  inset = 0,
  wallRibs = true,
) {
  const cx = (R.x0 + R.x1) / 2,
    cz = (R.z0 + R.z1) / 2,
    D = R.z1 - R.z0,
    r = (R.x1 - R.x0) / 2;
  S.box(R.x1 - R.x0 + 0.02 + 2 * inset, 0.3, D + 0.02, FLOOR, cx, -0.15, cz);
  for (const x of [R.x0 - inset - T / 2, R.x1 + inset + T / 2]) wall(false, x, cz, D, R.spring + 0.4);
  const N = 7,
    dA = Math.PI / N;
  for (let i = 0; i < N; i++) {
    const a = Math.PI - (i + 0.5) * dA;
    const rc = r + 0.22,
      chord = 2 * (r + 0.45) * Math.sin(dA / 2) + 0.06;
    const x = cx + Math.cos(a) * rc,
      y = R.spring + Math.sin(a) * rc;
    S.add(new THREE.BoxGeometry(chord, 0.44, D), stone(), { x, y, z: cz }, [0, 0, a + Math.PI / 2]);
    staticBox(
      x,
      y,
      cz,
      chord / 2,
      0.22,
      D / 2,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a + Math.PI / 2)),
    );
  }
  // over the vault: a flat cap so no light leaks
  S.box(R.x1 - R.x0 + 2 * (T + inset), 0.4, D, 0x4a463f, cx, R.spring + r + 0.75, cz);
  for (let z = R.z1 - 1.5; z > R.z0 + 0.5; z -= 3) {
    for (let i = 0; i < N; i++) {
      const a = Math.PI - (i + 0.5) * dA,
        rc = r - 0.05;
      S.add(
        new THREE.BoxGeometry(2 * (r + 0.1) * Math.sin(dA / 2) + 0.04, 0.3, 0.42),
        TRIM,
        { x: cx + Math.cos(a) * rc, y: R.spring + Math.sin(a) * rc, z },
        [0, 0, a + Math.PI / 2],
      );
    }
    if (wallRibs) for (const x of [R.x0 + 0.12, R.x1 - 0.12]) S.box(0.3, R.spring, 0.5, TRIM, x, R.spring / 2, z);
  }
}

/** Pilasters along a wall face (x fixed, running along z), from the floor to the cornice. */
export function pilastersZ(x: number, nx: number, zs: number[], h: number) {
  for (const z of zs) {
    block(0.36, h, 0.9, x + nx * 0.18, h / 2, z, TRIM);
    S.box(0.5, 0.35, 1.05, 0x8a8276, x + nx * 0.25, 0.4, z);
  }
}

/** Webs in the upper corners of a room. */
export function cornerWebs(R: { x0: number; x1: number; z0: number; z1: number }, y: number) {
  for (const [x, z, ux, vz] of [
    [R.x0, R.z0, 1, 1],
    [R.x1, R.z0, -1, 1],
    [R.x0, R.z1, 1, -1],
    [R.x1, R.z1, -1, -1],
  ] as const) {
    if (rand() < 0.25) continue;
    const c = new THREE.Vector3(x + ux * 0.05, y, z + vz * 0.05);
    webs.corner(
      c,
      new THREE.Vector3(ux, -0.35, 0).normalize(),
      new THREE.Vector3(0, -0.35, vz).normalize(),
      rr(1.0, 1.8),
      rr(1.0, 1.8),
    );
    webs.corner(
      c,
      new THREE.Vector3(ux, 0, vz * 0.15).normalize(),
      new THREE.Vector3(0, -1, 0),
      rr(0.8, 1.4),
      rr(0.9, 1.5),
    );
  }
}
