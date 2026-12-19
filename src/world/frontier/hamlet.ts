import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { batch, hdr, stoneBatch } from '../../core/batch';
import { scene } from '../../core/engine';
import { staticCylinder } from '../../core/physics';
import { cullable } from '../../core/cull';
import { range, rng, pick } from '../../core/math';
import { addSmokeSource } from '../../game/smoke';
import { reserve } from '../nature';
import { lampPost, stall } from '../structures';
import { house, bench, fence, wheatField, cropRows, smokeSpots } from '../town';
import { HAMLET } from '../layout';
import { frontierSpots } from './spots';
import {
  WOOD,
  WOOD_D,
  WOOD_L,
  STONE,
  STONE_D,
  IRON,
  ROPE,
  local,
  faceTo,
  gy,
  minY,
  V,
  line,
  propBox,
  barrel,
  crate,
  sack,
  hayBale,
  roundBale,
  cart,
  woodpile,
} from './props';

const DEG = Math.PI / 180;
let sails: THREE.Group | null = null;

/** Hamlet yard position at an angle (degrees, 0 = +X / east, 90 = +Z / south) and radius. */
const at = (deg: number, r: number): [number, number] => [
  HAMLET.x + Math.cos(deg * DEG) * r,
  HAMLET.z + Math.sin(deg * DEG) * r,
];

