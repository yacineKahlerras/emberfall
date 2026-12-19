// The one horse in the world (null until buildHorse() runs).
import type { Horse } from './horse';

export let horse: Horse | null = null;

/** internal: set by buildHorse(). */
export function setHorse(created: Horse) {
  horse = created;
}
