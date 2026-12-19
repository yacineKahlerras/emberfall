// A 1–2 storey half-timbered house (solid, not enterable), used by the town and the hamlet.
import * as THREE from 'three';
import { batch, hdrColor } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { rng, pick } from '../../core/math';
import { reserve } from '../nature';
import { smokeSpots } from './markers';
import { PLASTER, ROOFS, SHUTTERS, TIMBER, STONE, STONE_DARK, FLOWERS } from './palette';

/** Height of the stone footing, the ground floor and the upper floor. */
const FOOTING_HEIGHT = 0.6,
  GROUND_FLOOR_HEIGHT = 2.7,
  UPPER_FLOOR_HEIGHT = 2.4;

type HouseFrame = ReturnType<typeof houseFrame>;

/** Helpers that place batched parts in the house's local frame (lx across the front, lz towards the door). */
function houseFrame(x: number, z: number, rotY: number) {
  const cos = Math.cos(rotY),
    sin = Math.sin(rotY);
  const toWorld = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
  const box = (
    bw: number,
    bh: number,
    bd: number,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
    glow = false,
  ) => {
    const [px, pz] = toWorld(lx, lz);
    batch.box(bw, bh, bd, color, px, y, pz, rotY, glow);
  };
  const tilted = (
    bw: number,
    bh: number,
    bd: number,
    color: number,
    lx: number,
    y: number,
    lz: number,
    angle: number,
  ) => {
    const [px, pz] = toWorld(lx, lz);
    batch.add(new THREE.BoxGeometry(bw, bh, bd), color, { x: px, y, z: pz }, [0, rotY, angle]);
  };
  return { toWorld, box, tilted };
}

/** Builds a 1–2 storey half-timbered house. Front (door) faces local +Z. */
export function buildHouse(x: number, z: number, rotY: number, w: number, d: number, floors: 1 | 2, sign = false) {
  const plaster = pick(PLASTER),
    upperPlaster = pick(PLASTER),
    roofColor = pick(ROOFS),
    shutterColor = pick(SHUTTERS);
  const frame = houseFrame(x, z, rotY);
  const { top, outerW, outerD } = buildWallsAndFloors(frame, x, z, rotY, w, d, floors, plaster, upperPlaster);
  buildRoofAndChimney(frame, rotY, top, outerW, outerD, roofColor);
  buildWindows(frame, w, d, floors, outerW, outerD, shutterColor);
  buildFrontDoor(frame, rotY, d);

  const { box } = frame;
  const doorZ = d / 2;
  if (sign) {
    box(0.08, 0.08, 0.9, TIMBER, w / 2 - 0.1, FOOTING_HEIGHT + 2.6, doorZ + 0.45);
    box(0.05, 0.6, 0.75, pick(SHUTTERS), w / 2 - 0.1, FOOTING_HEIGHT + 2.2, doorZ + 0.65);
  }
  reserve(x, z, Math.max(outerW, outerD) * 0.8);
}

/**
 * Footing, ground floor (with its collider and corner posts) and, for two storeys, a jettied upper floor
 * with braces. Returns the height of the top of the walls and the outer width/depth the roof sits on.
 */
function buildWallsAndFloors(
  frame: HouseFrame,
  x: number,
  z: number,
  rotY: number,
  w: number,
  d: number,
  floors: 1 | 2,
  plaster: number,
  upperPlaster: number,
) {
  const { box, tilted } = frame;
  const base = FOOTING_HEIGHT,
    f1 = GROUND_FLOOR_HEIGHT,
    f2 = UPPER_FLOOR_HEIGHT;
  box(w + 0.35, base, d + 0.35, STONE, 0, base / 2, 0);
  box(w, f1, d, plaster, 0, base + f1 / 2, 0);
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  const totalHeight = base + f1 + (floors === 2 ? f2 : 0);
  staticBox(x, totalHeight / 2, z, w / 2 + 0.2, totalHeight / 2, d / 2 + 0.2, rotation);

  // corner posts and floor beam of the ground floor
  for (const [lx, lz] of [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ])
    box(0.22, f1, 0.22, TIMBER, lx, base + f1 / 2, lz);
  let top = base + f1;
  let outerW = w,
    outerD = d;
  if (floors === 2) {
    // upper floor juts out over the street (jettying)
    outerW = w + 0.5;
    outerD = d + 0.5;
    box(outerW + 0.12, 0.24, outerD + 0.12, TIMBER, 0, top + 0.12, 0);
    box(outerW, f2, outerD, upperPlaster, 0, top + f2 / 2 + 0.12, 0);
    for (const [lx, lz] of [
      [-outerW / 2, -outerD / 2],
      [outerW / 2, -outerD / 2],
      [-outerW / 2, outerD / 2],
      [outerW / 2, outerD / 2],
    ])
      box(0.2, f2, 0.2, TIMBER, lx, top + f2 / 2 + 0.12, lz);
    // decorative braces on front & back
    for (const side of [1, -1]) {
      const lz = (side * outerD) / 2 + side * 0.04;
      box(0.16, f2, 0.06, TIMBER, 0, top + f2 / 2 + 0.12, lz);
      tilted(0.12, f2 * 1.12, 0.06, TIMBER, -outerW / 4 - 0.2, top + f2 / 2 + 0.12, lz, 0.5);
      tilted(0.12, f2 * 1.12, 0.06, TIMBER, outerW / 4 + 0.2, top + f2 / 2 + 0.12, lz, -0.5);
      box(outerW, 0.14, 0.06, TIMBER, 0, top + f2 + 0.05, lz);
    }
    top += f2 + 0.12;
  } else {
    box(w + 0.1, 0.18, d + 0.1, TIMBER, 0, top, 0);
  }
  return { top, outerW, outerD };
}

