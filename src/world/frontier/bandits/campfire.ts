// The central campfire: a stone ring and burning logs, a roasting spit, seat logs, tankards and a cooking pot.
import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { addSmokeSource } from '../../../game/smoke';
import { reserve } from '../../nature';
import { addFlame } from '../../structures';
import { frontierSpots } from '../spots';
import { WOOD_DARK, BONE, localToWorld, yawAlong, groundHeight, vec3, cylinderBetween, seatLog } from '../props';
import { CAMP_X, CAMP_Z, GATE_ANGLE, campPoint } from './camp-frame';

export function buildCampfire() {
  const y = groundHeight(CAMP_X, CAMP_Z);
  buildFirePit(y);
  buildRoastingSpit(y);
  buildSeatsAndPot();
  reserve(CAMP_X, CAMP_Z, 4.5);
}

function buildFirePit(y: number) {
  batch.cyl(1.25, 1.3, 0.05, 12, 0x2e2622, CAMP_X, y + 0.02, CAMP_Z);
  for (let i = 0; i < 11; i++) {
    const angle = (i / 11) * Math.PI * 2;
    const stoneX = CAMP_X + Math.cos(angle) * 1.1,
      stoneZ = CAMP_Z + Math.sin(angle) * 1.1;
    batch.add(
      new THREE.DodecahedronGeometry(range(0.22, 0.3), 0),
      pick([0x77736c, 0x6a665f, 0x84807a]),
      { x: stoneX, y: groundHeight(stoneX, stoneZ) + 0.1, z: stoneZ },
      [rng() * 3, rng() * 3, 0],
      { x: 1, y: 0.75, z: 1 },
    );
  }
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI + 0.3;
    batch.add(
      new THREE.CylinderGeometry(0.1, 0.12, 1.3, 6).rotateZ(Math.PI / 2),
      0x3a2a1e,
      { x: CAMP_X, y: y + 0.18 + (i % 2) * 0.08, z: CAMP_Z },
      [0, angle, 0.25 * (i % 2 ? 1 : -1)],
    );
  }
  for (let i = 0; i < 6; i++)
    batch.add(
      new THREE.DodecahedronGeometry(0.09, 0),
      hdrColor(0xff5a1a, 1.8),
      { x: CAMP_X + range(-0.4, 0.4), y: y + 0.08, z: CAMP_Z + range(-0.4, 0.4) },
      undefined,
      undefined,
      true,
    );
  addFlame(CAMP_X, y + 0.15, CAMP_Z, true, 1.9);
  addSmokeSource(new THREE.Vector3(CAMP_X, y + 1.6, CAMP_Z), true);
  frontierSpots.banditFire.set(CAMP_X, y, CAMP_Z);
}

function buildRoastingSpit(y: number) {
  // spit across the fire, perpendicular to the gate axis
  const spitYaw = GATE_ANGLE + Math.PI / 2;
  const spitToWorld = localToWorld(CAMP_X, CAMP_Z, spitYaw);
  for (const side of [-1, 1]) {
    const [px, pz] = spitToWorld(side * 1.45, 0);
    const postY = groundHeight(px, pz);
    cylinderBetween(vec3(px, postY - 0.2, pz), vec3(px, postY + 1.05, pz), 0.04, WOOD_DARK, 5);
    const [ax, az] = spitToWorld(side * 1.45, 0.16),
      [bx, bz] = spitToWorld(side * 1.45, -0.16);
    cylinderBetween(vec3(px, postY + 0.95, pz), vec3(ax, postY + 1.3, az), 0.03, WOOD_DARK, 4);
    cylinderBetween(vec3(px, postY + 0.95, pz), vec3(bx, postY + 1.3, bz), 0.03, WOOD_DARK, 4);
  }
  {
    const [ax, az] = spitToWorld(-1.75, 0),
      [bx, bz] = spitToWorld(1.75, 0);
    cylinderBetween(vec3(ax, y + 1.15, az), vec3(bx, y + 1.15, bz), 0.035, 0x3a2a1e, 5);
    // a roasting boar haunch
    batch.add(new THREE.IcosahedronGeometry(0.4, 1), 0x7a3a1e, { x: CAMP_X, y: y + 1.12, z: CAMP_Z }, [0, spitYaw, 0], {
      x: 1.6,
      y: 0.85,
      z: 0.9,
    });
    const [shankX, shankZ] = spitToWorld(0.75, 0);
    batch.add(
      new THREE.IcosahedronGeometry(0.18, 0),
      0x8a4a2a,
      { x: shankX, y: y + 1.12, z: shankZ },
      [0, spitYaw, 0],
      {
        x: 1.2,
        y: 0.8,
        z: 0.8,
      },
    );
    const [boneX, boneZ] = spitToWorld(0.98, 0);
    batch.add(new THREE.SphereGeometry(0.07, 6, 4), BONE, { x: boneX, y: y + 1.12, z: boneZ });
    const [hookX, hookZ] = spitToWorld(1.7, 0.02);
    batch.box(0.06, 0.3, 0.06, WOOD_DARK, hookX, y + 1.0, hookZ, spitYaw);
  }
}

function buildSeatsAndPot() {
  for (let i = 0; i < 4; i++) {
    const angle = GATE_ANGLE + Math.PI / 4 + (i * Math.PI) / 2;
    const [seatX, seatZ] = campPoint(angle, 3.3);
    seatLog(seatX, seatZ, yawAlong(0, 0, -Math.sin(angle), Math.cos(angle)), range(1.8, 2.3));
  }
  // tankards and a cooking pot by the seats
  for (let i = 0; i < 3; i++) {
    const angle = GATE_ANGLE + 0.2 + i * 2.1;
    const [tankardX, tankardZ] = campPoint(angle, 2.55);
    batch.cyl(0.07, 0.065, 0.16, 7, 0x6e4a2e, tankardX, groundHeight(tankardX, tankardZ) + 0.08, tankardZ);
  }
  const [potX, potZ] = campPoint(GATE_ANGLE - 0.5, 2.6);
  batch.cyl(0.32, 0.26, 0.4, 10, 0x2a2a2e, potX, groundHeight(potX, potZ) + 0.2, potZ);
  batch.cyl(0.26, 0.26, 0.03, 10, 0x6a4a2a, potX, groundHeight(potX, potZ) + 0.39, potZ);
}
