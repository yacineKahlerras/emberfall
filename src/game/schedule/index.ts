/**
 * The town's day: when villagers go home, who drinks at the tavern, who warms their hands at the
 * plaza brazier, and the night watch. Also the small world-space props the routines need: hand lanterns,
 * speech bubbles ("barks") and the sleeper's "z z".
 *
 * Time is daylight.time (solar: 0.25 sunrise, 0.5 noon, 0.75 sunset).
 */
export { clockNow, inWindow, lampsLit, sleepTime, clockJumped } from './clock';
export { routine, planFor, type Role, type Plan, type Routine } from './routines';
export { townDoors, nearestDoor, tavernAnchors, floorAt, detour, watchRoute, type Door } from './town-anchors';
export { BRAZIER, fireSpots, FIRE_LOG, buildBrazier } from './brazier';
export { tickLife } from './tick';
export { barkStyle, bark, mayBark } from './bubbles';
export { Snore } from './snore';
export { Lantern } from './lantern';
