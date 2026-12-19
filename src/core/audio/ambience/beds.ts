// Builds the continuous ambience beds (wind, leaves, rumble, murmur, crickets, insects, water, moan, rain)
// as silent looping layers, then fades the ambience bus in.
import type { Ambience } from './ambience';
import type { Engine } from '../engine';
import type { BedLayer } from './types';
import { cachedBuffer, now } from '../engine';
import * as D from '../dsp';
import { noiseBed, AMBIENCE_SAMPLE_RATE } from './noiseBeds';

/** Create every bed layer on the ambience (all start silent; update() sets their levels). */
export function buildBeds(ambience: Ambience, engine: Engine) {
  const ctx = engine.ctx;
  const loop = (buffer: AudioBuffer, filterSpec?: [BiquadFilterType, number, number], rate = 1): BedLayer => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    let filter: BiquadFilterNode | undefined;
    if (filterSpec) {
      filter = ctx.createBiquadFilter();
      filter.type = filterSpec[0];
      filter.frequency.value = filterSpec[1];
      filter.Q.value = filterSpec[2];
      source.connect(filter).connect(gain);
    } else source.connect(gain);
    gain.connect(engine.bus.amb);
    source.start(ctx.currentTime, Math.random() * buffer.duration);
    return { gain: gain, filter: filter, level: 0 };
  };
  ambience.layers.wind = loop(noiseBed('pink'), ['bandpass', 420, 0.7]);
  ambience.layers.windHi = loop(noiseBed('white'), ['highpass', 2600, 0.5], 0.97); // leaves, grass tops
  ambience.layers.rumble = loop(noiseBed('brown'), ['lowpass', 220, 0.5]); // the open moor's low wind / room tone
  ambience.layers.murmur = loop(cachedBuffer('amb:murmur', (sampleRate) => D.murmur(sampleRate, 21), 22050));
  ambience.layers.crickets = loop(
    cachedBuffer('amb:crickets', (sampleRate) => D.crickets(sampleRate, 22, 7, 6), AMBIENCE_SAMPLE_RATE),
  );
  ambience.layers.insects = loop(
    cachedBuffer('amb:insects', (sampleRate) => D.crickets(sampleRate, 23, 7, 4, true), AMBIENCE_SAMPLE_RATE),
  );
  ambience.layers.water = loop(noiseBed('pink'), ['lowpass', 650, 0.6], 0.9);
  ambience.layers.moan = loop(noiseBed('white'), ['bandpass', 400, 14], 0.8); // a hollow whistle of wind through stones
  // rain: a fine hiss and a soft patter, under one lowpass that muffles it underground
  const rainLP = ctx.createBiquadFilter();
  rainLP.type = 'lowpass';
  rainLP.frequency.value = 7000;
  const rainGain = ctx.createGain();
  rainGain.gain.value = 0;
  rainLP.connect(rainGain).connect(engine.bus.amb);
  for (const [type, f, q, lvl, rate] of [
    ['highpass', 1500, 0.5, 1, 1],
    ['bandpass', 520, 0.6, 0.55, 0.93],
  ] as const) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBed('white');
    source.loop = true;
    source.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = f;
    filter.Q.value = q;
    const layerGain = ctx.createGain();
    layerGain.gain.value = lvl * 2.2;
    source.connect(filter).connect(layerGain).connect(rainLP);
    source.start(ctx.currentTime, Math.random() * 4);
  }
  ambience.layers.rain = { gain: rainGain, filter: rainLP, level: 0 };
  // gentle master fade-in
  engine.bus.amb.gain.setValueAtTime(0.0001, now());
  engine.bus.amb.gain.linearRampToValueAtTime(0.75, now() + 3);
}
