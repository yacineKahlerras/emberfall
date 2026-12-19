// Swallowtail flags on poles that wave in the vertex shader (one material per colour).
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { scene, timeUniform } from '../../core/engine';

// ---------- Waving flags ----------
const flagMaterials = new Map<number, THREE.MeshStandardMaterial>();
function flagMaterial(color: number) {
  let material = flagMaterials.get(color);
  if (material) return material;
  material = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       float fx = position.x;  // distance from the pole
       transformed.z += sin(fx * 2.6 - uTime * 6.0 + position.y) * 0.16 * fx;
       transformed.y -= fx * fx * 0.04;`,
      );
  };
  material.customProgramCacheKey = () => 'flag';
  flagMaterials.set(color, material);
  return material;
}

/** A flag pole with a gold knob at (x, y, z); the cloth (width w, height h) streams out along rotY. */
export function flag(x: number, y: number, z: number, rotY: number, color: number, w = 2.6, h = 1.5) {
  batch.cyl(0.07, 0.09, 4, 6, 0x4a3a2a, x, y - 1.5, z);
  batch.add(new THREE.SphereGeometry(0.14, 8, 6), 0xd4af37, { x, y: y + 0.55, z });
  const geometry = new THREE.PlaneGeometry(w, h, 10, 4).translate(w / 2, 0, 0);
  // swallowtail cut
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++)
    if (positions.getX(i) > w * 0.99) positions.setX(i, w - (1 - Math.abs(positions.getY(i)) / (h / 2)) * 0.5);
  const mesh = new THREE.Mesh(geometry, flagMaterial(color));
  mesh.position.set(x, y - h / 2 + 0.4, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  scene.add(mesh);
}
