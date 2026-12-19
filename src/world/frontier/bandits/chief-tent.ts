// The chief's round pavilion at the back of the camp: red panels, a conical roof, torches, a throne and the loot chest.
import * as THREE from 'three';
import { batch, hdr } from '../../../core/batch';
import { reserve } from '../../nature';
import { flame } from '../../structures';
import { frontierSpots } from '../spots';
import { WOOD, WOOD_D, IRON, local, groundHeight, minY, vec3, cylinderBetween, propBox, banner } from '../props';
import { skull } from './skull';
import { skullPole } from './skull-pole';
import { pos, toFire, G } from './camp-frame';

function chiefTent(x: number, z: number, rot: number) {
  const y = minY(x, z, 3.5) - 0.05;
  const P = local(x, z, rot);
  const R = 3.4,
    WH = 2.3;
  const RED = 0x7e2a22,
    RED2 = 0x5e1e18,
    TRIM = 0xb8904a;
  // wall panels around a circle, open at the front
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2; // 0 = local +Z (front)
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.45) continue;
    const lx = Math.sin(a) * R,
      lz = Math.cos(a) * R;
    const [px, pz] = P(lx, lz);
    const wr = rot + a;
    batch.box(2 * R * Math.sin(Math.PI / N) + 0.06, WH, 0.1, i % 2 ? RED : RED2, px, y + WH / 2, pz, wr);
    propBox(px, y + WH / 2, pz, R * Math.sin(Math.PI / N) + 0.05, WH / 2, 0.12, wr);
  }
  batch.cyl(R + 0.02, R + 0.02, 0.18, N, TRIM, x, y + WH - 0.1, z);
  // conical roof (its underside is the ceiling), scalloped trim
  batch.cone(R + 0.45, 2.6, N, RED, x, y + WH + 1.3, z);
  batch.cyl(R + 0.5, R + 0.5, 0.22, N, TRIM, x, y + WH + 0.05, z);
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    batch.add(
      new THREE.ConeGeometry(0.28, 0.4, 3).rotateX(Math.PI),
      i % 2 ? RED2 : TRIM,
      { x: x + Math.cos(a) * (R + 0.48), y: y + WH - 0.25, z: z + Math.sin(a) * (R + 0.48) },
      [0, Math.PI / 2 - a, 0],
      { x: 1, y: 1, z: 0.15 },
    );
  }
  // centre pole rising through the apex with a horned skull
  batch.cyl(0.1, 0.12, WH + 3.6, 6, WOOD_D, x, y + (WH + 3.6) / 2, z);
  skull(x, y + WH + 3.5, z, rot, 1.4, true);
  // tied-back door flaps and torches flanking the opening
  for (const s of [-1, 1]) {
    const [fx, fz] = P(s * R * Math.sin(0.5), R * Math.cos(0.5) + 0.05);
    batch.add(new THREE.CylinderGeometry(0.14, 0.2, WH, 6), RED2, { x: fx, y: y + WH / 2, z: fz });
    const [tx, tz] = P(s * 1.9, R + 0.8);
    const ty = groundHeight(tx, tz);
    cylinderBetween(vec3(tx, ty - 0.2, tz), vec3(tx, ty + 1.9, tz), 0.05, WOOD_D, 5);
    batch.cyl(0.12, 0.08, 0.18, 6, IRON, tx, ty + 1.95, tz);
    flame(tx, ty + 2.0, tz, false, 0.9);
  }
  // inside: furs, a crude throne, a bedroll, a lantern
  batch.cyl(2.3, 2.3, 0.03, 12, 0x4a3426, x, y + 0.07, z);
  batch.cyl(1.6, 1.6, 0.035, 10, 0x6a4a2e, x, y + 0.08, z);
  const [thx, thz] = P(-1.7, -1.6);
  const trot = rot + 0.6;
  const T = local(thx, thz, trot);
  batch.box(1.0, 0.5, 0.8, WOOD, thx, y + 0.3, thz, trot);
  let [ax, az] = T(0, -0.42);
  batch.box(1.1, 1.5, 0.16, WOOD_D, ax, y + 0.95, az, trot);
  skull(ax, y + 1.85, az, trot, 1.1, true);
  [ax, az] = T(0, 0.05);
  batch.box(0.9, 0.08, 0.7, 0x8a7a6a, ax, y + 0.58, az, trot);
  propBox(thx, y + 0.5, thz, 0.55, 0.5, 0.45, trot);
  const [bdx, bdz] = P(1.7, -1.4);
  batch.box(0.9, 0.2, 1.9, 0x6e5a4a, bdx, y + 0.12, bdz, rot - 0.6);
  batch.box(0.9, 0.08, 1.2, 0x8a3a2e, bdx, y + 0.25, bdz, rot - 0.6);
  batch.box(0.25, 0.25, 0.25, hdr(0xffb653, 2.2), x, y + 2.6, z, 0, true);
  const [cx, cz] = P(0, -R + 1.0);
  frontierSpots.banditChest.set(cx, groundHeight(cx, cz), cz);
  frontierSpots.banditChestYaw = rot;
  const [kx, kz] = P(0, R + 3.2);
  frontierSpots.chiefSpot.set(kx, groundHeight(kx, kz), kz);
  reserve(x, z, R + 1.5);
}

/** The pavilion at the back of the camp, flanked by a banner and a skull pole. */
export function placeChiefTent() {
  const [cx, cz] = pos(G + Math.PI, 15.5);
  chiefTent(cx, cz, toFire(cx, cz));
  const [bx, bz] = pos(G + Math.PI - 0.3, 11.6);
  banner(bx, bz, toFire(bx, bz) + Math.PI / 2, 0x8e1f2b, 5.6, 1.3, 2.6, 'skull');
  reserve(bx, bz, 0.8);
  const [kx, kz] = pos(G + Math.PI + 0.3, 11.6);
  skullPole(kx, kz, toFire(kx, kz));
  reserve(kx, kz, 0.8);
}
