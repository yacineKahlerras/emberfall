/** Small props for the landmarks and vignettes: sacks, barrels, apples, flowers, swords, shields, helmets, bedrolls. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch } from '../../core/batch';
import { IRON_COLOR, propBox } from '../frontier/props';
import { addTransformed, groundHeight, pickRandom, random, randomRange, vec3 } from './kit';

// ---------------------------------------------------------------------------------------------
// Small props in the vignettes (own RNG: the shared prop helpers draw from the world seed)
// ---------------------------------------------------------------------------------------------

export function addSack(x: number, z: number, rot: number, scale = 1, groundY?: number, tilt = 0) {
  const y = (groundY ?? groundHeight(x, z)) + 0.3 * scale;
  batch.add(
    new THREE.IcosahedronGeometry(0.34, 1),
    pickRandom([0xc8b08a, 0xbca37c, 0xd2bc94]),
    { x, y, z },
    [tilt, rot, randomRange(-0.15, 0.15)],
    { x: scale, y: scale * 0.9, z: scale * 0.85 },
  );
}

export function addBarrelOnSide(x: number, z: number, rot: number) {
  const y = groundHeight(x, z) + 0.42;
  const geometry = new THREE.CylinderGeometry(0.4, 0.4, 1, 10).rotateZ(Math.PI / 2);
  batch.add(geometry, 0x7a5233, { x, y, z }, [0, rot, 0]);
  const toWorld = localToWorld(x, z, rot);
  for (const lx of [-0.3, 0.3]) {
    const [px, pz] = toWorld(lx, 0);
    batch.add(
      new THREE.CylinderGeometry(0.415, 0.415, 0.07, 10).rotateZ(Math.PI / 2),
      IRON_COLOR,
      { x: px, y, z: pz },
      [0, rot, 0],
    );
  }
  const [ex, ez] = toWorld(0.5, 0);
  batch.add(new THREE.CylinderGeometry(0.33, 0.33, 0.03, 10).rotateZ(Math.PI / 2), 0x8a6442, { x: ex, y, z: ez }, [
    0,
    rot,
    0,
  ]);
  propBox(x, y, z, 0.5, 0.4, 0.4, rot);
}

export function scatterApples(x: number, z: number, count: number, radius: number, color = 0xc8342a) {
  for (let i = 0; i < count; i++) {
    const angle = random() * 6.28,
      distance = Math.sqrt(random()) * radius;
    const px = x + Math.cos(angle) * distance,
      pz = z + Math.sin(angle) * distance;
    batch.add(new THREE.IcosahedronGeometry(0.075, 0), i % 5 === 4 ? 0x8bc34a : color, {
      x: px,
      y: groundHeight(px, pz) + 0.06,
      z: pz,
    });
  }
}

export function scatterFlowers(
  x: number,
  z: number,
  count: number,
  radius: number,
  colors = [0xf2e7a0, 0xffffff, 0xb48ad8, 0xe85a6a],
) {
  for (let i = 0; i < count; i++) {
    const angle = random() * 6.28,
      distance = Math.sqrt(random()) * radius;
    const px = x + Math.cos(angle) * distance,
      pz = z + Math.sin(angle) * distance,
      y = groundHeight(px, pz);
    const stemHeight = randomRange(0.18, 0.32);
    batch.add(new THREE.CylinderGeometry(0.008, 0.012, stemHeight, 3), 0x4c7a30, {
      x: px,
      y: y + stemHeight / 2,
      z: pz,
    });
    batch.add(
      new THREE.IcosahedronGeometry(0.045, 0),
      pickRandom(colors),
      { x: px, y: y + stemHeight, z: pz },
      undefined,
      {
        x: 1,
        y: 0.6,
        z: 1,
      },
    );
  }
}

/** A short arming sword, `length` long, standing on its tip at `tipPosition` and leaning by `tilt` toward `yaw`. */
export function addSmallSword(tipPosition: THREE.Vector3, yaw: number, tilt: number, length = 1.1, isRusty = false) {
  const matrix = new THREE.Matrix4().compose(
    tipPosition,
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')),
    vec3(1, 1, 1),
  );
  const steel = isRusty ? 0x7d6a5c : 0xa8b0b6;
  addTransformed(
    batch,
    new THREE.CylinderGeometry(0.06, 0.02, length, 4).scale(1, 1, 0.25).translate(0, length / 2, 0),
    steel,
    matrix,
  );
  addTransformed(batch, new THREE.BoxGeometry(0.34, 0.05, 0.06).translate(0, length, 0), 0x4a4038, matrix);
  addTransformed(
    batch,
    new THREE.CylinderGeometry(0.025, 0.03, 0.22, 5).translate(0, length + 0.13, 0),
    0x3e2a1e,
    matrix,
  );
  addTransformed(batch, new THREE.IcosahedronGeometry(0.045, 0).translate(0, length + 0.26, 0), 0x6a5a40, matrix);
}

export function addRoundShield(
  x: number,
  z: number,
  y: number,
  yaw: number,
  tilt: number,
  color: number,
  radius = 0.42,
) {
  const rotation: [number, number, number] = [tilt, yaw, 0];
  batch.add(new THREE.CylinderGeometry(radius, radius, 0.06, 12).rotateX(Math.PI / 2), color, { x, y, z }, rotation);
  batch.add(new THREE.TorusGeometry(radius, 0.03, 4, 14), 0x4a4038, { x, y, z }, rotation);
  const toWorld = localToWorld(x, z, yaw);
  const [bx, bz] = toWorld(0, Math.cos(tilt) * 0.04);
  batch.add(
    new THREE.SphereGeometry(0.09, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
    0x8a8070,
    { x: bx, y: y - Math.sin(tilt) * 0.04, z: bz },
    rotation,
  );
}

export function addHelmet(x: number, y: number, z: number, yaw: number, tiltX = 0, tiltZ = 0) {
  const rotation: [number, number, number] = [tiltX, yaw, tiltZ];
  batch.add(new THREE.SphereGeometry(0.2, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0x6e7278, { x, y, z }, rotation, {
    x: 1,
    y: 1.15,
    z: 1.05,
  });
  batch.add(new THREE.CylinderGeometry(0.205, 0.215, 0.12, 9, 1, true), 0x5e6268, { x, y: y - 0.05, z }, rotation);
  batch.add(new THREE.BoxGeometry(0.03, 0.18, 0.06), 0x5a5e64, { x, y: y + 0.02, z }, rotation);
}

export function addBedroll(x: number, z: number, rot: number, blanket: number, roll: number) {
  const y = groundHeight(x, z);
  batch.add(new THREE.BoxGeometry(0.85, 0.07, 1.8), blanket, { x, y: y + 0.04, z }, [0, rot, 0]);
  const toWorld = localToWorld(x, z, rot);
  const [rx, rz] = toWorld(0, 0.82);
  batch.add(new THREE.CylinderGeometry(0.17, 0.17, 0.85, 8).rotateZ(Math.PI / 2), roll, { x: rx, y: y + 0.17, z: rz }, [
    0,
    rot,
    0,
  ]);
  const [px, pz] = toWorld(0, -0.65);
  batch.add(new THREE.BoxGeometry(0.5, 0.1, 0.3), 0xd8ccb0, { x: px, y: y + 0.1, z: pz }, [0, rot, 0.05]);
}
