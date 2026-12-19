// The castle's building toolkit: its palette, arch geometry, a curtain wall segment and a round tower.
import * as THREE from 'three';
import { batch, hdrColor, stoneBatch } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { range, rng, pick } from '../../core/math';
import { CASTLE } from '../layout';
import { flag } from './flags';
const CASTLE_WALL_HEIGHT = 9;

export const CASTLE_WALL_THICKNESS = 2.6;
/** Half the width of the gate passage. */
export const GATE_HALF_WIDTH = 4.2;

const STONE_COLORS = [0x8c867c, 0x958f85, 0x857f76];
export const randomStoneColor = () => pick(STONE_COLORS);
const IVY = 0x3d6b2e;
export const TRIM = 0x878178,
  DARK = 0x1e1a18,
  WOOD = 0x6a4a30,
  WOOD_DARK = 0x4e3624,
  SLATE = 0x3a4760,
  RED = 0x8e1f2b,
  GOLD = 0xd4af37;
export const WINDOW_GLOW = hdrColor(0xffa040, 2.0);

/** Arch: a block with a half-round opening, extruded along its depth (local Z). */
export function archGeometry(span: number, rise: number, width: number, depth: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(-span, 0);
  shape.absarc(0, 0, span, Math.PI, 0, true);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, rise);
  shape.lineTo(-width / 2, rise);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

/**
 * A curtain wall from (x0, z0) to (x1, z1): masonry, plinth, machicolations, crenellations, buttresses,
 * optional arrow slits and ivy. Returns `pointAlongWall(t, out)` (t 0..1 along it, `out` metres outwards).
 */
export function curtainWall(x0: number, z0: number, x1: number, z1: number, slits = true) {
  const { x: cx, z: cz } = CASTLE;
  const wallHeight = CASTLE_WALL_HEIGHT,
    thick = CASTLE_WALL_THICKNESS;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const dx = (x1 - x0) / len,
    dz = (z1 - z0) / len;
  const rot = Math.atan2(-dz, dx);
  const midX = (x0 + x1) / 2,
    midZ = (z0 + z1) / 2;
  let normalX = -dz,
    normalZ = dx; // outward normal
  if ((midX - cx) * normalX + (midZ - cz) * normalZ < 0) {
    normalX = -normalX;
    normalZ = -normalZ;
  }
  const pointAlongWall = (t: number, out: number): [number, number] => [
    x0 + (x1 - x0) * t + normalX * out,
    z0 + (z1 - z0) * t + normalZ * out,
  ];
  const segmentCount = Math.ceil(len / 6);
  for (let i = 0; i < segmentCount; i++) {
    const [px, pz] = pointAlongWall((i + 0.5) / segmentCount, 0);
    stoneBatch.box(len / segmentCount + 0.02, wallHeight, thick, randomStoneColor(), px, wallHeight / 2, pz, rot);
  }
  staticBox(
    midX,
    wallHeight / 2,
    midZ,
    len / 2,
    wallHeight / 2,
    thick / 2,
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot),
  );
  // battered plinth and a string course
  stoneBatch.box(len, 1.4, thick + 1.1, TRIM, midX, 0.7, midZ, rot);
  stoneBatch.box(len, 0.3, thick + 0.35, TRIM, midX, wallHeight * 0.6, midZ, rot);
  // machicolations: corbels carrying an overhanging parapet
  const corbelCount = Math.floor(len / 1.2);
  for (let i = 0; i < corbelCount; i++) {
    const [px, pz] = pointAlongWall((i + 0.5) / corbelCount, thick / 2 + 0.3);
    stoneBatch.box(0.35, 0.7, 0.6, TRIM, px, wallHeight - 0.45, pz, rot);
  }
  const [outerX, outerZ] = pointAlongWall(0.5, thick / 2 + 0.3);
  stoneBatch.box(len, 0.9, 0.7, randomStoneColor(), outerX, wallHeight + 0.25, outerZ, rot);
  // crenellations on the outer edge, a low parapet on the inner edge
  const merlonSlots = Math.floor(len / 1.6);
  for (let i = 0; i < merlonSlots; i += 2) {
    const [px, pz] = pointAlongWall((i + 0.5) / merlonSlots, thick / 2 + 0.25);
    stoneBatch.box(1.1, 1.3, 0.8, randomStoneColor(), px, wallHeight + 1.35, pz, rot);
  }
  const [innerX, innerZ] = pointAlongWall(0.5, -thick / 2 + 0.2);
  stoneBatch.box(len, 0.7, 0.4, randomStoneColor(), innerX, wallHeight + 0.35, innerZ, rot);
  // buttresses outside, arrow slits between them, ivy here and there
  const buttressCount = Math.floor(len / 9);
  for (let i = 1; i < buttressCount; i++) {
    const t = i / buttressCount;
    const [px, pz] = pointAlongWall(t, thick / 2 + 0.6);
    stoneBatch.box(1.3, wallHeight * 0.7, 1.3, randomStoneColor(), px, wallHeight * 0.35, pz, rot);
    stoneBatch.add(
      new THREE.CylinderGeometry(0.01, 0.92, 1.1, 4, 1).rotateY(Math.PI / 4),
      randomStoneColor(),
      { x: px, y: wallHeight * 0.7 + 0.5, z: pz },
      [0, rot, 0],
      { x: 1, y: 1, z: 1 },
    );
  }
  if (slits)
    for (let i = 0; i < buttressCount; i++) {
      const [px, pz] = pointAlongWall((i + 0.5) / buttressCount, thick / 2 + 0.02);
      batch.box(0.2, 1.5, 0.06, DARK, px, 5.2, pz, rot);
      batch.box(0.6, 0.18, 0.06, DARK, px, 5.2, pz, rot);
    }
  for (let i = 0; i < Math.floor(len / 12); i++) {
    const side = rng() < 0.6 ? 1 : -1;
    const [px, pz] = pointAlongWall(range(0.1, 0.9), side * (thick / 2 + 0.05));
    const ivyHeight = range(2.5, 6);
    batch.add(new THREE.IcosahedronGeometry(1, 1), IVY, { x: px, y: ivyHeight / 2, z: pz }, [0, rot, 0], {
      x: range(1.2, 2.2),
      y: ivyHeight / 2,
      z: 0.22,
    });
    batch.add(
      new THREE.IcosahedronGeometry(1, 1),
      0x4a7a35,
      { x: px + range(-0.6, 0.6), y: ivyHeight * 0.8, z: pz },
      [0, rot, 0],
      { x: 0.9, y: 0.9, z: 0.2 },
    );
  }
  return { pointAlongWall, rot, len };
}

