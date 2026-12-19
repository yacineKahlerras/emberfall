// The live weather values every other system reads (rain, cloud, storm, wind, fog, rainbow, wet ground),
// plus the name of the current weather state.

export type WeatherState = 'clear' | 'cloudy' | 'rain' | 'storm' | 'clearing' | 'windy';
export const weather = {
  /** 0..1 rain (read by life.ts, the ambience, the rain streaks and the wet ground) */
  rain: 0,
  /** 0..1 cloud cover without rain */
  cloud: 0,
  /** 0..1 thunderstorm */
  storm: 0,
  /** 0..1 windy day (hook for the ambience wind bed) */
  windy: 0,
  /** 0..1 morning ground fog */
  fog: 0,
  /** 0..1 rainbow */
  rainbow: 0,
  /** 0..1 how wet the ground still is (dries over a couple of minutes after rain) */
  wet: 0,
  /** current state, and seconds in it / planned length (read only) */
  state: 'clear' as WeatherState,
  t: 0,
  dur: 300,
  /** true while forceWeather holds a state */
  held: false,
};
