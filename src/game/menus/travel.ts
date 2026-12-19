// Fast travel to a discovered shrine: fade out, move the knight beside it, fade back in.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { game } from '../state';
import { ui } from '../ui';
import { fx } from '../fx';
import { closeMap } from './map-state';

let travelTimer = -1;
let travelTarget: THREE.Vector3 | null = null;
export function travel(shrine: { pos: THREE.Vector3; name: string }) {
  closeMap(true);
  game.mode = 'menu';
  sfx.warp();
  ui.fade(true);
  travelTimer = 0;
  travelTarget = shrine.pos.clone();
  fx.heal(game.player.position);
}

let onTravel: (() => void) | null = null;
export function setTravelHandler(fn: () => void) {
  onTravel = fn;
}

/** Run a fast travel in progress; true while one is (the rest of the menus wait). */
export function updateTravel(raw: number) {
  const player = game.player;
  if (travelTimer >= 0) {
    travelTimer += raw;
    if (travelTimer > 0.7 && travelTarget) {
      const angle = Math.random() * Math.PI * 2;
      player.teleport(
        travelTarget.x + Math.cos(angle) * 3.5,
        travelTarget.z + Math.sin(angle) * 3.5,
        angle + Math.PI / 2,
      );
      travelTarget = null;
      onTravel?.();
    }
    if (travelTimer > 1.2) {
      ui.fade(false);
      travelTimer = -1;
      game.mode = 'play';
      fx.heal(player.position);
    }
    return true;
  }
  return false;
}
