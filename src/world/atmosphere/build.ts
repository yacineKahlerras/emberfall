/** Build the atmosphere once: find the light-driven materials, add the fireflies and the distant ranges. */
import { bakeEnvironment } from '../../core/engine';
import { buildHorizon } from '../horizon';
import { daylight, setTimeOfDay, GOLDEN_HOUR } from './clock';
import { scanLightDrivenMaterials } from './light-driven-materials';
import { buildFireflies } from './fireflies';

let isBuilt = false;
export function buildAtmosphere() {
  if (isBuilt) return;
  isBuilt = true;
  scanLightDrivenMaterials();
  buildFireflies();
  buildHorizon();
  // debug handle (also meant to be exposed on window.game.day from main.ts)
  (window as unknown as Record<string, unknown>).__day = { daylight, setTimeOfDay, GOLDEN_HOUR, bake: bakeEnvironment };
}
