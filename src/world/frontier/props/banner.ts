// Tattered cloth banners on T-poles; the cloth ripples in the wind in the vertex shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene, timeUniform } from '../../../core/engine';
import { cullable } from '../../../core/cull';
import { rng } from '../../../core/math';
import { WOOD_D, BONE } from './palette';
import { groundHeight, local } from './ground-frame';
import { propCyl } from './colliders';
import { cylinderBetween, vec3 } from './cylinder-between';

// ---------- Hanging cloth banners that ripple in the wind ----------
let bannerMat: THREE.MeshStandardMaterial | null = null;
function bannerMaterial() {
  if (bannerMat) return bannerMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeUniform;
    sh.vertexShader =
      'uniform float uTime;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       float hang = -position.y;               // 0 at the crossbar
       float seed = modelMatrix[3].x * 0.7 + modelMatrix[3].z * 0.3;
       float w = sin(hang * 1.8 + position.x * 1.3 - uTime * 2.6 + seed) * 0.5 + sin(hang * 3.1 - uTime * 4.1 + seed) * 0.2;
       transformed.z += w * 0.16 * hang;
       transformed.x += sin(uTime * 1.3 + seed) * 0.05 * hang;`,
      );
  };
  m.customProgramCacheKey = () => 'frontier-banner';
  bannerMat = m;
  return m;
}
const tint = (g: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

/** Tattered banner hanging from a T-pole. Emblem: a bone-white skull over crossed bones. */
export function banner(
  x: number,
  z: number,
  rot: number,
  color: number,
  poleH: number,
  w: number,
  h: number,
  emblem: 'skull' | 'none' = 'skull',
  y0?: number,
) {
  const y = y0 ?? groundHeight(x, z);
  const P = local(x, z, rot);
  cylinderBetween(vec3(x, y - 0.3, z), vec3(x, y + poleH + 0.3, z), 0.08, WOOD_D, 6, 0.06);
  const [bx0, bz0] = P(-0.15, 0.08),
    [bx1, bz1] = P(w + 0.25, 0.08);
  cylinderBetween(vec3(bx0, y + poleH, bz0), vec3(bx1, y + poleH, bz1), 0.045, WOOD_D, 5);
  const cloth = new THREE.PlaneGeometry(w, h, 6, 9).translate(w / 2, -h / 2, 0);
  const p = cloth.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    // ragged hem: the bottom row is torn to uneven lengths
    if (p.getY(i) < -h * 0.99)
      p.setY(i, -h + rng() * h * 0.28 + (Math.abs(p.getX(i) - w / 2) < w * 0.2 ? h * 0.15 : 0));
  }
  const parts = [tint(cloth, color)];
  if (emblem === 'skull') {
    const cx = w / 2,
      cy = -h * 0.42,
      s = w * 0.22;
    for (const a of [0.75, -0.75])
      parts.push(tint(new THREE.PlaneGeometry(s * 2.6, s * 0.28).rotateZ(a).translate(cx, cy - s * 0.2, 0.01), BONE));
    parts.push(tint(new THREE.CircleGeometry(s, 12).translate(cx, cy, 0.02), BONE));
    parts.push(tint(new THREE.PlaneGeometry(s * 1.1, s * 0.7).translate(cx, cy - s * 0.8, 0.02), BONE));
    for (const ex of [-0.38, 0.38])
      parts.push(tint(new THREE.CircleGeometry(s * 0.28, 8).translate(cx + ex * s, cy - s * 0.1, 0.03), 0x1a1210));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts.map((g) => g.toNonIndexed())), bannerMaterial());
  const [mx, mz] = P(0.05, 0.12);
  mesh.position.set(mx, y + poleH - 0.04, mz);
  mesh.rotation.y = rot;
  mesh.castShadow = true;
  scene.add(mesh);
  cullable(mesh, 120);
  propCyl(x, y + poleH / 2, z, poleH / 2, 0.12);
}
