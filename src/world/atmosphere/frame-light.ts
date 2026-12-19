/**
 * The first step of every atmosphere frame: run the clock, sample the time-of-day look, ease the region moods
 * and read the weather, giving the amounts every later lighting step blends with.
 */
import * as THREE from 'three';
import { daylight, advanceClock, sunAnglesAt } from './clock';
import { currentLighting, sampleLightingAt } from './time-of-day';
import { hauntedMoodAt, pinesMoodAt } from './region-mood';
import { atmosphereWeatherInput } from './weather-input';
import { GOLDEN_FOG_LUMINANCE } from './palettes';
import { luminance } from './color-utils';

const smoothstep = THREE.MathUtils.smoothstep;

/** What this frame's light is made of: the sun's place, the moods and the weather amounts (0..1 unless noted). */
export interface FrameLight {
  /** Sun elevation and azimuth, in degrees. */
  sunElevation: number;
  sunAzimuth: number;
  /** 0 by day, 1 at full night. */
  night: number;
  /** Smoothed region mood weights. */
  haunt: number;
  pines: number;
  storm: number;
  /** Lightning flash, 0..~1.2. */
  flash: number;
  /** Morning ground fog. */
  mistAmount: number;
  /** How far the sky has closed in for rain or a cloudy spell. */
  cloudCover: number;
  /** Daylight level, 1 at golden hour, down to 0.06 at night. */
  brightness: number;
  /** Cloud cover of the sky dome, the haunted mood's gloom included. */
  overcast: number;
  /** The moon is the key light once the sun is well down. */
  useMoon: boolean;
}

export function computeFrameLight(dt: number, playerPos: THREE.Vector3, rain: number): FrameLight {
  advanceClock(dt);
  const [sunElevation, sunAzimuth] = sunAnglesAt(daylight.time);
  daylight.elevation = sunElevation;
  sampleLightingAt(sunElevation);
  const night = 1 - smoothstep(sunElevation, -9, -1.5);
  daylight.night = night;

  // mood weights ease toward the target so teleports and galloping never pop
  const moodEase = 1 - Math.exp(-dt * 0.9);
  daylight.haunt += (hauntedMoodAt(playerPos.x, playerPos.z) - daylight.haunt) * moodEase;
  daylight.pines += (pinesMoodAt(playerPos.x, playerPos.z) - daylight.pines) * moodEase;
  const haunt = daylight.haunt,
    pines = daylight.pines;
  const weatherInput = atmosphereWeatherInput;
  const storm = weatherInput.storm,
    flash = weatherInput.flash,
    mistAmount = weatherInput.fog;
  // the sky closes in before the rain gets heavy; a cloudy spell is about half the overcast
  const cloudCover = 1 - (1 - rain) * (1 - rain) * (1 - 0.5 * weatherInput.cloud);
  const brightness = THREE.MathUtils.clamp(luminance(currentLighting.fogColor) / GOLDEN_FOG_LUMINANCE, 0.06, 1);
  daylight.light = brightness;
  const overcast = 1 - (1 - 0.6 * haunt) * (1 - cloudCover);
  const useMoon = sunElevation < -1.5;
  return {
    sunElevation,
    sunAzimuth,
    night,
    haunt,
    pines,
    storm,
    flash,
    mistAmount,
    cloudCover,
    brightness,
    overcast,
    useMoon,
  };
}
