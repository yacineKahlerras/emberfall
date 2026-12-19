// The startup frame-time probe: measures the median frame time so a quality preset can be picked automatically.

let probe: { frameTimesMs: number[]; callback: (ms: number) => void; framesToSkip: number } | null = null;
/** Median frame time over ~90 frames of focused play, then `cb(ms)`. Not run in throttled/unfocused windows. */
export function probeFrameTime(cb: (ms: number) => void) {
  probe = { frameTimesMs: [], callback: cb, framesToSkip: 120 };
}
export function runProbe(rawDt: number) {
  if (!probe) return;
  if (document.visibilityState !== 'visible' || !document.hasFocus()) {
    probe.frameTimesMs.length = 0;
    return;
  }
  if (probe.framesToSkip-- > 0) return;
  probe.frameTimesMs.push(rawDt * 1000);
  if (probe.frameTimesMs.length < 90) return;
  const sorted = probe.frameTimesMs.sort((a, b) => a - b),
    callback = probe.callback;
  probe = null;
  callback(sorted[sorted.length >> 1]);
}
