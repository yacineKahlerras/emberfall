import * as THREE from 'three';
import { Batcher, hdr } from '../core/batch';
import { hideOutside } from '../core/perf';
import { scene, sun, glowTexture, glowPointsMaterial } from '../core/engine';
import { staticBox, staticCylinder, world } from '../core/physics';
import { sfx } from '../core/audio';
import { CRYPT, inCrypt } from './layout';
import { flame } from './structures';
import { mausoleumDoor } from './fen/graveyard';
import { spawnEnemy, eruptSpikes, type Enemy, type SpawnOpts } from '../actors/enemies';
import { dog } from '../actors/dog';
import { chest, rewards, interactables, readText, type Interactable } from '../game/interact';
import { fx, telegraph, feel } from '../game/fx';
import { game } from '../game/state';
import { ui } from '../game/ui';
import { quest } from '../game/story';
import { saveGame } from '../game/save';
import { cam, snapCamera } from '../game/camera';
import {
  rand,
  rr,
  pickR,
  STONE,
  TRIM,
  FLOOR,
  DARK,
  IRON,
  RUST,
  WOOD,
  WOOD_D,
  cryptStoneMaterial,
  skullGeometry,
  boneEndGeometry,
  skull,
  bone,
  bonePile,
  candle,
  candles,
  urn,
  shroud,
  coffin,
  sconce,
  brazier,
  chain,
  roots,
  halos,
  Webs,
  shaftTexture,
} from './crypt/kit';

/**
 * The Barrow of Hollow Rest: the first dungeon, under the graveyard's mausoleum.
 *
 * It is really built far north of the map (outside the terrain mesh, see CRYPT in layout.ts, where
 * heightAt() returns the crypt floor), fully enclosed, and reached by fading to black at the mausoleum
 * door. North (-Z) is deeper:
 *   entry stair hall → corridor of burial niches → pillared ossuary (the dead rise) → trap corridor
 *   (pressure plates, spikes) → antechamber with a lever and portcullis → Sir Aldric's tomb.
 *
 * Lit only by torches, braziers and candles: a pool of 5 point lights follows the nearest flames,
 * the rest is emissive glow. While the player is inside, the sun, sky light and fog are swapped for
 * the crypt's darkness (restored on leaving).
 */

const T = 1; // wall thickness
const HALL = { x0: -5, x1: 5, z0: -406, z1: -392, h: 7.5 };
const COR = { x0: -2.5, x1: 2.5, z0: -425, z1: -407, spring: 3.2 };
const OSS = { x0: -11, x1: 11, z0: -446, z1: -426, h: 7 };
const TRAP = { x0: -2.5, x1: 2.5, z0: -465, z1: -447, spring: 3.2 };
const ANTE = { x0: -7, x1: 7, z0: -478, z1: -466, h: 6 };
const TOMB = { x0: -10, x1: 10, z0: -497, z1: -479, h: 8 };
const DOOR_W = 3.6,
  DOOR_SPRING = 3.0;
const STAIR = { x: 2, bottom: -399.6, run: 0.55, rise: 0.32, n: 10 };

/** Where you arrive at the foot of the entry stair, facing into the barrow. */
export const CRYPT_ENTRY = { x: 0, z: -402.5, yaw: Math.PI };
/** The top of the stair: climb out here. */
export const CRYPT_EXIT = new THREE.Vector3(0, 3.2, -393.2);
/** Room centres, for quest markers and debugging. */
export const cryptRooms = {
  hall: new THREE.Vector3(0, 0, -400),
  niches: new THREE.Vector3(0, 0, -416),
  ossuary: new THREE.Vector3(0, 0, -436),
  traps: new THREE.Vector3(0, 0, -456),
  antechamber: new THREE.Vector3(0, 0, -472),
  tomb: new THREE.Vector3(0, 0, -488),
};
export { inCrypt };

const S = new Batcher(cryptStoneMaterial); // masonry
const B = new Batcher(); // props, wood, iron, bones, glowing bits
const webs = new Webs();
const root = new THREE.Group();
root.name = 'crypt';

const UP = new THREE.Vector3(0, 1, 0);
const qY = (a: number) => new THREE.Quaternion().setFromAxisAngle(UP, a);
const stone = () => pickR(STONE);

// ======================================================================
// Masonry helpers
// ======================================================================
/** Solid masonry block that blocks walking and the camera. */
function block(w: number, h: number, d: number, x: number, y: number, z: number, color: number = stone(), rotY = 0) {
  S.box(w, h, d, color, x, y, z, rotY);
  staticBox(x, y, z, w / 2, h / 2, d / 2, qY(rotY));
}

/**
 * A straight wall (axis-aligned) whose face may hold an arched doorway. Along X when alongX, else along Z.
 * (cx, cz) is the wall's centre line; `open` is the doorway centre along the wall in world units.
 */
