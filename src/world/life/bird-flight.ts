/** Songbirds in the air: a startled flock takes off on curved paths to a new perch, flaps there and lands. */
import * as THREE from 'three';
import { heightAt } from '../layout';
import type { Bird, Flock } from './bird-flocks';

export function takeOffFlock(flock: Flock, threatFrom: THREE.Vector3) {
  const perch = flock.perches[Math.floor(Math.random() * flock.perches.length)];
  for (const bird of flock.birds) {
    // a curved escape: up and away from the threat, swinging round to the new perch
    const awayX = bird.x - threatFrom.x,
      awayZ = bird.z - threatFrom.z,
      awayLength = Math.hypot(awayX, awayZ) || 1;
    bird.fromX = bird.x;
    bird.fromY = bird.y;
    bird.fromZ = bird.z;
    const angle = Math.random() * 6.28,
      radius = Math.random() * 1.2;
    bird.toX = perch.x + Math.cos(angle) * radius;
    bird.toZ = perch.z + Math.sin(angle) * radius;
    bird.toY = perch.y > heightAt(perch.x, perch.z) + 1 ? perch.y : heightAt(bird.toX, bird.toZ);
    const midOut = 9 + Math.random() * 6;
    bird.midX = (bird.fromX + bird.toX) / 2 + (awayX / awayLength) * midOut + (Math.random() - 0.5) * 8;
    bird.midZ = (bird.fromZ + bird.toZ) / 2 + (awayZ / awayLength) * midOut + (Math.random() - 0.5) * 8;
    bird.midY = Math.max(bird.fromY, bird.toY) + 7 + Math.random() * 5;
    const pathLength =
      Math.hypot(bird.midX - bird.fromX, bird.midZ - bird.fromZ) +
      Math.hypot(bird.toX - bird.midX, bird.toZ - bird.midZ) +
      12;
    bird.flightDuration = pathLength / (7.5 + Math.random() * 2);
    bird.flightTime = 0;
    bird.takeOffDelay = Math.random() * 0.35;
    bird.flying = 1;
  }
  flock.calmTimer = 4;
}

/** A bird's pose this frame, written by the flying and perched steps. */
export interface BirdPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  flap: number;
}

/** Fly a bird along its path: a quadratic bezier from -> mid -> to, eased so they burst off and flare to land. */
export function flyBird(bird: Bird, pose: BirdPose, dt: number) {
  bird.flightTime += dt;
  const progress = Math.min(1, Math.max(0, (bird.flightTime - bird.takeOffDelay) / bird.flightDuration));
  // quadratic bezier a -> m -> b, eased so they burst off and flare to land
  const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
  const remaining = 1 - eased;
  pose.x = remaining * remaining * bird.fromX + 2 * remaining * eased * bird.midX + eased * eased * bird.toX;
  pose.y = remaining * remaining * bird.fromY + 2 * remaining * eased * bird.midY + eased * eased * bird.toY;
  pose.z = remaining * remaining * bird.fromZ + 2 * remaining * eased * bird.midZ + eased * eased * bird.toZ;
  const tangentX = 2 * remaining * (bird.midX - bird.fromX) + 2 * eased * (bird.toX - bird.midX),
    tangentZ = 2 * remaining * (bird.midZ - bird.fromZ) + 2 * eased * (bird.toZ - bird.midZ),
    tangentY = 2 * remaining * (bird.midY - bird.fromY) + 2 * eased * (bird.toY - bird.midY);
  if (progress > 0) {
    pose.yaw = Math.atan2(tangentX, tangentZ);
    pose.pitch = -Math.atan2(tangentY, Math.hypot(tangentX, tangentZ)) * 0.6;
  }
  pose.flap = progress > 0 && progress < 1 ? 1 : 0;
  if (progress >= 1) {
    bird.x = bird.toX;
    bird.y = bird.toY;
    bird.z = bird.toZ;
    bird.flying = 0;
    bird.yaw = pose.yaw;
  }
}

/** A perched bird: pecking and the odd hop. */
export function peckAndHop(bird: Bird, pose: BirdPose, dt: number) {
  // pecking and the odd hop
  bird.peckTimer -= dt;
  if (bird.peckTimer < 0) {
    bird.peckTimer = 0.6 + Math.random() * 2.5;
    if (Math.random() < 0.4) {
      const hopYaw = bird.yaw + (Math.random() - 0.5) * 2;
      bird.yaw = hopYaw;
      if (bird.y - heightAt(bird.x, bird.z) < 0.5) {
        bird.x += Math.sin(hopYaw) * 0.25;
        bird.z += Math.cos(hopYaw) * 0.25;
        bird.y = heightAt(bird.x, bird.z);
      }
      bird.hopTimer = 0.18;
    }
  }
  bird.hopTimer = Math.max(0, bird.hopTimer - dt);
  pose.y += Math.sin((bird.hopTimer / 0.18) * Math.PI) * 0.07;
  pose.pitch = bird.peckTimer < 0.25 ? 0.6 : 0;
}
