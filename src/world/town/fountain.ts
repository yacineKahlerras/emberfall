// The three-tier fountain in the middle of the plaza, with living water pools and pouring sheets.
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { scene } from '../../core/engine';
import { staticCylinder } from '../../core/physics';
import { reserve } from '../nature';
import { CITY } from '../layout';
import { waterSurfaceMaterial, waterFallMaterial, pourSheet } from '../water';
import { fountainSpout, fountainSplash } from './markers';

const FOUNTAIN_STONE = 0xa39a8c,
  FOUNTAIN_STONE_LIGHT = 0xb8ad9c;

export function buildFountain() {
  const { x: cx, z: cz } = CITY;
  buildFountainStone();
  // the spray column is solid to the camera: conversation shots by the rim must not cut into the water
  staticCylinder(cx, 2.9, cz, 2.4, 3.3);
  fountainSpout.set(cx, 5.3, cz);
  buildFountainWater();
  fountainSplash.push([cx, 0.96, cz, 2.45], [cx, 3.38, cz, 1.15]);
  reserve(cx, cz, 5);
}

/** Basin, carved panels, pedestal, the two upper bowls and the gilded spout. */
function buildFountainStone() {
  const { x: cx, z: cz } = CITY;
  batch.solidCyl(3.6, 3.8, 0.9, 32, FOUNTAIN_STONE, cx, 0.45, cz);
  batch.cyl(3.15, 3.15, 0.1, 32, 0x2a4f58, cx, 0.3, cz); // dark basin floor under the water
  // the rim is a hollow ring so the water inside shows
  batch.add(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(3.12, 0.84),
        new THREE.Vector2(3.8, 0.84),
        new THREE.Vector2(3.8, 1.05),
        new THREE.Vector2(3.12, 1.05),
        new THREE.Vector2(3.12, 0.84),
      ],
      48,
    ),
    FOUNTAIN_STONE_LIGHT,
    { x: cx, y: 0, z: cz },
  );
  batch.add(new THREE.TorusGeometry(3.72, 0.09, 6, 48).rotateX(Math.PI / 2), FOUNTAIN_STONE_LIGHT, {
    x: cx,
    y: 0.84,
    z: cz,
  });
  // carved panels around the basin wall
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    batch.box(
      0.16,
      0.66,
      0.12,
      FOUNTAIN_STONE_LIGHT,
      cx + Math.sin(angle) * 3.78,
      0.45,
      cz + Math.cos(angle) * 3.78,
      angle,
    );
  }
  batch.cyl(0.55, 0.75, 2.2, 10, 0xa39a8c, cx, 1.9, cz);
  batch.cyl(1.7, 0.6, 0.45, 24, FOUNTAIN_STONE, cx, 3.1, cz);
  batch.add(new THREE.TorusGeometry(1.7, 0.07, 6, 32).rotateX(Math.PI / 2), FOUNTAIN_STONE_LIGHT, {
    x: cx,
    y: 3.32,
    z: cz,
  });
  batch.cyl(0.25, 0.35, 1.1, 10, FOUNTAIN_STONE, cx, 3.8, cz);
  batch.cyl(0.7, 0.25, 0.3, 16, FOUNTAIN_STONE, cx, 4.4, cz);
  batch.add(new THREE.SphereGeometry(0.22, 12, 8), 0xd4af37, { x: cx, y: 4.7, z: cz });
}

// living water: three pools and the sheets pouring between them
function buildFountainWater() {
  const { x: cx, z: cz } = CITY;
  const pool = (radius: number, y: number, impact: number) => {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2),
      waterSurfaceMaterial({ radius, impact }),
    );
    (mesh.material as THREE.ShaderMaterial).uniforms.uCenter.value.set(cx, y, cz);
    mesh.position.set(cx, y, cz);
    mesh.renderOrder = 2;
    scene.add(mesh);
  };
  pool(3.14, 0.93, 2.45);
  pool(1.62, 3.355, 1.15);
  pool(0.64, 4.57, 0.0);
  const fallsMaterial = waterFallMaterial(1.6);
  for (const [r0, y0, r1, y1, segs] of [
    [0.05, 5.35, 0.55, 4.58, 24],
    [0.72, 4.58, 1.15, 3.36, 32],
    [1.76, 3.38, 2.45, 0.94, 48],
  ]) {
    const sheet = pourSheet(r0, y0, r1, y1, fallsMaterial, segs);
    sheet.position.set(cx, 0, cz);
    scene.add(sheet);
  }
  // the jet rising out of the gilded spout
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.55, 8, 1, true), fallsMaterial);
  jet.position.set(cx, 5.08, cz);
  jet.rotation.x = Math.PI; // streaks run upwards
  jet.renderOrder = 3;
  scene.add(jet);
}
