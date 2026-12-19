/**
 * Night glow and other modules' light-dependent shaders, found by scanning the scene: lit windows, lamps and
 * flames (glowing basic materials), water, chimney smoke, fen mist and lake glints.
 */
import * as THREE from 'three';
import { scene } from '../../core/engine';

export const glowMaterials = new Set<THREE.MeshBasicMaterial>();
// Other modules' shaders with baked-in daylight colours, found by their uniforms and driven from here:
// water (uSky/uHorizon reflections + uSunDir glints) and chimney smoke (uLit/uShade). Base = golden hour.
export type ColorUniform = { value: THREE.Color };
export const waterUniforms: {
  skyColor: ColorUniform;
  horizonColor: ColorUniform;
  sunDir: { value: THREE.Vector3 };
  baseSkyColor: THREE.Color;
  baseHorizonColor: THREE.Color;
}[] = [];
export const smokeUniforms: {
  litColor: ColorUniform;
  shadeColor: ColorUniform;
  baseLitColor: THREE.Color;
  baseShadeColor: THREE.Color;
}[] = [];
export const mistUniforms: { color: ColorUniform; baseColor: THREE.Color }[] = []; // the fen's mist sheets and banks (uColor + fog)
export const lakeSunDirUniforms: { value: THREE.Vector3 }[] = []; // lake glints (uLakeSun)
const scannedMaterials = new Set<THREE.Material>();
export function scanLightDrivenMaterials() {
  scene.traverse((object) => {
    const material = (object as THREE.Mesh).material as THREE.Material | undefined;
    if (!material || Array.isArray(material) || scannedMaterials.has(material)) return;
    scannedMaterials.add(material);
    const basicMaterial = material as THREE.MeshBasicMaterial;
    if (
      basicMaterial.isMeshBasicMaterial &&
      basicMaterial.vertexColors &&
      basicMaterial.toneMapped === false &&
      basicMaterial.color.r === 1 &&
      basicMaterial.color.g === 1 &&
      basicMaterial.color.b === 1
    )
      glowMaterials.add(basicMaterial);
    const uniforms = (material as THREE.ShaderMaterial).uniforms;
    if (!uniforms) return;
    if (uniforms.uSky && uniforms.uHorizon && uniforms.uSunDir)
      waterUniforms.push({
        skyColor: uniforms.uSky as ColorUniform,
        horizonColor: uniforms.uHorizon as ColorUniform,
        sunDir: uniforms.uSunDir as { value: THREE.Vector3 },
        baseSkyColor: (uniforms.uSky as ColorUniform).value.clone(),
        baseHorizonColor: (uniforms.uHorizon as ColorUniform).value.clone(),
      });
    if (
      uniforms.uColor &&
      uniforms.fogColor &&
      (material as THREE.ShaderMaterial).transparent &&
      (uniforms.uColor as ColorUniform).value?.isColor
    )
      mistUniforms.push({
        color: uniforms.uColor as ColorUniform,
        baseColor: (uniforms.uColor as ColorUniform).value.clone(),
      });
    if (uniforms.uLakeSun) lakeSunDirUniforms.push(uniforms.uLakeSun as { value: THREE.Vector3 });
    if (uniforms.uLit && uniforms.uShade)
      smokeUniforms.push({
        litColor: uniforms.uLit as ColorUniform,
        shadeColor: uniforms.uShade as ColorUniform,
        baseLitColor: (uniforms.uLit as ColorUniform).value.clone(),
        baseShadeColor: (uniforms.uShade as ColorUniform).value.clone(),
      });
  });
}
