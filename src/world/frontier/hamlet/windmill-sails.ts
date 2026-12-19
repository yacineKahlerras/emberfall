// The windmill's sails: lattice and cloth merged into two meshes on a hub that turns every frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from '../../../core/engine';
import { cullable } from '../../../core/cull';
import type { MillFrame } from './windmill-frame';

let sails: THREE.Group | null = null;

export function buildMillSails(mill: MillFrame) {
  const { rot, P, top } = mill;

  // --- sails: one lattice mesh + one cloth mesh on a turning hub ---
  const wood: THREE.BufferGeometry[] = [],
    cloth: THREE.BufferGeometry[] = [];
  const put = (arr: THREE.BufferGeometry[], g: THREE.BufferGeometry, px: number, py: number, pz: number, rz = 0) => {
    g.rotateZ(rz).translate(px, py, pz);
    arr.push(g.index ? g.toNonIndexed() : g);
  };
  put(wood, new THREE.CylinderGeometry(0.5, 0.5, 0.6, 10).rotateX(Math.PI / 2), 0, 0, 0);
  put(wood, new THREE.CylinderGeometry(0.22, 0.22, 0.4, 8).rotateX(Math.PI / 2), 0, 0, 0.45);
  const L = 8.2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const c = Math.cos(a),
      s = Math.sin(a);
    const R = (lx: number, ly: number): [number, number] => [lx * c - ly * s, lx * s + ly * c];
    // stock (main beam), two lattice rails and the bars between them
    let [px, py] = R(0, L / 2 + 0.3);
    put(wood, new THREE.BoxGeometry(0.24, L, 0.2), px, py, 0.1, a);
    [px, py] = R(1.55, L / 2 + 1.1);
    put(wood, new THREE.BoxGeometry(0.08, L - 1.6, 0.08), px, py, 0.16, a);
    for (let k = 0; k < 10; k++) {
      const ly = 1.9 + k * ((L - 1.9) / 9);
      [px, py] = R(0.78, ly);
      put(wood, new THREE.BoxGeometry(1.7, 0.07, 0.07), px, py, 0.16, a);
    }
    // cloth: two sails fully spread, two reefed half way
    const full = i % 2 === 0;
    const ch = full ? L - 2.1 : (L - 2.1) * 0.55;
    [px, py] = R(0.8, 1.95 + ch / 2);
    put(cloth, new THREE.PlaneGeometry(1.45, ch), px, py, 0.08, a);
    if (!full) {
      [px, py] = R(0.8, 1.95 + ch + 0.08);
      put(cloth, new THREE.CylinderGeometry(0.09, 0.09, 1.45, 6).rotateZ(Math.PI / 2), px, py, 0.1, a);
    }
  }
  const hub = new THREE.Group();
  const [ax, az] = P(0, 3.75);
  hub.position.set(ax, top + 0.65, az);
  hub.rotation.y = rot;
  const spin = new THREE.Group();
  hub.add(spin);
  const wm = new THREE.Mesh(
    mergeGeometries(wood),
    new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.85, flatShading: true }),
  );
  const cm = new THREE.Mesh(
    mergeGeometries(cloth),
    new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.95, side: THREE.DoubleSide }),
  );
  wm.castShadow = cm.castShadow = true;
  spin.add(wm, cm);
  scene.add(hub);
  cullable(hub, 260);
  sails = spin;
}

export function updateHamlet(dt: number) {
  if (sails) sails.rotation.z -= dt * 0.42;
}
