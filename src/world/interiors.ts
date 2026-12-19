import * as THREE from 'three';
import { batch, hdr } from '../core/batch';
import { scene } from '../core/engine';
import { staticBox, staticCylinder } from '../core/physics';
import { damp } from '../core/math';
import { flame } from './structures';
import { chest, rewards } from '../game/interact';
import { sfx } from '../core/audio';
import { mergeByMaterial } from '../actors/merge';

/**
 * Houses you can walk into. Walls are separate slabs with a door gap; the roof, gables and ceiling
 * beams live in their own group so they can fade away while the player is inside (they keep casting
 * shadows, so the room stays dim and lit by its hearth).
 */

const TIMBER = 0x4a3426,
  TIMBER_D = 0x35251a,
  STONE = 0x8d867b,
  PLANK = [0x8a6242, 0x7d5839, 0x936a48, 0x815c3d];
const WALL_H = 3.4,
  WALL_T = 0.3;

export interface Interior {
  name: string;
  x: number;
  z: number;
  rot: number;
  hw: number;
  hd: number;
  roof: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  fade: number;
  /** world-space spots for NPCs: [x, z, yaw] */
  spots: Record<string, [number, number, number]>;
}

export const interiors: Interior[] = [];
/** true while the player stands inside any interior (the camera tightens up) */
export const indoor = { on: false, k: 0 };

function frame(x: number, z: number, rot: number) {
  const c = Math.cos(rot),
    s = Math.sin(rot);
  const P = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
  const box = (
    w: number,
    h: number,
    d: number,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
    glow = false,
    ry = 0,
  ) => {
    const [px, pz] = P(lx, lz);
    batch.box(w, h, d, color, px, y, pz, rot + ry, glow);
  };
  const solid = (
    w: number,
    h: number,
    d: number,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
  ) => {
    box(w, h, d, color, lx, y, lz);
    const [px, pz] = P(lx, lz);
    staticBox(px, y, pz, w / 2, h / 2, d / 2, q);
  };
  const add = (
    geo: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
    rot3: [number, number, number] = [0, 0, 0],
    glow = false,
  ) => {
    const [px, pz] = P(lx, lz);
    batch.add(geo, color, { x: px, y, z: pz }, [rot3[0], rot + rot3[1], rot3[2]], undefined, glow);
  };
  const cyl = (
    rt: number,
    rb: number,
    h: number,
    seg: number,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
    glow = false,
  ) => add(new THREE.CylinderGeometry(rt, rb, h, seg), color, lx, y, lz, [0, 0, 0], glow);
  const world = (lx: number, y: number, lz: number) => {
    const [px, pz] = P(lx, lz);
    return new THREE.Vector3(px, y, pz);
  };
  return { P, q, box, solid, add, cyl, world };
}

