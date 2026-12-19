// Hooks other systems plug into: an enemy was killed, spotted the player, or a boss made its entrance.
import { sfx } from '../../core/audio';
import type { Enemy } from './enemy';
import type { Kind } from './types';
/** An enemy was killed (quests, bounties, achievements listen here). */
export let onKillHandler: ((kind: Kind, enemy: Enemy) => void) | null = null;
/** An enemy just spotted the player (hook for an alert sting in audio). */
export let onAlertHandler: ((enemy: Enemy) => void) | null = () => sfx.alert();
export function setAlertHandler(handler: (enemy: Enemy) => void) {
  onAlertHandler = handler;
}
export function setKillHandler(handler: (kind: Kind, enemy: Enemy) => void) {
  onKillHandler = handler;
}
/** A boss roared its entrance: show its name and subtitle. */
export let onBossIntroHandler: ((name: string, subtitle: string) => void) | null = null;
export function setBossIntroHandler(handler: (name: string, subtitle: string) => void) {
  onBossIntroHandler = handler;
}
