// forceWeather: the testing / debug switch that holds a weather state or triggers fog, a rainbow or a strike.
import * as THREE from 'three';
import { daylight, setTimeOfDay } from '../atmosphere';
import { weather, type WeatherState } from './state';
import { enterState, transitionTo } from './cycle';
import { fogMorning } from './fog-mornings';
import { rainbowTiming } from './rainbow-timing';
import { strike } from './lightning';
import { randomBetween } from './helpers';

/** Where the player was last frame (forced strikes land around them). */
export const lastPlayerPosition = new THREE.Vector3();

/**
 * Testing / debug:
 *   forceWeather('storm' | 'rain' | 'cloudy' | 'windy' | 'clearing' | 'clear', fade = 3)  hold a state
 *   forceWeather('fog')        a fog morning now (jumps the clock to dawn if it is not morning)
 *   forceWeather('rainbow')    a rainbow for 90 s (needs the sun 2-40 degrees up: try setTime(0.66))
 *   forceWeather('lightning')  one strike now (with a bolt)
 *   forceWeather(k, fade)      legacy: hold plain rain at k (0..1)
 *   forceWeather(null)         hand control back to the schedule
 */
export function forceWeather(kind: number | null | WeatherState | 'fog' | 'rainbow' | 'lightning', fade = 3) {
  if (kind === null) {
    weather.held = false;
    weather.dur = weather.t + randomBetween(20, 40);
    return;
  }
  if (kind === 'fog') {
    fogMorning.isForced = true;
    const clockTime = daylight.time;
    if (clockTime < 0.2 || clockTime > 0.31) setTimeOfDay(0.262);
    fogMorning.lastClockTime = daylight.time;
    weather.fog = Math.max(weather.fog, fade <= 0 ? 1 : 0);
    return;
  }
  if (kind === 'rainbow') {
    rainbowTiming.forcedSecondsLeft = 90;
    return;
  }
  if (kind === 'lightning') {
    strike(lastPlayerPosition, true, true);
    return;
  }
  weather.held = true;
  if (typeof kind === 'number') {
    enterState('rain', fade);
    transitionTo.rain = Math.min(1, Math.max(0, kind));
    transitionTo.cloud = transitionTo.rain > 0 ? 1 : 0;
    transitionTo.windy = 0.2 * transitionTo.rain;
    if (fade <= 0) weather.t = 1e-3;
    weather.state = transitionTo.rain > 0 ? 'rain' : 'clear';
    return;
  }
  enterState(kind, fade);
}
