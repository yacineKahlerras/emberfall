// The once-per-frame driver of all the performance helpers: runs each on its own timer and updates the stats.
import * as THREE from 'three';
import { camera, renderer } from '../engine';
import { stats } from './stats';
import { far, updateFar } from './distanceCull';
import { sweepShadows, tinyShadowsOffCount } from './tinyShadows';
import { hidden } from './hiddenLayers';
import { updateHidden } from './overworldHiding';
import { shadowSkippedCount } from './shadowCasterCull';
import { isPrewarmed, prewarm } from './shaderPrewarm';
import { runProbe } from './frameTimeProbe';

let lastFrame = -1,
  farTimer = 0,
  sweepTimer = 1,
  hideTimer = 0,
  lastNow = 0;
/** Call once per frame (cheap; safe to call twice: the second call in a frame is ignored). */
export function updatePerf(viewerPosition: THREE.Vector3 = camera.position) {
  // once per rendered frame, however many callers
  if (renderer.info.render.frame === lastFrame) return;
  lastFrame = renderer.info.render.frame;
  const now = performance.now();
  const rawDt = lastNow ? Math.min((now - lastNow) / 1000, 0.25) : 0;
  lastNow = now;
  if (!isPrewarmed()) prewarm();
  runProbe(rawDt);
  if ((farTimer -= rawDt) <= 0) {
    farTimer = 0.15;
    updateFar(viewerPosition);
  }
  if ((sweepTimer -= rawDt) <= 0) {
    sweepTimer = 2;
    sweepShadows();
    stats.sweeps++;
  }
  if ((hideTimer -= rawDt) <= 0) {
    hideTimer = 0.25;
    updateHidden(camera.position);
  }
  stats.tinyShadowsOff = tinyShadowsOffCount();
  stats.farObjects = far.length;
  stats.hiddenObjects = hidden.size;
  stats.shadowSkipped = shadowSkippedCount();
}
