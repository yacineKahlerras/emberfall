// The central campfire: a stone ring and burning logs, a roasting spit, seat logs, tankards and a cooking pot.
import * as THREE from 'three';
import { batch, hdr } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { addSmokeSource } from '../../../game/smoke';
import { reserve } from '../../nature';
import { flame } from '../../structures';
import { frontierSpots } from '../spots';
import { WOOD_D, BONE, local, yawAlong, groundHeight, vec3, cylinderBetween, seatLog } from '../props';
import { BX, BZ, G, pos } from './camp-frame';

export function buildCampfire() {
  const y = groundHeight(BX, BZ);
  buildFirePit(y);
  buildRoastingSpit(y);
  buildSeatsAndPot();
  reserve(BX, BZ, 4.5);
}

function buildFirePit(y: number) {
  batch.cyl(1.25, 1.3, 0.05, 12, 0x2e2622, BX, y + 0.02, BZ);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const sx = BX + Math.cos(a) * 1.1,
      sz = BZ + Math.sin(a) * 1.1;
    batch.add(
      new THREE.DodecahedronGeometry(range(0.22, 0.3), 0),
      pick([0x77736c, 0x6a665f, 0x84807a]),
      { x: sx, y: groundHeight(sx, sz) + 0.1, z: sz },
      [rng() * 3, rng() * 3, 0],
      { x: 1, y: 0.75, z: 1 },
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + 0.3;
    batch.add(
      new THREE.CylinderGeometry(0.1, 0.12, 1.3, 6).rotateZ(Math.PI / 2),
      0x3a2a1e,
      { x: BX, y: y + 0.18 + (i % 2) * 0.08, z: BZ },
      [0, a, 0.25 * (i % 2 ? 1 : -1)],
    );
  }
  for (let i = 0; i < 6; i++)
    batch.add(
      new THREE.DodecahedronGeometry(0.09, 0),
      hdr(0xff5a1a, 1.8),
      { x: BX + range(-0.4, 0.4), y: y + 0.08, z: BZ + range(-0.4, 0.4) },
      undefined,
      undefined,
      true,
    );
  flame(BX, y + 0.15, BZ, true, 1.9);
  addSmokeSource(new THREE.Vector3(BX, y + 1.6, BZ), true);
  frontierSpots.banditFire.set(BX, y, BZ);
}

function buildRoastingSpit(y: number) {
  // spit across the fire, perpendicular to the gate axis
  const sr = G + Math.PI / 2;
  const S = local(BX, BZ, sr);
  for (const s of [-1, 1]) {
    const [px, pz] = S(s * 1.45, 0);
    const py = groundHeight(px, pz);
    cylinderBetween(vec3(px, py - 0.2, pz), vec3(px, py + 1.05, pz), 0.04, WOOD_D, 5);
    const [ax, az] = S(s * 1.45, 0.16),
      [bx, bz] = S(s * 1.45, -0.16);
    cylinderBetween(vec3(px, py + 0.95, pz), vec3(ax, py + 1.3, az), 0.03, WOOD_D, 4);
    cylinderBetween(vec3(px, py + 0.95, pz), vec3(bx, py + 1.3, bz), 0.03, WOOD_D, 4);
  }
  {
    const [ax, az] = S(-1.75, 0),
      [bx, bz] = S(1.75, 0);
    cylinderBetween(vec3(ax, y + 1.15, az), vec3(bx, y + 1.15, bz), 0.035, 0x3a2a1e, 5);
    // a roasting boar haunch
    batch.add(new THREE.IcosahedronGeometry(0.4, 1), 0x7a3a1e, { x: BX, y: y + 1.12, z: BZ }, [0, sr, 0], {
      x: 1.6,
      y: 0.85,
      z: 0.9,
    });
    const [lx, lz] = S(0.75, 0);
    batch.add(new THREE.IcosahedronGeometry(0.18, 0), 0x8a4a2a, { x: lx, y: y + 1.12, z: lz }, [0, sr, 0], {
      x: 1.2,
      y: 0.8,
      z: 0.8,
    });
    const [ex, ez] = S(0.98, 0);
    batch.add(new THREE.SphereGeometry(0.07, 6, 4), BONE, { x: ex, y: y + 1.12, z: ez });
    const [hx, hz] = S(1.7, 0.02);
    batch.box(0.06, 0.3, 0.06, WOOD_D, hx, y + 1.0, hz, sr);
  }
}

function buildSeatsAndPot() {
  for (let i = 0; i < 4; i++) {
    const a = G + Math.PI / 4 + (i * Math.PI) / 2;
    const [lx, lz] = pos(a, 3.3);
    seatLog(lx, lz, yawAlong(0, 0, -Math.sin(a), Math.cos(a)), range(1.8, 2.3));
  }
  // tankards and a cooking pot by the seats
  for (let i = 0; i < 3; i++) {
    const a = G + 0.2 + i * 2.1;
    const [tx, tz] = pos(a, 2.55);
    batch.cyl(0.07, 0.065, 0.16, 7, 0x6e4a2e, tx, groundHeight(tx, tz) + 0.08, tz);
  }
  const [kx, kz] = pos(G - 0.5, 2.6);
  batch.cyl(0.32, 0.26, 0.4, 10, 0x2a2a2e, kx, groundHeight(kx, kz) + 0.2, kz);
  batch.cyl(0.26, 0.26, 0.03, 10, 0x6a4a2a, kx, groundHeight(kx, kz) + 0.39, kz);
}
