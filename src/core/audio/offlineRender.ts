// Offline rendering for checking levels without ears: render a script through the full mix and measure it.
import { buildEngine, withEngine } from './engine';
import { MusicDirector } from './music';
import { Ambience } from './ambience';
import { sfx } from './sfx';
import { footstep } from './footsteps';
import { voice } from './dialogueVoice';
import type { Engine } from './engine';

// ---------- offline rendering, for checking levels without ears ----------
/** @public Kept on purpose (an unconnected feature the owner wants): knip skips @public exports. */
export interface RenderStats {
  env: number[];
  peak: number;
  rms: number;
  maxRms1s: number;
  clipped: number;
  silentFrac: number;
  seconds: number;
  peakDb: number;
  rmsDb: number;
}
/**
 * Render a script into an OfflineAudioContext through the full mix chain and measure it.
 * script(api) runs once at t=0; tick(t, api) runs every 50 ms of virtual time (schedule music/sfx there).
 * @public Kept on purpose (an unconnected feature the owner wants): knip skips @public exports.
 */
export async function renderOffline(
  seconds: number,
  script: (api: OfflineApi) => void,
  tick?: (time: number, api: OfflineApi) => void,
  skipMasterChain = false,
): Promise<RenderStats & { nan: number }> {
  const offlineContext = new OfflineAudioContext(2, Math.ceil(48000 * seconds), 48000);
  const engine = buildEngine(offlineContext);
  if (skipMasterChain) {
    engine.mix.disconnect();
    engine.mix.connect(offlineContext.destination);
  }
  engine.clock = 0;
  engine.bus.music.gain.value = 0.8;
  engine.bus.stinger.gain.value = 0.85;
  const api: OfflineApi = withEngine(engine, () => ({
    e: engine,
    music: new MusicDirector(engine),
    amb: new Ambience(engine),
    sfx,
    footstep,
    voice,
    at: (time: number, action: () => void) => {
      const savedClock = engine.clock;
      engine.clock = time;
      action();
      engine.clock = savedClock;
    },
  }));
  withEngine(engine, () => {
    script(api);
    if (tick)
      for (let time = 0; time < seconds; time += 0.05) {
        engine.clock = time;
        tick(time, api);
      }
  });
  const rendered = await offlineContext.startRendering();
  const left = rendered.getChannelData(0),
    right = rendered.getChannelData(1),
    sampleRate = rendered.sampleRate;
  let peak = 0,
    sumSquares = 0,
    clipped = 0,
    silent = 0,
    maxW = 0,
    windowSum = 0,
    nonFiniteCount = 0;
  for (let i = 0; i < left.length; i++)
    if (!Number.isFinite(left[i]) || !Number.isFinite(right[i])) {
      nonFiniteCount++;
      left[i] = right[i] = 0;
    }
  const loudnessPerSecond: number[] = [];
  for (let i = 0; i < left.length; i++) {
    const amplitude = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (amplitude > peak) peak = amplitude;
    if (amplitude >= 0.999) clipped++;
    if (amplitude < 0.0005) silent++;
    const s = (left[i] * left[i] + right[i] * right[i]) / 2;
    sumSquares += s;
    windowSum += s;
    if ((i + 1) % sampleRate === 0) {
      maxW = Math.max(maxW, Math.sqrt(windowSum / sampleRate));
      loudnessPerSecond.push(Math.round(10 * Math.log10(Math.max(1e-12, windowSum / sampleRate))));
      windowSum = 0;
    }
  }
  const rms = Math.sqrt(sumSquares / left.length);
  const toDb = (x: number) => +(20 * Math.log10(Math.max(1e-9, x))).toFixed(1);
  return {
    nan: nonFiniteCount,
    env: loudnessPerSecond,
    peak: +peak.toFixed(4),
    rms: +rms.toFixed(4),
    maxRms1s: +maxW.toFixed(4),
    clipped,
    silentFrac: +(silent / left.length).toFixed(3),
    seconds,
    peakDb: toDb(peak),
    rmsDb: toDb(rms),
  };
}
/** @public Kept on purpose (an unconnected feature the owner wants): knip skips @public exports. */
export interface OfflineApi {
  e: Engine;
  music: MusicDirector;
  amb: Ambience;
  sfx: typeof sfx;
  footstep: typeof footstep;
  voice: typeof voice;
  at: (time: number, action: () => void) => void;
}
