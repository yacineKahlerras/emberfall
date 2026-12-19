// On the very first run, pick a graphics preset from a short frame-time measurement.
import { probeFrameTime } from '../../core/perf';
import { settings, firstRunProbe, usePreset } from './settings';
import { applySettings } from './apply';

// First run: pick a preset from a short frame-time probe (and keep it). Test windows (?win=...) never
// probe: they are throttled while unfocused and share these settings with the real game.
export function startFirstRunProbe() {
  if (firstRunProbe.isPending) {
    probeFrameTime((ms) => {
      firstRunProbe.isPending = false;
      if (settings.quality !== 'high') {
        applySettings();
        return;
      } // the player already chose
      usePreset(ms < 21 ? 'high' : ms < 32 ? 'medium' : 'low');
      applySettings();
    });
  }
}