/** Shell: plank floor, timber-framed walls with a door gap at +Z, windows, wainscot, and a fading roof. */
function shell(
  name: string,
  x: number,
  z: number,
  rot: number,
  w: number,
  d: number,
  plaster: number,
  roofColor: number,
) {
  const F = frame(x, z, rot);
  const { box, solid, add } = F;
  const hw = w / 2,
    hd = d / 2,
    door = 1.8;

  // floor: plank strips over a stone footing
  box(w + 0.4, 0.12, d + 0.4, STONE, 0, 0.0, 0);
  const strips = Math.round(w / 0.55);
  staticBox(x, 0.06, z, hw + 0.2, 0.06, hd + 0.2, F.q);
  for (let i = 0; i < strips; i++)
    box(w / strips - 0.025, 0.06, d - 0.1, PLANK[i % PLANK.length], -hw + (i + 0.5) * (w / strips), 0.09, 0);

  // walls (each its own collider so the inside is walkable)
  solid(w + WALL_T, WALL_H, WALL_T, plaster, 0, WALL_H / 2, -hd);
  solid(WALL_T, WALL_H, d, plaster, -hw, WALL_H / 2, 0);
  solid(WALL_T, WALL_H, d, plaster, hw, WALL_H / 2, 0);
  const seg = (w - door) / 2;
  for (const sx of [-1, 1]) solid(seg, WALL_H, WALL_T, plaster, sx * (door / 2 + seg / 2), WALL_H / 2, hd);
  box(door, WALL_H - 2.55, WALL_T, plaster, 0, 2.55 + (WALL_H - 2.55) / 2, hd);

  // outside: stone plinth, timber corner posts and beams
  for (const [lx, lz, bw, bd] of [
    [0, -hd, w + 0.5, 0.45],
    [-hw, 0, 0.45, d + 0.5],
    [hw, 0, 0.45, d + 0.5],
  ] as const)
    box(bw, 0.55, bd, STONE, lx, 0.27, lz);
  for (const sx of [-1, 1]) box(seg + 0.1, 0.55, 0.45, STONE, sx * (door / 2 + seg / 2), 0.27, hd);
  for (const [lx, lz] of [
    [-hw, -hd],
    [hw, -hd],
    [-hw, hd],
    [hw, hd],
  ])
    box(0.26, WALL_H + 0.1, 0.26, TIMBER, lx, WALL_H / 2, lz);
  for (const lz of [-hd, hd]) box(w + 0.2, 0.18, WALL_T + 0.08, TIMBER, 0, WALL_H - 0.05, lz);
  for (const lx of [-hw, hw]) box(WALL_T + 0.08, 0.18, d + 0.2, TIMBER, lx, WALL_H - 0.05, 0);
  // door frame and an open door leaf swung inward
  for (const sx of [-1, 1]) box(0.16, 2.6, WALL_T + 0.1, TIMBER, sx * (door / 2 + 0.02), 1.3, hd);
  box(door + 0.3, 0.2, WALL_T + 0.12, TIMBER, 0, 2.6, hd);
  box(0.08, 2.4, door - 0.2, TIMBER_D, -door / 2 + 0.1, 1.25, hd - (door - 0.2) / 2 - 0.15);
  add(new THREE.SphereGeometry(0.05, 6, 4), 0xc9a24a, -door / 2 + 0.18, 1.2, hd - door + 0.35);
  box(1.6, 0.12, 0.8, STONE, 0, 0.06, hd + 0.5); // doorstep

  // windows: deep frames, glowing panes, shutters outside
  const win = (lx: number, lz: number, alongX: boolean) => {
    const ry = alongX ? 0 : Math.PI / 2;
    box(1.0, 1.1, WALL_T + 0.06, hdr(0xffc070, 1.3), lx, 1.75, lz, true, ry);
    box(1.2, 0.12, WALL_T + 0.2, TIMBER, lx, 1.15, lz, false, ry);
    box(1.2, 0.12, WALL_T + 0.14, TIMBER, lx, 2.35, lz, false, ry);
    box(0.08, 1.1, WALL_T + 0.1, TIMBER, lx, 1.75, lz, false, ry);
    box(1.0, 0.07, WALL_T + 0.1, TIMBER, lx, 1.75, lz, false, ry);
  };
  win(-hw * 0.5, -hd, true);
  win(hw * 0.5, -hd, true);
  win(-hw, hd * 0.35, false);
  win(hw, hd * 0.35, false);
  win(-(door / 2 + seg / 2), hd, true);
  win(door / 2 + seg / 2, hd, true);

  // inside: dark wood wainscot and a skirting beam along the walls
  const inset = WALL_T / 2 + 0.03;
  box(w - 0.4, 1.0, 0.05, TIMBER_D, 0, 0.6, -hd + inset);
  box(0.05, 1.0, d - 0.4, TIMBER_D, -hw + inset, 0.6, 0);
  box(0.05, 1.0, d - 0.4, TIMBER_D, hw - inset, 0.6, 0);
  for (const sx of [-1, 1]) box(seg - 0.2, 1.0, 0.05, TIMBER_D, sx * (door / 2 + seg / 2), 0.6, hd - inset);

  // --- roof group: pitched roof, gables, ceiling beams, chimney (fades when inside) ---
  const roof = new THREE.Group();
  roof.position.set(x, 0, z);
  roof.rotation.y = rot;
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, flatShading: true, roughness: 0.85 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: plaster, roughness: 0.95 });
  const timberMat = new THREE.MeshStandardMaterial({ color: TIMBER, roughness: 0.9 });
  const mats = [roofMat, plasterMat, timberMat];
  const rise = 2.3,
    run = hw + 0.55;
  const slope = Math.hypot(run, rise),
    ang = Math.atan2(rise, run);
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(slope + 0.1, 0.22, d + 1.0), roofMat);
    m.position.set((sx * run) / 2, WALL_H + rise / 2 + 0.05, 0);
    m.rotation.z = -sx * ang;
    roof.add(m);
    // tile courses
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, d + 1.0), timberMat);
      r.position.set(sx * run * (1 - t), WALL_H + 0.17 + rise * t, 0);
      roof.add(r);
    }
  }
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, d + 1.1), timberMat);
  ridge.position.set(0, WALL_H + rise + 0.12, 0);
  roof.add(ridge);
  const gableShape = new THREE.Shape([
    new THREE.Vector2(-hw - 0.15, 0),
    new THREE.Vector2(hw + 0.15, 0),
    new THREE.Vector2(0, rise),
  ]);
  for (const lz of [-hd, hd]) {
    const g = new THREE.Mesh(
      new THREE.ExtrudeGeometry(gableShape, { depth: WALL_T, bevelEnabled: false }).translate(0, 0, -WALL_T / 2),
      plasterMat,
    );
    g.position.set(0, WALL_H, lz);
    roof.add(g);
    const king = new THREE.Mesh(new THREE.BoxGeometry(0.14, rise, WALL_T + 0.06), timberMat);
    king.position.set(0, WALL_H + rise / 2, lz);
    roof.add(king);
  }
  // ceiling beams and a chimney
  for (let i = -2; i <= 2; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, 0.2), timberMat);
    b.position.set(0, WALL_H - 0.2, (i / 2.5) * hd);
    roof.add(b);
  }
  const chim = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 2.2, 0.9),
    new THREE.MeshStandardMaterial({ color: STONE, flatShading: true }),
  );
  chim.position.set(-hw + 0.6, WALL_H + rise - 0.2, -hd * 0.1);
  roof.add(chim);
  mats.push(chim.material as THREE.MeshStandardMaterial);
  roof.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  mergeByMaterial(roof); // one draw call per material (they fade as one when you step inside)
  scene.add(roof);

  const it: Interior = { name, x, z, rot, hw, hd, roof, mats, fade: 0, spots: {} };
  interiors.push(it);
  return { F, it, chimneyTop: F.world(-hw + 0.6, WALL_H + rise + 1.0, -hd * 0.1) };
}

