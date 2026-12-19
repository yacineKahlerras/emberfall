// The few shared materials the baked horse is drawn with, including the wind-swayed hair shader.
import * as THREE from 'three';
import { addRim } from '../body';
import { horsePaints } from './paints';

export type MaterialClass = 'hide' | 'tack' | 'metal' | 'eye' | 'hair';
export const MATERIAL_CLASS_OF_PAINT = new Map<THREE.Material, MaterialClass>([
  [horsePaints.coat, 'hide'],
  [horsePaints.points, 'hide'],
  [horsePaints.hoof, 'hide'],
  [horsePaints.muzzle, 'hide'],
  [horsePaints.blaze, 'hide'],
  [horsePaints.leather, 'tack'],
  [horsePaints.tack, 'tack'],
  [horsePaints.cloth, 'tack'],
  [horsePaints.wool, 'tack'],
  [horsePaints.roll, 'tack'],
  [horsePaints.gold, 'metal'],
  [horsePaints.steel, 'metal'],
  [horsePaints.dark, 'eye'],
  [horsePaints.hair, 'hair'],
]);
const hideMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 });
addRim(hideMaterial, 0.32);
const tackMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.68,
  side: THREE.DoubleSide,
});
addRim(tackMaterial, 0.18);
const metalMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.32,
  metalness: 0.85,
  side: THREE.DoubleSide,
});
/** Wind and gait sway for the mane and tail, applied in world space in the vertex shader. */
export const hairSwayUniforms = {
  uPush: { value: new THREE.Vector3() },
  uFlut: { value: new THREE.Vector3() },
  uT: { value: 0 },
};
const hairMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.62,
  side: THREE.DoubleSide,
});
hairMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, hairSwayUniforms, {
    uRim: { value: new THREE.Color(1.0, 0.78, 0.55).multiplyScalar(0.28) },
  });
  shader.vertexShader =
    'attribute float aSway;\nattribute float aPhase;\nuniform vec3 uPush;\nuniform vec3 uFlut;\nuniform float uT;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `
    vec4 mvPosition = modelMatrix * vec4(transformed, 1.0);
    vec3 hairOff = (uPush + uFlut * sin(uT * 8.0 + aPhase) + vec3(uFlut.z, 0.0, -uFlut.x) * 0.5 * sin(uT * 12.5 + aPhase * 1.7)) * aSway;
    mvPosition.xyz += hairOff;
    mvPosition.y -= dot(hairOff, hairOff) * 0.8;
    mvPosition = viewMatrix * mvPosition;
    gl_Position = projectionMatrix * mvPosition;`,
    );
  shader.fragmentShader =
    'uniform vec3 uRim;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{ float rim = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0);
     outgoingLight += uRim * rim * diffuseColor.rgb; }
   #include <opaque_fragment>`,
    );
};
hairMaterial.customProgramCacheKey = () => 'horse-hair';
export const BAKED_MATERIALS: Record<MaterialClass, THREE.Material> = {
  hide: hideMaterial,
  tack: tackMaterial,
  metal: metalMaterial,
  eye: horsePaints.dark,
  hair: hairMaterial,
};
