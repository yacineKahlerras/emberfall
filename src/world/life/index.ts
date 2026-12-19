/**
 * The small things that make the world feel alive, all cheap: one draw call per system, motion on the GPU
 * where possible, and nothing allocated per frame.
 * - falling leaves under leafy crowns: they spin as they fall, drift downwind, land, lie a while and fade
 * - pollen and dandelion seeds drifting over the meadows, glinting against the low sun
 * - dragonflies darting and hovering over Mirrormere
 * - songbirds pecking on the ground and sitting on roofs; they burst up when you come close (faster if you run),
 *   circle and settle somewhere else
 * - the wind, cloud shadows, the lake, and the actors that part the grass are stepped from here too
 */

import './debug-hooks';

export { buildLife, updateLife } from './life-loop';