/** Stone hearth against the left wall with a real fire. */
function hearth(F: ReturnType<typeof frame>, lx: number, lz: number, light = true) {
  const { box, add, world } = F;
  box(0.9, 2.0, 2.2, STONE, lx, 1.0, lz);
  box(0.6, 0.9, 1.2, 0x1c1410, lx + 0.18, 0.55, lz);
  box(1.05, 0.16, 2.5, TIMBER, lx + 0.05, 2.05, lz);
  box(1.3, 0.12, 2.0, STONE, lx + 0.35, 0.06, lz);
  for (let i = 0; i < 3; i++)
    add(
      new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6).rotateX(Math.PI / 2),
      0x5a3a22,
      lx + 0.25,
      0.18 + (i === 2 ? 0.1 : 0),
      lz - 0.15 + i * 0.15,
      [0, 0.3 * i, 0],
    );
  const p = world(lx + 0.3, 0.15, lz);
  flame(p.x, p.y, p.z, light, 1.3);
  // pots and a kettle on the mantel
  add(new THREE.SphereGeometry(0.14, 8, 6), 0x3a3a40, lx + 0.1, 2.25, lz - 0.6);
  add(new THREE.CylinderGeometry(0.08, 0.1, 0.25, 8), 0xb08a5a, lx + 0.1, 2.25, lz + 0.5);
  add(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 8), 0x6a8a5a, lx + 0.1, 2.22, lz + 0.75);
}

