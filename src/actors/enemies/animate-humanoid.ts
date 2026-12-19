// Animating a two-legged enemy (skeletons, bandits, ghouls, spirits, golem, treant): attack swings,
// camp poses, snoring, floating spirits, hit flashes and boss embers.
import * as THREE from 'three';
import { range, rng } from '../../core/math';
import { FROST, VENOM, fx } from '../../game/fx';
import { Snore } from '../../game/schedule';
import { game } from '../../game/state';
import { IDLE_POSE, SWINGS, samplePose, type Humanoid, type Pose } from '../humanoid';
import { campUpperBodyPose } from './camp/pose';
import type { Enemy } from './enemy';

const _snorePosition = new THREE.Vector3(),
  _snoreOffset = new THREE.Vector3();

export function animateHumanoid(enemy: Enemy, humanoid: Humanoid, dt: number) {
  const { action, actionWeight, nod, talk } = pickUpperBodyAction(enemy, dt);
  const isArcher = enemy.kind === 'archer';
  humanoid.update(dt, {
    sit: enemy.sitAmount,
    sitY: enemy.campSeat ? enemy.campSeat.seatHeight - enemy.position.y : 0.44,
    nod,
    talk,
    speak: talk * 0.7,
    speed: enemy.state === 'dead' ? 0 : Math.min(enemy.currentSpeed, 8),
    grounded: true,
    action,
    actionWeight,
    hurt: enemy.state === 'stagger' ? 0.8 + Math.sin(enemy.timeInState * 8) * 0.2 : enemy.hurtAmount,
    dead: enemy.state === 'dead' ? enemy.timeDead : undefined,
    combat: !isArcher && !enemy.isBoss && enemy.state !== 'idle',
    block: enemy.kind === 'shieldSkel' && (enemy.state === 'chase' || enemy.state === 'alert') ? 1 : 0,
  });
  // a sleeper's "z z"
  if (enemy.campActivity === 'sleep' && enemy.sitAmount > 0.7 && enemy.state === 'idle') {
    enemy.snore ??= new Snore();
    enemy.snore.update(dt, humanoid.head.getWorldPosition(_snorePosition).add(_snoreOffset.set(0.15, 0.35, 0)));
  } else enemy.snore?.update(dt, null);
  // spirits float above the ground and sway
  if (enemy.kind === 'wraith' || enemy.kind === 'lich') {
    const swayPhase = game.time * 1.6 + enemy.home.x;
    humanoid.root.position.y = (enemy.kind === 'wraith' ? 0.45 : 0.25) + Math.sin(swayPhase) * 0.12;
    if (enemy.alive && rng() < 0.3)
      fx.fire(
        enemy.position.clone().add(new THREE.Vector3(range(-0.3, 0.3), range(0.1, 0.6), range(-0.3, 0.3))),
        1,
        0.05,
        0.12,
        FROST,
      );
  }
  if (enemy.hitFlashTimer > 0) humanoid.flash(0xffffff, 2.5);
  else if (enemy.state !== 'windup' && enemy.state !== 'dormant') humanoid.flash(0, 0);
  if (enemy.kind === 'golem' && enemy.isEnraged) {
    if (rng() < 0.3)
      fx.fire(
        enemy.position.clone().add(new THREE.Vector3(range(-0.8, 0.8), range(1.5, 4), range(-0.8, 0.8))),
        1,
        0.1,
        0.2,
      );
  }
  if (enemy.kind === 'treant' && enemy.state !== 'dead' && rng() < 0.08)
    fx.fire(
      enemy.position.clone().add(new THREE.Vector3(range(-1.5, 1.5), range(3, 6), range(-1.5, 1.5))),
      1,
      0.2,
      0.12,
      VENOM,
    );
}

/** The pose blended over walking: an attack swing, the boss roar, rising from a grave, or a camp activity. */
function pickUpperBodyAction(enemy: Enemy, dt: number) {
  const attack = enemy.currentAttack;
  let action: Pose | null = null;
  let actionWeight = 0;
  if (attack && attack.swing && (enemy.state === 'windup' || enemy.state === 'strike' || enemy.state === 'recover')) {
    // windup plays the swing up to its peak, strike to 90%, recover the last 10%
    const swingPeak = attack.swingPeak ?? 0.4;
    let swingProgress = 0;
    if (enemy.state === 'windup') swingProgress = Math.min(1, enemy.timeInState / attack.windup) * swingPeak;
    else if (enemy.state === 'strike')
      swingProgress = swingPeak + Math.min(1, enemy.timeInState / attack.strike) * (1 - swingPeak) * 0.9;
    else swingProgress = 0.9 + Math.min(1, enemy.timeInState / attack.recover) * 0.1;
    action = samplePose(SWINGS[attack.swing], swingProgress, IDLE_POSE);
    actionWeight = 1;
  } else if (enemy.state === 'intro') {
    action = samplePose(SWINGS.roar, Math.min(1, enemy.timeInState / 2.4), IDLE_POSE);
    actionWeight = 1;
  } else if (enemy.state === 'rise') {
    action = samplePose(SWINGS.roar, 0.3 + enemy.riseProgress * 0.5, IDLE_POSE);
    actionWeight = 1 - enemy.riseProgress * 0.6;
  }
  let nod = 0,
    talk = 0;
  if (enemy.state !== 'idle') {
    enemy.sitAmount = Math.max(0, enemy.sitAmount - dt * 4);
    if (enemy.campActivity) enemy.campActivity = null;
  }
  if (!action && enemy.sitAmount + (enemy.campActivity ? 1 : 0) > 0) {
    const campPose = campUpperBodyPose(enemy, dt);
    if (campPose) {
      action = campPose.pose;
      actionWeight = campPose.weight;
      nod = campPose.nod;
      talk = campPose.talk;
    }
  }
  return { action, actionWeight, nod, talk };
}