function wall(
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
function room(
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
function vaultedCorridor(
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
function pilastersZ(x: number, nx: number, zs: number[], h: number) {
  for (const z of zs) {
    block(0.36, h, 0.9, x + nx * 0.18, h / 2, z, TRIM);
    S.box(0.5, 0.35, 1.05, 0x8a8276, x + nx * 0.25, 0.4, z);
  }
}

// ======================================================================
// Lights: a pool of 5 point lights that follow the flames nearest the player
// ======================================================================
interface Anchor {
  p: THREE.Vector3;
  color: THREE.Color;
  i: number;
  dist: number;
  seed: number;
  cold: boolean;
}
const anchors: Anchor[] = [];
const POOL = 5;
const slots: { l: THREE.PointLight; a: Anchor | null; w: number }[] = [];
function lightAt(p: THREE.Vector3, color: number, intensity: number, dist = 11, cold = false) {
  anchors.push({ p: p.clone(), color: new THREE.Color(color), i: intensity, dist, seed: rand() * 100, cold });
}
/** A real, flickering flame (with embers) plus a light anchor. */
function fire(p: THREE.Vector3, size: number, intensity = 9, dist = 11) {
  flame(p.x, p.y, p.z, false, size);
  lightAt(p.clone().setY(p.y + 0.4), 0xff9038, intensity, dist);
}

// ======================================================================
// Rooms
// ======================================================================
const runeMat = new THREE.MeshBasicMaterial({ color: hdr(0x4ab8ff, 2.2), toneMapped: false });
const runeGeos: THREE.BufferGeometry[] = [];
const runeBox = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  runeGeos.push(g);
};

function buildHall() {
  const R = HALL;
  room(R, { n: 0 });
  pilastersZ(R.x0, 1, [-403, -396], R.h - 0.5);
  pilastersZ(R.x1, -1, [-403, -396], R.h - 0.5);
  for (const z of [-403, -396]) S.box(W(R), 0.45, 0.6, TRIM, 0, R.h - 0.22, z);

  // the stair climbing south to the way out, between stepped parapets
  for (let i = 0; i < STAIR.n; i++) {
    const top = (i + 1) * STAIR.rise,
      front = STAIR.bottom + i * STAIR.run;
    const d = R.z1 - front;
    block(STAIR.x * 2, top, d, 0, top / 2, front + d / 2, 0x8a8478);
    S.box(STAIR.x * 2 + 0.04, 0.07, 0.12, 0x9a9284, 0, top - 0.02, front + 0.06);
    for (const s of [-1, 1])
      block(0.36, top + 0.95, STAIR.run + 0.01, s * (STAIR.x + 0.18), (top + 0.95) / 2, front + STAIR.run / 2, TRIM);
  }
  // landing parapets run to the wall
  const top = STAIR.n * STAIR.rise,
    lf = STAIR.bottom + STAIR.n * STAIR.run;
  for (const s of [-1, 1])
    block(0.36, top + 0.95, R.z1 - lf, s * (STAIR.x + 0.18), (top + 0.95) / 2, (lf + R.z1) / 2, TRIM);
  for (const s of [-1, 1]) {
    S.box(0.5, 0.28, 0.5, 0x9a9284, s * (STAIR.x + 0.18), STAIR.rise + 1.05, STAIR.bottom + STAIR.run / 2);
    S.add(new THREE.SphereGeometry(0.2, 10, 8), 0x8a8478, {
      x: s * (STAIR.x + 0.18),
      y: STAIR.rise + 1.36,
      z: STAIR.bottom + STAIR.run / 2,
    });
  }

  // the door at the top, left ajar: a blade of cold daylight
  const dz = R.z1 - 0.02,
    dy = top;
  for (const s of [-1, 1]) S.box(0.34, 2.7, 0.3, TRIM, s * 0.98, dy + 1.35, dz - 0.1);
  S.add(new THREE.TorusGeometry(0.98, 0.17, 6, 18, Math.PI), TRIM, { x: 0, y: dy + 2.7, z: dz - 0.1 }, undefined, {
    x: 1,
    y: 1,
    z: 0.9,
  });
  B.box(1.64, 2.7, 0.04, hdr(0xdfe8ff, 2.6), 0, dy + 1.35, dz + 0.01, 0, true);
  B.add(
    new THREE.CylinderGeometry(0.82, 0.82, 0.04, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2),
    hdr(0xdfe8ff, 2.6),
    { x: 0, y: dy + 2.7, z: dz + 0.01 },
    undefined,
    undefined,
    true,
  );
  // door leaf hinged on the left, swung in a little
  const hx = -0.82,
    sw = 0.42,
    leafW = 1.64;
  const lx = hx + (Math.cos(sw) * leafW) / 2,
    lz = dz - 0.08 - (Math.sin(sw) * leafW) / 2;
  for (let k = 0; k < 5; k++) {
    const t = ((k + 0.5) / 5) * leafW - leafW / 2;
    B.box(
      leafW / 5 - 0.02,
      2.66,
      0.1,
      pickR([WOOD, WOOD_D, 0x3e2c1e]),
      lx + Math.cos(sw) * t,
      dy + 1.33,
      lz - Math.sin(sw) * t,
      sw,
    );
  }
  for (const y of [0.5, 2.2]) B.box(leafW, 0.1, 0.13, IRON, lx, dy + y, lz, sw);
  staticBox(lx, dy + 1.33, lz, leafW / 2, 1.33, 0.07, qY(sw));
  B.add(
    new THREE.TorusGeometry(0.1, 0.018, 4, 10),
    IRON,
    { x: lx + Math.cos(sw) * 0.55, y: dy + 1.3, z: lz - Math.sin(sw) * 0.55 - 0.08 },
    [0, sw, 0],
  );
  lightAt(new THREE.Vector3(0.3, dy + 2.0, R.z1 - 1.4), 0x9ab8ff, 4, 9, true);
  shafts(new THREE.Vector3(0.4, dy + 2.2, dz - 0.1), new THREE.Vector3(0.7, 0.9, STAIR.bottom + 1.2));

  // torches either side of the arch into the barrow
  for (const s of [-1, 1]) fire(sconce(B, s * 3.1, 2.75, R.z0 + 0.02, 0, 1), 0.55, 8, 11);
  // beside the stair: stone coffins and urns, offerings and bones
  for (const s of [-1, 1]) {
    const x = s * 3.7;
    block(1.1, 0.75, 2.3, x, 0.375, -396.6, 0x7e786e);
    S.box(1.25, 0.16, 2.45, 0x8e887c, x, 0.82, -396.6);
    S.box(0.5, 0.2, 1.6, 0x8e887c, x, 0.98, -396.7);
    urn(B, x - s * 0.1, 0, -394.3, 1.3);
    urn(B, x + s * 0.55, 0, -393.6, 1.0);
    candles(B, x, 0.9, -398.1, 3);
  }
  bonePile(B, -3.8, 0, -404.8, 0.5, 6);
  skull(B, 4.1, 0, -404.5, -2.2, 1, 0.2);
  coffin(B, 3.8, 0, -401.3, 1.4, 'broken', 0);
  // a memorial tablet on the east wall that you can read
  S.box(0.12, 1.3, 2.0, 0x9a9488, R.x1 - 0.06, 1.75, -400.5);
  S.box(0.16, 0.18, 2.2, TRIM, R.x1 - 0.08, 2.48, -400.5);
  for (let i = 0; i < 6; i++)
    B.box(0.02, 0.06, rr(1.1, 1.6), 0x2a2620, R.x1 - 0.13, 2.2 - i * 0.16, -400.5 + rr(-0.1, 0.1));
  candles(B, R.x1 - 0.35, 0, -399.3, 2);
  candles(B, R.x1 - 0.35, 0, -401.7, 3);
  interactables.push({
    pos: new THREE.Vector3(R.x1 - 1, 0, -400.5),
    radius: 1.7,
    label: 'Read the tablet',
    enabled: true,
    use: () =>
      readText(
        'HERE LIES SIR ALDRIC OF HOLLOW REST\nKnight of the Ember Watch, who held the fen road nine winters against the dead.\n\nHe swore he would not rest while one of them still walked.\nHe kept his oath.\n\nScratched beneath, in a newer hand:\n"He does not sleep. The gate is the only thing holding him."',
        'A memorial tablet',
      ),
  });
  // ribs and webs
  for (const z of [-399.5]) S.box(W(R), 0.4, 0.5, TRIM, 0, R.h - 0.2, z);
  cornerWebs(R, R.h - 0.5);
}
const W = (R: { x0: number; x1: number }) => R.x1 - R.x0;

/** Crossed additive planes: a shaft of light from `from` down to `to`. */
function shafts(from: THREE.Vector3, to: THREE.Vector3) {
  const tex = shaftTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(0.55, 0.64, 0.85).multiplyScalar(0.13),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const len = from.distanceTo(to);
  const dir = from.clone().sub(to).normalize();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9 + i * 0.25, len), mat);
    m.position.copy(from).addScaledVector(dir, -len / 2);
    m.quaternion.setFromUnitVectors(UP, dir);
    m.rotateY((i / 3) * Math.PI);
    m.renderOrder = 3;
    root.add(m);
  }
}

/** Webs in the upper corners of a room. */
function cornerWebs(R: { x0: number; x1: number; z0: number; z1: number }, y: number) {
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

function buildNiches() {
  const R = COR;
  // the walls are honeycombed with loculi: three rows of long slots, a body or bones in most
  const rows = [0.5, 1.45, 2.4],
    NH = 0.66,
    NL = 1.85,
    PITCH = 2.3,
    DEPTH = 0.62;
  vaultedCorridor(R, DEPTH, false);
  for (const s of [-1, 1]) {
    const face = s < 0 ? R.x0 : R.x1; // the inner face of this wall
    const into = s; // +x goes into the east wall, -x into the west wall
    // back of the niches, darker
    S.box(
      0.1,
      rows[2] + NH + 0.1,
      R.z1 - R.z0,
      0x4a453d,
      face + into * (DEPTH + 0.02),
      (rows[2] + NH + 0.1) / 2,
      (R.z0 + R.z1) / 2,
    );
    // shelves between rows
    let yPrev = 0;
    for (const y of [...rows, R.spring + 0.4]) {
      if (y - yPrev > 0.01)
        S.box(DEPTH, y - yPrev, R.z1 - R.z0, stone(), face + (into * DEPTH) / 2, (y + yPrev) / 2, (R.z0 + R.z1) / 2);
      yPrev = y + NH;
      if (y > R.spring) break;
    }
    // you can't climb into the slots
    staticBox(
      face + (into * DEPTH) / 2,
      (R.spring + 0.4) / 2,
      (R.z0 + R.z1) / 2,
      DEPTH / 2,
      (R.spring + 0.4) / 2,
      (R.z1 - R.z0) / 2,
    );
    // piers between the slots, wider ones carrying torches
    const z0 = R.z1 - 0.6;
    for (const y of rows)
      S.box(
        DEPTH,
        NH,
        R.z1 - z0 + (PITCH - NL) / 2,
        stone(),
        face + (into * DEPTH) / 2,
        y + NH / 2,
        (R.z1 + z0 - (PITCH - NL) / 2) / 2,
      );
    const cells: number[] = [];
    let z = z0;
    let k = 0;
    while (z - PITCH > R.z0 + 0.3) {
      const torch = (k === 1 && s < 0) || (k === 5 && s > 0);
      if (torch) {
        for (const y of rows) S.box(DEPTH, NH, PITCH, stone(), face + (into * DEPTH) / 2, y + NH / 2, z - PITCH / 2);
        S.box(0.2, rows[2] + NH - rows[0], 1.2, TRIM, face - into * 0.05, (rows[0] + rows[2] + NH) / 2, z - PITCH / 2);
        fire(sconce(B, face - into * 0.12, 2.0, z - PITCH / 2, -into, 0), 0.5, 7.5, 10);
      } else cells.push(z - PITCH / 2);
      for (const y of rows) S.box(DEPTH, NH, PITCH - NL, stone(), face + (into * DEPTH) / 2, y + NH / 2, z);
      z -= PITCH;
      k++;
    }
    for (const y of rows)
      S.box(
        DEPTH,
        NH,
        z + (PITCH - NL) / 2 - R.z0,
        stone(),
        face + (into * DEPTH) / 2,
        y + NH / 2,
        (z + (PITCH - NL) / 2 + R.z0) / 2,
      );
    // contents
    for (const cz of cells)
      for (const y of rows) {
        const mx = face + into * (DEPTH * 0.5);
        const r = rand();
        if (r < 0.38) {
          shroud(B, mx, y, cz + rr(-0.08, 0.08), rand() < 0.5 ? 0 : Math.PI, rr(1.45, 1.7));
          if (rand() < 0.3) candle(B, face + into * 0.08, y, cz + rr(-0.7, 0.7), rr(0.08, 0.16));
        } else if (r < 0.62) {
          skull(B, mx - into * 0.05, y, cz + rr(-0.5, 0.5), (-into * Math.PI) / 2 + rr(-0.4, 0.4));
          for (let i = 0; i < 4; i++)
            bone(B, mx + rr(-0.1, 0.1), y + i * 0.03, cz + rr(-0.6, 0.6), rr(-0.4, 0.4), rr(0.3, 0.45));
          if (rand() < 0.5)
            skull(B, mx + into * 0.05, y, cz + rr(-0.6, 0.6), (-into * Math.PI) / 2 + rr(-0.6, 0.6), 0.95);
        } else if (r < 0.78) {
          urn(B, mx, y, cz - 0.4, rr(0.9, 1.15));
          if (rand() < 0.6) urn(B, mx, y, cz + 0.35, rr(0.8, 1.0));
          if (rand() < 0.5) candles(B, face + into * 0.1, y, cz, 2, 0.1);
        } else if (r < 0.88) {
          candles(B, face + into * 0.15, y, cz + rr(-0.3, 0.3), 3 + Math.floor(rand() * 2), 0.25);
          skull(B, mx + into * 0.1, y, cz - 0.55, (-into * Math.PI) / 2, 1);
        }
        // cobwebs across some of the slots
        if (rand() < 0.3) {
          const c = new THREE.Vector3(face + into * 0.02, y + NH, cz + (rand() < 0.5 ? -NL / 2 : NL / 2));
          const sgn = c.z > cz ? -1 : 1;
          webs.corner(c, new THREE.Vector3(0, 0, sgn), new THREE.Vector3(0, -1, 0), rr(0.45, 0.8), rr(0.35, 0.6));
        }
      }
  }
  // candles burning along the foot of the walls, a toppled urn, roots through a crack in the vault
  for (let z = R.z1 - 1; z > R.z0 + 1; z -= rr(2.2, 3.6))
    candles(B, rand() < 0.5 ? R.x0 + 0.25 : R.x1 - 0.25, 0, z, 2 + Math.floor(rand() * 3), 0.2);
  B.add(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [0.09, 0],
        [0.13, 0.12],
        [0.15, 0.22],
        [0.1, 0.34],
        [0.07, 0.4],
      ].map(([a, b]) => new THREE.Vector2(a, b)),
      9,
    ),
    0x7a5a3e,
    { x: 1.4, y: 0.15, z: -414.5 },
    [Math.PI / 2, 0.6, 0],
  );
  bonePile(B, 1.55, 0, -415.3, 0.4, 4);
  roots(B, -0.6, R.spring + 2.4, -418.5, 7, 2.2);
  bonePile(B, -1.6, 0, -422.6, 0.45, 5);
}