/** A big tower windmill: stone plinth, whitewashed octagonal tower, gallery, thatch-red cap, lattice sails. */
function bigWindmill(x: number, z: number, rot: number) {
  const y0 = minY(x, z, 4) - 0.15;
  const P = local(x, z, rot);
  const PLASTER = 0xece2cc,
    ROOF = 0x8f3c2a;
  // plinth of fieldstone (masonry shader)
  stoneBatch.cyl(3.7, 4.1, 1.4, 10, STONE, x, y0 + 0.5, z);
  stoneBatch.cyl(3.85, 3.85, 0.25, 10, STONE_D, x, y0 + 1.25, z);
  // tapered tower
  const H = 10.5,
    rB = 3.45,
    rT = 2.5,
    base = y0 + 1.35;
  const rAt = (h: number) => rB + (rT - rB) * (h / H);
  batch.cyl(rT, rB, H, 8, PLASTER, x, base + H / 2, z);
  staticCylinder(x, base + H / 2 - 0.7, z, H / 2 + 0.7, rB);
  for (const h of [0.15, 3.6, 7.1]) batch.cyl(rAt(h) + 0.07, rAt(h) + 0.09, 0.28, 8, WOOD_D, x, base + h, z);
  // vertical corner timbers on the octagon
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ra = rB + 0.02,
      rb = rT + 0.02;
    line(
      V(x + Math.cos(a) * ra, base, z + Math.sin(a) * ra),
      V(x + Math.cos(a) * rb, base + H, z + Math.sin(a) * rb),
      0.08,
      WOOD_D,
      4,
    );
  }
  // gallery: a plank deck with railing at mid height
  const gH = base + 6.2,
    gR = 4.2;
  batch.cyl(gR, gR, 0.18, 16, WOOD, x, gH, z);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2,
      a2 = ((i + 1) / 16) * Math.PI * 2;
    const px = x + Math.cos(a) * (gR - 0.1),
      pz = z + Math.sin(a) * (gR - 0.1);
    batch.box(0.09, 0.95, 0.09, WOOD_D, px, gH + 0.55, pz);
    line(
      V(px, gH + 1.0, pz),
      V(x + Math.cos(a2) * (gR - 0.1), gH + 1.0, z + Math.sin(a2) * (gR - 0.1)),
      0.04,
      WOOD_D,
      4,
    );
    line(
      V(px, gH + 0.55, pz),
      V(x + Math.cos(a2) * (gR - 0.1), gH + 0.55, z + Math.sin(a2) * (gR - 0.1)),
      0.03,
      WOOD_L,
      4,
    );
    // brackets under the deck
    if (i % 2 === 0) {
      const rr = rAt(gH - base - 0.9);
      line(
        V(x + Math.cos(a) * rr, gH - 1.1, z + Math.sin(a) * rr),
        V(x + Math.cos(a) * (gR - 0.4), gH - 0.1, z + Math.sin(a) * (gR - 0.4)),
        0.05,
        WOOD_D,
        4,
      );
    }
  }
  // cap: eave ring, conical roof, finial
  const top = base + H;
  batch.cyl(rT + 0.45, rT + 0.3, 0.35, 8, WOOD_D, x, top + 0.1, z);
  batch.cone(rT + 0.75, 3.4, 8, ROOF, x, top + 1.95, z);
  batch.cyl(0.08, 0.08, 1.0, 6, WOOD_D, x, top + 3.9, z);
  batch.add(new THREE.SphereGeometry(0.16, 8, 6), 0xd4af37, { x, y: top + 4.45, z });
  // cap housing the axle, poking out toward the sails
  const [hx, hz] = P(0, 2.3);
  batch.add(new THREE.BoxGeometry(1.2, 1.2, 2.6), ROOF, { x: hx, y: top + 0.65, z: hz }, [0, rot, 0]);
  batch.roof(2.6, 1.5, 0.6, 0x7a3322, hx, top + 1.25, hz, rot + Math.PI / 2);
  // tail pole that turns the cap, braced to the ground behind
  const [t0x, t0z] = P(0, -rT + 0.2),
    [t1x, t1z] = P(0, -rT - 5.5);
  line(V(t0x, top + 0.3, t0z), V(t1x, gy(t1x, t1z) + 0.2, t1z), 0.14, WOOD_D, 6);
  for (const sx of [-1, 1]) {
    const [bx, bz] = P(sx * 1.6, -rT - 0.4);
    line(V(bx, top - 0.6, bz), V(t1x, gy(t1x, t1z) + 1.4, t1z), 0.06, WOOD_D, 4);
  }
  batch.add(
    new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8).rotateZ(Math.PI / 2),
    WOOD,
    { x: t1x, y: gy(t1x, t1z) + 0.3, z: t1z },
    [0, rot, 0],
  ); // winch
  // door with an arched frame and a lantern
  const [dx, dz] = P(0, rB - 0.08);
  batch.box(1.5, 2.3, 0.2, STONE, dx, base + 1.1, dz, rot);
  batch.box(1.1, 1.95, 0.24, 0x5c3a22, dx, base + 0.95, dz, rot);
  const [sx_, sz_] = P(0, rB + 0.45);
  stoneBatch.box(1.8, 0.35, 0.9, STONE, sx_, base - 0.17, sz_, rot);
  const [lx, lz] = P(0.95, rB + 0.12);
  batch.box(0.24, 0.32, 0.24, hdr(0xffc46b, 3), lx, base + 2.1, lz, rot, true);
  // windows (lit) with shutters, up the tower on different sides
  const win = hdr(0xffb653, 2.2);
  for (const [ang, h] of [
    [0.5, 3.0],
    [-2.1, 4.6],
    [2.6, 8.4],
    [0, 8.6],
  ]) {
    const r = rAt(h) - 0.05;
    const wr = rot + ang;
    const wx = x + Math.sin(wr) * r,
      wz = z + Math.cos(wr) * r;
    batch.box(0.75, 0.95, 0.12, WOOD_D, wx, base + h, wz, wr);
    batch.box(0.55, 0.75, 0.14, win, wx, base + h, wz, wr, true);
    const Q = local(wx, wz, wr);
    for (const s of [-1, 1]) {
      const [px, pz] = Q(s * 0.55, 0.06);
      batch.box(0.3, 0.85, 0.05, 0x3f6f5a, px, base + h, pz, wr + s * 0.35);
    }
  }
  // sacks of flour by the door
  for (const s of [-1, 1]) {
    const [px, pz] = P(s * 1.5, rB + 0.6);
    sack(px, pz, rng() * 6, 1.1);
  }

  // --- sails: one lattice mesh + one cloth mesh on a turning hub ---
  const wood: THREE.BufferGeometry[] = [],
    cloth: THREE.BufferGeometry[] = [];
  const put = (arr: THREE.BufferGeometry[], g: THREE.BufferGeometry, px: number, py: number, pz: number, rz = 0) => {
    g.rotateZ(rz).translate(px, py, pz);
    arr.push(g.index ? g.toNonIndexed() : g);
  };
  put(wood, new THREE.CylinderGeometry(0.5, 0.5, 0.6, 10).rotateX(Math.PI / 2), 0, 0, 0);
  put(wood, new THREE.CylinderGeometry(0.22, 0.22, 0.4, 8).rotateX(Math.PI / 2), 0, 0, 0.45);
  const L = 8.2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const c = Math.cos(a),
      s = Math.sin(a);
    const R = (lx: number, ly: number): [number, number] => [lx * c - ly * s, lx * s + ly * c];
    // stock (main beam), two lattice rails and the bars between them
    let [px, py] = R(0, L / 2 + 0.3);
    put(wood, new THREE.BoxGeometry(0.24, L, 0.2), px, py, 0.1, a);
    [px, py] = R(1.55, L / 2 + 1.1);
    put(wood, new THREE.BoxGeometry(0.08, L - 1.6, 0.08), px, py, 0.16, a);
    for (let k = 0; k < 10; k++) {
      const ly = 1.9 + k * ((L - 1.9) / 9);
      [px, py] = R(0.78, ly);
      put(wood, new THREE.BoxGeometry(1.7, 0.07, 0.07), px, py, 0.16, a);
    }
    // cloth: two sails fully spread, two reefed half way
    const full = i % 2 === 0;
    const ch = full ? L - 2.1 : (L - 2.1) * 0.55;
    [px, py] = R(0.8, 1.95 + ch / 2);
    put(cloth, new THREE.PlaneGeometry(1.45, ch), px, py, 0.08, a);
    if (!full) {
      [px, py] = R(0.8, 1.95 + ch + 0.08);
      put(cloth, new THREE.CylinderGeometry(0.09, 0.09, 1.45, 6).rotateZ(Math.PI / 2), px, py, 0.1, a);
    }
  }
  const hub = new THREE.Group();
  const [ax, az] = P(0, 3.75);
  hub.position.set(ax, top + 0.65, az);
  hub.rotation.y = rot;
  const spin = new THREE.Group();
  hub.add(spin);
  const wm = new THREE.Mesh(
    mergeGeometries(wood),
    new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.85, flatShading: true }),
  );
  const cm = new THREE.Mesh(
    mergeGeometries(cloth),
    new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.95, side: THREE.DoubleSide }),
  );
  wm.castShadow = cm.castShadow = true;
  spin.add(wm, cm);
  scene.add(hub);
  cullable(hub, 260);
  sails = spin;
  reserve(x, z, 6.5);
}

