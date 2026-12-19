/** The scene's lights: the key light (sun or moon) and the ambient light (hemisphere and environment). */
import * as THREE from 'three';
import { scene, sun, hemisphereLight, KEY_LIGHT_DIR, SKY_SUN_DIR, MOON_DIR } from '../../core/engine';
import { currentLighting } from './time-of-day';
import { STORM_LOOK, LIGHTNING_COLOR, RAIN_LOOK, overcastOf } from './weather-looks';
import { HAUNTED_MOOD, PINES_MOOD, MOONLIGHT_COLOR } from './palettes';
import type { FrameLight } from './frame-light';

const smoothstep = THREE.MathUtils.smoothstep;
const tempColorA = new THREE.Color(),
  tempColorB = new THREE.Color();

/** Key light: the sun, or the moon once the sun is well down. */
export function updateKeyLight(frame: FrameLight) {
  const { sunElevation, haunt, pines, storm, cloudCover, useMoon } = frame;
  const sunPart = currentLighting.sunIntensity * smoothstep(sunElevation, -1.5, 2.0);
  const moonPart = 0.6 * (1 - smoothstep(sunElevation, -7, -1.5));
  KEY_LIGHT_DIR.copy(useMoon ? MOON_DIR : SKY_SUN_DIR);
  sun.color.copy(useMoon ? MOONLIGHT_COLOR : currentLighting.sunColor).lerp(HAUNTED_MOOD.sunColor, 0.6 * haunt);
  sun.color.lerp(overcastOf(tempColorA, sun.color, RAIN_LOOK.keepSun, RAIN_LOOK.litSun), cloudCover);
  sun.intensity =
    (useMoon ? moonPart : sunPart) *
    (1 - 0.5 * haunt) *
    (1 - 0.2 * pines) *
    (1 - cloudCover * (1 - RAIN_LOOK.sunScale)) *
    (1 - storm * (1 - STORM_LOOK.sunScale));
}

/** Ambient: sky and ground colour, the environment light, and the lightning flash lighting up the whole sky. */
export function updateAmbientLight(frame: FrameLight) {
  const { haunt, pines, storm, flash, cloudCover, brightness } = frame;
  hemisphereLight.color
    .copy(currentLighting.hemiSkyColor)
    .lerp(tempColorA.copy(HAUNTED_MOOD.hemiSkyColor).multiplyScalar(Math.max(brightness, 0.3)), 0.55 * haunt)
    .lerp(PINES_MOOD.hemiSkyColor, 0.35 * pines * brightness);
  hemisphereLight.color.lerp(
    overcastOf(tempColorB, hemisphereLight.color, RAIN_LOOK.keepHemi, RAIN_LOOK.litHemi),
    cloudCover,
  );
  hemisphereLight.groundColor
    .copy(currentLighting.hemiGroundColor)
    .lerp(tempColorA.copy(HAUNTED_MOOD.hemiGroundColor).multiplyScalar(Math.max(brightness, 0.4)), 0.5 * haunt);
  hemisphereLight.groundColor.lerp(
    overcastOf(tempColorB, hemisphereLight.groundColor, RAIN_LOOK.keepGround, RAIN_LOOK.litGround),
    cloudCover,
  );
  hemisphereLight.intensity =
    currentLighting.hemiIntensity *
    (1 - 0.08 * haunt) *
    (1 - cloudCover * (1 - RAIN_LOOK.hemiScale)) *
    (1 - storm * (1 - STORM_LOOK.hemiScale));
  scene.environmentIntensity =
    currentLighting.environmentIntensity *
    (1 - 0.3 * haunt) *
    (1 - cloudCover * (1 - RAIN_LOOK.environmentScale)) *
    (1 - storm * (1 - STORM_LOOK.environmentScale));
  // lightning: the whole sky lights up for an instant
  if (flash > 0.001) {
    hemisphereLight.color.lerp(LIGHTNING_COLOR, Math.min(1, flash * 0.8));
    hemisphereLight.intensity += flash * 2.2;
    scene.environmentIntensity += flash * 0.6;
  }
}
