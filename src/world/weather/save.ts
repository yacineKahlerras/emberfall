// Saving and loading the weather: a compact snapshot in the save file. The short keys are the save format.
import { weather, type WeatherState } from './state';
import { STATE_DURATION } from './schedule';
import { enterState, transitionFrom, transitionTo } from './cycle';
import { fogMorning } from './fog-mornings';

/** Save: a compact snapshot (state, time in it, current values, fog morning). */
export function weatherSave() {
  const round3 = (x: number) => +x.toFixed(3);
  return {
    s: weather.state,
    t: Math.round(weather.t),
    d: Math.round(weather.dur),
    c: round3(weather.cloud),
    r: round3(weather.rain),
    st: round3(weather.storm),
    w: round3(weather.windy),
    f: fogMorning.isFogDay ? 1 : 0,
  };
}
export function weatherLoad(saved: unknown) {
  if (!saved || typeof saved !== 'object') return;
  const fields = saved as Record<string, unknown>;
  const readNumber = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === 'number' && isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  const state = fields.s as WeatherState;
  if (!(state in STATE_DURATION)) return;
  weather.cloud = readNumber(fields.c, 0, 1, 0);
  weather.rain = readNumber(fields.r, 0, 1, 0);
  weather.storm = readNumber(fields.st, 0, 1, 0);
  weather.windy = readNumber(fields.w, 0, 1, 0);
  weather.wet = weather.rain;
  enterState(state);
  // already settled into the saved state: no fade back in
  transitionFrom.cloud = transitionTo.cloud = weather.cloud;
  transitionFrom.rain = transitionTo.rain = weather.rain;
  transitionFrom.storm = transitionTo.storm = weather.storm;
  transitionFrom.windy = transitionTo.windy = weather.windy;
  weather.t = readNumber(fields.t, 0, 1e4, 0);
  weather.dur = readNumber(fields.d, 10, 1e4, weather.dur);
  fogMorning.isFogDay = fields.f === 1;
  weather.held = false;
}
