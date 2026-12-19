// buildRest: find the real flame for each friendly fire, make it an interactable, and hook the rest's update.
import * as THREE from 'three';
import { setCampfires } from '../../core/audio';
import { interactables, everyFrame } from '../interact';
import { fireSpots } from '../../world/structures';
import { closest } from '../../core/math';
import { heightAt } from '../../world/layout';
import { FRIENDLY_FIRES } from './fire-data';
import { tryRest } from './sit-down';
import { updateRest } from './update';
import { fires, type Fire } from './state';

export function buildRest() {
  for (const anchor of FRIENDLY_FIRES) {
    const best = closest(fireSpots, anchor.snap, (spot) =>
      spot.y - heightAt(spot.x, spot.z) > 1.0 ? Infinity : Math.hypot(spot.x - anchor.x, spot.z - anchor.z),
    ); // (torches and lamps are not campfires)
    if (!best) continue;
    const ground = heightAt(best.x, best.z);
    const fire: Fire = {
      name: anchor.name,
      pos: best.clone(),
      ground,
      it: {
        pos: new THREE.Vector3(best.x, ground, best.z),
        radius: 3.4,
        label: 'Rest by the fire',
        enabled: true,
        use: () => tryRest(fire),
      },
    };
    fires.push(fire);
    interactables.push(fire.it);
  }
  everyFrame((_t, dt) => updateRest(dt));
  // every lit campfire (not torches or lamps) crackles quietly when you are near it
  setCampfires(fireSpots.filter((s) => s.y - heightAt(s.x, s.z) < 1.0));
}
