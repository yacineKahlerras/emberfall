// The market stall with its stock, a hanging scale, and the merchant's spot behind it.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, localToWorld } from '../../../core/math';
import { reserve } from '../../nature';
import { buildStall } from '../../structures';
import { frontierSpots } from '../spots';
import { ROPE, groundHeight, vec3, cylinderBetween, barrel, crate, sack } from '../props';
import { yardPoint, yawToYard } from './frame';

export function buildMarket() {
  const [stallX, stallZ] = yardPoint(28, 10.5);
  const stallYaw = yawToYard(stallX, stallZ);
  buildStall(stallX, stallZ, stallYaw, 0x5f8a3a);
  reserve(stallX, stallZ, 2.4);
  const stallToWorld = localToWorld(stallX, stallZ, stallYaw);
  const [merchantX, merchantZ] = stallToWorld(0, -1.55);
  frontierSpots.merchant.set(merchantX, groundHeight(merchantX, merchantZ), merchantZ);
  frontierSpots.merchantYaw = stallYaw;
  // stock around the stall
  let [px, pz] = stallToWorld(2.1, -0.2);
  crate(px, pz, stallYaw + 0.2, 0.7);
  [px, pz] = stallToWorld(2.15, 0.65);
  barrel(px, pz, 0.9);
  [px, pz] = stallToWorld(-2.1, 0.0);
  const crateTop = crate(px, pz, stallYaw - 0.15, 0.75);
  for (let i = 0; i < 6; i++)
    batch.add(new THREE.IcosahedronGeometry(0.13, 0), 0xd9534f, {
      x: px + range(-0.22, 0.22),
      y: crateTop + 0.08,
      z: pz + range(-0.22, 0.22),
    });
  [px, pz] = stallToWorld(-2.0, -1.0);
  sack(px, pz, 0.3);
  [px, pz] = stallToWorld(-1.4, -1.5);
  sack(px, pz, 1.1, 0.9);
  [px, pz] = stallToWorld(1.2, -1.5);
  crate(px, pz, stallYaw, 0.6);
  // a hanging scale under the awning
  [px, pz] = stallToWorld(0.9, 0.55);
  cylinderBetween(
    vec3(px, groundHeight(stallX, stallZ) + 2.35, pz),
    vec3(px, groundHeight(stallX, stallZ) + 1.9, pz),
    0.012,
    ROPE,
    3,
  );
  batch.cyl(0.16, 0.12, 0.05, 8, 0xb08a3a, px, groundHeight(stallX, stallZ) + 1.88, pz);
}
