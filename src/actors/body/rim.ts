// A soft warm rim light added to a material's shader, so characters stand out from the background.
import * as THREE from 'three';

/** Soft warm rim light, so characters separate from the background like in stylized games. */
export function addRim(
  material: THREE.MeshStandardMaterial,
  strength: number,
  color = new THREE.Color(1.0, 0.78, 0.55),
) {
  material.userData.rim = color.clone().multiplyScalar(strength); // merge.ts bakes it per vertex
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: color.clone().multiplyScalar(strength) };
    shader.fragmentShader =
      'uniform vec3 uRim;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{ float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
         outgoingLight += uRim * rim * diffuseColor.rgb; }
       #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `rim${strength.toFixed(2)}`;
}
