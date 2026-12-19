/** The pillared ossuary: walls of stacked skulls and bones (instanced), an iron chandelier, broken coffins, the dead underfoot. */
import * as THREE from 'three';
import { staticBox, staticCylinder } from '../../core/physics';
import {
  random,
  randomRange,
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
import { OSSUARY, roomWidth } from './plan';
import { masonryBatch, propBatch, cobwebs, cryptRoot, randomStoneColor } from './shared';
import { addRoomShell, addPilastersAlongZ, addCornerWebs } from './masonry';
import { addLightAnchor, addFire } from './light-pool';

/** Instanced skulls and stacked bone ends lining the ossuary's wall panels. */
const wallSkullMatrices: THREE.Matrix4[] = [],
  wallBoneMatrices: THREE.Matrix4[] = [];
function buildBoneWall(x0: number, z0: number, x1: number, z1: number, yaw: number) {
  // face: point on the wall surface; the panel runs from (x0,z0) to (x1,z1) along the wall
  const length = Math.hypot(x1 - x0, z1 - z0),
    alongX = (x1 - x0) / length,
    alongZ = (z1 - z0) / length;
  const outX = Math.sin(yaw),
    outZ = Math.cos(yaw);
  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion(),
    euler = new THREE.Euler(),
    scaleVector = new THREE.Vector3();
  const placeInstance = (
    list: THREE.Matrix4[],
    runsAlongX: number,
    y: number,
    outward: number,
    scale: number,
    yawJitter: number,
    tilt: number,
  ) => {
    euler.set(tilt, yaw + yawJitter, randomRange(-0.06, 0.06), 'YXZ');
    rotation.setFromEuler(euler);
    scaleVector.setScalar(scale);
    list.push(
      matrix
        .compose(
          new THREE.Vector3(x0 + alongX * runsAlongX + outX * outward, y, z0 + alongZ * runsAlongX + outZ * outward),
          rotation,
          scaleVector,
        )
        .clone(),
    );
  };
  // dark backing so gaps between bones read as depth
  const runsAlongX = Math.abs(alongX) > 0.5;
  const middleX = (x0 + x1) / 2 + outX * 0.1,
    middleZ = (z0 + z1) / 2 + outZ * 0.1;
  propBatch.box(runsAlongX ? length : 0.2, 2.15, runsAlongX ? 0.2 : length, 0x1e1914, middleX, 1.375, middleZ);
  staticBox(
    middleX + outX * 0.12,
    1.3,
    middleZ + outZ * 0.12,
    runsAlongX ? length / 2 : 0.24,
    1.3,
    runsAlongX ? 0.24 : length / 2,
  );
  let y = 0.42;
  const addCourse = () => {
    for (let row = 0; row < 3; row++) {
      for (
        let runsAlongX = 0.07 + (row % 2) * 0.05;
        runsAlongX < length - 0.05;
        runsAlongX += randomRange(0.095, 0.115)
      )
        placeInstance(
          wallBoneMatrices,
          runsAlongX,
          y + 0.04 + randomRange(-0.008, 0.008),
          0.36 + randomRange(-0.02, 0.02),
          randomRange(0.9, 1.1),
          randomRange(-0.08, 0.08),
          randomRange(-0.05, 0.05),
        );
      y += 0.085;
    }
    for (let runsAlongX = 0.14; runsAlongX < length - 0.1; runsAlongX += randomRange(0.25, 0.28))
      placeInstance(
        wallSkullMatrices,
        runsAlongX,
        y,
        0.29 + randomRange(-0.02, 0.02),
        randomRange(0.95, 1.08),
        randomRange(-0.15, 0.15),
        randomRange(-0.08, 0.05),
      );
    y += 0.25;
  };
  for (let i = 0; i < 4; i++) addCourse();
  // a stone ledge on top with a last row of skulls and candles
  propBatch.box(
    runsAlongX ? length + 0.1 : 0.62,
    0.12,
    runsAlongX ? 0.62 : length + 0.1,
    0x7e786e,
    middleX + outX * 0.2,
    y + 0.06,
    middleZ + outZ * 0.2,
  );
  y += 0.12;
  for (let runsAlongX = 0.2; runsAlongX < length - 0.15; runsAlongX += randomRange(0.3, 0.42))
    placeInstance(
      wallSkullMatrices,
      runsAlongX,
      y,
      0.3,
      randomRange(0.95, 1.05),
      randomRange(-0.3, 0.3),
      randomRange(-0.1, 0.1),
    );
  for (let runsAlongX = randomRange(0.4, 0.9); runsAlongX < length - 0.3; runsAlongX += randomRange(0.8, 1.5))
    candles(
      propBatch,
      x0 + alongX * runsAlongX + outX * 0.5,
      y,
      z0 + alongZ * runsAlongX + outZ * 0.5,
      1 + Math.floor(random() * 2),
      0.08,
    );
}

/** Z of the three rows of pillars. */
const PILLAR_ROW_Z = [-431, -436, -441];

export function buildOssuary() {
  const bounds = OSSUARY;
  addRoomShell(bounds, { n: 0, s: 0 });
  buildPillarsAndBoneWalls();
  buildChandelier();
  scatterOssuaryClutter();
  hangOssuaryWebs();
}

function buildPillarsAndBoneWalls() {
  const bounds = OSSUARY;
  // pillars, ribs between them and onto the walls
  for (const x of [-5, 5])
    for (const z of PILLAR_ROW_Z) {
      masonryBatch.cyl(0.52, 0.58, bounds.h, 12, randomStoneColor(), x, bounds.h / 2, z);
      staticCylinder(x, bounds.h / 2, z, bounds.h / 2, 0.6);
      masonryBatch.box(1.35, 0.5, 1.35, TRIM, x, 0.25, z);
      masonryBatch.cyl(0.66, 0.7, 0.22, 12, 0x8a8276, x, 0.6, z);
      masonryBatch.box(1.3, 0.42, 1.3, TRIM, x, bounds.h - 0.55, z);
      masonryBatch.cyl(0.6, 0.52, 0.3, 12, 0x8a8276, x, bounds.h - 0.9, z);
    }
  for (const z of PILLAR_ROW_Z) masonryBatch.box(roomWidth(bounds), 0.55, 0.62, TRIM, 0, bounds.h - 0.27, z);
  for (const x of [-5, 5])
    masonryBatch.box(0.62, 0.55, bounds.z1 - bounds.z0, TRIM, x, bounds.h - 0.27, (bounds.z0 + bounds.z1) / 2);
  addPilastersAlongZ(bounds.x0, 1, PILLAR_ROW_Z, bounds.h - 0.6);
  addPilastersAlongZ(bounds.x1, -1, PILLAR_ROW_Z, bounds.h - 0.6);
  // bone walls between the pilasters, and either side of the doors
  const panels = [
    [bounds.z1 - 0.3, -431.5],
    [-430.5, -436.5],
    [-435.5, -441.5],
    [-440.5, bounds.z0 + 0.3],
  ];
  for (const [fromZ, toZ] of panels) {
    buildBoneWall(bounds.x0, fromZ, bounds.x0, toZ, Math.PI / 2);
    buildBoneWall(bounds.x1, fromZ, bounds.x1, toZ, -Math.PI / 2);
  }
  for (const side of [-1, 1]) {
    buildBoneWall(side * 2.55, bounds.z0, side * (bounds.x1 - 0.4), bounds.z0, 0);
    buildBoneWall(side * 2.55, bounds.z1, side * (bounds.x1 - 0.4), bounds.z1, Math.PI);
  }
}

function buildChandelier() {
  const bounds = OSSUARY;
  // the iron chandelier over the middle
  const chandelierZ = -436,
    chandelierY = 4.3;
  propBatch.add(new THREE.TorusGeometry(1.1, 0.06, 5, 24), IRON, { x: 0, y: chandelierY, z: chandelierZ }, [
    Math.PI / 2,
    0,
    0,
  ]);
  propBatch.add(new THREE.TorusGeometry(0.55, 0.04, 4, 16), IRON, { x: 0, y: chandelierY + 0.05, z: chandelierZ }, [
    Math.PI / 2,
    0,
    0,
  ]);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    propBatch.add(
      new THREE.CylinderGeometry(0.02, 0.02, 1.15, 4),
      IRON,
      { x: Math.cos(angle) * 0.55, y: chandelierY + 0.05, z: chandelierZ + Math.sin(angle) * 0.55 },
      [0, -angle, Math.PI / 2],
    );
  }
  chain(propBatch, 0, bounds.h, chandelierZ, Math.round((bounds.h - chandelierY - 0.1) / 0.075));
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const x = Math.cos(angle) * 1.1,
      z = chandelierZ + Math.sin(angle) * 1.1;
    propBatch.cyl(0.07, 0.05, 0.06, 6, IRON, x, chandelierY + 0.07, z);
    candle(propBatch, x, chandelierY + 0.1, z, randomRange(0.12, 0.26), 0.04);
  }
  for (let i = 0; i < 5; i++)
    skull(
      propBatch,
      Math.cos(i * 1.26) * 0.55,
      chandelierY - 0.04,
      chandelierZ + Math.sin(i * 1.26) * 0.55,
      -i * 1.26 + Math.PI / 2,
      0.9,
    );
  addLightAnchor(new THREE.Vector3(0, chandelierY - 0.3, chandelierZ), 0xffa050, 24, 17);
  for (const side of [-1, 1]) addFire(sconce(propBatch, side * (bounds.x1 - 0.36), 2.9, -436, -side, 0), 0.55, 12, 13);
  // hanging chains from the ribs
  for (const [x, z, links] of [
    [-5, -433.5, 22],
    [5, -438.5, 30],
    [-2.5, -441, 16],
    [2.5, -431, 26],
  ] as const)
    chain(propBatch, x, bounds.h - 0.55, z, links, RUST);
}

