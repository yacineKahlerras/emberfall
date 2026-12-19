/** The stone mausoleum in Hollow Rest's south-east corner: portico, gable roof, inscription and a black doorway. */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { reserve } from '../../nature';
import { fenStone, groundY, ignoreCam, randRange, randomPick, toWorld, yawQuaternion } from '../common';
import { mausoleumDoor } from './landmarks';
import { IRON_RUST } from './palette';

const STONE = 0x8c887e,
  TRIM = 0x7a766c,
  DARK = 0x050405;
const IVY_COLORS = [0x3a5230, 0x45603a, 0x34482a];

/** The mausoleum's local frame: origin on the ground at its centre, front (+Z local) facing `rotation`. */
interface MausoleumFrame {
  centerX: number;
  centerZ: number;
  ground: number;
  rotation: number;
  /** Local (x, z) to world (x, z). */
  toWorld: (localX: number, localZ: number) => [number, number];
  /** A masonry box at local (x, z), `y` above the ground; `isSolid` adds a collider. */
  box: (
    w: number,
    h: number,
    d: number,
    color: number,
    localX: number,
    y: number,
    localZ: number,
    isSolid?: boolean,
  ) => void;
}

function createFrame(centerX: number, centerZ: number, rotation: number): MausoleumFrame {
  const ground = groundY(centerX, centerZ);
  const frameToWorld = (localX: number, localZ: number) => toWorld(centerX, centerZ, rotation, localX, localZ);
  const box = (
    w: number,
    h: number,
    d: number,
    color: number,
    localX: number,
    y: number,
    localZ: number,
    isSolid = false,
  ) => {
    const [x, z] = frameToWorld(localX, localZ);
    fenStone.box(w, h, d, color, x, ground + y, z, rotation);
    if (isSolid) staticBox(x, ground + y, z, w / 2, h / 2, d / 2, yawQuaternion(rotation));
  };
  return { centerX, centerZ, ground, rotation, toWorld: frameToWorld, box };
}

function buildBody({ box }: MausoleumFrame) {
  box(5.8, 0.4, 6.6, TRIM, 0, 0.2, 0, true);
  box(2.9, 0.27, 0.4, TRIM, 0, 0.135, 3.5, true);
  box(2.9, 0.13, 0.4, TRIM, 0, 0.065, 3.9);
  box(4.6, 3.3, 4.8, STONE, 0, 2.05, -0.5, true);
  box(4.9, 0.25, 5.1, TRIM, 0, 3.72, -0.5);
  box(4.8, 0.22, 5.0, TRIM, 0, 0.51, -0.5);
}

// portico
function buildPortico({ box, toWorld: frameToWorld, ground }: MausoleumFrame) {
  for (const sideX of [-1.75, 1.75]) {
    const [x, z] = frameToWorld(sideX, 2.75);
    box(0.6, 0.22, 0.6, TRIM, sideX, 0.51, 2.75);
    fenStone.cyl(0.19, 0.23, 2.75, 10, STONE, x, ground + 1.99, z);
    box(0.6, 0.22, 0.6, TRIM, sideX, 3.43, 2.75);
    ignoreCam(staticBox(x, ground + 2, z, 0.23, 1.6, 0.23));
  }
  box(4.9, 0.5, 1.5, STONE, 0, 3.6, 2.45);
}

// roof: a stone gable over body and porch, a cross on the front peak, urns at the eaves
function buildRoof({ toWorld: frameToWorld, ground, rotation }: MausoleumFrame) {
  const [roofX, roofZ] = frameToWorld(0, -0.1);
  fenStone.roof(6.9, 5.4, 1.5, 0x67635b, roofX, ground + 3.84, roofZ, rotation + Math.PI / 2);
  const [crossX, crossZ] = frameToWorld(0, 3.0);
  fenStone.box(0.16, 0.75, 0.14, STONE, crossX, ground + 5.6, crossZ, rotation);
  fenStone.box(0.5, 0.14, 0.14, STONE, crossX, ground + 5.72, crossZ, rotation);
  for (const sideX of [-2.5, 2.5])
    for (const sideZ of [3.1, -3.3]) {
      const [urnX, urnZ] = frameToWorld(sideX, sideZ);
      fenStone.cyl(0.1, 0.17, 0.12, 8, TRIM, urnX, ground + 3.95, urnZ);
      fenStone.add(new THREE.SphereGeometry(0.2, 8, 6), STONE, { x: urnX, y: ground + 4.2, z: urnZ }, undefined, {
        x: 1,
        y: 1.2,
        z: 1,
      });
    }
}