function well(x: number, z: number, rot: number) {
  const y = gy(x, z);
  stoneBatch.cyl(1.15, 1.25, 0.95, 14, STONE, x, y + 0.45, z);
  batch.add(new THREE.TorusGeometry(1.15, 0.12, 5, 14).rotateX(Math.PI / 2), 0x9a9184, { x, y: y + 0.95, z });
  batch.cyl(0.95, 0.95, 0.04, 14, 0x1e3440, x, y + 0.7, z);
  staticCylinder(x, y + 0.5, z, 0.5, 1.28);
  const P = local(x, z, rot);
  for (const s of [-1, 1]) {
    const [px, pz] = P(s * 1.05, 0);
    batch.box(0.18, 2.5, 0.18, WOOD, px, y + 1.75, pz, rot);
  }
  const [rx, rz] = P(0, 0);
  batch.roof(2.9, 2.0, 0.9, 0x8f3c2a, rx, y + 2.95, rz, rot);
  batch.add(new THREE.CylinderGeometry(0.12, 0.12, 2.0, 8).rotateZ(Math.PI / 2), WOOD_D, { x: rx, y: y + 2.2, z: rz }, [
    0,
    rot,
    0,
  ]);
  batch.add(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 8).rotateZ(Math.PI / 2), ROPE, { x: rx, y: y + 2.2, z: rz }, [
    0,
    rot,
    0,
  ]);
  line(V(rx, y + 2.15, rz), V(rx, y + 1.5, rz), 0.015, ROPE, 3);
  batch.cyl(0.18, 0.15, 0.3, 8, 0x6e4a2e, rx, y + 1.35, rz);
  // crank handle
  const [cx, cz] = P(1.25, 0);
  batch.box(0.06, 0.4, 0.06, IRON, cx, y + 2.05, cz, rot);
  // a bucket and a water trough beside it
  const [bx, bz] = P(-1.3, 0.9);
  batch.cyl(0.2, 0.16, 0.32, 8, 0x6e4a2e, bx, y + 0.16, bz);
  batch.cyl(0.21, 0.21, 0.04, 8, IRON, bx, y + 0.22, bz);
  const [tx, tz] = P(0, 2.0);
  batch.box(2.0, 0.55, 0.7, WOOD, tx, y + 0.28, tz, rot);
  batch.box(1.8, 0.05, 0.5, 0x2a4f58, tx, y + 0.5, tz, rot);
  propBox(tx, y + 0.3, tz, 1.0, 0.3, 0.35, rot);
  reserve(x, z + 0.5, 2.5);
}

