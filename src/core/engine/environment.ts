// Image-based lighting: a second, hidden sky baked into the scene's environment map (re-baked as the day moves),
// plus the distance fog that blends far things into the sky.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { renderer, scene } from './renderer';
import { SKY_SUN_DIR } from './sky';
import { tameSky } from './skyShader';

// Image-based lighting from the sky: soft, colored ambient light on every surface.
// The environment is re-baked from envSky as the time of day moves (bakeEnvironment, a few ms, throttled).
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
export const envSky = new Sky();
envSky.scale.setScalar(1000);
envSky.material.uniforms.turbidity.value = 7;
envSky.material.uniforms.rayleigh.value = 2.2;
envSky.material.uniforms.mieCoefficient.value = 0.0035;
envSky.material.uniforms.mieDirectionalG.value = 0.8;
envSky.material.uniforms.sunPosition.value.copy(SKY_SUN_DIR);
if (envSky.material.uniforms.showSunDisc) envSky.material.uniforms.showSunDisc.value = 0;
tameSky(envSky, 0.7, 1.0, false);
envScene.add(envSky);
let envMapTarget: THREE.WebGLRenderTarget | null = null;
const envCubeTarget = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
const envCubeCamera = new THREE.CubeCamera(0.1, 2000, envCubeTarget);
export function bakeEnvironment() {
  if (!envMapTarget) {
    // the first bake (golden hour) exactly as before
    envMapTarget = pmremGenerator.fromScene(envScene, 0.04);
    scene.environment = envMapTarget.texture;
    return;
  }
  // re-bakes: render the sky cube and filter it into the same target (no allocations, no shader changes)
  envCubeCamera.update(renderer, envScene);
  pmremGenerator.fromCubemap(envCubeTarget.texture, envMapTarget as unknown as THREE.WebGLCubeRenderTarget);
}
bakeEnvironment();
scene.environmentIntensity = 0.55;

scene.fog = new THREE.Fog(0xe2b48c, 90, 360);