// inscription over the portico: a pale plate with weathered letters
function buildInscription({ box, toWorld: frameToWorld, ground, rotation }: MausoleumFrame) {
  box(2.3, 0.32, 0.06, 0xa6a296, 0, 3.6, 3.22);
  for (let i = 0; i < 9; i++) {
    const [letterX, letterZ] = frameToWorld(-0.88 + i * 0.22, 3.26);
    batch.box(0.1, 0.15, 0.02, 0x3a3832, letterX, ground + 3.6, letterZ, rotation);
  }
}

// the doorway: black inside, framed in stone, a rusted grille hanging open
function buildDoorway({ box, toWorld: frameToWorld, ground, rotation }: MausoleumFrame) {
  const [doorX, doorZ] = frameToWorld(0, 1.93);
  mausoleumDoor.pos.set(doorX, ground, doorZ);
  mausoleumDoor.yaw = rotation;
  batch.box(1.5, 2.0, 0.06, DARK, doorX, ground + 1.4, doorZ, rotation);
  batch.add(
    new THREE.CylinderGeometry(0.75, 0.75, 0.06, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
    DARK,
    { x: doorX, y: ground + 2.4, z: doorZ },
    [0, rotation, 0],
  );
  for (const sideX of [-0.92, 0.92]) box(0.3, 2.85, 0.24, TRIM, sideX, 1.82, 2.0);
  box(0.3, 0.42, 0.26, TRIM, 0, 3.2, 2.0);
  const [hingeX, hingeZ] = frameToWorld(-0.75, 2.12);
  const swing = rotation + 0.9;
  for (let i = 0; i <= 7; i++) {
    const along = i * 0.2;
    batch.box(
      0.035,
      2.2,
      0.035,
      IRON_RUST,
      hingeX + Math.cos(swing) * along,
      ground + 1.5,
      hingeZ - Math.sin(swing) * along,
      swing,
    );
  }
  for (const y of [0.55, 1.5, 2.5])
    batch.box(
      1.42,
      0.05,
      0.05,
      IRON_RUST,
      hingeX + Math.cos(swing) * 0.7,
      ground + y,
      hingeZ - Math.sin(swing) * 0.7,
      swing,
    );
}

// cracks, a fallen urn, ivy creeping up one side
function buildDecay({ toWorld: frameToWorld, ground, rotation }: MausoleumFrame) {
  for (const [localX, y, height, angle] of [
    [1.6, 2.4, 1.1, 0.3],
    [-1.9, 1.6, 0.8, -0.4],
  ]) {
    const [crackX, crackZ] = frameToWorld(localX, 1.92);
    batch.add(new THREE.BoxGeometry(0.03, height, 0.02), 0x2a2824, { x: crackX, y: ground + y, z: crackZ }, [
      0,
      rotation,
      angle,
    ]);
  }
  const [urnX, urnZ] = frameToWorld(2.7, 3.9);
  fenStone.add(
    new THREE.CylinderGeometry(0.17, 0.11, 0.42, 8).rotateZ(Math.PI / 2),
    STONE,
    { x: urnX, y: groundY(urnX, urnZ) + 0.15, z: urnZ },
    [0, rotation + 0.6, 0],
  );
  for (let i = 0; i < 7; i++) {
    const [ivyX, ivyZ] = frameToWorld(2.32, randRange(-2.6, 1.6));
    const height = randRange(0.8, 2.8);
    batch.add(
      new THREE.IcosahedronGeometry(1, 1),
      randomPick(IVY_COLORS),
      { x: ivyX, y: ground + 0.4 + height / 2, z: ivyZ },
      [0, rotation + Math.PI / 2, 0],
      { x: randRange(0.5, 0.9), y: height / 2, z: 0.12 },
    );
  }
}

export function buildMausoleum(centerX: number, centerZ: number, rotation: number) {
  const frame = createFrame(centerX, centerZ, rotation);
  buildBody(frame);
  buildPortico(frame);
  buildRoof(frame);
  buildInscription(frame);
  buildDoorway(frame);
  buildDecay(frame);
  reserve(centerX, centerZ, 4.5);
}
