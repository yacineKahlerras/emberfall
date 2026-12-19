// Data for resting: the friendly campfires, the safety distances, and the "rest until" choices.
import { GOLDEN_HOUR } from '../../world/atmosphere';
import { CAMP } from '../../world/layout';
import { WAYSIDE } from '../../world/wayside';
import { LANDMARKS } from '../../world/landmarks';

// The friendly fires. Each anchor snaps to the real flame (fireSpots) within `snap` metres.
export const FRIENDLY_FIRES: { name: string; x: number; z: number; snap: number }[] = [
  { name: "Captain Brann's camp", x: CAMP.x, z: CAMP.z + 3, snap: 2 },
  { name: "the hermit's fire", x: WAYSIDE.hermit.x, z: WAYSIDE.hermit.z, snap: 2 },
  { name: 'the waystation', x: WAYSIDE.waystation.x + 2.5, z: WAYSIDE.waystation.z + 3.5, snap: 2 },
  { name: "the Sellsword's Tower", x: LANDMARKS.tower.x, z: LANDMARKS.tower.z, snap: 12 },
];
export const SAFE_RADIUS = 24; // no living, awake foe this close to the fire
export const ENEMY_CAMP_RADIUS = 18; // a fire with an enemy band's home this close belongs to them

/** How long to rest: `untilTime` is the time of day (0..1) the clock runs to. */
export const REST_CHOICES: { label: string; word: string; untilTime: number }[] = [
  { label: 'Until morning', word: 'morning', untilTime: 0.3 },
  { label: 'Until noon', word: 'noon', untilTime: 0.5 },
  { label: 'Until evening', word: 'evening', untilTime: GOLDEN_HOUR },
  { label: 'Until night', word: 'nightfall', untilTime: 0.9 },
];
