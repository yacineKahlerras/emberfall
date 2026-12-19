// updateWeather: the per-frame step. Advances the schedule, fog, rainbow and storm, then feeds the result
// to the ambience, the wind, the atmosphere, the wet ground and the rain streaks.
import * as THREE from 'three';
import { updateAtmosphere, atmosphereWeatherInput } from '../atmosphere';
import { ambience, sfx } from '../../core/audio';
import { inCrypt } from '../layout';
import { game } from '../../game/state';
import { windWeather } from '../wind';
import { weather } from './state';
import { stepCycle } from './cycle';
import { stepFog } from './fog-mornings';
import { stepRainbow } from './rainbow-timing';
import { stepStorm } from './storm';
import { lastPlayerPosition } from './force';
import { lightning } from './lightning';
import { updateRainbow } from './rainbow';
import { updateWindblown } from './windblown';
import { setGroundWetness } from './wet-ground';
import { rainStreaks, updateRainStreaks } from './rain';

// ---------- the look ----------
// Sun, sky, fog, ambient, grade and shafts are composed in atmosphere.ts (time of day -> region mood -> weather);
// the weather feeds it, wets the ground, and draws the rain, lightning, rainbow and wind-blown leaves itself.

/** Per frame, after updateCrypt (the crypt owns the lighting while the player is inside it). */
export function updateWeather(dt: number, cameraPos: THREE.Vector3, playerPos: THREE.Vector3) {
  if (!rainStreaks.mesh) return;
  lastPlayerPosition.copy(playerPos);
  if (game.mode !== 'start') stepCycle(dt);
  stepFog(dt);
  stepRainbow(dt);
  const indoors = inCrypt(playerPos.x, playerPos.z);
  stepStorm(dt, playerPos, indoors);
  const rain = weather.rain;
  // with a synced thunder hook in the audio, keep the ambience's own random thunder (rain > 0.85) quiet
  const isThunderSynced = typeof (sfx as unknown as Record<string, unknown>).thunder === 'function';
  ambience.rain = isThunderSynced ? Math.min(rain, 0.84) : rain;
  ambience.rainMuffled = indoors;
  windWeather.windy = weather.windy;
  windWeather.storm = weather.storm;
  atmosphereWeatherInput.cloud = weather.cloud;
  atmosphereWeatherInput.storm = weather.storm;
  atmosphereWeatherInput.windy = weather.windy;
  atmosphereWeatherInput.fog = weather.fog;
  atmosphereWeatherInput.flash = lightning.flash;
  updateAtmosphere(dt, playerPos, rain, indoors);
  updateRainbow(indoors ? 0 : weather.rainbow, cameraPos);
  updateWindblown(dt, Math.max(weather.windy * 1.1 - 0.1, weather.storm * 0.5), cameraPos, indoors);
  if (indoors) {
    rainStreaks.mesh.visible = false;
    return;
  }
  setGroundWetness(weather.wet);
  updateRainStreaks(dt, cameraPos, rain, weather.storm);
}
