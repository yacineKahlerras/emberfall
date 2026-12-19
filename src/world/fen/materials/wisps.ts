/** The will-o'-wisp and firefly point shader. */

import * as THREE from 'three';
import { glowTexture, timeUniform } from '../../../core/engine';

/**
 * Will-o'-wisps and fireflies as one point cloud, animated entirely on the GPU: each point wanders
 * around its base (aWander), bobs, flickers, shies away from the player and fades into the fog.
 * aKind: 0 wisp core, 1 wisp halo, 2 firefly.
 */
export function wispMaterial() {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uPlayer: { value: new THREE.Vector3() }, uScale: { value: window.innerHeight / 2 } },
  ]);
  uniforms.uTime = timeUniform;
  uniforms.uMap = { value: glowTexture };
  addEventListener('resize', () => {
    uniforms.uScale.value = window.innerHeight / 2;
  });
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime, uScale;
      uniform vec3 uPlayer;
      attribute float aPhase, aSize, aWander, aKind, aMax;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float t = uTime * (aKind > 1.5 ? 0.6 : 0.22) + aPhase;
        vec3 p = position;
        p.x += sin(t * 1.3) * aWander + sin(t * 3.1 + aPhase) * aWander * 0.25;
        p.z += cos(t * 1.07 + aPhase * 0.7) * aWander + sin(t * 2.3) * aWander * 0.25;
        p.y += sin(uTime * (aKind > 1.5 ? 2.3 : 1.1) + aPhase * 3.0) * (aKind > 1.5 ? 0.35 : 0.22);
        // wisps are shy: they slip away as the player comes close
        vec2 dv = p.xz - uPlayer.xz;
        float dl = max(length(dv), 0.001);
        p.xz += dv / dl * (1.0 - smoothstep(0.0, 7.0, dl)) * (aKind > 1.5 ? 1.0 : 3.5);
        float flick = aKind > 1.5
          ? pow(max(0.0, sin(uTime * 1.7 + aPhase * 9.0)), 6.0)
          : 0.72 + 0.28 * sin(uTime * 3.3 + aPhase * 5.0) * sin(uTime * 1.27 + aPhase);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        gl_PointSize = min(aSize * uScale / max(d, 0.001), aMax);
        vColor = aColor;
        vAlpha = flick * smoothstep(1.0, 3.5, d);
        #ifdef USE_FOG
          vFogDepth = d;
        #endif
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        float fade = 1.0;
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          fade = 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor = vec4(vColor * a * vAlpha * fade, 1.0);
      }`,
  });
}
