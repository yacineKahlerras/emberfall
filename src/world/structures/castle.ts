// Castle Ravenhold, north of town: curtain walls, corner towers, the gatehouse, the keep and the courtyard.
import * as THREE from 'three';
import { batch, stoneBatch } from '../../core/batch';
import { addSmokeSource } from '../../game/smoke';
import { staticCylinder } from '../../core/physics';
import { range, rng } from '../../core/math';
import { reserve } from '../nature';
import { CASTLE } from '../layout';
import { torch } from './flames';
import {
  CASTLE_WALL_THICKNESS,
  GATE_HALF_WIDTH,
  randomStoneColor,
  TRIM,
  DARK,
  WOOD,
  WOOD_DARK,
  SLATE,
  RED,
  GOLD,
  WINDOW_GLOW,
  archGeometry,
  curtainWall,
  roundTower,
} from './castle-kit';

// ---------- Castle ----------
export const castleTorchSpots: THREE.Vector3[] = [];

/** The keep: width (x), depth (z), height, and its centre's z offset from the castle centre. */
const KEEP_WIDTH = 26,
  KEEP_DEPTH = 14,
  KEEP_HEIGHT = 16,
  KEEP_OFFSET_Z = -14;

export function buildCastle() {
  const { x: cx, z: cz, half } = CASTLE;
  buildCurtainWalls();
  buildCornerTowers();
  buildGatehouse();
  buildKeepBody();
  buildKeepFront();
  // the great tower and a smaller one behind the keep
  const keepZ = cz + KEEP_OFFSET_Z;
  roundTower(cx + 10, keepZ - 4, 4, 26, -Math.PI / 2, 0xd4af37);
  roundTower(cx - 10, keepZ - 4, 3, 21, -Math.PI / 2, RED);
  buildCourtyardYard();
  buildCourtyardRuins();
  buildWallTorches();
  stoneBatch.build();
  reserve(cx, cz, half + 4);
}

/** The four curtain walls (the south one split by the gate), with stairs up to the walk inside the west wall. */
function buildCurtainWalls() {
  const { x: cx, z: cz, half } = CASTLE;
  const gate = GATE_HALF_WIDTH;
  curtainWall(cx - half, cz - half, cx + half, cz - half);
  const west = curtainWall(cx - half, cz - half, cx - half, cz + half);
  curtainWall(cx + half, cz - half, cx + half, cz + half);
  curtainWall(cx - half, cz + half, cx - gate - 2.5, cz + half, false);
  curtainWall(cx + gate + 2.5, cz + half, cx + half, cz + half, false);

  // stairs up to the wall walk along the inside of the west wall
  for (let i = 0; i < 14; i++) {
    const [px, pz] = west.pointAlongWall(0.62 + i * 0.016, -CASTLE_WALL_THICKNESS / 2 - 0.8);
    stoneBatch.box(1.6, (i + 1) * 0.64, 1.15, TRIM, px, ((i + 1) * 0.64) / 2, pz, west.rot);
  }
}

// --- round towers ---
function buildCornerTowers() {
  const { x: cx, z: cz, half } = CASTLE;
  roundTower(cx - half, cz - half, 4.6, 15, Math.PI * 0.75, RED);
  roundTower(cx + half, cz - half, 4.6, 15, Math.PI * 0.25, RED);
  roundTower(cx - half, cz + half, 4.6, 15, -Math.PI * 0.75, 0x2c4a8a);
  roundTower(cx + half, cz + half, 4.6, 15, -Math.PI * 0.25, 0x2c4a8a);
}

