// The first step of each frame: read the movement keys relative to the camera, and work out what the knight may do.
import * as THREE from 'three';
import { input } from '../../core/input';
import { game } from '../../game/state';
import { ride } from '../horse';
import { updateSwimState } from './swim';
import type { PlayerFrame } from './types';
import type { Player } from './player';

export function readControls(player: Player): PlayerFrame {
  const camYaw = game.cameraYaw;
  const cameraForward = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
  const cameraRight = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw));
  const canAct = game.mode === 'play' && player.alive && !player.isHandsBusy;
  const isRiding = ride.isRiding;
  const canActOnFoot = canAct && !isRiding; // on horseback: no rolls, blocks, flask, abilities or combos
  updateSwimState(player, isRiding);
  // swimming or hauling up a ledge: no rolls, blocks, flask, abilities or combos either
  const canFight = canActOnFoot && !player.isSwimming && !player.mantleState;
  const wishDirection = new THREE.Vector3();
  let moveAmount = 0;
  if (canAct) {
    const axis = input.moveAxis;
    wishDirection.addScaledVector(cameraForward, axis.y).addScaledVector(cameraRight, axis.x);
    moveAmount = Math.min(1, Math.hypot(axis.x, axis.y));
  }
  if (wishDirection.lengthSq() > 0) wishDirection.normalize();
  const aimDirection = wishDirection.lengthSq() ? wishDirection.clone() : cameraForward.clone();
  return {
    cameraForward,
    cameraRight,
    canAct,
    isRiding,
    canActOnFoot,
    canFight,
    wishDirection,
    moveAmount,
    aimDirection,
    isBusy: false, // set by Player.update once the timers have ticked
    isRunHeld: false, // set by updateGroundSpeed
    targetVelocity: new THREE.Vector3(), // set by updateGroundSpeed
    acceleration: 0, // set by updateGroundSpeed
  };
}
