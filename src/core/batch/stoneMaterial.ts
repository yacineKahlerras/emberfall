// The stone wall material: a procedural masonry pattern drawn over vertex-coloured batched geometry, built on
// worldPatternMaterial (also used by the crypt's own masonry).
import * as THREE from 'three';

/**
 * A vertex-coloured material with a pattern painted in world space: the vertex shader hands the fragment
 * shader the world position (vSP) and normal (vSN), and `colorChunk` (GLSL run after <color_fragment>, with
 * the hash sh2 and value noise sn to hand) recolours diffuseColor.
 */
export function worldPatternMaterial(cacheKey: string, colorChunk: string) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vSP;\nvarying vec3 vSN;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
       vSP = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vSN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader =
      `varying vec3 vSP;
      varying vec3 vSN;
      float sh2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float sn(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(sh2(i), sh2(i + vec2(1, 0)), u.x), mix(sh2(i + vec2(0, 1)), sh2(i + vec2(1, 1)), u.x), u.y);
      }
      ` + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + colorChunk);
  };
  material.customProgramCacheKey = () => cacheKey;
  return material;
}

/**
 * Masonry: a world-space block pattern (staggered courses, mortar joints,
 * per-stone colour, edge wear, grime and moss near the ground), projected on
 * whichever axis a face points along. Turns plain boxes into stone walls.
 */
export function stoneMaterial() {
  return worldPatternMaterial(
    'stone',
    `       {
         vec3 an = abs(vSN);
         vec2 st = an.y > max(an.x, an.z) ? vSP.xz * vec2(1.0, 1.6) : (an.x > an.z ? vSP.zy : vSP.xy);
         vec2 uv = st / vec2(1.15, 0.58);
         float row = floor(uv.y);
         uv.x += mod(row, 2.0) * 0.5 + sh2(vec2(row, 3.0)) * 0.3;
         vec2 cell = floor(uv), f = fract(uv);
         float edge = min(min(f.x, 1.0 - f.x) * 1.15, min(f.y, 1.0 - f.y) * 0.58);
         float mortar = smoothstep(0.025, 0.06, edge);
         float bevel = smoothstep(0.03, 0.16, edge);
         float tint = 0.84 + sh2(cell) * 0.3;
         float grain = 0.9 + sn(vSP.xz * 3.0 + vSP.y * 2.0) * 0.2;
         vec3 c = diffuseColor.rgb * tint * grain * (0.78 + 0.22 * bevel);
         c = mix(c * 0.62, c, mortar);
         // rain streaks and moss creeping up from the ground
         float streak = sn(vec2(vSP.x * 1.7 + vSP.z * 1.7, vSP.y * 0.15));
         c *= 1.0 - smoothstep(0.55, 0.85, streak) * 0.18;
         float moss = (1.0 - smoothstep(0.2, 2.2, vSP.y + sn(vSP.xz * 0.8) * 1.2)) * step(an.y, 0.7);
         moss += smoothstep(0.75, 0.95, an.y) * smoothstep(0.6, 0.85, sn(vSP.xz * 0.9)) * 0.35;
         c = mix(c, vec3(0.26, 0.36, 0.17) * (0.8 + sh2(cell) * 0.3), clamp(moss, 0.0, 1.0) * 0.75);
         diffuseColor.rgb = c;
       }`,
  );
}
