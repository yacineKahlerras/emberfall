/** The corridor of burial niches: walls honeycombed with loculi holding shrouded bodies, bones, urns and candles. */
import * as THREE from 'three';
import { staticBox } from '../../core/physics';
import { random, randomRange, TRIM, skull, bone, bonePile, candle, candles, urn, shroud, sconce, roots } from './kit';
import { NICHE_CORRIDOR } from './plan';
import { masonryBatch, propBatch, cobwebs, randomStoneColor } from './shared';
import { addVaultedCorridor } from './masonry';
import { addFire } from './light-pool';

// the walls are honeycombed with loculi: three rows of long slots, a body or bones in most
const NICHE_ROW_HEIGHTS = [0.5, 1.45, 2.4],
  NICHE_HEIGHT = 0.66,
  NICHE_LENGTH = 1.85,
  NICHE_PITCH = 2.3,
  NICHE_DEPTH = 0.62;

export function buildNiches() {
  const bounds = NICHE_CORRIDOR;
  addVaultedCorridor(bounds, NICHE_DEPTH, false);
  for (const side of [-1, 1]) buildNicheWall(side);
  dressNicheCorridor();
}

/** One side wall of niches (s = -1 west, +1 east): the slots, their piers and torches, then what lies in them. */
function buildNicheWall(side: number) {
  const bounds = NICHE_CORRIDOR;
  const face = side < 0 ? bounds.x0 : bounds.x1; // the inner face of this wall
  const into = side; // +x goes into the east wall, -x into the west wall
  // back of the niches, darker
  masonryBatch.box(
    0.1,
    NICHE_ROW_HEIGHTS[2] + NICHE_HEIGHT + 0.1,
    bounds.z1 - bounds.z0,
    0x4a453d,
    face + into * (NICHE_DEPTH + 0.02),
    (NICHE_ROW_HEIGHTS[2] + NICHE_HEIGHT + 0.1) / 2,
    (bounds.z0 + bounds.z1) / 2,
  );
  // shelves between rows
  let previousTop = 0;
  for (const y of [...NICHE_ROW_HEIGHTS, bounds.spring + 0.4]) {
    if (y - previousTop > 0.01)
      masonryBatch.box(
        NICHE_DEPTH,
        y - previousTop,
        bounds.z1 - bounds.z0,
        randomStoneColor(),
        face + (into * NICHE_DEPTH) / 2,
        (y + previousTop) / 2,
        (bounds.z0 + bounds.z1) / 2,
      );
    previousTop = y + NICHE_HEIGHT;
    if (y > bounds.spring) break;
  }
  // you can't climb into the slots
  staticBox(
    face + (into * NICHE_DEPTH) / 2,
    (bounds.spring + 0.4) / 2,
    (bounds.z0 + bounds.z1) / 2,
    NICHE_DEPTH / 2,
    (bounds.spring + 0.4) / 2,
    (bounds.z1 - bounds.z0) / 2,
  );
  // piers between the slots, wider ones carrying torches
  const firstZ = bounds.z1 - 0.6;
  for (const y of NICHE_ROW_HEIGHTS)
    masonryBatch.box(
      NICHE_DEPTH,
      NICHE_HEIGHT,
      bounds.z1 - firstZ + (NICHE_PITCH - NICHE_LENGTH) / 2,
      randomStoneColor(),
      face + (into * NICHE_DEPTH) / 2,
      y + NICHE_HEIGHT / 2,
      (bounds.z1 + firstZ - (NICHE_PITCH - NICHE_LENGTH) / 2) / 2,
    );
  const cells: number[] = [];
  let z = firstZ;
  let bay = 0;
  while (z - NICHE_PITCH > bounds.z0 + 0.3) {
    const hasTorch = (bay === 1 && side < 0) || (bay === 5 && side > 0);
    if (hasTorch) {
      for (const y of NICHE_ROW_HEIGHTS)
        masonryBatch.box(
          NICHE_DEPTH,
          NICHE_HEIGHT,
          NICHE_PITCH,
          randomStoneColor(),
          face + (into * NICHE_DEPTH) / 2,
          y + NICHE_HEIGHT / 2,
          z - NICHE_PITCH / 2,
        );
      masonryBatch.box(
        0.2,
        NICHE_ROW_HEIGHTS[2] + NICHE_HEIGHT - NICHE_ROW_HEIGHTS[0],
        1.2,
        TRIM,
        face - into * 0.05,
        (NICHE_ROW_HEIGHTS[0] + NICHE_ROW_HEIGHTS[2] + NICHE_HEIGHT) / 2,
        z - NICHE_PITCH / 2,
      );
      addFire(sconce(propBatch, face - into * 0.12, 2.0, z - NICHE_PITCH / 2, -into, 0), 0.5, 7.5, 10);
    } else cells.push(z - NICHE_PITCH / 2);
    for (const y of NICHE_ROW_HEIGHTS)
      masonryBatch.box(
        NICHE_DEPTH,
        NICHE_HEIGHT,
        NICHE_PITCH - NICHE_LENGTH,
        randomStoneColor(),
        face + (into * NICHE_DEPTH) / 2,
        y + NICHE_HEIGHT / 2,
        z,
      );
    z -= NICHE_PITCH;
    bay++;
  }
  for (const y of NICHE_ROW_HEIGHTS)
    masonryBatch.box(
      NICHE_DEPTH,
      NICHE_HEIGHT,
      z + (NICHE_PITCH - NICHE_LENGTH) / 2 - bounds.z0,
      randomStoneColor(),
      face + (into * NICHE_DEPTH) / 2,
      y + NICHE_HEIGHT / 2,
      (z + (NICHE_PITCH - NICHE_LENGTH) / 2 + bounds.z0) / 2,
    );
  fillNiches(face, into, cells);
}

