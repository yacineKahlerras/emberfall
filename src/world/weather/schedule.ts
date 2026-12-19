// The weather schedule as data: how long each state lasts, how long the change into it takes,
// and the chances of what comes next.
import type { WeatherState } from './state';

/** how long each state lasts, in seconds [min, max] */
export const STATE_DURATION: Record<WeatherState, [number, number]> = {
  clear: [180, 390],
  cloudy: [90, 180],
  rain: [70, 150],
  storm: [70, 130],
  clearing: [50, 80],
  windy: [150, 270],
};
/** how long the change into each state takes */
export const TRANSITION_DURATION: Record<WeatherState, [number, number]> = {
  clear: [45, 90],
  cloudy: [40, 80],
  rain: [30, 50],
  storm: [30, 45],
  clearing: [40, 70],
  windy: [30, 60],
};
/** what each state can turn into, and the chance of each */
export const NEXT_STATE_CHANCES: Record<WeatherState, [WeatherState, number][]> = {
  clear: [
    ['cloudy', 0.4],
    ['windy', 0.28],
    ['clear', 0.32],
  ],
  cloudy: [
    ['rain', 0.5],
    ['clear', 0.3],
    ['windy', 0.2],
  ],
  rain: [
    ['storm', 0.35],
    ['clearing', 0.65],
  ],
  storm: [
    ['rain', 0.3],
    ['clearing', 0.7],
  ],
  clearing: [
    ['clear', 0.8],
    ['windy', 0.2],
  ],
  windy: [
    ['clear', 0.55],
    ['cloudy', 0.45],
  ],
};
