// The final colour grade shader: saturation, split-tone, contrast, mood tint, vignette, hurt pulse and film grain.
import * as THREE from 'three';

// Final color grade: warm highlights, cool shadows, a touch of contrast, vignette, and a red pulse when hurt.
export const COLOR_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.12 },
    uHurt: { value: 0 },
    uSaturation: { value: 1.12 },
    uTime: { value: 0 },
    uTint: { value: new THREE.Color(1, 1, 1) }, // [atmosphere] night / mood colour balance
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette, uHurt, uSaturation, uTime;
    uniform vec3 uTint;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      // split-tone: cool shadows, warm highlights
      c += mix(vec3(-0.01, 0.0, 0.025), vec3(0.03, 0.012, -0.02), smoothstep(0.2, 0.8, l));
      c = (c - 0.5) * 1.06 + 0.5;
      c *= uTint;
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d) * (1.0 + uVignette));
      c *= mix(1.0, v, 0.45);
      float edge = smoothstep(0.25, 0.75, length(d));
      c = mix(c, vec3(0.6, 0.02, 0.02), edge * uHurt * 0.75);
      // subtle film grain
      float n = fract(sin(dot(vUv * (uTime + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * 0.018;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
