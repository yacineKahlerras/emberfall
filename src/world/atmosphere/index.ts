/**
 * The one place that decides the light. Every frame the target look is composed as
 *   time of day  ->  region mood (haunted fen, dark pines)  ->  rain
 * and written once to the sun, sky, fog, ambient light, environment, grade, bloom, shafts and the
 * horizon. weather.ts feeds the rain amount in (and the rest of the weather through `atmosWeather`:
 * cloud cover, storm darkness, lightning flashes, morning ground fog, windy days); crypt.ts takes over while the player is underground
 * (we write nothing there, and the next frame outside re-applies everything).
 *
 * Time of day: `time` is solar time (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset). The clock runs at
 * different speeds through the day so most of the ~22 minute cycle is spent in the warm afternoon, sunset
 * and blue hour; the night (moonlit, cool, readable) and the morning go by quickly. A new game starts at
 * golden hour (sun at 21 degrees in the west), which is exactly the original look.
 */

export { atmosphereWeatherInput as atmosWeather } from './weather-input';
export { GOLDEN_HOUR, daylight, timeOfDay, setTimeOfDay, atmosphereSave, atmosphereLoad } from './clock';
export { buildAtmosphere } from './build';
export { updateAtmosphere } from './update';
