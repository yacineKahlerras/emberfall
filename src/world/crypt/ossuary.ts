/** The pillared ossuary: walls of stacked skulls and bones (instanced), an iron chandelier, broken coffins, the dead underfoot. */
import * as THREE from 'three';
import { staticBox, staticCylinder } from '../../core/physics';
import {
  rand,
  rr,
  TRIM,
  IRON,
  RUST,
  skullGeometry,
  boneEndGeometry,
  skull,
  bone,
  bonePile,
  candle,
  candles,
  coffin,
  sconce,
  chain,
} from './kit';
import { OSS, W } from './plan';
import { S, B, webs, root, stone } from './shared';
import { room, pilastersZ, cornerWebs } from './masonry';
import { lightAt, fire } from './light-pool';

/** Instanced skulls and stacked bone ends lining the ossuary's wall panels. */
const skullM: THREE.Matrix4[] = [],
  boneM: THREE.Matrix4[] = [];
function boneWall(x0: number, z0: number, x1: number, z1: number, yaw: number) {
  // face: point on the wall surface; the panel runs from (x0,z0) to (x1,z1) along the wall
  const len = Math.hypot(x1 - x0, z1 - z0),
    ux = (x1 - x0) / len,
    uz = (z1 - z0) / len;
  const nx = Math.sin(yaw),
    nz = Math.cos(yaw);
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    s = new THREE.Vector3();
  const put = (list: THREE.Matrix4[], t: number, y: number, out: number, sc: number, dy: number, tilt: number) => {
    e.set(tilt, yaw + dy, rr(-0.06, 0.06), 'YXZ');
    q.setFromEuler(e);
    s.setScalar(sc);
    list.push(m.compose(new THREE.Vector3(x0 + ux * t + nx * out, y, z0 + uz * t + nz * out), q, s).clone());
  };
  // dark backing so gaps between bones read as depth
  const along = Math.abs(ux) > 0.5;
  const mx = (x0 + x1) / 2 + nx * 0.1,
    mz = (z0 + z1) / 2 + nz * 0.1;
  B.box(along ? len : 0.2, 2.15, along ? 0.2 : len, 0x1e1914, mx, 1.375, mz);
  staticBox(mx + nx * 0.12, 1.3, mz + nz * 0.12, along ? len / 2 : 0.24, 1.3, along ? 0.24 : len / 2);
  let y = 0.42;
  const unit = () => {
    for (let r = 0; r < 3; r++) {
      for (let t = 0.07 + (r % 2) * 0.05; t < len - 0.05; t += rr(0.095, 0.115))
        put(
          boneM,
          t,
          y + 0.04 + rr(-0.008, 0.008),
          0.36 + rr(-0.02, 0.02),
          rr(0.9, 1.1),
          rr(-0.08, 0.08),
          rr(-0.05, 0.05),
        );
      y += 0.085;
    }
    for (let t = 0.14; t < len - 0.1; t += rr(0.25, 0.28))
      put(skullM, t, y, 0.29 + rr(-0.02, 0.02), rr(0.95, 1.08), rr(-0.15, 0.15), rr(-0.08, 0.05));
    y += 0.25;
  };
  for (let i = 0; i < 4; i++) unit();
  // a stone ledge on top with a last row of skulls and candles
  B.box(along ? len + 0.1 : 0.62, 0.12, along ? 0.62 : len + 0.1, 0x7e786e, mx + nx * 0.2, y + 0.06, mz + nz * 0.2);
  y += 0.12;
  for (let t = 0.2; t < len - 0.15; t += rr(0.3, 0.42))
    put(skullM, t, y, 0.3, rr(0.95, 1.05), rr(-0.3, 0.3), rr(-0.1, 0.1));
  for (let t = rr(0.4, 0.9); t < len - 0.3; t += rr(0.8, 1.5))
    candles(B, x0 + ux * t + nx * 0.5, y, z0 + uz * t + nz * 0.5, 1 + Math.floor(rand() * 2), 0.08);
}

/** Z of the three rows of pillars. */
const PZ = [-431, -436, -441];

export function buildOssuary() {
  const R = OSS;
  room(R, { n: 0, s: 0 });
  buildPillarsAndBoneWalls();
  buildChandelier();
  scatterOssuaryClutter();
  hangOssuaryWebs();
}

function buildPillarsAndBoneWalls() {
  const R = OSS;
  // pillars, ribs between them and onto the walls
  for (const x of [-5, 5])
    for (const z of PZ) {
      S.cyl(0.52, 0.58, R.h, 12, stone(), x, R.h / 2, z);
      staticCylinder(x, R.h / 2, z, R.h / 2, 0.6);
      S.box(1.35, 0.5, 1.35, TRIM, x, 0.25, z);
      S.cyl(0.66, 0.7, 0.22, 12, 0x8a8276, x, 0.6, z);
      S.box(1.3, 0.42, 1.3, TRIM, x, R.h - 0.55, z);
      S.cyl(0.6, 0.52, 0.3, 12, 0x8a8276, x, R.h - 0.9, z);
    }
  for (const z of PZ) S.box(W(R), 0.55, 0.62, TRIM, 0, R.h - 0.27, z);
  for (const x of [-5, 5]) S.box(0.62, 0.55, R.z1 - R.z0, TRIM, x, R.h - 0.27, (R.z0 + R.z1) / 2);
  pilastersZ(R.x0, 1, PZ, R.h - 0.6);
  pilastersZ(R.x1, -1, PZ, R.h - 0.6);
  // bone walls between the pilasters, and either side of the doors
  const panels = [
    [R.z1 - 0.3, -431.5],
    [-430.5, -436.5],
    [-435.5, -441.5],
    [-440.5, R.z0 + 0.3],
  ];
  for (const [a, b] of panels) {
    boneWall(R.x0, a, R.x0, b, Math.PI / 2);
    boneWall(R.x1, a, R.x1, b, -Math.PI / 2);
  }
  for (const s of [-1, 1]) {
    boneWall(s * 2.55, R.z0, s * (R.x1 - 0.4), R.z0, 0);
    boneWall(s * 2.55, R.z1, s * (R.x1 - 0.4), R.z1, Math.PI);
  }
}