function noticeBoard(x: number, z: number, rot: number) {
  const y = gy(x, z);
  const P = local(x, z, rot);
  for (const s of [-1, 1]) {
    const [px, pz] = P(s * 1.0, 0);
    batch.box(0.16, 2.7, 0.16, WOOD_D, px, y + 1.35, pz, rot);
  }
  batch.box(2.0, 1.3, 0.1, WOOD, x, y + 1.65, z, rot);
  batch.box(2.15, 0.1, 0.14, WOOD_D, x, y + 2.33, z, rot);
  batch.box(2.15, 0.1, 0.14, WOOD_D, x, y + 0.98, z, rot);
  batch.roof(2.5, 0.8, 0.45, 0x6e4a3a, x, y + 2.7, z, rot);
  const papers = [0xf1e6c8, 0xe8dab4, 0xf6efdc];
  for (const [lx, ly, a] of [
    [-0.6, 1.85, 0.06],
    [-0.05, 1.75, -0.04],
    [0.55, 1.9, 0.1],
    [0.3, 1.42, -0.08],
    [-0.45, 1.38, 0.03],
  ]) {
    const [px, pz] = P(lx, 0.06);
    batch.add(new THREE.BoxGeometry(0.38, 0.48, 0.02), pick(papers), { x: px, y: y + ly, z: pz }, [0, rot, a]);
    const [nx, nz] = P(lx, 0.075);
    batch.box(0.04, 0.04, 0.02, 0x8a2a20, nx, y + ly + 0.19, nz, rot);
  }
  propBox(x, y + 1.3, z, 1.1, 1.3, 0.15, rot);
  reserve(x, z, 1.5);
}

/** Flat flagstones laid on the ground. */
function flagstone(x: number, z: number, r: number) {
  batch.add(
    new THREE.CylinderGeometry(r, r * 1.04, 0.12, 7),
    pick([0x9a9184, 0x8d867b, 0xa39a8c, 0x948c7e]),
    { x, y: gy(x, z) + 0.025, z },
    [0, rng() * 6, 0],
    { x: 1, y: 1, z: range(0.7, 1) },
  );
}

