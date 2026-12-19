// The weather state machine: entering a state, picking the next one, and easing cloud, rain, storm and
// wind from where they were towards the new state's targets.
import { weather, type WeatherState } from './state';
import { STATE_DURATION, TRANSITION_DURATION, NEXT_STATE_CHANCES } from './schedule';
import { randomBetween } from './helpers';
import { smoothstep } from '../../core/math';

// ---------- the schedule ----------
interface WeatherTarget {
  cloud: number;
  rain: number;
  storm: number;
  windy: number;
}
function targetOf(state: WeatherState, out: WeatherTarget) {
  switch (state) {
    case 'clear':
      return Object.assign(out, { cloud: 0, rain: 0, storm: 0, windy: 0 });
    case 'cloudy':
      return Object.assign(out, { cloud: randomBetween(0.7, 1), rain: 0, storm: 0, windy: 0.15 });
    case 'rain':
      return Object.assign(out, { cloud: 1, rain: randomBetween(0.55, 0.85), storm: 0, windy: 0.2 });
    case 'storm':
      return Object.assign(out, { cloud: 1, rain: 1, storm: 1, windy: 0.45 });
    case 'clearing':
      return Object.assign(out, { cloud: 0.35, rain: 0, storm: 0, windy: 0.1 });
    case 'windy':
      return Object.assign(out, {
        cloud: randomBetween(0.1, 0.45),
        rain: 0,
        storm: 0,
        windy: randomBetween(0.8, 1),
      });
  }
}
/** The values at the start of the current transition, and the ones it eases towards. */
export const transitionFrom: WeatherTarget = { cloud: 0, rain: 0, storm: 0, windy: 0 };
export const transitionTo: WeatherTarget = { cloud: 0, rain: 0, storm: 0, windy: 0 };
/** Cycle bookkeeping shared with the fog and rainbow steps. */
export const cycle = {
  /** seconds the change into the current state takes */
  transitionSeconds: 60,
  /** a rainbow may show in this clearing (it followed rain or a storm) */
  isRainbowArmed: false,
  /** seconds since it last rained */
  secondsSinceRain: 1e9,
};

export function enterState(state: WeatherState, fade = randomBetween(...TRANSITION_DURATION[state])) {
  const previousState = weather.state;
  transitionFrom.cloud = weather.cloud;
  transitionFrom.rain = weather.rain;
  transitionFrom.storm = weather.storm;
  transitionFrom.windy = weather.windy;
  targetOf(state, transitionTo);
  weather.state = state;
  weather.t = 0;
  weather.dur = randomBetween(...STATE_DURATION[state]);
  cycle.transitionSeconds = Math.max(0.001, fade);
  if (state === 'clearing' && (previousState === 'rain' || previousState === 'storm'))
    cycle.isRainbowArmed = Math.random() < 0.8;
  if (state !== 'clearing' && state !== 'clear') cycle.isRainbowArmed = false;
}
function pickNextState(state: WeatherState): WeatherState {
  let roll = Math.random();
  for (const [nextState, chance] of NEXT_STATE_CHANCES[state]) {
    if ((roll -= chance) <= 0) return nextState;
  }
  return NEXT_STATE_CHANCES[state][0][0];
}

export function stepCycle(dt: number) {
  weather.t += dt;
  if (!weather.held && weather.t >= weather.dur) enterState(pickNextState(weather.state));
  const blend = smoothstep(0, 1, weather.t / cycle.transitionSeconds);
  weather.cloud = transitionFrom.cloud + (transitionTo.cloud - transitionFrom.cloud) * blend;
  weather.storm = transitionFrom.storm + (transitionTo.storm - transitionFrom.storm) * blend;
  weather.windy = transitionFrom.windy + (transitionTo.windy - transitionFrom.windy) * blend;
  let rainTarget = transitionTo.rain;
  // a shower breathes a little: heavier and lighter spells
  if (weather.state === 'rain')
    rainTarget *= 0.88 + 0.12 * Math.sin(weather.t * 0.21) * Math.sin(weather.t * 0.067 + 1);
  weather.rain = transitionFrom.rain + (rainTarget - transitionFrom.rain) * blend;
  if (weather.rain > 0.1) cycle.secondsSinceRain = 0;
  else cycle.secondsSinceRain += dt;
  // the ground dries slowly after the rain stops
  weather.wet = Math.max(weather.rain, weather.wet - dt / 150);
}
