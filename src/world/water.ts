import * as THREE from 'three';
import { KEY_LIGHT_DIR, timeUniform } from '../core/engine';

/**
 * Stylized water for fountains and basins.
 * - surface: layered wave normals, radial ripples spreading from where falling water lands,
 *   fresnel sky reflection, sun glints, caustic shimmer and a foam ring at the rim.
 * - falls: thin sheets of water with streaks racing downwards and a white break-up at the bottom.
 */

const NOISE_GLSL = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;

export interface WaterSurfaceOptions {
  radius: number; // basin radius (foam forms near it)
  impact?: number; // radius of the ring where falling water lands (0 = centre)
  deep?: THREE.ColorRepresentation;
  shallow?: THREE.ColorRepresentation;
}

export function waterSurfaceMaterial(options: WaterSurfaceOptions) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uRadius: { value: options.radius },
      uImpact: { value: options.impact ?? 0 },
      uDeep: { value: new THREE.Color(options.deep ?? 0x0d4f63) },
      uShallow: { value: new THREE.Color(options.shallow ?? 0x3fb6c4) },
      uSky: { value: new THREE.Color(0xa9d4ee) },
      uHorizon: { value: new THREE.Color(0xf4caa0) },
      uSunDir: { value: KEY_LIGHT_DIR.clone() },
      uCenter: { value: new THREE.Vector3() },
    },
  ]);
  uniforms.uTime = timeUniform;
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime, uRadius, uImpact;
      uniform vec3 uDeep, uShallow, uSky, uHorizon, uSunDir, uCenter;
      varying vec3 vWorld;
      ${NOISE_GLSL}
      // height field: travelling waves + rings spreading out from the impact ring
      float heightAt(vec2 p) {
        float t = uTime;
        float h = 0.0;
        h += sin(dot(p, vec2(1.7, 0.6)) * 3.1 + t * 2.1) * 0.012;
        h += sin(dot(p, vec2(-0.8, 1.9)) * 4.3 + t * 2.7) * 0.009;
        h += (vnoise(p * 3.0 + vec2(t * 0.6, -t * 0.4)) - 0.5) * 0.03;
        float r = length(p - uCenter.xz);
        float dr = abs(r - uImpact);
        h += sin(dr * 14.0 - t * 7.0) * 0.022 * exp(-dr * 0.9);
        return h;
      }
      void main() {
        vec2 p = vWorld.xz;
        float e = 0.04;
        float h0 = heightAt(p);
        vec3 n = normalize(vec3(-(heightAt(p + vec2(e, 0)) - h0) / e, 1.0, -(heightAt(p + vec2(0, e)) - h0) / e));
        vec3 V = normalize(cameraPosition - vWorld);
        float r = length(p - uCenter.xz);

        // body colour: deeper towards the middle, a lighter band near the rim
        float edge = smoothstep(uRadius * 0.45, uRadius, r);
        vec3 body = mix(uDeep, uShallow, edge * 0.8 + 0.15);
        // caustic shimmer on the basin floor seen through the water
        float c = vnoise(p * 5.0 + n.xz * 6.0 + uTime * 0.7);
        c = pow(smoothstep(0.45, 1.0, c), 2.0);
        body += vec3(0.5, 0.85, 0.9) * c * 0.35;

        // reflection of the sky, stronger at grazing angles
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 R = reflect(-V, n);
        vec3 sky = mix(uHorizon, uSky, smoothstep(-0.05, 0.5, R.y));
        vec3 col = mix(body, sky, clamp(fres * 1.25, 0.0, 0.85));

        // sun glints
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(n, H), 0.0), 220.0);
        col += vec3(1.0, 0.86, 0.62) * spec * 5.0;

        // foam where water meets stone and where the falls land
        float fn = vnoise(p * 9.0 + uTime * vec2(0.8, -0.5)) * 0.6 + vnoise(p * 22.0 - uTime) * 0.4;
        float rim = smoothstep(uRadius - 0.35, uRadius - 0.02, r);
        float splash = uImpact > 0.01 ? exp(-abs(r - uImpact) * 5.0) : exp(-r * 4.0);
        float foam = clamp(rim * smoothstep(0.35, 0.75, fn + rim * 0.3) + splash * smoothstep(0.3, 0.7, fn) * 0.9, 0.0, 1.0);
        col = mix(col, vec3(0.86, 0.92, 0.92), foam * 0.7);

        float alpha = mix(0.82, 1.0, max(fres, foam));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Material for falling sheets. uv.y runs 0 (top) -> 1 (bottom). */
export function waterFallMaterial(speed = 1.6) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSpeed: { value: speed } }]);
  uniforms.uTime = timeUniform;
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec2 vUv;
      varying vec3 vN, vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime, uSpeed;
      varying vec2 vUv;
      varying vec3 vN, vWorld;
      ${NOISE_GLSL}
      void main() {
        float t = uTime * uSpeed;
        // water accelerates as it falls: stretch the streaks lower down
        float y = vUv.y * vUv.y * 0.6 + vUv.y * 0.4;
        float s1 = vnoise(vec2(vUv.x * 140.0, y * 4.0 - t * 2.4));
        float s2 = vnoise(vec2(vUv.x * 320.0 + 13.0, y * 7.0 - t * 3.6));
        float streak = s1 * 0.65 + s2 * 0.35;
        // a glassy film at the lip that tears into separate strands as it falls
        float strands = smoothstep(0.42 + vUv.y * 0.2, 0.62 + vUv.y * 0.12, streak);
        float film = (1.0 - smoothstep(0.0, 0.35, vUv.y)) * 0.28;
        // bright sparkling highlights running down the strands
        float glint = smoothstep(0.82, 0.95, vnoise(vec2(vUv.x * 260.0, y * 14.0 - t * 5.0)));
        float a = max(film, strands * 0.75) + glint * 0.5;
        a *= smoothstep(0.0, 0.06, vUv.y);                  // soft lip at the rim
        a *= 1.0 - smoothstep(0.88, 1.0, vUv.y) * 0.6;       // dissolves into spray at the bottom
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
        vec3 col = mix(vec3(0.42, 0.75, 0.85), vec3(0.92, 0.98, 1.0), clamp(strands * 0.6 + fres * 0.5 + vUv.y * 0.3, 0.0, 1.0));
        col += vec3(1.0, 0.95, 0.85) * glint * 1.5;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.9));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/**
 * A lathe sheet that pours over a circular lip at (r0, y0) and lands at radius r1, height y1,
 * following a ballistic arc. Returns a mesh centred on the fountain axis.
 */
export function pourSheet(r0: number, y0: number, r1: number, y1: number, material: THREE.Material, segs = 40) {
  const profile: THREE.Vector2[] = [];
  const PROFILE_STEPS = 14;
  for (let i = 0; i <= PROFILE_STEPS; i++) {
    const progress = i / PROFILE_STEPS;
    // horizontal drift is linear in time, drop is quadratic: a parabola
    profile.push(new THREE.Vector2(r0 + (r1 - r0) * progress, y0 - (y0 - y1) * progress * progress));
  }
  // lathe uv.y follows the profile from first point (top) to last (bottom)
  const geometry = new THREE.LatheGeometry(profile, segs);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 3;
  return mesh;
}