/** Instanced skulls and stacked bone ends lining the ossuary's wall panels. */
const skullM: THREE.Matrix4[] = [],
  boneM: THREE.Matrix4[] = [];
function boneWall(x0: number, z0: number, x1: number, z1: number, yaw: number) {
  // face: point on the wall surface; the panel runs from (x0,z0) to (x1,z1) along the wall
  const len = Math.hypot(x1 - x0, z1 - z0),
    ux = (x1 - x0) / len,
    uz = (z1 - z0) / len;
  const nx = Math.sin(yaw),
    nz = Math.cos(yaw);
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    s = new THREE.Vector3();
  const put = (list: THREE.Matrix4[], t: number, y: number, out: number, sc: number, dy: number, tilt: number) => {
    e.set(tilt, yaw + dy, rr(-0.06, 0.06), 'YXZ');
    q.setFromEuler(e);
    s.setScalar(sc);
    list.push(m.compose(new THREE.Vector3(x0 + ux * t + nx * out, y, z0 + uz * t + nz * out), q, s).clone());
  };
  // dark backing so gaps between bones read as depth
  const along = Math.abs(ux) > 0.5;
  const mx = (x0 + x1) / 2 + nx * 0.1,
    mz = (z0 + z1) / 2 + nz * 0.1;
  B.box(along ? len : 0.2, 2.15, along ? 0.2 : len, 0x1e1914, mx, 1.375, mz);
  staticBox(mx + nx * 0.12, 1.3, mz + nz * 0.12, along ? len / 2 : 0.24, 1.3, along ? 0.24 : len / 2);
  let y = 0.42;
  const unit = () => {
    for (let r = 0; r < 3; r++) {
      for (let t = 0.07 + (r % 2) * 0.05; t < len - 0.05; t += rr(0.095, 0.115))
        put(
          boneM,
          t,
          y + 0.04 + rr(-0.008, 0.008),
          0.36 + rr(-0.02, 0.02),
          rr(0.9, 1.1),
          rr(-0.08, 0.08),
          rr(-0.05, 0.05),
        );
      y += 0.085;
    }
    for (let t = 0.14; t < len - 0.1; t += rr(0.25, 0.28))
      put(skullM, t, y, 0.29 + rr(-0.02, 0.02), rr(0.95, 1.08), rr(-0.15, 0.15), rr(-0.08, 0.05));
    y += 0.25;
  };
  for (let i = 0; i < 4; i++) unit();
  // a stone ledge on top with a last row of skulls and candles
  B.box(along ? len + 0.1 : 0.62, 0.12, along ? 0.62 : len + 0.1, 0x7e786e, mx + nx * 0.2, y + 0.06, mz + nz * 0.2);
  y += 0.12;
  for (let t = 0.2; t < len - 0.15; t += rr(0.3, 0.42))
    put(skullM, t, y, 0.3, rr(0.95, 1.05), rr(-0.3, 0.3), rr(-0.1, 0.1));
  for (let t = rr(0.4, 0.9); t < len - 0.3; t += rr(0.8, 1.5))
    candles(B, x0 + ux * t + nx * 0.5, y, z0 + uz * t + nz * 0.5, 1 + Math.floor(rand() * 2), 0.08);
}

