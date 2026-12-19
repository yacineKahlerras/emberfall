import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { range, rng } from '../../core/math';
import { CITY, distanceToCity, heightAt, roadDistance } from '../layout';
import { isOpenGround } from './open-ground';
import { colorize } from '../../core/batch';
import { addInstancedChunks, shrinkWithDistance } from './instancing';
import { swayMaterial } from './materials';

/** Clumps of wildflowers in the meadows around town: swaying stems and tinted heads that part around your legs. */

function flowerHeadGeometry(widthSegments: number, heightSegments: number) {
  // five petals around a golden centre; the head is tinted per flower
  const petals: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    petals.push(
      colorize(
        new THREE.SphereGeometry(0.06, widthSegments, heightSegments)
          .scale(1, 0.25, 0.55)
          .translate(0.065, 0, 0)
          .rotateY(angle),
        0xffffff,
      ),
    );
  }
  petals.push(
    colorize(
      new THREE.SphereGeometry(0.035, widthSegments, heightSegments).scale(1, 0.6, 1).translate(0, 0.01, 0),
      0xffc23a,
    ),
  );
  return mergeGeometries(petals);
}

/** Flowers are a pixel or two past this (and deep in the haze): they shrink away and are not drawn. */
const FLOWER_FAR = 110;

export function buildFlowers() {
  // the stem is shared green; past ~45 m a low-poly head and stem (a few pixels tall by then) take over
  const head = flowerHeadGeometry(6, 4),
    headLowPoly = flowerHeadGeometry(4, 2);
  const stem = mergeGeometries([
    colorize(new THREE.CylinderGeometry(0.008, 0.012, 1, 4).translate(0, 0.5, 0), 0x4f8a37),
    colorize(new THREE.SphereGeometry(0.06, 5, 3).scale(1, 0.2, 0.4).translate(0.05, 0.35, 0), 0x5a963c),
  ]);
  const stemLowPoly = colorize(new THREE.CylinderGeometry(0.008, 0.012, 1, 3, 1, true).translate(0, 0.5, 0), 0x4f8a37);
  const colors = [0xff6b8a, 0xffd166, 0xf8f8ff, 0xb388ff, 0xff9f43, 0x6ec6ff];
  const heads: THREE.Matrix4[] = [],
    stems: THREE.Matrix4[] = [],
    headTints: THREE.Color[] = [];
  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion();
  for (let i = 0; i < 2200; i++) {
    const clumpX = range(-140, 140),
      clumpZ = range(-140, 140);
    if (!isOpenGround(clumpX, clumpZ) && distanceToCity(clumpX, clumpZ) > CITY.r + 4) continue;
    if (distanceToCity(clumpX, clumpZ) < 18 || roadDistance(clumpX, clumpZ) < 4) continue;
    const clumpColor = colors[Math.floor(rng() * colors.length)];
    for (let flower = 0; flower < 6; flower++) {
      const x = clumpX + range(-1.6, 1.6),
        z = clumpZ + range(-1.6, 1.6);
      if (roadDistance(x, z) < 3 || distanceToCity(x, z) < CITY.r - 3) continue;
      const height = range(0.35, 0.6),
        y = heightAt(x, z);
      rotation.setFromEuler(new THREE.Euler(range(-0.2, 0.2), rng() * 6.28, range(-0.2, 0.2)));
      matrix.compose(new THREE.Vector3(x, y, z), rotation, new THREE.Vector3(1, height, 1));
      stems.push(matrix.clone());
      matrix.compose(
        new THREE.Vector3(x, y + height, z),
        rotation,
        new THREE.Vector3(1, 1, 1).multiplyScalar(range(0.8, 1.3)),
      );
      heads.push(matrix.clone());
      headTints.push(new THREE.Color(clumpColor).multiplyScalar(range(0.85, 1.1)));
    }
  }
  // stems bend from the root, heads ride on the stem tips; both part around the player's legs
  const stemMaterial = shrinkWithDistance(swayMaterial(false, 0.2, 'stem', false), FLOWER_FAR - 22, FLOWER_FAR - 2);
  const headMaterial = shrinkWithDistance(swayMaterial(false, 0.2, 'head', false), FLOWER_FAR - 22, FLOWER_FAR - 2);
  stemMaterial.roughness = headMaterial.roughness = 0.6;
  addInstancedChunks(stem, stemMaterial, stems, undefined, false, undefined, {
    far: FLOWER_FAR,
    lod: stemLowPoly,
    lodAt: 45,
  });
  addInstancedChunks(head, headMaterial, heads, headTints, false, undefined, {
    far: FLOWER_FAR,
    lod: headLowPoly,
    lodAt: 45,
  });
}