function roundTable(F: ReturnType<typeof frame>, lx: number, lz: number, candle = true) {
  const { cyl, add, world } = F;
  cyl(0.62, 0.62, 0.08, 16, 0x8a5e3a, lx, 0.8, lz);
  cyl(0.08, 0.12, 0.75, 8, TIMBER, lx, 0.4, lz);
  cyl(0.35, 0.4, 0.06, 10, TIMBER, lx, 0.05, lz);
  const [px, pz] = F.P(lx, lz);
  staticCylinder(px, 0.45, pz, 0.45, 0.62);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const sx = lx + Math.cos(a) * 0.95,
      sz = lz + Math.sin(a) * 0.95;
    cyl(0.22, 0.2, 0.06, 10, 0x7d5839, sx, 0.48, sz);
    for (let k = 0; k < 3; k++) {
      const b = (k / 3) * Math.PI * 2;
      add(
        new THREE.CylinderGeometry(0.025, 0.03, 0.46, 5),
        TIMBER,
        sx + Math.cos(b) * 0.14,
        0.23,
        sz + Math.sin(b) * 0.14,
        [Math.sin(b) * 0.12, 0, -Math.cos(b) * 0.12],
      );
    }
    // a mug at each seat
    const mx = lx + Math.cos(a) * 0.38,
      mz = lz + Math.sin(a) * 0.38;
    cyl(0.06, 0.055, 0.14, 8, 0x9a7048, mx, 0.91, mz);
    cyl(0.055, 0.055, 0.02, 8, 0xf3ead8, mx, 0.98, mz);
  }
  cyl(0.18, 0.18, 0.02, 12, 0xd8d0c0, lx + 0.1, 0.85, lz - 0.12);
  add(new THREE.SphereGeometry(0.07, 6, 5), 0xc0392b, lx + 0.1, 0.9, lz - 0.12);
  if (candle) {
    cyl(0.035, 0.035, 0.16, 6, 0xf3ead8, lx - 0.15, 0.92, lz + 0.05);
    const p = world(lx - 0.15, 1.0, lz + 0.05);
    flame(p.x, p.y, p.z, false, 0.28);
  }
}

function barrel(F: ReturnType<typeof frame>, lx: number, y: number, lz: number, lying = false, r = 0.38) {
  const geo = new THREE.CylinderGeometry(r, r, r * 2.3, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const yy = pos.getY(i) / (r * 1.15);
    const bulge = 1 + 0.14 * (1 - yy * yy);
    pos.setX(i, pos.getX(i) * bulge);
    pos.setZ(i, pos.getZ(i) * bulge);
  }
  geo.computeVertexNormals();
  F.add(lying ? geo.clone().rotateZ(Math.PI / 2) : geo, 0x7a5232, lx, y, lz);
  for (const t of [-0.6, 0, 0.6]) {
    const hoop = new THREE.TorusGeometry(r * (1 + 0.14 * (1 - t * t)) + 0.01, 0.02, 4, 16)
      .rotateX(Math.PI / 2)
      .translate(0, t * r * 1.15, 0);
    F.add(lying ? hoop.rotateZ(Math.PI / 2) : hoop, 0x3a3a40, lx, y, lz);
  }
}