function buildOssuary() {
  const R = OSS;
  room(R, { n: 0, s: 0 });
  const PZ = [-431, -436, -441];
  // pillars, ribs between them and onto the walls
  for (const x of [-5, 5])
    for (const z of PZ) {
      S.cyl(0.52, 0.58, R.h, 12, stone(), x, R.h / 2, z);
      staticCylinder(x, R.h / 2, z, R.h / 2, 0.6);
      S.box(1.35, 0.5, 1.35, TRIM, x, 0.25, z);
      S.cyl(0.66, 0.7, 0.22, 12, 0x8a8276, x, 0.6, z);
      S.box(1.3, 0.42, 1.3, TRIM, x, R.h - 0.55, z);
      S.cyl(0.6, 0.52, 0.3, 12, 0x8a8276, x, R.h - 0.9, z);
    }
  for (const z of PZ) S.box(W(R), 0.55, 0.62, TRIM, 0, R.h - 0.27, z);
  for (const x of [-5, 5]) S.box(0.62, 0.55, R.z1 - R.z0, TRIM, x, R.h - 0.27, (R.z0 + R.z1) / 2);
  pilastersZ(R.x0, 1, PZ, R.h - 0.6);
  pilastersZ(R.x1, -1, PZ, R.h - 0.6);
  // bone walls between the pilasters, and either side of the doors
  const panels = [
    [R.z1 - 0.3, -431.5],
    [-430.5, -436.5],
    [-435.5, -441.5],
    [-440.5, R.z0 + 0.3],
  ];
  for (const [a, b] of panels) {
    boneWall(R.x0, a, R.x0, b, Math.PI / 2);
    boneWall(R.x1, a, R.x1, b, -Math.PI / 2);
  }
  for (const s of [-1, 1]) {
    boneWall(s * 2.55, R.z0, s * (R.x1 - 0.4), R.z0, 0);
    boneWall(s * 2.55, R.z1, s * (R.x1 - 0.4), R.z1, Math.PI);
  }
  // the iron chandelier over the middle
  const cz = -436,
    cy = 4.3;
  B.add(new THREE.TorusGeometry(1.1, 0.06, 5, 24), IRON, { x: 0, y: cy, z: cz }, [Math.PI / 2, 0, 0]);
  B.add(new THREE.TorusGeometry(0.55, 0.04, 4, 16), IRON, { x: 0, y: cy + 0.05, z: cz }, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    B.add(
      new THREE.CylinderGeometry(0.02, 0.02, 1.15, 4),
      IRON,
      { x: Math.cos(a) * 0.55, y: cy + 0.05, z: cz + Math.sin(a) * 0.55 },
      [0, -a, Math.PI / 2],
    );
  }
  chain(B, 0, R.h, cz, Math.round((R.h - cy - 0.1) / 0.075));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = Math.cos(a) * 1.1,
      z = cz + Math.sin(a) * 1.1;
    B.cyl(0.07, 0.05, 0.06, 6, IRON, x, cy + 0.07, z);
    candle(B, x, cy + 0.1, z, rr(0.12, 0.26), 0.04);
  }
  for (let i = 0; i < 5; i++)
    skull(B, Math.cos(i * 1.26) * 0.55, cy - 0.04, cz + Math.sin(i * 1.26) * 0.55, -i * 1.26 + Math.PI / 2, 0.9);
  lightAt(new THREE.Vector3(0, cy - 0.3, cz), 0xffa050, 24, 17);
  for (const s of [-1, 1]) fire(sconce(B, s * (R.x1 - 0.36), 2.9, -436, -s, 0), 0.55, 12, 13);
  // hanging chains from the ribs
  for (const [x, z, n] of [
    [-5, -433.5, 22],
    [5, -438.5, 30],
    [-2.5, -441, 16],
    [2.5, -431, 26],
  ] as const)
    chain(B, x, R.h - 0.55, z, n, RUST);
  // coffins stacked and broken around the edges, bones everywhere underfoot
  coffin(B, -8.6, 0, -428.6, 1.45, 'shut');
  coffin(B, -8.5, 0.48, -428.9, 1.6, 'ajar');
  coffin(B, 8.3, 0, -444.2, -1.4, 'broken');
  coffin(B, 7.9, 0, -428.4, 0.2, 'ajar', 0.03);
  coffin(B, -7.6, 0, -444.4, -0.25, 'broken');
  for (const [x, z, r, n] of [
    [-9.4, -437.5, 0.8, 10],
    [9.2, -433.4, 0.7, 8],
    [-2.8, -444.6, 0.5, 6],
    [3.1, -427.4, 0.5, 5],
    [0.4, -439.2, 0.4, 4],
    [-6.4, -433.3, 0.4, 4],
    [6.8, -440.6, 0.5, 6],
  ] as const)
    bonePile(B, x, 0, z, r, n);
  for (let i = 0; i < 26; i++) bone(B, rr(-10, 10), 0, rr(R.z0 + 1, R.z1 - 1), rand() * 6, rr(0.25, 0.45));
  for (let i = 0; i < 7; i++) skull(B, rr(-9.5, 9.5), 0, rr(R.z0 + 1, R.z1 - 1), rand() * 6, 1, rr(-0.5, 0.5));
  for (const x of [-5, 5])
    for (const z of PZ)
      if (rand() < 0.7)
        candles(
          B,
          x + (rand() < 0.5 ? -0.58 : 0.58),
          0.5,
          z + (rand() < 0.5 ? -0.58 : 0.58),
          2 + Math.floor(rand() * 2),
          0.06,
        );
  // cobwebs between pillar capitals and ribs
  for (const x of [-5, 5])
    for (const z of PZ) {
      if (rand() < 0.4) continue;
      const c = new THREE.Vector3(x + (rand() < 0.5 ? -0.66 : 0.66), R.h - 0.55, z);
      webs.corner(
        c,
        new THREE.Vector3(0, 0, rand() < 0.5 ? 1 : -1),
        new THREE.Vector3(0, -1, 0),
        rr(1, 1.8),
        rr(0.8, 1.3),
      );
    }
  cornerWebs(R, R.h - 0.6);
}

/** Pressure plates in the trap corridor: each arms a band of spikes across the whole floor. */
interface Band {
  z: number;
  state: 'idle' | 'armed' | 'cool';
  t: number;
  plates: THREE.Mesh[];
}
const bands: Band[] = [];
const plateMat = new THREE.MeshStandardMaterial({ color: 0x6e675c, roughness: 0.85 });
const plateGlyph = new THREE.MeshBasicMaterial({ color: hdr(0xff5a20, 0.35), toneMapped: false });

function buildTraps() {
  const R = TRAP;
  vaultedCorridor(R);
  // blind arcading along the walls
  for (const s of [-1, 1]) {
    const x = s < 0 ? R.x0 : R.x1;
    for (let z = R.z1 - 1.5; z > R.z0 + 1; z -= 3) {
      S.box(0.12, 2.4, 2.2, 0x6a645a, x + s * 0.04, 1.6, z - 1.5);
      S.add(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), 0x6a645a, {
        x: x + s * 0.04,
        y: 2.8,
        z: z - 1.5,
      });
    }
  }
  const layout: [number, number[]][] = [
    [-450.5, [-1.25, 1.25]],
    [-454.3, [0.1]],
    [-458.1, [-1.5, 0.9]],
    [-461.8, [1.4, -0.5]],
  ];
  for (const [z, xs] of layout) {
    const band: Band = { z, state: 'idle', t: 0, plates: [] };
    // rows of spike holes across the floor: the hint
    for (let x = -2.2; x <= 2.21; x += 0.44)
      for (const dz of [-0.62, 0, 0.62]) {
        B.box(0.13, 0.012, 0.13, 0x0b0908, x + (dz === 0 ? 0.22 : 0), 0.004, z + dz);
      }
    for (const px of xs) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 1.0), plateMat);
      g.position.set(px, 0.035, z);
      g.receiveShadow = true;
      const glyph = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 3, 6), plateGlyph);
      glyph.rotation.x = Math.PI / 2;
      glyph.position.y = 0.04;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.005, 0.03), plateGlyph);
      bar.position.y = 0.04;
      bar.rotation.y = 0.7;
      g.add(glyph, bar);
      root.add(g);
      band.plates.push(g);
    }
    bands.push(band);
  }
  // the last one who tried: a skeleton run through, his shield and sword dropped
  bonePile(B, 0.7, 0, -450.9, 0.5, 9);
  skull(B, 0.9, 0, -450.2, 2.4, 1, 1.2);
  B.add(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), 0x5a4030, { x: -0.3, y: 0.08, z: -449.9 }, [
    Math.PI / 2 - 0.15,
    0.3,
    0,
  ]);
  B.add(new THREE.BoxGeometry(0.06, 0.02, 0.85), 0x8a8a90, { x: 1.4, y: 0.02, z: -449.6 }, [0, 0.4, 0]);
  B.box(0.24, 0.04, 0.05, 0x4a4030, 1.55, 0.03, -449.25, 0.4);
  for (let i = 0; i < 4; i++)
    B.box(rr(0.3, 0.8), 0.006, rr(0.3, 0.7), 0x2a0e0a, rr(-1.6, 1.6), 0.003, -450.5 + rr(-0.6, 0.6), rand() * 3);
  for (const s of [-1, 1]) fire(sconce(B, s * (R.x1 - 0.02), 2.4, s < 0 ? -452.4 : -460.2, -s, 0), 0.5, 7, 10);
}

/** The antechamber: knight statues, braziers, the lever, the portcullis. */
let gate: THREE.Mesh;
let gateCol: ReturnType<typeof staticBox> | null = null;
let gateT = -1; // <0: shut
let lever: THREE.Group;
let leverT = -1;
let leverIt: Interactable;

function knight(x: number, z: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const P = (lx: number, y: number, lz: number) => ({ x: x + lx * c + lz * s, y, z: z - lx * s + lz * c });
  const K = 0x8e887c,
    K2 = 0x7e786e;
  block(1.3, 0.9, 1.3, x, 0.45, z, TRIM, yaw);
  S.add(new THREE.BoxGeometry(1.45, 0.15, 1.45), 0x9a9284, P(0, 0.92, 0), [0, yaw, 0]);
  staticBox(x, 2.3, z, 0.45, 1.4, 0.4, qY(yaw));
  for (const sx of [-1, 1])
    S.add(new THREE.CylinderGeometry(0.13, 0.15, 0.95, 8), K2, P(sx * 0.17, 1.47, 0), [0, yaw, 0]);
  S.add(new THREE.CylinderGeometry(0.33, 0.46, 0.8, 10), K, P(0, 1.7, 0), [0, yaw, 0]);
  S.add(new THREE.BoxGeometry(0.62, 0.72, 0.36), K, P(0, 2.38, 0), [0, yaw, 0]);
  for (const sx of [-1, 1]) {
    S.add(new THREE.SphereGeometry(0.2, 8, 6), K2, P(sx * 0.37, 2.62, 0), [0, yaw, 0], { x: 1, y: 0.8, z: 1 });
    S.add(new THREE.CylinderGeometry(0.09, 0.1, 0.62, 6), K, P(sx * 0.33, 2.25, 0.16), [-0.7, yaw, sx * 0.25]);
  }
  S.add(new THREE.CylinderGeometry(0.17, 0.19, 0.36, 10), K2, P(0, 2.96, 0), [0, yaw, 0]);
  S.add(new THREE.ConeGeometry(0.19, 0.22, 10), K2, P(0, 3.24, 0), [0, yaw, 0]);
  S.add(new THREE.BoxGeometry(0.26, 0.03, 0.05), 0x2a2620, P(0, 3.0, 0.18), [0, yaw, 0]);
  // sword point-down, hands on the pommel
  S.add(new THREE.BoxGeometry(0.1, 1.5, 0.03), 0x9a9488, P(0, 1.75, 0.44), [0, yaw, 0]);
  S.add(new THREE.BoxGeometry(0.52, 0.07, 0.07), K2, P(0, 2.52, 0.44), [0, yaw, 0]);
  S.add(new THREE.SphereGeometry(0.11, 8, 6), K, P(0, 2.72, 0.44), [0, yaw, 0]);
  // a kite shield leaning on the plinth
  S.add(new THREE.CylinderGeometry(0.4, 0.05, 0.9, 3, 1).scale(1, 1, 0.12), 0x7a746a, P(0.52, 1.38, 0.52), [
    0.12,
    yaw + Math.PI / 6,
    0,
  ]);
}