/** The roof (generous overhang, ridge beam, gable timbers) and a smoking chimney. */
function buildRoofAndChimney(
  frame: HouseFrame,
  rotY: number,
  top: number,
  outerW: number,
  outerD: number,
  roofColor: number,
) {
  const { toWorld, box } = frame;
  // roof with generous overhang + ridge beam
  const roofHeight = Math.max(1.8, outerD * 0.5);
  const [roofX, roofZ] = toWorld(0, 0);
  batch.roof(outerW + 1.1, outerD + 1.3, roofHeight, roofColor, roofX, top, roofZ, rotY);
  box(outerW + 1.2, 0.16, 0.22, new THREE.Color(roofColor).multiplyScalar(0.7), 0, top + roofHeight - 0.02, 0);
  // gable timbers (triangle edge hints)
  for (const side of [1, -1]) {
    const [gx, gz] = toWorld(side * (outerW / 2 + 0.03), 0);
    batch.add(new THREE.BoxGeometry(0.06, 0.14, outerD * 0.9), TIMBER, { x: gx, y: top + 0.35, z: gz }, [0, rotY, 0]);
  }

  // chimney with smoke
  const [chimneyX, chimneyZ] = toWorld(outerW / 4, -outerD / 5);
  batch.box(0.7, roofHeight + 1.2, 0.7, STONE_DARK, chimneyX, top + roofHeight / 2 + 0.4, chimneyZ, rotY);
  batch.box(0.85, 0.15, 0.85, STONE, chimneyX, top + roofHeight + 1.05, chimneyZ, rotY);
  smokeSpots.push(new THREE.Vector3(chimneyX, top + roofHeight + 1.2, chimneyZ));
}

// windows with shutters and flower boxes
function buildWindows(
  frame: HouseFrame,
  w: number,
  d: number,
  floors: 1 | 2,
  outerW: number,
  outerD: number,
  shutterColor: number,
) {
  const { toWorld, box } = frame;
  const windowGlow = hdrColor(0xffb653, 2.4);
  const windowAt = (lx: number, y: number, side: number, faceD: number, flowers: boolean) => {
    const lz = (side * faceD) / 2;
    box(0.9, 1.05, 0.06, TIMBER, lx, y, lz + side * 0.03);
    box(0.68, 0.82, 0.06, windowGlow, lx, y, lz + side * 0.06, true);
    box(0.06, 0.82, 0.07, TIMBER, lx, y, lz + side * 0.07);
    for (const sx of [-1, 1]) box(0.34, 0.95, 0.05, shutterColor, lx + sx * 0.64, y, lz + side * 0.08);
    if (flowers) {
      box(0.95, 0.2, 0.26, TIMBER, lx, y - 0.6, lz + side * 0.16);
      for (let i = 0; i < 4; i++) {
        const [fx, fz] = toWorld(lx - 0.33 + i * 0.22, lz + side * 0.17);
        batch.add(new THREE.IcosahedronGeometry(0.1, 0), pick(FLOWERS), { x: fx, y: y - 0.43, z: fz });
      }
    }
  };
  for (const side of [1, -1]) {
    for (const lx of [-w / 3, w / 3]) windowAt(lx, FOOTING_HEIGHT + 1.5, side, d, side === 1);
    if (floors === 2)
      for (const lx of [-outerW / 3.2, outerW / 3.2])
        windowAt(lx, FOOTING_HEIGHT + GROUND_FLOOR_HEIGHT + 1.3, side, outerD, rng() < 0.6);
  }
}

// arched door, stone frame, step, lantern
function buildFrontDoor(frame: HouseFrame, rotY: number, d: number) {
  const { toWorld, box } = frame;
  const base = FOOTING_HEIGHT;
  const doorZ = d / 2;
  box(1.5, 2.25, 0.08, STONE, 0, base + 1.05, doorZ + 0.02);
  const [archX, archZ] = toWorld(0, doorZ + 0.03);
  batch.add(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 14), STONE, { x: archX, y: base + 2.15, z: archZ }, [
    Math.PI / 2,
    rotY,
    0,
  ]);
  box(1.1, 1.9, 0.1, 0x5c3a22, 0, base + 0.95, doorZ + 0.06);
  const [leafTopX, leafTopZ] = toWorld(0, doorZ + 0.07);
  batch.add(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 14), 0x5c3a22, { x: leafTopX, y: base + 1.9, z: leafTopZ }, [
    Math.PI / 2,
    rotY,
    0,
  ]);
  box(0.08, 0.08, 0.06, 0xd4af37, 0.35, base + 0.95, doorZ + 0.13);
  box(1.6, 0.3, 0.8, STONE, 0, base - 0.15, doorZ + 0.5);
  box(0.06, 0.4, 0.3, 0x2e2e33, 0.95, base + 2.0, doorZ + 0.15);
  box(0.24, 0.3, 0.24, hdrColor(0xffc46b, 3), 0.95, base + 1.75, doorZ + 0.28, true);
}
