// The post-processing chain, in order: scene (MSAA) → sun shafts → bloom → output (tone map) → colour grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { renderer } from './renderer';
import { ScenePass } from './scenePass';
import { SunShaftPass } from './sunShaftPass';
import { COLOR_GRADE_SHADER } from './colorGrade';

const postRenderTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  depthBuffer: false,
});
export const composer = new EffectComposer(renderer, postRenderTarget);

composer.addPass(new ScenePass());

export const sunShafts = new SunShaftPass();
composer.addPass(sunShafts);
export const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.38, 0.4, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

export const grade = new ShaderPass(COLOR_GRADE_SHADER);
composer.addPass(grade);
