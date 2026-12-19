// buildRest: find the real flame for each friendly fire, make it an interactable, and hook the rest's update.
import * as THREE from 'three';
import { setCampfires } from '../../core/audio';
import { interactables, everyFrame } from '../interact';
import { fireSpots } from '../../world/structures';
import { heightAt } from '../../world/layout';
import { FRIENDLY_FIRES } from './fire-data';
import { tryRest } from './sit-down';
import { updateRest } from './update';
import { fires, type Fire } from './state';

export function buildRest() {
  for (const anchor of FRIENDLY_FIRES) {
    let best: THREE.Vector3 | null = null,
      bestDistance = anchor.snap;
    for (const spot of fireSpots) {
      const ground = heightAt(spot.x, spot.z);
      if (spot.y - ground > 1.0) continue; // torches and lamps, not campfires
      const distance = Math.hypot(spot.x - anchor.x, spot.z - anchor.z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = spot;
      }
    }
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