function scatterOssuaryClutter() {
  const bounds = OSSUARY;
  // coffins stacked and broken around the edges, bones everywhere underfoot
  coffin(propBatch, -8.6, 0, -428.6, 1.45, 'shut');
  coffin(propBatch, -8.5, 0.48, -428.9, 1.6, 'ajar');
  coffin(propBatch, 8.3, 0, -444.2, -1.4, 'broken');
  coffin(propBatch, 7.9, 0, -428.4, 0.2, 'ajar', 0.03);
  coffin(propBatch, -7.6, 0, -444.4, -0.25, 'broken');
  for (const [x, z, radius, count] of [
    [-9.4, -437.5, 0.8, 10],
    [9.2, -433.4, 0.7, 8],
    [-2.8, -444.6, 0.5, 6],
    [3.1, -427.4, 0.5, 5],
    [0.4, -439.2, 0.4, 4],
    [-6.4, -433.3, 0.4, 4],
    [6.8, -440.6, 0.5, 6],
  ] as const)
    bonePile(propBatch, x, 0, z, radius, count);
  for (let i = 0; i < 26; i++)
    bone(
      propBatch,
      randomRange(-10, 10),
      0,
      randomRange(bounds.z0 + 1, bounds.z1 - 1),
      random() * 6,
      randomRange(0.25, 0.45),
    );
  for (let i = 0; i < 7; i++)
    skull(
      propBatch,
      randomRange(-9.5, 9.5),
      0,
      randomRange(bounds.z0 + 1, bounds.z1 - 1),
      random() * 6,
      1,
      randomRange(-0.5, 0.5),
    );
  for (const x of [-5, 5])
    for (const z of PILLAR_ROW_Z)
      if (random() < 0.7)
        candles(
          propBatch,
          x + (random() < 0.5 ? -0.58 : 0.58),
          0.5,
          z + (random() < 0.5 ? -0.58 : 0.58),
          2 + Math.floor(random() * 2),
          0.06,
        );
}

