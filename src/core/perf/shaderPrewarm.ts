// Shader prewarm: compiles every material in the scene on the title screen, so the first frames don't hitch.
import { camera, renderer, scene } from '../engine';
import { stats } from './stats';

let isWarmed = false;
export const isPrewarmed = () => isWarmed;
/** Compile every material in the scene (also hidden ones: the barrow, effect pools) off the first frames. */
export function prewarm() {
  if (isWarmed) return;
  isWarmed = true;
  const startTime = performance.now();
  const done = () => {
    stats.prewarmMs = Math.round(performance.now() - startTime);
  };
  try {
    const compiling = renderer.compileAsync(scene, camera);
    compiling.then(done, () => {
      /* a failed prewarm only costs the old hitch */
    });
  } catch {
    /* ignore */
  }
}
