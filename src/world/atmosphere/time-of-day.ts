/** Blends the lighting keys into `currentLighting`: the clear-sky look at the current sun elevation. */
import * as THREE from 'three';
import { LIGHTING_KEYS, type LightingKey } from './lighting-keys';

/** The clear-sky look right now, refreshed by sampleLightingAt() every frame. */
export const currentLighting: LightingKey = {
  ...LIGHTING_KEYS.find((key) => key.elevation === 21)!,
  sunColor: new THREE.Color(),
  hemiSkyColor: new THREE.Color(),
  hemiGroundColor: new THREE.Color(),
  fogColor: new THREE.Color(),
  nightZenithColor: new THREE.Color(),
  nightHorizonColor: new THREE.Color(),
  afterglowColor: new THREE.Color(),
  gradeTint: new THREE.Color(),
};
const NUMERIC_FIELDS = [
  'sunIntensity',
  'hemiIntensity',
  'environmentIntensity',
  'fogNear',
  'fogFar',
  'skyTurbidity',
  'skyRayleigh',
  'skyGain',
  'saturation',
  'shaftStrength',
  'bloomStrength',
  'bloomThreshold',
  'glowBoost',
  'exposure',
  'rangesHaze',
] as const;
const COLOR_FIELDS = [
  'sunColor',
  'hemiSkyColor',
  'hemiGroundColor',
  'fogColor',
  'nightZenithColor',
  'nightHorizonColor',
  'afterglowColor',
  'gradeTint',
] as const;
export function sampleLightingAt(elevation: number) {
  let i = 0;
  while (i < LIGHTING_KEYS.length - 2 && elevation > LIGHTING_KEYS[i + 1].elevation) i++;
  const below = LIGHTING_KEYS[i],
    above = LIGHTING_KEYS[i + 1];
  const blend = THREE.MathUtils.clamp((elevation - below.elevation) / (above.elevation - below.elevation), 0, 1);
  for (const field of NUMERIC_FIELDS) currentLighting[field] = below[field] + (above[field] - below[field]) * blend;
  for (const field of COLOR_FIELDS) currentLighting[field].lerpColors(below[field], above[field], blend);
}
