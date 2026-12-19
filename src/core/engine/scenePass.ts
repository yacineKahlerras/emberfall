// The first post-processing pass: renders the 3D scene with MSAA, then copies it on through a NaN/Inf guard.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { camera, scene } from './renderer';

// Only the 3D scene is rendered with MSAA (and a stencil for the player x-ray). Post passes run on plain
// half-float targets: multisampling every fullscreen pass cost ~18 ms of GPU time per frame.
const sceneRenderTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  samples: 4,
  stencilBuffer: true,
});

/**
 * Renders the scene into the MSAA target, then resolves it into the composer's buffer through a guard
 * shader: one NaN/Inf pixel (a light touching a surface, a degenerate normal) would otherwise be smeared
 * by the bloom blur into big black blocks. Bad pixels are replaced and extreme HDR values capped.
 */
export class ScenePass extends Pass {
  private quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
      uniform sampler2D tDiffuse; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        // test the exponent bits directly: D3D compilers optimise isnan()/isinf() away
        uvec3 e = floatBitsToUint(c.rgb) & uvec3(0x7f800000u);
        bool bad = any(equal(e, uvec3(0x7f800000u)));
        gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(min(c.rgb, vec3(64.0)), c.a);
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  render(webglRenderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    webglRenderer.setRenderTarget(sceneRenderTarget);
    webglRenderer.clear();
    webglRenderer.render(scene, camera);
    (this.quad.material as THREE.ShaderMaterial).uniforms.tDiffuse.value = sceneRenderTarget.texture;
    webglRenderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(webglRenderer);
  }
  setSize(width: number, height: number) {
    sceneRenderTarget.setSize(width, height);
  }
}
