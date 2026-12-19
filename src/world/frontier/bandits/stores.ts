// The camp's stores: a lean-to against the palisade, piles of crates, barrels and sacks, and a woodpile.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, localToWorld } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD_DARK, groundHeight, barrel, crate, sack, woodpile, hayBale } from '../props';
import { SUPPLY_SPOTS } from './layout';
import { campPoint, yawToFire, GATE_ANGLE, PALISADE_RADIUS } from './camp-frame';

export function buildLeanToStore() {
  const [storeX, storeZ] = campPoint(GATE_ANGLE + 2.55, PALISADE_RADIUS - 3.0);
  const rot = yawToFire(storeX, storeZ);
  const toWorld = localToWorld(storeX, storeZ, rot);
  const y = groundHeight(storeX, storeZ);
  for (const lx of [-2, 0, 2]) {
    const [px, pz] = toWorld(lx, 1.3);
    batch.cyl(0.08, 0.1, 2.3, 5, WOOD_DARK, px, y + 1.15, pz);
  }
  const [roofX, roofZ] = toWorld(0, 0);
  batch.add(new THREE.BoxGeometry(4.8, 0.12, 3.2), 0x6a4a32, { x: roofX, y: y + 2.75, z: roofZ }, [-0.3, rot, 0]);
  for (const [lx, lz] of [
    [-1.5, -0.6],
    [-0.7, -0.5],
  ]) {
    const [px, pz] = toWorld(lx, lz);
    barrel(px, pz);
  }
  let [px, pz] = toWorld(0.4, -0.5);
  const stackTop = crate(px, pz, rot + 0.1, 0.8);
  crate(px, pz, rot - 0.3, 0.6, stackTop, false);
  [px, pz] = toWorld(1.4, -0.3);
  crate(px, pz, rot + 0.4, 0.75);
  for (const lx of [-1.8, -1.1, 1.6]) {
    const [sackX, sackZ] = toWorld(lx, 0.6);
    sack(sackX, sackZ, rng() * 6);
  }
  [px, pz] = toWorld(0.6, 0.6);
  hayBale(px, pz, rot);
  reserve(storeX, storeZ, 3);
}

export function placeSupplyPiles() {
  for (const [angleOffset, distance] of SUPPLY_SPOTS) {
    const [pileX, pileZ] = campPoint(GATE_ANGLE + angleOffset, distance);
    const rot = yawToFire(pileX, pileZ);
    const toWorld = localToWorld(pileX, pileZ, rot);
    let [px, pz] = toWorld(-0.6, 0);
    const stackTop = crate(px, pz, rot + range(-0.2, 0.2), 0.8);
    if (rng() < 0.6) crate(px + range(-0.08, 0.08), pz, rot + range(-0.4, 0.4), 0.6, stackTop, false);
    [px, pz] = toWorld(0.5, 0.2);
    barrel(px, pz);
    [px, pz] = toWorld(1.25, -0.2);
    barrel(px, pz, 0.9);
    [px, pz] = toWorld(-0.3, 0.9);
    sack(px, pz, rng() * 6);
    reserve(pileX, pileZ, 2);
  }
}

export function placeWoodpile() {
  const [wx, wz] = campPoint(GATE_ANGLE - 2.0, PALISADE_RADIUS - 2.2);
  woodpile(wx, wz, yawToFire(wx, wz) + Math.PI / 2, 6);
  reserve(wx, wz, 1.5);
}
