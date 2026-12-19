// Placing the rider: riding the saddle's motion, and the mount and dismount moves.
import * as THREE from 'three';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../../core/math';
import { game } from '../../game/state';
import { ui } from '../../game/ui';
import { HORSE_NAME } from './constants';
import { horse } from './instance';
import { mountState, ride } from './ride-state';

let hasShownRidingTip = false;
let riderHeight = 0,
  prevSeatHeight = 0,
  seatVerticalSpeed = 0;
export function placeRider(dt: number) {
  const activeHorse = horse!,
    player = game.player,
    root = player.model.root;
  activeHorse.root.updateMatrixWorld(true);
  const seatPos = activeHorse.seat.getWorldPosition(new THREE.Vector3());
  // the rider rides the saddle's motion with a little give; the torso answers its bumps
  seatVerticalSpeed = lerp(seatVerticalSpeed, (seatPos.y - prevSeatHeight) / Math.max(dt, 1e-4), damp(20, dt));
  if (Math.abs(seatPos.y - prevSeatHeight) > 1) {
    seatVerticalSpeed = 0;
    riderHeight = seatPos.y;
  }
  prevSeatHeight = seatPos.y;
  riderHeight = lerp(riderHeight, seatPos.y, damp(28, dt));
  riderHeight = clamp(riderHeight, seatPos.y - 0.04, seatPos.y + 0.04);
  ride.torsoBounce = clamp(-seatVerticalSpeed * 0.035, -0.1, 0.1);
  seatPos.y = riderHeight + ride.gallopBlend * 0.05; // up off the seat at the gallop
  root.rotation.order = 'YXZ';
  if (mountState.transition) {
    mountState.transition.elapsed += dt;
    const progress = clamp(mountState.transition.elapsed / mountState.transition.duration, 0, 1),
      eased = progress * progress * (3 - 2 * progress);
    if (mountState.transition.kind === 'on') {
      root.position.lerpVectors(mountState.transition.from, seatPos, eased);
      root.position.y += Math.sin(Math.PI * progress) * 0.45;
      root.rotation.set(
        0,
        mountState.transition.startYaw + angleDelta(mountState.transition.startYaw, activeHorse.yaw) * eased,
        0,
      );
      ride.seatedBlend = smoothstep(0.25, 0.9, progress);
    } else {
      root.position.lerpVectors(mountState.transition.from, player.position, eased);
      root.position.y += Math.sin(Math.PI * progress) * 0.25;
      ride.seatedBlend = 1 - smoothstep(0.05, 0.75, progress);
    }
    if (progress >= 1) {
      if (mountState.transition.kind === 'on' && !hasShownRidingTip) {
        hasShownRidingTip = true;
        ui.toast(`Shift: gallop · C: walk · E: dismount · G: whistle for ${HORSE_NAME}`);
      }
      if (mountState.transition.kind === 'off') {
        root.rotation.set(0, player.yaw, 0);
        ride.seatedBlend = 0;
      }
      mountState.transition = null;
    }
    if (mountState.transition?.kind !== 'on') return;
  }
  if (!ride.isRiding) return;
  if (!mountState.transition) {
    ride.seatedBlend = 1;
    root.position.copy(seatPos);
    root.rotation.set(activeHorse.body.rotation.x * 0.45, activeHorse.yaw, activeHorse.body.rotation.z * 0.7);
  }
}
