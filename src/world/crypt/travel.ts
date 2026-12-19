/** Going in and out of the barrow: the mausoleum door, the stair back up, and the fade-to-black teleport between them. */
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { mausoleumDoor } from '../fen/graveyard';
import { dog } from '../../actors/dog';
import { interactables } from '../../game/interact';
import { game } from '../../game/state';
import { ui } from '../../game/ui';
import { quest } from '../../game/story';
import { cameraState, snapCamera } from '../../game/camera';
import { CRYPT_ENTRY, CRYPT_EXIT } from './plan';
import { refreshInside } from './darkness';

// ======================================================================
// Entering and leaving
// ======================================================================
let isTravelling = false;
function fadeTravel(x: number, z: number, yaw: number, onArrive?: () => void) {
  if (isTravelling || game.mode !== 'play') return;
  isTravelling = true;
  game.mode = 'menu';
  ui.prompt(null);
  ui.fade(true);
  sfx.roll();
  setTimeout(() => {
    game.player.teleport(x, z, yaw);
    cameraState.yaw = yaw;
    cameraState.pitch = 0.22;
    snapCamera();
    const theDog = dog;
    if (theDog) {
      const dogAngle = yaw + Math.PI * 0.75;
      theDog.teleport(x + Math.sin(dogAngle) * 1.6, z + Math.cos(dogAngle) * 1.6);
    }
    refreshInside(true);
    onArrive?.();
  }, 700);
  setTimeout(() => {
    ui.fade(false);
    if (game.mode === 'menu') game.mode = 'play';
    isTravelling = false;
  }, 1050);
}

export function buildCryptDoors() {
  const door = mausoleumDoor;
  interactables.push({
    pos: door.pos.clone(),
    radius: 2.3,
    label: 'Descend into the barrow',
    enabled: true,
    use: () =>
      fadeTravel(CRYPT_ENTRY.x, CRYPT_ENTRY.z, CRYPT_ENTRY.yaw, () => {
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
      const outside = door.pos
        .clone()
        .add(new THREE.Vector3(Math.sin(door.yaw), 0, Math.cos(door.yaw)).multiplyScalar(3.6));
      fadeTravel(outside.x, outside.z, door.yaw);
    },
  });
}
