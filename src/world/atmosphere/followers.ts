/**
 * Other modules' shaders that follow the light: water reflections, lake glints, fen mist, chimney smoke
 * (all exactly their own colours at golden hour) and the haze on the distant ranges.
 */
import * as THREE from 'three';
import { sun, hemisphereLight, KEY_LIGHT_DIR } from '../../core/engine';
import { horizonUniforms } from '../horizon';
import { currentLighting } from './time-of-day';
import { GOLDEN_SUN_COLOR, GOLDEN_HEMI_COLOR, GOLDEN_FOG_COLOR } from './palettes';
import { waterUniforms, smokeUniforms, mistUniforms, lakeSunDirUniforms } from './light-driven-materials';

const tempColorA = new THREE.Color(),
  tempColorB = new THREE.Color();

/** Water reflections, lake glints, mist sheets and smoke, tinted relative to their golden-hour colours. */
export function updateWaterMistAndSmoke(fog: THREE.Fog) {
  const fogTint = tempColorA.setRGB(
    fog.color.r / GOLDEN_FOG_COLOR.r,
    fog.color.g / GOLDEN_FOG_COLOR.g,
    fog.color.b / GOLDEN_FOG_COLOR.b,
  );
  const hemiStrength = hemisphereLight.intensity / 0.8;
  const hemiTint = tempColorB.setRGB(
    (hemisphereLight.color.r / GOLDEN_HEMI_COLOR.r) * hemiStrength,
    (hemisphereLight.color.g / GOLDEN_HEMI_COLOR.g) * hemiStrength,
    (hemisphereLight.color.b / GOLDEN_HEMI_COLOR.b) * hemiStrength,
  );
  for (const water of waterUniforms) {
    water.horizonColor.value.copy(water.baseHorizonColor).multiply(fogTint);
    water.skyColor.value.copy(water.baseSkyColor).multiply(hemiTint);
    water.sunDir.value.copy(KEY_LIGHT_DIR);
  }
  for (const lakeSunDir of lakeSunDirUniforms) lakeSunDir.value.copy(KEY_LIGHT_DIR);
  for (const mistSheet of mistUniforms) mistSheet.color.value.copy(mistSheet.baseColor).multiply(hemiTint);
  const sunStrength = sun.intensity / 2.8;
  for (const smoke of smokeUniforms) {
    const lit = smoke.litColor.value,
      baseLit = smoke.baseLitColor,
      sunLightColor = sun.color,
      ambientShare = 1 - Math.min(1, sunStrength);
    lit.setRGB(
      ((baseLit.r * sunLightColor.r) / GOLDEN_SUN_COLOR.r) * sunStrength,
      ((baseLit.g * sunLightColor.g) / GOLDEN_SUN_COLOR.g) * sunStrength,
      ((baseLit.b * sunLightColor.b) / GOLDEN_SUN_COLOR.b) * sunStrength,
    );
    lit.add(tempColorA.copy(smoke.baseShadeColor).multiply(hemiTint).multiplyScalar(ambientShare));
    smoke.shadeColor.value.copy(smoke.baseShadeColor).multiply(hemiTint);
  }
}

/** Distant ranges: aerial perspective toward the current horizon colour. */
export function updateDistantRanges(fog: THREE.Fog) {
  horizonUniforms.uHaze.value.copy(fog.color);
  horizonUniforms.uHazeMul.value =
    THREE.MathUtils.clamp(1 + (360 / Math.max(fog.far, 1) - 1) * 0.6, 1, 1.45) * currentLighting.rangesHaze;
  horizonUniforms.uLightDir.value.copy(KEY_LIGHT_DIR);
  horizonUniforms.uLightC.value.copy(sun.color).multiplyScalar(sun.intensity * 0.35);
  horizonUniforms.uAmb.value.copy(hemisphereLight.color).multiplyScalar(hemisphereLight.intensity * 0.45);
}
