/** The distance fog (thick in the fen, cool under the pines, grey in the rain) and the ground fog of misty mornings. */
import * as THREE from 'three';
import { scene, sun, hemisphereLight } from '../../core/engine';
import { groundFogUniforms } from '../groundfog';
import { currentLighting } from './time-of-day';
import { atmosphereWeatherInput } from './weather-input';
import { STORM_LOOK, LIGHTNING_COLOR, MIST_LIFT_TINT, RAIN_LOOK, overcastOf } from './weather-looks';
import { HAUNTED_MOOD, PINES_MOOD } from './palettes';
import { luminance } from './color-utils';
import type { FrameLight } from './frame-light';

const tempColorA = new THREE.Color(),
  tempColorB = new THREE.Color(),
  tempColorC = new THREE.Color();

/** Fog: low, thick and grey-green in the fen; cooler under the pines; grey in the rain. Returns the scene fog. */
export function updateFog(frame: FrameLight) {
  const { haunt, pines, storm, flash, mistAmount, cloudCover, brightness } = frame;
  const weatherInput = atmosphereWeatherInput;
  const fog = scene.fog as THREE.Fog;
  const fogLuminance = luminance(currentLighting.fogColor);
  fog.color
    .copy(currentLighting.fogColor)
    .lerp(
      tempColorA.copy(HAUNTED_MOOD.fogColor).multiplyScalar((fogLuminance * 0.85) / luminance(HAUNTED_MOOD.fogColor)),
      0.85 * haunt,
    )
    .lerp(
      tempColorB.copy(PINES_MOOD.fogColor).multiplyScalar(fogLuminance / luminance(PINES_MOOD.fogColor)),
      0.45 * pines,
    );
  fog.color.lerp(overcastOf(tempColorA, fog.color, RAIN_LOOK.keepFog, RAIN_LOOK.litFog), cloudCover);
  fog.color.multiplyScalar(1 - storm * (1 - STORM_LOOK.fogScale));
  // morning mist: the air goes milky and soft, a little brighter than the plain haze
  if (mistAmount > 0.001)
    fog.color.lerp(tempColorA.copy(fog.color).multiply(MIST_LIFT_TINT).multiplyScalar(1.25), mistAmount * 0.6);
  if (flash > 0.001)
    fog.color.add(tempColorC.copy(LIGHTNING_COLOR).multiplyScalar(flash * 0.2 * Math.max(brightness, 0.3)));
  let fogNear = THREE.MathUtils.lerp(currentLighting.fogNear, 14, haunt),
    fogFar = THREE.MathUtils.lerp(currentLighting.fogFar, 170, haunt);
  fogNear = THREE.MathUtils.lerp(fogNear, 50, pines * 0.6);
  fogFar = THREE.MathUtils.lerp(fogFar, 290, pines * 0.6);
  // windy days are crisp and clear; storms close in; mist shortens the view
  fogNear *= (1 + 0.12 * weatherInput.windy) * (1 - storm * (1 - STORM_LOOK.fogNearScale)) * (1 - 0.4 * mistAmount);
  fogFar *= (1 + 0.1 * weatherInput.windy) * (1 - storm * (1 - STORM_LOOK.fogFarScale)) * (1 - 0.15 * mistAmount);
  fog.near = fogNear * (1 - cloudCover * (1 - RAIN_LOOK.fogNearScale));
  fog.far = fogFar * (1 - cloudCover * (1 - RAIN_LOOK.fogFarScale));
  return fog;
}

/** Ground fog pooling in the low ground: lit by the low sun, tinted by the sky. */
export function updateGroundFog(frame: FrameLight, fog: THREE.Fog, dt: number) {
  const { mistAmount } = frame;
  const groundFog = groundFogUniforms;
  groundFog.fog.x = mistAmount > 0.001 ? mistAmount * 0.03 : 0;
  groundFog.fog.y = -0.6;
  groundFog.fog.z = 1 / 3.4;
  groundFog.fog.w = 0.93 * Math.min(1, mistAmount * 1.5);
  tempColorA
    .copy(fog.color)
    .multiplyScalar(0.55)
    .add(tempColorC.copy(hemisphereLight.color).multiplyScalar(hemisphereLight.intensity * 0.22))
    .add(tempColorC.copy(sun.color).multiplyScalar(sun.intensity * 0.09));
  const mistLuminance = luminance(tempColorA);
  tempColorA.lerp(tempColorC.setRGB(mistLuminance, mistLuminance, mistLuminance), 0.3); // mist is paler than the coloured haze
  groundFog.col.r = tempColorA.r;
  groundFog.col.g = tempColorA.g;
  groundFog.col.b = tempColorA.b;
  groundFog.noise.x += dt * 0.006;
  groundFog.noise.y += dt * 0.0035;
}