function buildAntechamber() {
  const R = ANTE;
  room(R, { s: 0, skipN: true });
  pilastersZ(R.x0, 1, [-469.5, -474.5], R.h - 0.6);
  pilastersZ(R.x1, -1, [-469.5, -474.5], R.h - 0.6);
  for (const z of [-469.5, -474.5]) S.box(W(R), 0.45, 0.55, TRIM, 0, R.h - 0.22, z);
  knight(-3.5, -476.6, 0);
  knight(3.5, -476.6, 0);
  for (const s of [-1, 1]) {
    fire(brazier(B, s * 5.6, -476.4), 1.0, 10, 11);
    staticCylinder(s * 5.6, 0.6, -476.4, 0.6, 0.42);
  }
  // the portcullis: iron grid with spiked feet, sliding up into a slot in the tomb wall
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x: number, y: number) => {
    g.translate(x, y, 0);
    parts.push(g);
  };
  for (let i = 0; i < 9; i++) {
    const x = -1.76 + i * 0.44;
    add(new THREE.BoxGeometry(0.07, 5.2, 0.07), x, 2.6 + 0.12);
    add(new THREE.ConeGeometry(0.06, 0.22, 4).rotateX(Math.PI), x, 0.01);
  }
  for (const y of [0.6, 1.55, 2.5, 3.45, 4.4]) add(new THREE.BoxGeometry(3.8, 0.08, 0.11), 0, y);
  const merged = mergeParts(parts);
  gate = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.65, roughness: 0.55 }));
  gate.position.set(0, 0, R.z0 - T / 2);
  gate.castShadow = gate.receiveShadow = true;
  root.add(gate);
  gateCol = staticBox(0, 2.4, R.z0 - T / 2, DOOR_W / 2, 2.4, 0.2);
  // the lever on the west wall
  const lx = R.x0 + 0.06,
    lz = -471.6,
    ly = 1.35;
  B.box(0.08, 0.6, 0.42, IRON, lx, ly, lz);
  B.box(0.16, 0.16, 0.2, 0x3a3a40, lx + 0.1, ly, lz);
  for (const y of [-0.22, 0.22])
    B.add(new THREE.SphereGeometry(0.03, 5, 4), RUST, { x: lx + 0.05, y: ly + y, z: lz - 0.15 });
  lever = new THREE.Group();
  lever.position.set(lx + 0.16, ly, lz);
  const ironM = new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.6, roughness: 0.5 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.7, 6), ironM);
  handle.position.y = 0.35;
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.8 }),
  );
  grip.position.y = 0.72;
  lever.add(handle, grip);
  lever.rotation.z = -0.55;
  lever.traverse((o) => {
    o.castShadow = true;
  });
  root.add(lever);
  candles(B, R.x0 + 0.3, 0, lz + 0.9, 3);
  leverIt = {
    pos: new THREE.Vector3(R.x0 + 0.9, 0, lz),
    radius: 1.7,
    label: 'Pull the lever',
    enabled: true,
    use: () => {
      leverIt.enabled = false;
      leverT = 0;
      sfx.clang();
    },
  };
  interactables.push(leverIt);
  // a carved warning beside the gate
  S.box(1.5, 0.9, 0.1, 0x9a9488, -5.2, 2.6, R.z0 + 0.06);
  for (let i = 0; i < 4; i++) B.box(rr(0.8, 1.2), 0.05, 0.02, 0x2a2620, -5.2, 2.85 - i * 0.16, R.z0 + 0.12);
  interactables.push({
    pos: new THREE.Vector3(-5.2, 0, R.z0 + 1.2),
    radius: 1.5,
    label: 'Read the carving',
    enabled: true,
    use: () =>
      readText(
        'BEYOND THIS GATE SLEEPS ALDRIC, SWORN OF THE EMBER WATCH.\nRAISE IT AND YOU RAISE HIM.\nLET HIS OATH BE ENDED BY A WORTHIER BLADE.',
        'Carved over the gate',
      ),
  });
  // an adventurer who made it this far, slumped by the wall
  bonePile(B, 5.9, 0, -468.4, 0.45, 7);
  skull(B, 6.25, 0.5, -468.1, -1.9, 1, 0.4);
  B.add(new THREE.BoxGeometry(0.06, 0.02, 0.5), 0x8a8a90, { x: 5.4, y: 0.02, z: -469.1 }, [0, 1.1, 0]);
  B.add(new THREE.BoxGeometry(0.3, 0.38, 0.12), 0x5a3a24, { x: 6.3, y: 0.2, z: -468.9 }, [0.2, 0.3, 0]);
  cornerWebs(R, R.h - 0.6);
  for (const s of [-1, 1])
    webs.corner(
      new THREE.Vector3(s * (DOOR_W / 2 + 0.05), DOOR_SPRING + 0.8, R.z0 + 0.52),
      new THREE.Vector3(-s, 0.2, 0).normalize(),
      new THREE.Vector3(0, -1, 0),
      0.8,
      1.0,
    );
}

