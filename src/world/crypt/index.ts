/**
 * The Barrow of Hollow Rest: the first dungeon, under the graveyard's mausoleum.
 *
 * It is really built far north of the map (outside the terrain mesh, see CRYPT in layout.ts, where
 * heightAt() returns the crypt floor), fully enclosed, and reached by fading to black at the mausoleum
 * door. North (-Z) is deeper:
 *   entry stair hall → corridor of burial niches → pillared ossuary (the dead rise) → trap corridor
 *   (pressure plates, spikes) → antechamber with a lever and portcullis → Sir Aldric's tomb.
 *
 * Lit only by torches, braziers and candles: a pool of 5 point lights follows the nearest flames,
 * the rest is emissive glow. While the player is inside, the sun, sky light and fog are swapped for
 * the crypt's darkness (restored on leaving).
 *
 * This file is the front door: buildCrypt() builds the rooms in order, updateCrypt() runs each frame.
 * One file per room (hall, niches, ossuary, traps, antechamber, tomb), plus the shared pieces:
 * plan (room sizes), kit (props and materials), masonry (walls and rooms), light-pool, darkness,
 * motes, runes, spawns and travel (the doors in and out).
 */
import { scene } from '../../core/engine';
import { staticBox } from '../../core/physics';
import { game } from '../../game/state';
import { quest } from '../../game/story';
import { CRYPT, inCrypt } from '../layout';
import { masonryBatch, propBatch, cobwebs, cryptRoot } from './shared';
import { buildHall } from './hall';
import { buildNiches } from './niches';
import { buildOssuary, buildOssuaryBoneInstances } from './ossuary';
import { buildTraps, updateTraps } from './traps';
import { buildAntechamber, updatePortcullis, restoreOpenedPortcullis } from './antechamber';
import { buildTomb, markCofferPlundered, updateTombGlow, updateCoffer } from './tomb';
import { buildRuneMesh } from './runes';
import { buildHalos, buildMotes, updateMotes } from './motes';
import { createLightPool, darkenLightPool, updateLightPool } from './light-pool';
import { darkness, refreshInside, captureOutdoorLighting } from './darkness';
import { spawnCryptEnemies } from './spawns';
import { buildCryptDoors } from './travel';

export { CRYPT_ENTRY, CRYPT_EXIT, cryptRooms } from './plan';
export { inCrypt };

// ======================================================================
// Build
// ======================================================================
let isBuilt = false;
/** Build the barrow (geometry, colliders, lights, enemies, chest, the way in and out). Call once at startup, after buildFen() and after the player exists. */
export function buildCrypt() {
  if (isBuilt) return;
  isBuilt = true;
  buildHall();
  buildNiches();
  buildOssuary();
  buildTraps();
  buildAntechamber();
  buildTomb();
  // one slab under the whole barrow: whatever is inside the rect stands on the floor
  staticBox(
    (CRYPT.x0 + CRYPT.x1) / 2,
    CRYPT.floor - 0.5,
    (CRYPT.z0 + CRYPT.z1) / 2,
    (CRYPT.x1 - CRYPT.x0) / 2,
    0.5,
    (CRYPT.z1 - CRYPT.z0) / 2,
  );

  // flush the batches into the crypt group (so it can be hidden as a whole outside)
  const childrenBefore = new Set(scene.children);
  masonryBatch.build();
  propBatch.build();
  for (const child of [...scene.children]) if (!childrenBefore.has(child)) cryptRoot.add(child);
  buildOssuaryBoneInstances();
  cryptRoot.add(buildRuneMesh());
  cryptRoot.add(cobwebs.build());
  buildHalos();
  buildMotes();
  scene.add(cryptRoot);
  cryptRoot.visible = false;

  createLightPool();
  captureOutdoorLighting();
  spawnCryptEnemies();
  buildCryptDoors();
}

// ======================================================================
// Update
// ======================================================================
let time = 0;
let hasRestoredSave = false;
/** Per frame: the darkness swap, light pool, traps, the gate, Aldric's coffer and the glowing bits. */
export function updateCrypt(dt: number) {
  if (!isBuilt) return;
  time += dt;
  // after a save loads: a finished barrow stays open and plundered
  if (!hasRestoredSave && game.mode === 'play') {
    hasRestoredSave = true;
    if (quest.barrow) {
      markCofferPlundered();
      restoreOpenedPortcullis();
    }
  }
  refreshInside();
  if (!darkness.isInside) {
    darkenLightPool();
    return;
  }
  const playerPosition = game.player.position;

  updateLightPool(dt, time, playerPosition);
  updateMotes(time, playerPosition);
  updateTombGlow(dt, time);

  updateTraps(dt);
  updatePortcullis(dt);
  updateCoffer();
}
