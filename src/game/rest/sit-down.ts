// Starting a rest (E at a fire): pick a clear seat by the flames, frame the camera, and sit the knight down.
import { world, isScenery } from '../../core/physics';
import { sfx, sfx3d } from '../../core/audio';
import { clamp } from '../../core/math';
import { game } from '../state';
import { ui } from '../ui';
import { isMounted } from '../../actors/horse';
import { heightAt } from '../../world/layout';
import { pickOrbit } from './camera-orbit';
import { isThreatened } from './safety';
import { ray, restState, setPhase, type Fire } from './state';

function isSeatClear(fire: Fire, angle: number, distance: number) {
  // a low ray from just outside the fire ring out to the seat: logs, crates and tents block it
  ray.origin = {
    x: fire.pos.x + Math.sin(angle) * 0.75,
    y: fire.ground + 0.35,
    z: fire.pos.z + Math.cos(angle) * 0.75,
  };
  ray.dir = { x: Math.sin(angle), y: 0, z: Math.cos(angle) };
  return !world.castRay(ray, distance - 0.75 + 0.45, true, undefined, undefined, undefined, undefined, isScenery);
}

export function tryRest(fire: Fire) {
  const player = game.player;
  if (restState.phase !== 'off' || game.mode !== 'play' || !player.alive || isMounted()) return;
  if (isThreatened(fire)) {
    ui.toast("You can't rest with enemies nearby.");
    sfx.error();
    return;
  }
  // sit where you stand, a comfortable reach from the flames, on a side that's clear
  const standingAngle = Math.atan2(player.position.x - fire.pos.x, player.position.z - fire.pos.z);
  const distance = clamp(Math.hypot(player.position.x - fire.pos.x, player.position.z - fire.pos.z), 1.35, 1.8);
  let seatAngle = standingAngle;
  for (const offset of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2, -2, Math.PI])
    if (isSeatClear(fire, standingAngle + offset, distance)) {
      seatAngle = standingAngle + offset;
      break;
    }
  restState.fire = fire;
  restState.from.copy(player.position);
  restState.spot.set(fire.pos.x + Math.sin(seatAngle) * distance, 0, fire.pos.z + Math.cos(seatAngle) * distance);
  restState.spot.y = heightAt(restState.spot.x, restState.spot.z);
  restState.yaw = Math.atan2(fire.pos.x - restState.spot.x, fire.pos.z - restState.spot.z);
  // frame the shot across the fire at a three-quarter angle, so we see his face lit by it,
  // on whichever side of the fire has the most open ground (carts, crates and walls in the way otherwise)
  restState.orbitCenter = pickOrbit(fire, seatAngle + Math.PI - 0.95);
  restState.orbitSway = 0;
  restState.orbitSpeed = 0.12;
  restState.selected = 0;
  restState.isSwordDown = false;
  game.mode = 'dialog'; // holds the player still; enemies and story treat it like a conversation
  ui.prompt(null);
  document.body.classList.add('resting');
  setPhase('settle');
  sfx3d('crackle', fire.pos, true);
}