function buildChandelier() {
  const R = OSS;
  // the iron chandelier over the middle
  const cz = -436,
    cy = 4.3;
  B.add(new THREE.TorusGeometry(1.1, 0.06, 5, 24), IRON, { x: 0, y: cy, z: cz }, [Math.PI / 2, 0, 0]);
  B.add(new THREE.TorusGeometry(0.55, 0.04, 4, 16), IRON, { x: 0, y: cy + 0.05, z: cz }, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    B.add(
      new THREE.CylinderGeometry(0.02, 0.02, 1.15, 4),
      IRON,
      { x: Math.cos(a) * 0.55, y: cy + 0.05, z: cz + Math.sin(a) * 0.55 },
      [0, -a, Math.PI / 2],
    );
  }
  chain(B, 0, R.h, cz, Math.round((R.h - cy - 0.1) / 0.075));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = Math.cos(a) * 1.1,
      z = cz + Math.sin(a) * 1.1;
    B.cyl(0.07, 0.05, 0.06, 6, IRON, x, cy + 0.07, z);
    candle(B, x, cy + 0.1, z, rr(0.12, 0.26), 0.04);
  }
  for (let i = 0; i < 5; i++)
    skull(B, Math.cos(i * 1.26) * 0.55, cy - 0.04, cz + Math.sin(i * 1.26) * 0.55, -i * 1.26 + Math.PI / 2, 0.9);
  lightAt(new THREE.Vector3(0, cy - 0.3, cz), 0xffa050, 24, 17);
  for (const s of [-1, 1]) fire(sconce(B, s * (R.x1 - 0.36), 2.9, -436, -s, 0), 0.55, 12, 13);
  // hanging chains from the ribs
  for (const [x, z, n] of [
    [-5, -433.5, 22],
    [5, -438.5, 30],
    [-2.5, -441, 16],
    [2.5, -431, 26],
  ] as const)
    chain(B, x, R.h - 0.55, z, n, RUST);
}

function scatterOssuaryClutter() {
  const R = OSS;
  // coffins stacked and broken around the edges, bones everywhere underfoot
  coffin(B, -8.6, 0, -428.6, 1.45, 'shut');
  coffin(B, -8.5, 0.48, -428.9, 1.6, 'ajar');
  coffin(B, 8.3, 0, -444.2, -1.4, 'broken');
  coffin(B, 7.9, 0, -428.4, 0.2, 'ajar', 0.03);
  coffin(B, -7.6, 0, -444.4, -0.25, 'broken');
  for (const [x, z, r, n] of [
    [-9.4, -437.5, 0.8, 10],
    [9.2, -433.4, 0.7, 8],
    [-2.8, -444.6, 0.5, 6],
    [3.1, -427.4, 0.5, 5],
    [0.4, -439.2, 0.4, 4],
    [-6.4, -433.3, 0.4, 4],
    [6.8, -440.6, 0.5, 6],
  ] as const)
    bonePile(B, x, 0, z, r, n);
  for (let i = 0; i < 26; i++) bone(B, rr(-10, 10), 0, rr(R.z0 + 1, R.z1 - 1), rand() * 6, rr(0.25, 0.45));
  for (let i = 0; i < 7; i++) skull(B, rr(-9.5, 9.5), 0, rr(R.z0 + 1, R.z1 - 1), rand() * 6, 1, rr(-0.5, 0.5));
  for (const x of [-5, 5])
    for (const z of PZ)
      if (rand() < 0.7)
        candles(
          B,
          x + (rand() < 0.5 ? -0.58 : 0.58),
          0.5,
          z + (rand() < 0.5 ? -0.58 : 0.58),
          2 + Math.floor(rand() * 2),
          0.06,
        );
}

function hangOssuaryWebs() {
  const R = OSS;
  // cobwebs between pillar capitals and ribs
  for (const x of [-5, 5])
    for (const z of PZ) {
      if (rand() < 0.4) continue;
      const c = new THREE.Vector3(x + (rand() < 0.5 ? -0.66 : 0.66), R.h - 0.55, z);
      webs.corner(
        c,
        new THREE.Vector3(0, 0, rand() < 0.5 ? 1 : -1),
        new THREE.Vector3(0, -1, 0),
        rr(1, 1.8),
        rr(0.8, 1.3),
      );
    }
  cornerWebs(R, R.h - 0.6);
}

/** Flush the skulls and bone ends gathered by boneWall() into two instanced meshes under the crypt root. */
export function buildOssuaryBoneInstances() {
  // ossuary skulls and bones, instanced
  const skullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const sk = new THREE.InstancedMesh(skullGeometry(), skullMat, skullM.length);
  skullM.forEach((m, i) => {
    sk.setMatrixAt(i, m);
    sk.setColorAt(i, new THREE.Color().setScalar(rr(0.72, 1.05)));
  });
  const bn = new THREE.InstancedMesh(boneEndGeometry(), skullMat, boneM.length);
  boneM.forEach((m, i) => {
    bn.setMatrixAt(i, m);
    bn.setColorAt(i, new THREE.Color().setScalar(rr(0.6, 1.0)));
  });
  for (const im of [sk, bn]) {
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    root.add(im);
  }
}
