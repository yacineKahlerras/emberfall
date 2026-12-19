// The grass blade shader: height and density from the ground map, wind sway, parting around feet,
// mown stubble, and the root-to-tip colour.
import * as THREE from 'three';
import { timeUniform } from '../../core/engine';
import { windUniforms, WIND_GLSL, BEND_GLSL } from '../wind';
import { WORLD_SIZE } from '../layout';
import { MAX_GRASS_CUTS, grassCutUniforms, GRASS_REGROW, CUT_GONE } from './grass-cuts';

/** Grass is drawn within this distance of the player; past it the painted ground colour takes over. */
export const GRASS_RADIUS = 34;
export const grassUniforms = {
  uCenter: { value: new THREE.Vector2() },
  uPlayer: { value: new THREE.Vector3() },
};

/** One material shared by every grass tile; `ground` is the baked ground map. */
export function createGrassMaterial(ground: THREE.DataTexture) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, color: 0xffffff });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: timeUniform,
      uGround: { value: ground },
      uSize: { value: WORLD_SIZE },
      uR: { value: GRASS_RADIUS },
      ...grassUniforms,
      ...windUniforms,
      ...grassCutUniforms,
    });
    shader.vertexShader =
      `
      uniform float uTime, uSize, uR;
      uniform sampler2D uGround;
      uniform vec2 uCenter;
      uniform vec4 uCuts[${MAX_GRASS_CUTS}];
      uniform int uCutN;
      attribute vec4 aBlade;
      varying vec4 vGrass;
      ` +
      WIND_GLSL +
      BEND_GLSL +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        vec3 objectNormal = vec3(0.0, 1.0, 0.0);`,
        )
        .replace(
          '#include <begin_vertex>',
          `
        // the blade's tile is placed around the player on the CPU (mesh position)
        vec2 wp = (modelMatrix * vec4(aBlade.x, 0.0, aBlade.y, 1.0)).xz;
        vec2 rel = wp - uCenter;
        vec4 g = texture2D(uGround, wp / uSize + 0.5);
        float dist = length(rel);
        float rnd = aBlade.w;
        // density test + fade out at the edge of the patch
        float keep = step(rnd, g.g) * (1.0 - smoothstep(uR * 0.72, uR * 0.98, dist));
        float hgt = (0.32 + fract(rnd * 7.31) * 0.42) * (0.75 + g.g * 0.4) * keep;
        // mown by a sword: stubble with a ragged edge, growing back after a minute
        float mown = 0.0;
        for (int i = 0; i < ${MAX_GRASS_CUTS}; i++) {
          if (i >= uCutN) break;
          vec4 cu = uCuts[i];
          vec2 dc = wp - cu.xy;
          float age = uTime - cu.w;
          if (age > ${CUT_GONE}.0 || dot(dc, dc) > cu.z * cu.z) continue;
          float edge = 1.0 - smoothstep(cu.z * 0.6, cu.z, length(dc) + (fract(rnd * 13.7) - 0.5) * 0.6);
          mown = max(mown, edge * (1.0 - smoothstep(${GRASS_REGROW - 5}.0, ${CUT_GONE}.0, age + fract(rnd * 5.3) * 12.0)));
        }
        hgt *= 1.0 - mown * (0.82 - fract(rnd * 3.1) * 0.12);
        float c = cos(aBlade.z), s = sin(aBlade.z);
        vec3 p = vec3(position.x * c, position.y * hgt, position.x * s);
        float t = position.y;
        // natural droop along the blade's facing, plus the shared wind: gust fronts roll across the field
        vec2 bend = vec2(c, s) * (0.06 + rnd * 0.1);
        bend += windSway(wp, rnd * 6.283) * (0.42 + fract(rnd * 3.7) * 0.2);
        // a quick flutter at the tips
        bend += uWind.xy * sin(uWindT * 7.0 + rnd * 40.0 + wp.x * 0.9) * 0.04 * uWind.z;
        // part around the player, the horse and anyone fighting nearby, and flatten under their feet
        vec2 push = bendAway(wp, g.r);
        bend += push * 1.05;
        float bl = length(bend);
        bend *= min(1.0, 1.15 / max(bl, 1e-3));
        p.xz += bend * t * t * hgt;
        p.y -= length(bend) * t * t * hgt * 0.35;
        vec3 transformed = p + vec3(aBlade.x, g.r - 0.04, aBlade.y);
        vGrass = vec4(t, g.b, rnd, windGust(wp) * min(1.0, uWind.z * 1.2));`,
        );
    shader.fragmentShader =
      'varying vec4 vGrass;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       vec3 root = vec3(0.16, 0.3, 0.08);
       vec3 tip = mix(vec3(0.5, 0.72, 0.24), vec3(0.78, 0.74, 0.34), vGrass.y * 0.7);
       tip *= 0.85 + vGrass.z * 0.3;
       // a passing gust lays the blades over and they catch the light: a bright wave crossing the field
       tip *= 1.0 + vGrass.w * 0.22;
       diffuseColor.rgb = mix(root, tip, smoothstep(0.0, 1.0, vGrass.x));`,
      );
  };
  material.customProgramCacheKey = () => 'grassfield-tiled';
  return material;
}
