// The horse's per-frame update: input, roaming or carrying the rider, then animation.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { input } from '../../core/input';
import { damp, lerp } from '../../core/math';
import { game } from '../../game/state';
import { animateHorse } from './animation/animate';
import { horse } from './instance';
import { updateMountedAttack } from './mounted-attack';
import { mountState, ride } from './ride-state';
import { placeRider } from './rider-seat';
import { dismount } from './riding';
import { roamHorse } from './roam';
import { updateTack } from './tack';
import { whistle } from './whistle';

export function updateHorse(dt: number) {
  const activeHorse = horse;
  if (!activeHorse) return;
  const player = game.player;
  if (game.mode === 'play' && player.alive && !ride.isRiding && !mountState.transition && input.pressed('KeyG'))
    whistle();
  if (ride.isRiding && !mountState.transition && game.mode === 'play' && input.pressed('KeyE')) {
    if (activeHorse.groundSpeed > 3.5) {
      ride.wantsToDismount = true;
    } else dismount();
  }
  if (ride.wantsToDismount && activeHorse.groundSpeed < 1.2) dismount();
  if (ride.isRiding && !player.alive)
    dismount(new THREE.Vector3(Math.cos(activeHorse.yaw), 0, -Math.sin(activeHorse.yaw)));

  if (ride.isRiding) {
    activeHorse.position.copy(player.position);
    activeHorse.place();
  } else roamHorse(activeHorse, dt);

  // measured ground speed (teleports don't count)
  const movedDist = Math.hypot(
    activeHorse.position.x - activeHorse.prevPos.x,
    activeHorse.position.z - activeHorse.prevPos.z,
  );
  if (activeHorse.treadmillSpeed === null)
    activeHorse.groundSpeed = lerp(
      activeHorse.groundSpeed,
      movedDist > 4 ? activeHorse.groundSpeed : movedDist / Math.max(dt, 1e-4),
      damp(12, dt),
    );
  activeHorse.prevPos.copy(activeHorse.position);
  // blocked: don't keep galloping on the spot
  if (activeHorse.treadmillSpeed === null)
    activeHorse.speed = Math.min(activeHorse.speed, activeHorse.groundSpeed + 2.5);

  // far away and nobody riding: stop drawing it
  const isFar = !ride.isRiding && activeHorse.position.distanceToSquared(player.position) > 160 * 160;
  if (isFar === activeHorse.isShown) {
    activeHorse.isShown = !isFar;
    if (isFar) activeHorse.root.removeFromParent();
    else scene.add(activeHorse.root);
    for (const strap of [...activeHorse.reins, ...activeHorse.stirrups.map((stirrup) => stirrup.strap)])
      strap.mesh.visible = !isFar;
  }
  activeHorse.interactable.pos.copy(activeHorse.position);
  activeHorse.interactable.enabled = !ride.isRiding && !mountState.transition && activeHorse.groundSpeed < 1.5;
  if (isFar) return;
  animateHorse(activeHorse, dt);
  placeRider(dt);
  updateTack();
  updateMountedAttack(dt);
}
