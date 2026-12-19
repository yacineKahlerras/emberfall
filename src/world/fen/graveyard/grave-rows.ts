/** Lays out the rows of graves (headstones, mounds, open pits, tombs, tributes), the paupers' crosses and the spots where the dead rise. */

import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { groundY, rand, randRange } from '../common';
import { CENTER_X, CENTER_Z } from './bounds';
import { placeCandleCluster } from './candles';
import { placeWiltedBunch } from './flowers';
import { headstone, mound, openGrave, woodCross } from './graves';
import { graveSpots } from './landmarks';
import {
  GRAVE_COLUMNS,
  GRAVE_SPOT_COUNT,
  HEAD_KINDS,
  NORTH_ROWS,
  OPEN_GRAVES,
  PAUPER_CROSSES,
  SOUTH_ROWS,
  TOMBS,
  VISITED_GRAVES,
} from './plots';
import { placeMarker, randomTilt, type StoneKind } from './stones';
import { placeTribute } from './tributes';

/** A grave plot: where its headstone stands, which way it faces, and its place in the grid. */
interface GraveSlot {
  x: number;
  z: number;
  face: number;
  row: number;
  col: number;
}

function graveSlots() {
  const slots: GraveSlot[] = [];
  NORTH_ROWS.forEach((z, row) => GRAVE_COLUMNS.forEach((x, col) => slots.push({ x, z, face: 0, row, col })));
  SOUTH_ROWS.forEach((z, southRow) =>
    GRAVE_COLUMNS.forEach((x, col) => {
      if (col < 4) slots.push({ x, z, face: Math.PI, row: southRow + 2, col });
    }),
  );
  return slots;
}

function placeTomb(slot: GraveSlot, tomb: StoneKind) {
  const [tombX, tombZ] = localToWorld(slot.x, slot.z, slot.face)(0, tomb === 'pedestal' ? 0.6 : 1.0);
  const scale = tomb === 'pedestal' ? 1.1 : 1;
  const base = placeMarker(tomb, tombX, tombZ, slot.face + randRange(-0.04, 0.04), scale, randomTilt(tomb));
  if (tomb === 'chest') placeCandleCluster(tombX + randRange(-0.2, 0.2), tombZ + randRange(-0.3, 0.3), 3, base + 0.94);
  if (tomb === 'vault') placeTribute(tombX, tombZ, slot.face, 1.6, 4, true);
  if (tomb === 'pedestal') placeTribute(tombX, tombZ, slot.face, 0.85, 3, true);
}

// rows of graves on both sides of the path, stones at the head, facing the path
/** Returns the open graves and the mounds (where the dead may rise). */
export function buildGraveRows() {
  const mounds: THREE.Vector3[] = [],
    opens: THREE.Vector3[] = [];
  let headstoneCount = 0;
  for (const slot of graveSlots()) {
    if (slot.row === 3 && slot.col === 0) continue; // the dead tree stands here
    const key = `${slot.col},${slot.row}`;
    const x = slot.x + randRange(-0.35, 0.35),
      z = slot.z + randRange(-0.2, 0.2),
      rotation = slot.face + randRange(-0.12, 0.12);
    const tomb = TOMBS[key];
    if (tomb) {
      placeTomb(slot, tomb);
      continue;
    }
    const kind = HEAD_KINDS[headstoneCount++ % HEAD_KINDS.length];
    headstone(kind, x, z, rotation);
    const [moundX, moundZ] = localToWorld(x, z, rotation)(0, 1.35);
    const openExtra = OPEN_GRAVES[key];
    if (openExtra) {
      openGrave(moundX, moundZ, rotation, openExtra);
      opens.push(new THREE.Vector3(moundX, groundY(moundX, moundZ), moundZ));
    } else {
      mound(moundX, moundZ, rotation, rand() < 0.15);
      mounds.push(new THREE.Vector3(moundX, groundY(moundX, moundZ), moundZ));
      if (VISITED_GRAVES.has(key))
        placeTribute(
          x,
          z,
          rotation,
          kind === 'obelisk' || kind === 'column' ? 0.6 : 0.38,
          2 + Math.floor(rand() * 3),
          rand() < 0.75,
        );
    }
  }
  return { mounds, opens };
}

// a vigil at the angel's feet
export function placeAngelVigil() {
  const [vigilX, vigilZ] = localToWorld(CENTER_X, CENTER_Z, -Math.PI / 2)(0, 1.25);
  placeCandleCluster(vigilX, vigilZ, 5, undefined, 0.3);
  placeWiltedBunch(vigilX + 0.35, vigilZ + 0.3, -Math.PI / 2 + 0.4);
}

// paupers' graves: wooden crosses squeezed in along the fence
export function buildPaupersGraves() {
  for (const [x, z, rotation] of PAUPER_CROSSES) {
    woodCross(x, z, rotation);
    const [moundX, moundZ] = localToWorld(x, z, rotation)(0, 1.2);
    mound(moundX, moundZ, rotation, false);
  }
}

// the dead rise from the open graves first, then from fresh-turned earth all over
export function chooseGraveSpots(opens: THREE.Vector3[], mounds: THREE.Vector3[]) {
  graveSpots.push(...opens);
  for (let i = 0; graveSpots.length < GRAVE_SPOT_COUNT && i < mounds.length; i++)
    graveSpots.push(mounds[Math.floor((i * mounds.length) / (GRAVE_SPOT_COUNT - opens.length)) % mounds.length]);
}
