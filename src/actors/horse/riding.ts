// Getting on and off: mounting, dismounting to a free side, and being knocked out of the saddle.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { game } from '../../game/state';
import { ui } from '../../game/ui';
import { heightAt } from '../../world/layout';
import { horse } from './instance';
import { mountState, ride } from './ride-state';
import { floorAt, hasStandingRoomAt } from './space-queries';

export function mount() {
  const activeHorse = horse,
    player = game.player;
  if (
    !activeHorse ||
    ride.isRiding ||
    mountState.transition ||
    !player.alive ||
    player.attacking ||
    game.mode !== 'play'
  )
    return;
  mountState.transition = {
    kind: 'on',
    elapsed: 0,
    duration: 0.75,
    from: player.model.root.position.clone(),
    startYaw: player.yaw,
  };
  activeHorse.solidCollider.setEnabled(false);
  activeHorse.state = 'idle';
  activeHorse.grazeWanted = 0;
  activeHorse.speed = activeHorse.turnRate = 0;
  player.teleport(activeHorse.position.x, activeHorse.position.z, activeHorse.yaw, activeHorse.position.y + 0.02);
  // a capsule as wide as the horse: centre height stays the same (0.15 + 0.7 = 0.5 + 0.35)
  player.collider.setHalfHeight(0.15);
  player.collider.setRadius(0.7);
  ride.isRiding = true;
  ride.wantsToDismount = false;
  setXrayOutlineVisible(false);
  if (Math.random() < 0.5) sfx.snort();
}

/** Step off on the near (left) side if there's room, else the right, behind or in front. */
export function dismount(away?: THREE.Vector3) {
  const activeHorse = horse,
    player = game.player;
  if (!activeHorse || !ride.isRiding) return;
  const left = new THREE.Vector3(Math.cos(activeHorse.yaw), 0, -Math.sin(activeHorse.yaw));
  const forward = new THREE.Vector3(Math.sin(activeHorse.yaw), 0, Math.cos(activeHorse.yaw));
  const candidates = [
    left.clone().multiplyScalar(1.3),
    left.clone().multiplyScalar(-1.3),
    forward.clone().multiplyScalar(-2.4),
    forward.clone().multiplyScalar(2.3),
  ];
  if (away) candidates.unshift(away.clone().setY(0).normalize().multiplyScalar(1.5));
  let spot: THREE.Vector3 | null = null;
  for (const offset of candidates) {
    const x = activeHorse.position.x + offset.x,
      z = activeHorse.position.z + offset.z;
    const y = floorAt(x, activeHorse.position.y + 1.6, z) ?? heightAt(x, z);
    if (Math.abs(y - activeHorse.position.y) > 0.8 || !hasStandingRoomAt(x, y, z, player.collider)) continue;
    spot = new THREE.Vector3(x, y, z);
    break;
  }
  if (!spot) {
    if (!away && player.alive) {
      ui.toast('No room to dismount here');
      ride.wantsToDismount = false;
      return;
    }
    spot = activeHorse.position.clone().addScaledVector(away ?? left, 1.3);
    spot.y = activeHorse.position.y;
  }
  const from = player.model.root.position.clone();
  ride.isRiding = false;
  ride.wantsToDismount = false;
  ride.gallopBlend = 0;
  player.collider.setHalfHeight(0.5);
  player.collider.setRadius(0.35);
  player.teleport(spot.x, spot.z, activeHorse.yaw, spot.y + 0.02);
  activeHorse.speed = Math.min(activeHorse.speed, 2);
  activeHorse.solidCollider.setEnabled(true);
  mountState.transition = { kind: 'off', elapsed: 0, duration: away ? 0.35 : 0.5, from, startYaw: activeHorse.yaw };
  setXrayOutlineVisible(true);
}

/** The see-through-walls silhouette would outline the legs through the horse's own body: off while riding. */
function setXrayOutlineVisible(visible: boolean) {
  game.player.model.root.traverse((object) => {
    if (object.userData.xray) object.visible = visible;
  });
}

/** Thrown from the saddle by a heavy blow (away: direction to fall toward). */
export function knockOff(away: THREE.Vector3) {
  dismount(away);
  if (horse) {
    horse.speed = 0;
    sfx.neigh();
  }
}
