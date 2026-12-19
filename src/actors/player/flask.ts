// The healing flask (Digit4 / H): start a drink, pour the heal in over its second, show the flask in hand.
import * as THREE from 'three';
import { input } from '../../core/input';
import { sfx } from '../../core/audio';
import { clamp, range, rng } from '../../core/math';
import { fx, damageNumber } from '../../game/fx';
import { usePotion } from '../../game/progress';
import type { PlayerFrame } from './types';
import type { Player } from './player';

export function updateFlask(player: Player, frame: PlayerFrame, dt: number) {
  // --- Healing flask ---
  if (frame.canFight && (input.pressed('Digit4') || input.pressed('KeyH')) && !frame.isBusy && player.isGrounded) {
    if (player.hp >= player.maxHp)
      damageNumber(player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), 'Already healthy', 'info');
    else if (!usePotion())
      damageNumber(player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), 'No potions left', 'info');
    else {
      player.drinkState = { time: 0, healedSoFar: 0 };
      player.charge = 0;
      player.attackHeldTime = -1;
      sfx.drink();
    }
  }
  if (player.drinkState) {
    const drink = player.drinkState;
    drink.time += dt;
    // the heal pours in over 0.4 s once the flask is at the lips
    const totalHeal = player.maxHp * 0.4;
    const healedByNow = clamp((drink.time - 0.5) / 0.4, 0, 1) * totalHeal;
    if (healedByNow > drink.healedSoFar) {
      const before = player.hp;
      player.hp = Math.min(player.maxHp, player.hp + (healedByNow - drink.healedSoFar));
      drink.healedSoFar = healedByNow;
      if (player.hp > before && rng() < 0.5)
        fx.burst(
          player.position.clone().add(new THREE.Vector3(range(-0.4, 0.4), range(0.3, 1.8), range(-0.4, 0.4))),
          new THREE.Color(1, 4, 1.6),
          2,
          1.5,
          0.06,
          -3,
        );
    }
    if (drink.time >= 0.5 && drink.time - dt < 0.5) {
      fx.heal(player.position);
      damageNumber(player.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `+${Math.round(totalHeal)}`, 'heal');
    }
    if (drink.time >= 1.05) player.drinkState = null;
  }
  if (player.flaskModel) player.flaskModel.visible = !!player.drinkState;
}
