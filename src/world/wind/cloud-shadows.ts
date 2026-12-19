// Cloud shadows: soft noise shapes drifting with the wind that dim only the sun's direct light. Patched into
// three's lighting chunk once (at import), for every lit material.
import * as THREE from 'three';

/** Cloud shadow uniform: xy = scroll offset, z = strength (0 = off). Plain object: shared through ShaderLib by reference. */
export const cloudShadow = { x: 0, y: 0, z: 0, w: 0 };

// ---------- cloud shadows: patched into three's lighting once, for all lit materials ----------
const CLOUD_SHADOW_GLSL = /* glsl */ `
  uniform vec4 uCloud;
  float cloudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float cloudNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cloudHash(i), cloudHash(i + vec2(1, 0)), f.x), mix(cloudHash(i + vec2(0, 1)), cloudHash(i + vec2(1, 1)), f.x), f.y);
  }
  // direct sunlight let through by the clouds overhead, from a view-space position
  float cloudShade(vec3 viewPos) {
    if (uCloud.z <= 0.0) return 1.0;
    vec3 wp = cameraPosition + transpose(mat3(viewMatrix)) * viewPos;
    vec2 p = (wp.xz + uCloud.xy) * 0.0075;
    float n = cloudNoise(p) * 0.62 + cloudNoise(p * 2.13 + vec2(5.2, 1.3)) * 0.28 + cloudNoise(p * 5.1 + 9.7) * 0.1;
    return 1.0 - smoothstep(0.5, 0.74, n) * uCloud.z;
  }
`;
{
  const anchor = 'getDirectionalLightInfo( directionalLight, directLight );';
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes(anchor) && !chunk.includes('cloudShade')) {
    THREE.ShaderChunk.lights_fragment_begin = chunk.replace(
      anchor,
      `${anchor}\n\t\tdirectLight.color *= cloudShade( geometryPosition );`,
    );
    THREE.ShaderChunk.lights_pars_begin += CLOUD_SHADOW_GLSL;
    for (const shaderId of ['standard', 'physical', 'lambert', 'phong', 'toon', 'shadow'] as const) {
      (THREE.ShaderLib[shaderId].uniforms as Record<string, { value: unknown }>).uCloud = { value: cloudShadow };
    }
  }
}

/** For hand-written onBeforeCompile shaders that add their own uniforms: nothing extra needed, but exported for ShaderMaterials with lights. */
export const cloudUniform = { value: cloudShadow };

/** Toggle for A/B performance tests. */
export function setCloudShadows(isOn: boolean) {
  cloudShadow.w = isOn ? 0 : 1;
  if (!isOn) cloudShadow.z = 0;
}
