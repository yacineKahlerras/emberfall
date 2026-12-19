/** Wayside vignette: a fallen tree over an old track, half sawn through. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { propBox, propCylinder, WOOD_DARK, WOOD_LIGHT } from '../frontier/props';
import { claimSpot, groundHeight, lump, randomRange, addTaperedCylinder, UP, vec3 } from './kit';

/** South-west of town: a tree that came down over an old track, half sawn through, the saw still in it. */
export function buildFallenTree() {
  const x = -34,
    z = 118;
  claimSpot(x, z, 7, 'fallen tree');
  const rot = 0.5;
  const toWorld = localToWorld(x, z, rot);
  const [ax, az] = toWorld(-5.5, 0),
    [bx, bz] = toWorld(5.5, 0);
  const ya = groundHeight(ax, az) + 0.95,
    yb = groundHeight(bx, bz) + 0.45;
  const BARK = 0x5e4330;
  addTaperedCylinder(batch, vec3(ax, ya, az), vec3(bx, yb, bz), 0.55, 0.38, BARK, 9);
  const yaw = Math.atan2(-(bz - az), bx - ax);
  const trunkRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, Math.atan2(yb - ya, 11), 'YXZ'));
  staticBox((ax + bx) / 2, (ya + yb) / 2, (az + bz) / 2, 5.6, 0.5, 0.5, trunkRotation);
  // the root plate torn out of the ground, standing on edge, and the pit it left
  {
    const [rx, rz] = toWorld(-6.0, 0),
      ry = groundHeight(rx, rz);
    batch.add(
      lump(new THREE.CylinderGeometry(1.7, 1.7, 0.6, 10), 0.14, 2).rotateZ(Math.PI / 2),
      0x7a6046,
      { x: rx, y: ry + 1.2, z: rz },
      [0, rot, 0],
    );
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const [px, pz] = localToWorld(rx, rz, rot)(-0.35, Math.cos(a) * 1.5);
      addTaperedCylinder(
        batch,
        vec3(px, ry + 1.2 + Math.sin(a) * 1.5, pz),
        vec3(px - 0.6, ry + 1.2 + Math.sin(a) * randomRange(1.8, 2.4), pz + Math.cos(a) * 0.5),
        0.09,
        0.02,
        0x4a3426,
        4,
      );
    }
    const [hx, hz] = toWorld(-6.8, 0);
    batch.add(new THREE.CircleGeometry(1.4, 10).rotateX(-Math.PI / 2), 0x3e3024, {
      x: hx,
      y: groundHeight(hx, hz) + 0.03,
      z: hz,
    });
    staticBox(rx, ry + 1.2, rz, 0.3, 1.5, 1.6, new THREE.Quaternion().setFromAxisAngle(UP, rot));
  }
  // dead branches at the crown end
  for (let k = 0; k < 6; k++) {
    const t = 0.55 + k * 0.08;
    const p = vec3(ax + (bx - ax) * t, ya + (yb - ya) * t, az + (bz - az) * t);
    const a = rot + (k % 2 ? 1 : -1) * randomRange(0.6, 1.2);
    addTaperedCylinder(
      batch,
      p,
      p
        .clone()
        .add(vec3(Math.sin(a) * randomRange(1.2, 2.2), randomRange(0.3, 1.4), Math.cos(a) * randomRange(1.2, 2.2))),
      0.12,
      0.03,
      BARK,
      5,
    );
  }
  // half-cut: the kerf, a crosscut saw standing in it, sawdust beneath
  const t = 0.3;
  const cut = vec3(ax + (bx - ax) * t, ya + (yb - ya) * t, az + (bz - az) * t);
  batch.add(
    new THREE.CylinderGeometry(0.565, 0.565, 0.05, 9).rotateZ(Math.PI / 2),
    0xc9a27a,
    { x: cut.x, y: cut.y, z: cut.z },
    [0, yaw, 0.0],
  );
  batch.add(new THREE.BoxGeometry(0.02, 0.24, 1.7), 0xb0b8bc, { x: cut.x, y: cut.y + 0.5, z: cut.z }, [0, yaw, 0]);
  for (const s of [-1, 1]) {
    const ex = cut.x + Math.sin(yaw + Math.PI / 2) * 0.95 * s * -1,
      ez = cut.z + Math.cos(yaw + Math.PI / 2) * 0.95 * s * -1;
    batch.add(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 5), WOOD_LIGHT, { x: ex, y: cut.y + 0.55, z: ez });
  }
  batch.add(
    new THREE.SphereGeometry(0.4, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2),
    0xd8b88a,
    { x: cut.x, y: groundHeight(cut.x, cut.z), z: cut.z },
    undefined,
    { x: 1, y: 0.25, z: 1 },
  );
  // a sawhorse, cut rounds, an axe left in a stump
  const [sx, sz] = toWorld(-1.5, 2.8),
    sy = groundHeight(sx, sz);
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      const [px, pz] = localToWorld(sx, sz, rot)(s * 0.55, e * 0.3);
      addTaperedCylinder(
        batch,
        vec3(px, sy - 0.05, pz),
        vec3(sx + (px - sx) * 0.2, sy + 0.75, sz + (pz - sz) * 0.2),
        0.035,
        0.035,
        WOOD_DARK,
        4,
      );
    }
  batch.add(
    new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5).rotateZ(Math.PI / 2),
    WOOD_DARK,
    { x: sx, y: sy + 0.75, z: sz },
    [0, rot, 0],
  );
  batch.add(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 8).rotateZ(Math.PI / 2), BARK, { x: sx, y: sy + 0.98, z: sz }, [
    0,
    rot,
    0,
  ]);
  for (let k = 0; k < 4; k++) {
    const [px, pz] = toWorld(randomRange(-3, 0), randomRange(3.6, 5));
    const r = randomRange(0.3, 0.45);
    batch.add(new THREE.CylinderGeometry(r, r, 0.4, 9), BARK, { x: px, y: groundHeight(px, pz) + 0.2, z: pz });
    batch.add(new THREE.CylinderGeometry(r * 0.94, r * 0.94, 0.02, 9), 0xc9a27a, {
      x: px,
      y: groundHeight(px, pz) + 0.41,
      z: pz,
    });
  }
  const [kx, kz] = toWorld(2.2, 3.2),
    ky = groundHeight(kx, kz);
  batch.add(new THREE.CylinderGeometry(0.42, 0.48, 0.55, 9), BARK, { x: kx, y: ky + 0.27, z: kz });
  batch.add(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 9), 0xc9a27a, { x: kx, y: ky + 0.55, z: kz });
  batch.add(new THREE.BoxGeometry(0.06, 0.16, 0.3), 0x8a9094, { x: kx + 0.05, y: ky + 0.58, z: kz }, [0, rot, 0.2]);
  batch.add(
    new THREE.CylinderGeometry(0.025, 0.03, 0.85, 5),
    WOOD_LIGHT,
    { x: kx + 0.3, y: ky + 0.85, z: kz },
    [0, 0, -0.7],
  );
  propCylinder(kx, ky + 0.27, kz, 0.28, 0.48);
  propBox(sx, sy + 0.5, sz, 0.6, 0.5, 0.3, rot);
}
