/**
 * Villagers: townsfolk with a walk of their own, daily routines (home at night, the tavern or the brazier in the
 * evening, the watch on patrol), benches to rest on, chatting pairs, greetings, lanterns after dark and quest markers.
 *
 * Where things live: npc.ts (the class), update.ts (the per-frame steps), movement.ts, routine-plan.ts and
 * routine-walk.ts (where they go), body-language.ts, speech.ts and marker.ts (how they show it), seats.ts and
 * lines.ts (data).
 */

export { Npc } from './npc';
export { addBench, seats } from './seats';
export type { Seat, Talk } from './types';