function hangOssuaryWebs() {
  const bounds = OSSUARY;
  // cobwebs between pillar capitals and ribs
  for (const x of [-5, 5])
    for (const z of PILLAR_ROW_Z) {
      if (random() < 0.4) continue;
      const webCorner = new THREE.Vector3(x + (random() < 0.5 ? -0.66 : 0.66), bounds.h - 0.55, z);
      cobwebs.corner(
        webCorner,
        new THREE.Vector3(0, 0, random() < 0.5 ? 1 : -1),
        new THREE.Vector3(0, -1, 0),
        randomRange(1, 1.8),
        randomRange(0.8, 1.3),
      );
    }
  addCornerWebs(bounds, bounds.h - 0.6);
}

/** Flush the skulls and bone ends gathered by boneWall() into two instanced meshes under the crypt root. */
export function buildOssuaryBoneInstances() {
  // ossuary skulls and bones, instanced
  const boneMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const skulls = new THREE.InstancedMesh(skullGeometry(), boneMaterial, wallSkullMatrices.length);
  wallSkullMatrices.forEach((matrix, i) => {
    skulls.setMatrixAt(i, matrix);
    skulls.setColorAt(i, new THREE.Color().setScalar(randomRange(0.72, 1.05)));
  });
  const boneEnds = new THREE.InstancedMesh(boneEndGeometry(), boneMaterial, wallBoneMatrices.length);
  wallBoneMatrices.forEach((matrix, i) => {
    boneEnds.setMatrixAt(i, matrix);
    boneEnds.setColorAt(i, new THREE.Color().setScalar(randomRange(0.6, 1.0)));
  });
  for (const instanced of [skulls, boneEnds]) {
    instanced.castShadow = instanced.receiveShadow = true;
    instanced.computeBoundingSphere();
    cryptRoot.add(instanced);
  }
}
