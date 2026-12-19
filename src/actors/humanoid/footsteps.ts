// Foot-plant events: every footfall of the knight, villagers, the dog and the horse, for footstep sounds.
import type * as THREE from 'three';

/** Who planted a foot (for footstep sounds). */
export type StepWho = 'player' | 'npc' | 'horse' | 'dog';
/**
 * Foot-plant events. Assign onStep to hear every footfall: pos is the world position of the
 * foot on the ground (a shared scratch vector: copy it if you keep it), weight 0..1 how hard it
 * landed (soft walk ~0.3, run ~0.7, landing from a jump up to 1+). The player always fires;
 * NPCs, the dog and the horse only within ~20 m of the player.
 */
export const footEvents = { onStep: null as null | ((pos: THREE.Vector3, weight: number, who: StepWho) => void) };
if (import.meta.env.DEV) (window as unknown as { footEvents: typeof footEvents }).footEvents = footEvents; // debug: hook steps from the console
export function emitStep(pos: THREE.Vector3, weight: number, who: StepWho) {
  footEvents.onStep?.(pos, weight, who);
}
