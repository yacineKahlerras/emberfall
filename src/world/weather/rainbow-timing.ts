// When a rainbow shows: after a shower with the sun low, or when forced for testing.
import * as THREE from 'three';
import { daylight } from '../atmosphere';
import { weather } from './state';
import { cycle } from './cycle';

export const rainbowTiming = {
  /** seconds left of a forced rainbow (forceWeather('rainbow')) */
  forcedSecondsLeft: 0,
};

/** Rainbow: after a shower, with the sun low (2-40 degrees), while the last rain is still falling or just past. */
export function stepRainbow(dt: number) {
  const sunElevation = daylight.elevation;
  const sunOk =
    THREE.MathUtils.smoothstep(sunElevation, 1.5, 5) * (1 - THREE.MathUtils.smoothstep(sunElevation, 34, 41));
  const isRainbowWindow = weather.state === 'clearing' || (weather.state === 'clear' && weather.t < 40);
  const target =
    cycle.isRainbowArmed && isRainbowWindow
      ? sunOk * (1 - THREE.MathUtils.smoothstep(weather.rain, 0.25, 0.5)) * (1 - weather.cloud * 0.6)
      : 0;
  const forced = rainbowTiming.forcedSecondsLeft > 0 ? sunOk : 0;
  if (rainbowTiming.forcedSecondsLeft > 0) rainbowTiming.forcedSecondsLeft -= dt;
  weather.rainbow += (Math.max(target, forced) - weather.rainbow) * (1 - Math.exp(-dt / 5));
  if (weather.rainbow < 1e-4) weather.rainbow = 0;
}
