// The market stall with its stock, a hanging scale, and the merchant's spot behind it.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range } from '../../../core/math';
import { reserve } from '../../nature';
import { stall } from '../../structures';
import { frontierSpots } from '../spots';
import { ROPE, local, groundHeight, vec3, cylinderBetween, barrel, crate, sack } from '../props';
import { at, yard } from './frame';

export function buildMarket() {
  const [sx, sz] = at(28, 10.5);
  const srot = yard(sx, sz);
  stall(sx, sz, srot, 0x5f8a3a);
  reserve(sx, sz, 2.4);
  const SP = local(sx, sz, srot);
  const [mx, mz] = SP(0, -1.55);
  frontierSpots.merchant.set(mx, groundHeight(mx, mz), mz);
  frontierSpots.merchantYaw = srot;
  // stock around the stall
  let [px, pz] = SP(2.1, -0.2);
  crate(px, pz, srot + 0.2, 0.7);
  [px, pz] = SP(2.15, 0.65);
  barrel(px, pz, 0.9);
  [px, pz] = SP(-2.1, 0.0);
  const top = crate(px, pz, srot - 0.15, 0.75);
  for (let i = 0; i < 6; i++)
    batch.add(new THREE.IcosahedronGeometry(0.13, 0), 0xd9534f, {
      x: px + range(-0.22, 0.22),
      y: top + 0.08,
      z: pz + range(-0.22, 0.22),
    });
  [px, pz] = SP(-2.0, -1.0);
  sack(px, pz, 0.3);
  [px, pz] = SP(-1.4, -1.5);
  sack(px, pz, 1.1, 0.9);
  [px, pz] = SP(1.2, -1.5);
  crate(px, pz, srot, 0.6);
  // a hanging scale under the awning
  [px, pz] = SP(0.9, 0.55);
  cylinderBetween(vec3(px, groundHeight(sx, sz) + 2.35, pz), vec3(px, groundHeight(sx, sz) + 1.9, pz), 0.012, ROPE, 3);
  batch.cyl(0.16, 0.12, 0.05, 8, 0xb08a3a, px, groundHeight(sx, sz) + 1.88, pz);
}