/** The Ember & Anvil: hearth, bar, kegs, shelves of bottles, tables, a chandelier. */
export function tavern(x: number, z: number, rot: number, smoke: THREE.Vector3[]) {
  const w = 10,
    d = 8;
  const { F, it, chimneyTop } = shell('The Ember & Anvil', x, z, rot, w, d, 0xeadcc0, 0x8f3c2a);
  smoke.push(chimneyTop);
  const { box, cyl, add, solid, world } = F;
  const hw = w / 2,
    hd = d / 2;
  hearth(F, -hw + 0.6, -hd * 0.1);

  // bar counter across the back right, kegs and shelves behind it
  solid(3.6, 1.1, 0.6, 0x6a4428, 2.3, 0.55, -1.6);
  box(3.8, 0.08, 0.8, 0x9a6a42, 2.3, 1.14, -1.6);
  solid(0.6, 1.1, 1.4, 0x6a4428, 0.8, 0.55, -2.6);
  box(0.8, 0.08, 1.6, 0x9a6a42, 0.8, 1.14, -2.6);
  for (let i = 0; i < 4; i++) {
    cyl(0.06, 0.055, 0.15, 8, 0x9a7048, 1.2 + i * 0.8, 1.26, -1.55);
  }
  for (let i = 0; i < 3; i++) {
    barrel(F, 1.7 + i * 0.9, 0.42, -3.45, true, 0.36);
    cyl(0.03, 0.03, 0.12, 5, 0xb08a3a, 1.7 + i * 0.9, 0.42, -3.0);
  }
  for (let r = 0; r < 2; r++) {
    box(3.4, 0.06, 0.32, TIMBER, 2.6, 1.6 + r * 0.6, -hd + 0.32);
    for (let i = 0; i < 9; i++) {
      const c = [0x2f6a3a, 0x7a2a2a, 0x3a4a7a, 0xb08a3a, 0x5a3a6a][(i + r * 2) % 5];
      cyl(0.055, 0.065, 0.24 + (i % 3) * 0.05, 7, c, 1.1 + i * 0.36, 1.78 + r * 0.6, -hd + 0.32);
    }
  }
  barrel(F, hw - 0.55, 0.45, -hd + 0.6);
  barrel(F, hw - 0.55, 0.45, -hd + 1.45);
  barrel(F, hw - 0.6, 1.3, -hd + 1.0);

  roundTable(F, -1.8, 1.6);
  roundTable(F, 1.6, 1.9);
  roundTable(F, -1.4, -1.9, false);

  // rug, a mounted antler trophy over the hearth, a notice board
  box(3.0, 0.02, 2.0, 0x8a2a2a, -0.2, 0.13, 0.4);
  box(2.6, 0.025, 1.6, 0xb8913a, -0.2, 0.13, 0.4);
  box(2.4, 0.03, 1.4, 0x7a2424, -0.2, 0.13, 0.4);
  box(0.1, 0.5, 0.4, TIMBER_D, -hw + 0.22, 2.75, -hd * 0.1);
  for (const s of [-1, 1])
    add(new THREE.ConeGeometry(0.05, 0.7, 5), 0xe8dcc0, -hw + 0.3, 3.0, -hd * 0.1 + s * 0.25, [s * 0.7, 0, 0]);
  box(1.1, 0.8, 0.05, 0x8a6a42, -2.6, 1.9, -hd + 0.2);
  for (let i = 0; i < 4; i++)
    box(0.3, 0.38, 0.02, 0xf3ead8, -2.95 + (i % 2) * 0.55 + (i > 1 ? 0.15 : 0), 1.75 + (i > 1 ? 0.25 : 0), -hd + 0.23);

  // chandelier: a wagon wheel of candles hung from the beams
  add(new THREE.TorusGeometry(0.7, 0.05, 5, 20).rotateX(Math.PI / 2), TIMBER_D, 0, 2.55, 0.5);
  for (let i = 0; i < 4; i++)
    add(
      new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4),
      0x2a2a2a,
      Math.cos(i * 1.57) * 0.35,
      2.95,
      0.5 + Math.sin(i * 1.57) * 0.35,
      [Math.sin(i * 1.57) * 0.4, 0, -Math.cos(i * 1.57) * 0.4],
    );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = Math.cos(a) * 0.7,
      cz = 0.5 + Math.sin(a) * 0.7;
    cyl(0.03, 0.03, 0.14, 6, 0xf3ead8, cx, 2.66, cz);
    const p = world(cx, 2.72, cz);
    flame(p.x, p.y, p.z, false, 0.24);
  }

  // hanging sign outside the door
  box(0.1, 0.1, 1.2, TIMBER, 1.6, 2.95, hd + 0.6);
  box(0.9, 0.6, 0.06, 0x6a4428, 1.6, 2.5, hd + 1.0, false, Math.PI / 2);
  add(
    new THREE.CylinderGeometry(0.09, 0.08, 0.22, 8).rotateZ(Math.PI / 2),
    hdr(0xffb04a, 1.4),
    1.6,
    2.5,
    hd + 1.0,
    [0, Math.PI / 2, 0],
    true,
  );

  it.spots = {
    barkeep: [
      ...world(2.6, 0, -2.5)
        .toArray()
        .filter((_, i) => i !== 1),
      rot,
    ] as [number, number, number],
    patron: [
      ...world(-1.8, 0, 2.6)
        .toArray()
        .filter((_, i) => i !== 1),
      rot + Math.PI,
    ] as [number, number, number],
    bard: [
      ...world(3.6, 0, 1.0)
        .toArray()
        .filter((_, i) => i !== 1),
      rot - Math.PI / 2,
    ] as [number, number, number],
    drunk: [
      ...world(-0.6, 0, -1.4)
        .toArray()
        .filter((_, i) => i !== 1),
      rot + 2.4,
    ] as [number, number, number],
  };
  return it;
}

