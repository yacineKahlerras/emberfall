// Rendered sample buffers: render once, cache forever, and pre-render in idle time; plus the shared white-noise loop.
// ---------- buffers ----------
import { noiseLoop, type Mono, type Stereo } from '../dsp';
import { currentEngine } from './current';

const bufferCache = new Map<string, AudioBuffer>();
export function toBuffer(data: Mono | Stereo, sampleRate: number): AudioBuffer {
  const isStereo = !(data instanceof Float32Array);
  const left = isStereo ? (data as Stereo).l : (data as Mono),
    right = isStereo ? (data as Stereo).r : null;
  const buffer = new AudioBuffer({ length: left.length, numberOfChannels: isStereo ? 2 : 1, sampleRate });
  buffer.copyToChannel(left as Float32Array<ArrayBuffer>, 0);
  if (right) buffer.copyToChannel(right as Float32Array<ArrayBuffer>, 1);
  return buffer;
}
/** Render once, cache forever. sampleRateOverride defaults to the context rate. */
export function cachedBuffer(
  key: string,
  render: (sampleRate: number) => Mono | Stereo,
  sampleRateOverride?: number,
): AudioBuffer {
  let buffer = bufferCache.get(key);
  if (!buffer) {
    const rate = sampleRateOverride ?? (currentEngine ? currentEngine.ctx.sampleRate : 48000);
    buffer = toBuffer(render(rate), rate);
    bufferCache.set(key, buffer);
  }
  return buffer;
}
export const hasCachedBuffer = (key: string) => bufferCache.has(key);
/** Two seconds of looping white noise, shared by every noise burst, breath and consonant. */
export const whiteNoiseLoop = () => cachedBuffer('noise:white', (sampleRate) => noiseLoop(sampleRate, 3, 'white', 2));

/** Idle-time pre-rendering so first plays never hitch. */
const warmQueue: (() => void)[] = [];
let isWarming = false;
export function prewarmBuffers(jobs: (() => void)[]) {
  warmQueue.push(...jobs);
  if (isWarming) return;
  isWarming = true;
  const step = () => {
    const sliceStart = performance.now();
    while (warmQueue.length && performance.now() - sliceStart < 6) warmQueue.shift()!();
    if (warmQueue.length) setTimeout(step, 30);
    else isWarming = false;
  };
  setTimeout(step, 200);
}
