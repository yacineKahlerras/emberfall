// The end of a rest: waking healed with the flask full and the game saved, then handing control back.
import * as THREE from 'three';
import { input } from '../../core/input';
import { sfx, music } from '../../core/audio';
import { fx, damageNumber, flashLight } from '../fx';
import { game } from '../state';
import { ui } from '../ui';
import { camOverride } from '../camera';
import { refillPotions, progress } from '../progress';
import { saveGame } from '../save';
import { resetCamps } from '../../actors/enemies';
import { setTimeOfDay } from '../../world/atmosphere';
import { REST_CHOICES } from './fire-data';
import { layDownSword } from './sword';
import { restState, restUi, setPhase } from './state';

export function wake() {
  const player = game.player,
    choice = REST_CHOICES[restState.choice];
  setTimeOfDay(choice.untilTime);
  player.heal(999);
  const isRefilled = progress.potions < progress.maxPotions;
  refillPotions();
  // like a night at a shrine: the fallen stir in their camps while you sleep
  resetCamps();
  fx.heal(player.position);
  sfx.heal();
  music.stinger('rest');
  if (isRefilled) damageNumber(player.position.clone().add(new THREE.Vector3(0, 2.6, 0)), 'Flask refilled', 'heal');
  const isHealed = restState.hpBefore < player.maxHp - 0.5;
  ui.toast(`You rest until ${choice.word}. ${isHealed ? 'Your wounds have healed.' : 'You feel refreshed.'}`);
  saveGame(true);
  if (restState.fire)
    flashLight(restState.fire.pos.clone().setY(restState.fire.pos.y + 0.6), new THREE.Color(1, 0.6, 0.25), 8, 0.8);
  setPhase('wake');
}

export function finish() {
  const player = game.player;
  player.restSitAmount = 0;
  if (restState.isSwordDown) layDownSword(false);
  document.body.classList.remove('resting');
  if (restUi.veil) restUi.veil.style.opacity = '0';
  restUi.menu?.classList.add('hidden');
  restState.phase = 'off';
  restState.cameraBlend = camOverride.weight; // ease out the rest of the way
  if (game.mode === 'dialog') game.mode = 'play';
  input.requestLock();
}
