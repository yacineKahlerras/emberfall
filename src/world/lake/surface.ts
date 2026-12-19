// Mirrormere's water surface: a standard material with the lake shader patched in, on a disc over the lake.
import * as THREE from 'three';
import { scene, timeUniform } from '../../core/engine';
import { LAKE } from '../layout';
import { windUniforms } from '../wind';
import { lakeUniforms, WATER_Y } from './uniforms';
import {
  LAKE_FRAGMENT_HEADER,
  LAKE_COLOR_FRAGMENT,
  LAKE_METALNESS_FRAGMENT,
  LAKE_NORMAL_FRAGMENT,
  LAKE_EMISSIVE_FRAGMENT,
} from './surface-shader';

export function buildLakeSurface() {
  const material = new THREE.MeshStandardMaterial({
    color: 0x3f8fb0,
    roughness: 0.07,
    metalness: 0.3,
    transparent: true,
    opacity: 0.85,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lakeUniforms, {
      uTime: timeUniform,
      uWind: windUniforms.uWind,
      uWindT: windUniforms.uWindT,
    });
    shader.vertexShader =
      'varying vec3 vLakeW;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
      vLakeW = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader =
      LAKE_FRAGMENT_HEADER +
      shader.fragmentShader
        .replace('#include <color_fragment>', LAKE_COLOR_FRAGMENT)
        .replace('#include <metalnessmap_fragment>', LAKE_METALNESS_FRAGMENT)
        .replace('#include <normal_fragment_maps>', LAKE_NORMAL_FRAGMENT)
        .replace('#include <emissivemap_fragment>', LAKE_EMISSIVE_FRAGMENT);
  };
  material.customProgramCacheKey = () => 'mirrormere';
  const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 3, 64), material);
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE.x, WATER_Y, LAKE.z);
  water.receiveShadow = true;
  scene.add(water);
}
