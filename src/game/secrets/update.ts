// Per frame: hidden spots glint when the player is near, found ones play their reveal, freed spirits fly.
import type * as THREE from 'three';
import { game } from '../state';
import { secrets, type Secret } from './registry';
import { releaseSpirit, updateSpirits } from './spirits';

let clock = 0;

export function updateSecrets(dt: number) {
  clock += dt;
  const playerPosition = game.player?.position;
  for (const secret of secrets) {
    if (!secret.found) {
      // a glint every few seconds, only when you're near enough to care
      if (
        secret.glint &&
        playerPosition &&
        Math.abs(secret.pos.x - playerPosition.x) < 45 &&
        Math.abs(secret.pos.z - playerPosition.z) < 45
      )
        updateGlint(secret, secret.glint);
      continue;
    }
    if (secret.liftTime < 0) continue;
    animateReveal(secret, dt);
  }
  updateSpirits(dt);
}

function updateGlint(secret: Secret, glint: THREE.Sprite) {
  const cycleTime = (clock + secret.glintPhase) % 3.4;
  const glintStrength = cycleTime < 0.5 ? Math.sin((cycleTime / 0.5) * Math.PI) : 0;
  glint.material.opacity = glintStrength;
  glint.scale.setScalar(0.25 + glintStrength * 0.45);
  glint.material.rotation = clock * 2;
}

/** The stone tips over (or the capstone hops back on top), then the spirit is released. */
function animateReveal(secret: Secret, dt: number) {
  secret.liftTime += dt;
  const progress = Math.min(1, secret.liftTime / 0.55);
  const eased = 1 - Math.pow(1 - progress, 3);
  if (secret.kind === 'stone') {
    secret.movingPart.rotation.z = -2.2 * eased;
    secret.movingPart.position.y = Math.sin(progress * Math.PI) * 0.25 + 0.05 * eased;
  } else {
    const top = secret.movingPart.userData.top + 0.11;
    secret.movingPart.position.set(
      1.1 * (1 - eased),
      0.3 + (top - 0.3) * eased + Math.sin(progress * Math.PI) * 0.5,
      0.25 * (1 - eased),
    );
    secret.movingPart.rotation.set(0, 0.6 * eased, 0.5 * (1 - eased));
  }
  if (secret.glint) secret.glint.visible = false;
  if (progress >= 1) {
    secret.liftTime = -1;
    releaseSpirit(secret);
  }
}
