// Particles near the player: embers rising from every fire, and spray and splashes from the town fountain.
import * as THREE from 'three';
import { rng } from '../core/math';
import { fireSpots } from '../world/structures';
import { fountainSpout, fountainSplash } from '../world/town';
import { fx } from '../game/fx';
import { game } from '../game/state';

let emberTimer = 0;
const splashPosition = new THREE.Vector3(); // fx.splash copies it

// embers rising from every fire
export function emitFireAndFountainParticles(realDt: number) {
  emberTimer -= realDt;
  if (emberTimer <= 0) {
    emberTimer = 0.05;
    const playerPosition = game.player.position;
    for (const spot of fireSpots) if (spot.distanceToSquared(playerPosition) < 3600 && rng() < 0.5) fx.ember(spot);
    if (fountainSpout.distanceToSquared(playerPosition) < 3600) {
      if (rng() < 0.6) fx.water(fountainSpout);
      for (const [splashX, splashY, splashZ, splashRadius] of fountainSplash)
        for (let i = 0; i < 3; i++) {
          const angle = rng() * Math.PI * 2;
          fx.splash(
            splashPosition.set(
              splashX + Math.sin(angle) * splashRadius,
              splashY,
              splashZ + Math.cos(angle) * splashRadius,
            ),
          );
        }
    }
  }
}
