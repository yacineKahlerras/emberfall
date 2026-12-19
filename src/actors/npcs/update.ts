// A villager's per-frame update: routine, sleeping when far away, moving, body language, voice and marker.
import { scene } from '../../core/engine';
import { Lantern, lampsLit, tickLife } from '../../game/schedule';
import { game } from '../../game/state';
import { applyBodyLanguage } from './body-language';
import { updateQuestMarker } from './marker';
import { moveNpc } from './movement';
import type { Npc } from './npc';
import { followRoutineClock } from './routine-plan';
import { speak } from './speech';

let frameNumber = 0,
  lastFrameTime = -1;

export function updateNpc(npc: Npc, dt: number) {
  const player = game.player;
  if (game.time !== lastFrameTime) {
    lastFrameTime = game.time;
    frameNumber++;
  }
  tickLife(dt);
  if (npc.routine) followRoutineClock(npc);
  if (npc.isAway) return; // indoors for the night
  // villagers out of range sleep, detached from the scene graph
  if (
    !npc.isTalking &&
    (Math.abs(npc.position.x - player.position.x) > 100 || Math.abs(npc.position.z - player.position.z) > 100)
  ) {
    if (npc.model.root.parent) {
      npc.model.root.removeFromParent();
      npc.marker.removeFromParent();
    }
    return;
  }
  if (!npc.model.root.parent) {
    scene.add(npc.model.root);
    scene.add(npc.marker);
  }
  if (npc.partner === undefined) npc.findPartner();
  const toPlayerX = player.position.x - npc.position.x,
    toPlayerZ = player.position.z - npc.position.z;
  const dist = (npc.distToPlayer = Math.hypot(toPlayerX, toPlayerZ));
  const yawToPlayer = Math.atan2(toPlayerX, toPlayerZ);
  const isNear = dist < 5;
  npc.sitCooldown -= dt;

  const isMoving = moveNpc(npc, dt, yawToPlayer, isNear);
  if (!isMoving) npc.speed = Math.max(0, npc.speed - dt * 6);
  npc.rigidBody.setNextKinematicTranslation({ x: npc.position.x, y: npc.position.y + 0.85, z: npc.position.z });
  npc.model.root.position.copy(npc.position);
  npc.model.root.rotation.y = npc.yaw;

  applyBodyLanguage(npc, dt, player, dist, toPlayerX, toPlayerZ, yawToPlayer);

  // distant villagers animate at a lower rate (staggered so they don't all update on one frame)
  npc.animTimeAccumulated += dt;
  const updateEvery = dist > 50 ? 4 : dist > 28 ? 2 : 1;
  if ((frameNumber + npc.lodSlot) % updateEvery === 0 || npc.isTalking) {
    npc.model.update(npc.animTimeAccumulated, npc.animState);
    npc.animTimeAccumulated = 0;
  }

  // a lantern after dark (not indoors, not while sitting by the brazier)
  if (npc.routine?.lantern || npc.lanternAtNight) {
    npc.lantern ??= new Lantern();
    const showLantern =
      lampsLit() && !(npc.routineState === 'at' && (npc.plan === 'tavern' || npc.sitBlend > 0)) && dist < 90;
    npc.lantern.update(dt, showLantern ? npc.model.rig.handL : null, true);
  }
  speak(npc, dt, dist);
  updateQuestMarker(npc, dt);
}