function chickenCoop(x: number, z: number, rot: number) {
  const y = gy(x, z);
  const P = local(x, z, rot);
  for (const [lx, lz] of [
    [-0.8, -0.6],
    [0.8, -0.6],
    [-0.8, 0.6],
    [0.8, 0.6],
  ]) {
    const [px, pz] = P(lx, lz);
    batch.box(0.1, 0.7, 0.1, WOOD_D, px, y + 0.35, pz, rot);
  }
  batch.box(1.8, 0.9, 1.4, 0x9a7048, x, y + 1.1, z, rot);
  batch.roof(2.1, 1.7, 0.6, 0x6e4a3a, x, y + 1.55, z, rot + Math.PI / 2);
  const [dx, dz] = P(0, 0.71);
  batch.box(0.35, 0.4, 0.04, 0x2a1e16, dx, y + 1.0, dz, rot);
  // ramp
  const [rx, rz] = P(0, 1.15);
  batch.add(new THREE.BoxGeometry(0.35, 0.05, 1.1), WOOD_L, { x: rx, y: y + 0.4, z: rz }, [0.75, rot, 0]);
  // a few chickens pecking about
  for (let i = 0; i < 4; i++) {
    const [cx, cz] = P(range(-2, 2), range(1.6, 3.2));
    const cy = gy(cx, cz);
    const ry = rng() * 6;
    const col = pick([0xf4efe6, 0xc8783a, 0xf4efe6]);
    batch.add(new THREE.IcosahedronGeometry(0.16, 0), col, { x: cx, y: cy + 0.22, z: cz }, [0, ry, 0], {
      x: 0.8,
      y: 0.85,
      z: 1.2,
    });
    const Q = local(cx, cz, ry);
    const [hx, hz] = Q(0, 0.16);
    batch.add(new THREE.IcosahedronGeometry(0.08, 0), col, { x: hx, y: cy + 0.38, z: hz });
    const [kx, kz] = Q(0, 0.24);
    batch.cone(0.03, 0.07, 4, 0xe0a030, kx, cy + 0.37, kz);
    batch.box(0.04, 0.06, 0.05, 0xd03a2a, hx, cy + 0.47, hz, ry);
    for (const s of [-0.05, 0.05]) {
      const [lx, lz] = Q(s, 0);
      batch.box(0.02, 0.12, 0.02, 0xe0a030, lx, cy + 0.06, lz);
    }
  }
  propBox(x, y + 0.8, z, 0.95, 0.8, 0.75, rot);
  reserve(x, z, 2);
}

