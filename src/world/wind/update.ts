// The wind's per-frame step (direction, strength, gusts, cloud-shadow scroll) and its CPU gust sampler.
import { wind, windWeather, windUniforms } from './state';
import { cloudShadow } from './cloud-shadows';

// ---------- per-frame ----------
const CLOUD_DIM = 0.42; // how much of the sun's direct light a cloud core blocks
const CLOUD_SPEED = 3.2; // m/s
let windTime = 0;

/** Call once per frame. rain: 0..1 (weather.rain); indoors: no cloud shadows (the crypt). */
export function updateWind(dt: number, rain: number, indoors = false) {
  windTime += dt;
  // the direction wanders slowly around a westerly (matches the rain slant and chimney smoke)
  const angle = 0.52 + Math.sin(windTime * 0.013) * 0.35 + Math.sin(windTime * 0.031 + 1.7) * 0.15;
  wind.dir.set(Math.cos(angle), Math.sin(angle));
  // strength breathes over ~half a minute, and a shower brings a squall
  const breathe = 0.5 + 0.12 * Math.sin(windTime * 0.21) + 0.08 * Math.sin(windTime * 0.077 + 2.1);
  // windy days and storms: a stronger base and sharp gust bursts every few seconds
  const windyAmount = windWeather.windy,
    stormAmount = windWeather.storm;
  const burst =
    Math.max(0, Math.sin(windTime * 0.83 + Math.sin(windTime * 0.29) * 2.2)) ** 3 * 0.7 +
    Math.max(0, Math.sin(windTime * 2.1 + Math.sin(windTime * 0.53 + 1) * 1.5)) ** 4 * 0.3;
  wind.strength = Math.min(
    2,
    breathe * (1 + windyAmount * 0.35) +
      rain * 0.75 +
      windyAmount * (0.35 + 0.55 * burst) +
      stormAmount * (0.15 + 0.4 * burst),
  );
  wind.travel += dt * (8 + wind.strength * 6);
  wind.clock += dt * (0.8 + wind.strength * 0.7);
  const windVector = windUniforms.uWind.value;
  windVector.set(wind.dir.x, wind.dir.y, wind.strength, wind.travel);
  windUniforms.uWindT.value = wind.clock;
  // cloud shadows scroll downwind; under the overcast of a shower the whole sky is cloud, so they fade
  const cloudSpeed = CLOUD_SPEED * (1 + windWeather.windy * 2.2 + windWeather.storm * 1.2);
  cloudShadow.x -= wind.dir.x * cloudSpeed * dt;
  cloudShadow.y -= wind.dir.y * cloudSpeed * dt;
  cloudShadow.z = indoors || cloudShadow.w ? 0 : CLOUD_DIM * (1 - Math.min(1, rain * 1.5));
}

/** CPU mirror of windGust, for particles. */
export function gustAt(x: number, z: number) {
  const direction = wind.dir;
  const along = x * direction.x + z * direction.y - wind.travel,
    across = -x * direction.y + z * direction.x;
  let gust =
    Math.sin(along * 0.052 + Math.sin(across * 0.031) * 1.7 + Math.sin(across * 0.073 + 1.3) * 0.6) * 0.5 + 0.5;
  gust *= 0.55 + 0.45 * Math.sin(across * 0.017 + along * 0.009 + 2);
  return gust * gust * gust;
}
