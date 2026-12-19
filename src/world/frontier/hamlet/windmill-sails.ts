// The windmill's sails: lattice and cloth merged into two meshes on a hub that turns every frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from '../../../core/engine';
import { cullable } from '../../../core/cull';
import type { MillFrame } from './windmill-frame';

let sails: THREE.Group | null = null;

export function buildMillSails(mill: MillFrame) {
  const { rot, toWorld, towerTopY } = mill;

  // --- sails: one lattice mesh + one cloth mesh on a turning hub ---
  const wood: THREE.BufferGeometry[] = [],
    cloth: THREE.BufferGeometry[] = [];
  const addPart = (
    parts: THREE.BufferGeometry[],
    geometry: THREE.BufferGeometry,
    px: number,
    py: number,
    pz: number,
    roll = 0,
  ) => {
    geometry.rotateZ(roll).translate(px, py, pz);
    parts.push(geometry.index ? geometry.toNonIndexed() : geometry);
  };
  addPart(wood, new THREE.CylinderGeometry(0.5, 0.5, 0.6, 10).rotateX(Math.PI / 2), 0, 0, 0);
  addPart(wood, new THREE.CylinderGeometry(0.22, 0.22, 0.4, 8).rotateX(Math.PI / 2), 0, 0, 0.45);
  const sailLength = 8.2;
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.35;
    const cosAngle = Math.cos(angle),
      sinAngle = Math.sin(angle);
    const toSailPlane = (lx: number, ly: number): [number, number] => [
      lx * cosAngle - ly * sinAngle,
      lx * sinAngle + ly * cosAngle,
    ];
    // stock (main beam), two lattice rails and the bars between them
    let [px, py] = toSailPlane(0, sailLength / 2 + 0.3);
    addPart(wood, new THREE.BoxGeometry(0.24, sailLength, 0.2), px, py, 0.1, angle);
    [px, py] = toSailPlane(1.55, sailLength / 2 + 1.1);
    addPart(wood, new THREE.BoxGeometry(0.08, sailLength - 1.6, 0.08), px, py, 0.16, angle);
    for (let bar = 0; bar < 10; bar++) {
      const ly = 1.9 + bar * ((sailLength - 1.9) / 9);
      [px, py] = toSailPlane(0.78, ly);
      addPart(wood, new THREE.BoxGeometry(1.7, 0.07, 0.07), px, py, 0.16, angle);
    }
    // cloth: two sails fully spread, two reefed half way
    const full = i % 2 === 0;
    const clothHeight = full ? sailLength - 2.1 : (sailLength - 2.1) * 0.55;
    [px, py] = toSailPlane(0.8, 1.95 + clothHeight / 2);
    addPart(cloth, new THREE.PlaneGeometry(1.45, clothHeight), px, py, 0.08, angle);
    if (!full) {
      [px, py] = toSailPlane(0.8, 1.95 + clothHeight + 0.08);
      addPart(cloth, new THREE.CylinderGeometry(0.09, 0.09, 1.45, 6).rotateZ(Math.PI / 2), px, py, 0.1, angle);
    }
  }
  const hub = new THREE.Group();
  const [ax, az] = toWorld(0, 3.75);
  hub.position.set(ax, towerTopY + 0.65, az);
  hub.rotation.y = rot;
  const spin = new THREE.Group();
  hub.add(spin);
  const latticeMesh = new THREE.Mesh(
    mergeGeometries(wood),
    new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.85, flatShading: true }),
  );
  const clothMesh = new THREE.Mesh(
    mergeGeometries(cloth),
    new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.95, side: THREE.DoubleSide }),
  );
  latticeMesh.castShadow = clothMesh.castShadow = true;
  spin.add(latticeMesh, clothMesh);
  scene.add(hub);
  cullable(hub, 260);
  sails = spin;
}

export function updateHamlet(dt: number) {
  if (sails) sails.rotation.z -= dt * 0.42;
}
