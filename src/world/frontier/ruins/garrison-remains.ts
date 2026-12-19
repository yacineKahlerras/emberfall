// What the dead garrison left: braziers of ghostly green fire, scattered bones, a shield and sword, a ghost-light.
import * as THREE from 'three';
import { batch, hdr } from '../../../core/batch';
import { range, rng } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD_D, BONE, groundHeight, brazier, greenFlame } from '../props';
import type { RuinsSite } from './site';

export function placeGhostBraziers(site: RuinsSite) {
  const { Ro, D, ring } = site;
  for (const s of [-1, 1]) {
    const [bx, bz] = ring(D + s * 0.42, Ro + 2.4);
    const fy = brazier(bx, bz, 1.15);
    greenFlame(bx, fy, bz, s === 1, 1.15);
    reserve(bx, bz, 0.8);
  }
}

export function scatterBones(site: RuinsSite) {
  const { Ro, D, angD, ring } = site;
  // bones and a broken shield: the garrison that did not leave
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2,
      r = range(Ro + 1.5, 14);
    const [bx, bz] = ring(a, r);
    if (angD(a, D) < 0.3) continue;
    const by = groundHeight(bx, bz);
    if (i % 3 === 0) {
      batch.add(new THREE.IcosahedronGeometry(0.15, 1), BONE, { x: bx, y: by + 0.12, z: bz }, [0, rng() * 6, 0], {
        x: 1,
        y: 0.9,
        z: 1.15,
      });
    }
    batch.add(
      new THREE.CylinderGeometry(0.035, 0.035, 0.5, 5).rotateZ(Math.PI / 2),
      BONE,
      { x: bx + 0.25, y: by + 0.04, z: bz },
      [0, rng() * 6, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.03, 0.03, 0.4, 5).rotateZ(Math.PI / 2),
      BONE,
      { x: bx - 0.1, y: by + 0.04, z: bz + 0.2 },
      [0, rng() * 6, 0],
    );
  }
}

export function dropShieldAndSword(site: RuinsSite) {
  const { Ro, D, ring } = site;
  const [sx, sz] = ring(D - 0.9, Ro + 3);
  batch.add(
    new THREE.CylinderGeometry(0.45, 0.45, 0.06, 10),
    0x4a5a6a,
    { x: sx, y: groundHeight(sx, sz) + 0.12, z: sz },
    [0.25, 0.7, 0],
  );
  batch.add(
    new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8),
    0x8a8a90,
    { x: sx, y: groundHeight(sx, sz) + 0.16, z: sz },
    [0.25, 0.7, 0],
  );
  const [wx, wz] = ring(D - 1.05, Ro + 3.6);
  batch.add(
    new THREE.BoxGeometry(0.06, 0.02, 1.0),
    0x9aa0a8,
    { x: wx, y: groundHeight(wx, wz) + 0.04, z: wz },
    [0, 0.9, 0],
  );
  batch.add(
    new THREE.BoxGeometry(0.3, 0.05, 0.06),
    WOOD_D,
    { x: wx, y: groundHeight(wx, wz) + 0.05, z: wz },
    [0, 0.9, 0],
  );
}

export function placeGhostLight(site: RuinsSite) {
  const { Ri, floorY, D, ring } = site;
  const [gx, gz] = ring(D, Ri - 0.5);
  batch.box(0.12, 0.12, 0.12, hdr(0x7affb0, 1.6), gx, floorY + 2.6, gz, 0, true);
}
