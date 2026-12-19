// Soft glowing points: the shared round glow texture, and a point-sprite material for fireflies, motes and markers.
import * as THREE from 'three';

/** Soft round sprite texture, shared by fireflies, motes and markers. */
export function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx2d = canvas.getContext('2d')!;
  const gradient = ctx2d.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx2d.fillStyle = gradient;
  ctx2d.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
export const glowTexture = makeGlowTexture();

/**
 * Glowing point sprites with a capped on-screen size, and a fade when they get
 * close to the camera (otherwise one firefly near the lens fills the screen).
 */
export function glowPointsMaterial(color: THREE.Color, size: number, maxPx = 18) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uSize: { value: size },
      uMax: { value: maxPx },
      uMap: { value: glowTexture },
      uScale: { value: window.innerHeight / 2 },
    },
    vertexShader: /* glsl */ `
      uniform float uSize, uMax, uScale;
      varying float vFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        gl_PointSize = min(uSize * uScale / max(d, 0.001), uMax);
        vFade = smoothstep(1.5, 4.0, d);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform sampler2D uMap;
      varying float vFade;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(uColor * a * vFade, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
