/**
 * The weather: a gentle state machine, so no two days look alike.
 *
 *   clear (3-6.5 min) -> cloudy | windy | clear
 *   cloudy (1.5-3 min) -> rain | clear | windy
 *   rain (1.2-2.5 min) -> storm | clearing
 *   storm (1.2-2.2 min) -> rain | clearing
 *   clearing (50-80 s, often a rainbow when the sun is low) -> clear | windy
 *   windy (2.5-4.5 min) -> clear | cloudy
 *
 * Each state has targets for cloud cover, rain, storm and wind; entering a state eases every value from
 * where it is to its target over 30-90 s. Independently, some mornings (more likely after rain, never in
 * wind or rain) start with ground fog that pools in the low ground at dawn and burns off by mid-morning.
 *
 * Everything is composed with the time of day and region mood in atmosphere.ts (rain = 0, cloud = 0 is
 * exactly the clear look). Inside the crypt nothing outdoors is written: crypt.ts owns the lighting there.
 *
 * Files: state (the live values), schedule (the tables), cycle (the state machine), fog-mornings,
 * rainbow-timing, storm (when lightning strikes), lightning + lightning-bolt + lightning-strokes, rain +
 * rain-shader (the streaks), rainbow (the bow itself), windblown (leaves in the wind), wet-ground, force
 * (forceWeather), save, build and update.
 */
import '../groundfog'; // patches three's fog chunks (must load before the first material compiles)

export { weather } from './state';
export { forceWeather } from './force';
export { weatherSave, weatherLoad } from './save';
export { buildWeather } from './build';
export { updateWeather } from './update';
