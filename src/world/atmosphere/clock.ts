/**
 * The time of day: the solar clock, its uneven pace through the day, where the sun stands, and saving it.
 * `time` is solar time (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset).
 */
import * as THREE from 'three';
import { game } from '../../game/state';

const NOON_SUN_ELEVATION = 52; // degrees at noon
const SUNRISE_AZIMUTH = 88.19; // sunrise azimuth, so that golden hour lands on the original 292 degrees
/** Solar time where the sun stands at 21 degrees in the afternoon: the signature golden hour. */
export const GOLDEN_HOUR = 0.25 + (Math.PI - Math.asin(21 / NOON_SUN_ELEVATION)) / (Math.PI * 2);
// [start, end, real seconds]: the whole day is ~22 minutes
const CLOCK_PACE: [number, number, number][] = [
  [0.0, 0.22, 100], // late night
  [0.22, 0.32, 120], // dawn
  [0.32, 0.6, 180], // morning and midday
  [0.6, 0.72, 480], // afternoon into golden hour
  [0.72, 0.76, 180], // sunset
  [0.76, 0.8, 180], // blue hour
  [0.8, 1.0, 80], // early night
];
export const daylight = {
  time: GOLDEN_HOUR,
  /** Multiplier on the clock (debug). 0 freezes it. */
  speed: 1,
  /** Sun elevation in degrees (read only). */
  elevation: 21,
  /** 0 by day, 1 at full night (read only). */
  night: 0,
  /** Daylight level, 1 at golden hour, ~0.06 at night (read only: for effects that need dimming). */
  light: 1,
  /** Region mood weights, smoothed (read only). */
  haunt: 0,
  pines: 0,
};
export const timeOfDay = () => daylight.time;
/** Jump to a time of day (0..1, solar: 0.25 sunrise, 0.75 sunset). */
export function setTimeOfDay(solarTime: number) {
  daylight.time = ((solarTime % 1) + 1) % 1;
  skyLightBake.sunElevation = -999; // re-bake the sky light now
}
export const atmosphereSave = () => +daylight.time.toFixed(4);
export function atmosphereLoad(saved: unknown) {
  if (typeof saved === 'number' && isFinite(saved)) setTimeOfDay(saved);
}

export function clockRateAt(solarTime: number) {
  for (const [start, end, seconds] of CLOCK_PACE)
    if (solarTime >= start && solarTime < end) return (end - start) / seconds;
  return 0.001;
}
export function sunAnglesAt(solarTime: number) {
  const elevation = NOON_SUN_ELEVATION * Math.sin((solarTime - 0.25) * Math.PI * 2);
  const azimuth = SUNRISE_AZIMUTH - (solarTime - 0.25) * 360;
  return [elevation, azimuth];
}
const degToRad = THREE.MathUtils.degToRad;
export function directionFromAngles(out: THREE.Vector3, elevation: number, azimuth: number) {
  return out.setFromSphericalCoords(1, degToRad(90 - elevation), degToRad(azimuth));
}

/** internal: the sun elevation the sky light was last baked at (read and written by sky.ts). */
export const skyLightBake = { sunElevation: 21 };

/** Run the clock (it stands still on the title screen and in menus). */
export function advanceClock(dt: number) {
  if (game.mode !== 'start' && game.mode !== 'menu')
    daylight.time = (daylight.time + dt * clockRateAt(daylight.time) * daylight.speed) % 1;
}
