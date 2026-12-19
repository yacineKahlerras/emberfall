// Particle effects for blows and pickups: sparks, puffs, debris, dust, explosions, streaks, twinkles, healing.
import * as THREE from 'three';
import { range, rng } from '../../core/math';
import { glowPool, solidPool, softPool, randomDirection } from './pools';
import { FIRE } from './palettes';
import { flashLight } from './lights';
import { shockwave } from './shockwave';

const scratchVelocity = new THREE.Vector3(),
  scratchPosition = new THREE.Vector3(),
  scratchOffset = new THREE.Vector3(),
  scratchColor = new THREE.Color();
const TWINKLE = new THREE.Color(5, 4, 1.8);

export const impactEffects = {
  /** Bright sparks when steel hits. */
  sparks(pos: THREE.Vector3, color = new THREE.Color(5, 3, 1.2), n = 18, speed = 9) {
    for (let i = 0; i < n; i++) {
      glowPool.spawn({
        pos,
        vel: randomDirection()
          .clone()
          .multiplyScalar(range(0.3, 1) * speed)
          .add(new THREE.Vector3(0, 2, 0)),
        life: range(0.2, 0.45),
        size: range(0.04, 0.09),
        color,
        gravity: 18,
        drag: 3,
      });
    }
  },
  /** Soft puff (slime splat, magic). */
  burst(pos: THREE.Vector3, color: THREE.Color, n = 24, speed = 5, size = 0.18, gravity = 6) {
    for (let i = 0; i < n; i++) {
      glowPool.spawn({
        pos,
        vel: randomDirection()
          .clone()
          .multiplyScalar(range(0.2, 1) * speed)
          .add(new THREE.Vector3(0, speed * 0.4, 0)),
        life: range(0.4, 0.9),
        size: range(size * 0.5, size),
        color,
        gravity,
        drag: 2.5,
      });
    }
  },
  /** Chunks that bounce on the ground (bones, wood, rock). */
  debris(pos: THREE.Vector3, color: THREE.Color, n = 10, speed = 6, size = 0.2) {
    for (let i = 0; i < n; i++) {
      const shade = color.clone().multiplyScalar(range(0.75, 1.15));
      solidPool.spawn({
        pos: pos.clone().add(randomDirection().clone().multiplyScalar(0.3)),
        vel: randomDirection()
          .clone()
          .multiplyScalar(range(0.4, 1) * speed)
          .add(new THREE.Vector3(0, speed * 0.6, 0)),
        life: range(1.5, 2.5),
        size: range(size * 0.5, size),
        color: shade,
        gravity: 22,
        drag: 0.4,
        floor: true,
      });
    }
  },
  dust(pos: THREE.Vector3, n = 6, color = new THREE.Color(0.55, 0.48, 0.38)) {
    for (let i = 0; i < n; i++) {
      solidPool.spawn({
        pos: pos.clone().add(new THREE.Vector3(range(-0.3, 0.3), 0.05, range(-0.3, 0.3))),
        vel: new THREE.Vector3(range(-1.5, 1.5), range(0.5, 1.5), range(-1.5, 1.5)),
        life: range(0.4, 0.7),
        size: range(0.1, 0.22),
        color,
        gravity: -0.5,
        drag: 3,
        spin: new THREE.Vector3(1, 1, 1),
      });
    }
  },
  /** Fireball impact: flash, flames, embers, smoke, a ring of heat. */
  explosion(pos: THREE.Vector3, radius = 3, color = FIRE) {
    flashLight(pos, color[1], radius * 4, 0.35);
    for (let i = 0; i < 22 + radius * 6; i++) {
      const direction = randomDirection().clone();
      glowPool.spawn({
        pos: pos.clone().addScaledVector(direction, rng() * 0.4),
        vel: direction.multiplyScalar(range(0.3, 1) * radius * 3).add(new THREE.Vector3(0, radius, 0)),
        life: range(0.25, 0.6),
        size: range(0.08, 0.2) * (0.6 + radius * 0.12),
        color: color[Math.floor(rng() * color.length)],
        gravity: -1,
        drag: 4,
      });
    }
    for (let i = 0; i < 14; i++)
      glowPool.spawn({
        pos,
        vel: randomDirection()
          .clone()
          .multiplyScalar(range(4, 10))
          .add(new THREE.Vector3(0, 5, 0)),
        life: range(0.6, 1.2),
        size: range(0.03, 0.06),
        color: new THREE.Color(5, 2.4, 0.6),
        gravity: 12,
        drag: 1,
      });
    // smoke: kept small and quick (the puffs are opaque, so big ones read as boulders up close)
    for (let i = 0; i < 5; i++)
      softPool.spawn({
        pos: scratchPosition.copy(pos).add(scratchOffset.set(range(-0.5, 0.5), range(0.2, 0.8), range(-0.5, 0.5))),
        vel: scratchVelocity.set(range(-1.2, 1.2), range(1.6, 3), range(-1.2, 1.2)),
        life: range(0.6, 0.9),
        size: range(0.16, 0.26) * (0.6 + radius * 0.12),
        color: scratchColor.setRGB(0.3, 0.27, 0.25),
        gravity: -0.3,
        drag: 1.4,
        grow: true,
      });
    shockwave(pos, radius * 1.2, color[0].clone().multiplyScalar(0.8));
  },
  /** Faint streak left behind a fast projectile. */
  streak(pos: THREE.Vector3, color: THREE.Color, size = 0.03, life = 0.16) {
    glowPool.spawn({ pos, life, size, color, drag: 0, spin: scratchPosition.set(0, 0, 0) });
  },
  /** A single twinkle (coins on the ground, loot). */
  twinkle(pos: THREE.Vector3, color = TWINKLE) {
    glowPool.spawn({
      pos,
      vel: scratchVelocity.set(0, 0.4, 0),
      life: 0.35,
      size: 0.05,
      color,
      drag: 2,
      spin: scratchPosition.set(0, 0, 0),
    });
  },
  heal(pos: THREE.Vector3) {
    for (let i = 0; i < 40; i++) {
      const angle = rng() * Math.PI * 2;
      glowPool.spawn({
        pos: pos.clone().add(new THREE.Vector3(Math.cos(angle) * 0.8, range(0, 1.8), Math.sin(angle) * 0.8)),
        vel: new THREE.Vector3(0, range(1, 3), 0),
        life: range(0.6, 1.2),
        size: range(0.05, 0.1),
        color: new THREE.Color(1, 4, 2),
        drag: 1,
      });
    }
  },
};
