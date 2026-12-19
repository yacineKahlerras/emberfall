import * as THREE from 'three';
import { addSway } from '../wind';

/** Foliage materials: leaves swaying in the wind, and trees dissolving where they hide the player. */

/** Leaves sway gently: the higher above the trunk, the more they move. */
/** The player's chest in view space, updated every frame: trees between it and the camera dissolve. */
export const focusView = { value: new THREE.Vector3(0, 0, -6) };

/**
 * See-through cone: pixels of trees lying between the camera and the player (and anything right in
 * front of the lens) are discarded with an ordered 4x4 dither, so the hero is never swallowed by a canopy.
 */
export function addSeeThroughCone(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uFocus = focusView;
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uFocus;
      float bayer4(vec2 p) {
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
        float camD = length(p);
        float t = dot(p, uFocus) / max(dot(uFocus, uFocus), 0.01);
        float d = length(p - uFocus * clamp(t, 0.0, 1.0));
        // cone: narrow at the lens, widest around the player; nothing behind the player is touched
        float r = mix(1.6, 3.0, clamp(t, 0.0, 1.0));
        float cone = (t > 0.0 && t < 0.97) ? 1.0 - smoothstep(r * 0.55, r, d) : 0.0;
        float lens = 1.0 - smoothstep(2.0, 5.0, camD);
        float fade = max(cone, lens);
        if (fade > 0.001 && fade > bayer4(gl_FragCoord.xy)) discard;
      }`,
    );
}

/**
 * Foliage swaying in the shared wind (see wind.ts): gust fronts roll through the canopies.
 * 'tree': rooted below 1.5 m (trunks stay still), the crown moves more the higher it is.
 * 'plant': rooted at the ground (bushes, ferns). 'stem'/'head': flowers, which also part around actors.
 */
export type SwayKind = 'tree' | 'plant' | 'stem' | 'head';
const swayMask = (kind: SwayKind, amount: number) => {
  const amountText = amount.toFixed(3);
  return kind === 'tree'
    ? `max(0.0, position.y - 1.5) * ${amountText}`
    : kind === 'head'
      ? amountText
      : `max(0.0, position.y) * ${amountText}`;
};
export function swayMaterial(isFlatShaded: boolean, amount: number, kind: SwayKind = 'tree', canSeeThrough = true) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: isFlatShaded, roughness: 0.85 });
  const shouldBend = kind === 'stem' || kind === 'head';
  material.onBeforeCompile = (shader) => {
    addSway(shader, swayMask(kind, amount), shouldBend);
    // dissolve foliage that gets between the camera and the player
    if (canSeeThrough) addSeeThroughCone(shader);
  };
  material.customProgramCacheKey = () => `wsway${isFlatShaded}${amount}${kind}${canSeeThrough}`;
  return material;
}
/** Shadow-pass twin of a sway material, so the dappled canopy shadows move with the leaves. */
export function swayDepthMaterial(amount: number, kind: SwayKind = 'tree') {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => addSway(shader, swayMask(kind, amount));
  material.customProgramCacheKey = () => `wswayDepth${amount}${kind}`;
  return material;
}

/** The materials buildNature shares between trees, rocks and undergrowth (created once, in this order). */
export interface NatureMaterials {
  leaf: THREE.MeshStandardMaterial;
  leafDepth: THREE.MeshDepthMaterial;
  bush: THREE.MeshStandardMaterial;
  plant: THREE.MeshStandardMaterial;
  /** Flat-shaded, unswaying (dead trees, rocks, logs, stumps, windfall); still dissolves in front of the player. */
  solid: THREE.MeshStandardMaterial;
}

export function createNatureMaterials(): NatureMaterials {
  const leaf = swayMaterial(true, 0.05);
  const leafDepth = swayDepthMaterial(0.05);
  const bush = swayMaterial(true, 0.12, 'plant');
  const plant = swayMaterial(false, 0.28, 'plant');
  plant.side = THREE.DoubleSide;
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  solid.onBeforeCompile = (shader) => addSeeThroughCone(shader);
  solid.customProgramCacheKey = () => 'treeSolid';
  return { leaf, leafDepth, bush, plant, solid };
}
