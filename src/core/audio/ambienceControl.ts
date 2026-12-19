// The ambience controls the game uses: rain, being underground or indoors, and the per-frame update.
import type { Biome } from './ambience';
import { currentEngine } from './engine';
import { audioState } from './state';
import { windWeather } from '../../world/wind';
import { updateCampfire } from './campfire';

// ---------- ambience ----------
export const ambience = {
  /** Rain intensity 0..1, set by the weather each frame. */
  rain: 0,
  /** True while the player is underground: rain and thunder are heard dull and far. */
  rainMuffled: false,
  /** 0..1 how far inside a house the player is (outdoors gets muffled, the room gets dry). */
  indoors: 0,
  update(dt: number, biome: Biome, altitude: number) {
    if (
      !currentEngine ||
      !audioState.ambience ||
      !Number.isFinite(dt) ||
      !Number.isFinite(altitude) ||
      !Number.isFinite(this.rain) ||
      !Number.isFinite(this.indoors)
    )
      return;
    // the wind bed follows the weather (world/wind.ts, written by weather.ts each frame)
    const windy = Number.isFinite(windWeather.windy) ? windWeather.windy : 0,
      storm = Number.isFinite(windWeather.storm) ? windWeather.storm : 0;
    audioState.ambience.update(dt, biome, altitude, this.rain, this.rainMuffled, this.indoors, windy, storm);
    updateCampfire(this.indoors);
  },
};