/** A family cottage: bed, cradle, kitchen hearth with a pot, table, a chest with a little reward. */
export function cottage(x: number, z: number, rot: number, smoke: THREE.Vector3[]) {
  const w = 8,
    d = 6.6;
  const { F, it, chimneyTop } = shell('Cottage', x, z, rot, w, d, 0xf3ead8, 0x3e5d78);
  smoke.push(chimneyTop);
  const { box, cyl, add, solid, world } = F;
  const hw = w / 2,
    hd = d / 2;
  hearth(F, -hw + 0.6, -0.4);
  // cooking pot on a hook
  add(
    new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65),
    0x2a2a30,
    -hw + 0.95,
    0.75,
    -0.4,
  );
  add(new THREE.TorusGeometry(0.18, 0.02, 4, 12).rotateX(Math.PI / 2), 0x2a2a30, -hw + 0.95, 0.83, -0.4);

  // bed with quilt and pillows in the back right corner
  solid(1.5, 0.45, 2.2, TIMBER, hw - 1.0, 0.3, -hd + 1.3);
  box(1.4, 0.18, 2.0, 0xf3ead8, hw - 1.0, 0.6, -hd + 1.35);
  box(1.46, 0.12, 1.4, 0x7a3a5a, hw - 1.0, 0.7, -hd + 1.65);
  for (let i = 0; i < 4; i++)
    box(0.35, 0.125, 0.35, [0xb8913a, 0x8a2a4a][i % 2], hw - 1.52 + i * 0.35, 0.71, -hd + 1.2 + (i % 2) * 0.01);
  box(1.2, 0.18, 0.4, 0xffffff, hw - 1.0, 0.76, -hd + 0.5);
  box(1.56, 1.1, 0.12, TIMBER_D, hw - 1.0, 0.65, -hd + 0.22);
  // table, benches, bread and a candle
  solid(1.6, 0.08, 0.9, 0x8a5e3a, 0.6, 0.8, 0.6);
  for (const [sx, sz] of [
    [-0.7, -0.35],
    [0.7, -0.35],
    [-0.7, 0.35],
    [0.7, 0.35],
  ])
    box(0.08, 0.78, 0.08, TIMBER, 0.6 + sx, 0.4, 0.6 + sz);
  for (const sz of [-0.75, 0.75]) {
    box(1.5, 0.06, 0.3, 0x7d5839, 0.6, 0.46, 0.6 + sz);
    for (const sx of [-0.6, 0.6]) box(0.06, 0.44, 0.24, TIMBER, 0.6 + sx, 0.22, 0.6 + sz);
  }
  add(new THREE.SphereGeometry(0.16, 8, 6).scale(1.4, 0.7, 1), 0xc08a4a, 0.3, 0.9, 0.5);
  cyl(0.2, 0.2, 0.02, 12, 0xd8d0c0, 0.95, 0.85, 0.7);
  cyl(0.035, 0.035, 0.18, 6, 0xf3ead8, 0.8, 0.93, 0.35);
  const cp = world(0.8, 1.02, 0.35);
  flame(cp.x, cp.y, cp.z, false, 0.28);
  // shelves with crockery, a cradle, a spinning wheel, rug
  box(1.8, 0.06, 0.3, TIMBER, -1.2, 1.7, -hd + 0.3);
  for (let i = 0; i < 5; i++)
    cyl(0.08, 0.06, 0.16, 8, [0xd8d0c0, 0x5a7a9a, 0xb08a5a][i % 3], -1.9 + i * 0.35, 1.81, -hd + 0.3);
  box(0.9, 0.35, 0.55, 0x9a6a42, hw - 2.3, 0.35, -hd + 0.5);
  add(new THREE.TorusGeometry(0.28, 0.03, 4, 12, Math.PI).rotateZ(Math.PI), 0x9a6a42, hw - 2.3, 0.2, -hd + 0.5, [
    0,
    Math.PI / 2,
    0,
  ]);
  add(new THREE.TorusGeometry(0.45, 0.03, 5, 20), 0x7d5839, -hw + 1.0, 0.9, hd - 1.2, [0, Math.PI / 2, 0]);
  box(0.06, 0.9, 0.06, TIMBER, -hw + 1.0, 0.45, hd - 1.2);
  box(2.2, 0.02, 1.4, 0x4a6a3a, 0.4, 0.13, -0.9);
  box(1.9, 0.025, 1.1, 0xc8b27a, 0.4, 0.13, -0.9);

  const cpos = world(hw - 0.7, 0, hd - 0.8);
  chest(cpos.x, cpos.z, rot - Math.PI / 2, rewards.vitality(5), 'Open the family chest');

  it.spots = {
    mother: [
      ...world(-0.6, 0, 1.2)
        .toArray()
        .filter((_, i) => i !== 1),
      rot + 0.6,
    ] as [number, number, number],
    child: [
      ...world(1.6, 0, -0.6)
        .toArray()
        .filter((_, i) => i !== 1),
      rot - 1.2,
    ] as [number, number, number],
  };
  return it;
}

