/** The vertex-coloured material for fen vegetation that sways in the wind (and dithers away near the camera). */

import * as THREE from 'three';
import { timeUniform } from '../../../core/engine';
import { focusView } from '../../nature';

/**
 * Vertex-coloured standard material whose vertices drift by their aSway weight (hanging moss, reeds),
 * phase-shifted per instance. Like the forest trees, pixels between the camera and the player dither away.
 */
export function swayingMaterial(amplitude: number, seeThrough: boolean, key: string) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader =
      'attribute float aSway;\nuniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
       #else
         vec2 ip = vec2(0.0);
       #endif
       float sw = aSway * ${amplitude.toFixed(3)};
       float gust = 0.75 + 0.25 * sin(uTime * 0.37 + ip.x * 0.05);
       transformed.x += sin(uTime * 1.15 + ip.x * 0.31 + ip.y * 0.17 + position.y * 0.5) * sw * gust;
       transformed.z += sin(uTime * 0.93 + ip.y * 0.23 + position.x * 0.6) * sw * 0.7 * gust;`,
      );
    if (seeThrough) {
      shader.uniforms.uFocus = focusView;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uFocus;
          float fenBayer(vec2 p) {
            ivec2 q = ivec2(mod(p, 4.0));
            int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
            return (float(m[q.x + q.y * 4]) + 0.5) / 16.0;
          }`,
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          {
            vec3 p = -vViewPosition;
            float t = dot(p, uFocus) / max(dot(uFocus, uFocus), 0.01);
            float d = length(p - uFocus * clamp(t, 0.0, 1.0));
            float r = mix(1.6, 3.0, clamp(t, 0.0, 1.0));
            float cone = (t > 0.0 && t < 0.97) ? 1.0 - smoothstep(r * 0.55, r, d) : 0.0;
            float lens = 1.0 - smoothstep(2.0, 5.0, length(p));
            float fade = max(cone, lens);
            if (fade > 0.001 && fade > fenBayer(gl_FragCoord.xy)) discard;
          }`,
        );
    }
  };
  material.customProgramCacheKey = () => `fenSway-${key}-${amplitude}-${seeThrough}`;
  return material;
}