export function buildHamlet() {
  const { x: cx, z: cz } = HAMLET;
  const yard = (x: number, z: number) => faceTo(x, z, cx, cz);
  const before = smokeSpots.length;

  // --- six houses ring the yard, doors facing in; gaps left for the roads (N -95°, E 6°, W 167°) ---
  const houses: [number, number, number, number, 1 | 2, boolean][] = [
    [-45, 16, 6.0, 5.0, 2, true],
    [36, 16.5, 5.4, 4.8, 1, false],
    [72, 17.5, 6.6, 5.4, 2, false], // the big farmhouse
    [108, 16.5, 5.2, 4.6, 1, false],
    [141, 16.5, 5.8, 5.0, 2, true],
    [-140, 16, 5.6, 4.8, 1, false],
  ];
  for (const [deg, r, w, d, floors, sign] of houses) {
    const [x, z] = at(deg, r);
    house(x, z, yard(x, z) + range(-0.05, 0.05), w, d, floors, sign);
  }
  for (const s of smokeSpots.slice(before)) addSmokeSource(s, s.y < 6);

  // --- the shrine circle (left open) ringed by worn flagstones, and paths out to the roads ---
  for (let r = 5.4; r < 7.2; r += 0.85) {
    const n = Math.floor((Math.PI * 2 * r) / 0.95);
    for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.3) / n) * Math.PI * 2;
      flagstone(cx + Math.cos(a) * r, cz + Math.sin(a) * r, range(0.34, 0.44));
    }
  }
  const paths: [number, number, number, number][] = [
    [4, 166, cx, cz],
    [-12, 192, cx, cz],
    [24, 190, cx, cz],
  ];
  for (const [ax, az, bx, bz] of paths) {
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 0.6; d < len - 7.6; d += 0.9) {
      const t = d / len,
        px = ax + (bx - ax) * t,
        pz = az + (bz - az) * t;
      const nx = -(bz - az) / len,
        nz = (bx - ax) / len;
      for (const o of [-0.85, 0, 0.85])
        if (rng() < 0.8)
          flagstone(px + nx * (o + range(-0.15, 0.15)), pz + nz * (o + range(-0.15, 0.15)), range(0.3, 0.42));
    }
  }

  // --- well, market stall and the merchant's spot, notice board ---
  const [wx, wz] = at(-163, 9.8);
  well(wx, wz, yard(wx, wz));
  const [sx, sz] = at(28, 10.5);
  const srot = yard(sx, sz);
  stall(sx, sz, srot, 0x5f8a3a);
  reserve(sx, sz, 2.4);
  const SP = local(sx, sz, srot);
  const [mx, mz] = SP(0, -1.55);
  frontierSpots.merchant.set(mx, gy(mx, mz), mz);
  frontierSpots.merchantYaw = srot;
  // stock around the stall
  let [px, pz] = SP(2.1, -0.2);
  crate(px, pz, srot + 0.2, 0.7);
  [px, pz] = SP(2.15, 0.65);
  barrel(px, pz, 0.9);
  [px, pz] = SP(-2.1, 0.0);
  const top = crate(px, pz, srot - 0.15, 0.75);
  for (let i = 0; i < 6; i++)
    batch.add(new THREE.IcosahedronGeometry(0.13, 0), 0xd9534f, {
      x: px + range(-0.22, 0.22),
      y: top + 0.08,
      z: pz + range(-0.22, 0.22),
    });
  [px, pz] = SP(-2.0, -1.0);
  sack(px, pz, 0.3);
  [px, pz] = SP(-1.4, -1.5);
  sack(px, pz, 1.1, 0.9);
  [px, pz] = SP(1.2, -1.5);
  crate(px, pz, srot, 0.6);
  // a hanging scale under the awning
  [px, pz] = SP(0.9, 0.55);
  line(V(px, gy(sx, sz) + 2.35, pz), V(px, gy(sx, sz) + 1.9, pz), 0.012, ROPE, 3);
  batch.cyl(0.16, 0.12, 0.05, 8, 0xb08a3a, px, gy(sx, sz) + 1.88, pz);

  const [nbx, nbz] = at(-72, 12.5);
  noticeBoard(nbx, nbz, faceTo(nbx, nbz, 5, nbz));

  // --- lamps (two lit) and benches by the shrine ---
  for (const [deg, lit] of [
    [-112, false],
    [-78, true],
    [62, false],
    [176, true],
    [-8, false],
  ] as [number, boolean][]) {
    const [lx, lz] = at(deg, 13.2);
    lampPost(lx, lz, lit);
    reserve(lx, lz, 0.6);
  }
  for (const deg of [110, -20]) {
    const [bx, bz] = at(deg, 8.4);
    bench(bx, bz, yard(bx, bz) + Math.PI);
    reserve(bx, bz, 1.2);
  }

  // --- farm clutter in the yard ---
  let [kx, kz] = at(-25, 12.8);
  cart(kx, kz, yard(kx, kz) + 1.7, 'produce');
  reserve(kx, kz, 2.5);
  [kx, kz] = at(140, 11.2);
  cart(kx, kz, yard(kx, kz) - 1.9, 'hay');
  reserve(kx, kz, 2.5);
  for (const [deg, r, rot] of [
    [-122, 12.2, 0.4],
    [-130, 12.6, 0.62],
  ] as [number, number, number][]) {
    const [hx, hz] = at(deg, r);
    hayBale(hx, hz, rot);
    reserve(hx, hz, 0.9);
  }
  // stacked bales against the big farmhouse's side, round bales by the fields
  {
    const [hx, hz] = at(55, 21.5);
    const ry = yard(hx, hz) + Math.PI / 2;
    const P = local(hx, hz, ry);
    for (const [lx, lz, l] of [
      [-0.66, 0, 0],
      [0.66, 0, 0],
      [0, 0, 1],
      [-0.66, 0.85, 0],
      [0.66, 0.85, 0],
    ]) {
      const [bx, bz] = P(lx, lz);
      hayBale(bx, bz, ry, gy(bx, bz) - 0.03 + l * 0.76, l === 0);
    }
    reserve(hx, hz, 2);
  }
  for (const [bx, bz] of [
    [-5, 213],
    [-7.5, 211],
    [-4, 216.5],
  ]) {
    roundBale(bx, bz, rng() * 3);
    reserve(bx, bz, 1);
  }
  // barrels, crates, woodpiles beside houses
  for (const [deg, r] of [
    [-55, 13.8],
    [-30, 18.5],
    [126, 15.2],
    [-150, 12.3],
    [86, 14.0],
  ]) {
    const [bx, bz] = at(deg, r);
    barrel(bx, bz);
    const [b2x, b2z] = at(deg + 2.6, r + 0.4);
    if (rng() < 0.7) crate(b2x, b2z, rng() * 3, 0.7);
    reserve(bx, bz, 1);
  }
  for (const deg of [-57, 18, 124]) {
    const [wpx, wpz] = at(deg, 19.8);
    woodpile(wpx, wpz, yard(wpx, wpz) + Math.PI / 2, 5);
    reserve(wpx, wpz, 1.2);
  }
  const [cpx, cpz] = at(-172, 21.5);
  chickenCoop(cpx, cpz, yard(cpx, cpz));

  // --- the windmill on the rise north-west of the yard ---
  const [mwx, mwz] = at(-150, 29);
  bigWindmill(mwx, mwz, faceTo(mwx, mwz, cx - 2, cz - 14));

  // --- fields on the outskirts: wheat, fenced vegetable plots ---
  wheatField(cx + 2, cz + 33, 16, 9, 0.05);
  wheatField(cx - 22, cz + 24, 10, 12, 0.5);
  wheatField(cx + 30, cz + 24, 12, 9, -0.35);
  const plot = (px: number, pz: number, w: number, d: number, gate: 'n' | 's', crops: [number, number][]) => {
    const x0 = px - w / 2,
      x1 = px + w / 2,
      z0 = pz - d / 2,
      z1 = pz + d / 2;
    const gz = gate === 'n' ? z0 : z1,
      oz = gate === 'n' ? z1 : z0;
    fence(
      [
        [px - 1.4, gz],
        [x0, gz],
        [x0, oz],
        [x1, oz],
        [x1, gz],
        [px + 1.4, gz],
      ],
      false,
    );
    crops.forEach(([color, size], i) =>
      cropRows(px - w / 4 + (i * w) / 2, pz, Math.floor(d / 1.1) - 1, w / 2 - 1.2, color, size),
    );
    // scarecrow
    const sy = gy(px, pz + 0.4);
    batch.box(0.1, 2.2, 0.1, WOOD_D, px, sy + 1.1, pz + 0.4);
    batch.box(1.4, 0.08, 0.08, WOOD_D, px, sy + 1.7, pz + 0.4);
    batch.box(0.5, 0.7, 0.3, 0x6a5a8a, px, sy + 1.55, pz + 0.4);
    batch.add(new THREE.IcosahedronGeometry(0.22, 1), 0xd8c088, { x: px, y: sy + 2.15, z: pz + 0.4 });
    batch.cone(0.42, 0.4, 8, 0xb89a48, px, sy + 2.42, pz + 0.4);
    batch.cyl(0.42, 0.42, 0.04, 8, 0xb89a48, px, sy + 2.24, pz + 0.4);
    reserve(px, pz, Math.max(w, d) * 0.6);
  };
  plot(cx + 22, cz - 21, 12, 7, 's', [
    [0x3f8f3a, 0.28],
    [0xe07a2a, 0.36],
  ]);
  plot(cx + 26, cz + 13, 11, 7, 'n', [
    [0x5a9a3a, 0.3],
    [0x8a3a5a, 0.24],
  ]);
  // villagers wander between these points in the yard
  frontierSpots.villagers.push(
    ...(
      [
        [-40, 9],
        [-110, 8.5],
        [55, 8.5],
        [100, 9],
        [135, 9.5],
        [180, 7.2],
        [-5, 9],
        [-80, 9.5],
      ] as [number, number][]
    ).map(([deg, r]) => {
      const [x, z] = at(deg, r);
      return new THREE.Vector3(x, gy(x, z), z);
    }),
  );
  frontierSpots.hamletShrine.set(cx, gy(cx, cz), cz);
}

export function updateHamlet(dt: number) {
  if (sails) sails.rotation.z -= dt * 0.42;
}
