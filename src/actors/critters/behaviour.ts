// Where an animal goes this frame: wander and graze at home, flee the player, follow (the dog), or fly (pigeons).
import * as THREE from 'three';
import { angleDelta, damp, range, rng } from '../../core/math';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import type { Critter } from './critter';

const toPlayer = new THREE.Vector3(),
  forward = new THREE.Vector3();

export function moveCritter(critter: Critter, dt: number) {
  critter.animTime += dt;
  const playerPos = game.player.position;
  toPlayer.set(playerPos.x - critter.pos.x, 0, playerPos.z - critter.pos.z);
  const dist = toPlayer.length();
  let speed = 0;
  let direction: THREE.Vector3 | null = null;

  if (
    critter.kind === 'pigeon' &&
    (critter.flightAmount > 0 || (dist < critter.traits.fleeDistance && game.player.velocity.length() > 2.5))
  ) {
    // take off, circle over to a new spot in the square, and land
    if (!critter.landingSpot) {
      const angle = rng() * Math.PI * 2,
        radius = Math.sqrt(rng()) * critter.homeArea.r;
      critter.landingSpot = new THREE.Vector3(
        critter.homeArea.x + Math.cos(angle) * radius,
        0,
        critter.homeArea.z + Math.sin(angle) * radius,
      );
      critter.flightAmount = 0.01;
    }
    const toLanding = critter.landingSpot.clone().sub(critter.pos).setY(0);
    const distToLanding = toLanding.length();
    critter.flightAmount =
      distToLanding > 1 ? Math.min(1, critter.flightAmount + dt * 2) : Math.max(0, critter.flightAmount - dt * 1.5);
    if (distToLanding > 0.2) {
      direction = toLanding.normalize();
      speed = Math.min(critter.traits.runSpeed, distToLanding * 2 + 1);
    }
    if (critter.flightAmount <= 0) {
      critter.landingSpot = null;
      critter.waitTime = range(1, 4);
    }
  } else if (critter.traits.fleeDistance && dist < critter.traits.fleeDistance) {
    direction = toPlayer.clone().normalize().negate();
    speed = critter.traits.runSpeed;
    critter.grazeAmount = 0;
    critter.wanderTarget = null;
    critter.waitTime = range(1, 3);
  } else if (critter.kind === 'dog' && dist < 22 && dist > 2.5) {
    // the dog follows you around town
    direction = toPlayer.clone().normalize();
    speed = dist > 6 ? critter.traits.runSpeed : critter.traits.walkSpeed;
  } else {
    if (critter.waitTime > 0) {
      critter.waitTime -= dt;
      if (critter.traits.canGraze) critter.grazeAmount = Math.min(1, critter.grazeAmount + dt * 2);
    } else {
      critter.grazeAmount = Math.max(0, critter.grazeAmount - dt * 3);
      if (!critter.wanderTarget) {
        const angle = rng() * Math.PI * 2,
          radius = Math.sqrt(rng()) * critter.homeArea.r;
        critter.wanderTarget = new THREE.Vector3(
          critter.homeArea.x + Math.cos(angle) * radius,
          0,
          critter.homeArea.z + Math.sin(angle) * radius,
        );
      }
      const toTarget = critter.wanderTarget.clone().sub(critter.pos).setY(0);
      if (toTarget.length() < 0.4) {
        critter.wanderTarget = null;
        critter.waitTime = range(2, 6);
      } else {
        direction = toTarget.normalize();
        speed = critter.traits.walkSpeed;
      }
    }
  }
  if (critter.kind === 'dog' && dist <= 2.5) {
    critter.yaw += angleDelta(critter.yaw, Math.atan2(toPlayer.x, toPlayer.z)) * damp(5, dt);
  }

  if (direction && speed > 0 && critter.rigidBody && dist < 2.2 && toPlayer.clone().normalize().dot(direction) > 0.3) {
    speed = 0;
    critter.waitTime = range(1, 2);
    critter.wanderTarget = null;
  }
  if (direction && speed > 0) {
    critter.yaw += angleDelta(critter.yaw, Math.atan2(direction.x, direction.z)) * damp(speed > 3 ? 10 : 4, dt);
    forward.set(Math.sin(critter.yaw), 0, Math.cos(critter.yaw));
    critter.pos.addScaledVector(forward, speed * dt);
    // stay roughly in the home area
    const distFromHome = Math.hypot(critter.pos.x - critter.homeArea.x, critter.pos.z - critter.homeArea.z);
    if (distFromHome > critter.homeArea.r * 1.6)
      critter.wanderTarget = new THREE.Vector3(critter.homeArea.x, 0, critter.homeArea.z);
  }
  if (critter.pos.x !== critter.groundX || critter.pos.z !== critter.groundZ) {
    critter.groundX = critter.pos.x;
    critter.groundZ = critter.pos.z;
    critter.groundY = heightAt(critter.pos.x, critter.pos.z);
  }
  critter.pos.y = critter.groundY;
  if (critter.kind === 'duck') critter.pos.y = Math.max(critter.pos.y, -0.6) + Math.sin(critter.animTime * 1.5) * 0.015; // floating
  if (critter.kind === 'pigeon') critter.pos.y += Math.sin((Math.min(1, critter.flightAmount) * Math.PI) / 2) * 3.5;
  if (critter.kind === 'rabbit' && speed > 0)
    critter.pos.y += Math.abs(Math.sin(critter.gaitPhase * 0.5)) * (speed > 3 ? 0.35 : 0.15);
  if (critter.kind === 'squirrel' && speed > 0) critter.pos.y += Math.abs(Math.sin(critter.gaitPhase * 0.5)) * 0.12;
  return { speed, dist };
}
