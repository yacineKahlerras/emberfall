/** The sky: sun and moon directions, the sky dome and its clouds, re-baking the sky light, the sun and moon discs. */
import * as THREE from 'three';
import {
  skyUniforms,
  envSky,
  bakeEnvironment,
  SKY_SUN_DIR,
  MOON_DIR,
  sunSprites,
  moonSprites,
} from '../../core/engine';
import { directionFromAngles, skyLightBake } from './clock';
import { currentLighting } from './time-of-day';
import { atmosphereWeatherInput } from './weather-input';
import { STORM_LOOK, LIGHTNING_COLOR, RAIN_LOOK, RAIN_SKY_LUMINANCE, overcastOf } from './weather-looks';
import { HAUNTED_MOOD, SUN_DISC_COLOR, SUN_DISC_RED, SUN_CORONA_COLOR, SUN_CORONA_RED } from './palettes';
import { luminance } from './color-utils';
import type { FrameLight } from './frame-light';

type Uniform<T = number> = { value: T };
const smoothstep = THREE.MathUtils.smoothstep;
const tempColorA = new THREE.Color(),
  tempColorB = new THREE.Color(),
  tempColorC = new THREE.Color();
const environmentSkyUniforms = envSky.material.uniforms;
let cloudClock = 0;

/** Sky dome and sun / moon positions (also when indoors: cheap, and the sky is ready on the way out). */
export function updateSkyDome(frame: FrameLight, dt: number) {
  const { sunElevation, sunAzimuth, night, haunt, storm, flash, cloudCover, brightness, overcast } = frame;
  const weatherInput = atmosphereWeatherInput;
  directionFromAngles(SKY_SUN_DIR, sunElevation, sunAzimuth);
  const moonElevation = THREE.MathUtils.clamp(14 - sunElevation * 0.8, 14, 58);
  directionFromAngles(MOON_DIR, moonElevation, sunAzimuth + 180 + 25);
  skyUniforms.sunPosition.value.copy(SKY_SUN_DIR);
  // the cloud deck drifts faster on windy days and in a storm
  cloudClock += dt * (1 + 2.6 * weatherInput.windy + 1.4 * storm);
  skyUniforms.time.value = cloudClock;
  (skyUniforms.uOvercast as Uniform).value = overcast;
  // the cloud deck takes its colour from the current fog (the light of the hour), greyed down
  overcastOf(tempColorA, currentLighting.fogColor, RAIN_LOOK.keepSky, 1);
  tempColorA.multiplyScalar(
    (RAIN_SKY_LUMINANCE * RAIN_LOOK.litSky * Math.max(brightness, 0.08)) / Math.max(luminance(tempColorA), 1e-4),
  );
  tempColorA.lerp(
    tempColorB.copy(HAUNTED_MOOD.skyColor).multiplyScalar(Math.max(brightness, 0.08)),
    haunt * (1 - cloudCover * 0.5),
  );
  tempColorA
    .multiplyScalar(1 - storm * (1 - STORM_LOOK.skyScale))
    .add(tempColorC.copy(LIGHTNING_COLOR).multiplyScalar(flash * 0.9));
  (skyUniforms.uOverCol as Uniform<THREE.Color>).value.copy(tempColorA);
  (skyUniforms.turbidity as Uniform).value = THREE.MathUtils.lerp(
    currentLighting.skyTurbidity + 3 * haunt,
    RAIN_LOOK.skyTurbidity,
    cloudCover,
  );
  (skyUniforms.rayleigh as Uniform).value = currentLighting.skyRayleigh;
  (skyUniforms.cloudCoverage as Uniform).value = THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(0.45, 0.7, haunt),
    RAIN_LOOK.cloudCoverage,
    cloudCover,
  );
  (skyUniforms.cloudDensity as Uniform).value = THREE.MathUtils.lerp(0.5, RAIN_LOOK.density, cloudCover) + 0.1 * storm;
  (skyUniforms.uSkyGain as Uniform).value = currentLighting.skyGain * (1 - cloudCover * (1 - RAIN_LOOK.skyGainScale));
  (skyUniforms.uNight as Uniform).value = 1;
  (skyUniforms.uNightZen as Uniform<THREE.Color>).value.copy(currentLighting.nightZenithColor);
  (skyUniforms.uNightHor as Uniform<THREE.Color>).value.copy(currentLighting.nightHorizonColor);
  (skyUniforms.uGlow as Uniform<THREE.Color>).value
    .copy(currentLighting.afterglowColor)
    .multiplyScalar(1 - overcast * 0.8);
  (skyUniforms.uStars as Uniform).value = night * (1 - overcast);
}

/**
 * Re-bake the sky's ambient light when the sun has moved enough
 * (deep night is static: the sky light hardly changes below -8 degrees).
 */
export function rebakeSkyLightIfSunMoved(frame: FrameLight) {
  const { sunElevation } = frame;
  if (
    Math.abs(sunElevation - skyLightBake.sunElevation) > (sunElevation < 30 ? 2 : 5) &&
    !(sunElevation < -8 && skyLightBake.sunElevation < -8)
  ) {
    skyLightBake.sunElevation = sunElevation;
    environmentSkyUniforms.sunPosition.value.copy(SKY_SUN_DIR);
    environmentSkyUniforms.turbidity.value = currentLighting.skyTurbidity;
    environmentSkyUniforms.rayleigh.value = currentLighting.skyRayleigh;
    (environmentSkyUniforms.uNight as Uniform).value = 1;
    (environmentSkyUniforms.uNightZen as Uniform<THREE.Color>).value.copy(currentLighting.nightZenithColor);
    (environmentSkyUniforms.uNightHor as Uniform<THREE.Color>).value.copy(currentLighting.nightHorizonColor);
    (environmentSkyUniforms.uGlow as Uniform<THREE.Color>).value.copy(currentLighting.afterglowColor);
    bakeEnvironment();
  }
}

/** The sun disc reddens as it sets; the moon shows once the sun is down; both fade behind cloud. */
export function updateSunAndMoonDiscs(frame: FrameLight) {
  const { sunElevation, overcast } = frame;
  const sunRedness = 1 - smoothstep(sunElevation, 2, 16);
  const sunVisibility = smoothstep(sunElevation, -2.5, 0.5) * (1 - overcast);
  sunSprites.disc.color.lerpColors(SUN_DISC_COLOR, SUN_DISC_RED, sunRedness).multiplyScalar(sunVisibility);
  sunSprites.corona.color
    .lerpColors(SUN_CORONA_COLOR, SUN_CORONA_RED, sunRedness)
    .multiplyScalar(smoothstep(sunElevation, -4, 0.5) * (1 - overcast * 0.95));
  const moonVisibility = (1 - smoothstep(sunElevation, -8, 2)) * (1 - overcast * 0.85);
  moonSprites.disc.visible = moonSprites.halo.visible = moonVisibility > 0.01;
  (moonSprites.disc.material as THREE.SpriteMaterial).color.setRGB(1.15, 1.2, 1.35).multiplyScalar(moonVisibility);
  (moonSprites.halo.material as THREE.SpriteMaterial).color.setRGB(0.07, 0.09, 0.16).multiplyScalar(moonVisibility);
}
