// Hooks other systems plug into: an enemy was killed, spotted the player, or a boss made its entrance.
import { sfx } from '../../core/audio';
import type { Enemy } from './enemy';
import type { Kind } from './types';
import * as THREE from 'three';

export let onKillHandler: ((k: Kind, e: Enemy) => void) | null = null;
/** An enemy just spotted the player (hook for an alert sting in audio). */
export let onAlertHandler: ((e: Enemy) => void) | null = () => sfx.alert();
export function setAlertHandler(fn: (e: Enemy) => void) {
  onAlertHandler = fn;
}
export function setKillHandler(fn: (k: Kind, e: Enemy) => void) {
  onKillHandler = fn;
}
export let onBossIntroHandler: ((name: string, sub: string) => void) | null = null;
export function setBossIntroHandler(fn: (name: string, sub: string) => void) {
  onBossIntroHandler = fn;
}
