// Inside the tower: the flagstone floor, the stair along the wall, the lookout ledge, old joists and a hearth.
import * as THREE from 'three';
import { batch, stoneBatch } from '../../../core/batch';
import { staticBox, staticCylinder } from '../../../core/physics';
import { flame } from '../../structures';
import { frontierSpots } from '../spots';
import { vec3, cylinderBetween, yawQuaternion, brazier } from '../props';
import { TRIM, DARK } from './palette';
import type { RuinsSite } from './site';

export function buildFloorAndStair(site: RuinsSite) {
  const { TX, TZ, Ri, y0, floorY, ring, tang, STEPS, RISE, DA, A0 } = site;
  // interior floor of flagstones
  stoneBatch.cyl(Ri + 0.05, Ri + 0.05, floorY - y0 + 0.4, 20, 0x857f76, TX, (floorY + y0 - 0.4) / 2, TZ);
  staticCylinder(TX, (floorY + y0 - 0.4) / 2, TZ, (floorY - y0 + 0.4) / 2, Ri + 0.05);
  // the stair, hugging the inner wall
  for (let k = 0; k < STEPS; k++) {
    const a = A0 + (k + 0.5) * DA;
    const [px, pz] = ring(a, Ri - 0.72);
    const h = (k + 1) * RISE;
    const wdt = (Ri - 0.72) * DA + 0.12;
    stoneBatch.box(wdt, h, 1.45, k % 2 ? TRIM : 0x908a80, px, floorY + h / 2, pz, tang(a));
    staticBox(px, floorY + h / 2, pz, wdt / 2, h / 2, 0.72, yawQuaternion(tang(a)));
  }
}

export function buildLedge(site: RuinsSite) {
  const { Ri, ring, tang, ledgeY, L0, L1, breach } = site;
  // the ledge: a broad stone walk on corbels, looking out through the breach
  const LS = 6;
  for (let k = 0; k < LS; k++) {
    const a = L0 + ((k + 0.5) / LS) * (L1 - L0);
    const [px, pz] = ring(a, Ri - 0.8);
    const wdt = (Ri - 0.8) * ((L1 - L0) / LS) + 0.14;
    stoneBatch.box(wdt, 0.45, 1.6, 0x908a80, px, ledgeY - 0.225, pz, tang(a));
    staticBox(px, ledgeY - 0.225, pz, wdt / 2, 0.225, 0.8, yawQuaternion(tang(a)));
    // low lip along the inner edge so nothing tumbles off
    const [ix, iz] = ring(a, Ri - 1.5);
    const lw = (Ri - 1.5) * ((L1 - L0) / LS) + 0.06;
    stoneBatch.box(lw, 0.5, 0.25, TRIM, ix, ledgeY + 0.25, iz, tang(a));
    staticBox(ix, ledgeY + 0.25, iz, lw / 2, 0.25, 0.13, yawQuaternion(tang(a)));
    const [cx, cz] = ring(a, Ri - 0.35);
    stoneBatch.box(0.4, 0.7, 0.7, TRIM, cx, ledgeY - 0.75, cz, tang(a));
  }
  {
    const [lx, lz] = ring(breach, Ri - 0.8);
    frontierSpots.ruinsLedge = new THREE.Vector3(lx, ledgeY, lz);
  }
}

export function buildJoistsAndBeam(site: RuinsSite) {
  const { Ri, floorY, angD, ring, tang, breach } = site;
  // old joist sockets and a broken beam high inside
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    if (angD(a, breach) < 0.7) continue;
    const [sx, sz] = ring(a, Ri - 0.01);
    batch.box(0.3, 0.3, 0.08, DARK, sx, floorY + 9.0, sz, tang(a));
  }
  {
    const a = breach + Math.PI;
    const [ax, az] = ring(a, Ri - 0.1),
      [bx, bz] = ring(a + 0.25, Ri - 2.6);
    cylinderBetween(vec3(ax, floorY + 9.0, az), vec3(bx, floorY + 8.3, bz), 0.14, 0x4a3a2a, 4);
  }
}

export function lightHearth(site: RuinsSite) {
  const { Ri, floorY, ring, A0 } = site;
  // a cold hearth brazier inside, normal fire
  const a = A0 - 1.35;
  const [bx, bz] = ring(a, Ri - 1.0);
  const fy = brazier(bx, bz, 0.95, floorY);
  flame(bx, fy, bz, true, 1.1);
}
