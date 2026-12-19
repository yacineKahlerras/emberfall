// Rendering budget helpers, all driven by updatePerf() once per frame:
//  - distance culling for chunked small props (flowers, ferns, pebbles...) with optional LOD bands;
//  - a slow sweep that stops tiny meshes (eyes, buttons, buckles) from casting shadows: they are
//    hidden inside their owner's shadow anyway and each one costs a draw call in the shadow pass;
//  - hiding the whole overworld while the player is down in the barrow (it is built far off-map);
//  - shader prewarm on the title screen, and the startup frame-time probe for quality presets.
import { stats } from './stats';
import { far } from './distanceCull';
import { sweepShadows } from './tinyShadows';
import { hideOutside } from './overworldHiding';
import { perfFlags } from './shadowCasterCull';
import { setGrassDensity } from './grassDensity';

export { distanceCull } from './distanceCull';
export { TINY_CASTER } from './tinyShadows';
export { hideOutside, overworldHidden } from './overworldHiding';
export { perfFlags } from './shadowCasterCull';
export { prewarm } from './shaderPrewarm';
export { probeFrameTime } from './frameTimeProbe';
export { perfHooks, setGrassDensity, grassDensitySetting } from './grassDensity';
export { stats } from './stats';
export { updatePerf } from './updatePerf';

// Debug hook for the console.
(window as unknown as Record<string, unknown>).perf = {
  stats,
  far,
  hideOutside,
  setGrassDensity,
  sweepShadows,
  flags: perfFlags,
};