// --- gatehouse: twin drum towers, an arched passage, portcullis, drawbridge ---
function buildGatehouse() {
  const { x: cx, z: cz, half } = CASTLE;
  const gate = GATE_HALF_WIDTH;
  const gz = cz + half;
  for (const sx of [-1, 1]) roundTower(cx + sx * (gate + 3.4), gz + 1.2, 3.1, 13, sx > 0 ? -0.4 : Math.PI + 0.4, RED);
  stoneBatch.add(archGeometry(gate, 5.5, gate * 2 + 2, 5.4), randomStoneColor(), { x: cx, y: 6.2, z: gz });
  stoneBatch.box(gate * 2 + 2, 2.5, 5.4, randomStoneColor(), cx, 12.9, gz);
  for (let i = -3; i <= 3; i += 2) stoneBatch.box(1.1, 1.2, 0.8, randomStoneColor(), cx + i * 1.3, 14.7, gz + 2.4);
  // keystone + coat of arms over the arch
  stoneBatch.box(0.9, 1.3, 0.3, TRIM, cx, 10.9, gz + 2.75);
  batch.add(new THREE.CylinderGeometry(1.0, 1.0, 0.15, 6).rotateX(Math.PI / 2), RED, { x: cx, y: 12.9, z: gz + 2.8 });
  batch.add(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 12).rotateX(Math.PI / 2), GOLD, {
    x: cx,
    y: 12.9,
    z: gz + 2.86,
  });
  // portcullis, half raised
  for (let i = -3; i <= 3; i++) {
    batch.box(0.14, 3.6, 0.14, 0x2c2c30, cx + i * 1.15, 9.0, gz + 1.6);
    batch.cone(0.1, 0.35, 4, 0x2c2c30, cx + i * 1.15, 7.05, gz + 1.6);
  }
  for (const y of [8, 9.2, 10.4]) batch.box(gate * 2 - 0.2, 0.14, 0.14, 0x2c2c30, cx, y, gz + 1.6);
  // open gate doors and the lowered drawbridge with chains
  for (const sx of [-1, 1]) {
    batch.box(0.3, 6.5, gate - 0.2, WOOD_DARK, cx + sx * (gate - 0.3), 3.25, gz - 3 - gate / 2 + 0.3);
    for (const y of [1.2, 3.2, 5.2])
      batch.box(0.36, 0.2, gate - 0.3, 0x2c2c30, cx + sx * (gate - 0.3), y, gz - 3 - gate / 2 + 0.3);
    torch(cx + sx * (gate + 0.4), 4.2, gz + 2.9, true);
  }
  for (let i = 0; i < 9; i++)
    batch.box(gate * 2 - 0.4, 0.25, 0.9, i % 2 ? WOOD : 0x76553a, cx, 0.13, gz + 3.2 + i * 0.95);
  for (const sx of [-1, 1]) {
    const chainX = cx + sx * (gate - 0.6),
      y0 = 9.5,
      z0 = gz + 2.7,
      z1 = gz + 11.4;
    const len = Math.hypot(z1 - z0, y0 - 0.3);
    batch.add(
      new THREE.CylinderGeometry(0.06, 0.06, len, 4),
      0x3a3a3e,
      { x: chainX, y: (y0 + 0.3) / 2, z: (z0 + z1) / 2 },
      [Math.atan2(z1 - z0, y0 - 0.3), 0, 0],
    );
  }
  // banners on the gatehouse
  for (const sx of [-1, 1]) {
    const bannerX = cx + sx * (gate + 3.4),
      bannerZ = gz + 4.35;
    batch.box(1.6, 4.4, 0.08, RED, bannerX, 7.4, bannerZ);
    batch.add(
      new THREE.CylinderGeometry(0.01, 0.8, 0.9, 3)
        .rotateZ(Math.PI)
        .rotateY(Math.PI / 6)
        .scale(1, 1, 0.05),
      RED,
      { x: bannerX, y: 4.75, z: bannerZ },
    );
    batch.box(0.75, 0.75, 0.1, GOLD, bannerX, 8.3, bannerZ + 0.03);
    batch.box(1.8, 0.14, 0.14, WOOD_DARK, bannerX, 9.65, bannerZ);
  }
}

