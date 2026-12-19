/** The weather's inputs to the light: weather.ts writes these every frame, the atmosphere reads them. */

export const atmosphereWeatherInput = {
  /** 0..1 cloud cover without rain (cloudy spells; 1 = about half the rain overcast) */
  cloud: 0,
  /** 0..1 thunderstorm: a darker, heavier overcast on top of the rain */
  storm: 0,
  /** 0..~1.2 lightning flash, already scaled by the comfort setting */
  flash: 0,
  /** 0..1 morning ground fog */
  fog: 0,
  /** 0..1 windy day: fast clouds, crisp air */
  windy: 0,
};