function mergeParts(parts: THREE.BufferGeometry[]) {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [],
    nor: number[] = [];
  for (const p of parts) {
    const q = p.index ? p.toNonIndexed() : p;
    const a = q.attributes.position.array,
      n = q.attributes.normal.array;
    for (let i = 0; i < a.length; i++) {
      pos.push(a[i]);
      nor.push(n[i]);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** Sir Aldric's tomb: dais, broken sarcophagus, rune circle, banners, his coffer. */
let aldric: Enemy;
let chestIt: Interactable;
let chestOpened = false;
const wisps: { p: THREE.Vector3; a: number; r: number; h: number; s: number }[] = [];
let wispPts: THREE.Points;

function buildTomb() {
  const R = TOMB;
  room(R, { s: 0 });
  const PZ = [-483, -488, -493];
  pilastersZ(R.x0, 1, PZ, R.h - 0.6);
  pilastersZ(R.x1, -1, PZ, R.h - 0.6);
  for (const z of PZ) {
    S.box(W(R), 0.5, 0.6, TRIM, 0, R.h - 0.25, z);
    for (const s of [-1, 1]) runeBox(0.04, 4.6, 0.09, s * (R.x1 - 0.38), 3.1, z);
  }
  S.box(0.6, 0.5, R.z1 - R.z0, TRIM, 0, R.h - 0.25, (R.z0 + R.z1) / 2);
  S.cyl(0.55, 0.4, 0.5, 8, 0x8a8276, 0, R.h - 0.6, -488);
  runeBox(0.5, 0.04, 0.5, 0, R.h - 0.86, -488, 0, Math.PI / 4);
  // dais and steps
  block(9.2, 0.5, 6.2, 0, 0.25, -493.6, 0x857f74);
  block(9.2, 0.25, 0.7, 0, 0.125, -490.15, 0x8a8478);
  S.box(9.4, 0.08, 6.4, TRIM, 0, 0.5, -493.6);
  // the sarcophagus, lid shoved aside from within
  const sz = -493.8,
    sy = 0.5;
  block(1.4, 1.0, 2.6, 0, sy + 0.5, sz, 0x8a8478);
  S.box(1.56, 0.18, 2.76, TRIM, 0, sy + 0.09, sz);
  S.box(1.5, 0.12, 2.7, TRIM, 0, sy + 0.94, sz);
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++) S.box(0.04, 0.5, 0.62, 0x6e685e, s * 0.71, sy + 0.5, sz - 0.8 + k * 0.8);
  B.box(1.08, 0.04, 2.28, DARK, 0, sy + 1.0, sz);
  B.box(1.0, 0.02, 2.2, hdr(0x3a8cff, 0.7), 0, sy + 0.92, sz, 0, true);
  const lidYaw = 0.28;
  S.add(new THREE.BoxGeometry(1.5, 0.2, 2.75), 0x938c80, { x: 0.62, y: sy + 1.12, z: sz + 0.2 }, [0.02, lidYaw, -0.08]);
  // his effigy on the lid: a knight with his sword on his breast
  const ex = 0.62,
    ez = sz + 0.2,
    ey = sy + 1.25;
  const E = (lz: number) => ({ x: ex + Math.sin(lidYaw) * lz, y: ey - 0.03 * lz * 0, z: ez + Math.cos(lidYaw) * lz });
  S.add(new THREE.CapsuleGeometry(0.26, 1.4, 4, 8), 0x9a9488, E(-0.1), [Math.PI / 2, lidYaw, 0], {
    x: 1,
    y: 1,
    z: 0.55,
  });
  S.add(new THREE.SphereGeometry(0.2, 10, 8), 0x9a9488, E(0.98), [0, lidYaw, 0], { x: 1, y: 0.8, z: 1.1 });
  S.add(new THREE.BoxGeometry(0.08, 0.05, 1.3), 0xa8a296, { ...E(0.05), y: ey + 0.15 }, [0, lidYaw, 0]);
  S.add(new THREE.BoxGeometry(0.4, 0.06, 0.07), 0xa8a296, { ...E(0.6), y: ey + 0.16 }, [0, lidYaw, 0]);
  // a broken corner of the lid on the dais
  S.add(new THREE.BoxGeometry(0.6, 0.2, 0.5), 0x938c80, { x: -1.3, y: sy + 0.1, z: sz - 1.6 }, [0.1, 0.7, 0.15]);
  S.add(new THREE.DodecahedronGeometry(0.16, 0), 0x938c80, { x: -1.0, y: sy + 0.1, z: sz - 0.9 });
  // candelabra either side
  for (const s of [-1, 1]) {
    const x = s * 2.7,
      z = -491.6;
    B.cyl(0.035, 0.05, 1.7, 6, IRON, x, sy + 0.85, z);
    B.cyl(0.25, 0.3, 0.05, 8, IRON, x, sy + 0.03, z);
    B.add(new THREE.TorusGeometry(0.3, 0.025, 4, 12, Math.PI), IRON, { x, y: sy + 1.7, z }, [0, 0, Math.PI]);
    for (const dx of [-0.3, 0, 0.3]) {
      B.cyl(0.06, 0.04, 0.05, 6, IRON, x + dx, sy + 1.72 + (dx === 0 ? 0.12 : 0), z);
      candle(B, x + dx, sy + 1.74 + (dx === 0 ? 0.12 : 0), z, rr(0.22, 0.32), 0.04);
    }
    lightAt(new THREE.Vector3(x, sy + 2.3, z), 0xffa050, 6, 9);
    candles(B, s * 1.4, sy, -490.9, 4, 0.25);
  }
  // the rune circle before the dais
  const rc = new THREE.Vector3(0, 0.012, -484.8);
  for (const [r0, w] of [
    [3.3, 0.07],
    [2.85, 0.05],
    [1.2, 0.05],
  ] as const) {
    const ring = new THREE.RingGeometry(r0 - w, r0, 64).rotateX(-Math.PI / 2).translate(rc.x, rc.y, rc.z);
    runeGeos.push(ring);
  }
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2,
      a1 = a0 + (Math.PI * 2) / 3;
    const p0 = new THREE.Vector3(Math.cos(a0) * 2.85, 0, Math.sin(a0) * 2.85),
      p1 = new THREE.Vector3(Math.cos(a1) * 2.85, 0, Math.sin(a1) * 2.85);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    runeBox(
      p0.distanceTo(p1),
      0.004,
      0.045,
      rc.x + mid.x,
      rc.y,
      rc.z + mid.z,
      0,
      -Math.atan2(p1.z - p0.z, p1.x - p0.x),
    );
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1,
      r = 3.07;
    const x = rc.x + Math.cos(a) * r,
      z = rc.z + Math.sin(a) * r;
    runeBox(0.04, 0.004, 0.26, x, rc.y, z, 0, -a + (i % 3) * 0.4);
    runeBox(
      0.16,
      0.004,
      0.035,
      x + Math.cos(a) * 0.05,
      rc.y,
      z + Math.sin(a) * 0.05,
      0,
      -a + Math.PI / 2 + (i % 2) * 0.5,
    );
  }
  lightAt(new THREE.Vector3(0, 1.3, rc.z), 0x5aa8ff, 9, 12, true);
  // tattered banners of the Ember Watch between the pilasters
  for (const s of [-1, 1])
    for (const z of [-485.5, -490.5]) {
      const x = s * (R.x1 - 0.12);
      B.add(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 5), IRON, { x: x - s * 0.06, y: 6.62, z }, [Math.PI / 2, 0, 0]);
      const strips = 7;
      for (let k = 0; k < strips; k++) {
        const len = rr(2.4, 3.4) - Math.abs(k - 3) * 0.12;
        const zz = z - 0.66 + (k + 0.5) * (1.32 / strips);
        B.box(
          0.03,
          len,
          1.32 / strips + 0.005,
          k === 0 || k === strips - 1 ? 0x8a6a2a : 0x4a1414,
          x - s * 0.04,
          6.55 - len / 2,
          zz,
          0,
        );
      }
      B.box(0.035, 0.5, 0.5, 0x9a7a3a, x - s * 0.06, 5.5, z, Math.PI / 4);
      B.add(
        new THREE.BoxGeometry(0.04, 0.3, 0.3),
        hdr(0xff8a3a, 0.9),
        { x: x - s * 0.08, y: 5.5, z },
        [Math.PI / 4, 0, 0],
        undefined,
        true,
      );
    }
  // stone coffins of his men along the walls
  for (const [x, z] of [
    [-8.2, -481.4],
    [8.2, -481.4],
    [-8.2, -495.4],
  ] as const) {
    block(1.0, 0.75, 2.2, x, 0.375, z, 0x7e786e);
    S.box(1.12, 0.16, 2.32, 0x8e887c, x, 0.83, z);
    if (rand() < 0.7) candles(B, x, 0.91, z + rr(-0.5, 0.5), 3, 0.2);
  }
  // a collapse in the north-east corner, roots through the crack
  for (let i = 0; i < 14; i++) {
    const s = rr(0.25, 0.75);
    S.add(new THREE.DodecahedronGeometry(s, 0), stone(), { x: rr(6.4, 9.4), y: s * 0.5, z: rr(-496.5, -492.5) }, [
      rand() * 3,
      rand() * 3,
      0,
    ]);
  }
  staticBox(8, 0.6, -494.5, 1.6, 0.6, 2);
  roots(B, 7.8, R.h, -494.6, 9, 3.4);
  for (const [x, z, r, n] of [
    [-7, -486.4, 0.6, 8],
    [6.4, -484.2, 0.5, 6],
    [-3.6, -480.6, 0.4, 5],
    [2.2, -489.2, 0.4, 4],
  ] as const)
    bonePile(B, x, 0, z, r, n);
  cornerWebs(R, R.h - 0.6);
  // the coffer, and its keeper
  const cp = new THREE.Vector3(0, 0, -488.75);
  chestIt = chest(
    cp.x,
    cp.z,
    0,
    () => {
      chestOpened = true;
      rewards.loot(cp, 250, 2)();
      rewards.might(1.1)();
      quest.barrow = true;
      saveGame();
      setTimeout(() => ui.banner('The Barrow is Quiet', "Sir Aldric's oath is ended"), 1400);
    },
    "Open Sir Aldric's coffer",
  );
  // blue spirit motes drifting over the circle
  for (let i = 0; i < 14; i++)
    wisps.push({
      p: new THREE.Vector3(),
      a: rand() * 6.3,
      r: rr(0.6, 3.4),
      h: rr(0.3, 2.6),
      s: rr(0.15, 0.45) * (rand() < 0.5 ? -1 : 1),
    });
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(wisps.length * 3), 3));
  wispPts = new THREE.Points(wg, glowPointsMaterial(new THREE.Color(0.5, 1.1, 2.4), 0.12, 10));
  wispPts.frustumCulled = false;
  root.add(wispPts);
}

// ======================================================================
// Enemies
// ======================================================================
function spawnAll() {
  const at = (kind: Parameters<typeof spawnEnemy>[0], x: number, z: number, opts: SpawnOpts = {}) =>
    spawnEnemy(kind, x, z, { y: CRYPT.floor, elite: false, ...opts });
  // the niches: two of the dead keep watch
  at('skeleton', -0.8, -419.5);
  at('skeleton', 1.0, -422.8);
  // the ossuary: they claw up through the bones as you cross; a shield-bearer and an archer hold the far side
  at('ghoul', -2.6, -432.5, { buried: true });
  at('ghoul', 3.2, -436.5, { buried: true });
  at('ghoul', -1.4, -440.2, { buried: true });
  at('shieldSkel', 0.5, -442.8);
  at('archer', 8.2, -442.6);
  // the antechamber
  at('skeleton', -2.2, -472.5);
  at('mage', 3.2, -476.2);
  at('wraith', 0, -469.5);
  // Sir Aldric, the Unquiet: dormant before his broken tomb until you come close
  const e = at('shieldSkel', 0, -484.8, { elite: true, dormant: true });
  // a shield knight's moveset: keep the fight tight (800 hp) and unstaggerable like the other bosses
  e.def = { ...e.def, respawn: 0, poise: 1, boss: ['Sir Aldric', 'The Unquiet'] };
  e.grow(1.45);
  e.maxHp = e.hp = Math.round(e.maxHp * 4);
  e.dmgMult = 1.6;
  e.yaw = 0;
  aldric = e;
}

