/** The grave markers' material: lichen, moss, rain streaks and grain added in the shader. */

import * as THREE from 'three';

/**
 * Weathering in the shader, in the stone's own frame so it stays put on each instance: crusty
 * lichen rosettes (ochre, sage, chalk-white), moss climbing from the turf and lying on tops and
 * ledges, dark rain streaks running down from the top, and a fine grain.
 */
export function weatheredMaterial() {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.93,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float aWx;\nvarying float vWx;\nvarying vec3 vLP;\nvarying vec3 vLN;\nvarying vec3 vSeed;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vWx = aWx;
      vLP = position;
      vLN = normal;
      #ifdef USE_INSTANCING
        vSeed = instanceMatrix[3].xyz;
      #else
        vSeed = vec3(0.0);
      #endif`,
      );
    shader.fragmentShader =
      `varying float vWx;
      varying vec3 vLP;
      varying vec3 vLN;
      varying vec3 vSeed;
      float wh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float wn(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float wf(vec3 p) { return wn(p) * 0.55 + wn(p * 2.1 + 3.7) * 0.3 + wn(p * 4.7 + 9.1) * 0.15; }
      ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      if (vWx > 0.5) {
        vec3 p = vLP + vSeed * 0.37;
        vec3 c = diffuseColor.rgb;
        c *= 0.9 + wn(p * 22.0) * 0.16;                       // grain
        float streak = wn(vec3(p.x * 9.0 + p.z * 9.0, p.y * 0.8, vSeed.x));
        c *= 1.0 - smoothstep(0.55, 0.8, streak) * 0.22 * step(abs(vLN.y), 0.5);
        // lichen rosettes
        float l = wf(p * 6.5);
        vec3 lc = mix(vec3(0.62, 0.56, 0.32), vec3(0.5, 0.55, 0.44), step(0.5, wn(p * 1.7 + 5.0)));
        c = mix(c, lc * (0.85 + wn(p * 30.0) * 0.3), smoothstep(0.66, 0.72, l) * 0.6);
        c = mix(c, vec3(0.72, 0.72, 0.66), smoothstep(0.86, 0.9, wn(p * 26.0 + 2.0)) * 0.45);
        // moss from the turf, and on the tops
        float mn = wf(p * 3.2 + 11.0);
        float moss = 1.0 - smoothstep(0.04, 0.22 + mn * 0.3, vLP.y);
        moss = max(moss, smoothstep(0.45, 0.85, vLN.y) * smoothstep(0.38, 0.55, mn));
        moss = max(moss, smoothstep(0.74, 0.8, wf(p * 4.0 + 20.0)) * 0.7);
        vec3 mc = mix(vec3(0.2, 0.27, 0.12), vec3(0.38, 0.46, 0.18), wn(p * 9.0));
        c = mix(c, mc, clamp(moss, 0.0, 1.0) * 0.88);
        diffuseColor.rgb = c;
      }`,
      );
  };
  material.customProgramCacheKey = () => 'grave-weathered';
  return material;
}
