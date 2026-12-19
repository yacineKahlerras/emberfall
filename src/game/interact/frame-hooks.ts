// Per-frame callbacks for the interactables (chest lids, glowing herbs, shrine orbs) and anything else that asks.
import { timeUniform } from '../../core/engine';

const frameCallbacks: ((t: number, dt: number) => void)[] = [];

/** Run something every gameplay frame alongside the interactables (rest.ts uses it for the campfire ritual). */
export function everyFrame(fn: (t: number, dt: number) => void) {
  frameCallbacks.push(fn);
}

export function updateInteractables(dt: number) {
  const time = timeUniform.value;
  for (const callback of frameCallbacks) callback(time, dt);
}
