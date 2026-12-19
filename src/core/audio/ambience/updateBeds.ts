// Sets the bed levels each frame from the place, weather, altitude and how far indoors the listener is,
// schedules distant thunder in heavy rain, and switches the reverb between crypt, room and open air.
import type { Ambience } from './ambience';
import type { Biome, AmbiencePlace } from './types';
import { now, listener } from '../engine';
import { inCrypt, LAKE, HAMLET, CITY } from '../../../world/layout';
import { playDistantThunder } from './placeSounds';

/** windy, storm 0..1: the weather (a windy day, a thunderstorm) raising the wind bed and its gusts. */
export function updateBeds(
  ambience: Ambience,
  dt: number,
  biome: Biome,
  altitude: number,
  rain: number,
  muffled: boolean,
  indoors: number,
  windy = 0,
  storm = 0,
) {
  const time = now();
  const crypt = listener.set ? inCrypt(listener.x, listener.z) : muffled && biome === 'haunt';
  const lake = listener.set && Math.hypot(listener.x - LAKE.x, listener.z - LAKE.z) < LAKE.r + 14;
  const place: AmbiencePlace = crypt ? 'crypt' : lake && biome === 'field' ? 'lake' : biome;
  const hamlet = listener.set && Math.hypot(listener.x - HAMLET.x, listener.z - HAMLET.z) < HAMLET.r + 10;
  const cityDistance = listener.set ? Math.hypot(listener.x - CITY.x, listener.z - CITY.z) : 0;
  const slowTick = Math.floor((ambience.windTime + dt) * 5) !== Math.floor(ambience.windTime * 5);
  ambience.windTime += dt;
  const windTime = ambience.windTime;
  if (!slowTick && ambience.hasStarted) return ambience.scheduleIncidentals(time, place, hamlet, rain, indoors);
  ambience.hasStarted = true;
  const gust =
    0.55 + 0.45 * Math.sin(windTime * 0.23) * Math.sin(windTime * 0.071 + 1.3) + 0.12 * Math.sin(windTime * 0.9);
  const open = { town: 0.45, field: 1, forest: 0.6, marsh: 0.8, haunt: 0.9, heath: 1.4, crypt: 0, lake: 1 }[place];
  const high = 1 + Math.min(Math.max(altitude, 0), 30) / 20;
  const inside = Math.max(0, Math.min(1, indoors));
  const outdoors = 1 - inside * 0.75;
  // continuous beds
  const windBoost = 1 + 1.5 * windy + 0.8 * storm,
    rough = Math.min(1, windy + storm * 0.7);
  ambience.setBedLevel('wind', (0.05 + 0.12 * gust) * open * high * outdoors * windBoost, 0.8);
  ambience.layers.wind.filter!.frequency.setTargetAtTime(280 + gust * 420 + rough * 220 * gust, time, 0.8);
  const leaves =
    place === 'forest'
      ? 0.05 + 0.07 * gust
      : place === 'field' || place === 'heath' || place === 'lake'
        ? 0.012 + 0.03 * gust
        : place === 'town'
          ? 0.008
          : 0.01 * gust;
  ambience.setBedLevel(
    'windHi',
    (leaves + (place === 'crypt' ? 0 : (0.025 * windy + 0.03 * storm) * gust * Math.min(1.4, open + 0.4))) * outdoors,
    0.6,
  );
  ambience.setBedLevel(
    'rumble',
    (place === 'crypt' ? 0.16 : place === 'heath' ? 0.18 * gust : place === 'haunt' ? 0.12 : 0.03) *
      (place === 'crypt' ? 1 : outdoors),
  );
  ambience.setBedLevel(
    'murmur',
    place === 'town' ? (hamlet ? 0.08 : 0.22 * Math.max(0.25, 1 - cityDistance / 60)) * (1 - inside * 0.6) : 0,
    2,
  );
  ambience.setBedLevel(
    'crickets',
    (place === 'field' || place === 'lake'
      ? 0.11
      : place === 'heath'
        ? 0.06
        : place === 'town' && hamlet
          ? 0.06
          : place === 'forest'
            ? 0.03
            : 0) *
      outdoors *
      (1 - rain * 0.8),
    2.5,
  );
  ambience.setBedLevel(
    'insects',
    (place === 'marsh' ? 0.13 : place === 'haunt' ? 0.03 : 0) * outdoors * (1 - rain * 0.7),
    2.5,
  );
  ambience.setBedLevel(
    'water',
    lake
      ? 0.22 * (0.6 + 0.4 * Math.sin(windTime * 0.7) * Math.sin(windTime * 0.43 + 2)) * outdoors
      : place === 'marsh'
        ? 0.05
        : 0,
    0.5,
  );
  ambience.setBedLevel('moan', (place === 'haunt' ? 0.05 : place === 'crypt' ? 0.025 : 0) * (0.5 + 0.5 * gust), 1.2);
  ambience.layers.moan.filter!.frequency.setTargetAtTime(330 + 200 * Math.sin(windTime * 0.11) + 90 * gust, time, 1.2);
  // rain (weather.ts sets the intensity)
  ambience.setBedLevel('rain', rain * (0.035 + 0.025 * rain) * (muffled ? 0.35 : 1 - inside * 0.4), 0.5);
  ambience.layers.rain.filter!.frequency.setTargetAtTime(muffled ? 650 : inside > 0.5 ? 2200 : 7000, time, 0.3);
  if (rain > 0.85 && time > (ambience.nextEventTime.thunder ?? 0)) {
    if (ambience.nextEventTime.thunder) playDistantThunder(time + 0.05, muffled);
    ambience.nextEventTime.thunder = time + 30 + Math.random() * 45;
  }
  if (rain < 0.85)
    ambience.nextEventTime.thunder = Math.max(ambience.nextEventTime.thunder ?? 0, time + 8 + Math.random() * 12);
  // the space: the crypt is a big stone echo, houses are small and dry, outdoors is airy
  const space = crypt ? 'crypt' : inside > 0.5 ? 'room' : 'open';
  if (space !== ambience.reverbSpace) {
    ambience.reverbSpace = space;
    const engine = ambience.engine;
    engine.wet.gain.setTargetAtTime(space === 'crypt' ? 1.25 : space === 'room' ? 0.3 : 0.55, time, 0.8);
    engine.wetTone.frequency.setTargetAtTime(space === 'crypt' ? 4200 : space === 'room' ? 3500 : 6000, time, 0.8);
  }
  ambience.engine.ambTone.frequency.setTargetAtTime(inside > 0.5 ? 900 : 20000, time, 0.5);
  ambience.scheduleIncidentals(time, place, hamlet, rain, indoors);
}
