// Particle effects for fire, smoke, water and ash: embers, chimney smoke, splashes, flames, crumbling corpses.
import * as THREE from 'three';
import { range, rng } from '../../core/math';
import { glowPool, solidPool, softPool, waterPool } from './pools';
import { FIRE } from './palettes';

const scratchVelocity = new THREE.Vector3(),
  scratchPosition = new THREE.Vector3(),
  scratchColor = new THREE.Color();
// fixed colours of the steady emitters (spawn copies them, so they can be shared)
const EMBER_COLOR = new THREE.Color(4, 1.6, 0.4),
  SPLASH_COLOR = new THREE.Color(1.3, 1.7, 2),
  SPOUT_COLOR = new THREE.Color(1.1, 1.6, 2.2);

export const elementEffects = {
  ember(pos: THREE.Vector3) {
    glowPool.spawn({
      pos: scratchPosition.set(pos.x + range(-0.2, 0.2), pos.y, pos.z + range(-0.2, 0.2)),
      vel: scratchVelocity.set(range(-0.3, 0.3), range(1, 2.5), range(-0.3, 0.3)),
      life: range(0.8, 1.8),
      size: range(0.025, 0.05),
      color: EMBER_COLOR,
      gravity: -0.5,
      drag: 0.5,
    });
  },
  /** Chimney smoke: soft puffs that grow, drift with the wind and fade. */
  smoke(pos: THREE.Vector3) {
    const grey = range(0.78, 0.92);
    softPool.spawn({
      pos: pos.clone().add(new THREE.Vector3(range(-0.15, 0.15), 0, range(-0.15, 0.15))),
      vel: new THREE.Vector3(range(0.3, 0.7), range(0.8, 1.3), range(-0.2, 0.2)),
      life: range(2.5, 3.5),
      size: range(0.18, 0.3),
      color: new THREE.Color(grey, grey, grey * 1.02),
      gravity: -0.05,
      drag: 0.15,
      spin: new THREE.Vector3(0.2, 0.3, 0.1),
      grow: true,
    });
  },
  /** Fountain droplets arcing out of the spout. */
  /** Small splash/mist off a water surface. */
  splash(pos: THREE.Vector3) {
    const angle = rng() * Math.PI * 2,
      speed = range(0.3, 0.9);
    waterPool.spawn({
      pos,
      vel: scratchVelocity.set(Math.cos(angle) * speed, range(0.8, 2), Math.sin(angle) * speed),
      life: range(0.35, 0.6),
      size: range(0.03, 0.06),
      color: SPLASH_COLOR,
      gravity: 9,
      drag: 0.4,
    });
  },
  water(pos: THREE.Vector3) {
    const angle = rng() * Math.PI * 2,
      speed = range(1.2, 1.8);
    waterPool.spawn({
      pos,
      vel: scratchVelocity.set(Math.cos(angle) * speed, range(2.5, 3.5), Math.sin(angle) * speed),
      life: 0.9,
      size: range(0.04, 0.07),
      color: SPOUT_COLOR,
      gravity: 9,
      drag: 0.1,
    });
  },
  /** Licking flames: bright cores that rise, shrink and cool from yellow to deep red. */
  fire(pos: THREE.Vector3, n = 3, spread = 0.2, size = 0.16, color = FIRE) {
    for (let i = 0; i < n; i++) {
      const flameColor = color[Math.floor(rng() * color.length)];
      glowPool.spawn({
        pos: pos
          .clone()
          .add(new THREE.Vector3(range(-spread, spread), range(-spread, spread) * 0.5, range(-spread, spread))),
        vel: new THREE.Vector3(range(-0.5, 0.5), range(1.2, 2.8), range(-0.5, 0.5)),
        life: range(0.2, 0.45),
        size: range(size * 0.4, size * 0.8),
        color: flameColor,
        gravity: -2,
        drag: 2,
      });
    }
  },
  /** Dissolving corpse: an ember or a flake of ash lifting off a body. */
  ash(pos: THREE.Vector3, hot: THREE.Color, size = 1) {
    if (rng() < 0.6) {
      glowPool.spawn({
        pos,
        vel: scratchVelocity.set(range(-0.4, 0.4), range(1.2, 2.6), range(-0.4, 0.4)),
        life: range(0.7, 1.4),
        size: range(0.025, 0.055) * size,
        color: hot,
        gravity: -1.2,
        drag: 0.8,
      });
    } else {
      const grey = range(0.12, 0.22);
      solidPool.spawn({
        pos,
        vel: scratchVelocity.set(range(-0.5, 0.5), range(0.6, 1.6), range(-0.5, 0.5)),
        life: range(0.8, 1.4),
        size: range(0.04, 0.08) * size,
        color: scratchColor.setRGB(grey, grey * 0.95, grey * 0.9),
        gravity: -0.6,
        drag: 1.2,
        spin: scratchPosition.set(range(-6, 6), range(-6, 6), range(-6, 6)),
      });
    }
  },
  /** The last of a crumbling body: a low ring of embers and a flurry of ash flakes. */
  ashPuff(pos: THREE.Vector3, hot: THREE.Color, n = 6, size = 1) {
    for (let i = 0; i < n * 3; i++) {
      const angle = rng() * Math.PI * 2,
        speed = range(0.8, 2.4) * size;
      glowPool.spawn({
        pos,
        vel: scratchVelocity.set(Math.cos(angle) * speed, range(0.6, 2.2), Math.sin(angle) * speed),
        life: range(0.5, 1.1),
        size: range(0.03, 0.06) * size,
        color: hot,
        gravity: -0.8,
        drag: 2.5,
      });
    }
    for (let i = 0; i < n * 2; i++) {
      const grey = range(0.1, 0.2);
      solidPool.spawn({
        pos: scratchPosition
          .copy(pos)
          .add(scratchVelocity.set(range(-0.4, 0.4) * size, range(0, 0.3), range(-0.4, 0.4) * size)),
        vel: scratchVelocity.set(range(-0.8, 0.8), range(0.8, 2), range(-0.8, 0.8)),
        life: range(0.8, 1.4),
        size: range(0.04, 0.08) * size,
        color: scratchColor.setRGB(grey, grey * 0.95, grey * 0.9),
        gravity: -0.4,
        drag: 1.5,
      });
    }
  },
};
