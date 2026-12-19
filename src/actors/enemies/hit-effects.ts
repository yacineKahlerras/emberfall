// What a hit looks and sounds like on each kind of enemy (bone chips, blood, sap, sparks), and how far it shoves them.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { FROST, VENOM, fx } from '../../game/fx';
import type { HitInfo } from '../../game/state';
import type { Enemy } from './enemy';

export function playHitEffects(enemy: Enemy, hitPosition: THREE.Vector3, info: HitInfo) {
  const kind = enemy.kind;
  if (kind === 'slime') {
    fx.burst(hitPosition, enemy.slimeParts!.color.clone().multiplyScalar(2.5), 14, 4, 0.12);
    sfx.squish();
    enemy.knockback.addScaledVector(info.dir, info.knock * 1.3);
    enemy.verticalSpeed = 4;
  } else if (kind === 'bandit' || kind === 'banditArcher' || kind === 'chief') {
    fx.burst(hitPosition, new THREE.Color(1.5, 0.15, 0.1), 12, 4, 0.09, 10);
    if (kind === 'chief') {
      fx.sparks(hitPosition, undefined, 10);
      sfx.clang();
    } else sfx.hit();
    enemy.knockback.addScaledVector(info.dir, info.knock * (kind === 'chief' ? 0.1 : 1));
  } else if (kind === 'ghoul') {
    fx.burst(hitPosition, new THREE.Color(0.6, 1.0, 0.25), 12, 4, 0.1, 10);
    fx.debris(hitPosition, new THREE.Color(0x7d8a6a), 3, 4, 0.1);
    sfx.squish();
    enemy.knockback.addScaledVector(info.dir, info.knock * 1.1);
  } else if (kind === 'wraith' || kind === 'lich') {
    fx.burst(hitPosition, FROST[2], 16, 5, 0.12, -1);
    sfx.clang();
    enemy.knockback.addScaledVector(info.dir, info.knock * (kind === 'lich' ? 0.06 : 0.8));
  } else if (kind === 'skeleton' || kind === 'shieldSkel' || kind === 'archer' || kind === 'mage') {
    fx.sparks(hitPosition, undefined, 16);
    fx.debris(hitPosition, new THREE.Color(0xe8e2d0), 3, 4, 0.12);
    sfx.impact('bone', !!info.heavy);
    enemy.knockback.addScaledVector(info.dir, info.knock);
  } else if (kind === 'wolf' || kind === 'spider' || kind === 'spiderling') {
    fx.burst(
      hitPosition,
      kind === 'wolf' ? new THREE.Color(1.6, 0.2, 0.15) : VENOM[1].clone().multiplyScalar(0.6),
      12,
      4,
      0.1,
      10,
    );
    sfx.hit();
    enemy.knockback.addScaledVector(info.dir, info.knock * 1.1);
  } else if (kind === 'treant') {
    fx.debris(hitPosition, new THREE.Color(0x5a4030), 5, 5, 0.18);
    fx.burst(hitPosition, new THREE.Color(0.5, 1.6, 0.3), 10, 4, 0.1, 6);
    sfx.impact('wood', true);
    enemy.knockback.addScaledVector(info.dir, info.knock * 0.06);
  } else {
    fx.sparks(hitPosition, kind === 'brood' ? VENOM[0] : new THREE.Color(5, 2.5, 0.8), 22, 10);
    fx.debris(hitPosition, new THREE.Color(kind === 'brood' ? 0x2a1a2e : 0x7c7770), 4, 5, 0.25);
    sfx.clang();
    enemy.knockback.addScaledVector(info.dir, info.knock * 0.08);
  }
}
