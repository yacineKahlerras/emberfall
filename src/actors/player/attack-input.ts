// The attack button (left mouse / F): a tap swings the next combo move, a hold charges a heavy blow or whirlwind,
// in the air it plunges, and at a sprint it dashes.
import { input, rumble } from '../../core/input';
import { sfx } from '../../core/audio';
import { fx, flashLight, FIRE } from '../../game/fx';
import { heightAt } from '../../world/layout';
import { MOVES } from './moves';
import { CHARGE_FULL_TIME, CHARGE_START_TIME } from './constants';
import type { PlayerFrame } from './types';
import type { Player } from './player';

export function updateAttackButton(player: Player, frame: PlayerFrame, dt: number) {
  // --- Attack button: tap = combo, hold = charge ---
  const isAttackDown = frame.canFight && (input.isDown('Mouse0') || input.isDown('KeyF'));
  const isAttackPressed = frame.canFight && (input.pressed('Mouse0') || input.pressed('KeyF'));
  if (isAttackPressed && !player.rollState && !player.leapState && !player.drinkState && player.blockAmount === 0) {
    if (player.attackState) {
      if (player.attackState.time > MOVES[player.attackState.move].duration * 0.2)
        player.attackState.isNextQueued = true;
    } else if (!player.isGrounded && player.position.y - heightAt(player.position.x, player.position.z) > 0.8) {
      // air attack: plunge straight down
      player.isPlunging = true;
      player.verticalVelocity = -22;
      player.attackState = {
        move: 'overhead',
        time: 0.2,
        hitIndex: 1,
        isNextQueued: false,
        hasWhooshed: true,
        spinStart: 0,
      };
      sfx.swoosh(0.6);
    } else if (player.isSprinting) {
      player.startMove('dash', frame.aimDirection);
      player.comboIndex = 1;
    } else {
      player.attackHeldTime = 0;
    }
  }
  if (player.attackHeldTime >= 0) {
    player.attackHeldTime += dt;
    if (!isAttackDown || !frame.canAct || player.isSwimming) {
      // released: a tap fires the next combo move; a held charge unleashes it
      if (player.charge >= 1) player.startMove('whirl', frame.aimDirection);
      else if (player.charge > 0.3) player.startMove('heavy', frame.aimDirection);
      else if (!player.attackState) player.startNextComboMove(frame.aimDirection);
      if (player.charge > 0.3) {
        player.comboIndex = 0;
        player.swordTrail.color.setRGB(5, 2, 0.5);
      }
      player.attackHeldTime = -1;
      player.charge = 0;
      player.isChargeFull = false;
    } else if (player.attackHeldTime > CHARGE_START_TIME) {
      const before = player.charge;
      player.charge = Math.min(1, (player.attackHeldTime - CHARGE_START_TIME) / (CHARGE_FULL_TIME - CHARGE_START_TIME));
      if (Math.floor(player.charge * 6) > Math.floor(before * 6)) sfx.charge(player.charge);
      if (player.charge >= 1 && !player.isChargeFull) {
        player.isChargeFull = true;
        sfx.upgrade();
        rumble(0, 0.5, 80);
        flashLight(player.bladeTipWorld, FIRE[1], 10, 0.4);
        fx.burst(player.bladeTipWorld, FIRE[0], 20, 4, 0.12, -1);
      }
    }
  }
}
