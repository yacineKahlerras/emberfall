// Fog mornings: some days start with ground fog that pools at dawn and burns off by mid-morning.
import * as THREE from 'three';
import { daylight } from '../atmosphere';
import { weather } from './state';
import { cycle } from './cycle';

export const fogMorning = {
  /** today is a fog morning (rolled before dawn) */
  isFogDay: false,
  /** forceWeather('fog') asked for one */
  isForced: false,
  /** the clock last frame, to notice it passing pre-dawn */
  lastClockTime: daylight.time,
};

/** Fog mornings: decided once a day before dawn, shaped by the hour, thinned by wind and rain. */
export function stepFog(dt: number) {
  const clockTime = daylight.time;
  // roll for the coming morning when the clock passes 0.14 (pre-dawn)
  if (fogMorning.lastClockTime < 0.14 && clockTime >= 0.14) {
    fogMorning.isFogDay =
      !fogMorning.isForced &&
      weather.rain < 0.1 &&
      weather.windy < 0.5 &&
      Math.random() < (cycle.secondsSinceRain < 900 ? 0.65 : 0.3);
  }
  if (clockTime > 0.45) {
    fogMorning.isFogDay = false;
    fogMorning.isForced = false;
  }
  fogMorning.lastClockTime = clockTime;
  // the morning's shape: thickens before sunrise, holds through dawn, burns off as the sun climbs
  const shape =
    THREE.MathUtils.smoothstep(clockTime, 0.16, 0.23) * (1 - THREE.MathUtils.smoothstep(clockTime, 0.3, 0.37));
  const target =
    (fogMorning.isFogDay || fogMorning.isForced ? 1 : 0) * shape * (1 - weather.windy) * (1 - weather.rain * 0.7);
  weather.fog += (target - weather.fog) * (1 - Math.exp(-dt / 6));
  if (weather.fog < 1e-4) weather.fog = 0;
}
