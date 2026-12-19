import * as THREE from 'three';
import { scene, SKY_SUN_DIR } from '../../core/engine';

/**
 * After a shower, with the sun low behind you: a rainbow opposite the sun. One camera-centred dome drawn
 * additively behind the world (depth-tested, so hills and trees stand in front of it); the shader finds each
 * pixel's angle from the antisolar point and paints the primary bow at ~40.5-42.3 degrees, a faint reversed
 * secondary at ~51-54, and the slightly brighter sky inside the bow. Hidden (no draw call) when amount = 0.
 */
const rainbowUniforms = {
  uAnti: { value: new THREE.Vector3(0, -1, 0) },
  uAmt: { value: 0 },
};
let dome: THREE.Mesh | null = null;

export function buildRainbow() {
  if (dome) return;
  const material = new THREE.ShaderMaterial({
    uniforms: rainbowUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uAnti;
      uniform float uAmt;
      varying vec3 vDir;
      vec3 spectrum(float t) {
        // t 0 violet .. 1 red, soft and slightly desaturated like the real thing
        vec3 c = vec3(
          smoothstep(0.45, 0.85, t) + smoothstep(0.15, 0.0, t) * 0.45,
          smoothstep(0.1, 0.45, t) * (1.0 - smoothstep(0.62, 0.92, t)),
          1.0 - smoothstep(0.2, 0.5, t));
        return mix(vec3(dot(c, vec3(0.33))), c, 0.85);
      }
      void main() {
        vec3 d = normalize(vDir);
        float ang = degrees(acos(clamp(dot(d, uAnti), -1.0, 1.0)));
        // primary: violet inside (40.6), red outside (42.3)
        float t1 = (ang - 40.4) / 2.0;
        float b1 = smoothstep(0.0, 0.18, t1) * (1.0 - smoothstep(0.82, 1.0, t1));
        // secondary: reversed and wider, much fainter
        float t2 = 1.0 - (ang - 50.6) / 3.4;
        float b2 = smoothstep(0.0, 0.2, t2) * (1.0 - smoothstep(0.8, 1.0, t2)) * 0.28;
        vec3 c = spectrum(t1) * b1 + spectrum(t2) * b2;
        // the sky inside the bow is a touch brighter (and Alexander's dark band between the bows is not)
        c += vec3(0.05) * (1.0 - smoothstep(30.0, 40.5, ang));
        // fades into the haze at the horizon, and is strongest low in the sky
        float h = smoothstep(-0.01, 0.06, d.y) * (1.0 - 0.35 * smoothstep(0.2, 0.7, d.y));
        gl_FragColor = vec4(c * uAmt * h * 0.32, 1.0);
      }`,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), material);
  dome.frustumCulled = false;
  dome.visible = false;
  dome.renderOrder = -1; // right after the sky, before the world's transparents
  scene.add(dome);
}

/** Per frame. amount 0..1 (weather.ts decides when). */
export function updateRainbow(amount: number, cameraPos: THREE.Vector3) {
  if (!dome) return;
  dome.visible = amount > 0.002;
  if (!dome.visible) return;
  dome.position.copy(cameraPos);
  rainbowUniforms.uAnti.value.copy(SKY_SUN_DIR).negate();
  rainbowUniforms.uAmt.value = amount;
}
