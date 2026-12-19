// A swing in progress: lunge and spin the body, whoosh, land the blade's hits, cast spells,
// and chain into the next combo move or finish.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { clamp, rng } from '../../core/math';
import { fx, shockwave, FIRE } from '../../game/fx';
import { playerStrike } from '../../game/combat';
import { COMBO, MOVES, type Move, type MoveName } from './moves';
import { updateEmberBoltCast } from './ember-bolt';
import { updateFlameNovaCast } from './nova';
import type { AttackState, PlayerFrame } from './types';
import type { Player } from './player';

export function updateAttack(player: Player, frame: PlayerFrame, dt: number) {
  const attack = player.attackState!,
    move = MOVES[attack.move];
  attack.time += dt;
  const progress = attack.time / move.duration;
  const facing = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const [lungeStart, lungeEnd] = move.lungeWindow ?? [0.2, 0.5];
  frame.targetVelocity = facing
    .multiplyScalar(progress > lungeStart && progress < lungeEnd ? move.lungeSpeed : 0)
    .add(frame.wishDirection.clone().multiplyScalar(attack.move === 'whirl' ? 3 : 0.6));
  frame.acceleration = 18;
  if (move.spinAngle && move.spinWindow) {
    const spinProgress = clamp((progress - move.spinWindow[0]) / (move.spinWindow[1] - move.spinWindow[0]), 0, 1);
    player.spinOffset =
      move.spinAngle * (attack.move === 'whirl' ? spinProgress : spinProgress * spinProgress * (3 - 2 * spinProgress));
  }
  if (!attack.hasWhooshed && progress > (move.hitTimes[0] ?? 0.4) - 0.15) {
    attack.hasWhooshed = true;
    sfx.swoosh(move.heavy ? 0.7 : 1 + (player.comboIndex % 3) * 0.1);
  }
  if (attack.move === 'whirl' && Math.floor(attack.time * 7) !== Math.floor((attack.time - dt) * 7))
    sfx.swoosh(0.8 + rng() * 0.3);
  landBladeHits(player, attack, move, progress);
  // spells
  updateEmberBoltCast(player, attack, progress);
  updateFlameNovaCast(player, attack, progress);
  // chain into the next combo move as soon as the swing allows it
  const wish = frame.wishDirection;
  if (
    (attack.isNextQueued && progress >= move.chainFrom && COMBO.includes(attack.move as MoveName)) ||
    (attack.isNextQueued && attack.move === 'dash' && progress >= move.chainFrom)
  ) {
    player.startNextComboMove(
      wish.lengthSq() ? wish : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)),
    );
  } else if (attack.time >= move.duration) {
    if (player.isPlunging) {
      /* wait for landing */ attack.time = move.duration * 0.5;
    } else {
      player.attackState = null;
      player.comboResetTimer = 0.7;
      player.swordTrail.color.copy(
        player.swordName === 'Emberblade' ? new THREE.Color(4, 1.7, 0.5) : new THREE.Color(0.7, 1.1, 2.0),
      );
    }
  }
}

/** Blade connects: one strike per hit time passed this frame; heavy blows also shake the ground. */
function landBladeHits(player: Player, attack: AttackState, move: Move, progress: number) {
  while (attack.hitIndex < move.hitTimes.length && progress >= move.hitTimes[attack.hitIndex]) {
    attack.hitIndex++;
    const hits = playerStrike(player.position, player.yaw + player.spinOffset, move, player.totalDamageMultiplier);
    if (hits) {
      sfx.hit(move.heavy);
      player.comboHits += hits;
      player.comboHitsTimer = 2.2;
    }
    if (move.heavy) {
      const at = player.position
        .clone()
        .add(new THREE.Vector3(Math.sin(player.yaw) * 2.2, 0, Math.cos(player.yaw) * 2.2));
      fx.dust(at, 12);
      shockwave(at, attack.move === 'heavy' ? 6 : 4, attack.move === 'heavy' ? FIRE[1].clone() : undefined);
      if (attack.move === 'heavy') {
        fx.explosion(at, 2.2);
        sfx.boom();
        playerStrike(
          player.position,
          player.yaw,
          { damage: 18, reach: 4.6, arc: Math.PI, knock: 12, heavy: true },
          player.totalDamageMultiplier,
        );
      }
    }
  }
}
