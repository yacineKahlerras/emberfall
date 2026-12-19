// buildWeather: builds the rain, rainbow, wind-blown leaves and the atmosphere, then starts on a clear day.
import { buildAtmosphere } from '../atmosphere';
import { weather } from './state';
import { enterState } from './cycle';
import { forceWeather } from './force';
import { weatherSave, weatherLoad } from './save';
import { lightning } from './lightning';
import { findGroundMaterial } from './wet-ground';
import { buildRain } from './rain';
import { buildRainbow } from './rainbow';
import { buildWindblown } from './windblown';
import { randomBetween } from './helpers';

export function buildWeather() {
  findGroundMaterial();
  buildRain();
  buildRainbow();
  buildWindblown();
  buildAtmosphere();
  enterState('clear', 0.001);
  weather.dur = randomBetween(150, 300); // the first change comes a little sooner
  (window as unknown as Record<string, unknown>).__wx = { weather, forceWeather, lightning, weatherSave, weatherLoad };
}
