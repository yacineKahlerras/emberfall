// The visible sky dome (atmospheric scattering and drifting clouds), and where the sun and moon sit in it.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { scene } from './renderer';
import { tameSky } from './skyShader';

// Golden-hour sun: low and warm, so shadows are long and everything gets rim light.
const SUN_ELEVATION = 21; // degrees
const SUN_AZIMUTH = 292; // west: side light, never straight into the starting view

// Sky with atmospheric scattering and drifting clouds.
export const sky = new Sky();
sky.scale.setScalar(2000);
/** Where the sun really is (the sky shader and the sun disc). Moves with the time of day (atmosphere.ts). */
export const SKY_SUN_DIR = new THREE.Vector3().setFromSphericalCoords(
  1,
  THREE.MathUtils.degToRad(90 - SUN_ELEVATION),
  THREE.MathUtils.degToRad(SUN_AZIMUTH),
);
/** Where the moon is (the moon disc, and the key light at night). */
export const MOON_DIR = new THREE.Vector3(0, 1, 0);
export const skyUniforms = sky.material.uniforms;
skyUniforms.turbidity.value = 7;
skyUniforms.rayleigh.value = 2.2;
skyUniforms.mieCoefficient.value = 0.0035;
skyUniforms.mieDirectionalG.value = 0.8;
skyUniforms.sunPosition.value.copy(SKY_SUN_DIR);
if (skyUniforms.cloudCoverage) {
  skyUniforms.cloudCoverage.value = 0.45;
  skyUniforms.cloudDensity.value = 0.5;
}
// The built-in sun disc is thousands of times brighter than anything else and
// makes bloom flood the screen. Hide it and draw a controlled sun instead.
if (skyUniforms.showSunDisc) skyUniforms.showSunDisc.value = 0;
tameSky(sky, 0.62, 0.8, true);
scene.add(sky);