/** Fade roofs of the building the player is in; report whether they are indoors. */
export function updateInteriors(dt: number, p: THREE.Vector3) {
  let inside = false;
  for (const it of interiors) {
    const dx = p.x - it.x,
      dz = p.z - it.z;
    const c = Math.cos(it.rot),
      s = Math.sin(it.rot);
    const lx = dx * c - dz * s,
      lz = dx * s + dz * c;
    const isIn = Math.abs(lx) < it.hw - 0.05 && Math.abs(lz) < it.hd + 0.3 && p.y < 3;
    if (isIn) inside = true;
    const target = isIn ? 1 : 0;
    if (Math.abs(it.fade - target) < 0.001) continue;
    it.fade += (target - it.fade) * damp(6, dt);
    if (Math.abs(it.fade - target) < 0.01) it.fade = target;
    for (const m of it.mats) {
      const hidden = it.fade >= 0.99;
      m.transparent = it.fade > 0.001 && !hidden;
      m.opacity = 1 - it.fade;
      m.depthWrite = it.fade < 0.001;
      m.colorWrite = !hidden; // still casts its shadow, so the room stays shaded
    }
  }
  if (inside !== indoor.on) sfx.door(inside); // in through the door, or out again
  indoor.on = inside;
  indoor.k += ((inside ? 1 : 0) - indoor.k) * damp(4, dt);
}
