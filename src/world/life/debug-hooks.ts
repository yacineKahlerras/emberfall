/** Test hooks on window.life: toggle each life system and inspect the birds (A/B performance and screenshots). */
import { groundMap } from '../terrain';
import { lakeJumpSoon } from '../lake';
import { wind, setCloudShadows } from '../wind';
import { flocks } from './bird-flocks';
import { lifeToggles } from './life-loop';

// test hooks (A/B performance and screenshots)
(window as unknown as Record<string, unknown>).life = {
  toggles: lifeToggles,
  wind,
  groundMap,
  jump: lakeJumpSoon,
  birds: () =>
    flocks.map((flock) => [
      flock.perches.length,
      flock.birds[0].flying,
      +flock.birds[0].x.toFixed(1),
      +flock.birds[0].y.toFixed(1),
      +flock.birds[0].z.toFixed(1),
    ]),
  set(name: keyof typeof lifeToggles, on: boolean) {
    lifeToggles[name] = on;
    if (name === 'clouds') setCloudShadows(on);
  },
};
