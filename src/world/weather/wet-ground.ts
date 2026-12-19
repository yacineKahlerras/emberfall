// Wet ground: the terrain's material gets glossier while it rains and dries out slowly afterwards.
import * as THREE from 'three';
import { scene } from '../../core/engine';

let groundMaterial: THREE.MeshStandardMaterial | null = null;
let dryRoughness = 0;
const WET_ROUGHNESS = 0.72;

/** Find the terrain's material in the scene: vertex-coloured, very rough standard material. */
export function findGroundMaterial() {
  // the terrain: vertex-coloured, very rough standard material
  scene.traverse((object) => {
    const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (
      !groundMaterial &&
      material &&
      (material as THREE.MeshStandardMaterial).isMeshStandardMaterial &&
      material.vertexColors &&
      material.roughness === 0.95
    )
      groundMaterial = material;
  });
  dryRoughness = groundMaterial?.roughness ?? 0;
}

/** wetness 0..1 (weather.wet) */
export function setGroundWetness(wetness: number) {
  if (groundMaterial)
    groundMaterial.roughness = THREE.MathUtils.lerp(dryRoughness, WET_ROUGHNESS, 1 - (1 - wetness) * (1 - wetness));
}
