/** Going in and out of the barrow: the mausoleum door, the stair back up, and the fade-to-black teleport between them. */
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { mausoleumDoor } from '../fen/graveyard';
import { dog } from '../../actors/dog';
import { interactables } from '../../game/interact';
import { game } from '../../game/state';
import { ui } from '../../game/ui';
import { quest } from '../../game/story';
import { cam, snapCamera } from '../../game/camera';
import { CRYPT_ENTRY, CRYPT_EXIT } from './plan';
import { refreshInside } from './darkness';

// ======================================================================
// Entering and leaving
// ======================================================================
let busy = false;
function travel(x: number, z: number, yaw: number, after?: () => void) {
  if (busy || game.mode !== 'play') return;
  busy = true;
  game.mode = 'menu';
  ui.prompt(null);
  ui.fade(true);
  sfx.roll();
  setTimeout(() => {
    game.player.teleport(x, z, yaw);
    cam.yaw = yaw;
    cam.pitch = 0.22;
    snapCamera();
    const d = dog;
    if (d) {
      const r = yaw + Math.PI * 0.75;
      d.teleport(x + Math.sin(r) * 1.6, z + Math.cos(r) * 1.6);
    }
    refreshInside(true);
    after?.();
  }, 700);
  setTimeout(() => {
    ui.fade(false);
    if (game.mode === 'menu') game.mode = 'play';
    busy = false;
  }, 1050);
}

export function buildEntrance() {
  const d = mausoleumDoor;
  interactables.push({
    pos: d.pos.clone(),
    radius: 2.3,
    label: 'Descend into the barrow',
    enabled: true,
    use: () =>
      travel(CRYPT_ENTRY.x, CRYPT_ENTRY.z, CRYPT_ENTRY.yaw, () => {
        setTimeout(
          () =>
            ui.banner(
              'The Barrow of Hollow Rest',
              quest.barrow ? 'Sir Aldric sleeps at last' : 'Where the Ember Watch buried its knight',
            ),
          500,
        );
      }),
  });
  interactables.push({
    pos: CRYPT_EXIT.clone(),
    radius: 1.9,
    label: 'Climb back to the surface',
    enabled: true,
    use: () => {
      const out = d.pos.clone().add(new THREE.Vector3(Math.sin(d.yaw), 0, Math.cos(d.yaw)).multiplyScalar(3.6));
      travel(out.x, out.z, d.yaw);
    },
  });
}
