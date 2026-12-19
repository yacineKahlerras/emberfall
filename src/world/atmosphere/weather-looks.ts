/** How rain, thunderstorms, lightning and morning mist pull the light away from the clear-sky look. */
import * as THREE from 'three';
import { linearColor, luminance } from './color-utils';

export const STORM_LOOK = {
  sunScale: 0.3,
  hemiScale: 0.5,
  environmentScale: 0.45,
  skyScale: 0.42,
  fogScale: 0.5,
  exposureScale: 0.88,
  fogNearScale: 0.7,
  fogFarScale: 0.72,
  saturationScale: 0.9,
  gradeTint: new THREE.Color(0.95, 0.98, 1.04),
};
export const LIGHTNING_COLOR = new THREE.Color(0.82, 0.88, 1.0);
export const MIST_LIFT_TINT = new THREE.Color(1.0, 0.97, 0.92);

/**
 * Rain doesn't swap in a fixed grey: it pulls the current palette toward an overcast version of itself
 * (mostly desaturated, a touch cooler, a little darker), so a golden-hour shower stays faintly amber,
 * a dusk one blue-violet and a noon one silver.
 */
export const RAIN_LOOK = {
  sunScale: 0.3,
  hemiScale: 1.05,
  environmentScale: 0.75,
  fogNearScale: 0.45,
  fogFarScale: 0.6,
  skyTurbidity: 10,
  cloudCoverage: 0.85,
  density: 0.85,
  skyGainScale: 0.7,
  shaftScale: 0.1,
  saturationScale: 0.82,
  /** how much of each colour's own hue survives the overcast */
  keepSun: 0.55,
  keepHemi: 0.45,
  keepGround: 0.5,
  keepFog: 0.5,
  keepSky: 0.6,
  /** brightness of the overcast versions, relative to the clear-sky colour */
  litSun: 1.0,
  litHemi: 0.95,
  litGround: 0.85,
  litFog: 0.5,
  litSky: 0.72,
  coolTint: linearColor(0.97, 0.99, 1.04),
  gradeTint: linearColor(0.97, 0.99, 1.03),
};
export const RAIN_SKY_LUMINANCE = luminance(linearColor(0.5, 0.53, 0.58));
/** An overcast version of a colour: mostly grey at the same luminance, slightly cool, scaled by `lit`. */
export function overcastOf(out: THREE.Color, color: THREE.Color, keep: number, lit: number) {
  const luminanceBefore = luminance(color);
  out.setRGB(luminanceBefore, luminanceBefore, luminanceBefore).lerp(color, keep).multiply(RAIN_LOOK.coolTint);
  const luminanceAfter = luminance(out);
  return luminanceAfter > 1e-6 ? out.multiplyScalar((luminanceBefore * lit) / luminanceAfter) : out;
}