/** A round tower of radius r and height h with a conical slate roof, a flag facing outDir and a lit window. */
export function roundTower(tx: number, tz: number, r: number, h: number, outDir: number, flagColor: number) {
  stoneBatch.cyl(r + 0.9, r + 1.4, 2.4, 14, TRIM, tx, 1.2, tz);
  stoneBatch.solidCyl(r, r + 0.15, h, 14, randomStoneColor(), tx, h / 2, tz);
  for (const y of [h * 0.35, h * 0.7]) stoneBatch.cyl(r + 0.2, r + 0.2, 0.35, 14, TRIM, tx, y, tz);
  stoneBatch.cyl(r + 0.7, r, 1.2, 14, TRIM, tx, h + 0.1, tz); // corbelled ring
  stoneBatch.cyl(r + 0.7, r + 0.7, 0.9, 14, randomStoneColor(), tx, h + 1.1, tz);
  const merlonSlots = 14;
  for (let i = 0; i < merlonSlots; i += 1) {
    if (i % 2) continue;
    const angle = (i / merlonSlots) * Math.PI * 2;
    stoneBatch.box(
      1.25,
      1.3,
      0.8,
      randomStoneColor(),
      tx + Math.cos(angle) * (r + 0.4),
      h + 2.2,
      tz + Math.sin(angle) * (r + 0.4),
      -angle + Math.PI / 2,
    );
  }
  // conical slate roof with flared eaves, finial and a flag
  batch.cone(r + 0.2, h * 0.5, 14, SLATE, tx, h + 1.5 + h * 0.25, tz);
  batch.cyl(r - 0.2, r + 0.5, 0.6, 14, 0x313c52, tx, h + 1.8, tz);
  flag(tx, h + 1.5 + h * 0.5 + 1.6, tz, outDir, flagColor);
  // arrow slits and a lit window
  for (let k = 0; k < 6; k++) {
    const angle = (k / 6) * Math.PI * 2 + 0.3;
    const y = k % 2 ? h * 0.5 : h * 0.25;
    batch.box(
      0.2,
      1.4,
      0.1,
      DARK,
      tx + Math.cos(angle) * (r + 0.05),
      y,
      tz + Math.sin(angle) * (r + 0.05),
      -angle + Math.PI / 2,
    );
  }
  const windowAngle = -outDir + Math.PI / 2;
  batch.box(
    0.9,
    1.6,
    0.1,
    WINDOW_GLOW,
    tx + Math.cos(windowAngle) * (r + 0.08),
    h * 0.82,
    tz + Math.sin(windowAngle) * (r + 0.08),
    -windowAngle + Math.PI / 2,
    true,
  );
}