// --- the keep ---
/** The keep's block: plinth, buttresses, parapet and crenellations, roof, corner bartizans and chimneys. */
function buildKeepBody() {
  const { x: cx, z: cz } = CASTLE;
  const kz = cz + KEEP_OFFSET_Z;
  const KW = KEEP_WIDTH,
    KD = KEEP_DEPTH,
    KH = KEEP_HEIGHT;
  stoneBatch.box(KW + 2, 1.6, KD + 2, TRIM, cx, 0.8, kz);
  stoneBatch.solidBox(KW, KH, KD, randomStoneColor(), cx, KH / 2, kz);
  stoneBatch.box(KW + 0.4, 0.35, KD + 0.4, TRIM, cx, KH * 0.55, kz);
  // buttresses
  for (const bx of [-KW / 2, -6.5, 6.5, KW / 2]) {
    stoneBatch.box(1.4, KH * 0.8, 1.4, randomStoneColor(), cx + bx, KH * 0.4, kz + KD / 2 + 0.5);
    stoneBatch.box(1.4, KH * 0.8, 1.4, randomStoneColor(), cx + bx, KH * 0.4, kz - KD / 2 - 0.5);
  }
  // machicolated parapet + crenellations
  stoneBatch.box(KW + 1.2, 1.0, KD + 1.2, TRIM, cx, KH + 0.2, kz);
  for (let i = 0; i < 17; i += 2) {
    const x = cx - KW / 2 + 0.2 + (i / 16) * (KW - 0.4);
    for (const zz of [kz + KD / 2 + 0.35, kz - KD / 2 - 0.35])
      stoneBatch.box(1.1, 1.3, 0.6, randomStoneColor(), x, KH + 1.35, zz);
  }
  for (let i = 0; i < 9; i += 2) {
    const z = kz - KD / 2 + 0.2 + (i / 8) * (KD - 0.4);
    for (const xx of [cx + KW / 2 + 0.35, cx - KW / 2 - 0.35])
      stoneBatch.box(0.6, 1.3, 1.1, randomStoneColor(), xx, KH + 1.35, z);
  }
  batch.roof(KW - 2, KD - 2, 6, SLATE, cx, KH + 0.6, kz, 0);
  // corner bartizans with little roofs
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const bx = cx + sx * (KW / 2 + 0.3),
      bz = kz + sz * (KD / 2 + 0.3);
    stoneBatch.cyl(1.4, 0.4, 1.6, 10, TRIM, bx, KH - 1, bz);
    stoneBatch.cyl(1.4, 1.4, 3.4, 10, randomStoneColor(), bx, KH + 1.5, bz);
    batch.cone(1.7, 3.2, 10, SLATE, bx, KH + 4.8, bz);
    batch.box(0.4, 0.9, 0.1, WINDOW_GLOW, bx, KH + 1.6, bz + sz * 1.42, 0, true);
  }
  // chimneys with smoke
  for (const sx of [-7, 7]) {
    stoneBatch.box(1.4, 4, 1.4, randomStoneColor(), cx + sx, KH + 3.5, kz - 2);
    addSmokeSource(new THREE.Vector3(cx + sx, KH + 6.2, kz - 2));
  }
}