// ======================================================================
// Entering and leaving
// ======================================================================
let busy = false;
function travel(x: number, z: number, yaw: number, after?: () => void) {
  if (busy || game.mode !== 'play') return;
  busy = true;
  game.mode = 'menu';
  ui.prompt(null);
  ui.fade(true);
  sfx.roll();
  setTimeout(() => {
    game.player.teleport(x, z, yaw);
    cam.yaw = yaw;
    cam.pitch = 0.22;
    snapCamera();
    const d = dog;
    if (d) {
      const r = yaw + Math.PI * 0.75;
      d.teleport(x + Math.sin(r) * 1.6, z + Math.cos(r) * 1.6);
    }
    refreshInside(true);
    after?.();
  }, 700);
  setTimeout(() => {
    ui.fade(false);
    if (game.mode === 'menu') game.mode = 'play';
    busy = false;
  }, 1050);
}

function buildEntrance() {
  const d = mausoleumDoor;
  interactables.push({
    pos: d.pos.clone(),
    radius: 2.3,
    label: 'Descend into the barrow',
    enabled: true,
    use: () =>
      travel(CRYPT_ENTRY.x, CRYPT_ENTRY.z, CRYPT_ENTRY.yaw, () => {
        setTimeout(
          () =>
            ui.banner(
              'The Barrow of Hollow Rest',
              quest.barrow ? 'Sir Aldric sleeps at last' : 'Where the Ember Watch buried its knight',
            ),
          500,
        );
      }),
  });
  interactables.push({
    pos: CRYPT_EXIT.clone(),
    radius: 1.9,
    label: 'Climb back to the surface',
    enabled: true,
    use: () => {
      const out = d.pos.clone().add(new THREE.Vector3(Math.sin(d.yaw), 0, Math.cos(d.yaw)).multiplyScalar(3.6));
      travel(out.x, out.z, d.yaw);
    },
  });
}

// ======================================================================
// Darkness: swap the outdoor light for the crypt's while the player is inside
// ======================================================================
const env = {
  inside: false,
  base: null as null | {
    sun: number;
    hemi: number;
    hc: THREE.Color;
    hg: THREE.Color;
    env: number;
    fc: THREE.Color;
    near: number;
    far: number;
  },
  hemi: null as THREE.HemisphereLight | null,
};
const IN = {
  hemi: 0.26,
  hc: new THREE.Color(0x6a7890),
  hg: new THREE.Color(0x2a2018),
  env: 0.05,
  fc: new THREE.Color(0x080706),
  near: 3,
  far: 34,
};

function applyEnv(k: number) {
  const b = env.base!,
    fog = scene.fog as THREE.Fog | null;
  sun.intensity = b.sun * (1 - k);
  if (env.hemi) {
    env.hemi.intensity = b.hemi + (IN.hemi - b.hemi) * k;
    env.hemi.color.lerpColors(b.hc, IN.hc, k);
    env.hemi.groundColor.lerpColors(b.hg, IN.hg, k);
  }
  scene.environmentIntensity = b.env + (IN.env - b.env) * k;
  if (fog) {
    fog.color.lerpColors(b.fc, IN.fc, k);
    fog.near = b.near + (IN.near - b.near) * k;
    fog.far = b.far + (IN.far - b.far) * k;
  }
}

function refreshInside(force = false) {
  const p = game.player?.position;
  if (!p || !env.base) return;
  const now = inCrypt(p.x, p.z);
  if (now === env.inside && !force) return;
  env.inside = now;
  root.visible = now;
  applyEnv(now ? 1 : 0);
  // the barrow is fully enclosed: stop drawing the overworld (terrain, grass, trees, town...) meanwhile
  hideOutside(now ? CRYPT_BOX : null, [root]);
}
const CRYPT_BOX = new THREE.Box3(
  new THREE.Vector3(CRYPT.x0 - 2, -50, CRYPT.z0 - 2),
  new THREE.Vector3(CRYPT.x1 + 2, 100, CRYPT.z1 + 2),
);