/** What lies in each slot: shrouded bodies, bones and skulls, urns, candles; cobwebs across some. */
function fillNiches(face: number, into: number, cells: number[]) {
  for (const cellZ of cells)
    for (const y of NICHE_ROW_HEIGHTS) {
      const middleX = face + into * (NICHE_DEPTH * 0.5);
      const roll = random();
      if (roll < 0.38) {
        shroud(
          propBatch,
          middleX,
          y,
          cellZ + randomRange(-0.08, 0.08),
          random() < 0.5 ? 0 : Math.PI,
          randomRange(1.45, 1.7),
        );
        if (random() < 0.3)
          candle(propBatch, face + into * 0.08, y, cellZ + randomRange(-0.7, 0.7), randomRange(0.08, 0.16));
      } else if (roll < 0.62) {
        skull(
          propBatch,
          middleX - into * 0.05,
          y,
          cellZ + randomRange(-0.5, 0.5),
          (-into * Math.PI) / 2 + randomRange(-0.4, 0.4),
        );
        for (let i = 0; i < 4; i++)
          bone(
            propBatch,
            middleX + randomRange(-0.1, 0.1),
            y + i * 0.03,
            cellZ + randomRange(-0.6, 0.6),
            randomRange(-0.4, 0.4),
            randomRange(0.3, 0.45),
          );
        if (random() < 0.5)
          skull(
            propBatch,
            middleX + into * 0.05,
            y,
            cellZ + randomRange(-0.6, 0.6),
            (-into * Math.PI) / 2 + randomRange(-0.6, 0.6),
            0.95,
          );
      } else if (roll < 0.78) {
        urn(propBatch, middleX, y, cellZ - 0.4, randomRange(0.9, 1.15));
        if (random() < 0.6) urn(propBatch, middleX, y, cellZ + 0.35, randomRange(0.8, 1.0));
        if (random() < 0.5) candles(propBatch, face + into * 0.1, y, cellZ, 2, 0.1);
      } else if (roll < 0.88) {
        candles(propBatch, face + into * 0.15, y, cellZ + randomRange(-0.3, 0.3), 3 + Math.floor(random() * 2), 0.25);
        skull(propBatch, middleX + into * 0.1, y, cellZ - 0.55, (-into * Math.PI) / 2, 1);
      }
      // cobwebs across some of the slots
      if (random() < 0.3) {
        const webCorner = new THREE.Vector3(
          face + into * 0.02,
          y + NICHE_HEIGHT,
          cellZ + (random() < 0.5 ? -NICHE_LENGTH / 2 : NICHE_LENGTH / 2),
        );
        const inwardZ = webCorner.z > cellZ ? -1 : 1;
        cobwebs.corner(
          webCorner,
          new THREE.Vector3(0, 0, inwardZ),
          new THREE.Vector3(0, -1, 0),
          randomRange(0.45, 0.8),
          randomRange(0.35, 0.6),
        );
      }
    }
}

function dressNicheCorridor() {
  const bounds = NICHE_CORRIDOR;
  // candles burning along the foot of the walls, a toppled urn, roots through a crack in the vault
  for (let z = bounds.z1 - 1; z > bounds.z0 + 1; z -= randomRange(2.2, 3.6))
    candles(propBatch, random() < 0.5 ? bounds.x0 + 0.25 : bounds.x1 - 0.25, 0, z, 2 + Math.floor(random() * 3), 0.2);
  propBatch.add(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [0.09, 0],
        [0.13, 0.12],
        [0.15, 0.22],
        [0.1, 0.34],
        [0.07, 0.4],
      ].map(([radius, height]) => new THREE.Vector2(radius, height)),
      9,
    ),
    0x7a5a3e,
    { x: 1.4, y: 0.15, z: -414.5 },
    [Math.PI / 2, 0.6, 0],
  );
  bonePile(propBatch, 1.55, 0, -415.3, 0.4, 4);
  roots(propBatch, -0.6, bounds.spring + 2.4, -418.5, 7, 2.2);
  bonePile(propBatch, -1.6, 0, -422.6, 0.45, 5);
}
