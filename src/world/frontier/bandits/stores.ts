// The camp's stores: a lean-to against the palisade, piles of crates, barrels and sacks, and a woodpile.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD_D, local, groundHeight, barrel, crate, sack, woodpile, hayBale } from '../props';
import { SUPPLY_SPOTS } from './layout';
import { pos, toFire, G, RP } from './camp-frame';

export function buildLeanToStore() {
  const [sx, sz] = pos(G + 2.55, RP - 3.0);
  const rot = toFire(sx, sz);
  const P = local(sx, sz, rot);
  const y = groundHeight(sx, sz);
  for (const lx of [-2, 0, 2]) {
    const [px, pz] = P(lx, 1.3);
    batch.cyl(0.08, 0.1, 2.3, 5, WOOD_D, px, y + 1.15, pz);
  }
  const [rx, rz] = P(0, 0);
  batch.add(new THREE.BoxGeometry(4.8, 0.12, 3.2), 0x6a4a32, { x: rx, y: y + 2.75, z: rz }, [-0.3, rot, 0]);
  for (const [lx, lz] of [
    [-1.5, -0.6],
    [-0.7, -0.5],
  ]) {
    const [px, pz] = P(lx, lz);
    barrel(px, pz);
  }
  let [px, pz] = P(0.4, -0.5);
  const t = crate(px, pz, rot + 0.1, 0.8);
  crate(px, pz, rot - 0.3, 0.6, t, false);
  [px, pz] = P(1.4, -0.3);
  crate(px, pz, rot + 0.4, 0.75);
  for (const lx of [-1.8, -1.1, 1.6]) {
    const [qx, qz] = P(lx, 0.6);
    sack(qx, qz, rng() * 6);
  }
  [px, pz] = P(0.6, 0.6);
  hayBale(px, pz, rot);
  reserve(sx, sz, 3);
}

export function placeSupplyPiles() {
  for (const [da, r] of SUPPLY_SPOTS) {
    const [sx, sz] = pos(G + da, r);
    const rot = toFire(sx, sz);
    const P = local(sx, sz, rot);
    let [px, pz] = P(-0.6, 0);
    const t = crate(px, pz, rot + range(-0.2, 0.2), 0.8);
    if (rng() < 0.6) crate(px + range(-0.08, 0.08), pz, rot + range(-0.4, 0.4), 0.6, t, false);
    [px, pz] = P(0.5, 0.2);
    barrel(px, pz);
    [px, pz] = P(1.25, -0.2);
    barrel(px, pz, 0.9);
    [px, pz] = P(-0.3, 0.9);
    sack(px, pz, rng() * 6);
    reserve(sx, sz, 2);
  }
}

export function placeWoodpile() {
  const [wx, wz] = pos(G - 2.0, RP - 2.2);
  woodpile(wx, wz, toFire(wx, wz) + Math.PI / 2, 6);
  reserve(wx, wz, 1.5);
}