// ======================================================================
// Dust motes: wrap around the player on the GPU, glint near the lit flames
// ======================================================================
let motes: THREE.Points;
const moteU = {
  uTime: { value: 0 },
  uCenter: { value: new THREE.Vector3() },
  uScale: { value: window.innerHeight / 2 },
  uMap: { value: glowTexture },
  uLP: { value: Array.from({ length: POOL }, () => new THREE.Vector3()) },
  uLC: { value: Array.from({ length: POOL }, () => new THREE.Vector3()) },
};
function buildMotes() {
  const N = 900;
  const pos = new Float32Array(N * 3),
    seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos.set([rr(-12, 12), rr(0, 6.4), rr(-12, 12)], i * 3);
    seed[i] = rand();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: moteU,
    vertexShader: /* glsl */ `
      uniform float uTime, uScale;
      uniform vec3 uCenter;
      uniform vec3 uLP[${POOL}];
      uniform vec3 uLC[${POOL}];
      attribute float aSeed;
      varying vec3 vC;
      varying float vA;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.13 + aSeed * 40.0) * 0.7, uTime * (0.015 + aSeed * 0.03) + sin(uTime * 0.4 + aSeed * 20.0) * 0.15, cos(uTime * 0.11 + aSeed * 30.0) * 0.7);
        vec3 R = vec3(12.0, 3.2, 12.0);
        vec3 rel = mod(p - uCenter + R, 2.0 * R) - R;
        vec3 wp = uCenter + rel;
        vec3 light = vec3(0.0);
        for (int i = 0; i < ${POOL}; i++) { vec3 d = uLP[i] - wp; light += uLC[i] / (1.0 + dot(d, d) * 0.5); }
        vC = light * 0.045 + vec3(0.006, 0.005, 0.004);
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        float dist = -mv.z;
        gl_PointSize = clamp((0.022 + aSeed * 0.02) * uScale / max(dist, 0.01), 1.0, 5.0);
        vA = smoothstep(0.6, 2.2, dist) * (1.0 - smoothstep(9.0, 12.0, length(rel.xz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vC;
      varying float vA;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(vC * a * vA, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  motes = new THREE.Points(g, m);
  motes.frustumCulled = false;
  root.add(motes);
}

let halosMat: THREE.ShaderMaterial;
function buildHalos() {
  const g = new THREE.BufferGeometry().setFromPoints(halos);
  halosMat = glowPointsMaterial(new THREE.Color(1.3, 0.72, 0.28), 0.32, 22);
  const pts = new THREE.Points(g, halosMat);
  pts.frustumCulled = false;
  root.add(pts);
}

// ======================================================================
// Build
// ======================================================================
let built = false;
/** Build the barrow (geometry, colliders, lights, enemies, chest, the way in and out). Call once at startup, after buildFen() and after the player exists. */
export function buildCrypt() {
  if (built) return;
  built = true;
  buildHall();
  buildNiches();
  buildOssuary();
  buildTraps();
  buildAntechamber();
  buildTomb();
  // one slab under the whole barrow: whatever is inside the rect stands on the floor
  staticBox(
    (CRYPT.x0 + CRYPT.x1) / 2,
    CRYPT.floor - 0.5,
    (CRYPT.z0 + CRYPT.z1) / 2,
    (CRYPT.x1 - CRYPT.x0) / 2,
    0.5,
    (CRYPT.z1 - CRYPT.z0) / 2,
  );

  // flush the batches into the crypt group (so it can be hidden as a whole outside)
  const before = new Set(scene.children);
  S.build();
  B.build();
  for (const o of [...scene.children]) if (!before.has(o)) root.add(o);
  // ossuary skulls and bones, instanced
  const skullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const sk = new THREE.InstancedMesh(skullGeometry(), skullMat, skullM.length);
  skullM.forEach((m, i) => {
    sk.setMatrixAt(i, m);
    sk.setColorAt(i, new THREE.Color().setScalar(rr(0.72, 1.05)));
  });
  const bn = new THREE.InstancedMesh(boneEndGeometry(), skullMat, boneM.length);
  boneM.forEach((m, i) => {
    bn.setMatrixAt(i, m);
    bn.setColorAt(i, new THREE.Color().setScalar(rr(0.6, 1.0)));
  });
  for (const im of [sk, bn]) {
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    root.add(im);
  }
  const runes = new THREE.Mesh(mergeParts(runeGeos), runeMat);
  root.add(runes);
  root.add(webs.build());
  buildHalos();
  buildMotes();
  scene.add(root);
  root.visible = false;

  for (let i = 0; i < POOL; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 10, 1.6);
    scene.add(l);
    slots.push({ l, a: null, w: 0 });
  }
  env.hemi =
    (scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight) ?? null;
  const fog = scene.fog as THREE.Fog | null;
  env.base = {
    sun: sun.intensity,
    hemi: env.hemi?.intensity ?? 0,
    hc: env.hemi?.color.clone() ?? new THREE.Color(),
    hg: env.hemi?.groundColor.clone() ?? new THREE.Color(),
    env: scene.environmentIntensity,
    fc: fog?.color.clone() ?? new THREE.Color(),
    near: fog?.near ?? 90,
    far: fog?.far ?? 360,
  };
  spawnAll();
  buildEntrance();
}

// ======================================================================
// Update
// ======================================================================
let time = 0;
let restored = false;
/** Per frame: the darkness swap, light pool, traps, the gate, Aldric's coffer and the glowing bits. */
export function updateCrypt(dt: number) {
  if (!built) return;
  time += dt;
  // after a save loads: a finished barrow stays open and plundered
  if (!restored && game.mode === 'play') {
    restored = true;
    if (quest.barrow) {
      chestOpened = true;
      chestIt.enabled = false;
      leverIt.enabled = false;
      lever.rotation.z = -2.3;
      openGateNow();
    }
  }
  refreshInside();
  if (!env.inside) {
    for (const s of slots) {
      s.l.intensity = 0;
      s.a = null;
      s.w = 0;
    }
    return;
  }
  const p = game.player.position;

  // light pool: the flames nearest the player get the real lights, fading in and out as they swap
  const ranked = anchors
    .map((a) => ({ a, d: a.p.distanceToSquared(p) }))
    .sort((u, v) => u.d - v.d)
    .slice(0, POOL)
    .map((r) => r.a);
  for (const s of slots)
    if (s.a && !ranked.includes(s.a)) {
      s.w -= dt * 4;
      if (s.w <= 0) {
        s.a = null;
        s.w = 0;
      }
    }
  for (const a of ranked) {
    if (slots.some((s) => s.a === a)) continue;
    const free = slots.find((s) => !s.a);
    if (free) {
      free.a = a;
      free.w = 0;
      free.l.position.copy(a.p);
      free.l.color.copy(a.color);
      free.l.distance = a.dist;
    }
  }
  slots.forEach((s, i) => {
    if (!s.a) {
      s.l.intensity = 0;
      moteU.uLC.value[i].set(0, 0, 0);
      return;
    }
    if (ranked.includes(s.a)) s.w = Math.min(1, s.w + dt * 3);
    const a = s.a;
    const fl = a.cold
      ? 0.85 + Math.sin(time * 1.3 + a.seed) * 0.1 + Math.sin(time * 3.1 + a.seed) * 0.05
      : 0.82 +
        Math.sin(time * 13 + a.seed) * 0.07 +
        Math.sin(time * 7.3 + a.seed * 2) * 0.07 +
        Math.sin(time * 23 + a.seed * 3) * 0.04;
    const quiet = a.cold && aldric && !aldric.alive && a.p.z < -480 ? 0.35 : 1;
    s.l.intensity = a.i * fl * s.w * quiet;
    s.l.position.set(
      a.p.x + (a.cold ? 0 : Math.sin(time * 9 + a.seed) * 0.04),
      a.p.y,
      a.p.z + (a.cold ? 0 : Math.cos(time * 8 + a.seed) * 0.04),
    );
    moteU.uLP.value[i].copy(s.l.position);
    moteU.uLC.value[i].set(a.color.r, a.color.g, a.color.b).multiplyScalar(s.l.intensity);
  });
  moteU.uTime.value = time;
  moteU.uCenter.value.set(p.x, p.y + 3.2, p.z);
  halosMat.uniforms.uSize.value = 0.32 * (0.92 + Math.sin(time * 11) * 0.05 + Math.sin(time * 17.3) * 0.03);

  // runes breathe while he walks; dim once he is laid to rest
  const calm = aldric && !aldric.alive;
  const pulse = calm ? 0.35 : 0.8 + Math.sin(time * 1.4) * 0.2 + (aldric.engaged ? 0.35 : 0);
  runeMat.color.copy(hdr(0x4ab8ff, 2.2 * pulse));
  // spirit motes circling the rune circle
  const wp = wispPts.geometry.attributes.position as THREE.BufferAttribute;
  wisps.forEach((w, i) => {
    w.a += w.s * dt;
    wp.setXYZ(i, Math.cos(w.a) * w.r, w.h + Math.sin(time * 0.8 + i) * 0.25, -484.8 + Math.sin(w.a) * w.r);
  });
  wp.needsUpdate = true;
  wispPts.visible = !calm;

  updateTraps(dt);
  updateGate(dt);
  // the coffer stays sealed while its keeper stands
  if (!chestOpened) chestIt.enabled = !aldric.alive;
}

function updateTraps(dt: number) {
  const p = game.player.position;
  const onPlate = (x: number, z: number, y: number, pl: THREE.Mesh) =>
    Math.abs(x - pl.position.x) < 0.55 && Math.abs(z - pl.position.z) < 0.55 && y < 0.6;
  for (const b of bands) {
    if (b.state === 'idle') {
      let hit = game.player.alive && b.plates.some((pl) => onPlate(p.x, p.z, p.y, pl));
      if (!hit)
        for (const e of game.enemies)
          if (
            e.alive &&
            Math.abs(e.position.z - b.z) < 1 &&
            b.plates.some((pl) => onPlate(e.position.x, e.position.z, e.position.y, pl))
          ) {
            hit = true;
            break;
          }
      if (hit) {
        b.state = 'armed';
        b.t = 0.85;
        sfx.clang();
        for (const x of [-1.65, 0, 1.65]) {
          telegraph(new THREE.Vector3(x, 0, b.z), 1.08, 0.85, new THREE.Color(2.4, 0.4, 0.15));
          fx.dust(new THREE.Vector3(x, 0.05, b.z), 4);
        }
        plateGlyph.color.copy(hdr(0xff5a20, 2.5));
      }
    } else if (b.state === 'armed') {
      b.t -= dt;
      for (const pl of b.plates) pl.position.y = 0.0;
      if (b.t <= 0) {
        b.state = 'cool';
        b.t = 2.2;
        for (const x of [-1.65, 0, 1.65]) eruptSpikes(new THREE.Vector3(x, 0, b.z), 1.0, 'stone');
        sfx.slam();
        feel.addShake(0.35);
        if (game.player.alive && Math.abs(p.z - b.z) < 1.0 && Math.abs(p.x) < 2.7 && p.y < 1.3) {
          game.player.takeDamage(24, new THREE.Vector3(p.x, p.y, b.z + (p.z > b.z ? -1 : 1)), { unblockable: true });
        }
        for (const e of game.enemies) {
          if (!e.alive || e.state === 'dormant' || Math.abs(e.position.z - b.z) > 1.0 || Math.abs(e.position.x) > 2.7)
            continue;
          e.onHit({
            damage: 40,
            dir: new THREE.Vector3(0, 0, Math.sign(e.position.z - b.z) || 1),
            knock: 3,
            crit: false,
            heavy: true,
          });
        }
      }
    } else {
      b.t -= dt;
      if (b.t < 1.2) for (const pl of b.plates) pl.position.y = Math.min(0.035, pl.position.y + dt * 0.1);
      if (b.t <= 0) b.state = 'idle';
    }
  }
  const armed = bands.some((b) => b.state === 'armed');
  plateGlyph.color.lerp(hdr(0xff5a20, armed ? 2.5 : 0.35), Math.min(1, dt * 3));
}

function openGateNow() {
  gateT = 1;
  gate.position.y = 4.6;
  if (gateCol) {
    world.removeCollider(gateCol, false);
    gateCol = null;
  }
}

function updateGate(dt: number) {
  if (leverT >= 0 && leverT < 1) {
    leverT = Math.min(1, leverT + dt * 2.2);
    lever.rotation.z = -0.55 - leverT * leverT * 1.75;
    if (leverT >= 1) {
      gateT = 0;
      sfx.slam();
      feel.addShake(0.4);
      ui.toast('Somewhere ahead, chains grind and the gate begins to rise');
    }
  }
  if (gateT >= 0 && gateT < 1) {
    gateT = Math.min(1, gateT + dt / 3.2);
    const k = gateT < 0.5 ? 2 * gateT * gateT : 1 - (-2 * gateT + 2) ** 2 / 2;
    gate.position.y = k * 4.6 + Math.sin(gateT * 60) * 0.008 * (1 - gateT);
    if (Math.random() < dt * 14) fx.dust(new THREE.Vector3((Math.random() - 0.5) * 3.4, 4.6, ANTE.z0 - 0.6), 2);
    if (gateT > 0.4 && gateCol) {
      world.removeCollider(gateCol, false);
      gateCol = null;
    }
    if (gateT >= 1) {
      sfx.boom();
      feel.addShake(0.5);
    }
  }
}
