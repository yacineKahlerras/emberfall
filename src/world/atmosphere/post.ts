/** Post-processing and glow: sun shafts, colour grade, bloom, exposure and the lit windows, lamps and flames. */
import * as THREE from 'three';
import { grade, sunShafts, bloom, renderer } from '../../core/engine';
import { groundFogUniforms } from '../groundfog';
import { currentLighting } from './time-of-day';
import { STORM_LOOK, RAIN_LOOK } from './weather-looks';
import { HAUNTED_MOOD, PINES_MOOD, SUN_SHAFT_COLOR, MOON_SHAFT_COLOR } from './palettes';
import { glowMaterials } from './light-driven-materials';
import { fireflies } from './fireflies';
import type { FrameLight } from './frame-light';

const tempColorA = new THREE.Color(),
  tempColorB = new THREE.Color();

/** The barrow looks the same whatever the sky is doing; crypt.ts has set sun/hemi/fog/env. */
export function applyCryptLook() {
  grade.uniforms.uSaturation.value = 1.12;
  (grade.uniforms.uTint.value as THREE.Color).setRGB(1, 1, 1);
  bloom.strength = 0.38;
  bloom.threshold = 1.0;
  renderer.toneMappingExposure = 0.9;
  for (const material of glowMaterials) material.color.setScalar(1);
  if (fireflies) fireflies.visible = false;
  groundFogUniforms.fog.x = 0;
}

/** Post: shafts, grade, bloom, exposure. */
export function updatePostEffects(frame: FrameLight) {
  const { night, haunt, pines, storm, mistAmount, cloudCover, useMoon } = frame;
  sunShafts.strength =
    (useMoon ? 0.3 * night : currentLighting.shaftStrength) *
    (1 - 0.45 * haunt) *
    (1 - cloudCover * (1 - RAIN_LOOK.shaftScale)) *
    (1 + 0.6 * mistAmount) *
    (1 - storm);
  sunShafts.color.copy(useMoon ? MOON_SHAFT_COLOR : SUN_SHAFT_COLOR).lerp(HAUNTED_MOOD.shaftColor, 0.7 * haunt);
  const saturation = THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(currentLighting.saturation, 0.74, haunt),
    1.0,
    pines * 0.6,
  );
  grade.uniforms.uSaturation.value =
    THREE.MathUtils.lerp(saturation, saturation * RAIN_LOOK.saturationScale, cloudCover) *
    (1 - storm * (1 - STORM_LOOK.saturationScale)) *
    (1 - 0.08 * mistAmount);
  (grade.uniforms.uTint.value as THREE.Color)
    .copy(currentLighting.gradeTint)
    .multiply(tempColorA.setRGB(1, 1, 1).lerp(HAUNTED_MOOD.gradeTint, haunt))
    .multiply(tempColorB.setRGB(1, 1, 1).lerp(PINES_MOOD.gradeTint, pines))
    .multiply(tempColorA.setRGB(1, 1, 1).lerp(RAIN_LOOK.gradeTint, cloudCover))
    .multiply(tempColorB.setRGB(1, 1, 1).lerp(STORM_LOOK.gradeTint, storm));
  bloom.strength = currentLighting.bloomStrength;
  bloom.threshold = currentLighting.bloomThreshold;
  renderer.toneMappingExposure = currentLighting.exposure * (1 - storm * (1 - STORM_LOOK.exposureScale));
}

/** Lit windows, lamps and flames read stronger as the light goes (and under rain clouds). */
export function updateGlowMaterials(frame: FrameLight) {
  const { haunt, cloudCover, brightness } = frame;
  const glowLevel = currentLighting.glowBoost + 0.15 * cloudCover * brightness + 0.1 * haunt;
  for (const material of glowMaterials) material.color.setScalar(glowLevel);
}
