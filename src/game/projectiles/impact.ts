// What happens when a projectile lands: the effect for its kind, splash damage around it, and a camera shake.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { range } from '../../core/math';
import { fx, feel, shockwave } from '../fx';
import { game, type Hittable } from '../state';
import { PROJECTILE_PALETTES } from './palettes';
import type { Projectile } from './types';

const burrowDirection = new THREE.Vector3();

/** Returns false when the projectile stays in the world (an arrow stuck in the ground), true when it is spent. */
export function resolveImpact(
  projectile: Projectile,
  where: THREE.Vector3,
  hitTarget: Hittable | null,
  hitChar = false,
) {
  if (!playImpactEffect(projectile, where, hitTarget, hitChar)) return false;
  applySplashDamage(projectile, where, hitTarget, hitChar);
  const playerDistance = game.player.position.distanceTo(where);
  if (playerDistance < 25 && projectile.splash > 0) feel.addShake(Math.max(0, 0.5 - playerDistance * 0.02));
  return true;
}

/** Explosion, debris or dust for the projectile's kind. An arrow that hit the ground sticks in it instead (returns false). */
function playImpactEffect(projectile: Projectile, where: THREE.Vector3, hitTarget: Hittable | null, hitChar: boolean) {
  const palette = PROJECTILE_PALETTES[projectile.kind];
  switch (projectile.kind) {
    case 'fire':
    case 'bolt':
    case 'arcane':
    case 'frost':
    case 'seed':
      fx.explosion(where, Math.max(1.2, projectile.splash), palette);
      sfx.boom();
      break;
    case 'rock':
      fx.debris(where, new THREE.Color(0x7c7770), 14, 7, 0.3);
      fx.dust(where, 12);
      shockwave(where, 4, new THREE.Color(1.5, 1.3, 1));
      sfx.slam();
      break;
    case 'bone':
      fx.debris(where, new THREE.Color(0xe6dcc4), 6, 4, 0.12);
      sfx.clang();
      break;
    case 'web':
      fx.burst(where, new THREE.Color(2, 2, 1.9), 16, 3, 0.1, 4);
      break;
    case 'arrow':
      if (!hitTarget && !hitChar) {
        // thunk: bury the head a little, kick up dust, shiver
        projectile.stuckTimeLeft = projectile.isDud ? 2.5 : 4;
        if (projectile.vel.lengthSq() > 1)
          projectile.model.position.addScaledVector(burrowDirection.copy(projectile.vel).normalize(), 0.12);
        projectile.restingRotation = projectile.model.quaternion.clone();
        fx.dust(where, 3);
        return false;
      }
      break;
  }
  return true;
}

function applySplashDamage(projectile: Projectile, where: THREE.Vector3, hitTarget: Hittable | null, hitChar: boolean) {
  // splash damage
  if (projectile.splash > 0) {
    if (projectile.owner === 'player') {
      for (const target of game.targets) {
        if (!target.canBeHit() || target === hitTarget) continue;
        const distance = Math.hypot(target.position.x - where.x, target.position.z - where.z) - target.radius;
        if (
          distance < projectile.splash &&
          Math.abs(target.position.y + target.height * 0.5 - where.y) < projectile.splash + target.height
        ) {
          const dir = new THREE.Vector3(target.position.x - where.x, 0, target.position.z - where.z).normalize();
          target.onHit({
            damage: Math.round(projectile.damage * 0.6 * range(0.9, 1.1)),
            dir,
            knock: 7,
            crit: false,
            heavy: true,
          });
        }
      }
    } else {
      const player = game.player;
      if (!hitChar && player.position.distanceTo(where) < projectile.splash + 0.4)
        player.takeDamage(Math.round(projectile.damage * 0.7), where, { ranged: true });
    }
  }
}