/** The keep's south face: arched windows, the grand door and its steps, banners and torches. */
function buildKeepFront() {
  const { x: cx, z: cz } = CASTLE;
  const kz = cz + KEEP_OFFSET_Z;
  const KD = KEEP_DEPTH;
  // tall arched windows in two rows with stone frames
  const archWindow = (x: number, y: number, z: number, w: number, h: number) => {
    stoneBatch.box(w + 0.5, h + 0.4, 0.3, TRIM, x, y, z);
    batch.box(w, h, 0.1, WINDOW_GLOW, x, y - 0.1, z + 0.12, 0, true);
    batch.add(
      new THREE.CylinderGeometry(w / 2, w / 2, 0.1, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
      WINDOW_GLOW,
      { x, y: y + h / 2 - 0.1, z: z + 0.12 },
      undefined,
      undefined,
      true,
    );
    stoneBatch.box(w + 0.7, 0.2, 0.55, TRIM, x, y - h / 2 - 0.25, z + 0.1);
    batch.box(0.08, h, 0.12, DARK, x, y - 0.1, z + 0.14);
  };
  for (const x of [-10, -3.5, 3.5, 10]) archWindow(cx + x, 11.6, kz + KD / 2 + 0.02, 1.2, 2.4);
  for (const x of [-10, 10]) archWindow(cx + x, 5.2, kz + KD / 2 + 0.02, 1.0, 2.0);
  // grand door: arch, studded doors, steps
  stoneBatch.add(archGeometry(2.1, 1.6, 6.2, 1.2), TRIM, { x: cx, y: 4.6, z: kz + KD / 2 + 0.3 });
  stoneBatch.box(1.0, 4.6, 1.2, TRIM, cx - 2.6, 2.3, kz + KD / 2 + 0.3);
  stoneBatch.box(1.0, 4.6, 1.2, TRIM, cx + 2.6, 2.3, kz + KD / 2 + 0.3);
  batch.box(4.2, 4.6, 0.25, WOOD_DARK, cx, 2.3, kz + KD / 2 + 0.05);
  batch.add(
    new THREE.CylinderGeometry(2.1, 2.1, 0.25, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
    WOOD_DARK,
    { x: cx, y: 4.6, z: kz + KD / 2 + 0.05 },
  );
  batch.box(0.1, 6.6, 0.3, DARK, cx, 3.3, kz + KD / 2 + 0.12);
  for (let i = 0; i < 4; i++)
    for (const sx of [-1, 1])
      batch.add(new THREE.SphereGeometry(0.09, 6, 4), 0x2c2c30, {
        x: cx + sx * 1.2,
        y: 0.9 + i * 1.1,
        z: kz + KD / 2 + 0.2,
      });
  for (let i = 0; i < 3; i++)
    stoneBatch.box(7 - i * 0.6, 0.3, 1.2, TRIM, cx, 0.15 + i * 0.3, kz + KD / 2 + 2.6 - i * 0.6);
  for (const sx of [-1, 1]) {
    batch.box(2.2, 6, 0.1, RED, cx + sx * 6.2, 9, kz + KD / 2 + 0.6);
    batch.add(
      new THREE.CylinderGeometry(0.01, 1.1, 1.2, 3)
        .rotateZ(Math.PI)
        .rotateY(Math.PI / 6)
        .scale(1, 1, 0.05),
      RED,
      { x: cx + sx * 6.2, y: 5.4, z: kz + KD / 2 + 0.6 },
    );
    batch.box(0.9, 0.9, 0.12, GOLD, cx + sx * 6.2, 10.4, kz + KD / 2 + 0.65);
    batch.box(2.5, 0.16, 0.16, WOOD_DARK, cx + sx * 6.2, 12.1, kz + KD / 2 + 0.6);
    torch(cx + sx * 3.4, 3.6, kz + KD / 2 + 0.9, true);
  }
}

// --- courtyard ---
/** Paving, the well, training dummies, weapon racks and the lean-to sheds against the east wall. */
function buildCourtyardYard() {
  const { x: cx, z: cz, half } = CASTLE;
  stoneBatch.box(half * 2 - 6, 0.1, half * 2 - 8, 0x958f85, cx, 0.04, cz + 3); // flagstone paving
  // well
  stoneBatch.cyl(1.3, 1.4, 1.0, 14, TRIM, cx - 14, 0.5, cz + 16);
  batch.cyl(1.05, 1.05, 0.05, 14, 0x23384a, cx - 14, 0.75, cz + 16);
  for (const sx of [-1, 1]) batch.box(0.18, 2.6, 0.18, WOOD, cx - 14 + sx * 1.2, 1.8, cz + 16);
  batch.roof(3.2, 2.2, 1.0, 0x6b3a2a, cx - 14, 3.1, cz + 16, 0);
  batch.cyl(0.08, 0.08, 2.4, 6, WOOD_DARK, cx - 14, 2.6, cz + 16);
  staticCylinder(cx - 14, 0.5, cz + 16, 0.5, 1.4);
  reserve(cx - 14, cz + 16, 2);
  // training dummies
  for (let i = 0; i < 3; i++) {
    const dx = cx + 13 + i * 2.6,
      dz = cz + 18;
    batch.box(0.16, 1.9, 0.16, WOOD, dx, 0.95, dz);
    batch.box(1.4, 0.14, 0.14, WOOD, dx, 1.4, dz);
    batch.add(new THREE.CapsuleGeometry(0.3, 0.5, 3, 8), 0xc8b088, { x: dx, y: 1.3, z: dz });
    batch.add(new THREE.SphereGeometry(0.22, 8, 6), 0xc8b088, { x: dx, y: 2.0, z: dz });
  }
  // weapon racks
  for (const rackZ of [cz + 6, cz + 10]) {
    const rackX = cx + half - 4;
    batch.box(0.15, 1.6, 2.4, WOOD_DARK, rackX, 0.8, rackZ);
    batch.box(0.25, 0.12, 2.6, WOOD_DARK, rackX, 1.3, rackZ);
    for (let i = 0; i < 5; i++) {
      batch.cyl(0.03, 0.03, 2.4, 5, WOOD, rackX - 0.15, 1.2, rackZ - 1 + i * 0.5);
      batch.cone(0.07, 0.3, 4, 0xb0b8c0, rackX - 0.15, 2.55, rackZ - 1 + i * 0.5);
    }
  }
  // lean-to sheds against the east wall, crates and barrels
  for (let i = 0; i < 3; i++) {
    const shedZ = cz - 2 - i * 7;
    const shedX = cx + half - CASTLE_WALL_THICKNESS / 2 - 2.4;
    for (const dz of [-2.6, 2.6]) batch.box(0.2, 3, 0.2, WOOD, shedX - 2, 1.5, shedZ + dz);
    batch.add(new THREE.BoxGeometry(4.6, 0.15, 6), 0x6b3a2a, { x: shedX - 0.1, y: 3.3, z: shedZ }, [0, 0, -0.35]);
    batch.box(1, 1, 1, 0x9a7044, shedX, 0.5, shedZ - 1.4, 0.2);
    batch.box(0.8, 0.8, 0.8, 0x8a6038, shedX - 0.3, 1.4, shedZ - 1.3, 0.5);
    batch.cyl(0.42, 0.42, 1, 10, 0x7a5233, shedX + 0.2, 0.5, shedZ + 1.2);
    batch.box(1.2, 0.8, 0.8, 0xd4b85a, shedX - 0.2, 0.4, shedZ + 0.2); // hay bale
  }
}

/** Broken pillars and rubble along the sides of the courtyard, and scaffolding on the damaged north wall. */
function buildCourtyardRuins() {
  const { x: cx, z: cz, half } = CASTLE;
  const thick = CASTLE_WALL_THICKNESS;
  // broken pillars along the sides, fallen drums and rubble: the arena stays open
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const px = cx + sx * 24,
        pz = cz - 6 + i * 8;
      const pillarHeight = range(1.5, 5);
      stoneBatch.cyl(1.0, 1.1, 0.5, 10, TRIM, px, 0.25, pz);
      stoneBatch.solidCyl(0.65, 0.72, pillarHeight, 10, 0xa39d93, px, pillarHeight / 2, pz);
      reserve(px, pz, 1.5);
      if (i % 2)
        stoneBatch.add(
          new THREE.CylinderGeometry(0.65, 0.65, 1.4, 10).rotateZ(Math.PI / 2),
          0xa39d93,
          { x: px + sx * 1.2, y: 0.65, z: pz + 1.8 },
          [0, range(0, 3), 0],
        );
      for (let k = 0; k < 5; k++)
        stoneBatch.add(
          new THREE.DodecahedronGeometry(range(0.2, 0.45), 0),
          0x9a948a,
          { x: px + range(-1.8, 1.8), y: 0.15, z: pz + range(-1.8, 1.8) },
          [rng() * 3, rng() * 3, 0],
        );
    }
  }
  // scaffolding on a damaged stretch of the north wall
  for (let i = 0; i < 4; i++) {
    const x = cx - 18 + i * 2.5,
      z = cz - half + thick / 2 + 1.2;
    batch.box(0.14, 7, 0.14, WOOD, x, 3.5, z);
    batch.box(0.14, 7, 0.14, WOOD, x, 3.5, z + 1.4);
  }
  for (const y of [2.4, 4.8]) batch.box(8, 0.12, 1.6, 0x8a6a48, cx - 14.25, y, cz - half + thick / 2 + 1.9);
  for (let k = 0; k < 7; k++)
    stoneBatch.add(
      new THREE.DodecahedronGeometry(range(0.3, 0.6), 0),
      0x9a948a,
      { x: cx - 16 + range(-3, 3), y: 0.2, z: cz - half + 4 + range(0, 2) },
      [rng() * 3, rng() * 3, 0],
    );
}

// wall torches inside & outside
function buildWallTorches() {
  const { x: cx, z: cz, half } = CASTLE;
  for (const [tx, tz] of [
    [-half + 2, -6],
    [half - 2, -6],
    [-half + 2, 14],
    [half - 2, 14],
    [-14, half + 1.8],
    [14, half + 1.8],
  ]) {
    torch(cx + tx, 4, cz + tz, false);
  }
}
