// Tattered cloth banners on T-poles; the cloth ripples in the wind in the vertex shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene, timeUniform } from '../../../core/engine';
import { cullable } from '../../../core/cull';
import { rng, localToWorld } from '../../../core/math';
import { WOOD_DARK, BONE } from './palette';
import { groundHeight } from './ground-frame';
import { propCylinder } from './colliders';
import { cylinderBetween, vec3 } from './cylinder-between';

// ---------- Hanging cloth banners that ripple in the wind ----------
let cachedBannerMaterial: THREE.MeshStandardMaterial | null = null;
function bannerMaterial() {
  if (cachedBannerMaterial) return cachedBannerMaterial;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       float hang = -position.y;               // 0 at the crossbar
       float seed = modelMatrix[3].x * 0.7 + modelMatrix[3].z * 0.3;
       float w = sin(hang * 1.8 + position.x * 1.3 - uTime * 2.6 + seed) * 0.5 + sin(hang * 3.1 - uTime * 4.1 + seed) * 0.2;
       transformed.z += w * 0.16 * hang;
       transformed.x += sin(uTime * 1.3 + seed) * 0.05 * hang;`,
      );
  };
  material.customProgramCacheKey = () => 'frontier-banner';
  cachedBannerMaterial = material;
  return material;
}
const paintVertexColors = (geometry: THREE.BufferGeometry, hex: number) => {
  const color = new THREE.Color(hex);
  const vertexCount = geometry.attributes.position.count;
  const colors = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) colors.set([color.r, color.g, color.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
};

/** Tattered banner hanging from a T-pole. Emblem: a bone-white skull over crossed bones. */
export function banner(
  x: number,
  z: number,
  rot: number,
  color: number,
  poleH: number,
  width: number,
  height: number,
  emblem: 'skull' | 'none' = 'skull',
  baseY?: number,
) {
  const y = baseY ?? groundHeight(x, z);
  const toWorld = localToWorld(x, z, rot);
  cylinderBetween(vec3(x, y - 0.3, z), vec3(x, y + poleH + 0.3, z), 0.08, WOOD_DARK, 6, 0.06);
  const [bx0, bz0] = toWorld(-0.15, 0.08),
    [bx1, bz1] = toWorld(width + 0.25, 0.08);
  cylinderBetween(vec3(bx0, y + poleH, bz0), vec3(bx1, y + poleH, bz1), 0.045, WOOD_DARK, 5);
  const cloth = new THREE.PlaneGeometry(width, height, 6, 9).translate(width / 2, -height / 2, 0);
  const positions = cloth.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    // ragged hem: the bottom row is torn to uneven lengths
    if (positions.getY(i) < -height * 0.99)
      positions.setY(
        i,
        -height + rng() * height * 0.28 + (Math.abs(positions.getX(i) - width / 2) < width * 0.2 ? height * 0.15 : 0),
      );
  }
  const parts = [paintVertexColors(cloth, color)];
  if (emblem === 'skull') {
    const emblemX = width / 2,
      emblemY = -height * 0.42,
      emblemSize = width * 0.22;
    for (const angle of [0.75, -0.75])
      parts.push(
        paintVertexColors(
          new THREE.PlaneGeometry(emblemSize * 2.6, emblemSize * 0.28)
            .rotateZ(angle)
            .translate(emblemX, emblemY - emblemSize * 0.2, 0.01),
          BONE,
        ),
      );
    parts.push(paintVertexColors(new THREE.CircleGeometry(emblemSize, 12).translate(emblemX, emblemY, 0.02), BONE));
    parts.push(
      paintVertexColors(
        new THREE.PlaneGeometry(emblemSize * 1.1, emblemSize * 0.7).translate(
          emblemX,
          emblemY - emblemSize * 0.8,
          0.02,
        ),
        BONE,
      ),
    );
    for (const eyeOffset of [-0.38, 0.38])
      parts.push(
        paintVertexColors(
          new THREE.CircleGeometry(emblemSize * 0.28, 8).translate(
            emblemX + eyeOffset * emblemSize,
            emblemY - emblemSize * 0.1,
            0.03,
          ),
          0x1a1210,
        ),
      );
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts.map((part) => part.toNonIndexed())), bannerMaterial());
  const [clothX, clothZ] = toWorld(0.05, 0.12);
  mesh.position.set(clothX, y + poleH - 0.04, clothZ);
  mesh.rotation.y = rot;
  mesh.castShadow = true;
  scene.add(mesh);
  cullable(mesh, 120);
  propCylinder(x, y + poleH / 2, z, poleH / 2, 0.12);
}
