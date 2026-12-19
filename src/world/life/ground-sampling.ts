/** Shared by the leaves and pollen shaders: sampling the baked ground map, and the point they wrap around. */
import * as THREE from 'three';

export const GROUND_SAMPLING_GLSL = /* glsl */ `
  uniform sampler2D uGround;
  uniform float uWorld;
  vec4 groundAt(vec2 p) { return texture2D(uGround, p / uWorld + 0.5); }
  float lhash(float n) { return fract(sin(n) * 43758.5453); }
`;
/** The camera position (x, z): leaves and pollen wrap around it. */
export const cameraCenterUniform = { value: new THREE.Vector2() };
