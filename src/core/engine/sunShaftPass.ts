// Post-processing pass for sun shafts: rays of light streaming from the sun's position on screen.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { camera } from './renderer';
import { KEY_LIGHT_DIR } from './lights';

/**
 * Sun shafts: screen-space light scattering (GPU Gems 3, ch. 13). Bright pixels are smeared radially
 * from the sun's screen position at half resolution, so trunks, roofs and the knight cut dark rays
 * through the glow. Fades out when the sun is off screen or behind the camera.
 */
export class SunShaftPass extends Pass {
  private halfResTarget = new THREE.WebGLRenderTarget(
    Math.ceil(window.innerWidth / 2),
    Math.ceil(window.innerHeight / 2),
    {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    },
  );
  private blurQuad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
      void main() {
        const int N = 40;
        vec2 delta = (vUv - uSun) * (0.92 / float(N));
        vec2 uv = vUv;
        float decay = 1.0;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < N; i++) {
          uv -= delta;
          vec3 c = texture2D(tDiffuse, uv).rgb;
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          // only the brightest, sky-like pixels emit; a soft disc around the sun emits most
          vec2 d = (uv - uSun) * vec2(uAspect, 1.0);
          float near = exp(-dot(d, d) * 5.0);
          acc += c * smoothstep(0.5, 1.25, l) * (0.12 + near * 1.4) * decay;
          decay *= 0.955;
        }
        gl_FragColor = vec4(acc / float(N), 1.0);
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  private compositeQuad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tShafts: { value: null },
        uStrength: { value: 0 },
        uColor: { value: new THREE.Color(1.0, 0.86, 0.62) },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse, tShafts; uniform float uStrength; uniform vec3 uColor; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        vec3 s = texture2D(tShafts, vUv).rgb;
        gl_FragColor = vec4(c + s * uColor * uStrength, 1.0);
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  strength = 0.75;
  /** Tint of the rays: warm sun, cool moon, grey mist (atmosphere.ts). */
  get color(): THREE.Color {
    return (this.compositeQuad.material as THREE.ShaderMaterial).uniforms.uColor.value;
  }
  private sunOnScreen = new THREE.Vector3();
  private cameraForward = new THREE.Vector3();
  render(
    webglRenderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ) {
    // where is the sun on screen, and how much is it in view?
    this.sunOnScreen.copy(camera.position).addScaledVector(KEY_LIGHT_DIR, 1000).project(camera);
    const facing = this.cameraForward.set(0, 0, -1).applyQuaternion(camera.quaternion).dot(KEY_LIGHT_DIR);
    const sunScreenX = this.sunOnScreen.x * 0.5 + 0.5,
      sunScreenY = this.sunOnScreen.y * 0.5 + 0.5;
    const offScreen = Math.max(0, Math.abs(this.sunOnScreen.x) - 1, Math.abs(this.sunOnScreen.y) - 1);
    const shaftStrength =
      this.strength *
      THREE.MathUtils.smoothstep(facing, 0.05, 0.45) *
      (1 - THREE.MathUtils.smoothstep(offScreen, 0, 0.8));
    const blurMaterial = this.blurQuad.material as THREE.ShaderMaterial,
      compositeMaterial = this.compositeQuad.material as THREE.ShaderMaterial;
    if (shaftStrength > 0.002) {
      blurMaterial.uniforms.tDiffuse.value = readBuffer.texture;
      blurMaterial.uniforms.uSun.value.set(sunScreenX, sunScreenY);
      blurMaterial.uniforms.uAspect.value = camera.aspect;
      webglRenderer.setRenderTarget(this.halfResTarget);
      this.blurQuad.render(webglRenderer);
    }
    compositeMaterial.uniforms.tDiffuse.value = readBuffer.texture;
    compositeMaterial.uniforms.tShafts.value = this.halfResTarget.texture;
    compositeMaterial.uniforms.uStrength.value = shaftStrength > 0.002 ? shaftStrength : 0;
    webglRenderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.compositeQuad.render(webglRenderer);
  }
  setSize(width: number, height: number) {
    this.halfResTarget.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
  }
}
