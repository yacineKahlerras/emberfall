// The ambience: one per engine. Holds the bed layers and the incidental-event timers; the work is done in
// beds.ts, updateBeds.ts and incidentals.ts.
import type { Engine } from '../engine';
import type { BedLayer, Biome, AmbiencePlace } from './types';
import { buildBeds } from './beds';
import { now } from '../engine';
import { updateBeds } from './updateBeds';
import { playIncidentals } from './incidentals';

export class Ambience {
  engine: Engine;
  layers: Record<string, BedLayer> = {};
  windTime = 0;
  nextEventTime: Record<string, number> = {};
  reverbSpace = 'open';
  constructor(engine: Engine) {
    this.engine = engine;
    buildBeds(this, engine);
  }

  /** internal: used by updateBeds.ts */
  setBedLevel(name: string, level: number, timeConstant = 1.6) {
    const layer = this.layers[name];
    if (Math.abs(layer.level - level) < 0.0005) return;
    layer.level = level;
    layer.gain.gain.setTargetAtTime(level, now(), timeConstant);
  }

  /** windy, storm 0..1: the weather (a windy day, a thunderstorm) raising the wind bed and its gusts. */
  update(
    dt: number,
    biome: Biome,
    altitude: number,
    rain: number,
    muffled: boolean,
    indoors: number,
    windy = 0,
    storm = 0,
  ) {
    updateBeds(this, dt, biome, altitude, rain, muffled, indoors, windy, storm);
  }
  hasStarted = false;
  scheduleIncidentals(time: number, place: AmbiencePlace, hamlet: boolean, rain: number, indoors: number) {
    playIncidentals(this, time, place, hamlet, rain, indoors);
  }
}
