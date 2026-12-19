// GLSL for wind sway (gust fronts, per-plant sway, parting around actors) and the patch that adds it to a
// lit material's vertex shader.
import * as THREE from 'three';
import { windUniforms } from './state';

/** Wind sway shared by every swaying thing. p = world xz of the plant's root, ph = per-plant phase. */
export const WIND_GLSL = /* glsl */ `
  uniform vec4 uWind;   // xy: direction, z: strength, w: gust travel
  uniform float uWindT;
  // gust fronts: wavy bands ~120 m apart rolling downwind, broken up across the wind
  float windGust(vec2 p) {
    vec2 d = uWind.xy;
    float along = dot(p, d) - uWind.w;
    float across = dot(p, vec2(-d.y, d.x));
    float g = sin(along * 0.052 + sin(across * 0.031) * 1.7 + sin(across * 0.073 + 1.3) * 0.6) * 0.5 + 0.5;
    g *= 0.55 + 0.45 * sin(across * 0.017 + along * 0.009 + 2.0);
    return g * g * g;
  }
  // world-space xz offset per unit of bendiness
  vec2 windSway(vec2 p, float ph) {
    float g = windGust(p);
    float s = uWind.z;
    float t = uWindT;
    float osc = sin(t * 1.9 + ph + dot(p, vec2(0.21, 0.17))) * (0.35 + 0.9 * g);
    float osc2 = sin(t * 3.3 + ph * 1.7 + dot(p, vec2(-0.13, 0.29)));
    vec2 perp = vec2(-uWind.y, uWind.x);
    return uWind.xy * s * (0.3 + 1.25 * g + osc * 0.32) + perp * osc2 * 0.14 * s;
  }
`;

/** Plants lean away from the actors in uBenders. Returns a world xz push (0..~1 per bender) at root p, height y. */
export const BEND_GLSL = /* glsl */ `
  uniform vec4 uBenders[6]; // xyz feet, w radius
  vec2 bendAway(vec2 p, float y) {
    vec2 acc = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      vec4 b = uBenders[i];
      vec2 d = p - b.xz;
      float l = length(d);
      float k = (1.0 - smoothstep(b.w * 0.3, b.w, l)) * step(abs(y - b.y), 2.5);
      acc += d / max(l, 1e-3) * k;
    }
    return acc;
  }
`;

/**
 * Patch a lit material's vertex shader so it sways in the wind. The offset is added in world space right
 * after the instance transform, so every instance leans the same way whatever its own rotation.
 * mask: GLSL expression for how far this vertex may move (0 = rooted), in terms of the local `position`.
 * bend: also part around actors (flowers, small plants).
 */
export function addSway(shader: THREE.WebGLProgramParametersWithUniforms, mask: string, bend = false) {
  shader.uniforms.uWind = windUniforms.uWind;
  shader.uniforms.uWindT = windUniforms.uWindT;
  if (bend) shader.uniforms.uBenders = windUniforms.uBenders;
  shader.vertexShader =
    WIND_GLSL +
    (bend ? BEND_GLSL : '') +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `
    vec4 mvPosition = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      mvPosition = instanceMatrix * mvPosition;
      vec2 swayRoot = instanceMatrix[3].xz;
      float swayY = instanceMatrix[3].y;
    #else
      vec2 swayRoot = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
      float swayY = modelMatrix[3].y;
    #endif
    {
      float swayK = ${mask};
      vec2 off = windSway(swayRoot, swayRoot.x * 0.37 + swayRoot.y * 0.21) * swayK;
      ${bend ? 'off += bendAway(swayRoot, swayY) * swayK * 2.2;' : ''}
      mvPosition.xz += off;
      mvPosition.y -= dot(off, off) * 0.25;
    }
    mvPosition = modelViewMatrix * mvPosition;
    gl_Position = projectionMatrix * mvPosition;`,
    );
}
